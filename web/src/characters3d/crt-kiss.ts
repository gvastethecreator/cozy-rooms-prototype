// CRT Kiss: a beige CRT monitor with cartoon legs and arms (gloves and sneakers). On the dark
// screen there are two dot eyes and huge pink lips that come out of the screen, in 3D.
// Reference: assets/characters/crt-kiss/source.webp. Hips at the origin. `tv` is also used by crt-face.
import type { Chain, Description, Joint, Piece, V3 } from './builder';
import { mood, type Expression } from './face';
import { envelope } from './animation';

const BLACK = '#1b1b20', WHITE = '#f6f4ee', LIP = '#f2748e', SHADOW_LIP = '#d9566f', INK = '#141418';

/** Cartoon glove resting on the knee: palm, cuff, three fingers and a thumb. */
const glove = (x: number, y: number, z: number): Piece[] => [
  { on: 'handL', shape: { type: 'torus', R: 0.03, r: 0.014 }, pos: [x + 0.01, y + 0.03, z - 0.035], rot: [70, 0, 0], color: WHITE, mirror: true, outline: 0.6 },
  { on: 'handL', shape: { type: 'ellipsoid', r: [0.052, 0.04, 0.056] }, pos: [x, y, z], color: WHITE, mirror: true },
  ...[0.028, 0, -0.028].map((dx): Piece => ({ on: 'handL', shape: { type: 'capsule', from: [x + dx, y - 0.005, z + 0.03], a: [x + dx * 1.15, y - 0.04, z + 0.06], r: 0.019 }, color: WHITE, mirror: true, outline: 0.6 })),
  { on: 'handL', shape: { type: 'capsule', from: [x - 0.045, y + 0.005, z + 0.0], a: [x - 0.06, y - 0.01, z + 0.03], r: 0.017 }, color: WHITE, mirror: true, outline: 0.6 },
];

/** Black sneaker with a sole, a toe cap and three white stripes, hanging from the knee. */
const sneaker = (x: number, y: number, z: number): Piece[] => [
  { on: 'legL', shape: { type: 'cylinder', r: [0.04, 0.042], h: 0.022 }, pos: [x, y + 0.035, z - 0.01], color: WHITE, mirror: true, outline: 0.5 },
  { on: 'legL', shape: { type: 'ellipsoid', r: [0.056, 0.046, 0.095] }, pos: [x, y, z + 0.03], color: BLACK, mirror: true },
  { on: 'legL', shape: { type: 'box', t: [0.122, 0.026, 0.215], radio: 0.012 }, pos: [x, y - 0.038, z + 0.035], color: WHITE, mirror: true },
  { on: 'legL', shape: { type: 'ellipsoid', r: [0.05, 0.028, 0.04] }, pos: [x, y - 0.02, z + 0.1], color: WHITE, mirror: true, outline: 0.5 },
  ...[0, 1, 2].map((k): Piece => ({ on: 'legL', shape: { type: 'box', t: [0.006, 0.05, 0.011], radio: 0 }, pos: [x + 0.056, y + 0.002, z + 0.005 + k * 0.024], rot: [-30, 0, 0], color: WHITE, mirror: true, outline: 0 })),
];

export type Tv = { box: string; shadow: string; width: number; height: number };

/**
 * The common CRT body: the monitor is the head (screen in front, a tube that narrows at the back), with a
 * black stalk down to the hips, pipe arms that come out from under the monitor, gloves and sneakers.
 */
