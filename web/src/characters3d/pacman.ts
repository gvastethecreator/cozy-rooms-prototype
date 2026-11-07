// Pacman: a yellow ball with sleepy eyes, dark circles and little legs with black shoes. When talking, the ball opens in a
// wedge: the lower half is the jaw, and inside the black of the outline shows.
// Reference: assets/characters/pacman/source.webp. The ball is head and body at once; hips at the origin.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const YELLOW = '#ffd80a', SHOE = '#16161a', INK = '#141418';
const R = 0.3, CY = 0.33, CUT = 0.5; // radius, center and where the ball is cut (fraction from the top)

const STYLE: FaceStyle = {
  skin: YELLOW, stroke: 0.045,
  eyes: { x: 0.22, y: 0.47, r: [0.19, 0.13], pupil: 0.5 },
  brows: { y: 0.17, length: 0.3, thickness: 0.05, angle: -0.3 },
};

/** Eyes from the sheet with their dark circles, and the straight little mouth that disappears when the wedge opens. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = w * 0.035;
  if (e.status !== 'away') for (const l of [-1, 1]) for (const k of [0]) {
    const cx = w / 2 + l * 0.22 * w, cy = h * (0.75 + k * 0.08), m = w * (0.1 - k * 0.025);
    g.beginPath(); g.moveTo(cx - m, cy - h * 0.02); g.quadraticCurveTo(cx, cy + h * 0.035, cx + m, cy - h * 0.02); g.stroke();
  }
  if (e.mouth > 0.05) return;
  g.lineWidth = w * 0.04;
  const by = h * 0.92, m = e.status === 'away' ? w * 0.03 : w * 0.05;
  g.beginPath();
  if (e.status === 'listen') { g.moveTo(w / 2 - w * 0.08, by - h * 0.04); g.quadraticCurveTo(w / 2, by + h * 0.04, w / 2 + w * 0.09, by - h * 0.06); }
  else { g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); }
  g.stroke();
}

const fingers = (x: number, y: number, z: number): Piece[] => [0.025, 0, -0.025].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.035, z + 0.042], r: 0.016 }, color: YELLOW, mirror: true, outline: 0.6,
}));
const yCut = CY + R * Math.cos(Math.PI * CUT), rCut = R * Math.sin(Math.PI * CUT) - 0.004;

export default {
  family: 'ball', temperament: 'slow',
  char: {
    maxRotation: 0.8, rhythm: 0.9, breathe: 0.014, hands: 'hand', opening: 0.8,
    // Short arms: the glass and the cookie go at the fingertips, toward the mouth; in the fist they stayed behind it.
    grip: [0, 0.02, 0.07],
    listen: { lean: 0.06, eyelid: 0.38, brow: 0.35 },
    rest: { eyelid: 0.42, brow: 0 },
    // A huge yawn: the wedge opens slowly, it closes its eyes and tips the ball back.
    ownGesture: {
      duration: 2.4,
      move(u, p) {
        const e = envelope(u, 0, 0.35, 0.7, 1);
        p.mouth = Math.max(p.mouth, e); p.eyelid = Math.max(p.eyelid, 0.5 + 0.5 * e);
        p.nod -= 0.18 * e; p.brow += 0.4 * e;
        p.arm[1].raise += 0.6 * e; p.arm[1].forward += 0.3 * e; p.arm[0].raise += 0.6 * e; p.arm[0].forward += 0.3 * e;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.48, 0.2], t: [0.46, 0.29], eyebrow: { center: [0, CY, 0], r: [R, R, R] }, style: STYLE, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.06, 0] },
    jaw: { parent: 'head', on: [0, yCut, -0.14] },
    armL: { parent: 'head', on: [0.25, 0.17, 0.08], mirror: true },
    forearmL: { parent: 'armL', on: [0.28, 0.08, 0.17], mirror: true },
    handL: { parent: 'forearmL', on: [0.16, 0.07, 0.26], mirror: true },
    legL: { parent: null, on: [0.12, 0.04, 0.25], mirror: true },
  },
  pieces: [
    // The split ball: the head with the eyes on top, the jaw below. Together they look round.
    { on: 'head', shape: { type: 'ellipsoid', r: [R, R, R], segs: [28, 18], up: CUT }, pos: [0, CY, 0], color: YELLOW },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [R * 0.993, R * 0.993, R * 0.993], segs: [28, 18], up: 1 - CUT }, pos: [0, CY, 0], rot: [180, 0, 0], color: YELLOW },
    // Black caps on the cut: what shows of the mouth when the wedge opens.
    { on: 'head', shape: { type: 'cylinder', r: [rCut, rCut], h: 0.004, segs: 28 }, pos: [0, yCut + 0.004, 0], color: INK, outline: 0 },
    { on: 'jaw', shape: { type: 'cylinder', r: [rCut, rCut], h: 0.004, segs: 28 }, pos: [0, yCut - 0.004, 0], color: INK, outline: 0 },

    // Thin little arms with four-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.25, 0.17, 0.08], a: [0.28, 0.08, 0.17], r: 0.03 }, color: YELLOW, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.28, 0.08, 0.17], a: [0.16, 0.07, 0.26], r: 0.03 }, color: YELLOW, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.052, 0.036, 0.05] }, pos: [0.15, 0.07, 0.27], color: YELLOW, mirror: true },
    ...fingers(0.15, 0.065, 0.275),
    { on: 'handL', shape: { type: 'capsule', from: [0.11, 0.075, 0.265], a: [0.097, 0.055, 0.29], r: 0.014 }, color: YELLOW, mirror: true, outline: 0.6 },

    // Short thighs, straight shins and big black shoes.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.05, 0.05], a: [0.12, 0.04, 0.25], r: 0.05 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.04, 0.25], a: [0.125, -0.22, 0.26], r: 0.045 }, color: YELLOW, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.075, 0.045, 0.1] }, pos: [0.13, -0.255, 0.29], color: SHOE, mirror: true },
  ],
} satisfies Description;
