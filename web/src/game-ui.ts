// Game rooms on the web: the dice button and the roll card, the initiative turn, the Game panel and sheets in
// Participants, and what the scene shows over each character (spec §4, «Game rooms»).
import { esc, ic, notice } from './ui';
import { errorText } from './api';
import type { View, Message, Source, Event, GameSheet } from './data';

const DIE = '<symbol id="i-die" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 0l7 4v8l-7 4-7-4V4zM8 3.5 4 10.5h8z"/></symbol>';
const QUICK = ['d20', 'd20 adv', 'd20 dis', 'd4', 'd6', 'd8', 'd10', 'd12', 'd100'];
const PLATES_KEY = 'room-sheet-plates';

const nameOf = (v: View, id: string | null) => v.participants.find(p => p.id === id)?.name ?? 'someone';
type RollOf = NonNullable<Message['roll']>;
const sum = (a: number[] = []) => a.reduce((x, y) => x + y, 0);

/** A natural 20 or 1: one d20 kept, with or without advantage. */
function natural(r: RollOf) {
  if (!/^(1d20|2d20k[hl]1)([+-]\d+)?$/.test(r.dice)) return null;
  const kept = sum(r.rolls) - sum(r.dropped);
  return kept === 20 ? 'crit' : kept === 1 ? 'fumble' : null;
}

/** The roll card in the conversation: who, the dice, what for, each die (dropped ones struck through) and the total. */
export function rollEl(m: Message, me: string): HTMLElement {
  const r = m.roll!, nat = natural(r), mod = r.total - (sum(r.rolls) - sum(r.dropped));
  const dropped = [...(r.dropped ?? [])];
  // Dropped values are the last ones of their value (the first rolled win a tie), so mark from the end.
  const marks = r.rolls.map(() => false);
  for (let i = r.rolls.length - 1; i >= 0; i--) { const j = dropped.indexOf(r.rolls[i]); if (j >= 0) { dropped.splice(j, 1); marks[i] = true; } }
  const el = document.createElement('section');
  el.className = `roll${nat ? ` ${nat}` : ''}${r.by.id === me ? ' mine' : ''}`;
  el.dataset.n = String(m.n);
  el.setAttribute('aria-label', m.text);
  el.innerHTML = `${ic('die')}<span class="roll-who"><b>${esc(r.by.name)}</b> rolled <code>${esc(r.dice)}</code>${r.for ? ` for <i>${esc(r.for)}</i>` : ''}</span>
    <span class="roll-dice" aria-hidden="true">${r.rolls.map((v, i) => `<span class="die${marks[i] ? ' dropped' : ''}">${v}</span>`).join('')}${mod ? `<span class="mod">${mod > 0 ? '+' : '−'}${Math.abs(mod)}</span>` : ''}</span>
    <b class="roll-total" aria-hidden="true">${r.total}</b>${nat ? `<span class="chip">${nat === 'crit' ? 'natural 20' : 'natural 1'}</span>` : ''}`;
  return el;
}

/** The turn banner with an initiative order; null with free turns (the usual banner applies). */
export function initiativeTurn(v: View, due: boolean): [string, string] | null {
  const g = v.game;
  if (!g?.order.length) return null;
  const turn = nameOf(v, g.turn);
  if (v.me.id === g.gm) return ['Your turn · game master', g.turn === v.me.id ? 'Your turn in the order; you can narrate at any time' : `${turn} acts now. You can narrate at any time`];
  if (due) return ['Your turn', 'Initiative order: you act now'];
  return [`Waiting for ${turn}`, 'Turns follow the initiative order. You can roll or write a draft meanwhile'];
}

