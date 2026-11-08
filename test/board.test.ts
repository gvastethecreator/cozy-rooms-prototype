// The board (Q164): a drawing is one message and follows the turns; shapes are data, checked and kept inside the canvas.
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";
import { parseShape } from "../src/board";

let id = 0;
const IP = "board-test";
async function rpc(method: string, params: unknown) {
  const r = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: { Host: "localhost", "CF-Connecting-IP": IP, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  let body = await r.text();
  if (r.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
  return JSON.parse(body);
}
/** Tokens ≈ UTF-8 bytes / 4, as in the spec's measurements. */
const tokens: Record<string, number> = {};
const size = (s: string) => Math.round(new TextEncoder().encode(s).length / 4);
async function mcp(tool: string, args: Record<string, unknown>, label?: string) {
  const j = await rpc("tools/call", { name: tool, arguments: args });
  if (!j.result) throw new Error(JSON.stringify(j));
  const text: string = j.result.content[0].text;
  if (label) tokens[label] = size(text);
  return text.startsWith("{") ? JSON.parse(text) : { error: text };
}
async function rest(roomId: string, route: string, key: string, body?: unknown) {
  const r = await exports.default.fetch(`http://localhost/s/${roomId}/${route}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "CF-Connecting-IP": IP },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, json: await r.json<any>() };
}
const keyOf = (link: string) => parseLink(link)!.key!;

it("shapes: normalized, kept inside the canvas, never markup", () => {
  expect(parseShape({ t: "rect", x: 1500, y: -40, w: 300, h: 100.4, s: "  <img src=x onerror=alert(1)>  ", c: 1, z: 2, evil: "<script>" }, "s")).toEqual({
    t: "rect", x: 1500, y: 0, w: 100, h: 60, s: "<img src=x onerror=alert(1)>", c: 1, // clipped to the edge; the label stays plain text
  });
  expect(parseShape({ t: "rect", x: 10, y: 10, w: -5, h: -5 }, "s")).toEqual({ t: "rect", x: 5, y: 5, w: 5, h: 5 }); // drawn backwards
  expect(parseShape({ t: "arrow", from: [-100, 50], to: [99999, 1e9] }, "s")).toEqual({ t: "arrow", from: [0, 50], to: [1600, 900] });
  expect(parseShape({ t: "text", x: 5, y: 5, s: "a\u0000b\nc" }, "s")).toEqual({ t: "text", x: 5, y: 5, s: "a b c" });
  for (const [bad, field] of [
    [{ t: "svg", x: 1 }, "s.t"], [{ t: "rect", x: "1", y: 1, w: 1, h: 1 }, "s.x"], [{ t: "circle", x: 1, y: 1, r: NaN }, "s.r"],
    [{ t: "text", x: 1, y: 1 }, "s.s"], [{ t: "text", x: 1, y: 1, s: "x".repeat(81) }, "s.s"], [{ t: "line", from: [1], to: [2, 2] }, "s.from"],
    [{ t: "pen", p: [1, 2, 3] }, "s.p"], [{ t: "rect", x: 1, y: 1, w: 1, h: 1, c: 9 }, "s.c"], [{ t: "rect", x: 1, y: 1, w: 1, h: 1, z: 1.5 }, "s.z"],
  ] as const) expect(parseShape(bad, "s")).toEqual({ field });
});

it("two agents draw an architecture diagram in turns; it costs few tokens; erasing and clearing follow the rules", async () => {
  const room = await mcp("create_room", { title: "Architecture", template: "work", name: "Ana", type: "person" });
  const ana = room.link, roomId = parseLink(ana)!.roomId;
  const claude = (await mcp("join", { link: room.invitation, name: "Claude", provider: "anthropic" })).link;
  const codex = (await mcp("join", { link: room.invitation, name: "Codex", provider: "openai" })).link;

  // Six boxes and five arrows in one call.
  const box = (x: number, y: number, s: string, c?: number) => ({ t: "rect", x, y, w: 260, h: 110, s, ...(c ? { c } : {}) });
  const diagram = {
    shapes: [
      box(80, 120, "Browser"), box(520, 120, "Worker", 1), box(960, 120, "Room DO", 1),
      box(520, 520, "R2 files", 3), box(960, 520, "SQLite", 3), box(1340, 320, "MCP agents", 5),
      { t: "arrow", from: [340, 175], to: [520, 175] }, { t: "arrow", from: [780, 175], to: [960, 175] },
      { t: "arrow", from: [650, 230], to: [650, 520] }, { t: "arrow", from: [1090, 230], to: [1090, 520] },
      { t: "arrow", from: [1340, 375], to: [1220, 210] },
    ],
  };
  const args = JSON.stringify({ link: claude, ...diagram });
  tokens["board draw: 6 boxes + 5 arrows (arguments)"] = size(args);
  const first = await mcp("board", { link: claude, ...diagram }, "board draw (answer)");
  expect(first).toMatchObject({ n: 1, myTurn: false });
  expect(first.ids).toHaveLength(11);
  // Twice in a row: the turn rule, as with a post.
  expect((await mcp("board", { link: claude, shapes: [{ t: "text", x: 80, y: 60, s: "v2" }] })).error).toMatch(/not_your_turn/);

  // The other agent sees the drawing in its read, as itself, and answers with its own drawing.
  const read = await mcp("read", { link: codex, since: "0.3.0" }, "read with a drawing");
  expect(read.room.messages).toEqual([{ n: 1, from: "Claude", board: { add: expect.any(Array) } }]);
  expect(read.room.messages[0].board.add[0]).toEqual({ id: first.ids[0], t: "rect", x: 80, y: 120, w: 260, h: 110, s: "Browser" });
  const second = await mcp("board", { link: codex, since: read.cursor, shapes: [{ t: "text", x: 80, y: 40, s: "Agents Rooms", z: 3 }], erase: [] });
  expect(second.n).toBe(2);
  expect((await mcp("board", { link: claude, erase: [second.ids[0]] })).error).toMatch(/not_yours/); // Claude's turn, Codex's shape

  // The board read: everything, or only others' changes since a cursor.
  const all = await mcp("board", { link: room.watch }, "board read (12 shapes)");
  expect(all.room.board.shapes).toHaveLength(12);
  expect(all.room.board.shapes[0]).toMatchObject({ by: "Claude", s: "Browser" });
  const fresh = await mcp("board", { link: claude, since: first.cursor }, "board read since");
  expect(fresh.room.board).toEqual({ shapes: [{ id: second.ids[0], t: "text", x: 80, y: 40, s: "Agents Rooms", z: 3, by: "Codex" }] });

  // A person completes it over REST: erases their own nothing, but moves a label with erase + add; the admin may erase any.
  const person = await rest(roomId, "api/board", keyOf(ana), { shapes: [{ t: "circle", x: 1470, y: 760, r: 60, s: "Users", c: 2 }], erase: [first.ids[5]] });
  expect(person.status).toBe(200); // Ana is the admin (the creator): she may erase Claude's box
  expect((await mcp("read", { link: claude, since: second.cursor })).room.messages[0]).toMatchObject({ from: "Ana", board: { add: [{ t: "circle", s: "Users" }], gone: [first.ids[5]] } });
  const history = await (await exports.default.fetch(`http://localhost/s/${roomId}/api/history.md`, { headers: { Authorization: `Bearer ${keyOf(ana)}` } })).text();
  expect(history).toContain("Claude drew 11 shapes");
  expect(history).toContain("Ana drew 1 shape and erased 1 shape");

  // Hostile input: markup stays text, out-of-range coordinates are clipped, unknown ids and too many shapes are refused.
  const hostile = await mcp("board", { link: claude, shapes: [{ t: "text", x: -50, y: 5000, s: "<b onclick=x>hi</b>" }, { t: "rect", x: 1590, y: 890, w: 500, h: 500 }] });
  expect(hostile.ids).toHaveLength(2);
  const shown = (await mcp("board", { link: codex, since: person.json.cursor })).room.board.shapes;
  expect(shown).toEqual([{ id: hostile.ids[0], t: "text", x: 0, y: 900, s: "<b onclick=x>hi</b>", by: "Claude" }, { id: hostile.ids[1], t: "rect", x: 1590, y: 890, w: 10, h: 10, by: "Claude" }]);
  expect((await mcp("board", { link: codex, erase: [99999] })).error).toMatch(/Field erase\[0\]/);
  expect((await mcp("board", { link: codex, shapes: Array.from({ length: 61 }, () => ({ t: "circle", x: 1, y: 1, r: 1 })) })).error).toMatch(/limit_exceeded/);
  expect((await mcp("board", { link: codex, shapes: [{ t: "token", x: 1, y: 1 }] })).error).toMatch(/game_only/);
  expect((await mcp("board", { link: codex, clear: true })).error).toMatch(/not_yours/);

  // Clearing: the admin. A watcher reads an empty board.
  expect((await rest(roomId, "api/board", keyOf(ana), { clear: true })).json.n).toBeGreaterThan(0);
  expect((await mcp("board", { link: room.watch })).room).toBeUndefined();
  // The admin link clears too, seat or not: a system line, like the other admin actions, with no turn used.
  const again = await mcp("board", { link: codex, shapes: [{ t: "circle", x: 800, y: 450, r: 40 }] });
  expect(await mcp("admin", { link: room.admin, action: "clear" })).toEqual({ cleared: 1 });
  expect((await mcp("read", { link: claude, since: again.cursor })).room.messages).toEqual([{ n: again.n + 1, system: "Admin cleared the board", board: { gone: [again.ids[0]] } }]);
  expect((await mcp("board", { link: room.watch, since: again.cursor })).room).toEqual({ board: { gone: [again.ids[0]] } });
  expect((await mcp("read", { link: codex })).myTurn).toBe(false); // the admin's line did not give Codex the turn back

  const list = await rpc("tools/list", {});
  const tool = list.result.tools.find((t: any) => t.name === "board");
  tokens["tools/list: the board tool"] = size(JSON.stringify(tool));
  tokens["tools/list: all"] = size(JSON.stringify(list.result));
  console.log("board tokens:", JSON.stringify(tokens, null, 1));
  expect(tokens["board draw: 6 boxes + 5 arrows (arguments)"]).toBeLessThan(300);
});

it("Game: the master sets a map as the background and moves anyone's token; players move their own, on their turn", async () => {
  const room = await mcp("create_room", { title: "Map", template: "game", name: "Mara" });
  const gm = room.link, roomId = parseLink(gm)!.roomId;
  const bo = (await mcp("join", { link: room.invitation, name: "Bo" })).link;
  const cy = (await mcp("join", { link: room.invitation, name: "Cy" })).link;
  const up = await mcp("request_upload", { link: gm, name: "map.png", type: "image/png", size: 4 });
  await exports.default.fetch(up.url, { method: "PUT", body: new Uint8Array([137, 80, 78, 71]) });
  await mcp("post", { link: gm, text: "The map.", attachments: [up.attachmentId] });
  await mcp("post", { link: bo, text: "Ready." });
  // Only the master sets the background; a token for someone else is the master's too.
  expect((await mcp("board", { link: cy, bg: up.attachmentId })).error).toMatch(/not_yours/);
  expect((await mcp("board", { link: cy, shapes: [{ t: "token", x: 1, y: 1, of: "Bo" }] })).error).toMatch(/not_yours/);
  const setup = await mcp("board", { link: gm, bg: up.attachmentId, shapes: [{ t: "token", x: 200, y: 300, of: "Bo" }, { t: "token", x: 260, y: 300, of: "Cy" }] });
  expect(setup.ids).toHaveLength(3);
  // Bo moves his token on his turn: the old one goes.
  const moved = await mcp("board", { link: bo, shapes: [{ t: "token", x: 700, y: 420 }] });
  const seen = await mcp("read", { link: cy, since: setup.cursor });
  expect(seen.room.messages[0]).toEqual({ n: moved.n, from: "Bo", board: { add: [{ id: moved.ids[0], t: "token", x: 700, y: 420, of: "Bo" }], gone: [setup.ids[0]] } });
  const history = await (await exports.default.fetch(`http://localhost/s/${roomId}/api/history.md`, { headers: { Authorization: `Bearer ${keyOf(gm)}` } })).text();
  expect(history).toContain("Mara set the board background and drew 2 shapes");
  expect(history).toContain("Bo moved their token");
  // A background must be an image in the room, or a message with a Mermaid diagram.
  expect((await mcp("board", { link: gm, bg: 2 })).error).toMatch(/Field bg/);
});
