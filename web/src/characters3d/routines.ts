// Routines of the 3D characters when they are not talking: seated actions and, now and then, getting up, walking to a point
// of interest in the room, doing something there and coming back; in pairs, going to a game or to chat; at the end of someone else's turn,
// reacting; when crossing, nodding hello. A third one can join a standing chat; someone can go
// sit a while next to someone else (a free spot on the sofa) and chat or show them the phone. This module decides
// who and when; `Character3D` carries it out.
//
// What each one does comes from its seed (the id) and the clock, in fixed windows: two people watching the same
// room see more or less the same thing. With `?routines=fast`, everything happens much more often (for checking).
import * as THREE from 'three';
import type { StandingAction, Interest, Place, Room } from '../rooms';
import { ACTIONS, PINGPONG, POOL, SEATED, type Action, type Item, type Reaction, type Seated } from './actions';
import type { Status, Gesture } from './animation';
import type { Character3D } from './index';

// ---------------------------------------------------------------- floor grid

const CELL = 0.1, N = 100, MIN = -5;
/** Whatever is between these heights blocks the way; rugs and hanging lamps do not. */
const Y0 = 0.05, Y1 = 1.35;
/** Body radius: how much each obstacle grows. */
const RADIO = 0.25;

const idx = (cx: number, cz: number) => (cx < 0 || cz < 0 || cx >= N || cz >= N ? -1 : cz * N + cx);
const center = (i: number) => new THREE.Vector2(MIN + (i % N + 0.5) * CELL, MIN + (Math.floor(i / N) + 0.5) * CELL);
const cell = (x: number, z: number) => idx(Math.floor((x - MIN) / CELL), Math.floor((z - MIN) / CELL));

/** Clips the triangle to the height band and returns the polygon on the floor (x, z), or empty. */
function trim(t: THREE.Vector3[]): number[] {
  let p = t;
  for (const [y, up] of [[Y0, true], [Y1, false]] as const) {
    const q: THREE.Vector3[] = [], inside = (v: THREE.Vector3) => (up ? v.y >= y : v.y <= y);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (inside(a)) q.push(a);
      if (inside(a) !== inside(b)) q.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)));
    });
    p = q;
    if (!p.length) return [];
  }
  return p.flatMap(v => [v.x, v.z]);
}

/** Distance from a point to a convex polygon on the floor (0 inside). */
function distance(px: number, pz: number, q: number[]) {
  const n = q.length / 2;
  let d = Infinity, sign = 0, inside = n > 2;
  for (let i = 0; i < n; i++) {
    const ax = q[i * 2], az = q[i * 2 + 1], bx = q[(i + 1) % n * 2], bz = q[(i + 1) % n * 2 + 1];
    const ex = bx - ax, ez = bz - az, l = ex * ex + ez * ez;
    const k = l > 1e-12 ? Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / l)) : 0;
    d = Math.min(d, Math.hypot(px - ax - ex * k, pz - az - ez * k));
    const c = ex * (pz - az) - ez * (px - ax);
    if (Math.abs(c) > 1e-12) { if (!sign) sign = Math.sign(c); else if (Math.sign(c) !== sign) inside = false; }
  }
  return inside && sign ? 0 : d;
}

/**
 * Free floor cells. Built from the room geometry: each triangle between Y0 and Y1 marks the cells it
 * covers, each mark grows by the body radius and only the largest free area is kept (the fireplace opening or
 * the gap behind a sofa do not count). Walls count as raised even when they are down.
 * Built bit by bit (`advance`), a few milliseconds per frame.
 */
export class Grid {
  readonly free = new Uint8Array(N * N);
  /** What the furniture takes up, without growing it. */
  private hard = new Uint8Array(N * N);
  /** Where the knees of each seat are. */
  private legs: THREE.Vector2[] = [];
  ms = 0;
  private built: Generator<void, void> | null;

  constructor(room: Room) { this.built = this.build(room); }

  get list() { return !this.built; }

  /** Keeps building for up to `budget` ms; true when it is ready. */
  advance(budget = Infinity) {
    if (!this.built) return true;
    const t0 = performance.now();
    while (this.built && performance.now() - t0 < budget) if (this.built.next().done) this.built = null;
    this.ms += performance.now() - t0;
    return !this.built;
  }

