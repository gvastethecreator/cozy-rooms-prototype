// The room's display (the TV, a board, a painting) with the last attachment: the image itself, or a card with the
// type, the name, the size and who sent it (with the first lines, for text). It powers on with a short transition.
import * as THREE from 'three';
import type { Display } from './rooms';
import { size } from './ui';
import { previewKind } from '../../src/shared';
import { diagramImage } from './diagram';
import { drawBoard } from './board-draw';
import type { Drawing } from './board-surface';

/**
 * The attachment on show. `url` is empty for watchers: they do not download, so they only see the card. `diagram`: a Mermaid
 * diagram from the conversation (not a file), drawn from its code; until it is ready, or if it has an error, the card stays.
 */
export type Shown = { id: string; name: string; type: string; size: number; by: string; url: string; diagram?: string; drawing?: Drawing };

/** Texture pixels on the long side: the CRT shows 240 rows, so more would only spend video memory. */
const LONG = 192;
/** Power-on time, in seconds. */
const ON = 0.35;
/** Bytes read for the first lines of a text file. */
const HEAD = 2048;

/** The same kinds as the conversation preview (`previewKind`), grouped by how the display shows them. */
function kind(s: Shown) {
  const k = previewKind(s.name, s.type);
  if (k === 'image' || k === 'svg') return 'image';
  if (k === 'markdown' || k === 'text') return 'text';
  if (k === 'pdf') return 'pdf';
  if (k === 'audio' || k === 'video') return 'media';
  return /zip|tar|gzip|7z|rar/.test(s.type) || /\.(zip|tar|gz|tgz|7z|rar)$/i.test(s.name) ? 'archive' : 'file';
}
const COLORS: Record<string, string> = { image: '#38b764', pdf: '#e05a5b', text: '#41a6f6', archive: '#ffcd75', media: '#a070f0', file: '#94b0c2' };

export class AttachmentScreen {
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private shown: Shown | null = null;
  /** When the current one powered on (scene seconds); -1 until the next frame. */
  private since = -1;

  constructor(readonly display: Display) {
    const a = display.w / display.h;
    this.canvas.width = Math.round(a >= 1 ? LONG : LONG * a);
    this.canvas.height = Math.round(a >= 1 ? LONG / a : LONG);
    this.g = this.canvas.getContext('2d')!;
    const t = this.tex = new THREE.CanvasTexture(this.canvas);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    const m = display.plane.material as THREE.MeshLambertMaterial;
    if (display.glow) m.emissiveMap = t; else m.map = t;
    m.needsUpdate = true;
  }

  get current() { return this.shown; }

  /** Puts `s` on the display. True when it is a different attachment (it powers on again). */
  show(s: Shown | null) {
    if (s?.id === this.shown?.id && s?.url === this.shown?.url) return false;
    this.shown = s;
    this.since = -1;
    if (!s) return true;
    if (s.drawing) { this.drawing(s, s.drawing); return true; }
    this.card(s, null);
    const k = kind(s);
    if (s.diagram) diagramImage(s.diagram).then(d => this.image(s, d.url), () => {});
    else if (s.url && k === 'image') void this.image(s, s.url);
    else if (s.url && k === 'text') void this.lines(s);
    return true;
  }

  /** Visibility and the power-on: the line that opens up on a screen, the fade-in on a board. Without motion, at once. */
  frame(t: number, moving: boolean) {
    const d = this.display, on = !!this.shown && !d.busy?.();
    d.plane.visible = on;
    if (d.covers) d.covers.visible = !on;
    if (!on) return;
    if (this.since < 0) this.since = t;
    const u = moving ? Math.min(1, (t - this.since) / ON) : 1, e = 1 - (1 - u) ** 3;
    const m = d.plane.material as THREE.MeshLambertMaterial;
    if (d.glow) {
      d.plane.scale.set(Math.min(1, 0.15 + e * 1.2), Math.max(0.02, e), 1);
      m.emissiveIntensity = 1 + (1 - u) * 1.5;
    } else m.color.setScalar(0.25 + 0.75 * e);
  }

