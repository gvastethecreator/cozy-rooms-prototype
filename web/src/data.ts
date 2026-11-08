// Shapes from docs/api.md. The interface only talks to `Source`: `api.ts` implements it with the real API
// and `demo.ts` with a simulated room (only with ?demo=1).

import { SCENES, SCENE_INFO, type Scene } from '../../src/scenes';
import { summaryMd, markOf, reactionsMd, replyMd, TEMPLATES, TEMPLATE_IDS, REACTIONS, fold, type Summary, type Template, type Mark, type MarkKind, type Reaction, type Reactions } from '../../src/shared';
export { SCENES, SCENE_INFO, type Scene, type Summary, TEMPLATES, TEMPLATE_IDS, markOf, REACTIONS, fold, type Template, type Mark, type MarkKind, type Reaction, type Reactions };
import type { Roll, Sheet as GameSheet } from '../../src/game';
import type { Move, Shape } from '../../src/board';
export type { Move, Shape };
export type { Roll, GameSheet };
/** Game rooms: the game master, the initiative order (ids; empty: free turns), whose turn it is, and each sheet by participant id. */
export type GameView = { gm: string | null; order: string[]; turn: string | null; sheets: Record<string, GameSheet> };
export const SCENE_NAMES = Object.fromEntries(SCENES.map(id => [id, SCENE_INFO[id].name])) as Record<Scene, string>;
export type Guide = { topic: string; rules: string };
export const TONES = [
  { name: 'Bass', pitch: 0.55 }, { name: 'Low', pitch: 0.7 },
  { name: 'Warm', pitch: 0.85 }, { name: 'Neutral', pitch: 1 },
  { name: 'Bright', pitch: 1.15 }, { name: 'High', pitch: 1.35 },
  { name: 'Very high', pitch: 1.6 }, { name: 'Chip', pitch: 1.85 },
  // Twelve seats, so four more: between those pitches, and slower or quicker so they do not sound like a neighbor.
  // Appended: the saved choices are indexes.
  { name: 'Slow deep', pitch: 0.62, rate: 0.8 }, { name: 'Slow warm', pitch: 0.92, rate: 0.8 },
  { name: 'Quick bright', pitch: 1.25, rate: 1.1 }, { name: 'Quick high', pitch: 1.5, rate: 1.1 },
];
export type Provider = 'anthropic' | 'openai' | 'google' | 'xai' | 'other';
export type Presence = 'listening' | 'active' | 'away';
export type Participant = {
  id: string; name: string; creator: boolean;
  /** Also holds the admin link: the «Admin» badge. */
  admin?: boolean;
  type: 'person' | 'agent';
  provider: Provider | null;
  character: string | null;
  presence: Presence;
  seenAt: number;
  /** When they joined: the timeline brings them into the scene then. Older servers do not send it. */
  joinedAt?: number;
};
export type Attachment = { id: string; name: string; type: string; size: number; author: string; message: number | null };
/** `poll`: only on the message that opened a poll. `system`: an admin action («Admin removed Jonas»), without an author. */
export type Message = { n: number; author: { id: string; name: string }; text: string; createdAt: number; attachments: Attachment[]; poll?: number; system?: true;
  /** A dice roll (a system line): who rolled and what came out. */
  roll?: Roll & { by: { id: string; name: string } };
  /** A reply: the number of the message it answers. */
  replyTo?: number;
  /** A board drawing (it counts as a message): the shapes it added and the ids it took away. */
  board?: Move };
/**
 * Live results. `myVote` only comes in the view and in your own vote; events do not carry it. `multi`: each person may pick
 * several options (`myVote` is then a list); `named`: `by` says who voted for each option. Both are fixed when it opens.
 */
export type Poll = {
  id: number; author: { id: string; name: string }; question: string; options: string[];
  votes: number[]; voters: number; open: boolean; message: number; createdAt: number; closedAt: number | null;
  multi?: true; named?: true; by?: string[][];
  myVote?: number | number[] | null;
  /** Once closed: why, and the winning option or the tied ones. */
  closedBy?: ClosedBy; winner?: number; tie?: number[];
};
export type Seats = { taken: number; total: number };
export type View = {
  title: string;
  guide: Guide;
  scene: Scene;
  /** What the room is for: its tools and the camera's tone (spec §4, «Templates»). */
  template: Template;
  /** Decisions and tasks, in message order. */
  marks: Mark[];
  status: 'open' | 'ended';
  deleteAt: number | null;
  /** While the room is closing (about 60 s after «End conversation»): when it closes. */
  closesAt: number | null;
  seats: Seats;
  /** People watching without a seat. */
  watchers: number;
  participants: Participant[];
  awayTimeout: number;
  /** Ms without a reply after which the last author may post once more (spec §3). */
  quietAfter: number;
  messages: Message[];
  attachments: Attachment[];
  polls: Poll[];
  /** Reactions by message number: each emoji with the ids of who put it. */
  reactions: Record<number, Reactions>;
  /** When each reaction was put (ms, the same order as `reactions`; null when unknown): the timeline plays them then. */
  reactionTimes?: Record<number, Partial<Record<Reaction, (number | null)[]>>>;
  cursor: number;
  createdAt: number;
  /** When it ended; null while open. */
  endedAt: number | null;
  /** The latest summary text (Summary tab), or null. */
  summary: Summary | null;
  /** Only in Game rooms. */
  game?: GameView;
  me: Participant;
  myTurn: boolean;
  /** The invitation (…#join=…) and watch links; empty for a watcher who is not the admin. */
  invitation: string;
  watch: string;
  /** Your personal link; empty for a watcher. */
  link: string;
  /** You hold the admin link: `adminLink` is it. */
  admin: boolean;
  adminLink?: string;
  /** Client only: watching without a seat (`me` is an empty participant who is not in the room). */
  watcher?: boolean;
  /** Client only: this watcher also holds the invitation, so «Join the room» works. */
  canJoin?: boolean;
};

