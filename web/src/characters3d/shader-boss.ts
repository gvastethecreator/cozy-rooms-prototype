// Shader Boss: a bright lime-green humanoid with a ball head, curled white eyebrows and the smile of a boss who has already won.
// Reference: assets/characters/shader-boss/source.webp. Hips at the origin.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { paintFace, type FaceStyle, type Expression } from './face';

const LIME = '#7fe21c', SHINE = '#e9ffb8', INK = '#141418';

const STYLE: FaceStyle = {
  skin: LIME, stroke: 0.04,
  eyes: { x: 0.2, y: 0.45, r: [0.125, 0.105], iris: '#c8326e', pupil: 0.5 },
  mouth: { y: 0.8, width: 0.56, smile: 0.75, interior: '#7a1830', tongue: '#ff86a6' },
};

/** The common face plus the sheet's curled white eyebrows, which come down toward the nose like a villain's. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  paintFace(STYLE, g, w, h, e);
  const y = h * (0.2 - e.brow * 0.05);
  for (const l of [-1, 1]) {
    const x = (k: number) => w / 2 + l * k * w;
    g.beginPath();
    g.moveTo(x(0.07), y + h * 0.13);
    g.quadraticCurveTo(x(0.2), y - h * 0.02, x(0.33), y + h * 0.02);
    g.arc(x(0.29), y + h * 0.07, h * 0.055, -0.6 * l, Math.PI * 1.4 * l, l < 0);
    for (const [c, a] of [[INK, 0.085], ['#ffffff', 0.045]] as const) { g.strokeStyle = c; g.lineWidth = w * a; g.stroke(); }
  }
}

/** Plastic shine: a light spot stuck to the surface. */
const shine = (on: string, pos: V3, r: V3, rot: V3, mirror = false): Piece => ({ on, shape: { type: 'ellipsoid', r, segs: [10, 6] }, pos, rot, color: SHINE, mirror, outline: 0 });

export default {
  char: {
    maxRotation: 1.0, rhythm: 1.4, breathe: 0.014, hands: 'hand',
    listen: { lean: 0.1, eyelid: 0.5, brow: -0.2 },
    rest: { eyelid: 0.3, brow: -0.3 },
    // It leans back, puts its hands together and chuckles: the plan already worked.
    ownGesture: {
      duration: 2.2,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.8, 1), laugh = Math.abs(Math.sin(u * Math.PI * 9)) * e;
        p.tilt -= 0.1 * e; p.nod -= 0.14 * e + 0.03 * laugh;
        p.mouth = Math.max(p.mouth, 0.35 * laugh); p.eyelid = Math.max(p.eyelid, 0.55 * e); p.brow -= 0.3 * e;
        for (const i of [0, 1] as const) {
          p.arm[i].raise -= 0.25 * e; p.arm[i].forward += 0.55 * e; p.arm[i].elbow += 0.5 * e;
          p.arm[i].wrist += 0.25 * Math.sin(u * Math.PI * 12 + i * Math.PI) * e;
        }
      },
    },
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, 0.3, 0] },
    armL: { parent: 'torso', on: [0.14, 0.24, 0], mirror: true },
    forearmL: { parent: 'armL', on: [0.19, 0.12, 0.05], mirror: true },
    handL: { parent: 'forearmL', on: [0.14, 0.11, 0.19], mirror: true },
    legL: { parent: null, on: [0.095, 0.05, 0.24], mirror: true },
  },
  face: { on: 'head', pos: [0, 0.55, 0.16], t: [0.4, 0.34], eyebrow: { center: [0, 0.52, 0], r: [0.22, 0.22, 0.22] }, paint: face },
  pieces: [
    // Ball head with a straight nose and a shine at the top right.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.22, 0.22, 0.22], segs: [22, 14] }, pos: [0, 0.52, 0], color: LIME },
    { on: 'head', shape: { type: 'box', t: [0.042, 0.075, 0.05], radio: 0.014 }, pos: [0, 0.5, 0.215], rot: [-8, 0, 0], color: LIME, outline: 0.5 },
    shine('head', [-0.09, 0.66, 0.12], [0.06, 0.028, 0.02], [-40, -30, 25]),
    { on: 'head', shape: { type: 'capsule', from: [0, 0.27, 0], a: [0, 0.33, 0], r: 0.05 }, color: LIME, outline: 0 },

    // Puppet torso, broad shoulders.
    { on: 'torso', shape: { type: 'ellipsoid', r: [0.15, 0.155, 0.11] }, pos: [0, 0.15, 0], color: LIME },
    shine('torso', [-0.06, 0.22, 0.07], [0.025, 0.045, 0.012], [-20, -30, 10]),

    // Arms with gloved hands resting on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.14, 0.24, 0], a: [0.19, 0.12, 0.05], r: 0.05 }, color: LIME, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.19, 0.12, 0.05], a: [0.14, 0.11, 0.19], r: 0.047 }, color: LIME, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.065, 0.042, 0.066] }, pos: [0.13, 0.115, 0.23], color: LIME, mirror: true },
    { on: 'handL', shape: { type: 'capsule', from: [0.09, 0.115, 0.21], a: [0.075, 0.1, 0.245], r: 0.017 }, color: LIME, mirror: true, outline: 0.6 },

    // Fixed thighs and legs with round feet.
    { on: 'root', shape: { type: 'capsule', from: [0.075, 0.045, 0.02], a: [0.095, 0.05, 0.24], r: 0.07 }, color: LIME, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.095, 0.05, 0.24], a: [0.1, -0.17, 0.25], r: 0.06 }, color: LIME, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.07, 0.048, 0.1] }, pos: [0.1, -0.215, 0.29], color: LIME, mirror: true },
    shine('legL', [0.075, -0.05, 0.29], [0.012, 0.05, 0.01], [0, 0, 0], true),
  ],
} satisfies Description;
