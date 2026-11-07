// 3D characters made in code: one per id in assets/characters/catalog.json. Each `<id>.ts` file
// exports its `Description` by default and is loaded separately, when someone in the room uses it.
import * as THREE from 'three';
export { warm } from './builder';
import { build, instantiate, releaseModel, releaseTemplate, OUTLINE, OUTLINE_Z, PIXEL, type Description, type Model, type Template } from './builder';
import { Animator, type Status, type Gesture } from './animation';
import { paintFace, type Emotion, type Expression } from './face';
import { ACTIONS, SEGMENT, createItem, talkInChat, locate, type Action, type Item, type Seated } from './actions';
import type { StandingAction, Place } from '../rooms';
import type { Grid } from './routines';

export type { Status, Gesture, Emotion };
export { Routines } from './routines';

const FILES = import.meta.glob<{ default: Description }>(['./*.ts', '!./index.ts', '!./builder.ts', '!./animation.ts', '!./face.ts', '!./test.ts', '!./actions.ts', '!./routines.ts']);
const route = (id: string) => `./${id}.ts`;
export const withFile = () => Object.keys(FILES).map(r => r.slice(2, -3));

/**
 * Outline: one pixel of the final image (240 rows in Soft CRT) so it reads at room size, and never less
 * than the sheet stroke when zooming in or without the CRT. `worldPerPixel`: room units per final pixel. It also
 * sets the minimum stroke of the painted faces (3/4 of a final pixel), applied when they are repainted.
 * In perspective, `perMeter` is the final pixel per meter of distance: the shader multiplies it by each
 * vertex's distance, and `worldPerPixel` is the one at the framing distance (ponytail: faces use that value for everyone).
 */
export const pinOutline = (worldPerPixel: number, perMeter = 0) => {
  // In perspective, in pixels: the sheet stroke (0.022) measured in pixels at the framing distance.
  OUTLINE.value = perMeter ? 0.022 / worldPerPixel : Math.max(0.022, worldPerPixel);
  OUTLINE_Z.value = perMeter;
  PIXEL.value = worldPerPixel;
};

// Built in parts: at most ~4 ms per frame, so entering a room with eight characters does not stutter.
const tail: { it: Generator<void, Template>; ready: (p: Template) => void; failure: (e: unknown) => void }[] = [];
function work() {
  const t0 = performance.now();
  while (tail.length && performance.now() - t0 < 4) {
    const x = tail[0];
    try {
      const r = x.it.next();
      if (r.done) { tail.shift(); x.ready(r.value); }
    } catch (e) { tail.shift(); x.failure(e); }
  }
  if (tail.length) requestAnimationFrame(work);
}
const buildLittleA = (d: Description, id: string) => new Promise<Template>((ready, failure) => {
  tail.push({ it: build(d, id), ready, failure });
  if (tail.length === 1) requestAnimationFrame(work);
});

/** One template per character, shared by its copies; released with the last one. */
const templates = new Map<string, { load: Promise<{ d: Description; pl: Template }>; copies: number }>();
function release(id: string) {
  const e = templates.get(id);
  if (!e || --e.copies > 0) return;
  templates.delete(id);
  void e.load.then(({ pl }) => releaseTemplate(pl)).catch(() => {});
}

/** Copies appear one per frame: their first draw (bones, face, GPU upload) does not pile up. */
let turn = Promise.resolve();
const onePerFrame = () => (turn = turn.then(() => new Promise<void>(ok => requestAnimationFrame(() => ok()))));

/** The built character. Whoever gets it releases it with `release()`. */
export async function createCharacter3D(id: string, seed: number): Promise<Character3D> {
  if (!(route(id) in FILES)) throw new Error(`Missing 3D character: ${id}`);
  let e = templates.get(id);
  if (!e) {
    e = { load: FILES[route(id)]().then(async m => ({ d: m.default, pl: await buildLittleA(m.default, id) })), copies: 0 };
    templates.set(id, e);
  }
  e.copies++;
  try {
    const { d, pl } = await e.load;
    await onePerFrame();
    return new Character3D(id, d, pl, seed);
  } catch (error) {
    release(id);
    throw error;
  }
}

/** Stages of an outing: get up, go, do the action, come back, turn toward the seat and sit down. */
type Phase = 'seated' | 'stop' | 'go' | 'act' | 'chat' | 'return' | 'rotate' | 'sit';
const RAISE = 0.8;      // s to get up or sit down
const SPEED = 0.8;    // room units per second
const STRIDE = { steps: 0.2, skip: 0.3, slide: 0.25, float: 0.5 }; // advance per half step cycle
const soft = (k: number) => k * k * (3 - 2 * k);
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const M = { a: new THREE.Matrix4(), b: new THREE.Matrix4() };
/** Half length of each hand-held item (in the room, at the character's scale), measured once. */
const RADII = new WeakMap<THREE.Object3D, number>();
const radioDe = (g: THREE.Object3D) => {
  if (!RADII.has(g)) RADII.set(g, new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).length() / 2);
  return RADII.get(g)!;
};
const Q = { v3: new THREE.Vector3(), a: new THREE.Quaternion(), b: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector2(), h: new THREE.Vector3(), o: new THREE.Vector3(), d: new THREE.Vector3() };
/**
 * Where each template paints the mouth, in canvas fractions [u, v, half width]: the center of what changes when
 * it opens and half of its width. Measured once, painting the face closed and open. Null if the face paints no mouth
 * (a 3D beak, a screen without a mouth).
 */
