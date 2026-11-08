// «Make a movie» and «Storyboard» (Q176–Q179). The movie plays the condensed timeline at 1× and records the scene's canvas with
// the CRT, plus the room's sound through WebAudio, with subtitles drawn into the picture (the browser's voices cannot be
// recorded). A title opens it and short credits close it. The storyboard films each take with its proposed shot and saves one
// JPEG per take and `storyboard.md` in a ZIP. Files never appear: at most their card on the room's screen.
import { clock, plain, SUBTITLE, type Take, type Shot } from '../../src/replay';
import { pollResultText, duration } from '../../src/shared';
import { SCENE_NAMES, type View } from './data';
import type { Scene3D } from './scene';
import type { Player } from './replay-ui';
import { authorColor } from './replay-ui';
import { soundStream } from './sound';
import { withDuration } from './webm';
import { PROVIDERS } from './characters';
import { entry, safe, save, zip } from './summary';
import { $, notice } from './ui';

export type Studio = { view: () => View; player: Player; scene: () => Scene3D | null };

const SHOT_NAMES: Record<Shot, string> = { wide: 'Wide shot', two: 'Two-shot', close: 'Close-up', medium: 'Medium shot', screen: 'Screen' };
/** How the cinematic camera's own shot types read in the storyboard. */
const FILMED: Record<string, Shot> = {
  wide: 'wide', entry: 'wide', group: 'wide', two: 'two', shoulder: 'two', listeners: 'two',
  closeup: 'close', reaction: 'close', talk: 'medium', portrait: 'medium', follow: 'medium', detail: 'medium', screen: 'screen',
};
const SIZES: Record<string, { w: number; h: number; bits: number }> = {
  720: { w: 1280, h: 720, bits: 2_500_000 }, 1080: { w: 1920, h: 1080, bits: 5_000_000 }, 480: { w: 854, h: 480, bits: 1_200_000 },
};
const TITLE = 3.6, CREDITS = 4.6, FPS = 30;
const FONT = 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace';

/**
 * Light for the recording only: a dark room (the tavern at night) is lifted with a gamma curve, so the shadows come up
 * and the fire and the lamps do not burn. The room in the page keeps its mood. One SVG filter per step; a lit room gets none.
 */
const GAMMAS = [1, 0.9, 0.8, 0.72];
/** The average brightness the recording aims for (0–1): about the meeting room's by day. */
const BRIGHT = 0.16;
function lightFilters() {
  if (document.getElementById('movie-light-1')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = GAMMAS.map((e, i) => `<filter id="movie-light-${i}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map(c => `<feFunc${c} type="gamma" amplitude="1" exponent="${e}" offset="0"/>`).join('')}</feComponentTransfer></filter>`).join('');
  document.body.append(svg);
}
const probe = Object.assign(document.createElement('canvas'), { width: 16, height: 9 });
/** The gamma step that brings this frame near `BRIGHT` (0: none). */
function lightStep(c: HTMLCanvasElement) {
  const p = probe.getContext('2d', { willReadFrequently: true })!;
  p.drawImage(c, 0, 0, 16, 9);
  const d = p.getImageData(0, 0, 16, 9).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  const mean = Math.max(0.01, sum / (d.length / 4) / 255);
  const want = Math.log(BRIGHT) / Math.log(mean); // the exponent that takes the mean to BRIGHT
  const i = GAMMAS.findIndex(g => g <= want);
  return i < 0 ? GAMMAS.length - 1 : i;
}
/** Draws the scene's frame lifted by step `i`. */
function drawLit(g: CanvasRenderingContext2D, c: HTMLCanvasElement, i: number, w: number, h: number) {
  g.filter = i ? `url(#movie-light-${i})` : 'none';
  g.drawImage(c, 0, 0, w, h);
  g.filter = 'none';
}

/** WebM always; MP4 when this browser records it. */
export function formats() {
  if (typeof MediaRecorder === 'undefined') return [];
  const pick = (types: string[]) => types.find(t => MediaRecorder.isTypeSupported(t));
  return [
    { id: 'webm', name: 'WebM', type: pick(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) },
    { id: 'mp4', name: 'MP4', type: pick(['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']) },
  ].filter((f): f is { id: string; name: string; type: string } => !!f.type);
}

/**
 * Waits at least `min` frames of the scene and until `ready` (or `max` frames), then runs `draw` on that frame, while its canvas
 * still holds the picture.
 */
function grab(scene: Scene3D, min: number, max: number, ready: () => boolean, draw: (c: HTMLCanvasElement) => void, abort: AbortSignal) {
  return new Promise<void>(resolve => {
    let k = 0;
    const done = () => { scene.onFrame = null; resolve(); };
    abort.addEventListener('abort', done, { once: true });
    scene.onFrame = c => { if (++k >= min && (ready() || k >= max)) { draw(c); done(); } };
  });
}

/** Text in lines that fit `width`, at most `max` lines (the last one cut with «…»). */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width || !line) { line = next; continue; }
    lines.push(line);
    line = word;
    if (lines.length === max) break;
  }
  if (lines.length < max && line) lines.push(line);
  else if (line && lines.length === max) {
    let l = lines[max - 1];
    while (l && g.measureText(`${l}…`).width > width) l = l.slice(0, -1);
    lines[max - 1] = `${l.trimEnd()}…`;
  }
  return lines;
}

