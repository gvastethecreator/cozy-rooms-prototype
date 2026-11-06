// Pano: a huge black head full of red-ringed eyes, on a small crouching black body.
// Reference: assets/characters/pano/source.webp. Hips at the origin; the builder lifts it to the common height.
// The front eyes are painted on the face (they blink and narrow); the back and side ones are pieces,
// with a gray eyelid on the `eyelids` bone, which follows the eyelid: hidden inside the head, it comes out when they close.
import type { Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';

const HEAD = '#111115', BODY = '#34343a', WHITE = '#f6f4ee', RED = '#e0262e', EYELID = '#5a5a62', INK = '#0b0b10';
const C: V3 = [0, 0.5, 0], R = 0.27;

/**
 * A painted eye: a white almond, a red ring and a pupil; the gray eyelid comes down with `eyelid`. Happy, the black of the
 * head rises from below (half moon); surprised, the eyelid rises and the pupil shrinks.
 */
function eye(g: CanvasRenderingContext2D, x: number, y: number, rx: number, e: Expression, closed: boolean) {
  const ry = rx * 0.6, cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  if (closed) { g.strokeStyle = WHITE; g.lineWidth = Math.max(2, rx * 0.25); g.beginPath(); g.ellipse(x, y, rx * 0.8, ry * 0.4, 0, 0.2, Math.PI - 0.2); g.stroke(); return; }
  g.fillStyle = WHITE; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.save(); g.clip();
  const px = x + e.gaze * rx * 0.25;
  g.fillStyle = RED; g.beginPath(); g.arc(px, y, ry * 0.85, 0, Math.PI * 2); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(px, y, ry * 0.38 * (1 - 0.4 * surprise), 0, Math.PI * 2); g.fill();
  const eyelid = (e.eyelid > 0.9 ? e.eyelid : e.eyelid * (1 - 0.75 * cheerful)) * (1 - surprise);
  if (eyelid > 0.02) { g.fillStyle = EYELID; g.fillRect(x - rx, y - ry, rx * 2, 2 * ry * eyelid); }
  if (cheerful > 0.05) {
    const down = y + ry - 0.9 * ry * cheerful;
    g.fillStyle = HEAD; g.beginPath(); g.moveTo(x - rx, y + ry); g.lineTo(x - rx, down + ry * 0.3 * cheerful); g.quadraticCurveTo(x, down - ry * 0.5 * cheerful, x + rx, down + ry * 0.3 * cheerful); g.lineTo(x + rx, y + ry); g.fill();
  }
  g.restore();
}

function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const closed = e.status === 'away' || e.eyelid > 0.92;
  eye(g, w / 2, h * 0.46, w * 0.27, e, closed);
  for (const [x, y, r] of [[0, 0.1, 0.13], [-0.29, 0.21, 0.12], [0.29, 0.21, 0.12], [-0.41, 0.52, 0.09], [0.41, 0.52, 0.09], [-0.28, 0.83, 0.11], [0.28, 0.83, 0.11]])
    eye(g, w / 2 + x * w, y * h, r * w, e, closed);
  // A thin white smile; when talking, a wide-open red mouth.
  const by = h * 0.7;
  g.lineCap = 'round';
  if (e.mouth > 0.05 && e.status !== 'away') {
    const height = h * (0.05 + e.mouth * 0.1), m = w * 0.13;
    g.fillStyle = '#b8262e'; g.beginPath(); g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by - height * 0.2, w / 2 + m, by);
    g.quadraticCurveTo(w / 2, by + height * 2, w / 2 - m, by); g.fill();
    g.fillStyle = '#f08585'; g.beginPath(); g.ellipse(w / 2, by + height * 0.75, m * 0.5, height * 0.35, 0, 0, Math.PI * 2); g.fill();
  } else {
    const cheerful = mood(e, 'cheerful'), s = (e.status === 'listen' ? 1.2 : 0.8) + 1.4 * cheerful, m = w * (0.08 + 0.04 * cheerful);
    g.strokeStyle = WHITE; g.lineWidth = w * 0.02;
    g.beginPath(); g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by + h * 0.04 * s, w / 2 + m, by); g.stroke();
  }
}