  private *build(room: Room): Generator<void, void> {
    const hard = this.hard, box = new THREE.Box3(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // Whatever hangs on a lowered wall is measured as if the wall were raised: the y scale of its current
    // matrix (from the last draw) is undone. Computed per mesh because the wall goes down while it builds.
    const walls = new Set<THREE.Object3D>(room.walls.map(p => p.group));
    const matrix = new THREE.Matrix4(), k = new THREE.Matrix4(), col = new THREE.Vector3();
    const raised = (o: THREE.Object3D) => {
      matrix.copy(o.matrixWorld);
      for (let a: THREE.Object3D | null = o; a; a = a.parent) if (walls.has(a)) {
        const w = a.matrixWorld, sy = col.setFromMatrixColumn(w, 1).length();
        if (Math.abs(sy - 1) > 1e-4) matrix.premultiply(k.copy(w).multiply(new THREE.Matrix4().makeScale(1, 1 / sy, 1)).multiply(w.clone().invert()));
        break;
      }
      return matrix;
    };
    const mark = (q: number[]) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
      const cx0 = Math.max(0, Math.floor((x0 - MIN) / CELL)), cx1 = Math.min(N - 1, Math.floor((x1 - MIN) / CELL));
      const cz0 = Math.max(0, Math.floor((z0 - MIN) / CELL)), cz1 = Math.min(N - 1, Math.floor((z1 - MIN) / CELL));
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const i = cz * N + cx;
        if (hard[i]) continue;
        // A small piece falls entirely into its cells; a large one, only where it really is.
        if ((cx1 - cx0 < 2 && cz1 - cz0 < 2) || distance(MIN + (cx + 0.5) * CELL, MIN + (cz + 0.5) * CELL, q) <= CELL * 0.71) hard[i] = 1;
      }
    };
    const meshes: THREE.Mesh[] = [];
    room.group.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.layers.mask & 1) meshes.push(o); });
    let done = 0;
    for (const o of meshes) {
      raised(o);
      const g = o.geometry as THREE.BufferGeometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox!).applyMatrix4(matrix);
      if (box.max.y < Y0 || box.min.y > Y1) continue;
      const pos = g.attributes.position, ind = g.index, n = ind ? ind.count : pos.count;
      for (let k = 0; k < n; k += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, ind ? ind.getX(k + j) : k + j).applyMatrix4(matrix);
        const q = trim(v);
        if (q.length) mark(q);
        if (++done % 1500 === 0) yield;
      }
    }
    const r = Math.ceil(RADIO / CELL), neighbors: number[][] = [];
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.hypot(dx, dz) * CELL <= RADIO) neighbors.push([dx, dz]);
    const free = new Uint8Array(N * N).fill(1);
    for (let i = 0; i < N * N; i++) if (hard[i]) for (const [dx, dz] of neighbors) { const j = idx(i % N + dx, Math.floor(i / N) + dz); if (j >= 0) free[j] = 0; }
    // The legs of whoever is seated: nobody walks in front of a seat, right by the knees.
    this.legs = room.seats.map(l => new THREE.Vector2(l.pos.x + l.look.x * 0.3, l.pos.z + l.look.y * 0.3));
    for (const p of this.legs) for (let i = 0; i < N * N; i++) if (center(i).distanceTo(p) <= 0.25 + RADIO) free[i] = 0;
    yield;
    // Connected free areas: the largest one is kept.
    const zone = new Int32Array(N * N).fill(-1), sizes: number[] = [];
    for (let i = 0; i < N * N; i++) {
      if (!free[i] || zone[i] >= 0) continue;
      const z = sizes.length, stack = [i];
      zone[i] = z; sizes.push(0);
      while (stack.length) {
        const c = stack.pop()!;
        sizes[z]++;
        for (const j of [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && free[j] && zone[j] < 0) { zone[j] = z; stack.push(j); }
      }
    }
    const larger = sizes.indexOf(Math.max(...sizes));
    for (let i = 0; i < N * N; i++) this.free[i] = zone[i] === larger ? 1 : 0;
  }

  /**
   * Where to leave the seat: the free cell closest to `foot` (the edge of the seat) that can be reached in a
   * straight line without crossing furniture and without passing behind the seat center (neither the backrest nor the stool).
   * Its own chair (up to 0.65 from the center) does not count as furniture; the neighbors' knees do.
   */
  output(foot: THREE.Vector2, seat: THREE.Vector2, look: THREE.Vector2) {
    const c = new THREE.Vector2(), options: [number, THREE.Vector2][] = [];
    const neighbors = this.legs.filter(p => p.distanceTo(seat) > 0.5);
    for (let i = 0; i < N * N; i++) if (this.free[i] && center(i).distanceTo(foot) <= 1.3) options.push([center(i).distanceTo(foot), center(i)]);
    options.sort((a, b) => a[0] - b[0]);
    return options.find(([d, o]) => {
      const n = Math.ceil(d / (CELL * 0.5));
      for (let k = 1; k <= n; k++) {
        c.lerpVectors(foot, o, k / n);
        const i = cell(c.x, c.y);
        if (i < 0 || c.clone().sub(seat).dot(look) < -0.15 || (this.hard[i] && c.distanceTo(seat) > 0.65) || neighbors.some(p => p.distanceTo(c) < 0.45)) return false;
      }
      return true;
    })?.[1] ?? null;
  }

  /** The free cell closest to (x, z) that passes `valid`, up to `far` away. */
  near(x: number, z: number, far = 2, valid: (c: THREE.Vector2) => boolean = () => true): THREE.Vector2 | null {
    let best: THREE.Vector2 | null = null, d = far;
    const r = Math.ceil(far / CELL), c0 = Math.floor((x - MIN) / CELL), z0 = Math.floor((z - MIN) / CELL);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const i = idx(c0 + dx, z0 + dz);
      if (i < 0 || !this.free[i]) continue;
      const c = center(i), e = Math.hypot(c.x - x, c.y - z);
      if (e < d && valid(c)) { d = e; best = c; }
    }
    return best;
  }

  /** Cells with furniture, without growing them, as text (for checking). */
  get furniture() { return Array.from(this.hard).join(''); }

  freeAt(v: THREE.Vector2) { const i = cell(v.x, v.y); return i >= 0 && this.free[i] === 1; }

  private step(i: number, lock?: (c: THREE.Vector2) => boolean) { return i >= 0 && this.free[i] === 1 && !(lock && lock(center(i))); }

  /** Clear line between two points (samples every half cell). */
  private view(a: THREE.Vector2, b: THREE.Vector2, lock?: (c: THREE.Vector2) => boolean) {
    const n = Math.ceil(a.distanceTo(b) / (CELL * 0.5)), p = new THREE.Vector2();
    for (let k = 1; k < n; k++) if (!this.step(cell(p.lerpVectors(a, b, k / n).x, p.y), lock)) return false;
    return true;
  }

  /** A* in eight directions and then the longest possible straight segments. Null if there is no path. */
  path(a: THREE.Vector2, b: THREE.Vector2, lock?: (c: THREE.Vector2) => boolean): THREE.Vector2[] | null {
    const start = cell(a.x, a.y), end = cell(b.x, b.y);
    if (!this.step(start, lock) || !this.step(end, lock)) return null;
    const g = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
    const fx = end % N, fz = Math.floor(end / N);
    const h = (i: number) => { const dx = Math.abs(i % N - fx), dz = Math.abs(Math.floor(i / N) - fz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const pile: [number, number][] = [[h(start), start]];
    const rise = (e: [number, number]) => { pile.push(e); let k = pile.length - 1; while (k) { const p = (k - 1) >> 1; if (pile[p][0] <= pile[k][0]) break; [pile[p], pile[k]] = [pile[k], pile[p]]; k = p; } };
    const take = () => {
      const top = pile[0], last = pile.pop()!;
      if (pile.length) { pile[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < pile.length && pile[l][0] < pile[m][0]) m = l; if (r < pile.length && pile[r][0] < pile[m][0]) m = r; if (m === k) break; [pile[m], pile[k]] = [pile[k], pile[m]]; k = m; } }
      return top;
    };
    g[start] = 0;
    while (pile.length) {
      const [, i] = take();
      if (i === end) break;
      if (closed[i]) continue;
      closed[i] = 1;
      const cx = i % N, cz = Math.floor(i / N);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const j = idx(cx + dx, cz + dz);
        // Diagonally, without cutting corners.
        if (!this.step(j, lock) || (dx && dz && (!this.step(idx(cx + dx, cz), lock) || !this.step(idx(cx, cz + dz), lock)))) continue;
        const c = g[i] + (dx && dz ? 1.414 : 1);
        if (c < g[j]) { g[j] = c; from[j] = i; rise([c + h(j), j]); }
      }
    }
    if (from[end] < 0 && start !== end) return null;
    const cells: THREE.Vector2[] = [];
    for (let i = end; i >= 0; i = i === start ? -1 : from[i]) cells.unshift(center(i));
    const route = [cells[0]];
    for (let k = 0; k < cells.length - 1;) {
      let m = cells.length - 1;
      while (m > k + 1 && !this.view(cells[k], cells[m], lock)) m--;
      route.push(cells[m]);
      k = m;
    }
    return route;
  }
}

// ---------------------------------------------------------------- director

const FAST = new URLSearchParams(location.search).get('routines') === 'fast';
/**
 * `stoke`: always something going on. After [0] s with nobody standing and nothing visible, someone seated does something showy;
 * after [1] s without anyone getting up, someone leaves (see `stoke`).
 */
const RHYTHM = {
  fast: { seated: 4, pSeated: 0.9, output: 6, pOutput: 0.6, wait: 6, idle: 3, stay: [3, 5], game: 4, pGame: 0.95, play: [4, 6], visit: 8, pVisit: 0.95, goVisit: [6, 8], pThird: 1, stoke: [2, 5] },
  normal: { seated: 10, pSeated: 0.5, output: 50, pOutput: 0.1, wait: 180, idle: 20, stay: [4, 8], game: 70, pGame: 0.4, play: [12, 20], visit: 90, pVisit: 0.3, goVisit: [10, 16], pThird: 0.4, stoke: [6, 30] },
};
/**
 * With fewer than four in the room (the creator, waiting for the others), each one does more things: at the usual
 * pace, someone alone stays seated for whole minutes.
 */
