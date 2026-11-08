// Draws the board (src/board.ts) on a 2D canvas: the Board tab, the thumbnails in the conversation, the 3D surfaces and the
// PNG of the export all use this. Shapes are data from the room (untrusted): they are drawn as paths and plain text only.
import { BOARD, PALETTE, STROKES, TEXT_SIZES, TOKEN_RADIUS, replay, type Item } from '../../src/board';
import type { Message } from './data';
import { diagramImage, mermaidOf } from './diagram';

export { BOARD, PALETTE };
export const PAPER = '#f6f3ea';

/** The live shapes after these messages (all of them, or up to message `upTo`), in drawing order. */
export function boardOf(messages: Message[], upTo = Infinity): Item[] {
  return [...replay(messages.flatMap(m => (m.board && m.n <= upTo ? [m.board] : []))).values()].sort((a, b) => a.id - b.id);
}

/**
 * A Mermaid diagram on the board's paper: light colors instead of the conversation's dark ones (a directive in front of
 * the code; `securityLevel` stays strict, it is not one of the keys a directive may change).
 */
const LIGHT = '%%{init: {"theme": "base", "themeVariables": {"darkMode": false, "background": "#f6f3ea", "fontSize": "16px", "primaryColor": "#ffffff", "primaryTextColor": "#1f2633", "primaryBorderColor": "#2f6fd0", "secondaryColor": "#eef2f8", "secondaryTextColor": "#1f2633", "secondaryBorderColor": "#2f6fd0", "tertiaryColor": "#f3eee2", "tertiaryTextColor": "#1f2633", "tertiaryBorderColor": "#8a8f9a", "lineColor": "#1f2633", "textColor": "#1f2633", "mainBkg": "#ffffff", "nodeBorder": "#2f6fd0", "clusterBkg": "#eef2f8", "clusterBorder": "#8a8f9a", "edgeLabelBackground": "#f6f3ea", "titleColor": "#1f2633", "actorBkg": "#ffffff", "actorBorder": "#2f6fd0", "actorTextColor": "#1f2633", "signalColor": "#1f2633", "signalTextColor": "#1f2633", "noteBkgColor": "#fff3c4", "noteTextColor": "#1f2633", "noteBorderColor": "#b58a10"}}}%%\n';

/** Where the background comes from: an attachment's preview URL ('' for watchers, who get none) or a message's diagram. */
export type BoardEnv = { initial: (id: string) => string; attachmentUrl: (id: string) => string; messages: () => Message[] };

const images = new Map<string, Promise<HTMLImageElement | null>>();
const ready = new Map<string, HTMLImageElement | null>();
const keyOf = (b: Item) => (b.a ? `a:${b.a}` : `m:${b.m}`);
async function load(b: Item, env: BoardEnv): Promise<HTMLImageElement | null> {
  let src = '';
  if (b.a) src = env.attachmentUrl(b.a);
  else {
    const code = mermaidOf(env.messages().find(m => m.n === b.m)?.text ?? '');
    if (code) src = await diagramImage(LIGHT + code).then(d => d.url, () => '');
  }
  if (!src) return null;
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  return img.naturalWidth ? img : null;
}
/** The background image when it is loaded; otherwise null, and `then` repaints once it is. */
function background(b: Item, env: BoardEnv, then?: () => void) {
  const k = keyOf(b);
  if (ready.has(k)) return ready.get(k)!;
  let p = images.get(k);
  if (!p) images.set(k, p = load(b, env).then(img => { ready.set(k, img); return img; }));
  if (then) void p.then(img => { if (img) then(); });
  return null;
}

