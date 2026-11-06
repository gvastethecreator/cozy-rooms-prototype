// Blue Germ: a round blue microbe full of little balls, white cartoon gloves and red sneakers; an angry
// face and, when talking, it shouts with a huge mouth. Reference: assets/characters/blue-germ/source.webp. Hips at the
// origin. The whole ball is the head.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const BLUE = '#1f8fdc', BEAD = '#2ea3f0', WHITE = '#f6f6f2', RED = '#e0262e', INK = '#141418';
const C: V3 = [0, 0.33, 0], R = 0.27;

const STYLE: FaceStyle = {
  skin: BLUE, stroke: 0.028,
  eyes: { x: 0.18, y: 0.34, r: [0.155, 0.165], pupil: 0.48 },
  brows: { y: 0.12, length: 0.3, thickness: 0.06, angle: 0.55 },
};

/** Angry eyes with a wrinkled frown; a crooked smile; when talking, it shouts: a huge mouth with teeth and a red tongue. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const listen = e.status === 'listen', asleep = e.status === 'away';
  // When listening it relaxes: arched brows instead of angry ones.
  paintFace(listen ? { ...STYLE, brows: { ...STYLE.brows!, angle: -0.25 } } : STYLE, g, w, h, { ...e, brow: listen ? 0.4 : e.brow });
  g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round';
  if (!listen && !asleep) {
    // Frown wrinkles between the eyes.
    g.lineWidth = w * 0.014;
    for (const dx of [-0.03, 0, 0.03]) { g.beginPath(); g.moveTo(w / 2 + dx * w, h * 0.12); g.lineTo(w / 2 + dx * w * 1.3, h * 0.2); g.stroke(); }
  }
  const cx = w / 2, y = h * 0.66, m = w * 0.2;
  g.lineWidth = w * 0.028;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.1 + 0.24 * e.mouth), width = m * (0.85 + 0.25 * e.mouth);
    g.beginPath(); g.ellipse(cx, y + height * 0.3, width, height, 0, 0, Math.PI * 2);
    g.fillStyle = '#1a0a0c'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#e8324a'; g.beginPath(); g.ellipse(cx, y + height * 1.15, width * 0.75, height * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = WHITE;
    g.beginPath();
    for (let k = 0; k <= 8; k++) g.lineTo(cx - width + (k / 8) * width * 2, y + height * 0.3 - height + (k % 2 ? height * 0.35 : 0));
    g.lineTo(cx + width, y - height); g.lineTo(cx - width, y - height); g.fill();
    g.restore(); g.stroke();
  } else {
    const k = asleep ? 0.45 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y - h * 0.02); g.quadraticCurveTo(cx, y + h * 0.1 * k, cx + m * k, y - h * 0.04 * k); g.stroke();
  }
}

/** Little balls spread over the ball (Fibonacci spiral), except where the face goes. */
const beads: Piece[] = Array.from({ length: 26 }, (_, i): Piece | null => {
  const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.35 && d[1] > -0.6 && d[1] < 0.75) return null;
  if (d[1] < -0.85) return null;
  const t = i % 3 ? 0.042 : 0.05;
  return { on: 'head', shape: { type: 'ellipsoid', r: [t, t, t], segs: [10, 7] }, pos: [C[0] + d[0] * R * 0.98, C[1] + d[1] * R * 0.98, C[2] + d[2] * R * 0.98], color: BEAD, outline: 0.6 };
}).filter((p): p is Piece => p !== null);
/** Cartoon glove: a round hand, three chubby fingers and the rolled cuff. */
const glove = (x: number, y: number, z: number): Piece[] => [
  { on: 'handL', shape: { type: 'ellipsoid', r: [0.06, 0.045, 0.06] }, pos: [x, y, z], color: WHITE, mirror: true },
  ...[-0.03, 0, 0.03].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [x + dx, y - 0.005, z + 0.035], a: [x + dx * 1.15, y - 0.05, z + 0.06], r: 0.022 }, color: WHITE, mirror: true, outline: 0.6 })),
  { on: 'handL', shape: { type: 'torus', R: 0.035, r: 0.018 }, pos: [x + 0.01, y + 0.04, z - 0.04], rot: [70, 0, 0], color: WHITE, mirror: true, outline: 0.7 },
];

export default {
  family: 'ball', temperament: 'live',
  char: {
    maxRotation: 1.2, rhythm: 1.9, breathe: 0.025, hands: 'hand',
    listen: { lean: 0.14, eyelid: 0.5, brow: 0.4 },
    rest: { eyelid: 0.15, brow: -0.3 },
    // Tantrum: it puffs up, shakes with rage and shouts for a moment.
    ownGesture: {
      duration: 1.4,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.75, 1), shout = envelope(u, 0.35, 0.45, 0.7, 0.85);
        p.breathe += 0.05 * e; p.side += 0.04 * Math.sin(u * 80) * e; p.brow -= 0.6 * e;
        p.mouth = Math.max(p.mouth, shout); p.tilt += 0.08 * shout; p.bounce += 0.015 * shout;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.08, 0] },
    armL: { parent: 'torso', on: [0.2, 0.22, 0.08], mirror: true },
    forearmL: { parent: 'armL', on: [0.25, 0.1, 0.16], mirror: true },
    handL: { parent: 'forearmL', on: [0.14, 0.05, 0.27], mirror: true },
    legL: { parent: null, on: [0.13, 0.03, 0.27], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.35, 0.2], t: [0.42, 0.34], eyebrow: { center: C, r: [R, R, R] }, paint: face },
  pieces: [
    { on: 'head', shape: { type: 'ellipsoid', r: [R, R, R], segs: [22, 14] }, pos: C, color: BLUE },
    ...beads,

    // Thin little arms and white gloves on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.22, 0.08], a: [0.25, 0.1, 0.16], r: 0.022 }, color: BLUE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.25, 0.1, 0.16], a: [0.14, 0.06, 0.26], r: 0.022 }, color: BLUE, mirror: true },
    ...glove(0.14, 0.06, 0.28),

    // Little blue legs and red sneakers with white toe caps and soles. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.08, 0.05, 0.1], a: [0.13, 0.03, 0.27], r: 0.024 }, color: BLUE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.13, 0.03, 0.27], a: [0.14, -0.2, 0.28], r: 0.022 }, color: BLUE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.06, 0.095] }, pos: [0.145, -0.215, 0.3], color: RED, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.064, 0.044, 0.055] }, pos: [0.145, -0.235, 0.37], color: WHITE, mirror: true, outline: 0.6 },
    { on: 'legL', shape: { type: 'box', t: [0.14, 0.024, 0.21], radio: 0.01 }, pos: [0.145, -0.262, 0.315], color: WHITE, mirror: true, outline: 0.6 },
  ],
} satisfies Description;
