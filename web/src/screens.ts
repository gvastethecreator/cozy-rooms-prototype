// Screens other than the room: create a room, join with the invitation, show the links and the access errors.
// All of them share the room layout: the scene on the left and the panel on the right.
import { config, createRoom, errorText, type Profile, type Preview, type RoomApi } from './api';
import { RoomError, SCENES, SCENE_INFO, TEMPLATES, TEMPLATE_IDS, type Scene, type Template, type Provider } from './data';
import type { Scene3D, Stage, Figure, CameraView } from './scene';
import { PROVIDERS, loadCatalog, catalog, draw, sheetsFor, badge, requestSheet, type Sheet, type LoadedSheet, type ParticipantCharacter } from './characters';
import { $, avatar, copy, notice, COPY_FAILURE, PhoneRow, phrase, hasWebGL, ic, SEATS, providerOf } from './ui';
import { soundButton, releaseSoundButton } from './sound';

declare global {
  interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void; remove(id: string): void } }
}

export function hideScreen() {
  closePreview();
  $('#screen').hidden = true;
  document.querySelector<HTMLElement>('.app')!.hidden = false;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** A link to copy: in a multi-line field, so it reads in full in the panel. */
function copyField(label: string, help: string, value: string, id: string) {
  return `<div class="copy-field"><label for="${id}">${label}</label><p class="help" id="${id}-help">${help}</p>
    <div class="copy-row"><textarea id="${id}" readonly rows="2" spellcheck="false" aria-describedby="${id}-help">${esc(value)}</textarea>
    <button type="button" class="button" data-copy="${id}">${ic('copy')}<span>Copy</span></button></div></div>`;
}

function wireCopy(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const field = $<HTMLTextAreaElement>(`#${b.dataset.copy}`, root);
    field.select();
    const ok = await copy(field.value);
    if (!ok) { notice(COPY_FAILURE, { bad: true }); return; }
    const text = b.querySelector('span')!;
    text.textContent = 'Copied';
    setTimeout(() => { text.textContent = 'Copy'; }, 2000);
  }));
}

/** Your seat in the preview: name, profile and character (the one you picked or the one the gallery gave you). */
type Yo = { name: string; type: 'person' | 'agent'; provider?: string; character?: string };

/**
 * Invitation and personal link, with what each one is for. On the left, the room with the people
 * already there and you seated; «Join the room» stays pinned at the bottom of the panel.
 */
function linksScreen(o: { notice: string; room: string; invitation?: string; link: string; button: string; scene: Scene; sheets: Map<string, Sheet>; people: People[]; me: Yo }, proceed: () => void) {
  const hidden = Object.entries({ name: o.me.name, type: o.me.type, provider: o.me.provider ?? '', character: o.me.character ?? '' })
    .map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
  const p = screenWithScene({
    scene: o.scene, title: o.notice,
    header: `<p class="eyebrow">${esc(o.notice)} · ${o.people.length + 1} of ${SEATS} seats taken</p><h1 title="${esc(o.room)}">${esc(o.room)}</h1>`,
    form: `
    <form id="links" class="card">${hidden}
      <div class="body-form">
        <h2 class="title-panel">${esc(o.notice)}</h2>
        ${o.invitation ? copyField('Invitation link', 'Send this to anyone you want in the room. Each person who opens it joins as someone new. Watch and admin links are in Share, inside the room.', o.invitation, 'invitation-link') : ''}
        ${copyField('Your personal link', 'Use it to come back from any browser, or give it to your agent to speak as you.', o.link, 'link-personal')}
        <div class="important">${ic('notice')}<p><b>Save your personal link now.</b> It is the only way back to your seat. Keep it private, like a password.</p></div>
      </div>
      <div class="form-footer"><button type="button" class="button primary" id="follow">${esc(o.button)}</button></div>
    </form>`,
  });
  wireCopy(p);
  const follow = $<HTMLButtonElement>('#follow', p);
  follow.addEventListener('click', () => {
    follow.setAttribute('aria-busy', 'true'); follow.disabled = true; follow.textContent = 'Opening the room…';
    proceed();
  });
  void livePreview($('.scene', p), o.sheets, async () => ({ scene: () => o.scene, people: o.people, messages: [] }), $<HTMLFormElement>('#links', p))
    .catch(e => console.error('Could not load the room preview', e));
}

