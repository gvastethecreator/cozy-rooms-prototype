// Shared by the Worker and the web: the room's history as a condensed timeline (Q165, Q176). Each message lasts about what it
// takes to read, the silences are cut, and every take carries a proposed camera shot by fixed rules. The web plays it in the
// scene (the timeline, the movie, the storyboard) and an agent asks for the same takes over REST and MCP, so both agree.

/**
 * The proposed shot. `wide`: the whole room. `two`: two-shot, over the shoulder of whoever is answered. `close`: close-up of the
 * speaker. `medium`: medium shot of the speaker. `screen`: the room's display with the new file or diagram.
 */
export type Shot = "wide" | "two" | "close" | "medium" | "screen";
/** What happens in the take: a message, a poll that opens, a roll, a message with a file or a diagram, a board drawing, or a system line. */
export type TakeKind = "say" | "poll" | "roll" | "file" | "diagram" | "board" | "line";
/** `at` and `dur` in seconds of the condensed timeline. `who`: who speaks (a roll: who rolled; a system line: nobody). `to`: whom they answer. */
export type Take = { n: number; at: number; dur: number; who: string | null; to?: string; kind: TakeKind; shot: Shot };
/** Moments between takes: a reaction (the gesture of whoever reacted) or a poll that closes. */
export type Beat = { at: number; n: number; kind: "react"; who: string; emoji: string } | { at: number; n: number; kind: "close"; poll: number };
export type Timeline = { takes: Take[]; beats: Beat[]; total: number };

export type ReplayInput = {
  /** The room's scene: some shots are hard to film in some rooms (`HARD`). */
  scene?: string;
  messages: {
    n: number; author: { id: string; name: string }; text: string; createdAt: number; attachments: unknown[];
    poll?: number; system?: true; roll?: { by: { id: string } }; replyTo?: number; board?: unknown;
  }[];
  polls: { id: number; message: number; closedAt: number | null }[];
  reactions: Record<number, Partial<Record<string, string[]>>>;
  /** When each reaction was put (same order as `reactions`); null or missing: unknown. */
  reactionTimes?: Record<number, Partial<Record<string, (number | null)[]>>>;
  participants: { id: string; joinedAt?: number }[];
};

/** Reading speed for the subtitles: characters per second. */
const READ = 15;
/** A take never lasts less or more than this (seconds), before fitting the whole film into `LONGEST`. */
const SHORTEST = 2.4, LONGEST_TAKE = 8;
/** A long room is condensed further, so the film stays a few minutes. */
export const LONGEST = 12 * 60;
/** Every this many takes without a wide shot, one reorients. */
const WIDE_EVERY = 8;
/** What the subtitle and the bubble show of a message: its start, up to this many characters. */
export const SUBTITLE = 180;

/**
 * Shots the camera operator rarely finds in a room, and the one it films instead. Measured with storyboards of the same Game
 * room (three seated, 38 to 45 takes) in each scene, 2026-11-08: over the shoulder worked in 1 to 4 of 14 takes, except in the
 * bar (5) and the meeting room (6), and fell to a medium shot; the close-up worked in no take in the office and the library,
 * and in 1 of 6 in the greenhouse and the arcade. ponytail: one seating measured, and runs differ (the tavern most, around
 * the round table); measure again if the seats or the rooms change.
 */
const HARD: Record<string, Partial<Record<Shot, Shot>>> = {
  tavern: { two: "medium" },
  "living-room": { two: "medium" },
  office: { two: "medium", close: "medium" },
  library: { two: "medium", close: "medium" },
  greenhouse: { two: "medium", close: "medium" },
  arcade: { two: "medium", close: "medium" },
};

const DIAGRAM = /```mermaid\b/;
/** A message as subtitle text: without code blocks or Markdown marks, on one line. */
export const plain = (md: string) => md.replace(/```[\s\S]*?```/g, " ").replace(/[*_`#>[\]]/g, "").replace(/\s+/g, " ").trim();

/** Seconds a take lasts, by its kind and how long its text reads. */
function length(kind: TakeKind, text: string) {
  if (kind === "poll") return 4.5;
  if (kind === "roll" || kind === "board") return 3;
  if (kind === "line") return SHORTEST;
  const chars = Math.min(plain(text).length, SUBTITLE);
  return Math.min(LONGEST_TAKE, Math.max(kind === "say" ? SHORTEST : 3.5, 1.4 + chars / READ));
}

/** The pause before a take: short after a quick answer, a bit longer after a silence (which is cut). */
const pause = (gap: number) => (gap > 60_000 ? 0.9 : gap > 5_000 ? 0.6 : 0.35);

