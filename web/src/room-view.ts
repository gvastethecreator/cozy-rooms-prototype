import { SCENES, historyMd, LIMITS, myTurn, quietAt, lastPost, SCENE_NAMES, presenceOf, TONES, TEMPLATES, TEMPLATE_IDS, type Scene, type Template, type Event, type Source, type Message, type View, type Poll } from './data';
import type { SimulatedRoom } from './demo';
import { RoomApi, errorText } from './api';
import { mountAlerts } from './alerts';
import { mentionSuggest } from './mentions-ui';
import { mountGame, initiativeTurn, plateOf } from './game-ui';
import type { Scene3D, Stage, SceneStatus, Mark, CameraView } from './scene';
import { sheetsFor, type Status, type Sheet } from './characters';
import { Voice, takeLine } from './voice';
import { errorScreen } from './screens';
import { connectShare, ask } from './share';
import { connectPreviews, scanPreviews, announceAttachment } from './preview';
import { mermaidOf } from './diagram';
import { summaryHTML, canWriteSummary, exportPlan, exportZip, ASK_ABOVE } from './summary';
import { megabytes } from '../../src/shared';
import { soundButton, closeSound, releaseSoundButton, sceneSound, charactersSound, turnSound, voiceBus, voiceVolume, putVoiceVolume } from './sound';
import { CRT_CONTROLS, INITIAL_CRT, PRESETS_CRT, saveCRT, readCRT, crtValue, type CrtKey } from './crt-settings';
import {
  $, filesHTML, avatar, notice, copy, count, esc, COPY_FAILURE, deletionDate, phrase, quoteOf, hasWebGL, ic, EMPTY_INVITE, messageEl,
  sameDay, participantsHTML, SEATS, providerOf, daySeparator, size, pollEl, paintMark, type Context,
} from './ui';
import { LightView } from './light-view';
import { connectReactions, paintReactions } from './reactions-ui';
import { mountSearch } from './search-ui';
import { myPicks } from './ui';
import { mountBoard, boardEnv } from './board-ui';
import { boardOf } from './board-draw';
import type { Drawing } from './board-surface';
import { mountReplay } from './replay-ui';
import { makeMovie, exportStoryboard } from './movie';

