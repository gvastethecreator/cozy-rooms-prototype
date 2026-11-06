// CRT Face: the same monitor with legs as CRT Kiss, but the screen shows a slightly awkward human face:
// bulging eyes, a nose and fleshy lips. Reference: assets/characters/crt-face/source.webp. Hips at the origin.
import type { Description, Piece } from './builder';
import { mood, type Expression } from './face';
import { envelope } from './animation';
import { tv } from './crt-kiss';

const BOX = '#cdc6b2', SHADOW = '#aea690', SKIN = '#f0b496', SHADOW_SKIN = '#d98e70', LIP = '#d27a6e', INK = '#2a1a16';
const TV = tv({ box: BOX, shadow: SHADOW, width: 0.56, height: 0.52 });

/**
 * The face fills the screen. Idle: a forced smile and a vacant look. Talk: a big mouth with teeth.
 * Listen: drooping eyelids and a sideways look, as in the sheet. Asleep: closed eyes and a slack mouth.
 */
function face(g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const asleep = e.status === 'away', listen = e.status === 'listen';
  const rear = g.createRadialGradient(w / 2, h * 0.45, w * 0.15, w / 2, h / 2, w * 0.62);
  rear.addColorStop(0, asleep ? '#b98a74' : SKIN); rear.addColorStop(1, asleep ? '#9a6c58' : SHADOW_SKIN);
  g.fillStyle = rear; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK;

  // Bulging eyes: big whites with a small pupil; the left one looks a little elsewhere.
  const oy = h * 0.33, r = w * 0.17;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.215;
    g.lineWidth = w * 0.025;
    if (asleep || e.eyelid > 0.9) {
      g.fillStyle = SHADOW_SKIN; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(cx, oy, r * 0.8, 0.25, Math.PI - 0.25); g.stroke();
      continue;
    }
    g.fillStyle = '#fbf8f0'; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
    const offset = listen ? 0.45 : l > 0 ? 0.12 : -0.05;
    const px = cx + (e.gaze * 0.4 + offset) * r, py = oy + (listen ? r * 0.15 : 0), pr = r * 0.36;
    g.fillStyle = '#17110e'; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.35, py - pr * 0.35, pr * 0.3, 0, Math.PI * 2); g.fill();
    const p = Math.max(e.eyelid, listen ? 0.45 : 0.12);
    if (p > 0.02) {
      // Skin eyelid with its rim, coming down from above.
      const edge = oy - r + 2 * r * p;
      g.save(); g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = SKIN; g.fillRect(cx - r, oy - r, r * 2, edge - oy + r);
      g.beginPath(); g.moveTo(cx - r, edge); g.quadraticCurveTo(cx, edge + r * 0.12, cx + r, edge); g.stroke();
      g.restore();
    }
    g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.stroke();
    // Dark circles.
    g.lineWidth = w * 0.012; g.beginPath(); g.arc(cx, oy + r * 0.2, r * 1.05, 0.6, Math.PI - 0.6); g.stroke();
  }

  // Nose: the bridge and the two nostrils.
  g.lineWidth = w * 0.014;
  g.beginPath(); g.moveTo(w * 0.49, h * 0.44); g.quadraticCurveTo(w * 0.47, h * 0.55, w * 0.5, h * 0.58); g.stroke();
  g.fillStyle = INK;
  for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * w * 0.035, h * 0.585, w * 0.012, w * 0.007, 0, 0, Math.PI * 2); g.fill(); }

  // Fleshy lips.
  const by = h * 0.76, m = w * 0.24;
  g.lineWidth = w * 0.018;
  if (e.mouth > 0.05 && !asleep) {
    const height = h * (0.07 + e.mouth * 0.12);
    g.fillStyle = LIP; g.beginPath(); g.ellipse(w / 2, by + height * 0.25, m * 1.05, height + h * 0.045, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#5a1a1e'; g.beginPath(); g.ellipse(w / 2, by + height * 0.25, m * 0.85, height * 0.8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbf6ec'; g.fillRect(w / 2 - m * 0.6, by + height * 0.25 - height * 0.8, m * 1.2, height * 0.42);
    g.fillStyle = '#ef8a92'; g.beginPath(); g.ellipse(w / 2, by + height * 0.85, m * 0.5, height * 0.3, 0, 0, Math.PI * 2); g.fill();
    return;
  }
  const s = asleep ? 0.1 : (listen ? 0.55 : 0.35) + 0.5 * mood(e, 'cheerful') - 0.5 * (mood(e, 'anger') + mood(e, 'sad')), k = asleep ? 0.7 : 1;
  // Upper lip with its «bow» and a fatter lower one; the smile rises more on one side (awkward).
  g.fillStyle = LIP; g.beginPath();
  g.moveTo(w / 2 - m * k, by - s * h * 0.05);
  g.quadraticCurveTo(w / 2 - m * 0.5, by - h * 0.07, w / 2, by - h * 0.04);
  g.quadraticCurveTo(w / 2 + m * 0.5, by - h * 0.07, w / 2 + m * k, by - s * h * 0.09);
  g.quadraticCurveTo(w / 2 + m * 0.4, by + h * 0.09, w / 2, by + h * 0.08);
  g.quadraticCurveTo(w / 2 - m * 0.4, by + h * 0.09, w / 2 - m * k, by - s * h * 0.05);
  g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - m * k * 0.95, by - s * h * 0.05); g.quadraticCurveTo(w / 2, by + h * 0.02 + s * h * 0.03, w / 2 + m * k * 0.95, by - s * h * 0.09); g.stroke();
  if (asleep) {
    g.fillStyle = '#5a4a40'; g.font = `bold ${Math.round(w * 0.11)}px monospace`;
    const z = e.t % 3;
    g.fillText('z', w * 0.8 + z * 4, h * 0.2 - z * 5);
  }
}

