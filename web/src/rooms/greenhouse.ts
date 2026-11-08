// Greenhouse: a glass and iron house on a brick base, with a fish fountain in the center. North:
// stepped pot stands and a monstera; in the northeast corner, a hanging chair that swings. East: a potting table with a grow light, a sink and a banana plant. South: a glass
// door, a clock, a lantern, a shelf, a lemon tree, a small tea table and a bocce court. West: orchids, a flower
// bed (there one shows a plant to another), a fan, a fern on a pedestal and a cactus corner. Each wall is built in its local frame (inner face at
// z = -5, the room toward +z), so tall things go down with their wall in all four rotations. The glass shows the sky of
// the hour; now and then it rains on the glass, the misters spray, there is pollen by day and fireflies at night.
import * as THREE from 'three';
import {
  Kit, Lights, random, puddle, chairCircle, exterior, thin, halo, rock, particles, clock, texture, steam, window,
  type Place, type Room,
} from './common';
import { ROTATIONS, ball, detailsInSeats, leaf, pot, frameOf, segment, type Side, display } from './pieces';

const IRON = '#3f6a5c', DARK_IRON = '#2c4d43', WOOD = '#9a6a42', DARK_WOOD = '#6a4630', LIGHT_WOOD = '#c08a58';
const TERRACOTTA = '#c0683f', SOIL = '#4a3226', STONE = '#b4b09c', DARK_STONE = '#848676', BRASS = '#d0a048', CABLE = '#2a2a2a';
const METAL = '#c8ccc8', DARK_METAL = '#8a9090', JACKET = '#c0a070', FIBER = '#8a6a40', ARENA = '#e0c890';
const GREEN = '#38b764', DARK_GREEN = '#24804a', LIGHT_GREEN = '#a7f070', LEAF = '#5fae5a', SAGE = '#8cc4a0', TEAL = '#257179', STEM = '#5a7a40', CACTUS = '#4a9a68';
const CREAM = '#f4ead2', RED = '#d0465a', PINK = '#f08ab0', LILAC = '#b48ae0', YELLOW = '#ffcd75', ORANGE = '#ef7d57', BLUE = '#3b5dc9', WHITE = '#f4f4f4';
const POTS = [TERRACOTTA, TERRACOTTA, BLUE, CREAM, TEAL, TERRACOTTA];
const FLOWERS = [RED, PINK, YELLOW, LILAC, ORANGE];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SPAN = 9.5, POSTS = 8;
const post = (i: number) => -SPAN / 2 + (SPAN * i) / POSTS;

/** Base brick: a tile 1 m wide by the height of the base, with moss on the bottom course. */
function paintBrick(g: CanvasRenderingContext2D) {
  const rr = random(5);
  g.fillStyle = '#d6c6a8'; g.fillRect(0, 0, 32, 32);
  for (let f = 0; f < 8; f++) for (let x = f % 2 ? -4 : 0; x < 32; x += 8) {
    g.fillStyle = ['#a8523c', '#94462f', '#b8644a', '#86402e', '#a05a40'][Math.floor(rr() * 5)];
    g.fillRect(x + 1, f * 4 + 1, 7, 3);
    if (rr() < 0.3) { g.fillStyle = 'rgba(255,230,200,0.18)'; g.fillRect(x + 1, f * 4 + 1, 7, 1); }
  }
  for (let i = 0; i < 26; i++) { g.fillStyle = rr() < 0.5 ? '#5a8a40' : '#7aa850'; g.fillRect(Math.floor(rr() * 32), 26 + Math.floor(rr() * 6), 1 + Math.floor(rr() * 2), 1); }
}

