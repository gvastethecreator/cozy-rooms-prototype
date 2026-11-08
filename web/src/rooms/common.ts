// Shared kit for the rooms: simple geometry, materials, day and night light and the life systems.
// World: floor at y = 0, a 10 × 10 room centered on the origin. Each wall is a group that goes down
// when it is on the camera side; its children from the third one on are hidden while it is down.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Scene } from '../data';
import { localHour } from './hour';
import type { Item, Seated } from '../characters3d/actions';

export { localHour };

/**
 * Seat. `sway`: on a seat that swings (the greenhouse hammock), the current angle, forward and
 * back; the room writes it every frame together with `pos`, and whoever sits there leans the same way.
 */
export type Place = { pos: THREE.Vector3; look: THREE.Vector2; front: number; sway?: number };
/** What a 3D character does standing next to a room object (see `characters3d/actions.ts`). */
export type StandingAction = 'look' | 'hands' | 'reachFor' | 'drink' | 'water' | 'smell' | 'warm' | 'darts'
  | 'pinball' | 'remote' | 'guitar' | 'pet' | 'golf' | 'chess' | 'hockey' | 'dance' | 'bocce' | 'toast' | 'chat' | 'serve'
  | 'pool' | 'foosball' | 'pingpong' | 'board' | 'lend' | 'sit' | 'gramophone';
/**
 * Point of interest: the object in the world (x, z), where to look for a spot to stand (`foot`) and what is done
 * there. The floor grid picks the exact free cell. `use`: how many are using it now (written by the
 * routines; the object reacts). `pair`: the other spot of a game or a meeting for two.
 */
export type Interest = {
  item: THREE.Vector2; foot: THREE.Vector2; action: StandingAction; use: number; pair?: Interest;
  /** In `lend`, what the first one gives the second (a book, a plant, a plush toy). */
  carries?: Item;
  /**
   * To sit for a while (the hammock, the armchair, the bench): it walks to `foot`, sits on `seat` and does one of `does`
   * (alone) or the meeting action (for two). The seat is in world space.
   */
  seat?: Place; does?: Seated[];
  /** Game with an audience: a third character can come to watch and cheer. */
  public?: boolean;
  /** When the play started (scene clock), so the ball moves with the hits. Written by the routines. */
  since?: number;
};
export type Wall = { group: THREE.Group; normal: THREE.Vector3; low: number };
/**
 * Where the room shows the last attachment (painted by `attachment-screen.ts`): a `w` × `h` plane facing +z, hidden
 * until there is one. `glow`: a screen that lights itself (the same by day and by night); otherwise a board or a painting
 * that the room light reaches. `bg` and `ink`: the card colors. `covers`: what it replaces while it shows (the TV's own image).
 * `busy`: the room uses the surface for something else right now (someone playing the console).
 */
/**
 * The room's own board (Q164): an existing surface (a whiteboard, the tavern's table map) whose material shows the board
 * while it has shapes (`board-surface.ts`). `w` × `h`: its size in meters; `paper`: the color around the 16:9 board;
 * `flat`: it lies on a table (the camera does not frame it like a wall). `px`: texture pixels on the long side (256 by default).
 */
export type Surface = { mesh: THREE.Mesh; w: number; h: number; paper?: string; flat?: boolean; px?: number };
export type Display = { plane: THREE.Mesh; w: number; h: number; glow: boolean; bg: string; ink: string; covers?: THREE.Object3D; busy?: () => boolean };
export type Room = {
  scene: Scene;
  group: THREE.Group;
  rear: string;
  seats: Place[];
  /** The head of the table (the tavern's master chair, one of `seats`): the game master sits there. */
  head?: Place;
  /** Free spots on the sofa or a bench: someone goes to sit a while next to someone else (they are not seats). */
  extras?: Place[];
  walls: Wall[];
  interest: Interest[];
  /** What is drunk seated in this room. */
  drink: 'tumbler' | 'cup';
  /** Seats with someone (assigned, even while standing): the routines fill it every frame. */
  taken: Set<Place>;
  display?: Display;
  whiteboard?: Surface;
  /** `little`: automatic low quality, half of the particles. */
  animate(t: number, movement: boolean, little: boolean): void;
  end(si: boolean): void;
};

export const S = 5, HEIGHT = 3, THICKNESS = 0.22;
/** Color-pass-only layer: beams, light pools and particles stay out of the edge pass. */
export const EFFECTS_LAYER = 2;

// ---------------------------------------------------------------- local time

export type Hour = { h: number; day: number; gold: number; night: number };

