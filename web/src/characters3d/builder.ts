// 3D character builder: turns a character description (joints, pieces, chains and face) into
// a single skinned mesh. Each piece is attached to a bone; the black outline is an inverted hull inside the
// same geometry, which the shader inflates by the size of the final pixel. Result: one draw call for the
// body and another for the face (all its windows together), with no textures except the face canvas.
//
// Character space: origin at the seat point where the hips rest, +y up, +z where it faces,
// +x to its left. Pieces, joints and chains with `mirror` are described on the left side (suffix L,
// x > 0) and the builder creates the right copy (R). Measurements are free: the builder scales everything so the
// crown ends up at `TARGET_HEIGHT * size` above the seat.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { FaceStyle, Expression } from './face';
import type { Walk, Channels, Status, Family, Temperament } from './animation';

/** Crown height above the seat, in room units (the seated illustrations measure the same). */
export const TARGET_HEIGHT = 0.72;
/** Outline width in room units; the scene adjusts it every frame (see `pinOutline`). */
export const OUTLINE = { value: 0.022 };
/**
 * With a perspective camera: width of one final pixel per meter of distance to the camera (0 in isometric). There
 * `OUTLINE` becomes how many final pixels the outline measures, between 1 and 2 (thicker up close, as when zooming in).
 */
export const OUTLINE_Z = { value: 0 };
/** Night fill only for the characters (set by the scene from the time of day): flat light from the camera. */
export const FILL = { value: 0 };
/** Room units per pixel of the final image (0: no minimum). Sets the face's minimum stroke. */
export const PIXEL = { value: 0 };

export type V3 = [number, number, number];
export type Shape =
  | { type: 'ellipsoid'; r: V3; segs?: [number, number]; up?: number }
  | { type: 'capsule'; from: V3; a: V3; r: number; r2?: number }
  | { type: 'lathe'; profile: [number, number][]; segs?: number; plane?: boolean } // flat: per-face normals (facets)
  | { type: 'box'; t: V3; radio: number }
  | { type: 'tube'; points: V3[]; r: number }
  | { type: 'torus'; R: number; r: number; arc?: number }
  | { type: 'cylinder'; r: [number, number]; h: number; segs?: number }
  /** `tune`: thickness of the back face at the bottom and the top (1: full); from the side it narrows toward the tip. */
  | { type: 'extrusion'; outline: [number, number][]; depth: number; bevel?: number; tune?: [number, number] }
  | { type: 'plane'; t: [number, number] };

export type Piece = {
  on: string; shape: Shape; color: string;
  pos?: V3; rot?: V3; esc?: V3;   // rot in degrees, XYZ order
  mirror?: boolean;
  outline?: number;              // outline factor (1 by default); 0 removes it
};
/**
 * What a channel (0 to 1) moves on a joint: the scale goes from `from` to `a` ([1,1,1] by default) and it translates
 * `moves`. An effect that turns on goes from [0,0,0]; its origin stays inside the body, where it hides when off.
 */
export type Follow = { channel: 'mouth' | 'eyelid' | 'own' | Status; from?: V3; a?: V3; moves?: V3 };
export type Joint = { parent: string | null; on: V3; mirror?: boolean; follow?: Follow };
export type Moves = { type: 'wave' | 'flap' | 'hang'; amplitude: number; rhythm: number };
/** Chain of bones `<name>.0`, `<name>.1`… along `points`, with an optional tapered tube (`r`). */
export type Chain = { name: string; on: string; points: V3[]; bones?: number; r?: [number, number]; color?: string; mirror?: boolean; outline?: number; moves: Moves };
/** Ellipsoid a window curves over: inside it is taken head-on and past the edge it follows the curve. */
export type Envelope = { center: V3; r: V3 };
/**
 * A part of the canvas placed on another bone or over another surface (an eye on its stalk, a cube that tilts).
 * It takes what the painter drew in the `pos`, `t` rectangle of the main window, seen head-on.
 */
export type Window = { on: string; pos: V3; t: [number, number]; eyebrow?: Envelope; mirror?: boolean };
/**
 * Face painted on a canvas over the head. `pos` is the window center and `t` its width and height. With `eyebrow`,
 * the window curves over that ellipsoid (usually the head's); without it, it is flat. With `windows`, the
 * main one only gives the canvas frame and those parts are drawn, each on its bone (same draw call).
 */
