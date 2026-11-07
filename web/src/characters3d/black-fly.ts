// Black Fly: a black, furry ball (lots of little bumps) with gray wings on top, a tired face with heavy
// eyelids and dark circles, two little arms on the knees and four thin spider legs. When it gets up, it flies.
// Reference: assets/characters/black-fly/source.webp. The ball is head and body at once; hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';
import { envelope } from './animation';

const BLACK = '#2a2a30', HAIR = '#393941', LEG = '#2b2b31', SKIN = '#33333a', EYELID = '#4a4a54', WING = '#d3d9de', INK = '#0b0b0e';
/**
 * Seated, the ball sits RAISE higher above the seat, on its legs: otherwise the face is below the edge of the bar
 * table and the close-up cannot see it. The size makes up for the extra height (0.777 was the unraised crown: the tip
 * of the wings), so the size does not change.
 */
const RAISE = 0.16, SIZE = 1 + RAISE / 0.777;
const CENTER: V3 = [0, 0.33 + RAISE, 0], R: V3 = [0.35, 0.31, 0.32];

/** Little fur bumps spread over the ball (Fibonacci spiral), except where the face goes. */
const FUZZ: Piece[] = Array.from({ length: 96 }, (_, i): Piece | null => {
  const y = 1 - (2 * (i + 0.5)) / 96, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
  const d = new Array(3) as V3;
  d[0] = Math.cos(a) * rr; d[1] = y; d[2] = Math.sin(a) * rr;
  if (d[2] > 0.42 && d[1] < 0.6 && d[1] > -0.7 && Math.abs(d[0]) < 0.8) return null; // the face stays smooth
  const t = 0.055 + ((i * 37) % 7) * 0.004;
  return { on: 'head', shape: { type: 'ellipsoid', r: [t, t * 0.9, t], segs: [8, 6] }, pos: [CENTER[0] + d[0] * R[0] * 0.97, CENTER[1] + d[1] * R[1] * 0.97, CENTER[2] + d[2] * R[2] * 0.97], color: i % 3 ? HAIR : BLACK, outline: 0.8 };
}).filter((p): p is Piece => p !== null);

