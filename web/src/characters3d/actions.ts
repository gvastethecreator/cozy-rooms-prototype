// Idle and standing actions of the 3D characters, and the hand-held items that appear with them.
// Each action adds to the animator's channels, like the gestures: `u` goes from 0 to 1 over its duration and `secs` are the
// seconds since it started (for cycles that do not depend on how long it lasts). Arm 1 is the right one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StandingAction } from '../rooms';
import type { Channels } from './animation';

export type Item = 'tumbler' | 'cup' | 'phone' | 'book' | 'laptop' | 'ball' | 'wateringCan'
  | 'cookie' | 'notebook' | 'cube' | 'handheld' | 'remote' | 'guitar' | 'club' | 'cue' | 'palette' | 'plush' | 'pot' | 'scoreboard';
/** Reactions at the end of someone else's turn: not drawn at random, `Routines` asks for them. */
export type Reaction = 'clap' | 'laugh' | 'surprise';
export type Seated = 'stretch' | 'yawn' | 'scratch' | 'tap' | 'phone' | 'contemplate' | 'doze' | 'drink' | 'read' | 'type' | 'play'
  | 'eat' | 'write' | 'cube' | 'handheld' | Reaction;
/**
 * In meetings: `reply` is `chat` off-beat (one talks while the other listens); `chat3`, the
 * chat for three (each with its own lead); `show` and `lookAtSomething`, one shows the phone to the other; `serve`
 * and `receive`, one hands the glass to the other; at the end of a game, one celebrates and the other laments. In `lend`,
 * one gives something to the other (`take`), who leafs through it (a book), inspects it (a plant) or hugs it (a plush toy); at the
 * whiteboard, one explains and the other listens; in a game with an audience, the third one cheers.
 */
export type Meeting = 'reply' | 'collide' | 'celebrate' | 'lament' | 'chat3' | 'show' | 'lookAtSomething' | 'serve' | 'receive'
  | 'take' | 'browse' | 'inspect' | 'hug' | 'attend' | 'cheer';
export type Action = Seated | StandingAction | Meeting;

const soft = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const env = (u: number, a: number, b: number, c: number, d: number) => soft((u - a) / (b - a)) * (1 - soft((u - c) / (d - c)));

type Def = {
  dur: number;
  /** Weight when picking it while seated (0: standing only). */
  weight: number;
  /** Also while listening: small actions that do not take its attention away from the speaker. */
  subtle?: boolean;
  /** Item in the right hand (or on the lap, the laptop); `drink` is the room's. */
  item?: Item | 'drink';
  /** How much the arms hang [left, right] while standing: 0 keeps the seated pose, with the hands in front. */
  hang?: [number, number];
  /** Between which progress values (`u`) the item shows: it appears when the hand rises and goes before it comes down. */
  sees?: [number, number];
  /**
   * The right hand goes to meet the other's (`Character3D.partners`): `weight` from 0 to 1, `height` above the mean height of
   * both shoulders and `hollow`, how far before the middle it stops (the width of the glass; negative, it passes the middle). Standing,
   * it steps toward the other whatever the arm is missing, while `near` > 0.
   */
  reach?: { weight: (u: number, secs: number) => number; near: (u: number, secs: number) => number; height: number; hollow: number };
  /**
   * The right hand brings the item to the mouth (`Character3D.aMouth`): [weight from 0 to 1, how much it touches the mouth (0: it
   * holds it low; 1: the sip or the bite)].
   */
  mouth?: (u: number, secs: number) => [number, number];
  /** The big moments, in seconds from the start (`dur`: how long it lasts this time). For the camera. */
  peaks?: (dur: number) => number[];
  move: (u: number, p: Channels, secs: number) => void;
};

/** Brings the glass to the mouth and takes a sip every 2.6 s (only one seated; several standing, at the bar). */
const sip = (secs: number) => env((secs % 2.6) / 2.6, 0.3, 0.42, 0.62, 0.74);
/** Big moments that repeat: every `period` s, the first at `on` s. */
const each = (period: number, on: number) => (d: number) => Array.from({ length: Math.max(0, Math.ceil((d - on) / period)) }, (_, k) => on + k * period);
/** A golf stroke every 3.6 s: from -1 (club back) to 1 (after the stroke). */
const hit = (secs: number) => { const v = (secs % 3.6) / 3.6; return -env(v, 0.05, 0.3, 0.38, 0.4) + env(v, 0.38, 0.44, 0.7, 0.95); };
/**
 * Pool: one shot every 5.6 s, at 1.4 s into the cycle; the other half it waits standing (so the second one, which starts half a cycle
 * ahead, starts standing and shoots when the other has finished). `downPool`: how far it is bent down (the cue uses it too).
 */
export const POOL = { period: 5.6, shot: 1.4 };
const downPool = (secs: number) => env((secs % POOL.period) / POOL.period, 0.03, 0.15, 0.36, 0.48);
/**
 * Ping pong: its own hit every 1.7 s, at 3/4 of the cycle; the other, half a cycle ahead, returns off-beat
 * (and serves first). The table uses it so the ball moves with the hits.
 */
export const PINGPONG = { period: 1.7, hit: 1.275 };
/** Each phrase of a standing or sofa chat lasts one segment. */
export const SEGMENT = 2.8;
const CHATS: Partial<Record<Action, [number, number]>> = { chat: [2, 0], reply: [2, 1], chat3: [3, 0] };
/** In a chat, whether it is its turn to talk `secs` seconds after the start; null if the action is not a chat. */
export function talkInChat(a: Action, secs: number) {
  const c = CHATS[a];
  return c ? Math.floor(secs / SEGMENT + c[1]) % c[0] === 0 : null;
}
/**
 * Chat: one talks every `n` segments (`phase` 1, off-beat). For three, each one comes in with its lead (0, 2.8
 * and 5.6 s) and they talk in turns. The speaker addresses the other (`aims`): opens a hand, points at them or leans toward
 * them, one gesture per phrase. The listener says «uh-huh» halfway through the phrase and nods when the other finishes; the next
 * one takes a breath before talking.
 */
const chat = (p: Channels, e: number, secs: number, phase: number, n = 2) => {
  const x = secs / SEGMENT + phase, k = Math.floor(x), u = x - k, mine = k % n === 0, nextUp = (k + 1) % n === 0;
  const talk = mine ? env(u, 0, 0.1, 0.88, 1) * e : 0, listen = mine ? 0 : e;
  p.mouth = Math.max(p.mouth, talk * Math.max(0, Math.sin(secs * 13.1) * 0.6 + Math.sin(secs * 7.3 + 1.3) * 0.5));
  p.aims = Math.max(p.aims, talk);
  const b = p.arm[1], g = (k + Math.round(phase * 2)) % 3;
  if (g === 0) { b.forward += (0.9 + 0.2 * Math.sin(secs * 2.3)) * talk; b.elbow += (0.85 + 0.2 * Math.sin(secs * 3.1)) * talk; b.raise += 0.3 * talk; b.wrist += 0.45 * talk; }
  else if (g === 1) { b.forward += (1.25 + 0.1 * Math.sin(secs * 1.7)) * talk; b.elbow += (0.35 + 0.25 * Math.max(0, Math.sin(secs * 6))) * talk; b.raise += 0.15 * talk; }
  else {
    p.tilt += 0.12 * talk;
    p.arm.forEach((c, i) => { c.forward += 0.7 * talk; c.elbow += 0.9 * talk; c.wrist += 0.3 * Math.sin(secs * 2 + i * 2) * talk; });
  }
  p.brow += 0.35 * talk + 0.25 * Math.max(0, Math.sin(secs * 4.4)) * talk; p.lean += 0.08 * Math.sin(secs * 0.9) * e;
  // Listen: «uh-huh» halfway through the phrase and a clear nod when the other finishes; if it goes next, it takes a breath.
  const aha = env(u, 0.45, 0.52, 0.6, 0.7), end = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.84) / 0.16)));
  p.nod += (0.08 * aha + 0.17 * end) * listen; p.brow += (0.3 * aha + 0.2 * end) * listen;
  if (nextUp) { const air = env(u, 0.8, 0.92, 1, 1.01) * listen; p.mouth = Math.max(p.mouth, 0.18 * air); p.tilt += 0.04 * air; p.brow += 0.2 * air; }
};const read = (p: Channels, e: number, secs: number) => {
  for (const b of p.arm) { b.forward += 0.5 * e; b.elbow += 0.55 * e; b.raise -= 0.2 * e; }
  p.nod += 0.26 * e; p.gaze += 0.5 * Math.sin(secs * 1.7) * e;
};