const MOUTHS = new WeakMap<Template, [number, number, number] | null>();
function paintedMouth(d: Description, pl: Template) {
  if (MOUTHS.has(pl)) return MOUTHS.get(pl)!;
  const c = d.face, l = pl.face?.canvas;
  let r: [number, number, number] | null = null;
  if (c && l && (c.paint || c.style)) {
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    [g.canvas.width, g.canvas.height] = l;
    const paint = (mouth: number) => {
      const e: Expression = { mouth, eyelid: 0, brow: 0, gaze: 0, own: 0, status: 'idle', t: 0, emotion: null, strength: 0, small: false };
      g.clearRect(0, 0, l[0], l[1]);
      if (c.paint) c.paint(g, l[0], l[1], e); else paintFace(c.style!, g, l[0], l[1], e);
      return g.getImageData(0, 0, l[0], l[1]).data;
    };
    const a = paint(0), b = paint(1);
    let n = 0, su = 0, sv = 0, u0 = Infinity, u1 = -Infinity;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) < 60) continue;
      const x = (i / 4) % l[0];
      su += x; sv += Math.floor(i / 4 / l[0]); n++; u0 = Math.min(u0, x); u1 = Math.max(u1, x);
    }
    if (n > 4) r = [su / n / l[0], sv / n / l[1], (u1 - u0) / 2 / l[0]];
  }
  MOUTHS.set(pl, r);
  return r;
}
/**
 * How far the head sticks out in front of the face window (bulging eyes, a mustache, a nose): an RN × RN grid
 * over the window enlarged 1.5 times, with the most forward z of each cell minus the window's, in
 * model units (−∞ where there is nothing). The face bone and those hanging from it count, except the arms (Clanky's
 * hang from the box). Measured once per template, in the rest pose.
 */
const RN = 8, RELIEFS = new WeakMap<Template, Float32Array | null>();
function relief(d: Description, pl: Template) {
  if (RELIEFS.has(pl)) return RELIEFS.get(pl)!;
  const c = d.face;
  let r: Float32Array | null = null;
  const root = c ? pl.bones.findIndex(h => h.name === c.on) : -1;
  if (c && pl.face && root >= 0) {
    const valid = pl.bones.map((_, i) => {
      for (let k = i; k >= 0; k = pl.bones[k].parent) { if (/^(arm|forearm|hand)/.test(pl.bones[k].name)) return false; if (k === root) return true; }
      return false;
    });
    const k = pl.face.width / c.t[0], x0 = (c.pos[0] - c.t[0] * 0.75) * k, y1 = (c.pos[1] + c.t[1] * 0.75) * k, z0 = c.pos[2] * k;
    const pos = pl.geo.attributes.position, si = pl.geo.attributes.skinIndex;
    r = new Float32Array(RN * RN).fill(-Infinity);
    for (let i = 0; i < pos.count; i++) {
      if (!valid[si.getX(i)]) continue;
      const cu = Math.floor((pos.getX(i) - x0) / (c.t[0] * 1.5 * k) * RN), cv = Math.floor((y1 - pos.getY(i)) / (c.t[1] * 1.5 * k) * RN);
      if (cu >= 0 && cv >= 0 && cu < RN && cv < RN) r[cv * RN + cu] = Math.max(r[cv * RN + cu], pos.getZ(i) - z0);
    }
  }
  RELIEFS.set(pl, r);
  return r;
}
/** The most forward relief (≥ 0) within [u0, u1] × [v0, v1] of the face window (fractions; they may go outside). */
function protrude(r: Float32Array | null, u0: number, u1: number, v0: number, v1: number) {
  if (!r) return 0;
  const g = (x: number) => Math.min(RN - 1, Math.max(0, Math.floor((x + 0.25) / 1.5 * RN)));
  let m = 0;
  for (let cv = g(v0); cv <= g(v1); cv++) for (let cu = g(u0); cu <= g(u1); cu++) m = Math.max(m, r[cv * RN + cu]);
  return m;
}
/**
 * The hand with the item, relative to the mouth [up, forward] in hand units: held low and at the sip or
 * the bite (the glass tilts toward the face, so its rim ends up behind the hand).
 */
const A_MOUTH: Partial<Record<Item, [[number, number], [number, number]]>> = {
  tumbler: [[-0.2, 0.12], [-0.07, 0.11]], cup: [[-0.17, 0.12], [-0.05, 0.1]], cookie: [[-0.15, 0.1], [-0.05, 0.03]],
};

/** Two who come together in a meeting stay at least this far apart (center to center). */
const TOGETHER = 0.46;

export class Character3D {
  readonly group: THREE.Group;
  private model: Model;
  private animator: Animator;
  private site: Place | null = null;
  private yaw = 0;
  /** Body turn speed (rad/s). */
  private rotation = 0;
  private y = 0;
  private seat = { pos: new THREE.Vector3(), yaw: 0 };

