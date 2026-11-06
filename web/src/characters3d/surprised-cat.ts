// Surprised Cat: a chubby gray cat sitting like a person, with huge surprised eyes and a little «:3» mouth.
// Reference: assets/characters/surprised-cat/source.webp. Hips at the origin; the builder lifts it to the common height.
import type { Description, Piece } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const GRAY = '#9e9ea4', PINK = '#f19ab4', SNOUT = '#efe9e4', INK = '#141418';

const style: FaceStyle = {
  skin: GRAY, stroke: 0.03,
  eyes: { x: 0.205, y: 0.4, r: [0.145, 0.15], white: '#e7a63c', pupil: 0.58 },
};

/** White muzzle, amber eyes, pink nose and the mouth: «:3» at rest, an «o» when talking. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const cx = w / 2, ny = h * 0.64;
  g.fillStyle = SNOUT;
  g.beginPath(); g.ellipse(cx, h * 0.76, w * 0.17, h * 0.17, 0, 0, Math.PI * 2); g.fill();
  paintFace(style, g, w, h, e);
  g.fillStyle = PINK; g.strokeStyle = INK; g.lineWidth = w * 0.02; g.lineJoin = g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - w * 0.035, ny - h * 0.03); g.lineTo(cx + w * 0.035, ny - h * 0.03); g.lineTo(cx, ny + h * 0.02); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = w * 0.025;
  if (e.mouth > 0.05 && e.status !== 'away') {
    const r = w * (0.04 + e.mouth * 0.05);
    g.fillStyle = '#8c2a3e'; g.beginPath(); g.ellipse(cx, ny + h * 0.05 + r, r * 0.85, r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = PINK; g.beginPath(); g.ellipse(cx, ny + h * 0.05 + r * 1.5, r * 0.55, r * 0.4, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.beginPath(); g.moveTo(cx, ny + h * 0.02); g.lineTo(cx, ny + h * 0.07);
    const k = e.status === 'away' ? 0.6 : 1;
    for (const l of [-1, 1]) { g.moveTo(cx, ny + h * 0.07); g.quadraticCurveTo(cx + l * w * 0.04 * k, ny + h * 0.13, cx + l * w * 0.08 * k, ny + h * 0.05); }
    g.stroke();
  }
}

const fingers = (x: number, y: number, z: number): Piece[] => [0.024, 0, -0.024].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.02, z + 0.04], r: 0.017 }, color: GRAY, mirror: true, outline: 0.5,
}));

export default {
  temperament: 'live',
  char: {
    maxRotation: 1.1, rhythm: 1.5, breathe: 0.022, hands: 'hand',
    listen: { lean: 0.1, eyelid: 0.42, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // Something startles it: it jumps, opens its mouth wider and looks to the side.
    ownGesture: {
      duration: 1.3,
      move(u, p) {
        const e = envelope(u, 0, 0.08, 0.6, 1);
        p.bounce += 0.04 * e; p.mouth = Math.max(p.mouth, 0.6 * e); p.tilt -= 0.06 * e; p.gaze += 0.8 * e;
        p.arm[0].raise += 0.35 * e; p.arm[1].raise += 0.35 * e;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.535, 0.2], t: [0.38, 0.29], eyebrow: { center: [0, 0.55, 0.02], r: [0.235, 0.2, 0.2] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.38, 0.02] },
    armL: { parent: 'torso', on: [0.21, 0.3, 0.06], mirror: true },
    forearmL: { parent: 'armL', on: [0.245, 0.17, 0.14], mirror: true },
    handL: { parent: 'forearmL', on: [0.15, 0.12, 0.24], mirror: true },
    legL: { parent: null, on: [0.1, 0.05, 0.22], mirror: true },
  },
  chains: [
    // A little tail that curls at the back.
    { name: 'tail', on: 'torso', points: [[0, 0.08, -0.15], [0.02, 0.05, -0.25], [0.05, 0.11, -0.3], [0.03, 0.17, -0.27]], r: [0.04, 0.032], color: GRAY, moves: { type: 'wave', amplitude: 0.25, rhythm: 1.6 } },
  ],
  pieces: [
    // Pear-shaped body, with the belly forward.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.26, 0.225, 0.215] }, pos: [0, 0.18, 0], color: GRAY },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.2, 0.16, 0.12] }, pos: [0, 0.14, 0.11], color: GRAY, outline: 0 },

    // Big round head with pointed ears, pink inside.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.235, 0.2, 0.2] }, pos: [0, 0.55, 0.02], color: GRAY },
    { on: 'head', shape: { type: 'capsule', from: [0.12, 0.66, 0.0], a: [0.19, 0.8, -0.01], r: 0.088, r2: 0.01 }, color: GRAY, mirror: true },
    { on: 'head', shape: { type: 'capsule', from: [0.13, 0.675, 0.045], a: [0.18, 0.775, 0.025], r: 0.05, r2: 0.005 }, color: PINK, mirror: true, outline: 0 },

    // Little arms on the belly and the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.21, 0.3, 0.06], a: [0.245, 0.17, 0.14], r: 0.048 }, color: GRAY, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.245, 0.17, 0.14], a: [0.15, 0.12, 0.24], r: 0.045 }, color: GRAY, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.055, 0.038, 0.052] }, pos: [0.145, 0.115, 0.26], color: GRAY, mirror: true },
    ...fingers(0.14, 0.11, 0.27),

    // Short legs with round feet. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.06, 0.03], a: [0.11, 0.05, 0.22], r: 0.085 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.1, 0.05, 0.22], a: [0.1, -0.15, 0.24], r: 0.066 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.045, 0.088] }, pos: [0.1, -0.18, 0.27], color: GRAY, mirror: true },
    ...[-0.022, 0.022].map((dx): Piece => ({ on: 'legL', shape: { type: 'capsule', from: [0.1 + dx, -0.17, 0.335], a: [0.1 + dx, -0.19, 0.355], r: 0.004 }, color: INK, mirror: true, outline: 0 })),
  ],
} satisfies Description;
