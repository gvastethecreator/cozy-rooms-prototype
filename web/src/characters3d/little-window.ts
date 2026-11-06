// Little Window: a beige paper folded to a point, with a drooping corner, a red stamp and the face of endless paperwork.
// Reference: assets/characters/little-window/source.webp. Hips at the origin. The whole paper is the head.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const PAPER = '#e8c9a0', FOLD = '#c9a77a', STAMP = '#c23a33';
/** Flat front of the paper; the 0.08 bevel grows it to the silhouette and carries it back. */
const FRONT_PAPER: [number, number][] = [[-0.19, 0.14], [0.19, 0.14], [0.19, 0.46], [-0.04, 0.7], [-0.19, 0.52]];
const FRONT = 0.16; // depth / 2 + bevel
/** From the side it narrows toward the tip: the back goes from full width at the bottom to a fifth at the top (`tune`, from y 0.06 to 0.78). */
const TUNE: [number, number] = [1, 0.2];
const behind = (y: number) => -FRONT * (TUNE[0] + (TUNE[1] - TUNE[0]) * (y - 0.06) / 0.72);

const STYLE: FaceStyle = {
  skin: PAPER, stroke: 0.032,
  eyes: { x: 0.17, y: 0.36, r: [0.095, 0.1], pupil: 0.7 },
  brows: { y: 0.21, length: 0.2, thickness: 0.04, angle: -0.1 },
  mouth: { y: 0.56, width: 0.16, smile: 0, interior: '#7a2430', tongue: '#ff8a9a' },
};

/** A bored face and the round stamp at the bottom on its left, with a worn edge. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const x = w * 0.73, y = h * 0.74, r = w * 0.18;
  g.fillStyle = STAMP; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8f1f1c'; g.lineWidth = w * 0.022;
  g.beginPath(); g.arc(x, y, r * 0.72, 0.3, Math.PI * 1.7); g.stroke();
  g.beginPath(); g.arc(x, y, r * 0.4, 2, Math.PI * 2.6); g.stroke();
  paintFace(STYLE, g, w, h, e);
}

export default {
  family: 'item', temperament: 'dry',
  char: {
    maxRotation: 0.7, rhythm: 1.1, breathe: 0.012, hands: 'hand',
    listen: { lean: 0.08, eyelid: 0.55, brow: -0.2 },
    rest: { eyelid: 0.45, brow: 0 },
    // Stamps the paperwork: raises its right hand and brings it down sharply, without changing its face.
    ownGesture: {
      duration: 1.6,
      move(u, p) {
        const rise = envelope(u, 0, 0.35, 0.45, 0.5), hit = envelope(u, 0.45, 0.5, 0.6, 0.8);
        p.arm[1].forward += 1.3 * rise + 0.5 * hit; p.arm[1].elbow += 0.9 * rise;
        p.bounce -= 0.012 * hit; p.nod += 0.08 * hit; p.eyelid = Math.max(p.eyelid, 0.6);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.1, 0] },
    armL: { parent: 'torso', on: [0.15, 0.13, 0.12], mirror: true },
    forearmL: { parent: 'armL', on: [0.18, 0.1, 0.24], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.09, 0.3], mirror: true },
    legL: { parent: null, on: [0.12, 0.03, 0.29], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.315, FRONT + 0.004], t: [0.36, 0.31], paint: face },
  pieces: [
    // Folded paper: the flat front with the tip shifted to its right and the edges beveled back.
    { on: 'head', shape: { type: 'extrusion', outline: FRONT_PAPER, depth: 0.16, bevel: 0.08, tune: TUNE }, color: PAPER },
    // The top corner on its right folded forward, peeking out from the side.
    { on: 'head', shape: { type: 'extrusion', outline: [[-0.07, 0.69], [-0.285, 0.5], [-0.15, 0.43]], depth: 0.02 }, pos: [0, 0, FRONT + 0.01], color: FOLD, outline: 0.6 },
    // Fold running from the tip down to the side.
    { on: 'head', shape: { type: 'tube', points: [[-0.025, 0.66, FRONT + 0.002], [0.07, 0.55, FRONT + 0.002], [0.185, 0.49, FRONT + 0.002]], r: 0.005 }, color: FOLD, outline: 0 },
    // Diagonal crease across the back, like the back drawing (on the tilted back).
    { on: 'head', shape: { type: 'tube', points: [[0.1, 0.5, behind(0.5) - 0.003], [0.0, 0.36, behind(0.36) - 0.003], [-0.15, 0.2, behind(0.2) - 0.003]], r: 0.007 }, color: FOLD, outline: 0 },
    // Short little arms with hands on the knees and little paper legs.
    { on: 'armL', shape: { type: 'capsule', from: [0.15, 0.13, 0.12], a: [0.18, 0.1, 0.24], r: 0.035 }, color: PAPER, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.18, 0.1, 0.24], a: [0.13, 0.09, 0.3], r: 0.033 }, color: PAPER, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.05, 0.034, 0.045] }, pos: [0.125, 0.085, 0.31], color: PAPER, mirror: true },
    ...[-0.02, 0.012].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [0.125 + dx, 0.08, 0.335], a: [0.125 + dx, 0.05, 0.345], r: 0.013 }, color: PAPER, mirror: true, outline: 0.5 })),
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.04, 0.05], a: [0.12, 0.03, 0.29], r: 0.045 }, color: PAPER, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.03, 0.29], a: [0.12, -0.17, 0.3], r: 0.04 }, color: PAPER, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.05, 0.03, 0.065] }, pos: [0.12, -0.2, 0.32], color: PAPER, mirror: true },
  ],
} satisfies Description;