  // Routines: `Routines` decides them (routines.ts); they run here.
  /** Run by a routine director: the animator does not pick its own gestures. */
  aimed = false;
  /** This frame it waits: someone else blocks its way. */
  pause = false;
  /** When it left (priority when crossing) and which object it is going to. */
  left = 0;
  target: THREE.Vector2 | null = null;
  readonly heading = new THREE.Vector2();
  readonly position = new THREE.Vector2();
  readonly hasHand: boolean;
  readonly hasOwn: boolean;
  private phase: Phase = 'seated';
  private s = 0;
  private foot = new THREE.Vector2();
  private path: THREE.Vector2[] = [];
  private segment = 0;
  private story: THREE.Vector2[] = [];
  private task: { action: Action; dur: number; start: number } | null = null;
  private drink: Item = 'cup';
  private lookA: { v: THREE.Vector3; until: number } | null = null;
  /** Someone else's seat (the sofa next to another, the hammock): it sits there while the task lasts. `foot`: where it stood. */
  private borrowed: { pos: THREE.Vector3; yaw: number; foot: THREE.Vector2; ready: boolean; l: Place } | null = null;
  private items = new Map<Item, THREE.Group>();
  private detour = -Infinity;
  private wellDetour = false;
  private t = 0;
  /**
   * Who it is chatting or meeting with now (`Routines` sets it every frame). The head goes to the speaker (if it is the speaker,
   * to the listener; for three, half a segment to each) and the right hand, to the other's (`Def.reach`).
   */
  partners: Character3D[] = [];
  /** Who it talks to when its turn comes in the circle (`Routines` sets it). */
  listener: Character3D | null = null;
  /** Standing in a meeting: where it stood on arrival and how far it moved toward the other from there, and in which direction. */
  private base = new THREE.Vector2();
  private dolly = 0;
  private towardOther = new THREE.Vector2();
  private pointReach = new THREE.Vector3();
  private pointMouth = new THREE.Vector3();
  private aside = new THREE.Vector3();
  private stepAsideWeight = 0;
  /** When it was last asked (`Animator` does not ask while another reach holds the hand). */
  private stepAsideT = -Infinity;
  private softAside = new THREE.Vector3();
  /** Where the hand-held item goes from the wrist, in character space (set by `handItems`). */
  private tipLocal = new THREE.Vector3();
  private frameDt = 0;

  constructor(readonly id: string, private d: Description, private pl: Template, readonly seed: number) {
    this.model = instantiate(pl, d);
    this.group = this.model.root;
    this.group.name = id;
    this.group.visible = false;
    this.animator = new Animator(this.model, d, pl, seed);
    this.animator.stepAside = hand => this.stepAside(hand);
    this.animator.gesture('wave', performance.now() / 1000 + 0.6); // arrives and waves
    this.hasHand = !!this.model.together.handR;
    this.hasOwn = !!d.char.ownGesture;
  }

  get place() { return this.site; }
  get seated() { return this.phase === 'seated'; }
  get raised() { return this.phase !== 'seated'; }
  get stage() { return this.phase; }
  /** On the segment between the seat and the first free cell (outside the grid, on purpose). */
  get onEdge() { return (this.phase === 'go' && this.segment <= 1) || (this.phase === 'return' && this.segment >= this.path.length - 1); }
  get walking() { return this.phase === 'go' || this.phase === 'return'; }
  /** The action in progress (for checking). */
  get currentAction() { return this.animator.action?.a ?? null; }
  /** Seated on someone else's seat (outside the grid, on purpose). */
  get usingBorrowed() { return !!this.borrowed && this.phase === 'act'; }

  /**
   * Seated: the hips on the seat and the knee on its front edge. If the seat is low, the legs
   * stretch forward so the sole does not go through the floor. Those that float stay over the center.
   * The scene calls it on every room change: if it is standing and the seat is the same, it carries on.
   */
  sit(l: Place | null) {
    const other = l !== this.site;
    this.site = l;
    this.group.visible = !!l;
    if (!l) { this.phase = 'seated'; return; }
    const r = this.pl.knee;
    const advance = !this.d.float && r ? THREE.MathUtils.clamp(l.front - r[0], -0.12, 0.2) : 0;
    this.seat.pos.set(l.pos.x + l.look.x * advance, l.pos.y, l.pos.z + l.look.y * advance);
    this.seat.yaw = Math.atan2(l.look.x, l.look.y);
    const free = r ? l.pos.y + r[1] - 0.025 : 0; // floor at y = 0
    this.animator.legBase = r && this.d.stretch !== false && this.pl.fall > free ? -Math.acos(THREE.MathUtils.clamp(free / this.pl.fall, 0, 1)) : 0;
    if (other || this.phase === 'seated') this.onSeat();
  }

  private onSeat() {
    this.phase = 'seated'; this.s = 0; this.target = null; this.task = null; this.borrowed = null;
    this.group.position.copy(this.seat.pos);
    this.y = this.seat.pos.y;
    this.yaw = this.seat.yaw; this.rotation = 0;
    this.group.rotation.y = this.yaw;
    this.position.set(this.seat.pos.x, this.seat.pos.z);
    this.animator.foot = this.animator.gear = 0;
  }

  gesture(g: Gesture, t: number) { this.animator.gesture(g, t); }

  /**
   * An emotion on the face (and a little in the body) for `s` seconds: 'happy' («^ ^» eyes, a smile and
   * cheeks), 'surprise' (big eyes, brows up, an «o» mouth), 'anger' (brows and eyelids inward,
   * mouth down) or 'sad'. The routines' reactions (laugh, clap, celebrate, be surprised) already set
   * their own; this is for asking for one separately. Works seated and standing.
   */
  expression(type: Emotion, s = 2) { this.animator.expression(type, this.t, s); }

