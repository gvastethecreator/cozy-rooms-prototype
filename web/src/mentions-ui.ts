// @mentions on the page: highlighted in each message, and suggested in the composer after typing @.
import { mentions } from '../../src/mentions';
import type { Participant } from './data';

/**
 * Wraps each @mention inside the rendered message body in `<mark class="mention">` (`.me` when it names you), text node by
 * text node, so the markdown stays as it is and nothing is parsed as HTML. Returns true when it names you.
 */
export function highlightMentions(body: Element, people: Pick<Participant, 'id' | 'name'>[], me: string) {
  let named = false;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement?.closest('code, pre, a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const nodes: Text[] = [];
  while (walker.nextNode()) if ((walker.currentNode as Text).data.includes('@')) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const found = mentions(node.data, people);
    for (const m of found.reverse()) {
      const tail = node.splitText(m.start);
      tail.splitText(m.end - m.start);
      const mark = document.createElement('mark');
      mark.className = m.ids.includes(me) ? 'mention me' : 'mention';
      named ||= m.ids.includes(me);
      tail.replaceWith(mark);
      mark.append(tail);
    }
  }
  return named;
}

/**
 * Suggestions after @ in the composer: the names that start with what follows the @ (spaces allowed), you left out.
 * ↑ ↓ pick, Enter or Tab insert «@Name », Esc closes. A listbox with `aria-activedescendant`, so the focus stays in the text.
 */
export function mentionSuggest(text: HTMLTextAreaElement, people: () => Pick<Participant, 'id' | 'name'>[], signal: AbortSignal) {
  const list = document.createElement('ul');
  list.id = 'mention-list';
  list.className = 'mention-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Mention a participant');
  list.hidden = true;
  text.before(list);
  text.setAttribute('aria-autocomplete', 'list');
  text.setAttribute('aria-controls', list.id);
  text.setAttribute('aria-expanded', 'false');
  let options: Pick<Participant, 'id' | 'name'>[] = [], active = 0, at = -1;

  /** The @ that the caret is completing, or -1: an @ at the start or after a space or punctuation, with no line break since. */
  function query() {
    const before = text.value.slice(0, text.selectionStart);
    const i = before.lastIndexOf('@');
    if (i < 0 || text.selectionStart !== text.selectionEnd || /\n/.test(before.slice(i)) || before.length - i > 61) return -1;
    return i === 0 || !/[\p{L}\p{N}_]/u.test(before[i - 1]) ? i : -1;
  }
  function close() {
    list.hidden = true;
    options = [];
    text.setAttribute('aria-expanded', 'false');
    text.removeAttribute('aria-activedescendant');
  }
  function paint() {
    list.replaceChildren(...options.map((p, i) => {
      const li = document.createElement('li');
      li.id = `mention-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.textContent = p.name; // names are room content: text only
      li.addEventListener('mousedown', e => { e.preventDefault(); pick(i); });
      return li;
    }));
    text.setAttribute('aria-activedescendant', `mention-${active}`);
  }
  function update() {
    at = query();
    const q = at < 0 ? null : text.value.slice(at + 1, text.selectionStart).toLowerCase();
    options = q === null ? [] : people().filter(p => p.name.toLowerCase().startsWith(q) && p.name.toLowerCase() !== q).slice(0, 8);
    if (!options.length) return close();
    active = Math.min(active, options.length - 1);
    list.hidden = false;
    text.setAttribute('aria-expanded', 'true');
    paint();
  }
  function pick(i: number) {
    const p = options[i];
    if (!p || at < 0) return;
    const insert = `@${p.name} `;
    text.setRangeText(insert, at, text.selectionStart, 'end');
    close();
    text.focus();
  }
  text.addEventListener('input', () => { active = 0; update(); }, { signal });
  text.addEventListener('click', update, { signal });
  text.addEventListener('blur', close, { signal });
  text.addEventListener('keydown', e => {
    if (list.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
      paint();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // the composer stays; only the list closes
      close();
    }
  }, { signal });
}
