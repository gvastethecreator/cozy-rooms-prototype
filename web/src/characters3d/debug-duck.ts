// Debug Duck: a rubber duck with a hard hat and huge glasses, always serious.
// Reference: assets/characters/debug-duck/source.webp. Hips at the origin; the builder lifts it to the common height.
import type { Description, Piece } from './builder';
import { envelope } from './animation';

const YELLOW = '#ffd21f', HELMET = '#f4bf12', BEAK = '#ff8c1a', LOW_BEAK = '#ef7414', BLACK = '#141418';

const fingers = (x: number, y: number, z: number): Piece[] => [-0.028, 0, 0.028].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + (dx ? 0.02 : 0.028)], a: [x + dx * 1.2, y - 0.035, z + (dx ? 0.05 : 0.062)], r: 0.018 }, color: YELLOW, mirror: true,
}));

export default {
  char: {
    maxRotation: 1.4, rhythm: 1.7, breathe: 0.022, hands: 'wings', opening: 0.5,
    listen: { lean: 0.1, eyelid: 0.42, brow: -0.6 },
    rest: { eyelid: 0.18, brow: -0.3 },
    // Brings its wing to its glasses and adjusts them.
    ownGesture: {
      duration: 1.6,
      move(u, p) {
        const e = envelope(u, 0, 0.3, 0.7, 1), tap = Math.sin(Math.PI * 4 * Math.min(1, Math.max(0, (u - 0.3) / 0.4))) * envelope(u, 0.28, 0.35, 0.65, 0.72);
        p.arm[0].raise += 0.5 * e; p.arm[0].forward += 1.5 * e; p.arm[0].elbow += 1.6 * e + 0.12 * tap;
        p.nod -= 0.1 * e; p.brow -= 0.3 * e; p.eyelid = Math.max(p.eyelid, 0.3 * e);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.34, 0.02] },
    jaw: { parent: 'head', on: [0, 0.45, 0.18] },
    armL: { parent: 'torso', on: [0.2, 0.3, 0.03], mirror: true },
    forearmL: { parent: 'armL', on: [0.25, 0.18, 0.12], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.16, 0.25], mirror: true },
    legL: { parent: null, on: [0.12, 0.04, 0.27], mirror: true },
  },
  // Huge eyes with angry eyelids and thick brows that slope toward the beak, as in the sheet.
  face: {
    on: 'head', pos: [0, 0.57, 0.2], t: [0.36, 0.19],
    eyebrow: { center: [0, 0.54, 0.03], r: [0.225, 0.205, 0.205] },
    style: {
      skin: YELLOW, stroke: 0.03,
      eyes: { x: 0.262, y: 0.56, r: [0.235, 0.25], pupil: 0.38 },
      brows: { y: 0.2, length: 0.36, thickness: 0.075, angle: 0.38 },
    },
  },
  chains: [
    // A little tail that lags behind when the body moves.
    { name: 'tail', on: 'torso', points: [[0, 0.15, -0.16], [0, 0.22, -0.23], [0, 0.28, -0.27]], r: [0.065, 0.016], color: YELLOW, moves: { type: 'hang', amplitude: 0.15, rhythm: 2.1 } },
  ],
  pieces: [
    // Duckling body: a round belly and a neck that rises to the head.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.215, 0.2, 0.205] }, pos: [0, 0.16, 0], color: YELLOW },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.17, 0.15, 0.11] }, pos: [0, 0.14, 0.11], color: YELLOW, outline: 0 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.14, 0.12, 0.13] }, pos: [0, 0.33, 0.02], color: YELLOW, outline: 0 },
    // A tuft of feathers on the back, like the back drawing.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.03, 0.05, 0.02] }, pos: [0.045, 0.12, -0.2], rot: [10, 0, -25], color: HELMET, mirror: true, outline: 0.5 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.03, 0.055, 0.02] }, pos: [0, 0.13, -0.212], rot: [10, 0, 0], color: HELMET, outline: 0.5 },

    // Head, hard hat with its three ribs and brim.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.225, 0.205, 0.205] }, pos: [0, 0.54, 0.03], color: YELLOW },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.215, 0.165, 0.21], up: 0.5 }, pos: [0, 0.645, 0.0], color: HELMET },
    { on: 'head', shape: { type: 'cylinder', r: [0.24, 0.246], h: 0.03 }, pos: [0, 0.648, 0.01], rot: [-14, 0, 0], color: HELMET },
    { on: 'head', shape: { type: 'torus', R: 0.208, r: 0.018, arc: Math.PI }, pos: [0, 0.645, 0.0], rot: [0, 90, 0], esc: [1, 0.79, 1], color: HELMET, outline: 0.6 },
    { on: 'head', shape: { type: 'torus', R: 0.19, r: 0.014, arc: Math.PI }, pos: [0.088, 0.645, 0.0], rot: [0, 90, 0], esc: [1, 0.78, 1], color: HELMET, mirror: true, outline: 0.5 },

    // Two-part beak: the lower one is the jaw. Inside, a dark mouth and a tongue.
    { on: 'head', shape: { type: 'extrusion', outline: [[-0.085, 0], [-0.1, 0.05], [-0.08, 0.11], [-0.035, 0.135], [0.035, 0.135], [0.08, 0.11], [0.1, 0.05], [0.085, 0]], depth: 0.03, bevel: 0.012 }, pos: [0, 0.468, 0.165], rot: [98, 0, 0], color: BEAK },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.075, 0.035, 0.06] }, pos: [0, 0.44, 0.185], color: '#7a1d28', outline: 0 },
    { on: 'jaw', shape: { type: 'extrusion', outline: [[-0.07, 0], [-0.085, 0.045], [-0.065, 0.1], [-0.03, 0.118], [0.03, 0.118], [0.065, 0.1], [0.085, 0.045], [0.07, 0]], depth: 0.026, bevel: 0.01 }, pos: [0, 0.438, 0.165], rot: [92, 0, 0], color: LOW_BEAK },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.045, 0.012, 0.045] }, pos: [0, 0.455, 0.215], color: '#ff7d95', outline: 0 },

    // Round glasses over the painted eyes.
    { on: 'head', shape: { type: 'torus', R: 0.09, r: 0.011 }, pos: [0.095, 0.553, 0.232], rot: [0, 12, 0], color: BLACK, mirror: true, outline: 0 },
    { on: 'head', shape: { type: 'tube', points: [[0.012, 0.56, 0.24], [0, 0.568, 0.244], [-0.012, 0.56, 0.24]], r: 0.01 }, color: BLACK, outline: 0 },
    { on: 'head', shape: { type: 'tube', points: [[0.183, 0.56, 0.21], [0.215, 0.56, 0.1], [0.22, 0.56, 0.0]], r: 0.009 }, color: BLACK, mirror: true, outline: 0 },

    // Wings with little three-fingered hands, resting on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.3, 0.03], a: [0.25, 0.18, 0.12], r: 0.05 }, color: YELLOW, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.25, 0.18, 0.12], a: [0.17, 0.16, 0.25], r: 0.045 }, color: YELLOW, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.058, 0.036, 0.055] }, pos: [0.16, 0.155, 0.275], color: YELLOW, mirror: true },
    ...fingers(0.16, 0.15, 0.27),
    { on: 'handL', shape: { type: 'capsule', from: [0.12, 0.16, 0.26], a: [0.105, 0.14, 0.285], r: 0.016 }, color: YELLOW, mirror: true },

    // Short legs and webbed feet hanging from the seat. The thighs do not move: they are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.06, 0.07], a: [0.12, 0.04, 0.27], r: 0.07 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.04, 0.27], a: [0.125, -0.16, 0.29], r: 0.052 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'extrusion', outline: [[-0.03, -0.02], [-0.075, 0.085], [-0.045, 0.078], [-0.024, 0.115], [0, 0.092], [0.024, 0.115], [0.045, 0.078], [0.075, 0.085], [0.03, -0.02]], depth: 0.026, bevel: 0.008 }, pos: [0.125, -0.2, 0.285], rot: [90, 0, 0], esc: [1.2, 1.2, 1.2], color: '#ff7a14', mirror: true },
  ],
} satisfies Description;
