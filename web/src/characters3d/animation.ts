// Procedural animation of the 3D characters: four blended states, loose gestures on top, the turn of the
// head and torso toward the speaker, the chains (tails, tentacles, ears, wings) and the painted face. Everything comes from
// channels (angles and openings) applied to the bones by name.
//
// Bones it understands: torso, body (created by the builder), head, jaw, armL/R, forearmL/R, handL/R,
// legL/R and the chains. Missing ones are skipped.
//
// Origin (same owner, X:\those-moves, commit cd8697f):
// - `soft` is `smooth` from src/vendor/bf-anim/vec.ts and `envelope` is `envelope` from src/creator/moves.js.
// - The wave, nod and look-around curves adapt POSES.wave, POSES.nod and POSES.look from
//   src/creator/moves.js (same envelopes and frequencies); there they move a humanoid with IK, here they rotate bones.
// - The robot's stepped turn (`servo`) follows the idea of `stepped` from the same file.
import * as THREE from 'three';
import { PIXEL, type Description, type Model, type Template } from './builder';
import { paintFace, type Emotion, type Expression } from './face';
import { ACTIONS, type Action } from './actions';

export type Status = Expression['status'];
export type Gesture = 'wave' | 'nod' | 'look' | 'own';
/** How it moves when it gets up: with steps, hopping, sliding (no legs) or floating. */
export type Walk = 'steps' | 'skip' | 'slide' | 'float';
/** Body type: decides how it breathes, gestures, sleeps, waves and walks (see `FAMILIES`). */
export type Family = 'biped' | 'item' | 'soft' | 'ball' | 'fly' | 'crab' | 'tentacles';
/** Personality on top of the family: dry (grumpy), shy (shrinks), slow (sleepy) or live (restless). */
export type Temperament = 'dry' | 'shy' | 'slow' | 'live';

const soft = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
export const envelope = (u: number, a: number, b: number, c: number, d: number) => soft((u - a) / (b - a)) * (1 - soft((u - c) / (d - c)));
const TAU = Math.PI * 2, deg = THREE.MathUtils.degToRad;

type Side = { raise: number; forward: number; elbow: number; wrist: number };
export type Channels = {
  tilt: number; side: number; turn: number;
  nod: number; headRotation: number; lean: number;
  mouth: number; eyelid: number; brow: number; gaze: number;
  arm: [Side, Side];                       // 0: left, 1: right
  legs: number; breathe: number; bounce: number;
  wave: number; shake: number;             // right arm up (0 to 1) and the hand's swing
  own: number;                            // 0 to 1: written by the own gesture (effects, face)
  squash: number;                           // > 0 squashes, < 0 stretches: the whole body from the seat
  rise: number;                              // the whole body, legs included, upward (room units)
  flutter: number;                            // 0 to 1: flies with its wings (flapping chains)
  sideLegs: number;                       // legs that spread sideways (the crab)
  /**
   * 0 to 1: how much the body addresses the one it talks to (written by talking and chatting). The torso turns more toward them,
   * leans a little and the right arm points where the head looks (`aim`, rad, + to its left).
   */
  aims: number; aim: number;
};
const side = (): Side => ({ raise: 0, forward: 0, elbow: 0, wrist: 0 });
const empty = (): Channels => ({ tilt: 0, side: 0, turn: 0, nod: 0, headRotation: 0, lean: 0, mouth: 0, eyelid: 0, brow: 0, gaze: 0, arm: [side(), side()], legs: 0, breathe: 0, bounce: 0, wave: 0, shake: 0, own: 0, squash: 0, rise: 0, flutter: 0, sideLegs: 0, aims: 0, aim: 0 });

function add(a: Channels, b: Channels, w: number) {
  for (const k of Object.keys(a) as (keyof Channels)[]) {
    if (k === 'arm') for (const i of [0, 1] as const) for (const c of Object.keys(a.arm[i]) as (keyof Side)[]) a.arm[i][c] += b.arm[i][c] * w;
    else (a[k] as number) += (b[k] as number) * w;
  }
}

/** Syllables: a mix of sines that opens and closes the mouth without visibly repeating. */
const syllables = (t: number) => Math.max(0, Math.sin(t * 13.1) * 0.6 + Math.sin(t * 7.3 + 1.3) * 0.5 + Math.sin(t * 3.1) * 0.25);

type Body = {
  /** Tweaks the pose of a state; `p` already holds the biped's. `s`: syllables (0 to ~1.3) while talking. */
  pose?(status: Status, t: number, p: Channels, phase: number, s: number): void;
  /** On top of the common wave: `e` is the envelope and `w` the hand's swing. */
  wave?(u: number, e: number, w: number, p: Channels): void;
  /** Standing: `m` how much it walks, `step` the step phase, `k` getting up or sitting down (0 seated and standing), `foot` 0 to 1. */
  walk?(p: Channels, m: number, step: number, k: number, walks: Walk, foot: number): void;
  /** Adapts what an action (`actions.ts`, designed for arms) did with the arms; `before`: the arms without it. */
  action?(p: Channels, before: Side[]): void;
};
const servo = (x: number, step = deg(3)) => Math.round(x / step) * step;

/**
 * Body families. The biped is the base pose (the one in `pose`); the others tweak it to show their body:
 * - item: a rigid box with legs (monitors, toaster, Clanky). No spine or lungs: it does not breathe, it leans
 * whole from the seat in servo steps (`apply`) and jumps on strong syllables.
 * - soft: a mass that squashes and stretches whole (slime, slug, cloud). When it falls asleep it melts.
 * - ball: a ball or a huge head on little legs. It talks bouncing and rocking; asleep it rolls forward.
 * - fly: flaps to talk, lifts off the seat and flies when standing (fly, bat).
 * - crab: argues with its claws, sways sideways and walks sideways.
 * - tentacles: the body ripples and the arms are tentacles that curl in a wave.
 */