export function tv(t: Tv): { joints: Record<string, Joint>; pieces: Piece[]; cable: Chain } {
  const fy = 0.22 + t.height / 2, x = t.width / 2;
  return {
    joints: {
      torso: { parent: null, on: [0, 0, 0] },
      head: { parent: 'torso', on: [0, 0.2, 0.02] },
      armL: { parent: 'head', on: [x - 0.07, 0.22, 0.12], mirror: true },
      forearmL: { parent: 'armL', on: [x - 0.03, 0.13, 0.16], mirror: true },
      handL: { parent: 'forearmL', on: [0.18, 0.085, 0.235], mirror: true },
      legL: { parent: null, on: [0.16, 0.05, 0.22], mirror: true },
    },
    cable: { name: 'cable', on: 'head', points: [[0, 0.34, -0.3], [0, 0.3, -0.34], [0, 0.18, -0.34], [0, 0.05, -0.28]], r: [0.013, 0.013], color: BLACK, outline: 0.6, moves: { type: 'hang', amplitude: 0.12, rhythm: 1.6 } },
    pieces: [
      // Hips and the black stalk that enters under the monitor.
      { on: 'torso', shape: { type: 'capsule', from: [0.085, 0.04, 0], a: [-0.085, 0.04, 0], r: 0.045 }, color: BLACK },
      { on: 'torso', shape: { type: 'capsule', from: [0.06, 0.04, 0], a: [0.05, 0.24, 0.02], r: 0.04 }, color: BLACK, mirror: true },

      // Monitor: the front frame, the tube narrowing toward the back and the screen hollow.
      { on: 'head', shape: { type: 'box', t: [t.width, t.height, 0.19], radio: 0.05 }, pos: [0, fy, 0.165], color: t.box },
      { on: 'head', shape: { type: 'extrusion', outline: [[-0.09, 0.25], [0.27, 0.32], [0.27, fy + t.height * 0.1], [-0.09, fy + t.height / 2 - 0.045]], depth: t.width - 0.17, bevel: 0.03 }, rot: [0, 90, 0], color: t.box },
      { on: 'head', shape: { type: 'box', t: [t.width - 0.075, t.height - 0.1, 0.02], radio: 0.012 }, pos: [0, fy + 0.02, 0.256], color: t.shadow, outline: 0.5 },

      // Black pipe arms with gloves on the knees.
      { on: 'armL', shape: { type: 'capsule', from: [x - 0.07, 0.22, 0.12], a: [x - 0.03, 0.13, 0.16], r: 0.026 }, color: BLACK, mirror: true },
      { on: 'forearmL', shape: { type: 'capsule', from: [x - 0.03, 0.13, 0.16], a: [0.18, 0.085, 0.235], r: 0.025 }, color: BLACK, mirror: true },
      ...glove(0.175, 0.085, 0.255),

      // Legs: the thighs are on the root; the knee, the shin and the sneaker hang from legL.
      { on: 'root', shape: { type: 'capsule', from: [0.07, 0.04, 0], a: [0.16, 0.05, 0.22], r: 0.042 }, color: BLACK, mirror: true },
      { on: 'legL', shape: { type: 'capsule', from: [0.16, 0.05, 0.22], a: [0.16, -0.2, 0.235], r: 0.037 }, color: BLACK, mirror: true },
      ...sneaker(0.16, -0.245, 0.24),
    ],
  };
}

const BOX = '#cbc1aa', SHADOW = '#ada18a';
const TV = tv({ box: BOX, shadow: SHADOW, width: 0.58, height: 0.5 });
const MOUTH_Y = 0.405, LIP_Z = 0.282, HEART: V3 = [0, MOUTH_Y, 0.25];
const HEART_SHAPE: [number, number][] = [[0, -0.05], [-0.045, -0.005], [-0.05, 0.025], [-0.035, 0.045], [-0.015, 0.047], [0, 0.032], [0.015, 0.047], [0.035, 0.045], [0.05, 0.025], [0.045, -0.005]].map(([x, y]) => [x * 1.6, y * 1.6]);

/**
 * Slate-gray screen with two dot eyes. The lips are 3D; when talking, the dark mouth is painted behind them.
 * Straight eyelids when listening and arcs when asleep or while blowing a kiss (`own`); the heart is 3D.
 */
function screen(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const asleep = e.status === 'away', kiss = e.own > 0;
  const rear = g.createRadialGradient(w / 2, h * 0.45, 6, w / 2, h / 2, w * 0.7);
  rear.addColorStop(0, asleep ? '#3a4049' : '#5f6875'); rear.addColorStop(1, asleep ? '#23272e' : '#3f4650');
  g.fillStyle = rear; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.1)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(w * 0.3, h * 0.2, w * 0.2, h * 0.08, -0.4, 0, Math.PI * 2); g.fill();
  g.lineCap = 'round'; g.strokeStyle = g.fillStyle = INK;
  // Happy: the dots as «^ ^» and pink cheeks; surprised, big dots.
  const cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
  const ox = w * 0.12, oy = h * 0.3, r = w * 0.048 * (1 + 0.35 * surprise), mx = e.gaze * r * 0.8;
  if (cheerful > 0.05 && !asleep) {
    g.fillStyle = 'rgba(255,120,150,' + (0.55 * cheerful).toFixed(2) + ')';
    for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * ox * 1.45, oy + r * 2.2, r * 1.3, r * 0.75, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * ox + mx;
    g.lineWidth = w * 0.03; g.fillStyle = INK; g.beginPath();
    if (cheerful > 0.45 && !asleep && !kiss) { g.arc(cx, oy + r * 0.45, r * 1.05, Math.PI + 0.25, -0.25); g.stroke(); continue; }
    if (asleep || e.eyelid * (1 - surprise) > 0.85 || kiss) { g.arc(cx, oy - r * 0.5, r * 1.1, 0.2, Math.PI - 0.2); g.stroke(); continue; }
    const p = Math.min(0.7, e.eyelid) * (1 - surprise);
    g.ellipse(cx, oy, r * 0.85, r * 1.05, 0, 0, Math.PI * 2); g.fill();
    // A thin glow around the dot: dark on the dark screen, it did not read from the room.
    g.save(); g.strokeStyle = '#a9b8c8'; g.lineWidth = w * 0.012; g.stroke(); g.restore();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + r * 0.3, oy - r * 0.4, r * 0.34, 0, Math.PI * 2); g.fill();
    if (p > 0.15) {
      // Straight eyelid, the color of the screen, with its line: the «uh-huh» look from the sheet.
      const edge = oy - r * 1.05 + 2 * r * 1.05 * p;
      g.fillStyle = '#58616d'; g.fillRect(cx - r * 1.3, oy - r * 1.4, r * 2.6, edge - oy + r * 1.4);
      g.beginPath(); g.moveTo(cx - r * 1.5, edge + l * r * 0.1); g.lineTo(cx + r * 1.5, edge - l * r * 0.1); g.stroke();
    }
  }
  // Open mouth: the dark hollow, the teeth and the tongue between the 3D lips.
  const by = h * 0.73;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.06 + e.mouth * 0.1), width = w * 0.15;
    g.fillStyle = '#4a0f1c'; g.beginPath(); g.ellipse(w / 2, by + height * 0.2, width, height, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff8ee'; g.fillRect(w / 2 - width * 0.6, by - height * 0.75, width * 1.2, height * 0.35);
    g.fillStyle = '#ff8aa0'; g.beginPath(); g.ellipse(w / 2, by + height * 0.85, width * 0.6, height * 0.4, 0, 0, Math.PI * 2); g.fill();
  }
  if (asleep) {
    g.fillStyle = '#9aa4b0'; g.font = `bold ${Math.round(w * 0.11)}px monospace`;
    const k = e.t % 3;
    g.fillText('z', w * 0.74 + k * 4, h * 0.3 - k * 6);
  }
}

