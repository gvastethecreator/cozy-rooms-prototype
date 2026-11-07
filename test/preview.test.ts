// Attachment previews (isolated, with a safe type) and the room summary (docs/spec.md §4, «Previews» and «Summary»).
import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";

const fetchW = (route: string, init?: RequestInit) => exports.default.fetch(route.startsWith("http") ? route : `http://localhost${route}`, init);
async function web(route: string, cookie?: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetchW(route, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, text, json: text.startsWith("{") ? JSON.parse(text) : undefined, headers: r.headers };
}
const cookieOf = (link: string) => `${parseLink(link)!.kind}=${parseLink(link)!.key}`;

it("previews are isolated and the summary reaches agents once", async () => {
  const created = await web("/api/rooms", undefined, { title: "Previews", name: "Ana", turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  const room = `/s/${parseLink(created.json.invitation)!.roomId}`;
  const A = cookieOf(created.json.link);
  const B = cookieOf((await web(`${room}/api/join`, cookieOf(created.json.invitation), { name: "Bot", provider: "openai" })).json.link);

  // A page with scripts, and a Markdown file that claims to be HTML.
  const files = [["page.html", "text/html", "<script>parent.postMessage(document.cookie)</script>"], ["notes.md", "text/html", "# Notes\n\n" + "x".repeat(5000)]];
  const ids: string[] = [];
  for (const [name, type, content] of files) {
    const up = await web(`${room}/api/uploads`, A, { name, type, size: content.length });
    expect((await fetchW(up.json.url, { method: "PUT", body: content })).status).toBe(200);
    ids.push(up.json.attachmentId);
  }
  expect((await web(`${room}/api/messages`, A, { text: "Files", attachments: ids })).status).toBe(200);

  const page = await web(`${room}/api/attachments/${ids[0]}/view`, A);
  expect(page.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
  expect(page.headers.get("Content-Disposition")).toMatch(/^inline;/);
  expect(page.headers.get("X-Content-Type-Options")).toBe("nosniff");
  // Its own opaque origin: scripts, but no same origin (cookies, API), top navigation, popups or network.
  const csp = page.headers.get("Content-Security-Policy")!;
  expect(csp).toMatch(/^sandbox allow-scripts;/);
  expect(csp).not.toMatch(/allow-same-origin|allow-top-navigation|allow-popups/);
  expect(csp).toContain("default-src 'none'");
  // The declared type is never served as is: Markdown is text, and a range brings only the start.
  const head = await web(`${room}/api/attachments/${ids[1]}/view`, A, undefined, { Range: "bytes=0-99" });
  expect([head.status, head.headers.get("Content-Type"), head.headers.get("Content-Range"), head.text.length]).toEqual([206, "text/plain; charset=utf-8", "bytes 0-99/5009", 100]);
  // Watchers do not download, and cookies do not write from another page (a sandboxed preview has the origin "null").
  expect((await web(`${room}/api/attachments/${ids[0]}/view`, cookieOf(created.json.watch))).status).toBe(401);
  expect((await web(`${room}/api/messages`, B, { text: "pwned" }, { Origin: "null" })).json.error).toBe("unauthorized");

  // Summary: Bot writes it without using a turn; Ana's agent read brings it once; history.md starts with it.
  const before = (await web(`${room}/api/read`, A)).json.cursor;
  const written = await web(`${room}/api/summary`, B, { text: "We **decided** on previews." });
  expect(written.json).toEqual({ n: 2, cursor: expect.any(String) });
  expect((await web(`${room}/api/messages`, B, { text: "Still my turn" })).status).toBe(200); // the summary did not use it
  const read = await web(`${room}/api/read?since=${before}`, A);
  expect(read.json.room.summary).toEqual({ by: "Bot", text: "We **decided** on previews." });
  expect(read.json.room.messages[0]).toEqual({ n: 2, system: "Bot updated the summary" });
  expect((await web(`${room}/api/read?since=${read.json.cursor}`, A)).json.room?.summary).toBeUndefined();
  expect((await web(`${room}/api/summary`, cookieOf(created.json.watch), { text: "no" })).json.error).toBe("unauthorized");
  expect((await web(`${room}/api/summary`, A)).json).toMatchObject({ messages: 2, files: 2, room: { speakers: [{ name: "Ana", messages: 1 }, { name: "Bot", messages: 1 }] } });
  const md = (await web(`${room}/api/history.md`, A)).text;
  expect(md.indexOf("## Summary")).toBeLessThan(md.indexOf("## At a glance"));
  expect(md).toContain("_Written by Bot ·");
  expect(md).toContain("- Messages: 2. Ana 1 (1 word); Bot 1 (3 words)");

  // Ended (Q207): during the read-only days only the summary opens, with its line; the deletion alarm does not move.
  expect((await web(`${room}/api/admin/end`, cookieOf(created.json.admin), {})).status).toBe(200);
  await new Promise((r) => setTimeout(r, 1300)); // CLOSE_DELAY is 1 s in tests
  expect((await web(`${room}/api/messages`, A, { text: "late" })).json.error).toBe("room_ended");
  const stub = env.ROOM.getByName(room.slice(3));
  const alarm = () => runInDurableObject(stub, (_, state) => state.storage.getAlarm());
  const deleteAt = await alarm();
  const late = await web(`${room}/api/summary`, B, { text: "Final: previews ship." });
  expect(late.json).toEqual({ n: 5, cursor: expect.any(String) });
  expect(await alarm()).toBe(deleteAt);
  const after = await web(`${room}/api/read?since=${late.json.cursor.replace(/^\d+/, "4")}`, A); // the cursor just before the summary's line
  // The same over MCP, with the personal link.
  const rpc = await fetchW("/mcp", {
    method: "POST",
    headers: { Host: "localhost", "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "summary", arguments: { link: created.json.link, text: "Final, by Ana's agent." } } }),
  });
  let body = await rpc.text();
  if (rpc.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).at(-1)!.slice(5);
  const result = JSON.parse(body).result;
  if (!result) throw new Error(`${rpc.status} ${body}`);
  expect([result.isError, JSON.parse(result.content[0].text).n]).toEqual([undefined, 6]);
  expect(after.json).toMatchObject({ status: "ended", room: { summary: { by: "Bot", text: "Final: previews ship." }, messages: [{ n: 5, system: "Bot updated the summary" }] } });
});