export const ACTIONS: Record<Action, Def> = {
  stretch: { dur: 2.8, weight: 2, move: (u, p) => {
    const e = env(u, 0, 0.3, 0.7, 1);
    for (const b of p.arm) { b.forward += 2.5 * e; b.raise += 0.35 * e; }
    p.tilt -= 0.16 * e; p.nod -= 0.28 * e; p.eyelid = Math.max(p.eyelid, 0.8 * e); p.mouth = Math.max(p.mouth, 0.35 * e); p.breathe += 0.03 * e;
  } },
  yawn: { dur: 2.4, weight: 2, move: (u, p) => {
    const e = env(u, 0, 0.2, 0.75, 1), b = env(u, 0.1, 0.3, 0.65, 0.85);
    p.mouth = Math.max(p.mouth, b); p.eyelid = Math.max(p.eyelid, 0.85 * b); p.brow += 0.3 * b; p.nod -= 0.3 * e;
    p.arm[1].forward += 1.25 * e; p.arm[1].elbow += 1.3 * e;
  } },
  scratch: { dur: 2.2, weight: 2, subtle: true, move: (u, p, s) => {
    const e = env(u, 0, 0.25, 0.75, 1), b = p.arm[1];
    b.forward += 1.9 * e; b.raise += 0.5 * e; b.elbow += 1.1 * e; b.wrist += 0.4 * Math.sin(s * 18) * e;
    p.lean += 0.18 * e; p.eyelid = Math.max(p.eyelid, 0.4 * e); p.brow -= 0.2 * e;
  } },
  tap: { dur: 3.4, weight: 2, subtle: true, move: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.arm[1].wrist += 0.35 * Math.max(0, Math.sin(s * 16)) * e; p.arm[1].forward += 0.15 * e;
    p.headRotation += 0.3 * e; p.brow -= 0.25 * e; p.eyelid = Math.max(p.eyelid, 0.35 * e);
    p.legs += 0.12 * Math.sin(s * 9) * e;
  } },
  phone: { dur: 6, weight: 3, item: 'phone', move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), b = p.arm[1];
    b.forward += 0.55 * e; b.elbow += 0.7 * e; b.wrist += 0.06 * Math.sin(s * 20) * e;
    p.nod += 0.32 * e; p.eyelid = Math.max(p.eyelid, 0.3 * e);
  } },
  // Looks at a point of interest in the room (the window, the jukebox): `Character3D` sets the turn.
  contemplate: { dur: 5, weight: 2, subtle: true, move: (u, p) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.nod -= 0.06 * e; p.lean += 0.06 * e; p.eyelid = Math.max(p.eyelid, 0.2 * e);
  } },
  // Nods off: the head drops slowly, wakes up with a start and drops again.
  doze: { dur: 7, weight: 1, move: (u, p) => {
    const e = env(u, 0, 0.12, 0.9, 1), fall = u < 0.6 ? soft(u / 0.6) : 0.25 + 0.75 * soft((u - 0.68) / 0.3);
    p.eyelid = Math.max(p.eyelid, e * (u > 0.6 && u < 0.68 ? 0.3 : 1)); p.nod += 0.38 * fall * e; p.brow -= 0.2 * e; p.breathe *= 1 + e;
  } },
  drink: { dur: 3.4, weight: 3, subtle: true, item: 'drink', hang: [1, 0], mouth: (u, s) => [env(u, 0, 0.18, 0.82, 1), sip(s)], move: (u, p, s) => {
    const e = env(u, 0, 0.18, 0.82, 1), b = p.arm[1], k = sip(s) * e;
    b.forward += 0.75 * e; b.elbow += 1.0 * e;
    p.nod -= 0.22 * k; p.eyelid = Math.max(p.eyelid, 0.6 * k);
  } },
  read: { dur: 7, weight: 2, item: 'book', hang: [0, 0], move: (u, p, s) => {
    read(p, env(u, 0, 0.1, 0.9, 1), s);
    p.arm[0].wrist += 0.6 * env(u, 0.45, 0.5, 0.55, 0.6); // turns the page
  } },
  type: { dur: 6, weight: 2, item: 'laptop', move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.arm.forEach((b, i) => { b.forward += 0.25 * e; b.wrist += 0.2 * Math.sin(s * 24 + i * 1.3) * e; });
    p.nod += 0.3 * e;
  } },
  play: { dur: 4.5, weight: 2, item: 'ball', move: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.arm[1].forward += 0.7 * e; p.arm[1].elbow += 0.6 * e;
    p.nod -= 0.14 * Math.sin(Math.PI * ((s * 1.5) % 1)) * e;
  } },
  // Bites a cookie every 1.8 s and chews.
  eat: { dur: 4.4, weight: 2, item: 'cookie', mouth: (u, s) => [env(u, 0, 0.12, 0.88, 1), env((s % 1.8) / 1.8, 0.1, 0.3, 0.45, 0.6)], move: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1), b = p.arm[1], k = env((s % 1.8) / 1.8, 0.1, 0.3, 0.45, 0.6) * e;
    b.forward += (0.6 + 0.35 * k) * e; b.elbow += (0.9 + 0.5 * k) * e;
    p.mouth = Math.max(p.mouth, k * 0.7 + 0.3 * Math.max(0, Math.sin(s * 11)) * e * (1 - k)); p.nod -= 0.08 * k;
  } },
  // Notebook in the left hand, the right one writes; now and then it looks up to think.
  write: { dur: 6, weight: 2, item: 'notebook', move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), think = env((s % 3.4) / 3.4, 0.7, 0.78, 0.92, 1);
    p.arm[0].forward += 0.55 * e; p.arm[0].elbow += 0.7 * e;
    p.arm[1].forward += 0.5 * e; p.arm[1].elbow += 0.75 * e; p.arm[1].wrist += 0.18 * Math.sin(s * 22) * e * (1 - think);
    p.nod += (0.3 - 0.45 * think) * e; p.lean += 0.12 * think * e; p.brow += 0.3 * think * e;
  } },
  // Color cube: turns the faces with both hands and at the end lifts it, solved.
  cube: { dur: 5.5, weight: 2, item: 'cube', move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.92, 1), ready = env(u, 0.78, 0.84, 0.94, 1);
    p.arm.forEach((b, i) => { b.forward += (0.55 + 0.9 * ready) * e; b.elbow += 0.7 * e; b.wrist += 0.35 * Math.sin(s * 9 + i * Math.PI) * e * (1 - ready); });
    p.nod += (0.3 - 0.45 * ready) * e; p.brow += 0.6 * ready; p.mouth = Math.max(p.mouth, 0.5 * ready);
  } },
  // Handheld console: thumbs at full speed and the body following the game's curves.
  handheld: { dur: 6, weight: 2, item: 'handheld', move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.arm.forEach((b, i) => { b.forward += 0.55 * e; b.elbow += 0.75 * e; b.wrist += 0.12 * Math.sin(s * 26 + i * 2) * e; });
    p.nod += 0.32 * e; p.side += 0.07 * Math.sin(s * 1.6) * e; p.turn += 0.05 * Math.sin(s * 1.6) * e; p.brow -= 0.25 * e;
  } },

  // Reactions at the end of someone else's turn.
  clap: { dur: 2.2, weight: 0, hang: [0, 0], peaks: d => [0.3 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.8, 1), hit = Math.abs(Math.sin(s * 11)) * e;
    p.arm.forEach(b => { b.forward += 0.95 * e; b.elbow += (0.9 + 0.35 * hit) * e; b.raise -= 0.25 * hit; });
    p.mouth = Math.max(p.mouth, 0.45 * e); p.eyelid = Math.max(p.eyelid, 0.35 * e); p.brow += 0.3 * e; p.bounce += 0.008 * hit;
  } },
  laugh: { dur: 2.4, weight: 0, peaks: d => [0.25 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.75, 1), ja = Math.abs(Math.sin(s * 9));
    p.nod -= 0.22 * e; p.tilt -= 0.06 * e; p.breathe += 0.03 * ja * e; p.bounce += 0.012 * ja * e;
    p.mouth = Math.max(p.mouth, (0.45 + 0.5 * ja) * e); p.eyelid = Math.max(p.eyelid, 0.75 * e); p.brow += 0.35 * e;
    p.arm[1].forward += 0.5 * e; p.arm[1].elbow += 1.0 * e; // a hand on the belly
  } },
  surprise: { dur: 1.9, weight: 0, peaks: d => [0.1 * d], move: (u, p) => {
    const e = env(u, 0, 0.08, 0.7, 1);
    p.tilt -= 0.14 * e; p.nod -= 0.12 * e; p.brow += 0.9 * e; p.mouth = Math.max(p.mouth, 0.75 * e); p.eyelid *= 1 - e;
    p.arm.forEach(b => { b.forward += 0.5 * e; b.elbow += 0.6 * e; b.raise += 0.25 * e; });
  } },

  // Standing, next to a point of interest. They last as long as the caller says.
  look: { dur: 5, weight: 0, move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.nod -= 0.08 * e; p.lean += 0.08 * Math.sin(s * 0.6) * e;
    for (const b of p.arm) b.forward -= 0.25 * e;
  } },
  hands: { dur: 5, weight: 0, hang: [0, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.arm.forEach((b, i) => { b.forward += 0.35 * e; b.wrist += 0.25 * Math.sin(s * 9 + i * 2) * e; b.elbow += 0.15 * Math.max(0, Math.sin(s * 4.5 + i * 3)) * e; });
    p.nod += 0.1 * e; p.bounce += 0.006 * Math.abs(Math.sin(s * 4.5)) * e;
  } },
  // Gramophone: the hands as in `hands` (winds it, sets the arm); every time the needle drops on the record, a
  // big moment, and it plays there (`sound.ts`).
  gramophone: { dur: 5, weight: 0, hang: [0, 0], peaks: each(2.4, 0.7), move: (u, p, s) => ACTIONS.hands.move(u, p, s) },
  reachFor: { dur: 6, weight: 0, item: 'book', hang: [1, 0], sees: [0.4, 0.92], move: (u, p, s) => {
    const r = env(u, 0, 0.12, 0.32, 0.42); // reaches up to the shelf
    p.arm[1].forward += 2.6 * r; p.nod -= 0.3 * r; p.bounce += 0.03 * r;
    read(p, env(u, 0.38, 0.48, 0.92, 1), s); // and leafs through what it found
  } },
  water: { dur: 5, weight: 0, item: 'wateringCan', move: (u, p) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.arm[1].forward += 0.9 * e; p.arm[1].elbow -= 0.15 * e; // from the hanging arm, forward
    p.nod += 0.25 * e; p.tilt += 0.06 * e;
  } },
  smell: { dur: 5, weight: 0, move: (u, p, s) => {
    const e = env(u, 0, 0.2, 0.8, 1);
    p.tilt += 0.35 * e; p.nod += 0.25 * e; p.eyelid = Math.max(p.eyelid, 0.9 * e); p.brow += 0.4 * e; p.breathe += 0.04 * Math.sin(s * 2.4) * e;
  } },
  warm: { dur: 5, weight: 0, hang: [0, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.arm.forEach((b, i) => { b.forward += 0.6 * e; b.wrist += 0.3 * Math.sin(s * 5 + i * Math.PI) * e; });
    p.eyelid = Math.max(p.eyelid, 0.45 * e);
  } },
  // Throws a dart every 2.2 s: aims with the arm back and up, leans forward on release (at 0.88 s)
  // and reacts to where it landed: a good one (brows and a little hop) or a bad one (tilts its head).
  darts: { dur: 5, weight: 0, hang: [1, 0], peaks: each(2.2, 0.88), move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 2.2) / 2.2, b = p.arm[1], loose = env(v, 0.36, 0.42, 0.5, 0.62);
    const fall = env(v, 0.55, 0.62, 0.8, 0.92) * e, good = Math.sin(Math.floor(s / 2.2) * 2.3 + 0.5) > 0;
    b.forward += (0.7 + 1.3 * env(v, 0.05, 0.3, 0.4, 0.52)) * e; b.elbow += 1.3 * env(v, 0.05, 0.3, 0.36, 0.46) * e;
    p.nod -= 0.06 * e; p.tilt += (0.1 * loose - 0.04 * env(v, 0.1, 0.3, 0.36, 0.4)) * e; p.brow -= 0.25 * env(v, 0.1, 0.25, 0.36, 0.42) * e;
    if (good) { p.brow += 0.5 * fall; p.mouth = Math.max(p.mouth, 0.35 * fall); p.bounce += 0.015 * fall; }
    else { p.lean += 0.12 * fall; p.brow -= 0.2 * fall; }
  } },
  // Pinball: both hands on the side buttons, short hits and the odd hip bump to the machine.
  pinball: { dur: 5, weight: 0, hang: [0, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), shove = env((s % 3.1) / 3.1, 0.6, 0.65, 0.7, 0.8);
    p.arm.forEach((b, i) => { b.forward += 0.4 * e; b.elbow += 0.3 * e; b.wrist += 0.4 * Math.max(0, Math.sin(s * 13 + i * 2.3)) * e; });
    p.tilt += (0.16 + 0.1 * shove) * e; p.nod += 0.22 * e; p.side += 0.08 * shove; p.brow -= 0.3 * e;
    p.bounce += 0.01 * Math.abs(Math.sin(s * 6.5)) * e;
  } },
  // Joystick with both hands, the body leans with the game and the head up, toward the TV.
  remote: { dur: 5, weight: 0, item: 'remote', hang: [0, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), curve = Math.sin(s * 1.3) * e;
    p.arm.forEach((b, i) => { b.forward += 0.55 * e; b.elbow += 0.8 * e; b.wrist += 0.12 * Math.sin(s * 24 + i * 1.7) * e; });
    p.side += 0.1 * curve; p.turn += 0.08 * curve; p.tilt += 0.08 * e; p.nod -= 0.05 * e; p.brow -= 0.2 * e;
    p.mouth = Math.max(p.mouth, 0.3 * Math.max(0, Math.sin(s * 0.9 - 1)) * e);
  } },
  // Guitar: the left hand on the neck, the right strums; nods to the rhythm and sings now and then.
  guitar: { dur: 5, weight: 0, item: 'guitar', hang: [0, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), hit = Math.sin(s * 9);
    p.arm[0].forward += 0.75 * e; p.arm[0].raise += 0.3 * e; p.arm[0].elbow += 0.9 * e;
    p.arm[1].forward += 0.35 * e; p.arm[1].elbow += (0.6 + 0.35 * hit) * e;
    p.nod += 0.1 * Math.sin(s * 4.5) * e; p.lean += 0.08 * Math.sin(s * 2.25) * e; p.legs += 0.15 * Math.max(0, Math.sin(s * 4.5)) * e;
    p.mouth = Math.max(p.mouth, 0.55 * Math.max(0, Math.sin(s * 7)) * env((s % 4) / 4, 0.4, 0.5, 0.85, 0.95) * e); p.eyelid = Math.max(p.eyelid, 0.4 * e);
  } },
  // Crouches and strokes the cat, slowly.
  pet: { dur: 5, weight: 0, hang: [1, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.tilt += 0.42 * e; p.nod += 0.3 * e; p.bounce -= 0.04 * e;
    p.arm[1].forward += (1.0 + 0.25 * Math.sin(s * 3)) * e; p.arm[1].elbow += (0.2 + 0.2 * Math.sin(s * 3 + 1)) * e;
    p.eyelid = Math.max(p.eyelid, 0.5 * e); p.mouth = Math.max(p.mouth, 0.2 * e);
  } },
  // Golf: looks at the ball, takes the club back and hits every 3.6 s; then follows the ball with its head.
  golf: { dur: 5, weight: 0, item: 'club', hang: [0.6, 0.6], peaks: each(3.6, 1.44), move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), v = hit(s);
    p.arm.forEach(b => { b.forward += 0.35 * e; b.elbow += 0.15 * e; });
    p.turn += v * 0.3 * e; p.tilt += 0.22 * e; p.nod += 0.32 * e;
    p.headRotation += 0.5 * env((s % 3.6) / 3.6, 0.45, 0.55, 0.85, 0.95) * e;
  } },
  // Chess: thinks with its hand on its chin and now and then leans in to move a piece.
  chess: { dur: 5, weight: 0, hang: [1, 0], peaks: each(4.6, 3.13), move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), moves = env((s % 4.6) / 4.6, 0.55, 0.68, 0.8, 0.92), think = e * (1 - moves);
    p.arm[1].forward += (1.3 * think + 0.9 * moves) * e; p.arm[1].elbow += (1.7 * think + 0.2 * moves) * e;
    p.tilt += (0.12 + 0.22 * moves) * e; p.nod += (0.32 + 0.1 * moves) * e; p.brow -= 0.3 * think;
  } },
  // Air hockey: the hand on the mallet, side to side at full speed.
  hockey: { dur: 5, weight: 0, hang: [1, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), va = Math.sin(s * 4.2) + 0.4 * Math.sin(s * 9.1);
    p.arm[1].forward += 0.65 * e; p.arm[1].elbow += 0.4 * e;
    p.turn += 0.22 * va * e; p.side += 0.06 * va * e; p.tilt += 0.22 * e; p.nod += 0.25 * e; p.brow -= 0.3 * e;
  } },
  // Dance machine: alternating steps, a bounce and arms swinging back and forth.
  dance: { dur: 5, weight: 0, hang: [0.5, 0.5], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), f = Math.sin(s * 5.6);
    p.legs += 0.55 * f * e; p.bounce += 0.035 * Math.abs(f) * e; p.side += 0.07 * f * e;
    p.arm[0].forward += (0.4 + 0.7 * f) * e; p.arm[1].forward += (0.4 - 0.7 * f) * e;
    p.nod += 0.08 * Math.sin(s * 11.2) * e; p.mouth = Math.max(p.mouth, 0.35 * e);
  } },
  // Bocce: takes the arm back and rolls the ball underhand, crouching, every 3.2 s.
  bocce: { dur: 5, weight: 0, hang: [1, 1], peaks: each(3.2, 1.54), move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.2) / 3.2, behind = env(v, 0.05, 0.3, 0.34, 0.42), strip = env(v, 0.38, 0.48, 0.6, 0.85);
    p.arm[1].forward += (1.3 * strip - 0.7 * behind) * e; p.arm[1].elbow += 0.2 * e;
    p.tilt += (0.12 + 0.18 * (behind + strip)) * e; p.bounce -= 0.03 * (behind + strip) * e; p.nod -= 0.1 * strip;
  } },
  // Toast: takes a step, raises the glass toward the other, the glasses touch (at 1.15 s) and it drinks.
  toast: {
    dur: 5, weight: 0, item: 'drink', hang: [1, 0],
    reach: { weight: (_u, s) => env(s / 2.4, 0.12, 0.4, 0.58, 0.78), near: (_u, s) => env(s / 2.4, 0, 0.3, 0.7, 0.95), height: 0.08, hollow: 0.075 },
    peaks: () => [1.25],
    mouth: (u, s) => [env(u, 0, 0.08, 0.92, 1) * env(s / 2.4, 0.78, 0.95, 9, 10), s > 2.2 ? sip(s) : 0],
    move: (u, p, s) => {
      const e = env(u, 0, 0.08, 0.92, 1), up = env(s / 2.4, 0.1, 0.35, 0.6, 0.8), b = p.arm[1], k = s > 2.2 ? sip(s) * e : 0;
      const bow = env(s, 1.1, 1.15, 1.2, 1.35);
      b.forward += (0.75 + 0.9 * up) * e; b.elbow += (1.0 - 0.7 * up) * e;
      p.nod -= 0.22 * k; p.eyelid = Math.max(p.eyelid, 0.6 * k + 0.3 * up * (1 - bow)); p.mouth = Math.max(p.mouth, 0.4 * up + 0.3 * bow); p.brow += 0.4 * up + 0.3 * bow;
      p.bounce += 0.012 * bow; p.aims = Math.max(p.aims, up * 0.6);
    },
  },
  chat: { dur: 5, weight: 0, hang: [1, 0.6], move: (u, p, s) => chat(p, env(u, 0, 0.06, 0.94, 1), s, 0) },

  // Meetings for two (`Routines` asks for them on top of the point's action).
  reply: { dur: 5, weight: 0, hang: [1, 0.6], move: (u, p, s) => chat(p, env(u, 0, 0.06, 0.94, 1), s, 1) },
  // High five: a step, the right arm goes up, the hands meet up in the middle and a little hop.
  collide: {
    dur: 1.5, weight: 0, hang: [1, 0],
    reach: { weight: u => env(u, 0.1, 0.38, 0.55, 0.85), near: u => env(u, 0, 0.3, 0.65, 1), height: 0.18, hollow: 0.015 },
    peaks: d => [0.46 * d],
    move: (u, p) => {
      const e = env(u, 0.05, 0.38, 0.62, 0.95), hit = env(u, 0.4, 0.46, 0.5, 0.6);
      p.arm[1].forward += 2.1 * e; p.arm[1].raise -= 0.2 * e; p.arm[1].wrist -= 0.5 * hit;
      p.tilt += 0.1 * e; p.bounce += 0.03 * hit; p.mouth = Math.max(p.mouth, 0.5 * e); p.brow += 0.5 * e;
    },
  },
  // Won: both fists up in turns, little hops and the head back; at the end it looks at the other (see `Character3D`).
  celebrate: { dur: 2, weight: 0, hang: [0, 0], peaks: d => [0.3 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.8, 1), jump = Math.abs(Math.sin(s * 7));
    p.arm.forEach((b, i) => { const fist = Math.max(0, Math.sin(s * 7 + i * Math.PI)); b.forward += (2.3 + 0.35 * fist) * e; b.raise += 0.3 * e; b.elbow += 0.5 * (1 - fist) * e; });
    p.bounce += 0.05 * jump * e; p.nod -= 0.2 * e; p.tilt -= 0.06 * e; p.mouth = Math.max(p.mouth, 0.75 * e); p.eyelid = Math.max(p.eyelid, 0.5 * e);
  } },
  // Lost: hands to the head, the head shaking and then the shoulders and the gaze dropping.
  lament: { dur: 2.4, weight: 0, hang: [0, 0], peaks: d => [0.25 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.75, 1), fall = env(u, 0.45, 0.65, 0.85, 1);
    p.arm.forEach(b => { b.forward += 2.1 * e * (1 - fall * 0.6); b.raise += 0.45 * e; b.elbow += 1.7 * e; });
    p.headRotation += 0.28 * Math.sin(s * 8) * e * (1 - fall); p.nod += (0.12 + 0.25 * fall) * e; p.tilt += (0.1 + 0.08 * fall) * e;
    p.brow -= 0.5 * e; p.mouth = Math.max(p.mouth, 0.3 * e * (1 - fall)); p.eyelid = Math.max(p.eyelid, 0.35 * e + 0.25 * fall); p.bounce -= 0.025 * fall;
  } },
  chat3: { dur: 5, weight: 0, hang: [1, 0.6], move: (u, p, s) => chat(p, env(u, 0, 0.06, 0.94, 1), s, 0, 3) },
  // Shows the phone to the other: takes a step and stretches its arm with the screen toward them, commenting.
  show: {
    dur: 5, weight: 0, item: 'phone', hang: [1, 0],
    reach: { weight: u => 0.85 * env(u, 0.05, 0.2, 0.85, 0.97), near: u => env(u, 0, 0.15, 0.85, 1), height: 0.1, hollow: -0.05 },
    peaks: d => [0.53 * d],
    move: (u, p, s) => {
      const e = env(u, 0, 0.12, 0.88, 1), b = p.arm[1];
      b.forward += 1.35 * e; b.elbow += 0.35 * e; b.wrist += 0.05 * Math.sin(s * 3) * e;
      p.tilt += 0.06 * e; p.brow += 0.3 * e; p.lean += 0.1 * e;
      p.mouth = Math.max(p.mouth, 0.45 * Math.max(0, Math.sin(s * 11)) * env((s % 2.4) / 2.4, 0.1, 0.2, 0.5, 0.6) * e);
    },
  },
  // Comes close to look at what it is shown (a step and leans over the phone), is surprised and laughs.
  lookAtSomething: {
    dur: 5, weight: 0, hang: [1, 1],
    reach: { weight: () => 0, near: u => env(u, 0.05, 0.2, 0.85, 1), height: 0.1, hollow: 0.12 },
    peaks: d => [0.53 * d],
    move: (u, p, s) => {
      const e = env(u, 0, 0.15, 0.85, 1), wow = env(u, 0.5, 0.56, 0.7, 0.78), ja = env(u, 0.72, 0.78, 0.9, 0.98) * Math.abs(Math.sin(s * 9));
      p.tilt += 0.26 * e - 0.12 * wow; p.nod += 0.26 * e * (1 - wow) - 0.1 * wow; p.brow += 0.9 * wow + 0.3 * ja;
      p.mouth = Math.max(p.mouth, 0.75 * wow + 0.6 * ja); p.eyelid = Math.max(p.eyelid, 0.6 * ja); p.bounce += 0.012 * ja;
    },
  },
  // Hands the glass to the other: takes a step, raises it and stretches its arm; the hand meets the other's halfway.
  serve: {
    dur: 3, weight: 0, item: 'drink', hang: [1, 0], sees: [0.08, 0.48],
    reach: { weight: u => env(u, 0.15, 0.38, 0.5, 0.68), near: u => env(u, 0.02, 0.25, 0.62, 0.9), height: -0.04, hollow: 0.035 },
    peaks: d => [0.47 * d],
    move: (u, p) => {
      const e = env(u, 0, 0.12, 0.85, 1), da = env(u, 0.15, 0.38, 0.5, 0.68), b = p.arm[1];
      b.forward += (0.7 + 0.8 * da) * e; b.elbow += (1.0 - 0.75 * da) * e;
      p.tilt += 0.1 * da; p.brow += 0.3 * da; p.mouth = Math.max(p.mouth, 0.35 * da); p.aims = Math.max(p.aims, da * 0.5);
    },
  },
  // Takes it halfway (the hand goes to the glass) and takes a sip.
  receive: {
    dur: 3, weight: 0, item: 'drink', hang: [1, 0], sees: [0.48, 0.92],
    mouth: u => [env(u, 0.68, 0.76, 0.86, 0.98), env(u, 0.7, 0.76, 0.84, 0.9)], // starts when the hand leaves the meeting
    reach: { weight: u => env(u, 0.25, 0.42, 0.52, 0.68), near: u => env(u, 0.02, 0.25, 0.62, 0.9), height: -0.04, hollow: 0.035 },
    peaks: d => [0.47 * d],
    move: (u, p) => {
      const take = env(u, 0.25, 0.42, 0.52, 0.68), carries = env(u, 0.55, 0.68, 0.85, 0.98), b = p.arm[1], k = carries * env(u, 0.7, 0.76, 0.84, 0.9);
      b.forward += 1.5 * take + 0.75 * carries; b.elbow += 0.25 * take + 1.0 * carries;
      p.tilt += 0.08 * take; p.nod -= 0.22 * k; p.eyelid = Math.max(p.eyelid, 0.6 * k); p.brow += 0.3 * take;
    },
  },

  // Pool: bends over the table, rests the left hand (the bridge), feints twice, shoots (at 1.4 s of each
  // cycle) and follows the ball with its head; then it waits standing with the cue upright and chalks it.
  pool: { dur: 5, weight: 0, item: 'cue', hang: [0.5, 0.4], peaks: each(POOL.period, POOL.shot), move: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), v = (s % POOL.period) / POOL.period, down = downPool(s) * e;
    const feint = Math.sin(THREE.MathUtils.clamp((v - 0.15) / 0.085, 0, 1) * Math.PI * 4) * env(v, 0.15, 0.16, 0.225, 0.235) * e;
    const shot = env(v, 0.235, 0.25, 0.27, 0.32) * e, chalk = env(v, 0.6, 0.64, 0.7, 0.74) * e, look = env(v, 0.25, 0.28, 0.4, 0.46) * e;
    const [bi, bd] = p.arm;
    bi.forward += 1.25 * down + 1.2 * chalk; bi.elbow += 0.25 * down + 1.0 * chalk; bi.wrist += 0.4 * Math.sin(s * 16) * chalk;
    bd.forward += (0.5 + 0.3 * down + 0.35 * shot) * e; bd.elbow += (0.9 + 0.35 * down - 0.9 * shot + 0.25 * feint) * e;
    p.tilt += 0.42 * down; p.nod -= 0.3 * down - 0.12 * look; p.bounce -= 0.03 * down; p.brow += 0.4 * look - 0.3 * down * (1 - look);
    p.headRotation += 0.35 * Math.sin(s * 3) * look;
  } },
  // Foosball: both hands on the rods, the wrists spinning at full speed and the body going from side to side;
  // every 3.7 s, a shot with a wrist flick and a little hop (the other attacks off-beat).
  foosball: { dur: 5, weight: 0, hang: [0, 0], peaks: each(3.7, 2.2), move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.7) / 3.7, shot = env(v, 0.56, 0.6, 0.64, 0.72) * e;
    p.arm.forEach((b, i) => {
      b.forward += 0.7 * e; b.elbow += 0.55 * e;
      b.wrist += (0.35 * Math.sin(s * 13 + i * 1.7) + 0.4 * Math.sin(s * 5.1 + i)) * e + 1.1 * shot * (i ? 1 : -1);
    });
    p.tilt += 0.18 * e; p.nod += 0.3 * e; p.side += 0.07 * Math.sin(s * 2.6) * e; p.turn += 0.06 * Math.sin(s * 2.6) * e;
    p.brow += 0.5 * shot - 0.3 * e * (1 - shot); p.mouth = Math.max(p.mouth, 0.45 * shot); p.bounce += 0.025 * shot;
  } },
  // Ping pong: standing, ready, with the paddle; takes the arm back, hits (at 3/4 of each 1.7 s cycle) and
  // follows through; while the other returns, it follows the ball.
  pingpong: { dur: 5, weight: 0, item: 'palette', hang: [0.6, 0], peaks: each(PINGPONG.period, PINGPONG.hit), move: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), v = (s % PINGPONG.period) / PINGPONG.period, bd = p.arm[1];
    const behind = env(v, 0.45, 0.66, 0.7, 0.76) * e, hit = env(v, 0.7, 0.76, 0.84, 0.97) * e;
    bd.forward += (0.55 - 0.35 * behind + 0.75 * hit) * e; bd.elbow += (0.9 - 0.4 * hit) * e; bd.raise += 0.25 * behind;
    p.arm[0].forward += 0.45 * e; p.arm[0].elbow += 0.5 * e;
    p.turn += 0.22 * hit - 0.2 * behind; p.tilt += 0.14 * e; p.bounce -= 0.025 * e + 0.01 * Math.abs(Math.sin(s * 3.7)) * e;
    p.side += 0.05 * Math.sin(s * Math.PI * 2 / PINGPONG.period) * e; p.brow -= 0.25 * e; p.mouth = Math.max(p.mouth, 0.25 * hit);
  } },
  // Whiteboard: in segments, it writes (arm up, scribbling) and turns around to explain to whoever is on its right,
  // pointing at what it wrote; at the end of each explanation, it taps the board with the marker.
  board: { dur: 5, weight: 0, item: 'scoreboard', hang: [0.7, 0], peaks: each(SEGMENT * 2, SEGMENT * 1.88), move: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), x = s / SEGMENT, f = x - Math.floor(x), explain = Math.floor(x) % 2 === 1;
    const writes = explain ? 0 : env(f, 0, 0.12, 0.85, 1) * e, talk = explain ? env(f, 0, 0.1, 0.88, 1) * e : 0, tap = explain ? env(f, 0.84, 0.88, 0.92, 0.98) * e : 0;
    const bd = p.arm[1];
    bd.forward += (1.75 + 0.12 * Math.sin(s * 9)) * writes + 1.35 * talk + 0.3 * tap; bd.elbow += (0.35 + 0.15 * Math.sin(s * 7.3)) * writes + 0.25 * talk;
    bd.wrist += 0.25 * Math.sin(s * 15) * writes; bd.raise += 0.2 * writes;
    p.nod -= 0.12 * writes; p.headRotation -= 0.65 * talk * (1 - tap); p.turn -= 0.2 * talk;
    p.mouth = Math.max(p.mouth, talk * (1 - tap) * Math.max(0, Math.sin(s * 13.1) * 0.6 + Math.sin(s * 7.3 + 1.3) * 0.5));
    p.aims = Math.max(p.aims, 0.5 * talk); p.brow += 0.35 * talk;
  } },
  // Gives something to the other (a book, a plant, a plush toy: `Interest.carries`): shows it, stretches its arm and the hand meets
  // the other's halfway.
  lend: {
    dur: 3, weight: 0, item: 'drink', hang: [1, 0], sees: [0.05, 0.48],
    reach: { weight: u => env(u, 0.15, 0.38, 0.5, 0.68), near: u => env(u, 0.02, 0.25, 0.62, 0.9), height: -0.02, hollow: 0.04 },
    peaks: d => [0.47 * d],
    move: (u, p) => {
      const e = env(u, 0, 0.12, 0.85, 1), da = env(u, 0.15, 0.38, 0.5, 0.68), b = p.arm[1];
      b.forward += (0.8 + 0.7 * da) * e; b.elbow += (0.9 - 0.65 * da) * e;
      p.tilt += 0.1 * da; p.brow += 0.4 * da; p.mouth = Math.max(p.mouth, 0.4 * da); p.aims = Math.max(p.aims, da * 0.5);
    },
  },
  // Sitting for a while (the hammock, the armchair): seated there it does an idle action (`Interest.does`); this one barely shows.
  sit: { dur: 5, weight: 0, move: (u, p) => { p.nod -= 0.05 * env(u, 0, 0.15, 0.85, 1); } },
  // Takes it halfway (the hand goes to the item) and brings it closer to look at it.
  take: {
    dur: 3, weight: 0, item: 'drink', hang: [1, 0], sees: [0.48, 1.01],
    reach: { weight: u => env(u, 0.25, 0.42, 0.52, 0.68), near: u => env(u, 0.02, 0.25, 0.62, 0.9), height: -0.02, hollow: 0.04 },
    peaks: d => [0.47 * d],
    move: (u, p) => {
      const take = env(u, 0.25, 0.42, 0.52, 0.68), carries = env(u, 0.55, 0.7, 1, 1.01), b = p.arm[1];
      b.forward += 1.5 * take + 0.85 * carries; b.elbow += 0.25 * take + 0.95 * carries;
      p.tilt += 0.08 * take; p.nod += 0.2 * carries; p.brow += 0.3 * take + 0.3 * carries; p.mouth = Math.max(p.mouth, 0.3 * carries);
    },
  },
  // Leafs through the book it was given (standing), turns the pages and raises its brows.
  browse: { dur: 5, weight: 0, item: 'book', hang: [0, 0], sees: [0, 0.92], move: (u, p, s) => {
    read(p, env(u, 0, 0.05, 0.9, 1), s);
    const k = (s % 3) / 3;
    p.arm[0].wrist += 0.6 * env(k, 0.45, 0.5, 0.55, 0.6); p.brow += 0.25 * env(k, 0.5, 0.55, 0.7, 0.8);
  } },
  // Inspects the plant it was given: looks at it up close, smells it with closed eyes and smiles.
  inspect: { dur: 5, weight: 0, item: 'drink', hang: [1, 0], sees: [0, 0.92], peaks: d => [0.45 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.05, 0.9, 1), smell = env(u, 0.3, 0.42, 0.55, 0.65), happy = env(u, 0.6, 0.66, 0.85, 0.92), b = p.arm[1];
    b.forward += (0.85 + 0.3 * smell) * e; b.elbow += (0.95 + 0.5 * smell) * e; b.wrist += 0.15 * Math.sin(s * 1.5) * e * (1 - smell);
    p.nod += 0.22 * e * (1 - smell); p.tilt += 0.12 * smell; p.eyelid = Math.max(p.eyelid, 0.9 * smell);
    p.brow += 0.5 * happy + 0.3 * smell; p.mouth = Math.max(p.mouth, 0.45 * happy);
  } },
  // Hugs the plush toy it was given and rocks happily.
  hug: { dur: 5, weight: 0, item: 'drink', hang: [0, 0], sees: [0, 0.92], peaks: d => [0.2 * d], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.9, 1);
    p.arm.forEach(b => { b.forward += 0.95 * e; b.elbow += 1.45 * e; b.raise -= 0.15 * e; });
    p.side += 0.06 * Math.sin(s * 2.4) * e; p.lean += 0.12 * Math.sin(s * 2.4) * e; p.eyelid = Math.max(p.eyelid, 0.7 * e);
    p.mouth = Math.max(p.mouth, 0.45 * e); p.brow += 0.3 * e; p.nod += 0.1 * e;
  } },
  // Listens at the whiteboard: hand on its chin; when the other explains (on its left), it looks at them and nods.
  attend: { dur: 5, weight: 0, hang: [1, 0], move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), x = s / SEGMENT, f = x - Math.floor(x), hear = Math.floor(x) % 2 === 1 ? env(f, 0.05, 0.2, 0.85, 1) * e : 0;
    const b = p.arm[1];
    b.forward += 1.3 * e * (1 - 0.4 * hear); b.elbow += 1.7 * e * (1 - 0.4 * hear);
    p.headRotation += 0.55 * hear; p.nod += 0.12 * e * (1 - hear) + 0.15 * env(f, 0.55, 0.62, 0.68, 0.76) * hear;
    p.brow += 0.35 * env(f, 0.4, 0.48, 0.56, 0.66) * hear - 0.2 * e * (1 - hear);
  } },
  // Watches others play and cheers: claps to the rhythm, jumps and raises its fists at the good moments.
  cheer: { dur: 5, weight: 0, hang: [0, 0], peaks: each(3.2, 1.5), move: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.2) / 3.2, fists = env(v, 0.4, 0.47, 0.6, 0.72) * e, palm = Math.abs(Math.sin(s * 6)) * e * (1 - fists);
    p.arm.forEach(b => { b.forward += 0.9 * e * (1 - fists) + 2.3 * fists; b.elbow += (0.9 + 0.3 * palm) * e * (1 - fists) + 0.4 * fists; b.raise -= 0.2 * palm; });
    p.bounce += 0.012 * palm + 0.045 * fists; p.mouth = Math.max(p.mouth, 0.35 * e + 0.45 * fists); p.brow += 0.3 * e + 0.3 * fists; p.nod -= 0.1 * e;
  } },
};

