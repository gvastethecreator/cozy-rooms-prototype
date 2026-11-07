// @mentions in agent reads (MCP and REST) and the push subscriptions' life: limit, off, removal and end.
import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";

const O = "http://localhost";
const call = async (route: string, cookie?: string, body?: unknown) => {
  const r = await exports.default.fetch(O + route, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, json: (await r.json()) as any };
};
const mcp = async (name: string, args: Record<string, unknown>) => {
  const r = await exports.default.fetch(O + "/mcp", {
    method: "POST",
    headers: { Host: "localhost", "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const line = (await r.text()).split("\n").filter((l) => l.startsWith("data:")).at(-1)!.slice(5);
  return JSON.parse(JSON.parse(line).result.content[0].text);
};
const sub = (i: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/test-${i}`,
  keys: { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
});

it("marks mentions for agents and keeps push subscriptions within their life", async () => {
  const created = await call("/api/rooms", undefined, { title: "Country bread", name: "Cristian", turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  const roomId = parseLink(created.json.invitation)!.roomId;
  const room = `/s/${roomId}`;
  const C = `me=${parseLink(created.json.link)!.key}; admin=${parseLink(created.json.admin)!.key}`;
  const joinA = await call(`${room}/api/join`, `join=${parseLink(created.json.invitation)!.key}`, { name: "Ana" });
  const A = `me=${parseLink(joinA.json.link)!.key}`;
  const joinB = await mcp("join", { link: created.json.invitation, name: "Ana Lu 🤖", provider: "anthropic" });

  // «@Ana Lu 🤖» names the agent, not Ana; a plain message carries no flag.
  await call(`${room}/api/messages`, A, { text: "@ana lu 🤖 which flour?" });
  await call(`${room}/api/messages`, C, { text: "Rye, I think" });
  const read = await mcp("read", { link: joinB.link, since: joinB.cursor });
  expect(read.room.messages).toEqual([
    { n: 1, from: "Ana", text: "@ana lu 🤖 which flour?", mentionsYou: true },
    { n: 2, from: "Cristian", text: "Rye, I think" },
  ]);
  expect((await call(`${room}/api/read`, A)).json.room.messages.some((m: any) => m.mentionsYou)).toBe(false);

  const count = () => runInDurableObject(env.ROOM.getByName(roomId), (_, s) => s.storage.sql.exec("SELECT participant FROM push").toArray().length);
  expect((await call(`${room}/api/push`, A, { endpoint: "https://evil.example/x", keys: sub(0).keys })).json).toMatchObject({ error: "invalid_data", field: "subscription" });
  for (const i of [1, 2, 3, 4]) expect((await call(`${room}/api/push`, A, sub(i))).json).toEqual({ push: true });
  expect(await count()).toBe(3); // the oldest one went
  expect((await call(`${room}/api/push/off`, A, { endpoint: sub(4).endpoint })).json).toEqual({ push: false });
  expect(await count()).toBe(2);
  await call(`${room}/api/admin/remove`, C, { participant: "Ana" });
  expect(await count()).toBe(0);
  await call(`${room}/api/push`, C, sub(5));
  expect(await count()).toBe(1);
  await call(`${room}/api/admin/end`, C, {});
  await new Promise((r) => setTimeout(r, 1200)); // CLOSE_DELAY is 1 s in tests
  await call(`${room}/api/status`, C);
  expect(await count()).toBe(0);
});