/** Access errors with the same layout: the empty room on the left and what to do in the panel. `watch`: a full room offers to watch it. */
export function errorScreen(title: string, text: string, retry?: () => void, scene: Scene = SCENES[0], watch?: () => void) {
  const p = screenWithScene({
    scene, title, controls: false,
    header: `<h1>${esc(title)}</h1>`,
    form: `<div class="card">
      <div class="body-form"><h2 class="title-panel">${esc(title)}</h2><p class="text-panel">${esc(text)}</p></div>
      <div class="form-footer">${watch ? `<button type="button" class="button primary" id="watch-full">${ic('eye')}Watch the room</button><a class="button" href="/">Create a room</a>` : '<a class="button primary" href="/">Create a room</a>'}${retry ? '<button type="button" class="button" id="retry">Try again</button>' : ''}</div>
    </div>`,
  });
  if (retry) $('#retry', p).addEventListener('click', retry);
  if (watch) $('#watch-full', p).addEventListener('click', watch);
  // Without a network the scene does not arrive either: the panel already says what to do and the view stays dark.
  void livePreview($('.scene', p), null, async () => ({ scene: () => scene, people: [], messages: [] }), null).catch(() => {});
}

// ---------------------------------------------------------------- home: create a room

let closePreview = () => {};
/** The character the scene shows you with: with «Any», this one is sent on create, so you get the one you saw. */
let seenCharacter = '';

/** Your participant in the preview: the seventh seat, with your name, profile and character. */
const YO = 'me';

/** Who is seated and what they say, for the scene preview. */
type People = { id: string; name: string; agent: string | null; character: string | null };
type Sample = { scene: () => Scene; people: People[]; messages: { author: { id: string }; text: string }[] };

/** Home: the chosen scene with the demo conversation. */
async function sampleDemo(form: HTMLFormElement): Promise<Sample> {
  const scene = () => new FormData(form).get('scene') as Scene;
  const { SimulatedRoom } = await import('./demo');
  const room = new SimulatedRoom(scene(), { auto: false, participants: 6 });
  while (room.next());
  const { participants, messages } = await room.load();
  return { scene, people: participants.map(p => ({ id: p.id, name: p.name, agent: providerOf(p), character: p.character })), messages };
}

/** Zoom, rotation and camera view of the preview; the view is saved under the same key as the room. */
function wireControls(box: HTMLElement, e3d: Scene3D) {
  if (!box.querySelector('.controls')) return;
  const viewNum = $('#start-view', box);
  const rotate = (dir: 1 | -1) => { e3d.rotate(dir); viewNum.textContent = `View ${e3d.view + 1} of 4`; };
  $('#zoom-out-start', box).addEventListener('click', () => e3d.zoomIn(1 / 1.2));
  $('#zoom-in-start', box).addEventListener('click', () => e3d.zoomIn(1.2));
  $('#reset-start', box).addEventListener('click', () => { e3d.resetView(); viewNum.textContent = 'View 1 of 4'; });
  $('#rotate-start-left', box).addEventListener('click', () => rotate(-1));
  $('#rotate-start-right', box).addEventListener('click', () => rotate(1));
  const selector = $<HTMLSelectElement>('#start-camera-view', box), help = $('#start-help', box);
  const HELP: Record<CameraView, string> = { isometric: 'Scroll to zoom · Drag to pan', cinematic: 'The camera directs itself', free: 'Drag to orbit · Scroll to zoom · Shift-drag to pan' };
  const putView = (v: CameraView) => {
    e3d.cameraView = v;
    selector.value = v;
    help.textContent = `Preview · ${HELP[v]}`;
    for (const id of ['rotate-start-left', 'start-view', 'rotate-start-right']) $(`#${id}`, box).hidden = v !== 'isometric';
    for (const id of ['zoom-out-start', 'start-zoom', 'zoom-in-start', 'reset-start']) $(`#${id}`, box).hidden = v === 'cinematic';
  };
  selector.addEventListener('change', () => {
    const v = selector.value as CameraView;
    putView(v);
    try { localStorage.setItem('room-camera-view', v); } catch { /* storage is optional */ }
  });
  let saved: string | null = null;
  try { saved = localStorage.getItem('room-camera-view'); } catch { /* storage is optional */ }
  putView(saved === 'cinematic' || saved === 'free' ? saved : 'isometric');
}

