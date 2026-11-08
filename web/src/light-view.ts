// Light view: the room without the 3D scene. Who is here, what is being said and what the template tracks, in plain HTML.
// No three.js and no loop per frame: it repaints only when the room changes (Stage.update), and only the parts that changed.
import { lastPost, REACTIONS, type View, type Message } from './data';
import type { SceneStatus, Stage, Figure } from './scene';
import { hasSprite, liveCanvas, badge } from './characters';
import { avatar, esc, ic, plainText, providerOf, agentLabel, fileCard, colorDe, AUTO_IMAGE, type Context } from './ui';
import { plateOf, rollEl } from './game-ui';
import { mermaidOf, diagramImage } from './diagram';
import { boardOf, drawBoard } from './board-draw';
import { previewKind } from '../../src/shared';

type Seat = { li: HTMLLIElement; sheet: string; talking: boolean; key: string };

const hour = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const goto = (n: number, text: string) => `<a href="#" class="lv-link" data-goto="${n}">${text}</a>`;

/** Whose turn it is, when one person is meant: the initiative turn, or the other one in a room of two. */
function upNext(v: View): string | null {
  if (v.status !== 'open') return null;
  if (v.game?.order.length) return v.game.turn;
  const last = lastPost(v.messages)?.author.id;
  const others = v.participants.filter(p => p.id !== last);
  return v.participants.length > 1 && others.length === 1 ? others[0].id : null;
}

export class LightView implements Stage {
  private seats = new Map<string, Seat>();
  private strip: HTMLUListElement;
  private now: HTMLElement;
  private cards: HTMLElement;
  private nowKey = '';
  private cardHTML = new Map<string, string>();

  constructor(private root: HTMLElement, private o: { ctx: () => Context }) {
    root.innerHTML = `<ul class="lv-strip" aria-label="Participants"></ul>
      <section class="lv-now" aria-labelledby="lv-now-h"></section>
      <div class="lv-cards"></div>`;
    this.strip = root.querySelector('.lv-strip')!;
    this.now = root.querySelector('.lv-now')!;
    this.cards = root.querySelector('.lv-cards')!;
  }

  update(e: SceneStatus) {
    const ctx = this.o.ctx(), v = ctx.view;
    this.paintStrip(e.figures, v);
    this.paintNow(v, ctx);
    this.paintCards(v, ctx);
  }

  // ---------------------------------------------------------------- who is here

  private paintStrip(figures: Figure[], v: View) {
    const ids = figures.map(f => f.id).join();
    if (this.strip.dataset.ids !== ids) {
      this.strip.dataset.ids = ids;
      this.strip.replaceChildren();
      this.seats.clear();
      for (const f of figures) {
        const li = document.createElement('li');
        li.className = 'lv-p';
        li.innerHTML = '<span class="lv-face"></span><span class="lv-id"><b class="lv-name"></b><span class="lv-kind"></span><span class="lv-line"><span class="lv-state"></span><span class="lv-tags"></span></span></span><span class="lv-sheet"></span>';
        this.strip.append(li);
        this.seats.set(f.id, { li, sheet: '', talking: false, key: '' });
      }
    }
    const next = upNext(v);
    for (const f of figures) {
      const seat = this.seats.get(f.id)!, li = seat.li, p = v.participants.find(x => x.id === f.id);
      const talking = f.status === 'talk';
      // The face: still, except while this person talks (the canvas is released when they go quiet).
      if (seat.sheet !== f.sheet.id || (talking && !seat.talking)) {
        li.querySelector('.lv-face')!.replaceChildren(avatar(f.sheet, 'lv-av', talking ? () => this.o.ctx().talk(f.id) : undefined, true));
        seat.sheet = f.sheet.id;
      }
      seat.talking = talking;
      const act = f.typing; // «Writing…» from a person's client, «Thinking…» from an agent's
      const [state, icon, label] = talking ? ['talk', 'chat', 'Speaking']
        : act === 'writing' ? ['writing', 'pencil', 'Writing…']
        : act === 'thinking' ? ['thinking', 'clock', 'Thinking…']
        : next === f.id ? ['turn', 'send', f.me ? 'Your turn' : 'Up next']
        : f.mark === 'away' ? ['away', 'away', 'Away']
        : f.mark === 'listening' ? ['listening', 'listening', 'Listening']
        : f.mark === 'last' ? ['last', 'last', 'Spoke last']
        : ['', '', 'Online'];
      const tags = `${f.me ? '<span class="you">you</span>' : ''}${p?.admin ? '<span class="chip admin">admin</span>' : ''}${v.game?.gm === f.id ? '<span class="chip gm">GM</span>' : ''}`;
      // Game: the character sheet (name, class and level, hp).
      const g = v.template === 'game' ? plateOf(v, f.id) : undefined;
      const hp = g?.max ? `<span class="hp-line">HP ${g.hp} / ${g.max}<span class="hp" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, Math.round((g.hp! * 100) / g.max)))}%"></i></span></span>` : '';
      const sheet = g?.line || hp ? `${g?.line ? `<span>${esc(g.line)}</span>` : ''}${hp}` : '';
      const color = colorDe(v, f.id); // the same colour as their name in the conversation
      const key = [state, label, f.name, f.agent, tags, sheet, color, f.me].join('\u0000');
      if (key === seat.key) continue; // typing and presence events repaint often: touch only the seats that changed
      seat.key = key;
      li.dataset.state = state;
      li.toggleAttribute('data-me', f.me);
      li.style.setProperty('--c', color);
      li.querySelector('.lv-name')!.textContent = f.name;
      const kind = li.querySelector('.lv-kind')!;
      kind.textContent = f.agent ? agentLabel(f.agent) : 'Person';
      if (f.agent) kind.prepend(badge(f.agent));
      li.querySelector('.lv-state')!.innerHTML = `${icon ? ic(icon) : '<i class="point" aria-hidden="true"></i>'}${label}`;
      li.querySelector('.lv-tags')!.innerHTML = tags;
      li.querySelector('.lv-sheet')!.innerHTML = sheet;
    }
  }