export function greenhouse(): Room {
  const k = new Kit(), r = random(2207);
  type P = THREE.Object3D;

  // ---------------------------------------------------------------- pieces

  // Plants: each one is built on the soil of its pot.
  const fern = (p: P, x: number, y: number, z: number, s = 1, color = GREEN) => {
    for (let i = 0; i < 10; i++) {
      const g = i * 0.63 + r() * 0.3, c = i % 3 ? color : DARK_GREEN;
      const a = leaf(k, p, x, y, z, 0.26 * s, 0.12 * s, c, 0.75 + (i % 2) * 0.3, g);
      leaf(k, p, a.x, a.y, a.z, 0.24 * s, 0.1 * s, c, -0.35 - r() * 0.3, g);
    }
  };
  const succulent = (p: P, x: number, y: number, z: number, s = 1) => {
    for (let i = 0; i < 8; i++) leaf(k, p, x, y, z, 0.12 * s, 0.07 * s, SAGE, 0.25, i * 0.785);
    for (let i = 0; i < 4; i++) leaf(k, p, x, y, z, 0.09 * s, 0.06 * s, LIGHT_GREEN, 0.8, i * 1.57 + 0.4);
  };
  const cactus = (p: P, x: number, y: number, z: number, s = 1) => {
    const c = CACTUS;
    k.cyl(p, 0.07 * s, 0.08 * s, 0.36 * s, c, x, y, z, 8);
    ball(k, p, x, y + 0.29 * s, z, 0.07 * s, c);
    segment(k, p, V(x, y + 0.18 * s, z), V(x + 0.13 * s, y + 0.18 * s, z), 0.06 * s, c);
    k.cyl(p, 0.035 * s, 0.04 * s, 0.16 * s, c, x + 0.13 * s, y + 0.16 * s, z, 6);
    thin(k.box(p, 0.06 * s, 0.05 * s, 0.06 * s, PINK, x, y + 0.43 * s, z));
  };
  const flowers = (p: P, x: number, y: number, z: number, s = 1, color = RED) => {
    for (let i = 0; i < 7; i++) leaf(k, p, x, y, z, 0.14 * s, 0.11 * s, LEAF, 0.35 + (i % 2) * 0.3, i * 0.9);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r(), d = (0.03 + r() * 0.07) * s;
      thin(k.box(p, 0.06 * s, 0.055 * s, 0.06 * s, i % 4 === 3 ? WHITE : color, x + Math.sin(a) * d, y + (0.1 + r() * 0.08) * s, z + Math.cos(a) * d, a));
    }
  };
  const tongue = (p: P, x: number, y: number, z: number, s = 1) => {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, h = (0.32 + (i % 3) * 0.1) * s;
      const b = thin(k.box(p, 0.07 * s, h, 0.015, i % 2 ? DARK_GREEN : LEAF, x + Math.sin(a) * 0.04 * s, y, z + Math.cos(a) * 0.04 * s, a));
      b.rotation.x = Math.cos(a) * 0.15; b.rotation.z = Math.sin(a) * 0.15;
    }
  };
  const orchid = (p: P, x: number, y: number, z: number, s = 1, color = WHITE) => {
    for (const g of [0.3, 3.4]) leaf(k, p, x, y, z, 0.17 * s, 0.09 * s, DARK_GREEN, 0.15, g);
    const b = V(x + 0.02, y + 0.3 * s, z), c = V(x + 0.15 * s, y + 0.36 * s, z + 0.02);
    segment(k, p, V(x, y, z), b, 0.014, STEM); segment(k, p, b, c, 0.014, STEM);
    for (let i = 0; i < 4; i++) thin(k.box(p, 0.065 * s, 0.055 * s, 0.03, i ? color : PINK, b.x + (c.x - b.x) * (i / 3), b.y + (c.y - b.y) * (i / 3) - 0.035, b.z + 0.015));
  };
  const assorted = (p: P, x: number, y: number, z: number, i: number, s = 1) => {
    const top = pot(k, p, x, y, z, (0.09 + r() * 0.04) * s, (0.12 + r() * 0.07) * s, POTS[Math.floor(r() * POTS.length)]);
    const type = i % 7;
    if (type === 0) fern(p, x, top, z, 0.85 * s);
    else if (type === 1) succulent(p, x, top, z, s);
    else if (type === 2 || type === 6) flowers(p, x, top, z, 0.9 * s, FLOWERS[Math.floor(r() * FLOWERS.length)]);
    else if (type === 3) cactus(p, x, top, z, 0.85 * s);
    else if (type === 4) orchid(p, x, top, z, s, r() < 0.5 ? WHITE : LILAC);
    else tongue(p, x, top, z, 0.85 * s);
  };
  const seedlings = (p: P, x: number, y: number, z: number, width = 0.5, rear = 0.32) => {
    k.box(p, width, 0.05, rear, CABLE, x, y, z);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const px = x - width / 2 + (i + 0.5) * width / 5, pz = z - rear / 2 + (j + 0.5) * rear / 3;
      thin(k.box(p, 0.02, 0.05, 0.02, STEM, px, y + 0.05, pz));
      thin(k.box(p, 0.07, 0.014, 0.035, LIGHT_GREEN, px, y + 0.1, pz, (i + j) * 0.7));
    }
  };
  /** Hanging pot with chains and trailing strands. The group pivots on the hook. */
  const pendant = (p: P, x: number, ytop: number, z: number, length: number, color = LEAF) => {
    const g = new THREE.Group(); g.position.set(x, ytop, z); p.add(g);
    thin(k.box(g, 0.015, length, 0.015, CABLE, 0, -length, 0));
    for (const a of [0, 2.1, 4.2]) thin(segment(k, g, V(0, -length, 0), V(Math.sin(a) * 0.18, -length - 0.18, Math.cos(a) * 0.18), 0.012, CABLE));
    k.cyl(g, 0.2, 0.13, 0.16, FIBER, 0, -length - 0.34, 0, 10);
    thin(k.cyl(g, 0.19, 0.19, 0.02, SOIL, 0, -length - 0.2, 0, 10));
    fern(g, 0, -length - 0.18, 0, 0.7, color);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r() * 0.4;
      let px = Math.sin(a) * 0.19, pz = Math.cos(a) * 0.19, py = -length - 0.22;
      for (let j = 0; j < 4 + (i % 3); j++) {
        leaf(k, g, px, py, pz, 0.11, 0.08, j % 2 ? color : LIGHT_GREEN, -1.2, a + j);
        px += Math.sin(a) * 0.015; pz += Math.cos(a) * 0.015; py -= 0.09;
      }
    }
    return g;
  };
  const banana = (p: P, x: number, z: number) => {
    const top = pot(k, p, x, 0, z, 0.3, 0.45, TERRACOTTA);
    k.cyl(p, 0.08, 0.1, 0.75, STEM, x, top, z, 8);
    const wineglass = new THREE.Group(); wineglass.position.set(x, top + 0.7, z); p.add(wineglass);
    for (let i = 0; i < 6; i++) {
      const g = i * 1.1, inc = 0.5 + (i % 3) * 0.3;
      const base = leaf(k, wineglass, 0, 0, 0, 0.25, 0.05, STEM, inc + 0.4, g);
      leaf(k, wineglass, base.x, base.y, base.z, 0.9 - (i % 2) * 0.2, 0.34, i % 2 ? GREEN : LEAF, inc - 0.25, g, true);
    }
    return wineglass;
  };
  const lemon = (p: P, x: number, z: number) => {
    k.box(p, 0.62, 0.5, 0.62, WOOD, x, 0, z);
    for (const y of [0.16, 0.33]) thin(k.box(p, 0.64, 0.025, 0.64, DARK_WOOD, x, y, z));
    thin(k.box(p, 0.56, 0.02, 0.56, SOIL, x, 0.5, z));
    k.cyl(p, 0.04, 0.06, 0.75, DARK_WOOD, x, 0.5, z, 6);
    const wineglass = new THREE.Group(); wineglass.position.set(x, 1.2, z); p.add(wineglass);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.15, cx = Math.sin(a) * 0.24, cz = Math.cos(a) * 0.24, cy = (i % 2) * 0.18;
      ball(k, wineglass, cx, cy, cz, 0.24, i % 3 ? DARK_GREEN : LEAF, 0.85);
      for (let j = 0; j < 2; j++) {
        const b = j * 2.4 + a, e = 0.5 + j * 0.6;
        thin(ball(k, wineglass, cx + Math.sin(b) * 0.22, cy + 0.1 + Math.sin(e) * 0.12, cz + Math.cos(b) * 0.22, 0.045, YELLOW));
      }
    }
    ball(k, wineglass, 0, 0.3, 0, 0.26, DARK_GREEN, 0.9);
    return wineglass;
  };
  const wateringCan = (p: P, x: number, y: number, z: number, rotation: number, color = IRON) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotation; p.add(g);
    k.cyl(g, 0.1, 0.11, 0.2, color, 0, 0, 0, 10);
    segment(k, g, V(0.08, 0.05, 0), V(0.3, 0.24, 0), 0.03, color);
    thin(k.cyl(g, 0.035, 0.025, 0.04, BRASS, 0.31, 0.22, 0, 8)).rotation.z = -0.9;
    segment(k, g, V(-0.1, 0.18, 0), V(-0.02, 0.29, 0), 0.025, color);
    segment(k, g, V(-0.02, 0.29, 0), V(0.06, 0.2, 0), 0.025, color);
    return g;
  };
  const lantern = (p: P, x: number, y: number, z: number, lanternGlass: THREE.Material) => {
    k.box(p, 0.16, 0.03, 0.16, DARK_IRON, x, y, z);
    thin(k.box(p, 0.12, 0.18, 0.12, lanternGlass, x, y + 0.03, z));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) thin(k.box(p, 0.02, 0.18, 0.02, DARK_IRON, x + dx * 0.065, y + 0.03, z + dz * 0.065));
    thin(k.cyl(p, 0.02, 0.11, 0.07, DARK_IRON, x, y + 0.21, z, 4));
    thin(k.box(p, 0.012, 0.08, 0.06, DARK_IRON, x, y + 0.28, z));
  };

  // ---------------------------------------------------------------- floor and walls

  // Basket-weave brick pavers, with moss toward the edges, a stone ring around the fountain,
  // damp patches, fallen leaves and a drain grate.
  k.floor(texture(128, 128, g => {
    const rr = random(77);
    const tones = ['#a8583c', '#b8684a', '#985038', '#ae6448', '#8e4c36', '#c07454'];
    g.fillStyle = '#6e5644'; g.fillRect(0, 0, 128, 128);
    for (let cy = 0; cy < 16; cy++) for (let cx = 0; cx < 16; cx++) {
      const x = cx * 8, y = cy * 8, horizontal = (cx + cy) % 2 === 0;
      for (let i = 0; i < 2; i++) {
        g.fillStyle = tones[Math.floor(rr() * tones.length)];
        if (horizontal) g.fillRect(x, y + i * 4, 7, 3); else g.fillRect(x + i * 4, y, 3, 7);
        g.fillStyle = 'rgba(255,225,190,0.14)';
        if (horizontal) g.fillRect(x, y + i * 4, 7, 1); else g.fillRect(x + i * 4, y, 1, 7);
      }
    }
    for (let i = 0; i < 1400; i++) {
      const x = Math.floor(rr() * 128), y = Math.floor(rr() * 128);
      const edge = Math.max(Math.abs(x - 64), Math.abs(y - 64)) / 64;
      if (rr() < edge ** 3 * 1.3) { g.fillStyle = rr() < 0.5 ? '#56803e' : '#78a24c'; g.fillRect(x, y, 1 + (rr() < 0.3 ? 1 : 0), 1); }
    }
    // Ring of gray flagstones around the fountain.
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * Math.PI * 2 + 0.03, a1 = ((i + 1) / 14) * Math.PI * 2 - 0.03;
      g.fillStyle = ['#a8a494', '#9a9888', '#b4b0a0'][i % 3];
      g.beginPath(); g.arc(64, 64, 25, a0, a1); g.arc(64, 64, 17, a1, a0, true); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(60,40,30,0.22)';
    for (const [x, y, rx, ry] of [[20, 14, 9, 4], [110, 40, 5, 8], [96, 112, 10, 4], [12, 90, 4, 9], [64, 8, 12, 3]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#c8a040', '#8ab850', '#d07a40'][i % 3]; g.fillRect(Math.floor(rr() * 128), Math.floor(rr() * 128), 2, 1); }
    g.fillStyle = '#2a2a2a'; g.fillRect(104, 18, 8, 8);
    g.fillStyle = '#6a6a6a'; for (let i = 0; i < 4; i++) g.fillRect(105 + i * 2, 19, 1, 6);
  }), '#5a3a2c', 14);
  const m = k.outerWalls('#8c4b3b', '#6e705e');
  const sides = { n: frameOf(m.n, ROTATIONS.n), e: frameOf(m.e, ROTATIONS.e), s: frameOf(m.s, ROTATIONS.s), o: frameOf(m.o, ROTATIONS.o) };
  const ground = { n: frameOf(k.group, ROTATIONS.n), e: frameOf(k.group, ROTATIONS.e), s: frameOf(k.group, ROTATIONS.s), o: frameOf(k.group, ROTATIONS.o) };
  // Closer groups: with the fountain in the middle (no table), wider aisles keep the bocce court and the plants reachable.
  const seats = chairCircle(k, IRON, '#e9a86a', 1.35);

  // Eave and door glass: it takes the color of the sky of the hour.
  const glass = new THREE.MeshLambertMaterial({ color: '#b1d6cf', emissive: '#b1d6cf', emissiveIntensity: 0.3 });
  const bricks = new Map<number, THREE.Material>();
  const brick = (width: number) => {
    let mt = bricks.get(width);
    if (!mt) bricks.set(width, mt = new THREE.MeshLambertMaterial({ map: texture(32, 32, paintBrick, [width, 1]) }));
    return mt;
  };
  const spotlights = k.mat('#ffe0a0', 1.5);
  const weather = { rain: 0, fog: 0 };
  const garlandHalos: [THREE.Object3D, number, number, number][] = [];

  /** What the four walls share: base, glass with a view, eave, misters, climbing vines and garlands. */
  function frame(g: THREE.Group, side: Side) {
    const segments = side === 's' ? [[-5, -0.82], [0.82, 5]] : [[-5, 5]];
    for (const [a, b] of segments) k.box(g, b - a, 0.94, 0.12, brick(Math.round(b - a)), (a + b) / 2, 0, -4.93);
    window(k, g, { x: 0, z: -4.99, rotation: 0, base: 1.0, width: SPAN, height: 1.85, frame: IRON, landscape: 'garden', beam: side === 'n' || side === 'o' ? 0.75 : 0, leaves: [POSTS, 2] });
    k.box(g, 10.44, 0.1, 0.3, DARK_IRON, 0, 2.92, -5.04);
    // A sloped glass eave with its rafters: it suggests the roof without covering the room. The ends are cut
    // at 45°, so the four eaves meet at the corners on a hip instead of crossing.
    const plane = new THREE.BoxGeometry(1, 0.04, 1.0), pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, Math.sign(pos.getX(i)) * (5.01 - (pos.getZ(i) + 0.5) * 0.915));
    plane.computeVertexNormals();
    const eave = new THREE.Mesh(plane, glass);
    eave.position.set(0, 3.2, -4.55); eave.rotation.x = -0.42; eave.receiveShadow = true; g.add(eave);
    for (let i = 1; i < POSTS; i++) { const c = thin(k.box(g, 0.05, 0.07, 1.06, IRON, post(i), 0, -4.55)); c.position.y = 3.16; c.rotation.x = -0.42; }
    thin(k.box(g, 8.2, 0.07, 0.07, IRON, 0, 3.33, -4.08));
    thin(segment(k, g, V(5.02, 2.95, -5.02), V(4.08, 3.37, -4.08), 0.07, IRON));
    // Mister pipe.
    const pipe = thin(k.cyl(g, 0.025, 0.025, 9.4, METAL, 0, 0, -4.72, 6));
    pipe.rotation.z = Math.PI / 2; pipe.position.y = 2.88;
    for (let i = 0; i < 8; i++) thin(k.box(g, 0.035, 0.06, 0.035, DARK_METAL, -3.5 + i, 2.8, -4.72));
    // Vines that climb two posts and continue along the lintel.
    const climb = side === 'n' || side === 's' ? [2, 6] : [1, 5];
    for (const i of climb) {
      const x = post(i);
      for (let y = 1.05, j = 0; y < 2.8; y += 0.1, j++) leaf(k, g, x, y, -4.9, 0.13, 0.09, j % 3 ? GREEN : LEAF, 0.4, j % 2 ? 1.25 : -1.25);
      for (let xx = x, j = 0; xx < x + 1.5; xx += 0.11, j++) leaf(k, g, xx, 2.82, -4.88, 0.13 - j * 0.004, 0.09, j % 2 ? DARK_GREEN : GREEN, -0.9 - (j % 3) * 0.2, j % 2 ? 0.6 : -0.6);
    }
    // Drops running down the glass and spray from the misters.
    particles(k, g, 34, {
      color: '#e4f6ff', size: 0.032, life: 2.4, shine: true,
      density: () => weather.rain,
      pos: (q, u, _t, out) => out.set((q[0] - 0.5) * 9.2 + Math.sin(u * 9 + q[1] * 6) * 0.02, 2.8 - Math.pow(u, 1.6) * 1.75, -4.93),
    });
    particles(k, g, 30, {
      color: '#eef8ff', size: 0.05, life: 2.8, shine: true,
      density: () => weather.fog,
      pos: (q, u, _t, out) => out.set(-3.5 + Math.floor(q[0] * 8) + (q[1] - 0.5) * u * 0.9, 2.78 - u * 0.75 - q[2] * 0.2, -4.72 + u * (0.35 + q[2] * 0.45)),
    });
    // Two strings of bulbs from the eave to the center, with their sag.
    for (const x0 of [-2.6, 2.6]) {
      const a = V(x0, 3.3, -4.08), b = V(0, 3.14, 0);
      const point = (t: number) => a.clone().lerp(b, t).add(V(0, -0.42 * Math.sin(Math.PI * t), 0));
      for (let i = 0; i < 10; i++) thin(segment(k, g, point(i / 10), point((i + 1) / 10), 0.012, CABLE));
      for (let i = 1; i <= 5; i++) {
        const q = point(i / 6.2);
        thin(k.cyl(g, 0.012, 0.012, 0.05, CABLE, q.x, q.y - 0.05, q.z, 4));
        ball(k, g, q.x, q.y - 0.12, q.z, 0.042, spotlights, 1.2).castShadow = false;
        if (i % 2) garlandHalos.push([g, q.x, q.y - 0.08, q.z]); // halo on alternate bulbs: each one is a draw call
      }
    }
  }
  for (const side of Object.keys(sides) as Side[]) frame(sides[side], side);
  const wineglasses: THREE.Object3D[] = [], baskets: THREE.Object3D[] = [];

  // ---------------------------------------------------------------- north: stands, monstera and palm

  {
    const g = sides.n;
    ([[0.5, -3.88], [0.78, -4.22], [1.06, -4.56]] as const).forEach(([y, z], f) => {
      k.box(g, 4.1, 0.05, 0.33, WOOD, -1.2, y - 0.05, z);
      thin(k.box(g, 4.1, 0.04, 0.03, IRON, -1.2, y - 0.09, z + 0.16));
      for (const x of [-3.2, -1.2, 0.8]) thin(k.box(g, 0.05, y - 0.05, 0.05, IRON, x, 0, z + 0.12));
      let i = f * 3;
      for (let x = -3.0; x < 0.7; x += 0.36 + r() * 0.08) assorted(g, x, y, z + (r() - 0.5) * 0.06, i++);
    });
    for (let i = 0; i < 3; i++) k.cyl(g, 0.12 - i * 0.005, 0.09, 0.14, TERRACOTTA, -2.6, 0.1 * i, -4.35, 10);
    k.box(g, 0.5, 0.36, 0.3, JACKET, -0.6, 0, -4.4, 0.2);
    thin(k.box(g, 0.3, 0.16, 0.31, CREAM, -0.6, 0.1, -4.4, 0.2));
    // Large monstera in a cream pot.
    const top = pot(k, g, 2.1, 0, -4.3, 0.26, 0.42, CREAM);
    for (let i = 0; i < 7; i++) {
      const gi = i * 0.9 + 0.3, inc = 0.9 - (i % 3) * 0.25;
      const stem = leaf(k, g, 2.1, top, -4.3, 0.42 + (i % 2) * 0.15, 0.04, STEM, inc + 0.3, gi);
      leaf(k, g, stem.x, stem.y, stem.z, 0.42, 0.38, i % 2 ? DARK_GREEN : GREEN, inc - 0.5, gi, true);
    }
    for (const x of [1.05, 1.35, 3.05]) { const t = pot(k, g, x, 1.0, -4.88, 0.06, 0.08, x > 3 ? BLUE : TERRACOTTA); (x > 1.2 ? cactus : succulent)(g, x, t, -4.88, 0.55); }
    k.point(g, -1.2, -3.9, 'water'); // the stepped pot stands
    baskets.push(pendant(g, -2.2, 3.26, -4.35, 0.75)); pendant(g, 1.4, 3.26, -4.35, 0.6, GREEN);
  }

  // ---------------------------------------------------------------- east: potting table, sink and banana plant

  const lilac = k.mat('#ff9ae8', 1.6), tableFlame = k.mat('#ffc870', 1.6);
  {
    const g = sides.e;
    for (let i = 0; i < 4; i++) k.box(g, 3.0, 0.06, 0.17, i % 2 ? WOOD : LIGHT_WOOD, -1.5, 0.8, -4.73 + i * 0.185);
    for (const x of [-2.92, -0.08]) for (const z of [-4.75, -4.17]) k.box(g, 0.07, 0.8, 0.07, DARK_WOOD, x, 0, z);
    k.box(g, 2.9, 0.04, 0.6, DARK_WOOD, -1.5, 0.2, -4.46);
    k.box(g, 3.0, 0.25, 0.04, WOOD, -1.5, 0.86, -4.8);
    // Seedling trays under the grow light, soil with a trowel, stacked pots, gloves, seed packets and a cup.
    seedlings(g, -2.35, 0.86, -4.45); seedlings(g, -1.75, 0.86, -4.45);
    ball(k, g, -0.75, 0.86, -4.42, 0.22, SOIL, 0.4);
    segment(k, g, V(-0.7, 0.92, -4.4), V(-0.5, 1.1, -4.3), 0.03, METAL);
    segment(k, g, V(-0.5, 1.1, -4.3), V(-0.42, 1.18, -4.26), 0.035, DARK_WOOD);
    for (let i = 0; i < 4; i++) k.cyl(g, 0.1, 0.075, 0.12, TERRACOTTA, -0.3, 0.86 + i * 0.05, -4.6, 10);
    for (const [x, ry] of [[-1.15, 0.3], [-1.05, -0.2]] as const) thin(k.box(g, 0.1, 0.025, 0.17, YELLOW, x, 0.86, -4.25, ry));
    for (const [i, c] of [RED, BLUE, ORANGE].entries()) thin(k.box(g, 0.1, 0.012, 0.14, c, -1.35 + i * 0.07, 0.86 + i * 0.012, -4.6, 0.3 * i - 0.3));
    thin(k.cyl(g, 0.045, 0.04, 0.09, WHITE, -0.95, 0.86, -4.6, 8));
    steam(k, g, -0.95, 0.97, -4.6, 4);
    lantern(g, -2.85, 0.86, -4.6, tableFlame);
    wateringCan(g, -1.0, 0.22, -4.5, 0.4);
    k.box(g, 0.55, 0.42, 0.32, JACKET, -2.3, 0.24, -4.5, -0.1);
    thin(k.box(g, 0.3, 0.2, 0.33, GREEN, -2.3, 0.32, -4.5, -0.1));
    // Grow light bar hung from the eave.
    k.box(g, 1.3, 0.05, 0.14, METAL, -2.05, 1.6, -4.45);
    thin(k.box(g, 1.2, 0.012, 0.09, lilac, -2.05, 1.59, -4.45));
    for (const x of [-2.6, -1.5]) thin(k.box(g, 0.01, 1.58, 0.01, CABLE, x, 1.65, -4.45));
    // Stone sink with a dripping tap and a hose on its reel.
    for (const x of [1.2, 2.0]) k.box(g, 0.2, 0.55, 0.45, brick(1), x, 0, -4.62);
    k.box(g, 1.1, 0.3, 0.52, STONE, 1.6, 0.55, -4.62);
    thin(k.box(g, 0.95, 0.012, 0.4, k.polish('#5aa8b0', 90, '#ffffff'), 1.6, 0.85, -4.62));
    segment(k, g, V(1.6, 0.9, -4.88), V(1.6, 1.18, -4.88), 0.04, BRASS);
    segment(k, g, V(1.6, 1.16, -4.88), V(1.6, 1.16, -4.62), 0.035, BRASS);
    thin(k.cyl(g, 0.02, 0.02, 0.06, BRASS, 1.6, 1.1, -4.62, 6));
    thin(k.box(g, 0.1, 0.02, 0.02, RED, 1.6, 1.22, -4.86));
    particles(k, g, 3, {
      color: '#dff6ff', size: 0.03, life: 1.3, shine: true,
      pos: (_q, u, _t, out) => out.set(1.6, 1.08 - u * u * 0.22, -4.62),
    });
    const roll = k.cyl(g, 0.24, 0.24, 0.08, DARK_GREEN, 2.75, 0, -4.82, 14); roll.rotation.x = Math.PI / 2; roll.position.y = 0.62;
    const axis = thin(k.cyl(g, 0.06, 0.06, 0.1, DARK_IRON, 2.75, 0, -4.8, 8));
    axis.rotation.x = Math.PI / 2; axis.position.y = 0.62;
    for (const x of [-0.6, 2.95]) { const t = pot(k, g, x, 1.0, -4.88, 0.06, 0.08, x > 0 ? CREAM : TERRACOTTA); succulent(g, x, t, -4.88, 0.55); }
    wineglasses.push(banana(g, 4.0, -4.0));
    k.point(g, -1.5, -4.46, 'hands'); // the potting table
    baskets.push(pendant(g, 2.6, 3.26, -4.35, 0.85)); pendant(g, -0.3, 3.26, -4.35, 0.7, GREEN);
  }

  // ---------------------------------------------------------------- south: door, shelf, tools and lemon tree

  const lanternFlame = k.mat('#ffd080', 1.6);
  {
    const g = sides.s;
    for (const x of [-0.78, 0.78]) k.box(g, 0.08, 2.35, 0.12, DARK_IRON, x, 0, -4.9);
    k.box(g, 1.64, 0.1, 0.12, DARK_IRON, 0, 2.3, -4.9);
    for (const side of [-1, 1]) {
      const x = side * 0.37;
      k.box(g, 0.7, 0.5, 0.05, IRON, x, 0.02, -4.88);
      thin(k.box(g, 0.62, 1.66, 0.03, glass, x, 0.56, -4.89));
      for (const y of [0.52, 1.35, 2.22]) thin(k.box(g, 0.7, 0.05, 0.06, IRON, x, y, -4.87));
      thin(k.box(g, 0.04, 1.7, 0.06, IRON, x + side * 0.33, 0.52, -4.87));
      thin(k.box(g, 0.035, 0.16, 0.04, BRASS, side * 0.08, 1.0, -4.83));
    }
    clock(k, g, 0, 2.6, -4.9, 0, 0.17, CREAM, DARK_IRON);
    // Wall lantern by the door.
    thin(k.box(g, 0.04, 0.04, 0.22, DARK_IRON, 1.15, 2.05, -4.85));
    lantern(g, 1.15, 1.72, -4.72, lanternFlame);
    // Iron and wood shelf with pots, bags and an old radio.
    for (const x of [-3.0, -1.8]) for (const z of [-4.86, -4.5]) thin(k.box(g, 0.04, 1.7, 0.04, DARK_IRON, x, 0, z));
    [0.42, 0.95, 1.48].forEach((y, f) => {
      k.box(g, 1.3, 0.04, 0.4, WOOD, -2.4, y, -4.68);
      if (f === 2) return;
      for (let i = 0; i < 3; i++) assorted(g, -2.85 + i * 0.42, y + 0.04, -4.68, f * 3 + i + 1, 0.9);
    });
    k.box(g, 0.36, 0.22, 0.16, TERRACOTTA, -2.75, 1.52, -4.7);
    thin(k.cyl(g, 0.05, 0.05, 0.02, CREAM, -2.68, 1.6, -4.61, 10)).rotation.x = Math.PI / 2;
    thin(k.box(g, 0.012, 0.18, 0.012, METAL, -2.62, 1.74, -4.72));
    for (let i = 0; i < 3; i++) k.box(g, 0.42, 0.05, 0.3, [JACKET, LIGHT_WOOD, JACKET][i], -2.1, 1.52 + i * 0.05, -4.68, i * 0.15);
    k.box(g, 0.5, 0.36, 0.3, JACKET, -2.4, 0, -4.66, -0.1);
    // Tools leaning on the base: a rake, a shovel and a broom.
    for (const [x0, x1, head] of [[2.0, 2.15, 'rake'], [2.35, 2.45, 'paddle'], [2.7, 2.78, 'broom']] as const) {
      segment(k, g, V(x0, 0.25, -4.62), V(x1, 1.55, -4.83), 0.035, LIGHT_WOOD);
      if (head === 'rake') { thin(k.box(g, 0.32, 0.04, 0.04, DARK_METAL, x0, 0.18, -4.6)); for (let i = 0; i < 6; i++) thin(k.box(g, 0.015, 0.1, 0.015, DARK_METAL, x0 - 0.14 + i * 0.056, 0.08, -4.58)); }
      else if (head === 'paddle') thin(k.box(g, 0.18, 0.26, 0.03, DARK_METAL, x0, 0, -4.6));
      else thin(k.box(g, 0.24, 0.26, 0.08, JACKET, x0, 0, -4.6));
    }
    for (const x of [-3.6, 3.0]) { const t = pot(k, g, x, 1.0, -4.88, 0.06, 0.08, TERRACOTTA); flowers(g, x, t, -4.88, 0.5, x < 0 ? PINK : YELLOW); }
    wineglasses.push(lemon(g, 4.0, -4.0));
    k.point(g, 4.0, -4.0, 'smell');
    baskets.push(pendant(g, -1.5, 3.26, -4.35, 0.7, GREEN)); pendant(g, 2.8, 3.26, -4.35, 0.6);
    // Moths around the lantern at night.
    particles(k, g, 6, {
      color: '#fff0c0', size: 0.035, life: 4, shine: true, density: h => h.night,
      pos: (q, _u, t, out) => out.set(1.15 + Math.sin(t * 2.3 + q[0] * 9) * 0.28, 1.85 + Math.sin(t * 3.1 + q[1] * 7) * 0.18, -4.5 + Math.cos(t * 2.7 + q[2] * 8) * 0.22),
    });
  }

  // ---------------------------------------------------------------- west: orchids, flower bed, fan and cacti

  const rotor = k.live(new THREE.Group());
  {
    const g = sides.o;
    // Small orchid ladder.
    k.point(g, -2.45, -4.6, 'smell');
    for (const x of [-3.15, -1.75]) thin(k.box(g, 0.04, 1.4, 0.04, DARK_IRON, x, 0, -4.55));
    [0.45, 0.85, 1.25].forEach((y, f) => {
      k.box(g, 1.45, 0.035, 0.3, IRON, -2.45, y, -4.62);
      thin(k.box(g, 1.45, 0.06, 0.015, IRON, -2.45, y + 0.03, -4.47));
      for (let i = 0; i < 3; i++) {
        const x = -2.95 + i * 0.5, t = pot(k, g, x, y + 0.035, -4.62, 0.08, 0.13, f === 1 ? CREAM : WHITE);
        (f === 2 && i === 1 ? fern : orchid)(g, x, t, -4.62, f === 2 && i === 1 ? 0.7 : 0.9, [WHITE, LILAC, PINK][(i + f) % 3]);
      }
    });
    // Thermometer on a post.
    const xt = post(3);
    thin(k.box(g, 0.09, 0.46, 0.02, WHITE, xt, 1.3, -4.88));
    thin(k.box(g, 0.016, 0.32, 0.025, RED, xt, 1.38, -4.87));
    thin(ball(k, g, xt, 1.31, -4.86, 0.025, RED));
    // Raised bed full of flowers.
    k.box(g, 2.3, 0.5, 0.58, WOOD, 0.2, 0, -4.52);
    // A garden sign staked in the bed: it shows the last attachment.
    for (const dx of [-0.36, 0.36]) thin(k.box(g, 0.04, 0.6, 0.04, DARK_WOOD, -0.45 + dx, 0.5, -4.74));
    k.box(g, 0.92, 0.64, 0.04, WOOD, -0.45, 1.05, -4.74);
    display(k, g, 0.84, 0.56, -0.45, 1.37, -4.716, { glow: false, bg: '#f4ead2', ink: '#2c4d43' });
    for (const y of [0.16, 0.33]) thin(k.box(g, 2.32, 0.025, 0.6, DARK_WOOD, 0.2, y, -4.52));
    thin(k.box(g, 2.2, 0.02, 0.5, SOIL, 0.2, 0.5, -4.52));
    for (let i = 0; i < 9; i++) {
      const x = -0.75 + i * 0.24, z = -4.52 + (i % 2 ? 0.1 : -0.1);
      if (i % 3 === 1) {
        for (const dz of [-0.06, 0.06]) {
          segment(k, g, V(x, 0.5, z + dz), V(x, 0.78, z + dz), 0.014, STEM);
          thin(k.cyl(g, 0.045, 0.03, 0.08, FLOWERS[(i + (dz > 0 ? 1 : 0)) % 5], x, 0.76, z + dz, 6));
          leaf(k, g, x, 0.5, z + dz, 0.2, 0.06, LEAF, 1.1, dz * 10);
        }
      } else flowers(g, x, 0.5, z, 1.05, FLOWERS[i % 5]);
    }
    // Exhaust fan in the glass: it always turns when there is motion.
    const hoop = k.cyl(g, 0.36, 0.36, 0.1, DARK_IRON, 0.2, 0, -4.9, 16); hoop.rotation.x = Math.PI / 2; hoop.position.y = 2.25;
    const mouth = thin(k.cyl(g, 0.31, 0.31, 0.11, CABLE, 0.2, 0, -4.89, 16));
    mouth.rotation.x = Math.PI / 2; mouth.position.y = 2.25;
    rotor.position.set(0.2, 2.25, -4.82); g.add(rotor);
    for (let i = 0; i < 5; i++) { const paddle = thin(k.box(rotor, 0.11, 0.26, 0.012, METAL, 0, 0, 0)); paddle.geometry.translate(0, 0.15, 0); paddle.position.set(0, 0, 0); paddle.rotation.z = (i / 5) * Math.PI * 2; }
    thin(k.cyl(rotor, 0.05, 0.05, 0.03, BRASS, 0, 0, 0, 8)).rotation.x = Math.PI / 2;
    k.fuse(rotor);
    // Large fern on a pedestal.
    k.cyl(g, 0.14, 0.17, 0.7, STONE, 2.4, 0, -4.4, 8);
    k.cyl(g, 0.22, 0.22, 0.05, STONE, 2.4, 0.7, -4.4, 8);
    fern(g, 2.4, pot(k, g, 2.4, 0.75, -4.4, 0.18, 0.22, TERRACOTTA), -4.4, 1.6);
    // Dry corner: a sand bed with cacti, an agave and stones.
    k.box(g, 1.35, 0.28, 1.35, DARK_STONE, 4.05, 0, -4.05);
    thin(k.box(g, 1.25, 0.02, 1.25, ARENA, 4.05, 0.28, -4.05));
        k.cyl(g, 0.11, 0.12, 1.45, CACTUS, 4.15, 0.28, -4.2, 8);
    ball(k, g, 4.15, 1.63, -4.2, 0.11, CACTUS);
    for (const [side, y0, height] of [[-1, 0.8, 0.45], [1, 1.05, 0.35]] as const) {
      segment(k, g, V(4.15, y0, -4.2), V(4.15 + side * 0.24, y0, -4.2), 0.1, CACTUS);
      k.cyl(g, 0.07, 0.08, height, CACTUS, 4.15 + side * 0.24, y0 - 0.04, -4.2, 8);
      ball(k, g, 4.15 + side * 0.24, y0 + height - 0.1, -4.2, 0.07, CACTUS);
    }
    thin(k.box(g, 0.07, 0.06, 0.07, PINK, 4.15, 1.84, -4.2));
    for (const [x, z, rad] of [[3.6, -3.65, 0.13], [4.45, -3.7, 0.1]] as const) { ball(k, g, x, 0.28, z, rad, CACTUS, 0.9); thin(k.box(g, 0.05, 0.04, 0.05, YELLOW, x, 0.28 + rad * 1.8, z)); }
    for (let i = 0; i < 8; i++) leaf(k, g, 3.65, 0.3, -4.5, 0.38, 0.08, SAGE, 0.75, i * 0.785);
    for (const [x, z] of [[3.85, -3.55], [4.5, -4.5], [3.5, -4.15]]) thin(ball(k, g, x, 0.28, z, 0.06, STONE, 0.6));
    baskets.push(pendant(g, 1.6, 3.26, -4.35, 0.65, GREEN)); pendant(g, -1.1, 3.26, -4.35, 0.7);
  }

  // ---------------------------------------------------------------- floor: low things between the chairs and by the walls

  {
    // Northeast: empty pots stacked by the potting table (the corner belongs to the hammock).
    const n = ground.n;
    for (let i = 0; i < 4; i++) k.cyl(n, 0.15, 0.11, 0.18, TERRACOTTA, 4.5, i * 0.07, -3.2, 10);
    // Southeast: a green watering can and a low fern.
    const e = ground.e;
    wateringCan(e, 2.75, 0, -2.85, 2.2);
    fern(e, 3.15, pot(k, e, 3.15, 0, -3.3, 0.14, 0.2, TEAL), -3.3, 0.9);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 5, 18), k.mat(DARK_GREEN));
    hose.rotation.x = Math.PI / 2; hose.position.set(2.2, 0.035, -4.1); hose.castShadow = true; e.add(hose);
    // Southwest: a garden gnome and mushrooms; a doormat and boots by the door.
    const s = ground.s;
    k.cyl(s, 0.09, 0.1, 0.18, BLUE, 2.85, 0, -2.9, 8);
    ball(k, s, 2.85, 0.18, -2.9, 0.07, CREAM);
    thin(ball(k, s, 2.85, 0.2, -2.83, 0.06, WHITE, 0.8));
    k.cyl(s, 0.0, 0.09, 0.2, RED, 2.85, 0.3, -2.9, 8);
    for (const [x, z, c] of [[3.15, -3.15, RED], [3.3, -3.0, CREAM]] as const) { thin(k.cyl(s, 0.015, 0.02, 0.06, CREAM, x, 0, z, 6)); thin(k.cyl(s, 0.06, 0.02, 0.04, c, x, 0.06, z, 8)); }
    k.box(s, 1.2, 0.025, 0.6, FIBER, 0, 0, -4.45);
    thin(k.box(s, 1.0, 0.026, 0.4, JACKET, 0, 0, -4.45));
    for (const dx of [-0.07, 0.07]) { k.box(s, 0.1, 0.3, 0.12, YELLOW, 1.1 + dx, 0, -4.6); thin(k.box(s, 0.1, 0.06, 0.22, YELLOW, 1.1 + dx, 0, -4.55)); }
    // Northwest: a basket of freshly picked lemons.
    const o = ground.o;
    k.cyl(o, 0.26, 0.2, 0.2, FIBER, 2.9, 0, -2.95, 12);
    for (let i = 0; i < 7; i++) thin(ball(k, o, 2.9 + Math.sin(i * 0.9) * 0.13, 0.16 + (i === 6 ? 0.06 : 0), -2.95 + Math.cos(i * 0.9) * 0.13, 0.055, i % 3 ? YELLOW : LIGHT_GREEN));
    segment(k, o, V(2.66, 0.2, -2.95), V(2.9, 0.42, -2.95), 0.025, FIBER);
    segment(k, o, V(2.9, 0.42, -2.95), V(3.14, 0.2, -2.95), 0.025, FIBER);
  }

  // ---------------------------------------------------------------- center: fountain with fish, water lilies and a frog

  k.cyl(k.group, 1.3, 1.36, 0.28, DARK_STONE, 0, 0, 0, 8);
  thin(k.cyl(k.group, 1.16, 1.16, 0.01, '#2a5a52', 0, 0.28, 0, 8));
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    k.box(k.group, 1.04, 0.1, 0.26, STONE, Math.sin(a) * 1.2, 0.28, Math.cos(a) * 1.2, a);
  }
  const water = new THREE.MeshPhongMaterial({ color: '#5ab0b0', emissive: '#1a4a50', shininess: 110, specular: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false });
  const plate = k.effect(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.02, 8), water));
  plate.position.y = 0.3; k.group.add(plate);
  k.cyl(k.group, 0.12, 0.16, 0.5, STONE, 0, 0.3, 0, 8);
  k.cyl(k.group, 0.42, 0.2, 0.14, STONE, 0, 0.8, 0, 10);
  const cupWater = new THREE.MeshPhongMaterial({ color: '#8ad0d0', emissive: '#2a6a70', shininess: 110, specular: '#ffffff' });
  thin(k.cyl(k.group, 0.36, 0.36, 0.015, cupWater, 0, 0.935, 0, 10));
  k.cyl(k.group, 0.04, 0.06, 0.16, STONE, 0, 0.94, 0, 8);
  ball(k, k.group, 0, 1.08, 0, 0.055, STONE);
  particles(k, k.group, 28, {
    color: '#dff6ff', size: 0.035, life: 0.9, shine: true,
    pos: (q, u, _t, out) => { const a = q[0] * Math.PI * 2, rr = 0.42 + u * 0.07; out.set(Math.sin(a) * rr, 0.93 - u * u * 0.62, Math.cos(a) * rr); },
  });
  particles(k, k.group, 10, {
    color: '#eafaff', size: 0.03, life: 1.1, shine: true,
    pos: (q, u, _t, out) => { const a = q[0] * Math.PI * 2, rr = u * 0.3; out.set(Math.sin(a) * rr, 1.17 + Math.sin(u * Math.PI) * 0.16 - u * 0.22, Math.cos(a) * rr); },
  });
  const waves = [0, 1, 2].map(() => {
    const mt = new THREE.MeshBasicMaterial({ color: '#cfeee8', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    const o = k.effect(new THREE.Mesh(new THREE.TorusGeometry(1, 0.014, 4, 32), mt));
    o.rotation.x = Math.PI / 2; o.position.y = 0.316; k.group.add(o);
    return { o: k.live(o), mt };
  });
  // Water lilies, a lotus flower and a frog that puffs out its throat.
  for (const [x, z, rad] of [[0.75, 0.35, 0.16], [-0.55, 0.7, 0.13], [-0.8, -0.3, 0.15], [0.3, -0.85, 0.12]] as const) thin(k.cyl(k.group, rad, rad, 0.012, LEAF, x, 0.305, z, 10));
  for (let i = 0; i < 7; i++) leaf(k, k.group, 0.75, 0.32, 0.35, 0.12, 0.07, i % 2 ? PINK : WHITE, 0.7, i * 0.9);
  thin(ball(k, k.group, 0.75, 0.32, 0.35, 0.03, YELLOW));
  const frog = new THREE.Group(); frog.position.set(-0.8, 0.317, -0.3); frog.rotation.y = 0.9; k.group.add(frog);
  k.box(frog, 0.1, 0.05, 0.12, LEAF, 0, 0, 0);
  for (const dx of [-0.035, 0.035]) { thin(ball(k, frog, dx, 0.04, 0.04, 0.022, LIGHT_GREEN)); thin(k.box(frog, 0.012, 0.012, 0.01, '#1a1c2c', dx, 0.06, 0.06)); }
  for (const dx of [-0.06, 0.06]) thin(k.box(frog, 0.03, 0.02, 0.07, DARK_GREEN, dx, 0, -0.02));
  const throat = k.live(thin(ball(k, frog, 0, 0.0, 0.055, 0.028, LIGHT_GREEN)));
  const koi = [ORANGE, WHITE, '#ffb040'].map((c, i) => {
    const g = k.live(new THREE.Group()); k.group.add(g);
    thin(k.box(g, 0.07, 0.012, 0.18, k.plane(c), 0, 0, 0));
    thin(k.box(g, 0.1, 0.01, 0.05, k.plane(c), 0, 0, -0.11));
    if (i === 1) thin(k.box(g, 0.05, 0.013, 0.06, k.plane(ORANGE), 0, 0, 0.03));
    k.fuse(g);
    return g;
  });
  // Small lantern where the garlands meet over the fountain.
  thin(k.box(k.group, 0.012, 0.7, 0.012, CABLE, 0, 3.1, 0));
  const garlandHoop = thin(k.cyl(k.group, 0.12, 0.12, 0.025, BRASS, 0, 3.1, 0, 10));
  garlandHoop.castShadow = false;

  // ---------------------------------------------------------------- tea and bocce, by the south wall

  // Small iron and wood tea table, for two: a knitted doily, a teapot, two cups, cookies and a small vase. The two
  // toast with the cups (which leave the table meanwhile) and the teapot steams more.
  const TX = -2.55, TZ = 3.85, TY = 0.55;
  const te = k.couple(k.group, 'toast', [TX - 0.66, TZ], [TX + 0.66, TZ], [TX, TZ]);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; segment(k, k.group, V(TX + Math.cos(a) * 0.08, TY, TZ + Math.sin(a) * 0.08), V(TX + Math.cos(a) * 0.24, 0, TZ + Math.sin(a) * 0.24), 0.03, DARK_IRON); }
  thin(k.cyl(k.group, 0.17, 0.17, 0.015, DARK_IRON, TX, 0.2, TZ, 10));
  k.cyl(k.group, 0.32, 0.32, 0.035, k.polish(LIGHT_WOOD, 40), TX, TY, TZ, 16);
  thin(k.cyl(k.group, 0.24, 0.24, 0.004, CREAM, TX, TY + 0.035, TZ, 14));
  ball(k, k.group, TX, TY + 0.04, TZ - 0.05, 0.075, TEAL, 0.85);
  thin(k.cyl(k.group, 0.025, 0.02, 0.03, TEAL, TX, TY + 0.165, TZ - 0.05, 8));
  segment(k, k.group, V(TX + 0.06, TY + 0.08, TZ - 0.05), V(TX + 0.14, TY + 0.14, TZ - 0.05), 0.025, TEAL);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 4, 10), k.mat(TEAL)); handle.position.set(TX - 0.075, TY + 0.11, TZ - 0.05); k.group.add(handle);
  const cups = k.live(new THREE.Group()); k.group.add(cups);
  for (const dx of [-0.17, 0.17]) {
    thin(k.cyl(cups, 0.06, 0.06, 0.008, WHITE, TX + dx, TY + 0.04, TZ + 0.08, 10));
    thin(k.cyl(cups, 0.035, 0.03, 0.05, WHITE, TX + dx, TY + 0.048, TZ + 0.08, 10));
  }
  k.fuse(cups);
  thin(k.cyl(k.group, 0.07, 0.07, 0.008, CREAM, TX + 0.02, TY + 0.04, TZ + 0.2, 10));
  for (let i = 0; i < 4; i++) thin(k.cyl(k.group, 0.022, 0.022, 0.01, LIGHT_WOOD, TX + 0.02 + Math.cos(i * 1.6) * 0.035, TY + 0.05, TZ + 0.2 + Math.sin(i * 1.6) * 0.035, 8));
  thin(k.cyl(k.group, 0.025, 0.03, 0.08, BLUE, TX - 0.18, TY + 0.04, TZ - 0.15, 8));
  thin(ball(k, k.group, TX - 0.18, TY + 0.14, TZ - 0.15, 0.03, PINK));
  steam(k, k.group, TX + 0.15, TY + 0.15, TZ - 0.05, 5);

  // Bocce court along the south wall, for two: a sand floor with a wooden border, the jack and four
  // balls. Both throw from the west end, taking turns; the balls fly, roll and stop near the jack.
  const BX0 = -0.4, BX1 = 2.6, BZ = 3.86, BW = 0.6;
  const bocce = k.couple(k.group, 'bocce', [BX0 - 0.45, BZ - 0.26], [BX0 - 0.45, BZ + 0.26], [BX1 - 0.35, BZ]);
  thin(k.box(k.group, BX1 - BX0, 0.01, BW, new THREE.MeshLambertMaterial({ map: texture(30, 6, g => {
    const rr = random(41);
    for (let i = 0; i < 180; i++) { g.fillStyle = ['#e0c890', '#d4b880', '#e8d4a0', '#c8ac78'][Math.floor(rr() * 4)]; g.fillRect(i % 30, Math.floor(i / 30), 1, 1); }
  }) }), (BX0 + BX1) / 2, 0.003, BZ));
  for (const sz of [-1, 1]) thin(k.box(k.group, BX1 - BX0 + 0.06, 0.03, 0.03, WOOD, (BX0 + BX1) / 2, 0.003, BZ + sz * (BW / 2 + 0.015)));
  thin(k.box(k.group, 0.03, 0.03, BW, WOOD, BX1 + 0.015, 0.003, BZ));
  thin(ball(k, k.group, BX1 - 0.35, 0.013, BZ, 0.022, k.mat('#ff7040', 0.3))); // the jack
  // The four balls in a single mesh (one draw call): two steel and two bronze.
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 8, 6), k.polish('#ffffff', 70, '#ffffff'), 4);
  [METAL, BRASS, METAL, BRASS].forEach((c, i) => balls.setColorAt(i, new THREE.Color(c)));
  balls.receiveShadow = true; balls.frustumCulled = false; k.group.add(balls);
  const pos = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const rest = [[-0.12, 0.1], [0.1, -0.12], [0.16, 0.08], [-0.08, -0.14]];
  k.each(({ t, moving, end }) => {
    const live = moving && !end;
    cups.visible = !(live && te[0].use + te[1].use > 0); // the cups are in their hands
    // Bocce: each ball leaves 1.6 s after the previous one, flies, rolls and stays; after all four, again.
    const playing = live && bocce[0].use + bocce[1].use > 0, v = t % 6.4;
    rest.forEach(([dx, dz], i) => {
      const fx = BX1 - 0.35 + dx, fz = BZ + dz, u = (v - i * 1.6 - 0.8) / 0.9;
      if (!playing) pos.set(fx, 0.05, fz);
      else if (u < 0) pos.set(BX0 - 0.35, -1, BZ); // still in the hand
      else {
        const k2 = Math.min(1, u), x0 = BX0 - 0.3, z0 = BZ + (i % 2 ? 0.26 : -0.26);
        pos.set(THREE.MathUtils.lerp(x0, fx, k2), 0.05 + Math.sin(Math.min(1, k2 * 1.25) * Math.PI) * 0.3 + (k2 < 0.8 ? 0.35 * (1 - k2 / 0.8) : 0), THREE.MathUtils.lerp(z0, fz, k2));
      }
      balls.setMatrixAt(i, matrix.makeTranslation(pos.x, pos.y, pos.z));
    });
    balls.instanceMatrix.needsUpdate = true;
  });

  // ---------------------------------------------------------------- butterflies, snail, pollen and fireflies

  const butterflies = ['#ef7d57', '#73b0f6'].map(c => {
    const g = k.live(new THREE.Group()); k.group.add(g);
    const wings = [-1, 1].map(side => {
      const a = new THREE.Group(); a.position.x = side * 0.012; g.add(a);
      thin(k.box(a, 0.13, 0.012, 0.15, c, side * 0.065, 0, 0.02));
      thin(k.box(a, 0.09, 0.013, 0.08, c, side * 0.05, 0, -0.07));
      k.fuse(a);
      return a;
    });
    thin(k.box(g, 0.025, 0.03, 0.17, CABLE, 0, 0, 0));
    return { g, wings };
  });
  const snail = k.live(new THREE.Group()); sides.n.add(snail);
  thin(k.box(snail, 0.11, 0.025, 0.035, CREAM, 0, 0, 0));
  thin(ball(k, snail, -0.01, 0.015, 0, 0.04, TERRACOTTA));
  for (const dz of [-0.01, 0.01]) thin(k.box(snail, 0.008, 0.04, 0.008, CREAM, 0.05, 0.02, dz));
  k.fuse(snail);
  particles(k, k.group, 24, {
    color: '#ffe9a0', size: 0.03, life: 18, shine: true,
    density: h => h.day,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 7.5 + Math.sin(t * 0.3 + q[2] * 8) * 0.3, 0.5 + q[1] * 1.8 + Math.sin(t * 0.5 + q[0] * 9) * 0.15, (q[2] - 0.5) * 7.5 + u * 0.6),
  });
  particles(k, k.group, 22, {
    color: '#c8ff70', size: 0.05, life: 6, shine: true,
    density: h => h.night,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 8.4 + Math.sin(t * 0.4 + q[2] * 8) * 0.5, 0.35 + q[1] * 1.9 + Math.sin(t * 0.9 + q[0] * 9) * 0.2, (q[2] - 0.5) * 8.4 + Math.cos(t * 0.35 + q[1] * 7) * 0.5 + u * 0.2),
  });
  rock(k, wineglasses, 0.025, 0.45);
  rock(k, baskets, 0.05, 0.55, 'x');

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#f2fadc', '#7f9a72', 2.0], night: ['#c8d2f4', '#7a8c78', 2.9], sun: { dir: [-7, 10, -5], i: 1.9, moon: 0.9 } });
  const garland = light.practice('#ffcf80', 5, -1.3, 2.7, -1.3, { reach: 7.5, day: 0, blink: 'candle', emissive: [spotlights] });
  light.practice('#ffcf80', 5, 1.3, 2.7, 1.3, { reach: 7.5, day: 0, blink: 'candle' });
  const crop = light.practice('#ff70d8', 2.6, 4.45, 1.45, -2.05, { reach: 3.2, day: 0.55, emissive: [lilac] });
  const table = light.practice('#ffc870', 1.6, 4.6, 1.0, -2.85, { day: 0.05, blink: 'candle', emissive: [tableFlame], fake: true });
  const door = light.practice('#ffc070', 2, -1.15, 1.8, 4.7, { day: 0.05, blink: 'candle', emissive: [lanternFlame], fake: true });
  const pond = light.practice('#7ae0d0', 1, 0, 0.3, 0, { day: 0, fake: true });
  for (const [g, x, y, z] of garlandHalos) halo(k, g, x, y, z, 0.26, '#ffd890', 0.6, () => garland.f);
  puddle(k, k.group, 0, 0.02, 0, 7.5, 7.5, '#ffcf80', 0.22, () => garland.f);
  // At night the glass reflects the warm light from inside.
  for (const g of Object.values(sides)) puddle(k, g, 0, 1.95, -4.93, 9.4, 2.2, '#ffd8a0', 0.3, () => garland.f).rotation.set(0, 0, 0);
  puddle(k, k.group, 0, 0.322, 0, 2.3, 2.3, '#7ae0d0', 0.35, () => pond.f);
  puddle(k, sides.e, -2.05, 0.93, -4.45, 1.6, 0.8, '#ff80e0', 0.4, () => crop.f);
  puddle(k, sides.e, -2.05, 0.04, -3.9, 2.0, 1.3, '#ff80e0', 0.2, () => crop.f);
  halo(k, sides.e, -2.05, 1.56, -4.45, 0.45, '#ff9ae8', 0.4, () => crop.f);
  puddle(k, sides.e, -2.85, 0.935, -4.5, 0.9, 0.7, '#ffc870', 0.4, () => table.f);
  halo(k, sides.e, -2.85, 0.98, -4.6, 0.22, '#ffc870', 0.55, () => table.f);
  puddle(k, sides.s, 1.15, 0.04, -4.3, 1.8, 1.5, '#ffc070', 0.3, () => door.f);
  halo(k, sides.s, 1.15, 1.82, -4.72, 0.3, '#ffd080', 0.55, () => door.f);

  // ---------------------------------------------------------------- life

  const sky = new THREE.Color(), tint = new THREE.Color(TEAL);
  k.each(({ t, moving, end, hour }) => {
    const live = moving && !end;
    const out = exterior(hour);
    glass.color.copy(out.horizon).lerp(out.sky, 0.5);
    glass.emissive.copy(glass.color);
    glass.emissiveIntensity = 0.3 + hour.day * 0.15;
    sky.copy(out.sky).lerp(tint, 0.55);
    water.color.copy(sky).offsetHSL(0, 0, 0.1);
    water.emissive.copy(sky).multiplyScalar(0.35 + hour.night * 0.25);
    cupWater.color.copy(water.color);
    // A shower every five minutes (it starts raining) and spray from the misters every 45 s.
    weather.rain = live ? 0.2 + 0.8 * THREE.MathUtils.clamp(Math.sin(t * (Math.PI * 2) / 300 + 1.2) * 2, 0, 1) : 0.4;
    const phase = (t % 45) / 45;
    weather.fog = live && phase < 0.18 ? Math.sin((Math.PI * phase) / 0.18) : 0;
    waves.forEach(({ o, mt }, i) => {
      const f = live ? (t * 0.35 + i / 3) % 1 : 0.3 + i * 0.2;
      o.scale.setScalar(0.48 + f * 0.62);
      mt.opacity = 0.45 * (1 - f) * (end ? 0.4 : 1);
    });
    koi.forEach((g, i) => {
      const direction = i % 2 ? -1 : 1, a = (live ? t * (0.22 + i * 0.07) : 0) * direction + i * 2.1, rad = 0.72 + Math.sin((live ? t * 0.4 : 0) + i) * 0.14;
      g.position.set(Math.sin(a) * rad, 0.289, Math.cos(a) * rad);
      g.rotation.y = Math.atan2(Math.cos(a) * direction, -Math.sin(a) * direction);
    });
    throat.scale.setScalar(live && Math.sin(t * 0.8) > 0.6 ? 1 + Math.abs(Math.sin(t * 9)) * 0.7 : 1);
    butterflies.forEach(({ g, wings }, i) => {
      g.visible = hour.day > 0.3;
      const tt = live ? t * (0.3 + i * 0.07) + i * 3 : i * 3;
      if (i === 0) g.position.set(Math.sin(tt) * 1.6, 1.55 + Math.sin(tt * 2.1) * 0.25, Math.cos(tt) * 1.6);
      else g.position.set(-3.9 + Math.sin(tt * 1.3) * 0.5, 1.0 + Math.sin(tt * 2.6) * 0.2, 0.1 + Math.cos(tt) * 1.0);
      g.rotation.y = i === 0 ? Math.atan2(Math.cos(tt), -Math.sin(tt)) : Math.atan2(Math.cos(tt * 1.3) * 0.65, -Math.sin(tt));
      wings.forEach((a, j) => { a.rotation.z = (j ? 1 : -1) * (live ? Math.sin(t * 11 + i) * 0.75 : 0.35); });
    });
    rotor.rotation.z = live ? -t * 4 : 0.3;
    // The snail crawls along the north sill and back in ten minutes.
    const u = live ? (t / 300) % 2 : 0.4, outbound = u < 1;
    snail.position.set(1.0 + (outbound ? u : 2 - u) * 2.2, 1.0, -4.86);
    snail.rotation.y = outbound ? 0 : Math.PI;
  });

  // ---------------------------------------------------------------- plant to show and hammock

  // By the flower bed, one takes out a pot with a flower and shows it to the other, who smells it.
  const [plant] = k.couple(k.group, 'lend', [-3.65, -0.6], [-3.65, 0.15]);
  plant.carries = 'pot';

  // Hanging chair in the northeast corner: a C-shaped iron stand holds, above the seat, a hoop from which three
  // ropes run down to the basket (the ropes pass along the sides, away from the sitter's head). The basket
  // swings like a pendulum; whoever sits in it moves with it (`Place.sway`). Without motion, it is still.
  const HX = 3.45, HZ = -3.45, PIVOT = 2.3, LENGTH = 1.8, look = new THREE.Vector2(-HX, -HZ).normalize();
  const behind = new THREE.Vector2(HX, HZ).addScaledVector(look, -0.72);
  thin(k.cyl(k.group, 0.32, 0.36, 0.04, DARK_IRON, behind.x, 0, behind.y, 12));
  const arc = (u: number) => { // from the stand up over the seat
    const a = Math.min(1, u * 1.6), b = Math.max(0, (u - 0.6) / 0.4);
    return V(THREE.MathUtils.lerp(behind.x, HX, b), 0.04 + a * (PIVOT + 0.18 - 0.04) - b * b * 0.18, THREE.MathUtils.lerp(behind.y, HZ, b));
  };
  for (let i = 0; i < 12; i++) segment(k, k.group, arc(i / 12), arc((i + 1) / 12), 0.06, IRON);
  const chair = k.live(new THREE.Group()); chair.position.set(HX, PIVOT, HZ); chair.rotation.y = Math.atan2(look.x, look.y); k.group.add(chair);
  const swing = new THREE.Group(); chair.add(swing);
  const wicker = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: texture(16, 8, g => {
    g.fillStyle = '#b88a50'; g.fillRect(0, 0, 16, 8);
    g.fillStyle = '#d8b070'; for (let y = 0; y < 8; y += 2) for (let x = (y / 2) % 2; x < 16; x += 2) g.fillRect(x, y, 1, 1);
  }, [6, 2]) });
  const HOOP = -0.75, RIM = 0.46, SEAT = -LENGTH;
  const rim = (a: number, y: number) => V(Math.sin(a) * RIM, y, Math.cos(a) * RIM);
  for (const a of [0, 2.1, 4.2]) segment(k, swing, V(0, 0, 0), rim(a + 1.05, HOOP), 0.02, DARK_WOOD); // from the hook to the hoop
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(RIM, 0.022, 4, 18), wicker); hoop.rotation.x = Math.PI / 2; hoop.position.y = HOOP; swing.add(hoop);
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) segment(k, swing, rim(a, HOOP), rim(a, SEAT - 0.02), 0.022, DARK_WOOD); // sides and back
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(RIM, RIM * 0.82, 0.14, 14), wicker); basket.position.y = SEAT - 0.1; swing.add(basket);
  const backrest = new THREE.Mesh(new THREE.CylinderGeometry(RIM, RIM, 0.32, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), wicker); backrest.position.y = SEAT + 0.13; swing.add(backrest);
  const cushion = k.cyl(swing, RIM * 0.9, RIM * 0.9, 0.07, TEAL, 0, SEAT - 0.06, 0, 14); cushion.castShadow = false;
  [hoop, basket, backrest].forEach(m => { m.castShadow = true; m.receiveShadow = true; });
  k.fuse(swing);
  const hammock: Place = { pos: V(HX, PIVOT + SEAT, HZ), look, front: 0.3, sway: 0 };
  const seated = k.sit(hammock, ['contemplate', 'phone', 'doze', 'read', 'drink']);
  let amplitude = 0;
  k.each(({ t, dt, moving, end }) => {
    // Empty it barely sways; with someone in it, more. The amplitude changes slowly: it never jumps.
    const meta = moving && !end ? (seated.use > 0 ? 0.1 : 0.02) : 0;
    amplitude = moving ? amplitude + (meta - amplitude) * Math.min(1, dt * 0.7) : 0;
    const th = amplitude * Math.sin(t * Math.sqrt(9.8 / LENGTH));
    swing.rotation.x = th;
    swing.updateWorldMatrix(true, false);
    swing.localToWorld(hammock.pos.set(0, SEAT, 0));
    hammock.sway = th;
  });

  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  detailsInSeats(k, 'greenhouse', seats.map(l => ({ l, backrest: [0.4, 0.26] })));
  return k.room('greenhouse', '#172b24', seats);
}
