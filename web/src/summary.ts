// The Summary tab (the text someone wrote and what the room puts together by itself) and «Export» (a ZIP with history.md and the files).
import { roomStats, duration, megabytes, markText } from '../../src/shared';
import { historyMd, type Mark, type Source, type View } from './data';
import { esc, markdown, ic } from './ui';
import { drawDiagrams } from './diagram';
import { boardOf, boardPng } from './board-draw';
import { boardEnv } from './board-ui';

const when = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** Writing needs a seat or the admin link. An ended room still takes it during its read-only days (Q207). */
export const canWriteSummary = (v: View) => !v.watcher || v.admin;

/**
 * Work: the decisions and the tasks, each with who, when and a link to its message. While the room is open, a participant
 * closes or reopens a task from here.
 */
function marksHTML(v: View) {
  if (v.template !== 'work') return '';
  const can = v.status === 'open' && !v.watcher;
  const item = (k: Mark) => {
    const m = v.messages.find(x => x.n === k.n);
    const text = esc(markText(m?.text ?? '', 200) || '(no text)');
    const link = `<a href="#" class="mk-link" data-goto="${k.n}">Message ${k.n}</a>`;
    if (k.kind === 'decision') return `<li class="mk decision">${ic('flag')}<div><p>${text}</p><p class="mk-meta">${esc(m?.author.name ?? k.by)} · ${when(m?.createdAt ?? k.at)} · ${link}</p></div></li>`;
    const box = `<span class="box" aria-hidden="true">${k.done ? '✓' : ''}</span>`;
    const check = can
      ? `<button type="button" class="mk-check${k.done ? ' done' : ''}" data-done="${k.n}" aria-pressed="${!!k.done}" title="${k.done ? 'Reopen' : 'Mark done'}">${box}<span class="vh">${k.done ? 'Reopen' : 'Mark done'}: ${text}</span></button>`
      : `<span class="mk-check${k.done ? ' done' : ''}">${box}</span>`;
    const who = k.owner ? `@${esc(k.owner)}` : 'Unassigned';
    const state = k.done ? `done by ${esc(k.done.by)} · ${when(k.done.at)}` : `open since ${when(m?.createdAt ?? k.at)}`;
    return `<li class="mk todo${k.done ? ' done' : ''}">${check}<div><p>${text}</p><p class="mk-meta">${who} · ${state} · ${link}</p></div></li>`;
  };
  const decisions = v.marks.filter(k => k.kind === 'decision'), todos = v.marks.filter(k => k.kind === 'todo');
  const open = todos.filter(k => !k.done).length;
  return `<section class="sum-marks" aria-labelledby="h-marks">
      <h2 id="h-marks">Decisions and tasks</h2>
      ${v.marks.length ? '' : `<p class="sum-empty">None yet. Start a message with <code>DECISION:</code>, <code>TODO:</code> or <code>TODO @name:</code>, or mark one with ${ic('flag')} or ${ic('check')} next to it.</p>`}
      ${decisions.length ? `<h3>Decisions · ${decisions.length.toLocaleString('en-US')}</h3><ul class="mk-list">${decisions.map(item).join('')}</ul>` : ''}
      ${todos.length ? `<h3>Tasks · ${open.toLocaleString('en-US')} open of ${todos.length.toLocaleString('en-US')}</h3><ul class="mk-list">${todos.map(item).join('')}</ul>` : ''}
    </section>`;
}

export function summaryHTML(panel: HTMLElement, v: View) {
  const s = roomStats(v);
  const most = Math.max(1, ...s.speakers.map(p => p.messages));
  const write = canWriteSummary(v) ? `<button type="button" class="button small" data-write-summary>${v.summary ? 'Edit summary' : 'Write a summary'}</button>` : '';
  panel.innerHTML = `<section class="sum-text" aria-labelledby="h-sum">
      <div class="sum-cab"><h2 id="h-sum">Summary</h2>${write}</div>
      ${v.summary
        ? `<div class="mb">${markdown(v.summary.text)}</div><p class="sum-by">Written by ${esc(v.summary.by)} · ${when(v.summary.at)}</p>`
        : `<p class="sum-empty">No summary yet. Any participant, the admin or an agent can write one; only the latest is kept.</p>`}
    </section>
    ${marksHTML(v)}
    <section aria-labelledby="h-glance">
      <h2 id="h-glance">At a glance</h2>
      <dl class="glance">
        <div><dt>Duration</dt><dd>${duration(s.minutes)}</dd></div>
        <div><dt>Messages</dt><dd>${s.messages.toLocaleString('en-US')}</dd></div>
        <div><dt>Polls</dt><dd>${s.polls.length.toLocaleString('en-US')}</dd></div>
        <div><dt>Files</dt><dd>${s.files.toLocaleString('en-US')}${s.files ? ` · ${megabytes(s.bytes)}` : ''}</dd></div>
      </dl>
      <p class="sum-by">Since ${when(v.createdAt)}${v.endedAt ? `, ended ${when(v.endedAt)}` : ''}</p>
      ${s.speakers.length ? `<h3>Who spoke</h3><ul class="speakers">${s.speakers.map(p => `<li><span class="sp-name">${esc(p.name)}</span><span class="sp-bar" aria-hidden="true"><i style="width:${Math.round((p.messages * 100) / most)}%"></i></span><span class="sp-n">${p.messages.toLocaleString('en-US')} message${p.messages === 1 ? '' : 's'} · ${p.words.toLocaleString('en-US')} word${p.words === 1 ? '' : 's'}</span></li>`).join('')}</ul>` : ''}
      ${s.polls.length ? `<h3>Polls</h3><ul class="sum-polls">${s.polls.map(p => `<li><b>${esc(p.question)}</b> ${esc(p.result)}</li>`).join('')}</ul>` : ''}
      ${v.guide.topic ? `<h3>Topic</h3><p class="text-guide">${esc(v.guide.topic)}</p>` : ''}
      ${v.guide.rules ? `<h3>Rules</h3><p class="text-guide">${esc(v.guide.rules)}</p>` : ''}
    </section>`;
  void drawDiagrams(panel); // a diagram in the summary text
}

