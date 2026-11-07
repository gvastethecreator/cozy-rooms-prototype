// Pieces shared by several rooms: wall frames, neon signs, screens and organic pieces.
import * as THREE from 'three';
import { random, thin, type Display, type Kit, type Place } from './common';

/** Local frame of a wall: x along the wall, inner face at z = -5, the room toward +z. */
export const ROTATIONS = { n: 0, e: -Math.PI / 2, s: Math.PI, o: Math.PI / 2 } as const;
export type Side = keyof typeof ROTATIONS;
export function frameOf(wall: THREE.Object3D, rotation: number) {
  const g = new THREE.Group(); g.rotation.y = rotation; wall.add(g);
  return g;
}

// 3 × 5 pixel neon letters.
const PIXELS: Record<string, string[]> = {
  A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'], C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'], I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'], N: ['101', '111', '111', '111', '101'], O: ['111', '101', '101', '101', '111'],
  P: ['110', '101', '110', '100', '100'], R: ['110', '101', '110', '101', '101'], S: ['011', '100', '010', '001', '110'],
  Y: ['101', '101', '010', '010', '010'], Z: ['111', '001', '010', '100', '111'],
};
/** Neon sign in pixel letters on a dark plate that holds it against the wall. `y` is the top edge. */
export function sign(k: Kit, parent: THREE.Object3D, text: string, x: number, y: number, z: number, cell: number, mat: THREE.Material, plate: string) {
  const width = (text.length * 4 - 1) * cell, x0 = x - width / 2 + cell / 2;
  k.box(parent, width + cell * 2, cell * 7, 0.03, plate, x, y - cell * 7, z - 0.03);
  [...text].forEach((l, li) => PIXELS[l].forEach((row, f) => [...row].forEach((c, col) => {
    if (c === '1') thin(k.box(parent, cell * 0.86, cell * 0.86, 0.04, mat, x0 + (li * 4 + col) * cell, y - (f + 2) * cell + cell * 0.07, z));
  })));
}

/**
 * Lit screen: the texture shows through emission, the same by day and by night, and its light dims it.
 * To make it "scroll" without redrawing, `map.offset` moves on a texture with RepeatWrapping.
 */
export const screen = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1 });

/**
 * The room's display for the last attachment (see `Display`): a `w` × `h` plane at (x, y, z) of `parent`, facing +z.
 * Color pass only and hidden until there is an attachment: one draw call while it shows, and none when it covers the
 * room's own image (hidden meanwhile).
 */
export function display(k: Kit, parent: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, o: Omit<Display, 'plane' | 'w' | 'h'>, rx = 0) {
  const plane = k.effect(k.live(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial(o.glow ? { color: '#000000', emissive: '#ffffff' } : {}))));
  plane.position.set(x, y, z); plane.rotation.x = rx; plane.visible = false; plane.name = 'display';
  if (o.covers) k.live(o.covers);
  parent.add(plane);
  return k.display = { plane, w, h, ...o };
}

const material = (k: Kit, c: string | THREE.Material) => typeof c === 'string' ? k.mat(c) : c;

/** Lens-shaped leaf from its base; `tilt` > 0 points up, `turn` orients it. Returns the tip. */
export function leaf(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, length: number, width: number, color: string, tilt: number, turn: number, shadow = false) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 3), k.mat(color));
  m.scale.set(width, Math.max(0.015, width * 0.18), length);
  m.rotation.set(-tilt, turn, 0, 'YXZ');
  const d = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
  m.position.set(x + d.x * length / 2, y + d.y * length / 2, z + d.z * length / 2);
  m.castShadow = shadow; m.receiveShadow = true;
  p.add(m);
  return new THREE.Vector3(x + d.x * length, y + d.y * length, z + d.z * length);
}

/** Sphere resting on `y` (flattened or stretched with `sy`). */
export function ball(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, rad: number, color: string | THREE.Material, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 8, 6), material(k, color));
  m.scale.y = sy; m.position.set(x, y + rad * sy, z);
  m.castShadow = m.receiveShadow = true;
  p.add(m);
  return m;
}

/** Bar between two points: pipes, cables, handles and stems. */
export function segment(k: Kit, p: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, thickness: number, color: string | THREE.Material) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, d.length()), material(k, color));
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  m.receiveShadow = true;
  p.add(m);
  return m;
}

/** Pot with a rim and soil; returns the soil height. */
export function pot(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, rad: number, height: number, color: string, soil = '#4a3226') {
  k.cyl(p, rad, rad * 0.72, height, color, x, y, z, 10);
  thin(k.cyl(p, rad * 1.1, rad * 1.1, Math.min(0.06, height * 0.22), color, x, y + height * 0.8, z, 10));
  thin(k.cyl(p, rad * 0.92, rad * 0.92, 0.02, soil, x, y + height - 0.02, z, 8));
  return y + height;
}

