// Mustached Slug: a pear-shaped yellow slug, with eyes on stalks and a huge, proud mustache with
// curled tips. At the back, the slug tail and a spiral. Reference: assets/characters/mustached-slug/source.webp.
// The body is head and body at once; hips at the origin. The eyes are 3D spheres on wobbling stalks;
// each one has its own face window, which paints the pupil and the eyelid. The mouth is 3D: the lower lip drops when talking.
import type { Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';
import { envelope } from './animation';

const YELLOW = '#bdd116', COFFEE = '#7b4626', INK = '#141418';
const EYE_X = 0.105, EYE_Y = 0.634, EYE_Z = 0.03, EYE_R = 0.078, WINDOW: [number, number] = [0.36, 0.18];
const MOUTH: V3 = [0, 0.33, 0.215];

/**
 * Pupils and eyelids on the 3D eyes; the rest stays transparent. The eyelid never fully rises (pride), except
 * when surprised (and the pupil shrinks). Happy, the lower eyelid rises and the eye becomes a half moon.
 */
function eyes(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const r = (EYE_R / WINDOW[0]) * w * 0.97, asleep = e.status === 'away', cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = w * 0.028;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * (EYE_X / WINDOW[0]) * w, cy = h / 2;
    g.fillStyle = '#fbfbf3'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    const px = cx + (e.gaze * 0.35 + 0.15) * r, py = cy + r * (0.1 - 0.25 * cheerful), pr = r * 0.38 * (1 - 0.35 * surprise);
    g.fillStyle = INK; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.35, py - pr * 0.35, pr * 0.3, 0, Math.PI * 2); g.fill();
    // Happy, the upper eyelid rises (except when blinking) and the lower one makes the half moon.
    const q = Math.min(1, e.eyelid * (1 - surprise)), p = asleep ? 1 : Math.max(0.28 * (1 - surprise) * (1 - 0.9 * cheerful), q > 0.9 ? q : q * (1 - 0.75 * cheerful));
    const edge = cy - r + 2 * r * p;
    g.save(); g.beginPath(); g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = YELLOW; g.fillRect(cx - r - 2, cy - r - 2, 2 * r + 4, edge - cy + r + 2);
    g.beginPath(); g.moveTo(cx - r, edge - l * r * 0.06); g.quadraticCurveTo(cx, edge + r * (p > 0.95 ? 0.3 : 0.1), cx + r, edge + l * r * 0.06); g.stroke();
    if (cheerful > 0.05 && !asleep) {
      const down = cy + r - 0.75 * r * cheerful;
      g.fillStyle = YELLOW; g.beginPath(); g.moveTo(cx - r - 2, cy + r + 2); g.lineTo(cx - r - 2, down + r * 0.1);
      g.quadraticCurveTo(cx, down - r * 0.3 * cheerful, cx + r + 2, down + r * 0.1); g.lineTo(cx + r + 2, cy + r + 2); g.fill();
      g.beginPath(); g.moveTo(cx - r, down + r * 0.1); g.quadraticCurveTo(cx, down - r * 0.3 * cheerful, cx + r, down + r * 0.1); g.stroke();
    }
    g.restore();
  }
}

/** Half of the mustache: two segments that taper outward and the tip curled upward. It hangs from its chain. */
const MUSTACHE: Piece[] = [
  { on: 'mustacheL.0', shape: { type: 'capsule', from: [0.015, 0.428, 0.222], a: [0.11, 0.408, 0.196], r: 0.06, r2: 0.054 }, color: COFFEE, mirror: true },
  { on: 'mustacheL.0', shape: { type: 'ellipsoid', r: [0.054, 0.054, 0.054] }, pos: [0.11, 0.408, 0.196], color: COFFEE, mirror: true, outline: 0 },
  { on: 'mustacheL.1', shape: { type: 'capsule', from: [0.11, 0.408, 0.196], a: [0.2, 0.405, 0.14], r: 0.054, r2: 0.034 }, color: COFFEE, mirror: true },
  { on: 'mustacheL.1', shape: { type: 'torus', R: 0.045, r: 0.028, arc: 4.4 }, pos: [0.225, 0.448, 0.125], rot: [0, -30, -95], color: COFFEE, mirror: true },
  { on: 'mustacheL.1', shape: { type: 'ellipsoid', r: [0.022, 0.022, 0.022] }, pos: [0.195, 0.47, 0.135], color: COFFEE, mirror: true, outline: 0.6 },
  // Hair shine.
  { on: 'mustacheL.0', shape: { type: 'capsule', from: [0.04, 0.45, 0.255], a: [0.11, 0.437, 0.232], r: 0.009 }, color: '#a8683c', mirror: true, outline: 0 },
];

/** Spiral on the back, on the slug tail. */
const SPIRAL: V3[] = Array.from({ length: 16 }, (_, i) => {
  const a = i * 0.7, r = 0.006 + i * 0.0032;
  return [Math.cos(a) * r, 0.22 + Math.sin(a) * r, -0.309];
});

const fingers = (on: string, x: number, y: number, z: number, r: number): Piece[] => [0.028, 0, -0.028].map((dx): Piece => ({
  on, shape: { type: 'ellipsoid', r: [r, r * 0.9, r * 1.1], segs: [8, 6] }, pos: [x + dx, y, z], color: YELLOW, mirror: true, outline: 0.6,
}));

