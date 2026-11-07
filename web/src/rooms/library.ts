// Library: a round reading table with green lamps in the center; tall shelves with a ladder, a card catalog and an
// oil painting to the north, with a gramophone to the northeast and a small chess table to the northwest; shelves, a bust and a map to the
// west (there one takes out a book and lends it to another); a large window with a reading bench (two go sit there to
// chat), a telescope and a globe to the east; a pendulum clock, a desk and a corner with a leather armchair (someone goes
// to read for a while) to the south. Each wall is built in its local frame (inner face at z = -5, the room toward +z), so everything
// tall goes down with its wall in all four views; the bench and the armchair are on the floor, because someone sits there.
import * as THREE from 'three';
import {
  HEIGHT, Kit, Lights, random, puddle, thin, halo, flames, place, rock, lookAtCenter, particles, clock, texture, steam, window,
  type Room,
} from './common';
import { ROTATIONS, detailsInSeats, back, frameOf, display } from './pieces';

const WOOD = '#6e4c34', DARK_WOOD = '#4e3628', LIGHT_WOOD = '#94683f', GOLD = '#c49a52', GREEN = '#426c56', DARK_GREEN = '#2f4a3f';
const LEATHER = '#7a3b2e', DARK_LEATHER = '#5a2a22', PAPER = '#f4e5bf', CREAM = '#e6d4ac', MARBLE = '#d8d4cc', LEAF = '#5c754d';
const SPINES = ['#7c4543', '#426879', '#668050', '#a58045', '#503a57', '#bd9968', '#8d4641', '#2f4a3f', '#c4584f', '#3a5f69', CREAM, '#5c3a2a'];
const TABLE = 0.88;

/** Small ornament for a shelf gap: a vase, a candle, a plant, an hourglass or a study skull. */
function ornament(k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, type: number) {
  if (type === 0) { k.cyl(parent, 0.05, 0.07, 0.18, ['#3a5f69', '#c4584f', CREAM][Math.floor(x * 7) & 1 ? 0 : 2], x, y, z, 8); return; }
  if (type === 1) { thin(k.cyl(parent, 0.05, 0.06, 0.03, GOLD, x, y, z, 8)); thin(k.cyl(parent, 0.025, 0.025, 0.16, PAPER, x, y + 0.03, z, 6)); return; }
  if (type === 2) { k.cyl(parent, 0.06, 0.05, 0.08, '#b0704a', x, y, z, 8); for (let i = 0; i < 3; i++) thin(k.box(parent, 0.04, 0.12, 0.03, LEAF, x + (i - 1) * 0.03, y + 0.08, z, i)); return; }
  if (type === 3) { for (const [yy, s] of [[0, 1], [0.12, -1]] as const) thin(k.cyl(parent, s > 0 ? 0.012 : 0.05, s > 0 ? 0.05 : 0.012, 0.1, '#e8dcc0', x, y + 0.02 + yy * 0.85, z, 8)); for (const yy of [0, 0.2]) thin(k.cyl(parent, 0.06, 0.06, 0.02, WOOD, x, y + yy, z, 8)); return; }
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), k.mat(MARBLE)); skull.position.set(x, y + 0.085, z); parent.add(skull);
  thin(k.box(parent, 0.08, 0.04, 0.07, MARBLE, x, y, z + 0.02));
}

/**
 * Wall shelf full of varied books: different heights and widths, gold bands, a fallen one,
 * stacks lying flat, gaps and ornaments. It goes in the local frame of a wall, from x0 to x1. With `ground` (the same frame on
 * the floor), the baseboard, the sides and the books on the first shelf stay there: with the wall down, the shelf
 * shows cut at the height of the second shelf, with the books in view, instead of disappearing.
 */
function shelf(k: Kit, parent: THREE.Object3D, x0: number, x1: number, height: number, seed: number, rows = 5, ground?: THREE.Object3D) {
  const r = random(seed), width = x1 - x0, cx = (x0 + x1) / 2, rear = 0.42, zc = -5 + rear / 2, front = zc + rear / 2 - 0.02;
  const step = (height - 0.14) / rows, cut = ground ? 0.14 + step : 0, down = ground ?? parent;
  const segments = Math.max(1, Math.round(width / 1.05));
  // The back goes whole with the wall: with the wall down, the books show from behind. The sides are split at the cut.
  k.box(parent, width, height, 0.03, DARK_WOOD, cx, 0, -4.97);
  for (const [p, y, h] of [[down, 0, cut], [parent, cut, height - cut]] as const) {
    if (h > 0) for (let i = 0; i <= segments; i++) k.box(p, 0.07, h, rear, WOOD, x0 + (width * i) / segments, y, zc);
  }
  k.box(down, width + 0.06, 0.14, rear + 0.02, DARK_WOOD, cx, 0, zc);
  k.box(parent, width + 0.14, 0.08, rear + 0.08, WOOD, cx, height, zc + 0.02);
  thin(k.box(parent, width + 0.1, 0.03, 0.03, GOLD, cx, height - 0.05, zc + rear / 2 + 0.02));
  for (let f = 0; f < rows; f++) {
    const y = 0.14 + f * step;
    if (f > 0) k.box(parent, width, 0.035, rear - 0.02, LIGHT_WOOD, cx, y - 0.035, zc);
    const row = f === 0 ? down : parent;
    for (let t = 0; t < segments; t++) {
      let x = x0 + (width * t) / segments + 0.05;
      const end = x0 + (width * (t + 1)) / segments - 0.05;
      let fallen = false;
      while (x < end - 0.06) {
        const p = r();
        if (p < 0.05) { x += 0.06 + r() * 0.1; fallen = true; continue; }
        if (p < 0.12 && end - x > 0.34) { // a stack lying flat, sometimes with an ornament on top
          let yy = y;
          for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
            const h = 0.035 + r() * 0.03;
            thin(k.box(row, 0.22 + r() * 0.08, h, 0.22 + r() * 0.06, SPINES[Math.floor(r() * SPINES.length)], x + 0.15, yy, front - 0.14, (r() - 0.5) * 0.2));
            yy += h;
          }
          if (r() < 0.5) ornament(k, row, x + 0.15, yy, front - 0.14, Math.floor(r() * 5));
          x += 0.34; continue;
        }
        if (p < 0.17 && end - x > 0.2) { ornament(k, row, x + 0.09, y, front - 0.12, Math.floor(r() * 5)); x += 0.2; fallen = true; continue; }
        const w = 0.045 + r() * 0.065, h = Math.min(step - 0.08, 0.2 + r() * 0.2), d = 0.22 + r() * 0.1;
        const book = thin(k.box(row, w, h, d, SPINES[Math.floor(r() * SPINES.length)], x + w / 2, y, front - d / 2));
        if (r() < 0.35) thin(k.box(row, w + 0.004, 0.014, d + 0.004, GOLD, x + w / 2, y + h * 0.8, front - d / 2));
        if (r() < 0.2) thin(k.box(row, w + 0.004, 0.01, d + 0.004, GOLD, x + w / 2, y + h * 0.15, front - d / 2));
        if (fallen && r() < 0.5) { book.rotation.z = -0.26; book.position.x += Math.sin(0.26) * h / 2; x += 0.05; }
        fallen = false;
        x += w + 0.005;
      }
    }
  }
}

