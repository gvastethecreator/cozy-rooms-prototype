// Chickenfish: a raw chicken squatting with a fish face peeking out of a skin hood, staring.
// Reference: assets/characters/chickenfish/source.webp. Hips at the origin; the builder lifts it to the common height.
import type { Description, Piece } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const SKIN = '#f2a08c', DARK_SKIN = '#df8774', FISH = '#5d5a42', LIP = '#bcae8c', LEG = '#f1bf4c', SCALE = '#c9c6bb';

const style: FaceStyle = {
  skin: FISH, stroke: 0.05,
  eyes: { x: 0.32, y: 0.34, r: [0.12, 0.12], white: '#e9d68e', pupil: 0.42 },
  mouth: { y: 0.72, width: 0.4, smile: -0.55, interior: '#5a2026', tongue: '#e48a8a' },
};

/** The fish face: an olive oval with spots, eyes on the sides and a droopy mouth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  g.fillStyle = FISH;
  g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3a3828';
  for (const [x, y] of [[0.3, 0.12], [0.45, 0.08], [0.6, 0.13], [0.7, 0.22], [0.25, 0.22], [0.4, 0.2], [0.55, 0.24], [0.5, 0.38], [0.16, 0.45], [0.84, 0.45], [0.2, 0.6], [0.8, 0.6]])
    { g.beginPath(); g.arc(x * w, y * h, w * 0.018, 0, Math.PI * 2); g.fill(); }
  // Thick lips behind the mouth stroke.
  if (e.mouth <= 0.05 || e.status === 'away') {
    g.strokeStyle = LIP; g.lineWidth = w * 0.13; g.lineCap = 'round';
    const s = e.status === 'listen' ? -0.05 : -0.55, m = w * 0.21;
    g.beginPath(); g.moveTo(w / 2 - m, h * 0.72); g.quadraticCurveTo(w / 2, h * 0.72 + s * m * 0.8, w / 2 + m, h * 0.72); g.stroke();
  }
  paintFace(style, g, w, h, e);
}

const fingers = (x: number, y: number, z: number): Piece[] => [0.03, 0, -0.03].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.2, y - 0.05, z + 0.05], r: 0.02 }, color: SKIN, mirror: true, outline: 0.6,
}));
const claws = (x: number, y: number, z: number): Piece[] => [-35, 0, 35].map((a): Piece => {
  const r = (a * Math.PI) / 180;
  return { on: 'legL', shape: { type: 'capsule', from: [x, y, z], a: [x + Math.sin(r) * 0.08, y - 0.01, z + Math.cos(r) * 0.08], r: 0.022 }, color: LEG, mirror: true, outline: 0.7 };
});

export default {
  size: 1.05,
  char: {
    maxRotation: 0.55, rhythm: 1.0, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.04, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // Opens and closes its mouth like a fish out of water, still staring.
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const e = envelope(u, 0, 0.1, 0.85, 1);
        p.mouth = Math.max(p.mouth, e * (0.5 + 0.5 * Math.sin(u * Math.PI * 8 - Math.PI / 2)) * 0.5);
        p.nod += 0.04 * e;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.53, 0.24], t: [0.26, 0.3], eyebrow: { center: [0, 0.53, 0.1], r: [0.13, 0.15, 0.15] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.4, 0.02] },
    armL: { parent: 'torso', on: [0.2, 0.33, 0.02], mirror: true },
    forearmL: { parent: 'armL', on: [0.28, 0.17, 0.08], mirror: true },
    handL: { parent: 'forearmL', on: [0.22, 0.1, 0.24], mirror: true },
    legL: { parent: null, on: [0.22, 0.06, 0.24], mirror: true },
  },
  pieces: [
    // Raw chicken body: a big belly and skin folds.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.25, 0.25, 0.21] }, pos: [0, 0.2, 0], color: SKIN },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.19, 0.15, 0.12] }, pos: [0, 0.16, 0.1], color: SKIN, outline: 0 },
    ...[0.12, 0.2, 0.28].map((y): Piece => ({ on: 'torso', shape: { type: 'torus', R: 0.06, r: 0.009, arc: Math.PI }, pos: [0, y, 0.2 - Math.abs(y - 0.18) * 0.3], rot: [0, 0, 180], esc: [1, 0.35, 1], color: DARK_SKIN, outline: 0 })),
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.15, 0.1, 0.13] }, pos: [0, 0.38, 0.0], color: SKIN, outline: 0 },

    // Skin hood with the fish head inside; the nape with its fin peeks out at the back.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.165, 0.19, 0.17] }, pos: [0, 0.55, 0.0], color: SKIN },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.13, 0.15, 0.15] }, pos: [0, 0.53, 0.1], color: FISH, outline: 0.6 },
    { on: 'head', shape: { type: 'torus', R: 0.13, r: 0.03 }, pos: [0, 0.54, 0.15], esc: [0.97, 1.1, 1], rot: [-6, 0, 0], color: SKIN, outline: 0.7 },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.09, 0.11, 0.05] }, pos: [0, 0.57, -0.145], color: FISH, outline: 0.6 },
    { on: 'head', shape: { type: 'extrusion', outline: [[0, -0.06], [0.022, 0], [0, 0.06], [-0.022, 0]], depth: 0.01 }, pos: [0, 0.57, -0.19], rot: [0, 0, 18], color: SCALE, outline: 0.6 },

    // Thick arms with the hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.33, 0.02], a: [0.28, 0.17, 0.08], r: 0.065 }, color: SKIN, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.28, 0.17, 0.08], a: [0.22, 0.11, 0.23], r: 0.055 }, color: SKIN, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.066, 0.04, 0.062] }, pos: [0.21, 0.1, 0.26], color: SKIN, mirror: true },
    ...fingers(0.205, 0.09, 0.27),

    // Squatting: fat thighs spread out (on the root) and yellow chicken feet with rings.
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.07, 0.04], a: [0.21, 0.07, 0.22], r: 0.1 }, color: SKIN, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.22, 0.02, 0.25], a: [0.22, -0.22, 0.26], r: 0.036 }, color: LEG, mirror: true },
    ...[-0.04, -0.09, -0.14].map((y): Piece => ({ on: 'legL', shape: { type: 'cylinder', r: [0.04, 0.04], h: 0.008 }, pos: [0.22, y, 0.255], color: '#d9a43a', mirror: true, outline: 0 })),
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.04, 0.03, 0.04] }, pos: [0.22, -0.23, 0.27], color: LEG, mirror: true },
    ...claws(0.22, -0.235, 0.27),
    { on: 'legL', shape: { type: 'capsule', from: [0.22, -0.235, 0.26], a: [0.22, -0.24, 0.21], r: 0.018 }, color: LEG, mirror: true, outline: 0.6 },
  ],
} satisfies Description;
