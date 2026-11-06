// Hiccup Dragon: a turquoise baby dragon with an aviator cap and goggles, a red scarf, a leather harness, a light
// belly, yellow spikes, small wings and a tail. It has hiccups: it jumps, closes its eyes and little sparks fly.
// Reference: assets/characters/hiccup-dragon/source.webp. Hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const TURQUOISE = '#22b39b', YELLOW = '#f5dc66', HAT = '#6e4427', LEATHER = '#5e3a20', BUCKLE = '#d4b25a', BELLY = '#c8edb6', WING = '#a8e4c2', RED = '#e5333d';
const HEAD: V3 = [0, 0.47, 0.02], RC: V3 = [0.21, 0.19, 0.19];
const BODY: V3 = [0, 0.13, 0], RB: V3 = [0.165, 0.155, 0.15];

const EYES: FaceStyle = { skin: TURQUOISE, stroke: 0.03, eyes: { x: 0.215, y: 0.5, r: [0.115, 0.165], pupil: 0.5 } };

/** Eyes with the common painter. With hiccups (`own`, see the gesture), little sparks fly to the sides of the snout. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, e);
  if (e.own <= 0) return;
  const k = e.own;
  for (const [x, y, s, c] of [[0.1, 0.85, 1, '#ffb020'], [0.9, 0.8, 0.8, '#ffe14a'], [0.18, 0.55, 0.6, '#ff7a1a'], [0.84, 0.45, 0.7, '#ffb020']] as const) {
    const cx = w * (x + (x < 0.5 ? -0.05 : 0.05) * k), cy = h * (y - 0.25 * k), r = w * 0.06 * s * (1 - k * 0.5);
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * 0.35 : r; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
    g.fill();
  }
}

/** Yellow spike: a cone that comes out of point `p` in direction `n` (of length `h`). */
const spike = (on: string, p: V3, n: V3, h: number, mirror = false): Piece => {
  const l = Math.hypot(...n), d = n.map(x => x / l) as V3;
  return { on, shape: { type: 'capsule', from: [p[0] - d[0] * h * 0.25, p[1] - d[1] * h * 0.25, p[2] - d[2] * h * 0.25], a: [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h], r: h * 0.42, r2: 0.004 }, color: YELLOW, mirror, outline: 0.7 };
};
/** Point on the middle line of an ellipsoid, `a` degrees from the top toward the back, with its normal. */
const spine = (c: V3, r: V3, a: number): [V3, V3] => {
  const t = (a * Math.PI) / 180;
  return [[0, c[1] + r[1] * Math.cos(t), c[2] - r[2] * Math.sin(t)], [0, Math.cos(t) / r[1], -Math.sin(t) / r[2]]];
};

const TAIL: V3[] = [[0, 0.05, -0.12], [0.03, 0.02, -0.25], [0.08, 0.03, -0.36], [0.13, 0.09, -0.42]];
const WING_ROOT: V3 = [0.1, 0.22, -0.11];
const FLAME: V3 = [0, 0.41, 0.3];

const fingers = (on: string, x: number, y: number, z: number, r: number): Piece[] => [0.026, 0, -0.026].map((dx): Piece => ({
  on, shape: { type: 'ellipsoid', r: [r, r * 0.9, r * 1.1], segs: [8, 6] }, pos: [x + dx, y, z], color: TURQUOISE, mirror: true, outline: 0.6,
}));