const soft = (a: number, b: number, x: number) => { const u = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

export function moment(h: number): Hour {
  const day = soft(5.5, 8, h) * (1 - soft(17.5, 20, h));
  const gold = Math.max(Math.exp(-((h - 7) ** 2) / 1.1), Math.exp(-((h - 18.8) ** 2) / 1.1));
  return { h, day, gold, night: 1 - day };
}

const C = (c: string) => new THREE.Color(c);
const mix = (a: THREE.Color, b: THREE.Color, f: number, out = new THREE.Color()) => out.copy(a).lerp(b, THREE.MathUtils.clamp(f, 0, 1));

/** Outdoor colors by time of day: upper sky, horizon, far and near land. */
export function exterior(h: Hour) {
  // Sunrise and sunset: lilac upper sky, orange horizon and cold, backlit hills.
  const sky = mix(C('#0e1430'), C('#6fb4ea'), h.day).lerp(C('#7a74c0'), h.gold * 0.7);
  const horizon = mix(C('#1d2552'), C('#cfe8f4'), h.day).lerp(C('#ffb060'), h.gold * 0.9);
  const far = mix(C('#161d3a'), C('#7fa6a0'), h.day).lerp(C('#6a5a8a'), h.gold * 0.6);
  const near = mix(C('#0f1428'), C('#4f7c4a'), h.day).lerp(C('#3a3050'), h.gold * 0.55);
  return { sky, horizon, far, near };
}

// ---------------------------------------------------------------- kit

export type Painting = { t: number; dt: number; moving: boolean; end: boolean; little: boolean; hour: Hour };
type Animator = (c: Painting) => void;

export class Kit {
  readonly group = new THREE.Group();
  readonly walls: Wall[] = [];
  private mats = new Map<string, THREE.Material>();
  private animators: Animator[] = [];
  private previous = 0;
  private interest: Interest[] = [];
  drink: 'tumbler' | 'cup' = 'cup';
  /** Free spots to sit a while next to someone else (see `Room.extras`). */
  extras: Place[] = [];
  /** See `Room.taken`. */
  readonly taken = new Set<Place>();
  /** See `Room.display` (`display` in `pieces.ts`). */
  display?: Display;
  /** See `Room.whiteboard`. */
  whiteboard?: Surface;
  end = false;
  hour = moment(localHour());

  mat(color: string, emissive = 0): THREE.MeshLambertMaterial {
    return this.cache(`l|${color}|${emissive}`, () => {
      const m = new THREE.MeshLambertMaterial({ color, emissive: emissive ? color : '#000000', emissiveIntensity: emissive });
      if (!emissive) this.plain.add(m);
      return m;
    });
  }
  /** The plain colors of `mat`: nobody changes them, so `fuse` paints them per vertex in one material. */
  private plain = new Set<THREE.Material>();
  private painted() { return this.cache('painted', () => new THREE.MeshLambertMaterial({ vertexColors: true })); }
  /** Polished surface: the specular shine of nearby lights works as a cheap reflection. */
  polish(color: string, shine = 40, specular = '#5a5048'): THREE.MeshPhongMaterial {
    return this.cache(`p|${color}|${shine}|${specular}`, () => new THREE.MeshPhongMaterial({ color, shininess: shine, specular: specular }));
  }
  /** Material without ambient lighting (sky, embers, screens): looks the same by day and by night. */
  plane(color: string): THREE.MeshBasicMaterial {
    return this.cache(`b|${color}`, () => new THREE.MeshBasicMaterial({ color }));
  }
  private cache<T extends THREE.Material>(key: string, act: () => T): T {
    let m = this.mats.get(key) as T | undefined;
    if (!m) { m = act(); this.mats.set(key, m); }
    return m;
  }
  /** Box with its base at `y`. */
  box(p: THREE.Object3D, w: number, h: number, d: number, color: string | THREE.Material, x: number, y: number, z: number, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? this.mat(color) : color);
    m.position.set(x, y + h / 2, z); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  cyl(p: THREE.Object3D, r1: number, r2: number, h: number, color: string | THREE.Material, x: number, y: number, z: number, sides = 10) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, sides), typeof color === 'string' ? this.mat(color) : color);
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  floor(texture: THREE.Texture, edge: string, lustre = 0) {
    const slab = this.box(this.group, S * 2 + THICKNESS * 2, 0.5, S * 2 + THICKNESS * 2, edge, 0, -0.5, 0);
    slab.castShadow = false;
    const mat = lustre
      ? new THREE.MeshPhongMaterial({ map: texture, shininess: lustre, specular: '#4a4038' })
      : new THREE.MeshLambertMaterial({ map: texture });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.receiveShadow = true;
    this.group.add(m);
  }
  /** The four walls. Returns the groups by side to hang things on them. */
  outerWalls(color: string, baseboard: string) {
    const sides = { n: new THREE.Vector3(0, 0, -1), s: new THREE.Vector3(0, 0, 1), o: new THREE.Vector3(-1, 0, 0), e: new THREE.Vector3(1, 0, 0) };
    const g = {} as Record<keyof typeof sides, THREE.Group>;
    for (const [side, normal] of Object.entries(sides) as [keyof typeof sides, THREE.Vector3][]) {
      const group = new THREE.Group();
      const length = S * 2 + THICKNESS * 2, x = normal.x * (S + THICKNESS / 2), z = normal.z * (S + THICKNESS / 2);
      const [w, d] = normal.x ? [THICKNESS, length] : [length, THICKNESS];
      this.box(group, w, HEIGHT, d, color, x, 0, z);
      this.box(group, normal.x ? THICKNESS + 0.04 : length, 0.22, normal.x ? length : THICKNESS + 0.04, baseboard, x - normal.x * 0.02, 0, z - normal.z * 0.02);
      this.group.add(group);
      this.walls.push({ group, normal, low: 1 });
      g[side] = group;
    }
    return g;
  }
  /** Marks an object as an effect: color pass only, no shadows. */
  effect<T extends THREE.Object3D>(o: T): T {
    o.traverse(c => { c.layers.set(EFFECTS_LAYER); c.castShadow = false; c.receiveShadow = false; });
    return o;
  }
  each(fn: Animator) { this.animators.push(fn); }
  animate(t: number, moving: boolean, little = false) {
    const dt = Math.min(0.1, Math.max(0, t - (this.previous || t)));
    this.previous = t;
    this.hour = moment(localHour());
    const c: Painting = { t, dt, moving, end: this.end, little, hour: this.hour };
    for (const fn of this.animators) fn(c);
  }
  /**
   * Point of interest in the `parent` frame (a wall, a rotated group or the room), with the object's own measurements.
   * `front`: how far away to stand, toward +z of the frame (toward the room on walls); 0 is as close as possible.
   */
  point(parent: THREE.Object3D, x: number, z: number, action: StandingAction, front = 0): Interest {
    parent.updateWorldMatrix(true, false);
    const v = parent.localToWorld(new THREE.Vector3(x, 0, z)), w = parent.localToWorld(new THREE.Vector3(x, 0, z + front));
    const p: Interest = { item: new THREE.Vector2(v.x, v.z), foot: new THREE.Vector2(w.x, w.z), action, use: 0 };
    this.interest.push(p);
    return p;
  }
  /**
   * Game or meeting for two: two spots (x, z) to stand on, in the `parent` frame. Each one looks at `look`
   * (the center of the table) or, without `look`, at the other spot. Each spot has its own `use`.
   */
  couple(parent: THREE.Object3D, action: StandingAction, a: [number, number], b: [number, number], look?: [number, number]): [Interest, Interest] {
    parent.updateWorldMatrix(true, false);
    const w = (x: number, z: number) => { const v = parent.localToWorld(new THREE.Vector3(x, 0, z)); return new THREE.Vector2(v.x, v.z); };
    const pa = w(...a), pb = w(...b), m = look && w(...look);
    const p: Interest = { item: m ?? pb, foot: pa, action, use: 0 }, q: Interest = { item: m?.clone() ?? pa.clone(), foot: pb, action, use: 0, pair: p };
    p.pair = q;
    this.interest.push(p, q);
    return [p, q];
  }
  /** Seat in the `parent` frame (position and facing, in the frame), converted to world space. */
  seat(parent: THREE.Object3D, x: number, y: number, z: number, mx: number, mz: number, front = 0.4): Place {
    parent.updateWorldMatrix(true, false);
    const p = parent.localToWorld(new THREE.Vector3(x, y, z)), d = parent.localToWorld(new THREE.Vector3(x + mx, y, z + mz)).sub(p);
    return { pos: p, look: new THREE.Vector2(d.x, d.z).normalize(), front };
  }
  /** Spot to sit a while alone (the hammock, the armchair): it goes there, sits on `l` and does one of `does`. */
  sit(l: Place, does: Seated[]): Interest {
    const p: Interest = { item: new THREE.Vector2(l.pos.x, l.pos.z), foot: new THREE.Vector2(l.pos.x + l.look.x * 0.55, l.pos.z + l.look.y * 0.55), action: 'sit', use: 0, seat: l, does };
    this.interest.push(p);
    return p;
  }
  /** Marks objects that move or change visibility: they are not merged with the static ones. */
  live<T extends THREE.Object3D>(...items: T[]) { items.forEach(o => { o.userData.live = true; }); return items[0]; }

  /**
   * Merges the static meshes that share a material into one per container: hundreds of boxes
   * become tens of draw calls. The plain colors of `mat` (no glow, no texture) go together in one mesh whatever
   * their color, painted per vertex with the same light: one draw call per pass instead of one per color.
   * Each wall is merged separately (and keeps its wall and baseboard first), so whatever hangs on a wall still goes
   * down and hides with it.
   */
  fuse(container: THREE.Object3D, fixed = 0) {
    container.updateMatrixWorld(true);
    const inverse = container.matrixWorld.clone().invert();
    const walls = new Set<THREE.Object3D>(this.walls.map(p => p.group));
    const batches = new Map<string, { mat: THREE.Material; shadow: boolean; receive: boolean; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
    const goVisit = (o: THREE.Object3D) => o.children.forEach((c, i) => {
      if ((o === container && i < fixed) || walls.has(c) || c.userData.live) return;
      if (c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh) && !Array.isArray(c.material) && !c.children.length && c.layers.mask === 1) {
        const plain = this.plain.has(c.material), g = c.geometry.clone().applyMatrix4(inverse.clone().multiply(c.matrixWorld));
        if (plain) {
          const { r, g: gg, b } = (c.material as THREE.MeshLambertMaterial).color, n = g.attributes.position.count, rgb = new Float32Array(n * 3);
          for (let j = 0; j < n; j++) rgb.set([r, gg, b], j * 3);
          g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        }
        const key = `${plain ? 'plain' : c.material.uuid}|${c.castShadow}|${c.receiveShadow}|${c.geometry.index ? 1 : 0}|${Object.keys(g.attributes).sort()}`;
        let batch = batches.get(key);
        if (!batch) batches.set(key, batch = { mat: plain ? this.painted() : c.material, shadow: c.castShadow, receive: c.receiveShadow, geos: [], meshes: [] });
        batch.geos.push(g);
        batch.meshes.push(c);
      } else goVisit(c);
    });
    goVisit(container);
    for (const { mat, shadow, receive, geos, meshes } of batches.values()) {
      if (meshes.length < 2) { geos[0].dispose(); continue; }
      // One group per piece (drawing ignores them with a single material): rays only test the pieces they reach.
      const joined = new THREE.Mesh(mergeGeometries(geos, true), mat);
      joined.userData.parts = geos.map(g => { g.computeBoundingSphere(); return g.boundingSphere!; });
      joined.userData.boxes = geos.map(g => { g.computeBoundingBox(); return g.boundingBox!; });
      joined.raycast = raycastParts;
      joined.castShadow = shadow; joined.receiveShadow = receive;
      container.add(joined);
      geos.forEach(g => g.dispose());
      for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); }
    }
  }

  room(scene: Scene, rear: string, seats: Place[]): Room {
    for (const p of this.walls) this.fuse(p.group, 2);
    this.fuse(this.group, 0);
    return {
      scene, group: this.group, rear, seats, extras: this.extras, walls: this.walls, interest: this.interest, drink: this.drink, taken: this.taken, display: this.display, whiteboard: this.whiteboard,
      animate: (t, moving, little) => this.animate(t, moving, little),
      end: si => { this.end = si; },
    };
  }
}

