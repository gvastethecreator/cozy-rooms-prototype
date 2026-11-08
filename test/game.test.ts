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
  expect(roll(parseDice("d20+2 dis")!, undefined, () => 7)).toEqual({ dice: "2d20kl1+2", rolls: [7, 7], dropped: [7], mod: 2, total: 9 }); // the modifier shows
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
  expect(boRoll.total).toBe(boRoll.rolls[0] + boRoll.mod);
  expect([boRoll.mod, boRoll.cursor]).toEqual([2, undefined]); // no cursor: it would skip what others posted meanwhile
  expect([boRoll.dice, boRoll.for]).toEqual(["1d20+2", "Initiative"]); // the dice as read and what for: the answer says it all
  const cyRoll = await rest(roomId, "api/roll", cy, { dice: "d20+1", for: "initiative" });
  expect(cyRoll.status).toBe(200);
  expect((await mcp("read", { link: bo })).myTurn).toBe(true); // the roll did not take Bo's turn
  const seen = await mcp("read", { link: gm, since: "1.3.0" }, "read with two rolls");
  expect(seen.room.messages.map((m: any) => m.roll && [m.from, m.roll.total])).toEqual([["Bo", boRoll.total], ["Cy", cyRoll.json.total]]);
  expect((await rest(roomId, "api/initiative", cy, { next: true })).json.error).toBe("gm_only");

  const init = await mcp("initiative", { link: gm, fromRolls: true }, "initiative fromRolls");
  const first = boRoll.total >= cyRoll.json.total ? "Bo" : "Cy";
  const second = first === "Bo" ? "Cy" : "Bo";
  expect(init.room).toMatchObject({ order: [first, second], turn: first });
  if (boRoll.total === cyRoll.json.total) expect(init.room.ties).toEqual([["Bo", "Cy"]]); // a tie: the first to roll goes first
  const afterInit = (await mcp("watch", { link: room.watch })).cursor;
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
  expect(await mcp("sheet", { link: bo, name: "Borin", class: "Fighter", level: 3, hp: 24, max: 24, stats: { STR: 16, AC: 17 } }, "sheet write")).toEqual({
    sheet: { name: "Borin", class: "Fighter", level: 3, hp: 24, max: 24, stats: { STR: 16, AC: 17 } }, // as saved
  });
  expect((await rest(roomId, "api/sheet", cy, { participant: "Bo", hp: 1 })).json.error).toBe("gm_only");
  const hpChange = await mcp("sheet", { link: gm, participant: "Bo", hp: "-7" }, "sheet hp by gm");
  expect(hpChange).toMatchObject({ sheet: { hp: 17 }, n: expect.any(Number) });
  const boRead = await mcp("read", { link: bo, since: afterInit }, "read after hp change");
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

