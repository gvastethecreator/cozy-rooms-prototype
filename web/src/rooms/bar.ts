// Bar: a neighborhood tavern. A long bar with a mirrored back bar, lit bottles, beer taps and a fridge
// to the north; a street window, radiator, drinks board and jukebox to the east; door, clock, coat hook and piano to the south;
// barrels, darts (also for two), trophies and a high table to the west; a pinball machine in the northwest corner, a spot
// to toast at the west end of the bar and a pool table against the south wall (the long table is shorter on that
// side to make room for it). Each wall is built in its local frame (inner face at z = -5, the room toward
// +z), so tall things go down with their wall in all four rotations.
import * as THREE from 'three';
import {
  HEIGHT, Kit, Lights, random, puddle, exterior, thin, halo, flames, place, rock, particles, clock, texture, steam, window,
  type Place, type Room,
} from './common';
import { ROTATIONS, detailsInSeats, sign, frameOf, screen, display } from './pieces';
import { POOL } from '../characters3d/actions';

const WOOD = '#8a5232', DARK_WOOD = '#5c3222', LIGHT_WOOD = '#b8804c', BRASS = '#d9a640', CREAM = '#f2dfb8';
const WINE = '#8f2f3a', RED = '#c4473f', GREEN = '#3f7a5a', LIGHT_GREEN = '#6c9a72', NIGHT = '#2a1a20', PINK = '#ff5aa0', AMBER = '#f0a838';
const METAL = '#b8bcc4';

const canvas = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => new THREE.MeshLambertMaterial({ map: texture(w, h, paint) });

