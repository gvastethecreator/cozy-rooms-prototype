// Bigmouth: an orange blob with little ears and spikes on its back; its whole face is a mouth with uneven teeth.
// Reference: assets/characters/bigmouth/source.webp. Hips at the origin. Head and body are a single mass.
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { mood, type Expression } from './face';

const ORANGE = '#fc7a0a', SPIKE = '#e0560c', INK = '#141418', TOOTH = '#fbf1d6';

/** Uneven teeth: [position in the mouth (−1 to 1), width, length]. Two fangs and some small ones. */
const UP: [number, number, number][] = [[-0.55, 0.09, 0.13], [-0.2, 0.06, 0.07], [0.12, 0.07, 0.08], [0.52, 0.09, 0.12]];
const DOWN: [number, number, number][] = [[-0.45, 0.08, 0.08], [-0.05, 0.07, 0.1], [0.35, 0.08, 0.07]];

function tooth(g: CanvasRenderingContext2D, x: number, y: number, width: number, length: number, s: number) {
  g.beginPath(); g.moveTo(x - width / 2, y); g.lineTo(x - width * 0.4, y + s * length * 0.8);
  g.quadraticCurveTo(x, y + s * length * 1.15, x + width * 0.4, y + s * length * 0.8); g.lineTo(x + width / 2, y);
  g.fill(); g.stroke();
}

/**
 * Two dot eyes and the mouth: a smile with hanging fangs, or wide open with a tongue. Happy, the eyes go
 * «^ ^» and the smile curves more; surprised, the eyes grow and the mouth gets rounder.
 */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const lw = w * 0.028, asleep = e.status === 'away', cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = lw;
  const open = e.mouth > 0.05 && !asleep;
  const oy = h * (open ? 0.12 : 0.22), ox = w * 0.16;
  for (const l of [-1, 1]) {
    const x = w / 2 + l * ox;
    if (cheerful > 0.4 && !asleep) { g.beginPath(); g.arc(x, oy + h * 0.03, w * 0.045, Math.PI + 0.3, -0.3); g.stroke(); }
    else if (asleep || e.eyelid * (1 - surprise) > 0.4) { g.beginPath(); g.arc(x, oy - h * 0.02, w * 0.045, 0.3, Math.PI - 0.3); g.stroke(); }
    else { const k = 1 + 0.45 * surprise; g.beginPath(); g.ellipse(x, oy, w * 0.034 * k, w * 0.04 * k * (1 - e.eyelid * (1 - surprise)), 0, 0, Math.PI * 2); g.fill(); }
  }
  const cx = w / 2, m = w * 0.4;
  g.lineWidth = lw * 0.8;
  if (open) {
    const top = h * 0.24, height = h * (0.3 + 0.42 * e.mouth), mm = m * (0.82 + 0.12 * e.mouth) * (1 - 0.3 * surprise);
    g.beginPath(); g.ellipse(cx, top + height / 2, mm, height / 2, 0, 0, Math.PI * 2);
    g.fillStyle = '#721118'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#f45053'; g.beginPath(); g.ellipse(cx, top + height * 0.95, mm * 0.6, height * 0.32, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = TOOTH; g.strokeStyle = INK;
    for (const [p, a, l] of UP) tooth(g, cx + p * mm * 0.8, top - 2, a * w * 1.1, l * h * 1.4, 1);
    for (const [p, a, l] of DOWN) tooth(g, cx + p * mm * 0.8, top + height + 2, a * w * 1.1, l * h * 1.3, -1);
    g.restore();
    g.lineWidth = lw; g.beginPath(); g.ellipse(cx, top + height / 2, mm, height / 2, 0, 0, Math.PI * 2); g.stroke();
  } else {
    // A smile from side to side; the teeth hang below the line.
    const y = h * 0.42, curve = h * ((e.status === 'listen' ? 0.16 : 0.12) + 0.08 * cheerful);
    const point = (u: number) => [cx + u * m, y + (1 - u * u) * curve] as const;
    g.fillStyle = TOOTH; g.strokeStyle = INK;
    for (const [p, a, l] of UP) { const [x, yy] = point(p); tooth(g, x, yy - 1, a * w, l * h * (asleep ? 0.8 : 1), 1); }
    g.lineWidth = lw;
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y + curve * 2, cx + m, y); g.stroke();
  }
}

