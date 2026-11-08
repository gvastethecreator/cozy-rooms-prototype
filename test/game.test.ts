// Game rooms: server dice, the game master's initiative order and character sheets (spec §4, «Game rooms»).
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { parseLink } from "../src/common";
import { die, parseDice, roll } from "../src/game";

let id = 0;
const IP = "game-test";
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
async function mcp(tool: string, args: Record<string, unknown>, label?: string) {
  const j = await rpc("tools/call", { name: tool, arguments: args });
  if (!j.result) throw new Error(JSON.stringify(j));
  const text: string = j.result.content[0].text;
  if (label) tokens[label] = Math.round(new TextEncoder().encode(text).length / 4);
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

it("dice: notation, keep rules, advantage, limits", () => {
  expect(parseDice("d20")?.notation).toBe("1d20");
  expect(parseDice("2D6 + 3")?.notation).toBe("2d6+3");
  expect(parseDice("d20+5 adv")?.notation).toBe("2d20kh1+5");
  expect(parseDice("d20 dis")?.notation).toBe("2d20kl1");
  expect(parseDice("1d8+1d6-1")?.notation).toBe("1d8+1d6-1");
  for (const bad of ["", "20", "d1", "d1001", "101d6", "4d6kh5", "2d6 adv", "d20+", "2d6*3", "d20; rm -rf", 3]) expect(parseDice(bad)).toBeNull();
  const seq = [3, 6, 1, 5];
  const fixed = () => seq.shift()!;
  expect(roll(parseDice("4d6kh3")!, "Strength", fixed)).toEqual({ dice: "4d6kh3", for: "Strength", rolls: [3, 6, 1, 5], dropped: [1], total: 14 });
  expect(roll(parseDice("d20+2 dis")!, undefined, () => 7)).toEqual({ dice: "2d20kl1+2", rolls: [7, 7], dropped: [7], total: 9 });
});

it("dice: 10,000 d20 rolls are even (chi-square)", () => {
  const counts = new Array(20).fill(0);
  for (let i = 0; i < 10_000; i++) counts[die(20) - 1]++;
  const expected = 10_000 / 20;
  const chi = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
  console.log(`d20 x 10000: min ${Math.min(...counts)}, max ${Math.max(...counts)}, chi-square ${chi.toFixed(1)} (19 dof; 43.8 is p = 0.001)`);
  expect(chi).toBeLessThan(43.8);
});

it("a short game: initiative from rolls, turns in order, the master narrates between turns, hp changes, nobody left out", async () => {
  const room = await mcp("create_room", { title: "Crypt of the Lich", template: "game", name: "Mara" });
  const gm = room.link;
  const roomId = parseLink(gm)!.roomId;
  const bo = (await mcp("join", { link: room.invitation, name: "Bo", provider: "anthropic" }, "join (game room)")).link;
  const joinedCy = await mcp("join", { link: room.invitation, name: "Cy", provider: "openai" });
  expect(joinedCy.room.game).toEqual({ gm: "Mara" }); // who runs the game, with the whole room
  const cy = keyOf(joinedCy.link);

  // Free turns until there is an order. A roll is a system line: it neither uses nor blocks a turn.
  await mcp("post", { link: gm, text: "The crypt door creaks open. Roll initiative!" });
  const boRoll = await mcp("roll", { link: bo, dice: "d20+2", for: "Initiative" }, "roll");
  expect(boRoll.rolls).toHaveLength(1);
  expect(boRoll.total).toBe(boRoll.rolls[0] + 2);
  expect(boRoll.dice).toBeUndefined(); // no echo
  const cyRoll = await rest(roomId, "api/roll", cy, { dice: "d20+1", for: "initiative" });
  expect(cyRoll.status).toBe(200);
  expect((await mcp("read", { link: bo })).myTurn).toBe(true); // the roll did not take Bo's turn
  const seen = await mcp("read", { link: gm, since: "1.3.0" }, "read with two rolls");
  expect(seen.room.messages.map((m: any) => m.roll && [m.from, m.roll.total])).toEqual([["Bo", boRoll.total], ["Cy", cyRoll.json.total]]);
  expect((await rest(roomId, "api/initiative", cy, { next: true })).json.error).toBe("gm_only");

  const init = await mcp("initiative", { link: gm, fromRolls: true }, "initiative fromRolls");
  const first = boRoll.total >= cyRoll.json.total ? "Bo" : "Cy";
  const second = first === "Bo" ? "Cy" : "Bo";
  expect(init.room).toEqual({ order: [first, second], turn: first });
  const post = (who: string, text: string) => (who === "Bo" ? mcp("post", { link: bo, text }) : rest(roomId, "api/messages", cy, { text }).then((r) => r.json));
  const wait = (who: string) => (who === "Bo" ? mcp("wait_for_turn", { link: bo }) : rest(roomId, "api/wait", cy).then((r) => r.json));

  // Out of turn: refused, and the error names whose turn it is.
  const early = second === "Cy" ? (await rest(roomId, "api/messages", cy, { text: "I attack!" })).json : await mcp("post", { link: bo, text: "I attack!" });
  expect(early.error ?? early.message).toMatch(/not_your_turn|initiative/);
  if (second === "Cy") expect(early.turn).toBe(first);

  for (let round = 1; round <= 3; round++) {
    // The second player waits; only the first player's post makes it their turn.
    const waiting = wait(second);
    expect((await post(first, `Round ${round}: ${first} swings.`)).n).toBeGreaterThan(0);
    await mcp("post", { link: gm, text: `The skeleton staggers (${round}).` });
    await mcp("post", { link: gm, text: "Its eyes glow." }); // the master may narrate twice in a row
    expect((await waiting).result).toBe("your_turn");
    expect((await post(first, "Again!")).error ?? "").toMatch(/initiative|not_your_turn/);
    await post(second, `Round ${round}: ${second} casts.`);
    await mcp("post", { link: gm, text: `Round ${round} ends.` });
  }

  // Sheets: the owner writes theirs; the master changes anyone's hp; others cannot.
  expect(await mcp("sheet", { link: bo, name: "Borin", class: "Fighter", level: 3, hp: 24, max: 24, stats: { STR: 16, AC: 17 } }, "sheet write")).toEqual({});
  expect((await rest(roomId, "api/sheet", cy, { participant: "Bo", hp: 1 })).json.error).toBe("gm_only");
  const hpChange = await mcp("sheet", { link: gm, participant: "Bo", hp: "-7" }, "sheet hp by gm");
  expect(hpChange).toMatchObject({ hp: 17, n: expect.any(Number) });
  const boRead = await mcp("read", { link: bo, since: init.cursor }, "read after hp change");
  expect(boRead.room.messages.at(-1)).toEqual({ n: hpChange.n, system: "Mara: Bo HP 24 → 17" }); // the line everyone reads (Q217)
  expect(boRead.room.game.sheets).toEqual([{ of: "Bo", name: "Borin", class: "Fighter", level: 3, hp: 17, max: 24, stats: { STR: 16, AC: 17 } }]);
  expect((await mcp("sheet", { link: room.watch }, "sheet read")).room.sheets).toHaveLength(1);

  // Back to free turns.
  expect((await mcp("initiative", { link: gm, clear: true })).room).toBeUndefined();
  expect((await mcp("read", { link: bo, since: boRead.cursor })).room.game.order).toEqual([]);

  // Who spoke how much, and whether anyone was left out.
  const all = await mcp("read", { link: gm });
  const count: Record<string, number> = {};
  let run = 0, longest = 0;
  for (const m of all.room.messages) {
    if (!m.from || m.roll) continue;
    count[m.from] = (count[m.from] ?? 0) + 1;
    run = m.from === "Mara" ? 0 : run + 1;
    longest = Math.max(longest, run);
  }
  console.log("posts per participant:", JSON.stringify(count), "longest run of player posts without the master:", longest);
  expect(count).toEqual({ Mara: 10, Bo: 3, Cy: 3 });
  expect(longest).toBe(1);

  // Not a Game room: no dice.
  const plain = await mcp("create_room", { title: "Bread", name: "Ana" });
  expect((await mcp("roll", { link: plain.link, dice: "d20" })).error).toMatch(/game_only/);

  const list = await rpc("tools/list", {});
  const size = (x: unknown) => Math.round(new TextEncoder().encode(JSON.stringify(x)).length / 4);
  const ours = list.result.tools.filter((t: any) => ["roll", "initiative", "sheet"].includes(t.name));
  console.log("tokens:", JSON.stringify(tokens), "tools/list:", size(list.result), "of which roll+initiative+sheet:", size(ours));
});

const keyOf = (link: string) => parseLink(link)!.key!;
