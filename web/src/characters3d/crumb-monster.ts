// Crumb Monster: a golden, lumpy crumb with one big eye, one small eye and a toothy mouth.
// Reference: assets/characters/crumb-monster/source.webp. Hips at the origin. The whole crumb is the head.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const CRUMB = '#e9a43a', LEGS = '#f0b04a', POINT = '#a8631c', INK = '#141418';
const C: V3 = [0, 0.33, 0], R: V3 = [0.26, 0.27, 0.22];

const EYES: FaceStyle = { skin: CRUMB, stroke: 0.03, eyes: [
  { x: 0.2, y: 0.36, r: [0.15, 0.16], white: '#fbf3dc', iris: '#3a2410', pupil: 0.42 },  // its left, the big one
  { x: 0.2, y: 0.42, r: [0.06, 0.065], white: '#fbf3dc', iris: '#3a2410', pupil: 0.5 }, // its right, the small one
] };

/** One big eye (its left), one small one, painted crumbs around and the mouth: a closed smile or teeth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  g.strokeStyle = POINT; g.lineWidth = w * 0.02; g.lineCap = 'round';
  for (const [x, y, a] of [[0.12, 0.15, 0.3], [0.85, 0.12, 2], [0.1, 0.62, 1.2], [0.9, 0.7, 3], [0.3, 0.95, 4], [0.72, 0.95, 5.2]]) {
    g.beginPath(); g.arc(x * w, y * h, w * 0.03, a, a + 4); g.stroke();
  }
  paintFace(EYES, g, w, h, e);
  const cx = w / 2, y = h * 0.72, m = w * 0.17;
  g.strokeStyle = INK; g.lineWidth = w * 0.03; g.lineJoin = 'round';
  if (e.mouth > 0.05 && e.status !== 'away') {
    const height = h * (0.08 + 0.2 * e.mouth);
    g.beginPath(); g.ellipse(cx, y + height * 0.3, m * 1.25, height, 0, 0, Math.PI * 2);
    g.fillStyle = '#4a1e0c'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#fff6dc';
    for (const [y0, s] of [[y + height * 0.3 - height, 1], [y + height * 0.3 + height, -1]] as const) {
      g.beginPath();
      for (let k = 0; k <= 6; k++) g.lineTo(cx - m * 1.25 + (k / 6) * m * 2.5, y0 + (k % 2 ? s * height * 0.55 : 0));
      g.lineTo(cx + m * 1.3, y0 - s * 4); g.lineTo(cx - m * 1.3, y0 - s * 4); g.fill();
    }
    g.restore(); g.stroke();
  } else {
    const s = e.status === 'listen' ? 1.3 : e.status === 'away' ? 0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y + h * 0.1 * s, cx + m, y); g.stroke();
  }
}

/** Lumps spread over the crumb (Fibonacci spiral), except where the face goes. */
const lumps: Piece[] = Array.from({ length: 34 }, (_, i): Piece | null => {
  const y = 1 - (2 * (i + 0.5)) / 34, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.45 && d[1] > -0.75) return null;
  const t = 0.05 + (i % 3) * 0.008;
  return { on: 'head', shape: { type: 'ellipsoid', r: [t, t, t], segs: [9, 6] }, pos: [C[0] + d[0] * R[0] * 0.9, C[1] + d[1] * R[1] * 0.9, C[2] + d[2] * R[2] * 0.9], color: CRUMB, outline: 0.7 };
}).filter((p): p is Piece => p !== null);
/** Toasted specks on the back and the sides. */
const points: Piece[] = Array.from({ length: 14 }, (_, i): Piece => {
  const a = Math.PI * 0.65 + i * 0.52, y = 0.12 + ((i * 7) % 11) / 11 * 0.4;
  const k = Math.sqrt(Math.max(0, 1 - ((y - C[1]) / R[1]) ** 2));
  return { on: 'head', shape: { type: 'ellipsoid', r: [0.014, 0.014, 0.008], segs: [6, 4] }, pos: [Math.cos(a) * R[0] * k * 1.06, y + 0.12, Math.sin(a) * R[2] * k * 1.06], color: POINT, outline: 0 };
});

export default {
  family: 'soft',
  char: {
    maxRotation: 1.0, rhythm: 1.5, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.14, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0.05, brow: 0 },
    // It shakes like a cookie: trembles all over and settles with a little hop.
    ownGesture: {
      duration: 1.4,
      move(u, p) {
        const e = envelope(u, 0, 0.1, 0.7, 0.85), jump = envelope(u, 0.72, 0.8, 0.85, 0.95);
        p.side += 0.07 * Math.sin(u * 70) * e; p.headRotation += 0.12 * Math.sin(u * 55) * e;
        p.eyelid = Math.max(p.eyelid, 0.8 * e); p.bounce += 0.035 * jump;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.12, 0] },
    armL: { parent: 'torso', on: [0.2, 0.2, 0.05], mirror: true },
    forearmL: { parent: 'armL', on: [0.26, 0.11, 0.13], mirror: true },
    handL: { parent: 'forearmL', on: [0.15, 0.08, 0.24], mirror: true },
    legL: { parent: null, on: [0.14, 0.04, 0.24], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.36, 0.17], t: [0.4, 0.34], eyebrow: { center: C, r: R }, paint: face },
  pieces: [
    // Crumb with a point on top, like a lumpy drop.
    { on: 'head', shape: { type: 'ellipsoid', r: R }, pos: C, color: CRUMB },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.15, 0.16, 0.13] }, pos: [0, 0.53, -0.01], color: CRUMB },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.065, 0.075, 0.06], segs: [10, 7] }, pos: [0, 0.665, -0.01], color: CRUMB, outline: 0.8 },
    ...lumps, ...points,

    // Thin little arms and legs, three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.2, 0.05], a: [0.26, 0.11, 0.13], r: 0.026 }, color: LEGS, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.26, 0.11, 0.13], a: [0.15, 0.08, 0.24], r: 0.025 }, color: LEGS, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.042, 0.026, 0.04] }, pos: [0.145, 0.08, 0.255], color: LEGS, mirror: true },
    ...[-0.022, 0.003, 0.028].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [0.145 + dx, 0.075, 0.27], a: [0.145 + dx, 0.045, 0.29], r: 0.012 }, color: LEGS, mirror: true, outline: 0.5 })),
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.05, 0.03], a: [0.14, 0.04, 0.24], r: 0.034 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.14, 0.04, 0.24], a: [0.15, -0.22, 0.25], r: 0.03 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.05, 0.026, 0.075] }, pos: [0.16, -0.24, 0.28], color: LEGS, mirror: true },
  ],
} satisfies Description;
