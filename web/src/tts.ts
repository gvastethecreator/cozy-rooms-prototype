// Generated voices (Q235–Q237): a small speech model in a Web Worker (`tts-worker.ts`), with WebGPU when there is one and
// WebAssembly when not. This module and the worker load only when someone uses voices: the page weighs the same without them.
// One queue per tab: live readings go first, then the takes the timeline or the movie will play next. Only what will be heard
// is generated (a reading goes a sentence or two ahead of the speaker; a replay a few takes ahead), and what is no longer
// wanted is dropped before it starts. Clips stay in memory (`CACHE` of them), so the same line sounds the same live, rewound
// and in the movie.
import type { Take } from '../../src/replay';

export type Clip = { samples: Float32Array; rate: number; seconds: number };
type Job = { key: string; text: string; tone: number; urgent: boolean; resolve: (c: Clip | null) => void };
export type Status = 'off' | 'loading' | 'ready' | 'slow' | 'failed';

/** Clips kept: about 40 minutes of speech at most, a few hundred MB at worst; a room rarely gets there. */
const CACHE = 240;
/** Seconds of audio per second of work below which this device reads live with the browser's voice instead. */
const FAST = 1.25;

let worker: Worker | null = null;
let status: Status = 'off';
let loading: Promise<boolean> | null = null;
let device = '';
const queue: Job[] = [];
let busy: Job | null = null;
const clips = new Map<string, Clip>();
const pending = new Map<string, Promise<Clip | null>>();
/** Audio seconds and work seconds of the last clips: the device's speed. */
let made = 0, spent = 0, first = true;
const watchers = new Set<() => void>();

let progress = '';
export const ttsStatus = () => status;
/** `webgpu` or `wasm`, once ready. */
export const ttsDevice = () => device;
/** While the model downloads the first time: «12 of 57 MB». */
export const ttsProgress = () => progress;
/** Seconds of speech per second of work, measured on this device (0 until a clip is made). */
export const ttsSpeed = () => (spent ? made / spent : 0);
export function onTts(f: () => void) { watchers.add(f); return () => watchers.delete(f); }
const set = (s: Status) => { status = s; for (const f of watchers) f(); };

/** Starts the model (downloads it the first time; the browser keeps it in Cache Storage). Resolves true when it can speak. */
export function loadTts(): Promise<boolean> {
  if (loading) return loading;
  set('loading');
  loading = new Promise<boolean>(resolve => {
    try {
      worker = new Worker(new URL('./tts-worker.ts', import.meta.url), { type: 'module' });
    } catch { set('failed'); resolve(false); return; }
    worker.onerror = () => { fail(); resolve(false); };
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'progress') { progress = data.total ? `${Math.round(data.loaded / 1048576)} of ${Math.round(data.total / 1048576)} MB` : `${Math.round(data.loaded / 1048576)} MB`; set('loading'); }
      else if (data.type === 'ready') { device = data.device; progress = ''; set('ready'); resolve(true); pump(); }
      else if (data.type === 'error') { fail(); resolve(false); }
      else if (data.type === 'audio' || data.type === 'fail') finish(data);
    };
    worker.postMessage({ type: 'load' });
  });
  return loading;
}
type Reply = { type: 'progress'; loaded: number; total: number } | { type: 'ready'; device: string } | { type: 'error'; message: string }
  | { type: 'audio'; key: string; samples: Float32Array; rate: number; ms: number } | { type: 'fail'; key: string; message: string };

function fail() {
  set('failed');
  worker?.terminate();
  worker = null;
  for (const j of queue.splice(0)) j.resolve(null);
  busy?.resolve(null);
  busy = null;
}

function finish(r: Extract<Reply, { type: 'audio' | 'fail' }>) {
  const job = busy;
  busy = null;
  if (job && job.key === r.key) {
    if (r.type === 'audio') {
      const clip = { samples: r.samples, rate: r.rate, seconds: r.samples.length / r.rate };
      // The first clip also compiles the graphics card's shaders: it does not count for the speed.
      if (first) first = false; else { made += clip.seconds; spent += r.ms / 1000; }
      // Only the last minute of work counts: a device that is busy for a while recovers.
      if (spent > 60) { made *= 60 / spent; spent = 60; }
      remember(job.key, clip);
      job.resolve(clip);
      if (status === 'ready' && spent > 3 && ttsSpeed() < FAST) set('slow');
      else if (status === 'slow' && ttsSpeed() >= FAST) set('ready');
    } else job.resolve(null);
  }
  pump();
}

function remember(key: string, clip: Clip) {
  clips.delete(key);
  clips.set(key, clip);
  if (clips.size > CACHE) clips.delete(clips.keys().next().value!);
}

function pump() {
  if (busy || !worker || (status !== 'ready' && status !== 'slow')) return;
  const i = queue.findIndex(j => j.urgent);
  const job = queue.splice(i < 0 ? 0 : i, 1)[0];
  if (!job) return;
  busy = job;
  worker.postMessage({ type: 'say', key: job.key, text: job.text, tone: job.tone });
}

