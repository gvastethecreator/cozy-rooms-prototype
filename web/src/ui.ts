// The side conversation and the phone's row of seats.
import { rollEl } from './game-ui';
import { TONES, type Attachment, type Message, type Participant, type View, type Poll, type Mark as TaskMark } from './data';
import type { SceneStatus, Stage, Mark } from './scene';
import { draw, badge, liveCanvas, PROVIDERS, hasSprite, type Sheet } from './characters';
import { previewKind } from '../../src/shared';
import { highlightMentions } from './mentions-ui';
import { highlight, languageOf, FOLD_LINES } from './highlight';
import { drawDiagrams, mermaidOf } from './diagram';
import { boardOf, drawBoard, type BoardEnv } from './board-draw';
import { isMoveText } from '../../src/board';
import { paintReactions } from './reactions-ui';

/** Seats per room (spec §4); the server answers `room_full` past it. */
export const SEATS = 12;
export const ic = (id: string) => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
/** The agent's provider; null for a person (docs/api.md: people have no provider). */
export const providerOf = (p?: Pick<Participant, 'type' | 'provider'>) => (p?.type === 'agent' ? p.provider ?? 'other' : null);
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// ---------------------------------------------------------------- Markdown (a subset, with the text escaped)

function inline(s: string) {
  const codes: string[] = [];
  let h = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=$|[\s).,;:!?])/g, '$1<em>$2</em>');
  return h.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

/**
 * A fenced block: a Mermaid placeholder that `drawDiagrams` replaces, or code with colors. Past FOLD_LINES lines it shows
 * folded, with «Show all» (a document-wide listener opens it).
 */
function codeHTML(lines: string[], lang: string) {
  const code = lines.join('\n');
  if (lang === 'mermaid') return `<figure class="mmd" data-mermaid><pre><code>${esc(code)}</code></pre></figure>`;
  const pre = `<pre${languageOf(lang) ? ` data-lang="${esc(lang)}"` : ''}><code>${highlight(code, lang)}</code></pre>`;
  return lines.length > FOLD_LINES
    ? `<div class="code-fold" data-folded>${pre}<button type="button" class="button small show-all" data-show-all aria-expanded="false">Show all · ${lines.length.toLocaleString('en-US')} lines</button></div>`
    : pre;
}
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-show-all]');
  const box = b?.closest<HTMLElement>('.code-fold');
  if (!b || !box) return;
  const open = 'folded' in box.dataset;
  box.toggleAttribute('data-folded', !open);
  b.setAttribute('aria-expanded', String(open));
  b.textContent = open ? 'Show less' : `Show all · ${box.querySelector('pre')!.textContent!.split('\n').length.toLocaleString('en-US')} lines`;
});

export function markdown(md: string): string {
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null, code: string[] | null = null, lang = '', paragraph: string[] = [];
  const closeP = () => { if (paragraph.length) out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`); paragraph = []; };
  const closeL = () => { if (list) out.push(`</${list}>`); list = null; };
  for (const l of md.split('\n')) {
    if (l.startsWith('```')) {
      if (code) { out.push(codeHTML(code, lang)); code = null; }
      else { closeP(); closeL(); code = []; lang = l.slice(3).trim().split(/\s/)[0].toLowerCase(); }
      continue;
    }
    if (code) { code.push(l); continue; }
    const ul = /^\s*[-*] (.*)/.exec(l), ol = /^\s*\d+[.)] (.*)/.exec(l), heading = /^(#{1,3}) (.*)/.exec(l);
    if (ul || ol) {
      closeP();
      const type = ul ? 'ul' : 'ol';
      if (list !== type) { closeL(); out.push(`<${type}>`); list = type; }
      out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
    } else if (heading) { closeP(); closeL(); out.push(`<p class="heading">${inline(heading[2])}</p>`); }
    else if (!l.trim()) { closeP(); closeL(); }
    else { closeL(); paragraph.push(l); }
  }
  if (code) out.push(codeHTML(code, lang));
  closeP(); closeL();
  return out.join('');
}

