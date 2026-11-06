// Raspberry Yeti: a furry raspberry-colored yeti with a sleepy face, little horns and huge feet.
// Reference: assets/characters/raspberry-yeti/source.webp. Hips at the origin; the builder lifts it to the common height.
import type { Description, Piece, V3 } from './builder';
import { paintFace, type FaceStyle, type Expression } from './face';
import { envelope } from './animation';

const HAIR = '#ec4a7c', DARK_HAIR = '#d23866', FACE = '#f7c6a0', HAND = '#f59aa6', HORN = '#f2d7a6', INK = '#141418';

/** Big eyes with the pupils looking up and heavy eyelids (common painter); a calm smile. */
const EYES: FaceStyle = { skin: FACE, eyes: { x: 0.17, y: 0.4, r: [0.15, 0.15], pupil: 0.42, pupilY: -0.35, eyelid: 0.35 } };
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, e);
  const asleep = e.status === 'away' || e.eyelid > 0.92;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = w * 0.035;
  const by = h * 0.74, m = w * 0.13;
  g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + e.mouth * 0.14);
    g.fillStyle = '#7a1e2c'; g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); g.quadraticCurveTo(w / 2 + m, by + height, w / 2, by + height); g.quadraticCurveTo(w / 2 - m, by + height, w / 2 - m, by); g.fill();
    g.save(); g.clip(); g.fillStyle = '#ff7f8f'; g.beginPath(); g.ellipse(w / 2, by + height, m * 0.6, height * 0.45, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.beginPath(); g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); g.quadraticCurveTo(w / 2 + m, by + height, w / 2, by + height); g.quadraticCurveTo(w / 2 - m, by + height, w / 2 - m, by); g.stroke();
  } else {
    const k = asleep ? 0.5 : 0.75, s = e.status === 'listen' ? 0.9 : 0.6;
    g.moveTo(w / 2 - m * k, by); g.quadraticCurveTo(w / 2, by + s * m * k, w / 2 + m * k, by); g.stroke();
  }
}

/** Tuft of fur: a cone from `base` toward `tip`. */
const tuft = (on: string, base: V3, tip: V3, r: number, mirror = true, color = HAIR): Piece =>
  ({ on, shape: { type: 'capsule', from: base, a: tip, r, r2: 0.006 }, color, mirror, outline: 0.7 });
/** Tufts around an ellipsoid: `a` turns around the vertical and `b` goes up, in degrees. */
const fur = (on: string, c: V3, r: V3, points: [number, number][], length: number, thickness: number): Piece[] => points.map(([a, b]) => {
  const ra = (a * Math.PI) / 180, rb = (b * Math.PI) / 180, n: V3 = [Math.sin(ra) * Math.cos(rb), Math.sin(rb), Math.cos(ra) * Math.cos(rb)];
  const base: V3 = [c[0] + n[0] * r[0] * 0.85, c[1] + n[1] * r[1] * 0.85, c[2] + n[2] * r[2] * 0.85];
  // The tip comes out a little and mostly hangs down: long, heavy fur, not spikes.
  const tip: V3 = [base[0] + n[0] * (r[0] * 0.15 + length * 0.5), base[1] + n[1] * length * 0.3 - length, base[2] + n[2] * (r[2] * 0.15 + length * 0.5)];
  return tuft(on, base, tip, thickness, a !== 0 && a !== 180);
});

const fingers = (x: number, y: number, z: number): Piece[] => [0.03, 0, -0.03].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.05, z + 0.05], r: 0.021 }, color: HAND, mirror: true, outline: 0.6,
}));

const HEAD: V3 = [0, 0.56, 0], R_HEAD: V3 = [0.21, 0.2, 0.2], BODY: V3 = [0, 0.2, 0], R_BODY: V3 = [0.23, 0.24, 0.2];

