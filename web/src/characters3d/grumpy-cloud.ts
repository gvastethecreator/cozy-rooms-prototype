// Grumpy Cloud: a gray storm cloud with a frown and a little bolt of bad mood stuck on top that trembles.
// Reference: assets/characters/grumpy-cloud/source.webp. The cloud is head and body at once; hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle } from './face';

const GRAY = '#505058', RAY = '#ffe11a';

const ANGER: FaceStyle = {
  skin: GRAY, stroke: 0.04,
  eyes: { x: 0.18, y: 0.44, r: [0.16, 0.18], pupil: 0.46 },
  brows: { y: 0.16, length: 0.3, thickness: 0.09, angle: 0.5 },
  mouth: { y: 0.8, width: 0.24, smile: -0.7, interior: '#5a1420', tongue: '#e8707e' },
};
// When listening it softens a bit: relaxed brows and a half smile, as in the sheet.
const CALM: FaceStyle = { ...ANGER, brows: { ...ANGER.brows!, angle: -0.15, thickness: 0.05 }, mouth: { ...ANGER.mouth!, smile: -0.1 } };

/** A puff of the cloud: with an outline, so the edge of each lump shows as in the sheet. */
const bun = (pos: V3, r: number, mirror = true): Piece => ({ on: 'head', shape: { type: 'ellipsoid', r: [r, r * 0.95, r], segs: [14, 10] }, pos, color: GRAY, mirror, outline: 1 });
const fingers = (x: number, y: number, z: number): Piece[] => [0.026, 0, -0.026].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.018 }, color: GRAY, mirror: true, outline: 0.6,
}));

export default {
  family: 'soft', temperament: 'dry',
  size: 1.08,
  char: {
    maxRotation: 0.7, rhythm: 1.4, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.05, eyelid: 0.4, brow: 0 },
    rest: { eyelid: 0.12, brow: -0.25 },
    // Grumbles: it puffs up, trembles and frowns harder; the little bolt shakes by itself.
    ownGesture: {
      duration: 1.4,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.75, 1);
        p.brow -= 0.7 * e; p.eyelid = Math.max(p.eyelid, 0.3 * e);
        p.lean += Math.sin(u * 40) * 0.05 * e; p.nod += 0.08 * e; p.bounce += 0.012 * e;
      },
    },
  },
  face: {
    on: 'head', pos: [0, 0.32, 0.2], t: [0.52, 0.38],
    eyebrow: { center: [0, 0.3, 0], r: [0.34, 0.31, 0.245] },
    style: ANGER,
    paint: (g, w, h, e) => paintFace(e.status === 'listen' ? CALM : ANGER, g, w, h, e),
  },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.06, 0] },
    armL: { parent: 'head', on: [0.25, 0.2, 0.1], mirror: true },
    forearmL: { parent: 'armL', on: [0.29, 0.1, 0.18], mirror: true },
    handL: { parent: 'forearmL', on: [0.16, 0.07, 0.28], mirror: true },
    legL: { parent: null, on: [0.12, 0.04, 0.26], mirror: true },
  },
  chains: [
    // Bone of the little bolt: it trembles with bad mood, faster when talking.
    { name: 'ray', on: 'head', points: [[-0.01, 0.56, 0], [-0.03, 0.75, 0]], bones: 1, moves: { type: 'hang', amplitude: 0.12, rhythm: 3.2 } },
  ],
  pieces: [
    // The cloud's belly and its puffs: on top, on the sides, below and at the back.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.3, 0.27, 0.24] }, pos: [0, 0.3, 0], color: GRAY },
    bun([0, 0.52, -0.03], 0.12, false),
    bun([0.16, 0.48, -0.03], 0.11),
    bun([0.29, 0.36, -0.03], 0.1),
    bun([0.3, 0.2, -0.02], 0.1),
    bun([0.17, 0.07, 0], 0.1),
    bun([0, 0.05, 0], 0.1, false),

    // The little bolt, stuck on top and a little crooked.
    { on: 'ray.0', shape: { type: 'extrusion', outline: [[0, 0], [0.08, 0.11], [0.03, 0.105], [0.085, 0.21], [-0.025, 0.21], [-0.045, 0.085], [0.005, 0.095]], depth: 0.035, bevel: 0.008 }, pos: [-0.01, 0.57, 0.0], rot: [0, 0, -14], esc: [1.35, 1.35, 1.2], color: RAY, outline: 0.8 },

    // Little gray arms with hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.25, 0.2, 0.1], a: [0.29, 0.1, 0.18], r: 0.036 }, color: GRAY, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.29, 0.1, 0.18], a: [0.16, 0.07, 0.28], r: 0.034 }, color: GRAY, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.056, 0.038, 0.054] }, pos: [0.155, 0.07, 0.29], color: GRAY, mirror: true },
    ...fingers(0.15, 0.065, 0.295),
    { on: 'handL', shape: { type: 'capsule', from: [0.11, 0.075, 0.285], a: [0.097, 0.055, 0.31], r: 0.016 }, color: GRAY, mirror: true, outline: 0.6 },

    // Short, thick legs with round feet.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.05, 0.06], a: [0.12, 0.04, 0.26], r: 0.06 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.04, 0.26], a: [0.125, -0.22, 0.27], r: 0.058 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.042, 0.088] }, pos: [0.13, -0.255, 0.3], color: GRAY, mirror: true },
  ],
} satisfies Description;