export default {
  temperament: 'live',
  char: {
    maxRotation: 1.1, rhythm: 1.7, breathe: 0.025, hands: 'hand', opening: 0.45,
    listen: { lean: 0.1, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0.05, brow: 0 },
    // Hiccup: it jumps suddenly, closes its eyes, opens its mouth, shakes its arms and little sparks fly.
    ownGesture: {
      duration: 1.1,
      move(u, p) {
        const hit = envelope(u, 0.05, 0.14, 0.26, 0.5);
        p.bounce += 0.045 * hit; p.nod -= 0.16 * hit; p.mouth = Math.max(p.mouth, 0.55 * hit);
        p.eyelid = Math.max(p.eyelid, hit);
        if (envelope(u, 0.08, 0.12, 0.85, 1) > 0.3) p.own = Math.max(p.own, u);
        for (const b of p.arm) { b.raise += 0.35 * hit; b.elbow += 0.3 * hit; }
      },
    },
  },
  face: { on: 'head', pos: [0, 0.535, 0.18], t: [0.32, 0.17], eyebrow: { center: HEAD, r: RC }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.28, 0] },
    jaw: { parent: 'head', on: [0, 0.38, 0.1] },
    // Flame: it grows with the mouth (when talking, with the hiccup). When out, it hides inside the snout.
    flame: { parent: 'head', on: FLAME, follow: { channel: 'mouth', from: [0, 0, 0] } },
    armL: { parent: 'torso', on: [0.14, 0.22, 0.04], mirror: true },
    forearmL: { parent: 'armL', on: [0.19, 0.13, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.085, 0.205], mirror: true },
    legL: { parent: null, on: [0.1, 0.05, 0.2], mirror: true },
  },
  chains: [
    { name: 'tail', on: 'torso', points: TAIL, r: [0.06, 0.014], color: TURQUOISE, moves: { type: 'wave', amplitude: 0.18, rhythm: 2 } },
    { name: 'wing', on: 'torso', mirror: true, points: [WING_ROOT, [0.2, 0.25, -0.15], [0.3, 0.27, -0.19]], moves: { type: 'flap', amplitude: 0.25, rhythm: 3.5 } },
  ],
  pieces: [
    // Body, the light belly with its stripes, and the big head.
    { on: 'torso', shape: { type: 'ellipsoid', r: RB }, pos: BODY, color: TURQUOISE },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.105, 0.12, 0.06] }, pos: [0, 0.12, 0.11], color: BELLY, outline: 0 },
    ...[0.18, 0.13, 0.08].map((y): Piece => ({ on: 'torso', shape: { type: 'capsule', from: [-0.075, y, 0.152], a: [0.075, y, 0.152], r: 0.005 }, color: '#86c99a', outline: 0 })),
    { on: 'head', shape: { type: 'ellipsoid', r: RC, segs: [22, 14] }, pos: HEAD, color: TURQUOISE },

    // A wide, short snout with its nostrils; below, the jaw with the tongue. Inside, the mouth and a fang.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.135, 0.072, 0.105] }, pos: [0, 0.422, 0.225], color: TURQUOISE },
    ...[1, -1].map((l): Piece => ({ on: 'head', shape: { type: 'ellipsoid', r: [0.014, 0.01, 0.008], segs: [8, 6] }, pos: [l * 0.045, 0.452, 0.316], color: '#0f5a4c', outline: 0 })),
    { on: 'head', shape: { type: 'ellipsoid', r: [0.11, 0.03, 0.085] }, pos: [0, 0.38, 0.225], color: '#6a1624', outline: 0 },
    { on: 'head', shape: { type: 'capsule', from: [0.055, 0.375, 0.29], a: [0.055, 0.345, 0.29], r: 0.009, r2: 0.002 }, color: '#ffffff', outline: 0.4 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.118, 0.035, 0.09] }, pos: [0, 0.36, 0.212], color: TURQUOISE },
    { on: 'flame', shape: { type: 'capsule', from: FLAME, a: [0, 0.44, 0.6], r: 0.06, r2: 0.012 }, color: '#ff8a1e', outline: 0.6 },
    ...[1, -1].map((l): Piece => ({ on: 'flame', shape: { type: 'capsule', from: [l * 0.02, 0.41, 0.4], a: [l * 0.07, 0.46, 0.54], r: 0.03, r2: 0.006 }, color: '#ffe14a', outline: 0.5 })),
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.065, 0.012, 0.05] }, pos: [0, 0.39, 0.235], color: '#f2738c', outline: 0 },

    // Aviator cap with goggles on the forehead.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.218, 0.17, 0.2], up: 0.42 }, pos: [0, 0.505, -0.01], rot: [-18, 0, 0], color: HAT },
    { on: 'head', shape: { type: 'box', t: [0.03, 0.1, 0.07], radio: 0.012 }, pos: [0.205, 0.5, -0.04], color: HAT, mirror: true, outline: 0.6 },
    { on: 'head', shape: { type: 'torus', R: 0.042, r: 0.014 }, pos: [0.06, 0.655, 0.085], rot: [-60, 10, 0], color: '#7d7a76', mirror: true, outline: 0.6 },
    { on: 'head', shape: { type: 'cylinder', r: [0.036, 0.036], h: 0.01 }, pos: [0.06, 0.656, 0.084], rot: [30, 10, 0], color: '#86d6f0', mirror: true, outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.012, 0.012, 0.004], segs: [8, 6] }, pos: [0.07, 0.668, 0.092], rot: [30, 10, 0], color: '#ffffff', mirror: true, outline: 0 },

    // Spikes: the top one, the ones on the nape, the cheeks and the back.
    ...[8, 45, 80, 110].map(a => { const [p, n] = spine(HEAD, [RC[0], RC[1] + 0.012, RC[2] + 0.01], a); return spike('head', p, n, a < 20 ? 0.085 : 0.065); }),
    spike('head', [0.2, 0.52, -0.03], [1, 0.5, -0.3], 0.06, true),
    spike('head', [0.205, 0.44, -0.02], [1, -0.1, -0.3], 0.055, true),
    ...[35, 70, 105].map(a => { const [p, n] = spine(BODY, RB, a); return spike('torso', p, n, 0.05); }),

    // Red scarf with its point in front and the knot on its left.
    { on: 'torso', shape: { type: 'torus', R: 0.115, r: 0.032 }, pos: [0, 0.26, 0.0], rot: [90, 0, 0], color: RED },
    { on: 'torso', shape: { type: 'extrusion', outline: [[-0.09, 0], [0.09, 0], [0.0, -0.1]], depth: 0.015, bevel: 0.006 }, pos: [0, 0.27, 0.148], rot: [-22, 0, 0], color: RED, outline: 0.7 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.03, 0.022, 0.022] }, pos: [0.1, 0.27, 0.07], color: RED, outline: 0.6 },
    { on: 'torso', shape: { type: 'capsule', from: [0.11, 0.265, 0.07], a: [0.16, 0.24, 0.05], r: 0.014, r2: 0.006 }, color: RED, outline: 0.6 },

    // Harness: leather straps in front and behind, with buckles.
    ...[1, -1].flatMap((l): Piece[] => [
      { on: 'torso', shape: { type: 'tube', points: [[l * 0.085, 0.27, -0.06], [l * 0.09, 0.27, 0.07], [l * 0.085, 0.2, 0.138], [l * 0.085, 0.07, 0.14], [l * 0.08, 0.0, 0.11]], r: 0.012 }, color: LEATHER, outline: 0.5 },
      { on: 'torso', shape: { type: 'tube', points: [[l * 0.085, 0.27, -0.06], [l * 0.085, 0.2, -0.14], [l * 0.085, 0.07, -0.145], [l * 0.08, 0.0, -0.11]], r: 0.012 }, color: LEATHER, outline: 0.5 },
      { on: 'torso', shape: { type: 'box', t: [0.035, 0.03, 0.01], radio: 0.004 }, pos: [l * 0.085, 0.17, 0.148], color: BUCKLE, outline: 0 },
    ]),
    { on: 'torso', shape: { type: 'tube', points: [[-0.09, 0.15, -0.135], [0, 0.155, -0.155], [0.09, 0.15, -0.135]], r: 0.011 }, color: LEATHER, outline: 0.5 },

    // Light green little wings with two ribs.
    { on: 'wingL.0', shape: { type: 'extrusion', outline: [[0, 0.06], [0.165, 0.12], [0.33, 0.15], [0.3, 0.03], [0.23, 0.05], [0.18, -0.06], [0.105, 0], [0.03, -0.075]], depth: 0.012, bevel: 0.004 }, pos: WING_ROOT, rot: [0, -30, 0], color: WING, mirror: true, outline: 0.6 },
    ...[[0.33, 0.15], [0.18, -0.06]].map(([x, y]): Piece => ({ on: 'wingL.0', shape: { type: 'capsule', from: [0, 0.05, 0.008], a: [x * 0.95, y * 0.95, 0.008], r: 0.006 }, pos: WING_ROOT, rot: [0, -30, 0], color: '#5fc3a0', mirror: true, outline: 0 })),

    // Tail spikes.
    ...[[1, 0.3], [2, 0.6]].map(([k, u]): Piece => {
      const i = Math.floor(u * 3), f = u * 3 - i, a = TAIL[i], b = TAIL[i + 1];
      const p: V3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.035, a[2] + (b[2] - a[2]) * f];
      return spike(`tail.${k}`, p, [0, 1, -0.3], 0.045);
    }),

    // Arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.14, 0.22, 0.04], a: [0.19, 0.13, 0.1], r: 0.042 }, color: TURQUOISE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.19, 0.13, 0.1], a: [0.13, 0.085, 0.205], r: 0.038 }, color: TURQUOISE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.048, 0.035, 0.045] }, pos: [0.125, 0.08, 0.22], color: TURQUOISE, mirror: true },
    ...fingers('handL', 0.125, 0.07, 0.255, 0.018),

    // Chubby legs: thigh on the root; shin and a foot with toes hanging from the knee.
    { on: 'root', shape: { type: 'capsule', from: [0.08, 0.06, 0.03], a: [0.1, 0.05, 0.2], r: 0.07 }, color: TURQUOISE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.1, 0.05, 0.2], a: [0.105, -0.12, 0.21], r: 0.06 }, color: TURQUOISE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.04, 0.085] }, pos: [0.105, -0.15, 0.24], color: TURQUOISE, mirror: true },
    ...fingers('legL', 0.105, -0.16, 0.31, 0.024),
  ],
} satisfies Description;