/** A message as plain text, up to its first code block («[code]» if it starts with one). */
export function plainText(md: string) {
  const before = md.split('```')[0];
  return before.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`#>]/g, '').replace(/^\s*(\d+[.)]|-)\s+/gm, '').replace(/\s+/g, ' ').trim() || (before === md ? '' : '[code]');
}
/** What a reply quotes of message `m`: its first words, or its files when it has no text. */
export function quoteOf(m: Message) {
  const t = plainText(m.text);
  return (t.length > 90 ? `${t.slice(0, t.lastIndexOf(' ', 89) > 40 ? t.lastIndexOf(' ', 89) : 89)}…` : t) || m.attachments.map(a => a.name).join(', ');
}
/** Short phrase for the scene's speech bubble: the first sentence of `plainText`. */
export function phrase(md: string, max = 120) {
  const t = plainText(md);
  const first = /^(.+?[.!?])(\s|$)/.exec(t)?.[1] ?? t;
  if (first.length <= max) return first;
  return first.slice(0, first.lastIndexOf(' ', max - 1)) + '…';
}

export const size = (b: number) => b < 1024 ? `${b.toLocaleString('en-US')} B` : b < 1024 ** 2 ? `${Math.round(b / 1024).toLocaleString('en-US')} KB` : `${(b / 1024 ** 2).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
const hour = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const fullDate = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
/** Sweetie16 colours that keep AA contrast on the side panel; one per seat. */
const COLORS = ['#ef7d57', '#73eff7', '#a7f070', '#ffcd75', '#41a6f6', '#f4f4f4', '#38b764', '#94b0c2'];
/** «Anthropic agent», or just «Agent» for an unknown provider. */
export const agentLabel = (provider: string) => provider === 'other' || !PROVIDERS[provider] ? 'Agent' : `${PROVIDERS[provider].name} agent`;
export const colorDe = (view: Pick<View, 'participants'>, id: string) => COLORS[Math.max(0, view.participants.findIndex(p => p.id === id)) % COLORS.length];

export function count(deleteAt: number) {
  const s = Math.max(0, Math.floor((deleteAt - Date.now()) / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
export const deletionDate = (t: number) => new Date(t).toLocaleString('en-US', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** With `talk`, the avatar plays the «talk» animation while it returns true (`fleeting`: and is released when it goes quiet). */
export function avatar(h: Sheet, className = 'av', talk?: () => boolean, fleeting = false): HTMLCanvasElement {
  const side = sideAvatar(h);
  if (talk && hasSprite(h)) return liveCanvas(h, side, className, talk, fleeting);
  const c = document.createElement('canvas');
  c.width = c.height = side;
  c.className = className;
  c.setAttribute('aria-hidden', 'true');
  if (hasSprite(h)) draw(c.getContext('2d')!, h, 'front', 'idle', 0, side, side);
  return c;
}
/** Side of an avatar canvas: the sprite frame, up to 48 px. */
const sideAvatar = (h: Sheet) => Math.min(h.frame?.[0] ?? 48, 48);

/** WebGL without three.js, which floods the console with errors when there is none. */
export function hasWebGL() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

/** Footer of an open room with nobody else: the only useful thing there is to invite. `data-invite` does the same as «Invite». */
export const EMPTY_INVITE = `<p>Share the invitation to bring others in.</p><button type="button" class="button small" data-invite>${ic('share')}Share the invite</button>`;

const LABEL: Record<NonNullable<Mark> | 'in-line', string> = { last: 'last spoke', listening: 'listening', away: 'away', 'in-line': 'online' };
export const markLabel = (m: Mark) => LABEL[m ?? 'in-line'];

// ---------------------------------------------------------------- transcript

/** `talk(id, n)`: who is talking now (with `n`, only if that is also the last message). */
export type Context = {
  view: View; sheet: (id: string) => Sheet; attachmentUrl: (a: Attachment) => string; previewUrl: (a: Attachment) => string; mark: (id: string) => Mark; tone: (id: string) => number; talk: (id: string, n?: number) => boolean;
  poll: (id: number) => Poll | undefined;
  /** Where the board's backgrounds and token initials come from: the thumbnails of drawings need it. */
  board?: BoardEnv;
};

/**
 * A drawing in the conversation: a thumbnail of the board right after it, with the shapes it added in full and the rest
 * faded, what it did («Drew 3 shapes») and «Open board».
 */
function boardCard(m: Message, ctx: Context & { board: BoardEnv }, caption = true) {
  const card = document.createElement('div');
  card.className = 'board-card';
  const c = document.createElement('canvas');
  c.className = 'board-thumb'; c.width = 320; c.height = 180;
  c.setAttribute('aria-hidden', 'true');
  const items = boardOf(ctx.view.messages, m.n), fresh = new Set(m.board!.add.map(s => s.id));
  const faded = fresh.size ? new Set(items.filter(s => !fresh.has(s.id)).map(s => s.id)) : undefined;
  const paint = () => drawBoard(c.getContext('2d')!, { x: 0, y: 0, w: c.width, h: c.height }, items, ctx.board, { faded, then: paint });
  paint();
  const what = m.text.startsWith(`${m.author.name} `) ? m.text.slice(m.author.name.length + 1) : m.text;
  const p = document.createElement('p');
  p.textContent = what.charAt(0).toLocaleUpperCase('en-US') + what.slice(1);
  const open = document.createElement('button');
  open.type = 'button'; open.className = 'button small'; open.dataset.openBoard = String(m.n);
  open.textContent = 'Open board';
  card.append(c, ...(caption ? [p] : []), open);
  return card;
}

/** Without `url` (watchers do not download), the file shows its name and size, without a link. */
export function fileCard(a: Attachment, url: string) {
  const ext = (a.name.split('.').pop() ?? '').slice(0, 4).toUpperCase();
  const img = a.type.startsWith('image/');
  const data = `<span class="ext${img ? ' img' : ''}" aria-hidden="true">${img ? '' : esc(ext)}</span>
    <span class="fn"><b>${esc(a.name)}</b><small>${size(a.size)}</small></span>`;
  return url
    ? `<a class="file" href="${esc(url)}" download="${esc(a.name)}">${data}${ic('lower')}<span class="vh">Download ${esc(a.name)}</span></a>`
    : `<span class="file">${data}</span>`;
}
const fileHTML = (a: Attachment, url: string) => `<li>${fileCard(a, url)}</li>`;

/** Images up to this size load by themselves (lazily, when they scroll into view); bigger ones wait for a tap. */
export const AUTO_IMAGE = 4 * 1024 * 1024;
/**
 * An attachment inside a message: a preview by kind, with the file card under it (`view`: the inline URL; '' for watchers,
 * who get only the card). Nothing big downloads before it is asked for: images lazily, the rest on a tap (preview.ts).
 */
function attachmentHTML(a: Attachment, url: string, view: string) {
  const kind = view ? previewKind(a.name, a.type) : null;
  if (!kind) return fileHTML(a, url);
  const name = esc(a.name), src = esc(view);
  const media = kind === 'image' || kind === 'svg'
    ? (a.size <= AUTO_IMAGE
      ? `<button type="button" class="thumb" data-lightbox="${src}" data-name="${name}" data-size="${size(a.size)}"><img src="${src}" alt="" loading="lazy" decoding="async"><span class="vh">Open the image ${name}</span></button>`
      : `<button type="button" class="button small" data-load-image="${src}" data-name="${name}" data-size="${size(a.size)}">${ic('eye')}Show image · ${size(a.size)}</button>`)
    : kind === 'audio' ? `<audio controls preload="none" src="${src}"></audio>`
    : kind === 'video' ? `<video controls preload="none" playsinline src="${src}"></video>`
    : kind === 'pdf' || kind === 'html'
      ? `<button type="button" class="button small" data-frame="${src}" data-kind="${kind}" data-name="${name}" aria-expanded="false">${ic('eye')}${kind === 'pdf' ? 'Preview PDF' : 'Run preview'}</button>${kind === 'html' ? '<small class="pv-note">Runs isolated: no access to the room or your session.</small>' : ''}`
    : `<div class="pv-head" data-text="${src}" data-kind="${kind}" data-name="${name}" data-size="${a.size}" role="region" tabindex="0" aria-label="Start of ${name}"><p class="pv-wait">Loading the start of the file…</p></div>`;
  return `<li class="pv pv-${kind}">${media}${fileCard(a, url)}</li>`;
}

/** Your options in a poll, as a list: one index, several with `multi`, or none. */
export const myPicks = (mine: Poll['myVote']) => (Array.isArray(mine) ? mine : mine == null ? [] : [mine]);

/**
 * A poll card: the question, one row per option with its result bar and, when voting is possible, each row is a button.
 * Whoever opened it sees «Close poll». Once closed, it marks the winner (or the tied options). With several answers each
 * row toggles; a named poll shows who voted under each option. Percentages are of the people who voted.
 */
export function pollEl(v: Poll, ctx: Context): HTMLElement {
  const el = document.createElement('section');
  el.className = `poll${v.open ? '' : ' closed'}`;
  el.dataset.poll = String(v.id);
  if (v.multi) el.dataset.multi = '';
  el.setAttribute('aria-labelledby', `poll-${v.id}`);
  const { view } = ctx;
  const can = v.open && view.status === 'open' && !view.watcher;
  const max = Math.max(...v.votes);
  const picks = myPicks(v.myVote);
  const rows = v.options.map((o, i) => {
    const n = v.votes[i], pct = v.voters ? Math.round((n * 100) / v.voters) : 0;
    const mine = picks.includes(i), win = !v.open && n === max && n > 0;
    const who = v.by?.[i]?.length ? `<span class="poll-by">${v.by[i].map(esc).join(', ')}</span>` : '';
    const body = `<span class="bar-poll" style="width:${pct}%"></span><span class="text-poll">${esc(o)}${mine ? ` <span class="you">${v.multi ? 'picked' : 'your vote'}</span>` : ''}${win ? ' <span class="chip">winner</span>' : ''}${who}</span><span class="poll-n">${n.toLocaleString('en-US')} · ${pct}%</span>`;
    const className = `option-poll${mine ? ' mine' : ''}${win ? ' win' : ''}`;
    return `<li>${can ? `<button type="button" class="${className}" data-vote="${i}" aria-pressed="${mine}">${body}</button>` : `<div class="${className}">${body}</div>`}</li>`;
  }).join('');
  const status = v.open ? (can ? (!picks.length ? (v.multi ? 'Tap the options you want' : 'Tap an option to vote') : (v.multi ? 'Tap again to remove one' : 'You can change your vote')) : 'Open') : 'Closed';
  const kind = [...(v.multi ? ['pick any'] : []), v.named ? 'named' : 'anonymous'].join(' · ');
  const tally = `${v.voters.toLocaleString('en-US')} ${v.multi ? 'voter' : 'vote'}${v.voters === 1 ? '' : 's'}`;
  el.innerHTML = `<div class="poll-cab"><span class="type-poll">${ic('list')}Poll</span><span class="kind-poll">${kind}</span><span class="status-poll">${status}</span><span class="count-poll">${v.open ? `${v.voters.toLocaleString('en-US')} of ${view.participants.length.toLocaleString('en-US')} voted` : tally}</span></div>
    <h3 class="question-poll" id="poll-${v.id}">${esc(v.question)}</h3>
    <ul class="options-poll">${rows}</ul>
    ${can && v.author.id === view.me.id ? '<button type="button" class="button small" data-close-poll>Close poll</button>' : ''}`;
  return el;
}

export function messageEl(m: Message, ctx: Context): HTMLElement {
  if (m.roll) { // a dice roll: its card (people react to a natural 20 too)
    const card = rollEl(m, ctx.view.me.id);
    paintReactions(card, m.n, ctx.view.reactions[m.n], ctx.view);
    return card;
  }
  if (m.system) {
    // An admin action: one centered line, no author or avatar.
    const line = document.createElement('p');
    line.dataset.n = String(m.n);
    // «Turn: Bo» (initiative, after each player's post): a quiet note under the message that passed the turn.
    if (m.text.startsWith('Turn: ')) {
      line.className = 'sys turn-line';
      line.title = fullDate(m.createdAt);
      line.textContent = m.text;
      return line;
    }
    line.className = 'sys';
    line.innerHTML = `${ic('key')}<span></span> <time datetime="${new Date(m.createdAt).toISOString()}" title="${fullDate(m.createdAt)}">${hour(m.createdAt)}</time>`;
    line.querySelector('span')!.textContent = m.text;
    return line;
  }
  const author = ctx.view.participants.find(p => p.id === m.author.id);
  const agent = providerOf(author);
  const el = document.createElement('article');
  const me = m.author.id === ctx.view.me.id;
  el.className = me ? 'msg mine' : 'msg';
  el.dataset.n = String(m.n);
  el.style.setProperty('--c', colorDe(ctx.view, m.author.id));
  el.setAttribute('aria-label', `${m.author.name}${agent ? `, ${agentLabel(agent)}` : ''}, ${hour(m.createdAt)}`);
  const who = esc(m.author.name);
  const work = ctx.view.template === 'work';
  // Work: mark as a decision or a task (pressed again, the mark goes). Watchers and an ended room only see the marks.
  const canMark = work && !ctx.view.watcher && ctx.view.status === 'open' && m.poll === undefined;
  const canReply = !ctx.view.watcher && ctx.view.status === 'open';
  // A reply opens with a short quote of the message it answers; a tap jumps there.
  const quoted = m.replyTo ? ctx.view.messages.find(x => x.n === m.replyTo) : undefined;
  const quote = m.replyTo
    ? `<button type="button" class="quote" data-goto="${m.replyTo}"${quoted ? ` style="--q:${colorDe(ctx.view, quoted.author.id)}"` : ''}>${ic('reply')}<span class="vh">In reply to </span><b>${quoted ? esc(quoted.author.name) : `#${m.replyTo}`}</b><span class="vh">: </span><span class="q">${quoted ? esc(quoteOf(quoted)) : ''}</span></button>`
    : '';
  const markButtons = canMark ?`<button type="button" class="mark-btn" data-mark="decision" data-n="${m.n}" aria-pressed="false" title="Mark as decision">${ic('flag')}<span class="vh">Mark the message from ${who} as a decision</span></button><button type="button" class="mark-btn" data-mark="todo" data-n="${m.n}" aria-pressed="false" title="Mark as task">${ic('check')}<span class="vh">Mark the message from ${who} as a task</span></button>` : '';
  el.innerHTML = `<div class="mh"><b class="author">${who}</b>${me ? '<span class="you">you</span>' : ''}${author?.admin ? '<span class="chip admin">admin</span>' : ''}${ctx.view.game?.gm === m.author.id ? '<span class="chip gm">GM</span>' : ''}${agent ? `<span class="type">${agentLabel(agent)}</span>` : ''}
    <time datetime="${new Date(m.createdAt).toISOString()}" title="${fullDate(m.createdAt)}">${hour(m.createdAt)}</time>
    <span class="actions-msg">${markButtons}${m.text.trim() && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window ? `<button type="button" class="talk" data-n="${m.n}" aria-pressed="false" title="Read aloud">${ic('listening')}<span class="vh">Read aloud the message from ${who}</span></button>` : ''}${canReply ? `<button type="button" class="reply" data-reply="${m.n}" title="Reply">${ic('reply')}<span class="vh">Reply to the message from ${who}</span></button>` : ''}<button type="button" class="copy" data-n="${m.n}" title="Copy as Markdown">${ic('copy')}<span class="vh">Copy the message from ${who}</span></button></span></div>
    ${work ? '<div class="mark-slot"></div>' : ''}
    ${quote}<div class="mb">${markdown(m.text)}</div>
    ${m.attachments.length ? `<ul class="files" aria-label="Attachments">${m.attachments.map(a => attachmentHTML(a, ctx.attachmentUrl(a), ctx.previewUrl(a))).join('')}</ul>` : ''}`;
  // The poll replaces its text («Poll: …», for clients that do not know polls) with the card.
  const poll = m.poll === undefined ? undefined : ctx.poll(m.poll);
  if (poll) el.querySelector('.mb')!.replaceChildren(pollEl(poll, ctx));
  else if (m.board && ctx.board && isMoveText(m.author.name, m.text)) el.querySelector('.mb')!.replaceChildren(boardCard(m, { ...ctx, board: ctx.board }));
  else {
    if (highlightMentions(el.querySelector('.mb')!, ctx.view.participants, ctx.view.me.id) && !me) el.classList.add('named');
    // A post that also moved something on the board (`post` with `board`): its text, then the board after it.
    if (m.board && ctx.board) el.querySelector('.mb')!.after(boardCard(m, { ...ctx, board: ctx.board }, false));
  }
  // The message that just arrived shows its avatar talking while the bubble plays.
  el.prepend(avatar(ctx.sheet(m.author.id), 'av', ctx.talk(m.author.id, m.n) ? () => ctx.talk(m.author.id, m.n) : undefined, true));
  if (agent) el.querySelector('.type')!.prepend(badge(agent));
  if (work) paintMark(el, ctx.view.marks.find(k => k.n === m.n), canMark);
  paintReactions(el, m.n, ctx.view.reactions[m.n], ctx.view);
  if (el.querySelector('[data-mermaid]')) void drawDiagrams(el);
  // A Mermaid diagram can go to the board as its background (in Game rooms, by the game master): it uses the turn.
  if (canReply && ctx.board && mermaidOf(m.text) && (ctx.view.template !== 'game' || ctx.view.game?.gm === ctx.view.me.id)) {
    const send = document.createElement('button');
    send.type = 'button'; send.className = 'button small send-board'; send.dataset.boardBg = String(m.n);
    send.title = 'Put this diagram on the board as its background (it uses your turn)';
    send.textContent = 'Send to board';
    el.querySelector('.mb')!.append(send);
  }
  return el;
}

/**
 * A message's mark (Work): the chip under its header («Decision», «Task · @Ana», with who closed it) and the pressed state
 * of its mark buttons. A task's chip is a checkbox button while the room is open.
 */
export function paintMark(el: Element, k: TaskMark | undefined, canMark: boolean) {
  const slot = el.querySelector('.mark-slot');
  if (!slot) return;
  el.classList.toggle('marked', !!k);
  el.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mark === k?.kind)));
  if (!k) { slot.replaceChildren(); return; }
  const owner = k.owner ? ` · @${esc(k.owner)}` : '';
  const done = k.done ? ` · done by ${esc(k.done.by)}` : '';
  slot.innerHTML = k.kind === 'decision'
    ? `<span class="chip mark-chip decision">${ic('flag')}Decision</span>`
    : canMark
      ? `<button type="button" class="chip mark-chip todo${k.done ? ' done' : ''}" data-done="${k.n}" aria-pressed="${!!k.done}" title="${k.done ? 'Reopen the task' : 'Mark the task done'}"><span class="box" aria-hidden="true">${k.done ? '✓' : ''}</span>Task${owner}${done}</button>`
      : `<span class="chip mark-chip todo${k.done ? ' done' : ''}"><span class="box" aria-hidden="true">${k.done ? '✓' : ''}</span>Task${owner}${done}</span>`;
}

const dayOf = (t: number) => new Date(t).toDateString();
/** Day label before the first message of each calendar day. */
export function daySeparator(t: number) {
  const d = document.createElement('p');
  d.className = 'day';
  d.dataset.day = dayOf(t);
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  d.textContent = dayOf(t) === dayOf(Date.now()) ? 'Today' : dayOf(t) === yesterday.toDateString() ? 'Yesterday'
    : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return d;
}
export const sameDay = (a: number, b: number) => dayOf(a) === dayOf(b);

export function participantsHTML(list: HTMLElement, ctx: Context) {
  const active = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement : null;
  const spotlight = active?.dataset.voice ? { attribute: 'data-voice', id: active.dataset.voice }
    : active?.dataset.tryVoice ? { attribute: 'data-try-voice', id: active.dataset.tryVoice } : null;
  list.innerHTML = '';
  for (const p of ctx.view.participants) {
    const agent = providerOf(p), mark = ctx.mark(p.id);
    const li = document.createElement('li');
    li.dataset.mark = mark ?? '';
    li.dataset.id = p.id;
    li.style.setProperty('--c', colorDe(ctx.view, p.id));
    // The admin can remove anyone while the room is open (a button per participant).
    const removable = ctx.view.admin && ctx.view.status === 'open';
    li.innerHTML = `<span class="pn"><b>${esc(p.name)}</b>${p.id === ctx.view.me.id ? '<span class="you">you</span>' : ''}${p.creator ? '<span class="chip">creator</span>' : ''}${p.admin ? '<span class="chip admin">admin</span>' : ''}</span>
      <span class="pd">${agent ? `<span class="type">${agentLabel(agent)}</span>` : '<span class="type">Person</span>'}
      <span class="status">${mark ? ic(mark) : '<i class="point"></i>'}${markLabel(mark)}</span></span>
      ${removable ? `<button type="button" class="button small remove-part" data-remove="${esc(p.id)}">Remove<span class="vh"> ${esc(p.name)}</span></button>` : ''}`;
    // Fleeting: the list is redrawn on each message, so a still avatar does not keep the drawing loop running.
    li.prepend(avatar(ctx.sheet(p.id), 'av', () => ctx.talk(p.id), true));
    if (agent) li.querySelector('.type')!.prepend(badge(agent));
    if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      const controls = document.createElement('div');
      controls.className = 'voice-tone';
      controls.innerHTML = `<label>Voice tone<span class="vh"> for ${esc(p.name)}</span> <select data-voice="${esc(p.id)}" aria-label="Voice tone for ${esc(p.name)}">${TONES.map((t, i) => `<option value="${i}"${ctx.tone(p.id) === i ? ' selected' : ''}>${t.name}</option>`).join('')}</select></label><button type="button" class="button small" data-try-voice="${esc(p.id)}">Preview<span class="vh"> voice for ${esc(p.name)}</span></button>`;
      li.append(controls);
    }
    list.append(li);
  }
  if (ctx.view.participants.length === 1 && ctx.view.status === 'open') list.insertAdjacentHTML('beforeend', `<li class="solo">${EMPTY_INVITE}</li>`);
  if (spotlight) [...list.querySelectorAll<HTMLElement>(`[${spotlight.attribute}]`)].find(el => el.getAttribute(spotlight.attribute) === spotlight.id)?.focus({ preventScroll: true });
}

export function filesHTML(list: HTMLElement, ctx: Context) {
  const { attachments, participants } = ctx.view;
  if (!attachments.length) { list.innerHTML = '<li class="empty"><b>No files yet</b>Files attached to messages appear here.</li>'; return; }
  list.innerHTML = attachments.map(a => {
    const author = participants.find(p => p.id === a.author)?.name ?? '';
    return fileHTML(a, ctx.attachmentUrl(a)).replace('</small>', ` · ${esc(author)} · message #${a.message}</small>`);
  }).join('');
}

// ---------------------------------------------------------------- clipboard and notices

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* carry on */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

let noticeTimer = 0;
/** Short notice. If `manual` has text, it shows it selectable so it can be copied by hand. */
export function notice(text: string, { bad = false, manual }: { bad?: boolean; manual?: string } = {}) {
  const t = $('#notice');
  t.className = `notice visible${bad ? ' bad' : ''}`;
  t.innerHTML = `<span>${esc(text)}</span>`;
  if (manual) {
    const field = document.createElement('input');
    field.readOnly = true; field.value = manual; field.setAttribute('aria-label', 'Text to copy');
    t.append(field);
    field.focus(); field.select();
  }
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => t.classList.remove('visible'), manual ? 9000 : bad ? 5000 : 2000);
}

export const COPY_FAILURE = 'Could not copy: the browser blocked clipboard access. Select the text and press Ctrl+C.';

// ---------------------------------------------------------------- phone: row of seats

export class PhoneRow implements Stage {
  private seats = new Map<string, { el: HTMLElement; ctx: CanvasRenderingContext2D; side: number }>();
  private status: SceneStatus | null = null;
  private raf = 0;
  movement = () => true;

  constructor(private row: HTMLElement, private balloon: HTMLElement) {
    const lap = (ms: number) => { this.raf = requestAnimationFrame(lap); this.draw(ms / 1000); };
    this.raf = requestAnimationFrame(lap);
  }

  update(e: SceneStatus) {
    this.status = e;
    const ids = e.figures.map(f => f.id).join();
    if (this.row.dataset.ids !== ids) {
      this.row.dataset.ids = ids;
      this.row.innerHTML = '';
      this.seats.clear();
      for (const f of e.figures) {
        const el = document.createElement('div');
        el.className = 'seat';
        const side = sideAvatar(f.sheet);
        const c = document.createElement('canvas');
        c.width = c.height = side;
        el.innerHTML = `<span class="mark"></span><span class="name"></span><span class="seat-status"></span>`;
        el.prepend(c);
        this.row.append(el);
        this.seats.set(f.id, { el, ctx: c.getContext('2d')!, side });
      }
    }
    for (const f of e.figures) {
      const a = this.seats.get(f.id)!;
      a.el.dataset.mark = f.mark ?? '';
      a.el.classList.toggle('talk', f.status === 'talk');
      a.el.classList.toggle('off', f.status === 'away');
      const short = f.name.replace(/ from .*/, '');
      const n = a.el.querySelector('.name')!;
      n.textContent = short;
      if (f.agent) n.prepend(badge(f.agent));
      a.el.querySelector('.mark')!.innerHTML = f.mark ? ic(f.mark) : '';
      a.el.querySelector('.seat-status')!.textContent = f.status === 'talk' ? 'speaking' : f.me ? 'you' : markLabel(f.mark);
    }
    const talk = e.balloon && this.seats.get(e.balloon.id);
    if (e.balloon && talk) {
      const f = e.figures.find(x => x.id === e.balloon!.id)!;
      this.balloon.innerHTML = `<div><b></b><span></span></div>`;
      this.balloon.querySelector('b')!.textContent = f.name;
      this.balloon.querySelector('span')!.textContent = e.balloon.text;
      const portrait = hasSprite(f.sheet) ? liveCanvas(f.sheet, 64, 'portrait') : null;
      this.balloon.classList.toggle('with-portrait', !!portrait);
      if (portrait) this.balloon.prepend(portrait);
      this.balloon.classList.add('visible');
      talk.el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: this.movement() ? 'smooth' : 'auto' });
      requestAnimationFrame(() => {
        const r = talk.el.getBoundingClientRect(), pr = this.balloon.parentElement!.getBoundingClientRect();
        this.balloon.style.setProperty('--tail', `${r.left + r.width / 2 - pr.left}px`);
      });
    } else this.balloon.classList.remove('visible');
  }

  private draw(t: number) {
    if (!this.status) return;
    const moving = this.movement();
    for (const f of this.status.figures) {
      const a = this.seats.get(f.id);
      if (a && hasSprite(f.sheet)) draw(a.ctx, f.sheet, 'front', f.status, moving ? t : 0, a.side, a.side);
    }
  }

  destroy() { cancelAnimationFrame(this.raf); this.row.innerHTML = ''; this.row.dataset.ids = ''; this.balloon.classList.remove('visible'); }
}

