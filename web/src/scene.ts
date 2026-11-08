// Full-resolution scene with shared depth, 3D characters built in code and real-time CRT reconstruction.
import * as THREE from 'three';
import type { Scene } from './data';
import { badge, liveCanvas, hasSprite, type Status, type Sheet } from './characters';
import { SCENES, type Place, type Room } from './rooms';
import { animateCRT, applyCRT, createCrtMaterial } from './crt';
import { INITIAL_CRT, type CrtSettings } from './crt-settings';
import { PALETTE_GLSL, paletteUniforms, applyPalette } from './postprocess';
import { warm, createCharacter3D, pinOutline, Routines, type Character3D } from './characters3d';
import type { Face } from './characters3d/routines';
import { FILL } from './characters3d/builder';
import { Director, lidWall, type ShotType, type Tone } from './cinema-camera';
import { moment } from './rooms/common';
import { localHour } from './rooms/hour';
import { AttachmentScreen, type Shown } from './attachment-screen';
import { BoardSurface, type Drawing } from './board-surface';

export type Mark = 'last' | 'listening' | 'away' | null;
/**
 * `game`: in Game rooms, the sheet line over the plate (name, class and level, an hp bar) and the GM badge.
 * `typing`: a person writing or an agent thinking: a bubble with three dots over the plate.
 */
export type Figure = { id: string; name: string; agent: string | null; sheet: Sheet; mark: Mark; status: Status; me: boolean; game?: { line: string; hp?: number; max?: number; gm?: boolean }; typing?: 'writing' | 'thinking' };
/** `board`: the last attachment, for the room's display (see `attachment-screen.ts`). */
/** `balloon.to`: when the speaker replies to someone's message, who that is (it talks to them). */
/** `drawing`: the room's board (Q164), on the room's own whiteboard, or on the display while it is newer than the last file. */
export type SceneStatus = { scene: Scene; figures: Figure[]; balloon: { id: string; text: string; to?: string } | null; ended: boolean; board?: Shown | null; drawing?: Drawing | null };
export interface Stage { update(e: SceneStatus): void; destroy(): void }
/** Isometric (the default), cinematic (directs itself) or free (a perspective the user orbits). */
export type CameraView = 'isometric' | 'cinematic' | 'free';
export const CAMERA_VIEWS: CameraView[] = ['isometric', 'cinematic', 'free'];

export const CONFIG = {
  elevation: number('elevation', 31),   // degrees above the horizon
};

