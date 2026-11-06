// Red Baron: a red, wrinkled, hunched creature with a big drooping nose, yellow eyes with dark circles, a belly and warts.
// Reference: assets/characters/red-baron/source.webp. Hips at the origin. The nose is a hanging chain.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const RED = '#d04d41', DARK_RED = '#a83a2b', INK = '#141418';

const EYES: FaceStyle = {
  skin: RED, stroke: 0.028,
  eyes: { x: 0.2, y: 0.36, r: [0.13, 0.1], white: '#f8f967', pupil: 0.38 },
  brows: { y: 0.14, length: 0.24, thickness: 0.022, angle: -0.25 },
};

/** Tired yellow eyes with dark circles, a wrinkled forehead and a drooping mouth under the nose. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, { ...e, eyelid: Math.max(e.eyelid, 0.35) });
  const asleep = e.status === 'away';
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = w * 0.014;
  // Forehead wrinkles and dark circles.
  for (const y of [0.05, 0.09]) { g.beginPath(); g.moveTo(w * 0.3, h * y); g.quadraticCurveTo(w / 2, h * (y - 0.03), w * 0.7, h * y); g.stroke(); }
  for (const l of [-1, 1]) {
    const x = w / 2 + l * w * 0.2;
    g.beginPath(); g.arc(x, h * 0.42, w * 0.11, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.beginPath(); g.arc(x, h * 0.46, w * 0.09, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  }
  const cx = w / 2, y = h * 0.78, m = w * 0.17;
  g.lineWidth = w * 0.024;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + 0.16 * e.mouth);
    g.beginPath(); g.ellipse(cx, y + height * 0.4, m, height, 0, 0, Math.PI * 2);
    g.fillStyle = '#5a1410'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#f0848a'; g.beginPath(); g.ellipse(cx, y + height * 1.1, m * 0.7, height * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    const s = asleep ? 0.5 : e.status === 'listen' ? -0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y + h * 0.04 * s); g.quadraticCurveTo(cx, y - h * 0.05 * s, cx + m, y + h * 0.04 * s); g.stroke();
  }
}

/** Warts over the body (Fibonacci spiral), except under the head: bumps coming out of the skin. */
const C: V3 = [0, 0.24, -0.03], R: V3 = [0.25, 0.26, 0.24];
const N = 46;
const grains: Piece[] = Array.from({ length: N }, (_, i): Piece | null => {
  const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (y > 0.8 || y < -0.75 || (d[2] > 0.45 && y > 0.25)) return null;
  const t = 0.013 + (i % 4) * 0.0045;
  return { on: 'torso', shape: { type: 'ellipsoid', r: [t, t, t], segs: [8, 5] }, pos: [C[0] + d[0] * R[0], C[1] + d[1] * R[1], C[2] + d[2] * R[2]], color: i % 3 ? DARK_RED : RED, outline: 0 };
}).filter((p): p is Piece => p !== null);
/** Skin fold: a line on the ellipsoid (c, r) at height `y`, from `a0` to `a1` degrees (0 = front), sagging `fall` in the middle. */
const fold = (c: V3, r: V3, y: number, a0: number, a1: number, fall: number): Piece => ({
  on: 'torso', color: '#5e1d15', outline: 0,
  shape: { type: 'tube', r: 0.0055, points: Array.from({ length: 9 }, (_, k): V3 => {
    const u = k / 8, a = ((a0 + (a1 - a0) * u) * Math.PI) / 180, yy = y - fall * (1 - (2 * u - 1) ** 2);
    const e = Math.sqrt(Math.max(0, 1 - ((yy - c[1]) / r[1]) ** 2)) * 1.02;
    return [c[0] + r[0] * e * Math.sin(a), yy, c[2] + r[2] * e * Math.cos(a)];
  }) },
});
const BELLY: V3 = [0, 0.14, 0.12], RP: V3 = [0.19, 0.15, 0.13];
const folds: Piece[] = [
  // Sagging chest and the belly, in front; the wrinkled back, behind.
  fold(C, R, 0.34, -55, 55, 0.035), fold(C, R, 0.29, -45, 45, 0.03),
  fold(BELLY, RP, 0.22, -60, 60, 0.02), fold(BELLY, RP, 0.03, -55, 55, -0.025),
  fold(C, R, 0.1, 140, 222, 0.02), fold(C, R, 0.19, 118, 198, -0.015), fold(C, R, 0.27, 165, 242, 0.02), fold(C, R, 0.36, 128, 212, 0.015),
];
/** Warts on the belly and the crown (the face stays clean). */
const lump = (on: string, c: V3, r: V3, d: V3, t: number, color = DARK_RED): Piece => {
  const l = Math.hypot(...d);
  return { on, shape: { type: 'ellipsoid', r: [t, t, t], segs: [8, 5] }, pos: [c[0] + (d[0] / l) * r[0], c[1] + (d[1] / l) * r[1], c[2] + (d[2] / l) * r[2]], color, outline: 0 };
};
const warts: Piece[] = [
  ...([[0.5, 0.3, 0.8], [-0.45, 0.1, 0.9], [0.15, -0.2, 1], [-0.6, -0.35, 0.7], [0.7, -0.1, 0.7], [-0.15, 0.4, 0.9], [0.35, -0.55, 0.75]] as V3[]).map((d, k) => lump('torso', BELLY, RP, d, 0.014 + (k % 3) * 0.004, k % 2 ? RED : DARK_RED)),
  ...([[0.3, 0.9, -0.3], [-0.4, 0.8, -0.4], [0, 0.6, -0.8], [0.7, 0.4, -0.5], [-0.75, 0.3, -0.4], [0.1, 0.95, 0.1]] as V3[]).map((d, k) => lump('head', [0, 0.53, 0.05], [0.18, 0.185, 0.165], d, 0.012 + (k % 2) * 0.004)),
];
/** Loose hairs on the crown. */
const hairs: Piece[] = [[-0.08, 0.02], [-0.03, -0.04], [0.03, 0.0], [0.08, -0.05], [0.0, -0.1]].map(([x, z]): Piece => ({
  on: 'head', shape: { type: 'tube', points: [[x, 0.69, z + 0.04], [x * 1.2, 0.715, z + 0.035], [x * 1.4, 0.73, z + 0.02]], r: 0.004 }, color: INK, outline: 0,
}));
const toes = (on: string, x: number, y: number, z: number, r: number): Piece[] => [-r * 1.3, 0, r * 1.3].map((dx): Piece => ({
  on, shape: { type: 'ellipsoid', r: [r, r, r * 1.2], segs: [10, 6] }, pos: [x + dx, y, z], color: RED, mirror: true, outline: 0.5,
}));

