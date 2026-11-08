// Attachment previews in the conversation: the start of a text, PDF and HTML frames on a tap, and the image lightbox.
// The markup comes from `attachmentHTML` in ui.ts; this wires its buttons. The latest attachment is announced for the scene.
import { previewKind, type PreviewKind } from '../../src/shared';
import type { Attachment } from './data';
import { esc, markdown } from './ui';
import { highlight } from './highlight';
import { drawDiagrams } from './diagram';

/** The start of a text attachment: one ranged request, never the whole file. */
const HEAD = 4096;
/** «Show all» shows the whole text in place up to this size; past it, it opens the file in a tab. */
const FULL_INLINE = 512 * 1024;
/** Starts already fetched, by URL: a repaint (reconnecting, a new message) does not fetch them again. 4 KB each. */
const heads = new Map<string, string>();

/** Markdown renders like a message; code gets colors by its file name (highlight.ts); the rest is plain monospace. */
const textHTML = (text: string, kind: string, name: string) => kind === 'markdown' ? `<div class="mb">${markdown(text)}</div>` : `<pre><code>${highlight(text, name)}</code></pre>`;

async function fillText(box: HTMLElement) {
  const url = box.dataset.text!, kind = box.dataset.kind!, total = Number(box.dataset.size);
  let text = heads.get(url);
  if (text === undefined) {
    try {
      const r = await fetch(url, { headers: { Range: `bytes=0-${HEAD - 1}` } });
      if (!r.ok) throw new Error(String(r.status));
      // A server without ranges (the demo's blob URLs) sends everything: keep only the start.
      text = new TextDecoder().decode((await r.arrayBuffer()).slice(0, HEAD));
      heads.set(url, text);
    } catch {
      box.innerHTML = '<p class="pv-wait">Could not load the preview. The file can still be downloaded.</p>';
      return;
    }
  }
  box.innerHTML = textHTML(text, kind, box.dataset.name ?? '') + (total > HEAD
    ? (total <= FULL_INLINE
      ? '<button type="button" class="button small pv-all" data-all>Show all</button>'
      : `<a class="button small pv-all" href="${esc(url)}" target="_blank" rel="noopener">Open the whole file</a>`)
    : '');
  void drawDiagrams(box);
}

const seen = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    (e.target as HTMLElement).dataset.loaded = '';
    void fillText(e.target as HTMLElement);
  }
}, { rootMargin: '200px' });

/**
 * Text previews load when they come near the screen. Call it after painting messages in `root`: it watches only the boxes
 * there now, so the boxes of a repainted transcript are let go.
 */
export function scanPreviews(root: ParentNode) {
  seen.disconnect();
  root.querySelectorAll<HTMLElement>('.pv-head:not([data-loaded])').forEach(box => seen.observe(box));
}

// ---------------------------------------------------------------- lightbox

let box: HTMLDialogElement | null = null;
let shown: HTMLElement[] = [];
let at = 0;

function lightbox() {
  if (box) return box;
  box = document.createElement('dialog');
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Image');
  box.innerHTML = `<figure><img alt=""><figcaption><span class="lb-name"></span> <small class="lb-n"></small></figcaption></figure>
    <div class="lb-actions"><button type="button" class="button small" data-step="-1" aria-label="Previous image">‹</button><button type="button" class="button small" data-step="1" aria-label="Next image">›</button><button type="button" class="button small" data-close autofocus>Close</button></div>`;
  document.body.append(box);
  const b = box;
  b.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t === b || t.closest('[data-close]')) b.close(); // a tap outside the image closes it
    const step = t.closest<HTMLElement>('[data-step]')?.dataset.step;
    if (step) go(Number(step));
  });
  b.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
  });
  // Touch: a horizontal swipe changes the image.
  let x0: number | null = null;
  b.addEventListener('pointerdown', e => { x0 = e.pointerType === 'mouse' ? null : e.clientX; });
  b.addEventListener('pointerup', e => {
    if (x0 !== null && Math.abs(e.clientX - x0) > 50) go(e.clientX < x0 ? 1 : -1);
    x0 = null;
  });
  b.addEventListener('close', () => { b.querySelector('img')!.removeAttribute('src'); shown = []; });
  return b;
}