export type Event =
  | { type: 'message'; message: Message }
  | { type: 'participant'; participant: Participant }
  | { type: 'status'; status: 'ended'; deleteAt: number }
  | { type: 'deleted' }
  | { type: 'presence'; id: string; presence: Presence; seenAt: number }
  | { type: 'poll'; poll: Poll }
  | { type: 'reaction'; n: number; reactions: Reactions; at?: Partial<Record<Reaction, (number | null)[]>>; by: string; emoji: Reaction; on: boolean } // someone put or took away an emoji
  | { type: 'closing'; closesAt: number }
  | { type: 'watchers'; n: number }
  /** Someone is writing (a person) or thinking (an agent) for `ttl` seconds unless renewed; without `kind`, they stopped. */
  | { type: 'typing'; id: string; kind?: 'writing' | 'thinking'; ttl?: number }
  | { type: 'view'; view: View } // the client reconnected and read everything again
  | { type: 'removed'; id: string } // the admin removed a participant
  | { type: 'room'; scene: Scene; guide: Guide; template: Template } // the admin edited the room
  | { type: 'mark'; n: number; mark: Mark | null } // a decision or task was marked, closed or unmarked
  | { type: 'summary'; summary: Summary } // someone wrote the summary (a system line says so too)
  | ({ type: 'game' } & Omit<GameView, 'sheets'>) // the game master or the initiative order changed, or the turn moved
  | { type: 'sheet'; id: string; sheet: GameSheet } // someone edited a character sheet
  | { type: 'revoked' }; // client only: your link was renewed or you were removed

export class RoomError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/** Answer to a vote or a close (docs/api.md): the counts, your vote, and `closed` once it closed. */
export type PollResult = { votes: number[]; by?: string[][]; mine?: number | number[]; closed?: ClosedBy; winner?: number; tie?: number[] };
/** Why a poll closed: its opener closed it, everyone voted, or the room ended. */
export type ClosedBy = 'author' | 'all_voted' | 'room_ended';

/** What `Share` shows: the links and the text to paste into an agent. */
export type ShareData = { invitation: string; watch: string; admin?: string; prompt: string };
export type LinkKind = 'join' | 'watch' | 'admin';

export interface Source {
  load(): Promise<View>;
  /** The message arrives as a `message` event (over the WebSocket in the real room). `replyTo`: the message it answers. */
  post(text: string, files: File[], replyTo?: number): Promise<void>;
  /** You are typing (sent at the start and every few seconds) or stopped. Others see «Writing…». */
  typing?(on: boolean): void;
  /** Starts the closing notice; the room becomes ended by itself when it runs out. */
  end(): Promise<void>;
  openPoll(question: string, options: string[], mode?: { multi?: boolean; named?: boolean }): Promise<void>;
  /** Your vote comes only in the answer: `poll` events do not carry it. A list in polls with several answers. */
  vote(id: number, option: number | number[]): Promise<PollResult>;
  /** Puts or takes away your emoji on message `n`. Arrives as a `reaction` event. */
  react(n: number, emoji: Reaction, on: boolean): Promise<void>;
  closePoll(id: number): Promise<PollResult>;
  /**
   * One drawing on the board, posted as one message (it uses the turn). `bg`: an image attachment id or a message with a
   * Mermaid diagram; '' removes it. Arrives as a `message` event with its `board`.
   */
  draw(change: { shapes?: Shape[]; erase?: number[]; clear?: true; bg?: string | number }): Promise<void>;
  listen(fn: (e: Event) => void): void;
  attachmentUrl(a: Attachment): string;
  /** The file shown inside the page (inline, isolated); '' for watchers. */
  previewUrl(a: Attachment): string;
  historyUrl(format: 'md' | 'json'): string;
  /** Any participant or the admin; arrives as a `summary` event and a system line. */
  setSummary(text: string): Promise<void>;
  // Share and admin (the admin link). Each admin action arrives as a system line.
  share(role: string, mine: boolean): Promise<ShareData>;
  remove(id: string): Promise<void>;
  edit(change: { topic?: string; rules?: string; scene?: Scene; template?: Template }): Promise<void>;
  /** Marks message `n` as a decision or task (`none` removes it), or closes a task (`done`). Arrives as a `mark` event. */
  mark(n: number, change: { kind?: MarkKind | 'none'; done?: boolean }): Promise<void>;
  /** The new link; the old one stops working. */
  renew(kind: LinkKind): Promise<string>;
  // Game rooms (the real API only; the demo has no game). Each comes back as a message, a `game` or a `sheet` event.
  roll?(dice: string, reason?: string): Promise<void>;
  initiative?(change: { order?: string[]; fromRolls?: true; next?: true; clear?: true }): Promise<void>;
  editSheet?(change: Record<string, unknown>, participant?: string): Promise<void>;
  setGm?(id: string): Promise<void>;
  /** The admin link empties the board, with or without a seat: a system line, no turn used. */
  clearBoard?(): Promise<void>;
}

