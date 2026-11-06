// Moklo: a big-headed white wax doll without a single eye; only giant pink lips that open when talking.
// Reference: assets/characters/moklo/source.webp. Hips at the origin. No painted face: the mouth is 3D (jaw).
import type { Description, Piece } from './builder';
import { envelope } from './animation';

const WAX = '#fcf2dc', SHADOW = '#efe2c4', LIP = '#f88696', DARK_LIP = '#e86a80', SHINE = '#ffe4ea';

const fingers = (x: number, y: number, z: number): Piece[] => [-0.024, 0.006, 0.034].map((dx, i): Piece => ({
  on: 'handL', shape: { type: 'ellipsoid', r: [0.02, 0.022, 0.026], segs: [10, 6] }, pos: [x + dx, y - 0.012, z + (i === 2 ? 0.01 : 0.03)], color: WAX, mirror: true, outline: 0.5,
}));

export default {
  stretch: false, // short legs: they hang from the seat
  char: {
    maxRotation: 1.1, rhythm: 1.4, breathe: 0.018, hands: 'hand', opening: 0.55,
    listen: { lean: 0.16, eyelid: 0, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // Blows a kiss: brings a hand to its lips, puckers them and sends it forward.
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const carries = envelope(u, 0, 0.25, 0.5, 0.65), loose = envelope(u, 0.5, 0.65, 0.8, 1);
        const b = p.arm[1];
        b.raise += 0.6 * carries + 0.9 * loose; b.forward += 1.4 * carries + 1.1 * loose; b.elbow += 1.9 * carries + 0.4 * loose;
        p.nod += 0.08 * carries - 0.12 * loose; p.lean += 0.12 * loose;
        p.mouth = Math.max(p.mouth, 0.25 * loose);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.22, 0] },
    // The lips pucker when listening (narrower and forward); the jaw, the lower one, goes with them.
    lips: { parent: 'head', on: [0, 0.48, 0.2], follow: { channel: 'listen', a: [0.78, 1.12, 1.35] } },
    jaw: { parent: 'lips', on: [0, 0.48, 0.2] },
    armL: { parent: 'torso', on: [0.12, 0.2, 0.0], mirror: true },
    forearmL: { parent: 'armL', on: [0.17, 0.1, 0.06], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.07, 0.19], mirror: true },
    legL: { parent: null, on: [0.08, 0.05, 0.2], mirror: true },
  },
  pieces: [
    // A big round head with its shine on top.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.26, 0.25, 0.25], segs: [24, 16] }, pos: [0, 0.48, 0], color: WAX },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.055, 0.022, 0.035], segs: [10, 6] }, pos: [0.1, 0.71, 0.06], rot: [-20, 0, -25], color: '#ffffff', outline: 0 },

    // The lips: the upper one with its cupid's bow, the lower one on the jaw; inside, the dark mouth.
    { on: 'lips', shape: { type: 'ellipsoid', r: [0.12, 0.055, 0.05] }, pos: [0, 0.47, 0.215], color: '#5a0f1e', outline: 0 },
    { on: 'lips', shape: { type: 'ellipsoid', r: [0.09, 0.048, 0.06] }, pos: [0.058, 0.52, 0.225], rot: [0, 0, -10], color: LIP, mirror: true, outline: 0.8 },
    { on: 'lips', shape: { type: 'ellipsoid', r: [0.05, 0.035, 0.04] }, pos: [0.13, 0.495, 0.19], rot: [0, 30, -25], color: DARK_LIP, mirror: true, outline: 0.6 },
    { on: 'lips', shape: { type: 'ellipsoid', r: [0.022, 0.01, 0.01], segs: [8, 5] }, pos: [0.065, 0.54, 0.282], color: SHINE, mirror: true, outline: 0 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.135, 0.056, 0.065] }, pos: [0, 0.465, 0.23], color: LIP, outline: 0.8 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.03, 0.01, 0.01], segs: [8, 5] }, pos: [0.045, 0.465, 0.294], color: SHINE, outline: 0 },

    // Pear-shaped body, with the round wax tail at the back.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.15, 0.15, 0.13] }, pos: [0, 0.12, -0.01], color: WAX },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.07, 0.06, 0.04] }, pos: [0.06, 0.07, -0.12], color: SHADOW, mirror: true, outline: 0.5 },

    // Short little arms with mitten hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.12, 0.2, 0], a: [0.17, 0.1, 0.06], r: 0.034 }, color: WAX, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.17, 0.1, 0.06], a: [0.13, 0.07, 0.19], r: 0.032 }, color: WAX, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.044, 0.032, 0.042] }, pos: [0.13, 0.07, 0.2], color: WAX, mirror: true },
    ...fingers(0.13, 0.07, 0.2),

    // Short, chubby legs with round feet.
    { on: 'root', shape: { type: 'capsule', from: [0.075, 0.06, 0.02], a: [0.08, 0.05, 0.2], r: 0.058 }, color: WAX, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.08, 0.05, 0.2], a: [0.085, -0.14, 0.21], r: 0.05 }, color: WAX, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.058, 0.035, 0.07] }, pos: [0.085, -0.17, 0.23], color: WAX, mirror: true },
  ],
} satisfies Description;
