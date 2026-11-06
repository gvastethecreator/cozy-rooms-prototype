// Cyclops Slime: a block of green slime full of holes, with a single huge eye and dripping drops.
// Reference: assets/characters/cyclops-slime/source.webp. The block is head and body at once; hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';
import { envelope } from './animation';

const SLIME = '#8ca428', DARK_SLIME = '#6a841b', HOLLOW = '#2f3a10', INK = '#141418';

/**
 * A single eye with slime eyelids, drops falling from the eyelid and a wide mouth. Happy, the lower eyelid rises (the
 * eye as a half moon) and it smiles; surprised, the heavy eyelid rises all the way and the pupil shrinks.
 */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const cx = w / 2, cy = h * 0.38, rx = w * 0.3, ry = w * 0.16, asleep = e.status === 'away', cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = w * 0.03;
  // Slime bags around the eye.
  g.fillStyle = DARK_SLIME;
  g.beginPath(); g.ellipse(cx, cy + ry * 0.2, rx * 1.2, ry * 1.55, 0, 0, Math.PI * 2); g.fill();
  if (asleep || e.eyelid * (1 - surprise) > 0.92) {
    g.beginPath(); g.ellipse(cx, cy, rx * 0.85, ry * 0.4, 0, 0.1, Math.PI - 0.1); g.stroke();
  } else {
    g.fillStyle = '#f4efdc';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    const px = cx + e.gaze * rx * 0.3, pr = ry * 0.85;
    g.fillStyle = '#3fa63a'; g.beginPath(); g.arc(px, cy, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(px, cy, pr * 0.5 * (1 - 0.4 * surprise), 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px + pr * 0.35, cy - pr * 0.35, pr * 0.22, 0, Math.PI * 2); g.fill();
    // Heavy eyelid: it always covers a little and comes down with the blink.
    const q = e.eyelid > 0.9 ? e.eyelid : Math.max(0.15 * (1 - 0.7 * cheerful), e.eyelid * (1 - 0.75 * cheerful));
    const edge = cy - ry + 2 * ry * q * (1 - surprise);
    g.fillStyle = SLIME; g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, edge - cy + ry + 2);
    g.beginPath(); g.moveTo(cx - rx, edge); g.quadraticCurveTo(cx, edge + ry * 0.25, cx + rx, edge); g.stroke();
    if (cheerful > 0.05) {
      const down = cy + ry - 0.85 * ry * cheerful, arc = ry * 0.35 * cheerful;
      g.beginPath(); g.moveTo(cx - rx - 2, cy + ry + 2); g.lineTo(cx - rx - 2, down + arc); g.quadraticCurveTo(cx, down - arc, cx + rx + 2, down + arc); g.lineTo(cx + rx + 2, cy + ry + 2); g.fill();
      g.beginPath(); g.moveTo(cx - rx, down + arc * 0.9); g.quadraticCurveTo(cx, down - arc, cx + rx, down + arc * 0.9); g.stroke();
    }
    g.restore();
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }
  // Eyelid crease and the drops hanging from it.
  g.beginPath(); g.ellipse(cx, cy + ry * 0.2, rx * 1.2, ry * 1.55, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  g.fillStyle = SLIME;
  for (const [x, l] of [[-0.7, 0.9], [0.62, 1.3], [0.85, 0.7]]) {
    const gx = cx + x * rx, top = cy + ry * 0.5;
    g.beginPath(); g.moveTo(gx - 3, top); g.lineTo(gx - 3, top + ry * l); g.arc(gx, top + ry * l, 3, Math.PI, 0, true); g.lineTo(gx + 3, top); g.fill();
    g.lineWidth = w * 0.02; g.stroke(); g.lineWidth = w * 0.03;
  }
  // Mouth: a serious grimace, wide open when talking, a little smile when listening.
  const by = h * 0.84, m = w * 0.22;
  g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + e.mouth * 0.14);
    g.fillStyle = '#5a1420';
    g.moveTo(cx - m, by - height * 0.3); g.quadraticCurveTo(cx, by - height * 0.5, cx + m, by - height * 0.3);
    g.quadraticCurveTo(cx + m * 0.6, by + height, cx, by + height); g.quadraticCurveTo(cx - m * 0.6, by + height, cx - m, by - height * 0.3);
    g.fill(); g.save(); g.clip();
    g.fillStyle = '#f08a98'; g.beginPath(); g.ellipse(cx, by + height, m * 0.6, height * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    const s = asleep ? 0 : (e.status === 'listen' ? 0.5 : -0.25) + 1.0 * cheerful, k = asleep ? 0.5 : 0.8 + 0.15 * cheerful;
    g.moveTo(cx - m * k, by); g.quadraticCurveTo(cx, by + s * m * 0.6, cx + m * k, by); g.stroke();
  }
}

/** Sponge hole: a dark disc barely sunk into the chosen face. */
const hollow = (pos: V3, r: number, axis: 'z' | 'x'): Piece => ({
  on: 'head', shape: { type: 'ellipsoid', r: axis === 'z' ? [r, r, 0.012] : [0.012, r, r], segs: [10, 6] }, pos, color: HOLLOW, outline: 0, mirror: axis === 'x',
});
/** A drip hanging from an edge, with its drop at the tip. */
const jet = (on: string, x: number, y: number, z: number, length: number, mirror = false): Piece =>
  ({ on, shape: { type: 'capsule', from: [x, y, z], a: [x, y - length, z + 0.004], r: 0.022 }, color: SLIME, mirror, outline: 0.6 });

const fingers = (x: number, y: number, z: number): Piece[] => [0.026, 0, -0.026].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.045, z + 0.045], r: 0.019 }, color: SLIME, mirror: true, outline: 0.6,
}));