  /** The card: icon with the type, name, size and who; with `lines`, the first lines of the file below. */
  private card(s: Shown, lines: string[] | null) {
    const { g, canvas: { width: W, height: H } } = this, d = this.display, u = H / 120, k = kind(s);
    g.fillStyle = d.bg; g.fillRect(0, 0, W, H);
    const pad = Math.round(8 * u), iw = Math.round(28 * u), ih = Math.round(36 * u), fold = Math.round(8 * u);
    const x = pad * 2 + iw, room = W - x - pad;
    g.font = `bold ${Math.round(11 * u)}px sans-serif`;
    const name = wrap(g, s.name, room, 2);
    // Without lines below, the header goes in the middle of the display.
    const tall = Math.max(ih, (name.length + 1) * 13 * u + 3 * u), top = lines ? pad : Math.round((H - tall) / 2);
    // A sheet with its corner folded and the extension on it.
    g.fillStyle = COLORS[k];
    g.beginPath(); g.moveTo(pad, top); g.lineTo(pad + iw - fold, top); g.lineTo(pad + iw, top + fold); g.lineTo(pad + iw, top + ih); g.lineTo(pad, top + ih); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(pad + iw - fold, top, fold, fold);
    g.fillStyle = '#1a1c2c'; g.font = `bold ${Math.round(8 * u)}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ext(s), pad + iw / 2, top + ih * 0.62, iw - 2);
    // Name in up to two lines, then the size and who sent it.
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillStyle = d.ink; g.font = `bold ${Math.round(11 * u)}px sans-serif`;
    name.forEach((l, i) => g.fillText(l, x, top + i * 13 * u));
    g.globalAlpha = 0.7; g.font = `${Math.round(9 * u)}px sans-serif`;
    g.fillText(clip(g, `${size(s.size)} · ${s.by}`, room), x, top + name.length * 13 * u + 3 * u);
    g.globalAlpha = 1;
    let y = top + tall + 7 * u;
    if (lines) {
      g.fillStyle = d.ink; g.globalAlpha = 0.25; g.fillRect(pad, y - 4 * u, W - pad * 2, Math.max(1, u));
      g.globalAlpha = 0.85; g.font = `${Math.round(8 * u)}px monospace`;
      for (const l of lines) {
        if (y + 9 * u > H - pad / 2) break;
        // Markdown headings: without the hashes and in the type's color.
        const h = /^#{1,6}\s+/.exec(l);
        g.fillStyle = h ? COLORS.text : d.ink;
        g.fillText(clip(g, h ? l.slice(h[0].length) : l, W - pad * 2), pad, y);
        y += 10 * u;
      }
      g.globalAlpha = 1;
    }
    this.tex.needsUpdate = true;
  }

  /** The room's board (a room without a whiteboard of its own), whole on the display. */
  private drawing(s: Shown, d: Drawing) {
    if (this.shown !== s) return;
    const { g, canvas: { width: W, height: H } } = this;
    g.fillStyle = this.display.bg; g.fillRect(0, 0, W, H);
    drawBoard(g, { x: 0, y: 0, w: W, h: H }, d.items, d.env, { bold: true, then: () => this.drawing(s, d) });
    this.tex.needsUpdate = true;
  }

  /** The image, whole and in proportion (contain), downscaled to the texture. If it does not load, the card stays. */
  private async image(s: Shown, src: string) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    try { await img.decode(); } catch { return; }
    if (this.shown !== s || !img.naturalWidth) return;
    const { g, canvas: { width: W, height: H } } = this;
    const f = Math.min(W / img.naturalWidth, H / img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * f)), h = Math.max(1, Math.round(img.naturalHeight * f));
    g.fillStyle = this.display.bg; g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, Math.round((W - w) / 2), Math.round((H - h) / 2), w, h);
    this.tex.needsUpdate = true;
  }

  /** The first lines of a text file: one ranged request for the first `HEAD` bytes. */
  private async lines(s: Shown) {
    let text = '';
    try {
      const r = await fetch(s.url, { headers: { Range: `bytes=0-${HEAD - 1}` } });
      if (!r.ok) return;
      // A server without ranges (the demo's blob URLs) sends everything: keep only the start.
      text = new TextDecoder().decode((await r.arrayBuffer()).slice(0, HEAD));
    } catch { return; }
    if (this.shown !== s) return;
    // Room content is untrusted: it is only drawn as text, without control characters.
    const lines = text.replace(/�+$/, '').split(/\r?\n/).slice(0, 16).map(l => l.replace(/\t/g, '  ').replace(/[\u0000-\u001f\u007f]/g, '').trimEnd());
    this.card(s, lines);
  }
}

function ext(s: Shown) {
  const dot = s.name.lastIndexOf('.');
  const e = dot > 0 ? s.name.slice(dot + 1) : s.type.split('/')[1] ?? '';
  return (e.replace(/[^a-z0-9]/gi, '').slice(0, 4) || 'FILE').toUpperCase();
}

function clip(g: CanvasRenderingContext2D, s: string, max: number) {
  if (g.measureText(s).width <= max) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g.measureText(s.slice(0, m) + '…').width <= max) lo = m; else hi = m - 1; }
  return s.slice(0, lo) + '…';
}

/** Breaks `s` into at most `n` lines of `max` width; the last one is clipped with «…». */
function wrap(g: CanvasRenderingContext2D, s: string, max: number, n: number) {
  const out: string[] = [];
  let rest = s;
  while (rest && out.length < n - 1) {
    if (g.measureText(rest).width <= max) break;
    let cut = rest.length;
    while (cut > 1 && g.measureText(rest.slice(0, cut)).width > max) cut--;
    // At a space, a dash or a dot if there is one in the second half of the line.
    const soft = Math.max(rest.lastIndexOf(' ', cut), rest.lastIndexOf('-', cut - 1) + 1, rest.lastIndexOf('.', cut - 1));
    if (soft > cut / 2) cut = soft;
    out.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(clip(g, rest, max));
  return out;
}
