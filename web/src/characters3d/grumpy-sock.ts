// Grumpy Sock: a tall, dirty sock with a ribbed cuff on top, green and brown stains, a darned heel and an
// angry face; when talking, a mouth full of teeth. Reference: assets/characters/grumpy-sock/source.webp.
// Hips at the origin. The upper leg of the sock (face and cuff) is the head; the sock's foot, the torso.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const FABRIC = '#a8845c', DARK = '#7a5634', FIST = '#9a8268', SKIN = '#cbad86', GREEN = '#7d8a3a', BROWN = '#a36f3c', INK = '#141418';

const STYLE: FaceStyle = {
  skin: FABRIC, stroke: 0.03,
  eyes: { x: 0.21, y: 0.34, r: [0.145, 0.11], white: '#fbf6e6', pupil: 0.5 },
  brows: { y: 0.16, length: 0.3, thickness: 0.07, angle: 0.5 },
};

/** Angry eyes, a downturned mouth; when talking, a black mouth with jagged teeth; when listening, a sideways smile. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  // Fabric wrinkles around the face.
  g.strokeStyle = DARK; g.lineWidth = w * 0.018; g.lineCap = 'round';
  for (const [x, y] of [[0.1, 0.62], [0.88, 0.58], [0.12, 0.8], [0.86, 0.82]]) { g.beginPath(); g.arc(x * w, y * h, w * 0.06, 3.6, 5.6); g.stroke(); }
  paintFace(STYLE, g, w, h, e);
  const cx = w / 2, y = h * 0.68, m = w * 0.2;
  g.strokeStyle = INK; g.lineWidth = w * 0.03; g.lineJoin = 'round';
  if (e.mouth > 0.05 && e.status !== 'away') {
    const height = h * (0.07 + 0.18 * e.mouth);
    g.beginPath(); g.ellipse(cx, y + height * 0.3, m * 1.2, height, 0, 0, Math.PI * 2);
    g.fillStyle = '#2a1410'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#fbf6e6';
    for (const [y0, s] of [[y + height * 0.3 - height, 1], [y + height * 0.3 + height, -1]] as const) {
      g.beginPath();
      for (let k = 0; k <= 8; k++) g.lineTo(cx - m * 1.2 + (k / 8) * m * 2.4, y0 + (k % 2 ? s * height * 0.6 : 0));
      g.lineTo(cx + m * 1.3, y0 - s * 4); g.lineTo(cx - m * 1.3, y0 - s * 4); g.fill();
    }
    g.restore(); g.stroke();
  } else if (e.status === 'listen') {
    g.beginPath(); g.moveTo(cx - m * 0.8, y - h * 0.01); g.quadraticCurveTo(cx, y + h * 0.07, cx + m * 0.9, y - h * 0.05); g.stroke();
  } else {
    const k = e.status === 'away' ? 0.5 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y + h * 0.05 * k); g.quadraticCurveTo(cx, y - h * 0.07 * k, cx + m * k, y + h * 0.05 * k); g.stroke();
  }
}

/** A flat stain stuck to the fabric, without an outline: `a` is the angle around the leg (0 = front). */
const blotch = (on: string, a: number, y: number, r: number, color: string, radio: number): Piece => ({
  on, shape: { type: 'ellipsoid', r: [r, r * 0.8, 0.012], segs: [10, 6] }, pos: [Math.sin(a) * radio, y, Math.cos(a) * radio] as V3, rot: [0, (a * 180) / Math.PI, 0], color, outline: 0,
});
const fingers = (x: number, y: number, z: number): Piece[] => [-0.02, 0, 0.02].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx * 0.5, y, z], a: [x + dx * 1.1, y - 0.03, z + 0.035], r: 0.011 }, color: SKIN, mirror: true, outline: 0.5,
}));