const sphere = new THREE.Sphere(), local = new THREE.Ray(), inverse = new THREE.Matrix4(), V = new THREE.Vector3();
/**
 * Raycast of a merged mesh (see `Kit.fuse`): the triangles of the pieces whose sphere the ray touches, not those of the whole
 * room. The cinematic camera casts dozens of rays per cut against the furniture.
 */
function raycastParts(this: THREE.Mesh, raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
  const g = this.geometry, parts: THREE.Sphere[] = this.userData.parts, boxes: THREE.Box3[] = this.userData.boxes;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!raycaster.ray.intersectsSphere(sphere.copy(g.boundingSphere!).applyMatrix4(this.matrixWorld))) return;
  local.copy(raycaster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert());
  const { start, count } = g.drawRange;
  // Only the pieces whose box the ray reaches within its length (three discards farther hits anyway): a short ray over a laid table
  // skips the rug under it and the room behind.
  const far = raycaster.far / this.matrixWorld.getMaxScaleOnAxis();
  g.groups.forEach((p, i) => {
    const b = boxes[i];
    if (!local.intersectsSphere(parts[i]) || (!b.containsPoint(local.origin) && (!local.intersectBox(b, V) || V.distanceTo(local.origin) > far))) return;
    g.setDrawRange(p.start, p.count);
    THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
  });
  g.setDrawRange(start, count);
}