export default {
  temperament: 'slow',
  char: {
    maxRotation: 0.8, rhythm: 1.0, breathe: 0.025, hands: 'hand',
    listen: { lean: 0.1, eyelid: 0.5, brow: 0.3 },
    rest: { eyelid: 0.45, brow: 0 },
    // Sniffs: lifts its head, shakes its nose and sighs.
    ownGesture: {
      duration: 2,
      move(u, p) {
        const smell = envelope(u, 0, 0.15, 0.55, 0.65), sigh = envelope(u, 0.6, 0.7, 0.85, 1);
        p.nod -= 0.2 * smell + 0.08 * Math.sin(u * 40) * smell; p.eyelid = Math.max(p.eyelid, 0.7 * smell);
        p.breathe += 0.05 * sigh; p.nod += 0.12 * sigh; p.mouth = Math.max(p.mouth, 0.3 * sigh);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0.03, 0] },
    head: { parent: 'torso', on: [0, 0.4, 0.06] },
    armL: { parent: 'torso', on: [0.17, 0.36, 0.04], mirror: true },
    forearmL: { parent: 'armL', on: [0.25, 0.17, 0.08], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.1, 0.25], mirror: true },
    legL: { parent: null, on: [0.15, 0.06, 0.25], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.55, 0.19], t: [0.34, 0.28], eyebrow: { center: [0, 0.53, 0.05], r: [0.18, 0.185, 0.165] }, paint: face },
  chains: [
    // A long big nose that sticks out and droops; it wobbles when the head moves.
    { name: 'nose', on: 'head', points: [[0, 0.54, 0.2], [0, 0.53, 0.27], [0, 0.48, 0.31], [0, 0.43, 0.31]], r: [0.034, 0.03], color: RED, outline: 0.8, moves: { type: 'hang', amplitude: 0.25, rhythm: 2.4 } },
  ],
  pieces: [
    // A head hunched forward, on the egg-shaped body with a belly.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.18, 0.185, 0.165] }, pos: [0, 0.53, 0.05], color: RED },
    { on: 'nose.2', shape: { type: 'ellipsoid', r: [0.04, 0.045, 0.04] }, pos: [0, 0.43, 0.31], color: RED, outline: 0.8 },
    ...hairs,
    { on: 'torso', shape: { type: 'ellipsoid', r: R, segs: [22, 14] }, pos: C, color: RED },
    { on: 'torso', shape: { type: 'ellipsoid', r: RP }, pos: BELLY, color: RED, outline: 0.6 },
    { on: 'torso', shape: { type: 'torus', R: 0.16, r: 0.008, arc: Math.PI * 0.8 }, pos: [0, 0.31, 0.09], rot: [70, 0, 216], color: DARK_RED, outline: 0 },
    ...grains, ...folds, ...warts,

    // Skinny arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.17, 0.36, 0.04], a: [0.25, 0.17, 0.08], r: 0.038 }, color: RED, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.25, 0.17, 0.08], a: [0.17, 0.1, 0.25], r: 0.034 }, color: RED, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.05, 0.034, 0.05] }, pos: [0.17, 0.095, 0.265], color: RED, mirror: true },
    ...toes('handL', 0.17, 0.08, 0.3, 0.017),

    // Thighs, skinny shins and wide feet with toes.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.08, 0.04], a: [0.15, 0.06, 0.25], r: 0.07 }, color: RED, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.15, 0.06, 0.25], a: [0.16, -0.24, 0.26], r: 0.045 }, color: RED, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.035, 0.08] }, pos: [0.165, -0.27, 0.29], color: RED, mirror: true },
    ...toes('legL', 0.165, -0.275, 0.365, 0.024),
  ],
} satisfies Description;