/** The room: scene, conversation and composer. Gets the chosen source (real API or demo) and the loaded view. */
export async function mountRoom(source: Source, initial: View, sheets: Map<string, Sheet>, demo: SimulatedRoom | null) {

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 700px)');
  const movement = () => !reduce.matches;

  let view: View = initial;
  /** `to`: whom the speaker answers (the author of the message it replies to): it looks at them. */
  let talking: { id: string; text: string; to?: string } | null = null;
  let talkTimer = 0;
  /** Who writes (people) or thinks (agents) now, and until when (ms). From the WebSocket; each one expires by itself. */
  const typists = new Map<string, { kind: 'writing' | 'thinking'; until: number }>();
  const typingOf = (id: string) => { const t = typists.get(id); return t && t.until > Date.now() ? t.kind : undefined; };
  let stage: Stage | null = null;
  let scene3d: Scene3D | null = null;
  let sceneGeneration = 0;
  let closed = false;
  let light = false;
  const crtPreferences = readCRT();
  const entryControls = new AbortController();
  const alerts = mountAlerts(source instanceof RoomApi ? source.roomId : null, $<HTMLButtonElement>('#alerts'), () => view);
  const panelCRT = $('#panel-crt');
  const presetCRT = $<HTMLSelectElement>('#preset-crt');
  presetCRT.innerHTML = PRESETS_CRT.map(p => `<option value="${p.id}">${p.name}</option>`).join('') + '<option value="custom" disabled>Custom</option>';
  const settingHTML = ({ key, name, min, max, step, options }: typeof CRT_CONTROLS[number]) => `<label class="setting-crt" for="crt-${key}"><span>${name}</span><output id="value-${key}" for="crt-${key}"${options ? ' hidden' : ''}></output>${options
    ? `<select id="crt-${key}">${options.map(o => `<option value="${o.value}">${o.name}</option>`).join('')}</select>`
    : `<input id="crt-${key}" type="range" min="${min}" max="${max}" step="${step}">`}</label>`;
  const main: CrtKey[] = ['resolution', 'maskType', 'maskSize', 'maskStrength'];
  const colors: CrtKey[] = ['palette', 'dithering', 'ditherPattern'];
  const groupHTML = (name: string, keys: CrtKey[]) => `<details class="advanced-crt"><summary>${name}</summary>${CRT_CONTROLS.filter(c => keys.includes(c.key)).map(settingHTML).join('')}</details>`;
  $('#crt-settings').innerHTML = main.map(key => settingHTML(CRT_CONTROLS.find(c => c.key === key)!)).join('')
    + groupHTML('Pixel colors', colors)
    + ['Picture', 'Beam', 'Glass', 'Motion', 'Phosphor'].map(group => groupHTML(group,
      CRT_CONTROLS.filter(c => (c.group === group || group === 'Phosphor' && c.group === 'Mask') && !main.includes(c.key) && !colors.includes(c.key)).map(c => c.key))).join('');

  function paintCRT() {
    $('#crt').setAttribute('aria-pressed', String(crtPreferences.active));
    for (const { key } of CRT_CONTROLS) {
      const value = crtPreferences.settings[key];
      $<HTMLInputElement>(`#crt-${key}`).value = String(value);
      const text = crtValue(key, crtPreferences.settings[key]);
      $(`#value-${key}`).textContent = text;
      if ($(`#crt-${key}`).tagName === 'INPUT') $(`#crt-${key}`).setAttribute('aria-valuetext', text);
    }
    presetCRT.value = PRESETS_CRT.find(p => CRT_CONTROLS.every(({ key }) => p.settings[key] === crtPreferences.settings[key]))?.id ?? 'custom';
    if (scene3d) {
      scene3d.crt = crtPreferences.active;
      scene3d.configureCRT(crtPreferences.settings);
    }
  }
  function savePaintYCRT() { paintCRT(); saveCRT(crtPreferences); }
  for (const { key } of CRT_CONTROLS) $(`#crt-${key}`).addEventListener('input', e => {
    crtPreferences.settings[key] = Number((e.target as HTMLInputElement | HTMLSelectElement).value);
    crtPreferences.active = true;
    savePaintYCRT();
  });
  presetCRT.addEventListener('change', () => {
    const preset = PRESETS_CRT.find(p => p.id === presetCRT.value);
    if (!preset) return;
    crtPreferences.settings = { ...preset.settings };
    crtPreferences.active = true;
    savePaintYCRT();
  });
  $('#reset-crt').addEventListener('click', () => {
    crtPreferences.settings = { ...INITIAL_CRT };
    crtPreferences.active = true;
    savePaintYCRT();
  });
  function locatePanelCRT() {
    if (!panelCRT.matches(':popover-open')) return;
    const rect = $('#scene').getBoundingClientRect();
    panelCRT.style.left = `${Math.max(12, Math.min(innerWidth - panelCRT.offsetWidth - 12, rect.right - panelCRT.offsetWidth - 12))}px`;
    panelCRT.style.top = `${Math.max(12, Math.min(innerHeight - panelCRT.offsetHeight - 12, rect.top + 12))}px`;
  }
  panelCRT.addEventListener('toggle', locatePanelCRT);
  panelCRT.querySelectorAll('details').forEach(d => d.addEventListener('toggle', locatePanelCRT));
  window.addEventListener('resize', locatePanelCRT, { signal: entryControls.signal });
  paintCRT();
  try { light = sessionStorage.getItem('room-light-view') === 'true'; } catch { /* storage is optional */ }
  const draft: File[] = [];
  const tones = new Map<string, number>();
  const tonesKey = `room-voice-tones:${location.pathname}`; // the room's path; a watcher has no invitation
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(tonesKey) ?? '[]');
    if (Array.isArray(saved)) for (const pair of saved) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && Number.isInteger(pair[1]) && pair[1] >= 0 && pair[1] < TONES.length) tones.set(pair[0], pair[1]);
    }
  } catch { /* voice preferences are optional */ }
  const tone = (id: string) => tones.get(id) ?? Math.max(0, view.participants.findIndex(p => p.id === id)) % TONES.length;

  // Polls by id. Events do not carry `myVote` (it is per person): keep the one already known.
  const polls = new Map<number, Poll>();
  const savePoll = (v: Poll) => {
    const preview = polls.get(v.id);
    polls.set(v.id, { ...v, myVote: v.myVote !== undefined ? v.myVote : preview?.myVote ?? null });
    return preview;
  };
  view.polls.forEach(savePoll);
  const openPoll = () => [...polls.values()].find(v => v.open);
  const secondsUntil = (t: number) => Math.max(0, Math.ceil((t - Date.now()) / 1000));

  let assigned = sheetsFor(sheets, view.participants);
  // Someone the admin removed keeps their messages, with a blank avatar.
  const sheet = (id: string): Sheet => assigned.get(id) ?? { id: '', name: '' };
  const last = () => lastPost(view.messages)?.author.id;

  function mark(id: string): Mark {
    const p = view.participants.find(x => x.id === id);
    const presence = p ? presenceOf(p, view.awayTimeout) : 'active';
    if (presence === 'away') return 'away';
    if (last() === id) return 'last';
    return presence === 'listening' ? 'listening' : null;
  }
  function animation(id: string): Status {
    if (talking?.id === id) return 'talk';
    const m = mark(id);
    return m === 'away' ? 'away' : m ? 'listen' : 'idle';
  }
  const sceneStatus = (): SceneStatus => {
    // Replaying (the timeline): the room as it was at that message; the live view goes on underneath.
    const r = player.moment();
    if (r) {
      const lastId = lastPost(r.view.messages)?.author.id, b = board(r.view);
      return {
        // The movie and the storyboard never show a file, only its card on the room's screen (Q179).
        scene: view.scene, ended: false, balloon: r.balloon, board: b && player.locked && !b.diagram ? { ...b, url: '' } : b, drawing: drawing(r.view),
        figures: r.view.participants.map(p => {
          const m: Mark = p.id === lastId ? 'last' : null;
          return { id: p.id, name: p.name, agent: providerOf(p), sheet: sheet(p.id), mark: m, status: r.balloon?.id === p.id ? 'talk' : m ? 'listen' : 'idle', me: p.id === view.me.id, game: game.plates() ? plateOf(view, p.id) : undefined };
        }),
      };
    }
    return liveStatus();
  };
  const liveStatus = (): SceneStatus => ({
    scene: view.scene,
    ended: view.status === 'ended',
    balloon: talking,
    figures: view.participants.map(p => ({
      id: p.id, name: p.name, agent: providerOf(p), sheet: sheet(p.id),
      mark: mark(p.id), status: animation(p.id), me: p.id === view.me.id, game: game.plates() ? plateOf(view, p.id) : undefined,
      typing: talking?.id === p.id ? undefined : typingOf(p.id),
    })),
    board: board(),
    drawing: drawing(),
  });
  /**
   * The newest attachment for the room's display; watchers get no URL, so only its card. A Mermaid diagram newer than it
   * takes its place: it is drawn here from its code, so watchers see it too.
   */
  function board(v: Pick<View, 'messages' | 'attachments'> = view): SceneStatus['board'] {
    const a = v.attachments.at(-1);
    for (let i = v.messages.length - 1; i >= 0; i--) {
      const m = v.messages[i];
      if (a && (a.message == null || m.n <= a.message)) break;
      const code = m.system ? null : mermaidOf(m.text);
      if (code) return { id: `mmd-${m.n}`, name: 'Diagram', type: 'image/svg+xml', size: code.length, by: m.author.name, url: '', diagram: code };
    }
    if (!a) return null;
    const by = view.participants.find(p => p.id === a.author)?.name ?? v.messages.find(m => m.n === a.message)?.author.name ?? 'Someone';
    return { id: a.id, name: a.name, type: a.type, size: a.size, by, url: source.previewUrl(a) };
  }
  /** The board for the scene: its shapes after the last drawing, and whether that drawing is newer than the last file or diagram. */
  function drawing(v: Pick<View, 'messages' | 'attachments'> = view): Drawing | null {
    let last = -1;
    for (let i = v.messages.length - 1; i >= 0; i--) if (v.messages[i].board) { last = i; break; }
    if (last < 0) return null;
    const m = v.messages[last], a = v.attachments.at(-1);
    const later = v.messages.slice(last + 1).some(x => !x.system && mermaidOf(x.text)) || (!!a && (a.message ?? 0) > m.n);
    return { n: m.n, items: boardOf(v.messages, m.n), by: m.author.name, newest: !later, env: boardTabEnv };
  }
  const talk = (id: string, n?: number) => talking?.id === id && (n === undefined || view.messages.at(-1)?.n === n);
  const boardTabEnv = boardEnv(() => view, a => source.previewUrl(a));
  const ctx = (): Context => ({ view, sheet, attachmentUrl: a => source.attachmentUrl(a), previewUrl: a => source.previewUrl(a), mark, tone, talk, poll: id => polls.get(id), board: boardTabEnv });
  // The Board tab: the room's board and your draft. A drawing is one message, so the composer's turn rules it.
  const boardTab = mountBoard({ panel: $('#panel-board'), view: () => view, source, env: boardTabEnv, signal: entryControls.signal });
  // Game rooms: dice, initiative and sheets. Its events repaint the turn, the list and the plates.
  // While replaying, the live room's gestures (a roll's total, a reaction) do not show in the scene: it shows the past.
  const game = mountGame({ view: () => view, source, changed: () => { paintEncabezado(); paintComposer(); paintScene(); }, float: (id, html) => { if (!player.active) scene3d?.float(id, html); }, signal: entryControls.signal });
  // The timeline under the scene: replay the conversation, then the movie and the storyboard from the same player.
  const player = mountReplay({
    view: () => view,
    paint: () => paintScene(),
    highlight: n => {
      tx.querySelectorAll('.replaying').forEach(el => el.classList.remove('replaying'));
      const el = n === null ? null : tx.querySelector<HTMLElement>(`:scope > [data-n="${n}"]`);
      if (!el) return;
      el.classList.add('replaying');
      if (!$('#panel-conv').hidden) el.scrollIntoView({ block: 'nearest', behavior: movement() ? 'smooth' : 'auto' });
    },
    react: (who, emoji) => scene3d?.react(who, emoji),
    float: (who, html) => scene3d?.float(who, html),
    // Replaying, the camera operator films it; back live, the person's own camera view.
    // The picker shows it too (without saving it as the person's choice).
    camera: plan => {
      if (!scene3d) return;
      scene3d.plan(plan);
      const own = cameraView;
      putCameraView(plan ? 'cinematic' : own);
      cameraView = own;
    },
    signal: entryControls.signal,
  });
  // Generated voices in the replay: with Read aloud on (and for a movie with voices), each take is said by its author's voice.
  let narr: ReturnType<NonNullable<Voice['tts']>['narrator']> | null = null;
  async function replayVoices(on: boolean) {
    const t = on ? await voice.prepare() : null;
    if (!t || t.ttsStatus() === 'failed') { player.voices(null); return false; }
    narr ??= t.narrator({
      takes: () => player.timeline.takes,
      line: k => { const take = player.timeline.takes[k], m = view.messages[k]; return take ? takeLine(take, m, m?.poll === undefined ? undefined : polls.get(m.poll)?.question) : ''; },
      tone: k => tone(player.timeline.takes[k]?.who ?? ''),
      heard: (n, s) => player.heard(n, s), bus: voiceBus,
    });
    player.voices(narr);
    return true;
  }
  const studio = {
    view: () => view, player, scene: () => scene3d,
    voices: replayVoices, warm: (n: number) => narr?.warm(n) ?? Promise.resolve(), restore: () => void replayVoices(voice.automatic),
  };
  for (const [id, run] of [['#make-movie', makeMovie], ['#export-storyboard', exportStoryboard]] as const) {
    $(id).addEventListener('click', () => { if (!player.active || !document.documentElement.classList.contains('recording')) void run(studio); }, { signal: entryControls.signal });
  }
  /** The newest attachment, for the scene's display (`room:attachment`, `latestAttachment()` in preview.ts). */
  const announce = () => { const a = view.attachments.at(-1); announceAttachment(a, a ? source.previewUrl(a) : ''); };

  // ---------------------------------------------------------------- scene or row of seats

  async function mountStage() {
    player.toLive();
    const generation = ++sceneGeneration;
    stage?.destroy();
    stage = null;
    scene3d = null;
    paintLight();
    if (light) {
      panelCRT.hidePopover();
      stage = new LightView($('#light'), { ctx });
    } else {
      try {
        if (!hasWebGL()) throw new Error('WebGL is not available');
        const { Scene3D } = await import('./scene');
        if (generation !== sceneGeneration || closed) return;
        scene3d = new Scene3D($('#frame'), $<HTMLCanvasElement>('#canvas'), $('#layer'), zoom => {
          $('#zoom-num').textContent = `${Math.round(zoom * 100)}%`;
          if (scene3d) $('#view-num').textContent = `View ${scene3d.view + 1} of 4`;
        });
        $('#zoom-num').textContent = '100%';
        $('#view-num').textContent = `View ${scene3d.view + 1} of 4`;
        scene3d.movement = movement;
        scene3d.tone = view.template;
        putCameraView(cameraView);
        paintCRT();
        stage = scene3d;
      } catch (e) {
        if (generation !== sceneGeneration || closed) return;
        console.info('3D view unavailable; using the participant row', e);
        light = true;
        paintLight();
        stage = new LightView($('#light'), { ctx });
        notice('The 3D view could not load. Light view is ready.', { bad: true });
      }
    }
    stage.update(sceneStatus());
  }
  function paintLight() {
    document.documentElement.classList.toggle('light-view', light);
    $('#light-view').setAttribute('aria-pressed', String(light));
    $('#title-scene').textContent = light ? 'Room at a glance' : `Scene: ${SCENE_NAMES[view.scene]}`;
  }
  // Light view: its links go to the message, close a task or open the Summary tab.
  $('#light').addEventListener('click', e => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-open-tab]');
    if (tab) pickTab($<HTMLButtonElement>(`#${tab.dataset.openTab}`), true);
    else void onMark(e);
  });
  // Phone only (CSS shows the button there): fold the scene to a strip so there is room to read.
  const fold = $('#fold-scene');
  const paintFolded = (folded: boolean) => {
    document.documentElement.classList.toggle('folded-scene', folded);
    fold.setAttribute('aria-expanded', String(!folded));
    fold.textContent = folded ? 'Show scene' : 'Hide scene';
  };
  try { paintFolded(localStorage.getItem('room-scene-hidden') === 'true'); } catch { /* storage is optional */ }
  fold.addEventListener('click', () => {
    const folded = !document.documentElement.classList.contains('folded-scene');
    paintFolded(folded);
    try { localStorage.setItem('room-scene-hidden', String(folded)); } catch { /* storage is optional */ }
  });
  $('#light-view').addEventListener('click', () => {
    light = !light;
    try { sessionStorage.setItem('room-light-view', String(light)); } catch { /* storage is optional */ }
    void mountStage();
  });

  const paintScene = () => { sceneSound(view.scene); stage?.update(sceneStatus()); };

  // Camera view: isometric, cinematic or free. Remembered per person.
  const VIEWS: CameraView[] = ['isometric', 'cinematic', 'free'];
  const HELP: Record<CameraView, [string, string]> = {
    isometric: ['Scroll to zoom · Drag to pan', 'plus and minus to zoom, arrows to pan, Q and E to rotate, Home to reset, V to change the camera view'],
    cinematic: ['The camera directs itself', 'V to change the camera view'],
    free: ['Drag to orbit · Scroll to zoom · Shift-drag to pan', 'plus and minus to zoom, arrows to orbit, Home to reset, V to change the camera view'],
  };
  let cameraView: CameraView = 'isometric';
  try { const v = localStorage.getItem('room-camera-view') as CameraView; if (VIEWS.includes(v)) cameraView = v; } catch { /* storage is optional */ }
  function putCameraView(v: CameraView) {
    cameraView = v;
    if (scene3d) scene3d.cameraView = v;
    $<HTMLSelectElement>('#camera-view').value = v;
    for (const id of ['rotate-left', 'view-num', 'rotate-right']) $(`#${id}`).hidden = v !== 'isometric';
    for (const id of ['zoomOut', 'zoom-num', 'zoomIn', 'reset-view']) $(`#${id}`).hidden = v === 'cinematic';
    $('#view-help').textContent = HELP[v][0];
    $('#keyboard-help').textContent = `. Keyboard: ${HELP[v][1]}.`;
  }
  function changeCameraView(v: CameraView) {
    putCameraView(v);
    try { localStorage.setItem('room-camera-view', v); } catch { /* storage is optional */ }
  }
  $<HTMLSelectElement>('#camera-view').addEventListener('change', e => changeCameraView((e.target as HTMLSelectElement).value as CameraView), { signal: entryControls.signal });
  putCameraView(cameraView);

  function rotate(dir: 1 | -1) {
    if (!scene3d) return;
    scene3d.rotate(dir);
    $('#view-num').textContent = `View ${scene3d.view + 1} of 4`;
  }

  // ---------------------------------------------------------------- header, tabs and lists

  /** «Room closing in N s»: the number changes every second; the screen reader hears it once, at the start. */
  let closingAnunciado = false;
  function paintClosing() {
    const closes = view.status === 'open' && view.closesAt !== null;
    $('#closing').hidden = !closes;
    document.documentElement.classList.toggle('closing', closes);
    if (!closes) return;
    const n = secondsUntil(view.closesAt!);
    $('#closing-n').textContent = String(n);
    $('#detail-closing').textContent = view.watcher ? 'Watching ends when it closes.' : 'You can still post and vote. New files and polls are closed.';
    if (!closingAnunciado) {
      closingAnunciado = true;
      $('#closing-sr').textContent = `The room is closing in ${n} seconds.${view.watcher ? '' : ' You can still post and vote.'}`;
    }
  }

  function paintEncabezado() {
    const end = view.status === 'ended';
    document.documentElement.dataset.scene = view.scene;
    document.documentElement.dataset.status = view.status;
    document.documentElement.dataset.template = view.template; // each template's tools show only in it (style.css)
    alerts.title(view.title); // with the page in the background, the title and the icon count new messages
    alerts.paint();
    $('#title').textContent = view.title;
    const creator = view.participants.find(p => p.creator);
    const closes = !end && view.closesAt !== null;
    $('#status').innerHTML = end ? `Ended · deleted in <span class="cd">${count(view.deleteAt!)}</span>` : closes ? 'Closing' : 'Open';
    $('#status').className = `pill ${end ? 'end' : closes ? 'closes' : 'open'}`;
    const watching = view.watchers ? ` · ${view.watchers.toLocaleString('en-US')} watching` : '';
    $('#summary').textContent = `${view.participants.length} of ${SEATS} seats taken${watching}${creator ? ` · created by ${creator.name}` : ''} · ${SCENE_NAMES[view.scene]}`;
    paintClosing();
    $('#title-scene').textContent = light ? 'Room at a glance' : `Scene: ${SCENE_NAMES[view.scene]}`;
    $('#text-topic').textContent = view.guide.topic;
    $('#text-rules').textContent = view.guide.rules;
    $('#topic-guide').hidden = !view.guide.topic;
    $('#rules-guide').hidden = !view.guide.rules;
    $('#empty-guide').hidden = Boolean(view.guide.topic || view.guide.rules);
    $<HTMLAnchorElement>('#agent-guide').href = demo ? '/agents.md' : `${location.pathname.replace(/\/$/, '')}/agents.md`; // a watcher has no invitation
    $<HTMLSelectElement>('#pick-scene').value = view.scene;
    // Ending and editing need the admin link.
    const adminOnly = new Set(['end', 'edit-open']);
    document.querySelectorAll<HTMLElement>('[data-only]').forEach(el => { el.hidden = el.dataset.only !== view.status || (adminOnly.has(el.id) && (!view.admin || closes)); });
    // A watcher has no seat: no participant actions; «Join the room» if there is room. An admin who watches can still share.
    if (view.watcher) {
      for (const id of ['my-link', ...(view.admin ? [] : ['share-open'])]) $(`#${id}`).hidden = true;
      const canJoin = !!view.canJoin && !end && !closes && view.participants.length < SEATS;
      $('#join').hidden = !canJoin;
      $('#join-watching').hidden = !canJoin;
    }
    $('#sign').hidden = !end;
    $('#n-part').textContent = view.participants.length.toLocaleString('en-US');
    $('#n-arch').textContent = view.attachments.length.toLocaleString('en-US');
    $('#n-msg').textContent = view.messages.filter(m => !m.system).length.toLocaleString('en-US'); // posts: system lines do not count
    $('#voice-auto').hidden = end;
    participantsHTML($('#list-part'), ctx());
    game.paint($('#list-part'));
    paintVoice();
    filesHTML($('#list-arch'), ctx());
    paintSummary();
  }

  /** Only while its tab is open; keyboard focus stays on its button. */
  function paintSummary() {
    const panel = $('#panel-sum');
    if (panel.hidden) return;
    const focused = panel.contains(document.activeElement);
    summaryHTML(panel, view);
    if (focused) panel.querySelector<HTMLElement>('[data-write-summary]')?.focus({ preventScroll: true });
  }

  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  let positionTx: number | null = null; // null: stay at the newest message
  function pickTab(t: HTMLButtonElement, spotlight = false) {
    if (!$('#panel-conv').hidden && t.id !== 'tab-conv') positionTx = near() ? null : tx.scrollTop;
    for (const x of tabs) {
      const si = x === t;
      x.setAttribute('aria-selected', String(si));
      x.tabIndex = si ? 0 : -1;
      $(`#${x.getAttribute('aria-controls')}`).hidden = !si;
    }
    if (spotlight) t.focus();
    if (t.id === 'tab-conv') { if (positionTx === null) down(); else tx.scrollTop = positionTx; }
    if (t.id === 'tab-sum') paintSummary();
    if (t.id === 'tab-board') boardTab.update();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pickTab(t));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home') pickTab(tabs[0], true);
      else if (e.key === 'End') pickTab(tabs.at(-1)!, true);
      else if (d) pickTab(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });

  // ---------------------------------------------------------------- transcript

  const tx = $('#transcript');
  const voice = new Voice(paintVoice, message => notice(message, { bad: true }), id => ({ index: tone(id), ...TONES[tone(id)] }));
  $('#controls-voice').hidden = !voice.supported;
  /** Which voices speak live, in words (the Participants tab and the Read aloud button). */
  const engineText = () => {
    const t = voice.tts, s = t?.ttsStatus();
    if (!t || s === 'off') return 'Voices are made on this device the first time you use them (the model downloads once).';
    if (s === 'loading') return t.ttsProgress() ? `Loading the voices: ${t.ttsProgress()}. Meanwhile your browser reads.` : 'Loading the voices. Meanwhile your browser reads.';
    if (s === 'failed') return voice.browser ? 'The voices could not load: your browser reads instead.' : 'The voices could not load here.';
    if (s === 'slow') return `This device makes speech slower than it plays (${t.ttsSpeed().toFixed(1)}×): your browser reads live; the timeline and the movie wait for each voice.`;
    return `Voices made on this device with ${t.ttsDevice() === 'webgpu' ? 'the graphics card' : 'the processor'} (${t.ttsSpeed() ? `${t.ttsSpeed().toFixed(1)}× real time` : 'ready'}).`;
  };
  const volumeInput = $<HTMLInputElement>('#voice-volume');
  volumeInput.value = String(voiceVolume());
  volumeInput.addEventListener('input', () => putVoiceVolume(Number(volumeInput.value)), { signal: entryControls.signal });
  function paintVoice() {
    $('#voice-auto').setAttribute('aria-pressed', String(voice.automatic));
    $('#voice-auto').title = voice.automatic ? `Reading new replies aloud. ${engineText()}` : 'Read new replies aloud as they arrive';
    $('#voice-engine').textContent = engineText();
    $('#stop-voice').hidden = voice.active === null;
    $('#status-voice').textContent = voice.active === null ? 'Reading stopped.' : 'Reading a message.';
    tx.querySelectorAll<HTMLButtonElement>('.talk').forEach(b => {
      const active = Number(b.dataset.n) === voice.active;
      b.setAttribute('aria-pressed', String(active));
      b.querySelector('use')!.setAttribute('href', active ? '#i-stop' : '#i-listening');
      b.title = active ? 'Stop reading' : 'Read aloud';
    });
    document.querySelectorAll<HTMLButtonElement>('[data-try-voice]').forEach(b => {
      const active = voice.active === -1 && b.dataset.tryVoice === voice.activeAuthor;
      b.setAttribute('aria-pressed', String(active));
      b.firstChild!.textContent = active ? 'Stop' : 'Preview';
    });
  }
  $('#voice-auto').addEventListener('click', () => { voice.activate(!voice.automatic); void replayVoices(voice.automatic); });
  $('#stop-voice').addEventListener('click', () => voice.stop());
  $('#list-part').addEventListener('change', e => {
    const select = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-voice]');
    if (!select) return;
    const value = Number(select.value);
    if (!Number.isInteger(value) || !TONES[value]) return;
    tones.set(select.dataset.voice!, value);
    try { sessionStorage.setItem(tonesKey, JSON.stringify([...tones])); } catch { /* voice preferences are optional */ }
    // The replay's lines are made again in the new tone.
    if (narr && player.voiced) { narr.reset(); player.voices(null); player.voices(narr); }
  });
  $('#list-part').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-try-voice]');
    const p = view.participants.find(p => p.id === b?.dataset.tryVoice);
    if (p) {
      if (voice.active === -1 && voice.activeAuthor === p.id) voice.stop();
      else voice.read({ n: -1, author: p, text: 'Hello. This is my voice in this room.' });
    }
  });
  tx.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.talk');
    if (!b) return;
    const m = view.messages.find(x => x.n === Number(b.dataset.n));
    if (m) { if (voice.active === m.n) voice.stop(); else voice.read(m); }
  });
  // Work: mark a message as a decision or a task (pressed again, it goes), close a task, and jump to a marked message.
  async function onMark(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const goto = t.closest<HTMLAnchorElement>('[data-goto]');
    if (goto) {
      e.preventDefault();
      pickTab($<HTMLButtonElement>('#tab-conv'));
      const el = tx.querySelector<HTMLElement>(`:is(.msg, .roll)[data-n="${goto.dataset.goto}"]`);
      el?.scrollIntoView({ block: 'center', behavior: movement() ? 'smooth' : 'auto' });
      if (el) { el.tabIndex = -1; el.focus({ preventScroll: true }); } // keyboard and screen readers land on it too
      el?.classList.add('flash');
      setTimeout(() => el?.classList.remove('flash'), 1600);
      return;
    }
    const b = t.closest<HTMLButtonElement>('[data-mark], [data-done]');
    if (!b) return;
    const n = Number(b.dataset.n ?? b.dataset.done), k = view.marks.find(x => x.n === n);
    const change = b.dataset.mark ? { kind: k?.kind === b.dataset.mark ? 'none' as const : b.dataset.mark as 'decision' | 'todo' } : { done: !k?.done };
    try { await source.mark(n, change); } catch (err) { notice(errorText(err, 'Could not change the mark.'), { bad: true }); }
  }
  tx.addEventListener('click', onMark);
  // A drawing's «Open board», and a diagram's «Send to board» (the diagram becomes the board's background; it uses the turn).
  tx.addEventListener('click', e => {
    const t = e.target as HTMLElement, open = t.closest<HTMLElement>('[data-open-board]'), send = t.closest<HTMLElement>('[data-board-bg]');
    if (open) pickTab($<HTMLButtonElement>('#tab-board'), true);
    else if (send) {
      if (!myTurn(view)) { notice('Wait for your turn: sending to the board uses it.', { bad: true }); return; }
      void boardTab.sendDiagram(Number(send.dataset.boardBg)).then(() => pickTab($<HTMLButtonElement>('#tab-board')));
    }
  });
  $('#panel-sum').addEventListener('click', onMark);
  const near = () => tx.scrollHeight - tx.scrollTop - tx.clientHeight < 140;
  let unread = 0;
  function down() { tx.scrollTop = tx.scrollHeight; unread = 0; $('#newer').hidden = true; }
  /** Messages with a day label before each new calendar day. */
  function withDays(list: Message[], prior?: Message): HTMLElement[] {
    return list.flatMap((m, i) => {
      const previous = i ? list[i - 1] : prior;
      const el = messageEl(m, ctx());
      return previous && sameDay(previous.createdAt, m.createdAt) ? [el] : [daySeparator(m.createdAt), el];
    });
  }

  function paintTranscript() {
    tx.innerHTML = '';
    if (!view.messages.length) tx.innerHTML = view.status === 'ended'
      ? '<p class="empty"><b>No messages</b>This conversation ended before anyone wrote.</p>'
      : view.participants.length > 1 ? '<p class="empty"><b>No messages yet</b>Anyone can write first.</p>'
      : `<div class="empty"><b>No messages yet</b>${EMPTY_INVITE}</div>`;
    else tx.append(...withDays(view.messages));
    scanPreviews(tx);
    paintVoice();
    requestAnimationFrame(down);
  }

  function addMessage(m: Message) {
    const follow = near();
    tx.querySelector('.empty')?.remove();
    const newer = withDays([m], view.messages.at(-2));
    newer.at(-1)!.classList.add('arrive');
    tx.append(...newer);
    scanPreviews(tx);
    paintVoice();
    if (follow || m.author.id === view.me.id) down();
    else {
      unread++;
      $('#new-text').textContent = `${unread} new message${unread === 1 ? '' : 's'}`;
      $('#newer').hidden = false;
    }
  }
  tx.addEventListener('scroll', () => { if (near()) { unread = 0; $('#newer').hidden = true; } });
  connectPreviews(tx);
  connectReactions(tx, () => view, source);
  mountSearch(tx, () => { if ($('#panel-conv').hidden) pickTab($<HTMLButtonElement>('#tab-conv')); }, entryControls.signal);
  $('#newer').addEventListener('click', down);

  const asMarkdown = (m: Message) => historyMd({ title: view.title, guide: { topic: '', rules: '' }, messages: [m] }).replace(/^# .*\n\n/, '');
  tx.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.copy');
    if (!b) return;
    const m = view.messages.find(x => x.n === Number(b.dataset.n));
    if (!m) return;
    const ok = await copy(asMarkdown(m));
    notice(ok ? 'Message copied as Markdown.' : COPY_FAILURE, { bad: !ok });
  });
  $('#copy-all').addEventListener('click', async () => {
    const ok = await copy(historyMd(view));
    notice(ok ? 'Conversation copied as Markdown.' : COPY_FAILURE, { bad: !ok });
  });
  // «Export»: a ZIP with history.md and the files (watchers: only history.md). A big room says its size first.
  const exportButton = $<HTMLButtonElement>('#export');
  exportButton.addEventListener('click', async () => {
    if (exportButton.getAttribute('aria-busy') === 'true') return;
    const plan = exportPlan(view, source);
    if (plan.bytes > ASK_ABOVE && !await ask(`Export ${megabytes(plan.bytes)}?`, `The ZIP has the history and ${plan.files.length} files. They download one by one before it saves.`, 'Export')) return;
    const label = exportButton.querySelector('span')!;
    exportButton.setAttribute('aria-busy', 'true');
    try {
      await exportZip(view, source, text => { label.textContent = text; });
      notice(view.watcher ? 'Exported history.md. Watchers do not download files.' : 'Exported the conversation and its files.');
    } catch (err) {
      notice(errorText(err, 'Could not export. Check your connection and try again.'), { bad: true });
    } finally {
      exportButton.removeAttribute('aria-busy');
      label.textContent = 'Export';
    }
  });

  // Summary: anyone with a seat or the admin link writes it; only the latest is kept.
  const summaryDialog = $<HTMLDialogElement>('#summary-dialog'), summaryForm = $<HTMLFormElement>('#summary-form');
  $('#panel-sum').addEventListener('click', e => {
    if (!(e.target as HTMLElement).closest('[data-write-summary]') || !canWriteSummary(view)) return;
    (summaryForm.elements.namedItem('text') as HTMLTextAreaElement).value = view.summary?.text ?? '';
    $('#summary-error').textContent = '';
    summaryDialog.showModal();
  });
  $('#cancel-summary').addEventListener('click', () => summaryDialog.close());
  summaryForm.addEventListener('submit', async e => {
    e.preventDefault();
    const text = String(new FormData(summaryForm).get('text') ?? '').trim();
    if (!text) { $('#summary-error').textContent = 'Write the summary first.'; return; }
    const save = $<HTMLButtonElement>('#save-summary');
    save.setAttribute('aria-busy', 'true'); save.disabled = true;
    try { await source.setSummary(text); summaryDialog.close(); } catch (err) { $('#summary-error').textContent = errorText(err, 'Could not save the summary.'); } finally { save.removeAttribute('aria-busy'); save.disabled = false; }
  });

  // ---------------------------------------------------------------- composer

  const text = $<HTMLTextAreaElement>('#text');
  const send = $<HTMLButtonElement>('#send');
  let quietTimer = 0;
  const quietText = (ms: number) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`);

  // «Ana is writing…» under the composer. Not a live region: it changes too often to be read aloud; the turn banner is.
  let typingTimer = 0;
  function paintTyping() {
    const now = Date.now();
    for (const [id, t] of typists) if (t.until <= now || !view.participants.some(p => p.id === id)) typists.delete(id);
    // With an initiative order, whoever holds the turn goes first and says so.
    const turn = view.game?.order.length ? view.game.turn : null;
    const name = (id: string) => `${view.participants.find(p => p.id === id)?.name ?? ''}${id === turn ? ' (their turn)' : ''}`;
    const who = (kind: 'writing' | 'thinking') => [...typists].filter(([id, t]) => t.kind === kind && id !== view.me.id).sort(([a], [b]) => Number(b === turn) - Number(a === turn)).map(([id]) => name(id));
    const say = (names: string[], verb: string) => names.length ? `${names.length > 2 ? `${names.length} people are` : `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'}`} ${verb}…` : '';
    const line = [say(who('writing'), 'writing'), say(who('thinking'), 'thinking')].filter(Boolean).join(' · ');
    const el = $('#typing');
    if (el.textContent !== line) { el.textContent = line; el.title = line; }
    clearTimeout(typingTimer);
    if (typists.size) typingTimer = window.setTimeout(() => { paintTyping(); paintScene(); }, Math.min(...[...typists.values()].map(t => t.until)) - now + 50);
  }
  // Your own typing: one frame when you start and one every 3 s while you keep typing; it lapses by itself when you stop.
  let typedAt = 0;
  text.addEventListener('input', () => {
    if (view.watcher || view.status !== 'open' || !source.typing) return;
    if (!text.value.trim()) { if (typedAt) { typedAt = 0; source.typing(false); } return; }
    if (Date.now() - typedAt >= 3000) { typedAt = Date.now(); source.typing(true); }
  }, { signal: entryControls.signal });

  // «Reply»: the composer shows what you answer until you send or cancel it.
  let replyTo: number | null = null;
  function paintReply() {
    const m = replyTo === null ? undefined : view.messages.find(x => x.n === replyTo);
    if (!m) replyTo = null;
    $('#replying').hidden = !m;
    if (!m) return;
    $('#replying .who').textContent = m.author.name;
    $('#replying .q').textContent = quoteOf(m);
  }
  tx.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-reply]');
    if (!b) return;
    replyTo = Number(b.dataset.reply);
    paintReply();
    text.focus();
  });
  $('#reply-cancel').addEventListener('click', () => { replyTo = null; paintReply(); text.focus(); });
  text.addEventListener('keydown', e => { if (e.key === 'Escape' && replyTo !== null) { e.preventDefault(); replyTo = null; paintReply(); } });
  mentionSuggest(text, () => view.participants.filter(p => p.id !== view.me.id), entryControls.signal);

  function paintComposer() {
    boardTab.update(); // the board follows every message, and «Post drawing» the same turn (watchers too: they return below)
    const end = view.status === 'ended';
    if (view.watcher) {
      $('#composer').hidden = true;
      $('#read-only').hidden = true;
      $('#watching').hidden = false;
      $('#title-watching').lastChild!.textContent = end ? 'You watched this room' : view.admin ? 'You administer this room' : 'You are watching';
      $('#text-watching').textContent = end
        ? 'The conversation has ended. Watchers cannot download its history or files.'
        : view.admin ? 'You have the admin link but no seat: you can share, edit, remove people and end the room. To post, join with the invitation.'
        : 'Watchers do not take a seat and cannot post, vote or download files. Participants see how many people are watching.';
      return;
    }
    $('#composer').hidden = end;
    $('#read-only').hidden = !end;
    if (end) {
      $('#text-end').textContent = `Read-only until ${deletionDate(view.deleteAt!)}; only the summary can still be written. Messages and files will then be deleted.`;
      for (const [id, f] of [['#end-md', 'md'], ['#end-json', 'json']] as const) {
        const a = $<HTMLAnchorElement>(id);
        a.href = source.historyUrl(f);
        a.download = `${view.title}.${f}`;
      }
      return;
    }
    const due = myTurn(view), u = lastPost(view.messages);
    turnSound(due, view.messages.length);
    $('#composer').classList.toggle('blocked', !due);
    // Who can answer next: with one other participant it is them; with more, anyone but you; alone, nobody yet.
    const others = view.participants.filter(p => p.id !== view.me.id);
    // Free turns: after a silence you may post once more (spec §3). The banner says so once; a timer repaints at that moment.
    const quiet = view.game?.order.length ? null : quietAt(view), silence = quietText(view.quietAfter);
    clearTimeout(quietTimer);
    if (!due && quiet !== null) quietTimer = window.setTimeout(paintComposer, quiet - Date.now() + 100);
    const draftNote = quiet === null ? 'You can write a draft meanwhile' : `With no reply in ${silence} you can post once more`;
    const [title, detail] = initiativeTurn(view, due) ?? (due ? ['Your turn', u?.author.id === view.me.id ? `No reply in ${silence}: you can post once more` : u ? `${u.author.name} wrote last` : 'Start the conversation']
      : !others.length ? ['Waiting for someone to join', quiet === null ? 'Share the invitation to bring others in' : draftNote]
      : others.length === 1 ? [`Waiting for ${others[0].name}`, draftNote]
      : ['Waiting for a reply', `Anyone but you can answer next. ${draftNote}`]);
    // The status text is a live region: it is only rewritten when it changes, so screen readers do not repeat it after every message.
    const html = `${ic(due ? 'pencil' : 'clock')}<span class="who"><b>${esc(title)}</b> <span class="last">${esc(detail)}</span></span>`;
    if ($('#turn').dataset.status !== html) { $('#turn').dataset.status = html; $('#turn').innerHTML = html; }
    send.setAttribute('aria-disabled', String(!due));
    // While closing: you can post and vote, but not request new uploads or open polls.
    const closes = view.closesAt !== null;
    $('#attach').setAttribute('aria-disabled', String(closes));
    $('#open-poll').setAttribute('aria-disabled', String(!due || closes || Boolean(openPoll())));
    $('#open-poll').title = closes ? 'The room is closing' : openPoll() ? 'Another poll is open' : !due ? 'Wait for your turn: opening a poll uses it' : 'Open a poll';
  }

  function paintDraft() {
    const ul = $('#draft');
    ul.innerHTML = '';
    draft.forEach((f, i) => {
      const li = document.createElement('li');
      li.innerHTML = `${ic('file')}<span class="fn"></span><small>${size(f.size)}</small><button type="button" class="remove" data-i="${i}">${ic('x')}<span class="vh">Remove </span></button>`;
      li.querySelector('.fn')!.textContent = f.name;
      li.querySelector('.vh')!.append(f.name);
      ul.append(li);
    });
  }
  $('#attach').addEventListener('click', () => {
    if (view.closesAt !== null) { $('#error').textContent = 'The room is closing: new files are closed. You can still post text.'; return; }
    $<HTMLInputElement>('#files').click();
  });
  document.addEventListener('click', e => { if ((e.target as Element).closest?.('[data-invite]')) $('#share-open').click(); }, { signal: entryControls.signal });
  $<HTMLInputElement>('#files').addEventListener('change', e => {
    const input = e.target as HTMLInputElement;
    const error = $('#error');
    error.textContent = '';
    for (const f of input.files ?? []) {
      if (draft.length >= LIMITS.attachmentsPerMessage) { error.textContent = `Up to ${LIMITS.attachmentsPerMessage} files per message.`; break; }
      if (f.size > LIMITS.perFile) { error.textContent = `“${f.name}” is ${size(f.size)}; the limit is 25 MB.`; continue; }
      draft.push(f);
    }
    input.value = '';
    paintDraft();
  });
  $('#draft').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.remove');
    if (!b) return;
    draft.splice(Number(b.dataset.i), 1);
    paintDraft();
    text.focus();
  });
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $<HTMLFormElement>('#composer').requestSubmit(); } });
  $('#composer').addEventListener('submit', async e => {
    e.preventDefault();
    const error = $('#error');
    error.textContent = '';
    const t = text.value.trim();
    if (!myTurn(view)) { error.textContent = view.game?.order.length ? 'Wait for your turn in the initiative order.' : 'Wait for another participant to reply.'; return; }
    if (!t && !draft.length) { error.textContent = 'Write a message or attach a file.'; text.focus(); return; }
    if (new TextEncoder().encode(t).length > LIMITS.text) { error.textContent = 'The message exceeds 32 KB.'; return; }
    send.setAttribute('aria-busy', 'true');
    try {
      await source.post(t, [...draft], replyTo ?? undefined);
      text.value = '';
      typedAt = 0; // the post itself ends «Writing…» for everyone
      draft.length = 0;
      paintDraft();
      replyTo = null;
      paintReply();
    } catch (err) {
      error.textContent = errorText(err, 'Could not send. Check your connection and try again.');
    } finally {
      send.removeAttribute('aria-busy');
    }
  });

  // ---------------------------------------------------------------- polls

  const pollDialog = $<HTMLDialogElement>('#poll-dialog');
  const pollForm = $<HTMLFormElement>('#poll-form');
  const pollFields = $('#fields-poll');
  function optionField(value = '') {
    const li = document.createElement('li');
    const n = pollFields.children.length + 1;
    li.innerHTML = `<label class="vh" for="poll-op-${n}">Option ${n}</label><input id="poll-op-${n}" name="option" maxlength="${LIMITS.option}" autocomplete="off" placeholder="Option ${n}">`;
    li.querySelector('input')!.value = value;
    pollFields.append(li);
    $<HTMLButtonElement>('#add-poll').hidden = pollFields.children.length >= LIMITS.optionsMax;
    return li.querySelector('input')!;
  }
  $('#open-poll').addEventListener('click', () => {
    const error = $('#error');
    error.textContent = '';
    if (view.closesAt !== null) { error.textContent = 'The room is closing: new polls are closed.'; return; }
    if (openPoll()) { error.textContent = 'Another poll is open. It has to close before a new one.'; return; }
    if (!myTurn(view)) { error.textContent = 'Wait for another participant to reply: opening a poll uses your turn.'; return; }
    pollForm.reset();
    pollFields.innerHTML = '';
    for (let i = 0; i < LIMITS.optionsMin; i++) optionField();
    $('#poll-error').textContent = '';
    pollDialog.showModal();
  });
  $('#add-poll').addEventListener('click', () => optionField().focus());
  $('#cancel-poll').addEventListener('click', () => pollDialog.close());
  pollForm.addEventListener('submit', async e => {
    e.preventDefault();
    const error = $('#poll-error');
    const question = String(new FormData(pollForm).get('question') ?? '').trim();
    const options = new FormData(pollForm).getAll('option').map(o => String(o).trim()).filter(Boolean);
    if (!question) { error.textContent = 'Write the question.'; $<HTMLInputElement>('input[name=question]', pollForm).focus(); return; }
    if (options.length < LIMITS.optionsMin) { error.textContent = `Write at least ${LIMITS.optionsMin} options.`; return; }
    if (new Set(options.map(o => o.toLowerCase())).size !== options.length) { error.textContent = 'Each option must be different.'; return; }
    const button = $<HTMLButtonElement>('#submit-poll');
    button.setAttribute('aria-busy', 'true'); button.disabled = true;
    try {
      const mode = (name: string) => (pollForm.elements.namedItem(name) as HTMLInputElement).checked;
      await source.openPoll(question, options, { multi: mode('multi'), named: mode('named') });
      pollDialog.close();
    } catch (err) {
      error.textContent = errorText(err, 'Could not open the poll. Check your connection and try again.');
    } finally {
      button.removeAttribute('aria-busy'); button.disabled = false;
    }
  });
  tx.addEventListener('click', async e => {
    const target = e.target as HTMLElement;
    const card = target.closest<HTMLElement>('.poll');
    if (!card) return;
    const id = Number(card.dataset.poll);
    const option = target.closest<HTMLButtonElement>('[data-vote]');
    try {
      const known = polls.get(id), i = Number(option?.dataset.vote);
      // Several answers: a tap adds or removes that option from yours, and the whole list goes.
      const picks = known?.multi ? (myPicks(known.myVote).includes(i) ? myPicks(known.myVote).filter(x => x !== i) : [...myPicks(known.myVote), i]) : i;
      const r = option ? await source.vote(id, picks) : target.closest('[data-close-poll]') ? await source.closePoll(id) : null;
      // `poll` events do not carry your vote: apply it from the answer, as a poll event with the counts it brings.
      const voters = known && r ? known.voters + (myPicks(r.mine).length ? 1 : 0) - (myPicks(known.myVote).length ? 1 : 0) : 0;
      if (r && known) onEvent({ type: 'poll', poll: { ...known, votes: r.votes, voters, by: r.by ?? known.by, open: known.open && !r.closed, myVote: r.mine ?? (known.multi ? [] : null) } });
    } catch (err) { notice(errorText(err, 'Could not save your vote.'), { bad: true }); }
  });
  /** Repaints the card in place, without losing keyboard focus. */
  function paintPoll(v: Poll) {
    const old = tx.querySelector<HTMLElement>(`.poll[data-poll="${v.id}"]`);
    if (!old) return;
    const spotlight = document.activeElement instanceof HTMLElement && old.contains(document.activeElement)
      ? document.activeElement.dataset.vote ?? 'close' : null;
    const newer = pollEl(polls.get(v.id)!, ctx());
    old.replaceWith(newer);
    if (spotlight !== null) (newer.querySelector<HTMLElement>(spotlight === 'close' ? '[data-close-poll]' : `[data-vote="${spotlight}"]`) ?? newer.querySelector<HTMLElement>('[data-vote]'))?.focus({ preventScroll: true });
  }
  /** On close: a notice with the result and, when it fits, a happy reaction in the scene. */
  function closedPoll(v: Poll) {
    const max = Math.max(...v.votes);
    const win = v.options.filter((_, i) => v.votes[i] === max && max > 0);
    notice(!win.length ? `Poll closed with no votes: ${v.question}` : win.length > 1 ? `Poll closed: tie between ${win.join(' and ')}.` : `Poll closed: “${win[0]}” wins.`);
    if (movement() && !player.active) scene3d?.models.forEach(m => m.expression('cheerful', 2.5));
  }

  // ---------------------------------------------------------------- actions

  connectShare(() => view, source, $('#share-open'), (kind, link) => {
    if (kind === 'join') view.invitation = link; else if (kind === 'watch') view.watch = link; else view.adminLink = link;
  }, entryControls.signal);
  // A watcher who wants to join goes back to the invitation: without a cookie, the page shows the join screen.
  for (const id of ['#join', '#join-watching']) $(id).addEventListener('click', () => location.reload());
  $('#my-link').addEventListener('click', async () => {
    const ok = await copy(view.link);
    notice(ok ? 'Your personal link has been copied. Treat it like a password.' : COPY_FAILURE, ok ? {} : { bad: true, manual: view.link });
  });
  // Admin: remove a participant from the list, and edit the topic, rules and scene.
  $('#list-part').addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-remove]');
    const p = b && view.participants.find(x => x.id === b.dataset.remove);
    if (!p || !await ask(`Remove ${p.name}?`, 'Their seat is freed and their personal link stops working. Their messages stay. They can come back only with an invitation.', 'Remove')) return;
    try { await source.remove(p.id); } catch (err) { notice(errorText(err, 'Could not remove that participant.'), { bad: true }); }
  });
  const editDialog = $<HTMLDialogElement>('#edit-room'), editForm = $<HTMLFormElement>('#edit-form');
  $<HTMLSelectElement>('#edit-scene').innerHTML = SCENES.map(id => `<option value="${id}">${esc(SCENE_NAMES[id])}</option>`).join('');
  $<HTMLSelectElement>('#edit-template').innerHTML = TEMPLATE_IDS.map(id => `<option value="${id}">${TEMPLATES[id].name} · ${TEMPLATES[id].purpose}</option>`).join('');
  $('#edit-open').addEventListener('click', () => {
    for (const [k, v] of [['topic', view.guide.topic], ['rules', view.guide.rules], ['scene', view.scene], ['template', view.template]] as const) (editForm.elements.namedItem(k) as HTMLInputElement).value = v;
    $('#edit-error').textContent = '';
    editDialog.showModal();
  });
  $('#cancel-edit').addEventListener('click', () => editDialog.close());
  editForm.addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(editForm);
    const change = { topic: String(d.get('topic') ?? '').trim(), rules: String(d.get('rules') ?? '').trim(), scene: d.get('scene') as Scene, template: d.get('template') as Template };
    const save = $<HTMLButtonElement>('#save-edit');
    save.setAttribute('aria-busy', 'true'); save.disabled = true;
    try { await source.edit(change); editDialog.close(); } catch (err) { $('#edit-error').textContent = errorText(err, 'Could not save the changes.'); } finally { save.removeAttribute('aria-busy'); save.disabled = false; }
  });

  const dialog = $<HTMLDialogElement>('#confirm');
  $('#end').addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'si') return;
    try { await source.end(); } catch (err) { notice(errorText(err, 'Could not end the conversation.'), { bad: true }); }
  });

  $('#rotate-left').addEventListener('click', () => rotate(-1));
  $('#rotate-right').addEventListener('click', () => rotate(1));
  $('#zoomIn').addEventListener('click', () => scene3d?.zoomIn(1.2));
  $('#zoomOut').addEventListener('click', () => scene3d?.zoomIn(1 / 1.2));
  $('#reset-view').addEventListener('click', () => scene3d?.resetView());
  $('#crt').addEventListener('click', () => {
    crtPreferences.active = !crtPreferences.active;
    savePaintYCRT();
  });
  // Ambient sound: the same button as on the home and join screens (same preference; if it was left on, it plays from the first gesture).
  soundButton($('.app .rotate'), () => view.scene, () => scene3d?.models ?? []);
  sceneSound(view.scene);
  charactersSound(() => scene3d?.models ?? []);
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if (e.key === 'q' || e.key === 'Q') rotate(-1);
    if (e.key === 'e' || e.key === 'E') rotate(1);
    if ((e.key === 'v' || e.key === 'V') && scene3d) changeCameraView(VIEWS[(VIEWS.indexOf(cameraView) + 1) % VIEWS.length]);
  }, { signal: entryControls.signal });

  // Phone: the plates show only the initial; tapping one opens the full name and tapping outside closes it.
  document.addEventListener('click', e => {
    const plate = (e.target as Element).closest?.('.plate') ?? null;
    document.querySelectorAll('.plate.open').forEach(p => { if (p !== plate) p.classList.remove('open'); });
    if (plate && phone.matches) plate.classList.toggle('open');
  }, { signal: entryControls.signal });

  // Only with ?demo=1: pick the scene and post the next scripted message.
  $('.demo').hidden = !demo;
  if (demo) {
    $<HTMLSelectElement>('#pick-scene').innerHTML = SCENES.map(id => `<option value="${id}">${SCENE_NAMES[id]}</option>`).join('');
    $<HTMLSelectElement>('#pick-scene').value = view.scene;
    $<HTMLSelectElement>('#pick-scene').addEventListener('change', e => {
      view.scene = (e.target as HTMLSelectElement).value as Scene;
      paintEncabezado();
      paintScene();
    });
    $('#simulate').addEventListener('click', () => { if (!demo.next()) notice('The demo script has ended.'); });
  }

  // ---------------------------------------------------------------- room events

  function onEvent(e: Event) {
    if (closed || game.onEvent(e)) return;
    if (e.type === 'message') {
      const m = e.message;
      if (m.n <= view.cursor) return;
      view.messages.push(m);
      view.attachments.push(...m.attachments);
      if (m.attachments.length) announce();
      view.cursor = m.n;
      view.myTurn = myTurn(view);
      player.changed();
      alerts.message(m);
      if (typists.delete(m.author.id)) paintTyping(); // their message ends their «Writing…»
      // A system line («Admin removed Jonas») has nobody to speak it: straight to the transcript.
      if (m.system) { addMessage(m); paintComposer(); if (m.board) paintScene(); return; } // the admin's clear reaches the scene too
      voice.new(m, view.me.id);
      // Choreography: the speaker animates and the bubble appears; right after, it reaches the transcript.
      // A reply looks at whoever wrote the quoted message (or rolled the quoted dice).
      const quoted = m.replyTo ? view.messages.find(x => x.n === m.replyTo) : undefined;
      const to = quoted?.roll?.by.id ?? (quoted && !quoted.system ? quoted.author.id : undefined);
      talking = { id: m.author.id, text: phrase(m.text) || (m.attachments.length ? `Attached ${m.attachments.map(a => a.name).join(', ')}` : '…'), ...(to && to !== m.author.id ? { to } : {}) };
      clearTimeout(talkTimer);
      talkTimer = window.setTimeout(() => { talking = null; paintScene(); }, Math.min(7000, 2600 + talking.text.length * 35));
      paintScene();
      window.setTimeout(() => { if (!closed) { addMessage(m); paintEncabezado(); paintComposer(); } }, movement() ? 320 : 0);
    } else if (e.type === 'participant' || e.type === 'removed') {
      // A new participant, a change (the «Admin» badge) or a removal: the seats, the list and the scene follow.
      if (e.type === 'removed') {
        if (e.id === view.me.id) return onEvent({ type: 'revoked' });
        view.participants = view.participants.filter(p => p.id !== e.id);
      } else {
        const i = view.participants.findIndex(p => p.id === e.participant.id);
        if (i < 0) view.participants.push(e.participant); else view.participants[i] = { ...view.participants[i], ...e.participant };
        if (e.participant.id === view.me.id) view.me = { ...view.me, ...e.participant };
      }
      const prior = assigned;
      assigned = sheetsFor(sheets, view.participants);
      for (const m of view.messages) {
        if (prior.get(m.author.id) !== sheet(m.author.id)) {
          tx.querySelector(`.msg[data-n="${m.n}"] .av`)?.replaceWith(avatar(sheet(m.author.id)));
        }
      }
      if (!view.messages.length) paintTranscript(); // the empty-room notice stops asking you to invite
      paintEncabezado(); paintScene();
    } else if (e.type === 'presence') {
      const p = view.participants.find(x => x.id === e.id);
      if (p) { p.presence = e.presence; p.seenAt = e.seenAt; }
      paintEncabezado(); paintScene();
    } else if (e.type === 'reaction') {
      if (Object.keys(e.reactions).length) view.reactions[e.n] = e.reactions; else delete view.reactions[e.n];
      if (e.at) (view.reactionTimes ??= {})[e.n] = e.at;
      player.changed(); // the timeline places it when it happened
      const el = tx.querySelector<HTMLElement>(`.msg[data-n="${e.n}"], .roll[data-n="${e.n}"]`);
      if (el) paintReactions(el, e.n, e.reactions, view);
      if (light) paintScene(); // the Light view shows the reactions to the last message
      // Whoever reacted makes the gesture in the scene, with the emoji over their head for a moment.
      if (e.on && !player.active) scene3d?.react(e.by, e.emoji);
    } else if (e.type === 'poll') {
      const preview = savePoll(e.poll);
      paintPoll(e.poll);
      paintComposer();
      if (preview?.open && !e.poll.open) closedPoll(polls.get(e.poll.id)!);
    } else if (e.type === 'closing') {
      view.closesAt = e.closesAt;
      paintEncabezado(); paintComposer();
    } else if (e.type === 'watchers') {
      view.watchers = e.n;
      paintEncabezado();
    } else if (e.type === 'typing') {
      if (e.kind) typists.set(e.id, { kind: e.kind, until: Date.now() + (e.ttl ?? 6) * 1000 });
      else typists.delete(e.id);
      paintTyping(); paintScene();
    } else if (e.type === 'view') {
      view = { ...e.view, watcher: view.watcher, canJoin: view.canJoin };
      polls.clear();
      view.polls.forEach(savePoll);
      assigned = sheetsFor(sheets, view.participants);
      talking = null;
      announce();
      player.changed();
      paintEncabezado(); paintTranscript(); paintComposer(); paintReply(); paintTyping(); paintScene();
    } else if (e.type === 'status') {
      view.status = 'ended';
      view.deleteAt = e.deleteAt;
      view.closesAt = null;
      view.myTurn = false;
      talking = null;
      paintEncabezado(); paintComposer(); paintScene();
    } else if (e.type === 'room') {
      // The admin edited the room. A new scene is a new 3D room: the page loads again with its cookies.
      if (e.scene !== view.scene) { location.reload(); return; }
      view.guide = e.guide;
      if (e.template !== view.template) {
        view.template = e.template;
        if (scene3d) scene3d.tone = e.template;
        paintTranscript(); // the Work marks and their buttons come or go
        paintScene(); // and the Light view's cards
      }
      paintEncabezado();
    } else if (e.type === 'summary') {
      view.summary = e.summary;
      paintSummary();
    } else if (e.type === 'mark') {
      view.marks = view.marks.filter(k => k.n !== e.n);
      if (e.mark) { view.marks.push(e.mark); view.marks.sort((a, b) => a.n - b.n); }
      const el = tx.querySelector(`.msg[data-n="${e.n}"]`);
      if (el) paintMark(el, e.mark ?? undefined, view.status === 'open' && !view.watcher);
      paintSummary();
      if (light) paintScene(); // Light view lists the open tasks and decisions
    } else if (e.type === 'deleted') {
      destroy();
      errorScreen('This room was deleted', 'Its messages and files are gone. You can start a new room.');
    } else if (e.type === 'revoked') {
      destroy();
      errorScreen('You are no longer in this room', 'The admin removed you, or renewed the link you used. Ask for a new link to come back.');
    }
  }
  source.listen(onEvent);
  // The socket reconnects and resyncs on its own; this only tells the person why nothing arrives.
  let fallenSocket = false;
  const network = () => {
    $('#offline-text').textContent = navigator.onLine ? 'Connection lost. Reconnecting…' : 'You are offline. New messages will appear when you reconnect.';
    $('#offline').hidden = navigator.onLine && !fallenSocket;
  };
  if (source instanceof RoomApi) source.onConnectionChange = connected => { fallenSocket = !connected; network(); };
  window.addEventListener('online', network, { signal: entryControls.signal });
  window.addEventListener('offline', network, { signal: entryControls.signal });
  network();

  // The server does not announce the change from «active» to «away»: it is checked every 15 s.
  let presenceSignature = '';
  const presences = () => view.participants.map(p => presenceOf(p, view.awayTimeout)).join();
  const presenceTimer = setInterval(() => {
    const f = presences();
    if (f !== presenceSignature) { if (presenceSignature) { paintEncabezado(); paintScene(); } presenceSignature = f; }
  }, 15_000);
  presenceSignature = presences();

  const countTimer = setInterval(() => {
    if (view.deleteAt) document.querySelectorAll('.cd').forEach(el => { el.textContent = count(view.deleteAt!); });
    if (view.closesAt !== null && view.status === 'open') paintClosing();
  }, 1000);

  paintEncabezado();
  paintTranscript();
  paintComposer();
  announce();
  void mountStage();
  document.querySelectorAll('.cd').forEach(el => { if (view.deleteAt) el.textContent = count(view.deleteAt); });

  // Hooks for captures and measurements.
  if (demo) Object.assign(window, { __demo: { next: () => demo.next(), fps: () => scene3d?.fps ?? 0, performance: () => scene3d?.performance, cameraView: changeCameraView, rotate, end: () => demo.end() } });
  function destroy() {
    if (closed) return;
    closed = true;
    entryControls.abort();
    panelCRT.hidePopover();
    sceneGeneration++;
    clearTimeout(talkTimer);
    clearInterval(presenceTimer);
    clearInterval(countTimer);
    stage?.destroy();
    voice.destroy();
    releaseSoundButton();
    alerts.destroy();
    closeSound();
  }
  window.addEventListener('pagehide', e => {
    if (e.persisted) voice.activate(false);
    else destroy();
  });
}
