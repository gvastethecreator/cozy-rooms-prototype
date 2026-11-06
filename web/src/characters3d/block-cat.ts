// Block Cat: four stacked gray cubes, each with its little cat face (round eyes, star eyes, happy eyes and
// round ones again). Reference: assets/characters/block-cat/source.webp. Hips at the origin. The stack sits on the torso and
// the top cube is the head, which tilts when listening. A single canvas paints all four faces: the top cube's
// is a separate window, on the head. When it falls asleep it barely leans (`away`), so the stack does not fall.
import type { Description, Piece } from './builder';
import { mood, type Expression } from './face';

const GRAY = '#83848a', PINK = '#f28a9e', INK = '#141418';
const HEIGHT = 0.2, HOLLOW = 0.014, WIDTH = 0.42, REAR = 0.3;
const FLOORS = [0, 1, 2, 3].map(i => 0.005 + HEIGHT / 2 + i * (HEIGHT + HOLLOW)); // center of each cube, bottom to top
const FACE_HEIGHT = 4 * HEIGHT + 3 * HOLLOW;

type Eye = 'round' | 'star' | 'happy';
const EYES: Eye[] = ['round', 'star', 'happy', 'round']; // top to bottom, as in the sheet

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath(); g.fill();
}

/** One little face per cube: eyes by level, a pink nose, a «w» mouth and whiskers; when talking, all of them open their mouths. */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const asleep = e.status === 'away', listen = e.status === 'listen';
  const hc = (HEIGHT / FACE_HEIGHT) * h, step = ((HEIGHT + HOLLOW) / FACE_HEIGHT) * h;
  g.lineCap = g.lineJoin = 'round';
  const cheerful = mood(e, 'cheerful') > 0.5, surprise = mood(e, 'surprise');
  EYES.forEach((t0, i) => {
    const type: Eye = cheerful ? 'happy' : surprise > 0.5 ? 'round' : t0;
    const y0 = i * step, oy = y0 + hc * 0.42, r = w * 0.115, mx = e.gaze * r * 0.3;
    // A single face per level that blinks out of step, so the stack does not look synchronized.
    const closes = asleep || e.eyelid > 0.92 || (i === 1 && e.eyelid > 0.6);
    g.strokeStyle = INK; g.lineWidth = w * 0.045;
    for (const l of [-1, 1]) {
      const cx = w / 2 + l * w * 0.26;
      if (e.small && !closes && (type !== 'happy' || listen)) {
        // At room size: two black dots with a shine, no white or outline (the outline turned them into blobs).
        g.fillStyle = INK; g.beginPath(); g.ellipse(cx + mx, oy, r * 0.8, r * 0.9, 0, 0, Math.PI * 2); g.fill();
        continue;
      }
      if (closes || type === 'happy' && !listen) {
        // Closed: an arc down; happy: an arc up («^»).
        g.beginPath();
        if (type === 'happy' && !closes) g.arc(cx, oy + r * 0.5, r * 0.85, Math.PI * 1.15, Math.PI * 1.85);
        else g.arc(cx, oy - r * 0.3, r * 0.85, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#fbfbf3';
      g.beginPath(); g.ellipse(cx, oy, r, r * 1.05, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = INK;
      if (type === 'star' && !listen) {
        g.beginPath(); g.arc(cx + mx, oy, r * 0.72, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; star(g, cx + mx, oy, r * 0.5);
      } else {
        g.beginPath(); g.arc(cx + mx, oy + r * 0.05, r * 0.62, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + mx + r * 0.22, oy - r * 0.22, r * 0.2, 0, Math.PI * 2); g.fill();
      }
      // Listen: half-mast eyelid, the face of an unimpressed cat.
      const p = listen ? Math.max(0.45, e.eyelid) : e.eyelid;
      if (p > 0.02) {
        const edge = oy - r * 1.05 + 2.1 * r * p;
        g.fillStyle = GRAY; g.fillRect(cx - r - 2, oy - r * 1.05 - 2, r * 2 + 4, edge - (oy - r * 1.05) + 2);
        g.beginPath(); g.moveTo(cx - r * 1.1, edge); g.lineTo(cx + r * 1.1, edge); g.stroke();
      }
      g.beginPath(); g.ellipse(cx, oy, r, r * 1.05, 0, 0, Math.PI * 2); g.stroke();
    }
    // Nose, mouth and whiskers.
    const ny = y0 + hc * 0.66, s = w * 0.04;
    g.fillStyle = PINK; g.beginPath(); g.moveTo(w / 2 - s, ny - s * 0.6); g.lineTo(w / 2 + s, ny - s * 0.6); g.lineTo(w / 2, ny + s * 0.5); g.fill();
    g.strokeStyle = INK; g.lineWidth = w * 0.035;
    const mouth = Math.max(e.mouth, 0.6 * surprise);
    if (mouth > 0.05 && !asleep) {
      const a = hc * (0.08 + 0.14 * mouth);
      g.fillStyle = '#c8475e'; g.beginPath(); g.ellipse(w / 2, ny + s * 0.6 + a * 0.6, w * 0.08, a, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (!e.small) {
      const m = w * 0.055;
      g.beginPath(); g.arc(w / 2 - m / 2, ny + s * 0.5, m / 2, 0.1, Math.PI - 0.1); g.arc(w / 2 + m / 2, ny + s * 0.5, m / 2, 0.1, Math.PI - 0.1); g.stroke();
    }
    g.lineWidth = w * 0.02; g.strokeStyle = '#44444a';
    if (!e.small) for (const l of [-1, 1]) for (const dy of [-0.05, 0.03]) {
      g.beginPath(); g.moveTo(w / 2 + l * w * 0.36, ny + dy * hc); g.lineTo(w / 2 + l * w * 0.49, ny + dy * hc * 1.6); g.stroke();
    }
  });
}

const cube = (y: number, i: number): Piece => ({ on: i === 3 ? 'head' : 'torso', shape: { type: 'box', t: [WIDTH, HEIGHT, REAR], radio: 0.035 }, pos: [0, y, 0], color: GRAY });
const fingers = (x: number, y: number, z: number): Piece[] => [0.022, 0, -0.022].map((dx): Piece => ({
  on: 'handL', shape: { type: 'capsule', from: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.03, z + 0.04], r: 0.014 }, color: GRAY, mirror: true, outline: 0.5,
}));

export default {
  family: 'item', temperament: 'slow',
  size: 1.12,
  char: {
    maxRotation: 1.6, rhythm: 1.3, breathe: 0.012, hands: 'hand',
    away: { tilt: 0.03, nod: 0.12 },
    listen: { lean: 0.07, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0, brow: 0 },
    // The stack wobbles: it sways side to side and settles.
    ownGesture: {
      duration: 1.6,
      move(u, p) {
        const k = Math.sin(u * Math.PI * 4) * (1 - u);
        p.side += 0.07 * k; p.gaze += k;
      },
    },
  },
  face: {
    on: 'torso', pos: [0, 0.005 + FACE_HEIGHT / 2, REAR / 2 + 0.002], t: [WIDTH - 0.04, FACE_HEIGHT], paint: face,
    windows: [
      { on: 'torso', pos: [0, 0.005 + (3 * HEIGHT + 2.5 * HOLLOW) / 2, REAR / 2 + 0.002], t: [WIDTH - 0.04, 3 * HEIGHT + 2.5 * HOLLOW] },
      { on: 'head', pos: [0, FLOORS[3], REAR / 2 + 0.002], t: [WIDTH - 0.04, HEIGHT + HOLLOW] },
    ],
  },
  joints: {
    torso: { parent: null, on: [0, 0, 0] },
    head: { parent: 'torso', on: [0, FLOORS[3] - HEIGHT / 2, 0] },
    armL: { parent: 'torso', on: [0.21, 0.15, 0.02], mirror: true },
    forearmL: { parent: 'armL', on: [0.265, 0.07, 0.08], mirror: true },
    handL: { parent: 'forearmL', on: [0.14, 0.03, 0.2], mirror: true },
    legL: { parent: null, on: [0.1, 0.02, 0.2], mirror: true },
  },
  pieces: [
    ...FLOORS.map(cube),

    // Little arms that come out of the bottom cube and rest the hands on the knees.
    { on: 'armL', shape: { type: 'capsule', from: [0.2, 0.15, 0.02], a: [0.265, 0.07, 0.08], r: 0.034 }, color: GRAY, mirror: true },
    { on: 'forearmL', shape: { type: 'capsule', from: [0.265, 0.07, 0.08], a: [0.14, 0.03, 0.2], r: 0.032 }, color: GRAY, mirror: true },
    { on: 'handL', shape: { type: 'ellipsoid', r: [0.05, 0.034, 0.048] }, pos: [0.135, 0.03, 0.215], color: GRAY, mirror: true },
    ...fingers(0.135, 0.025, 0.225),

    // Short, round little legs. The thighs are on the root.
    { on: 'root', shape: { type: 'capsule', from: [0.1, 0.04, 0.02], a: [0.1, 0.02, 0.2], r: 0.05 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'capsule', from: [0.1, 0.02, 0.2], a: [0.1, -0.2, 0.21], r: 0.046 }, color: GRAY, mirror: true },
    { on: 'legL', shape: { type: 'ellipsoid', r: [0.052, 0.034, 0.065] }, pos: [0.1, -0.23, 0.235], color: GRAY, mirror: true },
  ],
} satisfies Description;