const FAMILIES: Record<Family, Body> = {
  biped: {
    // To stand up or sit down it leans forward, pushes with its hands on its knees and keeps looking ahead.
    walk(p, _m, _step, k) { p.tilt += 0.32 * k; p.nod -= 0.2 * k; for (const b of p.arm) { b.forward += 0.25 * k; b.elbow -= 0.2 * k; } },
  },
  item: {
    pose(status, t, p, phase, s) {
      p.breathe = 0;
      if (status === 'talk') {
        p.rise += 0.018 * Math.min(1, Math.max(0, (s - 0.7) * 2.5)); // a little hop on the strong syllable
        p.lean += 0.06 * Math.tanh(Math.sin(t * 1.7) * 4);         // rocks between two stops, like a robot
      } else if (status === 'away') { p.tilt *= 0.4; p.nod *= 0.25; p.lean *= 0.25; p.rise -= 0.008; }
      else if (status === 'idle') p.lean += deg(3) * Math.max(0, Math.sin(t * 0.7 + phase * 2) - 0.92) * 12; // an odd creak
    },
    wave(u, e, _w, p) { p.rise += 0.03 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; },
    walk(p, m, step, k) {
      const f = Math.sin(step);
      p.legs -= 0.2 * f * m;                              // short, stiff steps
      p.side += 0.08 * f * m;                                // waddles from foot to foot
      p.rise += (0.016 * Math.abs(Math.cos(step)) * m + 0.04 * k);
      p.arm[0].forward -= 0.15 * f * m; p.arm[1].forward += 0.15 * f * m;
    },
  },
  soft: {
    pose(status, t, p, _phase, s) {
      p.squash += p.breathe * 3; p.breathe = 0;             // breathes with everything, not just the chest
      if (status === 'talk') { p.squash += 0.05 - 0.12 * Math.min(1, s); p.lean += Math.sin(t * 7.3) * 0.025; p.nod *= 0.5; }
      else if (status === 'listen') { p.squash += 0.04; p.lean *= 1.4; }
      else if (status === 'away') { p.squash += 0.13; p.rise -= 0.012; p.nod *= 0.35; p.tilt *= 0.5; }
    },
    wave(u, e, _w, p) { p.squash += -0.1 * e + 0.08 * envelope(u, 0.8, 0.88, 0.94, 1); },
    walk(p, m, step, k, walks) {
      p.squash += (walks === 'slide' ? 0.08 * Math.sin(step) : 0.1 * Math.cos(step * 2)) * m - 0.12 * k;
      p.lean += 0.04 * Math.sin(step) * m;
    },
  },
  ball: {
    pose(status, t, p, phase) {
      if (status === 'talk') {
        p.rise += 0.012 * Math.abs(Math.sin(t * 5.2)); p.lean += Math.sin(t * 2.6) * 0.07; p.side += Math.sin(t * 2.6 + 0.6) * 0.03;
        // The head is as wide as the body: a hand that gestures goes out past it, or it covers the mouth.
        for (const b of p.arm) if (b.raise > 0.3) { b.raise += 0.45; b.forward *= 0.55; b.elbow *= 0.6; }
      } else if (status === 'listen') p.lean *= 1.5;
      else if (status === 'away') { p.nod += 0.14; p.rise -= 0.01; }
      else p.lean += Math.sin(t * 0.5 + phase) * 0.025;
    },
    wave(u, e, _w, p) { p.rise += 0.025 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; p.side += 0.06 * Math.sin(TAU * 1.5 * u) * e; },
    walk(p, m, step, k) {
      const f = Math.sin(step);
      p.legs += 0.15 * f * m;                             // short, quick little legs
      p.side += 0.08 * f * m; p.rise += 0.02 * Math.abs(Math.cos(step)) * m;
      p.tilt += 0.18 * k;                                 // rolls forward to stand up
    },
  },
  fly: {
    pose(status, t, p) {
      if (status === 'talk') { p.flutter += 0.55 + 0.25 * Math.sin(t * 1.3); p.rise += 0.025 + 0.012 * Math.sin(t * 3.1); }
      else if (status === 'listen') p.flutter += 0.12;
    },
    wave(_u, e, _w, p) { p.flutter += e; p.rise += 0.04 * e; },
    walk(p, m, step, _k, _walks, foot) {
      // It does not stand up when standing: it flies over the seat, flapping, and rises and falls as it moves.
      p.flutter += foot;
      p.rise += 0.16 * foot + 0.035 * Math.sin(step * 0.5) * m;
      p.legs += 0.12 * Math.sin(step * 0.5 + 1) * m;       // the legs hang and swing
    },
  },
  crab: {
    pose(status, t, p, phase) {
      if (status === 'talk') { p.side += Math.sin(t * 2.1) * 0.05; p.rise += 0.008 * Math.abs(Math.sin(t * 4.2)); }
      else if (status === 'listen') for (const b of p.arm) b.raise -= 0.1;
      else if (status === 'away') { for (const b of p.arm) { b.raise -= 0.25; b.elbow += 0.15; } p.rise -= 0.012; }
      else p.side += Math.sin(t * 0.8 + phase) * 0.015;
    },
    wave(u, e, _w, p) { p.arm[0].raise += 0.2 * e; p.rise += 0.015 * Math.abs(Math.sin(TAU * 3 * u)) * e; },
    // The claws are already raised: what for an arm is «bring forward» here is raising the claw, and the elbow bends less.
    action(p, before) {
      p.arm.forEach((b, i) => {
        const a = before[i], d = b.forward - a.forward;
        b.forward = a.forward + d * 0.3; b.raise += d * 0.25; b.elbow = a.elbow + (b.elbow - a.elbow) * 0.5;
      });
    },
    walk(p, m, step, k) {
      const f = Math.sin(step);
      p.tilt += 0.15 * k;
      p.legs -= 0.5 * f * m;                              // without the forward step: it goes sideways
      p.arm[0].forward -= 0.35 * f * m; p.arm[1].forward += 0.35 * f * m;
      p.sideLegs += 0.4 * f * m; p.side -= 0.06 * f * m; p.rise += 0.01 * Math.abs(Math.cos(step)) * m;
      for (const [i, b] of p.arm.entries()) b.raise += 0.08 * Math.sin(step + i * Math.PI) * m;
    },
  },
  tentacles: {
    pose(status, t, p, phase) {
      const k = status === 'away' ? 0.4 : status === 'talk' ? 1.6 : 1, w = t * 0.9 * k + phase;
      p.side += Math.sin(w) * 0.025; p.lean += Math.sin(w - 0.8) * 0.03;
      if (status !== 'talk') return;
      // The arms are tentacles: each segment follows the previous one, like a wave.
      p.arm.forEach((b, i) => {
        const wave = t * 3 + i * Math.PI;
        Object.assign(b, { raise: 0.35 + 0.25 * Math.sin(wave), forward: 0.6 + 0.2 * Math.sin(wave * 0.7), elbow: 0.6 + 0.5 * Math.sin(wave - 1.2), wrist: 0.4 * Math.sin(wave - 2.4) });
      });
    },
    walk(p, m, step, k) {
      p.tilt += 0.15 * k;
      p.side += 0.06 * Math.sin(step) * m;
      for (const [i, b] of p.arm.entries()) { const wave = step + i * Math.PI; b.raise += 0.2 * Math.sin(wave) * m; b.elbow += 0.35 * Math.sin(wave - 1.2) * m; }
    },
  },
};

/** Temperament: time scale and amplitude of the poses and how long it takes to change state or turn. */
const TEMPERAMENTS: Record<Temperament, { time: number; amplitude: number; hurry: number }> = {
  dry: { time: 1.1, amplitude: 0.75, hurry: 2.2 },
  shy: { time: 1, amplitude: 0.6, hurry: 0.8 },
  slow: { time: 0.75, amplitude: 0.85, hurry: 0.5 },
  live: { time: 1.3, amplitude: 1.3, hurry: 1.6 },
};
const NO_TEMPERAMENT = { time: 1, amplitude: 1, hurry: 1 };
export const familyOf = (d: Description): Family => d.family ?? (d.walks === 'float' ? 'fly' : 'biped');