/** A stable color for a token without one: by its owner's id. */
const tokenColor = (id: string) => 1 + [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % (PALETTE.length - 1);
const font = (px: number, bold = true) => `${bold ? '600 ' : ''}${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;

/** Up to three lines of `s` in `max` width, shrinking the type down to 60 % before cutting with «…». */
function label(g: CanvasRenderingContext2D, s: string, cx: number, cy: number, max: number, maxH: number, size: number) {
  let px = size, lines: string[] = [];
  for (; px >= size * 0.6; px *= 0.9) {
    g.font = font(px);
    lines = [];
    let line = '';
    for (const word of s.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width <= max || !line) line = next; else { lines.push(line); line = word; }
    }
    lines.push(line);
    if (lines.length * px * 1.15 <= maxH && lines.every(l => g.measureText(l).width <= max)) break;
  }
  lines = lines.slice(0, 3);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const top = cy - ((lines.length - 1) * px * 1.15) / 2;
  lines.forEach((l, i) => {
    let t = l;
    while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…';
    g.fillText(t, cx, top + i * px * 1.15);
  });
}

function shape(g: CanvasRenderingContext2D, s: Item, k: number, env: BoardEnv, bold = false) {
  const color = PALETTE[s.c ?? 0];
  const lw = Math.max(STROKES[(s.z ?? 2) - 1], (bold ? 2.4 : 1.2) / k), size = TEXT_SIZES[(s.z ?? 2) - 1];
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (s.t) {
    case 'pen': {
      const p = s.p!;
      g.beginPath(); g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.stroke();
      return;
    }
    case 'line': case 'arrow': {
      const [x0, y0] = s.from!, [x1, y1] = s.to!;
      const a = Math.atan2(y1 - y0, x1 - x0), head = s.t === 'arrow' ? Math.min(14 + lw * 2.2, Math.hypot(x1 - x0, y1 - y0) * 0.6) : 0;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - Math.cos(a) * head * 0.7, y1 - Math.sin(a) * head * 0.7); g.stroke();
      if (head) {
        g.beginPath(); g.moveTo(x1, y1);
        g.lineTo(x1 - Math.cos(a - 0.45) * head, y1 - Math.sin(a - 0.45) * head);
        g.lineTo(x1 - Math.cos(a + 0.45) * head, y1 - Math.sin(a + 0.45) * head);
        g.closePath(); g.fill();
      }
      return;
    }
    case 'rect': case 'circle': {
      g.beginPath();
      if (s.t === 'rect') g.roundRect(s.x!, s.y!, s.w!, s.h!, Math.min(12, s.w! / 4, s.h! / 4));
      else g.arc(s.x!, s.y!, s.r!, 0, Math.PI * 2);
      // A light tint of its color inside, so boxes read as boxes from far away (the 3D boards).
      g.globalAlpha = bold ? 0.24 : 0.1; g.fill(); g.globalAlpha = 1;
      g.stroke();
      if (s.s) {
        const [cx, cy, w, h] = s.t === 'rect' ? [s.x! + s.w! / 2, s.y! + s.h! / 2, s.w! - 16, s.h! - 8] : [s.x!, s.y!, s.r! * 1.5, s.r! * 1.4];
        g.fillStyle = PALETTE[0] === color ? color : mix(color);
        label(g, s.s, cx, cy, Math.max(20, w), Math.max(size, h), size);
      }
      return;
    }
    case 'text': {
      g.font = font(size); g.textAlign = 'left'; g.textBaseline = 'top';
      let t = s.s!;
      while (t.length > 1 && s.x! + g.measureText(t).width > BOARD.w) t = t.slice(0, -2) + '…';
      g.fillText(t, s.x!, Math.min(s.y!, BOARD.h - size));
      return;
    }
    case 'token': {
      const r = TOKEN_RADIUS * (bold ? 1.7 : 1); // far away (a 3D surface), bigger, so a token reads as one
      g.beginPath(); g.arc(s.x!, s.y!, r, 0, Math.PI * 2);
      g.fillStyle = PALETTE[s.c ?? tokenColor(s.of ?? '')]; g.fill();
      g.lineWidth = Math.max(4, 1.5 / k); g.strokeStyle = '#ffffff'; g.stroke();
      g.lineWidth = Math.max(2, 1 / k); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(s.x!, s.y!, r + 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffffff'; g.font = font(r * 0.95); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(env.initial(s.of ?? ''), s.x!, s.y! + 1);
      return;
    }
  }
}
/** Label ink: the shape's color, darker, so it reads on its own tint. */
function mix(hex: string) {
  const n = parseInt(hex.slice(1), 16), d = (v: number) => Math.round(v * 0.62);
  return `rgb(${d(n >> 16)}, ${d((n >> 8) & 255)}, ${d(n & 255)})`;
}

/**
 * Draws the board into the box (x, y, w, h) of `g` (16:9, or it keeps its proportion and centers): the paper, the background
 * image whole and in proportion, then the shapes in order. `faded`: shapes about to be erased (the draft). `then`: called once
 * a background that was still loading is ready, to draw again. `bold`: thicker lines and fills, for small textures seen from afar.
 */
export function drawBoard(g: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, items: Item[], env: BoardEnv, o: { faded?: Set<number>; then?: () => void; paper?: string; bold?: boolean } = {}) {
  const k = Math.min(box.w / BOARD.w, box.h / BOARD.h);
  const ox = box.x + (box.w - BOARD.w * k) / 2, oy = box.y + (box.h - BOARD.h * k) / 2;
  g.save();
  g.fillStyle = o.paper ?? PAPER; g.fillRect(box.x, box.y, box.w, box.h);
  g.translate(ox, oy); g.scale(k, k);
  g.beginPath(); g.rect(0, 0, BOARD.w, BOARD.h); g.clip();
  const bg = items.find(s => s.t === 'bg');
  const img = bg ? background(bg, env, o.then) : null;
  if (img) {
    const f = Math.min(BOARD.w / img.naturalWidth, BOARD.h / img.naturalHeight), w = img.naturalWidth * f, h = img.naturalHeight * f;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, (BOARD.w - w) / 2, (BOARD.h - h) / 2, w, h);
  }
  for (const s of items) {
    if (s.t === 'bg') continue;
    g.globalAlpha = o.faded?.has(s.id) ? 0.22 : 1;
    shape(g, s, k, env, o.bold);
  }
  g.restore();
}

/** The shape under a point (logical coordinates), the topmost first; for the eraser. Backgrounds are not picked. */
export function shapeAt(items: Item[], x: number, y: number, slack = 14): Item | null {
  const near = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };
  for (let i = items.length - 1; i >= 0; i--) {
    const s = items[i];
    const hit = s.t === 'pen' ? s.p!.some((_, j) => j % 2 === 0 && j + 3 < s.p!.length && near(x, y, s.p![j], s.p![j + 1], s.p![j + 2], s.p![j + 3]) < slack)
      : s.t === 'line' || s.t === 'arrow' ? near(x, y, s.from![0], s.from![1], s.to![0], s.to![1]) < slack
      : s.t === 'rect' ? x >= s.x! - slack && x <= s.x! + s.w! + slack && y >= s.y! - slack && y <= s.y! + s.h! + slack
      : s.t === 'circle' ? Math.hypot(x - s.x!, y - s.y!) <= s.r! + slack
      : s.t === 'token' ? Math.hypot(x - s.x!, y - s.y!) <= TOKEN_RADIUS + slack
      : s.t === 'text' ? x >= s.x! - slack && x <= s.x! + s.s!.length * TEXT_SIZES[(s.z ?? 2) - 1] * 0.55 && y >= s.y! - slack && y <= s.y! + TEXT_SIZES[(s.z ?? 2) - 1] + slack
      : false;
    if (hit) return s;
  }
  return null;
}

/** The board as a PNG (the export): 1600 × 900. Waits for the background. */
export async function boardPng(items: Item[], env: BoardEnv): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = BOARD.w; c.height = BOARD.h;
  const g = c.getContext('2d')!;
  const bg = items.find(s => s.t === 'bg');
  if (bg) { background(bg, env); await images.get(keyOf(bg)); }
  drawBoard(g, { x: 0, y: 0, w: BOARD.w, h: BOARD.h }, items, env);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('board.png'))), 'image/png'));
}
