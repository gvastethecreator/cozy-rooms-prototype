// Meeting room: professional but warm. A long walnut table for twelve (five a side and one at each head) on a sand rug;
// a big screen on a walnut slat wall to the north, with a credenza and two tall plants; tall windows over the city with sheer
// curtains to the west; a whiteboard and a flip chart to the east; a coffee counter, the door and a clock to the south.
// A long linear pendant over the table gives a sober, warm light. At the whiteboard one explains something to another; at the
// counter one makes a coffee for another. Each wall is built in its local frame (inner face at z = -5, the room toward +z), so
// everything tall goes down with its wall in all four views; the low pieces sit on the same frames on the floor.
import * as THREE from 'three';
import { HEIGHT, Kit, Lights, random, puddle, thin, halo, place, rock, clock, texture, steam, window, type Place, type Room } from './common';
import { ROTATIONS, detailsInSeats, back, frameOf, screen, display, leaf, pot, segment } from './pieces';

const WALNUT = '#6b4630', DARK_WALNUT = '#4a3020', OAK = '#b88a5a', PLASTER = '#ece4d8', CREAM = '#f6efe2', PAPER = '#fbfaf5';
const GRAPHITE = '#2c2a2e', BLACK = '#1c1b20', ALU = '#c3c6ca', COGNAC = '#a8643a', DARK_COGNAC = '#7e4628', SAGE = '#7d9a7a';
const GREEN = '#4c8a54', DARK_GREEN = '#2f5e3e', LIGHT_GREEN = '#86c46c', TERRACOTTA = '#c46a4a', BLUE = '#3f6a9a', MUSTARD = '#d9a441';
const TABLE = 0.76;
/** The table runs along z: from -TL to TL, and ±TW on x. */
const TL = 2.65, TW = 0.78;

