// Goblin: a small skinny green goblin, a pointed head, one huge ear standing up and the other drooping, sleepless
// eyes and a tusk sticking out. Reference: assets/characters/goblin/source.webp. Hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const GREEN = '#7a9a3b', DARK = '#5f7c26', INK = '#141418';
const C: V3 = [0, 0.43, 0.01];

const STYLE: FaceStyle = {
  skin: GREEN, stroke: 0.03,
  eyes: { x: 0.215, y: 0.4, r: [0.19, 0.14], pupil: 0.45 },
};

/** Heavy-lidded eyes, a crooked little smile with a tusk; when talking, an open mouth with a tongue. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  // The pupils look slightly up, listlessly.
  paintFace(STYLE, g, w, h, { ...e, gaze: e.gaze * 0.6 });
  const cx = w / 2, y = h * 0.74, m = w * 0.15, asleep = e.status === 'away';
  g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round';
  // Dark circles.
  g.lineWidth = w * 0.016;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(cx + l * w * 0.215, h * 0.47, w * 0.17, Math.PI * 0.25, Math.PI * 0.75); g.stroke(); }
  g.lineWidth = w * 0.04;
  let fang = y;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + 0.16 * e.mouth);
    g.beginPath(); g.ellipse(cx, y + height * 0.4, m * 1.1, height, 0, 0, Math.PI * 2);
    g.fillStyle = '#5c1a24'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#f08a9a'; g.beginPath(); g.ellipse(cx, y + height * 1.2, m * 0.8, height * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
    fang = y + height * 0.4 - height;
  } else {
    const k = asleep ? 0.6 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y - h * 0.03); g.quadraticCurveTo(cx, y + h * 0.05, cx + m * 1.1 * k, y - h * 0.05); g.stroke();
  }
  // Tusk on its left (on the right of the canvas).
  if (!asleep) {
    const fx = cx + m * 0.6;
    g.fillStyle = '#fbfbf3'; g.lineWidth = w * 0.015;
    g.beginPath(); g.moveTo(fx - w * 0.04, fang); g.lineTo(fx, fang + h * 0.13); g.lineTo(fx + w * 0.04, fang); g.closePath(); g.fill(); g.stroke();
  }
}

/** Leaf-shaped ear: base at the origin, tip toward +x. */
const EAR: [number, number][] = [[0, -0.045], [0.1, -0.065], [0.22, -0.055], [0.34, -0.025], [0.42, 0.0], [0.33, 0.035], [0.2, 0.06], [0.08, 0.065], [0, 0.05]];
const fingers = (x: number, y: number, z: number): Piece[] => [-0.02, 0, 0.02].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx * 0.5, y, z], a: [x + dx * 1.2, y - 0.035, z + 0.04], r: 0.015 }, color: GREEN, mirror: true, outline: 0.5,
}));

export default {
  temperament: 'slow',
  size: 1.25,
  char: {
    maxRotation: 1.1, rhythm: 1.2, breathe: 0.018, hands: 'hand',
    listen: { lean: 0.16, eyelid: 0.55, brow: 0 },
    rest: { eyelid: 0.4, brow: 0 },
    // A long yawn, tipping its head back, and its eyes close.
    ownGesture: {
      duration: 2.2,
      move(u, p) {
        const e = envelope(u, 0, 0.3, 0.7, 1);
        p.mouth = Math.max(p.mouth, e); p.nod -= 0.18 * e; p.eyelid = Math.max(p.eyelid, 0.95 * e);
        p.arm[0].raise += 0.3 * e; p.arm[1].raise += 0.3 * e; p.tilt -= 0.05 * e;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.28, 0] },
    armL: { parent: 'torso', on: [0.085, 0.23, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.17, 0.11, 0.05], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.07, 0.2], mirror: true },
    legL: { parent: null, on: [0.12, 0.06, 0.21], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.41, 0.2], t: [0.32, 0.22], eyebrow: { center: C, r: [0.205, 0.16, 0.205] }, paint: face },
  chains: [
    // The big ear on its left trembles a little when it moves its head; the small one stays drooping.
    { name: 'ear', on: 'head', points: [[0.14, 0.5, -0.01], [0.23, 0.68, -0.03], [0.3, 0.86, -0.05]], moves: { type: 'hang', amplitude: 0.12, rhythm: 2.4 } },
  ],
  pieces: [
    // An onion head with the point on top and a small pointed nose that shows in profile.
    { on: 'head', shape: { type: 'lathe', profile: [[0, 0.27], [0.12, 0.28], [0.19, 0.34], [0.2, 0.42], [0.18, 0.5], [0.12, 0.57], [0.06, 0.62], [0.018, 0.67], [0, 0.68]], segs: 20 }, pos: [0, 0, 0.01], color: GREEN },
    { on: 'head', shape: { type: 'capsule', from: [0, 0.4, 0.18], a: [0, 0.385, 0.24], r: 0.03, r2: 0.006 }, color: GREEN, outline: 0.6 },
    { on: 'ear.0', shape: { type: 'extrusion', outline: EAR, depth: 0.018, bevel: 0.006 }, pos: [0.14, 0.5, -0.01], rot: [0, 45, 64], esc: [1, 1.75, 1], color: GREEN },
    { on: 'ear.0', shape: { type: 'extrusion', outline: EAR.map(([x, y]) => [x * 0.78 + 0.02, y * 0.55 + 0.004] as [number, number]), depth: 0.006 }, pos: [0.15, 0.5, 0.0], rot: [0, 45, 64], esc: [1, 1.75, 1], color: DARK, outline: 0 },
    // Second leaf of the big ear, folded 50° along its long axis: cupped, so edge-on it does not look like a stick.
    { on: 'ear.0', shape: { type: 'extrusion', outline: EAR.map(([x, y]) => [x * 0.95, y * 0.85] as [number, number]), depth: 0.014, bevel: 0.005 }, pos: [0.14, 0.5, -0.01], rot: [95.5, 70.3, -23.2], esc: [1, 1.75, 1], color: GREEN, outline: 0.7 },
    { on: 'head', shape: { type: 'extrusion', outline: EAR, depth: 0.016, bevel: 0.006 }, pos: [-0.17, 0.47, -0.01], rot: [0, -40, 214], esc: [0.62, 1.2, 1], color: GREEN },

    // A small pear-shaped body with a round belly.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.12, 0.135, 0.1] }, pos: [0, 0.115, 0], color: GREEN },
    { on: 'torso', shape: { type: 'capsule', from: [0, 0.2, 0], a: [0, 0.3, 0], r: 0.045 }, color: GREEN, outline: 0 },

    // Little arms and chubby legs, hands on the knees and round feet.
    { on: 'armL', shape: { type: 'capsule', from: [0.085, 0.23, 0], a: [0.17, 0.11, 0.05], r: 0.03 }, color: GREEN, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.17, 0.11, 0.05], a: [0.13, 0.07, 0.2], r: 0.029 }, color: GREEN, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.042, 0.028, 0.04] }, pos: [0.13, 0.07, 0.21], color: GREEN, mirror: true },
    ...fingers(0.13, 0.065, 0.225),
    { on: 'root', shape: { type: 'capsule', from: [0.07, 0.05, 0.03], a: [0.12, 0.06, 0.21], r: 0.052 }, color: GREEN, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.06, 0.21], a: [0.125, -0.2, 0.22], r: 0.042, r2: 0.036 }, color: GREEN, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.056, 0.034, 0.075] }, pos: [0.13, -0.215, 0.25], color: GREEN, mirror: true },
  ],
} satisfies Description;
