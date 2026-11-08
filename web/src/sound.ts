// Procedural sound with WebAudio: a different ambience per room, short hits tied to what the 3D characters do
// (the shot, the glasses, the high five) and a soft chime when it is your turn. Off by default and at a low volume.
// The AudioContext is created only after a user gesture. The choice is kept in localStorage and applies the same on the
// home page, the join screen and the room.
import type { Scene } from './data';
import { isDaytime } from './rooms/hour';

const KEY = 'room-ambient-sound';
const VOLUME = 0.09;

/** What the sound reads from a 3D character (`Character3D.moment`). */
export type WithMoment = { moment(): { action: string; missing: number } | null };

type Layer = { stop(): void };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Hits and chimes: kept apart from the ambience layer, so they are not cut when the room changes. */
let effects: GainNode | null = null;
/** Voices (Read aloud, the timeline, the movie): straight to the speakers at their own volume, whether the ambience is on or not. */
let voices: GainNode | null = null;
let noise: AudioBuffer | null = null;
let layer: Layer | null = null;
let scene: Scene | null = null;
let on = false;
/** The characters whose moments make sound, and on the home page, the room chosen in the form. */
let characters: (() => Iterable<WithMoment>) | null = null;
let liveScene: (() => Scene) | null = null;
let ear = 0;

export function savedSound() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export const soundOn = () => on;

/** Turns it on or off and saves the choice. Call from a user gesture. */
export function putSound(si: boolean) {
  try { localStorage.setItem(KEY, si ? '1' : '0'); } catch { /* storage is optional */ }
  on = si;
  if (si) start(); else mute();
}

/** Switches the ambience to the given room (if sound is on, it crossfades to the new one). */
export function sceneSound(e: Scene) {
  if (e === scene && (layer || !on || !ctx)) return;
  scene = e;
  if (on && ctx) { layer?.stop(); layer = create(e); }
}

/** Where the 3D characters whose big moments make sound come from. */
export function charactersSound(f: () => Iterable<WithMoment>) { characters = f; }

/** Stops the sound without changing the saved preference (when leaving the room). */
export function closeSound() {
  clearInterval(ear); ear = 0;
  layer?.stop(); layer = null;
  void ctx?.close();
  ctx = null; master = null; effects = null; noise = null; voices = null;
  on = false; turn = null; characters = null; liveScene = null;
}

/**
 * The room's sound as a stream, for the movie: the ambience and the characters' moments, louder than in the room. With sound off,
 * it plays only while recording (the saved preference does not change). Call from a user gesture. `stop` releases it.
 */
export function soundStream(): { stream: MediaStream; stop(): void } | null {
  const was = on;
  if (!on) { on = true; start(); }
  if (!ctx || !master) { on = was; return null; }
  const boost = ctx.createGain(), tap = ctx.createMediaStreamDestination(), from = master, said = voiceBus()?.out;
  boost.gain.value = 3;
  from.connect(boost).connect(tap);
  said?.connect(tap); // the generated voices are in the film too
  return {
    stream: tap.stream,
    stop() { from.disconnect(boost); boost.disconnect(); said?.disconnect(tap); if (!was && on) { on = false; mute(); } },
  };
}

let release = () => {};

/**
 * «Sound» button for the home and join screens (at the end of `where`; without `where`, nothing), with the same preference as the
 * room: it follows the chosen room and its characters' moments. If it was left on from another visit, it starts with the
 * first gesture on the page (the browser does not allow sound earlier). Only one exists at a time: `releaseSoundButton` releases it.
 */
export function soundButton(where: Element | null, sceneOf: () => Scene, from: () => Iterable<WithMoment>) {
  release();
  if (!where) return;
  const cut = new AbortController(), { signal } = cut;
  const button = document.createElement('button');
  Object.assign(button, { type: 'button', className: 'button small', textContent: 'Sound', title: 'Ambient sound for this room' });
  button.setAttribute('aria-label', 'Ambient sound');
  const paint = () => button.setAttribute('aria-pressed', String(on));
  const light = (si: boolean) => { liveScene = sceneOf; characters = from; sceneSound(sceneOf()); putSound(si); paint(); };
  button.addEventListener('click', () => light(!on), { signal });
  if (on) light(true);
  else if (savedSound()) {
    const firstGesture = (e: Event) => { if (e.target !== button && !on && savedSound()) light(true); };
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, firstGesture, { once: true, capture: true, signal });
  }
  paint();
  where.append(button);
  release = () => {
    release = () => {};
    cut.abort();
    if (liveScene === sceneOf) { liveScene = null; characters = null; layer?.stop(); layer = null; }
  };
}

