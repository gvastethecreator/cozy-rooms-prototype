// Floating Eye: a giant purple eye with red veins, a green iris, a little mouth below and a dripping ruff of drool.
// Despite the name, in the sheet it sits on bowed legs. Reference: assets/characters/floating-eye/source.webp.
import type { Chain, Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';

const PURPLE = '#b956c4', LEG = '#a64cae', VEIN = '#e2382e', DROOL = '#f4edcf', INK = '#141418';
const R = 0.29, CY = 0.39;

/** Point on the eye: `a` degrees from the top, `b` degrees around (0 = front, 90 = its left). */
const eyebrow = (a: number, b: number, k = 1.004): V3 => {
  const t = (a * Math.PI) / 180, f = (b * Math.PI) / 180;
  return [R * k * Math.sin(t) * Math.sin(f), CY + R * k * Math.cos(t), R * k * Math.sin(t) * Math.cos(f)];
};
/** Veins on the sides and the back: branching red lines, without an outline. */
const vein = (a: number, b: number, da: number, db: number): Piece[] => [
  { on: 'head', shape: { type: 'tube', points: [eyebrow(a, b), eyebrow(a + da * 0.5, b + db * 0.4), eyebrow(a + da, b + db)], r: 0.0055 }, color: VEIN, outline: 0 },
  { on: 'head', shape: { type: 'tube', points: [eyebrow(a + da * 0.5, b + db * 0.4), eyebrow(a + da * 0.75, b + db * 0.4 + 14)], r: 0.0045 }, color: VEIN, outline: 0 },
];

/** Front veins, the green iris with its eyelid, and the mouth: serious, with teeth when talking, a smile when listening. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  // Happy: the lower eyelid rises (half moon) and the smile grows; surprised, the eyelid rises and the pupil shrinks.
  const cx = w / 2, cy = h * 0.36, ri = w * 0.27, asleep = e.status === 'away', cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  g.lineCap = g.lineJoin = 'round';
  // Fixed veins that come in from the edges toward the iris.
  g.strokeStyle = VEIN; g.lineWidth = w * 0.018;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, r0 = w * 0.48, r1 = w * 0.3;
    if (Math.abs(a - Math.PI / 2) < 0.4) continue; // the mouth stays clean
    const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0, x1 = cx + Math.cos(a + 0.12) * r1, y1 = cy + Math.sin(a + 0.12) * r1;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
    g.moveTo((x0 + x1) / 2, (y0 + y1) / 2); g.lineTo((x0 + x1) / 2 + Math.cos(a + 1) * w * 0.05, (y0 + y1) / 2 + Math.sin(a + 1) * w * 0.05);
    g.stroke();
  }
  // Green iris with a dark ring, a pupil and two highlights; the gaze shifts it a little.
  const ix = cx + e.gaze * w * 0.05;
  g.fillStyle = '#62d64a'; g.beginPath(); g.arc(ix, cy, ri, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2f9a30'; g.lineWidth = w * 0.03; g.beginPath(); g.arc(ix, cy, ri * 0.72, 0, Math.PI * 2); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(ix, cy, ri * 0.48 * (1 - 0.4 * surprise), 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(ix + ri * 0.28, cy - ri * 0.3, ri * 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(ix + ri * 0.08, cy - ri * 0.45, ri * 0.08, 0, Math.PI * 2); g.fill();
  // Purple eyelid coming down from above; asleep, it covers everything and the lash line remains.
  const q = Math.min(1, e.eyelid), p = asleep ? 1 : (q > 0.9 ? q : q * (1 - 0.75 * cheerful)) * (1 - surprise), rp = ri * 1.12;
  if (cheerful > 0.05 && !asleep) {
    const down = cy + rp - 0.8 * rp * cheerful, arc = rp * 0.3 * cheerful;
    g.save(); g.beginPath(); g.arc(ix, cy, rp, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#a84bb3'; g.beginPath(); g.moveTo(ix - rp, cy + rp); g.lineTo(ix - rp, down + arc); g.quadraticCurveTo(ix, down - arc, ix + rp, down + arc); g.lineTo(ix + rp, cy + rp); g.fill();
    g.strokeStyle = INK; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(ix - rp, down + arc); g.quadraticCurveTo(ix, down - arc, ix + rp, down + arc); g.stroke();
    g.restore();
  }
  if (p > 0.02) {
    g.save(); g.beginPath(); g.arc(ix, cy, rp, 0, Math.PI * 2); g.clip();
    const edge = cy - rp + 2 * rp * p;
    g.fillStyle = '#a84bb3'; g.fillRect(ix - rp, cy - rp, rp * 2, edge - (cy - rp));
    g.restore();
    g.strokeStyle = INK; g.lineWidth = w * 0.03;
    const dx = Math.sqrt(Math.max(0, rp * rp - (edge - cy) ** 2));
    g.beginPath(); g.moveTo(ix - dx, edge); g.quadraticCurveTo(ix, edge + (p > 0.95 ? rp * 0.25 : rp * 0.08), ix + dx, edge); g.stroke();
  }
  g.strokeStyle = INK; g.lineWidth = w * 0.03; g.beginPath(); g.arc(ix, cy, p > 0.02 ? rp : ri, 0, Math.PI * 2); g.stroke();
  // Mouth.
  const by = h * 0.75, m = w * 0.085;
  g.lineWidth = w * 0.03; g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + e.mouth * 0.08), width = m * 1.2;
    g.fillStyle = '#3a0d12'; g.ellipse(cx, by + height * 0.3, width, height, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff7e0';
    for (const k of [-1, 0, 1]) {
      g.fillRect(cx + k * width * 0.45 - width * 0.16, by + height * 0.3 - height * 0.9, width * 0.32, height * 0.38);
      g.fillRect(cx + k * width * 0.45 - width * 0.16 + (k ? 0 : width * 0.2), by + height * 0.3 + height * 0.55, width * 0.3, height * 0.35);
    }
  } else if (e.status === 'listen' || cheerful > 0.05) { const k = 1 + 0.4 * cheerful; g.moveTo(cx - m * k, by - h * 0.01 * k); g.quadraticCurveTo(cx, by + h * 0.05 * k, cx + m * k, by - h * 0.01 * k); g.stroke(); }
  else { const k = asleep ? 0.5 : 1; g.moveTo(cx - m * k, by + h * 0.008); g.quadraticCurveTo(cx, by - h * 0.012, cx + m * k, by + h * 0.008); g.stroke(); }
}

/** Drop of drool: a tube that widens at the tip and sways. */
const drop = (b: number, length: number, i: number): Chain => {
  const [x, , z] = eyebrow(90, b, 0.68);
  return { name: `drop${i}`, on: 'head', points: [[x, 0.1, z], [x * 1.05, 0.1 - length * 0.5, z * 1.05], [x * 1.08, 0.1 - length, z * 1.08]], bones: 2, r: [0.026, 0.03], color: DROOL, outline: 0.7, moves: { type: 'wave', amplitude: 0.12, rhythm: 1.8 } };
};
const DROPS: [number, number][] = [[-55, 0.07], [-22, 0.1], [8, 0.13], [38, 0.08], [70, 0.06], [140, 0.08], [180, 0.11], [-140, 0.07]];

const fingers = (x: number, y: number, z: number): Piece[] => [0.022, 0, -0.022].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.018], a: [x + dx * 1.15, y - 0.035, z + 0.04], r: 0.015 }, color: LEG, mirror: true, outline: 0.6,
}));