export type Face = {
  on: string; pos: V3; t: [number, number]; rot?: V3;
  eyebrow?: Envelope;
  windows?: Window[];
  emissive?: boolean;              // a screen that glows by itself
  style?: FaceStyle;            // common painter
  paint?: (g: CanvasRenderingContext2D, w: number, h: number, e: Expression) => void; // own painter
};
export type Char = {
  rhythm: number; breathe: number;          // breathing: rad/s and scale amplitude
  hands: 'wings' | 'hand' | 'none';      // when talking: flaps with both, gestures with one or nothing
  servo?: boolean;                         // head turns in jumps, like a stepper motor
  /** Asleep: how much the torso leans and the head drops (0.16 and 0.32 by default). */
  away?: { tilt: number; nod: number };
  maxRotation: number;                         // rad: how far it turns toward the speaker
  opening?: number;                       // rad the `jaw` opens, if it has one
  listen: { lean: number; eyelid: number; brow: number };
  rest: { eyelid: number; brow: number };
  /** Own idle gesture: `u` goes from 0 to 1 in `duration` seconds and adds to the channels (`own` is its own). */
  ownGesture?: { duration: number; move: (u: number, p: Channels) => void };
  /** Hands while talking, instead of those in `hands` (which assume the hands on the knees). */
  talkGesture?: (t: number, p: Channels) => void;
  /**
   * Where it carries hand-held items, from the right wrist and on its bone (by default, in the hand). For a big
   * hand that would hide them: the crab's claw holds them with the tip.
   */
  grip?: V3;
  /**
   * Drinking or eating: how far the wrist moves from where it would go at the mouth, in character space (+x its left,
   * up, forward). For a big hand that would cover the face: the crab brings the claw from the side.
   */
  sip?: V3;
};
export type Description = {
  size?: number;                          // 1 = TARGET_HEIGHT
  joints: Record<string, Joint>;
  pieces: Piece[];
  chains?: Chain[];
  face?: Face;
  char: Char;
  /** It does not sit: it floats over its seat, rising and falling. */
  float?: { amplitude: number; rhythm: number };
  /**
   * How it moves when it gets up. Without data: `float` if it floats, `steps` if it has `legL` and otherwise `skip`. With
   * `steps`, the `root` bone (the thighs) turns 90° down: only the thighs go on the root.
   */
  walks?: Walk;
  /** How its body moves (see `FAMILIES` in animation.ts). Without data: `fly` if it flies, `biped` otherwise. */
  family?: Family;
  /** Personality tweak over the family: dry (grumpy), shy, slow (sleepy) or lively (restless). */
  temperament?: Temperament;
  /** false: the legs hang from the seat even if it is low (short legs). */
  stretch?: boolean;
};

export type BuiltChain = { bones: string[]; moves: Moves; a1: THREE.Vector3; a2: THREE.Vector3; side: number };
/** What every copy of a character shares. Measurements in room units. */
export type Template = {
  geo: THREE.BufferGeometry;
  bones: { name: string; parent: number; pos: THREE.Vector3 }[];
  chains: BuiltChain[];
  face: { geo: THREE.BufferGeometry; canvas: [number, number]; width: number } | null; // window width in the room
  follow: { bone: string; s: Follow }[];    // `moves` already in room units
  height: number;                            // crown above the seat
  knee: [number, number] | null;        // knee: forward offset from the hips and height above the seat
  fall: number;                           // from the knee to the sole
};
export type Model = {
  root: THREE.Group;
  together: Record<string, THREE.Bone>;
  mesh: THREE.SkinnedMesh;
  /** `min`: minimum stroke width in canvas pixels (one pixel of the final image). */
  face: { mesh: THREE.SkinnedMesh; texture: THREE.CanvasTexture; g: CanvasRenderingContext2D; key: string; min: number } | null;
};

const mirror = (n: string) => n.replace(/([LR])(\.\d+)?$/, (_, l: string, k = '') => (l === 'L' ? 'R' : 'L') + k);
const v = (p: V3) => new THREE.Vector3(...p);
const INK = new THREE.Color(0x0b0b10);

