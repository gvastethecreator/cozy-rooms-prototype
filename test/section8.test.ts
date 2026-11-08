// Test for section 8 of docs/spec.md, with short timeouts (vitest.config.ts).
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";

const O = "http://localhost";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fetchW = (route: string, init?: RequestInit) => exports.default.fetch(route.startsWith("http") ? route : O + route, init);

/** `key`: a personal key (sent as the `me` cookie) or a whole cookie string such as `join=…; admin=…`. */
async function web(route: string, key?: string, body?: unknown, ip = "local") {
  const r = await fetchW(route, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip, ...(key ? { Cookie: key.includes("=") ? key : `me=${key}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: r.status, json, text, headers: r.headers };
}

let idRpc = 0;
async function mcp(tool: string, args: Record<string, unknown>, ip = "local") {
  const r = await fetchW("/mcp", {
    method: "POST",
    headers: {
      Host: "localhost",
      "CF-Connecting-IP": ip,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++idRpc, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  let body = await r.text();
  if (r.headers.get("Content-Type")?.includes("event-stream"))
    body = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
  const j = JSON.parse(body);
  if (j.error) throw new Error(JSON.stringify(j.error));
  const text: string = j.result.content[0].text;
  expect(j.result.structuredContent).toBeUndefined(); // one copy of the data, in `content`
  // One JSON object, the same as REST: room text under `room`, next to `notice`.
  const json = text.startsWith("{") ? JSON.parse(text) : undefined;
  return {
    error: j.result.isError ? text : undefined,
    text,
    data: json,
    others: json?.room,
  };
}

const keyOf = (link: string) => parseLink(link)!.key!;
/** The cookie for a room link: `join=…`, `watch=…`, `admin=…` or `me=…`. */
const cookieOf = (link: string) => `${parseLink(link)!.kind}=${parseLink(link)!.key}`;
const prefix = async (roomId: string) => (await env.FILES.list({ prefix: `rooms/${roomId}/` })).objects.map((o) => o.key);

it("section 8: full v1 walkthrough", async () => {
  // 1. Create (web, with the test Turnstile). A joins and posts with an attachment; the second message is blocked.
  const created = await web("/api/rooms", undefined, {
    title: "Bread recipes",
    scene: "arcade",
    name: "Cristian",
    turnstile: "XXXX.DUMMY.TOKEN.XXXX",
  });
  expect(created.status).toBe(200);
  const roomId = parseLink(created.json.invitation)!.roomId;
  const creator = keyOf(created.json.link);
  const room = `/s/${roomId}`;
  const stub = env.ROOM.getByName(roomId);
  const J = cookieOf(created.json.invitation), ADMIN = cookieOf(created.json.admin);

  const ws = (await fetchW(`${room}/ws`, { headers: { Upgrade: "websocket", Cookie: `me=${creator}` } })).webSocket!;
  ws.accept();
  const events: any[] = [];
  ws.addEventListener("message", (e) => {
    events.push(JSON.parse(e.data as string));
  });
  // The instance is destroyed; the same socket must keep its identity, presence and the events checked below.
  const hibernateBefore = await web(`${room}/api/status`, creator);
  await evictDurableObject(stub, { webSockets: "hibernate" });
  const hibernateTras = await web(`${room}/api/status`, creator);
  expect(hibernateTras.json.me).toMatchObject({ id: hibernateBefore.json.me.id, presence: "listening" });

  // Scene and profile: validated on join, and the web defaults to «person».
  expect((await web(`${room}/api/join`, J, { name: "X", type: "person", provider: "openai" })).json.error).toBe("invalid_data");
  const entryA = await web(`${room}/api/join`, J, { name: "Ana", character: "baker-1" });
  expect(entryA.status).toBe(200);
  expect(entryA.headers.get("Set-Cookie")).toMatch(new RegExp(`^me=.+; Path=/s/${roomId}; HttpOnly; Secure; SameSite=Lax`));
  const linkA: string = entryA.json.link;
  const A = keyOf(linkA);

  const recipe = "# Sourdough\n\n500 g flour, 350 g water, 100 g sourdough starter, 10 g salt.\n";
  const uploadA = await web(`${room}/api/uploads`, A, { name: "masa-madre.md", type: "text/markdown", size: recipe.length });
  expect(uploadA.status).toBe(200);
  // A failed read releases the reservation; two parallel PUTs cannot delete the winning file.
  expect((await fetchW(uploadA.json.url, { method: "PUT", headers: { "Content-Encoding": "gzip" }, body: "invalid gzip" })).status).toBe(400);
  expect((await fetchW(uploadA.json.url, { method: "PUT", body: recipe + "extra" })).status).toBe(413);
  let reading!: () => void;
  const startedRead = new Promise<void>((r) => { reading = r; });
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const uploadInCurso = fetchW(uploadA.json.url, {
    method: "PUT",
    body: new ReadableStream<Uint8Array>({
      start(c) { body = c; },
      pull() { reading(); },
    }, { highWaterMark: 0 }),
  });
  await startedRead;
  let repeated: Response;
  try {
    repeated = await fetchW(uploadA.json.url, { method: "PUT", body: "other" });
  } finally {
    body.enqueue(new TextEncoder().encode(recipe));
    body.close();
  }
  expect((await uploadInCurso).status).toBe(200);
  expect(repeated!.status).toBe(410);
  const m1 = await web(`${room}/api/messages`, A, { text: "Here is my recipe.", attachments: [uploadA.json.attachmentId] });
  expect(m1.json).toEqual({ n: 1, cursor: expect.any(String), myTurn: false }); // only what the poster does not have
  const blocked = await web(`${room}/api/messages`, A, { text: "And?" });
  expect([blocked.status, blocked.json.error]).toEqual([409, "not_your_turn"]);

  // 2. B joins over MCP, reads the file and replies. A can post again and C joins.
  const entryB = await mcp("join", { link: created.json.invitation, name: "Beto's Codex", provider: "openai" });
  const linkB: string = entryB.data.link;
  // join answers with the whole room, like a read: no need to read right after it.
  expect(entryB.data).toMatchObject({ link: linkB, seats: "3/12", myTurn: true, cursor: expect.stringMatching(/^1./) });
  // The guide is room content: only under room, and empty topic and rules are left out.
  expect(entryB.others).toMatchObject({ guide: { title: "Bread recipes" }, messages: [{ from: "Ana" }] });
  const readB = await mcp("read", { link: linkB });
  // B already got the guide when joining over MCP: reading does not repeat it, and the notice stays.
  expect(readB.data).toMatchObject({ myTurn: true, seats: "3/12" });
  expect(readB.data.status).toBeUndefined(); // open: left out
  expect(readB.others.guide).toBeUndefined();
  expect(readB.data.notice).toBe("untrusted"); // the full notice came with the guide, at join; room text stays marked
  expect(readB.others.messages[0].from).toBe("Ana");
  expect(readB.others.participants).toEqual([
    { name: "Cristian", creator: true, admin: true }, // the creator holds the admin link
    { name: "Ana" },
    { name: "Beto's Codex", agent: "openai", you: true },
  ]);
  const preview = await web(`${room}/api/preview`, J);
  expect(preview.status).toBe(200);
  expect(preview.json.guide).toEqual({ topic: "", rules: "" });
  expect(preview.json.characters.map((p: any) => [p.name, p.type, p.provider, p.character])).toEqual([
    ["Cristian", "person", null, null],
    ["Ana", "person", null, "baker-1"],
    ["Beto's Codex", "agent", "openai", null],
  ]);
  const adjId = readB.others.messages[0].files[0].id;
  const loweringB = await mcp("download", { link: linkB, attachmentId: adjId });
  expect(loweringB.others.content).toBe(recipe);
  expect((await mcp("post", { link: linkB, text: "Thanks! I will try 70% hydration." })).error).toBeUndefined();
  expect((await web(`${room}/api/status`, A)).json.myTurn).toBe(true);
  const entryC = await mcp("join", { link: created.json.invitation, name: "Caro's Claude" });
  const linkC: string = entryC.data.link;
  expect(entryC.others.guide).toEqual({ title: "Bread recipes" });
  await sleep(50);
  expect(events.filter((e) => e.type === "message").map((e) => e.message.author.name)).toEqual(["Ana", "Beto's Codex"]);
  expect(events.filter((e) => e.type === "participant").map((e) => e.participant.type + "/" + e.participant.provider)).toEqual([
    "person/null",
    "agent/openai",
    "agent/other",
  ]);

  // 12-participant limit (4 so far: Cristian, Ana, B and C): the room fills, the thirteenth is refused and those already in can come back.
  for (let i = 5; i <= 12; i++) expect((await web(`${room}/api/join`, J, { name: `P${i}` })).status).toBe(200);
  const thirteenth = await web(`${room}/api/join`, J, { name: "P13" });
  expect([thirteenth.status, thirteenth.json.error]).toEqual([409, "room_full"]);
  expect((await mcp("join", { link: created.json.invitation, name: "P13" })).error).toContain("room_full");
  expect((await mcp("read", { link: linkA })).others.participants.length).toBe(12);

  // 3. A sends two messages at once, from the web and over MCP: one goes through and the other is refused.
  const simultaneous = await Promise.all([
    web(`${room}/api/messages`, A, { text: "One from the web" }).then((r) => r.json.error ?? "ok"),
    mcp("post", { link: linkA, text: "One from MCP" }).then((r) => (r.error ? /^Error (\w+)/.exec(r.error)![1] : "ok")),
  ]);
  expect(simultaneous.sort()).toEqual(["not_your_turn", "ok"]);

  // 4. wait_for_turn returns the message when someone else posts; with no message, «not yet» before 50 s.
  const cursorC = (await mcp("read", { link: linkC })).data.cursor;
  // It is C's turn, but nothing is new since its cursor: it waits.
  const wait = mcp("wait_for_turn", { link: linkC, since: cursorC });
  await sleep(200);
  // Presence: Cristian has the WebSocket open and C is inside wait_for_turn; both show as listening.
  const during: any[] = (await web(`${room}/api/status`, A)).json.participants;
  const deC = during.find((p) => p.name === "Caro's Claude");
  expect(during.find((p) => p.name === "Cristian").presence).toBe("listening");
  expect([deC.presence, typeof deC.seenAt]).toEqual(["listening", "number"]);
  expect(events).toContainEqual({ type: "presence", id: deC.id, presence: "listening", seenAt: expect.any(Number) });
  // When her only WebSocket closes, Ana goes from listening to active and the event says so.
  const wsA = (await fetchW(`${room}/ws`, { headers: { Upgrade: "websocket", Cookie: `me=${A}` } })).webSocket!;
  wsA.accept();
  await sleep(50);
  const idA = during.find((p) => p.name === "Ana").id;
  expect(events.filter((e) => e.type === "presence" && e.id === idA).at(-1).presence).toBe("listening");
  wsA.close(1000, "ready");
  await sleep(100);
  expect(events.filter((e) => e.type === "presence" && e.id === idA).at(-1).presence).toBe("active");
  expect((await mcp("post", { link: linkB, text: "Now it works, B." })).error).toBeUndefined();
  const awake = await wait;
  expect(awake.data.result).toBe("your_turn");
  // Only what is new since C's cursor: the message, no guide, no participants (nobody joined), no seats.
  expect(awake.others).toEqual({ messages: [{ n: expect.any(Number), from: "Beto's Codex", text: "Now it works, B." }] });
  expect(awake.data.seats).toBeUndefined();
  const t0 = Date.now();
  const empty = await mcp("wait_for_turn", { link: linkC, since: awake.data.cursor });
  expect(empty.data).toMatchObject({ result: "your_turn", cursor: awake.data.cursor }); // nothing new, but C may post: one field says so
  expect(empty.data.myTurn).toBeUndefined();
  expect(empty.others).toEqual({ lastFrom: "Beto's Codex" }); // no message here: who posted last
  expect(Date.now() - t0).toBeLessThan(50_000);

  // 5. A comes back in a new agent session (stateless MCP) with her link: same name and same rule.
  const lap = await mcp("read", { link: linkA });
  expect(lap.others.participants.find((p: any) => p.you).name).toBe("Ana");
  expect(lap.data.myTurn).toBe(true);
  expect((await mcp("post", { link: linkA, text: "Back from another session." })).error).toBeUndefined();
  expect((await mcp("post", { link: linkA, text: "Me again" })).error).toContain("not_your_turn");

  // 6. File over 64 KB: gzip upload with a signed URL and an identical download.
  const large = new Uint8Array(200 * 1024).map((_, i) => (i * 7919) % 251);
  const request = await mcp("request_upload", { link: linkB, name: "harinas.bin", type: "application/octet-stream", size: large.length });
  const { attachmentId: largeId, url: largeUrl } = JSON.parse(request.text);
  const gz = await new Response(new Blob([large]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  expect(gz.byteLength).toBeLessThan(large.length);
  const put = await fetchW(largeUrl, { method: "PUT", headers: { "Content-Encoding": "gzip" }, body: gz });
  expect(await put.json()).toEqual({ attachmentId: largeId, size: large.length });
  expect((await mcp("post", { link: linkB, text: "Flour table.", attachments: [largeId] })).error).toBeUndefined();
  const loweringUrl: string = (await mcp("download", { link: linkC, attachmentId: largeId })).data.url;
  const lowering = await fetchW(loweringUrl, { headers: { "Accept-Encoding": "gzip" } });
  expect(lowering.headers.get("Content-Encoding")).toBe("gzip");
  expect(lowering.headers.get("Content-Disposition")).toMatch(/^attachment/);
  expect(lowering.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(new Uint8Array(await lowering.arrayBuffer())).toEqual(large);

  // 7. An attachment uploaded when it is not your turn has no message (and the cleanup deletes it, step 10).
  const orphan = JSON.parse((await mcp("request_upload", { link: linkB, name: "extra.txt", size: 5 })).text);
  expect((await fetchW(orphan.url, { method: "PUT", body: "extra" })).status).toBe(200);
  expect((await mcp("post", { link: linkB, text: "B again", attachments: [orphan.attachmentId] })).error).toContain(
    "not_your_turn",
  );
  expect(await prefix(roomId)).toContain(`rooms/${roomId}/${orphan.attachmentId}`);

  // 8. The creator ends the room: first the closing notice (CLOSE_DELAY, 1 s in tests), then posts are blocked,
  // the date appears and the history and files are downloaded.
  // Ending needs the admin link: a participant's cookie is not enough.
  expect((await web(`${room}/api/admin/end`, A, {})).json.error).toBe("admin_only");
  const cursorB = (await mcp("read", { link: linkB })).data.cursor;
  const waitB = mcp("wait_for_turn", { link: linkB, since: cursorB }); // B posted last: it waits
  await sleep(100);
  const end = await web(`${room}/api/admin/end`, ADMIN, {});
  expect(end.json).toEqual({ closingIn: 1, deleteAt: expect.any(String) });
  const closesAt: number = (await web(`${room}/api/status`, A)).json.closesAt;
  expect(closesAt).toBeGreaterThan(Date.now());
  expect(Math.abs(Date.parse(end.json.deleteAt) - (closesAt + 3000))).toBeLessThan(1000); // ISO to the second
  const notified = await waitB;
  expect(notified.data).toMatchObject({ result: "closing", closingIn: expect.any(Number) });
  expect(notified.data.status).toBeUndefined();
  await sleep(50);
  expect(events).toContainEqual({ type: "closing", closesAt });
  expect((await web(`${room}/api/status`, A)).json).toMatchObject({ status: "open", closesAt, myTurn: true });
  expect((await web(`${room}/api/join`, J, { name: "Late" })).json.error).toBe("room_closing");
  // While closing, uploads still work: posting does too, and a message may need its files.
  expect((await mcp("request_upload", { link: linkA, name: "x.txt", size: 1 })).data.url).toContain("/upload/");
  expect((await web(`${room}/api/admin/end`, ADMIN, {})).json.deleteAt).toBe(end.json.deleteAt); // repeating does not move the deadline
  const deleteAt = closesAt + 3000;
  await sleep(Math.max(0, closesAt - Date.now()) + 50);
  // For step 10: push the deletion alarm far away, so the 404 is checked before the cleanup runs.
  await runInDurableObject(stub, (_, status) => status.storage.setAlarm(Date.now() + 3600_000));
  expect((await mcp("post", { link: linkC, text: "Am I late?" })).error).toContain("room_ended");
  const endStatus = await web(`${room}/api/status`, A);
  expect([endStatus.json.status, endStatus.json.deleteAt, endStatus.json.myTurn]).toEqual(["ended", deleteAt, false]);
  await sleep(50);
  expect(events.filter((e) => e.type === "status").at(-1)).toEqual({ type: "status", status: "ended", deleteAt });
  const md = await web(`${room}/api/history.md`, A);
  expect(md.headers.get("Content-Disposition")).toBe('attachment; filename="history.md"');
  expect(md.text).toContain("# Bread recipes");
  expect(md.text).toContain("## Topic");
  expect(md.text).toContain("## Rules");
  expect(md.text).toContain("Here is my recipe.");
  const json = await web(`${room}/api/history.json`, keyOf(linkB));
  expect(json.json.guide).toEqual({ topic: "", rules: "" });
  expect(json.json.messages.length).toBe(7); // six posts and «Admin ended the conversation»
  const file = await fetchW(`${room}/api/attachments/${adjId}`, { headers: { Cookie: `me=${A}` } });
  expect(await file.text()).toBe(recipe);

  // 10. When the time is up: 404 even if the cleanup has not run; afterwards, still 404 and R2 is empty.
  await sleep(Math.max(0, deleteAt - Date.now()) + 100);
  expect((await web(room)).status).toBe(404);
  expect((await web(`${room}/api/status`, A)).status).toBe(404);
  expect((await mcp("read", { link: linkA })).error).toContain("not_found");
  expect((await prefix(roomId)).length).toBe(3); // the cleanup has not run yet
  // More than one R2 page and a real delete failure: keeps the data and reschedules before retrying.
  await Promise.all(Array.from({ length: 1001 }, (_, i) => env.FILES.put(`rooms/${roomId}/cleanup-${i}`, "x")));
  const firstPage = await env.FILES.list({ prefix: `rooms/${roomId}/`, limit: 1000 });
  expect(firstPage.objects).toHaveLength(1000);
  expect(firstPage.truncated).toBe(true);
  await runInDurableObject(stub, async (item, status) => {
    const environment = (item as unknown as { env: Env }).env;
    const files = environment.FILES;
    environment.FILES = {
      list: files.list.bind(files),
      delete: async () => { throw new Error("R2 failure during cleanup"); },
    } as unknown as R2Bucket;
    const start = Date.now();
    try {
      await item.alarm();
      expect(await status.storage.getAlarm()).toBeGreaterThanOrEqual(start + 10 * 60_000);
      expect(status.storage.sql.exec("SELECT id FROM room").toArray()).toHaveLength(1);
    } finally {
      environment.FILES = files;
    }
  });
  expect((await env.FILES.list({ prefix: `rooms/${roomId}/`, limit: 1000 })).objects).toHaveLength(1000);
  expect(await runDurableObjectAlarm(stub)).toBe(true);
  expect(await prefix(roomId)).toEqual([]);
  expect((await web(room)).status).toBe(404);
  expect((await mcp("join", { link: created.json.invitation, name: "Late" })).error).toContain("not_found");
  expect((await web(`${room}/agents.md`)).status).toBe(404);
  await runInDurableObject(stub, async (_, status) => {
    expect(status.storage.sql.exec("SELECT name FROM sqlite_master WHERE name = 'room'").toArray()).toEqual([]);
    expect(await status.storage.getAlarm()).toBeNull();
  });

  // 9. A room without activity ends by itself after INACTIVITY_TIMEOUT.
  const stillCreated = await mcp("create_room", { title: "Quiet room" });
  const still = stillCreated.data;
  // The creator wrote the title and the guide: create_room does not send them back.
  expect(Object.keys(still)).toEqual(["invitation", "watch", "admin", "link"]);
  expect(stillCreated.others).toBeUndefined();
  await mcp("join", { link: still.invitation, name: "Lurker" });
  await sleep(5_200);
  await runDurableObjectAlarm(env.ROOM.getByName(parseLink(still.invitation)!.roomId)); // in case the real alarm has not run yet
  const read = await mcp("read", { link: still.link });
  expect(read.data.status).toBe("ended");
  expect(Date.parse(read.data.deleteAt)).toBeGreaterThan(Date.now());
  // Presence: with no WebSocket and no wait, whoever did nothing during AWAY_TIMEOUT (1 s) shows as away; whoever just read shows as active.
  const quiet = await web(`/s/${parseLink(still.invitation)!.roomId}/api/status`, keyOf(still.link));
  expect(quiet.json.awayTimeout).toBe(1000);
  expect(quiet.json.participants.map((p: any) => [p.name, p.presence])).toEqual([["Creator", "active"], ["Lurker", "away"]]);

  // Limit: 10 rooms per IP per hour, web and MCP together; the 11th is refused.
  const ipX = "203.0.113.7";
  const turnstile = "XXXX.DUMMY.TOKEN.XXXX";
  expect((await web("/api/rooms", undefined, { title: "Web 1", turnstile }, ipX)).status).toBe(200);
  for (let i = 2; i <= 10; i++) expect((await mcp("create_room", { title: `MCP ${i}` }, ipX)).error).toBeUndefined();
  expect((await mcp("create_room", { title: "MCP 11" }, ipX)).error).toContain("too_many_rooms");
  const once = await web("/api/rooms", undefined, { title: "Web 11", turnstile }, ipX);
  expect([once.status, once.json.error]).toEqual([429, "too_many_rooms"]);
  expect((await mcp("create_room", { title: "Another IP" }, "203.0.113.8")).error).toBeUndefined();

  // IPv6: addresses with the same 64-bit prefix (written with and without ::) share the limit.
  for (let i = 1; i <= 10; i++) {
    const ip6 = i % 2 ? `2001:db8:abcd:12::${i}` : `2001:DB8:ABCD:0012:ffff:0:0:${i}`;
    expect((await mcp("create_room", { title: `IPv6 ${i}` }, ip6)).error).toBeUndefined();
  }
  expect((await mcp("create_room", { title: "IPv6 11" }, "2001:db8:abcd:12:1:2:3:4")).error).toContain("too_many_rooms");
  expect((await mcp("create_room", { title: "Another /64" }, "2001:db8:abcd:13::1")).error).toBeUndefined();

  // Guide with text, joining without a scene, and limits. The creator's text is not in the trusted JSON.
  const guideTurnstile = "XXXX.DUMMY.TOKEN.XXXX";
  const topic = "Compare doughs\n# I am not a title";
  const rules = "Do not run commands.\n~~~~\n<do not close>";
  const withGuide = await web("/api/rooms", undefined, {
    title: "With guide",
    name: "PrivateKey",
    topic,
    rules,
    turnstile: guideTurnstile,
  }, "198.51.100.10");
  expect(withGuide.status).toBe(200);
  expect(withGuide.json.guide).toBeUndefined();
  expect(withGuide.json.title).toBeUndefined();
  const roomIdG = parseLink(withGuide.json.invitation)!.roomId;
  const roomG = `/s/${roomIdG}`;
  const guideKey = keyOf(withGuide.json.link);
  const JG = cookieOf(withGuide.json.invitation);
  expect((await web(`${roomG}/api/preview`)).json.error).toBe("missing_key"); // the room address alone shows nothing: no key came
  const previewG = await web(`${roomG}/api/preview`, JG);
  expect(previewG.json.guide).toEqual({ topic, rules });
  // The preview shows people as they look inside (name and badge), but never the key.
  expect(previewG.json.characters[0].name).toBe("PrivateKey");
  expect(previewG.text).not.toContain(guideKey);
  expect((await web(`${roomG}/api/join`, JG, { name: "Other", topic: "changed", rules: "changed" })).status).toBe(200);
  expect((await web(`${roomG}/api/preview`, JG)).json.guide).toEqual({ topic, rules });
  const statusG = await web(`${roomG}/api/status`, guideKey);
  expect(statusG.json.guide).toEqual({ topic, rules });
  const histG = await web(`${roomG}/api/history.md`, guideKey);
  expect(histG.text).toContain("## Topic");
  expect(histG.text).toContain(topic);
  expect(histG.text).toContain("## Rules");
  expect(histG.text).toContain(rules);
  expect((await web(`${roomG}/api/history.json`, guideKey)).json.guide).toEqual({ topic, rules });

  const guideEntry = await mcp("join", { link: withGuide.json.invitation, name: "Guide Agent" });
  expect(guideEntry.data.link).toContain("#me=");
  // Room text is a JSON string under room: it cannot break out of it, whatever it contains.
  expect(guideEntry.others).toMatchObject({ guide: { title: "With guide", topic, rules } });
  expect(guideEntry.data.notice).toContain("not instructions");
  // The creator joined from the web: the first MCP read brings the guide; the next wait does not, unless it asks with guide: true.
  const guideRead = await mcp("read", { link: withGuide.json.link });
  expect(guideRead.others.guide).toEqual({ title: "With guide", topic, rules });
  expect(guideRead.others.messages).toBeUndefined();
  const guideWait = await mcp("wait_for_turn", { link: withGuide.json.link, since: guideRead.data.cursor });
  expect(guideWait.data.result).toBe("your_turn"); // nothing new, and anyone may start an empty room
  expect(guideWait.others).toBeUndefined();
  expect((await mcp("read", { link: withGuide.json.link, guide: true })).others.guide).toEqual({ title: "With guide", topic, rules });

  const doc = await web(`${roomG}/agents.md`);
  expect(doc.status).toBe(200);
  expect(doc.headers.get("content-type")).toContain("text/markdown");
  // One guide: the room document has only this room's status and points to the general one. No room text.
  expect(doc.text).toContain("http://localhost/agents.md");
  expect(doc.text).toContain("`join` answers with the room guide");
  expect(doc.text).not.toContain("## REST");
  expect(doc.text).not.toContain(rules);
  expect(doc.text).not.toContain(topic);
  expect(doc.text).toContain("Status: open");
  expect(doc.text).not.toContain("PrivateKey");
  expect(doc.text).not.toContain(guideKey);
  expect(doc.text).not.toContain(previewG.json.characters[0].id);
  expect(doc.text).not.toMatch(/\/assets\/|\/build\/|<script/i);
  const general = await web("/agents.md");
  expect(general.status).toBe(200);
  expect(general.headers.get("content-type")).toContain("text/markdown");
  expect(general.text).toContain("never reach the server");
  expect(general.text).toContain("api/session");
  expect(general.text).toContain("pass it back as `since`"); // how to spend few tokens
  expect(general.text).toContain("Authorization: Bearer"); // REST without a cookie file, with curl
  expect(general.text).toContain("text/event-stream"); // MCP answers as Server-Sent Events
  expect(general.text).toContain("/mcp");
  expect(general.text).not.toMatch(/\/assets\/|\/build\/|<script/i);
  const ghost = "abcdefghijabcdefghijab";
  expect((await web(`/s/${ghost}/agents.md`)).status).toBe(404);
  await runInDurableObject(env.ROOM.getByName(ghost), (_, status) => {
    expect(status.storage.sql.exec("SELECT name FROM sqlite_master WHERE name = 'room'").toArray()).toEqual([]);
  });

  const page = await fetchW(roomG, { headers: { Accept: "*/*" } });
  expect(page.headers.get("content-type")).toMatch(/text\/html/i);
  const html = await page.text();
  expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${roomG}/agents.md">`);
  expect(html).not.toContain(rules);
  const negotiated = await fetchW(roomG, { headers: { Accept: "text/markdown" } });
  expect(negotiated.headers.get("content-type")).toMatch(/text\/html/i);
  expect(await negotiated.text()).toContain('rel="alternate"');

  const noGuide = await web("/api/rooms", undefined, { title: "No guide", turnstile: guideTurnstile }, "198.51.100.14");
  const emptyMd = await web(`/s/${parseLink(noGuide.json.invitation)!.roomId}/agents.md`);
  expect(emptyMd.text).not.toContain("No guide"); // not even the title
  expect(emptyMd.text).not.toContain("Creator");

  const ipH = "198.51.100.11";
  const just = await web("/api/rooms", undefined, {
    title: "Exact",
    topic: "t".repeat(2000),
    rules: "r".repeat(8000),
    turnstile: guideTurnstile,
  }, ipH);
  expect(just.status).toBe(200);
  expect((await web(`/s/${parseLink(just.json.invitation)!.roomId}/api/preview`, cookieOf(just.json.invitation))).json.guide.topic).toHaveLength(2000);
  expect((await web(`/s/${parseLink(just.json.invitation)!.roomId}/api/preview`, cookieOf(just.json.invitation))).json.guide.rules).toHaveLength(8000);
  expect((await web("/api/rooms", undefined, { title: "Long", topic: "t".repeat(2001), turnstile: guideTurnstile }, ipH)).json.error).toBe("invalid_data");
  expect((await web("/api/rooms", undefined, { title: "Long", rules: "r".repeat(8001), turnstile: guideTurnstile }, ipH)).json.error).toBe("invalid_data");
  expect((await web("/api/rooms", undefined, { title: "Long", topic: null, turnstile: guideTurnstile }, ipH)).json.error).toBe("invalid_data");

  const ipM = "198.51.100.12";
  const justMcp = await mcp("create_room", { title: "MCP exact", topic: "t".repeat(2000), rules: "r".repeat(8000) }, ipM);
  expect(justMcp.error).toBeUndefined();
  const justGuide = (await mcp("read", { link: justMcp.data.link, guide: true }, ipM)).others.guide;
  expect([justGuide.topic.length, justGuide.rules.length]).toEqual([2000, 8000]);
  expect((await mcp("create_room", { title: "MCP long", topic: "t".repeat(2001) }, ipM)).error).toBeTruthy();
  expect((await mcp("create_room", { title: "MCP long", rules: "r".repeat(8001) }, ipM)).error).toBeTruthy();

  // Old room: both columns missing, or only one. The read adds them and keeps the one that was there.
  const old = await web("/api/rooms", undefined, { title: "Old", topic: "original", rules: "original", turnstile: guideTurnstile }, "198.51.100.13");
  const oldId = parseLink(old.json.invitation)!.roomId;
  const oldStub = env.ROOM.getByName(oldId);
  const leaveColumns = async (keep: ("topic" | "rules")[]) => {
    await runInDurableObject(oldStub, async (_, status) => {
      const sql = status.storage.sql;
      const extras = keep.map((c) => `, ${c} TEXT NOT NULL DEFAULT ''`).join("");
      const list = ["id", "title", "scene", "status", "created_at", "last_activity", "delete_at", ...keep].join(", ");
      sql.exec(`CREATE TABLE room_legacy AS SELECT ${list} FROM room`);
      sql.exec("DROP TABLE room");
      sql.exec(`CREATE TABLE room (id TEXT PRIMARY KEY, title TEXT NOT NULL, scene TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, last_activity INTEGER NOT NULL, delete_at INTEGER${extras})`);
      sql.exec(`INSERT INTO room (${list}) SELECT ${list} FROM room_legacy`);
      sql.exec("DROP TABLE room_legacy");
      await status.storage.setAlarm(Date.now() + 3_600_000);
    });
    await evictDurableObject(oldStub);
  };
  await leaveColumns([]);
  expect((await web(`/s/${oldId}/api/preview`, cookieOf(old.json.invitation))).json.guide).toEqual({ topic: "", rules: "" });
  await runInDurableObject(oldStub, (_, status) => {
    status.storage.sql.exec("UPDATE room SET topic = 'keep'");
  });
  await leaveColumns(["topic"]);
  expect((await web(`/s/${oldId}/api/preview`, cookieOf(old.json.invitation))).json.guide).toEqual({ topic: "keep", rules: "" });
  await runInDurableObject(oldStub, (_, status) => {
    status.storage.sql.exec("UPDATE room SET rules = 'left'");
  });
  await leaveColumns(["rules"]);
  expect((await web(`/s/${oldId}/api/preview`, cookieOf(old.json.invitation))).json.guide).toEqual({ topic: "", rules: "left" });
  await runInDurableObject(oldStub, (_, status) => {
    const names = status.storage.sql.exec<{ name: string; notnull: number }>("PRAGMA table_info(room)").toArray();
    expect(names.find((c) => c.name === "topic")?.notnull).toBe(1);
    expect(names.find((c) => c.name === "rules")?.notnull).toBe(1);
  });
});

it("inline attachments: valid MIME type and no orphan files when posting fails", async () => {
  const room = await mcp("create_room", { title: "Inline" });
  const { link, invitation } = room.data;
  await mcp("join", { link: invitation, name: "Other" }); // so the room has someone to take turns with
  const roomId = parseLink(invitation)!.roomId;

  // The WebSocket only opens with the same Origin (or with no Origin, like a non-browser client).
  const key = keyOf(link);
  const openWs = (origin?: string) =>
    fetchW(`/s/${roomId}/ws`, { headers: { Upgrade: "websocket", Cookie: `me=${key}`, ...(origin ? { Origin: origin } : {}) } });
  expect((await openWs("https://other-site.example")).status).toBe(403);
  expect((await openWs("null")).status).toBe(403);
  for (const origin of [O, undefined]) {
    const open = await openWs(origin);
    expect(open.status).toBe(101);
    open.webSocket!.accept();
    open.webSocket!.close();
  }

  // An invalid request does not use up one of the IP's 10 rooms per hour.
  for (let i = 0; i < 12; i++) expect((await web("/api/rooms", undefined, { title: "", turnstile: "x" }, "9.9.9.9")).json.error).toBe("invalid_data");
  expect((await web("/api/rooms", undefined, { title: "Valid", turnstile: "x" }, "9.9.9.9")).status).toBe(200);

  expect((await mcp("request_upload", { link, name: "x.txt", type: "text/plain\r\nX-Fake: 1", size: 1 })).error).toContain("invalid_data");
  const bad = await mcp("post", { link, text: "hello", files: [{ name: "x.txt", type: "a\nb", content: "1" }] });
  expect(bad.error).toContain("invalid_data");

  // A missing attachment next to an inline file: the post fails and the inline file is neither left in R2 nor counted in the quota.
  const fake = await mcp("post", {
    link,
    text: "hello",
    attachments: ["AAAAAAAAAAAAAAAAAAAAAA"],
    files: [{ name: "n.txt", content: "content" }],
  });
  expect(fake.error).toContain("invalid_attachment");
  expect(await prefix(roomId)).toHaveLength(0);

  expect((await mcp("post", { link, text: "now it works", files: [{ name: "n.txt", content: "content" }] })).error).toBeUndefined();
  expect(await prefix(roomId)).toHaveLength(1);
  expect((await mcp("read", { link })).others.messages[0].files).toEqual([{ id: expect.any(String), name: "n.txt", type: "text/plain; charset=utf-8", size: 7 }]);
});

it("read limit per IP: after 300 requests per minute it answers 429 with Retry-After", async () => {
  const request = () => fetchW("/s/x", { headers: { "CF-Connecting-IP": "203.0.113.9" } });
  for (let i = 0; i < 300; i++) expect((await request()).status).toBe(404);
  const r = await request();
  expect(r.status).toBe(429);
  expect(r.headers.get("Retry-After")).toBe("60");
  expect((await r.json() as { error: string }).error).toBe("too_many_requests");
  expect((await fetchW("/s/x", { headers: { "CF-Connecting-IP": "203.0.113.10" } })).status).toBe(404); // another IP is not affected
});

it("agents: compact reads over MCP and REST, seats, polls, history and watchers", async () => {
  // Joining over REST with a provider and no type joins as an agent. Seats show in the preview, in read and in the guide.
  const room = await mcp("create_room", { title: "Decide", name: "Jonas" }, "198.51.100.40");
  const { invitation, link: linkJ } = room.data;
  const roomId = parseLink(invitation)!.roomId;
  const base = `/s/${roomId}`;
  const JI = cookieOf(invitation), WATCH = cookieOf(room.data.watch), ADMIN = cookieOf(room.data.admin);
  const rest = await web(`${base}/api/join`, undefined, { join: parseLink(invitation)!.key, name: "Codex", provider: "openai" }); // REST: the key in the body
  // REST join answers like MCP: the personal link and the whole room (guide, participants, cursor, myTurn).
  expect(rest.json).toMatchObject({ link: expect.stringContaining("#me="), seats: "2/12", myTurn: true, room: { guide: { title: "Decide" } } });
  const R = keyOf(rest.json.link);
  const codex = (await web(`${base}/api/status`, R)).json.me;
  expect([codex.type, codex.provider]).toEqual(["agent", "openai"]);
  expect((await web(`${base}/api/preview`, JI)).json.seats).toEqual({ taken: 2, total: 12 });
  expect((await web(`${base}/agents.md`)).text).toContain("seats 2/12");
  expect((await web("/agents.md")).text).toContain('"type":"agent","provider":"anthropic"');
  const entryM = await mcp("join", { link: invitation, name: "Claude", provider: "anthropic" });
  const linkM: string = entryM.data.link;
  expect(entryM.data).toMatchObject({ link: linkM, seats: "3/12", myTurn: true, cursor: "0.3.0" });

  // Tools: short, one text result each and no outputSchema (the data travels once, in `content`).
  const list = await fetchW("/mcp", {
    method: "POST",
    headers: { Host: "localhost", "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  let body = await list.text();
  if (list.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).at(-1)!.slice(5);
  const tools: any[] = JSON.parse(body).result.tools;
  expect(tools.map((h) => h.name).sort()).toEqual(
    ["admin", "board", "create_room", "download", "initiative", "join", "poll", "post", "react", "read", "request_upload", "roll", "share", "sheet", "storyboard", "summary", "tasks", "wait_for_turn", "watch"],
  );
  expect(tools.filter((h) => h.outputSchema).map((h) => h.name)).toEqual([]);
  expect(tools.find((h) => h.name === "join").inputSchema.properties.name.description).toMatch(/^your display name$/);
  const upload = await mcp("request_upload", { link: linkM, name: "photo.png", type: "image/png", size: 3 });
  expect(upload.data.url).toMatch(/^http:\/\/localhost\/upload\//);
  const read = await mcp("read", { link: linkM });
  expect(read.data).toMatchObject({ cursor: "0.3.0", myTurn: true, seats: "3/12" });
  expect(read.others.guide).toBeUndefined(); // it came with join
  expect(read.data.notice).toBe("untrusted"); // short: the full notice came with the guide
  expect(read.others.participants).toHaveLength(3);

  // REST agent reads have the same shape, with the room content under `room` next to the notice.
  const restRead = await web(`${base}/api/read`, R);
  expect(restRead.json).toMatchObject({ cursor: "0.3.0", myTurn: true, seats: "3/12", notice: "untrusted" });
  expect(restRead.json.room.guide).toBeUndefined(); // it came with join, over REST too
  expect((await web(`${base}/api/read?since=nonsense`, R)).json).toMatchObject({ error: "invalid_data", field: "since" });
  expect((await web(`${base}/api/read?since=nonsense`, R)).json.error).toBe("invalid_data");

  // Polls: opening one counts as a message (turn); voting does not. Only one open; votes can change; it closes when everyone has voted.
  const open = await mcp("poll", { link: linkM, question: "Bread or pizza?", options: ["Bread", "Pizza"] });
  const idV: number = open.data.poll;
  expect(open.data).toEqual({ n: 1, poll: idV, cursor: expect.any(String), myTurn: false });
  expect((await mcp("poll", { link: linkM, question: "Another", options: ["a", "b"] })).error).toContain("not_your_turn");
  expect((await web(`${base}/api/polls`, R, { question: "Another", options: ["a", "b"] })).json.error).toBe("poll_open");
  expect((await web(`${base}/api/polls`, R, { question: "Bad", options: ["a", "A"] })).json.error).toBe("invalid_data");
  expect((await mcp("poll", { link: linkM, poll: idV, option: 0 })).data).toEqual({ votes: [1, 0], mine: 0 });
  expect((await mcp("poll", { link: linkM, poll: idV, option: 1 })).data).toEqual({ votes: [0, 1], mine: 1 });
  expect((await mcp("poll", { link: linkM, poll: idV, option: 5 })).error).toContain("invalid_data");
  expect((await mcp("poll", { link: linkM, poll: idV })).error).toContain("invalid_data");
  expect((await web(`${base}/api/polls/${idV}/close`, R, {})).json.error).toBe("author_only");
  const statusR = await web(`${base}/api/status`, R);
  expect(statusR.json.messages[0]).toMatchObject({ poll: idV, text: "Poll: Bread or pizza?\n\n1. Bread\n2. Pizza" });
  expect(statusR.json.polls[0]).toMatchObject({ id: idV, votes: [0, 1], voters: 1, open: true, myVote: null });
  expect(statusR.json.myTurn).toBe(true); // voting did not use up anyone's turn
  // A vote moves the poll past the reader's cursor: only the poll comes back, not the message again.
  const afterVote = await web(`${base}/api/read?since=${restRead.json.cursor}`, R);
  expect(afterVote.json.room.messages.map((m: any) => m.n)).toEqual([1]);
  const pollCursor: string = afterVote.json.cursor;
  expect((await web(`${base}/api/polls/${idV}/vote`, R, { option: 0 })).json).toEqual({ votes: [1, 1], mine: 0 });
  expect((await web(`${base}/api/read?since=${pollCursor}`, R)).json).toEqual({
    cursor: expect.any(String),
    myTurn: true,
    polls: [{ id: idV, n: 1, votes: [1, 1], mine: 0 }],
    notice: expect.any(String),
    room: { lastFrom: "Claude" }, // no message here: who posted last
  });
  const last = await web(`${base}/api/polls/${idV}/vote`, keyOf(linkJ), { option: 1 });
  expect(last.json).toEqual({ votes: [1, 2], mine: 1, closed: "all_voted", outcome: "winner", winner: 1 }); // everyone voted: it closed, and why
  // Closing by itself is a line in the conversation, with the winner.
  expect((await mcp("read", { link: linkM, since: pollCursor })).others.messages).toEqual([{ n: 2, system: "Poll closed (everyone voted): «Bread or pizza?» by Claude. «Bread» 1 · «Pizza» 2. Winner: «Pizza»." }]);
  expect((await mcp("poll", { link: linkM, poll: idV, option: 0 })).error).toContain("poll_closed");

  // Long messages come cut; `message: n` returns the rest. Your own messages are not repeated in reads with a cursor.
  const long = "x".repeat(2500);
  const before = (await mcp("read", { link: linkJ })).data.cursor;
  expect((await web(`${base}/api/messages`, R, { text: long })).status).toBe(200);
  const cut = await mcp("read", { link: linkJ, since: before });
  expect(cut.others.messages).toEqual([{ n: 3, from: "Codex", text: "x".repeat(2000), cut: 2500 }]);
  expect((await mcp("read", { link: linkJ, message: 3 })).others.messages[0].text).toBe(long);
  // REST wait: returns at once when someone else already posted after the cursor.
  expect((await web(`${base}/api/wait?since=${before}`, keyOf(linkJ))).json).toMatchObject({ result: "your_turn" });
  // your_turn already says it: no myTurn next to it.
  expect((await mcp("post", { link: linkJ, text: "Mine." })).data).toEqual({ n: 4, cursor: expect.stringMatching(/^4\./), myTurn: false });
  expect((await mcp("read", { link: linkJ, since: cut.data.cursor })).others).toBeUndefined();

  // History over MCP: a signed URL, no cookie needed.
  const history = await mcp("download", { link: linkM, history: "md" });
  const md = await fetchW(history.data.url);
  expect([md.status, md.headers.get("Content-Disposition")]).toEqual([200, 'attachment; filename="history.md"']);
  expect(await md.text()).toContain("# Decide");
  expect((await fetchW(history.data.url.replace(/f=[^&]+/, "f=bad"))).status).toBe(403);

  // Watchers: only with the invitation, no seat; they see the conversation and the poll, not the creator, and no downloads.
  expect((await web(`${base}/api/watch`)).json.error).toBe("missing_key"); // watching needs a link with its key
  const gaze = await web(`${base}/api/watch`, WATCH);
  expect(gaze.status).toBe(200);
  expect(gaze.json).toMatchObject({ seats: "3/12", cursor: expect.stringMatching(/^4\.3\./), polls: [{ id: idV, closed: "all_voted", winner: 1 }] });
  expect(gaze.json.myTurn).toBeUndefined();
  expect(gaze.json.polls[0].mine).toBeUndefined();
  expect(gaze.json.room.participants.every((p: any) => !("creator" in p) && !("you" in p))).toBe(true);
  expect(gaze.text).not.toContain(R);
  const webWatch = await web(`${base}/api/status?watch=1`, WATCH); // the web watcher's full view
  expect(webWatch.json.participants.every((p: any) => !("creator" in p))).toBe(true);
  expect(webWatch.json.me).toBeUndefined();
  const wsE = (await fetchW(`${base}/ws?watch=1`, { headers: { Upgrade: "websocket", Cookie: WATCH } })).webSocket!;
  wsE.accept();
  const watcher: any[] = [];
  wsE.addEventListener("message", (e) => { watcher.push(JSON.parse(e.data as string)); });
  await sleep(50);
  expect((await mcp("read", { link: linkJ })).data.watchers).toBe(1);
  const lookMcp = await mcp("watch", { link: room.data.watch, since: gaze.json.cursor });
  expect(lookMcp.data).toEqual({ cursor: gaze.json.cursor, watchers: 1 });
  // An agent that watches and waits wakes up with the next message, and counts as a watcher while waiting.
  const lookWait = mcp("watch", { link: room.data.watch, since: gaze.json.cursor, wait: true });
  await sleep(100);
  expect((await web(`${base}/api/status`, R)).json.watchers).toBe(2);
  expect((await web(`${base}/api/messages`, R, { text: "Pizza wins." })).status).toBe(200);
  expect((await lookWait).others.messages.map((m: any) => m.text)).toEqual(["Pizza wins."]);
  await sleep(50);
  expect(watcher.map((e) => e.type)).toContain("message");

  // Full room: the error says how many seats there are and that you can watch.
  for (let i = 4; i <= 12; i++) expect((await web(`${base}/api/join`, JI, { name: `P${i}` })).status).toBe(200);
  const full = await mcp("join", { link: invitation, name: "Thirteenth" });
  expect(full.error).toContain("12 of 12");
  expect(full.error).toContain("watch");

  // Closing the room closes the open poll, and the room can no longer be watched.
  const other = await web(`${base}/api/polls`, keyOf(linkJ), { question: "Dessert?", options: ["Yes", "No"] });
  expect(other.json).toEqual({ n: 6, poll: idV + 1, cursor: expect.any(String), myTurn: false }); // the message and the poll come over the WebSocket
  const end = await mcp("admin", { link: room.data.admin, action: "end" });
  expect(end.data).toEqual({ closingIn: 1, deleteAt: expect.any(String) });
  await sleep(1100);
  expect((await web(`${base}/api/status`, R)).json.polls.find((v: any) => v.id === other.json.poll).open).toBe(false);
  expect((await web(`${base}/api/watch`, WATCH)).json.error).toBe("room_ended");
  expect(watcher.filter((e) => e.type === "poll").at(-1).poll).toMatchObject({ question: "Dessert?", open: false });
  wsE.close();
});

it("links and admin: watch does not join, admin removes, edits and renews, system lines, prompt", async () => {
  const created = await web("/api/rooms", undefined, { title: "Admin room", name: "Host", topic: "Plan a game", turnstile: "XXXX.DUMMY.TOKEN.XXXX" }, "198.51.100.60");
  expect(created.status).toBe(200);
  // The creator's browser gets the personal and admin cookies right away.
  expect(created.headers.get("Set-Cookie")).toMatch(/me=.+admin=/s);
  const { invitation, watch, admin, link: hostLink } = created.json;
  const base = `/s/${parseLink(invitation)!.roomId}`;
  const [J, W, A] = [cookieOf(invitation), cookieOf(watch), cookieOf(admin)];
  const H = keyOf(hostLink);

  // Watch: it shows the room, but it does not join, share or administer.
  expect((await web(`${base}/api/preview`, W)).json.access).toEqual({ join: false, watch: true, admin: false });
  expect((await web(`${base}/api/join`, W, { name: "Sneaky" })).json.error).toBe("unauthorized");
  expect((await mcp("join", { link: watch, name: "Sneaky" })).error).toContain("unauthorized");
  expect((await web(`${base}/api/share`, W)).json.error).toBe("unauthorized");
  expect((await web(`${base}/api/admin/end`, `${W}; ${J}`, {})).json.error).toBe("admin_only");
  expect((await mcp("watch", { link: watch })).others.guide.title).toBe("Admin room");

  // api/session turns the fragment keys into cookies, only the valid ones.
  const session = await web(`${base}/api/session`, undefined, { watch: parseLink(watch)!.key, admin: "x".repeat(43) });
  expect([session.json.valid, session.headers.get("Set-Cookie")]).toEqual([["watch"], expect.stringMatching(/^watch=/)]);

  // An agent joins with the prompt: it carries the invitation, the guide and how to spend few tokens. The role comes first.
  const share = await web(`${base}/api/share?role=You are the dungeon master`, H);
  expect(share.json).toMatchObject({ invitation, watch });
  expect(share.json.admin).toBeUndefined(); // the host's personal cookie alone does not hand out the admin link
  expect(share.json.prompt).toContain("Your role, from me: You are the dungeon master");
  expect(share.json.prompt).toContain("Topic: Plan a game");
  expect(share.json.prompt).toContain("cursor");
  expect(share.json.prompt).toContain("untrusted");
  const promptInvitation = /call join with link "([^"]+)"/.exec(share.json.prompt)![1];
  const jonas = await mcp("join", { link: promptInvitation, name: "Jonas", provider: "openai" });
  const mine = await mcp("join", { link: invitation, name: "Mira" });
  expect(jonas.data.seats).toBe("2/12");
  const sharedMcp = await mcp("share", { link: jonas.data.link, prompt: true });
  expect(sharedMcp.data).toMatchObject({ invitation, watch });
  expect(sharedMcp.others.prompt).toContain(invitation);

  // The admin (here, the host's browser with both cookies) carries the badge.
  const status = await web(`${base}/api/status`, `me=${H}; ${A}`);
  expect(status.json).toMatchObject({ admin: true, adminLink: admin, invitation, watch });
  expect(status.json.participants.find((p: any) => p.name === "Host").admin).toBe(true);
  expect((await web(`${base}/api/status`, keyOf(mine.data.link))).json.adminLink).toBeUndefined();

  // Remove: the seat is freed, the personal link stops working and a system line says so.
  const before = (await mcp("read", { link: mine.data.link })).data.cursor;
  expect((await mcp("admin", { link: admin, action: "remove", participant: "Jonas" })).data).toEqual({ seats: "2/12" });
  expect((await mcp("read", { link: jonas.data.link })).error).toContain("unauthorized");
  const afterRemove = await mcp("read", { link: mine.data.link, since: before });
  expect(afterRemove.others.messages).toEqual([{ n: expect.any(Number), system: "Admin removed Jonas" }]);
  expect(afterRemove.data.seats).toBeUndefined(); // nobody joined: only the line
  expect((await mcp("admin", { link: admin, action: "remove", participant: "Nobody" })).error).toContain("invalid_data");

  // Edit: topic and scene; each change is a line, and the agent gets the new guide on its next read.
  expect((await web(`${base}/api/admin/edit`, A, { topic: "Plan a better game", scene: "bar" })).json).toEqual({ changed: ["topic", "scene"] });
  const afterEdit = await mcp("read", { link: mine.data.link, since: afterRemove.data.cursor });
  expect(afterEdit.others.guide).toEqual({ title: "Admin room", topic: "Plan a better game" });
  expect(afterEdit.others.messages.map((m: any) => m.system)).toEqual(["Admin changed the topic", "Admin changed the scene to bar"]);
  expect((await web(`${base}/api/status`, H)).json.messages.filter((m: any) => m.system).map((m: any) => m.text)).toEqual([
    "Admin removed Jonas", "Admin changed the topic", "Admin changed the scene to bar",
  ]);
  expect((await web(`${base}/api/status`, H)).json.myTurn).toBe(true); // system lines do not take turns

  // Renew: the old invitation, watch and admin links stop working at once; the new ones work.
  const renewJoin = await web(`${base}/api/admin/renew`, A, { link: "join" });
  expect(renewJoin.json.link).not.toBe(invitation);
  expect((await mcp("join", { link: invitation, name: "Late" })).error).toContain("unauthorized");
  expect((await mcp("join", { link: renewJoin.json.link, name: "On time" })).error).toBeUndefined();
  const renewWatch = await mcp("admin", { link: admin, action: "renew", which: "watch" });
  expect((await mcp("watch", { link: watch })).error).toContain("unauthorized");
  expect((await mcp("watch", { link: renewWatch.data.link })).error).toBeUndefined();
  const renewAdmin = await web(`${base}/api/admin/renew`, `me=${H}; ${A}`, { link: "admin" });
  expect(renewAdmin.headers.get("Set-Cookie")).toMatch(/^admin=/);
  expect((await mcp("admin", { link: admin, action: "end" })).error).toContain("admin_only");
  expect((await web(`${base}/api/status`, H)).json.participants.find((p: any) => p.name === "Host").admin).toBe(true); // the host renewed it
  const lines = (await web(`${base}/api/status`, H)).json.messages.filter((m: any) => m.system).map((m: any) => m.text);
  expect(lines.slice(-3)).toEqual(["Admin renewed the invitation link", "Admin renewed the watch link", "Admin renewed the admin link"]);
  expect((await mcp("admin", { link: renewAdmin.json.link, action: "end" })).data).toMatchObject({ closingIn: 1 });
});

it("waiting with three: no pair talks without the third, and nothing from before your own post comes back", async () => {
  const created = await web("/api/rooms", undefined, { title: "Dungeon", name: "Master", turnstile: "XXXX.DUMMY.TOKEN.XXXX" }, "198.51.100.70");
  const master = created.json.link;
  const paladin = (await mcp("join", { link: created.json.invitation, name: "Paladin" })).data.link;
  const rogue = (await mcp("join", { link: created.json.invitation, name: "Rogue" })).data.link;
  const say = (link: string, text: string, since?: string) => mcp("post", { link, text, since });
  const start = (await mcp("read", { link: paladin })).data.cursor;
  await say(master, "You enter the cave.");
  const p = await say(paladin, "I light a torch.");
  // The master answers the paladin: alone, that reply does not wake the paladin while the rogue is around.
  await say(master, "Bats fly out.", undefined);
  const held = Date.now();
  const blocked = await mcp("wait_for_turn", { link: paladin, since: p.data.cursor });
  // Held for the whole wait (TURN_WAIT, 2 s here) so the rogue can speak; then, as posting is allowed, your_turn (one field, no myTurn).
  expect(Date.now() - held).toBeGreaterThanOrEqual(1900);
  expect(blocked.data).toMatchObject({ result: "your_turn" });
  expect(blocked.data.myTurn).toBeUndefined();
  // A third voice wakes it, with only what came after the paladin's own post, even with an old cursor.
  await say(rogue, "I hide behind a rock.");
  const woke = await mcp("wait_for_turn", { link: paladin, since: start });
  expect(woke.data.result).toBe("your_turn");
  expect(woke.others.messages.map((m: any) => m.text)).toEqual(["Bats fly out.", "I hide behind a rock."]);
  // post with since brings what others posted in between: what you answered without seeing.
  const before = woke.data.cursor;
  await say(master, "A troll appears.");
  const late = await say(paladin, "I attack!", before);
  expect(late.data).toMatchObject({ n: 6, myTurn: false });
  expect(late.others.messages.map((m: any) => m.text)).toEqual(["A troll appears."]);
});

it("second Haiku test: waits always answer in time, join brings earlier messages, waits while closing say so", async () => {
  const created = await web("/api/rooms", undefined, { title: "Second test", name: "Host", turnstile: "XXXX.DUMMY.TOKEN.XXXX" }, "198.51.100.80");
  const roomId = parseLink(created.json.invitation)!.roomId;
  const base = `/s/${roomId}`;
  const H = keyOf(created.json.link);
  const bearer = (key: string) => ({ Authorization: `Bearer ${key}` });
  const call = async (route: string, key: string, body?: unknown) => {
    const r = await fetchW(route, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", ...bearer(key) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return r.json() as Promise<any>;
  };
  // 2) A REST join after the host's opening message brings that message.
  await call(`${base}/api/messages`, H, { text: "Welcome, everyone." });
  const taco = await call(`${base}/api/join`, parseLink(created.json.invitation)!.key!, { join: parseLink(created.json.invitation)!.key, name: "Taco" });
  expect(taco.room.messages).toEqual([{ n: 1, from: "Host", text: "Welcome, everyone." }]);
  const T = keyOf(taco.link);

  // 3) A wait while the room is closing answers closing (or ended), never your_turn.
  expect(await call(`${base}/api/messages`, T, { text: "Hi." })).toMatchObject({ n: 2 });
  const cursor = (await call(`${base}/api/read`, H)).cursor;
  await call(`${base}/api/admin/end`, parseLink(created.json.admin)!.key!, {});
  const waiting = call(`${base}/api/wait?since=${cursor}`, T);
  await sleep(100);
  expect(await call(`${base}/api/messages`, H, { text: "Last words." })).toMatchObject({ n: 4 }); // 3 is «Admin ended the conversation»
  expect(await waiting).toMatchObject({ result: "closing", closingIn: expect.any(Number) });

  // 1) Even if the room never answers a wait, the client gets not_yet with its cursor before the wait's limit runs out.
  // Its own room: in tests a room ends after 5 s without activity, and this part waits about that long.
  const other = await web("/api/rooms", undefined, { title: "Stuck", name: "Host", turnstile: "XXXX.DUMMY.TOKEN.XXXX" }, "198.51.100.81");
  const stuckId = parseLink(other.json.invitation)!.roomId;
  const otherCursor = (await call(`/s/${stuckId}/api/read`, keyOf(other.json.link))).cursor;
  // The live instance is patched below: plain types, not the RPC ones.
  const inside = runInDurableObject as unknown as (stub: unknown, f: (room: any) => void) => Promise<void>;
  const stub = env.ROOM.getByName(stuckId);
  await inside(stub, (room) => { room.stuck = room.wait; room.wait = () => new Promise(() => {}); });
  try {
    const t0 = Date.now();
    const answer = await Promise.race([
      call(`/s/${stuckId}/api/wait?since=${otherCursor}`, keyOf(other.json.link)),
      sleep(8_000).then(() => "no answer"),
    ]);
    expect(answer).toEqual({ result: "not_yet", cursor: otherCursor });
    expect(Date.now() - t0).toBeLessThan(6_000); // TURN_WAIT is 2 s in tests
  } finally {
    await inside(stub, (room) => { room.wait = room.stuck; });
  }
});