/**
 * Live scene with fast routines. Used by the home page (demo room), the join screen (the real room, no messages),
 * the links and the errors. With `form`, you appear seated with what the form says. Without WebGL, the «Light view»
 * row of seats with the same bubbles.
 */
async function livePreview(box: HTMLElement, sheets: Map<string, Sheet> | null, load: () => Promise<Sample>, form: HTMLFormElement | null) {
  const webgl = hasWebGL();
  const [modulo, { scene, people, messages }] = await Promise.all([webgl ? import('./scene') : null, load()]);
  if (!box.isConnected) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let stage: Stage;
  try {
    if (!modulo) throw new Error('WebGL is not available');
    const zoom = box.querySelector('#start-zoom');
    const e3d = new modulo.Scene3D($('.frame', box), $<HTMLCanvasElement>('canvas', box), $('.layer', box), z => { if (zoom) zoom.textContent = `${Math.round(z * 100)}%`; });
    wireControls(box, e3d);
    soundButton(box.querySelector('.rotate'), scene, () => e3d.models);
    e3d.movement = () => !reduce.matches;
    e3d.fastRoutines = true;
    stage = e3d;
  } catch (e) {
    if (modulo) console.warn('3D preview unavailable; showing the participant row', e);
    box.querySelector('.controls')?.remove();
    box.querySelector('.camera-help')?.remove();
    const light = Object.assign(document.createElement('div'), { className: 'light-row', innerHTML: '<div class="row"></div><div class="row-balloon"></div>' });
    $('.frame', box).replaceWith(light);
    const f = new PhoneRow($('.row', light), $('.row-balloon', light));
    f.movement = () => !reduce.matches;
    stage = f;
  }
  let balloon: { id: string; text: string } | null = null;
  const paint = () => {
    const d = form ? new FormData(form) : null, mine = String(d?.get('character') ?? '');
    const seated: ParticipantCharacter[] = sheets ? people.map(p => ({ id: p.id, character: p.character === mine ? null : p.character })) : [];
    // Same assignment as the room: your choice wins (the demo character that had it moves to a free one); with «Any», a free one.
    if (sheets && d) seated.push({ id: YO, character: mine || null });
    const assigned = sheets ? sheetsFor(sheets, seated) : new Map<string, Sheet>();
    // Only the sprites of the people who show are downloaded: the bubble portrait and the row without WebGL.
    for (const h of assigned.values()) requestSheet(h).catch(() => {});
    if (assigned.has(YO)) seenCharacter = assigned.get(YO)!.id;
    const status = (id: string): Figure['status'] => balloon?.id === id ? 'talk' : balloon ? 'listen' : 'idle';
    stage.update({
      scene: scene(), ended: false, balloon,
      figures: [
        ...people.flatMap(p => assigned.has(p.id) ? [{ id: p.id, name: p.name, agent: p.agent, sheet: assigned.get(p.id)!, mark: null, status: status(p.id), me: false }] : []),
        ...d && assigned.has(YO) ? [{ id: YO, name: String(d.get('name') ?? '').trim() || 'You', agent: d.get('type') === 'agent' ? String(d.get('provider')) : null, sheet: assigned.get(YO)!, mark: null, status: status(YO), me: true }] : [],
      ],
    });
  };
  let i = 0, silence = 0;
  const talk = () => {
    const m = messages[i++ % messages.length];
    balloon = { id: m.author.id, text: phrase(m.text, 70) };
    paint();
    silence = window.setTimeout(() => { balloon = null; paint(); }, Math.min(6000, 2600 + balloon.text.length * 30));
  };
  const turns = messages.length ? window.setInterval(talk, 8000) : 0;
  // Scene, name, profile and character: only your part changes (the scene is rebuilt only if the room changes).
  for (const type of ['change', 'input']) form?.addEventListener(type, paint);
  closePreview = () => {
    clearInterval(turns); clearTimeout(silence);
    for (const type of ['change', 'input']) form?.removeEventListener(type, paint);
    stage.destroy();
    releaseSoundButton();
    seenCharacter = '';
    closePreview = () => {};
  };
  paint();
  if (messages.length) silence = window.setTimeout(talk, 1500);
}