/** No shadow of its own: thin pieces that only clutter the shadow map. */
export const thin = (m: THREE.Mesh) => { m.castShadow = false; return m; };

/** Hand-painted pixel texture; `repeat` tiles it. */
export function texture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export const lookAtCenter = (x: number, z: number, cx = 0, cz = 0) => new THREE.Vector2(cx - x, cz - z).normalize();
export const place = (x: number, y: number, z: number, look = lookAtCenter(x, z), front = 0.32): Place => ({ pos: new THREE.Vector3(x, y, z), look, front });

/**
 * Twelve seats (x, z) around the room center at radius `r`: four groups of three, one on each side, in seat order from the
 * north group, clockwise seen from above. `gap` m apart within a group, and an aisle on each diagonal (about 1.8 m with the
 * default 1.45): twelve evenly spaced (1.55 m) closed the ring, chairs and knees, and nobody could walk from the middle to
 * the walls. Closer than 1.45, the middle one of a group cannot get up when a table is in front (library, arcade).
 */
export const ring = (r = 2.97, gap = 1.45) => Array.from({ length: 12 }, (_, i) => {
  const a = Math.floor(i / 3) * (Math.PI / 2) + (i % 3 - 1) * (gap / r);
  return [Math.sin(a) * r, -Math.cos(a) * r] as [number, number];
});

// Shared furniture for the three new rooms. Seat positions are the cushion tops.
export function chairCircle(k: Kit, wood: string, fabric: string, gap?: number) {
  return ring(undefined, gap).map(([x, z]) => {
    const look = lookAtCenter(x, z), g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(look.x, look.y); k.group.add(g);
    for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) k.box(g, 0.09, 0.5, 0.09, wood, a, 0, b);
    k.box(g, 0.86, 0.12, 0.82, fabric, 0, 0.5, 0);
    // Low backrest: someone with their back to the camera shows half of their body.
    k.box(g, 0.86, 0.4, 0.12, wood, 0, 0.48, -0.4);
    k.box(g, 0.68, 0.18, 0.05, fabric, 0, 0.64, -0.32);
    return place(x, 0.62, z, look, 0.4);
  });
}

/** Stable generator: the same clutter on every load. */
export function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const frac = (x: number) => x - Math.floor(x);

// ---------------------------------------------------------------- light

export type LightConfig = {
  /** Fill light [sky, ground, intensity] by day and by night. */
  day: [string, string, number];
  night: [string, string, number];
  /** Sun coming through the windows; at night it is a cold, faint moon. */
  sun: { dir: [number, number, number]; i: number; moon?: number };
};
export type Blink = 'fire' | 'candle' | 'tube' | 'neon';
export type Practice = { light: THREE.PointLight; f: number };

/** Hemisphere, sun/moon with soft shadows and practical lights that turn on at sunset. */
export class Lights {
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private practicals: { p: Practice; i: number; day: number; blink?: Blink; seed: number; emissive: [THREE.MeshLambertMaterial | THREE.MeshBasicMaterial, number][] }[] = [];

  constructor(private k: Kit, private cfg: LightConfig) {
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
    this.sun.shadow.bias = -0.0015; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 3;
    k.group.add(this.hemi, this.sun);
    k.each(c => this.update(c));
  }

  /** Light of a lamp, candle or screen. `day`: fraction on in full daylight (0 off, 1 always). */
  practice(color: string, i: number, x: number, y: number, z: number, o: { reach?: number; day?: number; blink?: Blink; emissive?: (THREE.MeshLambertMaterial | THREE.MeshBasicMaterial)[]; fake?: boolean } = {}): Practice {
    const light = new THREE.PointLight(color, i, o.reach ?? 7, 1.2);
    light.position.set(x, y, z);
    // Fake: only on/off, flicker and emissives; a pool and a halo paint its light. Every real light costs on every pixel.
    if (!o.fake) this.k.group.add(light);
    const p = { light, f: 1 };
    this.practicals.push({
      p, i, day: o.day ?? 0.2, blink: o.blink, seed: this.practicals.length * 1.7,
      emissive: (o.emissive ?? []).map(m => [m, 'emissiveIntensity' in m ? m.emissiveIntensity : 1]),
    });
    return p;
  }

