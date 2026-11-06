// Sarcastic Purple: a bean-shaped purple critter with droopy eyelids and a «yeah, right» smile.
// Reference: assets/characters/sarcastic-purple/source.webp. Hips at the origin. Head and body are one piece.
import type { Description } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const PURPLE = '#6a3d90', DARK_PURPLE = '#53306f', INK = '#141418';

const EYES: FaceStyle = {
  skin: PURPLE, stroke: 0.026,
  eyes: { x: 0.18, y: 0.36, r: [0.135, 0.09], white: '#f6edc0', pupil: 0.6 },
  brows: { y: 0.12, length: 0.24, thickness: 0.028, angle: -0.15 },
};

/** Half-mast eyes, side wrinkles and the lopsided smile; when talking, open with a tongue. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  // The eyelids never fully rise: it is its bored face.
  paintFace(EYES, g, w, h, { ...e, eyelid: Math.max(e.eyelid, 0.42) });
  const asleep = e.status === 'away';
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = w * 0.016;
  for (const l of [-1, 1]) {
    const x = w / 2 + l * w * 0.31;
    g.beginPath(); g.moveTo(x, h * 0.33); g.lineTo(x + l * w * 0.05, h * 0.3); g.moveTo(x, h * 0.38); g.lineTo(x + l * w * 0.05, h * 0.39); g.stroke();
  }
  const cx = w / 2, y = h * 0.62, m = w * 0.27;
  g.lineWidth = w * 0.026;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.08 + 0.2 * e.mouth);
    g.beginPath(); g.moveTo(cx - m, y - h * 0.03); g.quadraticCurveTo(cx, y + h * 0.04, cx + m * 1.05, y - h * 0.05);
    g.quadraticCurveTo(cx + m * 0.6, y + height * 1.6, cx, y + height * 1.4); g.quadraticCurveTo(cx - m * 0.6, y + height * 1.4, cx - m, y - h * 0.03);
    g.fillStyle = '#3a0f2a'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#e57277'; g.beginPath(); g.ellipse(cx, y + height * 1.4, m * 0.45, height * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - m, y - h * 0.06, m * 2.1, h * 0.07);
    g.restore(); g.stroke();
  } else {
    // A smile from side to side, with teeth, higher on one side.
    const s = asleep ? 0.5 : e.status === 'listen' ? 1.15 : 1;
    g.beginPath(); g.moveTo(cx - m, y - h * 0.04 * s); g.quadraticCurveTo(cx, y + h * 0.16 * s, cx + m * 1.05, y - h * 0.07 * s);
    g.quadraticCurveTo(cx, y + h * 0.05 * s, cx - m, y - h * 0.04 * s);
    if (!asleep) { g.fillStyle = '#ffffff'; g.fill(); }
    g.stroke();
  }
}

export default {
  temperament: 'slow',
  char: {
    maxRotation: 0.9, rhythm: 1.2, breathe: 0.015, hands: 'hand',
    listen: { lean: 0.18, eyelid: 0.5, brow: 0.45 },
    rest: { eyelid: 0.45, brow: 0.1 },
    // Eye roll: looks up to the side, raises its brows and tilts its head.
    ownGesture: {
      duration: 1.6,
      move(u, p) {
        const e = envelope(u, 0, 0.25, 0.7, 1);
        p.gaze += Math.sin(u * Math.PI * 2) * e; p.brow += 0.8 * e; p.lean -= 0.2 * e; p.nod -= 0.1 * e;
        p.eyelid = Math.min(p.eyelid, 0.2);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.22, 0] },
    armL: { parent: 'torso', on: [0.15, 0.24, 0.0], mirror: true },
    forearmL: { parent: 'armL', on: [0.2, 0.11, 0.06], mirror: true },
    handL: { parent: 'forearmL', on: [0.14, 0.07, 0.22], mirror: true },
    legL: { parent: null, on: [0.11, 0.04, 0.24], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.56, 0.17], t: [0.44, 0.3], eyebrow: { center: [0, 0.52, -0.005], r: [0.235, 0.25, 0.195] }, paint: face },
  pieces: [
    // Bean: wide on top (the face, more than half the height) and thinner below, a single mass, as in the sheet.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.235, 0.25, 0.195], segs: [24, 16] }, pos: [0, 0.52, -0.005], color: PURPLE },
    { on: 'torso', shape: { type: 'lathe', profile: [[0, 0], [0.09, 0.005], [0.125, 0.05], [0.14, 0.14], [0.165, 0.25], [0.19, 0.35], [0.08, 0.47]], segs: 22 }, color: PURPLE },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.07, 0.12, 0.03], segs: [10, 8] }, pos: [-0.05, 0.24, -0.155], rot: [0, 0, 8], color: '#7a4ba1', outline: 0 },

    // Long skinny arms, three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.15, 0.24, 0], a: [0.2, 0.11, 0.06], r: 0.024 }, color: PURPLE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.2, 0.11, 0.06], a: [0.14, 0.07, 0.22], r: 0.022 }, color: PURPLE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.04, 0.026, 0.038] }, pos: [0.14, 0.065, 0.235], color: PURPLE, mirror: true },
    ...[-0.022, 0, 0.022].map(dx => ({ on: 'handL', shape: { type: 'capsule' as const, from: [0.14 + dx, 0.06, 0.255] as [number, number, number], a: [0.14 + dx * 1.2, 0.03, 0.27] as [number, number, number], r: 0.012 }, color: DARK_PURPLE, mirror: true, outline: 0.5 })),

    // Long noodle legs and flat feet, toes pointing out.
    { on: 'root', shape: { type: 'capsule', from: [0.07, 0.05, 0.02], a: [0.11, 0.04, 0.24], r: 0.034 }, color: PURPLE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.11, 0.04, 0.24], a: [0.12, -0.36, 0.25], r: 0.03 }, color: PURPLE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.045, 0.022, 0.085] }, pos: [0.135, -0.375, 0.29], rot: [0, 18, 0], color: PURPLE, mirror: true },
  ],
} satisfies Description;