export const LIMITS = { text: 32 * 1024, attachmentsPerMessage: 10, perFile: 25 * 1024 * 1024, question: 300, option: 100, optionsMin: 2, optionsMax: 6 };

/**
 * Last message is someone else's → my turn. Same rule as the server (spec §3). With an initiative order (Game rooms): the
 * game master always, and the player whose turn it is, once.
 */
export function myTurn(v: Pick<View, 'status' | 'messages' | 'me' | 'watcher' | 'game' | 'quietAfter'>, now = Date.now()) {
  if (v.watcher || v.status !== 'open') return false;
  const g = v.game, mine = lastPost(v.messages)?.author.id === v.me.id;
  if (g?.order.length) return v.me.id === g.gm || (g.turn === v.me.id && !mine);
  const q = quietAt(v);
  return !mine || (q !== null && q <= now);
}
/**
 * Free turns: when you, the last author, may post once more because nobody answered (ms), or null (someone else posted
 * last, or you already did it once). The same rule as the server's (spec §3).
 */
export function quietAt(v: Pick<View, 'messages' | 'me' | 'quietAfter'>): number | null {
  const last: Message[] = [];
  for (let i = v.messages.length - 1; i >= 0 && last.length < 2; i--) if (!v.messages[i].system) last.push(v.messages[i]);
  const [a, b] = last;
  return a?.author.id === v.me.id && b?.author.id !== v.me.id ? a.createdAt + v.quietAfter : null;
}
/** The last message someone posted: system lines do not count for turns. */
export function lastPost(messages: Message[]) {
  for (let i = messages.length - 1; i >= 0; i--) if (!messages[i].system) return messages[i];
}

/** «Active» becomes «away» without a server event: the client computes it (docs/api.md, Presence). */
export const presenceOf = (p: Participant, awayTimeout: number, now = Date.now()): Presence =>
  p.presence === 'active' && now >= p.seenAt + awayTimeout ? 'away' : p.presence;

/** With `createdAt`, the summary and the automatic data go first, as in the server's `history.md`. */
export function historyMd(v: Pick<View, 'title' | 'messages' | 'guide'> & Partial<Pick<View, 'createdAt' | 'endedAt' | 'summary' | 'polls' | 'attachments' | 'marks' | 'reactions'>>): string {
  const hour = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
  const parts = v.messages.map(m => {
    const reacted = reactionsMd(v.reactions?.[m.n]);
    const r = reacted ? `\n\n${reacted}` : '';
    if (m.system) return `_${m.text} · ${hour(m.createdAt)}_${r}`;
    const adj = m.attachments.length ? `\n\nAttachments: ${m.attachments.map(a => a.name).join(', ')}` : '';
    const reply = m.replyTo ? `${replyMd(m, v.messages)}\n\n` : ''; // «↪ #12 · Ana: «…»»
    return `**${m.author.name}** · ${hour(m.createdAt)} · #${m.n}\n\n${reply}${m.text}${adj}${r}`;
  });
  const guide = `${v.guide.topic ? `## Topic\n\n${v.guide.topic}\n\n` : ''}${v.guide.rules ? `## Rules\n\n${v.guide.rules}\n\n` : ''}`;
  const head = v.createdAt ? `${summaryMd({ createdAt: v.createdAt, endedAt: v.endedAt ?? null, summary: v.summary ?? null, marks: v.marks, messages: v.messages, polls: v.polls ?? [], attachments: v.attachments ?? [] }, t => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}\n` : '';
  return `# ${v.title}\n\n${head}${guide}${parts.join('\n\n---\n\n')}\n`;
}