function pose(status: Status, tReal: number, d: Description, seed: number, style: number): Channels {
  const tp = d.temperament ? TEMPERAMENTS[d.temperament] : NO_TEMPERAMENT, t = tReal * tp.time;
  const p = base(status, t, d, seed, style), phase = seed % 7;
  FAMILIES[familyOf(d)].pose?.(status, t, p, phase, status === 'talk' ? syllables(t) : 0);
  if (!d.temperament) return p;
  // The temperament: first it shrinks or grows the body movement (not the face), then adds its posture.
  const a = tp.amplitude;
  for (const k of ['tilt', 'side', 'nod', 'lean', 'bounce', 'rise', 'squash'] as const) p[k] *= a;
  for (const b of p.arm) for (const k of Object.keys(b) as (keyof Side)[]) b[k] *= a;
  if (d.temperament === 'dry') { if (status === 'talk') p.nod += 0.05 * Math.tanh(Math.sin(t * 2.4) * 6); } // punctuates each phrase, curtly
  else if (d.temperament === 'shy') { p.tilt += 0.05; p.nod += status === 'away' ? 0 : 0.09; if (status === 'listen') p.gaze -= 0.35; }
  else if (d.temperament === 'slow') { if (status !== 'talk') p.eyelid = Math.max(p.eyelid, 0.35); }
  else if (status === 'talk') p.rise += 0.006 * Math.abs(Math.sin(t * 7)); // live: it never stays still
  return p;
}

/** The biped pose: the base for every family. */
function base(status: Status, t: number, d: Description, seed: number, style: number): Channels {
  const p = empty(), phase = seed % 7, c = d.char;
  const rhythm = status === 'away' ? c.rhythm * 0.55 : status === 'talk' ? c.rhythm * 1.8 : c.rhythm;
  p.breathe = Math.sin(t * rhythm + phase) * c.breathe * (status === 'away' ? 2 : 1);
  if (status === 'idle') {
    p.eyelid = c.rest.eyelid; p.brow = c.rest.brow;
    p.side = Math.sin(t * 0.31 + phase) * 0.02;
    p.nod = Math.sin(t * 0.23 + phase) * 0.03;
    p.legs = Math.sin(t * 0.9 + phase) * 0.05;
  } else if (status === 'talk') {
    const s = syllables(t), accent = Math.min(1, Math.max(0, s - 0.85) * 3); // the strong syllables
    // The brows follow the phrase: they rise on the accents and drop a little between phrases.
    p.brow = 0.2 + 0.45 * accent + 0.15 * Math.sin(t * 0.8 + phase); p.eyelid = c.rest.eyelid * 0.5;
    p.mouth = c.servo ? Math.round(s * 3) / 3 : Math.min(1, s);
    p.tilt = 0.07 + Math.sin(t * 1.3) * 0.03;
    p.nod = Math.sin(t * 5.2) * 0.05 * (0.4 + s);
    p.lean = Math.sin(t * 0.9) * 0.06;
    p.bounce = Math.abs(Math.sin(t * 5.2)) * 0.008;
    p.aims = 1;
    // Each turn with its own way of talking (`style`, see `Animator`): two who talk in a row do not repeat the gesture.
    if (style === 1) { p.nod += 0.07 * accent; p.lean *= 0.4; }                      // punctuates with the head
    else if (style === 2) { p.tilt += 0.06; p.side += Math.sin(t * 1.1) * 0.03; }     // leans in, insisting
    else if (style === 3) { p.tilt -= 0.04; p.lean += Math.sin(t * 0.6) * 0.06; p.brow += 0.15; } // leans back, telling
    if (c.talkGesture) c.talkGesture(t, p);
    else if (c.hands === 'wings') {
      // Both wings go up and down out of step, with short beats on strong syllables; or together, or just one.
      for (const i of [0, 1] as const) {
        const f = style === 1 ? Math.sin(t * 2.6) * 0.6 + accent * 0.6 : Math.sin(t * 3.4 + i * 2.1);
        const alone = style === 2 && i === 0 ? 0.25 : 1;
        p.arm[i] = { raise: (0.55 + 0.35 * f) * alone, forward: (0.5 + 0.2 * Math.sin(t * 2.2 + i)) * alone, elbow: (0.5 + 0.3 * Math.max(0, f)) * alone, wrist: 0.25 * Math.sin(t * 6.8 + i) * alone };
      }
    } else if (c.hands === 'hand') {
      if (style === 1) {
        // Beats the rhythm: the hand comes down short on each accent, like someone tapping the table.
        p.arm[1] = { raise: 0.7, forward: 0.8 + 0.1 * Math.sin(t * 1.3), elbow: 0.95 + 0.35 * accent, wrist: -0.25 * accent };
      } else if (style === 2) {
        // Both hands open forward, opening and closing.
        for (const i of [0, 1] as const) p.arm[i] = { raise: 0.45 + 0.2 * Math.sin(t * 1.6 + i * Math.PI), forward: 0.75 + 0.12 * Math.sin(t * 2.1), elbow: 1.1 + 0.2 * Math.sin(t * 2.7 + i), wrist: 0.25 * Math.sin(t * 1.6 + i * Math.PI) };
      } else if (style === 3) {
        // Tells something: the hand up high, slowly going back and forth.
        p.arm[1] = { raise: 1.25 + 0.1 * Math.sin(t * 0.9), forward: 0.75 + 0.15 * Math.sin(t * 0.7), elbow: 1.2 + 0.2 * Math.sin(t * 1.4), wrist: 0.35 * Math.sin(t * 1.2) };
        p.arm[0].forward = 0.05 * Math.sin(t * 1.3);
      } else if (style === 4) {
        // Points at the one it talks to (the arm points where it looks, see `aim`) and marks the accents with the hand.
        p.arm[1] = { raise: 0.3 + 0.05 * Math.sin(t * 1.2), forward: 1.3 + 0.08 * Math.sin(t * 0.8) - 0.12 * accent, elbow: 0.4 + 0.3 * accent, wrist: -0.15 };
        p.tilt += 0.04;
      } else {
        // One open hand following the phrase, out to the side as in the sheets (in front, it covered the mouth).
        p.arm[1] = { raise: 1.1 + 0.15 * Math.sin(t * 1.7), forward: 0.5 + 0.2 * Math.sin(t * 1.1), elbow: 1.0 + 0.25 * Math.sin(t * 2.3), wrist: 0.3 * Math.sin(t * 3.1) };
        p.arm[0].forward = 0.08 * Math.sin(t * 1.9);
      }
      // With arms hanging from the head, the face is at hand height (Clanky, the toaster, the cube):
      // the gesture opens to the side instead of going in front, where it would cover it.
      if (d.joints.armL?.parent === 'head') for (const b of p.arm) if (b.raise > 0.1) { b.forward = Math.min(b.forward, 0.15) - 0.1; b.raise = 0.95 + b.raise * 0.35; b.elbow = Math.min(b.elbow * 0.5, 0.8); }
    }
  } else if (status === 'listen') {
    p.eyelid = c.listen.eyelid; p.brow = c.listen.brow;
    p.tilt = 0.06;
    p.lean = c.listen.lean + Math.sin(t * 0.5 + phase) * 0.03;
    // Nods now and then (each at its own pace, every 3.4 to 5 s), sometimes more than others, and raises its brows
    // with the «uh-huh».
    const cycle = 3.4 + (seed % 5) * 0.4, n = Math.floor((t + phase) / cycle), u = ((t + phase) % cycle) / 1.0;
    const strength = 0.6 + 0.4 * Math.abs(Math.sin(n * 2.3 + seed)), ev = u < 1 ? envelope(u, 0, 0.1, 0.85, 1) : 0;
    if (u < 1) p.nod += (deg(10) * Math.sin(TAU * 2 * u) + deg(3)) * ev * strength;
    p.brow += 0.25 * ev * strength;
    p.legs = Math.sin(t * 0.7 + phase) * 0.03;
  } else {
    p.eyelid = 1; p.brow = -0.2;
    p.tilt = c.away?.tilt ?? 0.16; p.nod = (c.away?.nod ?? 0.32) + Math.sin(t * rhythm + phase) * 0.04; p.lean = 0.14;
    p.arm[0].raise = p.arm[1].raise = -0.05;
  }
  return p;
}