function geometry(f: Shape): THREE.BufferGeometry {
  switch (f.type) {
    case 'ellipsoid': {
      const [w, h] = f.segs ?? [18, 12];
      return new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI * (f.up ?? 1)).scale(...f.r);
    }
    case 'capsule': {
      const a = v(f.from), b = v(f.a), d = b.clone().sub(a), length = d.length();
      const g = f.r2 === undefined
        ? new THREE.CapsuleGeometry(f.r, Math.max(0.001, length), 4, 10)
        : new THREE.CylinderGeometry(f.r2, f.r, length, 10, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      return g.translate(...a.add(b).multiplyScalar(0.5).toArray());
    }
    case 'lathe': {
      const g = new THREE.LatheGeometry(f.profile.map(([r, y]) => new THREE.Vector2(r, y)), f.segs ?? 18);
      if (!f.plane) return g;
      const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals();
      return flat;
    }
    case 'box': return f.radio > 0 ? new RoundedBoxGeometry(...f.t, 3, f.radio) : new THREE.BoxGeometry(...f.t);
    case 'tube': return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(f.points.map(v)), f.points.length * 6, f.r, 8, false);
    case 'torus': return new THREE.TorusGeometry(f.R, f.r, 6, 20, f.arc ?? Math.PI * 2);
    case 'cylinder': return new THREE.CylinderGeometry(f.r[0], f.r[1], f.h, f.segs ?? 16);
    case 'extrusion': {
      const shape = new THREE.Shape(f.outline.map(([x, y]) => new THREE.Vector2(x, y)));
      const b = f.bevel ?? 0;
      const g = new THREE.ExtrudeGeometry(shape, { depth: f.depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 });
      g.translate(0, 0, -f.depth / 2);
      if (f.tune) tune(g, f.tune);
      return g;
    }
    case 'plane': return new THREE.PlaneGeometry(...f.t);
  }
}
/**
 * The back half (z < 0) flattens from bottom to top, from `a` to `b` times its thickness: the front stays flat. The
 * normals follow the deformation (the inverse transpose of its Jacobian).
 */
function tune(g: THREE.BufferGeometry, [a, b]: [number, number]) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  const df = (b - a) / (max.y - min.y);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (z >= 0) continue;
    const f = a + df * (y - min.y);
    p.setZ(i, z * f);
    v.set(n.getX(i), n.getY(i) - (z * df / f) * n.getZ(i), n.getZ(i) / f).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}
const SOFT = new Set(['ellipsoid', 'lathe', 'tube', 'torus']);

/** Only position and normal, no index: so every piece merges with the same attributes. */
function clean(g: THREE.BufferGeometry) {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  for (const n of Object.keys(flat.attributes)) if (n !== 'position' && n !== 'normal') flat.deleteAttribute(n);
  return flat;
}

function invertOrder(g: THREE.BufferGeometry) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
    const t = a.getComponent(i + 1, k);
    a.setComponent(i + 1, k, a.getComponent(i + 2, k));
    a.setComponent(i + 2, k, t);
  }
}

/** Color, bone (or a blend of two) and outline width per vertex. */
function mark(g: THREE.BufferGeometry, color: THREE.Color, outline: number, bone: (i: number) => [number, number, number]) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    c.set([color.r, color.g, color.b], i * 3);
    const [a, b, f] = bone(i);
    si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - f; sw[i * 4 + 1] = f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('outline', new THREE.BufferAttribute(new Float32Array(n).fill(outline), 1));
  return g;
}

/**
 * Inverted hull: the same piece with flipped faces and in black; the shader inflates it along its normals.
 * Smooth shapes already have continuous normals; faceted ones are smoothed first so no cracks open.
 */
function helmet(g: THREE.BufferGeometry, soft: boolean) {
  let c: THREE.BufferGeometry;
  if (soft) c = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()).setAttribute('normal', g.attributes.normal.clone());
  else {
    const only = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone());
    const joined = mergeVertices(only, 1e-4);
    joined.computeVertexNormals();
    c = joined.toNonIndexed();
    only.dispose(); joined.dispose();
  }
  invertOrder(c);
  const n = c.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return c;
}

