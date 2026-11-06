// Yellow Cube: a soft cube with two dot eyes and a straight mouth, completely blank.
// Reference: assets/characters/yellow-cube/source.webp. The cube is head and body at once; hips at the origin.
import type { Description, Piece } from './builder';
import type { Expression } from './face';

const YELLOW = '#f9cc06', SHINE = '#fff6b8', INK = '#141418';

/** Painted face: dots, a straight mouth with its little line; a half moon when talking, «I know» eyelids when listening. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  g.fillStyle = g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = w * 0.05;
  const ox = w * 0.19, oy = h * 0.36, r = w * 0.07;
  const asleep = e.status === 'away', listen = e.status === 'listen';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * ox;
    g.beginPath();
    if (asleep || e.eyelid > 0.6) { g.moveTo(cx - r * 1.2, oy); g.quadraticCurveTo(cx, oy + r * 0.9, cx + r * 1.2, oy); g.stroke(); continue; }
    if (listen || e.eyelid > 0.3) {
      // Half a dot under a straight eyelid, drooping a little outward.
      g.arc(cx, oy + r * 0.3, r * 0.95, 0, Math.PI); g.fill();
      g.beginPath(); g.moveTo(cx - l * r * 1.7, oy - r * 0.05); g.lineTo(cx + l * r * 1.5, oy + r * 0.35); g.stroke();
      continue;
    }
    g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
  }
  const by = h * 0.66, m = w * 0.21;
  g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    // Black half moon: flat on top, round below; it grows with the syllable.
    const height = h * (0.1 + e.mouth * 0.14), width = m * 0.62;
    g.moveTo(w / 2 - width, by - height * 0.3); g.lineTo(w / 2 + width, by - height * 0.3);
    g.quadraticCurveTo(w / 2 + width, by + height, w / 2, by + height); g.quadraticCurveTo(w / 2 - width, by + height, w / 2 - width, by - height * 0.3);
    g.fill();
  } else if (listen) {
    g.moveTo(w / 2 - m * 0.55, by - h * 0.02); g.quadraticCurveTo(w / 2, by + h * 0.09, w / 2 + m * 0.55, by - h * 0.02); g.stroke();
  } else {
    const k = asleep ? 0.4 : 1;
    g.moveTo(w / 2 - m * k, by); g.lineTo(w / 2 + m * k, by); g.stroke();
    if (!asleep) { g.lineWidth = w * 0.035; g.beginPath(); g.moveTo(w / 2 - w * 0.035, by + h * 0.075); g.lineTo(w / 2 + w * 0.035, by + h * 0.075); g.stroke(); }
  }
}

const fingers = (x: number, y: number, z: number): Piece[] => [0.026, 0, -0.026].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.017 }, color: YELLOW, mirror: true, outline: 0.6,
}));

export default {
  family: 'soft', temperament: 'slow',
  char: {
    maxRotation: 0.6, rhythm: 1.1, breathe: 0.01, hands: 'hand',
    listen: { lean: 0.03, eyelid: 0, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
  },
  face: { on: 'head', pos: [0, 0.31, 0.257], t: [0.48, 0.4], paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.05, 0] },
    armL: { parent: 'head', on: [0.275, 0.17, 0.06], mirror: true },
    forearmL: { parent: 'armL', on: [0.32, 0.08, 0.15], mirror: true },
    handL: { parent: 'forearmL', on: [0.18, 0.06, 0.26], mirror: true },
    legL: { parent: null, on: [0.12, 0.03, 0.27], mirror: true },
  },
  pieces: [
    // The cube, with a shine on the top corner.
    { on: 'head', shape: { type: 'box', t: [0.56, 0.5, 0.5], radio: 0.09 }, pos: [0, 0.29, 0], color: YELLOW },
    { on: 'head', shape: { type: 'capsule', from: [0.15, 0.525, 0.21], a: [0.215, 0.49, 0.21], r: 0.02 }, color: SHINE, outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.014, 0.014, 0.01], segs: [8, 6] }, pos: [0.235, 0.455, 0.225], color: SHINE, outline: 0 },

    // Thin arms that come out of the sides and go down to the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.275, 0.17, 0.06], a: [0.32, 0.08, 0.15], r: 0.036 }, color: YELLOW, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.32, 0.08, 0.15], a: [0.18, 0.06, 0.26], r: 0.034 }, color: YELLOW, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.06, 0.04, 0.058] }, pos: [0.165, 0.06, 0.28], color: YELLOW, mirror: true },
    ...fingers(0.16, 0.055, 0.285),
    { on: 'handL', shape: { type: 'capsule', from: [0.115, 0.065, 0.27], a: [0.1, 0.045, 0.295], r: 0.015 }, color: YELLOW, mirror: true, outline: 0.6 },

    // Short, chubby legs with round feet. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.05, 0.06], a: [0.12, 0.03, 0.27], r: 0.062 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.03, 0.27], a: [0.125, -0.22, 0.28], r: 0.056 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.066, 0.042, 0.088] }, pos: [0.13, -0.255, 0.31], color: YELLOW, mirror: true },
  ],
} satisfies Description;