  /** No action in progress. */
  free(t: number) { return this.animator.free(t); }

  /**
   * A seated action. `look`: where to turn the head (for `contemplate`, or toward whoever came to sit
   * next to it). Also the meeting ones (`chat`, `show`), with their own `dur`.
   */
  act(a: Seated | Gesture | Action, t: number, look: THREE.Vector2 | null, drink: Item, dur?: number) {
    if (!this.seated) return;
    if (a === 'wave' || a === 'nod' || a === 'look' || a === 'own') { this.animator.gesture(a, t); return; }
    this.drink = drink;
    this.animator.act(a, t, dur);
    this.lookA = look ? { v: new THREE.Vector3(look.x, 1, look.y), until: t + (dur ?? ACTIONS[a].dur) } : null;
  }

  /**
   * Gets up and walks `path` (the first point, in front of the seat); does `action` for `dur` s next to `item`.
   * With `sitAt`, on arrival it sits on that seat (the sofa next to another) and gets up before coming back.
   */
  leave(path: THREE.Vector2[], item: THREE.Vector2, action: StandingAction | Action, dur: number, drink: Item, t: number, sitAt?: Place) {
    if (!this.seated || !this.site) return;
    this.borrowed = sitAt ? { pos: sitAt.pos, yaw: Math.atan2(sitAt.look.x, sitAt.look.y), foot: path[path.length - 1].clone(), ready: false, l: sitAt } : null;
    // Seated next to someone else, the head turns toward them (if nobody is talking).
    this.lookA = sitAt ? { v: new THREE.Vector3(item.x, 1, item.y), until: Infinity } : null;
    this.phase = 'stop'; this.left = t; this.target = item; this.drink = drink;
    this.foot.copy(path[0]);
    this.path = path; this.segment = 1; this.story = [path[0].clone()];
    this.task = { action, dur, start: 0 };
    this.animator.action = null;
    if (!sitAt) this.lookA = null;
  }

  /** Drops what it was doing and comes back the way it came. */
  returnNow() {
    if (this.borrowed && this.phase === 'act') { this.task!.dur = 0; return; } // first it stops
    if (this.phase === 'go' || this.phase === 'act') this.turnAround();
  }

  /** Already at its standing spot, it changes what it does (games for two: start together, celebrate). `lead`: s already played of the cycle. */
  doNow(a: Action, dur: number, t: number, lead = 0) {
    if (this.phase !== 'act' || !this.task) return;
    this.task = { action: a, dur, start: t };
    this.animator.act(a, t - lead, dur + lead);
  }

  /** When crossing someone else: looks at them and nods hello. */
  waveA(other: THREE.Vector2, t: number) {
    this.lookA = { v: new THREE.Vector3(other.x, 1, other.y), until: t + 1.6 };
    this.animator.gesture('nod', t);
  }

  private turnAround() {
    this.path = [this.position.clone(), ...[...this.story].reverse()];
    this.segment = 1; this.phase = 'return'; this.animator.action = null; this.dolly = 0;
  }

  /** Redoes the rest of the path avoiding `lock`. False if there is no path. At most once per second. */
  surround(g: Grid, lock?: (c: THREE.Vector2) => boolean) {
    if (this.t - this.detour < 1) return this.wellDetour;
    this.detour = this.t;
    this.wellDetour = false;
    const rest = this.path.slice(this.segment);
    let k = rest.length - 1;
    while (k > 0 && !g.freeAt(rest[k])) k--; // the last segment (to the seat) is not on the grid
    const since = g.near(this.position.x, this.position.y, 0.3);
    const newer = since && rest.length ? g.path(since, rest[k], lock) : null;
    if (!newer) return false;
    this.path = [this.position.clone(), ...newer.slice(1), ...rest.slice(k + 1)];
    // Where it turned stays in the history: on the way back, it redoes the same bend instead of cutting over a piece of furniture.
    if (this.phase === 'go') this.story.push(this.position.clone());
    this.segment = 1;
    return (this.wellDetour = true);
  }

  /** Moves along the path at its speed (slower if it is still turning); true when it reaches the end. */
  private follow(dt: number, hurried: boolean) {
    const target = this.path[this.segment];
    if (!target) return true;
    const dir = Q.v.subVectors(target, this.position);
    if (dir.lengthSq() > 1e-8) this.heading.copy(dir).normalize();
    const rotation = angle(Math.atan2(this.heading.x, this.heading.y) - this.yaw);
    let rest = (this.pause ? 0 : SPEED * (hurried ? 1.6 : 1)) * Math.max(0, Math.cos(rotation)) * dt, walked = 0;
    while (rest > 0 && this.segment < this.path.length) {
      const p = this.path[this.segment], d = this.position.distanceTo(p);
      if (d <= rest) {
        this.position.copy(p); rest -= d; walked += d; this.segment++;
        if (this.phase === 'go') this.story.push(p.clone());
      } else {
        this.position.lerp(p, rest / d); walked += rest; rest = 0;
      }
    }
    this.animator.step += walked / STRIDE[this.animator.walks] * Math.PI;
    return this.segment >= this.path.length;
  }

