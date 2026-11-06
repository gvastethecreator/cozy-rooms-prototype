// Face painted on a canvas: eyes, brows and mouth that change with the state, plus blinking. Each character
// configures it with data (`FaceStyle`); the canvas is only repainted when the expression changes.
//
// Measurements in fractions of the face window: `x` from the center (each eye goes at ±x), `y` from the top,
// radii and lengths in fractions of the width. At room size, no stroke goes below one pixel of the final image (the
// builder ensures this for every painter).

/** Emotions the face can paint on top of the state (see `Animator.expression`). */
export type Emotion = 'cheerful' | 'surprise' | 'anger' | 'sad';

export type Expression = {
  mouth: number;      // 0 closed, 1 fully open
  eyelid: number;   // 0 open, 1 closed
  brow: number;      // + raised (attentive), − lowered (anger, focus)
  gaze: number;    // −1 to 1: pupils to its right / left
  own: number;    // 0 to 1: the own gesture in progress (written by the gesture; used to paint an effect)
  status: 'idle' | 'talk' | 'listen' | 'away';
  t: number;         // time in steps, for painters that animate something of their own (Clanky's «z»)
  emotion: Emotion | null; // the emotion of the moment (a reaction) and how much (0 to 1)
  strength: number;
  /**
   * The face is only a few final pixels (the isometric room at 240p): the minimum stroke eats the eyes. The eyes go
   * without outline or shine, a little bigger, and without brows; so they stay white with a pupil instead of a blob.
   */
  small: boolean;
};

/** How much of each emotion is in the expression (0 to 1). */
export const mood = (e: Expression, x: Emotion) => (e.emotion === x ? e.strength : 0);

export type FaceStyle = {
  skin: string;                 // eyelid color
  ink?: string;               // stroke
  stroke?: number;               // stroke width, fraction of the width (0.035 by default)
  /** One equal pair, or `[left, right]` (the left is its left: the right of the canvas). */
  eyes?: Eye | [Eye, Eye];
  brows?: { y: number; length: number; thickness?: number; angle?: number; color?: string };
  mouth?: { y: number; width: number; smile?: number; interior?: string; tongue?: string };
  cheeks?: { x: number; y: number; r: number; color: string };
};

/** `eyelid`: what the eyelid always covers (0 to 1), like a droopy eye. `pupilY`: the pupil goes up (−) or down (+). */
export type Eye = { x: number; y: number; r: [number, number]; white?: string; iris?: string; pupil?: number; eyelid?: number; pupilY?: number };