  private update({ t, moving, end, hour }: Painting) {
    const turnOff = end ? 0.55 : 1;
    const { day, night } = this.cfg;
    const d = hour.day;
    // At sunrise and sunset the gold goes into the sun, the beam and the floor bounce; the sky light cools toward
    // lilac, so what faces up contrasts with what the sun touches and the room is not a single tone.
    this.hemi.color.copy(mix(C(night[0]), C(day[0]), d)).lerp(C('#9aa4e0'), hour.gold * 0.35);
    this.hemi.groundColor.copy(mix(C(night[1]), C(day[1]), d)).lerp(C('#a0603a'), hour.gold * 0.3);
    this.hemi.intensity = THREE.MathUtils.lerp(night[2], day[2], d) * (1 - hour.gold * 0.15) * turnOff;
    // Lower, golden sun almost as strong as at noon at sunrise and sunset; blue moon at night.
    const [x, y, z] = this.cfg.sun.dir;
    this.sun.position.set(x, y * (1 - hour.gold * 0.45), z);
    mix(C('#8ea4d8'), C('#fff0d8'), d, this.sun.color).lerp(C('#ffa050'), hour.gold * 0.85);
    const s = Math.max(d, hour.gold * 0.85);
    this.sun.intensity = (this.cfg.sun.i * s + (this.cfg.sun.moon ?? 0.35) * (1 - s)) * turnOff;
    const on = Math.max(hour.night, hour.gold * 0.7);
    for (const q of this.practicals) {
      let f = q.day + (1 - q.day) * on;
      if (moving && !end && q.blink) f *= blink(q.blink, t, q.seed);
      if (end) f *= q.blink === 'fire' || q.blink === 'candle' ? 0.3 : 0.5;
      q.p.f = f;
      q.p.light.intensity = q.i * f;
      for (const [m, base] of q.emissive) if ('emissiveIntensity' in m) m.emissiveIntensity = base * Math.max(0.15, f);
    }
  }
}

function blink(type: Blink, t: number, s: number) {
  if (type === 'fire') return 0.82 + Math.sin(t * 9 + s) * 0.1 + Math.sin(t * 23 + s * 3) * 0.07 + Math.sin(t * 3.1 + s) * 0.05;
  if (type === 'candle') return 0.9 + Math.sin(t * 13 + s) * Math.sin(t * 7.3 + s) * 0.1;
  if (type === 'neon') return frac(t * 0.13 + s) > 0.985 ? 0.35 : 0.96 + Math.sin(t * 50) * 0.02;
  return frac(t * 0.07 + s) > 0.992 ? 0.6 : 1; // fluorescent tube: almost steady, with an occasional jolt
}

// ---------------------------------------------------------------- light effects

let gradient: THREE.CanvasTexture | null = null;
/** Soft radial spot, shared by every pool and halo. */
function gradientTexture() {
  if (gradient) return gradient;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return gradient = new THREE.CanvasTexture(c);
}