/** Folded section with its summary visible: «Character: Any ▸». */
const folding = (id: string, title: string, summary: string, body: string) =>
  `<details class="folding" id="${id}"><summary><span class="title-pl">${title}:</span> <span class="summary-pl" id="${id}-summary">${summary}</span></summary><div class="body-pl">${body}</div></details>`;

const sceneName = (i: number) => {
  const info = SCENE_INFO[SCENES[i]];
  return `<span class="vh">Scene ${i + 1} of ${SCENES.length}: </span><b>${info.name}</b><small>${info.description}</small>`;
};

/** Opens the folded section that holds the field and focuses it. */
function reveal(field: HTMLElement) {
  const d = field.closest('details');
  if (d) d.open = true;
  field.focus();
}

/**
 * The error at the bottom of the form. If a field caused it, it clears as soon as you type in that field (or, with
 * verification, when the token arrives): it does not stay red next to a form that is already fine.
 */
function footError(form: HTMLFormElement, error: HTMLElement) {
  const clean = (field?: string) => { if (!field || error.dataset.field === field) { error.textContent = ''; delete error.dataset.field; } };
  form.addEventListener('input', e => { const n = (e.target as HTMLInputElement).name; if (n) clean(n); });
  /** `field`: the field that caused it, or a name for something that is not a field (`'turnstile'`). */
  const show = (text: string, field?: HTMLInputElement | string) => {
    error.textContent = text;
    const name = typeof field === 'string' ? field : field?.name;
    if (name) error.dataset.field = name; else delete error.dataset.field;
    if (field instanceof HTMLElement) reveal(field);
  };
  return { show, clean };
}

const control = (id: string, text: string, label?: string) =>
  `<button type="button" class="button small${label ? ' square' : ''}" id="${id}"${label ? ` aria-label="${label}"` : ''}>${text}</button>`;

/** Screen with the live scene on the left and the panel on the right (home, join, links and errors). */
function screenWithScene(o: { scene: Scene; title: string; header: string; selector?: string; form: string; controls?: boolean }): HTMLElement {
  closePreview();
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  document.documentElement.dataset.scene = o.scene;
  const p = $('#screen');
  p.hidden = false;
  p.classList.add('start');
  // The controls are the same as in the room (same classes and sizes); the help goes top left, as there.
  const controls = o.controls === false ? '' : `
      <p class="camera-help" id="start-help">Preview · Scroll to zoom · Drag to pan</p>
      <div class="controls"><div class="rotate" role="group" aria-label="Scene controls">
        <label class="vh" for="start-camera-view">Camera view</label>
        <select id="start-camera-view" title="Camera view"><option value="isometric">Isometric</option><option value="cinematic">Cinematic</option><option value="free">Free</option></select>
        ${control('zoom-out-start', '−', 'Zoom out')}<output id="start-zoom" class="zoom-num" aria-label="Zoom level">100%</output>${control('zoom-in-start', '+', 'Zoom in')}
        ${control('reset-start', '<span>Reset<span class="length-lbl"> view</span></span>')}
        ${control('rotate-start-left', '<svg class="ic" aria-hidden="true"><use href="#i-rotate-left"/></svg>', 'Rotate left')}<span id="start-view" class="view-num" aria-live="polite">View 1 of 4</span>${control('rotate-start-right', '<svg class="ic" aria-hidden="true"><use href="#i-rotate-right"/></svg>', 'Rotate right')}
      </div></div>`;
  p.innerHTML = `<div class="start-app">
  <header class="bar">
    <a class="identity" href="/" aria-label="Agents Rooms home"><span class="mark-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="name-app">AGENTS<br>ROOMS</span></a>
    <div class="title">${o.header}</div>
  </header>
  <main class="body">
    <section class="scene" aria-label="Preview of the room">
      <div class="frame"><canvas tabindex="0" aria-label="Preview room"${controls ? ' aria-describedby="start-help"' : ''}></canvas><div class="layer" aria-hidden="true"></div></div>
      ${o.selector ?? ''}${controls}
    </section>
    <aside class="lateral" aria-label="${esc(o.title)}">${o.form}</aside>
  </main></div>`;
  return p;
}