export function paintFace(s: FaceStyle, g: CanvasRenderingContext2D, w: number, h: number, e: Expression) {
  const ink = s.ink ?? '#141418', lw = Math.max(2, w * (s.stroke ?? 0.035));
  const asleep = e.status === 'away';
  const cheerful = mood(e, 'cheerful'), surprise = mood(e, 'surprise'), anger = mood(e, 'anger'), sad = mood(e, 'sad');
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = lw;
  g.strokeStyle = ink;

  const pair = s.eyes && (Array.isArray(s.eyes) ? s.eyes : [s.eyes, s.eyes]);
  if (s.cheeks || (pair && cheerful > 0.2 && !asleep)) {
    // Happy: it blushes (with or without its own cheeks).
    const m = s.cheeks ?? { x: pair![0].x + pair![0].r[0] * 0.6, y: pair![0].y + pair![0].r[1] * w / h * 1.9, r: pair![0].r[0] * 0.8, color: '#ff8fa3' };
    g.fillStyle = m.color; g.globalAlpha = s.cheeks ? 1 : cheerful * 0.7;
    const r = m.r * (1 + 0.25 * cheerful);
    for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * m.x * w, m.y * h, r * w, r * w * 0.6, 0, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  }

  if (pair) for (const l of [-1, 1]) {
    const o = pair[l > 0 ? 0 : 1], cx = w / 2 + l * o.x * w, cy = o.y * h;
    // Surprised, the eyes grow; small ones grow a little too, so the white is not lost.
    const k = (1 + 0.22 * surprise) * (e.small ? 1.18 : 1), rx = o.r[0] * w * k, ry = o.r[1] * w * k;
    const eyelid = Math.max(e.eyelid, o.eyelid ?? 0) * (1 - surprise);
    if (asleep || eyelid > 0.92) {
      // Closed: a downward curve, as in the «asleep» sheet.
      g.beginPath(); g.ellipse(cx, cy + ry * 0.1, rx * 0.8, ry * 0.35, 0, 0.15, Math.PI - 0.15); g.stroke();
      continue;
    }
    if (cheerful > 0.55) {
      // Happy: the eyes close in an upward arc («^ ^»).
      g.beginPath(); g.ellipse(cx, cy + ry * 0.45, rx * 0.85, ry * 0.75, 0, Math.PI + 0.25, -0.25); g.stroke();
      continue;
    }
    g.fillStyle = o.white ?? '#fbfbf3';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    const pr = (e.small ? Math.max(0.55, o.pupil ?? 0.42) : (o.pupil ?? 0.42) * (1 - 0.35 * surprise)) * Math.min(rx, ry), px = cx + e.gaze * rx * 0.35;
    g.fillStyle = o.iris ?? ink;
    const py = cy + ry * (0.05 + (o.pupilY ?? 0) + 0.2 * sad);
    g.beginPath(); g.ellipse(px, py, pr, pr * 1.15, 0, 0, Math.PI * 2); g.fill();
    if (!e.small) {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(px + pr * 0.35, py - ry * 0.05 - pr * 0.35, Math.max(1, pr * 0.3), 0, Math.PI * 2); g.fill();
    }
    // Eyelid coming down from above, with a marked rim. Angry, it tilts inward; sad, outward.
    const tilt = (anger * 0.7 - sad * 0.5) * ry, base = eyelid + 0.25 * anger + 0.15 * sad;
    if (base > 0.02) {
      const edge = cy - ry + 2 * ry * Math.min(1, base), inside = edge + tilt, outside = edge - tilt;
      const xa = cx - l * rx * 1.2, xf = cx + l * rx * 1.2; // inner (toward the nose) and outer
      g.fillStyle = s.skin;
      g.beginPath(); g.moveTo(xa, cy - ry - 2); g.lineTo(xf, cy - ry - 2); g.lineTo(xf, outside); g.lineTo(xa, inside); g.closePath(); g.fill();
      if (!e.small) { g.beginPath(); g.moveTo(xa, inside); g.lineTo(xf, outside); g.stroke(); }
    }
    g.restore();
    if (!e.small) { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke(); }
  }

  const c = s.brows;
  if (c && pair && !e.small) for (const l of [-1, 1]) {
    // `angle` > 0: the inner end goes down (anger). A raised brow goes up and straightens.
    const cx = w / 2 + l * pair[l > 0 ? 0 : 1].x * w, y = c.y * h - e.brow * 0.06 * h, half = c.length * w / 2;
    const a = (c.angle ?? 0) - e.brow * 0.25 + 0.6 * anger - 0.5 * sad;
    g.strokeStyle = c.color ?? ink; g.lineWidth = Math.max(2, (c.thickness ?? 0.05) * w);
    g.beginPath();
    g.moveTo(cx - l * half, y + Math.sin(a) * half);
    g.quadraticCurveTo(cx, y - half * 0.15, cx + l * half, y - Math.sin(a) * half);
    g.stroke();
    g.strokeStyle = ink; g.lineWidth = lw;
  }

  const b = s.mouth;
  if (b) {
    const cx = w / 2, cy = b.y * h, half = b.width * w / 2;
    const open = asleep ? 0 : Math.max(e.mouth, 0.35 * surprise);
    if (open > 0.05) {
      // Open: a dark oval with the tongue below; it opens with the syllable. Happy, a «D» shape (flat on top);
      // surprised, round.
      const height = half * (0.25 + open * 0.9), width = half * (0.75 + open * 0.15) * (1 - 0.4 * surprise) * (1 + 0.15 * cheerful);
      const outline = () => {
        g.beginPath();
        if (cheerful > 0.3) { g.moveTo(cx - width, cy); g.ellipse(cx, cy, width, height * 1.3, 0, 0, Math.PI); g.closePath(); }
        else g.ellipse(cx, cy + height * 0.4, width, height, 0, 0, Math.PI * 2);
      };
      g.fillStyle = b.interior ?? '#6a1622';
      outline(); g.fill();
      g.save(); g.clip();
      g.fillStyle = b.tongue ?? '#ff7d95';
      g.beginPath(); g.ellipse(cx, cy + height * 1.2, width * 0.7, height * 0.6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      outline(); g.stroke();
    } else {
      // Closed: a curve by mood. Listening adds a smile; asleep, a small mouth.
      const smile = asleep ? 0 : (b.smile ?? 0) + (e.status === 'listen' ? 0.5 : 0) + 0.9 * cheerful - 0.8 * anger - 0.9 * sad;
      const m = asleep ? half * 0.45 : half * (1 - 0.2 * anger);
      g.beginPath(); g.moveTo(cx - m, cy); g.quadraticCurveTo(cx, cy + smile * m * 0.8, cx + m, cy); g.stroke();
    }
  }
}