export function bar(): Room {
  const k = new Kit();
  const r = random(2203);

  // ---------------------------------------------------------------- floor and walls

  // Slate-colored encaustic tiles with faded rosettes (a cool background so the table and the characters stand out), grout lines, a cracked one and wear along the path
  // between the door (southeast) and the bar (north).
  k.floor(texture(160, 160, g => {
    const rr = random(77);
    const quarter = (cx: number, cy: number, sx: number, sy: number) => {
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) if (dx * dx + dy * dy <= 5) g.fillRect(cx + dx * sx, cy + dy * sy, 1, 1);
    };
    for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) {
      const x = i * 8, y = j * 8;
      g.fillStyle = ['#6e7488', '#686e82', '#72788c', '#6a7084'][Math.floor(rr() * 4)];
      g.fillRect(x, y, 8, 8);
      // Low-contrast pattern: with the CRT a strong design turns into noise behind the characters.
      g.fillStyle = rr() < 0.15 ? '#7a6e78' : '#80808e';
      quarter(x, y, 1, 1); quarter(x + 7, y, -1, 1); quarter(x, y + 7, 1, -1); quarter(x + 7, y + 7, -1, -1);
      g.fillStyle = '#8a8478'; g.fillRect(x + 3, y + 2, 2, 4); g.fillRect(x + 2, y + 3, 4, 2);
      g.fillStyle = 'rgba(40,40,56,0.3)'; g.fillRect(x, y + 7, 8, 1); g.fillRect(x + 7, y, 1, 8);
      if (rr() < 0.05) { g.fillStyle = 'rgba(70,40,30,0.55)'; for (let s = 0; s < 6; s++) g.fillRect(x + 1 + s, y + 1 + Math.floor(s * 0.8 + rr()), 1, 1); }
    }
    // Worn path from the door to the bar and glass and shoe marks in front of the bar.
    for (let s = 0; s < 260; s++) {
      const u = rr(), px = 134 - u * 70 + (rr() - 0.5) * 22, py = 158 - u * 130 + (rr() - 0.5) * 16;
      g.fillStyle = `rgba(150,130,110,${0.06 + rr() * 0.08})`; g.fillRect(px, py, 2 + rr() * 3, 2 + rr() * 2);
    }
    for (let s = 0; s < 40; s++) { g.fillStyle = 'rgba(60,50,50,0.18)'; g.beginPath(); g.arc(20 + rr() * 110, 14 + rr() * 12, 1 + rr() * 2.5, 0, Math.PI * 2); g.fill(); }
  }), '#4a2a20', 18);
  const m = k.outerWalls('#8a4230', '#3e2218');
  const walls = { n: frameOf(m.n, ROTATIONS.n), e: frameOf(m.e, ROTATIONS.e), s: frameOf(m.s, ROTATIONS.s), o: frameOf(m.o, ROTATIONS.o) };
  // The same frames on the floor: the low things that define the room (the bar, the pinball and jukebox bases, the piano,
  // the barrels) do not go down with their wall; the tall ones (mirror, shelves, backbox, arch) do.
  const ground = { n: frameOf(k.group, ROTATIONS.n), e: frameOf(k.group, ROTATIONS.e), s: frameOf(k.group, ROTATIONS.s), o: frameOf(k.group, ROTATIONS.o) };

  // Exposed brick above (with soot near the ceiling) over a wooden wainscot with panels and a rail.
  const brick = canvas(32, 16, g => {
    const rr = random(5);
    g.fillStyle = '#b88c6c'; g.fillRect(0, 0, 32, 16);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 32; x += 8) {
      g.fillStyle = ['#a8543c', '#9a4a34', '#b4603f', '#8e4430', '#a24e3a'][Math.floor(rr() * 5)];
      g.fillRect(x + 1, y + 1, 7, 3);
      if (rr() < 0.3) { g.fillStyle = 'rgba(255,220,180,0.18)'; g.fillRect(x + 2, y + 1, 3, 1); }
    }
  });
  if (brick.map) { brick.map.wrapS = brick.map.wrapT = THREE.RepeatWrapping; brick.map.repeat.set(6, 2.4); }
  for (const side of Object.values(walls)) {
    thin(k.box(side, 10, HEIGHT - 1.14, 0.02, brick, 0, 1.14, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 1.1, 0.03, DARK_WOOD, 0, 0, -4.985));
    for (let x = -4.55; x < 4.6; x += 0.91) thin(k.box(side, 0.7, 0.66, 0.025, WOOD, x + 0.455, 0.26, -4.965));
    k.box(side, 10, 0.07, 0.08, LIGHT_WOOD, 0, 1.08, -4.96);
  }

  // ---------------------------------------------------------------- long table and stools

  // The long table runs from z = -2.4 to 1.75: on the south side it leaves room for the pool table.
  const MZ0 = -0.325, MZH = 2.075;
  const board = (x: number, z: number, radio: number, h: number, y: number, mat: THREE.Material) => {
    const edge = new THREE.Shape();
    edge.moveTo(-x + radio, -z);
    edge.lineTo(x - radio, -z); edge.quadraticCurveTo(x, -z, x, -z + radio);
    edge.lineTo(x, z - radio); edge.quadraticCurveTo(x, z, x - radio, z);
    edge.lineTo(-x + radio, z); edge.quadraticCurveTo(-x, z, -x, z - radio);
    edge.lineTo(-x, -z + radio); edge.quadraticCurveTo(-x, -z, -x + radio, -z);
    const table = new THREE.Mesh(new THREE.ExtrudeGeometry(edge, { depth: h, bevelEnabled: false, curveSegments: 3 }), mat);
    table.rotation.x = -Math.PI / 2; table.position.set(0, y, MZ0);
    table.castShadow = table.receiveShadow = true;
    k.group.add(table);
  };
  board(2.85, MZH, 0.6, 0.1, 0.78, k.mat(DARK_WOOD));
  board(2.75, MZH - 0.1, 0.5, 0.04, 0.88, k.polish('#b0703f', 60, '#7a6050'));
  for (const x of [-1.6, 1.6]) {
    k.cyl(k.group, 0.1, 0.12, 0.78, NIGHT, x, 0, MZ0, 8);
    k.box(k.group, 0.14, 0.05, 2.2, NIGHT, x, 0, MZ0);
  }
  // Twelve: four on the south side, three at each end and two on the north one. A third north stool, in the middle of the
  // bar, was boxed in between its neighbors, the bar and the table, and could not get up to walk.
  const stools: Place[] = [];
  const S = 2.55, N = -3.2, END = 3.2;
  for (const [x, z] of [[-2.25, S], [-0.75, S], [0.75, S], [END, MZ0], [2.3, N], [-END, MZ0 - 1.3], [-2.3, N], [-END, MZ0],
    [2.25, S], [END, MZ0 + 1.3], [END, MZ0 - 1.3], [-END, MZ0 + 1.3]]) {
    k.cyl(k.group, 0.32, 0.3, 0.1, WINE, x, 0.5, z, 12);
    thin(k.cyl(k.group, 0.3, 0.3, 0.012, '#b04450', x, 0.6, z, 12));
    k.cyl(k.group, 0.05, 0.05, 0.5, NIGHT, x, 0, z, 6);
    k.cyl(k.group, 0.24, 0.26, 0.04, NIGHT, x, 0, z, 10);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 4, 14), k.mat(BRASS));
    hoop.rotation.x = Math.PI / 2; hoop.position.set(x, 0.24, z); k.group.add(hoop);
    // The ones at the ends face along the table; the ones on the sides face it.
    const tip = Math.abs(x) > 3;
    stools.push(place(x, 0.6, z, new THREE.Vector2(tip ? -Math.sign(x) : 0, tip ? 0 : -Math.sign(z))));
  }

  // On the table: a different drink in front of each stool, coasters, a candle in a jar, peanuts, cards and a menu.
  const Y = 0.92;
  const beer = k.mat('#e8a030', 0.25), foam = k.mat('#fff4dc', 0.1), glass = k.mat('#d8ecec', 0.15), wineTinto = k.mat('#9a2038', 0.15);
  const pints: [number, number][] = [];
  stools.forEach(({ pos }, i) => {
    const tip = Math.abs(pos.x) > 3, x = tip ? Math.sign(pos.x) * 2.4 : pos.x * 0.92, z = tip ? pos.z + 0.2 : pos.z - Math.sign(pos.z) * 1.18;
    thin(k.cyl(k.group, 0.08, 0.08, 0.008, [CREAM, RED, GREEN][i % 3], x, Y, z, 10));
    const type = i % 4;
    if (type === 0) { // pint of lager with foam
      thin(k.cyl(k.group, 0.05, 0.042, 0.15, beer, x, Y + 0.008, z, 10));
      thin(k.cyl(k.group, 0.052, 0.05, 0.03, foam, x, Y + 0.158, z, 10));
      pints.push([x, z]);
    } else if (type === 1) { // cocktail glass with a cherry
      thin(k.cyl(k.group, 0.04, 0.045, 0.008, glass, x, Y + 0.008, z, 8));
      thin(k.cyl(k.group, 0.008, 0.008, 0.08, glass, x, Y + 0.016, z, 5));
      thin(k.cyl(k.group, 0.075, 0.008, 0.07, k.mat('#ff7aa8', 0.35), x, Y + 0.096, z, 10));
      thin(k.box(k.group, 0.025, 0.025, 0.025, RED, x + 0.03, Y + 0.17, z));
    } else if (type === 2) { // glass of red wine
      thin(k.cyl(k.group, 0.04, 0.045, 0.008, glass, x, Y + 0.008, z, 8));
      thin(k.cyl(k.group, 0.008, 0.008, 0.08, glass, x, Y + 0.016, z, 5));
      thin(k.cyl(k.group, 0.05, 0.035, 0.08, wineTinto, x, Y + 0.096, z, 10));
    } else { // whisky on the rocks
      thin(k.cyl(k.group, 0.05, 0.046, 0.085, k.mat('#d88a2a', 0.3), x, Y + 0.008, z, 10));
      for (const [dx, dz] of [[-0.015, 0.01], [0.018, -0.012]]) thin(k.box(k.group, 0.03, 0.03, 0.03, '#f4fbff', x + dx, Y + 0.07, z + dz, dx * 20));
    }
  });
  // Candle in a red jar in the center.
  thin(k.cyl(k.group, 0.07, 0.065, 0.11, k.mat(RED, 0.4), 0, Y, 0, 10));
  const tableFlame = k.mat('#ffc060', 1.8);
  flames(k, [thin(k.box(k.group, 0.03, 0.06, 0.03, tableFlame, 0, Y + 0.12, 0))], 0.06, 11);
  // Peanuts, a scattered deck of cards, a tent menu and a bottle with a flower.
  thin(k.cyl(k.group, 0.13, 0.09, 0.06, '#d8c8a8', 0.6, Y, -0.45, 10));
  for (let i = 0; i < 7; i++) thin(k.box(k.group, 0.035, 0.03, 0.025, '#c08a4a', 0.6 + Math.sin(i * 2.4) * 0.06, Y + 0.05, -0.45 + Math.cos(i * 2.4) * 0.06, i));
  for (let i = 0; i < 5; i++) thin(k.box(k.group, 0.12, 0.006, 0.17, i === 4 ? RED : CREAM, -0.9 + i * 0.07 - (i === 4 ? 0.25 : 0), Y + i * 0.006, 0.55 + Math.sin(i) * 0.04, i * 0.35 - 0.4));
  for (const s of [-1, 1]) thin(k.box(k.group, 0.18, 0.16, 0.012, CREAM, 0.7, Y, 0.55 + s * 0.035, 0)).rotation.x = s * 0.22;
  thin(k.box(k.group, 0.14, 0.06, 0.015, RED, 0.7, Y + 0.08, 0.6));
  thin(k.cyl(k.group, 0.04, 0.05, 0.2, k.mat('#3f8a52', 0.3), -0.55, Y, -0.35, 8));
  thin(k.cyl(k.group, 0.014, 0.018, 0.08, k.mat('#3f8a52', 0.3), -0.55, Y + 0.2, -0.35, 6));
  const flower = new THREE.Group(); flower.position.set(-0.55, Y + 0.26, -0.35); k.group.add(flower);
  thin(k.box(flower, 0.012, 0.16, 0.012, '#5c754d', 0, 0, 0));
  thin(k.box(flower, 0.06, 0.05, 0.06, '#ffd36b', 0, 0.16, 0));
  rock(k, [flower], 0.05, 0.6);

  // Two enameled pendant lamps, with their ceiling rose; they sway slightly.
  const hangingShade = k.mat('#fff0c8', 1.6);
  const lamps = [-1.1, 1.1].map(lx => {
    const g = new THREE.Group(); g.position.set(lx, HEIGHT, 0);
    thin(k.cyl(g, 0.08, 0.08, 0.03, '#3a2a24', 0, -0.03, 0, 10));
    thin(k.box(g, 0.02, 1.05, 0.02, NIGHT, 0, -1.05, 0));
    k.cyl(g, 0.07, 0.07, 0.08, BRASS, 0, -1.12, 0, 8);
    k.cyl(g, 0.08, 0.36, 0.22, GREEN, 0, -1.34, 0, 14);
    thin(k.cyl(g, 0.3, 0.3, 0.02, CREAM, 0, -1.35, 0, 14));
    thin(k.box(g, 0.13, 0.08, 0.13, hangingShade, 0, -1.39, 0));
    k.group.add(g);
    return k.live(g);
  });

  // ---------------------------------------------------------------- north: bar and back bar

  const n = walls.n, nb = ground.n, X0 = 0.4;
  // Low back-bar cabinet with doors and a glass-front fridge to the east.
  k.box(nb, 5.0, 0.9, 0.45, DARK_WOOD, -0.2, 0, -4.77);
  for (let i = 0; i < 6; i++) {
    const x = -2.7 + 0.415 + i * 0.83;
    thin(k.box(nb, 0.7, 0.68, 0.02, WOOD, x, 0.11, -4.54));
    thin(k.box(nb, 0.03, 0.12, 0.03, BRASS, x + (i % 2 ? -0.28 : 0.28), 0.5, -4.52));
  }
  const cold = k.mat('#d8f0ff', 0.9);
  for (const dx of [-0.55, 0.55]) k.box(nb, 0.05, 0.9, 0.45, METAL, 2.92 + dx, 0, -4.77);
  k.box(nb, 1.15, 0.08, 0.45, METAL, 2.92, 0, -4.77);
  k.box(nb, 1.15, 0.06, 0.45, METAL, 2.92, 0.84, -4.77);
  thin(k.box(nb, 1.05, 0.76, 0.02, cold, 2.92, 0.08, -4.97));
  for (let f = 0; f < 2; f++) for (let i = 0; i < 7; i++) {
    const c = [GREEN, '#7a4a2a', '#c8a050'][(i + f) % 3];
    thin(k.cyl(nb, 0.035, 0.04, 0.22, c, 2.5 + i * 0.14, 0.1 + f * 0.36, -4.82, 6));
    thin(k.box(nb, 1.0, 0.02, 0.3, '#e8f0f4', 2.92, 0.08 + f * 0.36, -4.78));
  }
  const fridgeGlass = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.72), new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.18, depthWrite: false })));
  fridgeGlass.position.set(2.92, 0.44, -4.54); nb.add(fridgeGlass);
  for (const x of [2.42, 2.92, 3.42]) thin(k.box(nb, 0.04, 0.78, 0.03, METAL, x, 0.06, -4.54));
  k.box(nb, 6.3, 0.05, 0.5, k.polish(LIGHT_WOOD, 40), X0, 0.9, -4.76);
  // Brass-framed mirror behind the shelves.
  const mirror = new THREE.MeshPhongMaterial({ color: '#7a8a98', shininess: 110, specular: '#ffffff' });
  thin(k.box(n, 5.6, 1.36, 0.02, mirror, X0, 1.0, -4.985));
  for (const y of [0.97, 2.36]) k.box(n, 5.76, 0.06, 0.05, BRASS, X0, y, -4.97);
  for (const x of [X0 - 2.85, X0 + 2.85]) k.box(n, 0.06, 1.45, 0.05, BRASS, x, 0.97, -4.97);
  // Three shelves on brackets with an amber light strip under each.
  const strip = k.mat('#ffd890', 1.4);
  const panes = ['#e09030', '#3f8a52', '#d8ece4', '#9a2a3a', '#4a78c0', '#b06a2a', '#f0d060'].map(c => k.mat(c, 0.45));
  for (let f = 0; f < 3; f++) {
    const y = 1.12 + f * 0.42;
    k.box(n, 5.5, 0.04, 0.26, LIGHT_WOOD, X0, y, -4.86);
    for (const x of [X0 - 2.5, X0, X0 + 2.5]) thin(k.box(n, 0.04, 0.1, 0.2, BRASS, x, y - 0.1, -4.88));
    thin(k.box(n, 5.4, 0.015, 0.02, strip, X0, y - 0.02, -4.74));
    let x = X0 - 2.6;
    while (x < X0 + 2.55) {
      const type = Math.floor(r() * 4), mat = panes[Math.floor(r() * panes.length)], yb = y + 0.04;
      let width = 0.1;
      if (type === 0) { // wine: tall body and long neck
        thin(k.cyl(n, 0.045, 0.045, 0.2, mat, x, yb, -4.84, 8)); thin(k.cyl(n, 0.015, 0.03, 0.1, mat, x, yb + 0.2, -4.84, 6));
        width = 0.09;
      } else if (type === 1) { // whisky: square, with a stopper
        thin(k.box(n, 0.1, 0.18, 0.07, mat, x, yb, -4.84)); thin(k.cyl(n, 0.018, 0.018, 0.05, mat, x, yb + 0.18, -4.84, 6));
        thin(k.cyl(n, 0.022, 0.022, 0.02, DARK_WOOD, x, yb + 0.23, -4.84, 6));
        width = 0.1;
      } else if (type === 2) { // liqueur: tall and thin
        thin(k.cyl(n, 0.035, 0.04, 0.27, mat, x, yb, -4.84, 8)); thin(k.cyl(n, 0.012, 0.012, 0.05, mat, x, yb + 0.27, -4.84, 5));
        width = 0.08;
      } else { // round aperitif bottle
        thin(k.cyl(n, 0.06, 0.065, 0.13, mat, x, yb, -4.84, 10)); thin(k.cyl(n, 0.02, 0.04, 0.06, mat, x, yb + 0.13, -4.84, 6));
        width = 0.13;
      }
      if (r() < 0.55) thin(k.box(n, width * 0.7, 0.07, 0.01, r() < 0.5 ? CREAM : '#f4e8c8', x, yb + 0.04, -4.8));
      x += width + 0.035 + (r() < 0.08 ? 0.18 : 0);
    }
  }
  // Bottles in use close at hand on the edge of the back bar (in front of the bottom shelf): with the wall down, the bar
  // still has its bottles.
  for (let i = 0; i < 13; i++) {
    const x = X0 - 2.95 + i * 0.47 + Math.sin(i * 2.3) * 0.06, z = -4.62 + Math.cos(i * 1.7) * 0.04, mat = panes[(i * 3) % panes.length];
    if (i % 3 === 1) { thin(k.box(nb, 0.09, 0.17, 0.07, mat, x, 0.95, z)); thin(k.cyl(nb, 0.016, 0.016, 0.06, mat, x, 1.12, z, 6)); continue; }
    const height = 0.19 + (i % 4) * 0.025;
    thin(k.cyl(nb, 0.04, 0.045, height, mat, x, 0.95, z, 8)); thin(k.cyl(nb, 0.013, 0.028, 0.09, mat, x, 0.95 + height, z, 6));
  }
  // A pothos in a pot on the top shelf, trailing toward the mirror.
  thin(k.cyl(n, 0.09, 0.07, 0.12, '#b07a4c', X0 + 2.55, 1.98, -4.84, 8));
  const pothos = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.position.set(X0 + 2.5 + i * 0.07, 2.08, -4.8 + (i % 2) * 0.04); n.add(p);
    for (let j = 0; j < 4 + i * 2; j++) thin(k.box(p, 0.07, 0.06, 0.03, j % 2 ? LIGHT_GREEN : GREEN, Math.sin(j * 1.3) * 0.03, -0.06 - j * 0.09, 0));
    return p;
  });
  rock(k, pothos, 0.05, 0.5, 'x');
  // Neon sign over the mirror.
  const neon = k.mat(PINK, 1.7);
  sign(k, n, 'BAR', X0, 2.96, -4.93, 0.076, neon, NIGHT);
  // An old beer tin sign on the left and photos on the right.
  k.box(n, 0.8, 0.6, 0.03, '#3a2418', -3.9, 1.45, -4.98);
  thin(k.box(n, 0.72, 0.52, 0.035, canvas(18, 13, g => {
    g.fillStyle = '#e8c070'; g.fillRect(0, 0, 18, 13);
    g.fillStyle = '#b13e53'; g.fillRect(0, 0, 18, 3); g.fillRect(0, 11, 18, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(6, 4, 6, 2);
    g.fillStyle = '#d88a2a'; g.fillRect(6, 6, 6, 5);
    g.fillStyle = '#5a3020'; g.fillRect(12, 7, 2, 1); g.fillRect(13, 7, 1, 3); g.fillRect(12, 9, 2, 1);
  }), -3.9, 1.49, -4.975));
  // A TV up high over the tin sign, off until someone attaches a file. Its colors are already on this wall: no extra draw calls.
  k.box(n, 0.74, 0.5, 0.1, DARK_WOOD, -3.9, 2.18, -4.94);
  k.box(n, 0.64, 0.4, 0.02, NIGHT, -3.9, 2.23, -4.88);
  display(k, n, 0.62, 0.38, -3.9, 2.43, -4.866, { glow: true, bg: '#101418', ink: CREAM });
  for (const [x, y, c] of [[4.15, 1.6, '#9fb7d8'], [4.55, 1.85, '#c9932f'], [4.3, 2.2, '#6c9a72']] as const) {
    k.box(n, 0.3, 0.36, 0.03, DARK_WOOD, x, y, -4.98);
    thin(k.box(n, 0.22, 0.28, 0.035, c, x, y + 0.04, -4.975));
  }

  // Bar: paneled front, brass footrest and a polished top.
  const ZB = -3.95;
  k.point(nb, X0 + 3.2, ZB, 'drink'); // at the end of the bar: the stools hide the front
  k.drink = 'tumbler';
  k.box(nb, 6.4, 0.98, 0.5, DARK_WOOD, X0, 0, ZB);
  for (let i = 0; i < 7; i++) {
    const x = X0 - 3.2 + 0.457 * (2 * i + 1);
    thin(k.box(nb, 0.76, 0.6, 0.02, WOOD, x, 0.24, ZB + 0.26));
    thin(k.box(nb, 0.66, 0.5, 0.025, '#9a5e38', x, 0.29, ZB + 0.265));
  }
  const footrest = k.cyl(nb, 0.025, 0.025, 6.2, BRASS, X0, 0, ZB + 0.34, 8);
  footrest.rotation.z = Math.PI / 2; footrest.position.y = 0.2;
  for (let x = X0 - 3; x <= X0 + 3.05; x += 1.5) thin(k.box(nb, 0.03, 0.03, 0.1, BRASS, x, 0.19, ZB + 0.29));
  k.box(nb, 6.55, 0.07, 0.66, k.polish('#a8683f', 60, '#7a6050'), X0, 0.98, ZB + 0.02);
  const YB = 1.05;
  // Tap tower with three handles and a drip tray; a pint pours by itself.
  const XC = 1.2, ZC = -4.12;
  k.cyl(nb, 0.05, 0.06, 0.38, BRASS, XC, YB, ZC, 10);
  k.box(nb, 0.66, 0.08, 0.08, BRASS, XC, YB + 0.33, ZC);
  k.box(nb, 0.66, 0.03, 0.18, '#3a3a40', XC, YB, ZC + 0.02);
  const handles = [NIGHT, CREAM, RED].map((c, i) => {
    const x = XC - 0.24 + i * 0.24;
    thin(k.box(nb, 0.04, 0.07, 0.05, BRASS, x, YB + 0.27, ZC + 0.05));
    const p = new THREE.Group(); p.position.set(x, YB + 0.41, ZC + 0.02); nb.add(p);
    thin(k.box(p, 0.045, 0.18, 0.045, c, 0, 0, 0));
    return k.live(p);
  });
  const tumbler = k.effect(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.043, 0.16, 10), new THREE.MeshBasicMaterial({ color: '#e8f6f6', transparent: true, opacity: 0.28, depthWrite: false })));
  tumbler.position.set(XC, YB + 0.11, ZC + 0.06); nb.add(k.live(tumbler));
  const level = k.live(thin(k.cyl(nb, 0.044, 0.04, 0.14, beer, XC, YB + 0.03, ZC + 0.06, 10)));
  const crown = k.live(thin(k.cyl(nb, 0.046, 0.046, 0.025, foam, XC, YB + 0.17, ZC + 0.06, 10)));
  const jet = k.live(thin(k.box(nb, 0.014, 0.12, 0.014, k.mat('#ffc050', 0.5), XC, YB + 0.13, ZC + 0.06)));
  // Brass cash register with a green display.
  const XR = -2.2;
  k.box(nb, 0.46, 0.22, 0.38, k.polish('#b8863a', 50), XR, YB, -4.0);
  k.box(nb, 0.46, 0.12, 0.2, '#8a6028', XR, YB + 0.22, -4.08).rotation.x = -0.35;
  for (let i = 0; i < 8; i++) thin(k.box(nb, 0.035, 0.02, 0.035, CREAM, XR - 0.15 + (i % 4) * 0.1, YB + 0.28, -4.02 - Math.floor(i / 4) * 0.06));
  k.box(nb, 0.2, 0.1, 0.06, '#8a6028', XR, YB + 0.34, -4.17);
  thin(k.box(nb, 0.16, 0.06, 0.02, k.mat('#7aff9a', 1.0), XR, YB + 0.36, -4.13));
  // Lemons, upturned glasses on the mat, a shaker, a tip jar and a steaming coffee.
  thin(k.cyl(nb, 0.15, 0.1, 0.07, '#e8e0d0', -1.4, YB, -3.92, 10));
  for (let i = 0; i < 5; i++) thin(k.box(nb, 0.06, 0.05, 0.05, i === 4 ? '#7ab03a' : '#f0d040', -1.4 + Math.sin(i * 1.3) * 0.06, YB + 0.06, -3.92 + Math.cos(i * 1.3) * 0.05, i));
  thin(k.box(nb, 0.5, 0.012, 0.28, '#2a2a30', -0.6, YB, -3.95));
  for (let i = 0; i < 6; i++) thin(k.cyl(nb, 0.042, 0.05, 0.11, glass, -0.78 + (i % 3) * 0.17, YB + 0.012, -4.02 + Math.floor(i / 3) * 0.13, 8));
  thin(k.cyl(nb, 0.045, 0.04, 0.18, METAL, 0.25, YB, -3.88, 8));
  thin(k.cyl(nb, 0.03, 0.045, 0.06, METAL, 0.25, YB + 0.18, -3.88, 8));
  thin(k.cyl(nb, 0.02, 0.03, 0.05, METAL, 0.42, YB, -3.84, 6));
  thin(k.cyl(nb, 0.06, 0.06, 0.13, glass, 2.3, YB, -3.9, 8));
  for (let i = 0; i < 3; i++) thin(k.box(nb, 0.06, 0.03, 0.04, '#7ab07a', 2.3 + (i - 1) * 0.02, YB + 0.03 + i * 0.03, -3.9, i));
  thin(k.cyl(nb, 0.07, 0.07, 0.01, CREAM, 3.2, YB, -3.85, 10));
  thin(k.cyl(nb, 0.045, 0.038, 0.07, CREAM, 3.2, YB + 0.01, -3.85, 10));
  thin(k.box(nb, 0.02, 0.04, 0.02, CREAM, 3.255, YB + 0.03, -3.85));
  steam(k, nb, 3.2, YB + 0.1, -3.85, 4);
  thin(k.box(nb, 0.5, 0.012, 0.16, CREAM, 3.0, YB, -4.18, 0.2));

  // Two who toast at the west end of the bar, face to face, between the pinball and the north stool: they are
  // close to three stools (at the east end, far from everyone, they almost never met).
  k.couple(n, 'toast', [-3.05, -3.3], [-3.05, -2.6]);

  // Pinball in the northwest corner, between the barrels and the end of the bar: legs, a tilted playfield
  // under the glass, bumpers that light up, two flippers, the ball and the backbox with its art and the score. Bigger
  // than a real one and with a tall backbox: from view 1 it is far away and seen from behind, and a small one did not read.
  const PX = -3.74, PZ0 = -3.5, PZ1 = -4.72, PW = 0.8, PL = PZ0 - PZ1;
  const flipper = k.point(nb, PX, PZ0, 'pinball', 0.45);
  for (const sx of [-1, 1]) for (const [z, height] of [[PZ0 - 0.06, 0.62], [PZ1 + 0.06, 0.68]] as const) {
    k.box(nb, 0.05, height, 0.05, NIGHT, PX + sx * (PW / 2 - 0.05), 0, z);
    thin(k.box(nb, 0.09, 0.03, 0.09, METAL, PX + sx * (PW / 2 - 0.05), 0, z));
  }
  const tableFlipper = new THREE.Group(); tableFlipper.position.set(PX, 0.62, (PZ0 + PZ1) / 2); tableFlipper.rotation.x = -0.1; nb.add(tableFlipper);
  k.box(tableFlipper, PW, 0.24, PL, RED, 0, 0, 0);
  for (const sx of [-1, 1]) thin(k.box(tableFlipper, 0.02, 0.18, PL - 0.06, k.mat(AMBER, 0.5), sx * (PW / 2 + 0.006), 0.03, 0));
  thin(k.box(tableFlipper, PW - 0.06, 0.012, PL - 0.06, new THREE.MeshLambertMaterial({ map: texture(20, 34, g => {
    g.fillStyle = '#1a2450'; g.fillRect(0, 0, 20, 34);
    g.fillStyle = '#2c3a78'; for (let y = 0; y < 34; y += 6) g.fillRect(0, y, 20, 3);
    g.fillStyle = '#ffcd75'; g.fillRect(2, 26, 1, 5); g.fillRect(17, 26, 1, 5); g.fillRect(3, 30, 4, 1); g.fillRect(13, 30, 4, 1);
    g.fillStyle = '#ff5aa0'; g.fillRect(4, 21, 2, 4); g.fillRect(14, 21, 2, 4);
    g.fillStyle = '#73eff7'; for (const [x, y] of [[4, 4], [9, 3], [15, 5], [9, 14]] as const) g.fillRect(x, y, 2, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(18, 2, 1, 30);
  }) }), 0, 0.24, 0));
  const mushrooms = k.mat(PINK, 0.4);
  for (const [x, z] of [[-0.12, -0.18], [0.12, -0.2], [0, -0.05]]) {
    thin(k.cyl(tableFlipper, 0.045, 0.05, 0.05, CREAM, x, 0.25, z, 10));
    thin(k.cyl(tableFlipper, 0.05, 0.05, 0.02, mushrooms, x, 0.3, z, 10));
  }
  const glassFlipper = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.04, PL - 0.04), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.12, depthWrite: false })));
  glassFlipper.rotation.x = -Math.PI / 2; glassFlipper.position.y = 0.33; tableFlipper.add(glassFlipper);
  const palettes = [-1, 1].map(sx => {
    const g = new THREE.Group(); g.position.set(sx * 0.1, 0.27, PL / 2 - 0.16); tableFlipper.add(k.live(g));
    thin(k.box(g, 0.11, 0.025, 0.03, CREAM, -sx * 0.05, -0.012, 0));
    return g;
  });
  const ball = k.live(thin(k.cyl(tableFlipper, 0.022, 0.022, 0.03, k.polish(METAL, 90, '#ffffff'), 0, 0.26, 0, 8)));
  for (const sx of [-1, 1]) thin(k.box(tableFlipper, 0.04, 0.04, 0.03, BRASS, sx * 0.2, 0.06, PL / 2 + 0.01));
  k.box(tableFlipper, 0.12, 0.05, 0.04, BRASS, 0.24, -0.05, PL / 2 + 0.02); // the plunger
  // Backbox: a tall box at the back with the lit art and the score that climbs while someone plays.
  k.box(n, PW, 0.08, 0.16, NIGHT, PX, 0.92, PZ1 + 0.08);
  k.box(n, PW + 0.04, 1.0, 0.18, RED, PX, 1.0, PZ1 + 0.09);
  for (const sx of [-1, 1]) thin(k.box(n, 0.025, 0.96, 0.03, k.mat(AMBER, 0.5), PX + sx * (PW / 2 + 0.02), 1.02, PZ1 + 0.18));
  const headCanvas = document.createElement('canvas'); headCanvas.width = 24; headCanvas.height = 28;
  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.magFilter = headTex.minFilter = THREE.NearestFilter; headTex.colorSpace = THREE.SRGBColorSpace; headTex.generateMipmaps = false;
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const paintHead = (points: number, flash: boolean) => {
    const g = headCanvas.getContext('2d')!;
    g.fillStyle = '#2a1030'; g.fillRect(0, 0, 24, 28);
    g.fillStyle = flash ? '#ffcd75' : '#ff5aa0';
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 - Math.PI / 2; g.fillRect(Math.round(12 + Math.cos(a) * 6) - 1, Math.round(10 + Math.sin(a) * 6) - 1, 3, 3); }
    g.fillRect(10, 8, 5, 5);
    g.fillStyle = '#73eff7'; g.fillRect(2, 2, 2, 2); g.fillRect(20, 3, 2, 2); g.fillRect(3, 16, 1, 1); g.fillRect(20, 15, 1, 1);
    g.fillStyle = '#0a0a12'; g.fillRect(1, 20, 22, 7);
    String(points % 100000).padStart(5, '0').split('').forEach((d, i) => {
      [...DIGITS[Number(d)]].forEach((b, j) => { if (b === '1') { g.fillStyle = '#ff8a3a'; g.fillRect(2 + i * 4 + (j % 3), 21 + Math.floor(j / 3), 1, 1); } });
    });
    headTex.needsUpdate = true;
  };
  const head = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.06, 0.9), screen(headTex));
  head.position.set(PX, 1.5, PZ1 + 0.185); n.add(head);
  let score = 31250;
  paintHead(score, false);
  // The backbox tints the wall and the floor; stronger while someone plays.
  halo(k, n, PX, 1.5, PZ1 + 0.4, 0.6, PINK, 0.28, () => (flipper.use ? 1 : 0.55));
  puddle(k, nb, PX, 0.012, PZ0 + 0.1, 0.9, 0.9, PINK, 0.2, () => (flipper.use ? 1 : 0.5));

  // ---------------------------------------------------------------- east: window, radiator, board and jukebox

  const e = walls.e, eb = ground.e;
  window(k, e, { x: -2.4, z: -4.99, rotation: 0, base: 1.2, width: 1.8, height: 1.45, frame: '#4a2c1e', landscape: 'city', beam: 1.25, curtains: WINE, leaves: [3, 2] });
  thin(k.cyl(e, 0.07, 0.06, 0.1, '#b07a4c', -3.0, 1.2, -4.85, 8));
  const cactus = [0, 1].map(i => thin(k.box(e, 0.05, 0.14 - i * 0.04, 0.05, LIGHT_GREEN, -3.0 + i * 0.05, 1.3, -4.85)));
  rock(k, cactus, 0.02, 0.5);
  thin(k.cyl(e, 0.035, 0.04, 0.22, k.mat('#3f8a52', 0.3), -1.8, 1.2, -4.85, 6));
  // Cast-iron radiator painted cream under the window.
  for (let i = 0; i < 11; i++) thin(k.box(eb, 0.07, 0.6, 0.12, '#d8c8b0', -3.0 + i * 0.12, 0.2, -4.86));
  k.box(eb, 1.36, 0.05, 0.14, '#c8b8a0', -2.4, 0.16, -4.86);
  k.box(eb, 1.36, 0.05, 0.14, '#c8b8a0', -2.4, 0.8, -4.86);
  // Drinks board with a frame and a chalk ledge.
  k.box(e, 1.4, 1.05, 0.04, DARK_WOOD, 0.6, 1.35, -4.98);
  thin(k.box(e, 1.28, 0.93, 0.045, canvas(64, 46, g => {
    const rr = random(9);
    g.fillStyle = '#26352e'; g.fillRect(0, 0, 64, 46);
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 12; i++) g.fillRect(rr() * 60, rr() * 42, 6 + rr() * 10, 3);
    g.fillStyle = '#f0ece0'; g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.fillText('DRINKS', 32, 10);
    g.fillRect(14, 12, 36, 1);
    for (let i = 0; i < 6; i++) {
      const y = 17 + i * 4.5;
      g.fillStyle = i % 2 ? '#f0ece0' : '#ffd890'; g.fillRect(5, y, 14 + rr() * 16, 1);
      g.fillStyle = '#f0ece0'; for (let x = 38; x < 52; x += 3) g.fillRect(x, y, 1, 1);
      g.fillStyle = '#ff9ac0'; g.fillRect(53, y, 6, 1);
    }
    g.strokeStyle = '#f0ece0'; g.beginPath(); g.moveTo(48, 38); g.lineTo(58, 38); g.lineTo(53, 42); g.closePath(); g.stroke();
    g.fillRect(53, 42, 1, 3);
  }), 0.6, 1.41, -4.975));
  k.box(e, 1.3, 0.04, 0.08, DARK_WOOD, 0.6, 1.33, -4.94);
  for (const [x, c] of [[0.2, CREAM], [0.32, '#ff9ac0'], [0.9, '#ffd890']] as const) thin(k.box(e, 0.07, 0.02, 0.02, c, x, 1.37, -4.93));
  // Jukebox: a wooden cabinet with an arch of changing lights, bubble tubes and a spinning record.
  const JX = 2.6, JZ = -4.68;
  k.point(e, JX, JZ, 'hands');
  k.box(e, 1.0, 1.1, 0.62, '#6a2c24', JX, 0, JZ);
  const arc = k.cyl(e, 0.5, 0.5, 0.62, '#6a2c24', 0, 0, 0, 18); arc.rotation.x = Math.PI / 2; arc.position.set(JX, 1.1, JZ);
  const chrome = new THREE.MeshPhongMaterial({ color: '#d8dce4', shininess: 90, specular: '#ffffff' });
  const jukeboxColors = [PINK, AMBER, '#5ee8e0', '#8aff7a'];
  const tubes = jukeboxColors.map(c => k.mat(c, 1.2));
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const segs = thin(k.box(e, 0.08, 0.16, 0.05, tubes[i % 4], JX + Math.cos(a) * 0.42, 1.1 + Math.sin(a) * 0.42, JZ + 0.3));
    segs.rotation.z = a - Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    thin(k.box(e, 0.08, 1.0, 0.05, tubes[s < 0 ? 0 : 1], JX + s * 0.42, 0.1, JZ + 0.3));
    k.box(e, 0.05, 1.12, 0.06, chrome, JX + s * 0.49, 0, JZ + 0.3);
  }
  thin(k.box(e, 0.62, 0.34, 0.03, k.mat('#ffe0b0', 0.5), JX, 0.98, JZ + 0.31));
  const disc = k.live(new THREE.Group()); disc.position.set(JX, 1.15, JZ + 0.33); e.add(disc);
  const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 16), k.mat('#141018'));
  vinyl.rotation.x = Math.PI / 2; vinyl.castShadow = false; disc.add(vinyl);
  const stamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.012), k.mat(PINK, 0.6));
  stamp.position.set(0.03, 0, 0.004); disc.add(stamp);
  for (let i = 0; i < 10; i++) thin(k.box(e, 0.04, 0.025, 0.02, CREAM, JX - 0.23 + (i % 5) * 0.115, 0.8 + Math.floor(i / 5) * 0.06, JZ + 0.315));
  for (let i = 0; i < 6; i++) thin(k.box(e, 0.6, 0.025, 0.02, '#3a1a18', JX, 0.18 + i * 0.08, JZ + 0.315));
  k.box(e, 1.04, 0.06, 0.66, chrome, JX, 1.1, JZ);
  particles(k, e, 12, {
    color: '#fff0d0', size: 0.03, life: 2.2, shine: true,
    pos: (q, u, _t, out) => out.set(JX + (q[0] < 0.5 ? -0.42 : 0.42), 0.12 + u * 0.95, JZ + 0.33),
  });
  // Neon sign with a beer mug over the jukebox.
  const amberNeon = k.mat('#ffc050', 1.6), whiteNeon = k.mat('#fff4dc', 1.4);
  k.box(e, 0.62, 0.62, 0.03, NIGHT, JX, 2.05, -4.98);
  for (const [x, y, w, h, mat] of [[-0.14, 0.1, 0.03, 0.36, amberNeon], [0.1, 0.1, 0.03, 0.36, amberNeon], [-0.02, 0.1, 0.27, 0.03, amberNeon], [-0.02, 0.43, 0.3, 0.03, whiteNeon], [-0.08, 0.47, 0.06, 0.06, whiteNeon], [0.04, 0.48, 0.07, 0.05, whiteNeon], [0.17, 0.2, 0.03, 0.18, amberNeon], [0.15, 0.36, 0.06, 0.03, amberNeon], [0.15, 0.2, 0.06, 0.03, amberNeon]] as const)
    thin(k.box(e, w, h, 0.03, mat, JX + x, 2.05 + y, -4.95));

  // ---------------------------------------------------------------- south: door, clock, coat hook, posters and piano

  const s = walls.s, sb = ground.s;
  const XP = -3.3;
  k.box(s, 1.3, 2.4, 0.08, '#4a2c1e', XP, 0, -4.97);
  k.box(s, 1.08, 2.24, 0.06, WOOD, XP, 0, -4.92);
  thin(k.box(s, 0.86, 0.8, 0.03, LIGHT_WOOD, XP, 0.2, -4.88));
  const doorSky = new THREE.MeshBasicMaterial();
  thin(k.box(s, 0.8, 1.0, 0.02, doorSky, XP, 1.1, -4.885));
  for (const x of [-0.13, 0.13]) thin(k.box(s, 0.03, 1.0, 0.04, WOOD, XP + x, 1.1, -4.88));
  thin(k.box(s, 0.8, 0.03, 0.04, WOOD, XP, 1.6, -4.88));
  thin(k.box(s, 0.06, 0.3, 0.05, BRASS, XP + 0.42, 0.95, -4.86));
  k.box(sb, 1.1, 0.025, 0.6, '#5a3a2a', XP, 0, -4.55);
  const greenNeon = k.mat('#7affb0', 1.6);
  sign(k, s, 'OPEN', XP, 1.95, -4.83, 0.04, greenNeon, '#1a1418');
  clock(k, s, XP, 2.72, -4.99, 0, 0.2, CREAM, NIGHT);
  // Coat hook with a coat, a hat and a swaying scarf.
  thin(k.box(s, 0.8, 0.07, 0.04, DARK_WOOD, -1.85, 1.78, -4.97));
  for (const dx of [-0.25, 0, 0.25]) thin(k.box(s, 0.03, 0.03, 0.09, BRASS, -1.85 + dx, 1.76, -4.91));
  k.box(s, 0.36, 0.8, 0.14, '#46608a', -2.1, 0.98, -4.86);
  thin(k.cyl(s, 0.15, 0.15, 0.02, '#3a2a24', -1.85, 1.82, -4.88, 12));
  thin(k.cyl(s, 0.09, 0.1, 0.1, '#3a2a24', -1.85, 1.84, -4.88, 10));
  const scarf = new THREE.Group(); scarf.position.set(-1.6, 1.76, -4.88); s.add(scarf);
  thin(k.box(scarf, 0.1, 0.62, 0.04, '#c9932f', 0, -0.62, 0));
  thin(k.box(scarf, 0.1, 0.03, 0.045, RED, 0, -0.45, 0));
  rock(k, [scarf], 0.05, 0.5, 'x');
  // Two framed concert posters and a sconce between them.
  const signs: [number, number, THREE.Material][] = [
    [-0.45, 1.75, canvas(10, 14, g => { g.fillStyle = '#ffcd75'; g.fillRect(0, 0, 10, 14); g.fillStyle = '#1a1c2c'; g.fillRect(4, 3, 2, 7); g.fillRect(3, 9, 4, 2); g.fillRect(6, 3, 2, 1); g.fillStyle = '#b13e53'; g.fillRect(1, 12, 8, 1); })],
    [0.75, 1.75, canvas(10, 14, g => { g.fillStyle = '#29366f'; g.fillRect(0, 0, 10, 14); g.fillStyle = '#ef7d57'; g.beginPath(); g.arc(5, 5, 3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f4f4f4'; g.fillRect(1, 10, 8, 1); g.fillRect(2, 12, 6, 1); })],
  ];
  for (const [x, y, mat] of signs) {
    k.box(s, 0.62, 0.84, 0.03, '#2a1a20', x, y - 0.42, -4.98);
    thin(k.box(s, 0.54, 0.76, 0.035, mat, x, y - 0.38, -4.975));
  }
  const sconce = k.mat('#ffd9a0', 1.2);
  thin(k.box(s, 0.08, 0.14, 0.04, BRASS, 0.15, 1.95, -4.98));
  thin(k.cyl(s, 0.08, 0.12, 0.16, sconce, 0.15, 2.0, -4.86, 10));
  // Upright piano with the lid open, sheet music, a banker's lamp, a photo and a forgotten whisky.
  const XPi = 2.5;
  const lustre = k.polish('#3a2026', 70, '#8a7070');
  k.box(sb, 1.5, 1.25, 0.5, lustre, XPi, 0, -4.73);
  k.box(sb, 1.56, 0.05, 0.56, lustre, XPi, 1.25, -4.73);
  k.box(sb, 1.46, 0.1, 0.26, lustre, XPi, 0.66, -4.36);
  thin(k.box(sb, 1.36, 0.025, 0.15, canvas(52, 4, g => {
    g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, 52, 4);
    g.fillStyle = '#1a1418'; for (let i = 0; i < 52; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) g.fillRect(i * 1 + 0.5, 0, 0.6, 2.4);
  }), XPi, 0.76, -4.33));
  for (const x of [-0.7, 0.7]) k.box(sb, 0.06, 0.66, 0.3, lustre, XPi + x, 0, -4.35);
  thin(k.box(sb, 0.5, 0.32, 0.02, CREAM, XPi, 0.96, -4.47)).rotation.x = -0.25;
  for (const x of [-0.08, 0, 0.08]) thin(k.box(sb, 0.04, 0.03, 0.06, BRASS, XPi + x, 0.04, -4.45));
  const bronze = '#c9932f', bankerShade = k.mat('#7ad0a0', 1.1);
  thin(k.cyl(sb, 0.08, 0.09, 0.03, bronze, XPi - 0.45, 1.3, -4.75, 10));
  thin(k.box(sb, 0.025, 0.24, 0.025, bronze, XPi - 0.45, 1.33, -4.75));
  thin(k.box(sb, 0.36, 0.1, 0.16, bankerShade, XPi - 0.45, 1.55, -4.7)).rotation.x = 0.25;
  k.box(sb, 0.26, 0.3, 0.03, LIGHT_WOOD, XPi + 0.2, 1.3, -4.86).rotation.x = -0.12;
  thin(k.box(sb, 0.2, 0.24, 0.035, '#9fb7d8', XPi + 0.2, 1.33, -4.855)).rotation.x = -0.12;
  thin(k.cyl(sb, 0.045, 0.04, 0.08, k.mat('#d88a2a', 0.3), XPi + 0.5, 1.3, -4.62, 8));
  for (let i = 0; i < 3; i++) thin(k.box(sb, 0.34, 0.012, 0.24, i === 1 ? CREAM : '#e8dcc4', XPi - 0.05 + i * 0.02, 1.3 + i * 0.012, -4.62, i * 0.1 - 0.1));

  // ---------------------------------------------------------------- pool, against the south wall

  // Pool table between the piano and the door, for two: turned legs, green cloth, wooden rails, six pockets and
  // the balls. They play from the ends, taking turns (the west end shoots first): the cue ball crosses the table
  // with each shot and a colored ball goes into a pocket; on the next shot it returns to its place. It is in the room (not on the
  // wall): it shows in all four views, and it is lower than the people seated on the south stools. It is
  // almost the size of a 7-foot table (2.2 × 1.25): a smaller one, next to the characters, read as a coffee table.
  const QX = 0.45, QZ = 4.15, QL = 2.2, QW = 1.25, QY = 0.78, E = QL / 1.8;
  const pool = k.couple(k.group, 'pool', [QX - QL / 2 - 0.5, QZ], [QX + QL / 2 + 0.5, QZ], [QX, QZ]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.cyl(k.group, 0.08, 0.06, QY - 0.18, DARK_WOOD, QX + sx * (QL / 2 - 0.16), 0, QZ + sz * (QW / 2 - 0.16), 8);
    thin(k.cyl(k.group, 0.1, 0.1, 0.05, WOOD, QX + sx * (QL / 2 - 0.16), 0, QZ + sz * (QW / 2 - 0.16), 8));
  }
  k.box(k.group, QL - 0.04, 0.16, QW - 0.04, DARK_WOOD, QX, QY - 0.16, QZ);
  thin(k.box(k.group, QL - 0.14, 0.02, QW - 0.14, '#2f7a52', QX, QY - 0.01, QZ));
  for (const sz of [-1, 1]) k.box(k.group, QL, 0.06, 0.08, WOOD, QX, QY - 0.02, QZ + sz * (QW / 2 - 0.04));
  for (const sx of [-1, 1]) k.box(k.group, 0.08, 0.06, QW - 0.16, WOOD, QX + sx * (QL / 2 - 0.04), QY - 0.02, QZ);
  for (const sz of [-1, 1]) thin(k.box(k.group, QL - 0.18, 0.012, 0.012, BRASS, QX, QY + 0.04, QZ + sz * (QW / 2 - 0.006)));
  const pockets: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([sx, sz]) => [sx * (QL / 2 - 0.07), sz * (QW / 2 - 0.07)]);
  for (const [x, z] of pockets) thin(k.cyl(k.group, 0.05, 0.05, 0.012, '#141014', QX + x, QY + 0.035, QZ + z, 10));
  // The balls in a single mesh: the cue ball and seven colored ones.
  const COLORS_POOL = ['#f8f4ea', '#f2c240', '#3b5dc9', '#c4473f', '#7a3fa0', '#ef8a3a', '#3f8a52', '#1a1418'];
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshLambertMaterial(), COLORS_POOL.length);
  COLORS_POOL.forEach((c, i) => balls.setColorAt(i, new THREE.Color(c)));
  balls.receiveShadow = true; balls.frustumCulled = false; k.group.add(k.live(balls));
  const REST: [number, number][] = [[-0.55 * E, 0], [0.3 * E, 0], [0.3 * E + 0.06, -0.036], [0.3 * E + 0.06, 0.036], [0.3 * E + 0.12, -0.072], [0.3 * E + 0.12, 0], [0.3 * E + 0.12, 0.072], [-0.15 * E, 0.32]];
  const mBall = new THREE.Matrix4(), qBall = new THREE.Quaternion(), vBall = new THREE.Vector3(), eBall = new THREE.Vector3();
  const putBall = (i: number, x: number, z: number, scale = 1) => balls.setMatrixAt(i, mBall.compose(vBall.set(QX + x, QY + 0.032 + 0.005, QZ + z), qBall, eBall.setScalar(Math.max(0.001, scale))));
  k.each(({ t, moving, end }) => {
    const since = pool[0].since, playing = moving && !end && pool[0].use + pool[1].use > 0 && since !== undefined;
    // Shots every half cycle: the west end (toward the east) at 1.4 s and then alternating.
    const H = POOL.period / 2, tau = playing ? t - since! : 0, n = playing ? Math.floor((tau - POOL.shot) / H) : -1;
    REST.forEach(([x, z], i) => { if (i) putBall(i, x, z); });
    if (n < 0) putBall(0, REST[0][0], REST[0][1]);
    else {
      const dir = n % 2 ? -1 : 1, fromShot = tau - (POOL.shot + n * H), f = Math.min(1, fromShot / 1.3), soft = 1 - (1 - f) * (1 - f);
      putBall(0, (-dir * 0.55 + dir * 1.1 * soft) * E, 0.18 * Math.sin(n * 1.9) * soft);
      // The colored one: it rolls to the pocket at the far end and drops; the one from the previous shot returns to its place.
      const j = 1 + (n % 6), [rx, rz] = REST[j], [tx, tz] = pockets[dir > 0 ? (rz < 0 ? 2 : 5) : (rz < 0 ? 0 : 3)];
      const g = THREE.MathUtils.clamp((fromShot - 0.35) / 0.85, 0, 1), fall = THREE.MathUtils.clamp((fromShot - 1.05) / 0.15, 0, 1);
      putBall(j, THREE.MathUtils.lerp(rx, tx, 1 - (1 - g) * (1 - g)), THREE.MathUtils.lerp(rz, tz, 1 - (1 - g) * (1 - g)), 1 - fall);
      if (n > 0) { const jj = 1 + ((n - 1) % 6); if (jj !== j) putBall(jj, REST[jj][0], REST[jj][1], Math.min(1, fromShot / 0.5)); }
    }
    balls.instanceMatrix.needsUpdate = true;
  });
  // Pool lamp: a long green shade with a brass rim, hung from the ceiling by two rods; at night it makes the
  // pool of light on the cloth (without a lamp, the table was a black rectangle in its corner).
  const lampPool = new THREE.Group(); lampPool.position.set(QX, 0, QZ); k.group.add(lampPool);
  for (const x of [-0.38, 0.38]) {
    thin(k.cyl(lampPool, 0.05, 0.05, 0.03, '#3a2a24', x, HEIGHT - 0.03, 0, 8));
    k.box(lampPool, 0.025, HEIGHT - 1.8, 0.025, NIGHT, x, 1.8, 0);
  }
  const spotlightPool = k.mat('#fff0c8', 1.6);
  k.box(lampPool, 1.1, 0.16, 0.36, GREEN, 0, 1.64, 0);
  k.box(lampPool, 0.98, 0.06, 0.24, GREEN, 0, 1.8, 0);
  thin(k.box(lampPool, 1.14, 0.035, 0.4, BRASS, 0, 1.62, 0));
  thin(k.box(lampPool, 1.02, 0.02, 0.28, BRASS, 0, 1.79, 0));
  thin(k.box(lampPool, 1.04, 0.01, 0.3, spotlightPool, 0, 1.612, 0));

  // Entrance corner (southeast, by the door): a standing coat rack with an overcoat and a hat, and an
  // umbrella stand. It is the closest thing to the camera in the entry view: thin, so it covers nobody.
  const PX2 = 4.62, PZ2 = 4.62;
  thin(k.cyl(k.group, 0.2, 0.24, 0.04, NIGHT, PX2, 0, PZ2, 10));
  k.cyl(k.group, 0.025, 0.025, 1.6, DARK_WOOD, PX2, 0.04, PZ2, 6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; thin(k.box(k.group, 0.03, 0.03, 0.2, BRASS, PX2 + Math.sin(a) * 0.08, 1.54, PZ2 + Math.cos(a) * 0.08, a)).rotation.x = -0.6; }
  k.box(k.group, 0.36, 0.78, 0.14, '#5a3a2a', PX2 - 0.1, 0.76, PZ2 - 0.04, 0.6);
  thin(k.box(k.group, 0.08, 0.6, 0.15, RED, PX2 - 0.18, 0.9, PZ2 - 0.1, 0.6));
  thin(k.cyl(k.group, 0.15, 0.15, 0.02, NIGHT, PX2, 1.64, PZ2, 12));
  thin(k.cyl(k.group, 0.09, 0.1, 0.1, NIGHT, PX2, 1.66, PZ2, 10));
  k.cyl(k.group, 0.13, 0.11, 0.46, '#46608a', 4.62, 0, 3.72, 10);
  thin(k.cyl(k.group, 0.135, 0.135, 0.04, BRASS, 4.62, 0.42, 3.72, 10));
  for (const [dx, c, rz] of [[-0.04, RED, 0.12], [0.05, GREEN, -0.1]] as const) {
    const umbrella = thin(k.cyl(k.group, 0.035, 0.012, 0.75, c, 4.62 + dx, 0.12, 3.72, 6)); umbrella.rotation.z = rz;
    thin(k.box(k.group, 0.02, 0.08, 0.02, NIGHT, 4.62 + dx - rz * 0.4, 0.86, 3.72));
  }

  // ---------------------------------------------------------------- west: barrels, darts and trophies

  const o = walls.o, ob = ground.o;
  // Beer kegs and crates of bottles in the corner behind the bar.
  const steel = k.polish(METAL, 60, '#ffffff');
  for (const [x, y] of [[3.7, 0], [4.3, 0], [4.0, 0.56]] as const) {
    k.cyl(ob, 0.24, 0.24, 0.55, steel, x, y, -4.62, 14);
    for (const yy of [0.06, 0.48]) thin(k.cyl(ob, 0.25, 0.25, 0.03, '#8a9098', x, y + yy, -4.62, 14));
  }
  k.box(ob, 0.55, 0.3, 0.4, LIGHT_WOOD, 2.9, 0, -4.72);
  k.box(ob, 0.55, 0.3, 0.4, '#9a6a3c', 2.95, 0.3, -4.74, 0.08);
  for (let i = 0; i < 6; i++) thin(k.cyl(ob, 0.03, 0.035, 0.1, k.mat('#3f8a52', 0.3), 2.75 + (i % 3) * 0.14, 0.6, -4.82 + Math.floor(i / 3) * 0.14, 6));
  // Dartboard in its open cabinet, with a chalk scoreboard on the doors and a lamp above.
  const XD = 1.5, YD = 1.75;
  k.point(o, XD, -4.97, 'darts', 1.6);
  k.couple(o, 'darts', [XD - 0.38, -3.9], [XD + 0.38, -3.9], [XD, -4.97]); // and for two, taking turns
  k.box(o, 0.95, 0.95, 0.05, DARK_WOOD, XD, YD - 0.475, -4.97);
  const chalk = canvas(16, 24, g => {
    g.fillStyle = '#26352e'; g.fillRect(0, 0, 16, 24);
    g.fillStyle = '#f0ece0'; g.fillRect(7, 1, 1, 22); g.fillRect(2, 2, 3, 1); g.fillRect(10, 2, 3, 1);
    const rr = random(13);
    for (let i = 0; i < 7; i++) { g.fillRect(1 + rr() * 4, 5 + i * 2.5, 2 + rr() * 2, 1); g.fillRect(9 + rr() * 4, 5 + i * 2.5, 2 + rr() * 2, 1); }
  });
  for (const sx of [-1, 1]) {
    k.box(o, 0.47, 0.95, 0.03, WOOD, XD + sx * 0.72, YD - 0.475, -4.975);
    thin(k.box(o, 0.4, 0.86, 0.035, chalk, XD + sx * 0.72, YD - 0.43, -4.97));
  }
  const dartboard = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24), [k.mat('#1a1414'), new THREE.MeshLambertMaterial({ map: texture(48, 48, g => {
    g.fillStyle = '#1a1414'; g.fillRect(0, 0, 48, 48);
    const ring = (r1: number, colorA: string, colorB: string) => {
      for (let i = 0; i < 20; i++) {
        g.fillStyle = i % 2 ? colorA : colorB; g.beginPath(); g.moveTo(24, 24);
        g.arc(24, 24, r1, (i - 0.5) * Math.PI / 10, (i + 0.5) * Math.PI / 10); g.closePath(); g.fill();
      }
    };
    ring(21, '#c4473f', '#3f8a52'); ring(19, '#1a1414', '#f0dcb0'); ring(13, '#c4473f', '#3f8a52'); ring(11.5, '#1a1414', '#f0dcb0');
    g.fillStyle = '#3f8a52'; g.beginPath(); g.arc(24, 24, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c4473f'; g.beginPath(); g.arc(24, 24, 1.5, 0, Math.PI * 2); g.fill();
  }) }), k.mat('#1a1414')]);
  dartboard.rotation.x = Math.PI / 2; dartboard.position.set(XD, YD, -4.92); dartboard.castShadow = true; o.add(dartboard);
  const dart = (parent: THREE.Object3D, color: string) => {
    thin(k.box(parent, 0.014, 0.014, 0.1, METAL, 0, 0, 0.05));
    thin(k.box(parent, 0.05, 0.004, 0.035, color, 0, 0, 0.1));
    thin(k.box(parent, 0.004, 0.05, 0.035, color, 0, 0, 0.1));
  };
  for (const [dx, dy, c] of [[0.06, 0.08, RED], [-0.1, -0.05, '#46608a']] as const) {
    const d = new THREE.Group(); d.position.set(XD + dx, YD + dy, -4.89); d.rotation.x = -0.1; o.add(d); dart(d, c);
  }
  // Now and then a dart flies to the board and stays stuck for a while.
  const flying = k.live(new THREE.Group()); o.add(flying); dart(flying, '#ffcd75');
  thin(k.box(o, 0.5, 0.04, 0.12, BRASS, XD, YD + 0.58, -4.9));
  const dartsLamp = k.mat('#fff0c8', 1.3);
  thin(k.box(o, 0.42, 0.03, 0.05, dartsLamp, XD, YD + 0.56, -4.82));
  // Shelf with darts trophies, a team photo and a pennant.
  const XT = -1.6, YT = 1.55;
  k.box(o, 1.3, 0.04, 0.24, LIGHT_WOOD, XT, YT, -4.87);
  for (const x of [-0.5, 0.5]) thin(k.box(o, 0.04, 0.14, 0.18, BRASS, XT + x, YT - 0.14, -4.9));
  const gold = k.polish('#e8b840', 80, '#fff0c0');
  for (const [dx, height] of [[-0.42, 0.3], [-0.2, 0.22], [0.42, 0.26]] as const) {
    thin(k.box(o, 0.1, 0.05, 0.1, '#3a2418', XT + dx, YT + 0.04, -4.86));
    thin(k.cyl(o, 0.015, 0.015, height * 0.4, gold, XT + dx, YT + 0.09, -4.86, 6));
    thin(k.cyl(o, 0.06, 0.03, height * 0.45, gold, XT + dx, YT + 0.09 + height * 0.4, -4.86, 10));
  }
  k.box(o, 0.3, 0.24, 0.03, DARK_WOOD, XT + 0.12, YT + 0.04, -4.95).rotation.x = -0.1;
  thin(k.box(o, 0.24, 0.18, 0.035, '#c8a878', XT + 0.12, YT + 0.07, -4.945)).rotation.x = -0.1;
  const pennant = new THREE.Group(); pennant.position.set(XT, YT + 0.95, -4.95); o.add(pennant);
  thin(k.box(pennant, 0.7, 0.03, 0.02, DARK_WOOD, 0, 0, 0));
  thin(k.box(pennant, 0.6, 0.3, 0.015, RED, 0, -0.32, 0.01));
  thin(k.box(pennant, 0.4, 0.04, 0.02, CREAM, 0, -0.2, 0.015));
  rock(k, [pennant], 0.03, 0.5, 'x');
  // High table under the trophies: an iron base, a round top, two pints and a candle. Two meet there to chat.
  const MX = -1.35, MZ = -4.55;
  thin(k.cyl(ob, 0.18, 0.2, 0.03, NIGHT, MX, 0, MZ, 12));
  k.cyl(ob, 0.03, 0.03, 1.0, NIGHT, MX, 0.03, MZ, 6);
  k.cyl(ob, 0.25, 0.25, 0.04, k.polish('#a8683f', 60, '#7a6050'), MX, 1.0, MZ, 14);
  for (const [dx, dz] of [[-0.08, 0.06], [0.1, -0.04]]) {
    thin(k.cyl(ob, 0.04, 0.035, 0.12, beer, MX + dx, 1.04, MZ + dz, 8));
    thin(k.cyl(ob, 0.042, 0.042, 0.025, foam, MX + dx, 1.16, MZ + dz, 8));
  }
  thin(k.cyl(ob, 0.035, 0.035, 0.06, k.mat(RED, 0.4), MX - 0.05, 1.04, MZ - 0.1, 8));
  k.couple(o, 'chat', [MX + 0.38, -3.95], [MX - 0.38, -3.95]);

  // Sconce and palm tree in the southwest corner.
  thin(k.box(o, 0.08, 0.14, 0.04, BRASS, -0.3, 1.95, -4.98));
  thin(k.cyl(o, 0.08, 0.12, 0.16, sconce, -0.3, 2.0, -4.86, 10));
  k.cyl(ob, 0.26, 0.2, 0.46, '#b5553a', -4.2, 0, -4.3, 10);
  thin(k.cyl(ob, 0.24, 0.24, 0.03, '#3a2a20', -4.2, 0.45, -4.3, 10));
  const palmTree = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const a = i * 0.9, height = 0.8 + (i % 3) * 0.3;
    const p = new THREE.Group(); p.position.set(-4.2 + Math.sin(a) * 0.06, 0.46, -4.3 + Math.cos(a) * 0.06); p.rotation.set(Math.cos(a) * 0.4, a, Math.sin(a) * 0.4); ob.add(p);
    k.box(p, 0.035, height, 0.035, '#5a6a3a', 0, 0, 0);
    for (let j = 0; j < 3; j++) k.box(p, 0.3 - j * 0.06, 0.05, 0.1, i % 2 ? GREEN : '#4c8a54', 0, height - 0.08 - j * 0.14, 0.02);
    return p;
  });
  rock(k, palmTree, 0.04, 0.45);

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#fff0dc', '#a06a50', 1.9], night: ['#8a86b8', '#3e2a36', 0.85], sun: { dir: [10, 8, -3], i: 1.5, moon: 0.4 } });
  const pink = light.practice(PINK, 3.5, X0, 2.5, -3.9, { reach: 6, day: 1, blink: 'neon', emissive: [neon] });
  const warm = lamps.map((l, i) => light.practice('#ffd8a0', 5, l.position.x, 1.75, 0, { reach: 6, day: 0.45, blink: i ? 'candle' : undefined, emissive: i ? [] : [hangingShade] }));
  const backBar = light.practice('#ffcf80', 2.4, X0, 1.6, -4.4, { reach: 4, day: 0.5, emissive: [strip], fake: true });
  const jukebox = light.practice('#ff90c0', 2, 3.9, 1.2, 2.6, { day: 1, emissive: tubes, fake: true });
  const fridge = light.practice('#d8f0ff', 1, 2.92, 0.5, -4.4, { day: 1, emissive: [cold], fake: true });
  const banker = light.practice('#9ae0b0', 1, -2.05, 1.5, 4.6, { day: 0.2, emissive: [bankerShade], fake: true });
  const sconces = light.practice('#ffc890', 1, 0, 2, 0, { day: 0.15, emissive: [sconce, dartsLamp], fake: true });
  const candle = light.practice('#ffb050', 1, 0, Y + 0.2, 0, { day: 1, blink: 'candle', emissive: [tableFlame], fake: true });
  const green = light.practice('#7affb0', 1, XP, 1.5, -4.8, { day: 1, blink: 'neon', emissive: [greenNeon, amberNeon, whiteNeon], fake: true });
  // Pools and halos: what reads best after the CRT.
  const plane = (mesh: THREE.Mesh) => { mesh.rotation.set(0, 0, 0); return mesh; };
  warm.forEach((c, i) => {
    puddle(k, k.group, lamps[i].position.x, Y + 0.005, 0, 2.0, 2.0, '#ffd8a0', 0.3, () => c.f);
    halo(k, lamps[i], 0, -1.42, 0, 0.42, '#ffe0a8', 0.4, () => c.f);
  });
  puddle(k, k.group, 0, Y + 0.008, 0, 0.8, 0.8, '#ffb050', 0.4, () => candle.f);
  const lightPool = light.practice('#fff0c8', 1, QX, 1.6, QZ, { day: 0.3, emissive: [spotlightPool], fake: true });
  puddle(k, k.group, QX, QY + 0.012, QZ, QL + 0.3, QW + 0.5, '#fff4d0', 0.42, () => lightPool.f);
  puddle(k, k.group, QX, 0.02, QZ, QL + 2.2, QW + 1.6, '#ffe8b0', 0.16, () => lightPool.f);
  for (const x of [-0.32, 0, 0.32]) halo(k, lampPool, x, 1.6, 0, 0.32, '#fff0c8', 0.35, () => lightPool.f);
  halo(k, k.group, 0, Y + 0.17, 0, 0.14, '#ffb050', 0.6, () => candle.f);
  puddle(k, n, X0, 0.05, -3.2, 5.5, 1.4, PINK, 0.12, () => pink.f);
  halo(k, n, X0, 2.72, -4.85, 0.75, PINK, 0.32, () => pink.f);
  plane(puddle(k, n, X0, 1.75, -4.95, 5.6, 1.6, '#ffcf80', 0.22, () => backBar.f));
  puddle(k, nb, 2.92, 0.05, -4.1, 1.3, 0.9, '#d8f0ff', 0.22, () => fridge.f);
  puddle(k, e, JX, 0.05, -3.95, 1.8, 1.5, '#ff90c0', 0.3, () => jukebox.f);
  halo(k, e, JX, 1.2, -4.25, 0.6, '#ffb0d0', 0.28, () => jukebox.f);
  halo(k, e, JX, 2.3, -4.85, 0.45, AMBER, 0.3, () => green.f);
  puddle(k, sb, XPi - 0.45, 1.31, -4.72, 0.9, 0.5, '#9ae0b0', 0.35, () => banker.f);
  halo(k, sb, XPi - 0.45, 1.5, -4.62, 0.22, '#9ae0b0', 0.45, () => banker.f);
  halo(k, s, XP, 1.45, -4.8, 0.3, '#7affb0', 0.3, () => green.f);
  for (const [side, x] of [[s, 0.15], [o, -0.3]] as const) {
    plane(puddle(k, side, x, 2.25, -4.97, 0.7, 1.0, '#ffc890', 0.32, () => sconces.f));
    halo(k, side, x, 2.08, -4.82, 0.2, '#ffd9a0', 0.5, () => sconces.f);
  }
  plane(puddle(k, o, XD, YD, -4.86, 1.0, 0.9, '#fff0c8', 0.18, () => sconces.f));
  // Faint smoke floating under the lamps, denser at night, and bubbles in the pints.
  particles(k, k.group, 14, {
    color: '#e8d8f0', size: 0.06, life: 14, shine: true,
    density: h => 0.3 + h.night * 0.6,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 4.5 + Math.sin(t * 0.2 + q[2] * 6) * 0.3, 1.3 + u * 1.5, (q[1] - 0.5) * 3.5 + Math.cos(t * 0.17 + q[0] * 5) * 0.3),
  });
  particles(k, k.group, 10, {
    color: '#fff8e0', size: 0.012, life: 1.4, shine: true,
    pos: (q, u, _t, out) => { const [x, z] = pints[Math.floor(q[0] * pints.length)]; out.set(x + (q[1] - 0.5) * 0.05, Y + 0.02 + u * 0.13, z + (q[2] - 0.5) * 0.05); },
  });

  // ---------------------------------------------------------------- life

  const frac = (x: number) => x - Math.floor(x);
  const white = new THREE.Vector3(), since = new THREE.Vector3(0.35, 1.5, -3.5);
  let stepFlipper = -1;
  k.each(({ t, moving, end, hour }) => {
    const live = moving && !end;
    // Pinball: with someone playing, the ball runs over the playfield, the flippers hit when it comes down, the bumpers flash
    // and the score climbs; otherwise the ball waits at the plunger.
    const play = live && flipper.use > 0, tb = t * 1.4, low = Math.abs(Math.sin(tb));
    ball.position.set(play ? Math.sin(tb * 1.7) * 0.2 : 0.24, 0.26, play ? PL / 2 - 0.2 - (1 - low) * (PL - 0.35) : PL / 2 - 0.08);
    const hit = play && low > 0.8;
    palettes.forEach((p, i) => { p.rotation.y = -(i ? 1 : -1) * (hit ? 0.3 : -0.4); });
    mushrooms.emissiveIntensity = end ? 0.1 : play && Math.sin(t * 9) > 0.3 ? 1.8 : 0.4;
    const step = Math.floor(t * 5);
    if (play && step !== stepFlipper) { stepFlipper = step; score += 250 * (1 + step % 3); paintHead(score, step % 2 === 0); }
    const outside = exterior(hour);
    doorSky.color.copy(outside.horizon).lerp(outside.sky, 0.5);
    // Jukebox: the arch of lights runs from one color to the next; the record spins.
    tubes.forEach((m, i) => { m.emissiveIntensity = end ? 0.15 : live ? 0.5 + Math.max(0, Math.sin(t * 1.6 - i * 1.5)) * 1.1 : 1; });
    disc.rotation.z = live ? -t * 3.5 : 0;
    lamps.forEach((l, i) => { l.rotation.z = live ? Math.sin(t * 0.9 + i) * 0.03 : 0; warm[i].light.position.x = l.position.x - l.rotation.z * 1.25; });
    // A pint pours by itself every ten seconds: the handle goes down, the stream, level and foam rise, and it is taken away.
    const u = live ? frac(t / 10) : 0.6;
    const filling = THREE.MathUtils.clamp((u - 0.08) / 0.37, 0, 1);
    const works = u > 0.08 && u < 0.45;
    handles[1].rotation.x = works ? 0.5 : 0;
    jet.visible = works;
    const present = u < 0.9;
    tumbler.visible = present;
    level.visible = present && filling > 0.02;
    level.scale.y = Math.max(0.02, filling); level.position.y = YB + 0.03 + 0.07 * level.scale.y;
    crown.visible = present && filling > 0.25;
    crown.position.y = YB + 0.03 + 0.14 * filling + 0.0125;
    const jetRear = YB + 0.05 + 0.14 * filling;
    jet.scale.y = (YB + 0.27 - jetRear) / 0.12; jet.position.y = (YB + 0.27 + jetRear) / 2;
    // Dart: it flies in an arc, sticks and stays; each throw lands somewhere else on the board.
    const cycle = Math.floor(t / 6.5), w = live ? frac(t / 6.5) : 1;
    flying.visible = live && w < 0.85;
    if (flying.visible) {
      white.set(XD + Math.sin(cycle * 2.7) * 0.14, YD + Math.cos(cycle * 1.9) * 0.14, -4.89);
      const v = THREE.MathUtils.clamp(w / 0.08, 0, 1);
      flying.position.lerpVectors(since, white, v);
      flying.position.y += Math.sin(v * Math.PI) * 0.25;
      flying.rotation.x = v < 1 ? (0.5 - v) * 0.6 : -0.1;
    }
  });

  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  detailsInSeats(k, 'bar', stools.map(l => ({ l })));
  return k.room('bar', '#160e12', stools);
}