/** When leaving the home or join screen: stops the ambience but does not turn sound off, so the room keeps playing without another gesture. */
export function releaseSoundButton() { release(); }

const VOICE_KEY = 'room-voice-volume';
/** Voice volume, 0–1 (the ambience stays where it is). Kept in localStorage. */
export function voiceVolume() {
  try { const v = Number(localStorage.getItem(VOICE_KEY) ?? 0.8); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8; } catch { return 0.8; }
}
export function putVoiceVolume(v: number) {
  try { localStorage.setItem(VOICE_KEY, String(v)); } catch { /* storage is optional */ }
  if (ctx && voices) voices.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

/** Where the voices play: the room's AudioContext (created if needed, without turning the ambience on). The first time, from a gesture. */
export function voiceBus(): { c: AudioContext; out: GainNode } | null {
  if (!ensure() || !ctx) return null;
  if (!voices) { voices = ctx.createGain(); voices.gain.value = voiceVolume(); voices.connect(ctx.destination); }
  void ctx.resume();
  return { c: ctx, out: voices };
}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    effects = ctx.createGain();
    effects.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return true;
}

function start() {
  if (!ensure() || !ctx) return;
  void ctx.resume();
  if (!layer && scene) layer = create(scene);
  if (!ear) ear = window.setInterval(listen, 100);
  master!.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.6);
}

function mute() {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  const c = ctx;
  window.setTimeout(() => {
    if (on || c !== ctx) return;
    layer?.stop(); layer = null;
    clearInterval(ear); ear = 0;
    if (!voices) void c.suspend(); // ponytail: once a voice played, the context stays awake until the room closes
  }, 900);
}

// ---------------------------------------------------------------- pieces

type Hit = { f: number; q?: number; type?: BiquadFilterType; g: number; dur: number };
type Note = { f: number; f2?: number; type?: OscillatorType; g: number; dur: number };