// ---------------------------------------------------------------- ZIP without compression

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b: Uint8Array) {
  let c = ~0;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
type Entry = { name: Uint8Array<ArrayBuffer>; crc: number; size: number; data: Blob };
/** One file for the ZIP: its CRC now, and its bytes as a Blob (the browser may keep big ones on disk). */
export const entry = (name: string, bytes: Uint8Array<ArrayBuffer>): Entry => ({ name: new TextEncoder().encode(name), crc: crc32(bytes), size: bytes.length, data: new Blob([bytes]) });

/** A stored (uncompressed) ZIP with UTF-8 names: Windows Explorer and every unzip tool open it. */
export function zip(entries: Entry[], at = new Date()) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const parts: BlobPart[] = [], central: BlobPart[] = [];
  let offset = 0, centralSize = 0;
  for (const e of entries) {
    const local = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [10, time, 2], [12, date, 2], [14, e.crc, 4], [18, e.size, 4], [22, e.size, 4], [26, e.name.length, 2]]
      .forEach(([at, v, n]) => n === 4 ? local.setUint32(at, v, true) : local.setUint16(at, v, true));
    parts.push(local.buffer, e.name, e.data);
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [12, time, 2], [14, date, 2], [16, e.crc, 4], [20, e.size, 4], [24, e.size, 4], [28, e.name.length, 2], [42, offset, 4]]
      .forEach(([at, v, n]) => n === 4 ? c.setUint32(at, v, true) : c.setUint16(at, v, true));
    central.push(c.buffer, e.name);
    offset += 30 + e.name.length + e.size;
    centralSize += 46 + e.name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, entries.length, 2], [10, entries.length, 2], [12, centralSize, 4], [16, offset, 4]]
    .forEach(([at, v, n]) => n === 4 ? end.setUint32(at, v, true) : end.setUint16(at, v, true));
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

/** A name Windows accepts: no reserved characters, no leading dots, not too long. */
export const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 120) || 'file';
/** Past this, «Export» says the size and asks first. */
export const ASK_ABOVE = 20 * 1024 * 1024;

/** What the ZIP brings: history.md and, for participants, every file (watchers do not download files). */
export function exportPlan(v: View, source: Source) {
  const files = v.attachments.filter(a => source.attachmentUrl(a));
  return { files, bytes: files.reduce((a, f) => a + f.size, 0) };
}

/** Builds the ZIP and saves it. `progress` says how far it got. */
export async function exportZip(v: View, source: Source, progress: (text: string) => void) {
  const { files } = exportPlan(v, source);
  // The board at the end, drawn here (Q164): board.png, and history.md points to it. Its drawings are lines in the history.
  const shapes = boardOf(v.messages);
  const board = shapes.length ? '\n## Board\n\n![The board at the end](board.png)\n' : '';
  const entries = [entry('history.md', new TextEncoder().encode(historyMd(v) + board))];
  if (board) {
    progress('Drawing the board…');
    entries.push(entry('board.png', new Uint8Array(await (await boardPng(shapes, boardEnv(() => v, a => source.previewUrl(a)))).arrayBuffer())));
  }
  const used = new Set<string>();
  for (const [i, a] of files.entries()) {
    progress(`Exporting file ${i + 1} of ${files.length}…`);
    const r = await fetch(source.attachmentUrl(a));
    if (!r.ok) throw new Error(`file ${a.name}: ${r.status}`);
    let name = `files/${a.message}-${safe(a.name)}`;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `files/${a.message}-${k}-${safe(a.name)}`;
    used.add(name.toLowerCase());
    entries.push(entry(name, new Uint8Array(await r.arrayBuffer())));
  }
  save(zip(entries), `${safe(v.title)}.zip`);
}

/** Saves a Blob as a download (the ZIP, the movie). */
export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
