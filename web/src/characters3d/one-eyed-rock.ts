// One-Eyed Rock: a cracked brown stone with a single eye sunk in a hollow, crouching and suspicious.
// Reference: assets/characters/one-eyed-rock/source.webp. Hips at the origin. The whole stone is the head.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const ROCK = '#7e5133', LEGS = '#8c5d3c', CRACK = '#4a2c18', HOLLOW = '#2e1a0e';
const C: V3 = [0, 0.36, 0], R: V3 = [0.31, 0.29, 0.28];

const STYLE: FaceStyle = {
  skin: '#7d4f30', stroke: 0.03,
  eyes: { x: 0, y: 0.36, r: [0.15, 0.14], white: '#f4e7c6', iris: '#7a4a22', pupil: 0.6 },
  mouth: { y: 0.78, width: 0.3, smile: 0.45, interior: '#5a1620', tongue: '#ff7d95' },
};

/** The irregular eye hollow with its cracks, and on top the eye and mouth from the common painter. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const cx = w / 2, cy = h * 0.36, p = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r * w, cy + Math.sin(a) * r * w * 0.92];
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = CRACK; g.lineWidth = w * 0.022;
  for (const [a, b] of [[-2.6, 0.42], [-0.5, 0.4], [2.5, 0.36], [0.6, 0.33]]) {
    const [x0, y0] = p(a, 0.2), [x1, y1] = p(a + 0.25, b * 0.7), [x2, y2] = p(a - 0.1, b);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.beginPath();
  [0.26, 0.21, 0.27, 0.22, 0.25, 0.2, 0.27, 0.22, 0.24].forEach((r, i) => g.lineTo(...p((i / 9) * Math.PI * 2 - 0.3, r)));
  g.closePath(); g.fillStyle = HOLLOW; g.fill(); g.strokeStyle = '#140b05'; g.lineWidth = w * 0.03; g.stroke();
  paintFace(STYLE, g, w, h, e);
}

/** Bumps of the stone: the outline of each one marks the crack where it meets the others. */
const lump = (dir: V3, r: number, k = 0.7): Piece => {
  const n = Math.hypot(...dir), d = dir.map(x => x / n) as V3;
  return { on: 'head', shape: { type: 'ellipsoid', r: [r, r * 0.95, r * 0.9], segs: [12, 8] }, pos: [C[0] + d[0] * R[0] * k, C[1] + d[1] * R[1] * k, C[2] + d[2] * R[2] * k], color: ROCK, outline: 0.8 };
};

const LUMPS = ([[0.6, 0.7, -0.4], [-0.5, 0.75, -0.4], [0, 0.55, -0.85], [0.8, 0.1, -0.6], [-0.8, 0.15, -0.55], [0.5, -0.3, -0.8], [-0.45, -0.35, -0.8], [0, 0.95, 0.2], [0.9, 0.3, 0.25], [-0.9, 0.35, 0.2], [0.05, 0.1, -1]] as V3[])
  .map((d, i) => lump(d, 0.14 + (i % 3) * 0.012));