/** Minimum face stroke, in final image pixels: with a whole one, eyes and brows merge into a blob. */
const STROKE_MIN = 0.75;
/** With a face window narrower than this (final pixels), it is painted in small mode (see `Expression.small`). */
const SMALL_FACE = 18;

/** Ways of talking (see `base`). The last one used in the room: the next speaker picks another. */
const STYLES = 5;
let lastStyle = -1;

/** What each emotion does to the body, on top of the pose (`f`: 0 to 1). `paintFace` paints the face. */
function excite(type: Emotion, f: number, p: Channels, t: number) {
  if (type === 'cheerful') { p.bounce += 0.01 * Math.abs(Math.sin(t * 8)) * f; p.brow += 0.3 * f; p.lean += 0.06 * f; p.tilt -= 0.03 * f; }
  else if (type === 'surprise') { p.tilt -= 0.1 * f; p.nod -= 0.1 * f; p.brow += 0.9 * f; p.rise += 0.012 * f; p.mouth = Math.max(p.mouth, 0.4 * f); }
  else if (type === 'anger') { p.tilt += 0.06 * f; p.nod += 0.08 * f; p.brow -= 0.5 * f; }
  else { p.nod += 0.15 * f; p.tilt += 0.06 * f; p.brow += 0.2 * f; }
}
/** The routines' reactions already move the body; here they only set their face. */
const FACE_OF: Partial<Record<Action, [Emotion, number, number]>> = { laugh: ['cheerful', 0.1, 0.78], clap: ['cheerful', 0.12, 0.8], celebrate: ['cheerful', 0.1, 0.85], collide: ['cheerful', 0.2, 0.8], surprise: ['surprise', 0.06, 0.7] };

/** How long an action cut halfway takes to fade (see `Animator.protruding`). */
const OUT = 0.4;

const DURATION: Record<Exclude<Gesture, 'own'>, number> = { wave: 1.8, nod: 1.0, look: 2.2 };

function gesture(g: Gesture, u: number, p: Channels, d: Description) {
  if (g === 'wave') {
    // POSES.wave: raises the right arm and waves three times. Without arms, it hops and tilts its head.
    const e = envelope(u, 0, 0.18, 0.82, 1), w = Math.sin(TAU * 3 * u) * e;
    p.wave = Math.max(p.wave, e); p.shake += w;
    if (d.char.hands === 'none') { p.bounce += 0.03 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; p.lean += deg(10) * w; }
    p.lean += deg(8) * e; p.nod -= deg(4) * e; p.brow += 0.4 * e; p.mouth = Math.max(p.mouth, 0.25 * e);
    FAMILIES[familyOf(d)].wave?.(u, e, w, p);
  } else if (g === 'nod') {
    // POSES.nod.
    const e = envelope(u, 0, 0.1, 0.85, 1);
    p.nod += deg(14) * Math.sin(TAU * 2 * u) * e + deg(4) * e;
  } else if (g === 'look') {
    // POSES.look, without the visor: turns the head to one side and the other and the torso follows.
    const e = envelope(u, 0, 0.15, 0.85, 1), rotation = Math.sin(TAU * Math.min(1, Math.max(0, (u - 0.1) / 0.8)));
    p.headRotation += deg(45) * rotation * e; p.turn += deg(14) * rotation * e; p.nod -= deg(4) * e; p.gaze += rotation * e;
  } else d.char.ownGesture?.move(u, p);
}

/** The hanging arm comes from the template: computed once per character. */
const HANG = new WeakMap<Template, { arm: number; raise: number; elbow: number; wrist: number }[]>();

/**
 * `a` toward `b` by `t`, along the arc that `b`'s sign gives, without three's shortcut: when the pose and the target are
 * almost opposite, the shortcut changes side from one frame to the next and the arm turns over (Clanky stretching).
 */