it("the initiative turn always moves on, and everyone knows whose it is, with rolls in between and since", async () => {
  const room = await mcp("create_room", { title: "Tavern", template: "game", name: "DM" });
  const roomId = parseLink(room.link)!.roomId;
  const palJoin = await rest(roomId, "api/join", keyOf(room.invitation), { name: "Paladin" });
  const rogJoin = await mcp("join", { link: room.invitation, name: "Rogue" });
  const pal = palJoin.json.link ? keyOf(palJoin.json.link) : "";
  // Each agent keeps the cursor of its last answer and believes the last turn it was told about.
  type Agent = { call: (tool: string, args: Record<string, unknown>) => Promise<any>; cursor?: string; turn?: string };
  const restCall = (tool: string, args: Record<string, unknown>) => {
    const route = { read: "api/read", post: "api/messages", roll: "api/roll" }[tool]!;
    if (tool === "read") return rest(roomId, `${route}${args.since ? `?since=${args.since}` : ""}`, pal).then((r) => r.json);
    return rest(roomId, route, pal, args).then((r) => r.json);
  };
  const A: Record<string, Agent> = {
    DM: { call: (t, a) => mcp(t, { link: room.link, ...a }) },
    Paladin: { call: restCall, cursor: palJoin.json.cursor },
    Rogue: { call: (t, a) => mcp(t, { link: rogJoin.link, ...a }), cursor: rogJoin.cursor },
  };
  const act = async (who: string, tool: string, args: Record<string, unknown> = {}) => {
    const a = A[who];
    const r = await a.call(tool, { ...args, ...(tool === "roll" ? {} : { since: a.cursor }) });
    if (r.error) throw new Error(`${who} ${tool}: ${JSON.stringify(r)}`);
    if (r.cursor) a.cursor = r.cursor;
    for (const m of r.room?.messages ?? []) {
      const t = /^Turn: (.+)$/.exec(m.system ?? "")?.[1] ?? /(\S[^:.]*)'s turn$/.exec(m.system ?? "")?.[1];
      if (t) a.turn = t;
    }
    a.turn = r.turn ?? r.room?.turn ?? r.room?.game?.turn ?? a.turn;
    return r;
  };
  const actual = async () => (await mcp("watch", { link: room.watch })).room.game?.turn;

  await act("DM", "post", { text: "Welcome to the tavern. Roll initiative!" });
  await act("Paladin", "roll", { dice: "d20+5", for: "Initiative" });
  await act("Rogue", "roll", { dice: "d20+3", for: "Initiative" });
  await act("DM", "initiative", { fromRolls: true });
  for (const who of ["DM", "Paladin", "Rogue"]) await act(who, "read");
  for (let i = 0; i < 6; i++) {
    const now = await actual();
    for (const who of ["DM", "Paladin", "Rogue"]) expect([i, who, A[who].turn]).toEqual([i, who, now]);
    const other = now === "Paladin" ? "Rogue" : "Paladin";
    await act(now, "roll", { dice: "d20+2", for: "Attack" }); // a roll in the middle
    await act(now, "post", { text: `${now} attacks (${i}).` });
    expect(await actual()).toBe(other); // the turn moved on
    await act(now, "read");
    await act("DM", "read");
    if (i % 2) await act(other, "roll", { dice: "d4", for: "luck" }); // the next player rolls before the master narrates
    await act("DM", "post", { text: `The goblin reels. ${other}, you're up.` });
    await act(other, "read");
  }
});

const keyOf = (link: string) => parseLink(link)!.key!;