  /** The outing, frame by frame. The speaker does not walk: it stays where it is, facing the circle. */
  private walk(status: Status, t: number, dt: number, moving: boolean, end: boolean) {
    if (this.phase === 'seated' || !this.site) return;
    if (!moving) { this.onSeat(); return; } // reduced motion: back in its place
    const talk = status === 'talk', hurried = end || status === 'away';
    const sx = this.seat.pos.x, sz = this.seat.pos.z;
    let meta: number | null = null, inMotion = false;
    switch (this.phase) {
      case 'stop':
        if (talk || hurried) { this.phase = 'sit'; break; } // halfway up: it sits back down
        this.s = Math.min(1, this.s + dt / RAISE);
        this.position.set(sx, sz).lerp(this.foot, soft(this.s));
        if (this.s >= 1) this.phase = 'go';
        break;
      case 'go': case 'return':
        // Next to the seat (just stood up or about to sit): it sits back down and talks seated.
        if (talk && this.onEdge) { if (this.phase === 'go') { this.turnAround(); break; } }
        else if (talk) { if (this.phase === 'go') this.turnAround(); this.phase = 'chat'; break; }
        if (hurried && this.phase === 'go') this.turnAround();
        inMotion = !this.pause;
        if (this.follow(dt, hurried)) {
          if (this.phase === 'go' && this.task) {
            this.phase = 'act'; this.task.start = t;
            this.animator.act(this.task.action, t, this.task.dur);
            this.base.copy(this.position); this.dolly = 0;
          } else this.phase = 'rotate';
        }
        meta = Math.atan2(this.heading.x, this.heading.y);
        break;
      case 'act': {
        const o = this.target!, task = this.task!, p = this.borrowed;
        if (p) {
          // On someone else's seat: it sits with its back to the seat, does its thing and stands up before coming back. If it is its turn
          // to talk, it talks seated there (the task waits).
          meta = p.yaw;
          if (talk) task.start += dt;
          const leave = hurried || t - task.start >= task.dur;
          this.s = leave ? Math.min(1, this.s + dt / RAISE) : Math.abs(angle(p.yaw - this.yaw)) < 0.3 || p.ready ? Math.max(0, this.s - dt / RAISE) : this.s;
          if (this.s <= 0) p.ready = true;
          this.position.set(p.pos.x, p.pos.z).lerp(p.foot, soft(this.s));
          if (leave && this.s >= 1) { this.borrowed = null; this.lookA = null; this.turnAround(); }
          break;
        }
        if (this.approach(t, dt)) inMotion = true;
        meta = Math.atan2(o.x - this.position.x, o.y - this.position.y);
        if (talk) { this.turnAround(); this.phase = 'chat'; }
        else if (hurried || t - task.start >= task.dur) this.turnAround();
        break;
      }
      case 'chat': // talks where it is, facing the room center, where the circle is
        meta = Math.atan2(-this.position.x, -this.position.y);
        if (!talk) this.phase = 'return';
        break;
      case 'rotate':
        meta = this.seat.yaw;
        if (Math.abs(angle(meta - this.yaw)) < 0.08) this.phase = 'sit';
        break;
      case 'sit':
        meta = this.seat.yaw;
        this.s = Math.max(0, this.s - dt / RAISE);
        this.position.set(sx, sz).lerp(this.foot, soft(this.s));
        if (this.s <= 0) { this.onSeat(); return; }
        break;
    }
    // Turns with its spring, never faster than 6 rad/s and accelerating little by little (it reaches the maximum in 0.2 s): turning half
    // around at once (its turn to talk, leaving a game) is not a jump, not even at the hand of a long arm.
    const wants = meta === null ? 0 : THREE.MathUtils.clamp(angle(meta - this.yaw) * 7, -6, 6);
    this.rotation += THREE.MathUtils.clamp(wants - this.rotation, -30 * dt, 30 * dt);
    if (meta !== null && dt > 0 && Math.abs(angle(meta - this.yaw)) < Math.abs(this.rotation * dt)) { this.yaw = meta; this.rotation = 0; }
    else this.yaw += this.rotation * dt;
    const a = this.animator;
    a.gear += ((inMotion ? 1 : 0) - a.gear) * Math.min(1, dt * 6);
    a.foot = soft(this.s);
    this.y = THREE.MathUtils.lerp(this.borrowed && this.phase === 'act' ? this.borrowed.pos.y : this.seat.pos.y, this.footHeight, a.foot);
    if (a.walks === 'skip') this.y += 0.07 * Math.abs(Math.sin(a.step)) * a.gear;
    this.group.position.set(this.position.x, this.y, this.position.y);
  }

  /**
   * Standing in a meeting: it steps toward the other as much as the arm was missing to reach (`Animator.missing`) while
   * the action asks for it (`Def.reach.near`), without coming closer than TOGETHER, and then goes back to its place. Returns the distance walked.
   */
  private approach(t: number, dt: number) {
    const ac = this.animator.action, al = ac && ACTIONS[ac.a].reach, other = this.partners[0];
    let meta = 0;
    if (al && ac && other) {
      this.towardOther.subVectors(other.position, this.base);
      const d = this.towardOther.length(), segs = t - ac.start;
      if (d > 1e-3) this.towardOther.divideScalar(d);
      meta = THREE.MathUtils.clamp(this.dolly + this.animator.missing, 0, Math.min(0.3, Math.max(0, (d + other.dolly - TOGETHER) / 2))) * al.near(segs / ac.dur, segs);
    }
    if (!this.dolly && !meta) return 0;
    const before = this.dolly;
    this.dolly = Math.max(0, this.dolly + THREE.MathUtils.clamp(meta - this.dolly, -0.5 * dt, 0.5 * dt));
    this.position.copy(this.base).addScaledVector(this.towardOther, this.dolly);
    const step = Math.abs(this.dolly - before);
    this.animator.step += step / STRIDE[this.animator.walks] * Math.PI;
    return step > 0.05 * dt ? step : 0;
  }

