// Grumpy Ogre: an olive-green ogre, chubby and neckless, with a frown, orange eyes and spots on the back.
// Reference: assets/characters/grumpy-ogre/source.webp. Hips at the origin.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

// Greener than before: with the room's warm light the skin came out golden, and the sheet is olive.
const OLIVE = '#7d7440', BLOTCH = '#57502a', BELLY = '#8a804c', INK = '#141418';

const EYES: FaceStyle = {
  skin: OLIVE, stroke: 0.03,
  // Eyes, brows and mouth as big as in the sheet: smaller, the face did not read from the room.
  eyes: { x: 0.19, y: 0.37, r: [0.13, 0.09], white: '#ff9a3a', iris: '#2a1a08', pupil: 0.45 },
  brows: { y: 0.14, length: 0.32, thickness: 0.085, angle: 0.42, color: '#4a4220' },
};

/** Orange eyes under the frown, wrinkles on the forehead and a downturned grimace; when talking, it shouts. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, { ...e, eyelid: Math.max(e.eyelid, 0.3) });
  const asleep = e.status === 'away';
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = w * 0.018;
  // Frown line and chubby cheeks.
  g.beginPath(); g.moveTo(w / 2, h * 0.08); g.lineTo(w / 2, h * 0.18); g.stroke();
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * w * 0.3, h * 0.58, w * 0.07, l > 0 ? Math.PI * 0.6 : Math.PI * 0.1, l > 0 ? Math.PI * 0.9 : Math.PI * 0.4); g.stroke(); }
  const cx = w / 2, y = h * 0.68, m = w * 0.22;
  g.lineWidth = w * 0.034;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.08 + 0.2 * e.mouth);
    g.beginPath(); g.moveTo(cx - m * 1.2, y + height * 0.2); g.quadraticCurveTo(cx, y - height * 0.6, cx + m * 1.2, y + height * 0.2);
    g.quadraticCurveTo(cx + m, y + height * 1.5, cx, y + height * 1.4); g.quadraticCurveTo(cx - m, y + height * 1.5, cx - m * 1.2, y + height * 0.2);
    g.fillStyle = '#3a1608'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#d06a5a'; g.beginPath(); g.ellipse(cx, y + height * 1.3, m * 0.8, height * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    // Downturned grimace; when listening, to the side, a bit smug.
    const lean = e.status === 'listen' ? 1 : 0, s = asleep ? 0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y + h * 0.05 * s); g.quadraticCurveTo(cx, y - h * (0.06 - lean * 0.08) * s, cx + m, y + h * (0.05 - lean * 0.08) * s); g.stroke();
  }
}

/** Dark spots on the back and the sides: [x, y, z, rx, ry]. */
const blotches: Piece[] = ([[0.12, 0.34, -0.2, 0.08, 0.06], [-0.1, 0.2, -0.24, 0.1, 0.07], [0.15, 0.1, -0.22, 0.07, 0.05], [-0.04, 0.42, -0.14, 0.06, 0.05], [0.24, 0.22, -0.12, 0.05, 0.06], [-0.22, 0.32, -0.1, 0.05, 0.05], [0.0, 0.62, -0.08, 0.06, 0.04]] as const)
  .map(([x, y, z, rx, ry]): Piece => ({ on: y > 0.5 ? 'head' : 'torso', shape: { type: 'ellipsoid', r: [rx, ry, 0.04], segs: [10, 6] }, pos: [x, y, z], rot: [0, Math.atan2(x, -z) * -57.3, 0], color: BLOTCH, outline: 0 }));
const fingers = (x: number, y: number, z: number): Piece[] => [-0.032, 0, 0.032].map((dx): Piece => ({
  on: 'handL', shape: { type: 'ellipsoid', r: [0.024, 0.026, 0.03], segs: [10, 6] }, pos: [x + dx, y - 0.015, z + 0.035], color: OLIVE, mirror: true, outline: 0.5,
}));

export default {
  temperament: 'dry',
  size: 1.05,
  char: {
    maxRotation: 0.7, rhythm: 1.1, breathe: 0.03, hands: 'hand',
    listen: { lean: 0.06, eyelid: 0.55, brow: -0.1 },
    rest: { eyelid: 0.35, brow: -0.4 },
    // Crosses its arms, huffs and looks away.
    ownGesture: {
      duration: 2.6,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.8, 1), huff = envelope(u, 0.3, 0.4, 0.5, 0.6);
        for (const b of p.arm) { b.raise += 0.45 * e; b.forward += 0.9 * e; b.elbow += 1.7 * e; }
        p.headRotation += 0.45 * envelope(u, 0.35, 0.5, 0.8, 0.95); p.nod -= 0.1 * e;
        p.breathe += 0.05 * huff; p.brow -= 0.4 * e;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0.05, 0] },
    head: { parent: 'torso', on: [0, 0.4, 0.04] },
    armL: { parent: 'torso', on: [0.25, 0.36, 0.03], mirror: true },
    forearmL: { parent: 'armL', on: [0.32, 0.17, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.22, 0.1, 0.27], mirror: true },
    legL: { parent: null, on: [0.2, 0.06, 0.27], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.54, 0.17], t: [0.36, 0.26], eyebrow: { center: [0, 0.53, 0.03], r: [0.2, 0.16, 0.17] }, paint: face },
  pieces: [
    // A small head sunk into a huge body, with a double chin.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.2, 0.16, 0.17] }, pos: [0, 0.53, 0.03], color: OLIVE },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.17, 0.06, 0.1] }, pos: [0, 0.42, 0.1], color: OLIVE, outline: 0.6 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.31, 0.29, 0.27], segs: [22, 14] }, pos: [0, 0.26, -0.02], color: OLIVE },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.24, 0.13, 0.13] }, pos: [0, 0.13, 0.15], color: BELLY, outline: 0.6 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.1, 0.05, 0.05] }, pos: [0.1, 0.33, 0.21], rot: [0, 20, -10], color: OLIVE, mirror: true, outline: 0.5 },
    ...blotches,

    // Thick arms with hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.25, 0.36, 0.03], a: [0.32, 0.17, 0.1], r: 0.065 }, color: OLIVE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.32, 0.17, 0.1], a: [0.22, 0.11, 0.27], r: 0.058 }, color: OLIVE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.07, 0.048, 0.065] }, pos: [0.22, 0.1, 0.29], color: OLIVE, mirror: true },
    ...fingers(0.22, 0.1, 0.3),

    // Fat thighs and short shins, with round feet.
    { on: 'root', shape: { type: 'capsule', from: [0.16, 0.08, 0.04], a: [0.2, 0.06, 0.27], r: 0.1 }, color: OLIVE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.2, 0.06, 0.27], a: [0.21, -0.2, 0.28], r: 0.085 }, color: OLIVE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.09, 0.05, 0.11] }, pos: [0.21, -0.24, 0.31], color: OLIVE, mirror: true },
  ],
} satisfies Description;