export default {
  family: 'ball',
  char: {
    maxRotation: 0.9, rhythm: 1.3, breathe: 0.016, hands: 'hand',
    // Short arms: the glass and the cookie at the fingertips, toward the mouth; in the fist they stayed at the collar.
    grip: [0, 0.02, 0.07],
    listen: { lean: 0.06, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0.05, brow: 0 },
    // Looks everywhere very fast, with the whole body behind the iris.
    ownGesture: {
      duration: 1.6,
      move(u, p) {
        const jump = [0, -1, 1, -0.6, 0][Math.min(4, Math.floor(u * 5))];
        p.gaze += jump; p.headRotation += jump * 0.25; p.eyelid = Math.min(p.eyelid, 0);
      },
    },
  },
  face: { on: 'head', pos: [0, CY, 0.2], t: [0.5, 0.5], eyebrow: { center: [0, CY, 0], r: [R, R, R] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.03, 0] },
    head: { parent: 'torso', on: [0, 0.08, 0] },
    armL: { parent: 'head', on: [0.22, 0.2, 0.1], mirror: true },
    forearmL: { parent: 'armL', on: [0.29, 0.11, 0.17], mirror: true },
    handL: { parent: 'forearmL', on: [0.22, 0.08, 0.26], mirror: true },
    legL: { parent: null, on: [0.22, 0.06, 0.24], mirror: true },
  },
  chains: DROPS.map(([b, l], i) => drop(b, l, i)),
  pieces: [
    // The eye, with veins on the sides and the back (the front ones are painted on the face).
    { on: 'head', shape: { type: 'ellipsoid', r: [R, R, R], segs: [28, 18] }, pos: [0, CY, 0], color: PURPLE },
    ...vein(30, 70, 40, 20), ...vein(35, -70, 40, -20), ...vein(60, 100, 30, 25), ...vein(65, -100, 30, -25),
    ...vein(25, 150, 45, 15), ...vein(25, -150, 45, -15), ...vein(55, 175, 40, -20), ...vein(90, 140, 30, 20),
    ...vein(95, -135, 30, -20), ...vein(15, 180, 35, 30), ...vein(110, 80, 25, 15), ...vein(110, -80, 25, -15),
    // Ruff of drool between the eye and the seat.
    { on: 'head', shape: { type: 'torus', R: 0.17, r: 0.045 }, pos: [0, 0.11, 0], rot: [90, 0, 0], color: DROOL, outline: 0.8 },
    { on: 'head', shape: { type: 'cylinder', r: [0.18, 0.15], h: 0.06 }, pos: [0, 0.12, 0], color: DROOL, outline: 0 },

    // Little arms that come down to the spread knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.22, 0.2, 0.1], a: [0.29, 0.11, 0.17], r: 0.03 }, color: LEG, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.29, 0.11, 0.17], a: [0.22, 0.08, 0.26], r: 0.028 }, color: LEG, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.046, 0.032, 0.046] }, pos: [0.215, 0.08, 0.27], color: LEG, mirror: true },
    ...fingers(0.21, 0.075, 0.275),

    // Bowed legs: thighs out, thin shins and feet facing the sides.
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.07, 0.04], a: [0.22, 0.06, 0.24], r: 0.048 }, color: LEG, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.22, 0.06, 0.24], a: [0.24, -0.22, 0.25], r: 0.042 }, color: LEG, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.075, 0.036, 0.058] }, pos: [0.27, -0.25, 0.27], rot: [0, 30, 0], color: LEG, mirror: true },
  ],
} satisfies Description;