const names = (list: string[]) => list.length <= 1 ? list.join('') : list.length > 6 ? `${list.slice(0, 5).join(', ')} and ${list.length - 5} more` : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
const dateOf = (t: number) => new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** The subtitle of a take: who speaks and what (a roll, a poll, a file, a system line in italics). */
function subtitle(v: View, take: Take, index: number) {
  const m = v.messages[index];
  if (!m) return null;
  const who = m.roll?.by.name ?? (m.system ? '' : m.author.name);
  const cut = (t: string) => (t.length > SUBTITLE ? `${t.slice(0, SUBTITLE - 1)}…` : t);
  if (take.kind === 'line' || take.kind === 'roll') return { who: take.kind === 'roll' ? who : '', text: cut(m.text), color: authorColor(v, take.who), italic: take.kind === 'line' };
  const poll = take.kind === 'poll' ? v.polls.find(p => p.message === m.n) : undefined;
  const text = poll ? `Poll: ${poll.question} · ${poll.options.join(' · ')}`
    : [plain(m.text), ...m.attachments.map(a => `📎 ${a.name}`)].filter(Boolean).join(' ') || (take.kind === 'board' ? 'Drew on the board' : take.kind === 'diagram' ? 'Shared a diagram' : '…');
  return { who, text: cut(text), color: authorColor(v, take.who), italic: false };
}