/** Tube with radius from `r0` to `r1` and rounded caps; `u` for each vertex (0 to 1 along it) to share out bones. */
function tunedTube(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number) {
  const S = 24, R = 8, frames = curve.computeFrenetFrames(S, false), pos: number[] = [], nor: number[] = [], us: number[] = [];
  const ring = (i: number) => Array.from({ length: R + 1 }, (_, k) => {
    const a = (k / R) * Math.PI * 2, n = frames.normals[i].clone().multiplyScalar(-Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a))).normalize();
    return { p: curve.getPointAt(i / S).add(n.clone().multiplyScalar(r0 + (r1 - r0) * (i / S))), n };
  });
  let previous = ring(0);
  for (let i = 1; i <= S; i++) {
    const current = ring(i);
    for (let k = 0; k < R; k++) for (const [q, u] of [[previous[k], i - 1], [current[k], i], [previous[k + 1], i - 1], [previous[k + 1], i - 1], [current[k], i], [current[k + 1], i]] as const) {
      pos.push(...q.p.toArray()); nor.push(...q.n.toArray()); us.push(u / S);
    }
    previous = current;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const lids = [[0, r0], [1, r1]].map(([u, r]) => {
    const t = clean(new THREE.SphereGeometry(r, 8, 6)).translate(...curve.getPointAt(u).toArray());
    t.setAttribute('u', new THREE.Float32BufferAttribute(new Array(t.attributes.position.count).fill(u), 1));
    return t;
  });
  g.setAttribute('u', new THREE.Float32BufferAttribute(us, 1));
  const all = mergeGeometries([g, ...lids])!;
  [g, ...lids].forEach(x => x.dispose());
  return all;
}

/** Beyond this radius (in fractions of the ellipsoid) the window stops being head-on and follows the curve. */
const EDGE = 0.85, ARC_MAX = 2.1;
/**
 * Face window: a subdivided plane that, with `eyebrow`, takes the curve of the ellipsoid. Inside, each point sits
 * in front of its own (the face looks the same as on the canvas); near the edge it follows the curve to the sides, so
 * there are no cut strokes or floating sheets, and what goes past the edge is painted on the side. `frame`: the
 * main window, the one the canvas is taken from (without it, the whole canvas).
 */
function window(c: { pos: V3; t: [number, number]; rot?: V3; eyebrow?: Envelope }, frame?: Face) {
  const g = new THREE.PlaneGeometry(c.t[0], c.t[1], 16, 16), p = g.attributes.position as THREE.BufferAttribute;
  if (frame) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (c.pos[0] + p.getX(i) - frame.pos[0]) / frame.t[0] + 0.5, (c.pos[1] + p.getY(i) - frame.pos[1]) / frame.t[1] + 0.5);
  }
  if (c.eyebrow) {
    const { center: [cx, cy, cz], r: [rx, ry, rz] } = c.eyebrow, far: boolean[] = [];
    for (let i = 0; i < p.count; i++) {
      const u = (c.pos[0] + p.getX(i) - cx) / rx, w = (c.pos[1] + p.getY(i) - cy) / ry, ro = Math.hypot(u, w);
      // Angle from the front: asin(ro) head-on and, past EDGE, it grows with the same slope.
      const a = ro < EDGE ? Math.asin(ro) : Math.asin(EDGE) + (ro - EDGE) / Math.sqrt(1 - EDGE * EDGE);
      const k = ro > 1e-6 ? Math.sin(Math.min(a, ARC_MAX)) / ro : 1;
      far.push(a > ARC_MAX);
      p.setXYZ(i, cx + 1.02 * rx * u * k, cy + 1.02 * ry * w * k, cz + 1.02 * rz * Math.cos(Math.min(a, ARC_MAX))); // just outside
    }
    // Whatever would wrap around to the nape is not drawn.
    const idx = g.index!.array, left: number[] = [];
    for (let i = 0; i < idx.length; i += 3) if (!(far[idx[i]] && far[idx[i + 1]] && far[idx[i + 2]])) left.push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex(left);
    g.computeVertexNormals();
  } else {
    if (c.rot) g.rotateX(THREE.MathUtils.degToRad(c.rot[0])).rotateY(THREE.MathUtils.degToRad(c.rot[1])).rotateZ(THREE.MathUtils.degToRad(c.rot[2]));
    g.translate(...c.pos);
  }
  return g;
}