/** Tired face: eyes half covered by gray eyelids, dark circles, a two-dot nose and a tiny mouth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const asleep = e.status === 'away', listen = e.status === 'listen';
  g.fillStyle = SKIN; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.49, h * 0.49, 0, 0, Math.PI * 2); g.fill();
  g.lineCap = g.lineJoin = 'round';
  const surprise = mood(e, 'surprise'), cheerful = mood(e, 'cheerful');
  // At room size, bigger and more open eyes, with no dark circles or outlines: white with a pupil on the black.
  const k = (e.small ? 1.2 : 1) * (1 + 0.2 * surprise), rx = w * 0.19 * k, ry = w * 0.12 * k * (e.small ? 1.15 : 1), oy = h * 0.4;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.225;
    // Dark circle.
    g.strokeStyle = '#18181c'; g.lineWidth = w * 0.02;
    if (!e.small) { g.beginPath(); g.ellipse(cx, oy + ry * 0.35, rx * 1.05, ry * 1.15, 0, 0.35, Math.PI - 0.35); g.stroke(); }
    const p = asleep ? 1 : Math.min(1, Math.max(e.eyelid, (e.small ? 0.25 : 0.45) * (1 - surprise)));
    g.save(); g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#f2efe6'; g.fillRect(cx - rx, oy - ry, rx * 2, ry * 2);
    const px = cx + (e.gaze * 0.4 + (listen ? 0.35 : -l * 0.05)) * rx, pr = ry * 0.5;
    g.fillStyle = INK; g.beginPath(); g.arc(px, oy + ry * 0.25, pr, 0, Math.PI * 2); g.fill();
    if (!e.small) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.4, oy, pr * 0.3, 0, Math.PI * 2); g.fill(); }
    // Heavy, round eyelid with a shine.
    const edge = oy - ry + 2 * ry * p;
    g.fillStyle = EYELID; g.beginPath(); g.moveTo(cx - rx - 2, oy - ry - 2); g.lineTo(cx + rx + 2, oy - ry - 2);
    g.lineTo(cx + rx + 2, edge - ry * 0.2); g.quadraticCurveTo(cx, edge + ry * 0.25, cx - rx - 2, edge - ry * 0.2); g.fill();
    if (e.small) { g.restore(); continue; }
    g.strokeStyle = INK; g.lineWidth = w * 0.022; g.beginPath(); g.moveTo(cx - rx, edge - ry * 0.2); g.quadraticCurveTo(cx, edge + ry * 0.25, cx + rx, edge - ry * 0.2); g.stroke();
    g.restore();
    g.strokeStyle = INK; g.lineWidth = w * 0.022; g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#6a6a76'; g.lineWidth = w * 0.012; g.beginPath(); g.ellipse(cx, oy - ry * 0.3, rx * 0.8, ry * 0.5, 0, Math.PI + 0.5, -0.5); g.stroke();
  }
  g.fillStyle = INK;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * w * 0.035, h * 0.6, w * 0.012, 0, Math.PI * 2); g.fill(); }
  const by = h * 0.78, m = w * 0.07;
  g.strokeStyle = INK; g.lineWidth = w * 0.022; g.beginPath();
  const mouth = Math.max(e.mouth, 0.5 * surprise);
  if (mouth > 0.05 && !asleep) {
    const height = h * (0.06 + mouth * 0.17), width = m * (1.4 + mouth * 0.5); // as open as in the sheet: smaller, it did not read in the room
    g.fillStyle = '#5a1a24'; g.ellipse(w / 2, by + height * 0.3, width, height, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#c86a78'; g.beginPath(); g.ellipse(w / 2, by + height * 0.9, width * 0.6, height * 0.4, 0, 0, Math.PI * 2); g.fill();
  } else if (listen || cheerful > 0.3) { g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by + h * 0.05, w / 2 + m, by - h * 0.01); g.stroke(); }
  else { const k = asleep ? 0.6 : 1; g.moveTo(w / 2 - m * k, by + h * 0.01); g.quadraticCurveTo(w / 2, by - h * 0.025, w / 2 + m * k, by + h * 0.01); g.stroke(); }
}

/** Wing: a gray leaf with veins, coming out of the back upward, outward and backward. */
const WING_ROOT: V3 = [0.05, 0.5 + RAISE, -0.25], WING_ROTATION: V3 = [0, 20, 40];
const WING_R: V3 = [0.27, 0.24, -0.1];

/** Thin leg in two segments. */
const leg = (on: string, from: V3, knee: V3, a: V3): Piece[] => [
  { on, shape: { type: 'capsule', from, a: knee, r: 0.022 }, color: LEG, mirror: true },
  { on, shape: { type: 'capsule', from: knee, a, r: 0.019 }, color: LEG, mirror: true },
];

