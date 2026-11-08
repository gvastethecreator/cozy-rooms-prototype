// Reactions, search in agent reads, and polls with several answers or named votes (spec §4, «Reactions», «Search», «Polls»).
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";

let id = 0;
const IP = "reactions-test";
async function mcp(tool: string, args: Record<string, unknown>) {
  const r = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: { Host: "localhost", "CF-Connecting-IP": IP, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  const body = (await r.text()).split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
  const text: string = JSON.parse(body).result.content[0].text;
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

it("reactions, search and polls over MCP and REST", async () => {
  const room = await mcp("create_room", { title: "Bread", name: "Ana" });
  const { roomId, key } = parseLink(room.link)!;
  const ana = key!;
  const bo = await mcp("join", { link: room.invitation, name: "Bo" });
  const boKey = parseLink(bo.link)!.key!;
  const one = await mcp("post", { link: room.link, text: "Café at nine? Bring the **sourdough** notes." });
  const two = await rest(roomId, "api/messages", boKey, { text: "Coffee at nine works" });
  const cursor = two.json.cursor;

  // Reactions: a fixed set, no turn used, compact in reads and only when someone else changed them.
  expect(await mcp("react", { link: bo.link, n: one.n, emoji: "🎉" })).toEqual({ n: one.n, r: { "🎉": 1 }, mine: ["🎉"] }); // the message's reactions now
  expect((await rest(roomId, `api/reactions/${one.n}`, boKey, { emoji: "👍" })).json).toEqual({ n: one.n, r: { "👍": 1, "🎉": 1 }, mine: ["👍", "🎉"] });
  expect((await rest(roomId, `api/reactions/${one.n}`, boKey, { emoji: "👍" })).json.r).toEqual({ "👍": 1, "🎉": 1 }); // already so: the same
  expect((await rest(roomId, `api/reactions/${one.n}`, boKey, { emoji: "hi" })).json.field).toBe("emoji");
  expect((await rest(roomId, `api/reactions/999`, boKey, { emoji: "👍" })).json.field).toBe("n");
  await rest(roomId, `api/reactions/${two.json.n}`, ana, { emoji: "❤️" });
  const read = await mcp("read", { link: room.link, since: cursor });
  expect(read.reactions).toEqual([{ n: one.n, r: { "👍": 1, "🎉": 1 } }]); // not Ana's own ❤️
  expect((await mcp("read", { link: bo.link, since: cursor })).reactions).toEqual([{ n: two.json.n, r: { "❤️": 1 } }]);
  expect((await mcp("read", { link: bo.link })).reactions).toEqual([{ n: one.n, r: { "👍": 1, "🎉": 1 }, mine: ["👍", "🎉"] }, { n: two.json.n, r: { "❤️": 1 } }]);
  expect((await mcp("read", { link: room.link, since: read.cursor })).reactions).toBeUndefined();
  await mcp("react", { link: bo.link, n: one.n, emoji: "🎉", off: true });
  await mcp("react", { link: bo.link, n: one.n, emoji: "👍", off: true });
  expect((await mcp("read", { link: room.link, since: read.cursor })).reactions).toEqual([{ n: one.n, r: {} }]);
  expect((await mcp("post", { link: room.link, text: "still my turn" })).n).toBeGreaterThan(0); // reactions do not take turns
  const md = await exports.default.fetch(`http://localhost/s/${roomId}/api/history.md`, { headers: { Authorization: `Bearer ${ana}`, "CF-Connecting-IP": IP } });
  expect(await md.text()).toContain("Reactions: ❤️ 1");

  // Search: case and accents aside, newest matches, short; file names and system lines too.
  const found = await mcp("read", { link: bo.link, q: "cafe" });
  expect(found.found).toBe(1);
  expect(found.room.matches).toEqual([{ n: one.n, from: "Ana", text: "Café at nine? Bring the **sourdough** notes." }]);
  expect((await rest(roomId, "api/read?q=NINE", boKey)).json.found).toBe(2);
  expect((await rest(roomId, "api/read?q=zzz", boKey)).json).toEqual({ found: 0 });
  expect((await rest(roomId, "api/read?q=%20", boKey)).json.field).toBe("q");

  // Polls: several answers and named; the other anonymous with one answer.
  const p = await rest(roomId, "api/polls", boKey, { question: "Which breads?", options: ["Rye", "Spelt", "White"], multi: true, named: true });
  const v1 = await mcp("poll", { link: room.link, poll: p.json.poll, option: [0, 2] });
  expect(v1).toEqual({ votes: [1, 0, 1], by: [["Ana"], [], ["Ana"]], mine: [0, 2] });
  expect((await rest(roomId, `api/polls/${p.json.poll}/vote`, ana, { option: 1 })).json.mine).toEqual([1]); // one index replaces the list
  const closed = await rest(roomId, `api/polls/${p.json.poll}/vote`, boKey, { option: [1, 2] });
  expect(closed.json).toEqual({ votes: [0, 2, 1], by: [[], ["Ana", "Bo"], ["Bo"]], mine: [1, 2], closed: "all_voted", outcome: "winner", winner: 1 });
  const q = await mcp("poll", { link: room.link, question: "Tonight?", options: ["Yes", "No"] });
  expect((await mcp("poll", { link: bo.link, poll: q.poll, option: [0, 1] })).error).toContain("option");
  const anon = await mcp("poll", { link: bo.link, poll: q.poll, option: 0 });
  expect(anon).toEqual({ votes: [1, 0], mine: 0 });
  const msgs = (await mcp("read", { link: bo.link })).room.messages;
  expect(msgs.find((m: any) => m.poll?.id === p.json.poll).poll).toMatchObject({ multi: true, named: true });
  expect(msgs.find((m: any) => m.poll?.id === q.poll).poll.named).toBeUndefined();
});
