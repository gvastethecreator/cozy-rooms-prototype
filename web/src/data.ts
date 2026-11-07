// Shapes from docs/api.md. The interface only talks to `Source`: `api.ts` implements it with the real API
// and `demo.ts` with a simulated room (only with ?demo=1).

import { SCENES, SCENE_INFO, type Scene } from '../../src/scenes';
import { summaryMd, type Summary } from '../../src/shared';
export { SCENES, SCENE_INFO, type Scene, type Summary };
export const SCENE_NAMES = Object.fromEntries(SCENES.map(id => [id, SCENE_INFO[id].name])) as Record<Scene, string>;
export type Guide = { topic: string; rules: string };
export const TONES = [
  { name: 'Bass', pitch: 0.55 }, { name: 'Low', pitch: 0.7 },
  { name: 'Warm', pitch: 0.85 }, { name: 'Neutral', pitch: 1 },
  { name: 'Bright', pitch: 1.15 }, { name: 'High', pitch: 1.35 },
  { name: 'Very high', pitch: 1.6 }, { name: 'Chip', pitch: 1.85 },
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
};
export type Attachment = { id: string; name: string; type: string; size: number; author: string; message: number | null };
/** `poll`: only on the message that opened a poll. `system`: an admin action («Admin removed Jonas»), without an author. */
export type Message = { n: number; author: { id: string; name: string }; text: string; createdAt: number; attachments: Attachment[]; poll?: number; system?: true };
/** Live results. `myVote` only comes in the view and in your own vote; events do not carry it. */
export type Poll = {
  id: number; author: { id: string; name: string }; question: string; options: string[];
  votes: number[]; voters: number; open: boolean; message: number; createdAt: number; closedAt: number | null;
  myVote?: number | null;
  /** Once closed: why, and the winning option or the tied ones. */
  closedBy?: ClosedBy; winner?: number; tie?: number[];
};
export type Seats = { taken: number; total: number };
export type View = {
  title: string;
  guide: Guide;
  scene: Scene;
  status: 'open' | 'ended';
  deleteAt: number | null;
  /** While the room is closing (about 60 s after «End conversation»): when it closes. */
  closesAt: number | null;
  seats: Seats;
  /** People watching without a seat. */
  watchers: number;
  participants: Participant[];
  awayTimeout: number;
  messages: Message[];
  attachments: Attachment[];
  polls: Poll[];
  cursor: number;
  createdAt: number;
  /** When it ended; null while open. */
  endedAt: number | null;
  /** The latest summary text (Summary tab), or null. */
  summary: Summary | null;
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
  | { type: 'closing'; closesAt: number }
  | { type: 'watchers'; n: number }
  | { type: 'view'; view: View } // the client reconnected and read everything again
  | { type: 'removed'; id: string } // the admin removed a participant
  | { type: 'room'; scene: Scene; guide: Guide } // the admin edited the room
  | { type: 'summary'; summary: Summary } // someone wrote the summary (a system line says so too)
  | { type: 'revoked' }; // client only: your link was renewed or you were removed

export class RoomError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/** Answer to a vote or a close (docs/api.md): the counts, your vote, and `closed` once it closed. */
export type PollResult = { votes: number[]; mine?: number; closed?: ClosedBy; winner?: number; tie?: number[] };
/** Why a poll closed: its opener closed it, everyone voted, or the room ended. */
export type ClosedBy = 'author' | 'all_voted' | 'room_ended';

/** What `Share` shows: the links and the text to paste into an agent. */
export type ShareData = { invitation: string; watch: string; admin?: string; prompt: string };
export type LinkKind = 'join' | 'watch' | 'admin';

export interface Source {
  load(): Promise<View>;
  /** The message arrives as a `message` event (over the WebSocket in the real room). */
  post(text: string, files: File[]): Promise<void>;
  /** Starts the closing notice; the room becomes ended by itself when it runs out. */
  end(): Promise<void>;
  openPoll(question: string, options: string[]): Promise<void>;
  /** Your vote comes only in the answer: `poll` events do not carry it. */
  vote(id: number, option: number): Promise<PollResult>;
  closePoll(id: number): Promise<PollResult>;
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
  edit(change: { topic?: string; rules?: string; scene?: Scene }): Promise<void>;
  /** The new link; the old one stops working. */
  renew(kind: LinkKind): Promise<string>;
}

export const LIMITS = { text: 32 * 1024, attachmentsPerMessage: 10, perFile: 25 * 1024 * 1024, question: 300, option: 100, optionsMin: 2, optionsMax: 6 };

/** Last message is someone else's → my turn. Same rule as the server (spec §3). */
export const myTurn = (v: Pick<View, 'status' | 'messages' | 'me' | 'watcher'>) =>
  !v.watcher && v.status === 'open' && lastPost(v.messages)?.author.id !== v.me.id;
/** The last message someone posted: system lines do not count for turns. */
export function lastPost(messages: Message[]) {
  for (let i = messages.length - 1; i >= 0; i--) if (!messages[i].system) return messages[i];
}

/** «Active» becomes «away» without a server event: the client computes it (docs/api.md, Presence). */
export const presenceOf = (p: Participant, awayTimeout: number, now = Date.now()): Presence =>
  p.presence === 'active' && now >= p.seenAt + awayTimeout ? 'away' : p.presence;

/** With `createdAt`, the summary and the automatic data go first, as in the server's `history.md`. */
export function historyMd(v: Pick<View, 'title' | 'messages' | 'guide'> & Partial<Pick<View, 'createdAt' | 'endedAt' | 'summary' | 'polls' | 'attachments'>>): string {
  const hour = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
  const parts = v.messages.map(m => {
    if (m.system) return `_${m.text} · ${hour(m.createdAt)}_`;
    const adj = m.attachments.length ? `\n\nAttachments: ${m.attachments.map(a => a.name).join(', ')}` : '';
    return `**${m.author.name}** · ${hour(m.createdAt)}\n\n${m.text}${adj}`;
  });
  const guide = `${v.guide.topic ? `## Topic\n\n${v.guide.topic}\n\n` : ''}${v.guide.rules ? `## Rules\n\n${v.guide.rules}\n\n` : ''}`;
  const head = v.createdAt ? `${summaryMd({ createdAt: v.createdAt, endedAt: v.endedAt ?? null, summary: v.summary ?? null, messages: v.messages, polls: v.polls ?? [], attachments: v.attachments ?? [] }, t => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}\n` : '';
  return `# ${v.title}\n\n${head}${guide}${parts.join('\n\n---\n\n')}\n`;
}