const additive = (color: string | THREE.Color, opacity: number, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({
  color, map, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});

/** Pool of warm light on the floor or a table; it follows the light that makes it. */
export function puddle(k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, width: number, length: number, color: string, opacity: number, source: () => number) {
  const mat = additive(color, opacity, gradientTexture());
  const m = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  parent.add(m);
  // Without touching `visible`: the scene uses it to hide what hangs on a lowered wall.
  k.each(() => { mat.opacity = opacity * source(); });
  return m;
}

/** Halo around a light source: lamp shade, candle, neon. It always faces the camera. */
export function halo(k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, radio: number, color: string, opacity: number, source: () => number) {
  const mat = new THREE.SpriteMaterial({ color, map: gradientTexture(), transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = k.effect(new THREE.Sprite(mat));
  s.scale.setScalar(radio * 2); s.position.set(x, y, z);
  parent.add(s);
  k.each(() => { mat.opacity = opacity * source(); });
  return s;
}

// ---------------------------------------------------------------- particles

export type ParticlesConfig = {
  color: string; size: number; life: number;
  /** Position of particle `r` (three fixed random values) at phase `u` of its cycle. */
  pos: (r: readonly [number, number, number], u: number, t: number, out: THREE.Vector3) => void;
  /** Visible fraction by time of day (dust by day, fireflies by night). */
  density?: (h: Hour) => number;
  shine?: boolean;
};

/** Dust, steam, smoke, pollen, sparks or fireflies: a single draw call per system. */
export function particles(k: Kit, parent: THREE.Object3D, n: number, o: ParticlesConfig) {
  const mat = o.shine ? additive(o.color, 1) : new THREE.MeshBasicMaterial({ color: o.color });
  const m = k.effect(new THREE.InstancedMesh(new THREE.BoxGeometry(o.size, o.size, o.size), mat, n));
  m.frustumCulled = false;
  parent.add(m);
  const rnd = random(n * 7919 + o.size * 1e4);
  const randoms = Array.from({ length: n }, () => [rnd(), rnd(), rnd()] as const);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), mtx = new THREE.Matrix4();
  k.each(({ t, moving, end, little, hour }) => {
    // Reduced motion: a third of the particles, at a third of the speed. Low quality: half.
    const base = (moving ? n : Math.ceil(n / 3)) * (little ? 0.5 : 1);
    const cuantas = Math.round(base * (o.density ? o.density(hour) : 1) * (end ? 0.3 : 1));
    const tt = moving ? t : t * 0.33;
    for (let i = 0; i < cuantas; i++) {
      const r = randoms[i];
      const u = frac(r[0] + tt / (o.life * (0.75 + r[1] * 0.5)));
      o.pos(r, u, tt, p);
      e.setScalar(Math.max(0.001, Math.sin(Math.PI * u)));
      mtx.compose(p, q, e);
      m.setMatrixAt(i, mtx);
    }
    m.count = cuantas;
    m.instanceMatrix.needsUpdate = true;
  });
  return m;
}

/** Steam from a cup or teapot: small, faint specks (additive, see-through); at 4.5 cm and white, up close they looked like cubes. */
export const steam = (k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, n = 6) => particles(k, parent, n, {
  color: '#948f86', size: 0.02, life: 2.4, shine: true,
  pos: (r, u, t, out) => out.set(x + Math.sin(u * 5 + r[2] * 6 + t * 0.8) * 0.04 * u, y + u * 0.45, z + Math.cos(u * 4 + r[1] * 6) * 0.03 * u),
});

// ---------------------------------------------------------------- window with a view

export type Landscape = 'hills' | 'city' | 'garden';
export type WindowOptions = {
  /** Window center on the inner face of the wall, in the parent frame. */
  x: number; z: number; rotation: number;
  base: number; width: number; height: number;
  frame: string; landscape?: Landscape;
  /** Sun beam inward: horizontal slope per unit of height. 0 = no beam. */
  beam?: number;
  curtains?: string;
  leaves?: [number, number]; // vertical and horizontal divisions of the glass
};

/**
 * Window with an outdoor view by time of day: sky, sun or moon, stars, hills, trees and
 * houses lit at night; a sun beam with dust and a patch on the floor by day; curtains that sway.
 * The local group faces the room along +z.
 */
export function window(k: Kit, parent: THREE.Object3D, o: WindowOptions) {
  const g = new THREE.Group();
  g.position.set(o.x, 0, o.z); g.rotation.y = o.rotation;
  parent.add(g);
  const { width: w, height: h, base: y0 } = o, y1 = y0 + h, cy = y0 + h / 2;
  const rnd = random(Math.round((o.x * 31 + o.z * 17 + w * 7) * 100));

  // View: flat layers without their own light, against the wall and clipped by the frame.
  const layer = (width: number, height: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    m.position.set(x, y, z); g.add(m);
    return m;
  };
  const sky = new THREE.MeshBasicMaterial(), horizon = new THREE.MeshBasicMaterial();
  const far = new THREE.MeshBasicMaterial(), near = new THREE.MeshBasicMaterial();
  layer(w, h, 0, cy, 0.004, sky);
  layer(w, h * 0.35, 0, y0 + h * 0.3, 0.006, horizon);
  // Sun by day, moon by night, crossing with the time of day.
  const astro = new THREE.MeshBasicMaterial({ color: '#fff4c8' });
  const disc = k.live(layer(h * 0.13, h * 0.13, 0, cy, 0.008, astro));
  // Stars: a single instanced mesh; they twinkle by hiding their instance.
  const stars = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.035), new THREE.MeshBasicMaterial({ color: '#fff8e0' }), 9);
  const starsPos = Array.from({ length: 9 }, () => new THREE.Vector3((rnd() - 0.5) * w * 0.9, y0 + h * (0.55 + rnd() * 0.4), 0.007));
  stars.frustumCulled = false; g.add(stars);
  const landscape = o.landscape ?? 'hills';
  // Lit little windows: merged into a single mesh at the end.
  const lights: THREE.BufferGeometry[] = [];
  const light = (width: number, height: number, x: number, y: number, z: number) => lights.push(new THREE.PlaneGeometry(width, height).translate(x, y, z));
  if (landscape === 'city') {
    for (let x = -w / 2; x < w / 2;) {
      const bw = 0.12 + rnd() * 0.18, bh = h * (0.18 + rnd() * 0.32);
      const bx = Math.min(x + bw / 2, w / 2 - bw / 2);
      layer(bw, bh, bx, y0 + bh / 2, 0.01, far);
      for (let j = 0; j < 3; j++) if (rnd() < 0.55) light(0.03, 0.035, bx + (rnd() - 0.5) * bw * 0.6, y0 + bh * (0.25 + rnd() * 0.6), 0.012);
      x += bw + 0.02;
    }
  } else {
    // Stepped hills and a line of nearby trees.
    for (let i = 0; i < 5; i++) {
      const cw = w * (0.35 + rnd() * 0.35), ch = h * (0.14 + rnd() * 0.12);
      layer(cw, ch, (rnd() - 0.5) * (w - cw), y0 + ch / 2, 0.01, far);
    }
    const houses = landscape === 'hills' ? 2 : 0;
    for (let i = 0; i < houses; i++) {
      const hx = (rnd() - 0.5) * w * 0.7, hy = y0 + h * 0.2;
      layer(0.13, 0.09, hx, hy, 0.011, near);
      light(0.035, 0.035, hx + 0.02, hy, 0.013);
    }
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.1 + rnd() * 0.16) {
      const th = h * (0.1 + rnd() * (landscape === 'garden' ? 0.3 : 0.16)), tw = 0.1 + rnd() * 0.08;
      if (landscape !== 'garden') { layer(tw, th, x, y0 + th / 2, 0.014, near); continue; }
      // Garden: a round or oval crown on a thin trunk, so it does not look like a city.
      const rx = tw * 0.85, ry = Math.min(th * 0.5, rx * 1.8), cy = y0 + th - ry;
      layer(0.025, cy - y0, x, (y0 + cy) / 2, 0.013, near);
      const wineglass = new THREE.Mesh(new THREE.CircleGeometry(1, 8), near);
      wineglass.scale.set(rx, ry, 1); wineglass.position.set(x, cy, 0.014); g.add(wineglass);
    }
  }
  const littleWindows = lights.length ? k.live(new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ color: landscape === 'city' ? '#ffd27a' : '#ffcf70' }))) : null;
  if (littleWindows) g.add(littleWindows);
  lights.forEach(l => l.dispose());

  // Glass: a faint diagonal reflection that gives the pane away.
  const glassShine = additive('#ffffff', 0.08);
  const reflection = layer(w * 0.1, h * 0.9, w * 0.18, cy, 0.03, glassShine);
  reflection.rotation.z = -0.5;
  k.effect(reflection);

  // Frame, muntins and sill (with shadows: they draw the sun's bars on the floor).
  const m = o.frame, f = 0.07;
  k.box(g, w + f * 2, f, 0.1, m, 0, y1, 0.04);
  k.box(g, w + f * 2 + 0.1, 0.06, 0.24, m, 0, y0 - 0.06, 0.1);
  k.box(g, f, h, 0.1, m, -w / 2 - f / 2, y0, 0.04);
  k.box(g, f, h, 0.1, m, w / 2 + f / 2, y0, 0.04);
  const [cols, rows] = o.leaves ?? [2, 2];
  for (let i = 1; i < cols; i++) thin(k.box(g, 0.04, h, 0.05, m, -w / 2 + (w * i) / cols, y0, 0.035));
  for (let i = 1; i < rows; i++) thin(k.box(g, w, 0.04, 0.05, m, 0, y0 + (h * i) / rows - 0.02, 0.035));

  // Curtains that hang from a rod and sway in the draft.
  const curtains: THREE.Group[] = [];
  if (o.curtains) {
    const bar = k.cyl(g, 0.025, 0.025, w + 0.9, '#2a1c26', 0, 0, 0.14, 6);
    bar.rotation.z = Math.PI / 2; bar.position.y = y1 + 0.16;
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(side * (w / 2 + 0.18), y1 + 0.15, 0.14); g.add(pivot);
      const length = h + 0.75;
      for (let i = 0; i < 3; i++) k.box(pivot, 0.11, length, 0.07, i % 2 ? o.curtains : C(o.curtains).multiplyScalar(0.8).getStyle(), (i - 1) * 0.1, -length, (i % 2) * 0.04);
      curtains.push(k.live(pivot));
    }
  }

  // Sun beam: an open volume and a patch on the floor, with dust floating inside.
  const beamMats: THREE.MeshBasicMaterial[] = [];
  let groupPolvo: THREE.Group | null = null;
  if (o.beam) {
    const s = o.beam;
    const hz = k.live(new THREE.Group()); g.add(hz);
    const x0 = -w / 2, x1 = w / 2;
    // Rays: from each glass edge to the floor, z = height · slope. No side faces or edges: two sheets
    // (the top and bottom of the beam) that fade toward the sides and the floor, so it does not look
    // like a plastic prism or brighten whoever sits inside.
    const pos: number[] = [], alpha: number[] = [];
    for (const yv of [y1, y0]) {
      const edge = (x: number, up: boolean) => [x, up ? yv : 0.02, up ? 0 : yv * s];
      const strength = (x: number, up: boolean) => (x !== x0 && x !== x1 && up ? 1 : 0);
      const xs = [x0, x0 + w * 0.3, x1 - w * 0.3, x1];
      for (const [xa, xb] of [[xs[0], xs[1]], [xs[1], xs[2]], [xs[2], xs[3]]]) {
        const q: [number, boolean][] = [[xa, true], [xb, true], [xb, false], [xa, false]];
        for (const i of [0, 1, 2, 0, 2, 3]) { const [x, up] = q[i], a = strength(x, up); pos.push(...edge(x, up)); alpha.push(a, a, a); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 3));
    const volume = new THREE.MeshBasicMaterial({ color: '#ffe2a8', vertexColors: true, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    hz.add(k.effect(new THREE.Mesh(geo, volume)));
    // Patch on the floor with the shadow of the muntins.
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
    const cg = canvas.getContext('2d')!;
    cg.fillStyle = '#fff'; cg.fillRect(0, 0, 64, 64);
    cg.fillStyle = '#000';
    for (let i = 1; i < cols; i++) cg.fillRect((64 * i) / cols - 2, 0, 4, 64);
    for (let i = 1; i < rows; i++) cg.fillRect(0, (64 * i) / rows - 2, 64, 4);
    const blotch = additive('#ffd890', 0.32, new THREE.CanvasTexture(canvas));
    const floor = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(w, h * s), blotch));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.045, (y0 + y1) / 2 * s);
    hz.add(floor);
    beamMats.push(volume, blotch);
    groupPolvo = hz;
    particles(k, hz, 22, {
      color: '#fff1c4', size: 0.03, life: 9, shine: true,
      density: hr => hr.day,
      pos: (r, u, t, out) => {
        const yy = y0 + r[1] * h * 0.9, depth = 0.15 + ((r[2] + u * 0.3) % 1) * 0.8;
        out.set(x0 + 0.1 + r[0] * (w - 0.2) + Math.sin(t * 0.3 + r[2] * 9) * 0.06, yy * (1 - depth) + 0.05 + Math.sin(t * 0.4 + r[0] * 7) * 0.05, yy * depth * s);
      },
    });
  }

  const cAstro = new THREE.Color();
  k.live(stars);
  const mStar = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  k.each(({ t, moving, end, hour }) => {
    const col = exterior(hour);
    sky.color.copy(col.sky); horizon.color.copy(col.horizon);
    far.color.copy(col.far); near.color.copy(col.near);
    // Sun: an arc from 6 to 20 h; moon: from 19 to 7 h.
    const day = hour.h >= 6 && hour.h < 19.5;
    const u = day ? (hour.h - 6) / 13.5 : ((hour.h + 24 - 19.5) % 24) / 11.5;
    disc.position.set((u - 0.5) * w * 0.8, y0 + h * (0.35 + Math.sin(u * Math.PI) * 0.5), 0.008);
    astro.color.copy(day ? mix(C('#ffb060'), C('#fff6d8'), 1 - hour.gold, cAstro) : cAstro.set('#e8ecff'));
    disc.visible = disc.position.y < y1 - h * 0.07 && disc.position.y > y0 + h * 0.2;
    stars.visible = hour.night > 0.6;
    if (stars.visible) {
      starsPos.forEach((p, i) => stars.setMatrixAt(i, !moving || Math.sin(t * 1.3 + i * 2.1) > -0.7 ? mStar.makeTranslation(p) : zero));
      stars.instanceMatrix.needsUpdate = true;
    }
    if (littleWindows) littleWindows.visible = hour.night > 0.4 || hour.gold > 0.6;
    // At sunrise and sunset the sun comes in almost as strong as at noon (see `Lights`), and more golden.
    const sun = Math.max(hour.day, hour.gold * 0.85);
    for (const mat of beamMats) mat.visible = sun > 0.02;
    beamMats.forEach((mat, i) => {
      mat.opacity = (i ? 0.32 + hour.gold * 0.1 : 0.08 + hour.gold * 0.06) * sun * (end ? 0.5 : 1);
      mat.color.set('#ffe2a8').lerp(C('#ff9a50'), hour.gold * 0.8);
    });
    if (groupPolvo) groupPolvo.scale.z = 1 + hour.gold * 0.6; // low sun: longer beam
    glassShine.opacity = 0.025 + hour.day * 0.035;
    curtains.forEach((c, i) => { c.rotation.x = moving && !end ? Math.sin(t * 0.55 + i * 1.9) * 0.035 + Math.sin(t * 1.3 + i) * 0.012 + 0.03 : 0.03; });
  });
  return g;
}