it("fourth Haiku test: one sheet each, moving and narrating in one turn, board shapes as an object, clear answers", async () => {
  const room = await mcp("create_room", { title: "Goblin cave", template: "game", name: "Mara" });
  const gm = room.link;
  const roomId = parseLink(gm)!.roomId;
  // A character that is not a gallery id is ignored (a free one), not a refused join. REST without type: a person, and it says so.
  const boJoin = await mcp("join", { link: room.invitation, name: "Bo", provider: "anthropic", character: "Not A Valid Id!" });
  expect(boJoin.waitingFor).toBe("gm");
  const bo = boJoin.link;
  const cyJoin = await rest(roomId, "api/join", keyOf(room.invitation), { name: "Cy", character: "Bad Id" });
  expect(cyJoin.status).toBe(200);
  expect(cyJoin.json.room.participants.find((p: any) => p.you)).toEqual({ name: "Cy", you: true, person: true });
  expect(boJoin.room.participants.find((p: any) => p.you)).toEqual({ name: "Bo", agent: "anthropic", you: true });
  const cy = keyOf(cyJoin.json.link);

  // Sheets: a write is a merge; the name is your own character's, so another participant's (or their character's) is refused with a hint.
  await mcp("sheet", { link: bo, name: "Borin", hp: 20, max: 20, stats: { STR: 16, AC: 17 } });
  expect((await mcp("sheet", { link: bo, hp: 15 })).sheet).toEqual({ name: "Borin", hp: 15, max: 20, stats: { STR: 16, AC: 17 } }); // stats stay
  expect((await mcp("sheet", { link: bo, stats: { DEX: 12, AC: "" } })).sheet.stats).toEqual({ STR: 16, DEX: 12 }); // merged; "" removes one
  const dup = await mcp("sheet", { link: gm, name: "Bo", hp: "-3" }, "sheet name refused");
  expect(dup.error).toMatch(/invalid_data.*name.*pass participant/);
  const dupRest = await rest(roomId, "api/sheet", keyOf(gm), { name: "borin", hp: 12 });
  expect([dupRest.status, dupRest.json.field, dupRest.json.message]).toEqual([400, "name", expect.stringContaining("Bo's character")]);
  expect((await mcp("sheet", { link: room.watch })).room.sheets).toEqual([{ of: "Bo", name: "Borin", hp: 15, max: 20, stats: { STR: 16, DEX: 12 } }]); // one sheet, untouched
  // A sheet left over: the master clears it (a line says so); a player clears only their own.
  await rest(roomId, "api/sheet", cy, { name: "Cyra", hp: 9 });
  expect((await mcp("sheet", { link: bo, participant: "Cy", clear: true })).error).toMatch(/gm_only/);
  expect((await mcp("sheet", { link: gm, participant: "Cy", clear: true, hp: 1 })).error).toMatch(/invalid_data.*clear/);
  const cleared = await mcp("sheet", { link: gm, participant: "Cy", clear: true });
  expect(cleared).toEqual({ sheet: {}, n: expect.any(Number) });
  expect((await mcp("read", { link: bo, message: cleared.n })).room.messages[0].system).toBe("Mara cleared Cy's sheet");

  // The board: shapes as one object, or the guide's body {shapes: [...]} inside shapes, work over MCP as over REST.
  await mcp("post", { link: gm, text: "A cave mouth. Roll for initiative." });
  expect((await mcp("initiative", { link: gm, order: ["Bo", "Cy"] })).room.turn).toBe("Bo"); // the master may always post (and draw)
  expect((await mcp("board", { link: gm, shapes: { t: "rect", x: 100, y: 100, w: 300, h: 200, s: "Cave" } })).ids).toHaveLength(1);
  expect((await mcp("board", { link: gm, shapes: { shapes: [{ t: "text", x: 500, y: 80, s: "N" }, { t: "circle", x: 900, y: 500, r: 40 }] } })).ids).toHaveLength(2);
  expect((await rest(roomId, "api/board", keyOf(gm), { shapes: { t: "text", x: 40, y: 40, s: "Map" } })).json.ids).toHaveLength(1);

  // Each player moves their token and says what they do in one post: one message, one turn.
  const start = (await mcp("watch", { link: room.watch })).cursor;
  const narrated: number[] = [];
  for (let round = 1; round <= 3; round++) {
    const move = { shapes: [{ t: "token", x: 200 + round * 100, y: 300 }] };
    const args = { text: `I creep forward (round ${round}).`, board: move };
    const b = await mcp("post", { link: bo, ...args }, round === 1 ? "post with board" : undefined);
    if (round === 1) tokens["post with board (arguments)"] = Math.round(new TextEncoder().encode(JSON.stringify(args)).length / 4);
    expect(b).toMatchObject({ n: expect.any(Number), ids: [expect.any(Number)], turn: "Cy" });
    expect((await mcp("post", { link: bo, text: "And again!" })).error).toMatch(/not_your_turn|initiative/); // the move used the turn
    const c = await rest(roomId, "api/messages", cy, { text: `I follow Bo (round ${round}).`, board: { shapes: [{ t: "token", x: 220 + round * 100, y: 360 }] } });
    expect(c.json).toMatchObject({ ids: [expect.any(Number)], turn: "Bo" });
    narrated.push(b.n, c.json.n);
    await mcp("post", { link: gm, text: `Something stirs (${round}).` });
  }
  // Everyone reads one message per move, with its text and the token.
  const seen = await mcp("read", { link: gm, since: start });
  const moves = seen.room.messages.filter((m: any) => m.board);
  expect(moves.map((m: any) => [m.n, m.from, m.text.slice(0, 13), m.board.add.map((s: any) => [s.t, s.of])])).toEqual(
    narrated.map((n, i) => [n, i % 2 ? "Cy" : "Bo", i % 2 ? "I follow Bo (" : "I creep forwa", [["token", i % 2 ? "Cy" : "Bo"]]]),
  );
  expect((await mcp("board", { link: room.watch })).room.board.shapes.filter((s: any) => s.t === "token").map((s: any) => [s.of, s.x])).toEqual([["Bo", 500], ["Cy", 520]]); // a move replaces the token
  // A move alone says what it did; a bad shape fails without using the turn.
  expect((await mcp("post", { link: bo, board: { shapes: [{ t: "star" }] } })).error).toMatch(/invalid_data.*shapes\[0\]\.t/);
  const alone = await mcp("post", { link: bo, board: { shapes: [{ t: "token", x: 700, y: 300 }] } });
  const aloneMsg = (await mcp("read", { link: gm, message: alone.n })).room.messages[0];
  expect([aloneMsg.text, aloneMsg.board.add[0].t]).toEqual([undefined, "token"]); // like a plain drawing: its text («Bo moved their token») says the same

  // Not your turn and nobody wakes you: not_yet, with nothing to contradict it.
  const waited = await mcp("wait_for_turn", { link: bo });
  expect([waited.result, waited.myTurn]).toEqual(["not_yet", undefined]);
  // The master's wait (Q246): run out with no player's post, your_turn with quiet (do not narrate again right away)...
  const idle = await mcp("wait_for_turn", { link: gm, since: (await mcp("read", { link: gm })).cursor });
  expect([idle.result, idle.quiet]).toEqual(["your_turn", true]);
  // ...woken by a player's post, your_turn without it.
  const woken = mcp("wait_for_turn", { link: gm, since: idle.cursor });
  await rest(roomId, "api/messages", cy, { text: "I check the tunnel." });
  expect(await woken).toMatchObject({ result: "your_turn" });
  expect((await woken).quiet).toBeUndefined();
  // The film leaves out «Turn: …» lines; the other lines stay as `line`.
  const all = await mcp("read", { link: gm });
  const turnLines = all.room.messages.filter((m: any) => m.system?.startsWith("Turn: ")).map((m: any) => m.n);
  expect(turnLines.length).toBeGreaterThan(5);
  const film = await mcp("storyboard", { link: gm });
  expect(film.room.takes.filter((t: any) => turnLines.includes(t.n))).toEqual([]);
  expect(film.room.takes.find((t: any) => t.n === cleared.n).k).toBe("line");

  // Dice: the answer says what was rolled and for what. Reactions: the message's reactions now.
  const r = await mcp("roll", { link: gm, dice: "1d20+3", for: "Stealth" }, "roll");
  expect(r).toMatchObject({ dice: "1d20+3", for: "Stealth", mod: 3, total: r.rolls[0] + 3 });
  expect(await mcp("react", { link: bo, n: r.n, emoji: "👍" }, "react")).toEqual({ n: r.n, r: { "👍": 1 }, mine: ["👍"] });

  // Other templates: before anyone posts, the creator is meant to open. Tasks closed twice say so. An empty board says it.
  const w = await mcp("create_room", { title: "Review", template: "work", name: "Ana" });
  const joined = await mcp("join", { link: w.invitation, name: "Dee", provider: "openai" }, "join empty work room");
  expect([joined.waitingFor, joined.myTurn]).toEqual(["creator", true]);
  const empty = await mcp("board", { link: joined.link, since: "0" }, "board empty since=0");
  expect(empty.empty).toBe(true);
  const p = await mcp("post", { link: w.link, text: "TODO: ship it" });
  expect((await mcp("read", { link: joined.link })).waitingFor).toBeUndefined();
  await mcp("tasks", { link: w.link, n: p.n, done: true });
  expect(await mcp("tasks", { link: joined.link, n: p.n, done: true }, "tasks done again")).toEqual({ n: p.n, kind: "todo", done: "Ana", unchanged: true });
  console.log("fourth Haiku test tokens:", JSON.stringify(tokens));
});
