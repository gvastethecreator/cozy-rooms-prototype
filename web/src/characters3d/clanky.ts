// Clanky: a portable TV with pipe legs, gloves, sneakers and sunglasses. Its face is on the screen.
// References: assets/characters/clanky/source.webp and reference-clanky.png. Hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { mood, type Expression } from './face';

const BOX = '#e6c08c', FRAME = '#caa26c', PIPE = '#2a2a30', RING = '#43434b', GLOVE = '#f2e8d2', SHOE = '#2f6b78', SOLE = '#efe2c4';

/** Black pipe with rings: the segmented arm and leg from the sheet. */
const pipe = (on: string, from: V3, a: V3, rings = 3): Piece[] => [
  { on, shape: { type: 'capsule', from, a, r: 0.024 }, color: PIPE, mirror: true },
  ...Array.from({ length: rings }, (_, i): Piece => {
    const k = (i + 1) / (rings + 1);
    return { on, shape: { type: 'ellipsoid', r: [0.031, 0.031, 0.031], segs: [8, 5] }, pos: [from[0] + (a[0] - from[0]) * k, from[1] + (a[1] - from[1]) * k, from[2] + (a[2] - from[2]) * k], color: RING, mirror: true, outline: 0.6 };
  }),
];

const grille = (x: number, z: number, lateral: boolean): Piece[] => [0.4, 0.378, 0.356, 0.334, 0.226, 0.204, 0.182, 0.16].map(y => ({
  on: 'head', shape: { type: 'box', t: lateral ? [0.008, 0.011, 0.12] : [0.12, 0.011, 0.008], radio: 0 }, pos: [x, y, z], color: '#3b2f22', mirror: true, outline: 0,
}));

/** Green screen with brows and a mouth; off and with a «z» when away. */
function screen(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const off = e.status === 'away';
  const rear = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.7);
  rear.addColorStop(0, off ? '#2f5a20' : '#a6ee55');
  rear.addColorStop(1, off ? '#16290f' : '#5aa62a');
  g.fillStyle = rear; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.strokeStyle = off ? '#0d1a08' : '#1d3a10'; g.lineCap = 'round'; g.lineWidth = 5;
  // Brows above the sunglasses.
  const cy = 19 - e.brow * 5, cheerful = mood(e, 'cheerful'), anger = mood(e, 'anger'), sad = mood(e, 'sad');
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(w / 2 + s * 14, cy + 2 - e.brow * 2 + 7 * anger - 5 * sad); g.quadraticCurveTo(w / 2 + s * 27, cy - 4, w / 2 + s * 40, cy + 1);
    g.stroke();
  }
  // Mouth: serious, open when talking, a smile when listening, asleep when away.
  const by = 76;
  g.beginPath();
  if (off) { g.moveTo(w / 2 - 9, by); g.lineTo(w / 2 + 9, by); g.stroke(); }
  else if (e.mouth > 0.05) {
    const height = 5 + e.mouth * 15, width = 10 + e.mouth * 4;
    g.fillStyle = '#1d2a12';
    g.ellipse(w / 2, by + height / 2 - 4, width, height / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff8aa0';
    g.beginPath(); g.ellipse(w / 2, by + height - 6, width * 0.6, Math.max(2, height * 0.22), 0, 0, Math.PI * 2); g.fill();
  } else {
    // A smile when listening or happy; turned down when angry or sad.
    const c = (e.status === 'listen' ? 1 : -0.4) + 1.2 * cheerful - 1.1 * (anger + sad);
    g.moveTo(w / 2 - 12, by); g.quadraticCurveTo(w / 2, by + c * 9, w / 2 + 12, by); g.stroke();
  }
  if (off) {
    g.fillStyle = '#7fd04a'; g.font = 'bold 16px monospace';
    const k = e.t % 3;
    g.fillText('z', w - 30 + k * 4, 30 - k * 6);
  }
}