/**
 * Builds a character template bit by bit: it yields after each piece, so the caller can spread the
 * work across frames (see `index.ts`).
 */
export function* build(d: Description, id: string): Generator<void, Template> {
  // Joints with their mirrors. `body` is the torso mesh: it breathes without dragging its children.
  const together = new Map<string, Joint>([['root', { parent: null, on: [0, 0, 0] }]]);
  const add = (n: string, j: Joint) => {
    together.set(n, j);
    if (j.mirror) together.set(mirror(n), {
      parent: j.parent && mirror(j.parent), on: [-j.on[0], j.on[1], j.on[2]],
      follow: j.follow && { ...j.follow, moves: j.follow.moves && [-j.follow.moves[0], j.follow.moves[1], j.follow.moves[2]] },
    });
  };
  for (const [n, j] of Object.entries(d.joints)) add(n, j);
  if (together.has('torso')) together.set('body', { parent: 'torso', on: together.get('torso')!.on });

  // Chains: their bones are spread along the curve.
  const chains: BuiltChain[] = [], tubes: { geo: THREE.BufferGeometry; bones: string[]; c: Chain }[] = [];
  for (const c of d.chains ?? []) for (const side of c.mirror ? [1, -1] : [1]) {
    const name = c.mirror ? c.name + (side > 0 ? 'L' : 'R') : c.name;
    const curve = new THREE.CatmullRomCurve3(c.points.map(p => new THREE.Vector3(p[0] * side, p[1], p[2])));
    const n = c.bones ?? c.points.length - 1, bones: string[] = [];
    for (let k = 0; k < n; k++) {
      bones.push(`${name}.${k}`);
      together.set(bones[k], { parent: k ? bones[k - 1] : side > 0 ? c.on : mirror(c.on), on: curve.getPointAt(k / n).toArray() });
    }
    // Bend axes: a1 goes up and down (flapping, tail up and down), a2 goes sideways.
    const dir = curve.getTangentAt(0);
    const a1 = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1).cross(dir).normalize() : new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    chains.push({ bones, moves: c.moves, a1, a2: dir.clone().cross(a1).normalize(), side });
    if (c.r) tubes.push({ geo: tunedTube(curve, c.r[0], c.r[1]), bones, c });
  }

  const names = [...together.keys()], index = new Map(names.map((n, i) => [n, i]));
  for (const [n, j] of together) if (j.parent !== null && !index.has(j.parent)) throw new Error(`${id}: «${n}» hangs from «${j.parent}», which does not exist`);
  const boneOf = (n: string) => {
    const i = index.get(n === 'torso' && together.has('body') ? 'body' : n);
    if (i === undefined) throw new Error(`${id}: piece on «${n}», which does not exist`);
    return i;
  };
  // The legs: everything hanging from legL, to measure the drop to the sole.
  const onLeg = (n: string): boolean => n === 'legL' || (together.get(n)?.parent ? onLeg(together.get(n)!.parent!) : false);

  const parts: THREE.BufferGeometry[] = [];
  let height = 0, sole = Infinity;
  const measure = (g: THREE.BufferGeometry, leg: boolean) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { height = Math.max(height, p.getY(i)); if (leg) sole = Math.min(sole, p.getY(i)); }
  };
  const pieces = d.pieces.flatMap(p => (p.mirror ? [p, { ...p, on: mirror(p.on), reflection: true }] : [p])) as (Piece & { reflection?: boolean })[];
  for (const p of pieces) {
    const g = clean(geometry(p.shape));
    g.applyMatrix4(new THREE.Matrix4().compose(
      v(p.pos ?? [0, 0, 0]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]).map(THREE.MathUtils.degToRad) as V3)),
      v(p.esc ?? [1, 1, 1]),
    ));
    if (p.reflection) { g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); invertOrder(g); }
    const bone = boneOf(p.on), width = p.outline ?? 1;
    measure(g, onLeg(p.on));
    parts.push(mark(g, new THREE.Color(p.color), 0, () => [bone, 0, 0]));
    const soft = (SOFT.has(p.shape.type) && !(p.shape.type === 'lathe' && p.shape.plane)) || (p.shape.type === 'capsule' && p.shape.r2 === undefined);
    if (width > 0) parts.push(mark(helmet(g, soft), INK, width, () => [bone, 0, 0]));
    yield;
  }
  for (const { geo, bones, c } of tubes) {
    const u = geo.attributes.u as THREE.BufferAttribute, n = bones.length, idx = bones.map(boneOf);
    const cast = (i: number): [number, number, number] => {
      const s = u.getX(i) * n, k = Math.min(n - 1, Math.floor(s));
      return k + 1 < n ? [idx[k], idx[k + 1], s - k] : [idx[k], 0, 0];
    };
    geo.deleteAttribute('u');
    measure(geo, false);
    parts.push(mark(geo, new THREE.Color(c.color ?? '#888888'), 0, cast));
    if ((c.outline ?? 1) > 0) parts.push(mark(helmet(geo, true), INK, c.outline ?? 1, cast));
    yield;
  }

  const geo = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  if (!geo) throw new Error(`${id}: no pieces`);
  yield;

  // Common scale: the crown at the same height for everyone, except their own size.
  const s = (TARGET_HEIGHT * (d.size ?? 1)) / height;
  geo.scale(s, s, s);
  const bones = names.map(n => {
    const j = together.get(n)!, base = j.parent ? together.get(j.parent)!.on : [0, 0, 0];
    return { name: n, parent: j.parent ? index.get(j.parent)! : -1, pos: new THREE.Vector3(j.on[0] - base[0], j.on[1] - base[1], j.on[2] - base[2]).multiplyScalar(s) };
  });
  // The face: its windows in a single geometry, each one attached to its bone (drawn with the body's skeleton).
  let face: Template['face'] = null;
  if (d.face) {
    const c = d.face, vs = c.windows?.flatMap(v => v.mirror ? [v, {
      ...v, on: mirror(v.on), pos: [-v.pos[0], v.pos[1], v.pos[2]] as V3,
      eyebrow: v.eyebrow && { center: [-v.eyebrow.center[0], v.eyebrow.center[1], v.eyebrow.center[2]] as V3, r: v.eyebrow.r },
    }] : [v]);
    const parts = (vs ?? [c]).map(v => {
      const g = window(v, vs && c), n = g.attributes.position.count, h = boneOf(v.on);
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 ? 0 : h)), 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 ? 0 : 1)), 4));
      return g;
    });
    const g = parts.length > 1 ? mergeGeometries(parts)! : parts[0];
    if (parts.length > 1) parts.forEach(x => x.dispose());
    face = { geo: g.scale(s, s, s), canvas: [128, Math.round(128 * c.t[1] / c.t[0])], width: c.t[0] * s };
  }
  const follow = names.flatMap(n => {
    const x = together.get(n)!.follow;
    return x ? [{ bone: n, s: { ...x, moves: x.moves && x.moves.map(k => k * s) as V3 } }] : [];
  });
  const k = together.get('legL')?.on;
  return {
    geo, bones, chains, face, follow, height: height * s,
    knee: k ? [k[2] * s, k[1] * s] : null,
    fall: k && sole < Infinity ? (k[1] - sole) * s : 0,
  };
}