/** Piece eye on the head: `a` turns around the vertical and `b` goes down (negative goes up), in degrees. */
const eye3d = (a: number, b: number, s: number): Piece[] => {
  const ra = (a * Math.PI) / 180, rb = (b * Math.PI) / 180, n: V3 = [Math.sin(ra), -Math.cos(ra) * Math.sin(rb), Math.cos(ra) * Math.cos(rb)];
  const on = (k: number): V3 => [C[0] + n[0] * (R + k), C[1] + n[1] * (R + k), C[2] + n[2] * (R + k)];
  return [
    { on: 'head', shape: { type: 'ellipsoid', r: [s, s * 0.62, 0.02], segs: [12, 6] }, pos: on(-0.012), rot: [b, a, 0], color: WHITE, outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [s * 0.52, s * 0.52, 0.02], segs: [10, 6] }, pos: on(-0.006), rot: [b, a, 0], color: RED, outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [s * 0.22, s * 0.22, 0.02], segs: [8, 4] }, pos: on(-0.001), rot: [b, a, 0], color: INK, outline: 0 },
    { on: 'eyelids', shape: { type: 'ellipsoid', r: [s * 1.06, s * 0.68, 0.02], segs: [12, 6] }, pos: on(0.003), rot: [b, a, 0], color: EYELID, outline: 0 },
  ];
};

const fingers = (x: number, y: number, z: number): Piece[] => [0.022, 0, -0.022].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.04, z + 0.04], r: 0.014 }, color: BODY, mirror: true, outline: 0.5,
}));

export default {
  char: {
    maxRotation: 1.0, rhythm: 1.3, breathe: 0.018, hands: 'hand',
    listen: { lean: 0.12, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0.05, brow: 0 },
  },
  face: { on: 'head', pos: [0, 0.49, 0.2], t: [0.48, 0.46], eyebrow: { center: C, r: [R, R, R] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.27, 0.01] },
    // At 85 % of the size the eyelids stay inside the head; with the eye closed, over the eyes.
    eyelids: { parent: 'head', on: C, follow: { channel: 'eyelid', from: [0.85, 0.85, 0.85] } },
    armL: { parent: 'torso', on: [0.1, 0.2, 0.02], mirror: true },
    forearmL: { parent: 'armL', on: [0.15, 0.1, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.1, 0.08, 0.2], mirror: true },
    legL: { parent: null, on: [0.09, 0.04, 0.22], mirror: true },
  },
  pieces: [
    // Small crouching body and a thin neck.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.12, 0.14, 0.1] }, pos: [0, 0.13, 0], color: BODY },
    { on: 'torso', shape: { type: 'capsule', from: [0, 0.2, 0], a: [0, 0.28, 0.01], r: 0.04 }, color: BODY, outline: 0.6 },

    // The head full of eyes.
    { on: 'head', shape: { type: 'ellipsoid', r: [R, R, R], segs: [22, 14] }, pos: C, color: HEAD },
    ...eye3d(0, -72, 0.075), ...eye3d(180, -58, 0.07),
    ...[[90, -12, 0.075], [82, 34, 0.06], [122, -42, 0.065], [128, 12, 0.07], [160, -18, 0.065], [152, 42, 0.06]].flatMap(([a, b, s]) => [...eye3d(a, b, s), ...eye3d(-a, b, s)]),
    ...eye3d(180, 14, 0.075),

    // Little arms with the hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.1, 0.2, 0.02], a: [0.15, 0.1, 0.1], r: 0.03 }, color: BODY, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.15, 0.1, 0.1], a: [0.1, 0.08, 0.2], r: 0.028 }, color: BODY, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.042, 0.026, 0.045] }, pos: [0.095, 0.075, 0.22], color: BODY, mirror: true },
    ...fingers(0.09, 0.07, 0.235),

    // Short, thick legs. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.08, 0.05, 0.02], a: [0.09, 0.04, 0.22], r: 0.055 }, color: BODY, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.09, 0.04, 0.22], a: [0.09, -0.16, 0.23], r: 0.048 }, color: BODY, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.054, 0.035, 0.07] }, pos: [0.09, -0.19, 0.25], color: BODY, mirror: true },
  ],
} satisfies Description;
