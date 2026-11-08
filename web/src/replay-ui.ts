// The timeline under the scene (Q165): a bar to go back to any moment and play the conversation again. The characters speak
// again and the camera operator films it (the cinematic camera with each take's proposed shot). The live room is not lost:
// events keep updating the view, and «Live» shows it as it is now. The movie and the storyboard drive the same player.
import { timeline, takeAt, clock, type Timeline, type Take, type Beat, type Shot } from '../../src/replay';
import type { View, Message, Participant, Attachment } from './data';
import { $, ic, phrase } from './ui';

/** The room at a take: who was there and what had been posted, and the bubble of whoever speaks. */
export type Moment = {
  view: { participants: Participant[]; messages: Message[]; attachments: Attachment[] };
  balloon: { id: string; text: string; to?: string } | null;
};
export type Plan = { shot: Shot; key: string; instant?: boolean };
type Hooks = {
  view: () => View;
  /** Repaints the scene (it reads `moment()`). */
  paint: () => void;
  /** The message being played in the conversation, or null. */
  highlight: (n: number | null) => void;
  react: (who: string, emoji: string) => void;
  float: (who: string, html: string) => void;
  /** Replaying: the cinematic camera with this shot; null: back to the person's camera. */
  camera: (plan: Plan | null) => void;
  signal: AbortSignal;
};
export type Player = ReturnType<typeof mountReplay>;

const SPEEDS = [1, 2, 4];
/** What the bubble says for a message: its first sentence, or what it attached. */
export const lineOf = (m: Message) => phrase(m.text) || (m.attachments.length ? `Attached ${m.attachments.map(a => a.name).join(', ')}` : '…');
/** A color per author (by seat order), for the marks and the movie's subtitles. */
export function authorColor(v: Pick<View, 'participants'>, id: string | null) {
  if (!id) return '#94b0c2';
  const i = v.participants.findIndex(p => p.id === id);
  const h = i >= 0 ? i * 137.5 : [...id].reduce((n, c) => n + c.charCodeAt(0), 0) * 47;
  return `hsl(${Math.round((h + 18) % 360)} 70% 64%)`;
}

/**
 * The generated voices in the replay and the movie (`tts.ts`). `length(k)`: seconds take `k` lasts when said, null when it
 * says nothing, undefined while its voice is being made (asking for it and the next few takes). `play` starts take `k`'s voice
 * `offset` seconds in.
 */
export type Narrator = { length(k: number): number | null | undefined; play(k: number, offset: number): void; stop(): void };
type PlayerEvent = { type: 'take'; take: Take } | { type: 'beat'; beat: Beat } | { type: 'end' } | { type: 'wait'; on: boolean };

