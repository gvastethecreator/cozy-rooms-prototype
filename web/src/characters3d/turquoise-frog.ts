// Turquoise Frog: a skinny frog with noodle arms and legs, bulging eyes on top of the head and a giant smile.
// Reference: assets/characters/turquoise-frog/source.webp. Hips at the origin.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const TURQ = '#2ec2b8', DARK = '#17867f', BELLY = '#ffe543', INK = '#141418';

const STYLE: FaceStyle = {
  skin: TURQ, stroke: 0.028,
  eyes: { x: 0.235, y: 0.33, r: [0.12, 0.13], white: '#ffe23a', pupil: 0.42 },
};

/** Yellow eyes under the domes and an ear-to-ear smile; when talking, upper teeth and a pink tongue. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  const cx = w / 2, y = h * 0.66, m = w * 0.4;
  g.strokeStyle = INK; g.lineWidth = w * 0.03;
  if (e.mouth > 0.05 && e.status !== 'away') {
    const height = h * (0.12 + 0.24 * e.mouth);
    g.beginPath(); g.moveTo(cx - m, y - h * 0.04); g.quadraticCurveTo(cx, y - h * 0.02, cx + m, y - h * 0.04);
    g.quadraticCurveTo(cx + m * 0.5, y + height * 1.6, cx, y + height * 1.3); g.quadraticCurveTo(cx - m * 0.5, y + height * 1.6, cx - m, y - h * 0.04);
    g.fillStyle = '#7a1a2a'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ff7f96'; g.beginPath(); g.ellipse(cx, y + height * 1.35, m * 0.5, height * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - m, y - h * 0.06, m * 2, h * 0.09);
    g.restore(); g.stroke();
  } else {
    const s = e.status === 'away' ? 0.5 : 1;
    g.beginPath(); g.moveTo(cx - m * 1.05, y - h * 0.1 * s); g.quadraticCurveTo(cx, y + h * 0.2 * s, cx + m * 1.05, y - h * 0.1 * s); g.stroke();
  }
}

/** Big webbed foot, from the knee down. */
const leg: [number, number][] = [[-0.03, -0.02], [-0.085, 0.1], [-0.05, 0.09], [-0.026, 0.13], [0, 0.105], [0.026, 0.13], [0.05, 0.09], [0.085, 0.1], [0.03, -0.02]];
const fingers = (x: number, y: number, z: number): Piece[] => [-0.03, 0, 0.03].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx * 0.5, y, z], a: [x + dx * 1.2, y - 0.04, z + 0.045], r: 0.013 }, color: TURQ, mirror: true, outline: 0.6,
}));

export default {
  char: {
    maxRotation: 1.2, rhythm: 1.6, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.12, eyelid: 0.5, brow: 0.2 },
    rest: { eyelid: 0.12, brow: 0 },
    // It sees a fly, follows it with its eyes and catches it in one bite.
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const look = envelope(u, 0, 0.15, 0.5, 0.6), bite = envelope(u, 0.5, 0.55, 0.6, 0.7), chew = envelope(u, 0.65, 0.7, 0.9, 1);
        p.nod -= 0.18 * look; p.headRotation += 0.3 * Math.sin(u * 9) * look; p.gaze += Math.sin(u * 9) * look;
        p.tilt += 0.12 * bite; p.mouth = Math.max(p.mouth, bite, 0.2 * Math.abs(Math.sin(u * 40)) * chew);
        p.eyelid = Math.max(p.eyelid, 0.6 * chew);
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.36, 0] },
    armL: { parent: 'torso', on: [0.085, 0.31, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.2, 0.17, 0.02], mirror: true },
    handL: { parent: 'forearmL', on: [0.18, 0.12, 0.26], mirror: true },
    legL: { parent: null, on: [0.17, 0.07, 0.27], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.5, 0.16], t: [0.38, 0.24], eyebrow: { center: [0, 0.47, 0.02], r: [0.19, 0.12, 0.16] }, paint: face },
  pieces: [
    // A wide head with the two eye domes on top and the dark stripe at the back.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.19, 0.12, 0.16] }, pos: [0, 0.47, 0.02], color: TURQ },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.066, 0.064, 0.064] }, pos: [0.09, 0.555, 0.028], color: TURQ, mirror: true },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.04, 0.08, 0.02], segs: [10, 8] }, pos: [0, 0.49, -0.125], rot: [20, 0, 0], color: DARK, outline: 0 },

    // A thin body with a yellow belly; on the back, a stripe and spots.
    { on: 'torso', shape: { type: 'capsule', from: [0, 0.08, 0], a: [0, 0.3, 0], r: 0.095 }, color: TURQ },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.11, 0.07, 0.085] }, pos: [0, 0.05, 0], color: TURQ, outline: 0 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.075, 0.06, 0.03] }, pos: [0, 0.2, 0.078], color: BELLY, outline: 0.5 },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.035, 0.14, 0.02], segs: [10, 8] }, pos: [0, 0.2, -0.085], color: DARK, outline: 0 },
    ...[0.27, 0.21, 0.15, 0.09].map((y): Piece => ({ on: 'torso', shape: { type: 'ellipsoid', r: [0.013, 0.013, 0.01], segs: [8, 5] }, pos: [0, y, -0.104], color: INK, outline: 0 })),
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.011, 0.011, 0.01], segs: [8, 5] }, pos: [0.06, 0.18, -0.08], color: INK, mirror: true, outline: 0 },

    // Noodle arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.085, 0.31, 0], a: [0.2, 0.17, 0.02], r: 0.026 }, color: TURQ, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.2, 0.17, 0.02], a: [0.18, 0.12, 0.26], r: 0.024 }, color: TURQ, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.035, 0.022, 0.035] }, pos: [0.18, 0.12, 0.27], color: TURQ, mirror: true },
    ...fingers(0.18, 0.115, 0.285),

    // Long thighs, long shins and huge webbed feet.
    { on: 'root', shape: { type: 'capsule', from: [0.06, 0.04, 0.02], a: [0.17, 0.07, 0.27], r: 0.034 }, color: TURQ, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.17, 0.07, 0.27], a: [0.18, -0.36, 0.28], r: 0.03 }, color: TURQ, mirror: true },
    { on: 'legL', shape: { type: 'extrusion', outline: leg, depth: 0.02, bevel: 0.008 }, pos: [0.19, -0.385, 0.29], rot: [90, 0, -15], esc: [1.25, 1.25, 1], color: TURQ, mirror: true },
  ],
} satisfies Description;