  // ---------------------------------------------------------------- what is being said

  private paintNow(v: View, ctx: Context) {
    const m = lastPost(v.messages);
    const talking = !!m && ctx.talk(m.author.id, m.n);
    const reacted = m ? REACTIONS.flatMap(e => (v.reactions?.[m.n]?.[e]?.length ? [`<span class="lv-react">${e} ${v.reactions[m.n][e]!.length}</span>`] : [])).join('') : '';
    const key = m ? `${m.n}:${talking}:${ctx.sheet(m.author.id).id}:${reacted}` : `none:${v.status}`;
    if (key === this.nowKey) return;
    this.nowKey = key;
    if (!m) {
      this.now.innerHTML = `<h3 class="lv-h" id="lv-now-h">Last message</h3><p class="lv-empty">${v.status === 'ended' ? 'This conversation ended before anyone wrote.' : 'No messages yet. Anyone can write first.'}</p>`;
      return;
    }
    const p = v.participants.find(x => x.id === m.author.id), agent = providerOf(p);
    const quoted = m.replyTo ? v.messages.find(x => x.n === m.replyTo) : undefined;
    this.now.innerHTML = `<h3 class="lv-h" id="lv-now-h">${talking ? 'Speaking now' : 'Last message'}</h3>
      <div class="lv-say"><span class="lv-portrait"></span><div class="lv-said">
        <p class="lv-who"><b></b>${agent ? `<span class="type">${agentLabel(agent)}</span>` : ''}<time datetime="${new Date(m.createdAt).toISOString()}">${hour(m.createdAt)}</time>${quoted ? `<span class="lv-reply">↪ ${goto(quoted.n, `reply to ${esc(quoted.author.name)}`)}</span>` : ''}</p>
        <p class="lv-text"></p>
        <p class="lv-foot">${reacted}${goto(m.n, 'Go to message')}</p>
      </div></div>`;
    this.now.querySelector('.lv-who b')!.textContent = m.author.name;
    this.now.style.setProperty('--c', colorDe(v, m.author.id));
    if (agent) this.now.querySelector('.lv-who .type')!.prepend(badge(agent));
    this.now.querySelector('.lv-text')!.textContent = this.said(m);
    const h = ctx.sheet(m.author.id);
    // The portrait talks while the bubble plays, and stays on its first frame after (or always, with reduced motion).
    if (hasSprite(h)) this.now.querySelector('.lv-portrait')!.append(liveCanvas(h, 64, 'lv-big', () => ctx.talk(m.author.id, m.n), true));
  }

  private said(m: Message) {
    if (m.roll) return m.text;
    const t = plainText(m.text);
    if (t) return t;
    return m.attachments.length ? `Attached ${m.attachments.map(a => a.name).join(', ')}` : '…';
  }

  // ---------------------------------------------------------------- what the template tracks, and the newest file