function slerpFixed(a: THREE.Quaternion, b: THREE.Quaternion, t: number) {
  const c = THREE.MathUtils.clamp(a.dot(b), -1, 1), th = Math.acos(c), sn = Math.sin(th);
  const [ka, kb] = sn < 1e-4 ? [1 - t, t] : [Math.sin((1 - t) * th) / sn, Math.sin(t * th) / sn];
  return a.set(a.x * ka + b.x * kb, a.y * ka + b.y * kb, a.z * ka + b.z * kb, a.w * ka + b.w * kb).normalize();
}
/** The target keeps last frame's sign (the same rotation): only the pose decides the arc when the reach starts. */
function keepSign(q: THREE.Quaternion, previous: THREE.Quaternion | null, pose: THREE.Quaternion) {
  if (q.dot(previous ?? pose) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  return q;
}

const T = {
  q: new THREE.Quaternion(), qi: new THREE.Quaternion(), r: new THREE.Vector3(), dir: new THREE.Vector3(), e: new THREE.Quaternion(),
  s: new THREE.Vector3(), p: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(), e1: new THREE.Vector3(),
};

export class Animator {
  private weights: Record<Status, number> = { idle: 1, talk: 0, listen: 0, away: 0 };
  private gestures: { g: Gesture; start: number }[] = [];
  private nextGesture = 0;
  private blink = { next: 1.5, start: -1 };
  private look = { head: 0, torso: 0, speed: 0 };
  private random: () => number;
  private rest: { torso: number; head: number };
  /** Springs of the hanging chains (ears, antennae): angle and speed on two axes. */
  private springs: { x: number; vx: number; z: number; vz: number }[];
  private previous = { nod: 0, lean: 0 };
  /** Base leg angle: it stretches them forward if the seat is low (set by `Character3D.sit`). */
  legBase = 0;
  /** Picks its own idle gestures. `Character3D` turns it off when the room's routines pick for it. */
  own = true;
  /** From 0 (seated) to 1 (standing), how much it walks (0 to 1) and the step phase, in radians. Set by `Character3D`. */
  foot = 0;
  gear = 0;
  step = 0;
  readonly walks: Walk;
  readonly family: Family;
  /** Body turn relative to the heading (rad): the crab walks sideways. `Character3D` adds it to its turn. */
  sideways = 0;
  /** How much the whole body rises this frame (the one that flies when standing): the name plate goes with it. */
  rise = 0;
  private hurry: number;
  /** Emotion requested with `expression` and the one shown this frame (also that of a reaction in progress). */
  private mood: { type: Emotion; start: number; dur: number } | null = null;
  private emotion: { type: Emotion; f: number } | null = null;
  /** Way of talking for this turn (0 to STYLES − 1): picked when it starts talking. */
  private style = 0;
  private talked = false;
  private previousGoal = 0;
  /** Until when the head turns fast (it started talking or suddenly changed who it looks at). */
  private fastRotation = -1;
  /**
   * Where to bring the right hand (a world point) and with what weight, or null: the glass being handed over, the toast, the
   * high five. `Character3D` sets it every frame. After animating, `missing` says how much the stretched arm was missing to
   * reach (room units; negative if it overshoots): the caller moves that much closer.
   */
  reach: { point: THREE.Vector3; weight: number } | null = null;
  missing = 0;
  /**
   * Without another reach: with the right hand in this frame's pose (before moving it), where to move it so it does not
   * go through the face, or null. Set by `Character3D`, which knows the face.
   */
  stepAside: ((hand: THREE.Bone) => { point: THREE.Vector3; weight: number } | null) | null = null;
  /** The applied reach, with a smoothed weight: if it is cut suddenly (it goes back, stands up), the hand comes down without jumping. */
  private reachDone = { point: new THREE.Vector3(), weight: 0, from: null as THREE.Vector3 | null, sliding: false, speed: 0, signs: [new THREE.Quaternion(), new THREE.Quaternion()], signed: false };
  /**
   * Clock of the chains (tails, wings, cables): it runs faster while talking. Integrated, not `t × pace`: changing the pace
   * with a big `t` jumped the wave's phase in one frame.
   */
  private chainClock = { t: 0, pace: 1 };
  /** This frame's arms, smoothed: an action that starts or is cut (standing, hanging or not) does not jump. */
  private arms: [Side, Side] = [side(), side()];
  /** Rest position of the loose bones (no parent), to raise the whole body (`rise`). */
  private loose: { b: THREE.Bone; y: number }[];
  /** The action in progress (one at a time), with its duration. */
  action: { a: Action; start: number; dur: number } | null = null;
  /**
   * The previous frame's action and the one that left (finished, was cut halfway, was replaced): it keeps moving and
   * fades out in `OUT` s. Without this the pose changes at once and the arm starts at full speed: on Clanky, with long
   * arms, the hand jumped when getting up or leaving a game.
   */
  private applied: { a: Action; start: number; dur: number } | null = null;
  private protruding: { a: Action; start: number; dur: number; cut: number } | null = null;
  private outW = 0;
  /** Since when the current action has been running and how far it has come in (0 to 1, over `OUT` s). */
  private enter = 0;
  private enterW = 1;
  /** Standing: the turn that leaves the arms hanging (shoulder and elbow) and the rest knee of each leg. */
  private hang: { arm: number; raise: number; elbow: number; wrist: number }[];
  private knees: THREE.Vector3[];
  /** Rest position of the joints that follow a channel. */
  private followBase: THREE.Vector3[];

  constructor(private m: Model, private d: Description, private pl: Template, private seed: number) {
    const j = m.together;
    this.rest = { torso: j.torso?.position.y ?? 0, head: j.head?.position.y ?? 0 };
    let s = seed || 1;
    this.random = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.nextGesture = 3 + this.random() * 5;
    this.springs = pl.chains.map(() => ({ x: 0, vx: 0, z: 0, vz: 0 }));
    // Without its own data: floats if it floats, walks if it has a knee, and otherwise hops.
    this.walks = d.walks ?? (d.float ? 'float' : pl.knee ? 'steps' : 'skip');
    this.family = familyOf(d);
    this.hurry = d.temperament ? TEMPERAMENTS[d.temperament].hurry : 1;
    this.loose = pl.bones.filter(h => h.parent < 0 && !/^(torso|leg[ID])$/.test(h.name)).map(h => ({ b: j[h.name], y: h.pos.y }));
    this.knees = [j.legL, j.legR].map(b => b?.position.clone() ?? new THREE.Vector3());
    this.followBase = pl.follow.map(x => j[x.bone].position.clone());
    // The resting arm goes toward the knees. Standing it hangs: search for the shoulder turns (forward and sideways)
    // that leave the elbow below, a little out, and the elbow turns (bend and sideways) that leave the hand down.
    this.hang = HANG.get(pl) ?? HANG.set(pl, (['L', 'R'] as const).map((l, i) => {
      const elbow = j['forearm' + l]?.position, hand = j['hand' + l]?.position;
      if (!elbow) return { arm: 0, raise: 0, elbow: 0, wrist: 0 };
      const s = i ? -1 : 1, down = new THREE.Vector3(0.18 * s, -1, 0).normalize(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3();
      let best = { rx: 0, rz: 0, d: Infinity };
      for (let rx = -2; rx <= 2; rx += 0.05) for (let rz = -2; rz <= 2; rz += 0.05) {
        const d = v.copy(elbow).normalize().applyEuler(e.set(rx, 0, rz)).angleTo(down);
        if (d < best.d) best = { rx, rz, d };
      }
      let c = { x: 0, z: 0, d: Infinity };
      if (hand) for (let x = -2.5; x <= 2.5; x += 0.05) for (let z = -1.5; z <= 1.5; z += 0.05) {
        // Sideways costs a little more: used only when needed (arms that start high, like Clanky's).
        const d = v.copy(hand).normalize().applyEuler(e.set(x, 0, z)).applyEuler(e.set(best.rx, 0, best.rz)).angleTo(down) + Math.abs(z) * 0.05;
        if (d < c.d) c = { x, z, d };
      }
      return { arm: -best.rx, raise: best.rz * s, elbow: -c.x, wrist: c.z * s };
    })).get(pl)!;
  }

  /** Starts an action from the list (`actions.ts`). `dur` overrides the table's (standing ones last as long as it stays). */
  act(a: Action, t: number, dur = ACTIONS[a].dur) { this.action = { a, start: t, dur }; }

  /** No action or gesture in progress (waving does not count: it is short). */
  free(t: number) { return (!this.action || t - this.action.start >= this.action.dur) && !this.gestures.some(x => x.g !== 'wave'); }

  private duration(g: Gesture) { return g === 'own' ? this.d.char.ownGesture?.duration ?? 0 : DURATION[g]; }

  gesture(g: Gesture, t: number) { if (this.duration(g) > 0) this.gestures.push({ g, start: t }); }

  /** Puts an emotion on the face (and a little in the body) for `dur` s, with a smooth in and out. */
  expression(type: Emotion, t: number, dur = 2) { this.mood = { type, start: t, dur: Math.max(0.6, dur) }; }

  /**
   * `target`: where to turn, as a local angle (rad, positive to its left), or null.
   * `moving`: without reduced motion. `end`: the chat ended and the room goes quiet.
   */
  animate(status: Status, t: number, dt: number, moving: boolean, end: boolean, target: number | null) {
    const c = this.d.char, tt = moving ? t : 0;
    for (const e of Object.keys(this.weights) as Status[]) {
      const goal = e === status ? 1 : 0;
      this.weights[e] = moving ? this.weights[e] + (goal - this.weights[e]) * Math.min(1, dt * 5 * this.hurry) : goal;
    }
    // When a turn starts it picks its way of talking, different from the previous speaker's.
    if (status === 'talk' && !this.talked) {
      let e = Math.floor(this.random() * STYLES);
      if (e === lastStyle) e = (e + 1) % STYLES;
      this.style = lastStyle = e;
      this.fastRotation = t + 0.5; // stops looking at the previous speaker and turns right away to the one talking to it
    }
    this.talked = status === 'talk';
    const p = empty();
    for (const e of Object.keys(this.weights) as Status[]) if (this.weights[e] > 0.001) add(p, pose(e, tt, this.d, this.seed, this.style), this.weights[e]);

    // Its own idle gestures, with timings that do not match between characters.
    if (this.own && moving && !end && t > this.nextGesture) {
      const own: Gesture[] = c.ownGesture ? ['own', 'own'] : [];
      const options: Gesture[] = status === 'idle' ? ['look', 'look', ...own, 'nod'] : status === 'listen' ? ['nod', ...own.slice(1)] : [];
      if (options.length) this.gesture(options[Math.floor(this.random() * options.length)], t);
      this.nextGesture = t + 5 + this.random() * 8;
    }
    this.gestures = this.gestures.filter(x => t - x.start < this.duration(x.g));
    if (moving) for (const x of this.gestures) gesture(x.g, (t - x.start) / this.duration(x.g), p, this.d);
    const ac = this.action, preview = this.applied;
    if (preview !== ac) {
      if (preview && t >= preview.start) this.protruding = { ...preview, cut: t };
      this.enter = t;
    }
    const adapt = FAMILIES[this.family].action;
    const move = (x: { a: Action; start: number; dur: number }, q: Channels) => {
      const before = adapt && q.arm.map(b => ({ ...b }));
      ACTIONS[x.a].move(Math.min(1, (t - x.start) / x.dur), q, t - x.start);
      if (before) adapt(q, before);
    };
    this.enterW = 1;
    if (ac && t - ac.start >= ac.dur) this.action = null;
    else if (ac && moving && t >= ac.start) {
      // The incoming one also fades in (some do not have their own smooth entry).
      this.enterW = soft((t - this.enter) / OUT);
      if (this.enterW >= 1) move(ac, p);
      else { const q = empty(); add(q, p, 1); move(ac, q); add(q, p, -1); add(p, q, this.enterW); }
    }
    this.applied = this.action;
    const exiting = this.protruding;
    this.outW = exiting && moving && t - exiting.cut < OUT ? 1 - soft((t - exiting.cut) / OUT) : 0;
    if (exiting && this.outW > 0) {
      // p + (outgoing − p) · weight
      const q = empty();
      add(q, p, 1); move(exiting, q); add(q, p, -1); add(p, q, this.outW);
    } else this.protruding = null;
    // The emotion: the one requested with `expression` or the face of the reaction in progress.
    this.emotion = null;
    const em = this.mood, u = em ? (t - em.start) / em.dur : 2;
    if (em && u >= 0 && u < 1) {
      const f = envelope(u, 0, Math.min(0.3, 0.25 / em.dur), 1 - Math.min(0.4, 0.45 / em.dur), 1);
      this.emotion = { type: em.type, f };
      if (moving) excite(em.type, f, p, t);
    } else {
      if (em && u >= 1) this.mood = null;
      const r = this.action && FACE_OF[this.action.a];
      if (r && this.action) this.emotion = { type: r[0], f: envelope((t - this.action.start) / this.action.dur, 0, r[1], r[2], 1) };
    }
    if (moving) this.stay(p);
    // The crab turns sideways to walk and faces front again when it stops.
    const flank = this.family === 'crab' && moving ? this.gear * Math.PI / 2 : 0;
    this.sideways += (flank - this.sideways) * (moving ? Math.min(1, dt * 4) : 1);

    // Blinking: every 2 to 5 s, sometimes double.
    if (moving && status !== 'away') {
      const b = this.blink;
      if (t > b.next) { b.start = t; b.next = t + 2 + this.random() * 3 + (this.random() < 0.2 ? -1.75 : 0); }
      const u = (t - b.start) / 0.16;
      if (u >= 0 && u <= 1) p.eyelid = Math.max(p.eyelid, Math.sin(Math.PI * u));
    }

    // Turning toward the speaker: the head does almost everything, the torso follows a little.
    const maxRotation = c.maxRotation * (this.d.temperament === 'shy' ? 0.6 : 1); // the shy one does not turn all the way
    const goal = target === null || end ? 0 : THREE.MathUtils.clamp(target, -maxRotation, maxRotation);
    // When the gaze changes suddenly (someone else talks), it blinks: as we do when turning our head.
    // The head moves fast at first (a third of a second, as when we turn to see someone) and then settles.
    if (Math.abs(goal - this.previousGoal) > 0.35) {
      if (moving && status !== 'away' && t - this.blink.start > 0.4) this.blink.next = t;
      this.fastRotation = t + 0.4;
    }
    this.previousGoal = goal;
    const k = moving ? Math.min(1, dt * 3.2 * this.hurry) : 1;
    if (c.servo) {
      // Stepper motor: the target jumps in 15° steps and the head gets there fast.
      const step = deg(15), jump = Math.round(goal * 0.7 / step) * step;
      this.look.head += (jump - this.look.head) * (moving ? Math.min(1, dt * 10) : 1);
    } else if (!moving) { this.look.head = goal * 0.7; this.look.speed = 0; }
    else {
      // Critically damped spring: the head starts without a jump, moves fast at first and settles without overshooting.
      const w = (t < this.fastRotation ? 13 : 6) * Math.sqrt(this.hurry), m = this.look;
      for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= 1 / 120) {
        const h = Math.min(rest, 1 / 120);
        m.speed += (w * w * (goal * 0.7 - m.head) - 2 * w * m.speed) * h; m.head += m.speed * h;
      }
    }
    // Whoever talks to someone addresses them: the torso turns more, leans toward them and the right hand points where it looks.
    const aims = THREE.MathUtils.clamp(p.aims, 0, 1);
    this.look.torso += (goal * (0.25 + 0.2 * aims) - this.look.torso) * k * 0.6;
    p.headRotation += this.look.head;
    p.turn += this.look.torso;
    p.gaze += THREE.MathUtils.clamp(goal * 0.6, -1, 1);
    if (c.hands !== 'wings') p.aim += THREE.MathUtils.clamp(this.look.head - this.look.torso, -0.7, 0.7) * aims; // wings do not point
    p.tilt += 0.04 * aims * Math.max(0, Math.cos(goal));
    this.apply(p, status, tt, moving ? Math.max(dt, 1e-3) : 0);
  }

  /** Standing: the arms hang (except what the action asks for) and, when walking, legs and arms move out of step. */
  private stay(p: Channels) {
    const s = this.foot, m = this.gear, f = Math.sin(this.step);
    if (s > 0) {
      // The crab's claws do not hang: they stay up when standing too.
      const hang = (x: { a: Action } | null) => (x ? ACTIONS[x.a].hang ?? [1, 1] : [1, 1]);
      const now = hang(this.action).map(x => 1 + (x - 1) * this.enterW), out = hang(this.protruding);
      const c = this.family === 'crab' ? [0, 0] : now.map((x, i) => x + (out[i] - x) * this.outW);
      p.arm.forEach((b, i) => { const k = this.hang[i], w = s * c[i]; b.forward += k.arm * w; b.raise += k.raise * w; b.elbow += k.elbow * w; b.wrist += k.wrist * w; });
    }
    // Its way of walking, and of getting up and sitting down (k: 0 seated and standing, 1 halfway).
    FAMILIES[this.family].walk?.(p, m, this.step, Math.sin(Math.PI * s), this.walks, s);
    if (m <= 0) return;
    if (this.walks === 'steps') {
      p.legs += 0.5 * f * m;
      p.arm[0].forward += 0.35 * f * m; p.arm[1].forward -= 0.35 * f * m;
      p.side += 0.04 * f * m; p.bounce += 0.012 * Math.abs(Math.cos(this.step)) * m;
    } else if (this.walks === 'skip') {
      p.breathe -= 0.05 * Math.max(0, -Math.sin(this.step * 2)) * m; // squashes when it lands
      p.tilt += 0.06 * m;
    } else if (this.walks === 'slide') {
      // Like a slug: it stretches and shrinks as it moves, and rocks a little.
      p.breathe += 0.03 * Math.sin(this.step) * m; p.side += 0.03 * Math.sin(this.step * 0.5) * m; p.tilt += 0.04 * m;
    } else p.tilt += 0.12 * m;
  }

  private apply(p: Channels, status: Status, t: number, dt: number) {
    const j = this.m.together, c = this.d.char;
    if (this.family === 'item') {
      // Rigid: no neck or spine, everything leans from the seat in servo steps.
      p.tilt = servo(p.tilt + p.nod * 0.7); p.nod = servo(p.nod * 0.3);
      p.side = servo(p.side + p.lean * 0.8); p.lean = servo(p.lean * 0.2);
    }
    j.torso?.rotation.set(p.tilt, p.turn, p.side);
    if (j.torso) j.torso.position.y = this.rest.torso + p.bounce + p.rise;
    j.torso?.scale.set(1 + p.squash * 0.5, 1 - p.squash, 1 + p.squash * 0.5);
    for (const { b, y } of this.loose) b.position.y = y + p.rise;
    this.rise = p.rise;
    j.body?.scale.set(1 + p.breathe * 0.6, 1 + p.breathe, 1 + p.breathe * 0.6);
    j.head?.rotation.set(p.nod, p.headRotation, p.lean, 'YXZ');
    if (j.head) j.head.position.y = this.rest.head + p.breathe * 0.25 * this.pl.height;
    j.jaw?.rotation.set(p.mouth * (c.opening ?? 0.4), 0, 0);
    // The arms follow the pose with a fast spring (~55 ms): no jumps when an action starts or is cut.
    const kb = dt > 0 ? 1 - Math.exp(-dt * 18) : 1;
    this.arms.forEach((b, i) => { for (const c of Object.keys(b) as (keyof Side)[]) b[c] += (p.arm[i][c] - b[c]) * kb; });
    p.arm = this.arms;
    // Arms hanging from the head (Clanky's box): they counter-rotate so the hands stay on the knees.
    // When pointing, that hand open to the side barely turns: fully turned it would cross in front of the face.
    const onHead = this.d.joints.armL?.parent === 'head', against = onHead ? p.headRotation * 0.85 : 0;
    ([['armL', 'forearmL', 1, 0], ['armR', 'forearmR', -1, 1]] as const).forEach(([b, a, s, i]) => {
      const l = p.arm[i];
      j[b]?.rotation.set(-l.forward, -against + (i ? p.aim * (onHead ? 0.3 : 1) : 0), s * l.raise, 'YXZ');
      j[a]?.rotation.set(-l.elbow, 0, s * l.wrist, 'YXZ');
    });
    if (p.wave > 0.001) this.wave(p.wave, p.shake);
    this.reachFor(dt);
    // Joints that follow a channel: effects that turn on, lips that pucker, a jaw that slides.
    this.pl.follow.forEach(({ bone, s }, i) => {
      const b = j[bone], k = s.channel === 'mouth' ? p.mouth : s.channel === 'eyelid' ? p.eyelid : s.channel === 'own' ? p.own : this.weights[s.channel];
      const from = s.from ?? [1, 1, 1], a = s.a ?? [1, 1, 1];
      // Fully off it shrinks to almost nothing (at zero, the outline normals break).
      b.scale.set(...from.map((x, n) => Math.max(1e-4, x + (a[n] - x) * k)) as [number, number, number]);
      b.position.copy(this.followBase[i]);
      if (s.moves) b.position.add(T.r.set(...s.moves).multiplyScalar(k));
    });
    // Standing (with steps): the thighs, which are on the root, turn down and each knee goes down with them.
    const from = this.walks === 'steps' ? this.foot * Math.PI / 2 : 0, base = this.legBase * (1 - this.foot);
    j.root?.rotation.set(from, 0, 0);
    ([j.legL, j.legR] as const).forEach((b, i) => {
      if (!b) return;
      const r = this.knees[i];
      b.position.set(r.x, r.y * Math.cos(from) - r.z * Math.sin(from) + p.rise, r.y * Math.sin(from) + r.z * Math.cos(from));
      // Sideways, each leg opens toward its side in turns (left with the positive phase).
      b.rotation.set(base + (i ? -p.legs : p.legs), 0, i ? -Math.max(0, -p.sideLegs) : Math.max(0, p.sideLegs));
    });
    this.chains(p, status, t, dt);
    this.face(p, status, t);
  }

  /**
   * Wave: the right arm goes up and out and the forearm points at the sky, whatever the rest
   * pose. The rest directions come from the bones (elbow and hand); the turn blends with the current pose.
   */
  private wave(e: number, shake: number) {
    const j = this.m.together, b = j.armR, a = j.forearmR, m = j.handR;
    if (!b || !a || !m) return;
    T.dir.set(-0.8, 0.5, 0.3).normalize();
    b.quaternion.slerp(T.q.setFromUnitVectors(T.r.copy(a.position).normalize(), T.dir), e);
    const rotation = shake * 0.45; // the hand's swing around the forward axis
    T.dir.set(-0.15 - Math.sin(rotation), Math.cos(rotation), 0.15).normalize().applyQuaternion(T.qi.copy(b.quaternion).invert());
    a.quaternion.slerp(T.q.setFromUnitVectors(T.r.copy(m.position).normalize(), T.dir), e);
  }

  /**
   * The right hand to `reach.point` with two bones (shoulder and elbow), the elbow down and out, blended with the
   * pose by weight. Like `wave`, it takes the bones' rest directions. The weight rises as the caller
   * asks, but falls smoothly: if the action is cut (it goes back, stands up, another replaces it), the hand does not jump.
   */
  private reachFor(dt: number) {
    const j = this.m.together, b = j.armR, a = j.forearmR, m = j.handR, h = this.reachDone;
    let x = this.reach;
    this.missing = 0;
    // Without another reach, the hand does not cross the face (see `stepAside`): checked with the pose already set.
    if ((!x || x.weight <= 0.001) && this.stepAside && m && b?.parent) { b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, true); x = this.stepAside(m) ?? x; }
    const asks = x ? x.weight : 0;
    // The point follows whoever asks; if another one takes over with the hand still held (the mouth after stepping aside from
    // the face, another action), it slides there until it catches up: copying it jumped.
    if (x) {
      if (x.point !== h.from && h.weight > 0.001 && dt > 0) h.sliding = true;
      h.from = x.point;
      if (h.sliding) { h.point.lerp(x.point, Math.min(1, dt * 12)); h.sliding = h.point.distanceToSquared(x.point) > 1e-6; }
      else h.point.copy(x.point);
    }
    // It falls with a critically damped spring (~0.3 s), from rest: a fall at full speed from the first frame was a jolt.
    if (asks >= h.weight || dt <= 0) { h.weight = asks; h.speed = 0; } // dt 0: reduced motion
    else for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= 1 / 120) {
      const k = 14, st = Math.min(rest, 1 / 120);
      h.speed += ((asks - h.weight) * k * k - 2 * k * h.speed) * st; h.weight = Math.max(asks, h.weight + h.speed * st);
    }
    if (h.weight <= 0.001) h.signed = false;
    if (!b || !a || !m || !b.parent || (!x && h.weight <= 0.001)) return;
    b.parent.updateWorldMatrix(true, false);
    const goal = b.parent.worldToLocal(T.r.copy(h.point)), l1 = a.position.length(), l2 = m.position.length();
    const D = T.dir.subVectors(goal, b.position), d = D.length();
    if (x && x === this.reach) this.missing = (d - (l1 + l2) * 0.96) * b.parent.getWorldScale(T.s).x;
    if (h.weight <= 0.001 || d < 1e-5) return;
    D.divideScalar(d);
    const dd = THREE.MathUtils.clamp(d, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.999);
    const cos = THREE.MathUtils.clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1);
    const pole = T.p.set(-0.45, -1, -0.2); // the elbow, down and out (its right is −x)
    pole.addScaledVector(D, -pole.dot(D)).normalize();
    const arm = T.u.copy(D).multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
    const forearm = T.f.copy(b.position).addScaledVector(arm, l1).sub(goal).negate().normalize();
    const qa = keepSign(T.q.setFromUnitVectors(T.e1.copy(a.position).normalize(), arm), h.signed ? h.signs[0] : null, b.quaternion);
    h.signs[0].copy(qa);
    slerpFixed(b.quaternion, qa, h.weight);
    forearm.applyQuaternion(T.qi.copy(b.quaternion).invert());
    const qf = keepSign(T.q.setFromUnitVectors(T.e1.copy(m.position).normalize(), forearm), h.signed ? h.signs[1] : null, a.quaternion);
    h.signs[1].copy(qf);
    h.signed = true;
    slerpFixed(a.quaternion, qf, h.weight);
  }

  /** Secondary motion: each bone in the chain bends a little more than the previous one. */
  private chains(p: Channels, status: Status, t: number, dt: number) {
    const talk = status === 'talk' ? 1.6 : status === 'away' ? 0.4 : 1, clock = this.chainClock;
    clock.pace += (talk - clock.pace) * Math.min(1, dt * 3);
    clock.t += dt * clock.pace;
    const ct = clock.t;
    const push = dt > 0 ? { x: (p.nod + p.tilt - this.previous.nod) / dt, z: (p.lean + p.headRotation + p.turn - this.previous.lean) / dt } : { x: 0, z: 0 };
    this.previous = { nod: p.nod + p.tilt, lean: p.lean + p.headRotation + p.turn };
    this.pl.chains.forEach((c, i) => {
      const { amplitude: A, rhythm: w, type } = c.moves, n = c.bones.length, phase = (this.seed % 13) * 0.5 + (c.side < 0 && type !== 'flap' ? 1.7 : 0);
      const r = this.springs[i];
      if (type === 'hang' && dt > 0) {
        // Damped spring: the tip lags when the head moves and comes back bouncing.
        // 1/60 s substeps: with a long step (a stuck frame, the bench with `&t=`) the spring explodes.
        for (let rest = Math.min(dt, 0.25); rest > 1e-6; rest -= 1 / 60) {
          const h = Math.min(rest, 1 / 60);
          r.vx += (-90 * r.x - 9 * r.vx - push.x * 2.5) * h; r.x = THREE.MathUtils.clamp(r.x + r.vx * h, -1, 1);
          r.vz += (-90 * r.z - 9 * r.vz - push.z * 2.5 * c.side) * h; r.z = THREE.MathUtils.clamp(r.z + r.vz * h, -1, 1);
        }
      }
      c.bones.forEach((name, k) => {
        const f = (k + 1) / n;
        let a1 = 0, a2 = 0;
        if (type === 'wave') {
          a1 = A * f * Math.sin(w * ct - k * 0.9 + phase);
          a2 = A * 0.7 * f * Math.sin(w * 0.8 * ct - k * 0.9 + phase + 2);
        } else if (type === 'flap') {
          // Flying (`flutter`) blends with a wide, fast flap: two oscillators, without phase jumps.
          const v = THREE.MathUtils.clamp(p.flutter, 0, 1), flight = Math.max(A * 2, 0.5) * Math.sin(Math.max(w * 2, 17) * t - k * 0.7 + phase);
          a1 = (k ? 0.45 : 1) * (A * (1 - v) * Math.sin(w * ct - k * 0.7 + phase) + v * flight);
        } else {
          a1 = r.x * f + A * 0.3 * Math.sin(w * t + phase + k);
          a2 = r.z * f + A * 0.2 * Math.sin(w * 0.7 * t + phase);
        }
        this.m.together[name]?.quaternion.setFromAxisAngle(c.a1, a1).multiply(T.e.setFromAxisAngle(c.a2, a2));
      });
    });
  }

  private face(p: Channels, status: Status, t: number) {
    const face = this.m.face, def = this.d.face;
    if (!face || !def) return;
    const q = (x: number) => Math.round(x * 4) / 4;
    const em = this.emotion && this.emotion.f > 0.05 ? this.emotion : null;
    const small = PIXEL.value > 0 && this.pl.face!.width / PIXEL.value < SMALL_FACE;
    const e: Expression = { mouth: q(p.mouth), eyelid: q(p.eyelid), brow: q(p.brow), gaze: q(p.gaze), own: Math.round(p.own * 16) / 16, status, t: status === 'away' ? Math.floor(t * 1.5) : 0, emotion: em?.type ?? null, strength: em ? q(em.f) : 0, small };
    // Minimum stroke: STROKE_MIN pixels of the final image, in canvas pixels (whole: it does not repaint at every zoom step).
    const min = PIXEL.value > 0 ? Math.round(STROKE_MIN * face.g.canvas.width * PIXEL.value / this.pl.face!.width) : 0;
    const key = `${e.mouth}|${e.eyelid}|${e.brow}|${e.gaze}|${e.own}|${e.status}|${e.t}|${min}|${e.emotion}|${e.strength}|${small}`;
    if (key === face.key) return;
    face.key = key;
    face.min = min;
    const { width: w, height: h } = face.g.canvas;
    face.g.clearRect(0, 0, w, h);
    if (def.paint) def.paint(face.g, w, h, e);
    else if (def.style) paintFace(def.style, face.g, w, h, e);
    face.texture.needsUpdate = true;
  }
}

