// Meatball Bat: an indigo ball with a light belly, huge ears, tiny wings on the sides and two
// little fangs that show when talking. Reference: assets/characters/meatball-bat/source.webp. The ball is head
// and body at once; hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const BLUE = '#2e2d9c', LIGHT = '#6266d8', BELLY = '#7590ea', WING = '#585bcc', INK = '#141418';
const CENTER: V3 = [0, 0.27, 0], R: V3 = [0.31, 0.27, 0.28]; // wider than tall, like the sheet

const EYES: FaceStyle = { skin: BLUE, stroke: 0.03, eyes: { x: 0.2, y: 0.36, r: [0.18, 0.2], pupil: 0.36 } };

/** Big eyes with the common painter; the mouth is its own: a little smile, and when talking two fangs and the tongue. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, e);
  const cx = w / 2, by = h * 0.72, m = w * 0.08, asleep = e.status === 'away';
  g.strokeStyle = INK; g.lineWidth = w * 0.03; g.lineCap = 'round';
  g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.1 + e.mouth * 0.2), width = m * 2.1; // as open as in the sheet: smaller, it did not read in the room
    g.fillStyle = '#5c1222'; g.moveTo(cx - width, by); g.quadraticCurveTo(cx, by - h * 0.03, cx + width, by);
    g.quadraticCurveTo(cx + width, by + height, cx, by + height); g.quadraticCurveTo(cx - width, by + height, cx - width, by); g.fill();
    g.save(); g.clip();
    g.fillStyle = '#f0607a'; g.beginPath(); g.ellipse(cx, by + height, width * 0.7, height * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
    // Fangs.
    g.fillStyle = '#ffffff'; g.lineWidth = w * 0.015;
    for (const l of [-1, 1]) {
      g.beginPath(); g.moveTo(cx + l * width * 0.75, by - h * 0.005); g.lineTo(cx + l * width * 0.35, by - h * 0.012); g.lineTo(cx + l * width * 0.55, by + height * 0.42); g.closePath(); g.fill(); g.stroke();
    }
    return;
  }
  const s = asleep ? 0.2 : e.status === 'listen' ? 0.9 : 0.6, k = asleep ? 0.6 : 1;
  g.moveTo(cx - m * k, by); g.quadraticCurveTo(cx, by + s * m, cx + m * k, by); g.stroke();
}

/** Small bat wing, with a scalloped bottom edge and two ribs. Measured from the root. */
const WING_OUTLINE: [number, number][] = [[0, 0.05], [0.1, 0.08], [0.2, 0.1], [0.18, 0.02], [0.14, 0.035], [0.11, -0.04], [0.07, 0], [0.02, -0.05]];
const WING_ROOT: V3 = [0.27, 0.31, -0.06], EAR: V3 = [0.17, 0.42, 0];

const fingers = (on: string, x: number, y: number, z: number): Piece[] => [0.025, 0, -0.025].map((dx): Piece => ({
  on, shape: { type: 'ellipsoid', r: [0.017, 0.016, 0.02], segs: [8, 6] }, pos: [x + dx, y, z], color: BLUE, mirror: true, outline: 0.6,
}));

export default {
  family: 'fly', temperament: 'live',
  walks: 'float', // standing, it flies, like the fly
  char: {
    maxRotation: 1, rhythm: 1.6, breathe: 0.025, hands: 'hand',
    listen: { lean: 0.12, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0.05, brow: 0 },
    // Shakes like a dog: the ball wobbles side to side, the ears flap and it gives a little hop.
    ownGesture: {
      duration: 1.2,
      move(u, p) {
        const e = envelope(u, 0, 0.1, 0.7, 1);
        p.lean += Math.sin(u * 34) * 0.14 * e; p.headRotation += Math.sin(u * 34 + 1) * 0.08 * e;
        p.bounce += 0.03 * Math.sin(Math.PI * u); p.eyelid = Math.max(p.eyelid, 0.9 * e);
      },
    },
  },
  face: { on: 'head', pos: [0, 0.37, 0.24], t: [0.36, 0.24], eyebrow: { center: CENTER, r: R }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.06, 0] },
    armL: { parent: 'head', on: [0.23, 0.2, 0.13], mirror: true },
    forearmL: { parent: 'armL', on: [0.22, 0.12, 0.2], mirror: true },
    handL: { parent: 'forearmL', on: [0.165, 0.085, 0.27], mirror: true },
    legL: { parent: null, on: [0.15, 0.04, 0.24], mirror: true },
  },
  chains: [
    { name: 'ear', on: 'head', mirror: true, points: [[0.165, 0.45, 0], [0.205, 0.58, 0], [0.235, 0.7, 0]], moves: { type: 'hang', amplitude: 0.15, rhythm: 2.2 } },
    { name: 'wing', on: 'head', mirror: true, points: [WING_ROOT, [0.37, 0.36, -0.1], [0.46, 0.39, -0.14]], moves: { type: 'flap', amplitude: 0.22, rhythm: 3.2 } },
  ],
  pieces: [
    // The ball and the light belly.
    { on: 'head', shape: { type: 'ellipsoid', r: R, segs: [24, 16] }, pos: CENTER, color: BLUE },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.21, 0.15, 0.1] }, pos: [0, 0.14, 0.18], color: BELLY, outline: 0 },

    // Big ears, lighter inside.
    { on: 'earL.0', shape: { type: 'extrusion', outline: [[-0.125, -0.01], [0.13, 0.01], [0.115, 0.16], [0.08, 0.31], [0.0, 0.18]], depth: 0.06, bevel: 0.015 }, pos: EAR, rot: [0, 32, -6], color: BLUE, mirror: true },
    { on: 'earL.0', shape: { type: 'extrusion', outline: [[-0.055, 0.05], [0.08, 0.06], [0.065, 0.24], [0.015, 0.15]], depth: 0.01 }, pos: [EAR[0] + 0.035, EAR[1], 0.03], rot: [0, 32, -6], color: LIGHT, mirror: true, outline: 0 },

    // Little wings that flap slowly on the sides.
    { on: 'wingL.0', shape: { type: 'extrusion', outline: WING_OUTLINE, depth: 0.012, bevel: 0.004 }, pos: WING_ROOT, rot: [0, -25, 0], color: WING, mirror: true, outline: 0.6 },
    ...[[0.2, 0.1], [0.11, -0.04]].map(([x, y]): Piece => ({ on: 'wingL.0', shape: { type: 'capsule', from: [0, 0.04, 0.008], a: [x * 0.95, y * 0.95, 0.008], r: 0.006 }, pos: WING_ROOT, rot: [0, -25, 0], color: '#4848bd', mirror: true, outline: 0 })),

    // Little arms with three-fingered paws on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.23, 0.2, 0.13], a: [0.22, 0.12, 0.2], r: 0.036 }, color: BLUE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.22, 0.12, 0.2], a: [0.165, 0.085, 0.27], r: 0.033 }, color: BLUE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.045, 0.034, 0.045] }, pos: [0.16, 0.08, 0.28], color: BLUE, mirror: true },
    ...fingers('handL', 0.16, 0.07, 0.315),

    // Short legs: thigh on the root, shin and a foot with toes hanging from the knee.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.05, 0.06], a: [0.15, 0.04, 0.24], r: 0.06 }, color: BLUE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.15, 0.04, 0.24], a: [0.16, -0.11, 0.25], r: 0.05 }, color: BLUE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.06, 0.035, 0.07] }, pos: [0.16, -0.135, 0.28], color: BLUE, mirror: true },
    ...fingers('legL', 0.16, -0.145, 0.34),
  ],
} satisfies Description;
