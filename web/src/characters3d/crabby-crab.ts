// Crabby Crab: a red crab with giant raised claws that never stop snapping, eyes on stalks with
// thick brows and a frown. Reference: assets/characters/crabby-crab/source.webp. Hips at the origin.
//
// The eyes sit at the tips of the wobbling stalks (hanging chains): each eye is a face window
// on its ball, on its stalk bone, and the mouth is another one on the shell. All three come from the same canvas.
import type { Description, Piece, V3 } from './builder';
import { envelope } from './animation';
import { mood, type Expression } from './face';

const RED = '#e8392b', DARK_RED = '#bf2a20', BELLY = '#f58a68', WHITE = '#fbf6ec', BROW = '#6b2416', INK = '#141418';
const EYE: V3 = [0.082, 0.655, 0.07]; // center of the left eye
const UP = 0.77, HEIGHT = 0.56, WIDTH = 0.36; // face window: top edge, height and width

/** Window fractions for a point on the character. */
const fx = (x: number) => x / WIDTH, fy = (y: number) => (UP - y) / HEIGHT;

function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const asleep = e.status === 'away', r = (0.072 / WIDTH) * w, oy = fy(EYE[1]) * h;
  g.lineCap = g.lineJoin = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * fx(EYE[0]) * w;
    // White eye with a pupil; an eyelid that comes down from above; asleep, a curve.
    g.fillStyle = WHITE; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
    const p = asleep ? 1 : e.eyelid;
    if (p < 0.92) {
      g.save(); g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = INK; g.beginPath(); g.arc(cx + e.gaze * r * 0.35 - l * r * 0.12, oy + r * 0.1, r * 0.42, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + e.gaze * r * 0.35 - l * r * 0.12 + r * 0.14, oy - r * 0.06, r * 0.13, 0, Math.PI * 2); g.fill();
      if (p > 0.02) {
        const edge = oy - r + 2 * r * p;
        g.fillStyle = '#f0ddd0'; g.fillRect(cx - r, oy - r, 2 * r, edge - oy + r);
        g.strokeStyle = INK; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(cx - r, edge); g.lineTo(cx + r, edge); g.stroke();
      }
      g.restore();
    } else {
      g.strokeStyle = INK; g.lineWidth = w * 0.035;
      g.beginPath(); g.arc(cx, oy - r * 0.1, r * 0.6, 0.2, Math.PI - 0.2); g.stroke();
    }
    g.strokeStyle = INK; g.lineWidth = w * 0.035; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.stroke();
    // Thick brown brow mounted over the eye (as in the sheet; higher up it ended behind the ball): it slopes
    // inward, except when listening or happy.
    const cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise');
    const anger = e.status === 'listen' || cheerful > 0.3 ? -0.1 : 0.6 - e.brow * 0.3 - surprise * 0.6, cy = oy - r * (0.62 + 0.45 * surprise) - e.brow * r * 0.25;
    g.strokeStyle = BROW; g.lineWidth = w * 0.075;
    g.beginPath(); g.moveTo(cx + l * r * 1.0, cy - anger * r * 0.5); g.quadraticCurveTo(cx, cy - r * 0.25, cx - l * r * 0.9, cy + anger * r * 0.7); g.stroke();
  }
  // Mouth on the body: an angry snout, open and shouting when talking, a smile when listening.
  const by = fy(0.33) * h, m = w * 0.13;
  g.strokeStyle = INK; g.lineWidth = w * 0.035; g.beginPath();
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.035 + e.mouth * 0.06);
    g.fillStyle = '#5a1018'; g.moveTo(w / 2 - m * 1.1, by - height * 0.3); g.quadraticCurveTo(w / 2, by - height * 0.6, w / 2 + m * 1.1, by - height * 0.3);
    g.quadraticCurveTo(w / 2 + m, by + height * 1.4, w / 2, by + height * 1.4); g.quadraticCurveTo(w / 2 - m, by + height * 1.4, w / 2 - m * 1.1, by - height * 0.3);
    g.fill(); g.stroke();
    g.fillStyle = '#ff8a9a'; g.beginPath(); g.ellipse(w / 2, by + height * 1.0, m * 0.55, height * 0.38, 0, 0, Math.PI * 2); g.fill();
  } else if (e.status === 'listen') { g.moveTo(w / 2 - m, by - h * 0.01); g.quadraticCurveTo(w / 2, by + h * 0.04, w / 2 + m, by - h * 0.01); g.stroke(); }
  else { const k = asleep ? 0.5 : 1; g.moveTo(w / 2 - m * k, by + h * 0.012); g.quadraticCurveTo(w / 2, by - h * 0.025, w / 2 + m * k, by + h * 0.012); g.stroke(); }
}