export function library(): Room {
  const k = new Kit();

  // ---------------------------------------------------------------- floor, walls and rug

  // Checkerboard parquet: blocks of alternating slats, with tones and grain.
  k.floor(texture(64, 64, g => {
    const r = random(61);
    for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
      const x = bx * 8, y = by * 8, vertical = (bx + by) % 2 === 0;
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ['#966e4c', '#916a49', '#9c7450', '#936c47', '#98704e'][Math.floor(r() * 5)];
        vertical ? g.fillRect(x + i * 2, y, 2, 8) : g.fillRect(x, y + i * 2, 8, 2);
        g.fillStyle = 'rgba(60,36,24,0.16)';
        vertical ? g.fillRect(x + i * 2, y, 1, 8) : g.fillRect(x, y + i * 2, 8, 1);
        if (r() < 0.25) { g.fillStyle = 'rgba(230,190,140,0.1)'; vertical ? g.fillRect(x + i * 2 + 1, y + Math.floor(r() * 6), 1, 2) : g.fillRect(x + Math.floor(r() * 6), y + i * 2 + 1, 2, 1); }
      }
    }
  }, [3, 3]), '#4e3628', 22);
  const m = k.outerWalls('#5c7d66', DARK_WOOD);
  const n = frameOf(m.n, ROTATIONS.n), e = frameOf(m.e, ROTATIONS.e), s = frameOf(m.s, ROTATIONS.s), o = frameOf(m.o, ROTATIONS.o);
  // Wall frames on the floor: what is here does not go down with the wall (the bench and the armchair, where someone sits).
  const floorN = frameOf(k.group, ROTATIONS.n), floorE = frameOf(k.group, ROTATIONS.e), floorS = frameOf(k.group, ROTATIONS.s), floorW = frameOf(k.group, ROTATIONS.o);

  // Green wallpaper with diamonds and fleurs-de-lis over a paneled wooden wainscot, with a cornice.
  const paper = new THREE.MeshLambertMaterial({ map: texture(16, 16, g => {
    g.fillStyle = '#5c7d66'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#65876e';
    for (const [x, y] of [[4, 4], [12, 12]]) { g.fillRect(x - 1, y - 3, 2, 6); g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 2, y - 2, 4, 4); }
    g.fillStyle = '#6f9178'; g.fillRect(3, 3, 2, 2); g.fillRect(11, 11, 2, 2);
    g.fillStyle = '#56765f'; for (let i = 0; i < 16; i += 2) { g.fillRect(i, 8 - Math.abs(8 - i) / 2 | 0, 1, 1); }
  }, [16, 3]) });
  for (const side of [n, e, s, o]) {
    thin(k.box(side, 10, HEIGHT - 1.0, 0.02, paper, 0, 1.0, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 1.0, 0.02, DARK_WOOD, 0, 0, -4.99)).receiveShadow = true;
    for (let x = -4.55; x < 4.6; x += 0.91) thin(k.box(side, 0.72, 0.6, 0.025, WOOD, x + 0.45, 0.24, -4.98));
    thin(k.box(side, 10, 0.06, 0.05, LIGHT_WOOD, 0, 0.98, -4.97));
    thin(k.box(side, 10, 0.1, 0.07, WOOD, 0, HEIGHT - 0.1, -4.97));
  }

  // Round rug with a border, a maroon field, petals and a blue medallion.
  const carpet = new THREE.MeshLambertMaterial({ map: texture(96, 96, g => {
    const c = 48;
    const disc = (rad: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, rad, 0, Math.PI * 2); g.fill(); };
    disc(48, '#6a3a34'); disc(46, '#c49a52'); disc(44, '#7c3434'); disc(41, '#e6d4ac'); disc(40, '#8d4641');
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#c49a52' : '#e6d4ac'; g.beginPath(); g.arc(c + Math.cos(a) * 42.5, c + Math.sin(a) * 42.5, 1.2, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#426879' : '#5c754d';
      g.beginPath(); g.ellipse(c + Math.cos(a) * 30, c + Math.sin(a) * 30, 6, 3, a, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e6d4ac'; g.fillRect(Math.round(c + Math.cos(a) * 30) - 1, Math.round(c + Math.sin(a) * 30) - 1, 2, 2);
    }
    disc(20, '#c49a52'); disc(18, '#2f3f5f'); disc(10, '#8d4641'); disc(5, '#c49a52');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.fillStyle = '#e6d4ac'; g.fillRect(Math.round(c + Math.cos(a) * 14) - 1, Math.round(c + Math.sin(a) * 14) - 1, 3, 3); }
  }) });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.75, 40), carpet);
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; k.group.add(rug);

  // ---------------------------------------------------------------- table and chairs

  // Pedestal table with claw feet and a green leather top with a polished edge.
  k.cyl(k.group, 1.85, 1.85, 0.1, k.polish('#7a5234', 45), 0, 0.76, 0, 32);
  thin(k.cyl(k.group, 1.52, 1.52, 0.03, DARK_GREEN, 0, 0.855, 0, 32));
  thin(k.cyl(k.group, 1.47, 1.47, 0.032, '#3b5c4a', 0, 0.856, 0, 32));
  k.cyl(k.group, 1.8, 1.7, 0.08, WOOD, 0, 0.68, 0, 32);
  k.cyl(k.group, 0.2, 0.3, 0.6, WOOD, 0, 0.1, 0, 12);
  k.cyl(k.group, 0.36, 0.36, 0.1, DARK_WOOD, 0, 0.6, 0, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.box(k.group, 0.14, 0.14, 0.8, WOOD, Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4, a);
    thin(k.cyl(k.group, 0.07, 0.08, 0.06, GOLD, Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78, 8));
  }
  // Studded leather chairs: the same positions and heights as the checked seats.
  const positions = [[-1.25, -2.7], [1.25, -2.7], [2.7, -1.25], [2.7, 1.25], [1.25, 2.7], [-1.25, 2.7], [-2.7, 1.25], [-2.7, -1.25]];
  const seats = positions.map(([x, z]) => {
    const look = lookAtCenter(x, z), g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(look.x, look.y); k.group.add(g);
    for (const a of [-0.32, 0.32]) for (const b of [-0.3, 0.32]) k.cyl(g, 0.045, 0.035, 0.44, DARK_WOOD, a, 0, b, 6);
    k.box(g, 0.86, 0.1, 0.82, WOOD, 0, 0.42, 0);
    k.box(g, 0.8, 0.1, 0.76, LEATHER, 0, 0.52, 0.01);
    thin(k.box(g, 0.82, 0.02, 0.02, GOLD, 0, 0.47, 0.42));
    // Low backrest: someone with their back to the camera shows half of their body.
    k.box(g, 0.86, 0.4, 0.12, WOOD, 0, 0.48, -0.4);
    k.box(g, 0.68, 0.24, 0.05, LEATHER, 0, 0.58, -0.33);
    for (let i = 0; i < 3; i++) thin(k.box(g, 0.025, 0.025, 0.01, GOLD, (i - 1) * 0.2, 0.76, -0.305));
    for (const a of [-0.38, 0.38]) thin(k.cyl(g, 0.04, 0.03, 0.08, DARK_WOOD, a, 0.88, -0.4, 6));
    return place(x, 0.62, z, look, 0.4);
  });

  // ---------------------------------------------------------------- on the table

  // Banker's lamps: a brass base and a green glass shade that glows underneath.
  const lampShades: THREE.MeshLambertMaterial[] = [];
  for (const x of [-0.8, 0.8]) {
    thin(k.box(k.group, 0.3, 0.035, 0.18, GOLD, x, TABLE, 0));
    thin(k.cyl(k.group, 0.018, 0.018, 0.3, GOLD, x, TABLE + 0.035, 0, 6));
    k.box(k.group, 0.44, 0.13, 0.22, k.mat('#3f7a52', 0.45), x, TABLE + 0.29, 0);
    thin(k.box(k.group, 0.46, 0.03, 0.24, GOLD, x, TABLE + 0.27, 0));
    const spotlight = k.mat(x < 0 ? '#ffe9a2' : '#ffe9a3', 1.4);
    lampShades.push(spotlight);
    thin(k.box(k.group, 0.38, 0.02, 0.18, spotlight, x, TABLE + 0.265, 0));
    thin(k.box(k.group, 0.008, 0.1, 0.008, GOLD, x + 0.12, TABLE + 0.17, 0.1));
  }
  // An open book whose pages someone turns.
  const lx = 0.25, lz = 0.6;
  k.box(k.group, 0.62, 0.02, 0.44, '#7c4543', lx, TABLE, lz, 0.25);
  const openBook = new THREE.Group(); openBook.position.set(lx, TABLE + 0.02, lz); openBook.rotation.y = 0.25; k.group.add(openBook);
  for (const side of [-1, 1]) thin(k.box(openBook, 0.28, 0.035, 0.4, PAPER, side * 0.145, 0, 0)).rotation.z = side * -0.06;
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) thin(k.box(openBook, 0.2, 0.004, 0.012, '#8a7a60', side * 0.15, 0.04, -0.14 + i * 0.05));
  const page = k.live(new THREE.Group()); page.position.set(0, 0.04, 0); openBook.add(page);
  thin(k.box(page, 0.27, 0.004, 0.38, '#fbf0d0', 0.135, 0, 0));
  // A stack of books, a magnifier, an inkwell with a quill, glasses, a rolled map, a candle and tea.
  for (const [i, c] of ['#426879', '#a58045', '#503a57', '#8d4641'].entries()) {
    k.box(k.group, 0.36 - i * 0.03, 0.06, 0.26 - i * 0.01, c, -0.95, TABLE + i * 0.06, -0.85, 0.5 + i * 0.25);
    thin(k.box(k.group, 0.34 - i * 0.03, 0.045, 0.24 - i * 0.01, CREAM, -0.94, TABLE + i * 0.06 + 0.008, -0.85, 0.5 + i * 0.25));
  }
  const magnifier = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16), k.mat(GOLD)); magnifier.rotation.x = -Math.PI / 2; magnifier.position.set(0.95, TABLE + 0.015, -0.7); k.group.add(magnifier);
  thin(k.cyl(k.group, 0.075, 0.075, 0.006, new THREE.MeshPhongMaterial({ color: '#cfe6f0', shininess: 100, specular: '#ffffff', transparent: true, opacity: 0.5 }), 0.95, TABLE + 0.012, -0.7, 14));
  thin(k.box(k.group, 0.16, 0.025, 0.03, DARK_WOOD, 1.09, TABLE, -0.78, -0.5));
  k.cyl(k.group, 0.05, 0.06, 0.07, '#1d2433', -0.55, TABLE, 0.95, 8);
  thin(k.cyl(k.group, 0.025, 0.025, 0.02, GOLD, -0.55, TABLE + 0.07, 0.95, 6));
  const feather = thin(k.box(k.group, 0.02, 0.28, 0.06, '#f4f0e6', -0.53, TABLE + 0.12, 0.95)); feather.rotation.z = -0.4;
  for (const dx of [-0.045, 0.045]) { const lens = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 4, 12), k.mat('#2a1c26')); lens.rotation.x = -Math.PI / 2; lens.position.set(0.3 + dx, TABLE + 0.008, -1.05); k.group.add(lens); }
  thin(k.box(k.group, 0.03, 0.006, 0.006, '#2a1c26', 0.3, TABLE + 0.008, -1.05));
  const roll = thin(k.cyl(k.group, 0.045, 0.045, 0.55, '#e8d8b0', 1.15, TABLE, 0.55, 8)); roll.rotation.set(0, 0.6, Math.PI / 2); roll.position.y = TABLE + 0.045;
  thin(k.cyl(k.group, 0.05, 0.05, 0.03, '#8d4641', 1.15, TABLE, 0.55, 8)).position.y = TABLE + 0.045;
  thin(k.cyl(k.group, 0.07, 0.08, 0.03, GOLD, -1.15, TABLE, 0.35, 8));
  thin(k.cyl(k.group, 0.03, 0.03, 0.14, PAPER, -1.15, TABLE + 0.03, 0.35, 6));
  const tableFlame = k.mat('#ffb050', 1.8);
  const tableCandle = thin(k.box(k.group, 0.025, 0.05, 0.025, tableFlame, -1.15, TABLE + 0.18, 0.35));
  thin(k.cyl(k.group, 0.09, 0.09, 0.012, CREAM, -0.25, TABLE, -0.65, 10));
  k.cyl(k.group, 0.05, 0.04, 0.06, '#e6eef0', -0.25, TABLE + 0.012, -0.65, 10);
  thin(k.cyl(k.group, 0.045, 0.045, 0.005, '#b06a3a', -0.25, TABLE + 0.07, -0.65, 10));
  steam(k, k.group, -0.25, TABLE + 0.1, -0.65, 3);

  // ---------------------------------------------------------------- north: shelves, ladder, card catalog and painting

  shelf(k, n, -4.55, -0.85, 2.75, 11, 5, floorN);
  shelf(k, n, 0.85, 4.55, 2.75, 23, 5, floorN);
  k.point(n, -2.7, -4.8, 'reachFor');
  k.point(n, 2.7, -4.8, 'reachFor');
  // Library ladder hung from a brass rail, with wheels at the foot.
  const rail = thin(k.cyl(n, 0.02, 0.02, 3.7, GOLD, 2.7, 0, -4.5, 6)); rail.rotation.z = Math.PI / 2; rail.position.y = 2.55;
  for (const x of [0.95, 4.45]) thin(k.box(n, 0.04, 0.04, 0.12, GOLD, x, 2.53, -4.53));
  const ladder = new THREE.Group(); ladder.position.set(3.0, 0, -3.85); ladder.rotation.x = -0.25; n.add(ladder);
  for (const x of [-0.22, 0.22]) k.box(ladder, 0.05, 2.62, 0.07, LIGHT_WOOD, x, 0, 0);
  for (let y = 0.3; y < 2.5; y += 0.3) thin(k.box(ladder, 0.44, 0.035, 0.06, LIGHT_WOOD, 0, y, 0));
  for (const x of [-0.22, 0.22]) { thin(k.cyl(ladder, 0.04, 0.04, 0.03, '#2a1c26', x, 0.0, 0.02, 8)).rotation.z = Math.PI / 2; thin(k.box(ladder, 0.03, 0.08, 0.1, GOLD, x, 2.58, -0.03)); }
  // Card catalog of small drawers with brass label holders.
  const drawers = new THREE.MeshLambertMaterial({ map: texture(32, 36, g => {
    g.fillStyle = '#3d2a20'; g.fillRect(0, 0, 32, 36);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 3 ? '#6e4a32' : '#74503a'; g.fillRect(x * 8 + 1, y * 6 + 1, 7, 5);
      g.fillStyle = '#e6d4ac'; g.fillRect(x * 8 + 3, y * 6 + 2, 3, 1);
      g.fillStyle = '#c49a52'; g.fillRect(x * 8 + 4, y * 6 + 4, 1, 1);
    }
  }) });
  k.box(floorN, 1.3, 1.12, 0.5, WOOD, 0, 0, -4.74);
  back(k, floorN, -0.65, 0.65, 1.12, -4.99, DARK_WOOD, LIGHT_WOOD); // with the wall down it is seen from behind
  thin(k.box(floorN, 1.22, 1.0, 0.012, drawers, 0, 0.08, -4.485));
  k.box(floorN, 1.38, 0.05, 0.56, k.polish(LIGHT_WOOD, 40), 0, 1.12, -4.74);
  for (const [i, c] of [CREAM, PAPER].entries()) thin(k.box(floorN, 0.18, 0.05, 0.12, c, -0.35 + i * 0.03, 1.17 + i * 0.05, -4.7, i * 0.3));
  thin(k.cyl(floorN, 0.06, 0.07, 0.04, GOLD, 0.4, 1.17, -4.68, 10));
  thin(k.cyl(floorN, 0.012, 0.012, 0.04, GOLD, 0.4, 1.21, -4.68, 6));
  // Landscape oil painting with a gold frame and its picture lamp.
  const oil = new THREE.MeshLambertMaterial({ map: texture(28, 22, g => {
    const sky = g.createLinearGradient(0, 0, 0, 12); sky.addColorStop(0, '#41a6f6'); sky.addColorStop(1, '#ffcd75');
    g.fillStyle = sky; g.fillRect(0, 0, 28, 13);
    g.fillStyle = '#566c86'; g.beginPath(); g.moveTo(0, 13); g.lineTo(7, 5); g.lineTo(12, 10); g.lineTo(18, 4); g.lineTo(28, 12); g.lineTo(28, 14); g.lineTo(0, 14); g.fill();
    g.fillStyle = '#f4f4f4'; g.fillRect(17, 4, 2, 1); g.fillRect(6, 6, 2, 1);
    g.fillStyle = '#38b764'; g.fillRect(0, 13, 28, 9);
    g.fillStyle = '#73eff7'; g.fillRect(6, 15, 14, 3);
    g.fillStyle = '#257179'; for (const x of [2, 4, 22, 25]) g.fillRect(x, 10, 2, 8);
    g.fillStyle = '#5d275d'; g.fillRect(0, 19, 28, 3);
  }) });
  k.box(n, 1.18, 0.9, 0.06, GOLD, 0, 1.45, -4.96);
  const canvasOil = thin(k.box(n, 1.04, 0.76, 0.065, oil, 0, 1.52, -4.955));
  // The last attachment hangs in the frame instead of the landscape, under the picture lamp. In front of the lamp's pool of
  // light (z = -4.9), which would wash it out.
  display(k, n, 1.04, 0.76, 0, 1.9, -4.896, { glow: false, bg: '#efe4c6', ink: '#24180f', covers: canvasOil });
  thin(k.box(n, 0.5, 0.04, 0.06, GOLD, 0, 2.43, -4.86));
  const paintingLamp = k.mat('#ffe9a4', 1.4);
  thin(k.box(n, 0.46, 0.015, 0.04, paintingLamp, 0, 2.42, -4.85));
  thin(k.box(n, 0.04, 0.12, 0.03, GOLD, 0, 2.43, -4.93));

  // ---------------------------------------------------------------- west: shelves, bust and map

  shelf(k, o, 1.0, 4.55, 2.75, 37, 5, floorW);
  shelf(k, o, -3.6, -1.0, 2.75, 53, 5, floorW);
  k.point(o, 2.7, -4.8, 'reachFor');
  // Marble pedestal with a bust and a plaque.
  k.box(floorW, 0.5, 0.08, 0.5, MARBLE, 0, 0, -4.6);
  k.cyl(floorW, 0.18, 0.2, 1.0, MARBLE, 0, 0.08, -4.6, 10);
  k.box(floorW, 0.46, 0.06, 0.46, MARBLE, 0, 1.08, -4.6);
  k.box(floorW, 0.34, 0.16, 0.22, MARBLE, 0, 1.14, -4.62);
  k.cyl(floorW, 0.07, 0.08, 0.1, MARBLE, 0, 1.3, -4.62, 8);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), k.mat(MARBLE)); head.position.set(0, 1.5, -4.6); head.scale.set(0.85, 1.05, 0.95); head.castShadow = true; floorW.add(head);
  thin(k.box(floorW, 0.16, 0.05, 0.05, '#c8c2b8', 0, 1.6, -4.66));
  thin(k.box(floorW, 0.22, 0.07, 0.01, GOLD, 0, 0.7, -4.405));
  // Old framed map between two candle sconces.
  const map = new THREE.MeshLambertMaterial({ map: texture(30, 20, g => {
    const r = random(7);
    g.fillStyle = '#e8d4a4'; g.fillRect(0, 0, 30, 20);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,110,60,0.18)'; g.fillRect(Math.floor(r() * 30), Math.floor(r() * 20), 2, 1); }
    g.fillStyle = '#8fb0a0'; g.fillRect(1, 1, 28, 18);
    g.fillStyle = '#c9a874';
    for (const [x, y, rx, ry] of [[7, 7, 5, 4], [9, 13, 3, 4], [19, 6, 6, 3], [22, 12, 4, 3], [25, 16, 2, 1]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(80,60,40,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1, 10.5); g.lineTo(29, 10.5); g.moveTo(15.5, 1); g.lineTo(15.5, 19); g.stroke();
    g.fillStyle = '#8d4641'; g.fillRect(26, 2, 1, 4); g.fillRect(24, 3, 5, 1);
    g.strokeStyle = '#6b4a2a'; g.strokeRect(0.5, 0.5, 29, 19);
  }) });
  k.box(o, 1.6, 1.1, 0.05, DARK_WOOD, 0, 1.75, -4.96);
  thin(k.box(o, 1.5, 1.0, 0.055, map, 0, 1.8, -4.955));
  const sconceCandles: THREE.Mesh[] = [];
  const sconceFlame = k.mat('#ffb051', 1.7);
  for (const x of [-0.75, 0.75]) {
    thin(k.box(o, 0.08, 0.2, 0.04, GOLD, x * 1.3, 1.8, -4.97));
    thin(k.box(o, 0.03, 0.03, 0.18, GOLD, x * 1.3, 1.85, -4.88));
    thin(k.cyl(o, 0.05, 0.04, 0.03, GOLD, x * 1.3, 1.85, -4.8, 8));
    thin(k.cyl(o, 0.022, 0.022, 0.12, PAPER, x * 1.3, 1.88, -4.8, 6));
    sconceCandles.push(thin(k.box(o, 0.025, 0.05, 0.025, sconceFlame, x * 1.3, 2.01, -4.8)));
  }
  // A stack of books on the floor, next to the south shelf.
  for (let i = 0; i < 6; i++) k.box(floorW, 0.34 - (i % 3) * 0.03, 0.07, 0.26, SPINES[(i * 5) % SPINES.length], -4.0, i * 0.07, -4.5, i * 0.35);

  // ---------------------------------------------------------------- east: large window with a bench, ferns, telescope and globe

  window(k, e, { x: 0, z: -4.99, rotation: 0, base: 1.0, width: 2.6, height: 1.75, frame: GOLD, landscape: 'garden', beam: 1.1, leaves: [3, 3], curtains: '#885b54' });
  // Reading bench under the window: a cushion, pillows, books and a blanket (at the ends: the middle is for
  // sitting). Two go sit there for a while to chat or show each other a phone.
  k.box(floorE, 2.4, 0.42, 0.55, WOOD, 0, 0, -4.72);
  for (const x of [-0.6, 0.6]) thin(k.box(floorE, 1.1, 0.3, 0.01, LIGHT_WOOD, x, 0.06, -4.44));
  k.box(floorE, 2.36, 0.1, 0.52, LEATHER, 0, 0.42, -4.72);
  for (const [x, c, rz] of [[-1.05, '#426879', 0.25], [-0.85, '#c49a52', -0.1], [1.02, GREEN, -0.2]] as const) thin(k.box(floorE, 0.3, 0.3, 0.12, c, x, 0.5, -4.86, 0)).rotation.z = rz;
  const blanket = new THREE.MeshLambertMaterial({ map: texture(8, 8, g => { g.fillStyle = '#d8c09a'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#426c56'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 1); g.fillRect(2, 0, 1, 8); g.fillRect(5, 0, 1, 8); }) });
  k.box(floorE, 0.36, 0.04, 0.5, blanket, 0.98, 0.52, -4.7, 0.1);
  k.box(floorE, 0.36, 0.3, 0.04, blanket, 0.98, 0.24, -4.45, 0.1);
  for (const [i, c] of ['#8d4641', '#3a5f69', CREAM].entries()) k.box(floorE, 0.26, 0.05, 0.2, c, -1.0, 0.52 + i * 0.05, -4.6, i * 0.3);
  const [bench] = k.couple(floorE, 'chat', [-0.5, -4.05], [0.5, -4.05]);
  bench.seat = k.seat(floorE, -0.5, 0.52, -4.68, 0, 1, 0.3);
  bench.pair!.seat = k.seat(floorE, 0.5, 0.52, -4.68, 0, 1, 0.3);
  // Ferns on wooden stands on both sides of the window.
  const fronds: THREE.Object3D[] = [];
  for (const x of [-1.95, 1.95]) {
    k.cyl(e, 0.16, 0.2, 0.62, WOOD, x, 0, -4.65, 8);
    k.cyl(e, 0.18, 0.14, 0.24, '#b0704a', x, 0.62, -4.65, 10);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const f = new THREE.Group(); f.position.set(x, 0.84, -4.65); f.rotation.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9); e.add(f);
      thin(k.box(f, 0.09, 0.42, 0.03, i % 2 ? LEAF : '#4c8a54', 0, 0, 0)).rotation.y = a;
      fronds.push(f);
    }
  }
  rock(k, fronds, 0.05, 0.6);
  // A low shelf to the northeast and a brass telescope looking out the window.
  shelf(k, e, -4.55, -3.1, 1.3, 71, 2, floorE);
  k.cyl(e, 0.1, 0.12, 0.2, '#3a5f69', -4.2, 1.38, -4.75, 8);
  ornament(k, e, -3.5, 1.38, -4.75, 3);
  const tv = new THREE.Group(); tv.position.set(-2.35, 0, -4.3); tv.rotation.y = 0.9; e.add(tv);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const leg = thin(k.box(tv, 0.03, 1.15, 0.03, DARK_WOOD, Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17)); leg.rotation.set(Math.cos(a) * -0.16, 0, Math.sin(a) * 0.16); }
  const tube = k.cyl(tv, 0.05, 0.07, 0.9, GOLD, 0, 0, 0, 10); tube.rotation.x = Math.PI / 2 - 0.45; tube.position.set(0, 1.18, 0);
  thin(k.cyl(tv, 0.075, 0.075, 0.06, DARK_WOOD, 0, 1.12, 0, 10));

  // Globe on a wooden stand, tilted on its axis and slowly turning.
  const balloonTex = texture(48, 24, g => {
    g.fillStyle = '#5a8fa8'; g.fillRect(0, 0, 48, 24);
    g.fillStyle = '#d8c48e';
    for (const [x, y, w, h] of [[4, 4, 8, 6], [7, 10, 4, 9], [18, 3, 7, 5], [19, 9, 6, 8], [27, 3, 14, 7], [36, 11, 5, 4], [40, 16, 5, 4]]) g.fillRect(x, y, w, h);
    g.fillStyle = '#a7b07a'; g.fillRect(6, 5, 3, 3); g.fillRect(29, 4, 5, 3); g.fillRect(20, 11, 3, 3);
    g.fillStyle = 'rgba(255,255,255,0.25)'; for (let x = 0; x < 48; x += 6) g.fillRect(x, 0, 1, 24); g.fillRect(0, 12, 48, 1);
  });
  const gx = 3.6, gz = -4.3;
  k.point(e, gx, gz, 'hands'); // spins it
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const leg = thin(k.box(e, 0.05, 0.75, 0.05, DARK_WOOD, gx + Math.sin(a) * 0.22, 0, gz + Math.cos(a) * 0.22)); leg.rotation.set(Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); }
  k.cyl(e, 0.4, 0.4, 0.04, WOOD, gx, 0.72, gz, 16);
  const axis = new THREE.Group(); axis.position.set(gx, 1.08, gz); axis.rotation.z = 0.4; e.add(axis);
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.015, 4, 24), k.mat(GOLD)); meridian.castShadow = true; axis.add(meridian);
  const balloon = k.live(new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), new THREE.MeshLambertMaterial({ map: balloonTex })));
  balloon.castShadow = true; axis.add(balloon);

  // ---------------------------------------------------------------- south: pendulum clock, desk and reading corner

  // Grandfather clock with a dial showing the local time and a swinging pendulum.
  const rx = -2.6;
  k.box(s, 0.74, 0.3, 0.42, DARK_WOOD, rx, 0, -4.76);
  k.box(s, 0.62, 1.4, 0.36, WOOD, rx, 0.3, -4.78);
  k.box(s, 0.72, 0.62, 0.4, WOOD, rx, 1.7, -4.77);
  k.box(s, 0.8, 0.08, 0.44, DARK_WOOD, rx, 2.32, -4.76);
  thin(k.box(s, 0.46, 0.12, 0.3, LIGHT_WOOD, rx, 2.4, -4.78));
  thin(k.cyl(s, 0.04, 0.04, 0.12, GOLD, rx, 2.52, -4.78, 8));
  thin(k.box(s, 0.48, 1.2, 0.02, '#2a2420', rx, 0.4, -4.59));
  thin(k.box(s, 0.04, 1.2, 0.03, GOLD, rx - 0.25, 0.4, -4.585));
  thin(k.box(s, 0.04, 1.2, 0.03, GOLD, rx + 0.25, 0.4, -4.585));
  clock(k, s, rx, 2.0, -4.6, 0, 0.2, '#f4ead0', DARK_WOOD);
  const pendulum = k.live(new THREE.Group()); pendulum.position.set(rx, 1.58, -4.66); s.add(pendulum);
  thin(k.box(pendulum, 0.025, 0.85, 0.02, GOLD, 0, -0.85, 0));
  const weight = thin(k.cyl(pendulum, 0.12, 0.12, 0.03, GOLD, 0, -0.93, 0, 16)); weight.rotation.x = Math.PI / 2;
  // Writing desk with a green lamp, an inkwell, a half-written letter and candles.
  const ex = 0.3;
  k.box(floorS, 1.5, 0.06, 0.62, k.polish('#7a5234', 45), ex, 0.74, -4.66);
  for (const x of [ex - 0.55, ex + 0.55]) k.box(floorS, 0.4, 0.74, 0.58, WOOD, x, 0, -4.67);
  for (const x of [ex - 0.55, ex + 0.55]) for (let i = 0; i < 3; i++) { thin(k.box(floorS, 0.34, 0.2, 0.01, LIGHT_WOOD, x, 0.06 + i * 0.23, -4.375)); thin(k.box(floorS, 0.06, 0.02, 0.02, GOLD, x, 0.17 + i * 0.23, -4.37)); }
  thin(k.box(floorS, 1.3, 0.3, 0.32, DARK_WOOD, ex, 0.8, -4.85));
  for (let i = 0; i < 5; i++) thin(k.box(floorS, 0.22, 0.24, 0.01, LIGHT_WOOD, ex - 0.5 + i * 0.25, 0.83, -4.685));
  thin(k.box(floorS, 0.3, 0.004, 0.4, PAPER, ex + 0.05, 0.8, -4.4, 0.15));
  for (let i = 0; i < 4; i++) thin(k.box(floorS, 0.2 - (i % 2) * 0.05, 0.003, 0.012, '#3a3040', ex + 0.04, 0.805, -4.52 + i * 0.05, 0.15));
  k.cyl(floorS, 0.035, 0.045, 0.05, '#1d2433', ex - 0.25, 0.8, -4.45, 8);
  const feather2 = thin(k.box(floorS, 0.015, 0.22, 0.05, '#f4f0e6', ex - 0.24, 0.85, -4.45)); feather2.rotation.z = 0.5;
  const benchLamp = k.mat('#ffe9a5', 1.4);
  thin(k.box(floorS, 0.24, 0.03, 0.14, GOLD, ex + 0.45, 0.8, -4.62));
  thin(k.cyl(floorS, 0.014, 0.014, 0.24, GOLD, ex + 0.45, 0.83, -4.62, 6));
  k.box(floorS, 0.36, 0.1, 0.18, k.mat('#3f7a52', 0.45), ex + 0.45, 1.03, -4.6);
  thin(k.box(floorS, 0.3, 0.015, 0.14, benchLamp, ex + 0.45, 1.02, -4.6));
  const deskCandles = [-0.48, -0.38].map((dx, i) => {
    thin(k.cyl(floorS, 0.04, 0.05, 0.03, GOLD, ex + dx, 0.8, -4.7, 8));
    thin(k.cyl(floorS, 0.02, 0.02, 0.16 - i * 0.05, PAPER, ex + dx, 0.83, -4.7, 6));
    return thin(k.box(floorS, 0.02, 0.04, 0.02, tableFlame, ex + dx, 0.99 - i * 0.05 + 0.01, -4.7));
  });
  // The desk chair, pulled out a little.
  const chair = new THREE.Group(); chair.position.set(ex, 0, -4.0); chair.rotation.y = 0.2; floorS.add(chair);
  for (const a of [-0.2, 0.2]) for (const b of [-0.18, 0.18]) k.cyl(chair, 0.03, 0.025, 0.44, DARK_WOOD, a, 0, b, 6);
  k.box(chair, 0.5, 0.06, 0.46, WOOD, 0, 0.44, 0);
  k.box(chair, 0.44, 0.04, 0.4, LEATHER, 0, 0.5, 0);
  k.box(chair, 0.5, 0.5, 0.05, WOOD, 0, 0.5, 0.21);
  // Three botanical prints on the desk.
  for (let i = 0; i < 3; i++) {
    const x = ex - 0.5 + i * 0.5;
    k.box(s, 0.36, 0.46, 0.04, DARK_WOOD, x, 1.45, -4.97);
    thin(k.box(s, 0.3, 0.4, 0.045, CREAM, x, 1.48, -4.96));
    thin(k.box(s, 0.02, 0.24, 0.05, LEAF, x, 1.54, -4.955));
    thin(k.box(s, 0.12, 0.08, 0.05, ['#8d4641', '#c49a52', '#426879'][i], x + (i - 1) * 0.02, 1.7, -4.955, 0)).rotation.z = 0.4;
  }
  // Reading corner: a leather wingback armchair, a floor lamp, a side table with tea, books and a pouf.
  const armchair = new THREE.Group(); armchair.position.set(3.75, 0, -4.15); armchair.rotation.y = 0.55; floorS.add(armchair);
  for (const a of [-0.38, 0.38]) for (const b of [-0.32, 0.32]) k.cyl(armchair, 0.04, 0.03, 0.14, DARK_WOOD, a, 0, b, 6);
  k.box(armchair, 0.95, 0.32, 0.85, LEATHER, 0, 0.14, 0);
  k.box(armchair, 0.78, 0.12, 0.7, '#8a4535', 0, 0.46, 0.05);
  k.box(armchair, 0.95, 0.8, 0.2, LEATHER, 0, 0.46, -0.36);
  for (const a of [-1, 1]) {
    k.box(armchair, 0.16, 0.36, 0.78, DARK_LEATHER, a * 0.45, 0.46, 0);
    k.box(armchair, 0.2, 0.42, 0.22, DARK_LEATHER, a * 0.42, 0.82, -0.28);
  }
  for (let i = 0; i < 5; i++) thin(k.box(armchair, 0.03, 0.03, 0.01, GOLD, -0.3 + i * 0.15, 0.9, -0.255));
  thin(k.box(armchair, 0.3, 0.06, 0.22, '#426879', 0.18, 0.58, 0.12, 0.4));
  k.cyl(floorS, 0.24, 0.26, 0.38, DARK_LEATHER, 2.75, 0, -3.65, 12);
  thin(k.cyl(floorS, 0.22, 0.22, 0.02, GOLD, 2.75, 0.38, -3.65, 12));
  k.cyl(floorS, 0.24, 0.24, 0.04, k.polish(WOOD, 40), 2.75, 0.62, -4.6, 14);
  k.cyl(floorS, 0.03, 0.05, 0.6, DARK_WOOD, 2.75, 0.02, -4.6, 6);
  k.cyl(floorS, 0.16, 0.18, 0.03, DARK_WOOD, 2.75, 0, -4.6, 10);
  thin(k.cyl(floorS, 0.08, 0.08, 0.012, CREAM, 2.68, 0.66, -4.56, 10));
  k.cyl(floorS, 0.045, 0.04, 0.06, '#e6eef0', 2.68, 0.672, -4.56, 8);
  steam(k, floorS, 2.68, 0.76, -4.56, 3);
  for (const [i, c] of ['#503a57', '#a58045'].entries()) thin(k.box(floorS, 0.24, 0.05, 0.18, c, 2.82, 0.66 + i * 0.05, -4.68, i * 0.4));
  k.cyl(s, 0.2, 0.24, 0.04, DARK_WOOD, 4.45, 0, -4.55, 10);
  k.cyl(s, 0.022, 0.022, 1.55, GOLD, 4.45, 0.04, -4.55, 6);
  const floorLampShade = k.mat('#ffd98b', 1.1);
  k.cyl(s, 0.18, 0.28, 0.32, k.mat('#c9a070', 0.25), 4.45, 1.5, -4.55, 12);
  thin(k.cyl(s, 0.24, 0.24, 0.01, floorLampShade, 4.45, 1.495, -4.55, 12));
  for (let i = 0; i < 7; i++) k.box(floorS, 0.3 - (i % 3) * 0.03, 0.06, 0.24, SPINES[(i * 7 + 2) % SPINES.length], 2.2, i * 0.06, -4.6, i * 0.4 - 0.6);

  // ---------------------------------------------------------------- chess, gramophone and chat

  // Small chess table in the northwest corner, for two: a turned base, a bordered checkerboard, pieces, a chess
  // clock that alternates its light and two pieces that move in turns while they play.
  const AX = -3.5, AZ = -3.35, AY = 0.56, BOX = 0.055, BLACK = '#2a1c1a';
  const chess = k.couple(k.group, 'chess', [AX - 0.58, AZ], [AX + 0.58, AZ], [AX, AZ]);
  thin(k.cyl(k.group, 0.2, 0.22, 0.04, DARK_WOOD, AX, 0, AZ, 12));
  k.cyl(k.group, 0.045, 0.06, AY - 0.04, WOOD, AX, 0.04, AZ, 8);
  k.box(k.group, 0.56, 0.04, 0.56, DARK_WOOD, AX, AY - 0.04, AZ);
  thin(k.box(k.group, BOX * 8, 0.012, BOX * 8, new THREE.MeshLambertMaterial({ map: texture(8, 8, g => {
    for (let i = 0; i < 64; i++) { g.fillStyle = (i + Math.floor(i / 8)) % 2 ? '#3a2418' : '#e8d4a8'; g.fillRect(i % 8, Math.floor(i / 8), 1, 1); }
  }) }), AX, AY, AZ));
  const box = (c: number, f: number) => [AX + (c - 3.5) * BOX, AZ + (f - 3.5) * BOX] as const;
  const piece = (parent: THREE.Object3D, color: string, x: number, z: number, height: number) => {
    thin(k.cyl(parent, 0.018, 0.022, height, color, x, AY + 0.012, z, 8));
    thin(k.cyl(parent, 0.014, 0.014, 0.02, color, x, AY + 0.012 + height, z, 8));
  };
  for (const [c, f, color, height] of [[0, 1, CREAM, 0.04], [2, 1, CREAM, 0.04], [5, 1, CREAM, 0.04], [3, 0, CREAM, 0.07], [6, 0, CREAM, 0.055], [1, 6, BLACK, 0.04], [4, 6, BLACK, 0.04], [6, 6, BLACK, 0.04], [4, 7, BLACK, 0.07], [2, 7, BLACK, 0.055]] as const) {
    const [x, z] = box(c, f); piece(k.group, color, x, z, height);
  }
  const mobile = [CREAM, BLACK].map(color => { const g = k.live(new THREE.Group()); k.group.add(g); piece(g, color, 0, 0, 0.06); g.position.y = 0; k.fuse(g); return g; });
  k.box(k.group, 0.14, 0.06, 0.06, WOOD, AX, AY, AZ + 0.25);
  const clocks = [k.mat('#ff6a4a', 1.2), k.mat('#ff6a4b', 1.2)];
  clocks.forEach((m, i) => thin(k.box(k.group, 0.03, 0.02, 0.012, m, AX + (i ? 0.035 : -0.035), AY + 0.02, AZ + 0.282)));

  // Gramophone in the northeast corner: a cabinet, a spinning platter, an arm and a brass horn; with someone winding it,
  // it plays: the record spins and notes rise.
  const GX = 3.85, GZ = -4.1;
  const gramophone = k.point(n, GX, GZ + 0.24, 'gramophone', 0.5); // with its own name: that is how it plays (`sound.ts`)
  const music = new THREE.Group(); floorN.add(music);
  k.box(music, 0.5, 0.48, 0.46, DARK_WOOD, GX, 0, GZ);
  k.box(music, 0.54, 0.04, 0.5, k.polish(LIGHT_WOOD, 40), GX, 0.48, GZ);
  thin(k.box(music, 0.4, 0.3, 0.02, WOOD, GX, 0.08, GZ + 0.23));
  const plate = k.live(new THREE.Group()); plate.position.set(GX - 0.05, 0.53, GZ + 0.03); music.add(plate);
  thin(k.cyl(plate, 0.17, 0.17, 0.012, '#1a1414', 0, 0, 0, 16));
  thin(k.box(plate, 0.06, 0.016, 0.06, '#c4584f', 0.06, 0, 0));
  thin(k.cyl(music, 0.03, 0.03, 0.08, GOLD, GX + 0.17, 0.52, GZ - 0.12, 8));
  const armG = thin(k.box(music, 0.02, 0.02, 0.22, GOLD, GX + 0.09, 0.6, GZ - 0.05)); armG.rotation.y = 0.6;
  const horn = k.cyl(music, 0.22, 0.03, 0.42, k.polish(GOLD, 60, '#fff0c0'), 0, 0, 0, 14);
  horn.position.set(GX + 0.12, 0.92, GZ - 0.12); horn.rotation.set(-0.7, 0, 0.35);
  const mouth = thin(k.cyl(music, 0.2, 0.2, 0.01, '#2a1a12', 0, 0, 0, 14)); mouth.position.copy(horn.position).add(new THREE.Vector3(-0.07, 0.17, 0.13)); mouth.rotation.copy(horn.rotation);
  for (let i = 0; i < 3; i++) thin(k.cyl(music, 0.06, 0.06, 0.004, ['#c4584f', '#426879', '#a58045'][i], GX - 0.36, 0.005 + i * 0.006, GZ + 0.15 + i * 0.01, 12));
  const notes = particles(k, music, 5, {
    color: '#fff0b0', size: 0.05, life: 2, shine: true,
    pos: (q, u, t, out) => out.set(GX + 0.05 + (q[0] - 0.5) * 0.4 + Math.sin(t * 2.5 + q[1] * 6) * 0.08, 1.05 + u * 0.8, GZ + 0.2 + (q[2] - 0.5) * 0.3),
  });

  // Two who chat standing in front of the pendulum clock.
  k.couple(k.group, 'chat', [1.35, 3.75], [2.1, 3.75]);
  // By the west shelves, one takes out a book and gives it to the other, who leafs through it while the first one explains.
  const [book] = k.couple(k.group, 'lend', [-4.05, 1.55], [-4.05, 2.3]);
  book.carries = 'book';

  k.each(({ t, moving, end }) => {
    const live = moving && !end;
    // Chess: with both playing, one moves every 2.3 s (white and black in turn) and the clock switches sides.
    const playing = live && chess[0].use + chess[1].use > 0, turn = Math.floor(t / 2.3), u = (t % 2.3) / 2.3;
    mobile.forEach((g, i) => {
      const play = Math.floor(turn / 2) + i * 3, moves = playing && turn % 2 === i;
      const [x0, z0] = box(1 + (play * 3) % 6, i ? 5 - (play % 2) : 2 + (play % 2)), [x1, z1] = box(1 + ((play + 1) * 3) % 6, i ? 5 - ((play + 1) % 2) : 2 + ((play + 1) % 2));
      const k2 = moves ? THREE.MathUtils.smoothstep(u, 0.55, 0.8) : turn % 2 === i ? 0 : 1;
      g.position.set(THREE.MathUtils.lerp(x0, x1, k2), Math.sin(k2 * Math.PI) * 0.06, THREE.MathUtils.lerp(z0, z1, k2));
    });
    clocks.forEach((m, i) => { m.emissiveIntensity = playing ? (turn % 2 === i ? 1.8 : 0.15) : 0.4; });
    // Gramophone: it plays with someone next to it.
    const sound = live && gramophone.use > 0;
    plate.rotation.y = sound ? -t * 3.5 : 0;
    notes.visible = sound;
  });

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#fff0cf', '#5a4636', 1.5], night: ['#8a94c4', '#3e3430', 1.2], sun: { dir: [8, 7, 1], i: 2.2, moon: 0.45 } });
  const lamps = [-0.8, 0.8].map((x, i) => light.practice('#ffd98a', 3.2, x, 1.05, 0, { reach: 4.5, day: 0.25, emissive: [lampShades[i]] }));
  const foot = light.practice('#ffcf80', 3.0, -4.35, 1.45, 4.35, { reach: 5, day: 0.1, emissive: [floorLampShade] });
  const painting = light.practice('#ffe0a0', 1, 0, 2.3, -4.7, { day: 0.2, emissive: [paintingLamp], fake: true });
  const desk = light.practice('#ffd98a', 1, -0.75, 1.0, 4.6, { day: 0.15, emissive: [benchLamp], fake: true });
  const candles = light.practice('#ffb050', 1, 0, 1, 0, { day: 0.6, blink: 'candle', emissive: [tableFlame, sconceFlame], fake: true });
  flames(k, [tableCandle, ...deskCandles, ...sconceCandles], 0.05, 9);
  for (const l of lamps) {
    puddle(k, k.group, l.light.position.x, TABLE + 0.01, 0, 1.6, 1.4, '#ffd98a', 0.32, () => l.f);
    halo(k, k.group, l.light.position.x, TABLE + 0.26, 0, 0.28, '#ffe9a2', 0.4, () => l.f);
  }
  puddle(k, s, 4.0, 0.03, -4.0, 2.4, 2.2, '#ffcf80', 0.3, () => foot.f);
  halo(k, s, 4.45, 1.55, -4.55, 0.45, '#ffd98b', 0.45, () => foot.f);
  puddle(k, n, 0, 1.9, -4.9, 1.3, 1.1, '#ffe0a0', 0.32, () => painting.f).rotation.set(0, 0, 0);
  halo(k, n, 0, 2.38, -4.8, 0.2, '#ffe9a4', 0.4, () => painting.f);
  puddle(k, floorS, ex + 0.3, 0.805, -4.5, 0.9, 0.6, '#ffd98a', 0.38, () => desk.f);
  halo(k, floorS, ex + 0.45, 1.02, -4.6, 0.2, '#ffe9a5', 0.4, () => desk.f);
  halo(k, k.group, -1.15, TABLE + 0.2, 0.35, 0.12, '#ffb050', 0.55, () => candles.f);
  for (const dx of [-0.48, -0.38]) halo(k, floorS, ex + dx, 0.98, -4.7, 0.09, '#ffb050', 0.5, () => candles.f);
  for (const x of [-0.975, 0.975]) {
    halo(k, o, x, 2.02, -4.8, 0.14, '#ffb050', 0.55, () => candles.f);
    puddle(k, o, x, 2.05, -4.95, 0.6, 0.7, '#ffb050', 0.22, () => candles.f).rotation.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- life

  // Dust floating all over the room, more visible in the sun.
  particles(k, k.group, 26, {
    color: '#e6cd8b', size: 0.028, life: 16, shine: true,
    density: h => 0.35 + h.day * 0.65,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 7 + Math.sin(t * 0.21 + q[2] * 7) * 0.25, 0.6 + ((q[1] + u * 0.4) % 1) * 2, (q[2] - 0.5) * 7 + Math.cos(t * 0.17 + q[0] * 6) * 0.25),
  });
  // Moths circling the floor lamp at night.
  particles(k, s, 4, {
    color: '#fff0c8', size: 0.03, life: 7, shine: true,
    density: h => h.night,
    pos: (q, u, t, out) => {
      const a = u * Math.PI * 2 * (q[0] < 0.5 ? 1 : -1) + q[1] * 6;
      out.set(4.45 + Math.cos(a) * (0.3 + q[2] * 0.15), 1.6 + Math.sin(t * 2.3 + q[0] * 9) * 0.12, -4.4 + Math.sin(a) * (0.3 + q[2] * 0.15) * 0.6);
    },
  });

  k.each(({ t, moving, end }) => {
    const live = moving && !end;
    pendulum.rotation.z = live ? Math.sin(t * 2.6) * 0.16 : 0;
    balloon.rotation.y = live ? t * 0.15 : 0.8;
    // Every nine seconds a page turns, from right to left.
    const u = live ? Math.min(1, ((t % 9) - 7) / 1.2) : 0;
    page.rotation.z = u > 0 ? Math.PI * (u * u * (3 - 2 * u)) : 0;
    page.position.y = 0.04 + Math.sin(Math.max(0, u) * Math.PI) * 0.01;
  });

  // The wingback armchair: someone goes to read for a while (at the end of the list: with fast routines it goes first).
  k.sit(k.seat(armchair, 0, 0.58, 0.08, 0, 1, 0.3), ['read', 'read', 'doze']);

  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  detailsInSeats(k, 'library', seats.map(l => ({ l, backrest: [0.4, 0.26], table: [1.3, TABLE] })));
  return k.room('library', '#151b16', seats);
}
