// Shy Tentacle: a little aqua-green octopus with a huge head, big teary eyes and pink cheeks. Arms,
// legs and two extra tentacles on the sides, all with suckers. Reference: assets/characters/shy-tentacle/source.webp.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression, type Eye } from './face';

const GREEN = '#8fdea6', SUCKER = '#5bb27a', INK = '#141418';
const R = 0.25, CY = 0.46;

const STYLE: FaceStyle = {
  skin: GREEN, stroke: 0.035,
  eyes: { x: 0.205, y: 0.47, r: [0.175, 0.2], pupil: 0.78 },
  brows: { y: 0.1, length: 0.13, thickness: 0.03, angle: -0.35 },
  mouth: { y: 0.82, width: 0.11, smile: 0.7, interior: '#8a2436', tongue: '#ff8fa3' },
  cheeks: { x: 0.37, y: 0.74, r: 0.08, color: '#ff9db0' },
};

/** Eyes from the sheet: a huge pupil with a light blue tear below and two highlights. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  if (e.status === 'away' || e.eyelid > 0.6) return;
  const o = STYLE.eyes as Eye;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * o.x * w, cy = o.y * h, rx = o.r[0] * w, ry = o.r[1] * w, px = cx + e.gaze * rx * 0.35;
    g.save(); g.beginPath(); g.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#6fd6d0';
    g.beginPath(); g.ellipse(px, cy + ry * 0.75, rx * 0.7, ry * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(px - rx * 0.3, cy - ry * 0.3, rx * 0.21, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(px + rx * 0.28, cy + ry * 0.15, rx * 0.12, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = INK; g.lineWidth = Math.max(2, w * 0.035);
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }
}

/** Suckers: darker dots along a segment, without an outline. */
const suckers = (on: string, from: V3, a: V3, n: number, dz = 0.03): Piece[] => Array.from({ length: n }, (_, i): Piece => {
  const k = (i + 0.5) / n;
  return { on, shape: { type: 'ellipsoid', r: [0.013, 0.016, 0.008], segs: [6, 4] }, pos: [from[0] + (a[0] - from[0]) * k, from[1] + (a[1] - from[1]) * k, from[2] + (a[2] - from[2]) * k + dz], color: SUCKER, mirror: true, outline: 0 };
});

export default {
  family: 'tentacles', temperament: 'shy',
  char: {
    maxRotation: 0.6, rhythm: 1.6, breathe: 0.025, hands: 'hand',
    listen: { lean: 0.15, eyelid: 0.42, brow: 0.2 },
    rest: { eyelid: 0.04, brow: 0.4 },
    // Embarrassed: it covers half its face with a tentacle, lowers its head and looks away.
    ownGesture: {
      duration: 2.2,
      move(u, p) {
        const e = envelope(u, 0, 0.25, 0.75, 1);
        p.arm[0].raise += 0.4 * e; p.arm[0].forward += 1.5 * e; p.arm[0].elbow += 1.3 * e;
        p.nod += 0.2 * e; p.lean -= 0.12 * e; p.gaze -= 0.9 * e; p.eyelid = Math.max(p.eyelid, 0.3 * e);
      },
    },
  },
  face: { on: 'head', pos: [0, 0.485, 0.2], t: [0.48, 0.36], eyebrow: { center: [0, CY, 0], r: [R, R, R] }, paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.24, 0] },
    armL: { parent: 'torso', on: [0.12, 0.19, 0.03], mirror: true },
    forearmL: { parent: 'armL', on: [0.19, 0.11, 0.13], mirror: true },
    handL: { parent: 'forearmL', on: [0.11, 0.08, 0.23], mirror: true },
    legL: { parent: null, on: [0.085, 0.04, 0.22], mirror: true },
  },
  chains: [
    // Two extra curled tentacles on the sides of the hips, swaying by themselves.
    { name: 'lateral', on: 'torso', mirror: true, points: [[0.12, 0.08, -0.01], [0.21, 0.06, 0.0], [0.26, 0.1, 0.02], [0.24, 0.155, 0.04]], r: [0.046, 0.018], color: GREEN, moves: { type: 'wave', amplitude: 0.22, rhythm: 1.7 } },
  ],
  pieces: [
    // A huge head on a round little body with a tail at the back.
    { on: 'head', shape: { type: 'ellipsoid', r: [R, R * 0.98, R], segs: [26, 18] }, pos: [0, CY, 0], color: GREEN },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.155, 0.15, 0.13] }, pos: [0, 0.14, 0], color: GREEN },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.07, 0.07, 0.05] }, pos: [0.055, 0.08, -0.095], color: GREEN, mirror: true, outline: 0.6 },
    { on: 'lateralL.1', shape: { type: 'ellipsoid', r: [0.012, 0.014, 0.008], segs: [6, 4] }, pos: [0.22, 0.06, 0.045], color: SUCKER, mirror: true, outline: 0 },
    { on: 'lateralL.2', shape: { type: 'ellipsoid', r: [0.011, 0.012, 0.008], segs: [6, 4] }, pos: [0.265, 0.115, 0.06], color: SUCKER, mirror: true, outline: 0 },

    // Short tentacle arms, with the tip curled over the knee.
    { on: 'armL', shape: { type: 'capsule', from: [0.12, 0.19, 0.03], a: [0.19, 0.11, 0.13], r: 0.044 }, color: GREEN, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.19, 0.11, 0.13], a: [0.11, 0.08, 0.23], r: 0.042 }, color: GREEN, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.058, 0.042, 0.056] }, pos: [0.105, 0.08, 0.25], color: GREEN, mirror: true },
    { on: 'handL', shape: { type: 'tube', points: [[0.11, 0.075, 0.285], [0.12, 0.045, 0.305], [0.11, 0.03, 0.285]], r: 0.019 }, color: GREEN, mirror: true, outline: 0.6 },

    // Tentacle legs with suckers at the front and the tip curling outward.
    { on: 'root', shape: { type: 'capsule', from: [0.075, 0.06, 0.03], a: [0.085, 0.04, 0.22], r: 0.066 }, color: GREEN, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.085, 0.04, 0.22], a: [0.09, -0.19, 0.23], r: 0.06, r2: 0.045 }, color: GREEN, mirror: true },
    { on: 'legL', shape: { type: 'tube', points: [[0.09, -0.19, 0.23], [0.105, -0.24, 0.26], [0.145, -0.245, 0.29], [0.16, -0.215, 0.29]], r: 0.036 }, color: GREEN, mirror: true },
    ...suckers('legL', [0.105, 0.02, 0.22], [0.105, -0.17, 0.23], 3, 0.05),
    ...suckers('legL', [0.068, 0.0, 0.22], [0.068, -0.15, 0.23], 2, 0.05),
    ...suckers('root', [0.14, 0.09, 0.09], [0.145, 0.075, 0.19], 2, 0.0),
  ],
} satisfies Description;