export function meetingRoom(): Room {
  const k = new Kit();

  // ---------------------------------------------------------------- floor, walls and rug

  // Warm oak planks in staggered rows, with grain and the odd darker board.
  k.floor(texture(128, 128, g => {
    const r = random(83);
    for (let y = 0; y < 128; y += 8) for (let x = -((y / 8) % 4) * 8; x < 128; x += 32) {
      g.fillStyle = ['#b8875a', '#b0825a', '#be9064', '#a87a50', '#c09468'][Math.floor(r() * 5)]; g.fillRect(x, y, 32, 8);
      for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(110,70,40,0.18)'; g.fillRect(x + Math.floor(r() * 26), y + 1 + Math.floor(r() * 6), 6 + Math.floor(r() * 8), 1); }
      g.fillStyle = '#8e6440'; g.fillRect(x, y, 1, 8);
    }
    g.fillStyle = '#946a44'; for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 128, 1);
  }), '#4a3424', 18);
  const m = k.outerWalls(PLASTER, DARK_WALNUT);
  const n = frameOf(m.n, ROTATIONS.n), e = frameOf(m.e, ROTATIONS.e), s = frameOf(m.s, ROTATIONS.s), o = frameOf(m.o, ROTATIONS.o);
  const nb = frameOf(k.group, ROTATIONS.n), sb = frameOf(k.group, ROTATIONS.s), ob = frameOf(k.group, ROTATIONS.o);

  // Warm plaster over a sage wainscot with an oak rail; the north wall is walnut slats (acoustic panel) behind the screen.
  for (const side of [e, s, o]) {
    thin(k.box(side, 10, HEIGHT - 0.9, 0.02, PLASTER, 0, 0.9, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 0.9, 0.02, SAGE, 0, 0, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 0.05, 0.04, OAK, 0, 0.88, -4.97));
  }
  const slats = new THREE.MeshLambertMaterial({ map: texture(32, 16, g => {
    g.fillStyle = '#2a1c14'; g.fillRect(0, 0, 32, 16);
    const r = random(9);
    for (let x = 0; x < 32; x += 4) { g.fillStyle = ['#7a5036', '#6e472f', '#835a3c'][Math.floor(r() * 3)]; g.fillRect(x, 0, 3, 16); g.fillStyle = 'rgba(255,230,200,0.12)'; g.fillRect(x, 0, 1, 16); }
  }, [12, 1]) });
  thin(k.box(n, 10, HEIGHT, 0.02, PLASTER, 0, 0, -4.99)).receiveShadow = true;
  thin(k.box(n, 6.2, HEIGHT - 0.05, 0.04, slats, 0, 0, -4.97)).receiveShadow = true;

  // Large sand rug with a terracotta border, under the table and every chair.
  k.box(k.group, 4.6, 0.02, 7.7, new THREE.MeshLambertMaterial({ map: texture(46, 77, g => {
    const r = random(31);
    g.fillStyle = '#d9c4a2'; g.fillRect(0, 0, 46, 77);
    for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? '#d2bc98' : '#e0ccac'; g.fillRect(Math.floor(r() * 46), Math.floor(r() * 77), 1, 1); }
    g.fillStyle = '#b8603e'; g.fillRect(0, 0, 46, 2); g.fillRect(0, 75, 46, 2); g.fillRect(0, 0, 2, 77); g.fillRect(44, 0, 2, 77);
    g.fillStyle = '#c9a070'; g.fillRect(4, 4, 38, 1); g.fillRect(4, 72, 38, 1); g.fillRect(4, 4, 1, 69); g.fillRect(41, 4, 1, 69);
  }) }), 0, 0, 0).castShadow = false;

  // ---------------------------------------------------------------- table and chairs

  const top = new THREE.MeshPhongMaterial({ shininess: 55, specular: '#5a4a3c', map: texture(16, 64, g => {
    const r = random(47);
    g.fillStyle = '#7a5038'; g.fillRect(0, 0, 16, 64);
    for (let x = 0; x < 16; x++) { g.fillStyle = r() < 0.5 ? 'rgba(60,34,20,0.25)' : 'rgba(160,110,74,0.2)'; g.fillRect(x, 0, 1, 64); }
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(50,28,16,0.3)'; g.fillRect(Math.floor(r() * 16), Math.floor(r() * 56), 1, 6 + Math.floor(r() * 8)); }
  }, [1, 2]) });
  k.box(k.group, TW * 2, 0.05, TL * 2, DARK_WALNUT, 0, TABLE - 0.06, 0);
  k.box(k.group, TW * 2 + 0.04, 0.04, TL * 2 + 0.04, top, 0, TABLE - 0.04, 0);
  // Two slab pedestals with a foot and a stretcher: the knees of whoever sits at the sides are free.
  for (const z of [-1.55, 1.55]) {
    k.box(k.group, 0.9, TABLE - 0.08, 0.12, GRAPHITE, 0, 0.03, z);
    k.box(k.group, 1.1, 0.04, 0.4, GRAPHITE, 0, 0, z);
  }
  k.box(k.group, 0.1, 0.1, 3.0, GRAPHITE, 0, 0.5, 0);
  // Cable grommets with power and a conference speaker in the middle.
  for (const z of [-1.2, 1.2]) {
    thin(k.box(k.group, 0.16, 0.008, 0.42, BLACK, 0, TABLE, z));
    for (let i = 0; i < 3; i++) thin(k.box(k.group, 0.05, 0.008, 0.07, i === 1 ? CREAM : ALU, 0, TABLE + 0.008, z - 0.12 + i * 0.12));
  }
  k.cyl(k.group, 0.19, 0.21, 0.045, GRAPHITE, 0, TABLE, 0, 14);
  const ring = k.mat('#7fd0a0', 1.4);
  thin(k.cyl(k.group, 0.14, 0.14, 0.01, ring, 0, TABLE + 0.045, 0, 14));
  thin(k.cyl(k.group, 0.1, 0.1, 0.014, BLACK, 0, TABLE + 0.047, 0, 12));

  // Office chairs in cognac leather: a five-leg base with casters, a gas lift, a seat and a low backrest
  // (someone with their back to the camera shows half their body). Seat height is the cushion top.
  const chairs: Place[] = [];
  const chair = (x: number, z: number, look: THREE.Vector2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(look.x, look.y); k.group.add(g);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      thin(k.box(g, 0.05, 0.035, 0.3, GRAPHITE, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, a));
      thin(k.cyl(g, 0.032, 0.032, 0.05, BLACK, Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29, 6));
    }
    k.cyl(g, 0.032, 0.032, 0.3, ALU, 0, 0.08, 0, 6);
    k.box(g, 0.5, 0.04, 0.5, GRAPHITE, 0, 0.37, 0);
    k.box(g, 0.56, 0.1, 0.56, COGNAC, 0, 0.4, 0.01);
    thin(k.box(g, 0.5, 0.012, 0.03, DARK_COGNAC, 0, 0.5, 0.27));
    k.box(g, 0.06, 0.2, 0.05, GRAPHITE, 0, 0.42, -0.29);
    k.box(g, 0.54, 0.24, 0.08, DARK_COGNAC, 0, 0.58, -0.31);
    for (const sx of [-1, 1]) thin(k.box(g, 0.04, 0.03, 0.3, GRAPHITE, sx * 0.27, 0.62, -0.06));
    const l = place(x, 0.5, z, look, 0.3);
    chairs.push(l);
    return l;
  };
  const SX = TW + 0.42, ZS = [-2, -1, 0, 1, 2];
  const west = ZS.map(z => chair(-SX, z, new THREE.Vector2(1, 0))), east = ZS.map(z => chair(SX, z, new THREE.Vector2(-1, 0)));
  const south = chair(0, TL + 0.5, new THREE.Vector2(0, -1)), north = chair(0, -TL - 0.5, new THREE.Vector2(0, 1));
  // Who arrives first sits in the middle of the table, facing each other; the south head chairs the meeting; the north head
  // (with its back to the screen) is the last.
  const seats = [west[1], east[1], west[2], east[2], south, west[3], east[3], west[0], east[0], west[4], east[4], north];

  // ---------------------------------------------------------------- on the table

  // Laptops with scrolling slides and code, each facing its seat (local +z toward whoever uses it).
  const slidesTex = texture(32, 64, g => {
    const r = random(5);
    for (let f = 0; f < 4; f++) {
      const y0 = f * 16;
      g.fillStyle = ['#1e2a3a', '#2a2420', '#1e3028', '#2a2030'][f]; g.fillRect(0, y0, 32, 16);
      g.fillStyle = [MUSTARD, TERRACOTTA, LIGHT_GREEN, '#8fb8e8'][f]; g.fillRect(3, y0 + 2, 12, 2);
      for (let l = 0; l < 3; l++) { g.fillStyle = '#d8dce4'; g.fillRect(3, y0 + 6 + l * 3, 6 + Math.floor(r() * 14), 1); }
      g.fillStyle = [TERRACOTTA, '#8fb8e8', MUSTARD, LIGHT_GREEN][f]; for (let b = 0; b < 4; b++) { const h = 2 + Math.floor(r() * 7); g.fillRect(20 + b * 3, y0 + 14 - h, 2, h); }
    }
  }, [1, 0.25]);
  const codeTex = texture(32, 64, g => {
    const r = random(12);
    g.fillStyle = '#18202c'; g.fillRect(0, 0, 32, 64);
    for (let y = 1; y < 64; y += 3) {
      let x = 2 + Math.floor(r() * 3) * 2;
      while (x < 30 && r() < 0.85) { const w = 2 + Math.floor(r() * 7); g.fillStyle = ['#8fb8e8', LIGHT_GREEN, '#ffd8a8', '#e8a0c0', '#c8d4e4'][Math.floor(r() * 5)]; g.fillRect(x, y, Math.min(w, 30 - x), 1); x += w + 1; }
    }
  }, [1, 0.5]);
  const slidesMat = screen(slidesTex), codeMat = screen(codeTex);
  const laptop = (l: Place, mat: THREE.Material, dz = 0) => {
    const g = new THREE.Group(), d = 0.62;
    g.position.set(l.pos.x + l.look.x * d, TABLE, l.pos.z + l.look.y * d + dz); g.rotation.y = Math.atan2(-l.look.x, -l.look.y); k.group.add(g);
    k.box(g, 0.42, 0.02, 0.3, ALU, 0, 0, 0);
    thin(k.box(g, 0.36, 0.004, 0.12, GRAPHITE, 0, 0.02, -0.04));
    const lid = new THREE.Group(); lid.position.set(0, 0.02, -0.15); lid.rotation.x = -0.28; g.add(lid);
    k.box(lid, 0.42, 0.28, 0.014, ALU, 0, 0, 0);
    thin(k.box(lid, 0.38, 0.24, 0.004, mat, 0, 0.02, 0.009));
  };
  const laptops = new Map([[west[1], slidesMat], [east[2], codeMat], [west[3], codeMat], [east[0], slidesMat]]);
  for (const [l, mat] of laptops) laptop(l, mat);
  // Notepads with a pen, a coffee or a glass of water at each place, and a carafe at each end.
  const glass = new THREE.MeshPhongMaterial({ color: '#d4e8f0', shininess: 90, specular: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
  const water = k.mat('#a8d4e4');
  const r = random(61);
  [...west, ...east].forEach((l, i) => {
    const d = 0.6, side = l.look.x > 0 ? 1 : -1, x = l.pos.x + l.look.x * d, z = l.pos.z;
    if (!laptops.has(l) && i % 3 !== 2) {
      const ry = (r() - 0.5) * 0.5;
      k.box(k.group, 0.22, 0.012, 0.3, [PAPER, CREAM, PAPER][i % 3], x + side * 0.02, TABLE, z + 0.22 * side, ry);
      thin(k.box(k.group, 0.012, 0.012, 0.15, [BLUE, GRAPHITE, TERRACOTTA][i % 3], x + side * 0.1, TABLE + 0.014, z + 0.24 * side, ry + 0.4));
    }
    const cx = x + side * 0.1, cz = z - 0.3 * side;
    if (i % 2) {
      thin(k.cyl(k.group, 0.04, 0.035, 0.11, glass, cx, TABLE, cz, 8));
      thin(k.cyl(k.group, 0.036, 0.032, 0.07, water, cx, TABLE + 0.004, cz, 8));
    } else {
      k.cyl(k.group, 0.045, 0.04, 0.09, [CREAM, TERRACOTTA, SAGE, CREAM, MUSTARD][i % 5], cx, TABLE, cz, 10);
      thin(k.cyl(k.group, 0.04, 0.04, 0.005, '#4a2a1a', cx, TABLE + 0.088, cz, 10));
      if (i % 4 === 0) steam(k, k.group, cx, TABLE + 0.11, cz, 3);
    }
  });
  for (const z of [-1.9, 1.9]) {
    thin(k.cyl(k.group, 0.075, 0.085, 0.25, glass, 0, TABLE, z, 10));
    thin(k.cyl(k.group, 0.07, 0.08, 0.15, water, 0, TABLE + 0.005, z, 10));
  }
  // A low bowl of lemons and a small plant break the line of the table.
  k.cyl(k.group, 0.16, 0.1, 0.07, CREAM, 0, TABLE, -0.65, 12);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k.mat(i === 3 ? LIGHT_GREEN : '#f0d050')); b.position.set(Math.sin(i * 1.6) * 0.06, TABLE + 0.09, -0.65 + Math.cos(i * 1.6) * 0.06); k.group.add(b); }
  k.cyl(k.group, 0.09, 0.07, 0.1, TERRACOTTA, 0, TABLE, 0.65, 10);
  const succulent = [0, 1, 2, 3].map(i => thin(k.box(k.group, 0.05, 0.1, 0.05, i % 2 ? LIGHT_GREEN : GREEN, Math.sin(i * 1.6) * 0.04, TABLE + 0.09, 0.65 + Math.cos(i * 1.6) * 0.04, i)));
  rock(k, succulent, 0.04, 0.9);

  // ---------------------------------------------------------------- north: big screen, credenza and plants

  // Agenda slide while nothing is shared: a title, the points and a small chart.
  const agenda = new THREE.MeshLambertMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: texture(96, 54, g => {
    g.fillStyle = '#1e2430'; g.fillRect(0, 0, 96, 54);
    g.fillStyle = '#2a3242'; g.fillRect(0, 0, 96, 9);
    g.fillStyle = MUSTARD; g.fillRect(6, 3, 22, 3);
    g.fillStyle = '#8a93a6'; g.fillRect(74, 3, 16, 3);
    const r2 = random(23);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = [TERRACOTTA, LIGHT_GREEN, '#8fb8e8', MUSTARD, '#e8a0c0'][i]; g.fillRect(6, 15 + i * 7, 3, 3);
      g.fillStyle = '#d8dce4'; g.fillRect(12, 15 + i * 7, 14 + Math.floor(r2() * 22), 2);
      g.fillStyle = '#6a7488'; g.fillRect(12, 18 + i * 7, 8 + Math.floor(r2() * 12), 1);
    }
    g.fillStyle = '#2a3242'; g.fillRect(58, 14, 32, 32);
    g.fillStyle = '#4a5468'; for (let y = 18; y < 46; y += 7) g.fillRect(60, y, 28, 1);
    [9, 14, 11, 20, 24].forEach((h, i) => { g.fillStyle = i === 4 ? MUSTARD : '#8fb8e8'; g.fillRect(62 + i * 5, 44 - h, 3, h); });
  }), emissiveIntensity: 1 });
  const SW = 2.8, SH = 1.575, SY = 0.95;
  k.box(n, SW + 0.1, SH + 0.1, 0.06, BLACK, 0, SY - 0.05, -4.92);
  const idle = thin(k.box(n, SW, SH, 0.01, agenda, 0, SY, -4.885));
  // The last attachment takes the agenda's place, as if someone shared their screen.
  display(k, n, SW, SH, 0, SY + SH / 2, -4.877, { glow: true, bg: '#1e2430', ink: '#eef0f4', covers: idle });
  // Video bar with a camera on top of the screen.
  k.box(n, 0.7, 0.07, 0.08, GRAPHITE, 0, SY + SH + 0.07, -4.9);
  thin(k.cyl(n, 0.025, 0.025, 0.01, BLACK, 0, SY + SH + 0.105, -4.855, 10)).rotation.x = Math.PI / 2;
  const cameraLed = thin(k.box(n, 0.015, 0.015, 0.01, k.mat('#7fd0a1', 2), 0.08, SY + SH + 0.105, -4.857));
  k.point(n, 0, -4.9, 'look', 1.2);
  // Walnut credenza under the screen with sliding doors, books, a conference phone and a ceramic vase.
  k.box(nb, 3.4, 0.56, 0.46, WALNUT, 0, 0.06, -4.74);
  k.box(nb, 3.3, 0.06, 0.4, GRAPHITE, 0, 0, -4.74);
  back(k, nb, -1.7, 1.7, 0.62, -4.975, DARK_WALNUT, WALNUT);
  k.box(nb, 3.44, 0.03, 0.5, k.polish(OAK, 40), 0, 0.62, -4.74);
  for (let i = 0; i < 4; i++) thin(k.box(nb, 0.82, 0.48, 0.01, i % 2 ? '#7a5038' : WALNUT, -1.25 + i * 0.84, 0.1, -4.505));
  for (const x of [-0.85, 0.85]) thin(k.box(nb, 0.02, 0.12, 0.02, ALU, x + (x < 0 ? 0.35 : -0.35), 0.32, -4.495));
  [TERRACOTTA, CREAM, BLUE, SAGE, MUSTARD, GRAPHITE].forEach((c, i) => thin(k.box(nb, 0.05, [0.24, 0.2, 0.22, 0.18, 0.23, 0.2][i], 0.2, c, -1.5 + i * 0.065, 0.65, -4.8)));
  thin(k.box(nb, 0.2, 0.05, 0.2, CREAM, -1.0, 0.65, -4.78, 0.2));
  k.cyl(nb, 0.08, 0.1, 0.32, TERRACOTTA, 1.56, 0.65, -4.78, 10);
  for (let i = 0; i < 3; i++) { const b = thin(k.box(nb, 0.012, 0.32 + i * 0.06, 0.012, '#8a7050', 1.56 + (i - 1) * 0.03, 0.95, -4.78)); b.rotation.z = (i - 1) * 0.2; }
  // Two tall plants (a fiddle-leaf fig and a bird of paradise) at each side of the screen.
  tallPlant(k, n, -3.55, -4.55, 1);
  tallPlant(k, n, 3.55, -4.55, 2);
  // Pendant wall sconces over the plants.
  const sconce = k.mat('#ffe2b0', 1.4);
  for (const x of [-2.4, 2.4]) {
    k.box(n, 0.08, 0.14, 0.06, GRAPHITE, x, 1.95, -4.93);
    thin(k.cyl(n, 0.07, 0.1, 0.18, sconce, x, 2.0, -4.84, 10));
  }

  // ---------------------------------------------------------------- west: tall windows over the city

  for (const x of [-2.2, 0, 2.2]) window(k, o, { x, z: -4.99, rotation: 0, base: 0.55, width: 1.8, height: 2.1, frame: GRAPHITE, landscape: 'city', beam: 0.85, leaves: [2, 3] });
  // Sheer linen curtains between the windows: they sway in the draft.
  const curtains = [-3.25, -1.1, 1.1, 3.25].map(x => {
    const p = new THREE.Group(); p.position.set(x, 2.8, -4.85); o.add(p);
    for (let i = 0; i < 3; i++) thin(k.box(p, 0.12, 2.75, 0.05, i % 2 ? CREAM : '#e6dccb', (i - 1) * 0.1, -2.75, (i % 2) * 0.03));
    return p;
  });
  rock(k, curtains, 0.03, 0.55, 'x');
  const rod = k.cyl(o, 0.02, 0.02, 7.2, GRAPHITE, 0, 0, -4.85, 6); rod.rotation.z = Math.PI / 2; rod.position.y = 2.82;
  // A low bench under the middle window with cushions and a stack of magazines.
  k.box(ob, 2.6, 0.38, 0.42, OAK, 0, 0, -4.7);
  back(k, ob, -1.3, 1.3, 0.38, -4.92, DARK_WALNUT, OAK);
  for (const [x, c] of [[-0.8, TERRACOTTA], [0.1, SAGE]] as const) k.box(ob, 0.5, 0.12, 0.38, c, x, 0.38, -4.72);
  for (let i = 0; i < 3; i++) thin(k.box(ob, 0.24, 0.02, 0.3, [BLUE, CREAM, MUSTARD][i], 0.85, 0.38 + i * 0.02, -4.72, i * 0.15));
  k.point(o, 1.1, -4.99, 'look', 1.3); // the city through the window
  k.couple(k.group, 'chat', [-3.6, 2.75], [-3.6, 3.5]);

  // ---------------------------------------------------------------- east: whiteboard and flip chart

  // Whiteboard with a title, a little diagram and a list; the room's board shows on it while it has shapes. Named `whiteboard`.
  const boardTex = texture(120, 52, g => {
    g.fillStyle = '#f7f8f4'; g.fillRect(0, 0, 120, 52);
    g.fillStyle = '#2f5180'; g.fillRect(6, 5, 26, 2);
    g.strokeStyle = '#2f5180'; g.lineWidth = 1;
    for (const [x, y] of [[8, 14], [34, 14], [34, 32]]) g.strokeRect(x + 0.5, y + 0.5, 18, 9);
    g.beginPath(); g.moveTo(27, 18.5); g.lineTo(34, 18.5); g.moveTo(43.5, 24); g.lineTo(43.5, 32); g.stroke();
    g.fillStyle = '#c4584f'; g.fillRect(70, 8, 2, 2); g.fillRect(70, 14, 2, 2); g.fillRect(70, 20, 2, 2);
    g.fillStyle = '#3a4a5e'; g.fillRect(74, 8, 20, 1); g.fillRect(74, 14, 26, 1); g.fillRect(74, 20, 16, 1);
    g.fillStyle = 'rgba(120,130,140,0.12)'; g.fillRect(60, 30, 40, 14);
  });
  k.box(e, 3.1, 1.36, 0.04, ALU, 0, 0.95, -4.96);
  const whiteboard = thin(k.box(e, 3.0, 1.26, 0.01, new THREE.MeshLambertMaterial({ map: boardTex }), 0, 1.0, -4.935));
  whiteboard.name = 'whiteboard';
  k.whiteboard = { mesh: k.live(whiteboard), w: 3.0, h: 1.26, paper: '#f7f8f4' };
  k.box(e, 2.8, 0.04, 0.1, ALU, 0, 0.92, -4.9);
  for (const [i, c] of [BLUE, TERRACOTTA, GREEN, GRAPHITE].entries()) thin(k.box(e, 0.13, 0.025, 0.025, c, -1.2 + i * 0.17, 0.96, -4.9)).rotation.y = 0.05 * i;
  thin(k.box(e, 0.16, 0.05, 0.06, GRAPHITE, 1.1, 0.96, -4.9));
  k.couple(e, 'board', [-0.4, -4.45], [0.4, -4.45], [0, -4.95]);
  // Flip chart on an easel by the whiteboard, with a page folded back over the top.
  const fc = new THREE.Group(); fc.position.set(2.75, 0, -4.55); e.add(fc);
  for (const sx of [-1, 1]) { const leg = k.box(fc, 0.04, 1.85, 0.04, GRAPHITE, sx * 0.34, 0, 0.05); leg.rotation.z = -sx * 0.04; }
  const rear = k.box(fc, 0.04, 1.8, 0.04, GRAPHITE, 0, 0, -0.2); rear.rotation.x = -0.12;
  k.box(fc, 0.76, 1.0, 0.03, GRAPHITE, 0, 0.75, 0.1);
  thin(k.box(fc, 0.7, 0.95, 0.01, new THREE.MeshLambertMaterial({ map: texture(14, 19, g => {
    g.fillStyle = PAPER; g.fillRect(0, 0, 14, 19);
    g.fillStyle = TERRACOTTA; g.fillRect(2, 2, 8, 1);
    g.fillStyle = '#3a4a5e'; for (let i = 0; i < 4; i++) { g.fillRect(2, 5 + i * 3, 1, 1); g.fillRect(4, 5 + i * 3, 4 + (i * 3) % 5, 1); }
    g.strokeStyle = LIGHT_GREEN; g.beginPath(); g.moveTo(9, 16); g.lineTo(10, 17); g.lineTo(12, 14); g.stroke();
  }) }), 0, 0.77, 0.12));
  k.box(fc, 0.76, 0.03, 0.08, GRAPHITE, 0, 0.72, 0.12);
  const fold = k.live(thin(k.box(fc, 0.7, 0.012, 0.25, CREAM, 0, 1.77, 0.0)));
  fold.rotation.x = 0.3;
  k.point(e, 2.75, -4.55, 'hands', 0.7);
  // A framed print and a ceramic planter at the south end.
  k.box(e, 0.9, 0.7, 0.04, OAK, -2.85, 1.35, -4.97);
  thin(k.box(e, 0.78, 0.58, 0.045, new THREE.MeshLambertMaterial({ map: texture(20, 15, g => {
    g.fillStyle = '#efe6d4'; g.fillRect(0, 0, 20, 15);
    g.fillStyle = TERRACOTTA; g.beginPath(); g.arc(7, 8, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = SAGE; g.fillRect(10, 5, 7, 7);
    g.fillStyle = MUSTARD; g.fillRect(4, 11, 12, 2);
  }) }), -2.85, 1.41, -4.965));
  tallPlant(k, e, 4.35, -4.4, 3, true);

  // ---------------------------------------------------------------- south: coffee counter, door and clock

  // Low counter with oak doors, a stone top, an espresso machine, mugs and a bowl of fruit.
  const CX = 1.9, COUNTER = 0.92;
  k.box(sb, 2.6, 0.86, 0.56, SAGE, CX, 0.02, -4.7);
  k.box(sb, 2.6, 0.08, 0.5, GRAPHITE, CX, 0, -4.74);
  back(k, sb, CX - 1.3, CX + 1.3, 0.88, -4.99, DARK_WALNUT, '#6f8a6c');
  for (let i = 0; i < 3; i++) { const x = CX - 0.86 + i * 0.86; thin(k.box(sb, 0.82, 0.76, 0.01, '#8aa486', x, 0.08, -4.415)); thin(k.box(sb, 0.14, 0.02, 0.025, ALU, x, 0.76, -4.4)); }
  k.box(sb, 2.66, 0.05, 0.62, k.polish('#d8d2c8', 45), CX, 0.87, -4.69);
  const chrome = k.polish('#c0c6cc', 80, '#ffffff');
  k.box(sb, 0.46, 0.4, 0.38, chrome, CX + 0.6, COUNTER, -4.76);
  k.box(sb, 0.48, 0.05, 0.4, GRAPHITE, CX + 0.6, COUNTER + 0.4, -4.76);
  thin(k.box(sb, 0.36, 0.02, 0.12, GRAPHITE, CX + 0.6, COUNTER, -4.54));
  thin(k.cyl(sb, 0.045, 0.045, 0.06, GRAPHITE, CX + 0.6, COUNTER + 0.2, -4.55, 8));
  k.cyl(sb, 0.042, 0.038, 0.07, CREAM, CX + 0.6, COUNTER + 0.02, -4.54, 8);
  steam(k, sb, CX + 0.6, COUNTER + 0.13, -4.54, 4);
  const coffeeLed = thin(k.box(sb, 0.03, 0.03, 0.01, k.mat('#ffb060', 2), CX + 0.44, COUNTER + 0.32, -4.565));
  const coffee = k.point(sb, CX + 0.6, -4.54, 'drink', 0.45);
  const serve = k.couple(sb, 'serve', [CX + 0.6 + 0.42, -3.94], [CX + 0.6 - 0.42, -3.94]);
  for (let i = 0; i < 6; i++) k.cyl(sb, 0.042, 0.038, 0.09, [CREAM, TERRACOTTA, SAGE, CREAM, MUSTARD, BLUE][i], CX - 0.2 + (i % 3) * 0.11, COUNTER, -4.75 + Math.floor(i / 3) * 0.11, 8);
  k.cyl(sb, 0.17, 0.11, 0.07, OAK, CX - 0.85, COUNTER, -4.66, 12);
  for (const [dx, dz, c] of [[-0.06, 0.02, '#e07a3a'], [0.06, -0.02, '#f0d050'], [0, 0.07, '#c4403a'], [0.02, -0.07, LIGHT_GREEN]] as const) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k.mat(c)); f.position.set(CX - 0.85 + dx, COUNTER + 0.1, -4.66 + dz); sb.add(f);
  }
  // Open shelf over the counter with jars and a trailing pothos.
  k.box(s, 2.0, 0.04, 0.28, OAK, CX, 1.6, -4.85);
  for (let i = 0; i < 4; i++) {
    thin(k.cyl(s, 0.065, 0.065, 0.18, glass, CX - 0.7 + i * 0.3, 1.64, -4.85, 8));
    thin(k.cyl(s, 0.06, 0.06, 0.1, k.mat(['#6b4a36', '#e9d8b0', '#c46a3e', '#3a2418'][i]), CX - 0.7 + i * 0.3, 1.645, -4.85, 8));
  }
  k.cyl(s, 0.1, 0.08, 0.14, CREAM, CX + 0.85, 1.64, -4.85, 8);
  const pothos = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.position.set(CX + 0.8 + i * 0.06, 1.76, -4.76 + (i % 2) * 0.04); s.add(p);
    for (let j = 0; j < 3 + i * 2; j++) thin(k.box(p, 0.07, 0.06, 0.025, i % 2 ? LIGHT_GREEN : GREEN, Math.sin(j * 1.7) * 0.03, -0.08 - j * 0.09, 0));
    return p;
  });
  rock(k, pothos, 0.06, 0.55, 'x');
  clock(k, s, CX, 2.35, -4.99, 0, 0.24, CREAM, GRAPHITE);
  // Door with a glass strip, a handle, a room sign and a doormat.
  const DX = -2.0;
  k.box(s, 1.15, 2.25, 0.08, GRAPHITE, DX, 0, -4.97);
  k.box(s, 1.0, 2.15, 0.06, OAK, DX, 0, -4.92);
  thin(k.box(s, 0.16, 1.6, 0.065, k.mat('#b8d4e4'), DX + 0.28, 0.3, -4.915));
  thin(k.box(s, 0.03, 0.4, 0.05, ALU, DX - 0.38, 0.85, -4.87));
  k.box(s, 0.5, 0.16, 0.03, GRAPHITE, DX + 0.95, 1.55, -4.97);
  thin(k.box(s, 0.3, 0.03, 0.01, CREAM, DX + 0.95, 1.6, -4.95));
  k.box(sb, 0.95, 0.02, 0.5, '#6a5040', DX, 0, -4.45).castShadow = false;
  // Coat hooks with a coat and a tote bag, and a plant in the southwest corner.
  k.box(s, 0.9, 0.06, 0.04, OAK, -3.55, 1.7, -4.97);
  for (let i = 0; i < 3; i++) thin(k.box(s, 0.03, 0.03, 0.1, GRAPHITE, -3.85 + i * 0.3, 1.66, -4.92));
  const coat = new THREE.Group(); coat.position.set(-3.85, 1.68, -4.88); s.add(coat);
  k.box(coat, 0.34, 0.8, 0.12, '#3f4a5a', 0, -0.82, 0);
  thin(k.box(coat, 0.06, 0.6, 0.13, MUSTARD, 0.08, -0.62, 0.01));
  rock(k, [coat], 0.03, 0.45, 'x');
  k.box(s, 0.3, 0.36, 0.08, '#e9d8b0', -3.25, 1.18, -4.9, 0.05);
  tallPlant(k, s, 4.35, -4.4, 4, true);
  k.couple(k.group, 'chat', [3.0, 3.9], [3.75, 3.9]);

  // ---------------------------------------------------------------- light

  // Linear pendant over the table: a walnut bar with a warm diffuser, hung from two cables. High enough not to cross the
  // screen for whoever sits at the south half (at 2.2 m it covered the middle of it).
  const strip = k.mat('#ffe8c4', 1.3), PY = 2.62;
  k.box(k.group, 0.16, 0.07, 3.6, DARK_WALNUT, 0, PY, 0);
  thin(k.box(k.group, 0.12, 0.012, 3.5, strip, 0, PY - 0.01, 0));
  for (const z of [-1.5, 1.5]) thin(k.box(k.group, 0.008, HEIGHT - PY - 0.07, 0.008, GRAPHITE, 0, PY + 0.07, z));
  const light = new Lights(k, { day: ['#fff3e2', '#7a6050', 1.35], night: ['#8a90b8', '#3a3032', 0.85], sun: { dir: [-9, 7, 2], i: 1.5, moon: 0.45 } });
  const pendant = light.practice('#ffd9a8', 3.2, 0, 2.4, 0, { reach: 7.5, day: 0.35 });
  const lights = light.practice('#ffd9a8', 1, 0, 1, 0, { day: 0.2, emissive: [strip, sconce], fake: true });
  const screens = light.practice('#9fc0ff', 1, 0, 1, 0, { day: 1, blink: 'tube', emissive: [slidesMat, codeMat, agenda], fake: true });
  puddle(k, k.group, 0, TABLE + 0.01, 0, 1.9, 5.6, '#ffe2b8', 0.2, () => pendant.f);
  puddle(k, k.group, 0, 0.03, 0, 4.0, 7.2, '#ffd9a8', 0.08, () => pendant.f);
  halo(k, k.group, 0, PY - 0.05, -1.3, 0.45, '#ffe2b8', 0.25, () => lights.f);
  halo(k, k.group, 0, PY - 0.05, 1.3, 0.45, '#ffe2b8', 0.25, () => lights.f);
  for (const x of [-2.4, 2.4]) {
    halo(k, n, x, 2.05, -4.8, 0.22, '#ffe2b0', 0.45, () => lights.f);
    puddle(k, n, x, 2.1, -4.95, 0.6, 1.0, '#ffd9a8', 0.25, () => lights.f).rotation.x = 0;
  }
  halo(k, n, 0, SY + SH / 2, -4.75, 1.1, '#9fb8ff', 0.16, () => screens.f);
  puddle(k, k.group, 0, TABLE + 0.012, -TL + 0.3, 1.2, 0.6, '#9fb8ff', 0.14, () => screens.f);

  // ---------------------------------------------------------------- life

  k.each(({ t, moving, end }) => {
    const live = moving && !end;
    if (live) { slidesTex.offset.y = 0.75 - Math.floor((t / 6) % 4) * 0.25; codeTex.offset.y = (t * 0.04) % 1; }
    ring.emissiveIntensity = end ? 0.15 : live ? 0.9 + Math.max(0, Math.sin(t * 6) * Math.sin(t * 1.1)) * 1.1 : 1.3;
    (cameraLed.material as THREE.MeshLambertMaterial).emissiveIntensity = end ? 0.1 : live ? (Math.sin(t * 2) > -0.6 ? 2 : 0.3) : 1.6;
    (coffeeLed.material as THREE.MeshLambertMaterial).emissiveIntensity = end ? 0.1 : live && coffee.use + serve[0].use ? (Math.sin(t * 12) > 0 ? 2 : 0.3) : 1.4;
    fold.rotation.x = 0.3 + (live ? Math.sin(t * 0.8) * 0.04 : 0);
  });

  detailsInSeats(k, 'meeting-room', seats.map(l => ({ l, backrest: [0.31, 0.32], table: [0.55, TABLE] })));
  return k.room('meeting-room', '#1a1612', seats);
}