function number(name: string, fallback: number) {
  const v = Number(new URLSearchParams(location.search).get(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG_POST = /* glsl */ `
uniform sampler2D tColor, tNormal, tDepth;
uniform vec2 uRes;
uniform float uDepth, uNear, uFar, uPersp;
varying vec2 vUv;

// Depth in meters: orthographic is already linear; perspective is not.
float meters(float d) { return uPersp > 0.5 ? uNear * uFar / (uFar - d * (uFar - uNear)) : uNear + d * (uFar - uNear); }

${PALETTE_GLSL}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 px = 1.0 / uRes;
  vec4 c = texture2D(tColor, vUv);
  float d = meters(texture2D(tDepth, vUv).r);
  vec3 n = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
  float depth = 0.0, nor = 0.0;
  vec2 ofs[4] = vec2[4](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1));
  for (int i = 0; i < 4; i++) {
    vec2 q = vUv + ofs[i] * px;
    float dv = meters(texture2D(tDepth, q).r);
    depth += max(dv - d, 0.0);
    vec3 nv = texture2D(tNormal, q).rgb * 2.0 - 1.0;
    float side = smoothstep(-0.01, 0.01, dot(n - nv, vec3(1.0, 1.0, 1.0)));
    float near = 1.0 - smoothstep(0.0, uDepth, d - dv);
    nor += (1.0 - dot(n, nv)) * side * near;
  }
  float edgeP = step(uDepth, depth);
  float edgeN = step(0.4, nor) * (1.0 - edgeP);
  vec3 lin = c.rgb * (edgeP > 0.0 ? 0.7 : edgeN > 0.0 ? 1.12 : 1.0);
  vec3 col = srgb(lin);
  gl_FragColor = vec4(reducePalette(col, gl_FragCoord.xy), 1.0);
}`;

/**
 * `short`: what the plate shows on a phone. `width` and `height`: plate size (0 = measure). `run`: how far it rises to avoid another one.
 * `head`: where the head is on screen (overlay px), for a tap. `shown`: on a phone, until when (ms) a tap keeps this plate visible.
 */
type Character = { figure: Figure; place: Place | null; plate: HTMLElement; model: Character3D | null; short: string; width: number; height: number; open: boolean; run: number; head: [number, number] | null; shown: number };

// One renderer per canvas: on dispose() three.js does not free its 4 empty textures, 3 working framebuffers
// or the shadow program variants, and the canvas context stays alive when the scene is rebuilt.
let shared: THREE.WebGLRenderer | null = null;
function rendererOf(canvas: HTMLCanvasElement) {
  if (shared?.domElement === canvas) return shared;
  shared?.dispose();
  const r = shared = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
  r.setPixelRatio(1);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  // The sun's shadow changes little: it is redone when walls move, when the room changes and every half second.
  r.shadowMap.autoUpdate = false;
  return r;
}

/** The gesture (and face) of each reaction emoji: 👍 nods, ❤️ nods smiling, 😂 laughs, 😮 is surprised, 🎉 claps, 🤔 thinks. */
const REACTION_GESTURES: Record<string, ['nod' | 'clap' | 'laugh' | 'surprise' | 'contemplate', Face?]> = {
  '👍': ['nod'], '❤️': ['nod', 'cheerful'], '😂': ['laugh'], '😮': ['surprise'], '🎉': ['clap'], '🤔': ['contemplate'],
};

export class Scene3D implements Stage {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.OrthographicCamera();
  private world = new THREE.Scene();
  private rtColor = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private rtNormal = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1), samples: 4 });
  private rtPost = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private normalMat = new THREE.MeshNormalMaterial();
  private post: THREE.ShaderMaterial;
  private scenePost = new THREE.Scene();
  private sceneCrt = new THREE.Scene();
  private crtMaterial: THREE.ShaderMaterial;
  private cameraPost = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private room: Room | null = null;
  /** The room's display with the last attachment. */
  private screen: AttachmentScreen | null = null;
  private surface: BoardSurface | null = null;
  private characters = new Map<string, Character>();
  private destroyed = false;
  private status: SceneStatus | null = null;
  private balloon: HTMLElement;
  private rotation = 0;                 // target view, in quarter turns
  private az = Math.PI / 4;         // current azimuth (animated)
  private resolution = { w: 1, h: 1, scale: 1, half: 1, crt: true };
  private previous = 0;
  private lastShadow = -1;
  private frames: number[] = [];
  /**
   * Automatic quality: below 50 fps for 3 s it turns off the sun shadow and keeps half of the
   * particles. It comes back after `wait` seconds near the measured screen rate (`refreshRate`,
   * the best 2 s average seen): 57 fps at 60 Hz or more, 47 at 50 Hz. If it drops again soon after coming back,
   * the wait doubles (up to 2 min), so it does not flicker between the two states.
   */
  private quality = { low: false, since: -1, rose: -Infinity, wait: 10, calm: 0, refreshRate: 0 };
  private raf = 0;
  private obs: ResizeObserver;
  private entry = new AbortController();
  private pan = new THREE.Vector2();
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private drag: { id: number; x: number; y: number; move: boolean } | null = null;
  private mode: CameraView = 'isometric';
  /** Camera for the cinematic and free views. */
  private persp = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
  private director = new Director();
  /** The cinematic camera's tone: the room template (Work holds shots longer, Game is more dramatic). */
  set tone(t: Tone) { this.director.tone = t; }
  /** Free view: orbit around `look`. */
  private free = { az: Math.PI / 4, el: THREE.MathUtils.degToRad(31), dist: 12.5, look: lookFree(Math.PI / 4) };
  /** Free view distance on entry (100 %): the one that frames the whole room in the canvas (see `measure`). */
  private freeBase = 12.5;
  private calls = 0;
  private settingsCRT = { ...INITIAL_CRT };
  private heat = warm(this.world);
  /** Characters that get up, walk and do things when they are not talking. */
  private routines: Routines | null = null;
  movement = () => true;
  crt = true;
  /** Fast-paced routines (the home page). */
  fastRoutines = false;
  /** Called right after each frame is drawn, while the canvas still holds it (the movie copies it then). */
  onFrame: ((canvas: HTMLCanvasElement) => void) | null = null;
  /** The movie draws at this exact size (1280 × 720), letterboxed in the frame; null: the frame's size. */
  private recordSize: { w: number; h: number } | null = null;
  /** The replay's proposed shot for the cinematic camera (see `Director.plan`). */
  private shotPlan: Director['plan'] = null;

  constructor(private container: HTMLElement, private canvas: HTMLCanvasElement, private layer: HTMLElement, private viewChange = (_zoom: number) => {}) {
    this.renderer = rendererOf(canvas);
    this.post = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG_POST,
      uniforms: {
        tColor: { value: this.rtColor.texture }, tNormal: { value: this.rtNormal.texture }, tDepth: { value: this.rtNormal.depthTexture },
        uRes: { value: new THREE.Vector2() }, uDepth: { value: 0.2 }, uNear: { value: 0.1 }, uFar: { value: 80 }, uPersp: { value: 0 },
        ...paletteUniforms(),
      },
    });
    this.scenePost.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.crtMaterial = createCrtMaterial(this.rtPost.texture);
    this.sceneCrt.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.crtMaterial));
    this.balloon = document.createElement('div');
    this.balloon.className = 'balloon';
    layer.append(this.balloon);
    this.obs = new ResizeObserver(() => this.measure());
    this.obs.observe(container.parentElement!);
    this.measure();
    this.placeCamera();
    this.connectCamera();
    const lap = (ms: number) => { this.raf = requestAnimationFrame(lap); this.frame(ms); };
    this.raf = requestAnimationFrame(lap);
    // To check the shots from a script (faces, cut furniture): demo only.
    if (/[?&]demo=1/.test(location.search)) Object.assign(window, { __scene: { THREE, scene: this } });
  }

  /** Frames per second over the last 2 s. */
  get fps() {
    const c = this.frames;
    return c.length > 1 ? Math.round(((c.length - 1) * 1000) / (c[c.length - 1] - c[0])) : 0;
  }

  get view() { return ((this.rotation % 4) + 4) % 4; }
  get models() { return [...this.characters.values()].flatMap(p => (p.model ? [p.model] : [])); } // for the sound of their moments

  /** For checking: fps, draw calls of the last frame, the longest frame in the last 2 s (ms) and the cinematic shot. */
  get performance() {
    const c = this.frames;
    let worst = 0;
    for (let i = 1; i < c.length; i++) worst = Math.max(worst, c[i] - c[i - 1]);
    const cinema = this.mode === 'cinematic';
    return { fps: this.fps, calls: this.calls, worst: Math.round(worst * 10) / 10, shot: cinema ? this.director.shot?.key ?? null : null, cut: cinema ? Math.round(this.director.cost * 10) / 10 : null };
  }

  /**
   * Camera view. Isometric is the default; cinematic directs itself (see `cinema-camera.ts`); free
   * orbits by dragging, zooms with the wheel and pans with Shift or the right button.
   */
  get cameraView() { return this.mode; }
  set cameraView(v: CameraView) {
    if (v === this.mode) return;
    this.dragTerminar();
    this.mode = v;
    this.canvas.dataset.camera = v;
    if (v === 'free') this.free = { az: this.az, el: THREE.MathUtils.degToRad(CONFIG.elevation), dist: this.freeBase, look: lookFree(this.az).add(new THREE.Vector3(this.pan.x, 0, this.pan.y)) };
    if (v === 'cinematic') this.newDirector();
    this.viewChange(this.zoom);
  }

  private get cam(): THREE.Camera { return this.mode === 'isometric' ? this.camera : this.persp; }
  /** Zoom shown in the interface: the isometric zoom or, in the free view, the distance. */
  private get zoom() { return this.mode === 'free' ? this.freeBase / this.free.dist : this.camera.zoom; }

  private newDirector() {
    this.director = new Director();
    this.director.plan = this.shotPlan;
    this.director.room = this.room;
    this.director.appearance = this.persp.aspect;
  }

  /** The replay's shot for this take (null: the director chooses). */
  plan(p: Director['plan']) { this.shotPlan = p; this.director.plan = p; }

  /** The cinematic camera's current shot type (the storyboard says how each take was filmed); null in other views. */
  get shotType() { return this.mode === 'cinematic' ? this.director.shot?.type ?? null : null; }

  /** Draws at a fixed size for the movie (null: back to the frame's size). */
  record(size: { w: number; h: number } | null) { this.recordSize = size; this.measure(); }

  private get activeCrt() { return this.crt && this.settingsCRT.intensity > 0; }
  /** With the CRT the image has 240 rows: past 250 % only its pixels get bigger. */
  private get maxZoom() { return this.activeCrt ? 2.5 : 4; }

  configureCRT(settings: CrtSettings) {
    this.settingsCRT = { ...settings };
    const active = this.activeCrt;
    // Without the CRT the canvas is drawn at screen resolution (see `measure`): the size changes.
    if (active !== this.resolution.crt) { this.measure(); return; }
    applyCRT(this.crtMaterial, settings);
    const { w, h } = this.resolution;
    if (this.camera.zoom > this.maxZoom) {
      this.camera.zoom = this.maxZoom;
      this.camera.updateProjectionMatrix();
      if (this.mode === 'isometric') this.viewChange(this.maxZoom);
    }
    const rows = active ? Math.min(h, Math.round(settings.resolution)) : h;
    const columns = Math.max(1, Math.round(rows * w / h));
    this.rtPost.setSize(columns, rows);
    this.crtMaterial.uniforms.uMediaResolution.value.set(columns, rows);
    applyPalette(this.post, settings.palette, settings.dithering, settings.ditherPattern, active);
  }

  zoomIn(factor: number, point?: { x: number; y: number }) {
    if (this.mode === 'cinematic') return;
    if (this.mode === 'free') {
      this.free.dist = THREE.MathUtils.clamp(this.free.dist / factor, 1.2, Math.max(18, this.freeBase * 1.4));
      this.viewChange(this.zoom);
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const { x, y } = point ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const before = this.groundPoint(x, y);
    this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * factor, 0.65, this.maxZoom);
    this.camera.updateProjectionMatrix();
    const after = this.groundPoint(x, y);
    if (before && after) this.movePan(before.x - after.x, before.z - after.z);
    this.placeCamera();
    this.viewChange(this.camera.zoom);
  }

  resetView() {
    if (this.mode === 'cinematic') return;
    if (this.mode === 'free') {
      this.free = { az: Math.PI / 4, el: THREE.MathUtils.degToRad(CONFIG.elevation), dist: this.freeBase, look: lookFree(Math.PI / 4) };
      this.viewChange(1);
      return;
    }
    this.pan.set(0, 0);
    this.camera.zoom = 1;
    this.rotation = 0;
    this.az = Math.PI / 4;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
    this.viewChange(1);
  }

  private groundPoint(x: number, y: number) {
    const rect = this.canvas.getBoundingClientRect();
    const nx = (x - rect.left) / rect.width * 2 - 1, ny = 1 - (y - rect.top) / rect.height * 2;
    const k = this.crt ? this.crtMaterial.uniforms.uCrtWarp.value * 0.1 : 0;
    // Screen glass coordinates -> scene coordinates, using the shader's curve().
    this.ray.setFromCamera(new THREE.Vector2(nx * (1 + ny * ny * k), ny * (1 + nx * nx * k)), this.camera);
    return this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  private movePan(x: number, z: number) {
    this.pan.x = THREE.MathUtils.clamp(this.pan.x + x, -8, 8);
    this.pan.y = THREE.MathUtils.clamp(this.pan.y + z, -8, 8);
  }

  private shift(x: number, y: number, dx: number, dy: number) {
    const before = this.groundPoint(x, y), after = this.groundPoint(x + dx, y + dy);
    if (before && after) this.movePan(before.x - after.x, before.z - after.z);
    this.placeCamera();
  }

  private dragTerminar = () => {
    const id = this.drag?.id;
    this.drag = null;
    this.canvas.classList.remove('dragging');
    if (id !== undefined && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
  };

  private connectCamera() {
    const canvas = this.canvas, signal = this.entry.signal;
    canvas.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey || this.mode === 'cinematic') return; // the cinematic view lets the page scroll
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      this.zoomIn(Math.exp(-THREE.MathUtils.clamp(e.deltaY * unit, -500, 500) * 0.0014), { x: e.clientX, y: e.clientY });
    }, { passive: false, signal });
    // Phone: only some plates show (see `locateLayer`); a tap on a character shows its plate, with the full name, for a few seconds.
    canvas.addEventListener('click', e => {
      if (!PHONE.matches) return;
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best: Character | null = null, near = Infinity;
      for (const p of this.characters.values()) {
        if (!p.head) continue;
        // From just over the head to about a seated body below it.
        const dx = Math.abs(x - p.head[0]), dy = y - p.head[1], d = dx + Math.abs(dy - 18);
        if (dx < 26 && dy > -12 && dy < 60 && d < near) { best = p; near = d; }
      }
      if (best) best.shown = performance.now() + SHOWN_MS;
    }, { signal });
    canvas.addEventListener('contextmenu', e => { if (this.mode === 'free') e.preventDefault(); }, { signal });
    canvas.addEventListener('pointerdown', e => {
      // Free: the left button orbits and the right one (or Shift) pans. Isometric: dragging pans.
      const free = this.mode === 'free';
      if ((e.button !== 0 && !(free && e.button === 2)) || !e.isPrimary || e.pointerType === 'touch' || this.mode === 'cinematic') return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, move: !free || e.button === 2 || e.shiftKey };
      canvas.classList.add('dragging');
    }, { signal });
    canvas.addEventListener('pointermove', e => {
      const a = this.drag;
      if (!a || a.id !== e.pointerId) return;
      if (!(e.buttons & 3)) { this.dragTerminar(); return; }
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (this.mode === 'isometric') this.shift(a.x, a.y, dx, dy);
      else if (a.move || e.shiftKey) this.moveFree(dx, dy);
      else this.orbit(-dx * 0.008, dy * 0.006);
      a.x = e.clientX; a.y = e.clientY;
    }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, this.dragTerminar, { signal });
    window.addEventListener('blur', this.dragTerminar, { signal });
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.mode === 'cinematic') return;
      const arrow = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key);
      if (e.key === '+' || e.key === '=') this.zoomIn(1.2);
      else if (e.key === '-') this.zoomIn(1 / 1.2);
      else if (e.key === 'Home' || e.key === '0') this.resetView();
      else if (arrow >= 0 && this.mode === 'free') this.orbit([0.15, -0.15, 0, 0][arrow], [0, 0, 0.08, -0.08][arrow]);
      else if (arrow >= 0) {
        const rect = canvas.getBoundingClientRect();
        this.shift(rect.left + rect.width / 2, rect.top + rect.height / 2,
          e.key === 'ArrowLeft' ? 60 : e.key === 'ArrowRight' ? -60 : 0,
          e.key === 'ArrowUp' ? 60 : e.key === 'ArrowDown' ? -60 : 0);
      } else return;
      e.preventDefault();
    }, { signal });
  }

  private orbit(daz: number, dEl: number) {
    const l = this.free;
    l.az += daz;
    // From 18° up: any lower, zooming out shows the room edge-on with half the frame black.
    l.el = THREE.MathUtils.clamp(l.el + dEl, THREE.MathUtils.degToRad(18), THREE.MathUtils.degToRad(85));
  }

  /** Moves the orbit point over the floor, in the drag direction on screen. */
  private moveFree(dx: number, dy: number) {
    const l = this.free, k = l.dist * 0.0016, s = Math.sin(l.az), c = Math.cos(l.az);
    l.look.x = THREE.MathUtils.clamp(l.look.x - (c * dx + s * dy) * k, -5, 5);
    l.look.z = THREE.MathUtils.clamp(l.look.z - (-s * dx + c * dy) * k, -5, 5);
  }

  private placeFree() {
    const l = this.free, c = this.persp;
    c.position.set(Math.sin(l.az) * Math.cos(l.el), Math.sin(l.el), Math.cos(l.az) * Math.cos(l.el)).multiplyScalar(l.dist).add(l.look);
    c.lookAt(l.look);
    Object.assign(c, { fov: 40, near: 0.05, far: 60 });
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** Isometric only: in the other views the camera does not turn in quarters. */
  rotate(dir: 1 | -1) {
    if (this.mode !== 'isometric') return;
    this.rotation += dir;
    if (!this.movement()) this.az = Math.PI / 4 + this.rotation * (Math.PI / 2);
  }

  update(e: SceneStatus) {
    if (!this.room || this.room.scene !== e.scene) this.putRoom(e.scene);
    if (this.status?.ended !== e.ended) this.room!.end(e.ended);
    // A new attachment while in the room (not on entry or on a room change): the camera operator may take a short shot of it.
    // The board: on the room's own surface; without one, on the display while it is the newest thing. A new drawing gets a shot.
    const d = e.drawing ?? null, fresh = !!d && !!this.status && this.status.scene === e.scene && this.status.drawing?.n !== d.n;
    if (this.surface?.show(d) && fresh && d.items.length && !this.surface.surface.flat) this.director.showScreen(this.surface.display);
    const board = !this.surface && d?.newest && d.items.length ? { id: `board-${d.n}`, name: 'Board', type: 'image/png', size: 0, by: d.by, url: '', drawing: d } : e.board ?? null;
    if (this.screen?.show(board) && board && this.status && this.status.scene === e.scene && this.status.board?.id !== board.id && !this.screen.display.busy?.()) this.director.showScreen(this.screen.display);
    const live = new Set(e.figures.map(f => f.id)), brief = initials(e.figures.map(f => f.name));
    for (const [id, p] of this.characters) if (!live.has(id)) { this.removeCharacter(p); this.characters.delete(id); }
    e.figures.forEach((f, i) => {
      let p = this.characters.get(f.id);
      if (!p || p.figure.sheet !== f.sheet) {
        if (p) this.removeCharacter(p);
        p = this.createCharacter(f);
        this.characters.set(f.id, p);
      }
      p.figure = f;
      p.short = brief[i];
      p.place = this.placeFor(i, e.figures);
      p.model?.sit(p.place);
      this.paintPlate(p);
    });
    this.status = e;
    const talking = e.balloon && this.characters.get(e.balloon.id);
    if (e.balloon && talking?.place) {
      // Rebuilt only when the speaker or the text changes, so the portrait does not restart on every presence change.
      const key = `${e.balloon.id}|${e.balloon.text}`;
      if (this.balloon.dataset.key !== key) {
        this.balloon.dataset.key = key;
        this.balloon.innerHTML = '';
        const who = document.createElement('b');
        who.textContent = talking.figure.name;
        const text = document.createElement('span');
        text.textContent = e.balloon.text;
        const body = document.createElement('div');
        body.append(who, text);
        // Dialogue-style portrait: the front sprite with the «talk» animation.
        const portrait = hasSprite(talking.figure.sheet) ? liveCanvas(talking.figure.sheet, 64, 'portrait') : null;
        this.balloon.classList.toggle('with-portrait', !!portrait);
        this.balloon.append(...(portrait ? [portrait, body] : [body]));
      }
      this.balloon.dataset.id = e.balloon.id;
      this.balloon.classList.add('visible');
    } else { this.balloon.classList.remove('visible'); delete this.balloon.dataset.key; }
  }

  destroy() {
    this.destroyed = true;
    this.dragTerminar();
    this.entry.abort();
    cancelAnimationFrame(this.raf);
    this.obs.disconnect();
    this.rtColor.dispose();
    this.rtNormal.dispose();
    this.rtPost.dispose();
    this.post.dispose();
    this.crtMaterial.dispose();
    this.normalMat.dispose();
    this.heat.release();
    if (this.room) this.releaseRoom();
    for (const p of this.characters.values()) this.removeCharacter(p);
    for (const scene of [this.scenePost, this.sceneCrt]) scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    // The canvas keeps its WebGL context: leave unpack state clean for the next renderer (Light view, retry).
    this.renderer.resetState();
    this.layer.innerHTML = '';
  }

  private removeCharacter(p: Character) {
    p.model?.release();
    p.plate.remove();
  }

  private releaseRoom() {
    this.world.remove(this.room!.group);
    this.room!.group.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        o.geometry.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
        for (const m of [o.material].flat() as THREE.MeshLambertMaterial[]) { m.dispose(); m.map?.dispose(); m.emissiveMap?.dispose(); }
      }
      if (o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight || o instanceof THREE.SpotLight) o.shadow.dispose();
    });
  }

  /** Seat of figure `i`. A room with a head seat (the tavern's master chair) gives it to the game master; the rest keep their order. */
  private placeFor(i: number, figures: Figure[]): Place | null {
    const s = this.room!, gm = s.head ? figures.findIndex(f => f.game?.gm) : -1;
    if (gm < 0) return s.seats[i] ?? null;
    if (i === gm) return s.head!;
    return s.seats.filter(l => l !== s.head)[i < gm ? i : i - 1] ?? null;
  }

  private putRoom(scene: Scene) {
    if (this.room) this.releaseRoom();
    const s = this.room = SCENES[scene].create();
    this.world.add(s.group);
    this.world.background = new THREE.Color(s.rear);
    this.quality.calm = performance.now() / 1000 + 4;
    this.putQuality(this.quality.low);
    this.room.end(!!this.status?.ended);
    this.routines = new Routines(s, this.fastRoutines || undefined);
    this.screen = s.display ? new AttachmentScreen(s.display) : null;
    this.surface = s.whiteboard ? new BoardSurface(s.whiteboard) : null;
    this.newDirector();
  }

  private createCharacter(f: Figure): Character {
    const plate = document.createElement('div');
    // No body yet (the model is built separately): the plate does not float alone; it fades in when the body arrives.
    plate.className = 'plate no-body';
    this.layer.append(plate);
    const seed = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    const p: Character = { figure: f, place: null, plate, model: null, short: '', width: 0, height: 0, open: false, run: 0, head: null, shown: 0 };
    createCharacter3D(f.sheet.id, seed).then(m => {
      if (this.destroyed || this.characters.get(f.id) !== p) { m.release(); return; }
      p.model = m;
      this.world.add(m.group);
      m.sit(p.place);
    }).catch(error => {
      if (this.destroyed || this.characters.get(f.id) !== p) return;
      plate.textContent = `${f.name} · character unavailable`;
      plate.dataset.failure = ''; // no body ever: the plate says so
      console.error(error);
    });
    return p;
  }

  private paintPlate(p: Character) {
    const f = p.figure, key = `${f.name}|${p.short}|${f.mark}|${f.agent}|${f.me}|${f.typing ?? ''}|${JSON.stringify(f.game ?? '')}`;
    if (p.plate.dataset.key === key) return;
    p.plate.dataset.key = key;
    p.width = 0;
    p.plate.dataset.mark = f.mark ?? '';
    // My plate: the home page and the room highlight it from CSS.
    if (f.me) p.plate.dataset.me = 'true';
    else delete p.plate.dataset.me;
    p.plate.innerHTML = '';
    if (f.agent) p.plate.append(badge(f.agent));
    const n = document.createElement('span');
    n.className = 'name';
    n.textContent = short(f.name);
    n.dataset.short = p.short;
    p.plate.append(n);
    if (f.mark) p.plate.insertAdjacentHTML('beforeend', `<svg class="ic" aria-hidden="true"><use href="#i-${f.mark}"/></svg>`);
    // Writing or thinking: three dots in a small bubble above the plate (the composer says it in words).
    if (f.typing) p.plate.insertAdjacentHTML('beforeend', `<span class="typing-bubble ${f.typing}" aria-hidden="true"><i></i><i></i><i></i></span>`);
    // Game rooms: a small sheet line above the name (the plate grows upward, away from the face and the bubble).
    const g = f.game;
    p.plate.classList.toggle('with-sheet', !!g);
    if (g) {
      const line = document.createElement('span');
      line.className = 'sheet-plate';
      line.textContent = g.line;
      if (g.gm) line.insertAdjacentHTML('afterbegin', '<b class="gm">GM</b>');
      if (g.max) line.insertAdjacentHTML('beforeend', `<span class="hp" title="HP ${g.hp} of ${g.max}"><i style="width:${Math.max(0, Math.min(100, Math.round((g.hp! * 100) / g.max)))}%"></i></span>`);
      p.plate.prepend(line);
    }
  }

  /**
   * Someone reacted to a message: the emoji floats over their head and, seated and with motion, they make the gesture that
   * goes with it (the routines' reactions, with their face). HTML over the canvas: no draw call stays.
   */
  react(id: string, emoji: string) {
    const gesture = REACTION_GESTURES[emoji];
    const model = this.characters.get(id)?.model;
    if (gesture && model && this.movement()) this.routines?.reactNow(model, gesture[0], gesture[1]);
    this.float(id, `<span class="float-emoji">${emoji}</span>`);
  }

  /** A short HTML burst over a character (a roll's total): it rides on their plate and removes itself. No draw call. */
  float(id: string, html: string) {
    const p = this.characters.get(id);
    if (!p) return;
    const el = document.createElement('span');
    el.className = `float${this.movement() ? '' : ' still'}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = html;
    p.plate.append(el);
    setTimeout(() => el.remove(), 2600);
  }

  private measure() {
    const box = this.container.parentElement!;
    const controls = box.querySelector<HTMLElement>('.controls');
    // The room's timeline is a row of its own under the canvas (replay-ui.ts).
    const reservation = (controls && window.innerWidth <= 700 ? controls.offsetHeight + 14 : 0) + (box.querySelector<HTMLElement>(':scope > .timeline')?.offsetHeight ?? 0);
    const height = Math.max(64, box.clientHeight - reservation);
    // With the CRT the final image has 240 rows: 1.5 million pixels is more than enough. Without the CRT and at high quality, up to the
    // screen's real resolution (4 million: 2560 × 1440 at 1×), so it does not look soft.
    const crt = this.activeCrt, sharp = !crt && !this.quality.low;
    let dpr = Math.min(window.devicePixelRatio || 1, sharp ? 2 : 1.5, Math.sqrt((sharp ? 4_000_000 : 1_500_000) / Math.max(1, box.clientWidth * height)));
    let w = Math.max(64, Math.round(box.clientWidth * dpr));
    let h = Math.max(64, Math.round(height * dpr));
    // The movie: its exact size, shown as large as fits in the frame.
    if (this.recordSize) {
      ({ w, h } = this.recordSize);
      dpr = Math.max(w / Math.max(1, box.clientWidth), h / height);
    }
    this.resolution = { ...this.resolution, w, h, scale: dpr, crt };
    this.renderer.setSize(w, h, false);
    this.rtColor.setSize(w, h);
    this.rtNormal.setSize(w, h);
    this.crtMaterial.uniforms.resolution.value.set(w, h);
    this.crtMaterial.uniforms.uDisplayScale.value = dpr;
    this.configureCRT(this.settingsCRT);
    this.post.uniforms.uRes.value.set(w, h);
    this.container.style.width = `${w / dpr}px`;
    this.container.style.height = `${h / dpr}px`;
    for (const p of this.characters.values()) p.width = 0; // the phone changes the plate size
    const e = THREE.MathUtils.degToRad(CONFIG.elevation);
    const R = 5.22 * Math.SQRT2;
    const heightNecesario = (3.5 * Math.cos(e) + 2 * R * Math.sin(e)) / 2 * 1.06;
    this.resolution.half = Math.max(heightNecesario, (R * 1.04) / (w / h));
    Object.assign(this.camera, { left: -this.resolution.half * w / h, right: this.resolution.half * w / h, top: this.resolution.half, bottom: -this.resolution.half, near: 0.1, far: 80 });
    this.camera.updateProjectionMatrix();
    this.persp.aspect = this.director.appearance = w / h;
    // Free view: if it is still at 100 %, it reframes to the new canvas (the phone is narrower).
    const base = this.freeBase;
    this.freeBase = freeEncuadre(w / h);
    if (Math.abs(this.free.dist - base) < 1e-3) this.free.dist = this.freeBase;
  }

  private placeCamera() {
    const e = THREE.MathUtils.degToRad(CONFIG.elevation), dist = 40;
    const target = new THREE.Vector3(this.pan.x, 1.25, this.pan.y);
    const cam = this.camera;
    cam.position.set(Math.sin(this.az) * Math.cos(e), Math.sin(e), Math.cos(this.az) * Math.cos(e)).multiplyScalar(dist).add(target);
    cam.lookAt(target);
    cam.updateMatrixWorld();
  }

  private frame(ms: number) {
    const dt = Math.min(0.1, Math.max(0, (ms - (this.previous || ms)) / 1000)), t = ms / 1000;
    this.previous = ms;
    const moving = this.movement();
    this.frames.push(ms);
    while (this.frames.length > 2 && ms - this.frames[0] > 2000) this.frames.shift();
    if (!this.room || !this.status) return;
    this.watchQuality(t);

    const goal = Math.PI / 4 + this.rotation * (Math.PI / 2);
    this.az = moving ? this.az + (goal - this.az) * Math.min(1, dt * 7) : goal;
    if (Math.abs(goal - this.az) < 0.001) this.az = goal;
    if (this.mode === 'isometric') this.placeCamera();
    else if (this.mode === 'free') this.placeFree();

    // With someone walking, the shadow follows more often.
    if (t - this.lastShadow > (this.routines?.standing ? 0.1 : 0.5)) { this.renderer.shadowMap.needsUpdate = true; this.lastShadow = t; }
    this.room.animate(t, moving, this.quality.low);
    this.screen?.frame(t, moving);
    this.animateCharacters(t, dt, moving);
    if (this.mode === 'cinematic') {
      const held = [...this.characters.values()].flatMap(p => (p.model && p.place ? [{ id: p.figure.id, model: p.model, talk: p.figure.status === 'talk' }] : []));
      this.director.frame(this.persp, held, { pair: this.routines?.pair ?? null, group: this.routines?.group ?? [], reactors: this.routines?.reactors ?? [] }, t, dt, moving);
    }
    this.lowerWalls(dt, moving);
    // Night fill only on the characters (see `FILL` in the builder): the room stays dark, they stay readable.
    FILL.value = NIGHT_FILL * moment(localHour()).night * (this.status?.ended ? 0.6 : 1);
    animateCRT(this.crtMaterial, t, moving, this.crt, this.settingsCRT);
    this.render();
    this.onFrame?.(this.canvas);
    this.heat?.hide();
    this.locateLayer(dt, moving);
  }

  /**
   * The walls that block the view go down. Isometric: those on the camera side. Perspective: those the camera
   * is close to or behind (from inside, the back ones are not seen). In the cinematic view they drop at once: after a
   * cut the wall is not seen going down.
   */
  private lowerWalls(dt: number, moving: boolean) {
    const iso = this.mode === 'isometric', c = this.cam.position;
    const towardCam = new THREE.Vector2(Math.sin(this.az), Math.cos(this.az));
    const animate = moving && this.mode !== 'cinematic';
    for (const p of this.room!.walls) {
      const lid = iso ? p.normal.x * towardCam.x + p.normal.z * towardCam.y > 0.2 : lidWall(p.normal, c);
      const target = lid ? 0.08 : 1;
      if (p.low !== target) this.renderer.shadowMap.needsUpdate = true;
      p.low = animate ? p.low + (target - p.low) * Math.min(1, dt * 9) : target;
      if (Math.abs(p.low - target) < 0.002) p.low = target;
      p.group.scale.y = p.low;
      p.group.children.forEach((c, i) => { if (i > 1) c.visible = p.low > 0.92; });
    }
  }

  private watchQuality(t: number) {
    const c = this.quality, fps = this.fps;
    if (this.frames.length < 2 || t < c.calm) { c.since = -1; return; } // building the room causes a hitch: it does not count
    // rAF never exceeds the screen rate. ponytail: a slow machine that never reaches it retries with the growing wait.
    if (this.frames[this.frames.length - 1] - this.frames[0] > 1500) c.refreshRate = Math.max(c.refreshRate, fps);
    const change = c.low ? fps >= Math.min(57, c.refreshRate - 3) : fps < 50;
    if (!change) { c.since = -1; return; }
    if (c.since < 0) c.since = t;
    if (t - c.since < (c.low ? c.wait : 3)) return;
    c.since = -1;
    if (c.low) c.rose = t;
    else c.wait = t - c.rose < 30 ? Math.min(c.wait * 2, 120) : 10;
    this.putQuality(!c.low);
  }

  private putQuality(low: boolean) {
    const change = this.quality.low !== low;
    this.quality.low = low;
    if (change && !this.activeCrt) this.measure(); // without the CRT, low quality also lowers the resolution
    this.canvas.dataset.quality = low ? 'low' : 'high';
    // Turned off with its intensity, without rebuilding the map (see `render`): changing castShadow recompiles every
    // material, a half-second hitch right on the slow machine.
    this.room?.group.traverse(o => { if (o instanceof THREE.DirectionalLight) o.shadow.intensity = low ? 0 : 1; });
    this.renderer.shadowMap.needsUpdate = true;
  }

  private animateCharacters(t: number, dt: number, moving: boolean) {
    const end = !!this.status?.ended;
    const talkWho = [...this.characters.values()].find(p => p.figure.status === 'talk' && p.place);
    const talkWhere = talkWho && (talkWho.model?.group.position ?? talkWho.place!.pos);
    const to = this.status?.balloon?.to; // a reply: the speaker talks to the author of the quoted message
    this.routines?.frame([...this.characters.values()].flatMap(p => (p.model && p.place ? [{ model: p.model, status: p.figure.status, ...(p.figure.id === to ? { to: true } : {}) }] : [])), t, moving, this.quality.low, end);
    for (const p of this.characters.values()) {
      if (p.place && p.model) p.model.animate(p.figure.status, t, dt, moving, end, talkWho && talkWho !== p ? talkWhere! : null);
    }
  }

  private render() {
    const r = this.renderer, cam = this.cam, u = this.post.uniforms;
    // 3D outline: one pixel of the final image (240 rows with Soft CRT). In perspective it depends on the distance.
    if (cam instanceof THREE.OrthographicCamera) pinOutline((cam.top - cam.bottom) / cam.zoom / this.rtPost.height);
    else {
      const p = this.persp, perMeter = 2 * Math.tan(THREE.MathUtils.degToRad(p.fov) / 2) / this.rtPost.height;
      pinOutline(perMeter * (this.mode === 'free' ? this.free.dist : this.director.spotlight), perMeter);
    }
    const c = cam as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    u.uNear.value = c.near; u.uFar.value = c.far; u.uPersp.value = c === this.persp ? 1 : 0;
    r.info.autoReset = false;
    r.info.reset();
    if (this.quality.low) r.shadowMap.needsUpdate = false;
    cam.layers.enableAll();
    r.setRenderTarget(this.rtColor);
    r.render(this.world, cam);

    const rear = this.world.background;
    this.world.background = null;
    r.setClearColor(0x8080ff, 1);
    r.setRenderTarget(this.rtNormal);
    r.clear();
    cam.layers.set(0);
    this.world.overrideMaterial = this.normalMat;
    // The matrices were already updated in the color pass: walking the scene again is the biggest cost of the frame.
    this.world.matrixWorldAutoUpdate = false;
    r.render(this.world, cam);
    this.world.matrixWorldAutoUpdate = true;
    this.world.overrideMaterial = null;
    cam.layers.enableAll();
    this.world.background = rear;

    r.setRenderTarget(this.rtPost);
    r.render(this.scenePost, this.cameraPost);
    r.setRenderTarget(null);
    r.render(this.sceneCrt, this.cameraPost);
    this.calls = r.info.render.calls;
  }

  private locateLayer(dt: number, moving: boolean) {
    const { w, h, scale } = this.resolution, step = 1 / scale, W = w * step, H = h * step;
    const v = new THREE.Vector3(), q = new THREE.Vector3(), cam = this.cam;
    /** World point to overlay pixel; null if it is behind the camera. */
    const inScreen = (point: THREE.Vector3): [number, number] | null => {
      v.copy(point).project(cam);
      if (v.z > 1) return null;
      if (this.crt) {
        // Invert Shader Boss's curve() so DOM labels follow the glass projection.
        const x = v.x, y = v.y, k = this.crtMaterial.uniforms.uCrtWarp.value * 0.1;
        for (let i = 0; i < 3; i++) {
          v.x = x / (1 + v.y * v.y * k);
          v.y = y / (1 + v.x * v.x * k);
        }
      }
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
    };
    const shot = this.mode === 'cinematic' ? this.director.shot : null;
    // Outside the wide shots, only the plates of the people in frame.
    const inShot = shot && shot.type !== 'wide' && shot.type !== 'entry' ? shot.who : null;
    // Close shots of one person: the bubble beside their face so it does not cover it.
    const near = shot && NEAR.includes(shot.type) ? shot.who[0] : null;
    const talk = this.balloon.classList.contains('visible') ? this.balloon.dataset.id : null;
    // Measured visible and without subtitle mode: hidden ([hidden] is display: none) it would measure 0 and not fit the frame.
    delete this.balloon.dataset.loose;
    this.balloon.hidden = false;
    const width = talk ? this.balloon.offsetWidth : 0, height = talk ? this.balloon.offsetHeight : 0;
    this.balloon.hidden = true;
    this.layer.classList.toggle('with-balloon', !!talk);
    const plates: { p: Character; x: number; y: number; down: number }[] = [];
    // Phone with a full room: only the plates of who talks, who wrote last and mine; the others show on a tap (see `connectCamera`).
    const phone = PHONE.matches, now = performance.now();
    for (const p of this.characters.values()) {
      if (!p.place) { p.plate.hidden = true; continue; }
      p.plate.classList.toggle('no-body', !p.model && !('failure' in p.plate.dataset));
      if (p.model) p.model.top(q);
      else q.set(0, 0.72, 0).add(p.place.pos); // still being built: over the seat
      const s = inScreen(q);
      const out = !s || s[0] < 0 || s[0] > W || s[1] < 0 || s[1] > H;
      const f = p.figure, shown = phone && now < p.shown;
      const few = phone && !shown && !p.plate.classList.contains('open') && f.status !== 'talk' && f.id !== talk && f.mark !== 'last' && !f.me && !f.typing;
      p.plate.classList.toggle('shown', shown);
      p.head = out ? null : s;
      p.plate.hidden = out || few || (inShot !== null && !inShot.includes(p.model!));
      p.plate.classList.toggle('quiet', p.figure.id === talk);
      if (s) plates.push({ p, x: s[0], y: s[1] - 4, down: s[1] - 4 });
      if (p.figure.id !== talk) continue;
      const face = near && p.model === near ? inScreen(q.setY(q.y - 0.16)) : null;
      let x: number, y: number, tail: number;
      // Beside the face, on the side with more room (the tail points at the head); otherwise above the head; if
      // that does not fit either (close shot, head against the top edge, off frame or a phone), below as
      // a subtitle: never cut off or covering half the scene.
      const radio = face && s ? Math.max(14, Math.abs(face[1] - s[1]) * 1.4) : 0;
      const side = face && face[0] < W / 2 ? 1 : -1, sides = face ? [side, -side].map(l => face[0] + l * (radio + 10 + width / 2)) : [];
      const flank = face && face[1] > 0 && face[1] < H ? sides.find(gx => gx >= width / 2 + 6 && gx <= W - width / 2 - 6) : undefined;
      if (flank !== undefined && W >= WIDTH_SUBTITULO) {
        x = flank;
        y = THREE.MathUtils.clamp(face![1] - radio * 0.3, height + 6, H - 6);
        tail = THREE.MathUtils.clamp(face![0] - x, -width / 2 + 14, width / 2 - 14);
      } else if (!out && s![1] - 8 >= height + 6 && W >= WIDTH_SUBTITULO) {
        x = Math.min(W - width / 2 - 6, Math.max(width / 2 + 6, s![0]));
        y = s![1] - 8; tail = s![0] - x;
      } else {
        this.balloon.dataset.loose = '';
        x = W / 2; y = H - 8 - this.foot(); tail = 0;
      }
      this.balloon.hidden = false;
      this.balloon.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      this.balloon.style.setProperty('--tail', `${tail}px`);
    }
    // Plates that touch (a group by the foosball table): the one higher on screen rises until it clears the other.
    const visible = plates.filter(({ p }) => !p.plate.hidden && p.figure.id !== talk && !p.plate.classList.contains('no-body')).sort((a, b) => b.y - a.y);
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i], open = a.p.plate.matches('.open, .shown');
      if (open !== a.p.open) { a.p.open = open; a.p.width = 0; }
      if (!a.p.width) { a.p.width = a.p.plate.offsetWidth; a.p.height = a.p.plate.offsetHeight; }
      const { width: wa, height: ha } = a.p;
      for (let lap = 0; lap < 2 * i; lap++) {
        const lid = visible.slice(0, i).find(b => Math.abs(a.x - b.x) < (wa + b.p.width) / 2 + 2 && a.down > b.down - b.p.height - 1 && a.down - ha < b.down + 1);
        if (!lid) break;
        // If rising takes it out of the frame at the top (the phone), it goes beside the other one, on the side it was on.
        if (lid.down - lid.p.height - 2 - ha >= 0) a.down = lid.down - lid.p.height - 2;
        else a.x = THREE.MathUtils.clamp(lid.x + (a.x >= lid.x ? 1 : -1) * ((lid.p.width + wa) / 2 + 3), wa / 2, W - wa / 2);
      }
    }
    for (const { p, x, y, down } of plates) {
      p.run = moving ? p.run + (down - y - p.run) * Math.min(1, dt * 12) : down - y;
      p.plate.style.transform = `translate(${x}px, ${y + p.run}px) translate(-50%, -100%)`;
    }
  }

  /** What the scene picker and the controls cover at the bottom of the canvas (in overlay px): the subtitle goes above it. */
  private foot() {
    const m = this.container.getBoundingClientRect();
    let foot = 0;
    for (const el of this.container.parentElement!.querySelectorAll<HTMLElement>('.pick-scene, .controls > *')) {
      const r = el.getBoundingClientRect();
      if (r.height && r.top < m.bottom && r.bottom > m.top + m.height / 2 && r.right > m.left + m.width * 0.2 && r.left < m.right - m.width * 0.2) foot = Math.max(foot, m.bottom - r.top);
    }
    return foot;
  }
}

/** Close shots of the cinematic view. */
const NEAR: ShotType[] = ['talk', 'closeup', 'shoulder', 'reaction', 'portrait'];
/**
 * Orbit center of the free view on entry: 1.4 m toward the camera from the room center. In perspective,
 * the front corner of the floor drops more than the back one rises; this keeps the floor centered in the frame.
 */
const lookFree = (az: number) => new THREE.Vector3(Math.sin(az) * 1.4, 0.6, Math.cos(az) * 1.4);

/**
 * Free view distance on entry (40° field, 31° elevation, diagonal): the closest one at which
 * the whole 10 × 10 room floor and the back corner up to 2.4 m high fit in the frame.
 */
function freeEncuadre(appearance: number) {
  const c = new THREE.PerspectiveCamera(40, appearance, 0.1, 80), e = THREE.MathUtils.degToRad(CONFIG.elevation), look = lookFree(Math.PI / 4);
  const corners = [...[-5, 5].flatMap(x => [-5, 5].map(z => new THREE.Vector3(x, 0, z))), new THREE.Vector3(-5, 2.4, -5)], v = new THREE.Vector3();
  let near = 3, far = 30;
  for (let i = 0; i < 18; i++) {
    const d = (near + far) / 2;
    c.position.set(Math.sin(Math.PI / 4) * Math.cos(e), Math.sin(e), Math.cos(Math.PI / 4) * Math.cos(e)).multiplyScalar(d).add(look);
    c.lookAt(look);
    c.updateMatrixWorld();
    if (corners.every(p => { v.copy(p).project(c); return Math.abs(v.x) <= 0.97 && Math.abs(v.y) <= 0.97; })) far = d; else near = d;
  }
  return far;
}

const short = (n: string) => n.length > 14 ? n.slice(0, 13) + '…' : n;

/** The phone width (the same as in `style.css` and `room-view.ts`). */
const PHONE = matchMedia('(max-width: 700px)');
/** How long a tap on a character keeps its plate visible on a phone (ms). */
const SHOWN_MS = 4000;

/** Canvas width (px) below which the bubble always goes below, as a subtitle: on a phone it would cover half the scene. */
const WIDTH_SUBTITULO = 560;
/** Character fill in full night, as a fraction of its color (by day, 0). */
const NIGHT_FILL = 0.5;

/**
 * What the plates show on a phone: the initial, or two letters when it repeats («Lucía» and «Lucía’s Claude»
 * become «Lu» and «LC»): the first two letters of a one-word name; otherwise the initials of the first and last word.
 */
function initials(names: string[]) {
  const initial = (n: string) => ([...n.trim()][0] ?? '?').toUpperCase();
  const times = new Map<string, number>();
  for (const n of names) times.set(initial(n), (times.get(initial(n)) ?? 0) + 1);
  return names.map(n => {
    if (times.get(initial(n)) === 1) return initial(n);
    const words = n.trim().split(/\s+/);
    return words.length > 1 ? initial(words[0]) + initial(words[words.length - 1]) : [...n.trim()].slice(0, 2).join('');
  });
}