export default {
  family: 'soft',
  char: {
    maxRotation: 0.8, rhythm: 1.4, breathe: 0.03, hands: 'hand',
    listen: { lean: 0.06, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0.25, brow: 0 },
    // Wobbles all over like jelly.
    ownGesture: {
      duration: 1.4,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.6, 1), tremble = Math.sin(u * Math.PI * 14) * e;
        p.side += 0.05 * tremble; p.breathe += 0.04 * tremble; p.lean -= 0.04 * tremble;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.32, 0.182], t: [0.44, 0.38], paint: face },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.05, 0] },
    armL: { parent: 'head', on: [0.26, 0.2, 0.05], mirror: true },
    forearmL: { parent: 'armL', on: [0.31, 0.1, 0.15], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.07, 0.26], mirror: true },
    legL: { parent: null, on: [0.12, 0.03, 0.27], mirror: true },
  },
  chains: [
    // Two long drops on the bottom edge that wobble.
    { name: 'drop', on: 'head', mirror: true, points: [[0.07, 0.1, 0.17], [0.075, 0.04, 0.18], [0.075, -0.01, 0.18]], r: [0.026, 0.02], color: SLIME, outline: 0.6, moves: { type: 'hang', amplitude: 0.25, rhythm: 2.6 } },
  ],
  pieces: [
    // The sponge block.
    { on: 'head', shape: { type: 'box', t: [0.5, 0.48, 0.36], radio: 0.07 }, pos: [0, 0.3, 0], color: SLIME },
    // Holes: two big ones at the top of the front, several on the sides and the back.
    hollow([0.17, 0.45, 0.18], 0.05, 'z'), hollow([-0.17, 0.45, 0.18], 0.05, 'z'), hollow([0.2, 0.12, 0.18], 0.022, 'z'), hollow([-0.21, 0.16, 0.18], 0.018, 'z'),
    // More small holes on the front, away from the eye and the mouth (the sheet is full of them).
    hollow([0.205, 0.29, 0.18], 0.03, 'z'), hollow([-0.205, 0.31, 0.18], 0.024, 'z'), hollow([0.15, 0.215, 0.18], 0.018, 'z'), hollow([-0.145, 0.235, 0.18], 0.021, 'z'),
    hollow([0.035, 0.5, 0.18], 0.016, 'z'), hollow([-0.06, 0.49, 0.18], 0.012, 'z'), hollow([0, 0.088, 0.18], 0.015, 'z'), hollow([-0.205, 0.42, 0.18], 0.014, 'z'), hollow([0.14, 0.1, 0.18], 0.013, 'z'),
    hollow([0.25, 0.42, 0.06], 0.045, 'x'), hollow([0.25, 0.3, -0.08], 0.05, 'x'), hollow([0.25, 0.17, 0.08], 0.035, 'x'), hollow([0.25, 0.44, -0.12], 0.025, 'x'), hollow([0.25, 0.12, -0.1], 0.03, 'x'), hollow([0.25, 0.27, 0.13], 0.02, 'x'),
    hollow([0.12, 0.44, -0.18], 0.045, 'z'), hollow([-0.14, 0.32, -0.18], 0.05, 'z'), hollow([0.1, 0.22, -0.18], 0.035, 'z'), hollow([-0.05, 0.46, -0.18], 0.025, 'z'), hollow([0.19, 0.3, -0.18], 0.02, 'z'),
    // Drips on the top edge and on the faces.
    jet('head', 0.06, 0.52, 0.182, 0.06), jet('head', -0.12, 0.52, 0.182, 0.04), jet('head', 0.165, 0.51, 0.182, 0.085), jet('head', -0.035, 0.52, 0.182, 0.018), jet('head', 0.0, 0.52, -0.182, 0.07), jet('head', -0.16, 0.5, -0.182, 0.1),
    jet('head', 0.252, 0.5, 0.0, 0.08, true), jet('head', 0.2, 0.08, -0.182, 0.06), jet('head', -0.2, 0.08, 0.182, 0.05),

    // Slime arms that come down to the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.26, 0.2, 0.05], a: [0.31, 0.1, 0.15], r: 0.042 }, color: SLIME, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.31, 0.1, 0.15], a: [0.17, 0.07, 0.26], r: 0.04 }, color: SLIME, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.064, 0.042, 0.06] }, pos: [0.165, 0.065, 0.28], color: SLIME, mirror: true },
    ...fingers(0.16, 0.06, 0.29),
    { on: 'handL', shape: { type: 'capsule', from: [0.112, 0.07, 0.27], a: [0.097, 0.05, 0.295], r: 0.017 }, color: SLIME, mirror: true, outline: 0.6 },

    // Thick legs with drips and round feet. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.12, 0.05, 0.05], a: [0.12, 0.03, 0.27], r: 0.074 }, color: SLIME, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.12, 0.03, 0.27], a: [0.122, -0.22, 0.28], r: 0.066 }, color: SLIME, mirror: true },
    jet('legL', 0.17, 0.0, 0.3, 0.09, true), jet('legL', 0.08, -0.02, 0.31, 0.06, true),
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.075, 0.045, 0.095] }, pos: [0.125, -0.255, 0.31], color: SLIME, mirror: true },
    ...[-0.03, 0, 0.03].map((dx): Piece => ({ on: 'legL', shape: { type: 'ellipsoid', r: [0.022, 0.022, 0.022], segs: [8, 6] }, pos: [0.125 + dx, -0.265, 0.395], color: SLIME, mirror: true, outline: 0.5 })),
  ],
} satisfies Description;
