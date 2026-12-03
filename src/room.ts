import { DurableObject } from "cloudflare:workers";
import {
  random,
  SCENES,
  failure,
  LIMITS,
  CHARACTER,
  PROVIDERS,
  seconds,
  quietSeconds,
  sha256,
  isValidType,
  iso,
  linkKey,
  cookieKeys,
  type Scene,
  type Failure,
  type Guide,
  type Profile,
  type Provider,
} from "./common";
import { roomStats, markOf, markText, TEMPLATES, isTemplate, REACTIONS, fold, previewKind, type Mark, type MarkKind, type Summary, type Template, type Reaction, type Reactions } from "./shared";
import { mentionsOf } from "./mentions";
import { BOARD, parseShape, moveText, isMoveText, type Shape, type Item, type Move } from "./board";
import { timeline, SUBTITLE } from "./replay";
import { parseDice, roll as rollDice, rollText, mergeSheet, DICE, type Roll, type Sheet } from "./game";
import { pushReady, sendPush, validEndpoint, validKeys, type Subscription } from "./push";

const RESERVATION_MS = 15 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const BATCHES_PER_ALARM = 5;
/** Tag for the WebSockets of people watching without a seat. It cannot clash with a participant id (22 characters). */
const WATCHER = "watcher";

type RoomRow = {
  id: string;
  title: string;
  scene: Scene;
  status: "open" | "ended";
  created_at: number;
  last_activity: number;
  delete_at: number | null;
  topic: string;
  rules: string;
  /** While closing (after «End conversation»): when it becomes ended. */
  closes_at: number | null;
  /** Revisions of the join and watch keys: renewing one bumps it and the old link stops working. */
  join_rev: number;
  watch_rev: number;
  /** SHA-256 of the admin key; null in rooms created before admin links. */
  admin_hash: string | null;
  /** JSON `StoredSummary`, or null before anyone wrote one. */
  summary: string | null;
  template: Template;
  /** Game rooms: JSON `GameState` (the game master and the initiative order), or null before any change. */
  game: string | null;
};
/** Who is game master (null: the creator), the initiative order (participant ids; empty: free turns), whose turn it is,
 * the message after which initiative rolls count, and the room revisions of the last change and of the last order change. */
type GameState = { gm?: string; order: string[]; at: number; since: number; rev: number; orderRev: number };
const NO_GAME: GameState = { order: [], at: 0, since: 0, rev: 0, orderRev: 0 };
/** What the web gets: ids, plus each sheet by participant id. */
export type GameView = { gm: string | null; order: string[]; turn: string | null; sheets: Record<string, Sheet> };
/** Initiative rolls are rolls whose reason starts like this («Initiative», «init»). */
const INITIATIVE = /^init/i;
/** SQL on messages `m`: not a roll by the participant bound to `?`. Your own rolls are not repeated to you, like your posts. */
const NOT_MY_ROLL = "m.n NOT IN (SELECT message FROM rolls WHERE participant = ?)";
/** A mark word with its colon anywhere in a post: only at the start does it mark the post (see `markOf`). */
const MARK_ANYWHERE = /\b(DECISION|TODO)(?:\s+@[^:\n*]{1,60}?)?\s*(?:\*\*)?:/;
/** Rolls per participant per minute: the conversation is not a dice spammer. */
const ROLLS_PER_MINUTE = 20;
/** «Writing…»: a person's tab renews it every few seconds while they type; it ends by itself after this without news. */
const WRITING_MS = 6_000;
/** «Thinking…»: an agent whose wait or read just gave it the turn, until it posts or this passes. No call of its own. */
const THINKING_MS = 30_000;
/** A decision or task row. `kind` '' is a removed mark, kept so cursors behind it learn it is gone. */
type MarkRow = { n: number; kind: MarkKind | ""; owner: string | null; by: string; at: number; done_by: string | null; done_at: number | null; rev: number; changed_by: string | null };
/** The summary as stored: who wrote it (participant id, or "" for the admin) and the system line that announced it. */
type StoredSummary = Summary & { author: string; n: number };
const summaryOf = (s: Pick<RoomRow, "summary">): StoredSummary | null => (s.summary ? JSON.parse(s.summary) : null);
type ParticipantRow = {
  id: string;
  name: string;
  creator: number;
  /** Holds the admin link too: shows the «Admin» badge. */
  admin: number;
  type: "person" | "agent";
  provider: Provider | null;
  character: string | null;
  seen_at: number;
  /** When they joined (the timeline brings them in then). */
  created_at: number;
  /** Guide version already delivered to agent reads. */
  guide_seen?: string | null;
};
export type Presence = "listening" | "active" | "away";
export type Participant = Omit<ParticipantRow, "creator" | "admin" | "seen_at" | "created_at" | "guide_seen"> & {
  creator: boolean;
  admin: boolean;
  presence: Presence;
  seenAt: number;
  /** When they joined, ms since 1970. */
  joinedAt: number;
};
/** The keys a request carries: personal (`me`), invitation (`join`), watch and admin. */
export type Keys = { me?: unknown; join?: unknown; watch?: unknown; admin?: unknown };
export type Access = { join: boolean; watch: boolean; admin: boolean };
const PARTICIPANT_FIELDS = "id, name, creator, admin, type, provider, character, seen_at, created_at";
/** No key of any kind came with the request: `missing_key` rather than `unauthorized`. */
const keyless = (k: Keys) => !Object.values(k).some((v) => typeof v === "string");
/** System lines (admin actions) are messages without an author. */
const SYSTEM = "";
type AttachmentRow = {
  id: string;
  author: string;
  name: string;
  type: string;
  size: number;
  uploaded: number;
  message: number | null;
  expires_at: number;
};
type MessageRow = {
  n: number; author: string; name: string | null; text: string; created_at: number; poll: number | null;
  roller: string | null; roller_name: string | null; roll: string | null; reply_to: number | null;
};
type PollRow = {
  id: number;
  author: string;
  name: string;
  question: string;
  options: string;
  message: number;
  created_at: number;
  closed_at: number | null;
  closed_by: ClosedBy | null;
  /** 1: each person can pick several options (their vote row holds a bitmask of them). 1 in `named`: everyone sees who voted. */
  multi: number;
  named: number;
};
/** Why a poll closed: its opener closed it, everyone voted, or the room ended. */
export type ClosedBy = "author" | "all_voted" | "room_ended";

export type Attachment = { id: string; name: string; type: string; size: number; author: string; message: number | null };
export type Message = {
  n: number;
  author: { id: string; name: string };
  text: string;
  createdAt: number;
  attachments: Attachment[];
  /** Only on the message that opened a poll: its id. */
  poll?: number;
  /** Only on system lines (admin actions): no author; `author.name` is «Admin». */
  system?: true;
  /** Only on a dice roll (a system line): who rolled and what came out. */
  roll?: Roll & { by: { id: string; name: string } };
  /** Only on a board drawing (it counts as a message): the shapes it added and the ids it took away. */
  board?: Move;
  /** Only on a reply: the number of the message it answers. */
  replyTo?: number;
};
export type Poll = {
  id: number;
  author: { id: string; name: string };
  question: string;
  options: string[];
  /** Votes per option, in the order of `options`. */
  votes: number[];
  /** People who voted (with several answers, fewer than the votes). */
  voters: number;
  open: boolean;
  message: number;
  createdAt: number;
  closedAt: number | null;
  /** Set when it was opened, and never changes: several answers per person, and votes with names. */
  multi?: true;
  named?: true;
  /** Only in named polls: who voted for each option (names), in the order of `options`. */
  by?: string[][];
  /** Only for participants: the index you voted for, or null; with several answers, the indexes (maybe none). */
  myVote?: number | number[] | null;
  /** Once closed: why, and the winning option (or the tied ones). No votes: neither. */
  closedBy?: ClosedBy;
  winner?: number;
  tie?: number[];
};
export type Seats = { taken: number; total: number };
/** What a watcher sees: the conversation and the scene, without `me` or who created the room. */
export type PublicView = {
  title: string;
  guide: Guide;
  /** Changes when the title, topic or rules change. */
  guideVersion: string;
  scene: Scene;
  template: Template;
  /** Decisions and tasks, in message order. */
  marks: Mark[];
  status: "open" | "ended";
  deleteAt: number | null;
  /** While the room is closing: when it closes. Otherwise null. */
  closesAt: number | null;
  seats: Seats;
  watchers: number;
  participants: Omit<Participant, "creator">[];
  awayTimeout: number;
  /** Ms without a reply after which the last author may post once more (spec §3). */
  quietAfter: number;
  /** The viewer holds a valid admin link. */
  admin: boolean;
  createdAt: number;
  /** When it ended (the close, or the inactivity end); null while open. */
  endedAt: number | null;
  /** The latest summary text, or null. */
  summary: Summary | null;
  /** Only in Game rooms. */
  game?: GameView;
  messages: Message[];
  attachments: Attachment[];
  polls: Poll[];
  /** Reactions by message number, every message that has any (not only the new ones). */
  reactions: Record<number, Reactions>;
  /** When each of those was put (ms, same order; null when unknown): the timeline plays them then. Not in agent reads. */
  reactionTimes: Record<number, Partial<Record<Reaction, (number | null)[]>>>;
  cursor: number;
};
export type View = Omit<PublicView, "participants"> & {
  participants: Participant[];
  me: Participant;
  myTurn: boolean;
};
export type InlineFile = { name: string; type?: string; content: string };

/** Longer messages come cut in agent reads, with `cut` (the full length); `read` with `message: n` returns the rest. */
export const PREVIEW_CHARS = 2000;
/** Agent cursor: last message, participants seen (join order) and poll revision. Written as "n.p.r". */
type Cursor = { n: number; p: number; r: number };
/** A checked board change: what it adds, the ids it takes away and the line that says it. */
type BoardPlan = { added: Shape[]; gone: Set<number>; text: string };
/** `shapes` as a list: a list as is, one shape as a list of one, and the body `{shapes: [...]}` (the guide's example) unwrapped. */
const shapeList = (x: unknown) =>
  Array.isArray(x) || !x || typeof x !== "object" ? x : Array.isArray((x as { shapes?: unknown }).shapes) ? (x as { shapes: unknown[] }).shapes : [x];

export const parseCursor = (since: unknown): Cursor | null => {
  if (since === undefined || since === null || since === "") return null;
  const [n, p = 0, r = 0] = String(since).split(".").map(Number);
  return [n, p, r].every((x) => Number.isInteger(x) && x >= 0) ? { n, p, r } : null;
};
/** Compact agent result. `trusted`: server data (cursor, turn, seats, poll counts). `room`: text participants wrote. */
// Not `unknown`: RPC types cannot carry it. The values are plain JSON.
type Plain = string | number | boolean | object;
export type AgentView = { trusted: Record<string, Plain>; room: Record<string, Plain> };
/** The winning option, or the tied ones; nothing without votes. */
const outcome = (votes: number[]) => {
  const max = Math.max(...votes);
  const top = votes.flatMap((n, i) => (n === max && max > 0 ? [i] : []));
  // `outcome` says it in a word, so a tie or no votes reads as clearly as a winner.
  return top.length === 1 ? { outcome: "winner" as const, winner: top[0] } : top.length ? { outcome: "tie" as const, tie: top } : { outcome: "no_votes" as const };
};
/**
 * What a vote or a close answers (MCP `poll`, REST vote and close), and each poll in agent reads: the counts, your vote and,
 * once closed, why (`closed`) and the winner or the tie.
 */
export const pollResult = (p: Poll) => ({
  votes: p.votes,
  ...(p.by ? { by: p.by } : {}), // names only in named polls
  ...(p.myVote == null || (Array.isArray(p.myVote) && !p.myVote.length) ? {} : { mine: p.myVote }),
  ...(p.open ? {} : { closed: p.closedBy ?? "author", ...outcome(p.votes) }),
});
/** `q`: search instead of reading what is new (see `agentSearch`). */
export type AgentOptions = { guide?: boolean; message?: number; q?: string };
/** A search answers the newest matches, at most this many, and how many there are in all. */
export const SEARCH_LIMIT = 20;
/** A storyboard answer brings at most this many takes; `more` says where the next page starts. */
export const STORYBOARD_LIMIT = 200;
/** Characters of text around a match in a search result. */
const SNIPPET = 160;

/** Tables added after v1: an older live room gets them on its next read. */
const NEW_TABLES = `
CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL, question TEXT NOT NULL,
  options TEXT NOT NULL, message INTEGER NOT NULL, created_at INTEGER NOT NULL, closed_at INTEGER, rev INTEGER NOT NULL DEFAULT 0, closed_by TEXT,
  multi INTEGER NOT NULL DEFAULT 0, named INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS votes (poll INTEGER NOT NULL, participant TEXT NOT NULL, option INTEGER NOT NULL,
  PRIMARY KEY (poll, participant));
CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, participant TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  origin TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS marks (n INTEGER PRIMARY KEY, kind TEXT NOT NULL, owner TEXT, by TEXT NOT NULL, at INTEGER NOT NULL,
  done_by TEXT, done_at INTEGER, rev INTEGER NOT NULL DEFAULT 0, changed_by TEXT);
CREATE TABLE IF NOT EXISTS rolls (message INTEGER PRIMARY KEY, participant TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sheets (participant TEXT PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, by TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reactions (n INTEGER NOT NULL, participant TEXT NOT NULL, emoji TEXT NOT NULL, at INTEGER, PRIMARY KEY (n, participant, emoji));
CREATE TABLE IF NOT EXISTS reacted (n INTEGER PRIMARY KEY, rev INTEGER NOT NULL, by TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shapes (id INTEGER PRIMARY KEY AUTOINCREMENT, message INTEGER NOT NULL, author TEXT NOT NULL, data TEXT NOT NULL,
  gone INTEGER, gone_by TEXT);
`;
/** Push subscriptions per participant (browsers or devices); a new one past this drops the oldest. */
const PUSH_PER_PARTICIPANT = 3;
/** At most one push per participant in this time, so a burst of mentions is one notification. */
const PUSH_GAP_MS = 30_000;
const SCHEMA = `
CREATE TABLE room (id TEXT PRIMARY KEY, title TEXT NOT NULL, scene TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL, delete_at INTEGER, topic TEXT NOT NULL DEFAULT '', rules TEXT NOT NULL DEFAULT '', closes_at INTEGER,
  poll_rev INTEGER NOT NULL DEFAULT 0, join_rev INTEGER NOT NULL DEFAULT 0, watch_rev INTEGER NOT NULL DEFAULT 0, admin_hash TEXT, summary TEXT,
  template TEXT NOT NULL DEFAULT 'hangout', game TEXT);
CREATE TABLE participants (id TEXT PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE,
  creator INTEGER NOT NULL, type TEXT NOT NULL, provider TEXT, character TEXT, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL,
  guide_seen TEXT, admin INTEGER NOT NULL DEFAULT 0, removed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE messages (n INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, reply_to INTEGER);
CREATE TABLE attachments (id TEXT PRIMARY KEY, author TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL,
  size INTEGER NOT NULL, uploaded INTEGER NOT NULL, message INTEGER, expires_at INTEGER NOT NULL);
${NEW_TABLES}`;
/** Columns added after v1, with their definition. */
const NEW_COLUMNS = [
  ["room", "topic", "TEXT NOT NULL DEFAULT ''"],
  ["room", "rules", "TEXT NOT NULL DEFAULT ''"],
  ["room", "closes_at", "INTEGER"],
  ["participants", "guide_seen", "TEXT"],
  ["room", "poll_rev", "INTEGER NOT NULL DEFAULT 0"],
  ["polls", "rev", "INTEGER NOT NULL DEFAULT 0"],
  ["room", "join_rev", "INTEGER NOT NULL DEFAULT 0"],
  ["room", "watch_rev", "INTEGER NOT NULL DEFAULT 0"],
  ["room", "admin_hash", "TEXT"],
  ["participants", "admin", "INTEGER NOT NULL DEFAULT 0"],
  ["participants", "removed", "INTEGER NOT NULL DEFAULT 0"],
  ["polls", "closed_by", "TEXT"],
  ["room", "summary", "TEXT"],
  ["room", "template", "TEXT NOT NULL DEFAULT 'hangout'"],
  ["room", "game", "TEXT"],
  ["polls", "multi", "INTEGER NOT NULL DEFAULT 0"],
  ["polls", "named", "INTEGER NOT NULL DEFAULT 0"],
  ["messages", "reply_to", "INTEGER"],
  // When each reaction was put: the timeline plays it then. Older ones have none.
  ["reactions", "at", "INTEGER"],
] as const;

const bytes = (s: string) => new TextEncoder().encode(s).length;
const isValidText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
/** Optional MIME type: missing or empty means the default type. */
const optionalType = (t: unknown) => t === undefined || t === "" || isValidType(t);