export default {
  family: 'fly', temperament: 'slow', size: SIZE,
  walks: 'float',
  char: {
    maxRotation: 0.6, rhythm: 0.9, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.08, eyelid: 0.55, brow: 0 },
    rest: { eyelid: 0.5, brow: 0 },
    // Yawns: opens its mouth slowly, tips its head back, closes its eyes and stretches its arms.
    ownGesture: {
      duration: 2.6,
      move(u, p) {
        const e = envelope(u, 0, 0.35, 0.7, 1);
        p.mouth = Math.max(p.mouth, e); p.eyelid = Math.max(p.eyelid, 0.95 * e);
        p.nod -= 0.14 * e; p.tilt -= 0.05 * e; p.breathe += 0.03 * e;
        for (const b of p.arm) { b.raise += 0.6 * e; b.elbow -= 0.4 * e; }
      },
    },
  },
  face: { on: 'head', pos: [0, 0.31 + RAISE, 0.3], t: [0.54, 0.34], eyebrow: { center: CENTER, r: R }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02 + RAISE, 0] },
    head: { parent: 'torso', on: [0, 0.05 + RAISE, 0] },
    armL: { parent: 'head', on: [0.28, 0.14 + RAISE, 0.12], mirror: true },
    forearmL: { parent: 'armL', on: [0.34, 0.06 + RAISE * 0.5, 0.22], mirror: true },
    handL: { parent: 'forearmL', on: [0.16, 0.04, 0.31], mirror: true },
    legL: { parent: null, on: [0.14, 0.02, 0.3], mirror: true },
  },
  chains: [
    { name: 'wing', on: 'head', mirror: true, points: [WING_ROOT, [WING_ROOT[0] + WING_R[0] / 2, WING_ROOT[1] + WING_R[1] / 2, WING_ROOT[2] + WING_R[2] / 2], [WING_ROOT[0] + WING_R[0], WING_ROOT[1] + WING_R[1], WING_ROOT[2] + WING_R[2]]], moves: { type: 'flap', amplitude: 0.06, rhythm: 7 } },
  ],
  pieces: [
    // The furry ball: a core and the little bumps.
    { on: 'head', shape: { type: 'ellipsoid', r: R, segs: [22, 14] }, pos: CENTER, color: BLACK },
    ...FUZZ,

    // Gray wings with veins.
    { on: 'wingL.0', shape: { type: 'extrusion', outline: [[0, 0], [0.07, -0.075], [0.21, -0.105], [0.34, -0.075], [0.4, 0], [0.36, 0.055], [0.21, 0.07], [0.07, 0.04]], depth: 0.008, bevel: 0.003 }, pos: WING_ROOT, rot: WING_ROTATION, color: WING, mirror: true, outline: 0.6 },
    ...[[0.39, 0], [0.3, -0.08], [0.28, 0.055], [0.16, -0.09]].map(([x, y]): Piece => ({ on: 'wingL.0', shape: { type: 'capsule', from: [0.02, 0, 0.007], a: [x * 0.95, y * 0.85, 0.007], r: 0.004 }, pos: WING_ROOT, rot: WING_ROTATION, color: '#8d959c', mirror: true, outline: 0 })),

    // Thin little arms with three-fingered hands on the knees of the front legs.
    { on: 'armL', shape: { type: 'capsule', from: [0.28, 0.14 + RAISE, 0.12], a: [0.34, 0.06 + RAISE * 0.5, 0.22], r: 0.022 }, color: LEG, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.34, 0.06 + RAISE * 0.5, 0.22], a: [0.16, 0.04, 0.31], r: 0.02 }, color: LEG, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.035, 0.022, 0.035] }, pos: [0.15, 0.035, 0.32], color: LEG, mirror: true },
    ...[0.022, 0, -0.022].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [0.15 + dx, 0.03, 0.335], a: [0.15 + dx * 1.2, 0.0, 0.355], r: 0.011 }, color: LEG, mirror: true, outline: 0.5 })),

    // Front legs (thigh on the root, shin on the knee) and the back ones, fixed.
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.04 + RAISE, 0.12], a: [0.14, 0.02, 0.3], r: 0.024 }, color: LEG, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.14, 0.02, 0.3], a: [0.15, -0.26, 0.31], r: 0.02 }, color: LEG, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.026, 0.018, 0.034] }, pos: [0.15, -0.27, 0.325], color: LEG, mirror: true },
    ...leg('root', [0.2, 0.06 + RAISE, -0.02], [0.32, 0.05 + RAISE * 0.6, 0.06], [0.33, -0.26, 0.07]),
    { on: 'root', shape: { type: 'ellipsoid', r: [0.026, 0.018, 0.034] }, pos: [0.33, -0.27, 0.085], color: LEG, mirror: true },
  ],
} satisfies Description;