// ---------------------------------------------------------------- animated objects

/** Wall clock with the viewer's local time. The local group faces the room along +z. */
export function clock(k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, rotation: number, radio: number, face: string, edge: string) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotation; parent.add(g);
  const hoop = k.cyl(g, radio + 0.035, radio + 0.035, 0.06, edge, 0, 0, 0, 16); hoop.rotation.x = Math.PI / 2; hoop.position.set(0, 0, 0.03);
  const rear = thin(k.cyl(g, radio, radio, 0.02, face, 0, 0, 0, 16)); rear.rotation.x = Math.PI / 2; rear.position.set(0, 0, 0.065);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, l = i % 3 ? 0.03 : 0.06;
    thin(k.box(g, 0.022, l, 0.01, edge, Math.sin(a) * radio * 0.8, Math.cos(a) * radio * 0.8 - l / 2, 0.08)).rotation.z = -a;
  }
  const needle = (length: number, width: number, color: string, zz: number) => {
    const p = new THREE.Group(); p.position.z = zz; g.add(p);
    thin(k.box(p, width, length, 0.012, color, 0, 0, 0));
    return p;
  };
  const hor = needle(radio * 0.5, 0.035, '#1a1418', 0.085), min = needle(radio * 0.78, 0.024, '#1a1418', 0.095), segs = needle(radio * 0.82, 0.01, '#c4584f', 0.105);
  k.live(hor, min, segs);
  k.each(({ moving }) => {
    const h = localHour();
    hor.rotation.z = -((h % 12) / 12) * Math.PI * 2;
    min.rotation.z = -frac(h) * Math.PI * 2;
    segs.rotation.z = -Math.floor(frac(h * 60) * 60) / 60 * Math.PI * 2;
    segs.visible = moving;
  });
  return g;
}

