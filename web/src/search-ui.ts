// Search in the conversation: a field over the transcript that highlights every match (CSS Custom Highlight API, so the
// messages are not touched), with next and previous, and jumps to the message. Text, file names and system lines.
// Ctrl+F (⌘F) opens it while the focus is in the conversation column; a second Ctrl+F in the field is the browser's own.
import { fold } from './data';
import { $ } from './ui';

/** Where a match can be: message bodies (polls included), file names, system lines and dice rolls. */
const SEARCHED = '.msg .mb, .msg .fn b, .sys > span, .roll';

/** `text` lower case and without accents, with where each of its characters came from in `text` (one more at the end). */
function folded(text: string) {
  let out = '';
  const from: number[] = [];
  let i = 0;
  for (const ch of text) {
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) from.push(i);
    out += f;
    i += ch.length;
  }
  from.push(i);
  return { out, from };
}

export function mountSearch(tx: HTMLElement, showConversation: () => void, signal: AbortSignal) {
  const bar = $('#search-bar'), input = $<HTMLInputElement>('#search'), count = $('#search-n'), opener = $<HTMLButtonElement>('#search-open');
  const highlights = 'highlights' in CSS ? CSS.highlights : null;
  let ranges: Range[] = [], at = -1, timer = 0, later = 0;

  function find() {
    const q = fold(input.value.trim());
    ranges = [];
    if (q) {
      for (const root of tx.querySelectorAll(SEARCHED)) {
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
          if (node.parentElement?.closest('.vh, .chip, .you, .poll-n')) continue;
          const { out, from } = folded(node.data);
          for (let j = out.indexOf(q); j >= 0; j = out.indexOf(q, j + q.length)) {
            const r = new Range();
            r.setStart(node, from[j]);
            r.setEnd(node, from[j + q.length]);
            ranges.push(r);
          }
        }
      }
    }
    highlights?.set('search', new Highlight(...ranges));
  }

  /** Paints the count and the current match; `jump` scrolls its message into view. */
  function show(jump: boolean) {
    const q = input.value.trim();
    count.textContent = !q ? '' : ranges.length ? `${at + 1} of ${ranges.length.toLocaleString('en-US')}` : 'No matches';
    $<HTMLButtonElement>('#search-prev').disabled = $<HTMLButtonElement>('#search-next').disabled = ranges.length < 2;
    const r = ranges[at];
    highlights?.set('search-current', r ? new Highlight(r) : new Highlight());
    if (!r || !jump) return;
    const el = r.startContainer.parentElement?.closest<HTMLElement>('.msg, .sys, .roll');
    // A long code block is folded: open it so the match shows.
    el?.querySelector('.code-fold[data-folded]')?.contains(r.startContainer) && el.querySelector<HTMLButtonElement>('[data-show-all]')?.click();
    const box = r.getBoundingClientRect(), view = tx.getBoundingClientRect();
    if (box.top < view.top + 8 || box.bottom > view.bottom - 8) tx.scrollTop += box.top - view.top - tx.clientHeight / 2;
    if (!highlights && el) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); }
  }

  /** Keeps the place after the transcript changes (a new message, a repainted poll): the same match or the next one. */
  function again() {
    const before = ranges[at];
    find();
    at = before ? ranges.findIndex(r => r.compareBoundaryPoints(Range.START_TO_START, before) >= 0) : ranges.length - 1;
    if (at < 0) at = ranges.length - 1;
    show(false);
  }

  function step(d: 1 | -1) {
    if (!ranges.length) return;
    at = (at + d + ranges.length) % ranges.length;
    show(true);
  }

  function open() {
    showConversation();
    bar.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    input.focus();
    input.select();
    if (input.value.trim()) again();
  }

  function close() {
    bar.hidden = true;
    opener.setAttribute('aria-expanded', 'false');
    clearTimeout(timer); timer = 0;
    highlights?.delete('search');
    highlights?.delete('search-current');
    ranges = []; at = -1;
    opener.focus();
  }

  opener.addEventListener('click', () => (bar.hidden ? open() : close()), { signal });
  $('#search-close').addEventListener('click', close, { signal });
  $('#search-next').addEventListener('click', () => step(1), { signal });
  $('#search-prev').addEventListener('click', () => step(-1), { signal });
  /** A new search goes to the newest match: the conversation reads from the bottom, and Enter goes back from there. */
  function search() { timer = 0; find(); at = ranges.length - 1; show(true); }
  input.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(search, 120); }, { signal });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (timer) { clearTimeout(timer); search(); } else step(e.shiftKey ? 1 : -1); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  }, { signal });
  // Ctrl+F only inside the conversation column, and not again from the field: there, the browser's search is one more press away.
  const column = tx.closest('aside') ?? tx;
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return;
    const focus = document.activeElement;
    if (focus === input || !focus || !column.contains(focus) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    open();
  }, { signal });
  new MutationObserver(() => {
    if (bar.hidden || !input.value.trim()) return;
    clearTimeout(later);
    later = window.setTimeout(again, 150);
  }).observe(tx, { childList: true, subtree: true });
}