/**
 * Back of a piece of furniture against the wall, for when the wall goes down and it is seen from behind (otherwise it is a plain box): baseboard
 * and framed panels on the back face, at `z0` of the wall frame (facing -z), from x0 to x1 and from 0 to `height`.
 * Thin pieces merged with the rest of the room by material.
 */
export function back(k: Kit, parent: THREE.Object3D, x0: number, x1: number, height: number, z0: number, frame: string, panel: string) {
  const width = x1 - x0, n = Math.max(1, Math.round(width / 0.6)), w = width / n;
  thin(k.box(parent, width, 0.09, 0.016, frame, (x0 + x1) / 2, 0, z0 - 0.008));
  thin(k.box(parent, width, 0.035, 0.016, frame, (x0 + x1) / 2, height - 0.035, z0 - 0.008));
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5);
    thin(k.box(parent, w - 0.12, height - 0.24, 0.012, panel, cx, 0.15, z0 - 0.006));
    if (i) thin(k.box(parent, 0.04, height - 0.12, 0.016, frame, x0 + w * i, 0.09, z0 - 0.008));
  }
}

/** Where something can be left on a seat: the backrest [how far back, how far above the seat] and the table in front [at what distance, at what height]. */
export type SeatWithPlace = { l: Place; backrest?: [number, number]; table?: [number, number] };

/**
 * Empty seats with a small detail: a book on the seat, a coat on the backrest (or folded, if it has none) or a
 * cup on the table in front. Which ones and what comes from the room name and the seat number: it does not change between loads.
 * Hidden while the seat has an owner (`Room.taken`, filled by the routines). Each detail is merged into one
 * mesh per material, without shadows.
 */
export function detailsInSeats(k: Kit, room: string, seats: SeatWithPlace[], part = 0.45) {
  let seed = 2166136261;
  for (const c of room) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const LIDS = ['#8f3340', '#46608a', '#3f6b55', '#c9932f'], COATS = ['#5a3a2a', '#46608a', '#7a5a3a', '#3f6b55', '#8f3340'], CUPS = ['#f0e6cc', '#c4584f', '#46608a', '#e8c070'];
  seats.forEach(({ l, backrest, table }, i) => {
    const r = random((seed ^ (i + 1) * 0x9e3779b1) >>> 0);
    r(); r();
    if (r() > part) return;
    const types = ['book', 'coat', ...(table ? ['cup', 'cup'] : [])];
    const type = types[Math.floor(r() * types.length)], color = (c: string[]) => c[Math.floor(r() * c.length)];
    const g = k.live(new THREE.Group()); g.name = `detail-${type}`; g.position.copy(l.pos); g.rotation.y = Math.atan2(l.look.x, l.look.y); k.group.add(g);
    if (type === 'book') {
      const rotation = (r() - 0.5) * 1.2, c = color(LIDS);
      thin(k.box(g, 0.17, 0.035, 0.24, c, 0.05, 0.004, 0, rotation));
      thin(k.box(g, 0.15, 0.024, 0.225, '#efe4c6', 0.058, 0.009, 0, rotation));
    } else if (type === 'coat') {
      const c = color(COATS);
      if (backrest) {
        // Hanging from the backrest: over the top and falling toward the seat, with a sleeve.
        const [behind, height] = backrest;
        thin(k.box(g, 0.44, 0.05, 0.17, c, 0, height - 0.01, -behind));
        thin(k.box(g, 0.42, 0.2, 0.03, c, 0, height - 0.2, -behind + 0.085));
        thin(k.box(g, 0.08, 0.24, 0.035, c, 0.19, height - 0.25, -behind + 0.1)).rotation.z = 0.12;
      } else {
        // Folded on the seat, with a sleeve hanging from the edge.
        thin(k.box(g, 0.3, 0.06, 0.24, c, 0, 0.004, 0, 0.3));
        thin(k.box(g, 0.07, 0.2, 0.06, c, 0.18, -0.16, 0.12, 0.3));
      }
    } else {
      const [d, y] = table!, c = color(CUPS), x = 0.2, yy = y - l.pos.y;
      thin(k.cyl(g, 0.07, 0.07, 0.008, '#f0e6cc', x, yy, d, 10));
      thin(k.cyl(g, 0.045, 0.04, 0.09, c, x, yy + 0.008, d, 10));
      thin(k.cyl(g, 0.04, 0.04, 0.004, '#4a2a1a', x, yy + 0.092, d, 10));
      thin(k.box(g, 0.018, 0.05, 0.016, c, x + 0.055, yy + 0.028, d));
    }
    k.fuse(g);
    k.each(() => { g.visible = !k.taken.has(l); });
  });
}