/** Point on the shell: `a` degrees from the top, `b` around (180 = back). */
const helmet = (a: number, b: number): V3 => {
  const t = (a * Math.PI) / 180, f = (b * Math.PI) / 180;
  return [0.235 * Math.sin(t) * Math.sin(f), 0.24 + 0.215 * Math.cos(t), 0.2 * Math.sin(t) * Math.cos(f)];
};
const wart = (a: number, b: number, r: number, mirror = true): Piece => ({ on: 'head', shape: { type: 'ellipsoid', r: [r, r * 0.8, r], segs: [8, 6] }, pos: helmet(a, b), color: DARK_RED, mirror, outline: 0.5 });

// Left claw: center, and how far it turns outward so it also shows from the side.
const C: V3 = [0.4, 0.53, 0.13], ROTATION = 35;
/** A point of the claw given in its plane (x outward, y up), already turned outward. */
const inClaw = (x: number, y: number): V3 => {
  const g = (ROTATION * Math.PI) / 180;
  return [C[0] + x * Math.cos(g), C[1] + y, C[2] - x * Math.sin(g)];
};
const finger = (on: string, since: number, arc: number, r: number): Piece => ({
  on, shape: { type: 'torus', R: 0.125, r, arc: (arc * Math.PI) / 180 }, pos: C, rot: [0, ROTATION, since], esc: [1, 1, 0.85], color: RED, mirror: true,
});