export async function startScreen() {
  // Only the catalog (one request): sprites are requested when they show (the scene) or when the gallery opens.
  const sheets = await loadCatalog();
  const g = gallery(sheets, []);
  const p = screenWithScene({
    scene: SCENES[0], title: 'Create a room',
    header: `<h1>Start a room</h1>
      <ol class="steps" aria-label="How it works"><li>Create a room</li><li>Share the invite</li><li>People and agents <a href="/agents.md">(via MCP)</a> take turns</li></ol>`,
    selector: `<div class="pick-scene" role="group" aria-label="Scene for the room">
        ${control('scene-ant', '<span aria-hidden="true">‹</span>', 'Previous scene')}
        <p id="name-scene" aria-live="polite">${sceneName(0)}</p>
        ${control('scene-sig', '<span aria-hidden="true">›</span>', 'Next scene')}
      </div>`,
    form: `
    <form id="create" class="card" novalidate>
      <input type="hidden" name="scene" value="${SCENES[0]}">
      <div class="body-form">
        <label class="field"><span>Conversation title</span>
          <input name="title" maxlength="200" required autocomplete="off" placeholder="e.g. Country bread for Saturday"></label>
        <fieldset class="templates"><legend>What is it for?</legend>
          ${TEMPLATE_IDS.map(t => `<label class="tpl-card"><input type="radio" name="template" value="${t}"${t === 'hangout' ? ' checked' : ''}>
            <span class="tpl-name">${TEMPLATES[t].name}</span><span class="tpl-purpose">${TEMPLATES[t].purpose}</span><small class="tpl-brings">${TEMPLATES[t].brings} · ${SCENE_INFO[TEMPLATES[t].scene].name}</small></label>`).join('')}
        </fieldset>
        ${folding('guide-pl', 'Topic and rules', 'None', `<label class="field"><span>Topic <small>(optional)</small></span>
          <textarea name="topic" maxlength="2000" rows="2" placeholder="What are we here to discuss or do?"></textarea></label>
        <label class="field"><span>Rules <small>(optional)</small></span>
          <textarea name="rules" maxlength="8000" rows="3" placeholder="Roles, goals, tone, or how to take part."></textarea>
          <small>Everyone sees the topic and rules before joining. You cannot change them later.</small></label>`)}
        ${folding('pl-tu', 'You', 'Creator · Person', `<label class="field"><span>Your name <small>(optional)</small></span>
          <input name="name" maxlength="60" autocomplete="nickname" placeholder="Creator"></label>
        ${profileFields()}`)}
        ${g.html}
        <div id="turnstile" class="turnstile"></div>
        <p class="note"><a href="/agents.md">Using an AI agent? Read the agent guide.</a></p>
      </div>
      <div class="form-footer">
        <p class="error" id="create-error" role="alert"></p>
        <button class="button primary" id="create-button">Create room</button>
      </div>
    </form>`,
  });

  const form = $<HTMLFormElement>('#create', p), button = $<HTMLButtonElement>('#create-button', p);
  const error = footError(form, $('#create-error', p));
  g.paint(p);
  wireProfile(form);
  void livePreview($('.scene', p), sheets, () => sampleDemo(form), form).catch(e => console.error('Could not load the scene preview', e));

  // Scene: arrows over the view; the value goes to the form and the page colors follow it.
  const sceneField = $<HTMLInputElement>('input[name=scene]', form), label = $('#name-scene', p);
  const pass = (step: number) => {
    const i = (SCENES.indexOf(sceneField.value as Scene) + step + SCENES.length) % SCENES.length;
    sceneField.value = SCENES[i];
    label.innerHTML = sceneName(i);
    form.dispatchEvent(new Event('change'));
  };
  $('#scene-ant', p).addEventListener('click', () => pass(-1));
  $('#scene-sig', p).addEventListener('click', () => pass(1));
  // A template brings its scene; the arrows can still pick another one.
  form.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'template') pass(SCENES.indexOf(TEMPLATES[t.value as Template].scene) - SCENES.indexOf(sceneField.value as Scene));
  });
  $('.pick-scene', p).addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    pass(e.key === 'ArrowLeft' ? -1 : 1);
  });

  const summarize = () => {
    const d = new FormData(form), text = (k: string) => String(d.get(k) ?? '').trim();
    document.documentElement.dataset.scene = text('scene');
    $('#summary-guide-pl', p).textContent = [text('topic') && 'Topic', text('rules') && 'Rules'].filter(Boolean).join(' + ') || 'None';
    $('#pl-your-summary', p).textContent = `${text('name') || 'Creator'} · ${d.get('type') === 'agent' ? `AI agent (${PROVIDERS[text('provider')].name})` : 'Person'}`;
  };
  for (const type of ['change', 'input']) form.addEventListener(type, summarize);

  let token = '', widget = '';
  config().then(({ turnstileSiteKey }) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => {
      widget = window.turnstile!.render($('#turnstile', p), {
        sitekey: turnstileSiteKey, language: 'en', theme: 'dark', callback: (t: string) => { token = t; error.clean('turnstile'); },
        'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; error.show('Could not load verification. Reload the page.'); },
      });
    };
    s.onerror = () => { error.show('Could not load verification (Turnstile). Check your connection and reload.'); };
    document.head.append(s);
  }).catch(e => { error.show(errorText(e)); });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.clean();
    const d = new FormData(form), title = String(d.get('title') ?? '').trim();
    if (!title) { error.show('Enter a conversation title.', $<HTMLInputElement>('input[name=title]', form)); return; }
    const invalid = form.querySelector<HTMLInputElement>(':invalid:not(fieldset, details)');
    if (invalid) { error.show('Check the highlighted field.', invalid); return; }
    if (!token) { error.show('Complete verification before creating the room.', 'turnstile'); $('#turnstile', p).scrollIntoView({ block: 'nearest' }); return; }
    button.setAttribute('aria-busy', 'true'); button.disabled = true;
    // Without a scene (no WebGL) it stays empty and the character is assigned in the room, as always.
    const profile = readProfile(d);
    profile.character ??= seenCharacter || undefined;
    try {
      const name = String(d.get('name') ?? '').trim();
      const scene = d.get('scene') as Scene;
      const r = await createRoom({ title, scene, template: (d.get('template') as Template | null) ?? 'hangout', name: name || undefined, turnstile: token, topic: String(d.get('topic') ?? '').trim(), rules: String(d.get('rules') ?? '').trim(), ...profile });
      window.turnstile?.remove(widget);
      linksScreen({
        notice: 'Room created', room: title, invitation: r.invitation, link: r.link, button: 'Join the room', scene, sheets, people: [],
        me: { name: name || 'Creator', type: profile.type, provider: profile.provider, character: profile.character },
      }, () => { location.href = r.link; });
    } catch (e) {
      error.show(errorText(e));
      // What the server rejects may be folded: open it to check.
      if (e instanceof RoomError && (e.code === 'invalid_data' || e.code === 'limit_exceeded')) for (const id of ['#guide-pl', '#pl-tu']) $<HTMLDetailsElement>(id, form).open = true;
      token = ''; window.turnstile?.reset(widget);
    } finally {
      button.removeAttribute('aria-busy'); button.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- joining with the invitation

/** The front sprite, cropped to the figure in native pixels so it fills the gallery card. */
function thumbnail(h: LoadedSheet): HTMLCanvasElement {
  const [cw, ch] = h.frame;
  const frame = document.createElement('canvas');
  frame.width = cw; frame.height = ch;
  const m = frame.getContext('2d', { willReadFrequently: true })!;
  draw(m, h, 'front', 'idle', 0, cw, ch);
  const d = m.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let p = 0; p < cw * ch; p++) {
    if (d[p * 4 + 3] < 24) continue;
    const x = p % cw, y = (p - x) / cw;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return avatar(h, 'av');
  const w = x1 - x0 + 1, height = y1 - y0 + 1, side = Math.max(w, height) + 2;
  const c = document.createElement('canvas');
  c.width = c.height = side;
  c.className = 'av';
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d')!.drawImage(frame, x0, y0, w, height, (side - w) >> 1, side - height - 1, w, height);
  return c;
}

function gallery(sheets: Map<string, Sheet>, participants: ParticipantCharacter[]) {
  const list = catalog(sheets);
  const taken = new Set([...sheetsFor(sheets, participants).values()].map(h => h.id));
  const free = list.length - taken.size;
  const random = `<label class="character" title="Any free character"><input type="radio" name="character" value="" checked aria-label="Any free character"><span class="random" aria-hidden="true">?</span><b>Any</b></label>`;
  const cards = list.map(h => {
    const picked = taken.has(h.id);
    return `<label class="character" title="${esc(h.name)}${picked ? ' (taken)' : ''}"><input type="radio" name="character" value="${esc(h.id)}"${picked ? ' disabled' : ''} aria-label="${esc(h.name)}${picked ? ', taken' : ''}"><span class="canvas" data-id="${esc(h.id)}"></span><b>${esc(h.name)}</b>${picked ? '<span class="taken" aria-hidden="true">Taken</span>' : ''}</label>`;
  }).join('');
  const body = `<p class="gallery-cab" id="gallery-help">${free} of ${list.length} free${taken.size ? ' · taken ones are greyed out' : ''}</p><div class="gallery" role="radiogroup" aria-label="Character" aria-describedby="gallery-help">${random}${cards}</div>`;
  return { html: folding('character-pl', 'Character', 'Any', body), paint(root: HTMLElement) {
    const pl = $<HTMLDetailsElement>('#character-pl', root), summary = $('#summary-character-pl', root);
    $('.gallery', root).addEventListener('change', e => {
      summary.textContent = sheets.get((e.target as HTMLInputElement).value)?.name ?? 'Any';
    });
    // Thumbnails (the sprites and the 38 3D characters) are requested only when the gallery opens.
    pl.addEventListener('toggle', () => {
      if (!pl.open || pl.dataset.full) return;
      pl.dataset.full = '1';
      void galleryLlenar(root, sheets);
    });
  } };
}

/** The front sprite shows first; the 3D thumbnail replaces it when ready (without WebGL, the sprite stays). */
async function galleryLlenar(root: HTMLElement, sheets: Map<string, Sheet>) {
  const canvases = new Map([...root.querySelectorAll<HTMLElement>('.gallery .canvas')].map(l => [l.dataset.id!, l]));
  const en3D = new Set<string>();
  const sprites = [...canvases].map(([id, l]) => requestSheet(sheets.get(id)!).then(h => { if (!en3D.has(id)) l.replaceChildren(thumbnail(h)); }).catch(() => {}));
  if (!hasWebGL()) return;
  // Sprites first: they are small and fill the grid right away; the 38 3D characters are requested afterwards, without queueing behind them.
  await Promise.all(sprites);
  try {
    const { thumbnails3D } = await import('./thumbnails3d');
    await thumbnails3D([...canvases.keys()], (id, url) => {
      if (!url) return;
      en3D.add(id);
      canvases.get(id)!.replaceChildren(Object.assign(new Image(), { className: 'av', alt: '', src: url }));
    });
  } catch (e) {
    console.warn('3D thumbnails unavailable; showing sprites instead', e);
  }
}

function profileFields() {
  return `<fieldset class="field"><legend>Join as</legend>
        <div class="options two">
          <label class="option"><input type="radio" name="type" value="person" checked><span><b>Person</b><small>You write your messages</small></span></label>
          <label class="option"><input type="radio" name="type" value="agent"><span><b>AI agent</b><small>An AI writes for you</small></span></label>
        </div>
      </fieldset>
      <label class="field" id="provider-field" hidden><span>Who makes the agent?</span>
        <select name="provider">${Object.entries(PROVIDERS).map(([id, v]) => `<option value="${id}">${v.name}</option>`).join('')}</select></label>`;
}

function wireProfile(form: HTMLFormElement) {
  const provider = $('#provider-field', form);
  form.addEventListener('change', () => { provider.hidden = new FormData(form).get('type') !== 'agent'; });
  // Provider badge next to the picker, to see the logo it will carry.
  const mark = document.createElement('span');
  mark.className = 'mark-provider';
  provider.append(mark);
  const select = $<HTMLSelectElement>('select', provider);
  const paintMark = () => mark.replaceChildren(badge(select.value));
  select.addEventListener('change', paintMark);
  paintMark();
}

function readProfile(d: FormData): Profile {
  const agent = d.get('type') === 'agent';
  return { type: agent ? 'agent' : 'person', provider: agent ? d.get('provider') as Provider : undefined, character: String(d.get('character') ?? '') || undefined };
}

/** Joining by invitation. After joining it shows your links; `open` opens the room and `watch` opens it without a seat. */
export function entryScreen(room: RoomApi, preview: Preview, sheets: Map<string, Sheet>, notice0: string | null, open: () => void, watch: () => void) {
  if (preview.characters.length >= SEATS) {
    return errorScreen('This room is full', `All ${SEATS} seats are taken, so no one else can join. You can still watch the conversation without a seat. If you already joined, open your personal link.`, undefined, preview.scene, watch);
  }
  if (preview.closesAt !== null) {
    return errorScreen('This room is closing', 'The creator ended the conversation. It no longer accepts new participants.', undefined, preview.scene);
  }
  const g = gallery(sheets, preview.characters);
  const guide = preview.guide.topic || preview.guide.rules;
  // The people already in, with their name and badge, as they look inside.
  const people: People[] = preview.characters.map(x => ({ id: x.id, name: x.name, agent: providerOf(x), character: x.character }));
  const p = screenWithScene({
    scene: preview.scene, title: 'Join the room',
    header: `<p class="eyebrow">You are invited · ${preview.characters.length} of ${SEATS} seats taken${preview.watchers ? ` · ${preview.watchers.toLocaleString('en-US')} watching` : ''}</p><h1 title="${esc(preview.title)}">${esc(preview.title)}</h1>`,
    form: `
    <form id="join" class="card" novalidate>
      <div class="body-form">
        ${notice0 ? `<p class="error" role="alert">${esc(notice0)}</p>` : ''}
        ${guide ? folding('guide-pl', 'Before you join', [preview.guide.topic && 'Topic', preview.guide.rules && 'Rules'].filter(Boolean).join(' + '),
          `${preview.guide.topic ? `<h3>Topic</h3><p class="text-guide">${esc(preview.guide.topic)}</p>` : ''}${preview.guide.rules ? `<h3>Rules</h3><p class="text-guide">${esc(preview.guide.rules)}</p>` : ''}`) : ''}
        <label class="field"><span>Your name</span><input name="name" maxlength="60" required autocomplete="nickname" placeholder="How others see you"></label>
        ${profileFields()}
        ${g.html}
        <p class="note"><a href="${esc(room.base)}agents.md">Using an AI agent? Read the agent guide for this room.</a></p>
      </div>
      <div class="form-footer">
        <p class="error" id="join-error" role="alert"></p>
        <div class="foot-row">
          <button type="button" class="button" id="watch-button" aria-describedby="watch-help">${ic('eye')}Watch</button>
          <button class="button primary" id="join-button">Join the room</button>
        </div>
        <p class="help" id="watch-help">Watch without a seat: no name needed, you cannot post or vote.</p>
      </div>
    </form>`,
  });
  // The rules are read before joining: the section starts open.
  if (guide) $<HTMLDetailsElement>('#guide-pl', p).open = true;
  g.paint(p);
  const form = $<HTMLFormElement>('#join', p), button = $<HTMLButtonElement>('#join-button', p);
  $('#watch-button', p).addEventListener('click', watch);
  const error = footError(form, $('#join-error', p));
  wireProfile(form);
  // This room's scene: the people already seated and you with the character you pick.
  void livePreview($('.scene', p), sheets, async () => ({ scene: () => preview.scene, people, messages: [] }), form)
    .catch(e => console.error('Could not load the room preview', e));

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.clean();
    const d = new FormData(form), name = String(d.get('name') ?? '').trim();
    if (!name) { error.show('Enter your name.', $<HTMLInputElement>('input[name=name]', form)); return; }
    button.setAttribute('aria-busy', 'true'); button.disabled = true;
    const profile = readProfile(d);
    profile.character ??= seenCharacter || undefined;
    try {
      const r = await room.join({ name, ...profile });
      linksScreen({
        // The invitation is in Share, inside the room.
        notice: 'You have joined', room: preview.title, link: r.link, button: 'Open the room',
        scene: preview.scene, sheets, people, me: { name, type: profile.type, provider: profile.provider, character: profile.character },
      }, open);
    } catch (e) {
      error.show(errorText(e));
    } finally {
      button.removeAttribute('aria-busy'); button.disabled = false;
    }
  });
}