export default {
  family: 'soft',
  walks: 'slide', // standing, it rests on the floor and moves like a slug
  char: {
    maxRotation: 0.8, rhythm: 1.2, breathe: 0.02, hands: 'hand', opening: 0.36,
    // The glass and the cookie in front of the mustache, a little low: it sticks out so far that it covered them.
    sip: [0, -0.03, 0.07],
    listen: { lean: 0.08, eyelid: 0.55, brow: 0 },
    rest: { eyelid: 0.3, brow: 0 },
    // Strokes its mustache proudly: puffs out its chest, lifts its head, narrows its eyes and the mustache bounces.
    ownGesture: {
      duration: 2.2,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.75, 1), b = p.arm[1];
        b.forward += 1.3 * e; b.raise += 0.35 * e; b.elbow += 1.4 * e; b.wrist += Math.sin(u * 18) * 0.3 * e;
        p.tilt -= 0.08 * e; p.nod -= 0.1 * e; p.eyelid = Math.max(p.eyelid, 0.6 * e);
        p.lean += Math.sin(u * 14) * 0.05 * e;
      },
    },
  },
  face: {
    on: 'head', pos: [0, EYE_Y, EYE_Z + EYE_R + 0.004], t: WINDOW, paint: eyes,
    windows: [{ on: 'stemL.0', pos: [EYE_X, EYE_Y, EYE_Z + EYE_R], t: [0.17, 0.17], eyebrow: { center: [EYE_X, EYE_Y, EYE_Z], r: [EYE_R + 0.002, EYE_R + 0.002, EYE_R + 0.002] }, mirror: true }],
  },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.06, 0] },
    jaw: { parent: 'head', on: [0, 0.36, 0.09] },
    armL: { parent: 'head', on: [0.24, 0.22, 0.1], mirror: true },
    forearmL: { parent: 'armL', on: [0.27, 0.14, 0.18], mirror: true },
    handL: { parent: 'forearmL', on: [0.18, 0.1, 0.27], mirror: true },
    legL: { parent: null, on: [0.18, 0.05, 0.25], mirror: true },
  },
  chains: [
    { name: 'stem', on: 'head', mirror: true, points: [[0.06, 0.4, 0.02], [EYE_X, EYE_Y, EYE_Z]], bones: 1, r: [0.028, 0.026], color: YELLOW, moves: { type: 'hang', amplitude: 0.12, rhythm: 2 } },
    { name: 'mustache', on: 'head', mirror: true, points: [[0.015, 0.428, 0.222], [0.11, 0.408, 0.196], [0.22, 0.42, 0.13]], moves: { type: 'hang', amplitude: 0.12, rhythm: 3 } },
  ],
  pieces: [
    // Pear-shaped body, plus the slug tail coming out back and down, with its spiral.
    { on: 'head', shape: { type: 'lathe', profile: [[0, -0.01], [0.22, -0.01], [0.29, 0.05], [0.31, 0.14], [0.28, 0.25], [0.22, 0.34], [0.16, 0.41], [0.09, 0.45], [0, 0.462]], segs: 22 }, color: YELLOW },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.21, 0.12, 0.22] }, pos: [0, 0.09, -0.17], color: YELLOW },
    { on: 'head', shape: { type: 'tube', points: SPIRAL, r: 0.008 }, color: '#8c9010', outline: 0 },

    // Eyes on stalks: the upper eyelid is fixed; the canvas paints the rest.
    { on: 'stemL.0', shape: { type: 'ellipsoid', r: [EYE_R, EYE_R, EYE_R] }, pos: [EYE_X, EYE_Y, EYE_Z], color: '#fbfbf3', mirror: true },
    { on: 'stemL.0', shape: { type: 'ellipsoid', r: [EYE_R + 0.004, EYE_R + 0.004, EYE_R + 0.004], up: 0.3 }, pos: [EYE_X, EYE_Y, EYE_Z], rot: [25, 0, 0], color: YELLOW, mirror: true, outline: 0.7 },

    // Mustache: the middle knot (the halves go on their chains).
    { on: 'head', shape: { type: 'ellipsoid', r: [0.06, 0.055, 0.045] }, pos: [0, 0.43, 0.225], color: COFFEE },
    ...MUSTACHE,

    // 3D mouth under the mustache: the hollow, the upper teeth and the lower lip, which drops when talking.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.075, 0.045, 0.03] }, pos: MOUTH, color: '#5c1622', outline: 0 },
    { on: 'head', shape: { type: 'box', t: [0.075, 0.02, 0.01], radio: 0.004 }, pos: [0, 0.358, 0.24], color: '#fbf8ef', outline: 0 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.05, 0.015, 0.03] }, pos: [0, 0.3, 0.22], color: '#f06478', outline: 0 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.09, 0.05, 0.04] }, pos: [MOUTH[0], MOUTH[1], MOUTH[2] + 0.01], color: YELLOW, outline: 0.7 },

    // Little arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.24, 0.22, 0.1], a: [0.27, 0.14, 0.18], r: 0.045 }, color: YELLOW, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.27, 0.14, 0.18], a: [0.18, 0.1, 0.27], r: 0.042 }, color: YELLOW, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.055, 0.038, 0.05] }, pos: [0.175, 0.095, 0.28], color: YELLOW, mirror: true },
    ...fingers('handL', 0.175, 0.08, 0.32, 0.02),

    // Legs: thigh on the root; shin and a foot with toes hanging from the knee.
    { on: 'root', shape: { type: 'capsule', from: [0.14, 0.07, 0.08], a: [0.18, 0.05, 0.25], r: 0.07 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.18, 0.05, 0.25], a: [0.19, -0.12, 0.26], r: 0.06 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.075, 0.04, 0.08] }, pos: [0.2, -0.15, 0.29], color: YELLOW, mirror: true },
    ...fingers('legL', 0.2, -0.16, 0.36, 0.024),
  ],
} satisfies Description;