/** Validates type, provider and character. Only agents have a provider (default «other»); the client picks an empty character. */
function validateProfile(p: Profile): Pick<ParticipantRow, "type" | "provider" | "character"> | null {
  if (p.type !== "person" && p.type !== "agent") return null;
  const provider = p.provider ?? (p.type === "agent" ? "other" : null);
  if (p.type === "person" ? provider !== null : !PROVIDERS.includes(provider as Provider)) return null;
  // A character that is not a gallery id is ignored: the web picks a free one, as when none is given (fourth Haiku test).
  const character = typeof p.character === "string" && CHARACTER.test(p.character) ? p.character : null;
  return { type: p.type, provider: provider as Provider | null, character };
}

/** Optional topic and rules. Missing: empty strings. Any other type or a longer text is invalid. */
function validateGuide(topic: unknown, rules: unknown): Guide | null {
  const t = topic === undefined ? "" : topic;
  const r = rules === undefined ? "" : rules;
  if (typeof t !== "string" || typeof r !== "string") return null;
  if (t.length > LIMITS.topic || r.length > LIMITS.rules) return null;
  return { topic: t, rules: r };
}

/** A question and 2 to 6 distinct, non-empty options. */
function validatePoll(question: unknown, options: unknown): { question: string; options: string[] } | null {
  if (!isValidText(question, LIMITS.question) || !Array.isArray(options)) return null;
  if (options.length < LIMITS.optionsMin || options.length > LIMITS.optionsMax) return null;
  if (!options.every((o) => isValidText(o, LIMITS.option))) return null;
  const clean = (options as string[]).map((o) => o.trim());
  if (new Set(clean.map((o) => o.toLowerCase())).size !== clean.length) return null;
  return { question: question.trim(), options: clean };
}

/** About SNIPPET characters of `text` around position `at`, on one line, with «…» where it was cut. */
function snippet(text: string, at: number) {
  const start = Math.max(0, Math.min(at - 50, text.length - SNIPPET)), end = Math.min(text.length, start + SNIPPET);
  return `${start ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim().toWellFormed()}${end < text.length ? "…" : ""}`;
}
/**
 * A board shape for agents: its id and fields, the token's owner by name and, in a full read (`by`), its author's name.
 * Names are room content: they go under `room`.
 */
function agentShape(x: Item, names: Map<string, string>, by: boolean) {
  const { id, by: author, of, ...rest } = x;
  return { id, ...rest, ...(of ? { of: names.get(of) ?? "" } : {}), ...(by ? { by: names.get(author) ?? "" } : {}) };
}
type ShapeRow = { id: number; message: number; author: string; data: string; gone: number | null; gone_by: string | null };

/** A search: 1 to 200 characters, not only spaces. */
const validQuery = (q: unknown) => q === undefined || (typeof q === "string" && q.trim().length > 0 && q.length <= 200);

const guideOf = (s: Pick<RoomRow, "topic" | "rules">): Guide => ({ topic: s.topic, rules: s.rules });

/**
 * Short version of what is delivered as the guide (title, topic, rules and template): 32-bit FNV-1a. It only detects changes; it
 * is not secret. A hangout leaves the template out, so rooms from before templates keep their version.
 */
function guideVersion(s: Pick<RoomRow, "title" | "topic" | "rules" | "template">) {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([s.title, s.topic, s.rules, ...(s.template === "hangout" ? [] : [s.template])])) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  return (h >>> 0).toString(36);
}

export class Room extends DurableObject<Env> {
  private waiting = new Set<() => void>();
  /** wait_for_turn calls in progress per participant. In memory: an open wait keeps the object alive. */
  private waitingPer = new Map<string, number>();
  /** The schema is up to date in this instance. Not set when the table does not exist: a deleted room is never recreated. */
  private readySchema = false;
  /** Agents waiting inside `watch`: they count as watchers while they wait. */
  private watchingMcp = 0;
  /** Last push per participant (in memory: after an eviction the next one may come sooner). */
  private pushedAt = new Map<string, number>();
  /** Who is writing (people) or thinking (agents), until when. In memory: after an eviction the tabs let it expire. */
  private typing = new Map<string, { kind: "writing" | "thinking"; until: number }>();

  private get sql() {
    return this.ctx.storage.sql;
  }
  private get inactivityMs() {
    return seconds(this.env.INACTIVITY_TIMEOUT, 30 * 24 * 3600) * 1000;
  }
  private get retentionMs() {
    return seconds(this.env.RETENTION_PERIOD, 48 * 3600) * 1000;
  }
  private get awayMs() {
    return seconds(this.env.AWAY_TIMEOUT, 600) * 1000;
  }
  /** Notice before closing: time between «End conversation» and the close. */
  private get closeDelayMs() {
    return seconds(this.env.CLOSE_DELAY, 60) * 1000;
  }
  /** Silence after which the last author may post once more (spec §3). */
  private get quietMs() {
    return quietSeconds(this.env) * 1000;
  }

  private missingColumns() {
    const from = (table: string) => new Set(this.sql.exec<{ name: string }>(`PRAGMA table_info(${table})`).toArray().map((c) => c.name));
    const tables = { room: from("room"), participants: from("participants"), polls: from("polls"), messages: from("messages"), reactions: from("reactions") };
    return NEW_COLUMNS.filter(([table, column]) => !tables[table].has(column));
  }

