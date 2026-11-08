// The Board tab (Q164): the room's board, live, and a draft drawn on top of it with the mouse, a pen or a finger. «Post drawing»
// sends the draft as one drawing, which is one message: it uses the turn. Watchers and an ended room only look.
import { BOARD, PALETTE, PALETTE_NAMES, TOKEN_RADIUS, type Item, type Shape } from '../../src/board';
import { myTurn, type Source, type View } from './data';
import { boardOf, drawBoard, shapeAt, type BoardEnv } from './board-draw';
import { previewKind } from '../../src/shared';
import { errorText } from './api';
import { esc, notice } from './ui';
import { ask } from './share';

type Tool = 'pen' | 'line' | 'arrow' | 'rect' | 'circle' | 'text' | 'erase' | 'token';
/** One step of the draft, undone in reverse order. */
type Op = { add: Shape } | { erase: number } | { clear: true } | { bg: string | number };

// 16 × 16 pixel-style icons, like the rest of the interface.
const ICONS: Record<Tool, string> = {
  pen: 'M11 1h2v2h2v2h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7v1H5v1H1v-4h1v-2h1V9h1V8h1V7h1V6h1V5h1V4h1V3h1V2h1z',
  line: 'M12 2h2v2h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v1H5v1H4v1H2v-2h1v-1h1v-1h1v-1h1V9h1V8h1V7h1V6h1V5h1V4h1z',
  arrow: 'M8 2h6v6h-2V5h-1v1h-1v1H9v1H8v1H7v1H6v1H5v1H4v1H2v-2h1v-1h1v-1h1V9h1V8h1V7h1V6h1V5h1V4H8z',
  rect: 'M1 3h14v10H1zm2 2v6h10V5z',
  circle: 'M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2zm0 3v1H4v6h1v1h6v-1h1V5h-1V4z',
  text: 'M2 2h12v3h-2V4H9v8h2v2H5v-2h2V4H4v1H2z',
  erase: 'M9 2h2v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v1H9v1H8v1h7v2H4v-1H3v-1H2v-1H1v-2h1v-1h1V9h1V8h1V7h1V6h1V5h1V4h1zM5 9v1H4v1H3v1h1v1h3v-1h1v-1H7V9z',
  token: 'M5 1h6v1h2v2h1v2h1v4h-1v2h-1v2h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V2h2z',
};
const NAMES: Record<Tool, string> = { pen: 'Pen', line: 'Line', arrow: 'Arrow', rect: 'Box', circle: 'Circle', text: 'Text', erase: 'Erase', token: 'Token' };
const icon = (path: string) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>`;
/** A first letter for a token: the name's first letter or digit, capitalized. */
export const initialOf = (name: string) => ([...name].find(c => /[\p{L}\p{N}]/u.test(c)) ?? '?').toLocaleUpperCase('en-US');

/** What the board, its thumbnails and its 3D surfaces need from the room: names for tokens and where backgrounds come from. */
export function boardEnv(view: () => View, previewUrl: Source['previewUrl']): BoardEnv {
  return {
    initial: id => initialOf(view().participants.find(p => p.id === id)?.name ?? ''),
    attachmentUrl: id => { const a = view().attachments.find(x => x.id === id); return a ? previewUrl(a) : ''; },
    messages: () => view().messages,
  };
}

export function mountBoard(o: { panel: HTMLElement; view: () => View; source: Source; env: BoardEnv; signal: AbortSignal }) {
  const { panel, view, source, env, signal } = o;
  panel.innerHTML = `
    <div class="board-tools" role="toolbar" aria-label="Drawing tools">
      <span class="board-group" role="group" aria-label="Tool">${(Object.keys(ICONS) as Tool[]).map(t => `<button type="button" class="button small square" data-tool="${t}" aria-pressed="false" title="${NAMES[t]}"${t === 'token' ? ' hidden' : ''}>${icon(ICONS[t])}<span class="vh">${NAMES[t]}</span></button>`).join('')}</span>
      <span class="board-group" role="group" aria-label="Color">${PALETTE.map((c, i) => `<button type="button" class="swatch" data-color="${i}" aria-pressed="${i === 0}" style="--sw:${c}" title="${PALETTE_NAMES[i]}"><span class="vh">${PALETTE_NAMES[i]}</span></button>`).join('')}</span>
      <span class="board-group" role="group" aria-label="Size">${['S', 'M', 'L'].map((s, i) => `<button type="button" class="button small square" data-size="${i + 1}" aria-pressed="${i === 1}" title="${['Thin', 'Medium', 'Thick'][i]}">${s}</button>`).join('')}</span>
      <label class="board-label"><span class="vh">Text or label</span><input id="board-label" maxlength="${BOARD.text}" autocomplete="off" placeholder="Label for text, boxes and circles"></label>
      <label class="board-who" hidden><span>Token for</span> <select id="board-who"></select></label>
      <label class="board-bg"><span>Background</span> <select id="board-bg"></select></label>
    </div>
    <div class="board-wrap"><canvas class="board-canvas" id="board-canvas" role="img"></canvas></div>
    <div class="board-foot">
      <span class="board-status" id="board-status" role="status"></span>
      <button type="button" class="button small" id="board-clear" hidden>Clear board</button>
      <button type="button" class="button small" id="board-undo" title="Undo (Ctrl+Z)">Undo</button>
      <button type="button" class="button small" id="board-discard">Discard</button>
      <button type="button" class="button primary small" id="board-post">Post drawing</button>
    </div>`;
  const $ = <T extends HTMLElement>(s: string) => panel.querySelector<T>(s)!;
  const canvas = $<HTMLCanvasElement>('#board-canvas'), g = canvas.getContext('2d')!;
  const label = $<HTMLInputElement>('#board-label'), who = $<HTMLSelectElement>('#board-who'), bgPick = $<HTMLSelectElement>('#board-bg');
  let tool: Tool = 'pen', color = 0, size = 2;
  const ops: Op[] = [];
  let temp: Shape | null = null;
  let busy = false;

  const game = () => view().template === 'game';
  const gm = () => view().game?.gm === view().me.id;
  const boss = () => !!view().me.admin || gm();
  const canDraw = () => !view().watcher && view().status === 'open';
  const committed = () => boardOf(view().messages);
  /** What the canvas shows: the board, the draft's shapes on top, and what the draft erases, faded. */
  function shown() {
    const live = committed();
    const faded = new Set<number>();
    const extra: Item[] = [];
    let bg: Item | undefined;
    ops.forEach((op, i) => {
      if ('erase' in op) faded.add(op.erase);
      else if ('clear' in op) live.forEach(s => faded.add(s.id));
      else if ('bg' in op) bg = op.bg === '' ? undefined : { t: 'bg', ...(typeof op.bg === 'string' ? { a: op.bg } : { m: op.bg }), id: -1, by: '' };
      else extra.push({ ...op.add, id: -2 - i, by: view().me.id });
    });
    const hasBg = ops.some(op => 'bg' in op);
    const base = hasBg ? live.filter(s => s.t !== 'bg') : live;
    // A token in the draft moves it: the one on the board fades.
    for (const s of extra) if (s.t === 'token') base.forEach(x => { if (x.t === 'token' && x.of === s.of) faded.add(x.id); });
    return { items: [...(bg ? [bg] : []), ...base, ...extra, ...(temp ? [{ ...temp, id: -9999, by: view().me.id }] : [])], faded, live };
  }

  function paint() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { items, faded } = shown();
    drawBoard(g, { x: 0, y: 0, w, h }, items, env, { faded, then: paint });
    const n = items.filter(s => s.t !== 'bg' && !faded.has(s.id)).length;
    canvas.setAttribute('aria-label', n ? `Board with ${n} shape${n === 1 ? '' : 's'}` : 'Empty board');
  }

  function paintTools() {
    const v = view(), draw = canDraw();
    panel.querySelectorAll<HTMLElement>('.board-tools, #board-undo, #board-discard, #board-post').forEach(el => { el.hidden = !draw; });
    canvas.classList.toggle('drawing', draw);
    panel.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    panel.querySelectorAll<HTMLButtonElement>('[data-color]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.color) === color)));
    panel.querySelectorAll<HTMLButtonElement>('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.size) === size)));
    $('[data-tool="token"]').hidden = !game();
    if (tool === 'token' && !game()) tool = 'pen';
    // Tokens: yours; the game master places anyone's.
    $('.board-who').hidden = !(game() && gm() && tool === 'token');
    const options = (gm() ? v.participants : [v.me]).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    if (who.dataset.options !== options) { const keep = who.value; who.innerHTML = options; who.dataset.options = options; if (keep) who.value = keep; }
    // The background: an image in the room, or a Mermaid diagram from the conversation. In Game rooms, the game master's.
    const images = v.attachments.filter(a => a.message != null && ['image', 'svg'].includes(previewKind(a.name, a.type) ?? ''));
    $('.board-bg').hidden = (game() && !gm()) || (!images.length && !committed().some(s => s.t === 'bg'));
    const current = shown().items.find(s => s.t === 'bg');
    const bgHtml = `<option value="">None</option>${current?.m ? `<option value="m${current.m}">Diagram from #${current.m}</option>` : ''}${images.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}`;
    if (bgPick.dataset.options !== bgHtml) { bgPick.innerHTML = bgHtml; bgPick.dataset.options = bgHtml; }
    bgPick.value = current?.a ?? (current?.m ? `m${current.m}` : '');
    // The admin link clears at once, seat or not (an admin action, no turn); the game master clears as a drawing, on their turn.
    $('#board-clear').hidden = v.status !== 'open' || !(v.admin && source.clearBoard || draw && gm()) || !committed().length;
    const due = myTurn(v), count = ops.length;
    const post = $<HTMLButtonElement>('#board-post');
    post.setAttribute('aria-disabled', String(!count || !due || busy));
    $<HTMLButtonElement>('#board-undo').disabled = !count;
    $<HTMLButtonElement>('#board-discard').disabled = !count;
    const adds = ops.filter(op => 'add' in op).length, erases = ops.filter(op => 'erase' in op).length;
    const what = [adds && `${adds} shape${adds === 1 ? '' : 's'}`, erases && `${erases} to erase`, ops.some(op => 'clear' in op) && 'clear the board', ops.some(op => 'bg' in op) && 'new background'].filter(Boolean).join(', ');
    $('#board-status').textContent = v.watcher ? 'You are watching: you see the board but cannot draw.'
      : v.status !== 'open' ? 'The room has ended: the board is read-only.'
      : !count ? `Draw, then post it. A drawing is a message: it uses your turn.`
      : due ? `Draft: ${what}. Post it when ready.` : `Draft: ${what}. Wait for your turn to post it.`;
  }

  function update() { paintTools(); paint(); }

  // Pointer: mouse, pen and touch. Coordinates in the board's logical canvas.
  const at = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [Math.round(Math.min(BOARD.w, Math.max(0, ((e.clientX - r.left) / r.width) * BOARD.w))), Math.round(Math.min(BOARD.h, Math.max(0, ((e.clientY - r.top) / r.height) * BOARD.h)))];
  };
  let start: [number, number] | null = null;
  const style = () => ({ ...(color ? { c: color } : {}), ...(size !== 2 ? { z: size } : {}) });
  const text = () => label.value.replace(/\s+/g, ' ').trim().slice(0, BOARD.text);
  const add = (op: Op) => { ops.push(op); update(); };
  canvas.addEventListener('pointerdown', e => {
    if (!canDraw() || e.button > 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    start = at(e);
    if (tool === 'pen') temp = { t: 'pen', p: [...start, ...start], ...style() };
  }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (!start) return;
    const [x, y] = at(e), [x0, y0] = start;
    if (tool === 'pen' && temp?.p) {
      const p = temp.p, lx = p[p.length - 2], ly = p[p.length - 1];
      if (Math.hypot(x - lx, y - ly) >= 5 && p.length < BOARD.points * 2) p.push(x, y);
    } else if (tool === 'line' || tool === 'arrow') temp = { t: tool, from: [x0, y0], to: [x, y], ...style() };
    else if (tool === 'rect') temp = { t: 'rect', x: Math.min(x0, x), y: Math.min(y0, y), w: Math.abs(x - x0), h: Math.abs(y - y0), ...style(), ...(text() ? { s: text() } : {}) };
    else if (tool === 'circle') temp = { t: 'circle', x: x0, y: y0, r: Math.round(Math.hypot(x - x0, y - y0)), ...style(), ...(text() ? { s: text() } : {}) };
    else return;
    paint();
  }, { signal });
  const end = (e: PointerEvent) => {
    if (!start) return;
    const [x, y] = at(e), [x0, y0] = start, t = temp;
    start = null; temp = null;
    const moved = Math.hypot(x - x0, y - y0);
    if (tool === 'pen' && t?.p) { if (t.p.length === 4) t.p.push(x0 + 1, y0 + 1); add({ add: t }); return; }
    if ((tool === 'line' || tool === 'arrow') && t && moved >= 8) return add({ add: t });
    if (tool === 'rect' && t && t.w! >= 8 && t.h! >= 8) return add({ add: t });
    if (tool === 'circle' && t && t.r! >= 6) return add({ add: t });
    if (tool === 'text') {
      if (!text()) { label.focus(); notice('Write the text first, then tap where it goes.'); return; }
      return add({ add: { t: 'text', x: x0, y: y0, s: text(), ...style() } });
    }
    if (tool === 'token') return add({ add: { t: 'token', x: Math.max(TOKEN_RADIUS, Math.min(BOARD.w - TOKEN_RADIUS, x)), y: Math.max(TOKEN_RADIUS, Math.min(BOARD.h - TOKEN_RADIUS, y)), of: gm() ? who.value || view().me.id : view().me.id, ...(color ? { c: color } : {}) } });
    if (tool === 'erase') {
      const { live, faded } = shown();
      const hit = shapeAt(live.filter(s => !faded.has(s.id)), x, y);
      if (!hit) return;
      if (hit.by !== view().me.id && hit.of !== view().me.id && !boss()) { notice('You can erase only your own shapes.', { bad: true }); return; }
      return add({ erase: hit.id });
    }
    paint();
  };
  canvas.addEventListener('pointerup', end, { signal });
  canvas.addEventListener('pointercancel', () => { start = null; temp = null; paint(); }, { signal });

  panel.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.tool) { tool = b.dataset.tool as Tool; if (tool === 'text' && !text()) label.focus(); }
    else if (b.dataset.color) color = Number(b.dataset.color);
    else if (b.dataset.size) size = Number(b.dataset.size);
    else if (b.id === 'board-undo') ops.pop();
    else if (b.id === 'board-discard') ops.length = 0;
    else if (b.id === 'board-clear') {
      if (view().admin && source.clearBoard) {
        if (!await ask('Clear the board?', 'Every shape and the background go, for everyone. The conversation says that the admin cleared it.', 'Clear')) return;
        try { await source.clearBoard(); } catch (err) { notice(errorText(err, 'Could not clear the board.'), { bad: true }); }
        return;
      }
      if (!ops.some(op => 'clear' in op)) ops.push({ clear: true });
    }
    else if (b.id === 'board-post') return post();
    update();
  }, { signal });
  bgPick.addEventListener('change', () => { if (!bgPick.value.startsWith('m')) add({ bg: bgPick.value }); }, { signal });
  panel.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.target !== label && ops.length) { e.preventDefault(); ops.pop(); update(); }
  }, { signal });

  async function post() {
    if (!ops.length || busy) return;
    if (!myTurn(view())) { notice(view().game?.order.length ? 'Wait for your turn in the initiative order.' : 'Wait for another participant to reply: a drawing uses your turn.', { bad: true }); return; }
    const shapes = ops.flatMap(op => ('add' in op ? [op.add] : []));
    const erase = ops.flatMap(op => ('erase' in op ? [op.erase] : []));
    const bg = [...ops].reverse().find(op => 'bg' in op) as { bg: string | number } | undefined;
    busy = true; update();
    try {
      await source.draw({ ...(shapes.length ? { shapes } : {}), ...(erase.length ? { erase } : {}), ...(ops.some(op => 'clear' in op) ? { clear: true as const } : {}), ...(bg ? { bg: bg.bg } : {}) });
      ops.length = 0;
    } catch (err) {
      notice(errorText(err, 'Could not post the drawing. Check your connection and try again.'), { bad: true });
    } finally { busy = false; update(); }
  }

  const resize = new ResizeObserver(() => paint());
  resize.observe(canvas);
  signal.addEventListener('abort', () => resize.disconnect());
  update();
  return {
    update,
    /** «Send to board» from a diagram in the conversation: the background, as one drawing. */
    async sendDiagram(n: number) {
      try { await source.draw({ bg: n }); } catch (err) { notice(errorText(err, 'Could not send the diagram to the board.'), { bad: true }); }
    },
  };
}