export const SEATED = (Object.keys(ACTIONS) as Action[]).filter((a): a is Seated => ACTIONS[a].weight > 0);

// ---------------------------------------------------------------- hand-held items

/** Geometries and materials shared by every copy: small pieces that live as long as the page. */
const cache = new Map<string, THREE.Mesh[]>();
/** One material for every item: the color goes in the vertices. What glows (a screen) gets no light. */
const LIT = new THREE.MeshLambertMaterial({ vertexColors: true }), SHINE = new THREE.MeshBasicMaterial({ vertexColors: true });
type Part = { g: THREE.BufferGeometry; color: string; shine: boolean };
const piece = (g: THREE.BufferGeometry, color: string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], shine = false): Part => ({
  g: g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))), color, shine,
});
/** The pieces of an item in one mesh (and another for what glows): one draw call each, not one per piece. */
function merged(parts: Part[]): THREE.Mesh[] {
  return [false, true].flatMap(shine => {
    const own = parts.filter(x => x.shine === shine);
    if (!own.length) return [];
    const geos = own.map(({ g, color }) => {
      const f = g.index ? g.toNonIndexed() : g.clone(), c = new THREE.Color(color);
      for (const n of Object.keys(f.attributes)) if (n !== 'position' && n !== 'normal') f.deleteAttribute(n);
      f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
      return f;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos)!, shine ? SHINE : LIT);
    [...geos, ...own.map(x => x.g)].forEach(g => g.dispose());
    return [mesh];
  });
}
function pieces(o: Item): THREE.Mesh[] {
  const done = cache.get(o);
  if (done) return done;
  let p: Part[] = [];
  switch (o) {
    case 'tumbler': p = [piece(new THREE.CylinderGeometry(0.034, 0.027, 0.09, 10), '#e0a03a', [0, 0.045, 0]), piece(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 10), '#fff6e0', [0, 0.095, 0])]; break;
    case 'cup': p = [piece(new THREE.CylinderGeometry(0.036, 0.032, 0.065, 10), '#f2eee6', [0, 0.032, 0]), piece(new THREE.TorusGeometry(0.02, 0.007, 4, 8), '#f2eee6', [0.04, 0.035, 0], [0, 0, 0]), piece(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 10), '#5a3420', [0, 0.064, 0])]; break;
    // Red case: from behind you see the case, not the screen.
    case 'phone': p = [piece(new THREE.BoxGeometry(0.055, 0.1, 0.012), '#e8483a', [0, 0, 0]), piece(new THREE.BoxGeometry(0.05, 0.094, 0.002), '#18181e', [0, 0, 0.006]), piece(new THREE.PlaneGeometry(0.044, 0.084), '#b8f4ff', [0, 0, 0.0075], [0, 0, 0], true)]; break;
    case 'book': p = [piece(new THREE.BoxGeometry(0.14, 0.17, 0.03), '#e04a3c', [0, 0, 0]), piece(new THREE.BoxGeometry(0.13, 0.16, 0.032), '#fff8e8', [0, 0, 0.002]), piece(new THREE.BoxGeometry(0.03, 0.172, 0.034), '#ffd36b', [-0.06, 0, 0])]; break;
    case 'laptop': p = [piece(new THREE.BoxGeometry(0.24, 0.014, 0.16), '#9aa0aa', [0, 0, 0]), piece(new THREE.BoxGeometry(0.24, 0.15, 0.01), '#5a606a', [0, 0.075, -0.085], [-0.25, 0, 0]), piece(new THREE.PlaneGeometry(0.21, 0.125), '#9fd8ff', [0, 0.075, -0.078], [-0.25, 0, 0], true)]; break;
    case 'ball': p = [piece(new THREE.SphereGeometry(0.036, 10, 8), '#e8483a', [0, 0, 0])]; break;
    case 'wateringCan': p = [piece(new THREE.CylinderGeometry(0.05, 0.055, 0.09, 10), '#4a9a6a', [0, 0.045, 0]), piece(new THREE.CylinderGeometry(0.008, 0.014, 0.11, 6), '#4a9a6a', [0, 0.07, 0.08], [1.0, 0, 0]), piece(new THREE.TorusGeometry(0.03, 0.007, 4, 8, Math.PI), '#4a9a6a', [0, 0.09, -0.01], [0, Math.PI / 2, 0])]; break;
    case 'cookie': p = [piece(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 10), '#c98a44', [0, 0, 0], [Math.PI / 2, 0, 0]), piece(new THREE.BoxGeometry(0.05, 0.016, 0.006), '#4a2a1a', [0.008, 0.01, 0.008], [0, 0, 0.6])]; break;
    case 'notebook': p = [piece(new THREE.BoxGeometry(0.13, 0.16, 0.014), '#3b5dc9', [0.09, 0, 0]), piece(new THREE.BoxGeometry(0.115, 0.145, 0.016), '#f6f0de', [0.095, 0, 0.002]), piece(new THREE.BoxGeometry(0.012, 0.012, 0.11), '#f2c240', [0, 0.01, 0.02], [0.5, 0, 0])]; break;
    case 'cube': p = [piece(new THREE.BoxGeometry(0.07, 0.07, 0.07), '#202028', [0, 0, 0]), piece(new THREE.BoxGeometry(0.06, 0.06, 0.004), '#e8483a', [0, 0, 0.035]), piece(new THREE.BoxGeometry(0.06, 0.004, 0.06), '#f2d040', [0, 0.035, 0]), piece(new THREE.BoxGeometry(0.004, 0.06, 0.06), '#3a7ae8', [-0.035, 0, 0])]; break;
    case 'handheld': p = [piece(new THREE.BoxGeometry(0.15, 0.075, 0.022), '#9aa0b4', [0, 0, 0]), piece(new THREE.PlaneGeometry(0.065, 0.048), '#9be26a', [0, 0.004, 0.012], [0, 0, 0], true), piece(new THREE.BoxGeometry(0.02, 0.02, 0.008), '#e8483a', [0.052, 0, 0.012]), piece(new THREE.BoxGeometry(0.022, 0.008, 0.008), '#2a2a36', [-0.052, 0, 0.012])]; break;
    case 'remote': p = [piece(new THREE.BoxGeometry(0.12, 0.035, 0.06), '#2c2c3a', [0, 0, 0]), piece(new THREE.BoxGeometry(0.04, 0.04, 0.07), '#2c2c3a', [0.065, -0.006, -0.012]), piece(new THREE.BoxGeometry(0.04, 0.04, 0.07), '#2c2c3a', [-0.065, -0.006, -0.012]), piece(new THREE.BoxGeometry(0.03, 0.012, 0.025), '#e8483a', [0.03, 0.02, 0.008])]; break;
    case 'guitar': p = [
      piece(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12), '#d07a34', [0, 0, 0], [Math.PI / 2, 0, 0]),
      piece(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), '#d07a34', [0.13, 0, 0], [Math.PI / 2, 0, 0]),
      piece(new THREE.CylinderGeometry(0.035, 0.035, 0.062, 10), '#2a1a14', [0.07, 0, 0], [Math.PI / 2, 0, 0]),
      piece(new THREE.BoxGeometry(0.3, 0.035, 0.025), '#5a3420', [0.34, 0, 0.01]),
      piece(new THREE.BoxGeometry(0.07, 0.05, 0.025), '#2a1a14', [0.52, 0, 0.01]),
    ]; break;
    case 'cue': p = [piece(new THREE.CylinderGeometry(0.008, 0.013, 1.1, 6), '#e0b070', [0, 0.3, 0]), piece(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 6), '#3a2418', [0, -0.12, 0]), piece(new THREE.CylinderGeometry(0.01, 0.01, 0.03, 6), '#41a6f6', [0, 0.86, 0])]; break;
    case 'palette': p = [piece(new THREE.BoxGeometry(0.03, 0.1, 0.025), '#c49a52', [0, 0, 0]), piece(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 12), '#e8483a', [0, 0.12, 0.004], [Math.PI / 2, 0, 0]), piece(new THREE.CylinderGeometry(0.075, 0.075, 0.004, 12), '#1a1a22', [0, 0.12, -0.006], [Math.PI / 2, 0, 0])]; break;
    case 'plush': p = [piece(new THREE.BoxGeometry(0.12, 0.12, 0.1), '#ff8ab0', [0, 0, 0]), piece(new THREE.BoxGeometry(0.11, 0.1, 0.1), '#ff8ab0', [0, 0.1, 0]), piece(new THREE.BoxGeometry(0.035, 0.04, 0.03), '#ff8ab0', [-0.035, 0.16, 0]), piece(new THREE.BoxGeometry(0.035, 0.04, 0.03), '#ff8ab0', [0.035, 0.16, 0]), piece(new THREE.BoxGeometry(0.06, 0.03, 0.012), '#fff0f4', [0, 0.085, 0.052]), piece(new THREE.BoxGeometry(0.06, 0.012, 0.012), '#1a1418', [0, 0.115, 0.052])]; break;
    case 'pot': p = [piece(new THREE.CylinderGeometry(0.05, 0.038, 0.07, 8), '#c4683e', [0, 0, 0]), piece(new THREE.BoxGeometry(0.03, 0.1, 0.012), '#3f8a4a', [-0.02, 0.08, 0], [0, 0, 0.4]), piece(new THREE.BoxGeometry(0.03, 0.11, 0.012), '#56a85c', [0.02, 0.085, 0], [0, 0, -0.35]), piece(new THREE.BoxGeometry(0.045, 0.04, 0.04), '#ff7aa8', [0, 0.14, 0])]; break;
    case 'scoreboard': p = [piece(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), '#f4f4f4', [0, 0, 0]), piece(new THREE.CylinderGeometry(0.013, 0.013, 0.035, 6), '#3b5dc9', [0, 0.06, 0])]; break;
    case 'club': p = [piece(new THREE.CylinderGeometry(0.009, 0.009, 0.52, 6), '#c4c8d0', [0, -0.26, 0]), piece(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), '#24242c', [0, -0.03, 0]), piece(new THREE.BoxGeometry(0.11, 0.03, 0.035), '#3a3a44', [0.04, -0.52, 0])]; break;
  }
  const m = merged(p);
  cache.set(o, m);
  return m;
}