export default {
  family: 'soft', temperament: 'dry',
  size: 1.15,
  char: {
    maxRotation: 1.0, rhythm: 1.4, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.12, eyelid: 0.5, brow: -0.6 },
    rest: { eyelid: 0.15, brow: -0.2 },
    // Shakes its head, grumbling, with its mouth half open.
    ownGesture: {
      duration: 1.5,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.8, 1);
        p.headRotation += 0.3 * Math.sin(u * Math.PI * 6) * e; p.brow -= 0.5 * e;
        p.mouth = Math.max(p.mouth, 0.25 * Math.abs(Math.sin(u * 30)) * e); p.tilt += 0.04 * e;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.36, -0.01] },
    armL: { parent: 'torso', on: [0.16, 0.32, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.21, 0.17, 0.05], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.1, 0.24], mirror: true },
    legL: { parent: null, on: [0.11, 0.05, 0.25], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.5, 0.16], t: [0.31, 0.28], eyebrow: { center: [0, 0.5, -0.01], r: [0.178, 0.3, 0.178] }, paint: face },
  pieces: [
    // The sock's foot: a leg that widens at the bottom and the dark toe resting on the seat.
    { on: 'torso', shape: { type: 'lathe', profile: [[0, -0.01], [0.16, 0], [0.19, 0.06], [0.185, 0.18], [0.17, 0.32], [0.16, 0.4], [0, 0.42]] }, pos: [0, 0.02, -0.01], color: FABRIC },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.17, 0.09, 0.17] }, pos: [0, 0.07, 0.08], color: DARK },
    // Darned heel, at the back.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.13, 0.1, 0.05] }, pos: [0, 0.1, -0.16], rot: [10, 0, 0], color: DARK, outline: 0 },
    blotch('torso', -0.5, 0.29, 0.065, GREEN, 0.175), blotch('torso', 0.6, 0.26, 0.055, BROWN, 0.178), blotch('torso', 2.7, 0.22, 0.065, GREEN, 0.188),
    blotch('torso', -2.4, 0.33, 0.06, BROWN, 0.17), blotch('torso', 1.6, 0.2, 0.055, BROWN, 0.188),

    // The upper leg with the face, the ribbed cuff and the dark hole.
    { on: 'head', shape: { type: 'lathe', profile: [[0.14, 0.33], [0.162, 0.4], [0.172, 0.5], [0.172, 0.6], [0.175, 0.64], [0.15, 0.66]] }, pos: [0, 0, -0.01], color: FABRIC },
    { on: 'head', shape: { type: 'lathe', profile: [[0.16, 0.62], [0.195, 0.63], [0.208, 0.68], [0.206, 0.73], [0.19, 0.75], [0.165, 0.745], [0.16, 0.7]], segs: 20 }, pos: [0, 0, -0.01], color: FIST },
    { on: 'head', shape: { type: 'cylinder', r: [0.165, 0.165], h: 0.01, segs: 16 }, pos: [0, 0.725, -0.01], color: '#3b2a1c', outline: 0 },
    // The cuff's ribs: dark and wide enough to read from the room (thin and almost the cuff's color, they were lost).
    ...Array.from({ length: 16 }, (_, k): Piece => {
      const a = (k / 16) * Math.PI * 2;
      return { on: 'head', shape: { type: 'box', t: [0.016, 0.1, 0.012], radio: 0 }, pos: [Math.sin(a) * 0.205, 0.687, Math.cos(a) * 0.205 - 0.01], rot: [0, (a * 180) / Math.PI, 0], color: '#6a553f', outline: 0 };
    }),
    blotch('head', 2.2, 0.52, 0.06, GREEN, 0.178), blotch('head', -2.0, 0.58, 0.055, BROWN, 0.178), blotch('head', 3.1, 0.45, 0.055, BROWN, 0.175),

    // Noodle arms and legs, hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.16, 0.32, 0], a: [0.21, 0.17, 0.05], r: 0.02 }, color: SKIN, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.21, 0.17, 0.05], a: [0.13, 0.1, 0.24], r: 0.019 }, color: SKIN, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.036, 0.022, 0.034] }, pos: [0.13, 0.1, 0.25], color: SKIN, mirror: true },
    ...fingers(0.13, 0.095, 0.265),
    { on: 'root', shape: { type: 'capsule', from: [0.09, 0.05, 0.08], a: [0.11, 0.05, 0.25], r: 0.024 }, color: SKIN, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.11, 0.05, 0.25], a: [0.12, -0.25, 0.26], r: 0.021 }, color: SKIN, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.04, 0.022, 0.06] }, pos: [0.125, -0.265, 0.285], color: SKIN, mirror: true },
  ],
} satisfies Description;