/** «Make a movie»: asks the size and the format, records, and saves the file. */
export async function makeMovie(st: Studio) {
  const scene = st.scene(), v = st.view(), player = st.player;
  const kinds = formats();
  if (!scene || !kinds.length || !player.timeline.takes.length) {
    notice(!kinds.length ? 'This browser cannot record video.' : 'The movie needs the 3D scene.', { bad: true });
    return;
  }
  const dialog = $<HTMLDialogElement>('#movie-dialog'), form = $<HTMLFormElement>('#movie-form');
  const seconds = TITLE + player.timeline.total + CREDITS;
  $('#movie-format').innerHTML = kinds.map(f => `<option value="${f.id}">${f.name}</option>`).join('');
  const paintText = () => {
    const size = SIZES[(form.elements.namedItem('size') as HTMLSelectElement).value];
    $('#movie-text').textContent = `${player.timeline.takes.length} messages condensed into a ${clock(seconds)} film, about ${Math.max(1, Math.round(seconds * (size.bits + 128_000) / 8 / 1024 / 1024))} MB. It plays in the scene while it records.`;
  };
  form.addEventListener('change', paintText);
  paintText();
  dialog.returnValue = '';
  dialog.showModal();
  await new Promise(r => dialog.addEventListener('close', r, { once: true }));
  form.removeEventListener('change', paintText);
  if (dialog.returnValue !== 'yes') return;
  const size = SIZES[(form.elements.namedItem('size') as HTMLSelectElement).value] ?? SIZES[720];
  const kind = kinds.find(f => f.id === (form.elements.namedItem('format') as HTMLSelectElement).value) ?? kinds[0];

  const { w: W, h: H } = size, s = W / 1280;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d')!;
  const stream = out.captureStream(FPS);
  const sound = soundStream();
  sound?.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const recorder = new MediaRecorder(stream, { mimeType: kind.type, videoBitsPerSecond: size.bits, audioBitsPerSecond: 128_000 });
  // Chunks of a second: the browser can keep big Blobs on disk, so a long film does not fill the memory.
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { recorder.onstop = r; });
  const end = new AbortController();
  const crt = scene.crt;
  scene.crt = true; // the movie has the tube
  scene.record({ w: W, h: H });
  player.lock(true);
  $('#tl-record').hidden = false;
  document.documentElement.classList.add('recording');

  let phase: 'title' | 'play' | 'credits' = 'title', clockAt = 0, mt = 0, creditsAt = 0, cancelled = false;
  /** The light step now; it moves one step every 15 frames toward what the picture needs, so cuts do not flash. */
  let light = 0, frames = 0;
  lightFilters();
  /** The recorded length: wall time since the start, without the pauses (the file's duration). */
  let startedAt = 0, pausedAt = 0, paused = 0;
  const shown: { text: string; until: number }[] = [];
  const offEvents = player.on(e => {
    if (e.type === 'end' && phase === 'play') { phase = 'credits'; creditsAt = mt; }
    if (e.type === 'beat' && phase === 'play') {
      const b = e.beat;
      if (b.kind === 'react') {
        const who = v.participants.find(p => p.id === b.who)?.name;
        if (who) shown.push({ text: `${b.emoji} ${who}`, until: mt + 2.6 });
      } else {
        const p = st.view().polls.find(x => x.id === b.poll);
        if (p) shown.push({ text: `🗳️ Poll closed · ${pollResultText({ ...p, open: false })}`, until: mt + 3.2 });
      }
    }
  });
  const progress = $<HTMLProgressElement>('#tl-progress'), status = $('#tl-record-text');
  const paintProgress = (text?: string) => {
    progress.value = Math.min(1, mt / seconds);
    status.textContent = text ?? `Recording ${clock(mt)} of ${clock(seconds)}`;
  };
  const cancel = () => { cancelled = true; end.abort(); };
  $('#tl-cancel').addEventListener('click', cancel, { signal: end.signal });
  // A tab in the background stops drawing: the recording pauses with it, and says so.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (recorder.state === 'recording') { recorder.pause(); pausedAt = performance.now(); }
      paintProgress('Paused: bring this tab back to keep recording');
    } else if (recorder.state === 'paused') {
      recorder.resume();
      paused += performance.now() - pausedAt;
      notice('The tab was in the background: the recording paused and goes on now.');
    }
  }, { signal: end.signal });

  const v0 = st.view();
  const cast = v0.participants.map(p => ({ name: p.name, role: p.type === 'agent' ? (p.provider && p.provider !== 'other' ? `${PROVIDERS[p.provider].name} agent` : 'agent') : 'person', lines: v0.messages.filter(m => !m.system && m.author.id === p.id).length, color: authorColor(v0, p.id) }));
  const minutes = Math.max(1, Math.round(((v0.endedAt ?? v0.messages.at(-1)?.createdAt ?? Date.now()) - v0.createdAt) / 60_000));

  const center = (text: string, y: number, font: string, color: string, max = W * 0.86) => {
    g.font = font; g.fillStyle = color; g.textAlign = 'center';
    g.fillText(wrap(g, text, max, 1)[0] ?? '', W / 2, y);
  };
  const shade = (alpha: number) => { g.fillStyle = `rgba(8, 9, 18, ${alpha})`; g.fillRect(0, 0, W, H); };

  function draw(c: HTMLCanvasElement) {
    const now = performance.now() / 1000;
    mt += clockAt ? Math.min(0.1, now - clockAt) : 0;
    clockAt = now;
    if (frames++ % 15 === 0) { const want = lightStep(c); light += Math.sign(want - light); }
    drawLit(g, c, light, W, H);
    if (phase === 'title') {
      const fade = Math.min(1, mt / 0.5, (TITLE - mt) / 0.6);
      g.globalAlpha = Math.max(0, fade);
      shade(0.66);
      center(`A conversation in the ${SCENE_NAMES[v0.scene]}`.toUpperCase(), H * 0.34, `700 ${Math.round(18 * s)}px ${FONT}`, '#ffcd75');
      center(v0.title, H * 0.47, `700 ${Math.round(58 * s)}px ${FONT}`, '#f4f4f4');
      center(`${dateOf(v0.createdAt)} · ${duration(minutes)}`, H * 0.57, `400 ${Math.round(22 * s)}px ${FONT}`, '#94b0c2');
      center(`With ${names(cast.map(p => p.name))}`, H * 0.65, `400 ${Math.round(22 * s)}px ${FONT}`, '#f4f4f4');
      g.globalAlpha = 1;
      if (mt >= TITLE) { phase = 'play'; player.playFrom(0, 1); }
    } else if (phase === 'play') {
      const k = player.index, take = player.timeline.takes[k];
      if (take && player.position < take.at + take.dur) {
        const sub = subtitle(st.view(), take, k);
        if (sub) {
          const pad = 18 * s, width = W * 0.8, size = Math.round(26 * s), lineH = size * 1.32;
          g.font = `${sub.italic ? 'italic ' : ''}400 ${size}px ${FONT}`;
          const lines = wrap(g, sub.text, width - pad * 2, 3);
          const head = sub.who ? lineH : 0, boxH = head + lines.length * lineH + pad * 1.4, x = (W - width) / 2, y = H - boxH - 34 * s;
          g.fillStyle = 'rgba(10, 11, 22, 0.78)'; g.fillRect(x, y, width, boxH);
          g.fillStyle = sub.color; g.fillRect(x, y, 5 * s, boxH);
          g.textAlign = 'left'; g.textBaseline = 'top';
          if (sub.who) { g.font = `700 ${Math.round(22 * s)}px ${FONT}`; g.fillStyle = sub.color; g.fillText(sub.who, x + pad, y + pad * 0.7); }
          g.font = `${sub.italic ? 'italic ' : ''}400 ${size}px ${FONT}`; g.fillStyle = sub.italic ? '#94b0c2' : '#f4f4f4';
          lines.forEach((l, i) => g.fillText(l, x + pad, y + pad * 0.7 + head + i * lineH));
          g.textBaseline = 'alphabetic';
        }
      }
      // Reactions and poll results: small chips at the top right.
      let y = 24 * s;
      for (const chip of shown.filter(c => c.until > mt).slice(-4)) {
        g.font = `700 ${Math.round(20 * s)}px ${FONT}`;
        const w = g.measureText(chip.text).width + 24 * s;
        g.fillStyle = 'rgba(10, 11, 22, 0.78)'; g.fillRect(W - w - 24 * s, y, w, 36 * s);
        g.fillStyle = '#f4f4f4'; g.textAlign = 'left'; g.fillText(chip.text, W - w - 12 * s, y + 25 * s);
        y += 44 * s;
      }
    } else {
      const t = mt - creditsAt, fade = Math.min(1, t / 0.6, (CREDITS - t) / 0.5);
      g.globalAlpha = Math.max(0, fade);
      shade(0.8);
      center('CAST', H * 0.2, `700 ${Math.round(20 * s)}px ${FONT}`, '#ffcd75');
      const rows = cast.slice(0, 12), cols = rows.length > 6 ? 2 : 1, perCol = Math.ceil(rows.length / cols);
      rows.forEach((p, i) => {
        const col = Math.floor(i / perCol), x = cols === 1 ? W / 2 : W * (col ? 0.7 : 0.3), y = H * 0.3 + (i % perCol) * 50 * s;
        g.textAlign = 'center';
        g.font = `700 ${Math.round(24 * s)}px ${FONT}`; g.fillStyle = p.color; g.fillText(p.name, x, y);
        g.font = `400 ${Math.round(16 * s)}px ${FONT}`; g.fillStyle = '#94b0c2'; g.fillText(`${p.role} · ${p.lines} line${p.lines === 1 ? '' : 's'}`, x, y + 20 * s);
      });
      center(`Filmed in the ${SCENE_NAMES[v0.scene]} · ${dateOf(v0.createdAt)}`, H * 0.86, `400 ${Math.round(18 * s)}px ${FONT}`, '#94b0c2');
      center('Made with Cozy Rooms', H * 0.91, `700 ${Math.round(18 * s)}px ${FONT}`, '#f4f4f4');
      g.globalAlpha = 1;
      if (t >= CREDITS) end.abort();
    }
    paintProgress();
  }

  player.seek(0);
  player.pause();
  recorder.start(1000);
  startedAt = performance.now();
  scene.onFrame = draw;
  await new Promise(r => end.signal.addEventListener('abort', r, { once: true }));
  scene.onFrame = null;
  const length = performance.now() - startedAt - paused;
  if (recorder.state !== 'inactive') recorder.stop();
  await stopped;
  offEvents();
  sound?.stop();
  stream.getTracks().forEach(t => t.stop());
  scene.crt = crt;
  scene.record(null);
  player.lock(false);
  player.toLive();
  $('#tl-record').hidden = true;
  document.documentElement.classList.remove('recording');
  if (cancelled) { notice('Recording cancelled.'); return; }
  const raw = new Blob(chunks, { type: kind.type.split(';')[0] });
  const blob = kind.id === 'webm' ? await withDuration(raw, length) : raw;
  save(blob, `${safe(v0.title)}.${kind.id}`);
  notice(`Saved the movie: ${clock(mt)}, ${(blob.size / 1024 / 1024).toFixed(1)} MB.`);
  Object.assign(window, { __movie: { seconds: Math.round(mt * 10) / 10, bytes: blob.size, type: blob.type } }); // for checking
}

