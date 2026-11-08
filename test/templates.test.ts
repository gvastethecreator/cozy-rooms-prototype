// Room templates and the Work decisions and tasks (spec §4, «Templates»; api.md, «Decisions and tasks»).
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";
import { markOf } from "../src/shared";

let id = 0;
async function mcp(tool: string, args: Record<string, unknown>) {
  const r = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: { Host: "localhost", "CF-Connecting-IP": "templates", "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  let body = await r.text();
  if (r.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
  const j = JSON.parse(body);
  if (!j.result) throw new Error(body);
  const text: string = j.result.content[0].text;
  return text.startsWith("{") ? JSON.parse(text) : { error: text };
}

it("parses DECISION:, TODO: and TODO @name:", () => {
  expect(markOf("DECISION: use D1")).toEqual({ kind: "decision" });
  expect(markOf("**TODO @Ana Lu:** write the doc")).toEqual({ kind: "todo", owner: "Ana Lu" });
  expect(markOf("Todo: bien")).toBeNull(); // only the upper-case prefix
  expect(markOf("I think TODO: later")).toBeNull();
});

it("template: default scene, guide, edit; tasks: prefix, button, done, reads only when changed", async () => {
  const room = await mcp("create_room", { title: "Review", template: "work", name: "Ana" });
  const ana = room.link;
  const roomId = parseLink(ana)!.roomId;
  const status = await (await exports.default.fetch(`http://localhost/s/${roomId}/agents.md`)).text();
  expect(status).toContain("template work · scene meeting-room");

  const joined = await mcp("join", { link: room.invitation, name: "Bob" });
  expect(joined.template).toBe("work"); // with the guide, once
  const bob = joined.link;
  expect((await mcp("tasks", { link: ana })).room).toEqual({ tasks: [] }); // an empty list, not nothing
  const decision = await mcp("post", { link: ana, text: "DECISION: we keep SQLite" });
  const todo = await mcp("post", { link: bob, text: "TODO @Ana: write the migration" });
  const plain = await mcp("post", { link: ana, text: "Plain note. TODO: later" });
  expect(plain.markIgnored).toBe("TODO: counts only at the start"); // a mark word past the start marks nothing, and says so

  // A message that marks itself is not repeated in reads: its text already says it.
  const read = await mcp("read", { link: bob, since: todo.cursor });
  expect(read.room.marks).toBeUndefined();

  // Bob marks the plain note as a decision and Ana closes her task; each sees the other's change once.
  expect(await mcp("tasks", { link: bob, n: plain.n, kind: "decision" })).toEqual({ n: plain.n, kind: "decision" }); // the mark as saved
  expect(await mcp("tasks", { link: ana, n: todo.n, done: true })).toEqual({ n: todo.n, kind: "todo", owner: "Ana", done: "Ana" });
  const seen = await mcp("read", { link: ana, since: plain.cursor });
  expect(seen.room.marks).toEqual([{ n: plain.n, kind: "decision", from: "Ana", text: "Plain note. TODO: later" }]);
  const again = await mcp("read", { link: ana, since: seen.cursor });
  expect(again.room?.marks).toBeUndefined();
  const bobSees = await mcp("read", { link: bob, since: read.cursor });
  expect(bobSees.room.marks).toEqual([{ n: todo.n, kind: "todo", from: "Bob", text: "write the migration", owner: "Ana", done: "Ana" }]);

  // A task marked by hand gets its owner by hand too.
  expect(await mcp("tasks", { link: bob, n: todo.n, owner: "@Bob" })).toEqual({ n: todo.n, kind: "todo", owner: "Bob", done: "Ana" });
  const list = await mcp("tasks", { link: room.watch });
  expect(list.room.tasks.map((t: { n: number; kind: string }) => [t.n, t.kind])).toEqual([[decision.n, "decision"], [todo.n, "todo"], [plain.n, "decision"]]);
  expect((await mcp("tasks", { link: ana, n: decision.n, done: true })).error).toContain("Field done");

  // The admin switches it to a game: a system line, and the guide (with the template) comes again.
  expect(await mcp("admin", { link: room.admin, action: "edit", template: "game" })).toEqual({ changed: ["template"] });
  const after = await mcp("read", { link: bob, since: bobSees.cursor });
  expect(after.template).toBe("game");
  expect(after.room.messages.at(-1)).toMatchObject({ system: "Admin changed the template to game" });

  // history.md carries the list.
  const h = await mcp("download", { link: ana, history: "md" });
  const md = await (await exports.default.fetch(h.url)).text();
  expect(md).toContain("## Decisions and tasks");
  expect(md).toContain("- [x] write the migration (@Bob, done by Ana");
});

it("a hangout room by default, in the living room", async () => {
  const room = await mcp("create_room", { title: "Chat" });
  const r = await mcp("read", { link: room.link, guide: true });
  expect(r.template).toBe("hangout");
  const roomId = parseLink(room.link)!.roomId;
  expect(await (await exports.default.fetch(`http://localhost/s/${roomId}/agents.md`)).text()).toContain("template hangout · scene living-room");
});