/**
 * A clip of `text` in tone `tone` (0–11, the room's tones). `urgent`: a live reading, before the replay's takes. `cancel` drops
 * it if it has not started (the promise then gives null).
 */
export function say(text: string, tone: number, urgent = false): { clip: Promise<Clip | null>; cancel(): void } {
  const key = `${tone}|${text}`;
  if (status === 'failed') return { clip: Promise.resolve(null), cancel() {} };
  const known = clips.get(key);
  if (known) { remember(key, known); return { clip: Promise.resolve(known), cancel() {} }; }
  const shared = pending.get(key);
  if (shared) return { clip: shared, cancel() {} };
  let job: Job;
  const clip = new Promise<Clip | null>(resolve => { job = { key, text, tone, urgent, resolve }; });
  pending.set(key, clip);
  void clip.then(() => pending.delete(key));
  queue.push(job!);
  pump();
  return {
    clip,
    cancel() {
      const i = queue.indexOf(job);
      if (i >= 0) { queue.splice(i, 1); job.resolve(null); }
    },
  };
}

/** The clip if it is already made. */
export const madeClip = (text: string, tone: number) => clips.get(`${tone}|${text}`) ?? null;

/** A voiced take lasts its line and this much more; never less than the shortest take. */
const TAIL = 0.35, SHORTEST = 1.4;
/** Takes made ahead of the one playing: enough for the movie not to wait on a device a bit faster than real time. */
const TAKES_AHEAD = 4;

/**
 * The replay's narrator (replay-ui's `Narrator`): it makes each take's voice a few takes ahead, drops what falls out of that
 * window, and plays them through `bus`. `heard` tells the player how long a take lasts once its voice is made.
 */
export function narrator(o: {
  takes: () => readonly Take[];
  /** What take `k` says (`takeLine` in voice.ts; empty: silent) and in which tone. */
  line: (k: number) => string;
  tone: (k: number) => number;
  heard: (n: number, seconds: number) => void;
  bus: () => { c: AudioContext; out: AudioNode } | null;
}) {
  /** Per message number: its line (empty: silent), and the request while it is made. */
  const lines = new Map<number, { text: string; tone: number; job?: ReturnType<typeof say>; failed?: boolean }>();
  let source: AudioBufferSourceNode | null = null;
  const lineOf = (k: number) => {
    const take = o.takes()[k];
    if (!take) return null;
    let l = lines.get(take.n);
    if (!l) { l = { text: o.line(k), tone: o.tone(k) }; lines.set(take.n, l); }
    return { take, l };
  };
  const ask = (k: number) => {
    const x = lineOf(k);
    if (!x || !x.l.text || x.l.job || x.l.failed || madeClip(x.l.text, x.l.tone)) return;
    const l = x.l, n = x.take.n;
    l.job = say(l.text, l.tone);
    void l.job.clip.then(c => {
      l.job = undefined;
      if (c) o.heard(n, Math.max(SHORTEST, c.seconds + TAIL));
      else if (status === 'failed') l.failed = true;
    });
  };
  return {
    length(k: number): number | null | undefined {
      const x = lineOf(k);
      if (!x || !x.l.text || x.l.failed || status === 'failed') return null;
      // The window: this take and the next few; requests behind it or far ahead are dropped before they start.
      for (const [n, l] of lines) if (l.job && (n < x.take.n || n > (o.takes()[k + TAKES_AHEAD]?.n ?? Infinity))) { l.job.cancel(); l.job = undefined; }
      for (let j = k; j <= k + TAKES_AHEAD; j++) ask(j);
      const c = madeClip(x.l.text, x.l.tone);
      if (!c) return undefined;
      const s = Math.max(SHORTEST, c.seconds + TAIL);
      o.heard(x.take.n, s);
      return s;
    },
    play(k: number, offset: number) {
      this.stop();
      const x = lineOf(k), c = x && madeClip(x.l.text, x.l.tone), bus = o.bus();
      if (!c || !bus || offset >= c.seconds) return;
      const buffer = bus.c.createBuffer(1, c.samples.length, c.rate);
      buffer.copyToChannel(c.samples as Float32Array<ArrayBuffer>, 0);
      source = bus.c.createBufferSource();
      source.buffer = buffer;
      source.connect(bus.out);
      source.start(0, Math.max(0, offset));
    },
    stop() { try { source?.stop(); } catch { /* not started */ } source?.disconnect(); source = null; },
    /** Makes the first takes before the movie starts; resolves when the first `count` are made (or silent). */
    async warm(count: number) {
      for (let k = 0; k < Math.min(count, o.takes().length); k++) {
        this.length(k);
        const l = lineOf(k)?.l;
        if (l?.job) await l.job.clip;
      }
    },
    /** Forgets lines (the view was reloaded: a message may have changed). */
    reset() { for (const l of lines.values()) l.job?.cancel(); lines.clear(); },
  };
}