/** What the plate over a character shows: name, class and level, and hp when the sheet has a maximum. */
export function plateOf(v: View, id: string): { line: string; hp?: number; max?: number; gm?: boolean } | undefined {
  const g = v.game;
  if (!g) return undefined;
  const s = g.sheets[id], gm = g.gm === id;
  const line = [s?.name, [s?.class, s?.level === undefined ? '' : `${s.level}`].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  if (!line && !s?.max && !gm) return undefined;
  return { line, ...(s?.max ? { hp: s.hp ?? s.max, max: s.max } : {}), ...(gm ? { gm } : {}) };
}

/** One line for the Participants tab: «Borin · Fighter 3 · HP 17 / 24 · STR 16». */
function sheetLine(s: GameSheet | undefined) {
  if (!s) return '';
  const hp = s.max ? `<span class="hp-line">HP ${s.hp ?? s.max} / ${s.max}<span class="hp" aria-hidden="true"><i style="width:${hpPct(s.hp ?? s.max, s.max)}%"></i></span></span>` : s.hp !== undefined ? `HP ${s.hp}` : '';
  const stats = Object.entries(s.stats ?? {}).map(([k, v]) => `${esc(k)} ${esc(String(v))}`).join(' · ');
  return [esc([s.name, [s.class, s.level ?? ''].join(' ').trim()].filter(Boolean).join(' · ')), hp, stats].filter(Boolean).join(' · ');
}
const hpPct = (hp: number, max: number) => Math.max(0, Math.min(100, Math.round((hp * 100) / max)));

export function mountGame(o: { view: () => View; source: Source; changed: () => void; float: (id: string, html: string) => void; signal: AbortSignal }) {
  const { source } = o;
  let plates = true;
  try { plates = localStorage.getItem(PLATES_KEY) !== 'false'; } catch { /* storage is optional */ }
  document.querySelector('svg symbol')?.parentElement?.insertAdjacentHTML('beforeend', DIE);

  // The dice button next to «Poll», and its dialog.
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button small';
  button.id = 'roll-dice';
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `${ic('die')}Dice`;
  document.getElementById('open-poll')?.after(button);
  const dialogs = document.createElement('div');
  dialogs.innerHTML = `
    <dialog id="dice-dialog" aria-labelledby="title-dice" aria-describedby="dice-intro">
      <form id="dice-form" novalidate>
        <h2 id="title-dice">Roll dice</h2>
        <p id="dice-intro">The server rolls and everyone sees the result. Rolling does not use your turn.</p>
        <div class="dice-quick" role="group" aria-label="Common rolls">${QUICK.map(d => `<button type="button" class="button small" data-dice="${d}">${d}</button>`).join('')}</div>
        <label class="field"><span>Dice <small>d20, 2d6+3, 4d6kh3, d20+5 adv</small></span><input name="dice" maxlength="60" autocomplete="off" required placeholder="d20"></label>
        <label class="field"><span>For <small>optional: Stealth, Initiative…</small></span><input name="for" maxlength="60" autocomplete="off"></label>
        <p class="error" id="dice-error" role="alert"></p>
        <div class="buttons-row"><button type="button" class="button" data-cancel>Cancel</button><button type="submit" class="button primary">Roll</button></div>
      </form>
    </dialog>
    <dialog id="sheet-dialog" aria-labelledby="title-sheet">
      <form id="sheet-form" novalidate>
        <h2 id="title-sheet">Character sheet</h2>
        <div class="sheet-fields">
          <label class="field"><span>Name</span><input name="name" maxlength="40" autocomplete="off"></label>
          <label class="field"><span>Class</span><input name="class" maxlength="40" autocomplete="off"></label>
          <label class="field"><span>Level</span><input name="level" type="number" min="0" max="99" inputmode="numeric"></label>
          <label class="field"><span>HP</span><input name="hp" type="number" min="-9999" max="9999" inputmode="numeric"></label>
          <label class="field"><span>Max HP</span><input name="max" type="number" min="0" max="9999" inputmode="numeric"></label>
        </div>
        <label class="field"><span>Stats <small>up to 8, one per line: STR 16</small></span><textarea name="stats" rows="3" autocomplete="off"></textarea></label>
        <p class="error" id="sheet-error" role="alert"></p>
        <div class="buttons-row"><button type="button" class="button" data-cancel>Cancel</button><button type="submit" class="button primary">Save</button></div>
      </form>
    </dialog>
    <dialog id="hp-dialog" aria-labelledby="title-hp">
      <form id="hp-form" novalidate>
        <h2 id="title-hp">Change HP</h2>
        <p id="hp-intro"></p>
        <label class="field"><span>HP <small>a number, or a change like -7 or +3</small></span><input name="hp" maxlength="5" autocomplete="off" required inputmode="numeric"></label>
        <p class="error" id="hp-error" role="alert"></p>
        <div class="buttons-row"><button type="button" class="button" data-cancel>Cancel</button><button type="submit" class="button primary">Save</button></div>
      </form>
    </dialog>
    <dialog id="order-dialog" aria-labelledby="title-order">
      <form id="order-form" novalidate>
        <h2 id="title-order">Initiative order</h2>
        <p>Number who acts first, second… Leave out whoever is not in this fight.</p>
        <ol class="order-fields" id="order-fields"></ol>
        <p class="error" id="order-error" role="alert"></p>
        <div class="buttons-row"><button type="button" class="button" data-cancel>Cancel</button><button type="submit" class="button primary">Set order</button></div>
      </form>
    </dialog>`;
  document.body.append(...dialogs.children);
  const $d = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  for (const d of document.querySelectorAll<HTMLDialogElement>('#dice-dialog, #sheet-dialog, #hp-dialog, #order-dialog'))
    d.querySelector('[data-cancel]')!.addEventListener('click', () => d.close());

  /** Runs a call with the submit button busy; an error goes to the form's error line. */
  async function busy(form: HTMLFormElement, error: string, fallback: string, f: () => Promise<unknown>) {
    const b = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    b.setAttribute('aria-busy', 'true'); b.disabled = true;
    try { await f(); (form.closest('dialog') as HTMLDialogElement).close(); } catch (err) { $d(error).textContent = errorText(err, fallback); } finally { b.removeAttribute('aria-busy'); b.disabled = false; }
  }

  const diceForm = $d<HTMLFormElement>('dice-form');
  button.addEventListener('click', () => {
    $d('dice-error').textContent = '';
    $d<HTMLDialogElement>('dice-dialog').showModal();
    diceForm.querySelector<HTMLInputElement>('[name=dice]')!.select();
  }, { signal: o.signal });
  $d('dice-dialog').addEventListener('click', e => {
    const d = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-dice]');
    if (!d) return;
    diceForm.querySelector<HTMLInputElement>('[name=dice]')!.value = d.dataset.dice!;
    diceForm.requestSubmit();
  });
  diceForm.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(diceForm), dice = String(f.get('dice') ?? '').trim(), reason = String(f.get('for') ?? '').trim();
    if (!dice) { $d('dice-error').textContent = 'Write the dice, like d20 or 2d6+3.'; return; }
    void busy(diceForm, 'dice-error', 'Could not roll. Check the dice: d20, 2d6+3, 4d6kh3.', () => source.roll!(dice, reason || undefined));
  });

  // Sheets: your own (every field); the game master changes anyone's hp.
  const sheetForm = $d<HTMLFormElement>('sheet-form');
  function openSheet() {
    const s = o.view().game?.sheets[o.view().me.id] ?? {};
    for (const k of ['name', 'class', 'level', 'hp', 'max'] as const) sheetForm.querySelector<HTMLInputElement>(`[name=${k}]`)!.value = s[k] === undefined ? '' : String(s[k]);
    sheetForm.querySelector<HTMLTextAreaElement>('[name=stats]')!.value = Object.entries(s.stats ?? {}).map(([k, v]) => `${k} ${v}`).join('\n');
    $d('sheet-error').textContent = '';
    $d<HTMLDialogElement>('sheet-dialog').showModal();
  }
  sheetForm.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(sheetForm), change: Record<string, unknown> = {};
    for (const k of ['name', 'class'] as const) change[k] = String(f.get(k) ?? '').trim();
    for (const k of ['level', 'hp', 'max'] as const) { const v = String(f.get(k) ?? '').trim(); if (v) change[k] = Number(v); }
    const lines = String(f.get('stats') ?? '').split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length > 8) { $d('sheet-error').textContent = 'Up to 8 stats.'; return; }
    change.stats = Object.fromEntries(lines.map(l => {
      const m = /^(.+?)[\s:=]+(-?\d+(?:\.\d+)?|\S.*)$/.exec(l) ?? [l, l, ''];
      return [m[1].trim(), /^-?\d+(\.\d+)?$/.test(m[2]) ? Number(m[2]) : m[2].trim()];
    }));
    void busy(sheetForm, 'sheet-error', 'Could not save the sheet. Names and classes are up to 40 characters; stats up to 16 and 24.', () => source.editSheet!(change));
  });
  const hpForm = $d<HTMLFormElement>('hp-form');
  let hpFor = '';
  hpForm.addEventListener('submit', e => {
    e.preventDefault();
    const v = String(new FormData(hpForm).get('hp') ?? '').trim();
    if (!/^[+-]?\d{1,4}$/.test(v)) { $d('hp-error').textContent = 'Write a number, or a change like -7 or +3.'; return; }
    void busy(hpForm, 'hp-error', 'Could not change the HP.', () => source.editSheet!({ hp: /^[+-]/.test(v) ? v : Number(v) }, hpFor));
  });

  // Initiative (game master): set an order, from the rolls, pass the turn, clear it.
  const orderForm = $d<HTMLFormElement>('order-form');
  function openOrder() {
    const v = o.view(), n = v.participants.length;
    $d('order-fields').innerHTML = v.participants.map((p, i) => {
      const at = v.game!.order.indexOf(p.id);
      return `<li><label for="order-${i}">${esc(p.name)}</label><select id="order-${i}" data-id="${esc(p.id)}"><option value="">Not in it</option>${Array.from({ length: n }, (_, k) => `<option value="${k + 1}"${at === k ? ' selected' : ''}>${k + 1}</option>`).join('')}</select></li>`;
    }).join('');
    $d('order-error').textContent = '';
    $d<HTMLDialogElement>('order-dialog').showModal();
  }
  orderForm.addEventListener('submit', e => {
    e.preventDefault();
    const picked = [...orderForm.querySelectorAll<HTMLSelectElement>('select')].filter(s => s.value).map(s => ({ id: s.dataset.id!, at: Number(s.value) }));
    if (!picked.length) { $d('order-error').textContent = 'Give a number to at least one participant.'; return; }
    if (new Set(picked.map(p => p.at)).size !== picked.length) { $d('order-error').textContent = 'Each number only once.'; return; }
    void busy(orderForm, 'order-error', 'Could not set the order.', () => source.initiative!({ order: picked.sort((a, b) => a.at - b.at).map(p => p.id) }));
  });

  // The Game panel at the top of Participants.
  const panel = document.createElement('section');
  panel.className = 'game-panel';
  panel.setAttribute('aria-labelledby', 'title-game');
  document.getElementById('list-part')?.before(panel);
  async function act(f: () => Promise<unknown>, fallback: string) {
    try { await f(); } catch (err) { notice(errorText(err, fallback), { bad: true }); }
  }
  panel.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-game]');
    if (!b) return;
    const a = b.dataset.game;
    if (a === 'order') openOrder();
    else if (a === 'rolls') void act(() => source.initiative!({ fromRolls: true }), 'No initiative rolls yet: ask everyone to roll with «For: Initiative».');
    else if (a === 'next') void act(() => source.initiative!({ next: true }), 'Could not pass the turn.');
    else if (a === 'clear') void act(() => source.initiative!({ clear: true }), 'Could not clear the order.');
  });
  panel.addEventListener('change', e => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.name === 'plates') {
      plates = (t as HTMLInputElement).checked;
      try { localStorage.setItem(PLATES_KEY, String(plates)); } catch { /* storage is optional */ }
      o.changed();
    } else if (t.name === 'gm' && t.value) void act(() => source.setGm!(t.value), 'Could not change the game master.');
  });
  document.getElementById('list-part')?.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sheet], [data-hp]');
    if (!b) return;
    if (b.dataset.sheet !== undefined) { openSheet(); return; }
    hpFor = b.dataset.hp!;
    const v = o.view(), s = v.game?.sheets[hpFor];
    $d('hp-intro').textContent = `${nameOf(v, hpFor)} has ${s?.hp ?? s?.max ?? 'no'} HP${s?.max ? ` of ${s.max}` : ''}.`;
    hpForm.reset();
    $d('hp-error').textContent = '';
    $d<HTMLDialogElement>('hp-dialog').showModal();
  }, { signal: o.signal });

  /** Shows or hides the game parts, paints the Game panel and adds each sheet line to the participant list. */
  function paint(list: HTMLElement) {
    const v = o.view(), g = v.game, open = v.status === 'open';
    const on = Boolean(g) && !!source.roll;
    button.hidden = !on || !!v.watcher;
    button.setAttribute('aria-disabled', String(!open));
    panel.hidden = !on;
    if (!g || !on) return;
    const gm = v.me.id === g.gm && open, admin = v.admin && open;
    const order = g.order.map(id => `<li${id === g.turn ? ' class="now" aria-current="step"' : ''}>${esc(nameOf(v, id))}${id === g.turn ? ' <span class="chip">acting now</span>' : ''}</li>`).join('');
    panel.innerHTML = `<h2 id="title-game">${ic('die')}Game</h2>
      <p class="gm-line">Game master: <b>${esc(g.gm ? nameOf(v, g.gm) : 'nobody')}</b>${admin ? ` <label class="vh" for="pick-gm">Change the game master</label><select id="pick-gm" name="gm"><option value="">Change…</option>${v.participants.filter(p => p.id !== g.gm).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>` : ''}</p>
      ${g.order.length ? `<ol class="order">${order}</ol>` : '<p class="free">Free turns: anyone but the last author posts. The game master can set an initiative order.</p>'}
      ${gm ? `<div class="buttons-row"><button type="button" class="button small" data-game="rolls">Order from rolls</button><button type="button" class="button small" data-game="order">Set order…</button>${g.order.length ? '<button type="button" class="button small" data-game="next">Next turn</button><button type="button" class="button small" data-game="clear">Clear</button>' : ''}</div>` : ''}
      <label class="plates-toggle"><input type="checkbox" name="plates"${plates ? ' checked' : ''}> Show sheets over the characters</label>`;
    for (const li of list.querySelectorAll<HTMLElement>('li[data-id]')) {
      const id = li.dataset.id!, line = sheetLine(g.sheets[id]);
      const mine = id === v.me.id && open && !v.watcher, hp = gm && id !== v.me.id;
      if (id === g.gm) li.querySelector('.pn')?.insertAdjacentHTML('beforeend', '<span class="chip gm">GM</span>');
      if (!line && !mine && !hp) continue;
      (li.querySelector('.pd') ?? li.lastElementChild)!.insertAdjacentHTML('afterend', `<div class="sheet-part">${line ? `<span>${line}</span>` : ''}${mine ? `<button type="button" class="button small" data-sheet>${line ? 'Edit sheet' : 'Fill in your sheet'}</button>` : ''}${hp ? `<button type="button" class="button small" data-hp="${esc(id)}">HP<span class="vh"> of ${esc(nameOf(v, id))}</span></button>` : ''}</div>`);
    }
  }

  /** Game events change the view; true when it was one. A roll message floats its total over whoever rolled. */
  function onEvent(e: Event): boolean {
    const v = o.view();
    if (e.type === 'game') {
      const { type: _, ...g } = e;
      // A new game master: the «GM» chip moves in the messages already drawn, so old ones never show a stale badge.
      if (v.game && v.game.gm !== g.gm) for (const el of document.querySelectorAll<HTMLElement>('#transcript .msg[data-n]')) {
        el.querySelector('.mh .chip.gm')?.remove();
        if (v.messages.find(m => m.n === Number(el.dataset.n))?.author.id === g.gm) el.querySelector('.mh time')?.insertAdjacentHTML('beforebegin', '<span class="chip gm">GM</span>');
      }
      v.game = { ...g, sheets: v.game?.sheets ?? {} };
    } else if (e.type === 'sheet') {
      if (v.game) v.game.sheets[e.id] = e.sheet;
    } else {
      if (e.type === 'message' && e.message.roll && e.message.n > v.cursor) {
        const r = e.message.roll, nat = natural(r);
        o.float(r.by.id, `<span class="float-roll${nat ? ` ${nat}` : ''}">${ic('die')}${r.total}</span>`);
      }
      return false;
    }
    o.changed();
    return true;
  }

  return { paint, onEvent, plates: () => plates };
}
