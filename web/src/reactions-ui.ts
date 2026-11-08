// Reactions under each message: one pill per emoji with its count (yours marked), and «React» to put one.
// A fixed set (REACTIONS in src/shared.ts), so nobody can put text there. They never use a turn.
import { REACTIONS, type Reaction, type Reactions, type Source, type View } from './data';
import { errorText } from './api';
import { esc, ic, notice } from './ui';

/** Who put it, for the pill's title: «Ana, Bo and you». Removed participants are left out of the names, not the count. */
function names(ids: string[], view: View) {
  const list = ids.map(id => (id === view.me.id ? 'you' : view.participants.find(p => p.id === id)?.name)).filter((x): x is string => !!x);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '';
}

/** Watchers and an ended room see the pills but cannot react. */
const canReact = (view: View) => !view.watcher && view.status === 'open';

/** The pills and the picker inside a message's `.reacts` slot (created at the end of `el` when missing). */
export function paintReactions(el: HTMLElement, n: number, r: Reactions | undefined, view: View) {
  let slot = el.querySelector<HTMLElement>(':scope > .reacts');
  if (!slot) { slot = document.createElement('div'); slot.className = 'reacts'; slot.dataset.n = String(n); el.append(slot); }
  const can = canReact(view);
  const pills = REACTIONS.flatMap(e => {
    const ids = r?.[e] ?? [];
    if (!ids.length) return [];
    const mine = ids.includes(view.me.id), who = names(ids, view);
    const label = `${e} ${ids.length}<span class="vh"> ${ids.length === 1 ? 'reaction' : 'reactions'}${who ? ` from ${esc(who)}` : ''}</span>`;
    return [can
      ? `<button type="button" class="react-pill${mine ? ' mine' : ''}" data-react="${e}" aria-pressed="${mine}" title="${esc(who)}${mine ? ' · tap to take yours away' : ''}">${label}</button>`
      : `<span class="react-pill${mine ? ' mine' : ''}" title="${esc(who)}">${label}</span>`];
  });
  const open = slot.querySelector('.react-pick:not([hidden])') !== null;
  const add = can ? `<button type="button" class="react-add" data-react-add aria-expanded="${open}" title="React">${ic('smile')}<span class="vh">React to this message</span></button>
    <span class="react-pick" role="group" aria-label="Pick a reaction"${open ? '' : ' hidden'}>${REACTIONS.map(e => `<button type="button" data-react="${e}" aria-pressed="${!!r?.[e]?.includes(view.me.id)}">${e}</button>`).join('')}</span>` : '';
  // Keyboard focus stays on the same pill (or «React») after the repaint.
  const focused = slot.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  const again = focused && (focused.closest('.react-pick') ? null : focused.dataset.react ?? (focused.hasAttribute('data-react-add') ? '+' : null));
  slot.classList.toggle('some', pills.length > 0);
  slot.innerHTML = pills.join('') + add;
  if (again) (slot.querySelector<HTMLElement>(again === '+' ? '[data-react-add]' : `:scope > [data-react="${again}"]`) ?? slot.querySelector<HTMLElement>('[data-react-add]'))?.focus({ preventScroll: true });
}

/** The clicks on pills, «React» and the picker (delegated on the transcript). Esc closes an open picker. */
export function connectReactions(tx: HTMLElement, view: () => View, source: Source) {
  const close = (slot: Element, focus = false) => {
    slot.querySelector('.react-pick')?.setAttribute('hidden', '');
    slot.querySelector('[data-react-add]')?.setAttribute('aria-expanded', 'false');
    if (focus) slot.querySelector<HTMLElement>('[data-react-add]')?.focus();
  };
  tx.addEventListener('click', async e => {
    const t = e.target as HTMLElement;
    const slot = t.closest<HTMLElement>('.reacts');
    tx.querySelectorAll('.reacts').forEach(s => { if (s !== slot) close(s); });
    if (!slot) return;
    if (t.closest('[data-react-add]')) {
      const pick = slot.querySelector<HTMLElement>('.react-pick')!;
      const opening = pick.hidden;
      pick.hidden = !opening;
      slot.querySelector('[data-react-add]')!.setAttribute('aria-expanded', String(opening));
      if (opening) pick.querySelector<HTMLElement>('button')?.focus();
      return;
    }
    const b = t.closest<HTMLButtonElement>('[data-react]');
    if (!b) return;
    const emoji = b.dataset.react as Reaction, n = Number(slot.dataset.n);
    const mine = !!view().reactions[n]?.[emoji]?.includes(view().me.id);
    if (b.closest('.react-pick')) close(slot, true);
    try { await source.react(n, emoji, !mine); } catch (err) { notice(errorText(err, 'Could not save the reaction.'), { bad: true }); }
  });
  tx.addEventListener('keydown', e => {
    const slot = (e.target as HTMLElement).closest('.reacts');
    if (e.key === 'Escape' && slot?.querySelector('.react-pick:not([hidden])')) { e.stopPropagation(); close(slot, true); }
  });
}