export function timeline(v: ReplayInput): Timeline {
  const takes: Take[] = [];
  const authorOf = new Map(v.messages.map((m) => [m.n, m.roll?.by.id ?? (m.system ? null : m.author.id)]));
  const joined = v.participants.map((p) => p.joinedAt ?? 0).sort((a, b) => a - b);
  let t = 0, previous: (typeof v.messages)[number] | null = null, lastWho: string | null = null, sinceWide = 0;
  for (const m of v.messages) {
    const kind: TakeKind = m.roll ? "roll" : m.system ? "line" : m.poll !== undefined ? "poll" : m.attachments.length ? "file" : m.board ? "board" : DIAGRAM.test(m.text) ? "diagram" : "say";
    const who = authorOf.get(m.n) ?? null;
    const quoted = m.replyTo !== undefined ? authorOf.get(m.replyTo) : undefined;
    const to = quoted && quoted !== who ? quoted : undefined;
    // Someone joined since the previous message: the new arrival shows in a wide shot.
    const arrival = previous !== null && joined.some((j) => j > previous!.createdAt && j <= m.createdAt);
    const text = plain(m.text);
    const last = takes.at(-1), before = takes.at(-2);
    const rule: Shot = kind === "file" || kind === "diagram" || kind === "board" ? "screen"
      : kind !== "say" || !takes.length || arrival || sinceWide >= WIDE_EVERY ? "wide"
      : to ? "two"
      : text.length <= 60 && /[!?]$/.test(text) && last?.shot !== "close" ? "close"
      // Shot and reverse shot: a new speaker answers over the shoulder; the same one goes on in a medium shot.
      : lastWho && lastWho !== who && last?.shot !== "two" ? "two"
      : last?.shot === "medium" && before?.shot === "medium" ? "close" : "medium";
    const shot = HARD[v.scene ?? ""]?.[rule] ?? rule;
    if (previous) t += pause(m.createdAt - previous.createdAt);
    takes.push({ n: m.n, at: t, dur: length(kind, m.text), who, ...(to ? { to } : {}), kind, shot });
    t += takes.at(-1)!.dur;
    sinceWide = shot === "wide" ? 0 : sinceWide + 1;
    if (who) lastWho = who;
    previous = m;
  }
  // A long room: every take shrinks by the same factor (not below 1.4 s), so an hour fits in a few minutes.
  const fit = t > LONGEST ? LONGEST / t : 1;
  if (fit < 1) {
    t = 0;
    takes.forEach((k, i) => {
      if (i) t += pause(v.messages[i].createdAt - v.messages[i - 1].createdAt) * fit;
      k.at = t;
      k.dur = Math.max(1.4, k.dur * fit);
      t += k.dur;
    });
  }
  for (const k of takes) { k.at = round(k.at); k.dur = round(k.dur); }
  const total = round(t + (takes.length ? 1.5 : 0));
  const beats: Beat[] = [];
  const index = new Map(takes.map((k, i) => [k.n, i]));
  // A reaction plays during the take that was on when it was put (its own message at the earliest); without a time, near the end
  // of its own message. Several in one take go one after the other.
  const last = (t: number, from: number) => { let k = from; while (k + 1 < v.messages.length && v.messages[k + 1].createdAt <= t) k++; return k; };
  const perTake = new Map<number, number>();
  for (const [n, r] of Object.entries(v.reactions)) {
    const own = index.get(Number(n));
    if (own === undefined) continue;
    for (const [emoji, ids] of Object.entries(r)) (ids ?? []).forEach((who, j) => {
      const at = v.reactionTimes?.[Number(n)]?.[emoji]?.[j];
      const i = typeof at === "number" ? last(at, own) : own, k = takes[i], seen = perTake.get(i) ?? 0;
      perTake.set(i, seen + 1);
      beats.push({ at: round(k.at + Math.max(0, Math.min(k.dur - 0.3, (i === own ? 1.2 : 0.5) + 0.45 * seen))), n: k.n, kind: "react", who, emoji });
    });
  }
  // A poll closes after the last message posted before it closed.
  for (const p of v.polls) {
    if (p.closedAt === null) continue;
    let after = -1;
    v.messages.forEach((m, i) => { if (m.createdAt <= p.closedAt! && m.n >= p.message) after = i; });
    const k = takes[after];
    if (k) beats.push({ at: round(k.at + k.dur - 0.2), n: k.n, kind: "close", poll: p.id });
  }
  beats.sort((a, b) => a.at - b.at);
  return { takes, beats, total };
}

const round = (s: number) => Math.round(s * 10) / 10;

/** Index of the take playing at `t` (the last one that started), or -1 before the first. */
export function takeAt(tl: Timeline, t: number) {
  let lo = 0, hi = tl.takes.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tl.takes[mid].at <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** «1:05» */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