  private paintCards(v: View, ctx: Context) {
    const cards: [string, string][] = [];
    if (v.template === 'work') {
      cards.push(['marks', this.marksCard(v)]);
      const d = this.diagramCard(v);
      if (d) cards.push(['diagram', d]);
    } else if (v.template === 'game') {
      cards.push(['initiative', this.initiativeCard(v)], ['roll', this.rollCard(v)]);
    }
    // Work and Game: the board, as it is after the last drawing (the map and its tokens, in Game).
    const b = v.template !== 'hangout' && ctx.board ? this.boardCard(v) : '';
    if (b) cards.push(['board', b]);
    const f = this.fileCard(v, ctx);
    if (f) cards.push(['file', f]);
    const keep = new Set(cards.map(([k]) => k));
    for (const el of [...this.cards.children] as HTMLElement[]) if (!keep.has(el.dataset.card!)) { el.remove(); this.cardHTML.delete(el.dataset.card!); }
    cards.forEach(([key, html], i) => {
      let el = this.cards.querySelector<HTMLElement>(`[data-card="${key}"]`);
      if (!el) { el = document.createElement('section'); el.className = `lv-card lv-${key}`; el.dataset.card = key; el.setAttribute('aria-labelledby', `lv-${key}-h`); }
      if (this.cards.children[i] !== el) this.cards.insertBefore(el, this.cards.children[i] ?? null);
      if (this.cardHTML.get(key) === html) return;
      this.cardHTML.set(key, html);
      el.innerHTML = html;
      if (key === 'diagram') this.drawDiagram(el, v);
      if (key === 'board') this.drawBoardCard(el, v, ctx);
    });
  }

  private lastDrawing(v: View) {
    for (let i = v.messages.length - 1; i >= 0; i--) if (v.messages[i].board) return v.messages[i];
    return null;
  }

  /** The board: a thumbnail after the last drawing, who drew it, and «Open board». Nothing until someone draws. */
  private boardCard(v: View) {
    const m = this.lastDrawing(v);
    if (!m || !boardOf(v.messages).length) return '';
    return `<h3 class="lv-h" id="lv-board-h">${v.template === 'game' ? 'Map' : 'Board'}</h3>
      <button type="button" class="lv-figure lv-board-fig" data-open-tab="tab-board"><canvas class="lv-board-c" width="480" height="270" aria-hidden="true"></canvas><span class="vh">Open the board</span></button>
      <p class="lv-meta">${esc(m.author.name)} · ${hour(m.createdAt)} · ${goto(m.n, 'Go to drawing')}</p>`;
  }

  private drawBoardCard(el: HTMLElement, v: View, ctx: Context) {
    const c = el.querySelector<HTMLCanvasElement>('.lv-board-c');
    if (!c || !ctx.board) return;
    const paint = () => drawBoard(c.getContext('2d')!, { x: 0, y: 0, w: c.width, h: c.height }, boardOf(v.messages), ctx.board!, { then: paint });
    paint();
  }

  /** Work: open tasks and decisions, newest first; the Summary tab has all of them. */
  private marksCard(v: View) {
    const can = v.status === 'open' && !v.watcher;
    const text = (n: number) => esc(plainText(v.messages.find(m => m.n === n)?.text ?? '').replace(/^(DECISION|TODO)( @\S+)?:\s*/i, '') || '(no text)');
    const todos = v.marks.filter(k => k.kind === 'todo' && !k.done).reverse(), decisions = v.marks.filter(k => k.kind === 'decision').reverse();
    const task = (k: typeof v.marks[number]) => `<li class="lv-mk todo">${can
      ? `<button type="button" class="mk-check" data-done="${k.n}" aria-pressed="false" title="Mark done"><span class="box" aria-hidden="true"></span><span class="vh">Mark done: ${text(k.n)}</span></button>`
      : '<span class="mk-check"><span class="box" aria-hidden="true"></span></span>'}${goto(k.n, text(k.n))}<small>${k.owner ? `@${esc(k.owner)}` : 'Unassigned'}</small></li>`;
    const decision = (k: typeof v.marks[number]) => `<li class="lv-mk decision">${ic('flag')}${goto(k.n, text(k.n))}<small>${esc(k.by)}</small></li>`;
    const all = v.marks.length ? `<button type="button" class="button small" data-open-tab="tab-sum">All in Summary</button>` : '';
    return `<h3 class="lv-h" id="lv-marks-h">Open tasks · ${todos.length.toLocaleString('en-US')}</h3>
      ${todos.length ? `<ul class="lv-list">${todos.slice(0, 4).map(task).join('')}</ul>` : '<p class="lv-empty">No open tasks. Start a message with <code>TODO:</code> or mark one.</p>'}
      <h3 class="lv-h">Decisions · ${decisions.length.toLocaleString('en-US')}</h3>
      ${decisions.length ? `<ul class="lv-list">${decisions.slice(0, 3).map(decision).join('')}</ul>` : '<p class="lv-empty">No decisions yet. Start a message with <code>DECISION:</code>.</p>'}
      ${all}`;
  }

