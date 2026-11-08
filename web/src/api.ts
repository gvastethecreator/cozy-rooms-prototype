// Client for the real API (docs/api.md): the room's HTTP routes and its WebSocket.
import { RoomError, type Attachment, type Seats, type Scene, type Template, type MarkKind, type Event, type Source, type Guide, type Participant, type Provider, type View, type PollResult, type ShareData, type LinkKind, type Reaction, type Shape } from './data';

const JSON_H = { 'Content-Type': 'application/json' };

/** Calls the API and turns `{error, message}` into `RoomError`. */
export async function call<T>(route: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(route, init); } catch { throw new RoomError('network', 'Cannot connect to the server. Please try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new RoomError(j.error ?? `http_${r.status}`, TEXTS[j.error] ?? 'The operation could not be completed.');
  return j as T;
}
const post = <T>(route: string, body?: unknown) => call<T>(route, { method: 'POST', headers: JSON_H, body: JSON.stringify(body ?? {}) });

export type Profile = { type: 'person' | 'agent'; provider?: Provider; character?: string };
export type Preview = {
  title: string; scene: Scene; template: Template; status: 'open' | 'ended'; deleteAt: number | null;
  closesAt: number | null; seats: Seats; watchers: number;
  guide: Guide;
  /** People already in, in join order, as they look inside the room: name, badge and character. */
  characters: Pick<Participant, 'id' | 'name' | 'type' | 'provider' | 'character'>[];
  /** This room's cookie already belongs to a participant: the view can be requested without getting a 401. */
  joined: boolean;
  /** What the other cookies allow: join (invitation), watch (watch, invitation or admin link) and admin. */
  access: { join: boolean; watch: boolean; admin: boolean };
};
/** The keys of a link fragment: `#me=…`, `#join=…`, `#watch=…`, `#admin=…` (several, joined with `&`). */
export type Keys = Partial<Record<'me' | LinkKind, string>>;

export const config = () => call<{ turnstileSiteKey: string }>('/api/config');
export const createRoom = (d: { title: string; scene: Scene; template: Template; name?: string; turnstile: string; topic?: string; rules?: string } & Profile) =>
  post<{ invitation: string; watch: string; admin: string; link: string }>('/api/rooms', d);

export const roomIdFromPath = () => /^\/s\/([^/]+)/.exec(location.pathname)?.[1] ?? null;

export class RoomApi implements Source {
  private listeners: ((e: Event) => void)[] = [];
  private ws: WebSocket | null = null;
  private reconnect = 0;
  private failures = 0; // drops in a row without syncing: space out the retries
  /** false when the socket drops; true when it is back and the view is up to date. */
  onConnectionChange: (connected: boolean) => void = () => {};
  readonly base: string;

  /** `watcher`: watches without a seat, with a watch, invitation or admin cookie (no posting or voting). */
  constructor(readonly roomId: string, readonly watcher = false, readonly canJoin = false) { this.base = `/s/${roomId}/`; }

  preview() { return call<Preview>(`${this.base}api/preview`); }
  join(d: { name: string } & Profile) { return post<{ link: string; seats: string }>(`${this.base}api/join`, d); }
  /** The fragment's keys become cookies; the answer lists the valid ones. */
  session(keys: Keys) { return post<{ valid: string[] }>(`${this.base}api/session`, keys); }

  async load(): Promise<View> {
    if (!this.watcher) return call<View>(`${this.base}api/status?since=0`);
    // A watcher has no `me`: an empty participant who is not in the room, so nothing in the view is marked as theirs.
    // An admin who is not a participant watches too, with the links to share; a plain watcher gets no links.
    const v = await call<Omit<View, 'me' | 'myTurn' | 'link' | 'invitation' | 'watch'> & Partial<Pick<View, 'invitation' | 'watch'>>>(`${this.base}api/status?watch=1`);
    const me: Participant = { id: '', name: '', creator: false, type: 'person', provider: null, character: null, presence: 'active', seenAt: 0 };
    return { ...v, invitation: v.invitation ?? '', watch: v.watch ?? '', participants: v.participants.map(p => ({ ...p, creator: false })), me, myTurn: false, link: '', watcher: true, canJoin: this.canJoin };
  }

  async post(text: string, files: File[], replyTo?: number) {
    const attachments: string[] = [];
    for (const f of files) {
      const s = await post<{ attachmentId: string; url: string }>(`${this.base}api/uploads`, { name: f.name, type: f.type || undefined, size: f.size });
      await call(s.url, { method: 'PUT', body: f });
      attachments.push(s.attachmentId);
    }
    // The answer is only `{n}`: the message comes over the WebSocket (or with the reload after reconnecting).
    await post<{ n: number }>(`${this.base}api/messages`, { text, attachments, ...(replyTo ? { replyTo } : {}) });
  }

  /** «Writing…» over the open socket: one small frame, no answer. Nothing while it is down (it expires by itself). */
  typing(on: boolean) {
    if (!this.watcher && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ typing: on }));
  }

  async end() {
    await post(`${this.base}api/admin/end`); // the closing notice and its system line come over the WebSocket
  }
  async remove(id: string) { await post(`${this.base}api/admin/remove`, { participant: id }); }
  async edit(change: { topic?: string; rules?: string; scene?: Scene; template?: Template }) { await post(`${this.base}api/admin/edit`, change); }
  async mark(n: number, change: { kind?: MarkKind | 'none'; done?: boolean }) { await post(`${this.base}api/tasks/${n}`, change); } // comes back as a `mark` event
  async renew(kind: LinkKind) { return (await post<{ link: string }>(`${this.base}api/admin/renew`, { link: kind })).link; }
  // Game rooms: each comes back as a message (the roll, the initiative line) or a `game` or `sheet` event.
  async roll(dice: string, reason?: string) { await post(`${this.base}api/roll`, { dice, ...(reason ? { for: reason } : {}) }); }
  async initiative(change: { order?: string[]; fromRolls?: true; next?: true; clear?: true }) { await post(`${this.base}api/initiative`, change); }
  async editSheet(change: Record<string, unknown>, participant?: string) { await post(`${this.base}api/sheet`, { ...change, ...(participant ? { participant } : {}) }); }
  async setGm(id: string) { await post(`${this.base}api/admin/gm`, { participant: id }); }
  async clearBoard() { await post(`${this.base}api/admin/clear`); }
  share(role: string, mine: boolean) {
    const q = new URLSearchParams({ ...(role.trim() ? { role: role.trim() } : {}), ...(mine ? { mine: '1' } : {}) });
    return call<ShareData>(`${this.base}api/share${q.size ? `?${q}` : ''}`);
  }

  async openPoll(question: string, options: string[], mode: { multi?: boolean; named?: boolean } = {}) {
    await post<{ n: number; poll: number }>(`${this.base}api/polls`, { question, options, ...mode }); // the message and the poll come over the WebSocket
  }
  async draw(change: { shapes?: Shape[]; erase?: number[]; clear?: true; bg?: string | number }) { await post(`${this.base}api/board`, change); } // comes back as a `message` event
  vote(id: number, option: number | number[]) { return post<PollResult>(`${this.base}api/polls/${id}/vote`, { option }); }
  async react(n: number, emoji: Reaction, on: boolean) { await post(`${this.base}api/reactions/${n}`, { emoji, ...(on ? {} : { off: true }) }); } // comes back as a `reaction` event
  closePoll(id: number) { return post<PollResult>(`${this.base}api/polls/${id}/close`); }

  listen(fn: (e: Event) => void) {
    this.listeners.push(fn);
    if (!this.ws && !this.reconnect) this.connect();
  }

  /** Watchers do not download attachments: with no URL, the interface shows only the name. */
  attachmentUrl(a: Attachment) { return this.watcher ? '' : `${this.base}api/attachments/${a.id}`; }
  previewUrl(a: Attachment) { return this.watcher ? '' : `${this.base}api/attachments/${a.id}/view`; }
  async setSummary(text: string) { await post(`${this.base}api/summary`, { text }); } // the summary comes back as an event
  historyUrl(format: 'md' | 'json') { return `${this.base}api/history.${format}`; }

  private emit(e: Event) { this.listeners.forEach(fn => fn(e)); }

  private connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.base}ws${this.watcher ? '?watch=1' : ''}`);
    this.ws = ws;
    let open = false, syncing = true;
    const pending: Event[] = [];
    ws.onopen = async () => {
      open = true;
      try {
        const view = await this.load();
        if (this.ws !== ws) return;
        this.failures = 0;
        this.emit({ type: 'view', view });
        this.onConnectionChange(true);
        syncing = false;
        pending.forEach(e => this.emit(e));
        pending.length = 0;
      } catch (e) {
        if (this.ws !== ws) return;
        if (e instanceof RoomError && e.code === 'not_found') {
          this.emit({ type: 'deleted' });
          ws.close(4404, 'not_found');
        } else if (e instanceof RoomError && e.code === 'unauthorized') {
          // The link this browser holds was renewed, or the admin removed you.
          this.emit({ type: 'revoked' });
          ws.close(4404, 'revoked');
        } else ws.close();
      }
    };
    ws.onmessage = ev => {
      try {
        const event: Event = JSON.parse(ev.data);
        if (syncing) pending.push(event);
        else this.emit(event);
      } catch { /* a message outside the contract */ }
    };
    ws.onclose = ev => {
      this.ws = null;
      if (ev.code === 4404) return;
      if (ev.code === 4401) { this.emit({ type: 'revoked' }); return; } // the admin removed you
      this.onConnectionChange(false);
      // The read after opening the socket covers the time without a connection.
      this.reconnect = window.setTimeout(async () => {
        this.reconnect = 0;
        if (!open) {
          // If the handshake failed, the API tells a deleted room apart from a network drop.
          try { await this.load(); } catch (e) {
            if (e instanceof RoomError && e.code === 'not_found') { this.emit({ type: 'deleted' }); return; }
            if (e instanceof RoomError && e.code === 'unauthorized') { this.emit({ type: 'revoked' }); return; }
            // An ended room can no longer be watched: the watcher keeps what it already saw.
            if (e instanceof RoomError && e.code === 'room_ended' && this.watcher) return;
          }
        }
        this.connect();
      }, Math.min(30_000, 2000 * 2 ** this.failures++));
    };
  }
}


const TEXTS: Record<string, string> = {
  network: 'Cannot connect to the server. Please try again.',
  room_full: 'All 12 seats are taken. You can still watch the room without a seat.',
  room_closing: 'The room is closing. You can still post and vote, but new uploads, polls and participants are closed.',
  poll_open: 'Another poll is already open. Close it before opening a new one.',
  poll_closed: 'This poll is closed.',
  author_only: 'Only the participant who opened the poll can close it.',
  watchers_full: 'Too many people are watching this room right now. Try again later.',
  not_your_turn: 'Wait for another participant to reply.',
  game_only: 'Dice, initiative and sheets are only in Game rooms.',
  gm_only: 'Only the game master can do that. You can edit your own sheet.',
  too_many_rooms: 'This connection has created 10 rooms in the past hour. Please try again later.',
  not_found: 'This room does not exist. It has expired or has already been deleted.',
  unauthorized: 'This link does not work: it may be incomplete, or it was renewed. Ask for a new one.',
  missing_key: 'This link is incomplete: it needs the part after #. Ask for the whole link.',
  room_ended: 'The conversation has ended. This room is read-only.',
  admin_only: 'This needs the admin link.',
  invalid_data: 'Some information is invalid. Check your entries and try again.',
  limit_exceeded: 'A size or quantity limit has been exceeded.',
  invalid_attachment: 'An attachment is missing, belongs to someone else, has not finished uploading, or is already used in another message.',
  upload_expired: 'This upload has expired or has already been used.',
  invalid_signature: 'This download link is invalid or has expired.',
  turnstile_failed: 'Could not verify that you are a person. Please try again.',
};
/** User-facing errors use local English messages; unknown codes use the supplied default. */
export const errorText = (e: unknown, fallback = 'The operation could not be completed.') =>
  e instanceof RoomError ? TEXTS[e.code] ?? fallback : fallback;