  /** In a meeting: who to look at (see `partners`), or null. */
  private interlocutor(t: number) {
    const ac = this.animator.action;
    if (!this.partners.length || !ac) return null;
    const segs = t - ac.start;
    if (talkInChat(ac.a, segs)) return this.partners[Math.floor(segs / SEGMENT * 2) % this.partners.length].group.position;
    return (this.partners.find(m => m.talking(t)) ?? this.partners[0]).group.position;
  }

  /** In a standing or sofa chat, whether it is its phrase now. */
  talking(t = this.t) {
    const ac = this.animator.action;
    return !!ac && !!talkInChat(ac.a, t - ac.start);
  }

  /** Right shoulder in the world (without arms, a little below the crown). */
  shoulder(v: THREE.Vector3) {
    const b = this.model.together.armR;
    if (b) return b.getWorldPosition(v);
    this.top(v);
    return v.setY(v.y - 0.25);
  }

  /**
   * The big moment coming up in what it does (the glasses touching, the glass changing hands, the high five, the shot,
   * the celebration, the surprise at the phone), so the camera cuts in time: `missing` in seconds, negative if
   * it already passed (up to half a second). Null if what it does has none.
   */
  moment(t = this.t): { action: Action; missing: number } | null {
    const ac = this.animator.action, peaks = ac && t - ac.start < ac.dur ? ACTIONS[ac.a].peaks?.(ac.dur) : null;
    if (!ac || !peaks) return null;
    const segs = t - ac.start, p = peaks.find(x => x - segs > -0.5);
    return p === undefined ? null : { action: ac.a, missing: p - segs };
  }

  /** Standing hip height: with legs, thigh plus shin; without legs, on the floor; floating, the seat's. */
  get footHeight() {
    const r = this.pl.knee, a = this.animator.walks;
    return a === 'steps' && r ? r[0] + this.pl.fall + 0.01 : a === 'skip' || a === 'slide' ? 0.02 : this.seat.pos.y;
  }

  animate(status: Status, t: number, dt: number, moving: boolean, end: boolean, towardWho: THREE.Vector3 | null) {
    this.t = t;
    this.frameDt = moving ? dt : 0;
    this.animator.own = !this.aimed;
    this.walk(status, t, dt, moving, end);
    // Where the head turns: the speaker or, while contemplating, the point of interest. Doing something standing, its own thing.
    const look = this.lookA && t < this.lookA.until && (this.animator.action || this.walking) ? this.lookA.v : null;
    // In a meeting, the speaker in it. Doing something standing, the speaker in the circle if someone is talking; otherwise its
    // own thing. If it is its turn to talk in the circle, the one it talks to (`listener`).
    const hear = status === 'talk' ? this.listener?.group.position ?? null : null;
    const toward = this.interlocutor(t) ?? (this.phase === 'chat' ? hear : this.phase === 'act' && !this.borrowed ? towardWho : this.walking && look ? look : towardWho ?? look ?? hear);
    let target: number | null = null;
    if (toward && this.site) {
      // Local angle: positive to its left (local +x).
      const dx = toward.x - this.group.position.x, dz = toward.z - this.group.position.z;
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      target = Math.atan2(dx * c + dz * s, -dx * s + dz * c);
    }
    const f = this.d.float;
    if (f) {
      const k = moving && !end ? 1 : 0, rhythm = f.rhythm * (status === 'away' ? 0.5 : 1);
      this.group.position.y = this.y + f.amplitude * (1 + Math.sin(t * rhythm) * k) * (status === 'away' ? 0.4 : 1);
      this.group.rotation.set(Math.sin(t * rhythm * 0.5 + 1) * 0.04 * k, this.yaw + this.animator.sideways, Math.sin(t * rhythm * 0.7) * 0.05 * k);
    } else {
      // The crab walks sideways. On a swinging seat, it leans with it (standing, nothing).
      const tilt = this.borrowed && this.phase === 'act' ? (this.borrowed.l.sway ?? 0) * (1 - this.animator.foot) : 0;
      this.group.rotation.set(tilt, this.yaw + this.animator.sideways, 0, 'YXZ');
    }
    // The hand meets the other's: halfway between both shoulders, stopped `hollow` before.
    const ac = this.animator.action, al = ac && moving && this.partners.length ? ACTIONS[ac.a].reach : undefined;
    if (al && ac) {
      const me = this.shoulder(Q.h), el = this.partners[0].shoulder(Q.o), dir = Q.d.subVectors(me, el).setY(0).normalize(), segs = t - ac.start;
      this.pointReach.addVectors(me, el).multiplyScalar(0.5).addScaledVector(dir, al.hollow).y += al.height;
      this.animator.reach = { point: this.pointReach, weight: al.weight(segs / ac.dur, segs) };
    } else this.animator.reach = null;
    // Drinking or eating: the hand brings the item to the mouth (if it is not going to meet the other).
    if (ac && moving && !(this.animator.reach && this.animator.reach.weight > 0.001)) this.animator.reach = this.aMouth(ac, t) ?? this.animator.reach;
    this.animator.animate(status, t, dt, moving, end, target);
    this.handItems(t, moving);
  }