/** Where a ray from the center in direction `d` leaves the stone: the farthest exit among the body and its bumps. */
const surface = (d: V3) => Math.max(...[{ pos: C, r: R }, ...LUMPS.map(l => ({ pos: l.pos!, r: (l.shape as { r: V3 }).r }))].map(({ pos, r }) => {
  // |(C + t·d − pos) / r|² = 1, the larger root.
  const o = [0, 1, 2].map(i => (C[i] - pos[i]) / r[i]), v = [0, 1, 2].map(i => d[i] / r[i]);
  const a = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, b = o[0] * v[0] + o[1] * v[1] + o[2] * v[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1;
  return b * b - a * c < 0 ? 0 : (-b + Math.sqrt(b * b - a * c)) / a;
}));
/**
 * Cracks on the back and the sides: lines on the stone, given in degrees (longitude from the front, latitude). Each point
 * sits on the real surface, bumps included, with three more between each pair: on the bare ellipsoid the bumps covered them.
 */
const crack = (points: [number, number][]): Piece => ({
  on: 'head', color: CRACK, outline: 0,
  shape: { type: 'tube', r: 0.014, points: points.flatMap(([lon, lat], i) => (i ? [0.25, 0.5, 0.75, 1] : [1]).map(f => {
    const [l0, b0] = points[Math.max(0, i - 1)], a = ((l0 + (((lon - l0 + 540) % 360) - 180) * f) * Math.PI) / 180, b = ((b0 + (lat - b0) * f) * Math.PI) / 180;
    const d: V3 = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], t = surface(d) + 0.004;
    return [C[0] + d[0] * t, C[1] + d[1] * t, C[2] + d[2] * t] as V3;
  })) },
});
const CRACKS: [number, number][][] = [
  [[120, 60], [150, 35], [175, 40], [200, 20], [230, 30], [260, 50]], [[150, 35], [140, 5], [160, -20], [150, -45]],
  [[200, 20], [195, -10], [215, -30], [205, -55]], [[140, 5], [175, -5], [195, -10]], [[230, 30], [250, 0], [240, -30]],
  [[100, 20], [120, -5], [140, 5]], [[175, 40], [180, 70], [120, 60]], [[250, 0], [280, 10], [300, -15]],
  [[100, 20], [80, -10], [90, -40]], [[160, -20], [180, -35], [205, -55]], [[30, 72], [90, 60], [120, 60]], [[-40, 68], [260, 50]],
];

export default {
  family: 'ball', temperament: 'dry',
  char: {
    maxRotation: 0.6, rhythm: 1.0, breathe: 0.01, hands: 'hand',
    listen: { lean: 0.06, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0.18, brow: 0 },
    // Suspicious: it narrows its eye and glances to one side and the other, slowly.
    ownGesture: {
      duration: 2.6,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.85, 1), side = Math.sin(u * Math.PI * 2);
        p.eyelid = Math.max(p.eyelid, 0.55 * e); p.gaze += side * e;
        p.headRotation += 0.25 * side * e; p.tilt += 0.08 * e; p.nod += 0.06 * e;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.12, 0] },
    armL: { parent: 'torso', on: [0.2, 0.15, 0.1], mirror: true },
    forearmL: { parent: 'armL', on: [0.22, 0.08, 0.18], mirror: true },
    handL: { parent: 'forearmL', on: [0.14, 0.07, 0.25], mirror: true },
    legL: { parent: null, on: [0.12, 0.03, 0.25], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.41, 0.2], t: [0.46, 0.4], eyebrow: { center: C, r: R }, paint: face },
  pieces: [
    { on: 'head', shape: { type: 'ellipsoid', r: R, segs: [16, 11] }, pos: C, color: ROCK },
    ...LUMPS,
    ...CRACKS.map(crack),

    // Short little arms and legs in the same brown, with the hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.15, 0.1], a: [0.22, 0.08, 0.18], r: 0.045 }, color: LEGS, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.22, 0.08, 0.18], a: [0.14, 0.07, 0.25], r: 0.042 }, color: LEGS, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.06, 0.04, 0.058] }, pos: [0.13, 0.075, 0.27], color: LEGS, mirror: true },
    ...[-0.025, 0.012].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [0.13 + dx, 0.07, 0.3], a: [0.13 + dx, 0.04, 0.315], r: 0.016 }, color: LEGS, mirror: true, outline: 0.5 })),
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.04, 0.04], a: [0.12, 0.03, 0.25], r: 0.062 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.03, 0.25], a: [0.12, -0.2, 0.26], r: 0.052 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.058, 0.04, 0.08] }, pos: [0.12, -0.235, 0.29], color: LEGS, mirror: true },
  ],
} satisfies Description;
