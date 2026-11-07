// Gray Block: a square stone man with a frown, a brick nose and a brown belt with a diamond.
// Reference: assets/characters/gray-block/source.webp. Hips at the origin. The block is head and body at once and sits
// on the torso: being stone, it turns whole toward the speaker and barely leans when it falls asleep (`away`).
import type { Description, Piece } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const STONE = '#8f8a82', SHADOW = '#6f6b65', NOSE = '#b06a52', BELT = '#7a4632', LIGHT_BELT = '#a08068', INK = '#141418';
const AN = 0.5, FO = 0.44, BASE = 0.02, HEIGHT = 0.64; // the block: width, depth, bottom and height

const STYLE: FaceStyle = {
  skin: STONE, stroke: 0.025,
  eyes: { x: 0.24, y: 0.3, r: [0.125, 0.085], white: '#f4eedb', pupil: 0.45 },
  // Well below the nose, as in the sheet: higher up, the nose covered it from the room's camera.
  mouth: { y: 0.88, width: 0.26, smile: -0.05, interior: '#5a1e1c', tongue: '#c4646a' },
};

/** Tired heavy-lidded eyes with dark circles, cracks on the cheeks and a straight, unfriendly mouth. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  g.strokeStyle = SHADOW; g.lineWidth = w * 0.018; g.lineCap = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.25;
    // Dark circle and a crack running from the cheek toward the mouth.
    g.beginPath(); g.arc(cx, h * 0.33, w * 0.1, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.beginPath(); g.moveTo(w / 2 + l * w * 0.42, h * 0.45); g.lineTo(w / 2 + l * w * 0.36, h * 0.58); g.lineTo(w / 2 + l * w * 0.4, h * 0.72); g.stroke();
    // Frown: a thick line over each eye, sloping inward.
    if (e.status !== 'away') {
      const y = h * 0.16 - e.brow * h * 0.04;
      g.strokeStyle = INK; g.lineWidth = w * 0.03;
      g.beginPath(); g.moveTo(cx - l * w * 0.1, y + h * 0.03); g.lineTo(cx + l * w * 0.1, y - h * 0.01); g.stroke();
      g.strokeStyle = SHADOW; g.lineWidth = w * 0.018;
    }
  }
}

const fingers = (x: number, y: number, z: number): Piece[] => [0.034, 0, -0.034].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.025], a: [x + dx * 1.1, y - 0.045, z + 0.06], r: 0.022 }, color: STONE, mirror: true, outline: 0.5,
}));

export default {
  family: 'item', temperament: 'dry',
  char: {
    away: { tilt: 0.04, nod: 0 }, // made of stone: it barely leans when it falls asleep
    maxRotation: 1.8, rhythm: 1.0, breathe: 0.008, hands: 'hand',
    listen: { lean: 0.04, eyelid: 0.45, brow: -0.2 },
    rest: { eyelid: 0.38, brow: -0.3 },
    // Scratches its stone nose with a finger, without changing its face.
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const e = envelope(u, 0, 0.25, 0.75, 1), scratch = Math.sin(u * 40) * envelope(u, 0.25, 0.3, 0.7, 0.75);
        p.arm[1].raise += 0.4 * e; p.arm[1].forward += 1.3 * e; p.arm[1].elbow += 1.7 * e + 0.15 * scratch;
        p.tilt += 0.04 * e; p.eyelid = Math.max(p.eyelid, 0.55 * e);
      },
    },
  },
  face: { on: 'torso', pos: [0, 0.47, FO / 2 + 0.002], t: [0.46, 0.34], paint: face },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    armL: { parent: 'torso', on: [0.25, 0.4, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.33, 0.2, 0.08], mirror: true },
    handL: { parent: 'forearmL', on: [0.18, 0.1, 0.3], mirror: true },
    legL: { parent: null, on: [0.13, 0.05, 0.33], mirror: true },
  },
  pieces: [
    // Stone block with slightly worn edges and a two-band belt with its diamond.
    { on: 'torso', shape: { type: 'box', t: [AN, HEIGHT, FO], radio: 0.035 }, pos: [0, BASE + HEIGHT / 2, 0], color: STONE },
    { on: 'torso', shape: { type: 'box', t: [AN + 0.016, 0.05, FO + 0.016], radio: 0.01 }, pos: [0, 0.135, 0], color: LIGHT_BELT, outline: 0.6 },
    { on: 'torso', shape: { type: 'box', t: [AN + 0.016, 0.07, FO + 0.016], radio: 0.012 }, pos: [0, 0.075, 0], color: BELT, outline: 0.6 },
    { on: 'torso', shape: { type: 'box', t: [0.075, 0.075, 0.025], radio: 0.008 }, pos: [0, 0.11, FO / 2 + 0.015], rot: [0, 0, 45], esc: [0.75, 1.2, 1], color: '#a8583e', outline: 0.6 },

    // Wedge-shaped brick nose, which shows in profile.
    { on: 'torso', shape: { type: 'extrusion', outline: [[0, 0.07], [0, -0.07], [0.085, -0.08], [0.03, 0.06]], depth: 0.065, bevel: 0.008 }, pos: [0, 0.5, FO / 2 - 0.005], rot: [0, -90, 0], color: NOSE },

    // Thick round arms, big hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.25, 0.4, 0], a: [0.33, 0.2, 0.08], r: 0.075 }, color: STONE, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.33, 0.2, 0.08], a: [0.18, 0.11, 0.28], r: 0.065 }, color: STONE, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.075, 0.05, 0.07] }, pos: [0.175, 0.105, 0.31], color: STONE, mirror: true },
    ...fingers(0.17, 0.095, 0.32),
    { on: 'handL', shape: { type: 'capsule', from: [0.11, 0.11, 0.3], a: [0.095, 0.085, 0.34], r: 0.022 }, color: STONE, mirror: true, outline: 0.5 },

    // Square legs and block feet. The thighs are on the root.
    { on: 'root', shape: { type: 'box', t: [0.15, 0.13, 0.32], radio: 0.03 }, pos: [0.13, 0.06, 0.18], color: STONE, mirror: true },
    { on: 'legL', shape: { type: 'box', t: [0.14, 0.3, 0.14], radio: 0.03 }, pos: [0.13, -0.09, 0.32], color: STONE, mirror: true },
    { on: 'legL', shape: { type: 'box', t: [0.16, 0.08, 0.2], radio: 0.025 }, pos: [0.13, -0.24, 0.35], color: SHADOW, mirror: true },
  ],
} satisfies Description;
