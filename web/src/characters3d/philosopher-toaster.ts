// Philosopher Toaster: a chrome toaster with a beret, round glasses and a mustache. When it talks, the toast pops.
// Reference: assets/characters/philosopher-toaster/source.webp. The box is head and body; hips at the origin.
// The toast hangs from the `jaw`, which rises straight with the mouth (`follow`): it pops as if shot.
import type { Description, Piece } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const CHROME = '#a4a7af', SLOT = '#3a3a42', TOAST = '#f2b33d', CRUMB = '#ffd27a', BLACK = '#1d1d23', GLOVE = '#b4b5bc', INK = '#141418';

const style: FaceStyle = {
  skin: CHROME, stroke: 0.028,
  eyes: { x: 0.215, y: 0.36, r: [0.145, 0.155], pupil: 0.4 },
  brows: { y: 0.05, length: 0.2, thickness: 0.028, angle: -0.2 },
  mouth: { y: 0.86, width: 0.19, smile: 0.25 },
};

/** The common face, plus the round glasses and the handlebar mustache on top. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(style, g, w, h, e);
  const oy = 0.36 * h, ox = 0.215 * w, r = 0.18 * w;
  g.strokeStyle = INK; g.lineWidth = w * 0.026;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * ox, oy, r, 0, Math.PI * 2); g.stroke(); }
  g.beginPath(); g.moveTo(w / 2 - ox + r, oy); g.quadraticCurveTo(w / 2, oy - r * 0.35, w / 2 + ox - r, oy); g.stroke();
  for (const l of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + l * (ox + r), oy - r * 0.2); g.lineTo(w / 2 + l * w * 0.48, oy - r * 0.35); g.stroke(); }
  // Mustache: two fat lobes that end in an upward curl.
  const my = 0.7 * h - e.mouth * h * 0.04;
  g.fillStyle = INK;
  for (const l of [-1, 1]) {
    const x = (k: number) => w / 2 + l * k * w;
    g.beginPath();
    g.moveTo(x(0), my - h * 0.06);
    g.quadraticCurveTo(x(0.14), my - h * 0.11, x(0.24), my - h * 0.01);
    g.quadraticCurveTo(x(0.3), my - h * 0.08, x(0.28), my - h * 0.12);
    g.quadraticCurveTo(x(0.36), my - h * 0.05, x(0.28), my + h * 0.06);
    g.quadraticCurveTo(x(0.14), my + h * 0.11, x(0), my + h * 0.04);
    g.fill();
  }
}

const toast = (x: number, rz: number): Piece => ({
  on: 'jaw', color: TOAST, pos: [x, 0.455, -0.02], rot: [0, 0, rz], outline: 0.8,
  shape: { type: 'extrusion', depth: 0.034, bevel: 0.008, outline: [[-0.055, 0], [0.055, 0], [0.058, 0.09], [0.072, 0.115], [0.06, 0.14], [0.025, 0.148], [0, 0.138], [-0.025, 0.148], [-0.06, 0.14], [-0.072, 0.115], [-0.058, 0.09]] },
});

const fingers = (x: number, y: number, z: number): Piece[] => [0.026, 0, -0.026].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.017 }, color: GLOVE, mirror: true, outline: 0.6,
}));

export default {
  family: 'item',
  char: {
    maxRotation: 0.7, rhythm: 1.2, breathe: 0.01, hands: 'hand', opening: 0,
    listen: { lean: 0.07, eyelid: 0.45, brow: 0.15 },
    rest: { eyelid: 0.12, brow: 0 },
    // Touches its mustache and looks up, thinking.
    ownGesture: {
      duration: 2.4,
      move(u, p) {
        const e = envelope(u, 0, 0.25, 0.75, 1), brush = Math.sin(Math.PI * 6 * u) * envelope(u, 0.25, 0.32, 0.68, 0.75);
        p.arm[1].raise += 0.35 * e; p.arm[1].forward += 1.35 * e; p.arm[1].elbow += 1.55 * e + 0.1 * brush;
        p.nod -= 0.12 * e; p.lean += 0.06 * e; p.brow += 0.4 * e; p.eyelid = Math.max(p.eyelid, 0.35 * e);
      },
    },
  },
  face: { on: 'head', pos: [0, 0.32, 0.172], t: [0.5, 0.36], paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.05, 0] },
    // The toast pops straight up when talking: the jaw translates, it does not rotate.
    jaw: { parent: 'head', on: [0, 0.455, 0], follow: { channel: 'mouth', moves: [0, 0.26, 0] } },
    // The beret jumps a little with the toast: on the jaw it rose as much and covered it, and the toast never showed (the sheet
    // has it high above the beret).
    beret: { parent: 'head', on: [0, 0.655, 0], follow: { channel: 'mouth', moves: [0, 0.05, 0] } },
    armL: { parent: 'head', on: [0.272, 0.2, 0.05], mirror: true },
    forearmL: { parent: 'armL', on: [0.3, 0.1, 0.15], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.07, 0.26], mirror: true },
    legL: { parent: null, on: [0.11, 0.03, 0.27], mirror: true },
  },
  pieces: [
    // The chrome box with its slot and the lever on the left side.
    { on: 'head', shape: { type: 'box', t: [0.56, 0.42, 0.34], radio: 0.08 }, pos: [0, 0.3, 0], color: CHROME },
    { on: 'head', shape: { type: 'box', t: [0.34, 0.02, 0.07], radio: 0.008 }, pos: [0, 0.508, -0.02], color: SLOT, outline: 0 },
    { on: 'head', shape: { type: 'capsule', from: [-0.17, 0.47, 0.163], a: [0.13, 0.47, 0.163], r: 0.012 }, color: '#f2f3f6', outline: 0 },
    { on: 'head', shape: { type: 'box', t: [0.012, 0.2, 0.026], radio: 0 }, pos: [0.281, 0.31, -0.05], color: SLOT, outline: 0 },
    { on: 'head', shape: { type: 'box', t: [0.05, 0.026, 0.07], radio: 0.008 }, pos: [0.298, 0.37, -0.05], color: '#55575e', outline: 0.6 },

    // A tilted black beret, with its stalk.
    { on: 'beret', shape: { type: 'ellipsoid', r: [0.2, 0.065, 0.18] }, pos: [0.02, 0.655, -0.04], rot: [-8, 0, -8], color: BLACK },
    { on: 'beret', shape: { type: 'capsule', from: [0.03, 0.715, -0.05], a: [0.04, 0.75, -0.06], r: 0.014 }, color: BLACK, outline: 0.6 },

    // The two slices of toast, peeking out of the slot.
    toast(0.072, -8), toast(-0.072, 8),
    { on: 'jaw', shape: { type: 'box', t: [0.09, 0.08, 0.004], radio: 0 }, pos: [0.072, 0.535, -0.0015], rot: [0, 0, -8], color: CRUMB, outline: 0, mirror: true },

    // Black arms with light gloves, resting on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.272, 0.2, 0.05], a: [0.3, 0.1, 0.15], r: 0.038 }, color: BLACK, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.3, 0.1, 0.15], a: [0.17, 0.07, 0.26], r: 0.036 }, color: BLACK, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.062, 0.042, 0.06] }, pos: [0.165, 0.065, 0.28], color: GLOVE, mirror: true },
    ...fingers(0.16, 0.06, 0.285),
    { on: 'handL', shape: { type: 'capsule', from: [0.112, 0.07, 0.27], a: [0.097, 0.05, 0.295], r: 0.016 }, color: GLOVE, mirror: true, outline: 0.6 },

    // Black legs with shoes. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.05, 0.05], a: [0.11, 0.03, 0.27], r: 0.058 }, color: BLACK, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.11, 0.03, 0.27], a: [0.112, -0.22, 0.28], r: 0.052 }, color: BLACK, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.064, 0.042, 0.092] }, pos: [0.113, -0.255, 0.31], color: '#101014', mirror: true },
  ],
} satisfies Description;
