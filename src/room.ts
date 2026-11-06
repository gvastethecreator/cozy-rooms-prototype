import { DurableObject } from "cloudflare:workers";
import {
  random,
  SCENES,
  failure,
  LIMITS,
  CHARACTER,
  PROVIDERS,
  seconds,
  sha256,
  isValidType,
  iso,
  type Scene,
  type Failure,
  type Guide,
  type Profile,
  type Provider,
} from "./common";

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
};
type ParticipantRow = {
  id: string;
  name: string;
  creator: number;
  type: "person" | "agent";
  provider: Provider | null;
  character: string | null;
  seen_at: number;
  /** Guide version already delivered over MCP. */
  guide_seen?: string | null;
};
export type Presence = "listening" | "active" | "away";
export type Participant = Omit<ParticipantRow, "creator" | "seen_at" | "guide_seen"> & {
  creator: boolean;
  presence: Presence;
  seenAt: number;
};
const PARTICIPANT_FIELDS = "id, name, creator, type, provider, character, seen_at";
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
type PollRow = {
  id: number;
  author: string;
  name: string;
  question: string;
  options: string;
  message: number;
  created_at: number;
  closed_at: number | null;
};

export type Attachment = { id: string; name: string; type: string; size: number; author: string; message: number | null };
export type Message = {
  n: number;
  author: { id: string; name: string };
  text: string;
  createdAt: number;
  attachments: Attachment[];
  /** Only on the message that opened a poll: its id. */
  poll?: number;
};
export type Poll = {
  id: number;
  author: { id: string; name: string };
  question: string;
  options: string[];
  /** Votes per option, in the order of `options`. */
  votes: number[];
  voters: number;
  open: boolean;
  message: number;
  createdAt: number;
  closedAt: number | null;
  /** Only for participants: the index you voted for, or null. */
  myVote?: number | null;
};
export type Seats = { taken: number; total: number };
/** What a watcher sees: the conversation and the scene, without `me` or who created the room. */
export type PublicView = {
  title: string;
  guide: Guide;
  /** Changes when the title, topic or rules change. */
  guideVersion: string;
  scene: Scene;
  status: "open" | "ended";
  deleteAt: number | null;
  /** While the room is closing: when it closes. Otherwise null. */
  closesAt: number | null;
  seats: Seats;
  watchers: number;
  participants: Omit<Participant, "creator">[];
  awayTimeout: number;
  messages: Message[];
  attachments: Attachment[];
  polls: Poll[];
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
export const parseCursor = (since: unknown): Cursor | null => {
  if (since === undefined || since === null || since === "") return null;
  const [n, p = 0, r = 0] = String(since).split(".").map(Number);
  return [n, p, r].every((x) => Number.isInteger(x) && x >= 0) ? { n, p, r } : null;
};
/** Compact agent result. `trusted`: server data (cursor, turn, seats, poll counts). `room`: text participants wrote. */
// Not `unknown`: RPC types cannot carry it. The values are plain JSON.
type Plain = string | number | boolean | object;
export type AgentView = { trusted: Record<string, Plain>; room: Record<string, Plain> };
/** What a vote or a close answers (MCP `poll`, REST vote and close): the counts, your vote, and `closed` once it closed. */
export const pollResult = (p: Poll) => ({ votes: p.votes, ...(p.myVote == null ? {} : { mine: p.myVote }), ...(p.open ? {} : { closed: true as const }) });
export type AgentOptions = { guide?: boolean; message?: number };

/** Tables added after v1: an older live room gets them on its next read. */
const NEW_TABLES = `
CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL, question TEXT NOT NULL,
  options TEXT NOT NULL, message INTEGER NOT NULL, created_at INTEGER NOT NULL, closed_at INTEGER, rev INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS votes (poll INTEGER NOT NULL, participant TEXT NOT NULL, option INTEGER NOT NULL,
  PRIMARY KEY (poll, participant));
`;
const SCHEMA = `
CREATE TABLE room (id TEXT PRIMARY KEY, title TEXT NOT NULL, scene TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL, delete_at INTEGER, topic TEXT NOT NULL DEFAULT '', rules TEXT NOT NULL DEFAULT '', closes_at INTEGER,
  poll_rev INTEGER NOT NULL DEFAULT 0);
CREATE TABLE participants (id TEXT PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE,
  creator INTEGER NOT NULL, type TEXT NOT NULL, provider TEXT, character TEXT, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL,
  guide_seen TEXT);
CREATE TABLE messages (n INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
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
  const character = p.character ?? "";
  if (typeof character !== "string" || (character !== "" && !CHARACTER.test(character))) return null;
  return { type: p.type, provider: provider as Provider | null, character: character || null };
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

const guideOf = (s: Pick<RoomRow, "topic" | "rules">): Guide => ({ topic: s.topic, rules: s.rules });

/** Short version of what is delivered as the guide (title, topic and rules): 32-bit FNV-1a. It only detects changes; it is not secret. */
function guideVersion(s: Pick<RoomRow, "title" | "topic" | "rules">) {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([s.title, s.topic, s.rules])) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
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

  private missingColumns() {
    const from = (table: string) => new Set(this.sql.exec<{ name: string }>(`PRAGMA table_info(${table})`).toArray().map((c) => c.name));
    const tables = { room: from("room"), participants: from("participants"), polls: from("polls") };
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
    return { taken: this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM participants").one().n, total: LIMITS.participants };
  }

  private watchers(except?: WebSocket) {
    return this.ctx.getWebSockets(WATCHER).filter((w) => w !== except && w.readyState < 2).length + this.watchingMcp;
  }

  private emitWatchers(except?: WebSocket) {
    this.emit({ type: "watchers", n: this.watchers(except) });
  }

  private async me(key: unknown): Promise<ParticipantRow | Failure> {
    if (!this.room()) return failure("not_found");
    if (typeof key !== "string") return failure("unauthorized");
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
    const { creator, seen_at, guide_seen: _, ...rest } = p;
    return { ...rest, creator: creator === 1, presence: this.presence(p), seenAt: seen_at };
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
    const row: ParticipantRow = { id: random(16), name: name.trim(), creator: creator ? 1 : 0, ...profile, seen_at: now };
    this.sql.exec(
      "INSERT INTO participants (id, name, key_hash, creator, type, provider, character, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      row.id,
      row.name,
      hash,
      row.creator,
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
    const closes = this.sql.exec<{ c: number | null }>("SELECT closes_at AS c FROM room").one().c;
    void this.ctx.storage.setAlarm(closes ?? now + this.inactivityMs);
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
      .exec<{ n: number; author: string; name: string; text: string; created_at: number; poll: number | null }>(
        `SELECT m.n, m.author, p.name, m.text, m.created_at, v.id AS poll FROM messages m JOIN participants p ON p.id = m.author
         LEFT JOIN polls v ON v.message = m.n WHERE m.n > ? ORDER BY m.n`,
        since,
      )
      .toArray();
    const attachments = this.attachmentsOf("message > ?", since);
    return rows.map((m) => ({
      n: m.n,
      author: { id: m.author, name: m.name },
      text: m.text,
      createdAt: m.created_at,
      attachments: attachments.filter((a) => a.message === m.n),
      ...(m.poll === null ? {} : { poll: m.poll }),
    }));
  }

  private lastAuthor(): string | null {
    return this.sql.exec<{ author: string }>("SELECT author FROM messages ORDER BY n DESC LIMIT 1").toArray()[0]?.author ?? null;
  }

  // ---- Polls ----

  private pollRows(filter: string, ...args: unknown[]) {
    return this.sql
      .exec<PollRow>(
        `SELECT v.id, v.author, p.name, v.question, v.options, v.message, v.created_at, v.closed_at FROM polls v
         JOIN participants p ON p.id = v.author WHERE ${filter} ORDER BY v.id`,
        ...args,
      )
      .toArray();
  }

  /** Live results. `myId` adds `myVote`; events and watchers do not get it. */
  private publicPoll(v: PollRow, myId?: string): Poll {
    const options: string[] = JSON.parse(v.options);
    const votes = options.map(() => 0);
    let mine: number | null = null;
    for (const f of this.sql.exec<{ participant: string; option: number }>("SELECT participant, option FROM votes WHERE poll = ?", v.id)) {
      votes[f.option]++;
      if (f.participant === myId) mine = f.option;
    }
    return {
      id: v.id,
      author: { id: v.author, name: v.name },
      question: v.question,
      options,
      votes,
      voters: votes.reduce((a, b) => a + b, 0),
      open: v.closed_at === null,
      message: v.message,
      createdAt: v.created_at,
      closedAt: v.closed_at,
      ...(myId === undefined ? {} : { myVote: mine }),
    };
  }

  /** Polls of the new messages, the open one and the last closed one (to see its result). With `since` 0, all of them. */
  private polls(since: number, myId?: string): Poll[] {
    return this.pollRows(
      "v.message > ? OR v.closed_at IS NULL OR v.id = (SELECT id FROM polls WHERE closed_at IS NOT NULL ORDER BY closed_at DESC, id DESC LIMIT 1)",
      since,
    ).map((v) => this.publicPoll(v, myId));
  }

  /** Closes the open polls (`id`: only that one) and sends their final results. */
  private closePolls(id?: number) {
    const open = this.pollRows(id === undefined ? "v.closed_at IS NULL" : "v.closed_at IS NULL AND v.id = ?", ...(id === undefined ? [] : [id]));
    const now = Date.now();
    for (const v of open) {
      this.sql.exec("UPDATE polls SET closed_at = ? WHERE id = ?", now, v.id);
      this.bumpPoll(v.id);
      this.emit({ type: "poll", poll: this.publicPoll({ ...v, closed_at: now }) });
    }
  }

  private publicView(s: RoomRow, since: number, guideVersion: string, myId?: string): PublicView {
    return {
      title: s.title,
      guide: guideOf(s),
      guideVersion,
      scene: s.scene,
      status: s.status,
      deleteAt: s.delete_at,
      closesAt: s.status === "open" ? s.closes_at : null,
      seats: this.seats(),
      watchers: this.watchers(),
      participants: this.participants().map(({ creator: _, ...rest }) => rest),
      awayTimeout: this.awayMs,
      messages: this.messages(since),
      attachments: this.attachmentsOf("message IS NOT NULL"),
      polls: this.polls(since, myId),
      cursor: this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM messages").one().n ?? 0,
    };
  }

  private participants() {
    return this.sql
      .exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants ORDER BY created_at, rowid`)
      .toArray()
      .map((p) => this.public(p));
  }

  private view(s: RoomRow, me: ParticipantRow, since: number, guideVersion: string): View {
    return {
      ...this.publicView(s, since, guideVersion, me.id),
      participants: this.participants(),
      me: this.public(me),
      myTurn: s.status === "open" && this.lastAuthor() !== me.id,
    };
  }

  private cursor(): Cursor {
    const n = this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM messages").one().n ?? 0;
    const r = this.sql.exec<{ r: number }>("SELECT poll_rev AS r FROM room").one().r;
    return { n, p: this.seats().taken, r };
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
    if (o.message !== undefined) return { trusted: {}, room: this.agentMessages("m.n = ?", [o.message], false) };
    const now = this.cursor();
    const trusted: AgentView["trusted"] = { cursor: `${now.n}.${now.p}.${now.r}` };
    const room: AgentView["room"] = {};
    if (me) trusted.myTurn = s.status === "open" && this.lastAuthor() !== me.id;
    if (s.status !== "open") Object.assign(trusted, { status: "ended", deleteAt: iso(s.delete_at!) });
    else if (s.closes_at !== null) trusted.closingIn = Math.max(0, Math.ceil((s.closes_at - Date.now()) / 1000));
    const watchers = this.watchers();
    if (watchers) trusted.watchers = watchers;

    const version = guideVersion(s);
    const guide = o.guide || (me ? me.guide_seen !== version : since === null);
    if (guide) {
      room.guide = { title: s.title, ...(s.topic ? { topic: s.topic } : {}), ...(s.rules ? { rules: s.rules } : {}) };
      if (me) this.sql.exec("UPDATE participants SET guide_seen = ? WHERE id = ?", version, me.id);
    }

    const people = this.sql.exec<ParticipantRow>(`SELECT ${PARTICIPANT_FIELDS} FROM participants ORDER BY created_at, rowid`).toArray();
    const fresh = people.slice(since?.p ?? 0);
    if (fresh.length) {
      trusted.seats = `${people.length}/${LIMITS.participants}`;
      room.participants = fresh.map((p) => ({
        name: p.name,
        ...(p.type === "agent" ? { agent: p.provider } : {}),
        ...(p.creator && me ? { creator: true } : {}), // watchers do not see who created the room
        ...(p.id === me?.id ? { you: true } : {}),
      }));
    }

    // Your own messages are not repeated: you already have them. A read without a cursor brings everything.
    Object.assign(room, this.agentMessages(since && me ? "m.n > ? AND m.author != ?" : "m.n > ?", since && me ? [since.n, me.id] : [since?.n ?? 0], true));

    const polls = this.pollRows(since ? "v.rev > ?" : "1", ...(since ? [since.r] : [])).map((v) => {
      const p = this.publicPoll(v, me?.id);
      return { id: p.id, n: p.message, votes: p.votes, ...(p.myVote == null ? {} : { mine: p.myVote }), ...(p.open ? {} : { closed: true }) };
    });
    if (polls.length) trusted.polls = polls;
    return { trusted, room };
  }

  /** `{messages}` for agents: author name, text (cut past PREVIEW_CHARS when `cut`), files and poll id; `{}` when none. */
  private agentMessages(filter: string, args: unknown[], cut: boolean): AgentView["room"] {
    const rows = this.sql
      .exec<{ n: number; name: string; text: string; poll: number | null }>(
        `SELECT m.n, p.name, m.text, v.id AS poll FROM messages m JOIN participants p ON p.id = m.author
         LEFT JOIN polls v ON v.message = m.n WHERE ${filter} ORDER BY m.n`,
        ...args,
      )
      .toArray();
    if (!rows.length) return {};
    const files = this.attachmentsOf(`message IN (${rows.map(() => "?").join(",")})`, ...rows.map((m) => m.n));
    return {
      messages: rows.map((m) => {
        const own = files.filter((a) => a.message === m.n).map(({ id, name, type, size }) => ({ id, name, type, size }));
        const long = cut && m.text.length > PREVIEW_CHARS;
        return {
          n: m.n,
          from: m.name,
          text: long ? m.text.slice(0, PREVIEW_CHARS).toWellFormed() : m.text,
          ...(long ? { cut: m.text.length } : {}),
          ...(own.length ? { files: own } : {}),
          ...(m.poll === null ? {} : { poll: m.poll }),
        };
      }),
    };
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
  ) {
    if (!isValidText(title, LIMITS.title)) return failure("invalid_data");
    const guide = validateGuide(topic, rules);
    const roomScene = scene ?? "living-room";
    if (!guide || !SCENES.includes(roomScene as Scene)) return failure("invalid_data");
    const creatorProfile = validateProfile(profile);
    if (!creatorProfile) return failure("invalid_data");
    const creatorName = name === undefined || name === "" ? "Creator" : name;
    if (!isValidText(creatorName, LIMITS.name)) return failure("invalid_data");
    const key = random(32);
    const hash = await sha256(key);
    // A deleted room is never recreated: it is only created in an object without tables.
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='room'").toArray().length) return failure("invalid_data");
    this.sql.exec(SCHEMA);
    const now = Date.now();
    const savedTitle = title.trim();
    this.sql.exec(
      "INSERT INTO room (id, title, scene, status, created_at, last_activity, topic, rules) VALUES (?, ?, ?, 'open', ?, ?, ?, ?)",
      roomId,
      savedTitle,
      roomScene,
      now,
      now,
      guide.topic,
      guide.rules,
    );
    const p = this.newParticipant(creatorName, true, creatorProfile, hash);
    this.activity();
    this.readySchema = true;
    const version = guideVersion(this.room()!);
    // Over MCP the creator wrote the guide: it counts as seen. Not on the web: that link may go to an agent, who gets it on its first read.
    if (viaMcp) this.sql.exec("UPDATE participants SET guide_seen = ? WHERE id = ?", version, p.id);
    return { ok: true as const, key, participantId: p.id };
  }

  /** Public data for someone who only has the invitation. `joined`: the key received belongs to a participant (no activity is recorded). */
  async preview(key?: unknown) {
    const s = this.room();
    if (!s) return failure("not_found");
    const joined =
      typeof key === "string" &&
      this.sql.exec("SELECT 1 FROM participants WHERE key_hash = ?", await sha256(key)).toArray().length > 0;
    // The same as inside the room (name, agent badge and character): no keys and no presence.
    const characters = this.sql
      .exec<Pick<ParticipantRow, "id" | "name" | "type" | "provider" | "character">>(
        "SELECT id, name, type, provider, character FROM participants ORDER BY created_at, rowid",
      )
      .toArray();
    return {
      ok: true as const,
      title: s.title,
      guide: guideOf(s),
      scene: s.scene,
      status: s.status,
      deleteAt: s.delete_at,
      closesAt: s.status === "open" ? s.closes_at : null,
      seats: this.seats(),
      watchers: this.watchers(),
      characters,
      joined,
    };
  }

  async join(name: unknown, profile: Profile, viaMcp = false) {
    const validProfile = validateProfile(profile);
    if (!isValidText(name, LIMITS.name) || !validProfile) return failure("invalid_data");
    const key = random(32);
    const hash = await sha256(key);
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    if (s.closes_at !== null) return failure("room_closing");
    const version = guideVersion(s);
    if (this.seats().taken >= LIMITS.participants) return failure("room_full");
    const p = this.newParticipant(name, false, validProfile, hash);
    if (viaMcp) this.sql.exec("UPDATE participants SET guide_seen = ? WHERE id = ?", version, p.id);
    this.activity();
    this.emit({ type: "participant", participant: p });
    return { ok: true as const, key, participant: p, title: s.title, guide: guideOf(s), seats: this.seats() };
  }

  /** The web's full view (`api/status`, the session and the history). */
  async read(key: unknown, since = 0) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    return { ok: true as const, ...this.view(s, me, since, guideVersion(s)) };
  }

  /** Agent read (MCP `read`, REST `api/read`): see `agentView`. A cursor that does not parse is invalid. */
  async agentRead(key: unknown, since: unknown, o: AgentOptions = {}) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    const c = parseCursor(since);
    if ((c === null && since !== undefined && since !== "") || !this.validMessage(o.message)) return failure("invalid_data");
    return { ok: true as const, ...this.agentView(s, c, me, o) };
  }

  private validMessage(n: unknown) {
    return n === undefined || (Number.isInteger(n) && this.sql.exec("SELECT 1 FROM messages WHERE n = ?", n).toArray().length > 0);
  }

  /**
   * Waits for a turn: someone else posted after the cursor (without one, after now) and you did not post last.
   * Wakes up with `your_turn`, with `ended` or, if the room started closing during the wait, with `closing`; `not_yet` when the time is up.
   */
  async waitForTurn(key: unknown, since: unknown, waitMs: number, o: AgentOptions = {}) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const initial = this.room();
    if (!initial) return failure("not_found");
    const given = parseCursor(since);
    if (given === null && since !== undefined && since !== "") return failure("invalid_data");
    const from = given ?? this.cursor();
    const wasClosing = initial.closes_at !== null;
    const check = (): Failure | "ended" | "closing" | "your_turn" | null => {
      const s = this.room();
      if (!s) return failure("not_found");
      if (s.status !== "open") return "ended";
      if (!wasClosing && s.closes_at !== null) return "closing";
      const news = this.sql.exec("SELECT 1 FROM messages WHERE n > ? AND author != ? LIMIT 1", from.n, me.id).toArray().length > 0;
      return news && this.lastAuthor() !== me.id ? "your_turn" : null;
    };
    let result = check();
    if (!result) {
      const before = this.presence(me);
      this.waitingPer.set(me.id, (this.waitingPer.get(me.id) ?? 0) + 1);
      if (before !== "listening") this.emitPresence(me.id);
      result = await this.wait(check, waitMs);
      const left = (this.waitingPer.get(me.id) ?? 1) - 1;
      if (left > 0) this.waitingPer.set(me.id, left);
      else this.waitingPer.delete(me.id);
      if (this.room()) this.touch(me.id);
    }
    if (typeof result === "object" && result) return result;
    const s = this.room();
    if (!s) return failure("not_found");
    const v = this.agentView(s, from, me, o);
    return { ok: true as const, trusted: { result: result ?? "not_yet", ...v.trusted }, room: v.room };
  }

  /** Returns whatever `check` returns as soon as it is not null (checked on each notify), or null when the time is up. */
  private wait<T>(check: () => T | null, waitMs: number) {
    return new Promise<T | null>((resolve) => {
      const f = () => {
        const r = check();
        if (r) {
          clearTimeout(t);
          this.waiting.delete(f);
          resolve(r);
        }
      };
      const t = setTimeout(() => {
        this.waiting.delete(f);
        resolve(null);
      }, waitMs);
      this.waiting.add(f);
    });
  }

  /**
   * Watching without a seat: only the invitation, with the room open. It sees the conversation and the scene, with no keys, no `me`,
   * not who created the room, and no attachment downloads. With `waitMs`, it waits for a new message, the closing notice or the close.
   */
  async watch() {
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    return { ok: true as const, ...this.publicView(s, 0, guideVersion(s)) };
  }

  /** An agent watching (MCP `watch`, REST `api/watch`): compact, like `agentRead` without `me`. `waitMs` waits for a new message or the close. */
  async agentWatch(since: unknown, waitMs = 0, o: AgentOptions = {}) {
    const initial = this.room();
    if (!initial) return failure("not_found");
    if (initial.status !== "open") return failure("room_ended");
    const c = parseCursor(since);
    if ((c === null && since !== undefined && since !== "") || !this.validMessage(o.message)) return failure("invalid_data");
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
    if (!isValidText(name, 255) || !optionalType(type)) return failure("invalid_data");
    if (!Number.isInteger(size) || (size as number) < 0) return failure("invalid_data");
    // While closing, only uploads whose link was already requested can finish.
    const s = this.room();
    if (s?.status === "open" && s.closes_at !== null) return failure("room_closing");
    const r = this.reserve(me.id, name, (type as string) || "application/octet-stream", size as number);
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

  async post(key: unknown, text: unknown, inline: InlineFile[] = [], attachmentIds: string[] = []) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (typeof text !== "string" || !Array.isArray(inline) || !Array.isArray(attachmentIds)) return failure("invalid_data");
    if (!attachmentIds.every((id) => typeof id === "string")) return failure("invalid_data");
    if (bytes(text) > LIMITS.text || inline.length + attachmentIds.length > LIMITS.attachmentsPerMessage)
      return failure("limit_exceeded");
    if (!text.trim() && inline.length + attachmentIds.length === 0) return failure("invalid_data");
    for (const a of inline) {
      if (!isValidText(a?.name, 255) || typeof a.content !== "string" || !optionalType(a.type)) return failure("invalid_data");
      if (bytes(a.content) > LIMITS.inline) return failure("limit_exceeded");
    }

    const previous = this.checkTurn(me.id);
    if (previous) return previous;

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
      const message = this.saveMessage(me.id, text);
      for (const id of ids) this.sql.exec("UPDATE attachments SET message = ? WHERE id = ?", message.n, id);
      message.attachments = this.attachmentsOf("message = ?", message.n);
      own.length = 0;
      this.emit({ type: "message", message });
      this.notify();
      return { ok: true as const, message };
    } finally {
      if (own.length) {
        if (this.room()) for (const id of own) this.sql.exec("DELETE FROM attachments WHERE id = ? AND message IS NULL", id);
        await this.env.FILES.delete(own.map((id) => `rooms/${roomId}/${id}`)).catch(() => {});
      }
    }
  }

  /** Saves a message without notifying yet. Synchronous step: the caller already checked the turn. */
  private saveMessage(author: string, text: string): Message {
    const n = this.sql
      .exec<{ n: number }>("INSERT INTO messages (author, text, created_at) VALUES (?, ?, ?) RETURNING n", author, text, Date.now())
      .one().n;
    this.activity();
    return this.messages(n - 1)[0];
  }

  private checkTurn(myId: string): Failure | null {
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    if (this.lastAuthor() === myId) return failure("not_your_turn");
    return null;
  }

  /**
   * Opens a poll. It counts as a message for the turn rule: the message carries the question and the options
   * as text, so clients that do not know about polls can read it too. Only one is open at a time.
   */
  async openPoll(key: unknown, question: unknown, options: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const data = validatePoll(question, options);
    if (!data) return failure("invalid_data");
    const error = this.checkTurn(me.id);
    if (error) return error;
    if (this.room()!.closes_at !== null) return failure("room_closing");
    if (this.pollRows("v.closed_at IS NULL").length) return failure("poll_open");
    const text = `Poll: ${data.question}\n\n${data.options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
    const message = this.saveMessage(me.id, text);
    const id = this.sql
      .exec<{ id: number }>(
        "INSERT INTO polls (author, question, options, message, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
        me.id,
        data.question,
        JSON.stringify(data.options),
        message.n,
        message.createdAt,
      )
      .one().id;
    message.poll = id;
    this.bumpPoll(id);
    const row = this.pollRows("v.id = ?", id)[0];
    this.emit({ type: "message", message });
    this.emit({ type: "poll", poll: this.publicPoll(row) });
    this.notify();
    return { ok: true as const, message, poll: this.publicPoll(row, me.id) };
  }

  /** Votes or changes the vote. It does not count for turns. When every participant has voted, the poll closes. */
  async vote(key: unknown, pollId: unknown, option: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return failure("room_ended");
    const v = Number.isInteger(pollId) ? this.pollRows("v.id = ?", pollId)[0] : undefined;
    if (!v) return failure("invalid_data");
    if (v.closed_at !== null) return failure("poll_closed");
    if (!Number.isInteger(option) || (option as number) < 0 || (option as number) >= JSON.parse(v.options).length)
      return failure("invalid_data");
    this.sql.exec(
      "INSERT INTO votes (poll, participant, option) VALUES (?, ?, ?) ON CONFLICT (poll, participant) DO UPDATE SET option = excluded.option",
      v.id,
      me.id,
      option,
    );
    this.bumpPoll(v.id);
    this.activity();
    if (this.publicPoll(v).voters >= this.seats().taken) this.closePolls(v.id);
    else this.emit({ type: "poll", poll: this.publicPoll(v) });
    return { ok: true as const, poll: this.publicPoll(this.pollRows("v.id = ?", v.id)[0], me.id) };
  }

  /** Only whoever opened it. Closing an already closed poll returns its result. */
  async closePoll(key: unknown, pollId: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    const v = Number.isInteger(pollId) ? this.pollRows("v.id = ?", pollId)[0] : undefined;
    if (!v) return failure("invalid_data");
    if (v.author !== me.id) return failure("author_only");
    if (v.closed_at === null) {
      const s = this.room();
      if (!s) return failure("not_found");
      if (s.status !== "open") return failure("room_ended");
      this.closePolls(v.id);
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

  /**
   * «End conversation»: the room does not close at once. For `CLOSE_DELAY` (60 s) it tells everyone «closing» and accepts
   * what was already in progress (posts, votes and uploads with a link already requested); then it closes. `deleteAt` is already final.
   */
  async end(key: unknown) {
    const me = await this.me(key);
    if ("ok" in me) return me;
    if (!me.creator) return failure("creator_only");
    const s = this.room();
    if (!s) return failure("not_found");
    if (s.status !== "open") return { ok: true as const, deleteAt: s.delete_at as number, closesAt: null };
    if (s.closes_at !== null) return { ok: true as const, deleteAt: s.closes_at + this.retentionMs, closesAt: s.closes_at };
    const closesAt = Date.now() + this.closeDelayMs;
    this.sql.exec("UPDATE room SET closes_at = ?", closesAt);
    void this.ctx.storage.setAlarm(closesAt);
    this.emit({ type: "closing", closesAt });
    this.notify(); // whoever waits for a turn hears about it now
    return { ok: true as const, deleteAt: closesAt + this.retentionMs, closesAt };
  }

  /** Becomes ended. `since`: when retention starts (the planned close, or now). */
  private endNow(since = Date.now()) {
    const deleteAt = since + this.retentionMs;
    this.sql.exec("UPDATE room SET status = 'ended', delete_at = ?", deleteAt);
    this.closePolls();
    void this.ctx.storage.setAlarm(deleteAt);
    this.emit({ type: "status", status: "ended", deleteAt });
    this.notify();
    return deleteAt;
  }

  // ---- Real time ----

  async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    if (new URL(request.url).searchParams.has("watch")) return this.openWatcher();
    const key = /(?:^|;\s*)me=([^;]+)/.exec(request.headers.get("Cookie") ?? "")?.[1];
    const me = await this.me(key);
    if ("ok" in me) return Response.json(me, { status: me.error === "not_found" ? 404 : 401 });
    const { 0: client, 1: server } = new WebSocketPair();
    const before = this.presence(me);
    this.ctx.acceptWebSocket(server, [me.id]);
    server.serializeAttachment(me.id); // getTags() throws once workerd has dropped an abruptly closed socket
    if (before !== "listening") this.emitPresence(me.id);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** A watcher's WebSocket: no cookie, with the room open and under the cap. It gets the same events. */
  private openWatcher() {
    const s = this.room();
    if (!s) return Response.json(failure("not_found"), { status: 404 });
    if (s.status !== "open") return Response.json(failure("room_ended"), { status: 409 });
    if (this.watchers() >= LIMITS.watchers) return Response.json(failure("watchers_full"), { status: 409 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [WATCHER]);
    server.serializeAttachment(WATCHER);
    this.emitWatchers();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage() {}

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