/** Very short filtered noise: clicks, claps, the cue, the ball. */
function hitAt(output: AudioNode, t: number, o: Hit) {
  const c = ctx!, s = c.createBufferSource(); s.buffer = noise;
  const filter = c.createBiquadFilter(); filter.type = o.type ?? 'bandpass'; filter.frequency.value = o.f; filter.Q.value = o.q ?? 1;
  const gain = c.createGain();
  gain.gain.setValueAtTime(o.g, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  s.connect(filter).connect(gain).connect(output);
  s.start(t, Math.random() * 1.5, o.dur + 0.05);
}

/** A tone with a fast attack and decay: glass, bell, beeps. */
function noteAt(output: AudioNode, t: number, o: Note) {
  const c = ctx!, osc = c.createOscillator(); osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur * 0.8);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(o.g, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(gain).connect(output); osc.start(t); osc.stop(t + o.dur + 0.05);
}

/** Seeded random (the same xorshift as `random` in rooms/common.ts, which brings Three and is not needed here). */
function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- turn chime

let turn: { due: boolean; n: number } | null = null;

/**
 * Soft chime, only with sound on: two rising notes when it becomes your turn, and a single lower one
 * if another message arrives when it was already your turn and the tab is in the background (in view, the message already shows and agents
 * write in quick bursts). Called every time the composer is painted; the first time it only records the state
 * (joining makes no sound).
 */
export function turnSound(due: boolean, messages: number) {
  const before = turn;
  turn = { due, n: messages };
  if (!before || !on || !ctx || !effects) return;
  const t = ctx.currentTime + 0.03;
  if (due && !before.due) { bell(t, 659, 0.22); bell(t + 0.16, 988, 0.18); }
  else if (due && messages > before.n && document.hidden) bell(t, 784, 0.1);
}

const bell = (t: number, f: number, g: number) => {
  noteAt(effects!, t, { f, g, dur: 1.1 });
  noteAt(effects!, t, { f: f * 2.01, g: g * 0.22, dur: 0.45 });
  noteAt(effects!, t, { f: f * 3, g: g * 0.06, dur: 0.2 });
};

// ---------------------------------------------------------------- character moments

/**
 * What plays at the peak of each action (`Character3D.moment`), at the peak time `t`. `before`: seconds
 * it starts before the peak (the coffee machine pours before the cup is handed over). `key`: both characters in a meeting have the
 * same peak; with the same key it plays only once.
 */
type Sound = { sound(t: number, room: Scene | null): void; before?: number; key?: string };
const tumbler = (room: Scene | null) => room === 'bar' || room === 'arcade';
const r = Math.random;

const pat = (t: number, g: number) => {
  hitAt(effects!, t, { f: 1300 + r() * 700, q: 0.9, g, dur: 0.06 + r() * 0.03 });
  hitAt(effects!, t, { f: 450, q: 1.2, g: g * 0.5, dur: 0.05 });
};
const applause = (t: number, n: number, g: number) => { let u = t; for (let i = 0; i < n; i++, u += 0.11 + r() * 0.06) pat(u, g * (0.7 + r() * 0.3)); };
/** Glasses that clink (glass, high and long) or cups (china, lower and dry). */
const toast = (t: number, room: Scene | null) => {
  if (tumbler(room)) {
    const f = 2500 + r() * 300;
    noteAt(effects!, t, { f, g: 0.14, dur: 0.8 }); noteAt(effects!, t, { f: f * 1.59, g: 0.07, dur: 0.5 }); noteAt(effects!, t, { f: f * 2.4, g: 0.025, dur: 0.25 });
  } else {
    noteAt(effects!, t, { f: 1400 + r() * 150, g: 0.12, dur: 0.22 }); noteAt(effects!, t, { f: 2350, g: 0.05, dur: 0.14 });
    hitAt(effects!, t, { f: 2200, q: 2, g: 0.18, dur: 0.02 });
  }
};
/**
 * What is handed over: a small clink of glass or china. Before that, while one of them prepares it: in the office the coffee machine
 * lets out its jet of steam; in the living room kitchen, the kettle, lower and softer.
 */
const pass = (t: number, room: Scene | null) => {
  const jet = room === 'office' ? { f: 2800, q: 0.6, g: 0.16 } : room === 'living-room' ? { f: 900, q: 0.8, g: 0.12 } : null;
  if (jet) {
    const c = ctx!, s = c.createBufferSource(); s.buffer = noise; s.loop = true;
    const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = jet.f; filter.Q.value = jet.q;
    const gain = c.createGain(), t0 = Math.max(c.currentTime, t - 1.3);
    gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(jet.g, t0 + 0.25); gain.gain.setTargetAtTime(0.0001, t - 0.25, 0.12);
    s.connect(filter).connect(gain).connect(effects!);
    s.start(t0, r() * 1.5); s.stop(t + 0.6);
  }
  noteAt(effects!, t, { f: tumbler(room) ? 2900 : 1500, g: 0.05, dur: 0.12 });
};

const SOUNDS: Record<string, Sound> = {
  toast: { sound: toast, key: 'glasses' },
  serve: { sound: pass, before: 1.3, key: 'pass' },
  receive: { sound: pass, before: 1.3, key: 'pass' },
  collide: { sound: t => pat(t, 0.6), key: 'five' },
  clap: { sound: t => applause(t, 5 + Math.floor(r() * 3), 0.3) },
  cheer: { sound: t => applause(t, 3, 0.25) },
  // Pool: the cue and, right after, the balls that collide.
  pool: { sound: t => {
    hitAt(effects!, t, { f: 2300, q: 3, g: 0.25, dur: 0.02 });
    hitAt(effects!, t + 0.09, { f: 3400, q: 5, g: 0.35, dur: 0.03 }); noteAt(effects!, t + 0.09, { f: 2900, g: 0.08, dur: 0.05 });
    hitAt(effects!, t + 0.3 + r() * 0.15, { f: 3600, q: 5, g: 0.18, dur: 0.03 });
  } },
  // Ping pong: the paddle and the bounce on the other side of the table.
  pingpong: { sound: t => {
    noteAt(effects!, t, { f: 1250, f2: 900, g: 0.12, dur: 0.06 }); hitAt(effects!, t, { f: 2400, q: 2, g: 0.2, dur: 0.02 });
    noteAt(effects!, t + 0.42, { f: 1500, g: 0.06, dur: 0.04 });
  } },
  // Foosball: the ball against the plastic player and the rattle of the rod.
  foosball: { sound: t => {
    hitAt(effects!, t, { f: 1700, q: 4, g: 0.4, dur: 0.035 }); noteAt(effects!, t, { f: 800, type: 'triangle', g: 0.05, dur: 0.05 });
    hitAt(effects!, t + 0.06, { f: 900, q: 2, g: 0.15, dur: 0.05 });
  } },
  darts: { sound: t => { noteAt(effects!, t, { f: 220, f2: 110, g: 0.14, dur: 0.09 }); hitAt(effects!, t, { f: 700, type: 'lowpass', g: 0.3, dur: 0.05 }); } },
  golf: { sound: t => { hitAt(effects!, t, { f: 3000, q: 6, g: 0.25, dur: 0.02 }); noteAt(effects!, t, { f: 2400, g: 0.03, dur: 0.05 }); } },
  bocce: { sound: t => { noteAt(effects!, t, { f: 1100, g: 0.1, dur: 0.08 }); hitAt(effects!, t, { f: 1500, q: 5, g: 0.4, dur: 0.05 }); } },
  // Gramophone (library): the needle dropping, a record crackle and two notes of an old waltz, muted and a little
  // out of tune (a triangle whose pitch drops slightly, like a dragging record).
  gramophone: { sound: t => {
    hitAt(effects!, t, { f: 3200, q: 4, g: 0.06, dur: 0.02 });
    hitAt(effects!, t + 0.18, { f: 5000, q: 6, g: 0.03, dur: 0.015 });
    const [a, b] = [[392, 523], [440, 587], [349, 466]][Math.floor(r() * 3)];
    noteAt(effects!, t + 0.05, { f: a, f2: a * 0.99, type: 'triangle', g: 0.045, dur: 0.75 });
    noteAt(effects!, t + 0.05, { f: a / 2, type: 'sine', g: 0.025, dur: 0.6 });
    noteAt(effects!, t + 0.65, { f: b, f2: b * 0.99, type: 'triangle', g: 0.04, dur: 0.9 });
  } },
  chess: { sound: t => { hitAt(effects!, t, { f: 1200, q: 5, g: 0.25, dur: 0.03 }); noteAt(effects!, t, { f: 600, g: 0.03, dur: 0.04 }); } },
};

const seen = new WeakMap<WithMoment, { missing: number; t: number }>();
const played = new Map<string, number>();

/** Every 100 ms: the room chosen (on the home page) and the peaks coming in the next quarter second. */
function listen() {
  if (liveScene) sceneSound(liveScene());
  if (!ctx || !effects || !characters || !on) return;
  const now = ctx.currentTime;
  for (const p of characters()) {
    const m = p.moment(), s = m && SOUNDS[m.action];
    if (!m || !s || m.missing < -0.05 || m.missing > (s.before ?? 0) + 0.25) continue;
    // With the scene paused (background tab) `missing` does not change: it is not a new peak.
    const before = seen.get(p), t = now + Math.max(0, m.missing);
    if (before && (before.missing === m.missing || t - before.t < 0.3)) continue;
    seen.set(p, { missing: m.missing, t });
    const key = s.key ?? '';
    if (key && Math.abs(t - (played.get(key) ?? -9)) < 0.25) continue;
    if (key) played.set(key, t);
    s.sound(t, scene);
  }
}

// ---------------------------------------------------------------- ambience per room

type Kit = {
  c: AudioContext; output: AudioNode;
  noise(type: BiquadFilterType, f: number, q: number, g: number): { gain: GainNode; filter: BiquadFilterNode };
  tone(type: OscillatorType, f: number, g: number): { gain: GainNode; osc: OscillatorNode };
  hit(t: number, o: Hit): void;
  note(t: number, o: Note): void;
  /** Calls `fn` every `min`-`max` seconds (at random with `die`, which may be seeded). */
  each(min: number, max: number, fn: () => void, die?: () => number): void;
};

function create(e: Scene): Layer {
  const c = ctx!, sources: AudioScheduledSourceNode[] = [], timers: number[] = [];
  let live = true;
  const output = c.createGain();
  output.gain.value = 0;
  output.gain.setTargetAtTime(1, c.currentTime, 0.8);
  output.connect(master!);
  const k: Kit = {
    c, output,
    noise(type, f, q, g) {
      const s = c.createBufferSource(); s.buffer = noise; s.loop = true;
      const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = f; filter.Q.value = q;
      const gain = c.createGain(); gain.gain.value = g;
      s.connect(filter).connect(gain).connect(output);
      s.start(0, Math.random() * 1.9); sources.push(s); // different phases: the layers do not sound the same
      return { gain, filter };
    },
    tone(type, f, g) {
      const osc = c.createOscillator(); osc.type = type; osc.frequency.value = f;
      const gain = c.createGain(); gain.gain.value = g;
      osc.connect(gain).connect(output); osc.start(); sources.push(osc);
      return { gain, osc };
    },
    hit: (t, o) => hitAt(output, t, o),
    note: (t, o) => noteAt(output, t, o),
    each(min, max, fn, die = Math.random) {
      const lap = () => { if (!live) return; fn(); timers.push(window.setTimeout(lap, (min + die() * (max - min)) * 1000)); };
      timers.push(window.setTimeout(lap, die() * max * 1000));
    },
  };
  AMBIENCE[e](k);
  return {
    stop() {
      live = false;
      timers.forEach(clearTimeout);
      output.gain.setTargetAtTime(0, c.currentTime, 0.25);
      window.setTimeout(() => { sources.forEach(f => { try { f.stop(); } catch { /* already stopped */ } }); output.disconnect(); }, 1200);
    },
  };
}

/** Murmur: voice bands whose volume changes like the syllables of many people. */
function murmur(k: Kit, g: number) {
  for (const f of [320, 620, 1100]) {
    const { gain } = k.noise('bandpass', f, 1.4, 0);
    k.each(0.12, 0.45, () => gain.gain.setTargetAtTime(g * (0.25 + Math.random()), k.c.currentTime, 0.06));
  }
}

const AMBIENCE: Record<Scene, (k: Kit) => void> = {
  // Fireplace: low rumble of the fire and crackling wood.
  'living-room': k => {
    const { gain } = k.noise('lowpass', 380, 0.7, 0.55);
    k.each(0.3, 0.9, () => gain.gain.setTargetAtTime(0.4 + Math.random() * 0.3, k.c.currentTime, 0.2));
    k.each(0.06, 0.5, () => {
      const t = k.c.currentTime + 0.01, n = Math.random() < 0.25 ? 3 : 1;
      for (let i = 0; i < n; i++) k.hit(t + i * 0.035, { f: 1800 + Math.random() * 3000, q: 0.8, type: 'highpass', g: 0.15 + Math.random() * 0.35, dur: 0.02 + Math.random() * 0.05 });
    });
  },
  // Bar: murmur, clinking glasses and a distant bass.
  bar: k => {
    murmur(k, 0.7);
    k.tone('sine', 55, 0.05);
    k.each(3.5, 11, () => {
      const t = k.c.currentTime + 0.01;
      k.note(t, { f: 2350 + Math.random() * 300, g: 0.05, dur: 0.5 });
      k.note(t, { f: 3720 + Math.random() * 400, g: 0.03, dur: 0.35 });
    });
  },
  // Office: tube hum, ventilation, bursts of typing and the TV video call, muffled behind the glass.
  office: k => {
    k.tone('sine', 100, 0.04); k.tone('sine', 200, 0.015);
    k.noise('lowpass', 420, 0.5, 0.35);
    k.each(4, 13, () => {
      const t = k.c.currentTime + 0.01, n = 4 + Math.floor(Math.random() * 12);
      for (let i = 0; i < n; i++) k.hit(t + i * (0.09 + Math.random() * 0.08), { f: 2600 + Math.random() * 900, q: 2, g: 0.12, dur: 0.03 });
    });
    // The TV switches speaker every 3.2 s: another voice (another pitch) with its syllables and an occasional pause.
    const voice = k.noise('bandpass', 500, 2.2, 0);
    let talk = 0;
    k.each(3.2, 3.2, () => { talk = Math.random() < 0.8 ? [380, 520, 680, 450][Math.floor(Math.random() * 4)] : 0; voice.filter.frequency.setTargetAtTime(talk || 500, k.c.currentTime, 0.05); });
    k.each(0.1, 0.3, () => voice.gain.gain.setTargetAtTime(talk ? 0.05 + Math.random() * 0.12 : 0, k.c.currentTime, 0.04));
  },
  // Library: room tone, the tick-tock of the pendulum and the odd page.
  library: k => {
    k.noise('lowpass', 260, 0.5, 0.55);
    // The room's pendulum swings every 2.4 s: one tick per half swing. With seeded randomness in rhythm,
    // pitch and strength, it sounds like an old wooden clock and not a metronome.
    const randomTic = random(0x7e57ac), mid = Math.PI / 2.6;
    let pair = false;
    k.each(mid * 0.93, mid * 1.07, () => {
      pair = !pair;
      k.hit(k.c.currentTime + 0.01, { f: (pair ? 3100 : 2550) * (0.95 + randomTic() * 0.1), q: 4 + randomTic() * 3, g: 0.09 + randomTic() * 0.09, dur: 0.028 + randomTic() * 0.014 });
    }, randomTic);
    k.each(9, 24, () => {
      const t = k.c.currentTime + 0.01;
      for (let i = 0; i < 3; i++) k.hit(t + i * 0.09, { f: 2500 + i * 800, q: 0.6, g: 0.05, dur: 0.25 });
    });
  },
  // Greenhouse: rain on the glass; birds by day, crickets by night.
  greenhouse: k => {
    k.noise('highpass', 1200, 0.4, 0.22);
    k.noise('lowpass', 900, 0.4, 0.12);
    k.each(0.03, 0.2, () => k.hit(k.c.currentTime + 0.01, { f: 3500 + Math.random() * 3000, q: 3, g: 0.04 + Math.random() * 0.05, dur: 0.02 }));
    k.each(2.5, 8, () => {
      const t = k.c.currentTime + 0.01;
      if (isDaytime()) {
        const base = 2400 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) k.note(t + i * 0.13, { f: base, f2: base * (1.2 + Math.random() * 0.4), g: 0.05, dur: 0.09 });
      } else {
        for (let i = 0; i < 6; i++) k.note(t + i * 0.045, { f: 4400, g: 0.025, dur: 0.03 });
      }
    });
  },
  // Arcade: machine hum and game beeps in pentatonic notes.
  arcade: k => {
    k.tone('sawtooth', 60, 0.02);
    k.noise('lowpass', 300, 0.5, 0.35);
    const scale = [523, 587, 659, 784, 880, 1047];
    k.each(1.2, 4.5, () => {
      const t = k.c.currentTime + 0.01, n = 2 + Math.floor(Math.random() * 5), rise = Math.random() < 0.5;
      for (let i = 0; i < n; i++) k.note(t + i * 0.08, { f: scale[rise ? i % scale.length : (scale.length - 1 - i % scale.length)] * (Math.random() < 0.3 ? 0.5 : 1), type: 'square', g: 0.04, dur: 0.07 });
    });
  },
  // Meeting room: quiet ventilation, a faint city through the glass and the odd pen tap or short burst of typing.
  'meeting-room': k => {
    k.noise('lowpass', 380, 0.5, 0.3);
    k.noise('bandpass', 180, 0.8, 0.08);
    k.each(6, 16, () => {
      const t = k.c.currentTime + 0.01, n = Math.random() < 0.5 ? 2 : 3 + Math.floor(Math.random() * 8);
      for (let i = 0; i < n; i++) k.hit(t + i * (0.1 + Math.random() * 0.08), { f: 2400 + Math.random() * 900, q: 2, g: 0.08, dur: 0.03 });
    });
  },
  // Tavern: the fire, a low murmur of other tables and the thud of a tankard now and then.
  tavern: k => {
    const { gain } = k.noise('lowpass', 380, 0.7, 0.45);
    k.each(0.3, 0.9, () => gain.gain.setTargetAtTime(0.32 + Math.random() * 0.25, k.c.currentTime, 0.2));
    k.each(0.08, 0.6, () => k.hit(k.c.currentTime + 0.01, { f: 1800 + Math.random() * 3000, q: 0.8, type: 'highpass', g: 0.1 + Math.random() * 0.25, dur: 0.02 + Math.random() * 0.05 }));
    murmur(k, 0.45);
    k.each(5, 14, () => k.hit(k.c.currentTime + 0.01, { f: 180 + Math.random() * 80, q: 1.5, g: 0.25, dur: 0.08 }));
  },
};