/** Back spikes, from the crown to the tail: thick triangles swept back. [y, z, width, height, tilt]. */
const spikes: Piece[] = ([[0.6, -0.1, 0.05, 0.09, -20], [0.5, -0.19, 0.065, 0.11, -38], [0.39, -0.23, 0.075, 0.12, -55], [0.28, -0.26, 0.075, 0.12, -68], [0.17, -0.27, 0.07, 0.11, -78], [0.07, -0.25, 0.055, 0.08, -88]] as const)
  .map(([y, z, w, h, inc], i): Piece => ({
    on: i < 2 ? 'head' : 'torso', shape: { type: 'extrusion', outline: [[-w, 0], [w, 0], [w * 0.15, h * 0.9], [0, h], [-w * 0.15, h * 0.9]], depth: 0.035, bevel: 0.012 },
    pos: [0, y, z], rot: [inc, 0, 0], color: SPIKE, outline: 0.7,
  }));
const fingers = (x: number, y: number, z: number): Piece[] => [-0.035, 0, 0.035].map((dx): Piece => ({
  on: 'handL', shape: { type: 'ellipsoid', r: [0.025, 0.026, 0.03], segs: [10, 6] }, pos: [x + dx, y - 0.012, z + 0.04], color: ORANGE, mirror: true, outline: 0.5,
}));
const claws = (x: number, y: number, z: number): Piece[] => [-0.04, 0, 0.04].map((dx): Piece => ({
  on: 'legL', shape: { type: 'ellipsoid', r: [0.028, 0.03, 0.034], segs: [10, 6] }, pos: [x + dx, y, z], color: ORANGE, mirror: true, outline: 0.5,
}));

export default {
  family: 'soft', temperament: 'live',
  char: {
    maxRotation: 1.1, rhythm: 1.6, breathe: 0.026, hands: 'hand',
    listen: { lean: 0.1, eyelid: 0.6, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // A huge yawn and two snaps at the air.
    ownGesture: {
      duration: 2,
      move(u, p) {
        const yawn = envelope(u, 0, 0.25, 0.45, 0.55), bite = envelope(u, 0.55, 0.6, 0.85, 0.95);
        p.mouth = Math.max(p.mouth, yawn, bite * Math.abs(Math.sin((u - 0.55) * 25)));
        p.nod -= 0.25 * yawn; p.eyelid = Math.max(p.eyelid, 0.6 * yawn);
        p.tilt += 0.08 * bite; p.breathe += 0.04 * yawn;
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0.05, 0] },
    head: { parent: 'torso', on: [0, 0.3, 0] },
    armL: { parent: 'torso', on: [0.22, 0.28, 0.06], mirror: true },
    forearmL: { parent: 'armL', on: [0.28, 0.14, 0.12], mirror: true },
    handL: { parent: 'forearmL', on: [0.2, 0.1, 0.27], mirror: true },
    legL: { parent: null, on: [0.17, 0.07, 0.26], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.39, 0.19], t: [0.58, 0.42], eyebrow: { center: [0, 0.4, 0.01], r: [0.28, 0.23, 0.23] }, paint: face },
  pieces: [
    // A single mass: the wide belly below and the head-mouth on top.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.29, 0.22, 0.25] }, pos: [0, 0.17, 0], color: ORANGE },
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.2, 0.12, 0.08] }, pos: [0, 0.1, 0.18], color: '#f06e06', outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.28, 0.23, 0.23] }, pos: [0, 0.4, 0.01], color: ORANGE },
    // Rounded ears on top.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.055, 0.09, 0.04] }, pos: [0.14, 0.61, -0.01], rot: [0, 0, -14], color: ORANGE, mirror: true },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.03, 0.06, 0.02] }, pos: [0.14, 0.61, 0.025], rot: [0, 0, -14], color: SPIKE, mirror: true, outline: 0 },
    ...spikes,

    // Short, fat arms with three-fingered hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.22, 0.28, 0.06], a: [0.28, 0.14, 0.12], r: 0.06 }, color: ORANGE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.28, 0.14, 0.12], a: [0.2, 0.11, 0.26], r: 0.055 }, color: ORANGE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.065, 0.045, 0.06] }, pos: [0.2, 0.1, 0.28], color: ORANGE, mirror: true },
    ...fingers(0.2, 0.1, 0.29),

    // Fat thighs, short shins and three-toed feet.
    { on: 'root', shape: { type: 'capsule', from: [0.14, 0.08, 0.04], a: [0.17, 0.07, 0.26], r: 0.09 }, color: ORANGE, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.17, 0.07, 0.26], a: [0.18, -0.2, 0.27], r: 0.08 }, color: ORANGE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.095, 0.05, 0.11] }, pos: [0.18, -0.24, 0.3], color: ORANGE, mirror: true },
    ...claws(0.18, -0.25, 0.4),
  ],
} satisfies Description;