function go(step: number) {
  if (!shown.length) return;
  at = (at + step + shown.length) % shown.length;
  const t = shown[at], b = lightbox();
  b.querySelector('img')!.src = t.dataset.lightbox!;
  b.querySelector('img')!.alt = t.dataset.name!;
  b.querySelector('.lb-name')!.textContent = t.dataset.name!;
  b.querySelector('.lb-n')!.textContent = `${t.dataset.size} · ${at + 1} of ${shown.length}`;
  b.querySelectorAll<HTMLElement>('[data-step]').forEach(s => { s.hidden = shown.length < 2; });
}

/** The buttons inside previews: open the lightbox, load a big image, show a frame, show the whole text. One listener for `root`. */
export function connectPreviews(root: HTMLElement) {
  root.addEventListener('click', async e => {
    const t = e.target as HTMLElement;
    const thumb = t.closest<HTMLElement>('[data-lightbox]');
    if (thumb) {
      shown = [...root.querySelectorAll<HTMLElement>('[data-lightbox]')];
      at = shown.indexOf(thumb);
      go(0);
      lightbox().showModal();
      return;
    }
    const big = t.closest<HTMLElement>('[data-load-image]');
    if (big) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      Object.assign(b.dataset, { lightbox: big.dataset.loadImage, name: big.dataset.name, size: big.dataset.size });
      b.innerHTML = `<img src="${esc(big.dataset.loadImage!)}" alt="" decoding="async"><span class="vh">Open the image ${esc(big.dataset.name!)}</span>`;
      big.replaceWith(b);
      b.focus();
      return;
    }
    const frame = t.closest<HTMLButtonElement>('[data-frame]');
    if (frame) {
      const open = frame.getAttribute('aria-expanded') === 'true';
      const li = frame.closest('li')!;
      li.querySelector('iframe')?.remove();
      frame.setAttribute('aria-expanded', String(!open));
      frame.lastChild!.textContent = open ? (frame.dataset.kind === 'pdf' ? 'Preview PDF' : 'Run preview') : 'Hide preview';
      if (open) return;
      const f = document.createElement('iframe');
      f.className = `pv-frame pv-${frame.dataset.kind}`;
      f.title = `Preview of ${frame.dataset.name}`;
      // HTML (Q163): scripts, but no allow-same-origin: its own opaque origin, without the room's cookies or API.
      if (frame.dataset.kind === 'html') f.setAttribute('sandbox', 'allow-scripts');
      f.src = frame.dataset.frame!;
      frame.after(f);
      return;
    }
    const all = t.closest<HTMLButtonElement>('[data-all]');
    if (all) {
      const box = all.closest<HTMLElement>('.pv-head')!;
      all.setAttribute('aria-busy', 'true');
      try {
        const r = await fetch(box.dataset.text!);
        if (!r.ok) throw new Error(String(r.status));
        box.innerHTML = textHTML(await r.text(), box.dataset.kind!, box.dataset.name ?? '');
        void drawDiagrams(box);
        box.classList.add('whole');
        box.focus();
      } catch { all.removeAttribute('aria-busy'); all.textContent = 'Could not load it. Try again'; }
    }
  });
}

// ---------------------------------------------------------------- the latest attachment, for the scene

export type LatestAttachment = { attachment: Attachment; url: string; kind: PreviewKind | null };
let latest: LatestAttachment | null = null;
/** The newest attachment in the room, its preview URL ('' for watchers) and its kind (null: no preview). */
export const latestAttachment = () => latest;

/** Called with each new attachment: fires `room:attachment` on `document` with the same `LatestAttachment` as detail. */
export function announceAttachment(a: Attachment | undefined, url: string) {
  if (!a || latest?.attachment.id === a.id) return;
  latest = { attachment: a, url, kind: url ? previewKind(a.name, a.type) : null };
  document.dispatchEvent(new CustomEvent('room:attachment', { detail: latest }));
}