export default {
  temperament: 'slow',
  size: 1.05,
  char: {
    maxRotation: 0.7, rhythm: 0.9, breathe: 0.028, hands: 'hand',
    listen: { lean: 0.08, eyelid: 0.55, brow: 0 },
    rest: { eyelid: 0.4, brow: 0 },
    // A long yawn: closes its eyes, opens its mouth wide and stretches its arms.
    ownGesture: {
      duration: 2.6,
      move(u, p) {
        const e = envelope(u, 0, 0.3, 0.7, 1);
        p.mouth = Math.max(p.mouth, 0.9 * e); p.eyelid = Math.max(p.eyelid, 0.95 * envelope(u, 0.2, 0.35, 0.65, 0.8));
        p.nod -= 0.15 * e; p.breathe += 0.03 * e;
        for (const b of p.arm) { b.raise += 0.7 * e; b.elbow -= 0.4 * e; }
      },
    },
  },
  face: { on: 'head', pos: [0, 0.525, 0.215], t: [0.29, 0.25], eyebrow: { center: [0, 0.525, 0.155], r: [0.15, 0.13, 0.07] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.38, 0.02] },
    armL: { parent: 'torso', on: [0.2, 0.32, 0.03], mirror: true },
    forearmL: { parent: 'armL', on: [0.27, 0.16, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.11, 0.25], mirror: true },
    legL: { parent: null, on: [0.13, 0.05, 0.25], mirror: true },
  },
  pieces: [
    // Furry body with the chest falling in tufts.
    { on: 'torso', shape: { type: 'ellipsoid', r: R_BODY }, pos: BODY, color: HAIR },
    ...fur('torso', BODY, R_BODY, [[90, 20], [90, -20], [140, 10], [180, 0], [180, 35], [160, -25], [120, 40]], 0.1, 0.06),
    ...[-0.1, -0.035, 0.035, 0.1].map((x): Piece => tuft('torso', [x, 0.36, 0.15], [x * 1.1, 0.27, 0.2], 0.05, false)),

    // Head: mane, peach face, bangs and little horns.
    { on: 'head', shape: { type: 'ellipsoid', r: R_HEAD }, pos: HEAD, color: HAIR },
    ...fur('head', HEAD, R_HEAD, [[70, 45], [100, 10], [100, -30], [140, 40], [150, -10], [180, 25], [180, -20]], 0.1, 0.06),
    { on: 'head', shape: { type: 'ellipsoid', r: [0.15, 0.13, 0.07] }, pos: [0, 0.525, 0.155], color: FACE, outline: 0.8 },
    ...[[0.1, 0.12], [0.035, 0.04]].map(([x, d]): Piece => tuft('head', [x, 0.72, 0.12], [x + d * 0.3, 0.635, 0.215], 0.045)),
    tuft('head', [0.18, 0.62, 0.1], [0.185, 0.43, 0.13], 0.05),
    { on: 'head', shape: { type: 'capsule', from: [0.12, 0.7, 0.0], a: [0.16, 0.81, -0.01], r: 0.032, r2: 0.008 }, color: HORN, mirror: true },

    // Furry arms with pink hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.32, 0.03], a: [0.27, 0.16, 0.1], r: 0.065 }, color: HAIR, mirror: true },
    tuft('armL', [0.25, 0.25, 0.04], [0.31, 0.18, 0.0], 0.04),
    { on: 'forearmL', shape: { type: 'capsule', from: [0.27, 0.16, 0.1], a: [0.19, 0.12, 0.22], r: 0.06 }, color: HAIR, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.068, 0.04, 0.062] }, pos: [0.165, 0.11, 0.27], color: HAND, mirror: true },
    ...fingers(0.16, 0.1, 0.28),

    // Thick legs and huge three-toed feet. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.07, 0.05], a: [0.13, 0.05, 0.25], r: 0.085 }, color: HAIR, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.13, 0.05, 0.25], a: [0.135, -0.17, 0.27], r: 0.075 }, color: HAIR, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.1, 0.06, 0.13] }, pos: [0.14, -0.215, 0.31], color: HAIR, mirror: true },
    ...[-0.045, 0, 0.045].map((dx): Piece => ({ on: 'legL', shape: { type: 'ellipsoid', r: [0.03, 0.035, 0.03], segs: [10, 6] }, pos: [0.14 + dx, -0.23, 0.425], color: DARK_HAIR, mirror: true, outline: 0.6 })),
  ],
} satisfies Description;