export default {
  family: 'item', temperament: 'shy',
  size: 1.02,
  char: {
    maxRotation: 0.8, rhythm: 1.2, breathe: 0.01, hands: 'hand',
    listen: { lean: 0.07, eyelid: 0.45, brow: 0 },
    rest: { eyelid: 0.1, brow: 0 },
    // Gets awkward: looks to one side and the other, straightens the monitor with both hands and smiles again.
    ownGesture: {
      duration: 2,
      move(u, p) {
        const e = envelope(u, 0, 0.15, 0.85, 1), look = u < 0.5 ? -1 : 1;
        p.gaze += look * 0.9 * e; p.headRotation += look * 0.12 * e;
        const hands = envelope(u, 0.3, 0.45, 0.6, 0.75);
        for (const b of p.arm) { b.forward += 0.6 * hands; b.raise += 0.5 * hands; b.elbow += 0.4 * hands; }
        p.nod -= 0.06 * hands; p.bounce += 0.01 * hands;
      },
    },
  },
  face: { on: 'head', pos: [0, 0.505, 0.268], t: [0.46, 0.4], emissive: true, paint: face },
  joints: TV.joints,
  chains: [TV.cable],
  pieces: [
    ...TV.pieces,
    // Green power light, at the bottom on its left.
    { on: 'head', shape: { type: 'box', t: [0.06, 0.02, 0.012], radio: 0.005 }, pos: [0.19, 0.245, 0.259], color: '#8fd88a', outline: 0.5 },
    // Back: four horizontal vents, four screws and the cable plug.
    ...[0.49, 0.465, 0.44, 0.415].map((y): Piece => ({ on: 'head', shape: { type: 'box', t: [0.22, 0.01, 0.01], radio: 0 }, pos: [0, y, -0.303], color: '#2a2420', outline: 0 })),
    ...[0.37, 0.505].map((y): Piece => ({ on: 'head', shape: { type: 'cylinder', r: [0.01, 0.01], h: 0.01 }, pos: [0.15, y, -0.302], rot: [90, 0, 0], color: '#6a604f', mirror: true, outline: 0 })),
    { on: 'head', shape: { type: 'box', t: [0.07, 0.05, 0.025], radio: 0.008 }, pos: [0, 0.345, -0.295], color: SHADOW, outline: 0.5 },
  ],
} satisfies Description;