let ramp: THREE.DataTexture | null = null;
let material: THREE.MeshToonMaterial | null = null;
/** Three tones, like the drawn sheet: shadow, midtone and light. */
function rampToon() {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}
/**
 * A little color of its own: the room light tints, but the duck's yellow stays yellow at night and
 * under the warm sun, like the illustrations (which get no light). The black outline stays black.
 */
const ownColor = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.uniforms.uFill = FILL;
  s.fragmentShader = 'uniform float uFill;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.4 + uFill * (0.35 + 0.65 * max(normal.z, 0.0)));');
};
function bodyMaterial() {
  material ??= Object.assign(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampToon() }), {
    onBeforeCompile: (s: THREE.WebGLProgramParametersWithUniforms) => {
      ownColor(s);
      s.uniforms.uOutline = OUTLINE;
      s.uniforms.uOutlineZ = OUTLINE_Z;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float outline;\nuniform float uOutline, uOutlineZ;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed -= normalize(objectNormal) * outline * (uOutlineZ > 0.0 ? clamp(uOutline, 1.0, 2.0) * uOutlineZ * -(modelViewMatrix * vec4(transformed, 1.0)).z : uOutline);');
    },
  });
  return material;
}

const faceMaterial = (map: THREE.Texture, emissive: boolean) => emissive
  ? new THREE.MeshBasicMaterial({ map })
  : Object.assign(new THREE.MeshToonMaterial({ map, alphaTest: 0.5, gradientMap: rampToon() }), { onBeforeCompile: ownColor });

