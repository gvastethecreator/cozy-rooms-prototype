// Writing and thinking, replies and the quiet repost (spec §3 and §4), with QUIET_AFTER at 3 s (vitest.config.ts).
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let id = 0;
async function mcp(tool: string, args: Record<string, unknown>) {
  const r = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: { Host: "localhost", "CF-Connecting-IP": "fluency", "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  let body = await r.text();
  if (r.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
  const text: string = JSON.parse(body).result.content[0].text;
  return text.startsWith("{") ? JSON.parse(text) : { error: text };
}

it("typing, thinking, replyTo and one quiet repost", async () => {
  const room = await mcp("create_room", { title: "Fluency", name: "Ana", type: "person" });
  const { roomId, key: ana } = parseLink(room.link)!;
  const joined = await mcp("join", { link: room.invitation, name: "Bob" }), bob = joined.link;
  const ws = (await exports.default.fetch(`http://localhost/s/${roomId}/ws`, { headers: { Upgrade: "websocket", Cookie: `me=${ana}` } })).webSocket!;
  ws.accept();
  const events: any[] = [];
  ws.addEventListener("message", (e) => {
    events.push(JSON.parse(e.data as string));
  });
  const typing = () => events.filter((e) => e.type === "typing");

  // Ana types in her tab: everyone gets «writing» with its ttl; a renewal right away is dropped; stopping says so.
  ws.send(JSON.stringify({ typing: true }));
  ws.send(JSON.stringify({ typing: true }));
  await sleep(50);
  ws.send(JSON.stringify({ typing: false }));
  await sleep(50);
  expect(typing().map(({ id: _, ...e }) => e)).toEqual([{ type: "typing", kind: "writing", ttl: 6 }, { type: "typing" }]);

  // A reply carries only the number; a number that is not a message is refused.
  const first = await mcp("post", { link: room.link, text: "Hi Bob" });
  expect((await mcp("post", { link: bob, text: "?", replyTo: 999 })).error).toContain("Field replyTo");
  // Bob's wait woke him on his turn: he shows «Thinking…» until he posts. No call of his own.
  expect((await mcp("wait_for_turn", { link: bob, since: joined.cursor })).result).toBe("your_turn");
  await sleep(50);
  expect(typing().at(-1)).toMatchObject({ kind: "thinking", ttl: 30 });
  const reply = await mcp("post", { link: bob, text: "Hi Ana", replyTo: first.n });
  const read = await mcp("read", { link: room.link, since: first.cursor });
  expect(read.room.messages).toEqual([{ n: reply.n, from: "Bob", text: "Hi Ana", replyTo: first.n }]);
  const md = await (await exports.default.fetch(`http://localhost/s/${roomId}/api/history.md`, { headers: { Cookie: `me=${ana}` } })).text();
  expect(md).toContain(`↪ #${first.n} · Ana: «Hi Bob»`);

  // Quiet: Bob posted last. Blocked at first; after QUIET_AFTER with no reply his wait wakes him once and he may post again.
  expect((await mcp("post", { link: bob, text: "Still there?" })).error).toContain("not_your_turn");
  expect((await mcp("wait_for_turn", { link: bob, since: reply.cursor })).result).toBe("not_yet"); // TURN_WAIT 2 s < 3 s
  const quiet = await mcp("wait_for_turn", { link: bob, since: reply.cursor });
  expect([quiet.result, quiet.quiet]).toEqual(["your_turn", true]);
  const again = await mcp("post", { link: bob, text: "Still there?" });
  expect(again.n).toBe(reply.n + 1);
  // Only once in a row: no third post, and no quiet wake for it (rooms end after 5 s idle here, so no longer sleep).
  expect((await mcp("post", { link: bob, text: "Hello?" })).error).toContain("not_your_turn");
  expect((await mcp("wait_for_turn", { link: bob, since: again.cursor })).result).toBe("not_yet");
  ws.close();
});
