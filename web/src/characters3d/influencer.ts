// Influencer: a fluffy lilac ball with its face in a black hollow and a huge glowing phone.
// Reference: assets/characters/influencer/source.webp. Hips at the origin. The whole ball is the head.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const LILAC = '#c3a9ea', CREAM = '#fbf3e3', EMPTY = '#0e0c12', LEGS = '#2a2730', PHONE = '#26252c';
const C: V3 = [0, 0.4, 0], R: V3 = [0.28, 0.28, 0.21];

const EYE = { x: 0.13, y: 0.46, r: [0.09, 0.09] as [number, number], pupil: 0.5 };
const EYES: FaceStyle = { skin: EMPTY, ink: '#000000', stroke: 0.022, eyes: [EYE, { ...EYE, eyelid: 0.5 }] }; // its right, drooping
// At room size: bigger eyes set farther apart, and the drooping one less droopy, so they show inside the black hollow.
const SMALL_EYE = { ...EYE, x: 0.15, r: [0.13, 0.13] as [number, number] };
const SMALL_EYES: FaceStyle = { ...EYES, eyes: [SMALL_EYE, { ...SMALL_EYE, eyelid: 0.3 }] };
const MOUTH: FaceStyle = { skin: EMPTY, ink: '#8d80a8', stroke: 0.024, mouth: { y: 0.68, width: 0.13, smile: -0.35, interior: '#ff8fb1', tongue: '#e2557c' } };

/** A cream ring, a black hollow and inside a drooping eye with a pink dark circle (its right) and a wide-open one. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const cx = w / 2, cy = h / 2;
  g.fillStyle = CREAM; g.beginPath(); g.ellipse(cx, cy, w * 0.495, h * 0.495, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = EMPTY; g.beginPath(); g.ellipse(cx, cy, w * 0.37, h * 0.37, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#000000'; g.lineWidth = w * 0.02; g.stroke();
  paintFace(e.small ? SMALL_EYES : EYES, g, w, h, e);
  if (e.status !== 'away' && !e.small) {
    g.strokeStyle = '#e88aa8'; g.lineWidth = w * 0.018;
    g.beginPath(); g.arc(cx - w * 0.13, h * 0.49, w * 0.085, 0.5, Math.PI - 0.5); g.stroke();
  }
  paintFace(MOUTH, g, w, h, e);
}

/** Fluff on the rim and the back: lumps spread in a spiral, except in the face hollow. */
const fuzz: Piece[] = Array.from({ length: 30 }, (_, i): Piece | null => {
  const y = 1 - (2 * (i + 0.5)) / 30, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.55) return null;
  const t = 0.06 + (i % 3) * 0.008;
  return { on: 'head', shape: { type: 'ellipsoid', r: [t, t, t * 0.8], segs: [10, 7] }, pos: [C[0] + d[0] * R[0] * 0.8, C[1] + d[1] * R[1] * 0.8, C[2] + d[2] * R[2] * 0.8], color: LILAC, outline: 0.7 };
}).filter((p): p is Piece => p !== null);

const arm = (l: 'L' | 'R', shoulder: V3, elbow: V3, hand: V3): Piece[] => [
  { on: 'arm' + l, shape: { type: 'capsule', from: shoulder, a: elbow, r: 0.04 }, color: LILAC },
  { on: 'forearm' + l, shape: { type: 'capsule', from: elbow, a: hand, r: 0.038 }, color: LILAC },
];

export default {
  family: 'ball',
  char: {
    maxRotation: 0.8, rhythm: 1.2, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.1, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0.08, brow: 0 },
    // Checks the phone: brings it closer, glances at it and swipes with the thumb.
    ownGesture: {
      duration: 2.4,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.8, 1);
        p.arm[0].forward += 0.35 * e; p.arm[0].elbow += 0.25 * e; p.arm[0].wrist += 0.12 * Math.sin(u * 30) * e;
        p.headRotation += 0.3 * e; p.lean += 0.1 * e; p.gaze += e; p.eyelid = Math.max(p.eyelid, 0.4 * e);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.1, 0] },
    // Its left holds the phone next to the face; the right rests on the knee and does the gestures.
    armL: { parent: 'torso', on: [0.2, 0.24, 0.08] },
    forearmL: { parent: 'armL', on: [0.3, 0.2, 0.17] },
    handL: { parent: 'forearmL', on: [0.27, 0.32, 0.23] },
    armR: { parent: 'torso', on: [-0.2, 0.17, 0.1] },
    forearmR: { parent: 'armR', on: [-0.24, 0.1, 0.18] },
    handR: { parent: 'forearmR', on: [-0.14, 0.08, 0.25] },
    legL: { parent: null, on: [0.12, 0.04, 0.24], mirror: true },
  },
  face: { on: 'head', pos: [-0.02, 0.43, 0.19], t: [0.44, 0.44], eyebrow: { center: C, r: R }, paint: face },
  pieces: [
    { on: 'head', shape: { type: 'ellipsoid', r: R }, pos: C, color: LILAC },
    ...fuzz,

    ...arm('L', [0.2, 0.24, 0.08], [0.3, 0.2, 0.17], [0.27, 0.32, 0.23]),
    ...arm('R', [-0.2, 0.17, 0.1], [-0.24, 0.1, 0.18], [-0.14, 0.08, 0.25]),
    { on: 'handR', shape: { type: 'ellipsoid', r: [0.055, 0.038, 0.05] }, pos: [-0.135, 0.08, 0.265], color: LILAC },
    // A big phone with the screen in front; at the back, the dark cover with the camera.
    { on: 'handL', shape: { type: 'box', t: [0.12, 0.2, 0.024], radio: 0.012 }, pos: [0.25, 0.41, 0.26], rot: [0, -12, 0], color: PHONE },
    { on: 'handL', shape: { type: 'box', t: [0.098, 0.17, 0.006], radio: 0 }, pos: [0.247, 0.41, 0.273], rot: [0, -12, 0], color: '#c9fbff', outline: 0 },
    { on: 'handL', shape: { type: 'cylinder', r: [0.014, 0.014], h: 0.008 }, pos: [0.28, 0.48, 0.246], rot: [90, 0, 0], color: '#5b5966', outline: 0 },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.05, 0.045, 0.045] }, pos: [0.29, 0.34, 0.25], color: LILAC },
    { on: 'handL', shape: { type: 'capsule', from: [0.24, 0.35, 0.27], a: [0.22, 0.37, 0.28], r: 0.016 }, color: LILAC, outline: 0.6 },

    // Chubby black legs with round feet.
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.06, 0.04], a: [0.12, 0.04, 0.24], r: 0.075 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.04, 0.24], a: [0.12, -0.16, 0.25], r: 0.065 }, color: LEGS, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.045, 0.09] }, pos: [0.12, -0.2, 0.29], color: LEGS, mirror: true },
  ],
} satisfies Description;