export default {
  family: 'crab', temperament: 'dry',
  char: {
    maxRotation: 0.8, rhythm: 1.5, breathe: 0.015, hands: 'none',
    // The glass or the cookie under the claw, in front (in the hand they ended up inside it); it brings them from the side and
    // in front, so the claw stays beside the mouth instead of crossing the chest.
    grip: [0.03, -0.06, 0.1],
    sip: [-0.13, -0.02, 0.12],
    listen: { lean: 0.06, eyelid: 0.45, brow: 0.2 },
    rest: { eyelid: 0.18, brow: -0.3 },
    // When talking, the raised claws go up and down out of step, like someone arguing (it has no hands on the knees).
    talkGesture(t, p) {
      for (const i of [0, 1] as const) { const f = Math.sin(t * 4.2 + i * 2.4); p.arm[i].raise += 0.18 + 0.16 * f; p.arm[i].elbow -= 0.12 * f; }
    },
    // Tantrum: raises its claws, shakes them and frowns even more.
    ownGesture: {
      duration: 1.4,
      move(u, p) {
        const e = envelope(u, 0, 0.2, 0.8, 1), s = Math.sin(u * 30) * e;
        for (const b of p.arm) { b.raise += 0.35 * e + 0.12 * s; b.elbow -= 0.2 * e; }
        p.brow -= 0.6 * e; p.bounce += 0.01 * Math.abs(s);
      },
    },
  },
  face: {
    on: 'head', pos: [0, UP - HEIGHT / 2, 0.2], t: [WIDTH, HEIGHT], paint: face,
    windows: [
      { on: 'stemL.0', pos: [EYE[0], EYE[1] + 0.03, 0.14], t: [0.2, 0.24], eyebrow: { center: EYE, r: [0.077, 0.079, 0.072] }, mirror: true }, // just bigger than the ball: otherwise the ball covers it
      { on: 'head', pos: [0, 0.33, 0.2], t: [0.2, 0.1], eyebrow: { center: [0, 0.24, 0], r: [0.235, 0.215, 0.226] } }, // the shell's depth: with less it stayed inside
    ],
  },
  joints: {
    torso: { parent: null, on: [0, 0.02, 0] },
    head: { parent: 'torso', on: [0, 0.05, 0] },
    armL: { parent: 'head', on: [0.21, 0.22, 0.04], mirror: true },
    forearmL: { parent: 'armL', on: [0.33, 0.17, 0.1], mirror: true },
    handL: { parent: 'forearmL', on: [0.43, 0.38, 0.11], mirror: true },
    legL: { parent: null, on: [0.15, 0.05, 0.24], mirror: true },
  },
  chains: [
    // Eye stalks: they lag behind when the head moves and bounce back.
    { name: 'stem', on: 'head', mirror: true, points: [[0.05, 0.38, 0.06], EYE], bones: 1, r: [0.019, 0.019], color: RED, moves: { type: 'hang', amplitude: 0.12, rhythm: 2.2 } },
    // The lower finger of each claw: it snaps by itself, faster when talking.
    { name: 'claw', on: 'handL', mirror: true, points: [inClaw(0.07, -0.05), inClaw(-0.1, -0.05)], bones: 1, moves: { type: 'flap', amplitude: 0.22, rhythm: 4.5 } },
  ],
  pieces: [
    // Egg-shaped shell, wider at the bottom, with a light ringed belly and dark warts at the back.
    { on: 'head', shape: { type: 'lathe', profile: [[0, 0.02], [0.17, 0.03], [0.235, 0.11], [0.24, 0.23], [0.2, 0.35], [0.12, 0.43], [0, 0.455]], segs: 24 }, color: RED },
    { on: 'head', shape: { type: 'ellipsoid', r: [0.17, 0.12, 0.07] }, pos: [0, 0.15, 0.17], color: BELLY, outline: 0 },
    { on: 'head', shape: { type: 'capsule', from: [-0.11, 0.17, 0.225], a: [0.11, 0.17, 0.225], r: 0.006 }, color: DARK_RED, outline: 0 },
    { on: 'head', shape: { type: 'capsule', from: [-0.12, 0.12, 0.228], a: [0.12, 0.12, 0.228], r: 0.006 }, color: DARK_RED, outline: 0 },
    wart(20, 180, 0.04, false), wart(45, 150, 0.035), wart(55, 180, 0.03, false), wart(80, 160, 0.04),
    wart(85, 125, 0.03), wart(110, 175, 0.035), wart(40, 110, 0.025), wart(60, 60, 0.02),

    // Stalks and eyes: a small red ball with a white front, where the pupil and eyelid are painted.
    { on: 'stemL.0', shape: { type: 'ellipsoid', r: [0.075, 0.077, 0.07] }, pos: EYE, color: RED, mirror: true },
    { on: 'stemL.0', shape: { type: 'ellipsoid', r: [0.07, 0.072, 0.05] }, pos: [EYE[0], EYE[1], EYE[2] + 0.02], color: WHITE, mirror: true, outline: 0 },

    // Raised arms with huge C-shaped claws, open toward the face.
    { on: 'armL', shape: { type: 'capsule', from: [0.21, 0.22, 0.04], a: [0.33, 0.17, 0.1], r: 0.04 }, color: RED, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.33, 0.17, 0.1], a: [0.43, 0.42, 0.11], r: 0.038 }, color: RED, mirror: true },
    { on: 'forearmL', shape: { type: 'ellipsoid', r: [0.04, 0.04, 0.04], segs: [10, 8] }, pos: [0.33, 0.17, 0.1], color: RED, mirror: true, outline: 0.7 },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.1, 0.1, 0.075] }, pos: inClaw(0.08, -0.06), rot: [0, ROTATION, 0], color: RED, mirror: true },
    finger('handL', -15, 150, 0.068),
    finger('clawL.0', 215, 110, 0.06),
    // Dark notches on the inner edge.
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.05, 0.03, 0.02], segs: [8, 6] }, pos: inClaw(-0.03, 0.06), rot: [0, ROTATION, 30], color: DARK_RED, mirror: true, outline: 0 },

    // Legs bent in segments, with two-toed feet.
    { on: 'root', shape: { type: 'capsule', from: [0.11, 0.06, 0.08], a: [0.15, 0.05, 0.24], r: 0.042 }, color: RED, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.048, 0.048, 0.048], segs: [10, 8] }, pos: [0.15, 0.05, 0.24], color: RED, mirror: true, outline: 0.8 },
    { on: 'legL', shape: { type: 'capsule', from: [0.15, 0.05, 0.24], a: [0.16, -0.21, 0.26], r: 0.036 }, color: RED, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.042, 0.03, 0.042], segs: [10, 8] }, pos: [0.16, -0.1, 0.255], color: RED, mirror: true, outline: 0.6 },
    ...[0.022, -0.022].map((dx): Piece => ({ on: 'legL', shape: { type: 'capsule', from: [0.16 + dx, -0.22, 0.26], a: [0.16 + dx * 1.4, -0.25, 0.3], r: 0.022 }, color: RED, mirror: true, outline: 0.8 })),
  ],
} satisfies Description;
