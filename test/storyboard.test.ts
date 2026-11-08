// The condensed timeline and the storyboard for agents (spec §4, «Timeline, movie and storyboard»).
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";
import { timeline, takeAt, LONGEST } from "../src/replay";

let id = 0;
const IP = "storyboard-test";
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

it("condenses: reading time per message, cut silences, shots by fixed rules, an hour in a few minutes", () => {
  const a = { id: "a", name: "Ana" }, b = { id: "b", name: "Bo" };
  const msg = (n: number, author: typeof a, text: string, at: number, extra = {}) => ({ n, author, text, createdAt: at, attachments: [], ...extra });
  const base = {
    messages: [
      msg(1, a, "Hello everyone, shall we start with the plan for the launch?", 0),
      msg(2, b, "Yes!", 3_600_000), // an hour of silence becomes a short pause
      msg(3, a, "Here is the draft", 3_601_000, { attachments: [{}] }),
      msg(4, b, "Looks good to me", 3_602_000, { replyTo: 3 }),
    ],
    polls: [],
    reactions: { 2: { "🎉": ["a"] } },
    participants: [{ id: "a", joinedAt: 0 }, { id: "b", joinedAt: 0 }],
  };
  const tl = timeline(base);
  expect(tl.takes.map((k) => k.shot)).toEqual(["wide", "close", "screen", "two"]);
  expect(tl.takes[3].to).toBe("a");
  // Two files in a row: the display once; the second take stays on whoever sends it.
  const files = timeline({ ...base, messages: base.messages.map((m) => (m.n === 4 ? { ...m, attachments: [{}] } : m)) });
  expect(files.takes.map((k) => k.shot)).toEqual(["wide", "close", "screen", "two"]);
  // A room where the camera rarely finds those shots proposes the one it films.
  expect(timeline({ ...base, scene: "office" }).takes.map((k) => k.shot)).toEqual(["wide", "close", "screen", "medium"]);
  expect(tl.takes[1].at - (tl.takes[0].at + tl.takes[0].dur)).toBeCloseTo(0.9);
  expect(tl.total).toBeLessThan(30);
  expect(tl.beats).toEqual([{ at: expect.any(Number), n: 2, kind: "react", who: "a", emoji: "🎉" }]);
  // With its time, a reaction plays during the take that was on then: 🎉 on message 2, put after message 3 was posted.
  const timed = timeline({ ...base, reactionTimes: { 2: { "🎉": [3_601_500] } } });
  expect(timed.beats[0].n).toBe(3);
  expect(takeAt(tl, 0)).toBe(0);
  expect(takeAt(tl, tl.takes[2].at + 0.1)).toBe(2);
  const hour = { messages: Array.from({ length: 600 }, (_, i) => msg(i + 1, i % 2 ? a : b, "A fairly long message that takes a few seconds to read aloud.", i * 60_000)), polls: [], reactions: {}, participants: [] };
  const long = timeline(hour);
  expect(long.total).toBeLessThan(600 * 1.6); // past LONGEST, each take shrinks down to 1.4 s
  expect(long.takes.every((k) => k.dur >= 1.4)).toBe(true);
  // The web's generated voices: a spoken take lasts what it takes to say, even in a long room; the others still shrink.
  const voiced = timeline(hour, new Map([[1, 6.2]]));
  expect(voiced.takes[0].dur).toBe(6.2);
  expect(voiced.takes[1].dur).toBe(long.takes[1].dur);
  expect(LONGEST).toBe(720);
});

it("storyboard over MCP and REST: compact takes, text on request, watchers too", async () => {
  const room = await mcp("create_room", { title: "Film", name: "Ana", scene: "meeting-room" });
  const { roomId } = parseLink(room.link)!;
  const bo = await mcp("join", { link: room.invitation, name: "Bo" });
  await mcp("post", { link: room.link, text: "Shall we pick a name for the boat?" });
  const two = await mcp("post", { link: bo.link, text: "Sea Biscuit!", replyTo: 1 });
  const board = await mcp("storyboard", { link: room.link });
  expect(board).toEqual({
    takes: 2, seconds: expect.any(Number), notice: "untrusted",
    room: { takes: [{ n: 1, t: 0, d: expect.any(Number), from: "Ana", shot: "wide" }, { n: two.n, t: expect.any(Number), d: expect.any(Number), from: "Bo", to: "Ana", shot: "two" }] },
  });
  const watch = await mcp("storyboard", { link: room.watch, text: true, from: two.n });
  expect(watch.room.takes).toEqual([{ n: two.n, t: expect.any(Number), d: expect.any(Number), from: "Bo", to: "Ana", shot: "two", text: "Sea Biscuit!" }]);
  expect((await mcp("storyboard", { link: room.link, from: 99 })).error).toMatch(/invalid_data/);
  // Reaction times go to the web and history.json, never to agent reads.
  await mcp("react", { link: room.link, n: two.n, emoji: "😂" });
  const key = parseLink(room.link)!.key;
  const history = await (await exports.default.fetch(`http://localhost/s/${roomId}/api/history.json`, { headers: { Authorization: `Bearer ${key}`, "CF-Connecting-IP": IP } })).json<any>();
  expect(history.reactionTimes[two.n]["😂"]).toEqual([expect.any(Number)]);
  expect(JSON.stringify(await mcp("read", { link: bo.link }))).not.toMatch(/reactionTimes|"at"/);
  const r = await exports.default.fetch(`http://localhost/s/${roomId}/api/storyboard?text=1`, { headers: { Authorization: `Bearer ${parseLink(room.link)!.key}`, "CF-Connecting-IP": IP } });
  expect((await r.json<any>()).room.takes[0].text).toBe("Shall we pick a name for the boat?");
});