/** An item for one copy: its own group with the meshes that share geometry and material. */
export function createItem(o: Item) {
  const g = new THREE.Group();
  for (const m of pieces(o)) { const c = m.clone(); c.castShadow = false; g.add(c); }
  g.name = o;
  g.scale.setScalar(SCALE[o] ?? 1.4);
  return g;
}
/** Hand-held items, bigger than in real life: at 240p, from far away or from behind, a small one does not read. */
const SCALE: Partial<Record<Item, number>> = { laptop: 1.1, guitar: 1, club: 1, remote: 1.25, wateringCan: 1.3, cue: 1, palette: 1.3 };

/**
 * Where each item goes relative to the hand, in character space (+z forward), and how it is oriented.
 * `u`/`secs`: progress of the action, for the ball that rises and the watering can that tilts.
 */
export function locate(o: Item, u: number, secs: number, pos: THREE.Vector3, rot: THREE.Euler, a?: Action) {
  rot.set(0, 0, 0); pos.set(0, 0, 0.03);
  if (o === 'tumbler' || o === 'cup') {
    // When serving and receiving it stays upright; the receiver takes a sip at the end.
    pos.set(0, -0.01, 0.035); rot.set(a === 'serve' ? 0 : a === 'receive' ? -1.1 * env(u, 0.7, 0.76, 0.84, 0.9) : -1.1 * sip(secs), 0, 0);
  } else if (o === 'phone' && a === 'show') { pos.set(0.01, 0.06, 0.07); rot.set(-0.15, Math.PI, 0); } // the screen toward the other
  else if (o === 'phone') { pos.set(0.01, 0.045, 0.05); rot.set(-0.7, 0.3, 0); }
  else if (o === 'book') { pos.set(0.07, 0.04, 0.09); rot.set(-0.5, 0, 0); }
  else if (o === 'ball') pos.set(0, 0.05 + 0.2 * Math.sin(Math.PI * ((secs * 1.5) % 1)), 0.04);
  else if (o === 'wateringCan') { pos.set(0, -0.02, 0.05); rot.set(0.6 * env(u, 0.2, 0.3, 0.75, 0.85), 0, 0); }
  else if (o === 'cookie') pos.set(0, 0.02, 0.04);
  else if (o === 'notebook') { pos.set(0.01, 0.0, 0.07); rot.set(-1.0, 0, 0); }
  else if (o === 'cube') { pos.set(0.05, 0.03, 0.06); rot.set(0.4 * Math.sin(secs * 3), 0.6 * Math.sin(secs * 2.1), 0); }
  else if (o === 'handheld' || o === 'remote') { pos.set(0.07, 0.02, 0.06); rot.set(-0.8, 0, 0); }
  else if (o === 'guitar') { pos.set(0.03, -0.03, 0.08); rot.set(0, 0, 0.5); }
  else if (o === 'club') { pos.set(0.06, 0, 0.05); rot.set(0.25, 0, hit(secs) * 0.45); }
  else if (o === 'cue') { pos.set(0, 0, 0.03); rot.set(0.15 + (Math.PI / 2 - 0.27) * downPool(secs), 0, 0); } // upright while waiting; lying flat while shooting
  else if (o === 'palette') { pos.set(0, 0.02, 0.04); rot.set(0.35, 0, -0.3); }
  else if (o === 'plush') { pos.set(0, 0.02, 0.09); rot.set(-0.2, 0, 0); }
  else if (o === 'pot') pos.set(0, -0.02, 0.07);
  else if (o === 'scoreboard') { pos.set(0, 0.02, 0.04); rot.set(1.3, 0, 0); }
}
