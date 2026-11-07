// Orc: gray-green and burly, with no neck, a heavy brow, pointed ears, lower tusks and an
// unfriendly face. Reference: assets/characters/orc/source.webp. Hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const SKIN = '#6e8a7e', BROW = '#3c4c46', EAR = '#566c62', BONE = '#f1e6c4', INK = '#141418';
const C: V3 = [0, 0.53, 0.04], R: V3 = [0.25, 0.2, 0.21];

const STYLE: FaceStyle = {
  skin: SKIN, stroke: 0.03,
  eyes: { x: 0.19, y: 0.32, r: [0.14, 0.105], white: BONE, pupil: 0.55 },
};

/** Small heavy-lidded eyes under the brow, a two-hole nose and a wide mouth; when talking, a big pink mouth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  const cx = w / 2, asleep = e.status === 'away';
  g.fillStyle = INK;
  for (const l of [-1, 1]) { g.beginPath(); g.ellipse(cx + l * w * 0.045, h * 0.47, w * 0.03, w * 0.022, 0, 0, Math.PI * 2); g.fill(); }
  const y = h * 0.66, m = w * 0.28;
  g.strokeStyle = INK; g.lineWidth = w * 0.045; g.lineCap = g.lineJoin = 'round';
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.1 + 0.24 * e.mouth);
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y - h * 0.04, cx + m, y);
    g.quadraticCurveTo(cx + m * 0.8, y + height * 1.6, cx, y + height * 1.5); g.quadraticCurveTo(cx - m * 0.8, y + height * 1.6, cx - m, y);
    g.fillStyle = '#7a2c34'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#d06a78'; g.beginPath(); g.ellipse(cx, y + height * 1.5, m * 0.7, height * 0.7, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else if (e.status === 'listen') {
    // A half smile to the side.
    g.beginPath(); g.moveTo(cx - m * 0.9, y + h * 0.02); g.quadraticCurveTo(cx, y + h * 0.04, cx + m * 0.9, y - h * 0.05); g.stroke();
  } else {
    const k = asleep ? 0.6 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y + h * 0.03); g.quadraticCurveTo(cx, y - h * 0.03, cx + m * k, y + h * 0.03); g.stroke();
  }
}

const fingers = (x: number, y: number, z: number): Piece[] => [-0.036, 0, 0.036].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.1, y - 0.05, z + 0.05], r: 0.024 }, color: SKIN, mirror: true, outline: 0.5,
}));
const claws = (x: number, y: number, z: number): Piece[] => [-0.04, 0, 0.04].map((dx): Piece => ({
  on: 'legL', shape: { type: 'ellipsoid', r: [0.024, 0.026, 0.026], segs: [8, 6] }, pos: [x + dx, y, z], color: SKIN, mirror: true, outline: 0.5,
}));

export default {
  temperament: 'dry',
  size: 1.05,
  char: {
    maxRotation: 0.9, rhythm: 1.1, breathe: 0.022, hands: 'hand',
    listen: { lean: 0.08, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0.35, brow: 0 },
    // Flexes both arms and huffs.
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const e = envelope(u, 0, 0.25, 0.75, 1), squeeze = Math.sin(u * 30) * envelope(u, 0.3, 0.35, 0.65, 0.7);
        for (const b of p.arm) { b.raise += 1.1 * e; b.forward += 0.2 * e; b.elbow += 1.6 * e + 0.1 * squeeze; }
        p.breathe += 0.03 * e; p.nod -= 0.08 * e; p.eyelid = Math.max(p.eyelid, 0.55 * e);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.38, 0.02] },
    armL: { parent: 'torso', on: [0.22, 0.34, 0.02], mirror: true },
    forearmL: { parent: 'armL', on: [0.3, 0.18, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.15, 0.3], mirror: true },
    legL: { parent: null, on: [0.14, 0.08, 0.3], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.5, 0.22], t: [0.36, 0.24], eyebrow: { center: C, r: R }, paint: face },
  pieces: [
    // A wide head stuck to the body, a heavy brow, pointed ears and tusks.
    { on: 'head', shape: { type: 'ellipsoid', r: R }, pos: C, color: SKIN },
    // The brow above the eyes, as in the sheet: lower, from the room's camera it covered them like a mask.
    { on: 'head', shape: { type: 'capsule', from: [-0.13, 0.625, 0.185], a: [0.13, 0.625, 0.185], r: 0.043 }, color: BROW, outline: 0.35 },
    { on: 'head', shape: { type: 'extrusion', outline: [[0, -0.05], [0.16, 0.05], [0.02, 0.06]], depth: 0.02, bevel: 0.008 }, pos: [0.225, 0.53, 0.0], rot: [0, -20, 0], color: SKIN, mirror: true },
    { on: 'head', shape: { type: 'extrusion', outline: [[0.02, -0.02], [0.12, 0.04], [0.03, 0.045]], depth: 0.006 }, pos: [0.235, 0.53, 0.012], rot: [0, -20, 0], color: EAR, mirror: true, outline: 0 },
    { on: 'head', shape: { type: 'capsule', from: [0.1, 0.42, 0.225], a: [0.105, 0.5, 0.24], r: 0.02, r2: 0.005 }, color: BONE, mirror: true, outline: 0.6 },

    // Barrel body with a belly, no neck.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.23, 0.23, 0.19] }, pos: [0, 0.22, 0], color: SKIN },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.17, 0.12, 0.16] }, pos: [0, 0.4, 0.01], color: SKIN, outline: 0 },

    // Thick arms with big three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.22, 0.34, 0.02], a: [0.3, 0.18, 0.1], r: 0.068 }, color: SKIN, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.3, 0.18, 0.1], a: [0.17, 0.15, 0.28], r: 0.06 }, color: SKIN, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.072, 0.05, 0.068] }, pos: [0.17, 0.15, 0.31], color: SKIN, mirror: true },
    ...fingers(0.17, 0.14, 0.32),

    // Short, thick legs with wide three-toed feet. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.08, 0.06], a: [0.14, 0.08, 0.3], r: 0.09 }, color: SKIN, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.14, 0.08, 0.3], a: [0.15, -0.18, 0.31], r: 0.085 }, color: SKIN, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.1, 0.05, 0.11] }, pos: [0.15, -0.22, 0.34], color: SKIN, mirror: true },
    ...claws(0.15, -0.235, 0.44),
  ],
} satisfies Description;