export default {
  family: 'item',
  char: {
    maxRotation: 0.75, rhythm: 1.2, breathe: 0.008, hands: 'hand', servo: true,
    listen: { lean: 0.08, eyelid: 0, brow: 0.4 },
    rest: { eyelid: 0, brow: 0 },
  },
  face: { on: 'head', pos: [0, 0.29, 0.201], t: [0.37, 0.29], emissive: true, paint: screen },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.06, 0] },
    armL: { parent: 'head', on: [0.27, 0.2, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.31, 0.08, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.17, 0.07, 0.26], mirror: true },
    legL: { parent: null, on: [0.1, 0.01, 0.3], mirror: true },
  },
  pieces: [
    // The box is head and body at once.
    { on: 'torso', shape: { type: 'capsule', from: [0.13, 0.03, 0.02], a: [-0.13, 0.03, 0.02], r: 0.026 }, color: PIPE },
    { on: 'head', shape: { type: 'box', t: [0.5, 0.42, 0.38], radio: 0.06 }, pos: [0, 0.29, 0], color: BOX },
    { on: 'head', shape: { type: 'box', t: [0.42, 0.34, 0.03], radio: 0.03 }, pos: [0, 0.29, 0.183], color: FRAME, outline: 0.5 },
    { on: 'head', shape: { type: 'tube', points: [[-0.11, 0.49, 0], [-0.11, 0.56, 0], [-0.075, 0.588, 0], [0.075, 0.588, 0], [0.11, 0.56, 0], [0.11, 0.49, 0]], r: 0.024 }, color: BOX },
    { on: 'head', shape: { type: 'box', t: [0.07, 0.03, 0.07], radio: 0.01 }, pos: [0.11, 0.5, 0], color: FRAME, mirror: true },
    ...grille(0.1, -0.192, false),
    ...grille(0.252, -0.04, true),
    // 3D sunglasses over the screen, with their shine.
    { on: 'head', shape: { type: 'extrusion', outline: [[-0.066, 0.034], [0.066, 0.034], [0.062, -0.008], [0.036, -0.036], [-0.04, -0.036], [-0.063, -0.008]], depth: 0.012, bevel: 0.004 }, pos: [0.078, 0.33, 0.214], color: '#111114', mirror: true, outline: 0.5 },
    { on: 'head', shape: { type: 'tube', points: [[0.014, 0.352, 0.218], [0, 0.357, 0.22], [-0.014, 0.352, 0.218]], r: 0.008 }, color: '#111114', outline: 0 },
    { on: 'head', shape: { type: 'tube', points: [[0.142, 0.356, 0.212], [0.17, 0.356, 0.204], [0.19, 0.356, 0.196]], r: 0.007 }, color: '#111114', mirror: true, outline: 0 },
    { on: 'head', shape: { type: 'box', t: [0.011, 0.05, 0.004], radio: 0 }, pos: [0.05, 0.335, 0.225], rot: [0, 0, -35], color: '#f4f4f4', mirror: true, outline: 0 },
    { on: 'head', shape: { type: 'box', t: [0.007, 0.03, 0.004], radio: 0 }, pos: [0.068, 0.33, 0.225], rot: [0, 0, -35], color: '#f4f4f4', mirror: true, outline: 0 },
    // Arm sockets on the sides.
    { on: 'head', shape: { type: 'cylinder', r: [0.045, 0.045], h: 0.03 }, pos: [0.258, 0.2, 0], rot: [0, 0, 90], color: '#d9cfba', mirror: true },

    // Pipe arms and cartoon gloves, resting on the knees.
    ...pipe('armL', [0.27, 0.2, 0], [0.31, 0.08, 0.1]),
    ...pipe('forearmL', [0.31, 0.08, 0.1], [0.17, 0.07, 0.26]),
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.042, 0.04, 0.03] }, pos: [0.165, 0.07, 0.265], rot: [0, 30, 0], color: GLOVE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.062, 0.04, 0.066] }, pos: [0.14, 0.07, 0.31], color: GLOVE, mirror: true },
    ...[0.03, 0, -0.03].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [0.14 + dx, 0.065, 0.335], a: [0.14 + dx * 1.2, 0.03, 0.365], r: 0.02 }, color: GLOVE, mirror: true })),
    { on: 'handL', shape: { type: 'capsule', from: [0.095, 0.075, 0.3], a: [0.08, 0.055, 0.33], r: 0.018 }, color: GLOVE, mirror: true },

    // Pipe legs and sneakers with toe caps and laces. The thighs do not move: they are on the root.
    ...pipe('root', [0.1, 0.03, 0.02], [0.1, 0.01, 0.3]),
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.038, 0.038, 0.038] }, pos: [0.1, 0.01, 0.3], color: PIPE, mirror: true },
    ...pipe('legL', [0.1, 0.01, 0.3], [0.1, -0.39, 0.31], 4),
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.046, 0.03, 0.046] }, pos: [0.1, -0.39, 0.31], color: SOLE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.062, 0.048, 0.1] }, pos: [0.1, -0.425, 0.35], color: SHOE, mirror: true },
    { on: 'legL', shape: { type: 'box', t: [0.135, 0.03, 0.235], radio: 0.012 }, pos: [0.1, -0.468, 0.355], color: SOLE, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.06, 0.036, 0.05] }, pos: [0.1, -0.44, 0.43], color: SOLE, mirror: true, outline: 0.5 },
    { on: 'legL', shape: { type: 'box', t: [0.06, 0.008, 0.012], radio: 0 }, pos: [0.1, -0.385, 0.372], rot: [-30, 0, 0], color: '#ffffff', mirror: true, outline: 0 },
    { on: 'legL', shape: { type: 'box', t: [0.06, 0.008, 0.012], radio: 0 }, pos: [0.1, -0.397, 0.392], rot: [-30, 0, 0], color: '#ffffff', mirror: true, outline: 0 },
  ],
} satisfies Description;