/**
 * Warms up the 3D character shaders with a hidden triangle on the room's first frame (which already
 * takes time to build). Without this, the first character freezes ~300 ms when it appears: with ANGLE over D3D11 the shader
 * finishes compiling on the first draw, so compileAsync is not enough. They stay hidden so their
 * programs are not released; `release` when the scene closes also releases the shared material and ramp.
 */
export function warm(world: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  const n = (k: number, v = 0) => new THREE.Float32BufferAttribute(new Array(3 * k).fill(v), k);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3)).setAttribute('normal', n(3)).setAttribute('color', n(3))
    .setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)).setAttribute('skinWeight', n(4, 0.25)).setAttribute('outline', n(1));
  const group = new THREE.Group(), bone = new THREE.Bone(), body = new THREE.SkinnedMesh(g, bodyMaterial());
  const texture = new THREE.CanvasTexture(document.createElement('canvas'));
  const faces = [true, false].map(e => new THREE.SkinnedMesh(g, faceMaterial(texture, e)));
  group.add(bone, body, ...faces);
  group.position.y = -5; // under the floor
  body.bind(new THREE.Skeleton([bone]));
  for (const c of faces) c.bind(body.skeleton);
  body.castShadow = true;
  for (const o of [body, ...faces]) o.frustumCulled = false;
  world.add(group);
  return {
    hide() { group.visible = false; },
    release() { group.removeFromParent(); g.dispose(); texture.dispose(); body.skeleton.dispose(); faces.forEach(c => (c.material as THREE.Material).dispose()); material?.dispose(); ramp?.dispose(); },
  };
}

/** A copy of the character: its own bones over the shared geometry. */
export function instantiate(pl: Template, d: Description): Model {
  const root = new THREE.Group();
  const bones = pl.bones.map(h => Object.assign(new THREE.Bone(), { name: h.name }));
  pl.bones.forEach((h, i) => { bones[i].position.copy(h.pos); (h.parent < 0 ? root : bones[h.parent]).add(bones[i]); });
  root.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(pl.geo, bodyMaterial());
  mesh.castShadow = true;
  mesh.frustumCulled = false; // the bounding sphere of the rest pose does not follow the bones
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
  const together = Object.fromEntries(bones.map(b => [b.name, b]));
  let face: Model['face'] = null;
  if (pl.face && d.face) {
    const c = document.createElement('canvas');
    [c.width, c.height] = pl.face.canvas;
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SkinnedMesh(pl.face.geo, faceMaterial(texture, !!d.face.emissive));
    m.frustumCulled = false;
    root.add(m);
    m.bind(mesh.skeleton, mesh.bindMatrix);
    const g = c.getContext('2d')!, stroke = g.stroke.bind(g), k = { mesh: m, texture, g, key: '', min: 0 };
    // Minimum stroke (see `Animator.face`), for every painter: at room size thin strokes get lost.
    g.stroke = (path?: Path2D) => { if (g.lineWidth < k.min) g.lineWidth = k.min; if (path) stroke(path); else stroke(); };
    face = k;
  }
  return { root, together, mesh, face };
}

export function releaseModel(m: Model) {
  m.mesh.skeleton.dispose();
  if (m.face) { m.face.texture.dispose(); (m.face.mesh.material as THREE.Material).dispose(); }
  m.root.removeFromParent();
}
export function releaseTemplate(pl: Template) { pl.geo.dispose(); pl.face?.geo.dispose(); }