/** «Storyboard»: one JPEG per take, filmed with its proposed shot, and storyboard.md, in a ZIP. */
export async function exportStoryboard(st: Studio) {
  const scene = st.scene(), player = st.player, v = st.view(), tl = player.timeline;
  if (!scene || !tl.takes.length) { notice('The storyboard needs the 3D scene.', { bad: true }); return; }
  // 640 × 360 JPEG: the CRT has 240 rows, so it loses nothing next to a bigger PNG, at a sixth of the weight.
  const W = 640, H = 360;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d')!;
  const end = new AbortController();
  const crt = scene.crt;
  scene.crt = true;
  scene.record({ w: W, h: H });
  player.lock(true);
  player.instant = true;
  lightFilters();
  $('#tl-record').hidden = false;
  document.documentElement.classList.add('recording');
  $('#tl-cancel').addEventListener('click', () => end.abort(), { signal: end.signal });
  const progress = $<HTMLProgressElement>('#tl-progress'), status = $('#tl-record-text');
  const files = [], md = [
    `# Storyboard · ${v.title}`, '',
    `${dateOf(v.createdAt)} · ${tl.takes.length} takes · ${clock(tl.total)} condensed · ${SCENE_NAMES[v.scene]}`, '',
    'Each take lasts about what its message takes to read; the silences are cut. The shot is the proposed one; when the camera could not film it, the take says how it was filmed.', '',
  ];
  const pad = (i: number) => String(i + 1).padStart(3, '0');
  for (const [i, take] of tl.takes.entries()) {
    if (end.signal.aborted) break;
    progress.value = i / tl.takes.length;
    status.textContent = `Filming take ${i + 1} of ${tl.takes.length}${document.hidden ? ' · paused: bring this tab back' : ''}`;
    player.seek(take.at + Math.min(1, take.dur / 2));
    player.pause();
    // The camera cuts at once; a few frames let the speaker turn and a file's card load on the screen.
    let filmed: Shot | undefined;
    // The camera cuts as soon as it finds a take of that shot (the speaker may still be turning): up to 1.5 s.
    const ready = () => (take.shot === 'screen' ? scene.shotType === 'screen' : scene.performance.shot?.startsWith(`plan|${take.n}`) ?? false);
    await grab(scene, take.shot === 'screen' ? 40 : 12, 90, ready, c => { drawLit(g, c, lightStep(c), W, H); filmed = FILMED[scene.shotType ?? '']; }, end.signal);
    if (end.signal.aborted) break;
    const blob = await new Promise<Blob | null>(r => out.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) continue;
    files.push(entry(`takes/${pad(i)}.jpg`, new Uint8Array(await blob.arrayBuffer())));
    const sub = subtitle(v, take, i);
    md.push(
      `## Take ${i + 1} · ${clock(take.at)} · ${SHOT_NAMES[take.shot]}${filmed && filmed !== take.shot ? ` (filmed as ${SHOT_NAMES[filmed].toLowerCase()})` : ''}`, '',
      `${sub?.who ? `**${sub.who}**` : '*Room*'} · message ${take.n} · ${take.dur.toFixed(1)} s`, '',
      ...(sub ? [`> ${sub.text.replace(/\n/g, ' ')}`, ''] : []),
      `![Take ${i + 1}](takes/${pad(i)}.jpg)`, '',
    );
  }
  scene.onFrame = null;
  scene.crt = crt;
  scene.record(null);
  player.instant = false;
  player.lock(false);
  player.toLive();
  $('#tl-record').hidden = true;
  document.documentElement.classList.remove('recording');
  const cancelled = end.signal.aborted;
  end.abort();
  if (cancelled) { notice('Storyboard cancelled.'); return; }
  save(zip([entry('storyboard.md', new TextEncoder().encode(md.join('\n'))), ...files]), `${safe(v.title)} storyboard.zip`);
  notice(`Exported the storyboard: ${files.length} takes.`);
}