export function mountReplay(h: Hooks) {
  /** With voices, each take lasts what its line takes to say (`spoken`, seconds by message number). */
  let narrator: Narrator | null = null, waiting = false;
  const spoken = new Map<number, number>();
  const build = () => timeline(h.view(), narrator ? spoken : undefined);
  let tl: Timeline = build();
  let pos = 0, speed = 1, index = -1, beat = 0, speaking = false;
  let active = false, playing = false, raf = 0, last = 0;
  /** Messages there were when the replay started: the rest arrived live meanwhile («Live · 2 new»). */
  let known = 0;
  let instant = false;
  /** The movie plays at 1× whatever the chosen speed. */
  let rate: number | null = null;
  let locked = false;
  const listeners = new Set<(e: PlayerEvent) => void>();
  const emit = (e: PlayerEvent) => { for (const f of listeners) f(e); };
  /** Voices only at 1×: at 2× and 4× the replay keeps the subtitles' pace. */
  const voiced = () => !!narrator && (rate ?? speed) === 1;
  /** The voice follows the take playing now, from where it is; paused or elsewhere, silence. */
  function narrate() {
    const take = tl.takes[index];
    if (voiced() && playing && take && pos < take.at + take.dur) narrator!.play(index, pos - take.at);
    else narrator?.stop();
  }
  function hold(on: boolean) {
    if (waiting === on) return;
    waiting = on;
    emit({ type: 'wait', on });
    paintBar();
  }

  const bar = $('#timeline'), range = $<HTMLInputElement>('#tl-range'), play = $<HTMLButtonElement>('#tl-play');
  const time = $('#tl-time'), live = $<HTMLButtonElement>('#tl-live'), speedButton = $<HTMLButtonElement>('#tl-speed');

  /** Whom take `k` talks to: whom it replies to or, in a two-shot, the last one who spoke before (the speaker looks at them). */
  function answers(k: number) {
    const take = tl.takes[k];
    if (take?.to || take?.shot !== 'two') return take?.to;
    for (let i = k - 1; i >= 0; i--) { const w = tl.takes[i].who; if (w && w !== take.who) return w; }
  }

  function paintMarks() {
    const v = h.view(), total = tl.total || 1;
    $('#tl-marks').innerHTML = tl.takes.map(k => {
      const kind = k.kind === 'say' || k.kind === 'diagram' ? '' : ` data-k="${k.kind}"`;
      return `<i${kind} style="left:${(k.at / total * 100).toFixed(2)}%;--c:${authorColor(v, k.who)}"></i>`;
    }).join('');
  }

  function paintBar() {
    // Always there (the scene keeps its size); without messages it has nothing to play.
    const empty = !tl.takes.length;
    bar.classList.toggle('empty', empty);
    for (const el of bar.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) if (el.id !== 'tl-cancel') el.disabled = locked || (empty && el.id !== 'tl-live');
    range.max = String(tl.total || 1);
    range.value = String(active ? pos : tl.total);
    const k = tl.takes[index], m = k && h.view().messages[index];
    const who = m ? (m.roll?.by.name ?? (m.system ? '' : m.author.name)) : '';
    range.setAttribute('aria-valuetext', empty ? 'No messages yet' : active && m ? `${clock(pos)} of ${clock(tl.total)}. ${who ? `${who}: ` : ''}${m.system && !m.roll ? m.text : lineOf(m)}` : 'Live');
    time.textContent = active ? `${clock(pos)} / ${clock(tl.total)}${waiting ? ' · voice…' : ''}` : empty ? '0:00' : clock(tl.total);
    play.setAttribute('aria-label', playing ? 'Pause' : active ? 'Play' : 'Play from the start');
    play.querySelector('use')!.setAttribute('href', playing ? '#i-pause' : '#i-play');
    live.setAttribute('aria-pressed', String(!active));
    const fresh = active ? h.view().messages.length - known : 0;
    $('#tl-new').textContent = fresh > 0 ? ` · ${fresh} new` : '';
    bar.classList.toggle('replaying', active);
    // Past the end of a replay the bar keeps showing the last take until Live.
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    // Clamped: with the tab in the background frames stop, and the replay waits instead of jumping.
    const dt = Math.min(0.25, Math.max(0, (now - (last || now)) / 1000));
    last = now;
    if (!playing) return;
    const next = Math.min(tl.total, pos + dt * (rate ?? speed)), k = takeAt(tl, next);
    // The next take's voice is not made yet: wait before it (nothing is cut; the movie pauses its recording meanwhile).
    if (voiced() && k >= 0 && k !== index && narrator!.length(k) === undefined) { hold(true); return; }
    hold(false);
    pos = next;
    step(true);
    if (pos >= tl.total) { playing = false; paintBar(); emit({ type: 'end' }); }
  }

  /** Brings the scene to `pos`: a new take (the conversation, the camera, a roll's total), the beats crossed, the bubble's end. */
  function step(forward: boolean) {
    if (forward) while (beat < tl.beats.length && tl.beats[beat].at <= pos) fire(tl.beats[beat++]);
    const k = takeAt(tl, pos);
    const take = tl.takes[k];
    const talks = !!take && !!take.who && take.kind !== 'line' && take.kind !== 'roll' && pos < take.at + take.dur;
    if (k !== index) {
      index = k;
      speaking = talks;
      if (take) {
        h.highlight(take.n);
        h.camera({ shot: take.shot, key: String(take.n), ...(instant ? { instant } : {}) });
        const m = h.view().messages[k];
        if (m?.roll && forward) h.float(m.roll.by.id, `<span class="float-roll">${ic('die')}${m.roll.total}</span>`);
        emit({ type: 'take', take });
      }
      narrate();
      h.paint();
    } else if (talks !== speaking) { speaking = talks; h.paint(); }
    paintBar();
  }

  function fire(b: Beat) {
    if (b.kind === 'react') h.react(b.who, b.emoji);
    else {
      const p = h.view().polls.find(x => x.id === b.poll);
      if (p) h.float(p.author.id, '<span class="float-emoji">🗳️</span>');
    }
    emit({ type: 'beat', beat: b });
  }

  function start() {
    if (active) return;
    active = true;
    known = h.view().messages.length;
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  /** Goes to `t` seconds of the timeline (the replay starts if it was live). */
  function seek(t: number) {
    start();
    pos = Math.max(0, Math.min(tl.total, t));
    beat = tl.beats.findIndex(b => b.at > pos);
    if (beat < 0) beat = tl.beats.length;
    index = -2; // the take is entered again: its camera and the conversation follow
    step(false);
  }

  function toLive() {
    if (!active) return;
    active = playing = false;
    rate = null;
    narrator?.stop();
    hold(false);
    cancelAnimationFrame(raf);
    index = -1;
    h.highlight(null);
    h.camera(null);
    h.paint();
    paintBar();
  }

  function toggle() {
    if (!tl.takes.length) return;
    if (!active || pos >= tl.total) seek(0);
    playing = !playing;
    last = 0;
    if (!playing) hold(false);
    narrate();
    paintBar();
  }

  play.addEventListener('click', toggle, { signal: h.signal });
  live.addEventListener('click', toLive, { signal: h.signal });
  speedButton.addEventListener('click', () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    speedButton.textContent = `${speed}×`;
    speedButton.setAttribute('aria-label', `Speed ${speed}×`);
    if (!voiced()) hold(false);
    narrate();
  }, { signal: h.signal });
  // Dragging to the very end is Live again.
  range.addEventListener('input', () => {
    const t = Number(range.value);
    if (t >= tl.total - 0.05 && !playing) toLive(); else seek(t);
  }, { signal: h.signal });
  // Arrows jump by message (the native step is a tenth of a second); Home is the start and End is live.
  range.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowDown';
      const k = active ? index : tl.takes.length;
      // Back: to the start of this take, or the previous one if it just started.
      const target = back ? (active && pos - (tl.takes[k]?.at ?? 0) > 0.6 ? k : k - 1) : k + 1;
      if (target >= tl.takes.length) toLive(); else seek(tl.takes[Math.max(0, target)].at);
    } else if (e.key === 'Home') { e.preventDefault(); seek(0); }
    else if (e.key === 'End') { e.preventDefault(); toLive(); }
    else if (e.key === ' ' || e.key === 'k' || e.key === 'K') { e.preventDefault(); toggle(); }
  }, { signal: h.signal });
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if ((e.key !== 'k' && e.key !== 'K') || e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    toggle();
  }, { signal: h.signal });
  h.signal.addEventListener('abort', () => cancelAnimationFrame(raf));

  paintMarks();
  paintBar();

  /** The view changed (a message arrived live, a full reload, a voice was made): the timeline grows; a replay stays on its message. */
  function changed() {
    const n = tl.takes[index]?.n, offset = pos - (tl.takes[index]?.at ?? 0);
    tl = build();
    if (active && n !== undefined) {
      const k = tl.takes.findIndex(x => x.n === n);
      if (k >= 0) { pos = tl.takes[k].at + offset; index = k; }
    }
    paintMarks();
    paintBar();
  }

  return {
    get active() { return active; },
    get playing() { return playing; },
    get timeline() { return tl; },
    get position() { return pos; },
    /** The movie or the storyboard is running (files show only as their card, Q179). */
    get locked() { return locked; },
    /** The take playing now (its index in the timeline, the same as in the view's messages), or -1. */
    get index() { return active ? index : -1; },
    /** While replaying: the room at that take. Live: null. */
    moment(): Moment | null {
      if (!active) return null;
      const v = h.view(), messages = v.messages.slice(0, index + 1), m = messages.at(-1);
      const at = m?.createdAt ?? v.createdAt, authors = new Set(messages.map(x => x.roll?.by.id ?? x.author.id));
      const take = tl.takes[index];
      return {
        // Participants are in join order, so those who were there are a prefix: the seats do not move.
        view: {
          participants: v.participants.filter(p => (p.joinedAt ?? 0) <= at || authors.has(p.id)),
          messages,
          attachments: v.attachments.filter(a => a.message !== null && a.message <= (m?.n ?? 0)),
        },
        balloon: speaking && take && m ? { id: take.who!, text: lineOf(m), ...(answers(index) ? { to: answers(index) } : {}) } : null,
      };
    },
    changed,
    seek, toLive,
    /**
     * The movie's title: the room as it was at the first take, in a wide shot. The first take's own shot is sent when it plays
     * (its key differs), so it starts as the title ends instead of under it.
     */
    establish() { seek(0); playing = false; h.camera({ shot: 'wide', key: 'title' }); paintBar(); },
    /** Plays from `t` at `at` times (the movie: 1×), whatever speed the person chose. */
    playFrom(t: number, at = 1) { seek(t); rate = at; playing = true; last = 0; narrate(); paintBar(); },
    pause() { playing = false; hold(false); narrator?.stop(); paintBar(); },
    resume() { if (active) { playing = true; last = 0; narrate(); paintBar(); } },
    /** Waiting for the next take's voice. */
    get waiting() { return waiting; },
    /** Voices on (a narrator) or off (null). The takes then last what they take to say, as each voice is made. */
    voices(n: Narrator | null) {
      if (n === narrator) return;
      narrator?.stop();
      narrator = n;
      spoken.clear();
      hold(false);
      changed();
      narrate();
    },
    get voiced() { return !!narrator; },
    /** A take's voice is made: it lasts `seconds` (the timeline grows or shrinks after the take playing now). */
    heard(n: number, seconds: number) {
      if (!narrator || spoken.get(n) === seconds) return;
      spoken.set(n, seconds);
      changed();
    },
    /** The storyboard: the camera cuts at once to each take's shot. */
    set instant(on: boolean) { instant = on; },
    /** While the movie or the storyboard runs: the bar only shows, nobody moves it. */
    lock(on: boolean) {
      locked = on;
      bar.classList.toggle('locked', on);
      // Changing the camera or going to the Light view would stop the recording.
      for (const id of ['#camera-view', '#light-view']) $<HTMLButtonElement | HTMLSelectElement>(id).disabled = on;
      paintBar();
    },
    on(f: Parameters<typeof listeners.add>[0]) { listeners.add(f); return () => listeners.delete(f); },
  };
}