/** Sways objects (leaves, fringes, curtains) around their rest rotation, out of sync. */
export function rock(k: Kit, items: THREE.Object3D[], amplitude = 0.08, speed = 0.7, axis: 'x' | 'z' = 'z') {
  k.live(...items);
  items.forEach(o => { if (!(o instanceof THREE.Mesh)) k.fuse(o); }); // they sway as a whole
  const base = items.map(o => o.rotation[axis]);
  k.each(({ t, moving, end }) => items.forEach((o, i) => {
    o.rotation[axis] = base[i] + (moving && !end ? (Math.sin(t * speed + i * 1.7) + Math.sin(t * speed * 2.3 + i) * 0.35) * amplitude : 0);
  }));
}

/** Candle or fireplace flame: a trembling vertical scale with a fixed base. */
export function flames(k: Kit, meshes: THREE.Mesh[], height: number, speed = 7) {
  k.live(...meshes);
  const bases = meshes.map(m => m.position.y - height / 2);
  k.each(({ t, moving, end }) => meshes.forEach((m, i) => {
    const s = end ? 0.3 : moving ? 0.72 + Math.abs(Math.sin(t * speed + i * 1.7)) * 0.45 + Math.sin(t * 17 + i) * 0.06 : 0.9;
    m.scale.y = s; m.position.y = bases[i] + (height * s) / 2;
  }));
}

/** Fishbowl with swimming fish, bubbles and blue light. */
export function fishbowl(k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, width: number, height: number, rear: number) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  k.box(g, width + 0.06, 0.05, rear + 0.06, '#2a1c26', 0, 0, 0);
  const water = k.effect(new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.85, rear), new THREE.MeshBasicMaterial({ color: '#2a7fa0', transparent: true, opacity: 0.55, depthWrite: false })));
  water.position.y = 0.05 + height * 0.425; g.add(water);
  k.box(g, width * 0.9, 0.05, rear * 0.8, '#d6b48e', 0, 0.05, 0);
  const algae = [-0.3, 0.1, 0.32].map((f, i) => thin(k.box(g, 0.03, height * (0.4 + i * 0.12), 0.03, '#38b764', f * width, 0.08, (i - 1) * rear * 0.2)));
  rock(k, algae, 0.15, 1.1);
  k.box(g, width + 0.06, 0.04, rear + 0.06, '#2a1c26', 0, 0.05 + height, 0);
  const fish = ['#ef7d57', '#ffcd75', '#ef7d57'].map(c => k.live(thin(k.box(g, 0.07, 0.04, 0.025, k.plane(c), 0, 0, 0))));
  particles(k, g, 6, {
    color: '#d8f4ff', size: 0.022, life: 2.6, shine: true,
    pos: (r, u, _t, out) => out.set((r[0] - 0.5) * width * 0.7, 0.08 + u * height * 0.78, (r[2] - 0.5) * rear * 0.6),
  });
  k.each(({ t, moving }) => fish.forEach((p, i) => {
    const tt = moving ? t * (0.35 + i * 0.12) + i * 2 : i * 2;
    p.position.set(Math.sin(tt) * width * 0.36, 0.05 + height * (0.3 + i * 0.17) + Math.sin(tt * 2.3) * 0.02, Math.cos(tt * 0.7 + i) * rear * 0.25);
    p.rotation.y = Math.cos(tt) > 0 ? 0 : Math.PI;
  }));
  return g;
}