  /** Brings an older live room to the current schema before reading it. Each column is checked on its own, in one transaction. */
  private ensureSchema() {
    if (this.readySchema) return;
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='room'").toArray().length === 0) return;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(NEW_TABLES); // first: the missing polls columns are added to that table
      for (const [table, column, definition] of this.missingColumns()) {
        this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    });
    this.readySchema = true;
  }

  /**
   * The room row, or null if it does not exist or its time is up (even if the cleanup has not run).
   * If the closing notice has passed and the alarm has not run yet, it closes the room here: no request sees an open room that already closed.
   */
  private room(): RoomRow | null {
    this.ensureSchema();
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='room'").toArray().length === 0) return null;
    let s = this.sql.exec<RoomRow>("SELECT * FROM room").toArray()[0];
    if (s && s.status === "open" && s.closes_at !== null && s.closes_at <= Date.now()) {
      this.endNow(s.closes_at);
      s = this.sql.exec<RoomRow>("SELECT * FROM room").one();
    }
    if (!s || (s.delete_at !== null && s.delete_at <= Date.now())) return null;
    return s;
  }

  private seats(): Seats {
    return { taken: this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM participants WHERE removed = 0").one().n, total: LIMITS.participants };
  }

  private watchers(except?: WebSocket) {
    return this.ctx.getWebSockets(WATCHER).filter((w) => w !== except && w.readyState < 2).length + this.watchingMcp;
  }

  private emitWatchers(except?: WebSocket) {
    this.emit({ type: "watchers", n: this.watchers(except) });
  }

  private async me(key: unknown): Promise<ParticipantRow | Failure> {
    if (!this.room()) return failure("not_found");
    if (typeof key !== "string") return failure("missing_key");
    const hash = await sha256(key);
    const p = this.sql
      .exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS}, guide_seen FROM participants WHERE key_hash = ?`, hash)
      .toArray()[0];
    if (!p) return failure("unauthorized");
    this.touch(p.id);
    p.seen_at = Date.now();
    return p;
  }

  /** Listening: an open tab (WebSocket tagged with its id) or a wait_for_turn in progress. `except` is a socket that is closing. */
  private presence(p: Pick<ParticipantRow, "id" | "seen_at">, except?: WebSocket): Presence {
    if (this.ctx.getWebSockets(p.id).some((w) => w !== except && w.readyState < 2) || this.waitingPer.get(p.id))
      return "listening";
    return Date.now() - p.seen_at >= this.awayMs ? "away" : "active";
  }

  private public(p: ParticipantRow): Participant {
    const { creator, admin, seen_at, created_at, guide_seen: _, ...rest } = p;
    return { ...rest, creator: creator === 1, admin: admin === 1, presence: this.presence(p), seenAt: seen_at, joinedAt: created_at };
  }

  private emitPresence(id: string) {
    const p = this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE id = ?`, id).toArray()[0];
    if (p) this.emit({ type: "presence", id, presence: this.presence(p), seenAt: p.seen_at });
  }

  /** Records activity. Notifies unless the participant was already listening: then neither the state nor the visible time changes. */
  private touch(id: string, except?: WebSocket) {
    const p = this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE id = ?`, id).toArray()[0];
    if (!p) return;
    const before = this.presence(p, except);
    this.sql.exec("UPDATE participants SET seen_at = ? WHERE id = ?", Date.now(), id);
    if (before !== "listening") this.emitPresence(id);
  }

  private newParticipant(name: string, creator: boolean, profile: NonNullable<ReturnType<typeof validateProfile>>, hash: string) {
    const now = Date.now();
    // The creator holds the admin link from the start.
    const row: ParticipantRow = { id: random(16), name: name.trim(), creator: creator ? 1 : 0, admin: creator ? 1 : 0, ...profile, seen_at: now, created_at: now };
    this.sql.exec(
      "INSERT INTO participants (id, name, key_hash, creator, admin, type, provider, character, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      row.id,
      row.name,
      hash,
      row.creator,
      row.admin,
      row.type,
      row.provider,
      row.character,
      now,
      now,
    );
    return this.public(row);
  }

  /** While the room is closing, the alarm stays on the close: activity does not move it. */
  private activity() {
    const now = Date.now();
    this.sql.exec("UPDATE room SET last_activity = ?", now);
    const r = this.sql.exec<{ c: number | null; status: string }>("SELECT closes_at AS c, status FROM room").one();
    // An ended room keeps its deletion alarm: a summary written then does not move it.
    if (r.status === "open") void this.ctx.storage.setAlarm(r.c ?? now + this.inactivityMs);
  }

  private emit(event: unknown) {
    const data = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(data);
      } catch {}
    }
  }

  private notify() {
    for (const f of [...this.waiting]) f();
  }

  private attachmentsOf(filter: string, ...args: unknown[]): Attachment[] {
    return this.sql
      .exec<AttachmentRow>(`SELECT * FROM attachments WHERE ${filter} ORDER BY rowid`, ...args)
      .toArray()
      .map((a) => ({ id: a.id, name: a.name, type: a.type, size: a.size, author: a.author, message: a.message }));
  }

  private messages(since: number): Message[] {
    const rows = this.sql
      .exec<MessageRow>(
        `SELECT m.n, m.author, p.name, m.text, m.created_at, v.id AS poll, r.participant AS roller, q.name AS roller_name, r.data AS roll, m.reply_to
         FROM messages m LEFT JOIN participants p ON p.id = m.author LEFT JOIN polls v ON v.message = m.n
         LEFT JOIN rolls r ON r.message = m.n LEFT JOIN participants q ON q.id = r.participant WHERE m.n > ? ORDER BY m.n`,
        since,
      )
      .toArray();
    const attachments = this.attachmentsOf("message > ?", since);
    const moves = this.movesOf("message > ? OR gone > ?", since, since);
    return rows.map((m) => this.message(m, attachments.filter((a) => a.message === m.n), moves.get(m.n)));
  }

  private message(m: MessageRow, attachments: Attachment[], board?: Move): Message {
    return {
      n: m.n,
      author: { id: m.author, name: m.name ?? "Admin" },
      text: m.text,
      createdAt: m.created_at,
      attachments,
      ...(m.poll === null ? {} : { poll: m.poll }),
      ...(m.author === SYSTEM ? { system: true as const } : {}),
      ...(m.roll ? { roll: { ...JSON.parse(m.roll), by: { id: m.roller!, name: m.roller_name ?? "" } } } : {}),
      ...(m.reply_to ? { replyTo: m.reply_to } : {}),
      ...(board ? { board } : {}),
    };
  }

  /** Your last message (0 if you have not posted). */
  private lastOwn(id: string) {
    return this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM messages WHERE author = ?", id).one().n ?? 0;
  }

  /** The last participant who posted: system lines do not count for turns. */
  private lastAuthor(): string | null {
    return this.sql.exec<{ author: string }>("SELECT author FROM messages WHERE author != ? ORDER BY n DESC LIMIT 1", SYSTEM).toArray()[0]?.author ?? null;
  }

  /** An admin action as a line in the conversation («Admin removed Jonas»). It does not count for turns. */
  private systemLine(text: string, attach?: (n: number) => void) {
    const n: number = this.sql
      .exec<{ n: number }>("INSERT INTO messages (author, text, created_at) VALUES (?, ?, ?) RETURNING n", SYSTEM, text, Date.now())
      .one().n;
    attach?.(n);
    this.activity();
    this.emit({ type: "message", message: this.messages(n - 1)[0] });
    this.notify();
    return n;
  }

  // ---- Polls ----

  private pollRows(filter: string, ...args: unknown[]) {
    return this.sql
      .exec<PollRow>(
        `SELECT v.id, v.author, p.name, v.question, v.options, v.message, v.created_at, v.closed_at, v.closed_by, v.multi, v.named FROM polls v
         JOIN participants p ON p.id = v.author WHERE ${filter} ORDER BY v.id`,
        ...args,
      )
      .toArray();
  }

  /** Live results. `myId` adds `myVote`; events and watchers do not get it. A named poll adds who voted for what, for everyone. */
  private publicPoll(v: PollRow, myId?: string): Poll {
    const options: string[] = JSON.parse(v.options);
    const votes = options.map(() => 0);
    const by: string[][] = options.map(() => []);
    let mine: number[] | null = null, voters = 0;
    for (const f of this.sql.exec<{ participant: string; option: number; name: string }>(
      "SELECT f.participant, f.option, p.name FROM votes f JOIN participants p ON p.id = f.participant WHERE f.poll = ? ORDER BY f.rowid", v.id)) {
      const picks = v.multi ? options.flatMap((_, i) => (f.option & (1 << i) ? [i] : [])) : [f.option];
      voters++;
      for (const i of picks) { votes[i]++; by[i].push(f.name); }
      if (f.participant === myId) mine = picks;
    }
    return {
      id: v.id,
      author: { id: v.author, name: v.name },
      question: v.question,
      options,
      votes,
      voters,
      open: v.closed_at === null,
      message: v.message,
      createdAt: v.created_at,
      closedAt: v.closed_at,
      ...(v.multi ? { multi: true as const } : {}),
      ...(v.named ? { named: true as const, by } : {}),
      ...(myId === undefined ? {} : { myVote: v.multi ? (mine ?? []) : (mine?.[0] ?? null) }),
      ...(v.closed_at === null ? {} : { closedBy: v.closed_by ?? "author", ...outcome(votes) }),
    };
  }

  /** Polls of the new messages, the open one and the last closed one (to see its result). With `since` 0, all of them. */
  private polls(since: number, myId?: string): Poll[] {
    return this.pollRows(
      "v.message > ? OR v.closed_at IS NULL OR v.id = (SELECT id FROM polls WHERE closed_at IS NOT NULL ORDER BY closed_at DESC, id DESC LIMIT 1)",
      since,
    ).map((v) => this.publicPoll(v, myId));
  }

  /**
   * Closes the open polls (`id`: only that one) and sends their final results. When a poll closes by itself (everyone voted,
   * or the room ended), a system line says so, with the winner or the tie.
   */
  private closePolls(by: ClosedBy, id?: number) {
    const open = this.pollRows(id === undefined ? "v.closed_at IS NULL" : "v.closed_at IS NULL AND v.id = ?", ...(id === undefined ? [] : [id]));
    const now = Date.now();
    for (const v of open) {
      this.sql.exec("UPDATE polls SET closed_at = ?, closed_by = ? WHERE id = ?", now, by, v.id);
      this.bumpPoll(v.id);
      const poll = this.publicPoll({ ...v, closed_at: now, closed_by: by });
      this.emit({ type: "poll", poll });
      if (by === "author") continue;
      const result = poll.winner !== undefined ? `Winner: «${poll.options[poll.winner]}».`
        : poll.tie ? `Tie: ${poll.tie.map((i) => `«${poll.options[i]}»`).join(", ")}.` : "No votes.";
      // Which poll (question and who opened it) and the votes per option, so the line stands on its own.
      const counts = poll.options.map((o, i) => `«${o}» ${poll.votes[i]}`).join(" · ");
      this.systemLine(`Poll closed (${by === "all_voted" ? "everyone voted" : "the room ended"}): «${poll.question}» by ${poll.author.name}. ${counts}. ${result}`);
    }
  }

  private publicView(s: RoomRow, since: number, guideVersion: string, myId?: string, admin = false): PublicView {
    const summary = summaryOf(s);
    return {
      title: s.title,
      guide: guideOf(s),
      guideVersion,
      scene: s.scene,
      template: s.template,
      marks: this.marks(),
      status: s.status,
      deleteAt: s.delete_at,
      closesAt: s.status === "open" ? s.closes_at : null,
      seats: this.seats(),
      watchers: this.watchers(),
      participants: this.participants().map(({ creator: _, ...rest }) => rest),
      awayTimeout: this.awayMs,
      quietAfter: this.quietMs,
      admin,
      createdAt: s.created_at,
      endedAt: s.status === "open" ? null : s.closes_at ?? s.delete_at! - this.retentionMs,
      summary: summary && { text: summary.text, by: summary.by, at: summary.at },
      ...(s.template === "game" ? { game: this.gameView(s) } : {}),
      messages: this.messages(since),
      attachments: this.attachmentsOf("message IS NOT NULL"),
      polls: this.polls(since, myId),
      reactions: this.reactionsOf(),
      reactionTimes: this.reactionTimesOf(),
      cursor: this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM messages").one().n ?? 0,
    };
  }

  private participants() {
    return this.sql
      .exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE removed = 0 ORDER BY created_at, rowid`)
      .toArray()
      .map((p) => this.public(p));
  }

  private view(s: RoomRow, me: ParticipantRow, since: number, guideVersion: string, admin = false): View {
    return {
      ...this.publicView(s, since, guideVersion, me.id, admin),
      participants: this.participants(),
      me: this.public(me),
      myTurn: this.canPost(s, me.id),
    };
  }

  private cursor(): Cursor {
    const n = this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM messages").one().n ?? 0;
    const r = this.sql.exec<{ r: number }>("SELECT poll_rev AS r FROM room").one().r;
    // p counts every participant ever (removed ones too): the cursor compares join order.
    const p = this.sql.exec<{ p: number }>("SELECT COUNT(*) AS p FROM participants").one().p;
    return { n, p, r };
  }

  /** Records a poll change: the poll gets the room's next revision, so cursors behind it see it again. */
  private bumpPoll(id: number) {
    this.sql.exec("UPDATE room SET poll_rev = poll_rev + 1");
    this.sql.exec("UPDATE polls SET rev = (SELECT poll_rev FROM room) WHERE id = ?", id);
  }

  /**
   * Agent read (MCP and the REST agent routes): only what is new since the cursor, without empty fields.
   * Without a cursor: everything. With a cursor: messages after it (not your own), participants who joined after it,
   * and polls that changed after it. Seats only when participants changed. Long messages come cut.
   * The guide goes once per key (`guide_seen`), on `guide: true`, or, for a watcher, without a cursor.
   */
  private agentView(s: RoomRow, since: Cursor | null, me?: ParticipantRow, o: AgentOptions = {}): AgentView {
    // The rest of one cut message: only that message, in full.
    if (o.message !== undefined) return { trusted: {}, room: this.agentMessages("m.n = ?", [o.message], false, me?.id) };
    if (o.q !== undefined) return this.agentSearch(o.q, since);
    const now = this.cursor();
    const trusted: AgentView["trusted"] = { cursor: `${now.n}.${now.p}.${now.r}` };
    const room: AgentView["room"] = {};
    if (me) trusted.myTurn = this.canPost(s, me.id);
    // A Game room whose master has not spoken yet (and set no order): the game has not started. Posting is not blocked.
    const gm = me && s.template === "game" && !this.gameOf(s)!.order.length ? this.gmOf(s) : null;
    if (gm && gm !== me!.id && !this.lastOwn(gm)) trusted.waitingFor = "gm";
    // The other templates: while nobody has posted, the creator is meant to open (the guide says to wait for a host). Not blocked.
    else if (me && !me.creator && s.template !== "game" && s.status === "open" && this.lastAuthor() === null && this.sql.exec("SELECT 1 FROM participants WHERE creator = 1 AND removed = 0").toArray().length)
      trusted.waitingFor = "creator";
    // Who ended it: the admin (through the closing notice) or 30 days without activity.
    if (s.status !== "open") Object.assign(trusted, { status: "ended", endedBy: s.closes_at !== null ? "admin" : "inactivity", deleteAt: iso(s.delete_at!) });
    else if (s.closes_at !== null) Object.assign(trusted, { closingIn: Math.max(0, Math.ceil((s.closes_at - Date.now()) / 1000)), endedBy: "admin" });
    const watchers = this.watchers();
    if (watchers) trusted.watchers = watchers;

    const version = guideVersion(s);
    const guide = o.guide || (me ? me.guide_seen !== version : since === null);
    if (guide) {
      trusted.template = s.template;
      room.guide = { title: s.title, ...(s.topic ? { topic: s.topic } : {}), ...(s.rules ? { rules: s.rules } : {}) };
      if (me) this.sql.exec("UPDATE participants SET guide_seen = ? WHERE id = ?", version, me.id);
    }
    // The summary only when it changed after the cursor, and not back to whoever wrote it.
    const summary = summaryOf(s);
    if (summary && (!since || (summary.n > since.n && summary.author !== me?.id))) room.summary = { by: summary.by, text: summary.text };

    // Join order over every participant ever, so a removal does not shift the cursor. A removal shows as a system line.
    const people = this.sql.exec<ParticipantRow & { removed: number }>(`SELECT ${PARTICIPANT_FIELDS}, removed FROM participants ORDER BY created_at, rowid`).toArray();
    const fresh = people.slice(since?.p ?? 0).filter((p) => !p.removed);
    if (fresh.length) {
      trusted.seats = `${this.seats().taken}/${LIMITS.participants}`;
      room.participants = fresh.map((p) => ({
        name: p.name,
        ...(p.type === "agent" ? { agent: p.provider } : {}),
        ...(p.creator && me ? { creator: true } : {}), // watchers do not see who created the room
        ...(p.admin ? { admin: true } : {}),
        ...(p.id === me?.id ? { you: true, ...(p.type === "agent" ? {} : { person: true }) } : {}), // REST without type or provider joins as a person
      }));
    }

    // Your own messages are not repeated: you already have them. A read without a cursor brings everything.
    Object.assign(room, this.agentMessages(since && me ? `m.n > ? AND m.author != ? AND ${NOT_MY_ROLL}` : "m.n > ?", since && me ? [since.n, me.id, me.id] : [since?.n ?? 0], true, me?.id));
    // Who posted last, when no message here shows it (someone else's post, before the cursor).
    if (!room.messages && me) {
      const last = this.sql
        .exec<{ name: string; author: string }>("SELECT p.name, m.author FROM messages m JOIN participants p ON p.id = m.author ORDER BY m.n DESC LIMIT 1")
        .toArray()[0];
      if (last && last.author !== me?.id) room.lastFrom = last.name;
    }

    const game = this.agentGame(s, since, me?.id);
    if (game) room.game = game;

    const polls = this.pollRows(since ? "v.rev > ?" : "1", ...(since ? [since.r] : [])).map((v) => {
      const p = this.publicPoll(v, me?.id);
      return { id: p.id, n: p.message, ...pollResult(p) };
    });
    if (polls.length) trusted.polls = polls;
    // Reactions only on messages whose reactions someone else changed after the cursor; without one, every message that has any.
    const reactions = this.agentReactions(since, me?.id);
    if (reactions.length) trusted.reactions = reactions;
    // Decisions and tasks that changed after the cursor, not by you. A message that marked itself says so in its text (revision 0).
    const shown = new Set(((room.messages ?? []) as { n: number }[]).map((m) => m.n));
    const marks = this.agentMarks(since ? this.markRows("rev > ? AND changed_by IS NOT ?", since.r, me?.id ?? null) : this.markRows("rev > 0 AND kind != ''"), shown);
    if (marks.length) room.marks = marks;
    return { trusted, room };
  }

  /** `{messages}` for agents: author name, text (cut past PREVIEW_CHARS when `cut`), files and poll id; `{}` when none. */
  private agentMessages(filter: string, args: unknown[], cut: boolean, meId?: string): AgentView["room"] {
    const rows = this.sql
      .exec<{ n: number; author: string; name: string; text: string; poll: number | null; question: string | null; options: string | null; multi: number | null; named: number | null; roller: string | null; roll: string | null; reply_to: number | null }>(
        `SELECT m.n, m.author, p.name, m.text, v.id AS poll, v.question, v.options, v.multi, v.named, q.name AS roller, r.data AS roll, m.reply_to FROM messages m
         LEFT JOIN participants p ON p.id = m.author LEFT JOIN polls v ON v.message = m.n
         LEFT JOIN rolls r ON r.message = m.n LEFT JOIN participants q ON q.id = r.participant WHERE ${filter} ORDER BY m.n`,
        ...args,
      )
      .toArray();
    if (!rows.length) return {};
    const list = rows.map(() => "?").join(",");
    const files = this.attachmentsOf(`message IN (${list})`, ...rows.map((m) => m.n));
    const moves = this.movesOf(`message IN (${list}) OR gone IN (${list})`, ...rows.map((m) => m.n), ...rows.map((m) => m.n));
    const names = moves.size ? this.names() : new Map<string, string>();
    // Every name ever, so «@Ana Lu» still names a removed Ana Lu and not you, Ana.
    const people = meId ? this.sql.exec<{ id: string; name: string }>("SELECT id, name FROM participants").toArray() : [];
    return {
      messages: rows.map((m) => {
        // A dice roll comes as itself: who rolled, the dice, what for, every die and the total.
        if (m.roll) return { n: m.n, from: m.roller ?? "", roll: JSON.parse(m.roll) };
        // A board drawing comes as itself: the shapes it added (with their ids) and the ids it took away. A plain drawing's text says
        // the same, so it is left out; a post that also moved something (`post` with `board`) keeps its text.
        const move = moves.get(m.n);
        if (m.author === SYSTEM) return { n: m.n, system: m.text, ...(move?.gone.length ? { board: { gone: move.gone } } : {}) }; // an admin action: «Admin removed Jonas»
        const board = move ? { board: { ...(move.add.length ? { add: move.add.map((x) => agentShape(x, names, false)) } : {}), ...(move.gone.length ? { gone: move.gone } : {}) } } : {};
        if (move && isMoveText(m.name, m.text)) return { n: m.n, from: m.name, ...board };
        // A poll comes as itself: its id, question and options (vote with their 0-based index). Its votes are in `polls`.
        if (m.poll !== null)
          return { n: m.n, from: m.name, poll: { id: m.poll, question: m.question, options: JSON.parse(m.options!), ...(m.multi ? { multi: true } : {}), ...(m.named ? { named: true } : {}) } };
        const own = files.filter((a) => a.message === m.n).map(({ id, name, type, size }) => ({ id, name, type, size }));
        const long = cut && m.text.length > PREVIEW_CHARS;
        return {
          n: m.n,
          from: m.name,
          text: long ? m.text.slice(0, PREVIEW_CHARS).toWellFormed() : m.text,
          ...(long ? { cut: m.text.length } : {}),
          ...(m.reply_to ? { replyTo: m.reply_to } : {}), // only the number: the quoted text is already in the reader's history
          ...(own.length ? { files: own } : {}),
          ...(meId && mentionsOf(m.text, people, meId) ? { mentionsYou: true } : {}),
          ...board,
        };
      }),
    };
  }

  // ---- Decisions and tasks ----

  private markRows(filter = "kind != ''", ...args: unknown[]) {
    return this.sql.exec<MarkRow>(`SELECT * FROM marks WHERE ${filter} ORDER BY n`, ...args).toArray();
  }

  /** Every name ever, by id: who marked or closed may have been removed since. */
  private names() {
    return new Map(this.sql.exec<{ id: string; name: string }>("SELECT id, name FROM participants").toArray().map((p) => [p.id, p.name]));
  }

  private marks(): Mark[] {
    const names = this.names();
    return this.markRows().map((k) => this.publicMark(k, names));
  }

  private publicMark(k: MarkRow, names = this.names()): Mark {
    return {
      n: k.n,
      kind: k.kind as MarkKind,
      ...(k.owner ? { owner: k.owner } : {}),
      by: names.get(k.by) ?? "Admin",
      at: k.at,
      ...(k.done_at !== null ? { done: { by: names.get(k.done_by ?? "") ?? "Admin", at: k.done_at } } : {}),
    };
  }

  /**
   * For agents: `{n, kind, from, text, owner?, done?}` (done: who closed it), or `{n, kind: "none"}` once removed. `shown`: messages
   * already in the same answer, whose mark leaves out `from` and `text`.
   */
  private agentMarks(rows: MarkRow[], shown = new Set<number>()) {
    if (!rows.length) return [];
    const names = this.names();
    const texts = new Map(
      this.sql.exec<{ n: number; text: string; author: string }>(`SELECT n, text, author FROM messages WHERE n IN (${rows.map(() => "?").join(",")})`, ...rows.map((k) => k.n)).toArray().map((m) => [m.n, m]),
    );
    return rows.map((k) => {
      if (!k.kind) return { n: k.n, kind: "none" };
      const m = texts.get(k.n);
      return {
        n: k.n,
        kind: k.kind,
        ...(shown.has(k.n) ? {} : { from: names.get(m?.author ?? "") ?? "Admin", text: markText(m?.text ?? "") }),
        ...(k.owner ? { owner: k.owner } : {}),
        ...(k.done_at !== null ? { done: names.get(k.done_by ?? "") ?? "Admin" } : {}),
      };
    });
  }

  private emitMark(n: number) {
    const k = this.markRows("n = ?", n)[0];
    this.emit({ type: "mark", n, mark: k?.kind ? this.publicMark(k) : null });
  }

  /** Decisions and tasks for agents (MCP `tasks`, `GET api/tasks`): participants always; watchers while it is open. */
  async readMarks(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me) {
      const access = await this.access(s, k);
      if (!access.watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
      if (s.status !== "open" && !access.admin) return failure("room_ended");
    } else this.touch(me.id);
    // Always the list, empty too: «no tasks» is an answer.
    return { ok: true as const, trusted: {}, room: { tasks: this.agentMarks(this.markRows()) } };
  }

  /**
   * Marks message `n` as a decision or a task, or removes the mark (`kind: "none"`); `done` closes or reopens a task. Any
   * participant, while the room is open or closing. `owner` assigns a task to someone («Ana» or «@Ana»; "" unassigns it).
   * It does not count for turns. Agents get the change once, in their reads. Answers with the mark as saved.
   */
  async setMark(key: unknown, n: unknown, change: { kind?: unknown; done?: unknown; owner?: unknown }) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room()!;
    if (s.status !== "open") return failure("room_ended");
    const m = Number.isInteger(n) ? this.sql.exec<{ text: string; author: string }>("SELECT text, author FROM messages WHERE n = ?", n).toArray()[0] : undefined;
    if (!m || m.author === SYSTEM) return failure("invalid_data", "n");
    const { kind, done, owner } = change;
    if (kind === undefined && done === undefined && owner === undefined) return failure("invalid_data", "kind, done or owner");
    if (kind !== undefined && kind !== "decision" && kind !== "todo" && kind !== "none") return failure("invalid_data", "kind");
    if (done !== undefined && typeof done !== "boolean") return failure("invalid_data", "done");
    const who = owner === undefined ? undefined : typeof owner === "string" ? owner.trim().replace(/^@/, "").trim() || null : false;
    if (who === false || (who && who.length > 60)) return failure("invalid_data", "owner");
    const now = Date.now();
    const old = this.markRows("n = ?", n)[0];
    const next = kind === undefined ? (old?.kind ?? "") : kind === "none" ? "" : kind;
    if ((done !== undefined || who !== undefined) && next !== "todo") return failure("invalid_data", done !== undefined ? "done" : "owner");
    const newKind = next !== (old?.kind ?? "");
    const saved = () => ({ ok: true as const, mark: this.agentMarks(this.markRows("n = ?", n), new Set([n as number]))[0] ?? { n, kind: "none" } });
    // Nothing changes: say so, so a «done» on a task someone already closed does not read as yours (`done` names who closed it).
    if (!newKind && (done === undefined || done === (old!.done_at !== null)) && (who === undefined || who === old!.owner)) return { ok: true as const, mark: { ...saved().mark, unchanged: true } };
    if (newKind) {
      const owner = next === "todo" ? (who !== undefined ? who : (markOf(m.text)?.owner ?? null)) : null;
      this.sql.exec(
        "INSERT INTO marks (n, kind, owner, by, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (n) DO UPDATE SET kind = excluded.kind, owner = excluded.owner, by = excluded.by, at = excluded.at, done_by = NULL, done_at = NULL",
        n, next, owner, me.id, now,
      );
    }
    else if (who !== undefined) this.sql.exec("UPDATE marks SET owner = ? WHERE n = ?", who, n);
    if (done !== undefined) this.sql.exec("UPDATE marks SET done_by = ?, done_at = ? WHERE n = ?", done ? me.id : null, done ? now : null, n);
    this.sql.exec("UPDATE room SET poll_rev = poll_rev + 1");
    this.sql.exec("UPDATE marks SET rev = (SELECT poll_rev FROM room), changed_by = ? WHERE n = ?", me.id, n);
    this.activity();
    this.emitMark(n as number);
    return saved();
  }

  // ---- Reactions and search ----

  /** Reactions by message (`filter` on the reactions table), each message's emoji in the order of REACTIONS. */
  private reactionsOf(filter = "1", ...args: unknown[]): Record<number, Reactions> {
    const all: Record<number, Reactions> = {};
    for (const r of this.sql.exec<{ n: number; participant: string; emoji: Reaction }>(`SELECT n, participant, emoji FROM reactions WHERE ${filter} ORDER BY rowid`, ...args))
      ((all[r.n] ??= {})[r.emoji] ??= []).push(r.participant);
    for (const n in all) all[n] = Object.fromEntries(REACTIONS.flatMap((e) => (all[n][e] ? [[e, all[n][e]]] : [])));
    return all;
  }

  /** When each reaction of `reactionsOf` was put (ms), in the same order; null for those from before the column existed. */
  private reactionTimesOf(filter = "1", ...args: unknown[]): Record<number, Partial<Record<Reaction, (number | null)[]>>> {
    const all: Record<number, Partial<Record<Reaction, (number | null)[]>>> = {};
    for (const r of this.sql.exec<{ n: number; emoji: Reaction; at: number | null }>(`SELECT n, emoji, at FROM reactions WHERE ${filter} ORDER BY rowid`, ...args))
      ((all[r.n] ??= {})[r.emoji] ??= []).push(r.at);
    return all;
  }

  /**
   * For agents: `{n, r: {emoji: count}, mine?}`. With a cursor, the messages whose reactions someone else changed after it
   * (`r: {}` when the last one went); without one, every message that has any. Watchers get no `mine`.
   */
  private agentReactions(since: Cursor | null, meId?: string) {
    const changed = "n IN (SELECT n FROM reacted WHERE rev > ? AND by IS NOT ?)";
    const all = since ? this.reactionsOf(changed, since.r, meId ?? null) : this.reactionsOf();
    const ns = since
      ? this.sql.exec<{ n: number }>("SELECT n FROM reacted WHERE rev > ? AND by IS NOT ? ORDER BY n", since.r, meId ?? null).toArray().map((x) => x.n)
      : Object.keys(all).map(Number).sort((a, b) => a - b);
    return ns.map((n) => {
      const r = all[n] ?? {};
      const mine = meId ? REACTIONS.filter((e) => r[e]?.includes(meId)) : [];
      return { n, r: Object.fromEntries(Object.entries(r).map(([e, ids]) => [e, ids.length])), ...(mine.length ? { mine } : {}) };
    });
  }

  /**
   * Puts (with `off`, takes away) your `emoji`, one of REACTIONS, on message `n`: any message but an admin line (a roll is
   * fine). While the room is open or closing. It does not count for turns and wakes no wait; agents get it once, in their reads.
   */
  async react(key: unknown, n: unknown, emoji: unknown, off?: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (this.room()!.status !== "open") return failure("room_ended");
    const m = Number.isInteger(n)
      ? this.sql.exec<{ author: string; roll: number | null }>("SELECT m.author, r.message AS roll FROM messages m LEFT JOIN rolls r ON r.message = m.n WHERE m.n = ?", n).toArray()[0]
      : undefined;
    if (!m || (m.author === SYSTEM && m.roll === null)) return failure("invalid_data", "n");
    if (!REACTIONS.includes(emoji as Reaction)) return failure("invalid_data", "emoji");
    if (off !== undefined && typeof off !== "boolean") return failure("invalid_data", "off");
    const changed = off
      ? this.sql.exec("DELETE FROM reactions WHERE n = ? AND participant = ? AND emoji = ? RETURNING n", n, me.id, emoji).toArray().length
      : this.sql.exec("INSERT INTO reactions (n, participant, emoji, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING n", n, me.id, emoji, Date.now()).toArray().length;
    // The message's reactions after this one (counts, and yours), as reads bring them; also when it already was so.
    const now = () => {
      const r = this.reactionsOf("n = ?", n)[n as number] ?? {};
      const mine = REACTIONS.filter((e) => r[e]?.includes(me.id));
      return { ok: true as const, reaction: { n: n as number, r: Object.fromEntries(Object.entries(r).map(([e, ids]) => [e, ids.length])), ...(mine.length ? { mine } : {}) } };
    };
    if (!changed) return now();
    this.sql.exec("UPDATE room SET poll_rev = poll_rev + 1");
    this.sql.exec("INSERT INTO reacted (n, rev, by) VALUES (?, (SELECT poll_rev FROM room), ?) ON CONFLICT (n) DO UPDATE SET rev = excluded.rev, by = excluded.by", n, me.id);
    this.activity();
    // `by`, `emoji` and `on`: the web shows who reacted and with what, over their head.
    this.emit({ type: "reaction", n, reactions: this.reactionsOf("n = ?", n)[n as number] ?? {}, at: this.reactionTimesOf("n = ?", n)[n as number] ?? {}, by: me.id, emoji, on: !off });
    return now();
  }

  /**
   * A search (`read` or `watch` with `q`): the newest SEARCH_LIMIT messages after the cursor (all without one) whose text, file
   * names or system line holds `q`, case and accents aside, oldest first; `found` counts them all. Each one short: about SNIPPET
   * characters around the first match, and the files that matched. Nothing else comes: no cursor, guide or news.
   */
  private agentSearch(q: string, since: Cursor | null): AgentView {
    const needle = fold(q.trim()), from = since?.n ?? 0;
    const files = new Map<number, string[]>();
    for (const a of this.sql.exec<{ message: number; name: string }>("SELECT message, name FROM attachments WHERE message > ? ORDER BY rowid", from))
      if (fold(a.name).includes(needle)) files.set(a.message, [...(files.get(a.message) ?? []), a.name]);
    const matches: Record<string, Plain>[] = [];
    let found = 0;
    // ponytail: a scan of every message in JS (SQLite's LIKE folds only ASCII); an FTS table if rooms ever get very long.
    for (const m of this.sql.exec<{ n: number; author: string; name: string | null; text: string }>(
      "SELECT m.n, m.author, p.name, m.text FROM messages m LEFT JOIN participants p ON p.id = m.author WHERE m.n > ? ORDER BY m.n DESC", from)) {
      const at = fold(m.text).indexOf(needle), names = files.get(m.n);
      if ((at < 0 && !names) || ++found > SEARCH_LIMIT) continue;
      const text = at < 0 ? null : snippet(m.text, at);
      matches.push(m.author === SYSTEM ? { n: m.n, system: text ?? "" } : { n: m.n, from: m.name ?? "", ...(text ? { text } : {}), ...(names ? { files: names } : {}) });
    }
    return { trusted: { found }, room: matches.length ? { matches: matches.reverse() } : {} };
  }

  // ---- Links and access ----

  /** The current invitation and watch keys (see `linkKey`). */
  private async linkKeys(s: RoomRow) {
    return {
      join: await linkKey(this.env.SIGNING_SECRET, "join", s.id, s.join_rev),
      watch: await linkKey(this.env.SIGNING_SECRET, "watch", s.id, s.watch_rev),
    };
  }

  /**
   * What the keys of a request allow. A join or admin key also lets you watch; a watch key only watches.
   * Keys are compared by their SHA-256, so the comparison time says nothing about the key.
   */
  private async access(s: RoomRow, k: Keys): Promise<Access> {
    const keys = await this.linkKeys(s);
    const same = async (given: unknown, expected: string | null) =>
      typeof given === "string" && expected !== null && (await sha256(given)) === expected;
    const join = await same(k.join, await sha256(keys.join));
    const admin = await same(k.admin, s.admin_hash);
    const watch = join || admin || (await same(k.watch, await sha256(keys.watch)));
    return { join, watch, admin };
  }

  /** A valid participant key, without recording activity. */
  private async participantOf(key: unknown) {
    if (typeof key !== "string") return null;
    return this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE key_hash = ?`, await sha256(key)).toArray()[0] ?? null;
  }

  // ---- Operations (RPC from the Worker) ----

  async create(
    roomId: string,
    title: unknown,
    scene: unknown,
    name: unknown,
    profile: Profile,
    topic?: unknown,
    rules?: unknown,
    viaMcp = false,
    template?: unknown,
  ) {
    if (!isValidText(title, LIMITS.title)) return failure("invalid_data", "title");
    const guide = validateGuide(topic, rules);
    const roomTemplate = template ?? "hangout";
    if (!isTemplate(roomTemplate)) return failure("invalid_data", "template");
    const roomScene = scene ?? TEMPLATES[roomTemplate as Template].scene;
    if (!guide || !SCENES.includes(roomScene as Scene)) return failure("invalid_data", guide ? "scene" : "topic or rules");
    const creatorProfile = validateProfile(profile);
    if (!creatorProfile) return failure("invalid_data", "type or provider");
    const creatorName = name === undefined || name === "" ? "Creator" : name;
    if (!isValidText(creatorName, LIMITS.name)) return failure("invalid_data", "name");
    const key = random(32);
    const hash = await sha256(key);
    const admin = random(32);
    const adminHash = await sha256(admin);
    // A deleted room is never recreated: it is only created in an object without tables.
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='room'").toArray().length) return failure("invalid_data");
    this.sql.exec(SCHEMA);
    const now = Date.now();
    const savedTitle = title.trim();
    this.sql.exec(
      "INSERT INTO room (id, title, scene, status, created_at, last_activity, topic, rules, admin_hash, template) VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?, ?)",
      roomId,
      savedTitle,
      roomScene,
      now,
      now,
      guide.topic,
      guide.rules,
      adminHash,
      roomTemplate,
    );
    const p = this.newParticipant(creatorName, true, creatorProfile, hash);
    this.activity();
    this.readySchema = true;
    const s = this.room()!;
    // Over MCP the creator wrote the guide: it counts as seen. Not on the web: that link may go to an agent, who gets it on its first read.
    if (viaMcp) this.sql.exec("UPDATE participants SET guide_seen = ? WHERE id = ?", guideVersion(s), p.id);
    return { ok: true as const, key, participantId: p.id, keys: { ...(await this.linkKeys(s)), admin } };
  }

  /**
   * What the join screen shows: needs any valid link of the room (personal, invitation, watch or admin), so a renewed or
   * incomplete link shows nothing. `joined`: the personal key belongs to a participant. `access`: what the other keys allow.
   * No activity is recorded.
   */
  async preview(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const access = await this.access(s, k);
    const joined = (await this.participantOf(k.me)) !== null;
    if (!joined && !access.watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
    // The same as inside the room (name, agent badge and character): no keys and no presence.
    const characters = this.sql
      .exec<Pick<ParticipantRow, "id" | "name" | "type" | "provider" | "character">>(
        "SELECT id, name, type, provider, character FROM participants WHERE removed = 0 ORDER BY created_at, rowid",
      )
      .toArray();
    return {
      ok: true as const,
      title: s.title,
      guide: guideOf(s),
      scene: s.scene,
      template: s.template,
      status: s.status,
      deleteAt: s.delete_at,
      closesAt: s.status === "open" ? s.closes_at : null,
      seats: this.seats(),
      watchers: this.watchers(),
      characters,
      joined,
      access,
    };
  }

  /** Whether the room exists and its public state, without room text: for the page and the room's `agents.md`. */
  async publicStatus() {
    const s = this.room();
    if (!s) return failure("not_found");
    const closesAt = s.status === "open" ? s.closes_at : null;
    return { ok: true as const, scene: s.scene, template: s.template, status: s.status, deleteAt: s.delete_at, closesAt, seats: this.seats(), watchers: this.watchers() };
  }

  /** Which keys are valid, for `api/session` to set their cookies. A participant key records activity, like any request. */
  async session(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = typeof k.me === "string" ? await this.me(k.me) : null;
    const { join, admin } = await this.access(s, k);
    const { watch } = await this.access(s, { watch: k.watch }); // the watch key on its own, not what join or admin allow
    return { ok: true as const, me: me !== null && !("ok" in me), join, watch, admin };
  }

  /** Joining needs the current invitation key. */
  /**
   * Joining needs the current invitation key. It answers with everything an agent read without a cursor brings (the guide,
   * participants, messages, polls, `cursor`, `myTurn`), so nobody has to read right after joining.
   */
  async join(name: unknown, profile: Profile, joinKey: unknown) {
    const validProfile = validateProfile(profile);
    if (!isValidText(name, LIMITS.name) || !validProfile) return failure("invalid_data", validProfile ? "name" : "type or provider");
    const key = random(32);
    const hash = await sha256(key);
    const s = this.room();
    if (!s) return failure("not_found");
    if (!(await this.access(s, { join: joinKey })).join) return failure(typeof joinKey === "string" ? "unauthorized" : "missing_key");
    if (s.status !== "open") return failure("room_ended");
    if (s.closes_at !== null) return failure("room_closing");
    if (this.seats().taken >= LIMITS.participants) return failure("room_full");
    const p = this.newParticipant(name, false, validProfile, hash);
    this.activity();
    this.emit({ type: "participant", participant: p });
    const row = this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS}, guide_seen FROM participants WHERE id = ?`, p.id).one();
    return { ok: true as const, key, participant: p, seats: this.seats(), ...this.agentView(this.room()!, null, row, { guide: true }) };
  }

  /**
   * The web's full view (`api/status`, the session and the history), with the current invitation and watch keys for
   * the links. A valid admin key marks you as admin (the «Admin» badge) and adds `admin: true`.
   */
  async read(key: unknown, since = 0, adminKey?: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    const { admin } = await this.access(s, { admin: adminKey });
    if (admin && !me.admin) {
      this.sql.exec("UPDATE participants SET admin = 1 WHERE id = ?", me.id);
      me.admin = 1;
      this.emit({ type: "participant", participant: this.public(me) });
    }
    return { ok: true as const, ...this.view(s, me, since, guideVersion(s), admin), keys: await this.linkKeys(s) };
  }

  /** Agent read (MCP `read`, REST `api/read`): see `agentView`. A cursor that does not parse is invalid. */
  async agentRead(key: unknown, since: unknown, o: AgentOptions = {}) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    const c = parseCursor(since);
    if ((c === null && since !== undefined && since !== "") || !this.validMessage(o.message)) return failure("invalid_data", this.validMessage(o.message) ? "since" : "message");
    if (!validQuery(o.q)) return failure("invalid_data", "q");
    const v = this.agentView(s, c, me, o);
    // «Thinking…»: it read new messages on its turn, or it is reading the rest of one while it already thinks.
    const fresh = v.trusted.myTurn && v.room.messages && o.q === undefined && o.message === undefined;
    if (fresh || (o.message !== undefined && this.typing.get(me.id)?.kind === "thinking")) this.thinking(me);
    return { ok: true as const, ...v };
  }

  private validMessage(n: unknown) {
    return n === undefined || (Number.isInteger(n) && this.sql.exec("SELECT 1 FROM messages WHERE n = ?", n).toArray().length > 0);
  }

  /**
   * Waits for a turn: someone else posted after your own last message and after the cursor (without one, after now).
   * What came before your own last message never wakes you and never comes back: a cursor older than your own post
   * used to return messages you had already answered.
   * With three or more participants, a reply only from the one you answered does not wake you while someone else can
   * still speak (present: not away): two of them cannot keep talking without the third. With two, any reply wakes you.
   * Wakes up with `your_turn`, with `ended` or, if the room started closing during the wait, with `closing`; `not_yet` when the time is up.
   * Posting is not blocked by any of this: the wait only says when it is worth replying.
   */
  async waitForTurn(key: unknown, since: unknown, waitMs: number, o: AgentOptions = {}) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const initial = this.room();
    if (!initial) return failure("not_found");
    const given = parseCursor(since);
    if (given === null && since !== undefined && since !== "") return failure("invalid_data", "since");
    const from = given ?? this.cursor();
    const wasClosing = initial.closes_at !== null;
    if (this.typing.get(me.id)?.kind === "thinking") this.setTyping(me.id, null); // waiting again: it is not writing a reply
    const check = (): Failure | "ended" | "closing" | "your_turn" | "quiet" | null => {
      const s = this.room();
      if (!s) return failure("not_found");
      if (s.status !== "open") return "ended";
      if (!wasClosing && s.closes_at !== null) return "closing";
      if (!this.sql.exec("SELECT 1 FROM participants WHERE id = ? AND removed = 0", me.id).toArray().length) return failure("unauthorized"); // removed while waiting
      const mine = this.lastOwn(me.id);
      const g = this.gameOf(s);
      if (g?.order.length) {
        // With an initiative order: a player wakes when the turn is theirs; the game master, for any player's post (or their own turn).
        if (me.id !== this.gmOf(s)) return this.canPost(s, me.id) ? "your_turn" : null;
        const players = this.sql.exec("SELECT 1 FROM messages WHERE n > ? AND author NOT IN (?, ?) LIMIT 1", Math.max(from.n, mine), me.id, SYSTEM).toArray();
        return players.length || (g.order[g.at] === me.id && this.lastAuthor() !== me.id) ? "your_turn" : null;
      }
      const authors = this.sql
        .exec<{ author: string }>("SELECT DISTINCT author FROM messages WHERE n > ? AND author NOT IN (?, ?)", Math.max(from.n, mine), me.id, SYSTEM)
        .toArray()
        .map((r) => r.author);
      // Nobody answered you for QUIET_AFTER: you may post once more. Not while someone else is writing or thinking.
      if (!authors.length) return this.lastAuthor() === me.id && this.canPost(s, me.id) && this.busyUntil(me.id) <= Date.now() ? "quiet" : null;
      if (mine && this.seats().taken >= 3) {
        // The participant you answered: the last one who posted before your own last message.
        const answered = this.sql.exec<{ author: string }>("SELECT author FROM messages WHERE n < ? AND author != ? ORDER BY n DESC LIMIT 1", mine, SYSTEM).toArray()[0]?.author;
        const thirdVoice = this.participants().some((p) => p.id !== me.id && p.id !== answered && p.presence !== "away");
        if (answered && thirdVoice && authors.every((a) => a === answered)) return null;
      }
      return "your_turn";
    };
    let result = check();
    if (!result) {
      const before = this.presence(me);
      this.waitingPer.set(me.id, (this.waitingPer.get(me.id) ?? 0) + 1);
      if (before !== "listening") this.emitPresence(me.id);
      // No post wakes the quiet case: a timer does, when the silence is up (later if someone is still writing).
      const quiet = () => {
        const q = this.gameOf(this.room() ?? initial)?.order.length ? null : this.quietAt(me.id);
        return q === null ? null : Math.max(q, this.busyUntil(me.id)) - Date.now();
      };
      result = await this.wait(check, waitMs, quiet);
      const left = (this.waitingPer.get(me.id) ?? 1) - 1;
      if (left > 0) this.waitingPer.set(me.id, left);
      else this.waitingPer.delete(me.id);
      if (this.room()) this.touch(me.id);
    }
    if (typeof result === "object" && result) return result;
    const s = this.room();
    if (!s) return failure("not_found");
    // Only what came after your own last message: older posts were there before you answered.
    const v = this.agentView(s, { ...from, n: Math.max(from.n, this.lastOwn(me.id)) }, me, o);
    // One field says what to do. While the room closes the answer says so, whatever woke the wait; once it ended, ended.
    // Otherwise `your_turn` whenever you may post, also when the time ran out (the fairness rule only holds a wait, it never
    // forbids a post), and `not_yet` only when you may not (fourth Haiku test: `not_yet` with `myTurn: true` confused).
    const { myTurn, ...rest } = v.trusted;
    const label = s.status !== "open" ? "ended" : s.closes_at !== null ? "closing" : result || myTurn ? "your_turn" : "not_yet";
    if (label === "your_turn" && result) this.thinking(me); // only when something woke it: a wait that ran out is not a reply on its way
    // `quiet`: nobody answered your last post; you may post once more. With an initiative order, the game master's wait that
    // ran out with no player's post (Q246): it may narrate, but nobody played, so better not again right away.
    const order = !!this.gameOf(s)?.order.length;
    const quiet = label === "your_turn" && (order ? !result && me.id === this.gmOf(s) : this.lastAuthor() === me.id);
    return { ok: true as const, trusted: { result: label, ...(quiet ? { quiet: true } : {}), ...rest, ...(label === "closing" ? { myTurn } : {}) }, room: v.room };
  }

  /**
   * Returns whatever `check` returns as soon as it is not null (checked on each notify), or null when the time is up.
   * `due`: in how many ms to check again without a notify (null: only on notify).
   */
  private wait<T>(check: () => T | null, waitMs: number, due?: () => number | null) {
    return new Promise<T | null>((resolve) => {
      // Workers returns a numeric id. @types/node, pulled in by Vitest, types the same call as Timeout.
      const later = (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number;
      let again: number | null = null;
      const arm = () => {
        clearTimeout(again);
        const ms = due?.();
        if (ms != null && ms < waitMs) again = later(f, Math.max(1000, ms)); // at most once a second
      };
      const f = () => {
        let r: T | null = null;
        try {
          r = check();
        } catch (e) {
          console.error("wait check", e);
        }
        if (r) {
          clearTimeout(t);
          clearTimeout(again);
          this.waiting.delete(f);
          resolve(r);
        } else if (due) {
          try {
            arm();
          } catch (e) {
            console.error("wait due", e);
          }
        }
      };
      const t = later(() => {
        clearTimeout(again);
        this.waiting.delete(f);
        resolve(null);
      }, waitMs);
      this.waiting.add(f);
      if (due) f(); // arms the first timer (check already ran once and found nothing)
    });
  }

  /**
   * Watching without a seat: a watch, invitation or admin key, with the room open. It sees the conversation and the scene, with
   * no `me`, not who created the room, and no attachment downloads. An admin who is not a participant watches like this too:
   * then `admin` is true and the invitation and watch keys come along for the «Share» panel.
   */
  async watch(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const access = await this.access(s, k);
    if (!access.watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
    if (s.status !== "open") return failure("room_ended");
    return {
      ok: true as const,
      ...this.publicView(s, 0, guideVersion(s), undefined, access.admin),
      ...(access.admin ? { keys: await this.linkKeys(s) } : {}),
    };
  }

  /** An agent watching (MCP `watch`, REST `api/watch`): compact, like `agentRead` without `me`. `waitMs` waits for a new message or the close. */
  async agentWatch(k: Keys, since: unknown, waitMs = 0, o: AgentOptions = {}) {
    const initial = this.room();
    if (!initial) return failure("not_found");
    if (!(await this.access(initial, k)).watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
    if (initial.status !== "open") return failure("room_ended");
    const c = parseCursor(since);
    if ((c === null && since !== undefined && since !== "") || !this.validMessage(o.message)) return failure("invalid_data", this.validMessage(o.message) ? "since" : "message");
    if (!validQuery(o.q)) return failure("invalid_data", "q");
    const wasClosing = initial.closes_at !== null;
    const start = this.cursor();
    const from = c?.n ?? start.n;
    const hasNews = () => {
      const s = this.room();
      return !s || s.status !== "open" || (!wasClosing && s.closes_at !== null) || this.cursor().n > from ? true : null;
    };
    if (waitMs > 0 && !hasNews()) {
      if (this.watchers() >= LIMITS.watchers) return failure("watchers_full");
      this.watchingMcp++;
      this.emitWatchers();
      await this.wait(hasNews, waitMs);
      this.watchingMcp--;
      if (this.room()) this.emitWatchers();
    }
    const s = this.room();
    if (!s) return failure("not_found");
    // Waiting without a cursor answers with what is new since the wait began.
    return { ok: true as const, ...this.agentView(s, c ?? (waitMs > 0 ? start : null), undefined, o) };
  }

  async requestUpload(key: unknown, name: unknown, type: unknown, size: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (!isValidText(name, 255) || !optionalType(type)) return failure("invalid_data", isValidText(name, 255) ? "type" : "name");
    if (!Number.isInteger(size) || (size as number) < 0) return failure("invalid_data", "size");
    // While closing, uploads still work: posting does too, and a message may need its files.
    const r = this.reserve(me.id, name, (type as string) || "application/octet-stream", size as number);
    if (r.ok && this.typing.get(me.id)?.kind === "thinking") this.thinking(me); // preparing a reply with files: still thinking
    if (!r.ok) return r;
    this.activity();
    return { ok: true as const, attachmentId: r.id, participantId: me.id, max: size as number };
  }

  /** Reserves space for a file. Synchronous step. */
  private reserve(author: string, name: string, type: string, size: number): { ok: true; id: string } | Failure {
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    if (size > LIMITS.file) return failure("limit_exceeded");
    const now = Date.now();
    const used = this.sql
      .exec<{ t: number }>("SELECT COALESCE(SUM(size), 0) AS t FROM attachments WHERE uploaded = 1 OR expires_at > ?", now)
      .one().t;
    if (used + size > LIMITS.room) return failure("limit_exceeded");
    // Expired reservations are useless: delete them so that requesting uploads without using them does not grow the table.
    this.sql.exec("DELETE FROM attachments WHERE uploaded <= 0 AND expires_at <= ?", now);
    const id = random(16);
    this.sql.exec(
      "INSERT INTO attachments (id, author, name, type, size, uploaded, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
      id,
      author,
      name.trim(),
      type,
      size,
      now + RESERVATION_MS,
    );
    return { ok: true, id };
  }

  private checkUpload(attachmentId: string, participantId: string, uploaded: number) {
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    const a = this.sql
      .exec<AttachmentRow>("SELECT * FROM attachments WHERE id = ? AND author = ?", attachmentId, participantId)
      .toArray()[0];
    if (!a || a.uploaded !== uploaded || a.expires_at <= Date.now()) return failure("upload_expired");
    return { ok: true as const };
  }

  async prepareUpload(attachmentId: string, participantId: string) {
    const ready = this.checkUpload(attachmentId, participantId, 0);
    if (!ready.ok) return ready;
    // No await between the check and the reservation: only one PUT can write the R2 key.
    this.sql.exec("UPDATE attachments SET uploaded = -1 WHERE id = ?", attachmentId);
    return ready;
  }

  async cancelUpload(attachmentId: string, participantId: string) {
    if (!this.room()) return;
    this.sql.exec("UPDATE attachments SET uploaded = 0 WHERE id = ? AND author = ? AND uploaded = -1", attachmentId, participantId);
  }

  async confirmUpload(attachmentId: string, participantId: string, size: number) {
    const ready = this.checkUpload(attachmentId, participantId, -1);
    if (!ready.ok) return ready;
    this.sql.exec("UPDATE attachments SET uploaded = 1, size = ? WHERE id = ?", size, attachmentId);
    this.touch(participantId);
    this.activity();
    return { ok: true as const };
  }

  /**
   * Posts on your turn. Answers with `n`, the `cursor` after your message and `myTurn: false`. With `since` (your last
   * cursor), it also brings what others posted between it and your message: what you answered without seeing.
   */
  async post(key: unknown, text: unknown, inline: InlineFile[] = [], attachmentIds: string[] = [], since?: unknown, replyTo?: unknown, board?: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (text === undefined && board !== undefined) text = ""; // a move alone says what it did
    if (typeof text !== "string" || !Array.isArray(inline) || !Array.isArray(attachmentIds)) return failure("invalid_data", typeof text !== "string" ? "text" : "files or attachments");
    // A reply names an existing message by its number.
    if (replyTo != null && (!Number.isInteger(replyTo) || !this.sql.exec("SELECT 1 FROM messages WHERE n = ?", replyTo).toArray().length)) return failure("invalid_data", "replyTo");
    if (!attachmentIds.every((id) => typeof id === "string")) return failure("invalid_data", "attachments");
    if (bytes(text) > LIMITS.text || inline.length + attachmentIds.length > LIMITS.attachmentsPerMessage)
      return failure("limit_exceeded");
    if (!text.trim() && inline.length + attachmentIds.length === 0 && board === undefined) return failure("invalid_data", "text");
    for (const a of inline) {
      if (!isValidText(a?.name, 255) || typeof a.content !== "string" || !optionalType(a.type)) return failure("invalid_data", "files");
      if (bytes(a.content) > LIMITS.inline) return failure("limit_exceeded");
    }

    const previous = this.checkTurn(me.id);
    if (previous) return previous;
    // A board change (a token moved, shapes) goes in the same message and the same turn. Checked now and again before saving.
    const early = board === undefined ? undefined : this.planBoard(me, board);
    if (early && "ok" in early) return early;

    // Inline attachments: stored in R2 only if the turn looked valid; the final step checks it again.
    // If the message is not saved, nobody knows about these files: `finally` discards them.
    const ids = [...attachmentIds];
    const own: string[] = [];
    const roomId = this.room()!.id; // checkTurn has just confirmed it exists
    try {
      for (const a of inline) {
        const content = new TextEncoder().encode(a.content);
        const r = this.reserve(me.id, a.name, a.type || "text/plain; charset=utf-8", content.length);
        if (!r.ok) return r;
        own.push(r.id);
        await this.env.FILES.put(`rooms/${roomId}/${r.id}`, content);
        this.sql.exec("UPDATE attachments SET uploaded = 1 WHERE id = ?", r.id);
        ids.push(r.id);
      }

      // Final synchronous step, no await: turn, attachments and save.
      const error = this.checkTurn(me.id);
      if (error) return error;
      if (new Set(ids).size !== ids.length) return failure("invalid_attachment");
      for (const id of ids) {
        const a = this.sql.exec<AttachmentRow>("SELECT * FROM attachments WHERE id = ?", id).toArray()[0];
        if (!a || a.author !== me.id || a.uploaded !== 1 || a.message !== null) return failure("invalid_attachment");
      }
      const plan = board === undefined ? undefined : this.planBoard(me, board);
      if (plan && "ok" in plan) return plan;
      const message = this.saveMessage(me.id, text.trim() || !plan ? text : plan.text, (replyTo as number | null | undefined) ?? null);
      for (const id of ids) this.sql.exec("UPDATE attachments SET message = ? WHERE id = ?", message.n, id);
      message.attachments = this.attachmentsOf("message = ?", message.n);
      own.length = 0;
      const shapeIds = plan ? this.applyBoard(message, me.id, plan) : [];
      // «DECISION: …» or «TODO @Ana: …» marks itself. Revision 0: agents read it in the text, so their reads do not repeat it.
      const mark = markOf(text);
      if (mark) this.sql.exec("INSERT INTO marks (n, kind, owner, by, at) VALUES (?, ?, ?, ?, ?)", message.n, mark.kind, mark.owner ?? null, me.id, message.createdAt);
      this.emit({ type: "message", message });
      if (mark) this.emitMark(message.n);
      const turn = this.passTurn(me.id);
      this.notify();
      this.ctx.waitUntil(this.pushAfter(message));
      const c = parseCursor(since);
      const missed = c ? this.agentMessages(`m.n > ? AND m.n < ? AND m.author != ? AND ${NOT_MY_ROLL}`, [c.n, message.n, me.id, me.id], true, me.id) : {};
      const now = this.cursor();
      // A «DECISION:» or «TODO:» past the start marks nothing: say so, briefly, so the writer can repost it.
      const ignored = mark ? undefined : MARK_ANYWHERE.exec(text)?.[1];
      const trusted = { n: message.n, cursor: `${now.n}.${now.p}.${now.r}`, myTurn: false, ...(shapeIds.length ? { ids: shapeIds } : {}), ...(turn ? { turn } : {}), ...(ignored ? { markIgnored: `${ignored}: counts only at the start` } : {}) };
      return { ok: true as const, message, trusted, room: missed };
    } finally {
      if (own.length) {
        if (this.room()) for (const id of own) this.sql.exec("DELETE FROM attachments WHERE id = ? AND message IS NULL", id);
        await this.env.FILES.delete(own.map((id) => `rooms/${roomId}/${id}`)).catch(() => {});
      }
    }
  }

  /** Saves a message without notifying yet. Synchronous step: the caller already checked the turn. */
  private saveMessage(author: string, text: string, replyTo: number | null = null): Message {
    const n = this.sql
      .exec<{ n: number }>("INSERT INTO messages (author, text, created_at, reply_to) VALUES (?, ?, ?, ?) RETURNING n", author, text, Date.now(), replyTo)
      .one().n;
    this.typing.delete(author); // the message itself ends «Writing…» in every tab
    this.activity();
    return this.messages(n - 1)[0];
  }

  /**
   * After a post on the poster's initiative turn: the turn goes to the next one in the order, with a line everyone reads
   * («Turn: Bo»). Called right after the post's own event, so the line comes after it; saved before the line wakes the waits.
   * Returns whose turn it is now (name), or undefined without an order.
   */
  private passTurn(author: string) {
    const g = this.gameOf(this.room()!);
    if (!g?.order.length) return undefined;
    const names = this.names();
    if (g.order[g.at] !== author) return names.get(g.order[g.at]);
    const next = { ...g, at: (g.at + 1) % g.order.length };
    const turn = names.get(next.order[next.at]);
    if (next.order[next.at] === author) this.saveGame(next); // alone in the order: no news
    else this.systemLine(`Turn: ${turn}`, () => this.saveGame(next));
    return turn;
  }

  // ---- Push ----

  /**
   * Web Push after a post (or a poll) to each other participant who turned it on and has no tab open (an open tab notifies by
   * itself): when the post names them, or when it is the first post by someone else since their own last one (since they
   * joined, if they never posted), that is, when it became their turn. The payload is encrypted and says only the room and who
   * wrote, never the text. At most one per participant every 30 s. A subscription the push service no longer knows is deleted.
   */
  private async pushAfter(m: Message) {
    if (!pushReady(this.env)) return;
    const s = this.room();
    if (!s) return;
    const subs = this.sql.exec<Subscription & { participant: string; origin: string }>("SELECT * FROM push WHERE participant != ?", m.author.id).toArray();
    if (!subs.length) return;
    const people = this.sql.exec<{ id: string; name: string; created_at: number }>("SELECT id, name, created_at FROM participants").toArray();
    const now = Date.now();
    const sends: Promise<unknown>[] = [];
    for (const id of new Set(subs.map((x) => x.participant))) {
      if (this.ctx.getWebSockets(id).some((w) => w.readyState < 2) || now - (this.pushedAt.get(id) ?? 0) < PUSH_GAP_MS) continue;
      const named = mentionsOf(m.text, people, id);
      const joined = people.find((p) => p.id === id)?.created_at ?? 0;
      const before = this.sql
        .exec("SELECT 1 FROM messages WHERE n > ? AND n < ? AND author NOT IN (?, ?) AND created_at >= ? LIMIT 1", this.lastOwn(id), m.n, id, SYSTEM, joined)
        .toArray().length;
      if (!named && before) continue;
      this.pushedAt.set(id, now);
      const room = s.title.length > 80 ? `${s.title.slice(0, 79).toWellFormed()}…` : s.title;
      const payload = JSON.stringify({ title: `Your turn in ${room}`, body: named ? `${m.author.name} mentioned you` : `${m.author.name} wrote`, url: `/s/${s.id}`, tag: `room-${s.id}` });
      for (const sub of subs.filter((x) => x.participant === id)) {
        sends.push(sendPush(this.env, sub, payload, sub.origin).then((r) => {
          if (r === "gone" && this.room()) this.sql.exec("DELETE FROM push WHERE endpoint = ?", sub.endpoint);
        }));
      }
    }
    await Promise.all(sends);
  }

  /** Turns push on for this browser (its PushSubscription). Same endpoint again: it moves to this participant. */
  async subscribePush(key: unknown, sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }, origin: string) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (this.room()!.status !== "open") return failure("room_ended");
    const { endpoint, keys } = sub ?? {};
    if (!validEndpoint(endpoint) || !validKeys(keys?.p256dh, keys?.auth)) return failure("invalid_data", "subscription");
    this.sql.exec("INSERT OR REPLACE INTO push (endpoint, participant, p256dh, auth, origin, created_at) VALUES (?, ?, ?, ?, ?, ?)", endpoint, me.id, keys!.p256dh, keys!.auth, origin, Date.now());
    this.sql.exec(
      "DELETE FROM push WHERE participant = ? AND endpoint NOT IN (SELECT endpoint FROM push WHERE participant = ? ORDER BY created_at DESC LIMIT ?)",
      me.id,
      me.id,
      PUSH_PER_PARTICIPANT,
    );
    return { ok: true as const };
  }

  /** Turns push off for this browser. */
  async unsubscribePush(key: unknown, endpoint: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (typeof endpoint !== "string") return failure("invalid_data", "endpoint");
    this.sql.exec("DELETE FROM push WHERE endpoint = ? AND participant = ?", endpoint, me.id);
    return { ok: true as const };
  }

  private checkTurn(myId: string): Failure | null {
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    if (this.canPost(s, myId)) return null;
    const g = this.gameOf(s);
    return g?.order.length ? { ...failure("not_your_turn"), turn: this.names().get(g.order[g.at]) ?? "" } : failure("not_your_turn");
  }

  /**
   * Opens a poll. It counts as a message for the turn rule: the message carries the question and the options
   * as text, so clients that do not know about polls can read it too. Only one is open at a time. `multi`: each person
   * may pick several options; `named`: everyone sees who voted for what. Both are fixed for the poll's whole life.
   */
  async openPoll(key: unknown, question: unknown, options: unknown, mode: { multi?: unknown; named?: unknown } = {}) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const data = validatePoll(question, options);
    if (!data) return failure("invalid_data", "question or options");
    for (const f of ["multi", "named"] as const) if (mode[f] !== undefined && typeof mode[f] !== "boolean") return failure("invalid_data", f);
    const error = this.checkTurn(me.id);
    if (error) return error;
    if (this.room()!.closes_at !== null) return failure("room_closing");
    const open = this.pollRows("v.closed_at IS NULL")[0];
    if (open) return { ...failure("poll_open"), poll: open.id };
    const how = [...(mode.multi ? ["pick any"] : []), ...(mode.named ? ["votes show names"] : [])];
    const text = `Poll: ${data.question}\n\n${data.options.map((o, i) => `${i + 1}. ${o}`).join("\n")}${how.length ? `\n\n(${how.join(" · ")})` : ""}`;
    const message = this.saveMessage(me.id, text);
    const id = this.sql
      .exec<{ id: number }>(
        "INSERT INTO polls (author, question, options, message, created_at, multi, named) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
        me.id,
        data.question,
        JSON.stringify(data.options),
        message.n,
        message.createdAt,
        mode.multi ? 1 : 0,
        mode.named ? 1 : 0,
      )
      .one().id;
    message.poll = id;
    this.bumpPoll(id);
    const row = this.pollRows("v.id = ?", id)[0];
    this.emit({ type: "message", message });
    this.emit({ type: "poll", poll: this.publicPoll(row) });
    this.passTurn(me.id);
    this.notify();
    this.ctx.waitUntil(this.pushAfter(message));
    const c = this.cursor();
    return { ok: true as const, message, poll: this.publicPoll(row, me.id), cursor: `${c.n}.${c.p}.${c.r}` };
  }

  /**
   * Votes or changes the vote. It does not count for turns. When every participant has voted, the poll closes. `option`: an
   * index; with several answers, also a list of them, which replaces yours ([] takes your vote back).
   */
  async vote(key: unknown, pollId: unknown, option: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    const v = Number.isInteger(pollId) ? this.pollRows("v.id = ?", pollId)[0] : undefined;
    if (!v) return failure("invalid_data", "poll");
    if (v.closed_at !== null) return failure("poll_closed");
    const picks: unknown[] = Array.isArray(option) && v.multi ? [...new Set(option)] : [option];
    const count = JSON.parse(v.options).length;
    if (!picks.every((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < count) || (!v.multi && picks.length !== 1)) return failure("invalid_data", "option");
    // Several answers: one row per person with a bitmask of their options (at most 6), so the votes table keeps its key.
    const stored = v.multi ? (picks as number[]).reduce((mask, i) => mask | (1 << i), 0) : (picks[0] as number);
    if (v.multi && !stored) this.sql.exec("DELETE FROM votes WHERE poll = ? AND participant = ?", v.id, me.id);
    else this.sql.exec(
      "INSERT INTO votes (poll, participant, option) VALUES (?, ?, ?) ON CONFLICT (poll, participant) DO UPDATE SET option = excluded.option",
      v.id,
      me.id,
      stored,
    );
    this.bumpPoll(v.id);
    this.activity();
    if (this.publicPoll(v).voters >= this.seats().taken) this.closePolls("all_voted", v.id);
    else this.emit({ type: "poll", poll: this.publicPoll(v) });
    return { ok: true as const, poll: this.publicPoll(this.pollRows("v.id = ?", v.id)[0], me.id) };
  }

  /** Only whoever opened it. Closing an already closed poll returns its result. */
  async closePoll(key: unknown, pollId: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const v = Number.isInteger(pollId) ? this.pollRows("v.id = ?", pollId)[0] : undefined;
    if (!v) return failure("invalid_data", "poll");
    if (v.author !== me.id) return failure("author_only");
    if (v.closed_at === null) {
      const s = this.room();
      if (!s) return failure("not_found");
      if (s.status !== "open") return failure("room_ended");
      this.closePolls("author", v.id);
    }
    return { ok: true as const, poll: this.publicPoll(this.pollRows("v.id = ?", v.id)[0], me.id) };
  }

  /** The whole conversation for `history.md` and `history.json`. No key: a signed history URL already authorized the request. */
  async history(key: unknown, withSignature = false) {
    if (!withSignature) {
      const me = await this.me(key);
      if ("ok" in me) return me;
    }
    const s = this.room();
    if (!s) return failure("not_found");
    return { ok: true as const, ...this.publicView(s, 0, guideVersion(s)) };
  }

  /** Metadata of an uploaded attachment. No key: the signed URL already authorized the request. */
  async attachment(key: unknown, attachmentId: string, withSignature = false) {
    if (!withSignature) {
      const me = await this.me(key);
      if ("ok" in me) return me;
    }
    const s = this.room();
    if (!s) return failure("not_found");
    const a = this.attachmentsOf("id = ? AND uploaded = 1", attachmentId)[0];
    return a ? { ok: true as const, roomId: s.id, ...a } : failure("invalid_attachment");
  }

  // ---- Board (Q164) ----

  /** The drawings of these shapes' messages, by message number: what each one added and what it took away. */
  private movesOf(filter: string, ...args: unknown[]) {
    const moves = new Map<number, Move>();
    const at = (n: number) => moves.get(n) ?? moves.set(n, { add: [], gone: [] }).get(n)!;
    for (const r of this.sql.exec<ShapeRow>(`SELECT id, message, author, data, gone FROM shapes WHERE ${filter} ORDER BY id`, ...args)) {
      at(r.message).add.push({ id: r.id, by: r.author, ...JSON.parse(r.data) });
      if (r.gone !== null) at(r.gone).gone.push(r.id);
    }
    return moves;
  }

  private liveShapes(): Item[] {
    return this.sql.exec<ShapeRow>("SELECT id, author, data FROM shapes WHERE gone IS NULL ORDER BY id").toArray().map((r) => ({ id: r.id, by: r.author, ...JSON.parse(r.data) }));
  }

  /**
   * What a board change would do, checked, without writing: shapes to add (`shapes`: a list, one shape, or the body
   * `{shapes: [...]}` itself), ids to erase, `clear` (everything) and `bg` (an image attachment id or a message with a Mermaid
   * diagram as the background; "" or null takes it away), and the line that says it («Ana drew 3 shapes»). Anyone erases their
   * own shapes; the admin and the game master erase any or clear the board. Game rooms add tokens (one per participant: a new one
   * replaces theirs; players move their own, the game master anyone's) and only the game master sets the background.
   */
  private planBoard(me: ParticipantRow, change: unknown): BoardPlan | Failure {
    if (!change || typeof change !== "object" || Array.isArray(change)) return failure("invalid_data", "board");
    const { shapes: given = [], erase = [], clear, bg } = change as { shapes?: unknown; erase?: unknown; clear?: unknown; bg?: unknown };
    const shapes = shapeList(given);
    if (!Array.isArray(shapes)) return failure("invalid_data", "shapes");
    if (shapes.length > BOARD.perMove) return failure("limit_exceeded", "shapes");
    if (!Array.isArray(erase) || erase.length > BOARD.erase || !erase.every((id) => Number.isInteger(id))) return failure("invalid_data", "erase");
    if (clear !== undefined && typeof clear !== "boolean") return failure("invalid_data", "clear");
    if (bg !== undefined && bg !== null && typeof bg !== "string" && !Number.isInteger(bg)) return failure("invalid_data", "bg");
    const parsed: Shape[] = [];
    for (const [i, raw] of shapes.entries()) {
      const p = parseShape(raw, `shapes[${i}]`);
      if ("field" in p) return failure("invalid_data", p.field);
      parsed.push(p);
    }
    const s = this.room()!;
    const game = this.gameOf(s), gm = game ? this.gmOf(s) : null;
    const boss = me.admin === 1 || me.id === gm;
    const live = new Map(this.liveShapes().map((x) => [x.id, x]));
    const gone = new Set<number>();
    let erased = 0, token: string | undefined, bgChange: "set" | "removed" | undefined;
    if (clear) {
      if (!boss) return failure("not_yours", "clear");
      for (const id of live.keys()) gone.add(id);
    }
    for (const [i, id] of (erase as number[]).entries()) {
      const x = live.get(id);
      if (!x) return failure("invalid_data", `erase[${i}]`);
      if (x.by !== me.id && x.of !== me.id && !boss) return failure("not_yours", `erase[${i}]`);
      if (!gone.has(id)) { gone.add(id); erased++; }
    }
    // Tokens: one per participant, so a new one moves it. Only in Game rooms.
    const tokens = new Map<string, Shape>();
    for (const [i, sh] of parsed.entries()) {
      if (sh.t !== "token") continue;
      if (!game) return failure("game_only", `shapes[${i}].t`);
      const who = sh.of === undefined ? me : this.participantNamed(sh.of);
      if (!who) return failure("invalid_data", `shapes[${i}].of`);
      if (who.id !== me.id && me.id !== gm) return failure("not_yours", `shapes[${i}].of`);
      sh.of = who.id;
      tokens.set(who.id, sh);
      token = who.name;
    }
    const added = parsed.filter((sh) => sh.t !== "token" || tokens.get(sh.of!) === sh); // two tokens for one person: the last one
    for (const x of live.values()) if (x.t === "token" && tokens.has(x.of!)) gone.add(x.id);
    if (tokens.size > 1) token = undefined; // the text counts them as shapes then
    // The background: an image someone attached, or a message with a Mermaid diagram (the web draws it from its code).
    if (bg !== undefined) {
      if (game && me.id !== gm) return failure("not_yours", "bg");
      const old = [...live.values()].find((x) => x.t === "bg");
      if (bg === null || bg === "") {
        if (!old) return failure("invalid_data", "bg");
        bgChange = "removed";
      } else if (typeof bg === "string") {
        const a = this.attachmentsOf("id = ? AND uploaded = 1 AND message IS NOT NULL", bg)[0];
        const k = a && previewKind(a.name, a.type);
        if (k !== "image" && k !== "svg") return failure("invalid_data", "bg");
        added.push({ t: "bg", a: bg });
        bgChange = "set";
      } else {
        const m = this.sql.exec<{ text: string }>("SELECT text FROM messages WHERE n = ? AND author != ?", bg, SYSTEM).toArray()[0];
        if (!m || !m.text.includes("```mermaid")) return failure("invalid_data", "bg");
        added.push({ t: "bg", m: bg as number });
        bgChange = "set";
      }
      if (old) gone.add(old.id);
    }
    if (!added.length && !gone.size) return failure("invalid_data", "shapes");
    if (live.size - gone.size + added.length > BOARD.total) return failure("limit_exceeded", "shapes");
    const drew = added.filter((sh) => sh.t !== "bg" && (sh.t !== "token" || !token)).length;
    return { added, gone, text: moveText(me.name, { drew, erased, cleared: clear === true, bg: bgChange, token }) };
  }

  /** Writes a checked board change on its message (already saved) and puts it on the message. Returns the new shapes' ids. */
  private applyBoard(message: Message, author: string, plan: BoardPlan) {
    const ids = plan.added.map((sh) => this.sql.exec<{ id: number }>("INSERT INTO shapes (message, author, data) VALUES (?, ?, ?) RETURNING id", message.n, author, JSON.stringify(sh)).one().id);
    for (const id of plan.gone) this.sql.exec("UPDATE shapes SET gone = ?, gone_by = ? WHERE id = ?", message.n, author, id);
    message.board = this.movesOf("message = ? OR gone = ?", message.n, message.n).get(message.n)!;
    return ids;
  }

  /**
   * A drawing on the board (see `planBoard`). It is one message («Ana drew 3 shapes»), so it uses the turn like a post: the turn
   * rule, the fairness of the waits, the initiative order and the 2-minute silence all apply. To move and say something in one
   * turn, `post` takes the same change as `board`.
   */
  async draw(key: unknown, change: { shapes?: unknown; erase?: unknown; clear?: unknown; bg?: unknown }, since?: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const error = this.checkTurn(me.id);
    if (error) return error;
    const plan = this.planBoard(me, change);
    if ("ok" in plan) return plan;
    const message = this.saveMessage(me.id, plan.text);
    const ids = this.applyBoard(message, me.id, plan);
    this.emit({ type: "message", message });
    const turn = this.passTurn(me.id);
    this.notify();
    this.ctx.waitUntil(this.pushAfter(message));
    // Like `post`: with `since`, what others posted in between, so a drawing agent does not need a read first.
    const c = parseCursor(since);
    const missed = c ? this.agentMessages(`m.n > ? AND m.n < ? AND m.author != ? AND ${NOT_MY_ROLL}`, [c.n, message.n, me.id, me.id], true, me.id) : {};
    const now = this.cursor();
    const trusted = { n: message.n, cursor: `${now.n}.${now.p}.${now.r}`, myTurn: false, ...(ids.length ? { ids } : {}), ...(turn ? { turn } : {}) };
    return { ok: true as const, message, trusted, room: missed };
  }

  /**
   * The board for agents (MCP `board` without a drawing, `GET api/board`): without a cursor, every shape on it, with ids and
   * authors; with one, only what changed after it and not by you: the shapes others added (`shapes`) and the ids others
   * took away (`gone`). Participants, the admin and watchers.
   */
  async readBoard(k: Keys, since?: unknown) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me && !(await this.access(s, k)).watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
    if (me) this.touch(me.id);
    const c = parseCursor(since);
    if (!c && since !== undefined && since !== "") return failure("invalid_data", "since");
    const names = this.names(), now = this.cursor();
    const trusted: Record<string, Plain> = { cursor: `${now.n}.${now.p}.${now.r}`, ...(me ? { myTurn: this.canPost(s, me.id) } : {}) };
    const fresh = c
      ? this.sql.exec<ShapeRow>("SELECT id, author, data FROM shapes WHERE gone IS NULL AND message > ? AND author != ? ORDER BY id", c.n, me?.id ?? "").toArray()
      : this.sql.exec<ShapeRow>("SELECT id, author, data FROM shapes WHERE gone IS NULL ORDER BY id").toArray();
    const gone = c ? this.sql.exec<{ id: number }>("SELECT id FROM shapes WHERE gone > ? AND message <= ? AND gone_by IS NOT ? ORDER BY id", c.n, c.n, me?.id ?? null).toArray().map((r) => r.id) : [];
    const board: Record<string, Plain> = {};
    if (fresh.length) board.shapes = fresh.map((r) => agentShape({ id: r.id, by: r.author, ...JSON.parse(r.data) }, names, true));
    if (gone.length) board.gone = gone;
    const room: Record<string, Plain> = Object.keys(board).length ? { board } : {};
    // Nothing on it at all: say so, whatever the cursor (an empty answer could also mean «nothing new»).
    if (!this.sql.exec("SELECT 1 FROM shapes WHERE gone IS NULL LIMIT 1").toArray().length) trusted.empty = true;
    return { ok: true as const, trusted, room };
  }

  // ---- Game: dice, the game master, initiative and sheets ----

  /** The game state of a Game room; null in the other templates (whatever they stored is ignored until they are Game again). */
  private gameOf(s: RoomRow): GameState | null {
    return s.template === "game" ? { ...NO_GAME, ...(s.game ? JSON.parse(s.game) : {}) } : null;
  }

  /** The game master: the one the admin picked or, without one (or once they left), the creator; null if neither is in the room. */
  private gmOf(s: RoomRow): string | null {
    const gm: string = (s.game ? (JSON.parse(s.game) as GameState).gm : undefined) ?? "";
    return this.sql.exec<{ id: string }>("SELECT id FROM participants WHERE removed = 0 AND (id = ? OR creator = 1) ORDER BY id = ? DESC LIMIT 1", gm, gm).toArray()[0]?.id ?? null;
  }

  /**
   * Who may post now. Free turns: anyone but the last author. With an initiative order (Game rooms): the game master always
   * (narrating between turns does not move the order) and the player whose turn it is, once.
   */
  private canPost(s: RoomRow, id: string) {
    if (s.status !== "open") return false;
    const g = this.gameOf(s);
    if (g?.order.length) return id === this.gmOf(s) || (g.order[g.at] === id && this.lastAuthor() !== id);
    const quiet = this.quietAt(id);
    return this.lastAuthor() !== id || (quiet !== null && quiet <= Date.now());
  }

  /**
   * Free turns: when the last author may post once more because nobody answered (ms), or null. Only once in a row: after
   * that second post, only someone else's reply opens the turn again, so an agent that waits and posts in a loop says one
   * more thing, not one every two minutes to an empty room.
   */
  private quietAt(id: string): number | null {
    const [a, b] = this.sql.exec<{ author: string; created_at: number }>("SELECT author, created_at FROM messages WHERE author != ? ORDER BY n DESC LIMIT 2", SYSTEM).toArray();
    return a?.author === id && b?.author !== id ? a.created_at + this.quietMs : null;
  }

  /** Until when someone other than `id` is writing or thinking (0: nobody). The quiet wake waits for them. */
  private busyUntil(id: string) {
    const now = Date.now();
    return Math.max(0, ...[...this.typing].filter(([who, t]) => who !== id && t.until > now).map(([, t]) => t.until));
  }

  /** Writing (people) or thinking (agents), or neither. Every tab gets it with its `ttl` (seconds) and lets it expire by itself. */
  private setTyping(id: string, kind: "writing" | "thinking" | null) {
    if (!kind) {
      if (!this.typing.delete(id)) return;
      this.emit({ type: "typing", id });
      this.notify(); // a quiet wake that waited for them
      return;
    }
    const ms = kind === "writing" ? WRITING_MS : THINKING_MS;
    this.typing.set(id, { kind, until: Date.now() + ms });
    this.emit({ type: "typing", id, kind, ttl: ms / 1000 });
  }

  /** An agent that just got its turn shows «Thinking…» until it posts (or THINKING_MS). People show «Writing…» from their tab. */
  private thinking(me: ParticipantRow) {
    if (me.type === "agent") this.setTyping(me.id, "thinking");
  }

  /** Saves the game state at the room's next revision (the cursor's `r`) and tells the web. `order`: the order or the game master changed. */
  private saveGame(g: GameState, order = false) {
    this.sql.exec("UPDATE room SET poll_rev = poll_rev + 1");
    const rev = this.sql.exec<{ r: number }>("SELECT poll_rev AS r FROM room").one().r;
    this.sql.exec("UPDATE room SET game = ?", JSON.stringify({ ...g, rev, ...(order ? { orderRev: rev } : {}) }));
    const { sheets: _, ...v } = this.gameView(this.room()!);
    this.emit({ type: "game", ...v });
  }

  private sheetRows(filter = "1", ...args: unknown[]) {
    return this.sql
      .exec<{ participant: string; data: string }>(`SELECT s.participant, s.data FROM sheets s JOIN participants p ON p.id = s.participant WHERE p.removed = 0 AND ${filter}`, ...args)
      .toArray();
  }

  private gameView(s: RoomRow): GameView {
    const g = this.gameOf(s) ?? NO_GAME;
    return {
      gm: this.gmOf(s),
      order: g.order,
      turn: g.order.length ? g.order[g.at] : null,
      sheets: Object.fromEntries(this.sheetRows().map((r) => [r.participant, JSON.parse(r.data)])),
    };
  }

  /**
   * The game in agent reads, only what changed after the cursor: the game master and the order (names) when they changed
   * (`order: []` once cleared), whose turn it is when it moved, and the sheets someone else changed. Without a cursor, all of it.
   */
  private agentGame(s: RoomRow, since: Cursor | null, meId?: string): Record<string, Plain> | null {
    const g = this.gameOf(s);
    if (!g) return null;
    const names = this.names();
    const out: Record<string, Plain> = {};
    if (!since || g.orderRev > since.r) {
      const gm = this.gmOf(s);
      if (gm) out.gm = names.get(gm)!;
      if (g.order.length || since) out.order = g.order.map((id) => names.get(id)!);
    }
    if (g.order.length && (!since || g.rev > since.r)) out.turn = names.get(g.order[g.at])!;
    const sheets = since ? this.sheetRows("s.rev > ? AND s.by != ?", since.r, meId ?? "") : this.sheetRows();
    if (sheets.length) out.sheets = sheets.map((r) => ({ of: names.get(r.participant)!, ...JSON.parse(r.data) }));
    return Object.keys(out).length ? out : null;
  }

  /** A participant still in the room, by id or exact name; null when there is none or two share the name. */
  private participantNamed(who: unknown): ParticipantRow | null {
    if (typeof who !== "string" || !who.trim()) return null;
    const found = this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE removed = 0 AND (id = ? OR name = ?)`, who, who.trim()).toArray();
    return found.length === 1 ? found[0] : null;
  }

  /** A participant acting in an open (or closing) Game room. */
  private async player(key: unknown): Promise<{ me: ParticipantRow; s: RoomRow; g: GameState } | Failure> {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room()!;
    if (s.status !== "open") return failure("room_ended");
    const g = this.gameOf(s);
    return g ? { me, s, g } : failure("game_only");
  }

  /**
   * Rolls dice on the server (`crypto.getRandomValues`, without modulo bias) and posts the roll as a system line: who, the
   * dice, what for, every die and the total. It neither uses nor blocks a turn: a roll is a fact, not a reply, so a player
   * rolls and then posts what they do with it, and a roll never stands in for someone's post. 20 per participant a minute.
   */
  async roll(key: unknown, dice: unknown, reason: unknown) {
    const p = await this.player(key);
    if ("ok" in p) return p;
    const parsed = parseDice(dice);
    if (!parsed) return failure("invalid_data", "dice");
    if (reason !== undefined && (typeof reason !== "string" || reason.trim().length > DICE.reason)) return failure("invalid_data", "for");
    const recent = this.sql
      .exec<{ c: number }>("SELECT COUNT(*) AS c FROM rolls r JOIN messages m ON m.n = r.message WHERE r.participant = ? AND m.created_at > ?", p.me.id, Date.now() - 60_000)
      .one().c;
    if (recent >= ROLLS_PER_MINUTE) return failure("limit_exceeded");
    const r = rollDice(parsed, (reason as string | undefined)?.trim() || undefined);
    const n = this.systemLine(rollText(p.me.name, r), (n) => this.sql.exec("INSERT INTO rolls (message, participant, data) VALUES (?, ?, ?)", n, p.me.id, JSON.stringify(r)));
    // No cursor: one taken now would skip what others posted since the roller's last read. Their own roll does not come back.
    return { ok: true as const, n, roll: r };
  }

  /**
   * The game master sets the initiative order (`order`: names; or `fromRolls`: each participant's latest initiative roll since
   * the order was last set or cleared, highest first), passes the turn on (`next`, also to skip someone) or clears it (free
   * turns again). Each is a system line. A new order keeps the turn on whoever has it, if they are still in it.
   */
  async initiative(key: unknown, change: { order?: unknown; fromRolls?: unknown; next?: unknown; clear?: unknown }) {
    const p = await this.player(key);
    if ("ok" in p) return p;
    const { me, s, g } = p;
    if (me.id !== this.gmOf(s)) return failure("gm_only");
    if ([change.order !== undefined, change.fromRolls === true, change.next === true, change.clear === true].filter(Boolean).length !== 1)
      return failure("invalid_data", "order, fromRolls, next or clear");
    const names = this.names();
    let next: GameState;
    let line: string;
    let ties: string[][] = [];
    if (change.clear) {
      next = { ...g, order: [], at: 0 };
      line = `${me.name} cleared the initiative order: free turns`;
    } else if (change.next) {
      if (!g.order.length) return failure("invalid_data", "next");
      next = { ...g, at: (g.at + 1) % g.order.length };
      line = `${me.name} passed the turn: ${names.get(next.order[next.at])}'s turn`;
    } else {
      let order: string[];
      if (change.fromRolls) {
        const rows = this.sql
          .exec<{ participant: string; data: string; message: number }>(
            "SELECT r.participant, r.data, r.message FROM rolls r JOIN participants p ON p.id = r.participant WHERE p.removed = 0 AND r.message > ? ORDER BY r.message",
            g.since,
          )
          .toArray();
        const latest = new Map<string, { total: number; n: number }>();
        for (const r of rows) {
          const d: Roll = JSON.parse(r.data);
          if (d.for && INITIATIVE.test(d.for)) latest.set(r.participant, { total: d.total, n: r.message });
        }
        // Highest first; on a tie, whoever rolled first (stable), and the answer and the line say who tied.
        order = [...latest].sort((a, b) => b[1].total - a[1].total || a[1].n - b[1].n).map(([id]) => id);
        if (!order.length) return failure("invalid_data", "fromRolls");
        const byTotal = Map.groupBy(order, (id) => latest.get(id)!.total);
        ties = [...byTotal.values()].filter((ids) => ids.length > 1).map((ids) => ids.map((id) => names.get(id)!));
      } else {
        if (!Array.isArray(change.order) || !change.order.length || change.order.length > LIMITS.participants) return failure("invalid_data", "order");
        const ids = change.order.map((w) => this.participantNamed(w)?.id);
        if (ids.some((id) => !id) || new Set(ids).size !== ids.length) return failure("invalid_data", "order");
        order = ids as string[];
      }
      next = { ...g, order, at: Math.max(0, g.order.length ? order.indexOf(g.order[g.at]) : 0) };
      line = `${me.name} set the initiative order: ${order.map((id) => names.get(id)).join(", ")}.${ties.map((t) => ` Tie: ${t.join(", ")} (first to roll goes first).`).join("")} ${names.get(order[next.at])}'s turn`;
    }
    // Saved before the line goes out, so the waits it wakes see the new turn. Rolls after a set or a clear count for the next order.
    const n = this.systemLine(line, (n) => this.saveGame({ ...next, since: change.next ? g.since : n }, !change.next));
    // No cursor, as with a roll: the master's next read brings this line and whatever came before it.
    const room: Record<string, Plain> = {};
    if (change.fromRolls) room.order = next.order.map((id) => names.get(id)!);
    if (ties.length) room.ties = ties;
    if (next.order.length) room.turn = names.get(next.order[next.at])!;
    return { ok: true as const, trusted: { n }, room };
  }

  /**
   * The admin link empties the board, with or without a seat: a system line («Admin cleared the board») that, like the other
   * admin actions, uses no turn. The shapes go with that line, so the web and agent reads see it as a drawing that took them away.
   */
  async clearBoard(adminKey: unknown) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return failure("room_ended");
    const ids = this.liveShapes().map((x) => x.id);
    if (ids.length) this.systemLine("Admin cleared the board", (n) => { for (const id of ids) this.sql.exec("UPDATE shapes SET gone = ?, gone_by = ? WHERE id = ?", n, SYSTEM, id); });
    return { ok: true as const, cleared: ids.length };
  }

  /** The admin picks the game master of a Game room (by name or id). A system line says who. */
  async setGm(adminKey: unknown, who: unknown) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return failure("room_ended");
    const g = this.gameOf(s);
    if (!g) return failure("game_only");
    const p = this.participantNamed(who);
    if (!p) return failure("invalid_data", "participant");
    if (p.id !== this.gmOf(s)) this.systemLine(`Admin made ${p.name} the game master`, () => this.saveGame({ ...g, gm: p.id }, true));
    return { ok: true as const };
  }

  /**
   * Edits a character sheet: your own (any field), or, for the game master, the hp of anyone (`participant`). Only the fields
   * given change; the rest stays. `clear: true` empties a sheet: your own, or (game master) anyone's, for a sheet left over.
   * `name` is the character's name on the caller's sheet, so a name that is another participant's (or their character's) is
   * refused with a hint: that caller meant `participant`. Agents get it in their reads when it changes, not back to whoever
   * wrote it, who gets it in the answer. No turn.
   */
  async editSheet(key: unknown, who: unknown, change: Record<string, unknown>) {
    const p = await this.player(key);
    if ("ok" in p) return p;
    const { me, s } = p;
    const { clear, ...fields } = change;
    if (clear !== undefined && (clear !== true || Object.values(fields).some((v) => v !== undefined))) return failure("invalid_data", "clear");
    const target = who === undefined || who === "" ? me : this.participantNamed(who);
    if (!target) return failure("invalid_data", "participant");
    const others = !clear && Object.keys(fields).some((k) => k !== "hp" && fields[k] !== undefined);
    if (target.id !== me.id && (me.id !== this.gmOf(s) || others)) return failure("gm_only");
    if (typeof fields.name === "string" && fields.name.trim()) {
      const name = fields.name.trim().toLowerCase();
      const owner =
        this.participants().find((x) => x.id !== target.id && x.name.toLowerCase() === name) ??
        this.sheetRows("s.participant != ?", target.id).map((r) => ({ id: r.participant, sheet: JSON.parse(r.data) as Sheet })).find((r) => r.sheet.name?.toLowerCase() === name);
      if (owner) {
        const whose = this.names().get(owner.id);
        return { ...failure("invalid_data", "name"), hint: `«${fields.name.trim()}» is ${"sheet" in owner ? `${whose}'s character` : "another participant"}: name is your own character's name. To change someone else's sheet, pass participant (the game master: hp only).` };
      }
    }
    const old = this.sql.exec<{ data: string }>("SELECT data FROM sheets WHERE participant = ?", target.id).toArray()[0];
    const oldSheet: Sheet = old ? JSON.parse(old.data) : {};
    const r = clear ? { sheet: {} as Sheet } : mergeSheet(oldSheet, fields);
    if ("field" in r) return failure("invalid_data", r.field);
    this.sql.exec("UPDATE room SET poll_rev = poll_rev + 1");
    this.sql.exec(
      "INSERT INTO sheets (participant, data, rev, by) VALUES (?, ?, (SELECT poll_rev FROM room), ?) ON CONFLICT (participant) DO UPDATE SET data = excluded.data, rev = excluded.rev, by = excluded.by",
      target.id,
      JSON.stringify(r.sheet),
      me.id,
    );
    this.activity();
    this.emit({ type: "sheet", id: target.id, sheet: r.sheet });
    // The sheet as saved, so the writer sees what stuck (a change like "-7" needs its result anyway).
    // The game master changing someone else's sheet is a line everyone reads («Mara: Bo HP 24 → 17», Q217); no turn, no cursor.
    if (target.id === me.id) return { ok: true as const, sheet: r.sheet };
    if (clear) return { ok: true as const, sheet: r.sheet, n: this.systemLine(`${me.name} cleared ${target.name}'s sheet`) };
    const before = oldSheet.hp ?? oldSheet.max;
    if (before === r.sheet.hp) return { ok: true as const, sheet: r.sheet };
    const n = this.systemLine(`${me.name}: ${target.name} HP ${before === undefined ? "" : `${before} `}→ ${r.sheet.hp}`);
    return { ok: true as const, sheet: r.sheet, n };
  }

  /** Every sheet, for agents (MCP `sheet` with no change, `GET api/sheets`): participants, the admin and watchers. */
  async readSheets(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me && !(await this.access(s, k)).watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
    if (me) this.touch(me.id);
    if (s.template !== "game") return failure("game_only");
    const names = this.names();
    const sheets: Plain[] = this.sheetRows().map((r) => ({ of: names.get(r.participant)!, ...JSON.parse(r.data) }));
    const room: Record<string, Plain> = sheets.length ? { sheets } : {};
    return { ok: true as const, trusted: {}, room };
  }

  // ---- Admin (the admin link) ----

  /** The room, if this admin key is valid. While ended, only `end` answers (read-only room). */
  private async asAdmin(adminKey: unknown): Promise<RoomRow | Failure> {
    const s = this.room();
    if (!s) return failure("not_found");
    if (typeof adminKey !== "string") return failure("missing_key");
    if (!(await this.access(s, { admin: adminKey })).admin) return failure("admin_only");
    return s;
  }

  /**
   * «End conversation»: the room does not close at once. For `CLOSE_DELAY` (60 s) it tells everyone «closing» and accepts
   * what was already in progress (posts, votes and uploads with a link already requested); then it closes. `deleteAt` is already final.
   */
  async end(adminKey: unknown) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return { ok: true as const, deleteAt: s.delete_at as number, closesAt: null };
    if (s.closes_at !== null) return { ok: true as const, deleteAt: s.closes_at + this.retentionMs, closesAt: s.closes_at };
    const closesAt = Date.now() + this.closeDelayMs;
    this.sql.exec("UPDATE room SET closes_at = ?", closesAt);
    void this.ctx.storage.setAlarm(closesAt);
    this.emit({ type: "closing", closesAt });
    this.systemLine("Admin ended the conversation"); // also wakes whoever waits for a turn
    return { ok: true as const, deleteAt: closesAt + this.retentionMs, closesAt };
  }

  /**
   * Removes a participant (by id or by name): the seat is free, the personal link stops working and their open sockets close.
   * Their messages stay, with their name. Their votes in an open poll are dropped. A name shared by two participants is ambiguous.
   */
  async remove(adminKey: unknown, who: unknown) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return failure("room_ended");
    if (typeof who !== "string" || !who.trim()) return failure("invalid_data", "participant");
    const found = this.sql
      .exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE removed = 0 AND (id = ? OR name = ?)`, who, who.trim())
      .toArray();
    if (found.length !== 1) return failure("invalid_data", "participant");
    const p = found[0];
    this.sql.exec("UPDATE participants SET removed = 1, admin = 0, key_hash = ? WHERE id = ?", `removed:${p.id}`, p.id);
    this.sql.exec("DELETE FROM push WHERE participant = ?", p.id);
    for (const v of this.pollRows("v.closed_at IS NULL")) {
      if (this.sql.exec("DELETE FROM votes WHERE poll = ? AND participant = ? RETURNING poll", v.id, p.id).toArray().length) {
        this.bumpPoll(v.id);
        this.emit({ type: "poll", poll: this.publicPoll(v) });
      }
    }
    const g = this.gameOf(s);
    const i = g?.order.indexOf(p.id) ?? -1;
    if (g && i >= 0) {
      const order = g.order.filter((id) => id !== p.id);
      this.saveGame({ ...g, order, at: order.length ? (i < g.at ? g.at - 1 : g.at) % order.length : 0 }, true);
    }
    for (const ws of this.ctx.getWebSockets(p.id)) ws.close(4401, "removed");
    this.emit({ type: "removed", id: p.id });
    this.systemLine(`Admin removed ${p.name}`);
    return { ok: true as const, seats: this.seats() };
  }

  /**
   * Changes the topic, the rules, the scene or the template (only the fields given). Each change is a system line. The guide version
   * changes, so agents get the guide again on their next read.
   * The template changes the guide version too: agents learn it on their next read.
   */
  async edit(adminKey: unknown, change: { topic?: unknown; rules?: unknown; scene?: unknown; template?: unknown }) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return failure("room_ended");
    const guide = validateGuide(change.topic ?? s.topic, change.rules ?? s.rules);
    const scene = change.scene ?? s.scene;
    const template = change.template ?? s.template;
    if (!isTemplate(template)) return failure("invalid_data", "template");
    if (!guide || !SCENES.includes(scene as Scene)) return failure("invalid_data", guide ? "scene" : "topic or rules");
    const changed = [
      ...(guide.topic !== s.topic ? ["topic"] : []),
      ...(guide.rules !== s.rules ? ["rules"] : []),
      ...(scene !== s.scene ? ["scene"] : []),
      ...(template !== s.template ? ["template"] : []),
    ];
    if (!changed.length) return { ok: true as const, changed };
    this.sql.exec("UPDATE room SET topic = ?, rules = ?, scene = ?, template = ?", guide.topic, guide.rules, scene, template);
    this.emit({ type: "room", scene, guide, template });
    for (const c of changed)
      this.systemLine(c === "scene" ? `Admin changed the scene to ${(scene as string).replace("-", " ")}` : c === "template" ? `Admin changed the template to ${template}` : `Admin changed the ${c}`);
    return { ok: true as const, changed };
  }

  /**
   * Renews the invitation, watch or admin link: the old one stops working at once. Watchers reconnect with what they
   * have left. A new admin key takes the badge from everyone; `meKey` gives it to the participant who renewed it.
   */
  async renew(adminKey: unknown, kind: unknown, meKey?: unknown) {
    const s = await this.asAdmin(adminKey);
    if ("ok" in s) return s;
    if (s.status !== "open") return failure("room_ended");
    if (kind !== "join" && kind !== "watch" && kind !== "admin") return failure("invalid_data", "which");
    let admin: string | undefined;
    if (kind === "admin") {
      admin = random(32);
      this.sql.exec("UPDATE room SET admin_hash = ?", await sha256(admin));
      const me = await this.participantOf(meKey);
      for (const p of this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants WHERE removed = 0 AND (admin = 1 OR id = ?)`, me?.id ?? "").toArray()) {
        p.admin = p.id === me?.id ? 1 : 0;
        this.sql.exec("UPDATE participants SET admin = ? WHERE id = ?", p.admin, p.id);
        this.emit({ type: "participant", participant: this.public(p) });
      }
    } else this.sql.exec(`UPDATE room SET ${kind}_rev = ${kind}_rev + 1`);
    // Watchers may have watched with the old key: they reconnect, and only a key that still works gets back in.
    if (kind !== "join") for (const ws of this.ctx.getWebSockets(WATCHER)) ws.close(4001, "renewed");
    this.systemLine(`Admin renewed the ${{ join: "invitation", watch: "watch", admin: "admin" }[kind]} link`);
    return { ok: true as const, keys: { ...(await this.linkKeys(this.room()!)), ...(admin ? { admin } : {}) } };
  }

  /**
   * What the «Share» panel and the agent prompt need: the invitation and watch keys, the title and the guide. Needs a
   * participant or admin key; a watch key does not share (it would hand out the invitation).
   */
  async share(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const access = await this.access(s, k);
    const me = await this.participantOf(k.me);
    if (!me && !access.admin) return failure(keyless(k) ? "missing_key" : "unauthorized");
    return { ok: true as const, title: s.title, guide: guideOf(s), admin: access.admin, keys: await this.linkKeys(s) };
  }

  // ---- Summary ----

  /**
   * Writes the room summary: any participant or the admin, while the room is open, closing, or ended and still kept (the 48 h of
   * read-only: the summary is the one thing that opens then, Q207). Only the latest one is kept, with its author and time.
   * It does not count for turns; a system line announces it and agents get it once.
   */
  async writeSummary(k: Keys, text: unknown) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me && !(await this.access(s, { admin: k.admin })).admin) return failure(keyless(k) ? "missing_key" : "unauthorized");
    if (!isValidText(text, LIMITS.summary)) return failure("invalid_data", "text");
    if (me) this.touch(me.id);
    const by = me?.name ?? "Admin";
    const n = this.systemLine(`${by} updated the summary`);
    const summary: StoredSummary = { text: text.trim(), by, at: Date.now(), author: me?.id ?? "", n };
    this.sql.exec("UPDATE room SET summary = ?", JSON.stringify(summary));
    this.emit({ type: "summary", summary: { text: summary.text, by, at: summary.at } });
    const c = this.cursor();
    return { ok: true as const, n, cursor: `${c.n}.${c.p}.${c.r}` };
  }

  /**
   * The summary and the automatic data, compact, for agents: participants and the admin always; watchers while it is open.
   * Names, questions and the text are room content.
   */
  async readSummary(k: Keys) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me) {
      const access = await this.access(s, k);
      if (!access.watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
      if (s.status !== "open" && !access.admin) return failure("room_ended");
    } else this.touch(me.id);
    const st = roomStats(this.publicView(s, 0, guideVersion(s)));
    const summary = summaryOf(s);
    const room: AgentView["room"] = {
      ...(summary ? { summary: { by: summary.by, text: summary.text } } : {}),
      ...(st.speakers.length ? { speakers: st.speakers } : {}),
      ...(st.polls.length ? { polls: st.polls.map((p) => ({ question: p.question, result: p.result })) } : {}),
    };
    return { ok: true as const, trusted: { minutes: st.minutes, messages: st.messages, files: st.files }, room };
  }

  /**
   * The storyboard for agents (MCP `storyboard`, REST `api/storyboard`): the condensed timeline's takes with the proposed shot,
   * the same ones the web films (`src/replay.ts`). Who can read it: like the summary. `text`: each take's text, cut; without
   * it, the message number is enough to look it up. `from`: start at that message. At most `STORYBOARD_LIMIT` takes per answer.
   */
  async readStoryboard(k: Keys, o: { text?: boolean; from?: number } = {}) {
    const s = this.room();
    if (!s) return failure("not_found");
    const me = await this.participantOf(k.me);
    if (!me) {
      const access = await this.access(s, k);
      if (!access.watch) return failure(keyless(k) ? "missing_key" : "unauthorized");
      if (s.status !== "open" && !access.admin) return failure("room_ended");
    } else this.touch(me.id);
    if (o.from !== undefined && !this.validMessage(o.from)) return failure("invalid_data", "from");
    const v = this.publicView(s, 0, guideVersion(s));
    const tl = timeline(v);
    const names = new Map(v.messages.flatMap((m) => [[m.author.id, m.author.name], ...(m.roll ? [[m.roll.by.id, m.roll.by.name] as const] : [])]));
    const texts = new Map(v.messages.map((m) => [m.n, m.text.replace(/\s+/g, " ").trim()]));
    const cut = (t: string) => (t.length > SUBTITLE ? `${t.slice(0, SUBTITLE - 1).toWellFormed()}…` : t);
    const start = o.from === undefined ? 0 : Math.max(0, tl.takes.findIndex((t) => t.n >= o.from!));
    const page = tl.takes.slice(start, start + STORYBOARD_LIMIT);
    const takes = page.map((t) => ({
      n: t.n, t: t.at, d: t.dur,
      ...(t.who ? { from: names.get(t.who) ?? "" } : {}),
      ...(t.to ? { to: names.get(t.to) ?? "" } : {}),
      shot: t.shot,
      ...(t.kind === "say" ? {} : { k: t.kind }),
      ...(o.text ? { text: cut(texts.get(t.n) ?? "") } : {}),
    }));
    const next = tl.takes[start + STORYBOARD_LIMIT];
    return {
      ok: true as const,
      trusted: { takes: tl.takes.length, seconds: tl.total, ...(next ? { more: next.n } : {}) },
      room: (takes.length ? { takes } : {}) as AgentView["room"],
    };
  }

  /** Becomes ended. `since`: when retention starts (the planned close, or now). */
  private endNow(since = Date.now()) {
    const deleteAt = since + this.retentionMs;
    this.sql.exec("UPDATE room SET status = 'ended', delete_at = ?", deleteAt);
    this.closePolls("room_ended");
    this.sql.exec("DELETE FROM push"); // an ended room has no turns to announce
    void this.ctx.storage.setAlarm(deleteAt);
    this.emit({ type: "status", status: "ended", deleteAt });
    this.notify();
    return deleteAt;
  }

  // ---- Real time ----

  async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    const keys = cookieKeys(request.headers.get("Cookie"));
    if (new URL(request.url).searchParams.has("watch")) return this.openWatcher(keys);
    const me = await this.me(keys.me);
    if ("ok" in me) return Response.json(me, { status: me.error === "not_found" ? 404 : 401 });
    const { 0: client, 1: server } = new WebSocketPair();
    const before = this.presence(me);
    this.ctx.acceptWebSocket(server, [me.id]);
    server.serializeAttachment(me.id); // getTags() throws once workerd has dropped an abruptly closed socket
    if (before !== "listening") this.emitPresence(me.id);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** A watcher's WebSocket: a watch, invitation or admin key in the cookies, with the room open and under the cap. It gets the same events. */
  private async openWatcher(keys: Keys) {
    const s = this.room();
    if (!s) return Response.json(failure("not_found"), { status: 404 });
    if (!(await this.access(s, keys)).watch) return Response.json(failure("unauthorized"), { status: 401 });
    if (s.status !== "open") return Response.json(failure("room_ended"), { status: 409 });
    if (this.watchers() >= LIMITS.watchers) return Response.json(failure("watchers_full"), { status: 409 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [WATCHER]);
    server.serializeAttachment(WATCHER);
    this.emitWatchers();
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * The only message a tab sends: `{"typing":true}` while its person types (renewed every few seconds) and `{"typing":false}`
   * when they stop. Watchers cannot write. A renewal less than a second after the last one is dropped.
   */
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const id: unknown = ws.deserializeAttachment();
    if (typeof id !== "string" || id === WATCHER || typeof data !== "string" || data.length > 64) return;
    let on: unknown;
    try {
      on = JSON.parse(data).typing;
    } catch {
      return;
    }
    if (typeof on !== "boolean") return;
    const s = this.room();
    if (!s || s.status !== "open" || !this.sql.exec("SELECT 1 FROM participants WHERE id = ? AND removed = 0", id).toArray().length) return;
    const t = this.typing.get(id);
    if (!on) return void (t?.kind === "writing" && this.setTyping(id, null));
    if (t?.kind === "writing" && t.until - Date.now() > WRITING_MS - 1000) return;
    this.setTyping(id, "writing");
  }

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close();
    } catch {}
    this.disconnected(ws);
  }

  async webSocketError(ws: WebSocket) {
    this.disconnected(ws);
  }

  /** Closing counts as being seen for the last time; notifies when no other tab or wait is left. A watcher only changes the count. */
  private disconnected(ws: WebSocket) {
    const id: unknown = ws.deserializeAttachment();
    if (!this.room()) return;
    if (id === WATCHER) this.emitWatchers(ws);
    else if (typeof id === "string") this.touch(id, ws);
  }

  // ---- Expiry and cleanup ----

  async alarm() {
    try {
      this.ensureSchema();
      // No room table: a room stored before the English rename, or nothing. Delete whatever is left.
      if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='room'").toArray().length === 0) return this.ctx.storage.deleteAll();
      const s = this.sql.exec<RoomRow>("SELECT * FROM room").one();
      const now = Date.now();
      if (s.status === "open" && s.closes_at !== null) {
        if (now >= s.closes_at) this.endNow(s.closes_at);
        else await this.ctx.storage.setAlarm(s.closes_at);
        return;
      }
      if (s.status === "open") {
        const expires = s.last_activity + this.inactivityMs;
        if (now >= expires) this.endNow();
        else await this.ctx.storage.setAlarm(expires);
        return;
      }
      if (now < (s.delete_at as number)) {
        await this.ctx.storage.setAlarm(s.delete_at as number);
        return;
      }
      if (!(await this.emptyR2(s.id))) {
        await this.ctx.storage.setAlarm(Date.now());
        return;
      }
      this.emit({ type: "deleted" });
      for (const ws of this.ctx.getWebSockets()) ws.close(4404, "not_found");
      await this.ctx.storage.deleteAll();
      this.notify();
    } catch (e) {
      console.error("alarm", e);
      await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
    }
  }

  /** Deletes the room's R2 prefix in batches. Returns true when it is empty. */
  private async emptyR2(roomId: string) {
    for (let i = 0; i < BATCHES_PER_ALARM; i++) {
      const list = await this.env.FILES.list({ prefix: `rooms/${roomId}/`, limit: 1000 });
      if (list.objects.length) await this.env.FILES.delete(list.objects.map((o) => o.key));
      if (!list.truncated) return true;
    }
    return false;
  }
}