const FEW: Partial<typeof RHYTHM.normal> = { seated: 6, pSeated: 0.8, output: 20, pOutput: 0.5, wait: 25, idle: 6, game: 30, pGame: 0.6, visit: 40, pVisit: 0.5, stoke: [5, 20] };
/** What shows from far away: so the room does not stay still (see `stoke`). */
const SHOWY: Seated[] = ['stretch', 'phone', 'drink', 'eat', 'read', 'play', 'handheld', 'cube', 'yawn'];
/** Length of a path. */
const length = (c: THREE.Vector2[]) => c.reduce((s, v, i) => s + (i ? v.distanceTo(c[i - 1]) : 0), 0);
/**
 * A pair does not leave if between them they have to walk more than this (in the bar, from some stools you have to
 * go around the whole table). The first to arrive waits as long as the other takes (at 0.7 m/s, with a margin); if the other does not arrive, it goes back.
 */
const PAIR_LENGTH = 16;
/** The second of a pair leaves this long after the first. */
const PAIR_OFFSET = 1.5;
const pairWait = (ca: THREE.Vector2[], cb: THREE.Vector2[]) => Math.max(length(ca), length(cb)) / 0.7 + PAIR_OFFSET + 4;

/** A fixed number from 0 to 1 for each (seed, window, use). */
function random(a: number, b: number, c: number) {
  let h = (a ^ Math.imul(b | 0, 0x9e3779b1) ^ Math.imul(c, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function perWeight<T extends string>(options: T[], weight: (o: T) => number, x: number): T {
  let total = 0;
  for (const o of options) total += weight(o);
  for (const o of options) { x -= weight(o) / total; if (x < 0) return o; }
  return options[options.length - 1];
}

/** `to`: the one the speaker answers (it replied to their message): it talks to them, wherever they are. */
export type Actor = { model: Character3D; status: Status; to?: boolean };
/** Faces from the characters thread: `model.expression(name, seconds)`. While it does not exist, it does nothing. */
export type Face = 'cheerful' | 'surprise' | 'sad';
const express = (m: Character3D, e: Face, s: number) => (m as Character3D & { expression?: (e: Face, s: number) => void }).expression?.(e, s);
const FACE: Partial<Record<Reaction | 'nod', Face>> = { clap: 'cheerful', laugh: 'cheerful', surprise: 'surprise' };
/** The usual short gestures also enter the draw, with their weight and whether they count while listening. */
const GESTURES: Partial<Record<Gesture, { weight: number; subtle: boolean }>> = { look: { weight: 2, subtle: false }, nod: { weight: 2, subtle: true }, own: { weight: 3, subtle: true } };
type Rest = Seated | Gesture;
const es = (a: Rest) => GESTURES[a as Gesture] ?? ACTIONS[a as Seated];
type Agenda = { window: number; seated: { a: Rest; start: number } | null; outputWindow: number; output: number | null; last: number };
/** At the end of a turn, how the listeners react (with their weight). */
const REACTIONS: [Reaction | 'nod', number][] = [['nod', 35], ['clap', 25], ['laugh', 25], ['surprise', 15]];
/** A game or meeting for two in progress: they go, (say hello), play or chat and come back. */
type Couple = {
  placed: [Interest, Interest]; who: [Character3D, Character3D]; phase: 'go' | 'wave' | 'play' | 'closing'; until: number; stay: number; window: number;
  /** The second leaves a little later: so they do not walk stuck together if they come from neighboring seats. */
  out: { path: THREE.Vector2[]; on: number; wait: number } | null;
  /** In the chat, one shows the phone to the other; in the toast, one hands the glass to the other first. */
  variant: 'show' | 'serve' | null;
  /** The one who joins a chat or a toast (a group of three); `ready` when all three are chatting. */
  third: { m: Character3D; p: Interest; ready: boolean } | null;
  /** At the end of a game, the winner (looks at the other while celebrating). */
  win?: Character3D;
};
/** Going to sit a while next to someone else, on a free spot on the sofa or a bench (`Room.extras`). */
type Visit = { who: Character3D; host: Character3D; place: Place; stay: number; show: boolean; chat: boolean };
/** Meetings a third one can join to chat. */
const GROUP: StandingAction[] = ['chat', 'toast', 'serve'];
/** Meetings (not games): no celebration at the end; they look at each other (except at the whiteboard, where they look at the board). */
const NO_CLOSING: StandingAction[] = [...GROUP, 'lend', 'board'];
/** Turn-based games: the second one starts the action's cycle ahead (it shoots when the other has finished). */
const TURN: Partial<Record<StandingAction, number>> = { darts: 1.1, golf: 1.8, chess: 2.3, bocce: 1.6, pool: POOL.period / 2, foosball: 1.85, pingpong: PINGPONG.period / 2 };
/** After receiving something in `lend`, what it does with it. */
const AFTER: Partial<Record<Item, Action>> = { book: 'browse', plush: 'hug' };
/** In a game with an audience, how much longer the match lasts: the time the third one takes to arrive and cheer for a while. */
const WITH_AUDIENCE = 10;

export class Routines {
  private grid: Grid | null = null;
  private agendas = new Map<Character3D, Agenda>();
  private since = Date.now() / 1000;
  private free = new Map<Interest, THREE.Vector2 | null>(); // where to stand in front of each point of interest
  /** Where each standing character went (for the object's use). */
  private on = new Map<Character3D, Interest>();
  private couple: Couple | null = null;
  private gameWindow = -1;
  /** This window wants a game for two: nobody else leaves alone until it starts (or the window passes). */
  private wants = false;
  private talked: Character3D | null = null;
  /** Since when the turn holder has been talking (clock). */
  private turnStart = 0;
  /** Who the turn holder talks to: the same one for the whole phrase (the camera shoots over their shoulder). */
  private turnListener: { from: Character3D; since: number; a: Character3D } | null = null;
  private reactions: { m: Character3D; a: Reaction | 'nod' | 'contemplate'; on: number; face?: Face }[] = [];
  private waves = new Map<string, number>();
  /** Since when each blocked character has been waiting (to unstick two who wait for each other in a corridor). */
  private braking = new Map<Character3D, number>();
  /** With fast routines: how many pairs left (to rotate the games), who just played and visits per point. */
  private couples = 0;
  private played = new Set<Character3D>();
  private visits = new Map<Interest, number>();
  private visit: Visit | null = null;
  private visitWindow = -1;
  private nVisits = 0;
  /** The third spot of each chat or toast (in front of the two, on the room side). */
  private third = new Map<Interest, Interest | null>();
  /** Faces waiting for their moment (the surprise of whoever looks at the phone). */
  private faces: { m: Character3D; e: Face; on: number; s: number }[] = [];

  private actors: Actor[] = [];
  /** Those who reacted to the last end of turn (the cinematic camera frames them). */
  reactors: Character3D[] = [];

  /**
   * The game or meeting for two in progress, or the sofa visit (for the camera): the first is the one walking. In a
   * group of three, the first two (the third is in `group`).
   */
  get pair(): { who: [Character3D, Character3D]; phase: string } | null {
    if (this.couple) return { who: this.couple.who, phase: this.couple.phase };
    const v = this.visit;
    return v && { who: [v.who, v.host], phase: v.who.usingBorrowed ? 'play' : 'go' };
  }

  /** Everyone in the current meeting, with the third if one joined. */
  get group(): Character3D[] { return this.couple ? [...this.couple.who, ...(this.couple.third ? [this.couple.third.m] : [])] : []; }

  /** Someone is standing (the scene redoes the shadow more often). */
  get standing() { return this.actors.some(a => a.model.raised); }

  private T: typeof RHYTHM.normal;
  /** The pace with many and with few (see `FEW`; with fast routines, the same). */
  private rhythms: [typeof RHYTHM.normal, typeof RHYTHM.normal];
  /** Since when nobody has been standing and since when nobody has done anything visible (clock; see `stoke`). */
  private idle = { foot: Date.now() / 1000, showy: Date.now() / 1000 };

  /** `fast`: everything happens much more often (the home page; also `?routines=fast`). */
  constructor(private room: Room, private fast = FAST) {
    const base = RHYTHM[fast ? 'fast' : 'normal'];
    this.rhythms = [base, fast ? base : { ...base, ...FEW }];
    this.T = base;
    // For checking from outside (bench scripts): the grid, the points and where each one is.
    if (FAST) (globalThis as { __routines?: Routines }).__routines = this;
  }

  /**
   * Someone reacted to a message with an emoji: the gesture now (on the next frame), with its face. Only seated and not talking,
   * like the end-of-turn reactions; a reaction pending for the same character is replaced, so a burst of taps is one gesture.
   */
  reactNow(m: Character3D, a: Reaction | 'nod' | 'contemplate', face?: Face) {
    this.reactions = this.reactions.filter(r => r.m !== m);
    this.reactions.push({ m, a, on: Date.now() / 1000, face });
  }

  /** Readable state for checking: free cells (row by row, z downward), points of interest and characters. */
  photo() {
    const g = this.grid ??= new Grid(this.room);
    g.advance();
    return {
      n: N, cell: CELL, ms: g.ms, free: Array.from(g.free).join(''), hard: g.furniture,
      points: this.room.interest.map(p => ({ action: p.action, item: p.item.toArray(), together: this.together(p)?.toArray() ?? null, use: p.use, pair: !!p.pair })),
      outputs: this.room.seats.map(l => {
        const foot = new THREE.Vector2(l.pos.x + l.look.x * 0.4, l.pos.z + l.look.y * 0.4);
        return [foot.toArray(), g.output(foot, new THREE.Vector2(l.pos.x, l.pos.z), l.look)?.toArray() ?? null];
      }),
      couple: this.couple && { action: this.couple.placed[0].action, phase: this.couple.phase, who: this.couple.who.map(m => m.id) },
      visit: this.visit && { who: this.visit.who.id, host: this.visit.host.id, show: this.visit.show },
      third: this.couple?.third?.m.id ?? null, variant: this.couple?.variant ?? null,
      actors: this.actors.map(({ model: m, status }) => ({ id: m.id, status, stage: m.stage, edge: m.onEdge, borrowed: m.usingBorrowed, x: m.position.x, z: m.position.y, y: m.group.position.y, action: m.currentAction })),
    };
  }

  /** Every frame, before animating the characters. `little`: automatic low quality. */
  frame(actors: Actor[], t: number, moving: boolean, little: boolean, end: boolean) {
    const clock = Date.now() / 1000;
    this.actors = actors;
    // The seats with an owner (even while standing): the room hides the detail it leaves on empty ones.
    this.room.taken.clear();
    for (const { model } of actors) if (model.place) this.room.taken.add(model.place);
    this.T = this.rhythms[actors.length < 4 ? 1 : 0];
    for (const m of this.agendas.keys()) if (!actors.some(a => a.model === m)) this.agendas.delete(m);
    for (const { model: m } of actors) if (!this.agendas.has(m)) this.agendas.set(m, { window: -1, seated: null, outputWindow: -1, output: null, last: -Infinity });
    for (const { model } of actors) { model.aimed = true; model.pause = false; model.partners = []; model.listener = null; }
    if (!moving) { this.release(); return; } // reduced motion: nobody walks and there are no actions (each Character3D goes back to its seat)
    if (little && this.couple) { // low quality: no pairs; the current one goes back
      for (const m of this.group) m.returnNow();
      for (const p of this.couple.placed) p.use = 0;
      this.couple = null;
    }
    if (little && this.visit) { this.visit.who.returnNow(); this.visit = null; }
    const out = actors.filter(a => a.model.raised);
    this.coexist(out.map(a => a.model), t);
    this.react(actors, clock, t, little, end);
    // Few standing: one or two loose ones; a game for two only with good quality and at most one more loose one (three).
    const max = little || actors.length < 4 ? 1 : 2;
    const g = this.grid ??= new Grid(this.room), list = g.advance(3);
    this.followCouple(actors, t);
    this.followVisit(actors, t);
    this.gazes(actors);
    this.faces = this.faces.filter(c => { if (t < c.on) return true; express(c.m, c.e, c.s); return false; });
    for (const m of this.on.keys()) if (m.seated) this.on.delete(m);
    for (const p of this.room.interest) if (!p.pair) p.use = 0;
    for (const [m, p] of this.on) if (!p.pair && m.stage === 'act') p.use++;
    if (list && !end && !little && actors.length >= 2) this.gather(actors, out.length, clock, t);
    // The pair counts entirely as standing from the moment the first leaves (the second leaves a little later).
    if (this.couple) for (const m of this.couple.who) if (!out.some(x => x.model === m)) out.push({ model: m, status: 'idle' });
    // Whoever is seated on the sofa next to someone else does not count as standing.
    if (list && !end && !little && actors.length >= 3) this.addThird(actors, out.filter(a => !a.model.usingBorrowed).length, clock, t);
    // A game with an audience that does not have its third yet keeps the spot for it: nobody else leaves alone or to visit.
    const pair = this.couple, save = !!pair && !!pair.placed[0].public && !pair.third && pair.phase !== 'closing';
    if (list && !end && !little && actors.length >= 2 && out.length < (this.couple ? 3 : max) && !save) {
      const v = this.goVisit(actors, out.map(a => a.model), clock, t);
      if (v) out.push({ model: v, status: 'idle' });
    }

    for (const { model: m, status } of actors) {
      const ag = this.agendas.get(m)!;
      if (end || !m.seated || status === 'talk' || status === 'away') { ag.seated = null; continue; }

      // Seated: one action per window, half of the time, without repeating the previous window's.
      const v = Math.floor(clock / this.T.seated);
      if (ag.window !== v) {
        ag.window = v;
        const options = [...SEATED, ...(Object.keys(GESTURES) as Gesture[])].filter((a: Rest) => {
          const d = es(a);
          return (status === 'idle' || d.subtle) && (!('item' in d && d.item) || m.hasHand) && (a !== 'own' || m.hasOwn);
        });
        const pick = (n: number, k: number) => perWeight<Rest>(options, a => es(a).weight, random(m.seed, n, k));
        let a = pick(v, 3);
        if (a === pick(v - 1, 3)) a = pick(v, 4);
        ag.seated = random(m.seed, v, 1) < this.T.pSeated ? { a, start: v * this.T.seated + random(m.seed, v, 2) * this.T.seated * 0.5 } : null;
      }
      if (ag.seated && clock >= ag.seated.start && m.free(t)) {
        const a = ag.seated.a;
        m.act(a, t, a === 'contemplate' ? this.somethingToLookAt(m.seed, v) : null, this.room.drink);
        ag.seated = null;
      }

      // Going for a walk: rarely, a few at a time and with a long pause between each one's outings.
      const w = Math.floor(clock / this.T.output);
      if (ag.outputWindow !== w) {
        ag.outputWindow = w;
        ag.output = random(m.seed, w, 5) < this.T.pOutput * (little ? 0.5 : 1) ? w * this.T.output + random(m.seed, w, 6) * this.T.output * 0.6 : null;
      }
      if (ag.output !== null && clock >= ag.output) {
        ag.output = null;
        if (list && this.can(m, clock) && out.length < (this.couple ? 3 : max) && !this.wants && !save && this.visit?.host !== m && this.leave(m, w, out.map(a => a.model), t)) {
          ag.last = clock;
          out.push({ model: m, status });
        }
      }
    }
    if (!end) this.stoke(actors, out.length > 0, clock, t, list && !save);
  }

  /**
   * Always something going on (see `RHYTHM.stoke`): if nobody is standing and nobody does anything visible (talking counts), one
   * of the seated ones does something showy; if still nobody gets up, the one seated the longest leaves.
   */
  private stoke(actors: Actor[], someoneStanding: boolean, clock: number, t: number, canLeave: boolean) {
    const q = this.idle;
    if (someoneStanding || this.couple || this.visit) { q.foot = q.showy = clock; return; }
    if (actors.some(a => a.status === 'talk' || SHOWY.includes(a.model.currentAction as Seated))) q.showy = clock;
    const seated = actors.filter(({ model: m, status }) => m.seated && status !== 'talk' && status !== 'away' && m.free(t)).map(a => a.model)
      .sort((a, b) => (this.agendas.get(a)?.last ?? -Infinity) - (this.agendas.get(b)?.last ?? -Infinity) || a.seed - b.seed);
    if (!seated.length) return;
    if (canLeave && clock - q.foot >= this.T.stoke[1] && clock - this.since >= this.T.idle) {
      const w = Math.floor(clock / this.T.output);
      for (const m of seated.slice(0, 3)) if (this.leave(m, w, [], t)) { this.agendas.get(m)!.last = clock; q.foot = q.showy = clock; return; }
    }
    if (clock - q.showy < this.T.stoke[0]) return;
    const m = seated[Math.floor(random(Math.floor(clock), 7, 61) * seated.length)];
    const has = SHOWY.filter(a => !ACTIONS[a].item || m.hasHand);
    const a = has[Math.floor(random(m.seed, Math.floor(clock), 62) * has.length)];
    m.act(a, t, null, this.room.drink);
    q.showy = clock;
  }

  /** It has rested long enough since its last outing and the room has settled. */
  private can(m: Character3D, clock: number) {
    return clock - (this.agendas.get(m)?.last ?? -Infinity) >= this.T.wait && clock - this.since >= this.T.idle;
  }

  /** Reduced motion or end: pairs, uses and pending reactions are forgotten. */
  private release() {
    this.couple = null; this.visit = null; this.on.clear(); this.reactions = []; this.faces = [];
    for (const p of this.room.interest) p.use = 0;
  }

  /** A point of interest to look at from the seat (the window, the jukebox). Meetings do not count. */
  private somethingToLookAt(seed: number, v: number) {
    const list = this.room.interest.filter(p => !NO_CLOSING.includes(p.action));
    return list.length ? list[Math.floor(random(seed, v, 9) * list.length)].item : null;
  }

  private together(p: Interest) {
    if (!this.free.has(p)) this.free.set(p, this.grid!.near(p.foot.x, p.foot.y, 1.6));
    return this.free.get(p) ?? null;
  }

  /** Path from `m`'s seat to its spot next to `p` (the first point, in front of the seat), or null. */
  private route(m: Character3D, p: Interest, others: Character3D[]) { return this.routeA(m, this.together(p), others); }

  private routeA(m: Character3D, together: THREE.Vector2 | null, others: Character3D[]) {
    const l = m.place;
    if (!l) return null;
    const g = this.grid!;
    // It stands at the edge of the seat and leaves where there is no furniture in the way.
    const foot = new THREE.Vector2(l.pos.x + l.look.x * 0.4, l.pos.z + l.look.y * 0.4);
    const output = g.output(foot, new THREE.Vector2(l.pos.x, l.pos.z), l.look);
    // Away from whoever is already standing: two neighbors do not get up together.
    if (!output || others.some(o => o.position.distanceTo(foot) < 1.5 || o.position.distanceTo(output) < 1.5)) return null;
    const route = together && g.path(output, together, this.near(others));
    return route ? [foot, ...route] : null;
  }

  private leave(m: Character3D, w: number, others: Character3D[], t: number) {
    const list = this.room.interest.filter(p => !p.pair);
    if (!list.length) return false;
    // With fast routines, the least visited first (and, among them, the room's last ones): all of them show right away.
    const order = this.fast ? [...list].reverse().sort((a, b) => (this.visits.get(a) ?? 0) - (this.visits.get(b) ?? 0)) : null;
    // Out of three options, it goes to the closest.
    let best: { p: Interest; path: THREE.Vector2[] } | null = null;
    for (let k = 0; k < 3; k++) {
      const p = order ? order[k] : list[Math.floor(random(m.seed, w, 7 + k) * list.length)];
      if (!p) break;
      // Someone is already there, or it is next to where the current pair is (the office coffee shares the machine).
      if (others.some(o => o.target && o.target.distanceTo(p.item) < 1) || [...this.on.values()].includes(p)
        || this.couple?.placed.some(x => x.foot.distanceTo(p.foot) < 1.2)) continue;
      const path = this.route(m, p, others);
      if (path && (!best || length(path) < length(best.path))) best = { p, path };
    }
    if (!best) return false;
    const stay = this.T.stay[0] + random(m.seed, w, 8) * (this.T.stay[1] - this.T.stay[0]);
    const l = best.p.seat;
    if (l) {
      // Sits for a while (the hammock, the armchair) and does an idle action, facing forward.
      const does = (best.p.does ?? ['contemplate']).filter(a => !ACTIONS[a].item || m.hasHand);
      const a = does.length ? does[Math.floor(random(m.seed, w, 10) * does.length)] : 'contemplate';
      m.leave(best.path, new THREE.Vector2(l.pos.x + l.look.x * 2, l.pos.z + l.look.y * 2), a, stay * 1.6, this.room.drink, t, l);
    } else m.leave(best.path, best.p.item, best.p.action, stay, this.room.drink, t);
    this.on.set(m, best.p);
    this.visits.set(best.p, (this.visits.get(best.p) ?? 0) + 1);
    return true;
  }

  /**
   * Games and meetings for two: in each window, out of the first four in the draw that are seated and free,
   * the two with the shortest paths go to a game in the room (or to chat or toast), if it is not too far for them.
   * One pair at a time, with nobody else standing or with a single loose one.
   */
  private gather(actors: Actor[], standing: number, clock: number, t: number) {
    const w = Math.floor(clock / this.T.game);
    this.wants = false;
    if (this.couple || this.gameWindow === w) return;
    const games = this.room.interest.filter(p => p.pair && this.room.interest.indexOf(p) < this.room.interest.indexOf(p.pair));
    if (!games.length) return;
    // Who: the free seated ones, in this window's draw order; the moment, a little after it starts.
    const free = actors.filter(({ model: m, status }) => m.seated && status !== 'talk' && status !== 'away' && this.can(m, clock) && this.visit?.host !== m).map(a => a.model);
    if (free.length < 2 || clock < (w + 0.3 * random(w, 1, 20)) * this.T.game) return;
    free.sort((a, b) => random(a.seed, w, 21) - random(b.seed, w, 21));
    // Those who just played make room for others, if there are any.
    const newer = free.filter(m => !this.played.has(m));
    if (newer.length >= 2) free.splice(0, free.length, ...newer);
    if (random(free[0].seed, w, 22) >= this.T.pGame) { this.gameWindow = w; return; }
    this.wants = true;
    if (standing > 1) return; // waits for the loose ones to come back
    this.gameWindow = w;
    const others = actors.filter(x => x.model.raised).map(x => x.model);
    // With fast routines, the room's games take turns (to see them all right away).
    const p = games[this.fast ? this.couples % games.length : Math.floor(random(free[0].seed, w, 23) * games.length)], q = p.pair!;
    // If a loose one is walking around that game, this window is not played.
    if (others.some(o => [p, q].some(x => (o.target && o.target.distanceTo(x.item) < 1) || o.position.distanceTo(x.foot) < 1))) return;
    // Giving something needs hands.
    const cand = free.filter(m => p.action !== 'lend' || m.hasHand).slice(0, 4).map(m => ({ m, a: this.route(m, p, others), b: this.route(m, q, others) }));
    let best: { a: Character3D; b: Character3D; ca: THREE.Vector2[]; cb: THREE.Vector2[]; total: number } | null = null;
    for (const x of cand) for (const y of cand) {
      if (x === y || !x.a || !y.b) continue;
      const total = length(x.a) + length(y.b);
      if (!best || total < best.total) best = { a: x.m, b: y.m, ca: x.a, cb: y.b, total };
    }
    // Chatting or toasting is casual: only between those who are close (for a game, the bench, the whiteboard or giving something it is worth crossing the room).
    if (!best || best.total > ((p.action === 'chat' && !p.seat) || p.action === 'toast' ? PAIR_LENGTH * 0.6 : PAIR_LENGTH)) {
      if (this.fast) this.couples++; // the round moves on to the next game
      return;
    }
    const { a, b, ca, cb } = best;
    const stay = this.T.play[0] + random(a.seed, w, 24) * (this.T.play[1] - this.T.play[0]);
    // While it waits for the other, it watches the game (or sits on the bench); if the other does not arrive, it goes back alone.
    a.leave(ca, p.item, 'look', pairWait(ca, cb), p.carries ?? this.room.drink, t, p.seat);
    for (const m of [a, b]) this.agendas.get(m)!.last = clock;
    // Variants: in the chat, one shows the phone to the other; in the toast, one hands the glass first. With
    // fast routines they alternate: the first toast serves and the first chat goes without a variant (a third joins); the
    // second time, the other way around.
    const cycle = Math.floor(this.couples / games.length) % 2, x = random(a.seed, w, 26) < 0.45;
    const variant = !a.hasHand ? null
      : p.action === 'chat' && (this.fast ? cycle === 1 : x) ? 'show'
      : p.action === 'toast' && b.hasHand && (this.fast ? cycle === 0 : x) ? 'serve' : null;
    this.couple = { placed: [p, q], who: [a, b], phase: 'go', until: 0, stay, window: w, out: { path: cb, on: t + PAIR_OFFSET, wait: pairWait(ca, cb) }, variant, third: null };
    this.wants = false;
    this.couples++;
    this.played = new Set([a, b]);
  }

  /** Moves the pair from phase to phase; if one goes back (its turn to talk, it was in a hurry), the other does too. */
  private followCouple(actors: Actor[], t: number) {
    const pair = this.couple;
    if (!pair) return;
    const [a, b] = pair.who, [pa, pb] = pair.placed, action = pa.action;
    pa.use = pb.use = pair.phase === 'play' || pair.phase === 'wave' ? 1 : 0;
    const present = pair.who.every(m => actors.some(x => x.model === m));
    // The second one, still seated: if it is its turn to talk, it does not leave; otherwise it leaves on time along the path again.
    if (pair.out && present) {
      if (actors.find(x => x.model === b)!.status === 'talk' || !b.seated) { a.returnNow(); this.couple = null; return; }
      if (t >= pair.out.on) {
        const others = actors.filter(x => x.model.raised).map(x => x.model);
        b.leave(this.route(b, pb, others) ?? pair.out.path, pb.item, 'look', pair.out.wait, pa.carries ?? this.room.drink, t, pb.seat);
        pair.out = null;
      }
    }
    const inPlace = pair.who.every(m => m.stage === 'act');
    const onPath = pair.who.every(m => m.stage === 'stop' || m.stage === 'go' || m.stage === 'act' || (m === b && !!pair.out));
    // The third: if it stopped coming (its turn to talk), it stays out; the other two carry on.
    const third = pair.third;
    if (third && !['stop', 'go', 'act'].includes(third.m.stage)) { third.p.use = 0; pair.third = null; }
    if (!present || (pair.phase === 'go' ? !onPath : !inPlace)) {
      // Finished (both are leaving) or one gave up: whoever is left goes back too.
      for (const m of this.group) m.returnNow();
      pa.use = pb.use = 0;
      if (pair.third) pair.third.p.use = 0;
      this.couple = null;
      return;
    }
    // The play: after serving, they toast; after lending something, one tells and the other looks at it.
    const play: Action = action === 'serve' ? 'toast' : action === 'lend' ? 'chat' : action;
    const game = !NO_CLOSING.includes(action);
    const start = () => {
      // With an audience, the match lasts longer: it gives the third time to arrive and cheer.
      const stay = pair.stay + (game && pa.public ? WITH_AUDIENCE : 0), dur = stay + (game ? 1 : 0);
      if (pair.variant === 'show') {
        a.doNow('show', dur, t); b.doNow('lookAtSomething', dur, t);
        this.faces.push({ m: b, e: 'surprise', on: t + dur * 0.5, s: 1.6 });
      } else if (action === 'board') {
        a.doNow('board', dur, t); b.doNow('attend', dur, t);
      } else {
        a.doNow(play, dur, t);
        // The second, off-beat: in the chat it listens while the other talks; in turn-based games, it plays when
        // the other has finished. After receiving something, it leafs through it, inspects it or hugs it.
        b.doNow(action === 'lend' ? AFTER[pa.carries!] ?? 'inspect' : play === 'chat' ? 'reply' : play, dur, t, TURN[action] ?? 0);
      }
      pa.since = pb.since = t;
      pair.phase = 'play'; pair.until = t + stay;
    };
    if (pair.phase === 'go' && inPlace) {
      if (action === 'chat' && !pa.seat) { // they meet: high five and chat (seated on the bench, they just chat)
        a.doNow('collide', 1.5, t); b.doNow('collide', 1.5, t);
        pair.phase = 'wave'; pair.until = t + 1.5;
      } else if (action === 'serve' || action === 'lend' || pair.variant === 'serve') {
        // One hands the glass (or the book, the plant, the plush toy) to the other; then they toast or it looks at it.
        a.doNow(action === 'lend' ? 'lend' : 'serve', 3, t); b.doNow(action === 'lend' ? 'take' : 'receive', 3, t);
        this.faces.push({ m: b, e: 'cheerful', on: t + 1.6, s: 1.5 });
        pair.phase = 'wave'; pair.until = t + 3;
      } else start();
    } else if (pair.phase === 'wave' && t >= pair.until) start();
    else if (pair.phase === 'play' && third && !third.ready && third.m.stage === 'act' && game) {
      // It arrived to watch the match: it cheers until the end (and claps for the winner).
      third.ready = true;
      third.m.doNow('cheer', Math.max(pair.until - t, 1) + 0.5, t);
      this.faces.push({ m: third.m, e: 'cheerful', on: t + 0.4, s: 1.4 });
    } else if (pair.phase === 'play' && third && !third.ready && third.m.stage === 'act') {
      // The third arrived: all three chat, each with their turn, looking at the middle of the group.
      third.ready = true;
      const mid = new THREE.Vector2();
      for (const m of [a, b, third.m]) mid.add(m.position);
      mid.multiplyScalar(1 / 3);
      const dur = Math.max(pair.until - t, 0) + this.T.stay[1];
      [a, b, third.m].forEach((m, k) => { m.target = mid.clone(); m.doNow('chat3', dur, t, k * 2.8); });
      third.m.gesture('wave', t); // arrives and waves
      pair.until = t + dur;
      this.faces.push({ m: a, e: 'cheerful', on: t + 0.3, s: 1.2 });
    } else if (pair.phase === 'play' && t >= pair.until && !NO_CLOSING.includes(action)) {
      // End of the match: one celebrates and the other laments.
      const win = random(a.seed, pair.window, 25) < 0.5 ? a : b, lose = win === a ? b : a;
      win.doNow('celebrate', 2.4, t); lose.doNow('lament', 2.4, t); pair.win = win;
      express(win, 'cheerful', 2.4); express(lose, 'sad', 2.4);
      if (third?.ready) third.m.doNow('clap', 2.4, t);
      pair.phase = 'closing'; pair.until = t + 2.4;
    }
  }

  /**
   * The third spot of a chat or toast: in front of the two, on the side of the room center (otherwise, on the other side).
   * It has to be free, away from the line between the two and from the room's other points; if there is none, no third.
   */
  private thirdPlaced(pa: Interest, pb: Interest) {
    if (this.third.has(pa)) return this.third.get(pa)!;
    const mid = pa.foot.clone().add(pb.foot).multiplyScalar(0.5), d = pb.foot.clone().sub(pa.foot), n = new THREE.Vector2(-d.y, d.x).normalize();
    if (n.dot(mid) > 0) n.negate();
    const others = this.room.interest.filter(x => x !== pa && x !== pb).map(x => this.together(x)).filter((x): x is THREE.Vector2 => !!x);
    let p: Interest | null = null;
    for (const side of [1, -1]) for (const far of [0.8, 1.1, 1.4]) {
      const foot = mid.clone().addScaledVector(n, side * far), j = this.grid!.near(foot.x, foot.y, 0.3);
      if (p || !j || j.distanceTo(pa.foot) < 0.6 || j.distanceTo(pb.foot) < 0.6 || j.clone().sub(mid).dot(n) * side < 0.5 || others.some(o => o.distanceTo(j) < 0.8)) continue;
      // In a game it looks at the table; in a chat, at the middle of the two.
      p = { item: NO_CLOSING.includes(pa.action) ? mid : pa.item.clone(), foot: j, action: 'chat', use: 0 };
    }
    this.third.set(pa, p);
    return p;
  }

  /**
   * Who looks at whom: those in a meeting, at each other (`Character3D.partners`); in a game, only the winner, at the other,
   * while celebrating. Whoever talks in the circle talks to one of the listeners (`listener`): the one most in front of it
   * when the phrase starts, and to that same one until it ends (unless it leaves).
   */
  private gazes(actors: Actor[]) {
    const pair = this.couple;
    if (pair && pair.phase !== 'go') {
      if (NO_CLOSING.includes(pair.placed[0].action) && pair.placed[0].action !== 'board') {
        const g = this.group.filter(m => m.stage === 'act');
        for (const m of g) m.partners = g.filter(x => x !== m);
      } else if (pair.phase === 'closing' && pair.win) pair.win.partners = pair.who.filter(m => m !== pair.win);
    }
    const v = this.visit;
    if (v?.chat && v.who.usingBorrowed) { v.who.partners = [v.host]; v.host.partners = [v.who]; }
    const h = actors.find(a => a.status === 'talk')?.model;
    if (!h) return;
    const yaw = h.group.rotation.y, front = (m: Character3D) => {
      const dx = m.group.position.x - h.group.position.x, dz = m.group.position.z - h.group.position.z;
      return Math.abs(Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)));
    };
    const hear = actors.filter(a => a.model !== h && a.status !== 'away').map(a => a.model).sort((a, b) => front(a) - front(b));
    const view = hear.filter(m => front(m) < 1.1);
    const to = actors.find(a => a.to && hear.includes(a.model))?.model;
    const list = to ? [to] : view.length ? view : hear.slice(0, 1);
    const t = this.turnListener;
    if (!t || t.from !== h || t.since !== this.turnStart || !hear.includes(t.a) || (to && t.a !== to)) this.turnListener = list.length ? { from: h, since: this.turnStart, a: list[0] } : null;
    h.listener = this.turnListener?.a ?? null;
  }

  /**
   * Group of three: one of the seated ones joins a chat or a toast already started (without a variant, standing),
   * if nobody else is standing. It stands in front of the two and all three chat in turns. In a game with an audience
   * (`Interest.public`), the third comes to watch and cheer.
   */
  private addThird(actors: Actor[], standing: number, clock: number, t: number) {
    const pair = this.couple;
    if (!pair || pair.third || pair.phase !== 'play' || standing > 2) return;
    const [pa] = pair.placed, game = !NO_CLOSING.includes(pa.action) && !!pa.public;
    if (!game && (pair.variant || !GROUP.includes(pa.action) || pa.seat)) return;
    if (pair.until - t < 3 || random(pair.window, 2, 28) >= this.T.pThird) return;
    // In a toast, the third waits for the glasses to touch (the three-way chat replaces the toast).
    if (!game && pa.action !== 'chat' && t < pair.until - pair.stay + 2) return;
    const p = this.thirdPlaced(...pair.placed);
    if (!p) return;
    const others = actors.filter(x => x.model.raised).map(x => x.model);
    const free = actors.filter(({ model: m, status }) => m.seated && status !== 'talk' && status !== 'away' && this.can(m, clock) && this.visit?.host !== m)
      .map(x => x.model).sort((x, y) => random(x.seed, pair.window, 27) - random(y.seed, pair.window, 27));
    for (const m of free.slice(0, 4)) {
      const path = this.route(m, p, others);
      if (!path || length(path) > PAIR_LENGTH / 2) continue;
      // It comes to the match if there is time: it wants to cheer for at least a couple of seconds.
      if (game && length(path) / 0.7 + 2 > pair.until - t) continue;
      m.leave(path, p.item, 'look', length(path) / 0.7 + 10, this.room.drink, t);
      this.agendas.get(m)!.last = clock;
      pair.third = { m, p, ready: false };
      if (game) return; // both keep playing
      // While it approaches, the two keep chatting (otherwise they finish before it arrives).
      const dur = length(path) / 0.7 + 3 + this.T.stay[1];
      pair.who.forEach((x, k) => x.doNow('chat3', dur, t, k * 2.8));
      pair.until = t + dur;
      return;
    }
  }

  /**
   * Visit: one gets up and goes to sit a while next to someone else, on a free spot on the sofa or a bench
   * (`Room.extras`). They chat seated or it shows the phone. One at a time; it counts as one standing.
   */
  private goVisit(actors: Actor[], others: Character3D[], clock: number, t: number) {
    const extras = this.room.extras ?? [];
    const w = Math.floor(clock / this.T.visit);
    // A chat or toast in progress can add a third: the visit waits.
    if (!extras.length || this.visit || this.visitWindow === w || (this.couple && GROUP.includes(this.couple.placed[0].action))) return null;
    if (clock < (w + 0.4 * random(w, 3, 40)) * this.T.visit) return null;
    this.visitWindow = w;
    if (random(w, 4, 41) >= this.T.pVisit) return null;
    const seated = actors.filter(({ model: m, status }) => m.seated && m.place && status !== 'talk' && status !== 'away');
    const order = [...extras].sort((x, y) => random(w, extras.indexOf(x), 42) - random(w, extras.indexOf(y), 42));
    for (const l of order) {
      // The host: the seated one closest to the free spot (next to it on the sofa).
      const xz = new THREE.Vector2(l.pos.x, l.pos.z);
      const host = seated.map(a => a.model).filter(m => m.position.distanceTo(xz) < 1.6).sort((x, y) => x.position.distanceTo(xz) - y.position.distanceTo(xz))[0];
      if (!host) continue;
      const front = this.grid!.near(l.pos.x + l.look.x * 0.45, l.pos.z + l.look.y * 0.45, 0.6);
      if (!front) continue;
      const who = seated.map(a => a.model).filter(m => m !== host && this.can(m, clock)).sort((x, y) => random(x.seed, w, 43) - random(y.seed, w, 43));
      for (const m of who.slice(0, 4)) {
        const path = this.routeA(m, front, others);
        if (!path || length(path) > PAIR_LENGTH / 2) continue;
        const stay = this.T.goVisit[0] + random(m.seed, w, 44) * (this.T.goVisit[1] - this.T.goVisit[0]);
        // With fast routines, every other visit shows the phone.
        const show = m.hasHand && (this.fast ? this.nVisits % 2 === 0 : random(m.seed, w, 45) < 0.4);
        m.leave(path, host.position.clone(), show ? 'show' : 'reply', stay, this.room.drink, t, l);
        this.agendas.get(m)!.last = clock;
        this.visit = { who: m, host: host, place: l, stay, show, chat: false };
        this.nVisits++;
        return m;
      }
    }
    return null;
  }

  /** The visit, frame by frame: once seated, the host turns to chat (or to look at the phone). */
  private followVisit(actors: Actor[], t: number) {
    const v = this.visit;
    if (!v) return;
    const { who: m, host: host } = v;
    if (!actors.some(x => x.model === m) || m.seated) { this.visit = null; return; }
    const hostStatus = actors.find(x => x.model === host)?.status;
    if (!v.chat && m.usingBorrowed && host.seated && hostStatus !== 'talk' && hostStatus !== 'away') {
      v.chat = true;
      // Both start together: so the phrases take turns (one talks while the other listens).
      m.doNow(v.show ? 'show' : 'reply', v.stay, t);
      host.act(v.show ? 'lookAtSomething' : 'chat', t, m.position, this.room.drink, v.stay);
      if (v.show) this.faces.push({ m: host, e: 'surprise', on: t + v.stay * 0.5, s: 1.6 });
    }
  }

  /**
   * When someone finishes talking, one or two of the listeners react (nod, clap, laugh or are
   * surprised), each with its own delay. At low quality, only one.
   */
  private react(actors: Actor[], clock: number, t: number, little: boolean, end: boolean) {
    const talk = actors.find(a => a.status === 'talk')?.model ?? null;
    if (this.talked && this.talked !== talk && !end) {
      const turn = Math.floor(clock);
      const who = actors.filter(({ model: m, status }) => m !== this.talked && m.seated && status !== 'talk' && status !== 'away')
        .map(a => a.model).filter(m => random(m.seed, turn, 30) < 0.5)
        .sort((x, y) => random(x.seed, turn, 30) - random(y.seed, turn, 30)).slice(0, little ? 1 : 2);
      this.reactors = who;
      for (const m of who) {
        const a = perWeight(REACTIONS.map(r => r[0]), r => REACTIONS.find(x => x[0] === r)![1], random(m.seed, turn, 31));
        this.reactions.push({ m, a, on: clock + 0.3 + random(m.seed, turn, 32) * 0.9 });
      }
    }
    if (talk !== this.talked) this.turnStart = clock;
    this.talked = talk;
    this.reactions = this.reactions.filter(r => {
      if (clock < r.on) return true;
      const actor = actors.find(x => x.model === r.m);
      if (actor && actor.status !== 'talk' && r.m.seated && this.visit?.host !== r.m) {
        r.m.act(r.a, t, null, this.room.drink);
        const face = r.face ?? FACE[r.a as Reaction];
        if (face) express(r.m, face, ACTIONS[r.a as Reaction]?.dur ?? 2);
      }
      return false;
    });
  }

  /** Block around whoever is standing, so nobody walks over them. */
  private near(others: Character3D[]) {
    const pos = others.map(o => o.position.clone());
    return pos.length ? (c: THREE.Vector2) => pos.some(p => p.distanceTo(c) < 0.5) : undefined;
  }

  /**
   * Whoever walks with someone standing still ahead goes around them. Behind someone walking, it waits. Head-on, the one who
   * left later waits and the other goes around; if it cannot, the one who was waiting goes back. Two who cross while walking
   * nod hello (once per encounter).
   */
  private coexist(out: Character3D[], t: number) {
    out.forEach((a, i) => out.slice(i + 1).forEach(b => {
      if (!a.walking || !b.walking || a.position.distanceTo(b.position) > 1.5 || a.heading.dot(b.heading) >= 0) return;
      const key = `${a.seed}|${b.seed}`;
      if (t - (this.waves.get(key) ?? -Infinity) < 20) return;
      this.waves.set(key, t);
      a.waveA(b.position, t); b.waveA(a.position, t);
    }));
    for (const a of out) for (const b of out) {
      if (a === b || !a.walking) continue;
      // Someone standing still can be passed close by: paths avoid them at 0.5 (`near`), and stopping earlier leaves the third one
      // of a chat stuck next to the first, with no way around.
      const d = a.position.distanceTo(b.position);
      if (d > (b.walking ? 0.7 : 0.42)) continue;
      if (a.heading.dot(b.position.clone().sub(a.position)) <= 0) continue; // the other is not ahead
      const front = b.walking && b.heading.dot(a.position.clone().sub(b.position)) > 0;
      // It walks behind someone going the same way, or they come head-on and the other left first: it waits.
      if (b.walking && (!front || b.left < a.left)) { a.pause = true; continue; }
      if (!this.grid?.list || !a.surround(this.grid, this.near([b]))) { a.pause = true; if (front) b.returnNow(); }
    }
    // Two who wait for each other in a narrow corridor do not stay like that: after 4 s, the one going goes back and the one coming back passes.
    for (const a of out) {
      if (!a.pause) { this.braking.delete(a); continue; }
      const since = this.braking.get(a) ?? t;
      this.braking.set(a, since);
      if (t - since < 4) continue;
      if (a.stage === 'go') a.returnNow(); else a.pause = false;
    }
  }
}