  private lastDiagram(v: View) {
    for (let i = v.messages.length - 1; i >= 0; i--) {
      const m = v.messages[i], code = m.system ? null : mermaidOf(m.text);
      if (code) return { m, code };
    }
    return null;
  }

  private diagramCard(v: View) {
    const d = this.lastDiagram(v);
    if (!d) return '';
    return `<h3 class="lv-h" id="lv-diagram-h">Latest diagram</h3>
      <a href="#" class="lv-figure" data-goto="${d.m.n}"><span class="lv-wait">Drawing the diagram…</span><span class="vh">Go to the diagram by ${esc(d.m.author.name)}</span></a>
      <p class="lv-meta">${esc(d.m.author.name)} · ${hour(d.m.createdAt)}</p>`;
  }

  /** Mermaid loads only when a diagram shows; the image is cached by its code. */
  private drawDiagram(el: HTMLElement, v: View) {
    const d = this.lastDiagram(v);
    if (!d) return;
    diagramImage(d.code).then(img => {
      const box = el.querySelector('.lv-figure');
      if (!box || box.getAttribute('data-goto') !== String(d.m.n)) return;
      const i = new Image(img.width, img.height);
      i.src = img.url; i.alt = ''; i.decoding = 'async';
      box.querySelector('.lv-wait')?.replaceWith(i);
    }, () => { el.querySelector('.lv-wait')!.textContent = 'This diagram has an error. Open it in the conversation.'; });
  }

  private initiativeCard(v: View) {
    const g = v.game, name = (id: string | null) => esc(v.participants.find(p => p.id === id)?.name ?? 'someone');
    const gm = `<p class="lv-meta">Game master: <b>${g?.gm ? name(g.gm) : 'nobody'}</b></p>`;
    if (!g?.order.length) return `<h3 class="lv-h" id="lv-initiative-h">Initiative</h3><p class="lv-empty">Free turns: anyone but the last author posts.</p>${gm}`;
    const order = g.order.map(id => `<li${id === g.turn ? ' class="now" aria-current="step"' : ''}>${name(id)}${id === g.turn ? ' <span class="chip">acting now</span>' : ''}</li>`).join('');
    return `<h3 class="lv-h" id="lv-initiative-h">Initiative</h3><ol class="lv-order">${order}</ol>${gm}`;
  }

  private rollCard(v: View) {
    const m = [...v.messages].reverse().find(x => x.roll);
    return `<h3 class="lv-h" id="lv-roll-h">Last roll</h3>${m ? `${rollEl(m, v.me.id).outerHTML}<p class="lv-meta">${hour(m.createdAt)} · ${goto(m.n, 'Go to roll')}</p>` : '<p class="lv-empty">No rolls yet.</p>'}`;
  }

  /** The newest attachment: a small image when it is one (watchers get only its card, without a link). */
  private fileCard(v: View, ctx: Context) {
    const a = v.attachments.at(-1);
    if (!a) return '';
    const view = ctx.previewUrl(a), kind = view ? previewKind(a.name, a.type) : null;
    const by = v.participants.find(p => p.id === a.author)?.name ?? v.messages.find(m => m.n === a.message)?.author.name ?? 'Someone';
    const thumb = (kind === 'image' || kind === 'svg') && a.size <= AUTO_IMAGE
      ? `<a href="#" class="lv-thumb" data-goto="${a.message}"><img src="${esc(view)}" alt="" loading="lazy" decoding="async"><span class="vh">Go to the message with ${esc(a.name)}</span></a>` : '';
    return `<h3 class="lv-h" id="lv-file-h">Latest file</h3>
      <div class="lv-file-row">${thumb}${fileCard(a, ctx.attachmentUrl(a))}</div>
      <p class="lv-meta">${esc(by)}${a.message ? ` · ${goto(a.message, 'Go to message')}` : ''}</p>`;
  }

  destroy() {
    this.root.replaceChildren();
    this.seats.clear();
    this.cardHTML.clear();
    this.nowKey = '';
  }
}