  /** The right hand at the mouth with what it drinks or eats (`Def.mouth`), or null. */
  private aMouth(ac: { a: Action; start: number; dur: number }, t: number) {
    const def = ACTIONS[ac.a], hand = this.model.together.handR, segs = t - ac.start;
    const o = def.item === 'drink' ? this.drink : def.item, place = o && A_MOUTH[o];
    if (!def.mouth || !hand || !place) return null;
    const [weight, due] = def.mouth(segs / ac.dur, segs);
    if (weight <= 0.001) return null;
    // The mouth with the previous frame's pose, but with the group already where it is now (it walked or stood up).
    this.group.updateMatrixWorld(true);
    if (!this.mouth(this.pointMouth)) return null;
    const s = hand.getWorldScale(Q.o).x, [far, near] = place;
    // Whatever sticks out around the mouth (a mustache, a nose) moves the item forward: it does not go through it.
    const [bu, bv, bm] = paintedMouth(this.d, this.pl) ?? [0.5, 0.75, 0.15], front = protrude(relief(this.d, this.pl), bu - 0.2, bu + 0.2, bv - 0.25, bv + 0.1);
    const forward = Q.d.set(0, 0, 1).applyQuaternion(this.group.quaternion).setY(0).normalize();
    this.pointMouth.addScaledVector(forward, (THREE.MathUtils.lerp(far[1], near[1], due) + front) * s).y += THREE.MathUtils.lerp(far[0], near[0], due) * s;
    // Held with the tip of a big hand (`grip`): the item, not the wrist, goes to the mouth. The hand's turn is last frame's.
    const ag = this.d.char.grip;
    if (ag) this.pointMouth.sub(Q.o.set(...ag).applyQuaternion(hand.getWorldQuaternion(Q.b)).multiplyScalar(s));
    const sip = this.d.char.sip;
    if (sip) this.pointMouth.add(Q.o.set(sip[0], sip[1], sip[2]).applyQuaternion(this.group.quaternion).multiplyScalar(s));
    // Short arm (Pacman): if it does not reach the middle of the mouth, it goes toward the corner on its side, just enough to reach.
    const j = this.model.together, shoulder = j.armR?.getWorldPosition(Q.h), length = ((j.forearmR?.position.length() ?? 0) + hand.position.length()) * s * 0.95;
    if (shoulder && this.pointMouth.distanceTo(shoulder) > length) {
      const side = Q.o.set(-1, 0, 0).applyQuaternion(this.group.quaternion), max = bm * (this.pl.face?.width ?? 0) * s;
      // The smallest shift `d` along `side` that leaves the point at `length` from the shoulder: |P + d·side − S| = length.
      // Continuous: in steps of a quarter the hand jumped each time it crossed one.
      const ps = Q.v3.subVectors(this.pointMouth, shoulder), b = ps.dot(side), c = ps.lengthSq() - length * length;
      this.pointMouth.addScaledVector(side, THREE.MathUtils.clamp(-b - Math.sqrt(Math.max(0, b * b - c)), 0, max)); // the near root: 0 at the edge
    }
    return { point: this.pointMouth, weight };
  }

  /**
   * The mouth in the world (see `paintedMouth`); without a painted mouth (a beak or a 3D mouth), low in the face window,
   * which is on the surface: the jaw stays inside the head. Without a face, its 3D mouth (the `jaw`, Moklo's lips) or null.
   */
  private mouth(v: THREE.Vector3) {
    const c = this.d.face, pc = this.pl.face;
    if (!c || !pc) return this.model.together.jaw?.getWorldPosition(v) ?? null;
    const [bu, bv] = paintedMouth(this.d, this.pl) ?? [0.5, 0.75], sk = this.model.mesh.skeleton;
    const i = sk.bones.indexOf(this.model.together[c.on] ?? this.model.together.body);
    return v.set(c.pos[0] + (bu - 0.5) * c.t[0], c.pos[1] + (0.5 - bv) * c.t[1], c.pos[2]).multiplyScalar(pc.width / c.t[0])
      .applyMatrix4(sk.boneInverses[i]).applyMatrix4(sk.bones[i].matrixWorld);
  }

  /**
   * The hand does not go through the face: if, with the action pose, what it holds (or the hand) ends up inside the
   * head or stuck to it in front of the face window, it moves it forward to its surface (`relief`:
   * the frog's bulging eyes, the toaster's mustache). `Animator.reachFor` asks for it when there is no other reach,
   * with the hand in the action pose, before moving it. Null if not needed.
   */
  private stepAside(hand: THREE.Bone) {
    const meta = this.stepAsideMeta(hand), dt = this.frameDt;
    // Not asked last frame (the hand went to the mouth): it starts from zero, or it came in at once with an old weight.
    if (this.t - this.stepAsideT > 0.1) this.stepAsideWeight = 0;
    this.stepAsideT = this.t;
    // The weight rises and falls gradually (in ~0.2 s): the arm pose and the reach pose are not the same, and a sudden change jumps.
    this.stepAsideWeight = dt > 0 ? this.stepAsideWeight + THREE.MathUtils.clamp(meta - this.stepAsideWeight, -5 * dt, 5 * dt) : meta;
    if (meta <= 0) hand.getWorldPosition(this.aside); // leaving: toward where the hand already is
    // The point is smoothed too: the relief goes by cells and, when moving from one to the next, the limit changes suddenly.
    if (this.stepAsideWeight <= 0.001 || dt <= 0) this.softAside.copy(this.aside);
    else this.softAside.lerp(this.aside, Math.min(1, dt * 10));
    return this.stepAsideWeight > 0.001 ? { point: this.softAside, weight: this.stepAsideWeight } : null;
  }