/**
 * Tall plant in a ceramic pot: a fiddle-leaf fig (big round leaves up a trunk) or, with `paradise`, a bird of paradise
 * (long paddle leaves from the soil). It sways slightly.
 */
function tallPlant(k: Kit, parent: THREE.Object3D, x: number, z: number, seed: number, paradise = false) {
  const r = random(seed * 977);
  const soil = pot(k, parent, x, 0, z, 0.26, 0.48, seed % 2 ? '#e9e1d2' : TERRACOTTA);
  const groups: THREE.Group[] = [];
  if (paradise) {
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group(); g.position.set(x, soil, z); g.rotation.y = i * 0.9 + r(); parent.add(g);
      const tilt = 0.9 + r() * 0.5, length = 0.7 + r() * 0.5;
      const tip = new THREE.Vector3(0, Math.sin(tilt) * length, Math.cos(tilt) * length);
      thin(segment(k, g, new THREE.Vector3(), tip, 0.02, '#4a6a3a'));
      leaf(k, g, 0, tip.y, tip.z, 0.55, 0.2, i % 2 ? DARK_GREEN : GREEN, tilt * 0.6, 0);
      groups.push(g);
    }
  } else {
    k.cyl(parent, 0.03, 0.045, 1.5, '#6b4a36', x, soil, z, 6);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(); g.position.set(x, soil + 0.6 + i * 0.22, z); g.rotation.y = i * 2.3; parent.add(g);
      for (let j = 0; j < 3; j++) leaf(k, g, 0, 0, 0, 0.32 + r() * 0.1, 0.24, j % 2 ? DARK_GREEN : '#3f7a4c', 0.2 + r() * 0.6, j * 2.1 + r());
      groups.push(g);
    }
  }
  rock(k, groups, 0.03, 0.4);
}
