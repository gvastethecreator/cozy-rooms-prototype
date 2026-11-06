// Teary Face: a huge yellow emoji crying buckets, on a small pink body with noodle arms and legs.
// Reference: assets/characters/teary-face/source.webp. Hips at the origin. The head is almost the whole character.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression, type Eye } from './face';

const YELLOW = '#fddf57', PINK = '#fe86a6', DARK_PINK = '#f06e92', INK = '#141418', TEAR = '#6cc4ee';

const EYES: FaceStyle = {
  skin: YELLOW, stroke: 0.026,
  eyes: { x: 0.21, y: 0.4, r: [0.16, 0.17], iris: '#1d2233', pupil: 0.62 },
  brows: { y: 0.12, length: 0.22, thickness: 0.03, angle: -0.4 },
  cheeks: { x: 0.39, y: 0.64, r: 0.07, color: '#ff9aa6' },
};

/** Shiny eyes with the tear pooled below and running down the cheek; a trembling or open mouth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(EYES, g, w, h, e);
  const o = EYES.eyes as Eye, asleep = e.status === 'away';
  g.lineCap = g.lineJoin = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * o.x * w, cy = o.y * h, rx = o.r[0] * w, ry = o.r[1] * w;
    g.fillStyle = TEAR;
    if (!asleep && e.eyelid < 0.92) {
      // Pool of tears in the lower half of the eye, with its shine.
      g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.clip();
      g.beginPath(); g.ellipse(cx, cy + ry * 0.95, rx * 1.1, ry * 0.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx - rx * 0.4, cy - ry * 0.35, rx * 0.16, 0, Math.PI * 2); g.fill();
      g.restore();
      g.strokeStyle = INK; g.lineWidth = w * 0.022; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    }
    // Stream running down the cheek; it grows and shrinks so it looks like it flows.
    const length = h * (0.16 + 0.06 * Math.sin(e.t * 0.6 + l));
    g.globalAlpha = 0.85;
    g.beginPath(); g.moveTo(cx + l * rx * 0.55 - w * 0.025, cy + ry * 0.7); g.lineTo(cx + l * rx * 0.6 + w * 0.025, cy + ry * 0.7);
    g.lineTo(cx + l * rx * 0.7 + w * 0.018, cy + ry * 0.7 + length); g.arc(cx + l * rx * 0.7, cy + ry * 0.7 + length, w * 0.018, 0, Math.PI); g.fill();
    g.globalAlpha = 1;
  }
  const cx = w / 2, y = h * 0.74, m = w * 0.08;
  g.strokeStyle = INK; g.lineWidth = w * 0.022;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.05 + 0.13 * e.mouth), mm = m * 1.6;
    g.beginPath(); g.moveTo(cx - mm, y - height * 0.3); g.quadraticCurveTo(cx, y - height * 0.5, cx + mm, y - height * 0.3);
    g.quadraticCurveTo(cx + mm * 0.8, y + height * 1.3, cx, y + height * 1.2); g.quadraticCurveTo(cx - mm * 0.8, y + height * 1.3, cx - mm, y - height * 0.3);
    g.fillStyle = '#8a1e2e'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#ff7f96'; g.beginPath(); g.ellipse(cx, y + height * 1.1, mm * 0.6, height * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - mm, y - height * 0.6, mm * 2, height * 0.35);
    g.restore(); g.stroke();
  } else if (e.status === 'listen' || asleep) {
    // A resigned little smile.
    g.beginPath(); g.moveTo(cx - m * 1.3, y - h * 0.02); g.quadraticCurveTo(cx, y + h * 0.06, cx + m * 1.3, y - h * 0.03); g.stroke();
  } else {
    // Trembling pout: a wavy line.
    g.beginPath(); g.moveTo(cx - m * 1.2, y + h * 0.02);
    for (let k = 1; k <= 4; k++) g.quadraticCurveTo(cx - m * 1.2 + (k - 0.5) * m * 0.6, y + (k % 2 ? -1 : 1) * h * 0.035, cx - m * 1.2 + k * m * 0.6, y + h * 0.005);
    g.stroke();
  }
}

const fingers = (x: number, y: number, z: number): Piece[] => [-0.022, 0, 0.022].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z], a: [x + dx * 1.15, y - 0.035, z + 0.03], r: 0.012 }, color: YELLOW, mirror: true, outline: 0.5,
}));

export default {
  family: 'ball', temperament: 'shy',
  stretch: false, // short legs: they hang from the seat
  char: {
    maxRotation: 1.0, rhythm: 2.2, breathe: 0.02, hands: 'hand',
    listen: { lean: 0.14, eyelid: 0.42, brow: -0.2 },
    rest: { eyelid: 0.08, brow: 0.2 },
    // Sob: trembles all over, lowers its head and squeezes its eyes.
    ownGesture: {
      duration: 2.2,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.75, 1), hiccup = Math.abs(Math.sin(u * 30)) * e;
        p.nod += 0.18 * e; p.eyelid = Math.max(p.eyelid, 0.75 * e); p.brow += 0.5 * e;
        p.bounce += 0.012 * hiccup; p.lean += 0.05 * Math.sin(u * 30) * e;
        p.arm[0].raise += 0.15 * hiccup; p.arm[1].raise += 0.15 * hiccup;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.18, 0] },
    armL: { parent: 'torso', on: [0.11, 0.17, 0.0], mirror: true },
    forearmL: { parent: 'armL', on: [0.16, 0.08, 0.06], mirror: true },
    handL: { parent: 'forearmL', on: [0.13, 0.06, 0.2], mirror: true },
    legL: { parent: null, on: [0.09, 0.05, 0.2], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.45, 0.22], t: [0.48, 0.4], eyebrow: { center: [0, 0.46, 0], r: [0.27, 0.27, 0.26] }, paint: face },
  pieces: [
    // The big yellow face with its shine on top.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.27, 0.27, 0.26], segs: [24, 16] }, pos: [0, 0.46, 0], color: YELLOW },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.06, 0.025, 0.04], segs: [10, 6] }, pos: [0.1, 0.71, 0.06], rot: [-20, 0, -25], color: '#fff6c4', outline: 0 },

    // Small pink body, like a leotard.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.15, 0.11, 0.11] }, pos: [0, 0.1, 0], color: PINK },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.09, 0.04, 0.08] }, pos: [0, 0.04, -0.02], color: DARK_PINK, outline: 0 },

    // Little yellow arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.11, 0.17, 0], a: [0.16, 0.08, 0.06], r: 0.026 }, color: YELLOW, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.16, 0.08, 0.06], a: [0.13, 0.06, 0.2], r: 0.024 }, color: YELLOW, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.036, 0.026, 0.035] }, pos: [0.13, 0.06, 0.21], color: YELLOW, mirror: true },
    ...fingers(0.13, 0.055, 0.225),

    // Pink thighs, yellow knees and pink shins and little shoes.
    { on: 'root', shape: { type: 'capsule', from: [0.07, 0.06, 0.02], a: [0.09, 0.05, 0.2], r: 0.042 }, color: PINK, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.036, 0.04, 0.036] }, pos: [0.09, 0.03, 0.2], color: YELLOW, mirror: true, outline: 0.6 },
    { on: 'legL', shape: { type: 'capsule', from: [0.09, 0.02, 0.2], a: [0.095, -0.19, 0.21], r: 0.034 }, color: PINK, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.05, 0.03, 0.075] }, pos: [0.1, -0.215, 0.24], color: PINK, mirror: true },
  ],
} satisfies Description;