  /** How much it needs to move aside (0 to 1) and where (`aside`, the shifted wrist). */
  private stepAsideMeta(hand: THREE.Bone) {
    const c = this.d.face, r = relief(this.d, this.pl), sk = this.model.mesh.skeleton;
    const i = c ? sk.bones.indexOf(this.model.together[c.on] ?? this.model.together.body) : -1;
    if (!c || !r || i < 0) return 0;
    sk.bones[i].updateWorldMatrix(true, false);
    // The tip: the item where `handItems` puts it (in character space from the wrist), or the hand.
    const k = this.pl.face!.width / c.t[0], obj = [...this.items.values()].find(g => g.visible), wrist = hand.getWorldPosition(Q.h);
    const tip = Q.d.copy(this.tipLocal).multiplyScalar(obj ? 1 : 0).applyQuaternion(this.group.getWorldQuaternion(Q.b)).multiplyScalar(this.group.getWorldScale(Q.o).x).add(wrist);
    const ag = this.d.char.grip;
    if (obj && ag) tip.add(Q.o.set(...ag).applyQuaternion(hand.getWorldQuaternion(Q.b)).multiplyScalar(hand.getWorldScale(Q.v3).x));
    const m = M.a.multiplyMatrices(sk.bones[i].matrixWorld, sk.boneInverses[i]), p = Q.o.copy(tip).applyMatrix4(M.b.copy(m).invert());
    const u = (p.x / k - c.pos[0]) / c.t[0] + 0.5, v = 0.5 - (p.y / k - c.pos[1]) / c.t[1];
    if (u < -0.25 || u > 1.25 || v < -0.25 || v > 1.25) return 0;
    // What it holds, as a ball of its size around the center.
    const radio = obj ? radioDe(obj) / hand.getWorldScale(Q.v3).x : 0.03;
    const du = radio / k / c.t[0], dv = radio / k / c.t[1], z0 = c.pos[2] * k;
    const limit = z0 + protrude(r, u - du, u + du, v - dv, v + dv) + radio + 0.01;
    if (p.z >= limit || p.z < z0 - c.t[1] * k) return 0; // in front of the face, or far back (scratching the nape)
    const run = Q.v3.set(p.x, p.y, limit).applyMatrix4(m).sub(tip);
    this.aside.copy(wrist).add(run);
    return Math.min(1, (limit - p.z) / 0.04);
  }

  /** The item of the current action: it appears when the hand rises and goes before it comes down. */
  private handItems(t: number, moving: boolean) {
    const ac = this.animator.action, def = ac ? ACTIONS[ac.a] : null;
    const u = ac ? (t - ac.start) / ac.dur : 0, segs = ac ? t - ac.start : 0;
    let o: Item | null = def?.item === 'drink' ? this.drink : def?.item ?? null;
    const [u0, u1] = def?.sees ?? [0.08, 0.92];
    if (!moving || !this.hasHand || u < u0 || u > u1) o = null;
    for (const [k, g] of this.items) g.visible = k === o;
    if (!o) return;
    const j = this.model.together;
    let g = this.items.get(o);
    if (!g) {
      g = createItem(o);
      (o === 'laptop' ? j.root : j.handR).add(g);
      this.items.set(o, g);
    }
    // The laptop, on the lap (the thighs are on the root).
    if (o === 'laptop') { g.position.set(0, 0.11, (this.pl.knee?.[0] ?? 0.2) * 0.75); return; }
    // In the hand, but oriented in character space: the arm's accumulated rotation is undone.
    const inv = Q.a.identity();
    for (let b: THREE.Object3D | null = j.handR; b && b !== this.group; b = b.parent) inv.premultiply(b.quaternion);
    inv.invert();
    locate(o, u, segs, g.position, Q.e, ac!.a);
    this.tipLocal.copy(g.position);
    g.position.applyQuaternion(inv);
    const ag = this.d.char.grip;
    if (ag) g.position.add(Q.h.set(...ag));
    g.quaternion.copy(inv).multiply(Q.b.setFromEuler(Q.e));
  }

  /** Crown in the world, for the name plate. */
  top(v: THREE.Vector3) {
    return v.set(0, this.pl.height + (this.d.float?.amplitude ?? 0) + this.animator.rise, 0).applyMatrix4(this.group.matrixWorld);
  }

  /** Real center of the face in the world (its window's, following its bone), for framing. Without a face, the crown. */
  face(v: THREE.Vector3) {
    const c = this.d.face, pc = this.pl.face, sk = this.model.mesh.skeleton;
    if (!c || !pc) return this.top(v);
    const i = sk.bones.indexOf(this.model.together[c.on] ?? this.model.together.body); // `torso` is `body` if there is one
    return v.fromArray(c.pos).multiplyScalar(pc.width / c.t[0]).applyMatrix4(sk.boneInverses[i]).applyMatrix4(sk.bones[i].matrixWorld);
  }

  release() {
    releaseModel(this.model);
    release(this.id);
  }
}