export default {
  family: 'item',
  char: {
    maxRotation: 0.85, rhythm: 1.3, breathe: 0.01, hands: 'hand', opening: 0.32,
    listen: { lean: 0.05, eyelid: 0.5, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // Blows a kiss: leans in, closes its eyes, puckers its lips and a heart comes out that rises and grows (`own`).
    ownGesture: {
      duration: 1.8,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.8, 1);
        p.tilt += 0.08 * e; p.nod += 0.12 * e * (u < 0.45 ? 1 : -0.6); p.lean += 0.12 * e;
        p.mouth = Math.max(p.mouth, u > 0.35 && u < 0.5 ? 0.3 : 0);
        if (e > 0.3) p.own = Math.max(p.own, 0.02 + 0.98 * Math.min(1, Math.max(0, (u - 0.3) / 0.6)));
        p.arm[0].forward += 0.5 * e; p.arm[0].raise += 0.4 * e;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.495, 0.268], t: [0.47, 0.37], emissive: true, paint: screen },
  joints: {
    ...TV.joints, jaw: { parent: 'head', on: [0, MOUTH_Y, 0.08] },
    // The kiss heart: born inside the TV, at lip height, and comes out rising toward its left.
    heart: { parent: 'head', on: HEART, follow: { channel: 'own', from: [0, 0, 0], moves: [0.12, 0.3, 0.12] } },
  },
  chains: [TV.cable],
  pieces: [
    ...TV.pieces,
    // Pink lips that come out of the screen: two lobes on top (on the head), and below the lip that drops when talking.
    { on: 'head', shape: { type: 'ellipsoid', r: [0.074, 0.033, 0.034] }, pos: [0.046, MOUTH_Y + 0.017, LIP_Z], rot: [0, 0, -12], color: LIP, mirror: true, outline: 0.7 },
    { on: 'heart', shape: { type: 'extrusion', outline: HEART_SHAPE, depth: 0.02, bevel: 0.006 }, pos: HEART, color: '#ff6f96', outline: 0.6 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.108, 0.038, 0.04] }, pos: [0, MOUTH_Y - 0.03, LIP_Z + 0.002], color: LIP, outline: 0.7 },
    { on: 'jaw', shape: { type: 'ellipsoid', r: [0.04, 0.008, 0.01] }, pos: [-0.025, MOUTH_Y - 0.018, LIP_Z + 0.036], color: '#ffc4d0', outline: 0 },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.1, 0.012, 0.024] }, pos: [0, MOUTH_Y - 0.004, LIP_Z - 0.004], color: SHADOW_LIP, outline: 0 },
    // Beige slot in the frame, at the bottom on its left.
    { on: 'head', shape: { type: 'box', t: [0.075, 0.018, 0.01], radio: 0.004 }, pos: [0.2, 0.245, 0.259], color: SHADOW, outline: 0.5 },
    // Back: two rows of vents and the cable plug.
    ...[0.5, 0.42].flatMap(y => Array.from({ length: 8 }, (_, i): Piece => ({ on: 'head', shape: { type: 'box', t: [0.013, 0.055, 0.01], radio: 0 }, pos: [-0.12 + i * 0.034, y - 0.03, -0.304] as V3, color: '#2a2420', outline: 0 }))),
    { on: 'head', shape: { type: 'box', t: [0.11, 0.055, 0.025], radio: 0.008 }, pos: [0, 0.345, -0.295], color: SHADOW, outline: 0.5 },
  ],
} satisfies Description;
