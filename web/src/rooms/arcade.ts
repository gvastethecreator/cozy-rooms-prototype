// Arcade: rows of machines with live games to the north and west; a claw machine, a token changer, a foosball table,
// a popcorn cart (in the southeast corner) and a dance machine to the east; a street window, a door, an air
// hockey table and a prize counter with a ticket counter to the south (there one gives a plush toy to another). At the hockey and
// foosball tables a third character can come to watch and cheer. In the center, a game table with a screen that lights up the faces. Each wall is
// built in its local frame (inner face at z = -5, the room toward +z), so tall things go down with their wall in all four
// rotations.
import * as THREE from 'three';
import {
  HEIGHT, Kit, Lights, random, puddle, chairCircle, exterior, thin, halo, rock, particles, clock, texture, window,
  type Interest, type Room,
} from './common';
import { ROTATIONS, detailsInSeats, sign, frameOf, display } from './pieces';

const NIGHT = '#1c1a30', PANEL = '#3a3670', PINK = '#ff5aa0', CYAN = '#5ee8f0', AMBER = '#ffc050', CREAM = '#f4ecd8';
const METAL = '#b8bcc8';

// ---------------------------------------------------------------- screens

type Game = (g: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
const GAMES: Game[] = [
  // Invaders coming down in rows and a ship that shoots.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    const step = Math.floor(t * 2), dx = (step % 8 < 4 ? step % 4 : 4 - (step % 4)) - 2;
    for (let f = 0; f < 3; f++) for (let c = 0; c < 6; c++) {
      g.fillStyle = ['#ff5aa0', '#a7f070', '#73eff7'][f];
      g.fillRect(5 + c * 4 + dx, 3 + f * 3, 2, 2);
      if (step % 2) g.fillRect(4 + c * 4 + dx, 4 + f * 3, 1, 1); else g.fillRect(7 + c * 4 + dx, 4 + f * 3, 1, 1);
    }
    const nx = Math.round(w / 2 + Math.sin(t * 1.3) * 9);
    g.fillStyle = '#ffcd75'; g.fillRect(nx - 1, h - 3, 3, 2); g.fillRect(nx, h - 4, 1, 1);
    g.fillStyle = '#f4f4f4'; g.fillRect(nx, h - 6 - Math.floor((t * 20) % 12), 1, 2);
    g.fillStyle = '#38b764'; for (const x of [6, 15, 24]) g.fillRect(x, h - 7, 3, 1);
  },
  // Pong: two paddles and the bouncing ball.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#566c86'; for (let y = 1; y < h; y += 3) g.fillRect(w / 2, y, 1, 2);
    const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
    const bx = 2 + tri(t * 0.6) * (w - 5), by = 1 + tri(t * 0.83) * (h - 3);
    g.fillStyle = '#f4f4f4'; g.fillRect(Math.round(bx), Math.round(by), 2, 2);
    g.fillRect(1, Math.round(THREE.MathUtils.clamp(by - 2, 0, h - 5)), 1, 5);
    g.fillRect(w - 2, Math.round(THREE.MathUtils.clamp(by - 2 + Math.sin(t * 3) * 2, 0, h - 5)), 1, 5);
    g.fillStyle = '#41a6f6'; g.fillRect(9, 2, 2, 3); g.fillRect(w - 11, 2, 3, 3);
  },
  // Racing: a road with scrolling stripes and cars to dodge.
  (g, t, w, h) => {
    g.fillStyle = '#38b764'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#73eff7'; g.fillRect(0, 0, w, 5);
    for (let y = 5; y < h; y++) { const a = 3 + (y - 5) * 0.75; g.fillStyle = '#333c57'; g.fillRect(w / 2 - a, y, a * 2, 1); }
    g.fillStyle = '#f4f4f4'; for (let i = 0; i < 4; i++) { const y = 5 + ((i * 5 + t * 14) % 19); g.fillRect(w / 2, y, 1, 1 + (y - 5) / 8); }
    const rx = Math.round(w / 2 + Math.sin(t * 0.9) * 6);
    g.fillStyle = '#b13e53'; g.fillRect(rx - 2, h - 5, 5, 3); g.fillStyle = '#1a1c2c'; g.fillRect(rx - 2, h - 2, 1, 1); g.fillRect(rx + 2, h - 2, 1, 1);
    const v = (t * 0.4) % 1, oy = 6 + v * 14, ox = w / 2 + Math.sin(Math.floor(t * 0.4) * 2.3) * (2 + v * 7);
    g.fillStyle = '#ffcd75'; g.fillRect(Math.round(ox), Math.round(oy), 2 + Math.round(v * 2), 1 + Math.round(v * 2));
  },
  // Bricks that break one at a time, a ball and a paddle.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    const broken = Math.floor(t * 1.5) % 30;
    for (let f = 0; f < 4; f++) for (let c = 0; c < 8; c++) {
      if (((f * 8 + c) * 7) % 32 < broken) continue;
      g.fillStyle = ['#b13e53', '#ef7d57', '#ffcd75', '#a7f070'][f]; g.fillRect(1 + c * 4, 2 + f * 2, 3, 1);
    }
    const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
    const bx = 1 + tri(t * 0.7) * (w - 3), by = 11 + tri(t * 1.1) * (h - 14);
    g.fillStyle = '#f4f4f4'; g.fillRect(Math.round(bx), Math.round(by), 1, 1);
    g.fillStyle = '#41a6f6'; g.fillRect(Math.round(THREE.MathUtils.clamp(bx - 3, 0, w - 7)), h - 2, 7, 1);
  },
  // Falling blocks that stack up.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#566c86'; g.fillRect(8, 0, 1, h); g.fillRect(23, 0, 1, h); g.fillRect(8, h - 1, 16, 1);
    const stack = ['#b13e53', '#41a6f6', '#ffcd75', '#a7f070', '#5d275d', '#ef7d57'];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) if ((x * 3 + y * 5) % 7 !== 0 || y > 2) {
      g.fillStyle = stack[(x + y * 2) % stack.length]; g.fillRect(9 + x * 2, h - 3 - y * 2, 2, 2);
    }
    const fall = Math.floor((t * 3) % 8);
    g.fillStyle = '#73eff7'; for (const [px, py] of [[0, 0], [1, 0], [2, 0], [1, 1]]) g.fillRect(13 + px * 2, 1 + fall * 1.5 + py * 2, 2, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(25, 2, 5, 1); g.fillRect(25, 4, 3, 1);
  },
  // A ship flying between stars and asteroids.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 3 ? '#566c86' : '#f4f4f4'; g.fillRect(Math.floor(((i * 37) % w) - (t * (6 + (i % 3) * 6)) % w + w) % w, (i * 11) % h, 1, 1); }
    const ny = Math.round(h / 2 + Math.sin(t * 1.1) * 6);
    g.fillStyle = '#73eff7'; g.fillRect(4, ny, 4, 2); g.fillRect(6, ny - 1, 1, 4);
    g.fillStyle = '#ef7d57'; g.fillRect(3, ny, 1, 2);
    g.fillStyle = '#ffcd75'; g.fillRect(9 + Math.floor((t * 24) % 20), ny, 2, 1);
    g.fillStyle = '#94b0c2'; for (let i = 0; i < 3; i++) { const ax = w - ((t * 8 + i * 11) % (w + 4)); g.fillRect(Math.round(ax), 4 + i * 7, 3, 3); }
  },
];
/** Game table: a star field with a planet and two ships crossing. */
const TABLE: Game = (g, t, w, h) => {
  g.fillStyle = '#1a2058'; g.fillRect(0, 0, w, h);
  // Nebula: two color patches that give the screen body under the CRT.
  g.fillStyle = '#29366f'; g.beginPath(); g.ellipse(w * 0.3, h * 0.45, 14, 8, 0.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3b5dc9'; g.beginPath(); g.ellipse(w * 0.28, h * 0.5, 8, 4, 0.4, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 40; i++) {
    const v = 2 + (i % 4) * 3, x = Math.floor(((i * 53) % w) - ((t * v) % w) + w) % w, y = (i * 29) % h;
    g.fillStyle = i % 4 === 3 ? '#f4f4f4' : i % 2 ? '#566c86' : '#94b0c2'; g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = '#ef7d57'; g.beginPath(); g.arc(w * 0.72, h * 0.32, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b13e53'; g.beginPath(); g.arc(w * 0.72 - 2, h * 0.32 - 2, 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffcd75'; g.fillRect(w * 0.72 - 11, h * 0.32, 22, 1);
  const a = t * 0.6;
  for (const [phase, color] of [[0, '#73eff7'], [Math.PI, '#a7f070']] as const) {
    const x = Math.round(w / 2 + Math.cos(a + phase) * 14), y = Math.round(h * 0.6 + Math.sin(a * 1.4 + phase) * 6);
    g.fillStyle = color; g.fillRect(x - 1, y, 3, 2); g.fillRect(x, y - 1, 1, 1);
  }
  if (Math.floor(t * 2) % 5 === 0) { g.fillStyle = '#ffcd75'; g.fillRect(w / 2 - 1, h * 0.6 - 2, 3, 3); }
};

export function arcade(): Room {
  const k = new Kit();

  // ---------------------------------------------------------------- floor and walls

  // Arcade carpet: medium blue with confetti shapes in close tones and the odd spark; low
  // contrast so that with the CRT it does not turn into noise behind the characters.
  k.floor(texture(128, 128, g => {
    const rr = random(31);
    g.fillStyle = '#46529a'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 150; i++) {
      const x = rr() * 128, y = rr() * 128, type = Math.floor(rr() * 4);
      g.fillStyle = ['#5662b0', '#6054a6', '#4874a6', '#52529c'][Math.floor(rr() * 4)];
      if (type === 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 1); g.lineTo(x + 1, y + 4); g.fill(); }
      else if (type === 1) { for (let s = 0; s < 5; s++) g.fillRect(x + s, y + (s % 2), 1, 1); }
      else if (type === 2) { g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(x, y, 3, 1);
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#a070c0', '#60a0c0', '#c0a060'][i % 3]; g.fillRect(Math.floor(rr() * 128), Math.floor(rr() * 128), 1, 1); }
    // Worn footsteps in front of the machines and the door.
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(120,130,170,0.12)'; g.fillRect(rr() * 128, 4 + rr() * 14, 3, 2); g.fillRect(4 + rr() * 14, rr() * 128, 2, 3); }
  }), '#20203a', 8);
  const m = k.outerWalls('#5a4a8a', '#2a2850');
  const walls = { n: frameOf(m.n, ROTATIONS.n), e: frameOf(m.e, ROTATIONS.e), s: frameOf(m.s, ROTATIONS.s), o: frameOf(m.o, ROTATIONS.o) };
  // The same frames on the floor: the base of each machine (cabinet, panel with joystick and buttons), the counter and
  // the carts do not go down with their wall; the tall things (screens, marquees, showcases, shelves) do.
  const ground = { n: frameOf(k.group, ROTATIONS.n), e: frameOf(k.group, ROTATIONS.e), s: frameOf(k.group, ROTATIONS.s), o: frameOf(k.group, ROTATIONS.o) };
  // Violet paint with a roller texture, a paneled wainscot, an eighties three-color stripe and neon on top.
  const paint = new THREE.MeshLambertMaterial({ map: texture(16, 16, g => {
    const rr = random(3);
    g.fillStyle = '#7e6cba'; g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 30; i++) { g.fillStyle = rr() < 0.5 ? '#8472c0' : '#7666b0'; g.fillRect(Math.floor(rr() * 16), Math.floor(rr() * 16), 2, 1); }
  }, [12, 4]) });
  const neon = k.mat('#d0a8ff', 1.3);
  const stripes = [k.mat('#e05a9a', 0.45), k.mat('#f0a040', 0.45), k.mat('#40c0d0', 0.45)];
  for (const side of Object.values(walls)) {
    thin(k.box(side, 10, HEIGHT - 0.95, 0.02, paint, 0, 0.95, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 0.95, 0.03, PANEL, 0, 0, -4.985));
    for (let x = -4.6; x < 4.7; x += 0.92) thin(k.box(side, 0.78, 0.6, 0.02, '#46428a', x + 0.46, 0.2, -4.965));
    k.box(side, 10, 0.05, 0.06, '#2a2850', 0, 0.93, -4.97);
    stripes.forEach((f, i) => thin(k.box(side, 10, 0.07, 0.025, f, 0, 1.5 + i * 0.09, -4.975)));
    thin(k.box(side, 10, 0.04, 0.05, neon, 0, 2.9, -4.95));
  }

  // ---------------------------------------------------------------- game table and chairs

  const seats = chairCircle(k, '#40406a', '#c05080');
  const tableGlass = new THREE.MeshPhongMaterial({ color: '#2a2a48', shininess: 90, specular: '#ffffff' });
  k.box(k.group, 3.3, 0.66, 2.8, '#4a3e7a', 0, 0.04, 0);
  k.box(k.group, 3.36, 0.04, 2.86, NIGHT, 0, 0, 0);
  for (const s of [-1, 1]) {
    thin(k.box(k.group, 3.32, 0.06, 0.02, stripes[0], 0, 0.42, s * 1.41));
    thin(k.box(k.group, 3.32, 0.06, 0.02, stripes[2], 0, 0.32, s * 1.41));
    thin(k.box(k.group, 0.02, 0.06, 2.82, stripes[1], s * 1.66, 0.42, 0));
  }
  k.box(k.group, 3.6, 0.06, 3.1, tableGlass, 0, 0.7, 0);
  // Screen in the center of the table.
  const tableCanvas = document.createElement('canvas'); tableCanvas.width = 48; tableCanvas.height = 36;
  const tableTex = new THREE.CanvasTexture(tableCanvas);
  tableTex.magFilter = tableTex.minFilter = THREE.NearestFilter; tableTex.colorSpace = THREE.SRGBColorSpace; tableTex.generateMipmaps = false;
  const tableScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: tableTex }));
  tableScreen.rotation.x = -Math.PI / 2; tableScreen.position.set(0, 0.765, 0); k.group.add(k.live(tableScreen));
  thin(k.box(k.group, 1.72, 0.012, 1.32, NIGHT, 0, 0.758, 0));
  // Controls on all four sides, tokens, sodas, tickets and an open pizza box.
  for (const [x, z, ry] of [[0, -1.25, 0], [0, 1.25, Math.PI], [-1.5, 0, Math.PI / 2], [1.5, 0, -Math.PI / 2]] as const) {
    const g = new THREE.Group(); g.position.set(x, 0.76, z); g.rotation.y = ry; k.group.add(g);
    thin(k.cyl(g, 0.012, 0.012, 0.08, '#2a2a3a', -0.12, 0, 0, 5));
    thin(k.cyl(g, 0.03, 0.03, 0.03, '#ef7d57', -0.12, 0.08, 0, 8));
    for (const [bx, c] of [[0.06, '#41a6f6'], [0.14, '#ffcd75'], [0.22, '#a7f070']] as const) thin(k.cyl(g, 0.022, 0.022, 0.015, k.mat(c, 0.4), bx, 0, 0.01, 8));
  }
  const token = k.polish('#e8b840', 70, '#fff0c0');
  for (const [x, z] of [[-1.05, -0.95], [1.1, 0.95], [-1.2, 0.8]] as const) {
    thin(k.cyl(k.group, 0.08, 0.07, 0.09, '#d0d4e0', x, 0.76, z, 10));
    for (let i = 0; i < 4; i++) thin(k.cyl(k.group, 0.025, 0.025, 0.008, token, x + Math.sin(i * 2) * 0.03, 0.82 + i * 0.008, z + Math.cos(i * 2) * 0.03, 8));
  }
  for (const [x, z, c] of [[0.95, -1.0, '#c4473f'], [-0.9, 1.05, '#3b5dc9'], [1.3, 0.55, '#38b764']] as const) {
    thin(k.cyl(k.group, 0.05, 0.045, 0.16, c, x, 0.76, z, 10));
    thin(k.cyl(k.group, 0.052, 0.052, 0.02, CREAM, x, 0.92, z, 10));
    thin(k.box(k.group, 0.012, 0.14, 0.012, '#ff8ab0', x + 0.015, 0.92, z)).rotation.z = 0.25;
  }
  const paper = k.mat('#f4c8d8');
  for (let i = 0; i < 6; i++) thin(k.box(k.group, 0.07, 0.006, 0.12, paper, 0.4 + i * 0.06, 0.76 + (i % 2) * 0.006, 1.0 + Math.sin(i) * 0.03, i * 0.4));
  thin(k.box(k.group, 0.5, 0.025, 0.5, '#e8dcc4', -0.85, 0.76, -0.95, 0.3));
  const lid = thin(k.box(k.group, 0.5, 0.5, 0.02, '#e8dcc4', -0.85, 0.785, -1.2, 0.3)); lid.rotation.x = -0.2;
  thin(k.cyl(k.group, 0.21, 0.21, 0.02, '#e0a050', -0.85, 0.785, -0.95, 12));
  for (let i = 0; i < 5; i++) thin(k.box(k.group, 0.04, 0.01, 0.04, '#c4473f', -0.85 + Math.sin(i * 1.3) * 0.12, 0.805, -0.95 + Math.cos(i * 1.3) * 0.12));

  // ---------------------------------------------------------------- machines

  type Screen = { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; game: Game; w: number; h: number; phase: number };
  const screens: Screen[] = [];
  const createScreen = (w: number, h: number, game: Game, phase: number) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false;
    screens.push({ g: c.getContext('2d')!, tex, game, w, h, phase });
    return new THREE.MeshBasicMaterial({ map: tex });
  };
  screens.push({ g: tableCanvas.getContext('2d')!, tex: tableTex, game: TABLE, w: 48, h: 36, phase: 0 });

  const COLORS = ['#c0507a', '#3b8ab0', '#d89a40', '#6a5ac0', '#3a9a7a', '#c06040'];
  const fronts: { x: number; color: string; wall: THREE.Group; floor: THREE.Group }[] = [];
  const liveButtons: THREE.MeshLambertMaterial[] = [];
  const machines: Interest[] = [];
  let n = 0;
  for (const [wall, floor] of [[walls.n, ground.n], [walls.o, ground.o]]) for (const x of [-2.8, 0, 2.8]) {
    const i = n++, color = COLORS[i], W = 0.92;
    const c = new THREE.Group(); c.position.set(x, 0, -4.52); wall.add(c);
    const cb = new THREE.Group(); cb.position.set(x, 0, -4.52); floor.add(cb);
    machines.push(k.point(wall, x, -4.52, 'hands'));
    // Cabinet: base, tilted control panel, body with a screen and a lit marquee.
    k.box(cb, W, 0.92, 0.76, color, 0, 0, 0);
    k.box(cb, W - 0.1, 0.5, 0.02, NIGHT, 0, 0.18, 0.38);
    for (const dx of [-0.1, 0.1]) thin(k.box(cb, 0.06, 0.1, 0.02, k.mat('#ff9040', 0.9), dx, 0.55, 0.39));
    const panel = k.box(cb, W + 0.04, 0.1, 0.42, NIGHT, 0, 0.88, 0.2); panel.rotation.x = 0.22;
    k.box(c, W, 1.08, 0.5, color, 0, 0.92, -0.13);
    for (const s of [-1, 1]) {
      thin(k.box(cb, 0.02, 0.9, 0.6, COLORS[(i + 2) % 6], s * (W / 2 + 0.005), 0.1, -0.05));
      thin(k.box(c, 0.02, 1.0, 0.6, COLORS[(i + 2) % 6], s * (W / 2 + 0.005), 1.0, -0.05));
    }
    k.box(c, W - 0.08, 0.72, 0.04, '#121424', 0, 1.1, 0.12);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.5), createScreen(32, 24, GAMES[i], i * 1.7));
    screen.position.set(0, 1.47, 0.145); screen.rotation.x = -0.08; c.add(k.live(screen));
    // The middle cabinet on the north wall shows the last attachment while nobody plays it.
    if (i === 1) display(k, c, 0.66, 0.5, 0, 1.47, 0.148, { glow: true, bg: '#0a0a12', ink: '#f4f4f4', covers: screen, busy: () => machines[1].use > 0 }, -0.08);
    k.box(c, W + 0.04, 0.34, 0.6, color, 0, 2.0, -0.12);
    const marquee = new THREE.MeshBasicMaterial({ map: texture(32, 8, g => {
      g.fillStyle = ['#ff5aa0', '#41a6f6', '#ffcd75', '#a070f0', '#38b764', '#ef7d57'][i]; g.fillRect(0, 0, 32, 8);
      g.fillStyle = '#1a1c2c'; g.fillRect(0, 6, 32, 2);
      g.fillStyle = '#f4f4f4'; for (let l = 0; l < 5; l++) g.fillRect(6 + l * 4, 2, 3, 3);
      g.fillStyle = ['#ffcd75', '#ff5aa0', '#5d275d', '#73eff7', '#ffcd75', '#f4f4f4'][i]; g.fillRect(1, 1, 3, 4); g.fillRect(28, 1, 3, 4);
    }) });
    const marqueeFront = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, 0.26), marquee);
    marqueeFront.position.set(0, 2.17, 0.185); c.add(marqueeFront);
    // Joystick and buttons on the panel.
    thin(k.cyl(cb, 0.014, 0.014, 0.12, '#2a2a3a', -0.22, 0.95, 0.24, 5));
    thin(k.cyl(cb, 0.04, 0.04, 0.04, '#ef7d57', -0.22, 1.07, 0.24, 8));
    const buttonsLight = k.mat(['#41a6f6', '#ffcd75', '#a7f070'][i % 3], 0.5);
    liveButtons.push(buttonsLight);
    for (const [bx, bz] of [[0.05, 0.27], [0.15, 0.25], [0.25, 0.23], [0.1, 0.17], [0.2, 0.15]] as const) thin(k.cyl(cb, 0.025, 0.025, 0.02, buttonsLight, bx, 0.96, bz, 8));
    fronts.push({ x, color: ['#ff8ac0', '#7ad8ff', '#ffd080', '#c0a0ff', '#80f0c0', '#ffa080'][i], wall, floor });
  }

  // ---------------------------------------------------------------- north and west: signs over the machines

  const pinkNeon = k.mat(PINK, 1.7), cyanNeon = k.mat(CYAN, 1.6), amberNeon = k.mat(AMBER, 1.6);
  sign(k, walls.n, 'ARCADE', -1.4, 2.83, -4.93, 0.07, pinkNeon, NIGHT);
  sign(k, walls.o, 'PLAY', 1.4, 2.83, -4.93, 0.07, cyanNeon, NIGHT);
  // A neon star and bolt to finish each wall.
  for (const [wall, x] of [[walls.n, 1.45], [walls.o, -1.45]] as const) {
    k.box(wall, 0.5, 0.5, 0.03, NIGHT, x, 2.33, -4.98);
    for (const [dx, dy, w, h] of [[0, 0.06, 0.05, 0.38], [-0.13, 0.2, 0.31, 0.05], [-0.08, 0.1, 0.05, 0.12], [0.08, 0.1, 0.05, 0.12]] as const)
      thin(k.box(wall, w, h, 0.03, amberNeon, x + dx, 2.33 + dy, -4.95));
  }

  // ---------------------------------------------------------------- east: plush toys, tokens and popcorn

  const e = walls.e, eb = ground.e;
  // Claw machine: a pink base, a glass case with the pile of prizes and a searching claw.
  const XG = -2.6, ZG = -4.45;
  const clawMachine = k.point(e, XG, ZG, 'hands', 0.75); // at the front of the case
  k.drink = 'tumbler';
  k.box(eb, 1.0, 0.9, 0.9, '#d05a90', XG, 0, ZG);
  thin(k.box(eb, 0.3, 0.3, 0.02, NIGHT, XG + 0.25, 0.3, ZG + 0.46));
  thin(k.box(eb, 0.24, 0.06, 0.12, '#2a2a3a', XG - 0.2, 0.9, ZG + 0.4));
  thin(k.cyl(eb, 0.03, 0.03, 0.04, '#ef7d57', XG - 0.25, 0.96, ZG + 0.4, 8));
  thin(k.cyl(eb, 0.025, 0.025, 0.02, k.mat('#a7f070', 0.8), XG - 0.12, 0.96, ZG + 0.4, 8));
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.43, 0.43]) k.box(e, 0.05, 1.12, 0.05, METAL, XG + dx, 0.9, ZG + dz);
  const glass = new THREE.MeshBasicMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[0.92, 0, 0.44, 0], [0.82, 0.47, 0, Math.PI / 2], [0.82, -0.47, 0, Math.PI / 2]] as const) {
    const v = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), glass)); v.position.set(XG + x, 1.45, ZG + z); v.rotation.y = ry; e.add(v);
  }
  k.box(e, 1.04, 0.32, 0.94, '#d05a90', XG, 2.02, ZG);
  const plushiesMarquee = k.mat('#ffd0e8', 1.1);
  thin(k.box(e, 0.9, 0.18, 0.02, plushiesMarquee, XG, 2.09, ZG + 0.475));
  const PLUSH = ['#ffcd75', '#73eff7', '#ff8ab0', '#a7f070', '#c0a0ff', '#ef7d57'];
  const rp = random(17);
  for (let i = 0; i < 16; i++) {
    const x = XG + (rp() - 0.5) * 0.7, z = ZG + (rp() - 0.5) * 0.6, y = 0.9 + (i > 9 ? 0.12 : 0), c = PLUSH[i % PLUSH.length];
    thin(k.box(eb, 0.15, 0.13, 0.13, c, x, y, z, rp() * 3));
    thin(k.box(eb, 0.04, 0.04, 0.03, c, x - 0.04, y + 0.13, z, 0)); thin(k.box(eb, 0.04, 0.04, 0.03, c, x + 0.04, y + 0.13, z, 0));
  }
  thin(k.box(e, 0.26, 0.4, 0.26, '#e8e0f0', XG + 0.3, 0.9, ZG + 0.25));
  const claw = k.live(new THREE.Group()); e.add(claw);
  const cable = thin(k.box(claw, 0.012, 1, 0.012, '#d8dce4', 0, 0, 0));
  k.box(claw, 0.1, 0.06, 0.1, METAL, 0, -0.06, 0).castShadow = false;
  const fingers = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.rotation.y = (i / 3) * Math.PI * 2; p.position.y = -0.06; claw.add(p);
    const d = new THREE.Group(); d.position.x = 0.04; p.add(d);
    thin(k.box(d, 0.015, 0.12, 0.015, METAL, 0, -0.12, 0));
    return d;
  });
  // Token changer with a display and a tray, and a neon bolt on top.
  const XF = 0.4;
  k.box(eb, 0.62, 0.95, 0.45, '#3b8ab0', XF, 0, -4.76);
  k.box(e, 0.62, 0.6, 0.45, '#3b8ab0', XF, 0.95, -4.76);
  k.box(e, 0.66, 0.08, 0.49, '#2a5a80', XF, 1.55, -4.76);
  const tokensVisor = new THREE.MeshBasicMaterial({ map: texture(24, 10, g => {
    g.fillStyle = '#1a1c2c'; g.fillRect(0, 0, 24, 10);
    g.fillStyle = '#ffcd75'; g.beginPath(); g.arc(5, 5, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ef7d57'; g.fillRect(4, 4, 2, 2);
    g.fillStyle = '#a7f070'; for (let i = 0; i < 4; i++) g.fillRect(10 + i * 3, 3, 2, 4);
  }) });
  const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.21), tokensVisor); visor.position.set(XF, 1.25, -4.53); e.add(visor);
  thin(k.box(eb, 0.3, 0.12, 0.04, k.mat('#ffd890', 0.5), XF, 0.8, -4.52));
  k.box(eb, 0.4, 0.06, 0.16, METAL, XF, 0.32, -4.47);
  for (let i = 0; i < 5; i++) thin(k.cyl(eb, 0.025, 0.025, 0.008, token, XF - 0.1 + i * 0.05, 0.38, -4.46 + Math.sin(i) * 0.03, 8));
  k.box(e, 0.6, 0.6, 0.03, NIGHT, XF, 2.05, -4.98);
  for (const [dx, dy, w, h, rz] of [[0.04, 0.42, 0.06, 0.3, -0.35], [-0.03, 0.27, 0.22, 0.05, 0], [-0.05, 0.08, 0.06, 0.3, -0.35]] as const)
    thin(k.box(e, w, h, 0.03, amberNeon, XF + dx, 2.05 + dy, -4.95)).rotation.z = rz;
  // Popcorn cart: wheels, a case with the kettle and the popping popcorn.
  const XC = 4.0, ZC = -4.55;
  for (const dx of [-0.3, 0.3]) { const wheel = k.cyl(eb, 0.14, 0.14, 0.04, NIGHT, 0, 0, 0, 12); wheel.rotation.x = Math.PI / 2; wheel.position.set(XC + dx, 0.14, ZC + 0.32); }
  k.box(eb, 0.86, 0.78, 0.6, '#c4473f', XC, 0.12, ZC);
  for (let i = 0; i < 4; i++) thin(k.box(eb, 0.08, 0.6, 0.02, CREAM, XC - 0.3 + i * 0.2, 0.2, ZC + 0.31));
  k.box(eb, 0.86, 0.04, 0.6, '#d8dce4', XC, 0.9, ZC);
  for (const dx of [-0.41, 0.41]) for (const dz of [-0.28, 0.28]) thin(k.box(e, 0.03, 0.62, 0.03, '#d8dce4', XC + dx, 0.94, ZC + dz));
  const showcase = new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[0.8, 0, 0.29, 0], [0.56, 0.42, 0, Math.PI / 2], [0.56, -0.42, 0, Math.PI / 2]] as const) {
    const v = k.effect(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.6), showcase)); v.position.set(XC + x, 1.24, ZC + z); v.rotation.y = ry; e.add(v);
  }
  const popcorn = k.mat('#fff0c0', 0.25);
  for (let i = 0; i < 14; i++) thin(k.box(eb, 0.07, 0.06, 0.07, i % 4 ? popcorn : '#ffd870', XC - 0.3 + (i % 7) * 0.1, 0.94 + Math.floor(i / 7) * 0.05, ZC - 0.1 + (i % 3) * 0.08, i));
  k.cyl(e, 0.13, 0.11, 0.12, METAL, XC + 0.1, 1.36, ZC, 10);
  thin(k.box(e, 0.02, 0.18, 0.02, METAL, XC + 0.1, 1.48, ZC));
  k.box(e, 0.92, 0.06, 0.66, '#c4473f', XC, 1.56, ZC);
  const popcornLight = k.mat('#fff0b0', 1.0);
  thin(k.box(e, 0.6, 0.02, 0.3, popcornLight, XC, 1.54, ZC));
  for (let i = 0; i < 5; i++) thin(k.box(e, 0.18, 0.18, 0.66, i % 2 ? CREAM : '#c4473f', XC - 0.36 + i * 0.18, 1.62, ZC, 0)).rotation.z = Math.PI / 4;

  // Dance machine between the claw machine and the changer: a cabinet with a screen of rising arrows, speakers,
  // light tubes on the beat and the platform on the floor (in the room: it shows even when the wall goes down) with four arrows.
  const XB = -1.0;
  const dance = k.point(e, XB, -4.53, 'dance', 0.5);
  k.box(eb, 0.92, 0.95, 0.46, PANEL, XB, 0, -4.75);
  k.box(e, 0.92, 1.15, 0.36, '#2a2650', XB, 0.95, -4.8);
  k.box(e, 0.98, 0.26, 0.5, PANEL, XB, 2.1, -4.76);
  for (const dx of [-0.24, 0.24]) for (const [r, c, z] of [[0.14, NIGHT, -4.51], [0.07, '#5a5680', -4.49]] as const) {
    const speaker = k.cyl(eb, r, r, 0.03, c, 0, 0, 0, 12);
    speaker.rotation.x = Math.PI / 2; speaker.position.set(XB + dx, 0.55, z); speaker.castShadow = false;
  }
  let dancing = false;
  const ARROWS = ['00100', '01110', '11111', '00100', '00100'];
  const arrow = (g: CanvasRenderingContext2D, x: number, y: number, rotation: number, color: string) => {
    g.fillStyle = color;
    ARROWS.forEach((row, f) => [...row].forEach((c, col) => {
      if (c !== '1') return;
      const [dx, dy] = [[col, f], [4 - f, col], [4 - col, 4 - f], [f, 4 - col]][rotation];
      g.fillRect(x + dx, y + dy, 1, 1);
    }));
  };
  const ARROW_COLOR = [PINK, CYAN, AMBER, '#a7f070'], ARROW_ROTATION = [3, 2, 0, 1]; // left, down, up, right
  const danceScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.66), createScreen(26, 28, (g, t, w, h) => {
    g.fillStyle = '#16102c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2050'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    const rhythm = dancing ? 1.4 : 0.5;
    for (let c = 0; c < 4; c++) {
      arrow(g, 1 + c * 6, 2, ARROW_ROTATION[c], '#6a6090');
      for (let k2 = 0; k2 < 3; k2++) {
        const v = (t * rhythm + k2 / 3 + c * 0.37) % 1, y = Math.round(h - 4 - v * (h - 4));
        if ((c * 3 + k2) % 2 === 0 || dancing) arrow(g, 1 + c * 6, y, ARROW_ROTATION[c], ARROW_COLOR[c]);
      }
    }
    if (dancing && Math.sin(t * 5.6) > 0.7) { g.fillStyle = '#ffcd75'; g.fillRect(4, h - 3, w - 8, 2); } // PERFECT!
  }, 2.1));
  danceScreen.position.set(XB, 1.55, -4.615); e.add(k.live(danceScreen));
  const danceTubes = [PINK, CYAN].map(c => k.mat(c, 1.0));
  for (const [i, dx] of [[0, -0.5], [1, 0.5]] as const) thin(k.box(e, 0.05, 1.9, 0.05, danceTubes[i], XB + dx, 0.2, -4.56));
  sign(k, e, 'DANCE', XB, 2.78, -4.93, 0.05, pinkNeon, NIGHT);
  // Platform: a metal base and three by three panels; the four arrows light up with each step.
  const PX = 4.05, PZ = XB;
  k.box(k.group, 0.9, 0.02, 0.9, METAL, PX, 0.004, PZ);
  const floorArrows = ARROW_COLOR.map((c, i) => {
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: 0.25, map: texture(10, 10, g => {
      g.fillStyle = '#3a3670'; g.fillRect(0, 0, 10, 10); arrow(g, 2, 2, ARROW_ROTATION[i], '#ffffff');
    }) });
    // Toward the machine (world +x) is "up" on the platform.
    const [dx, dz] = [[0, -0.28], [-0.28, 0], [0.28, 0], [0, 0.28]][i];
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), mat);
    p.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); p.position.set(PX + dx, 0.026, PZ + dz); p.receiveShadow = true;
    k.group.add(p);
    return mat;
  });
  for (const [dx, dz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28], [0, 0]]) thin(k.box(k.group, 0.26, 0.012, 0.26, '#2a2650', PX + dx, 0.024, PZ + dz));

  // ---------------------------------------------------------------- south: window, door, clock and prizes

  const s = walls.s, sb = ground.s;
  window(k, s, { x: -2.6, z: -4.99, rotation: 0, base: 0.9, width: 2.4, height: 1.6, frame: '#2a2850', landscape: 'city', beam: 1.2, leaves: [4, 2] });
  // Glass door with a panic bar; the time of day shows outside.
  const XP = -0.4;
  k.box(s, 1.2, 2.35, 0.08, '#2a2850', XP, 0, -4.97);
  for (const x of [-0.5, 0.5]) k.box(s, 0.08, 2.25, 0.06, METAL, XP + x, 0, -4.92);
  k.box(s, 1.08, 0.1, 0.06, METAL, XP, 2.2, -4.92);
  k.box(s, 1.08, 0.2, 0.06, METAL, XP, 0, -4.92);
  const outside = new THREE.MeshBasicMaterial();
  thin(k.box(s, 0.94, 2.0, 0.02, outside, XP, 0.2, -4.94));
  thin(k.box(s, 0.9, 0.06, 0.08, '#d8dce4', XP, 1.0, -4.86));
  k.box(s, 1.1, 0.02, 0.6, '#2a2850', XP, 0, -4.6);
  clock(k, s, XP, 2.62, -4.99, 0, 0.18, '#f4f4f4', '#2a2850');
  // Prize counter: a showcase with toys, shelves of plush toys, a ticket counter and a sign.
  const XM = 2.7;
  k.box(sb, 2.0, 0.85, 0.5, '#3a3670', XM, 0, -4.4);
  k.box(sb, 2.04, 0.04, 0.54, '#d8dce4', XM, 0.85, -4.4);
  thin(k.box(sb, 1.9, 0.5, 0.02, k.mat('#fff4e0', 0.5), XM, 0.25, -4.14));
  for (let i = 0; i < 8; i++) thin(k.box(sb, 0.12, 0.12, 0.1, PLUSH[i % 6], XM - 0.8 + i * 0.23, 0.38, -4.25, i * 0.4));
  for (let f = 0; f < 3; f++) {
    const y = 1.2 + f * 0.42;
    k.box(s, 2.0, 0.04, 0.3, '#d8dce4', XM, y, -4.85);
    for (let i = 0; i < 9; i++) {
      const c = PLUSH[(i + f * 2) % 6], x = XM - 0.86 + i * 0.215;
      thin(k.box(s, 0.15, 0.17, 0.14, c, x, y + 0.04, -4.84, (i % 3 - 1) * 0.25));
      thin(k.box(s, 0.045, 0.045, 0.03, c, x - 0.045, y + 0.21, -4.84)); thin(k.box(s, 0.045, 0.045, 0.03, c, x + 0.045, y + 0.21, -4.84));
      thin(k.box(s, 0.06, 0.02, 0.01, NIGHT, x, y + 0.13, -4.765));
    }
  }
  sign(k, s, 'PRIZES', XM, 2.95, -4.93, 0.055, cyanNeon, NIGHT);
  // Ticket counter: rising red numbers and a strip that comes out.
  const ticketsCanvas = document.createElement('canvas'); ticketsCanvas.width = 24; ticketsCanvas.height = 8;
  const texTickets = new THREE.CanvasTexture(ticketsCanvas);
  texTickets.magFilter = texTickets.minFilter = THREE.NearestFilter; texTickets.colorSpace = THREE.SRGBColorSpace; texTickets.generateMipmaps = false;
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const paintTickets = (value: number) => {
    const g = ticketsCanvas.getContext('2d')!;
    g.fillStyle = '#1a0a10'; g.fillRect(0, 0, 24, 8);
    String(value).padStart(5, '0').split('').forEach((d, i) => {
      [...DIGITS[Number(d)]].forEach((b, j) => { g.fillStyle = b === '1' ? '#ff4a4a' : '#3a1418'; g.fillRect(2 + i * 4 + (j % 3), 1 + Math.floor(j / 3), 1, 1); });
    });
    texTickets.needsUpdate = true;
  };
  k.box(sb, 0.42, 0.34, 0.32, '#c4473f', XM + 0.6, 0.89, -4.42);
  const visorTickets = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshBasicMaterial({ map: texTickets }));
  visorTickets.position.set(XM + 0.6, 1.12, -4.255); sb.add(visorTickets);
  const strip = k.live(thin(k.box(sb, 0.08, 0.004, 0.2, paper, XM + 0.6, 0.95, -4.16)));
  for (let i = 0; i < 4; i++) thin(k.box(sb, 0.09, 0.006, 0.16, paper, XM - 0.3 + i * 0.03, 0.89 + i * 0.006, -4.3, i * 0.3));

  // Air hockey under the window, for two: a surface with tiny holes, goals at the ends, a neon rail,
  // a puck and two mallets. It is in the room (not on the wall): it shows in all four views, with or without the wall down.
  const HX = 2.45, HZ = 4.3, HL = 1.3, HW = 0.66, HY = 0.72;
  const hockey = k.couple(k.group, 'hockey', [HX - HL / 2 - 0.42, HZ], [HX + HL / 2 + 0.42, HZ], [HX, HZ]);
  hockey[0].public = true;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(k.group, 0.07, HY - 0.2, 0.07, NIGHT, HX + sx * (HL / 2 - 0.1), 0, HZ + sz * (HW / 2 - 0.08));
  k.box(k.group, HL, 0.22, HW, PANEL, HX, HY - 0.22, HZ);
  for (const sz of [-1, 1]) thin(k.box(k.group, HL - 0.1, 0.05, 0.01, k.mat(PINK, 0.6), HX, HY - 0.14, HZ + sz * (HW / 2 + 0.005)));
  thin(k.box(k.group, HL - 0.06, 0.02, HW - 0.06, new THREE.MeshLambertMaterial({ map: texture(52, 26, g => {
    g.fillStyle = '#e8f0f8'; g.fillRect(0, 0, 52, 26);
    g.fillStyle = '#b8c8dc'; for (let y = 2; y < 26; y += 3) for (let x = (y % 2) + 2; x < 52; x += 3) g.fillRect(x, y, 1, 1);
    g.fillStyle = '#e04050'; g.fillRect(25, 0, 2, 26);
    g.strokeStyle = '#4060d0'; g.lineWidth = 1;
    g.beginPath(); g.arc(26, 13, 5, 0, Math.PI * 2); g.stroke();
    for (const x of [0, 52]) { g.beginPath(); g.arc(x, 13, 7, 0, Math.PI * 2); g.stroke(); }
  }) }), HX, HY, HZ));
  const railing = k.mat(CYAN, 0.5);
  for (const sz of [-1, 1]) k.box(k.group, HL, 0.05, 0.04, railing, HX, HY, HZ + sz * (HW / 2 - 0.02));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(k.group, 0.04, 0.05, HW / 2 - 0.12, railing, HX + sx * (HL / 2 - 0.02), HY, HZ + sz * (HW / 4 + 0.06));
  for (const sx of [-1, 1]) thin(k.box(k.group, 0.02, 0.03, 0.2, NIGHT, HX + sx * (HL / 2 - 0.01), HY + 0.005, HZ));
  const disc = k.live(thin(k.cyl(k.group, 0.045, 0.045, 0.016, k.mat('#ff4060', 0.4), HX, HY + 0.02, HZ, 12)));
  const decks = [PINK, CYAN].map(c => {
    const g = k.live(new THREE.Group()); k.group.add(g);
    const mat = k.mat(c, 0.35);
    thin(k.cyl(g, 0.055, 0.06, 0.025, mat, 0, 0, 0, 12)); thin(k.cyl(g, 0.022, 0.022, 0.06, mat, 0, 0.025, 0, 8));
    k.fuse(g);
    return g;
  });
  // Air coming out of the table when it is on.
  const air = particles(k, k.group, 10, {
    color: '#e8f8ff', size: 0.015, life: 0.8, shine: true,
    pos: (q, u, _t, out) => out.set(HX + (q[0] - 0.5) * (HL - 0.1), HY + 0.03 + u * 0.12, HZ + (q[1] - 0.5) * (HW - 0.1)),
  });

  // Two who meet to chat in the northeast corner, between the machines and the claw machine.
  k.couple(k.group, 'chat', [3.75, -3.85], [4.5, -3.85]);
  // At the prize counter, one trades the tickets for a plush toy and gives it to the other, who hugs it.
  const [prize] = k.couple(k.group, 'lend', [-2.75, 3.7], [-2.0, 3.7]);
  prize.carries = 'plush';

  // Foosball against the east wall, for two (one on each side): a wooden cabinet, a lined field, goals, four rods
  // with their players (red on one side, blue on the other) and the ball. While they play, the rods spin and slide and the
  // ball goes from one goal to the other. It is in the room (not on the wall): it shows in all four views.
  const FX = 3.6, FZ = 2.35, FA = 0.7, FL = 1.2, FY = 0.8;
  const foosball = k.couple(k.group, 'foosball', [FX - FA / 2 - 0.45, FZ], [FX + FA / 2 + 0.45, FZ], [FX, FZ]);
  foosball[0].public = true;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(k.group, 0.07, FY - 0.25, 0.07, '#5a3a26', FX + sx * (FA / 2 - 0.06), 0, FZ + sz * (FL / 2 - 0.08));
  k.box(k.group, FA, 0.06, FL, '#5a3a26', FX, FY - 0.3, FZ);
  for (const sx of [-1, 1]) k.box(k.group, 0.05, 0.3, FL, '#8a5a3a', FX + sx * (FA / 2 - 0.025), FY - 0.25, FZ);
  for (const sz of [-1, 1]) k.box(k.group, FA - 0.1, 0.3, 0.05, '#8a5a3a', FX, FY - 0.25, FZ + sz * (FL / 2 - 0.025));
  thin(k.box(k.group, FA - 0.1, 0.012, FL - 0.1, new THREE.MeshLambertMaterial({ map: texture(12, 22, g => {
    g.fillStyle = '#3f9a4a'; g.fillRect(0, 0, 12, 22);
    g.fillStyle = '#4caa56'; for (let y = 0; y < 22; y += 4) g.fillRect(0, y, 12, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 10, 12, 1); g.fillRect(4, 0, 4, 1); g.fillRect(4, 21, 4, 1);
    g.strokeStyle = '#f4f4f4'; g.lineWidth = 1; g.beginPath(); g.arc(6, 10.5, 2.5, 0, Math.PI * 2); g.stroke();
  }) }), FX, FY - 0.24, FZ));
  for (const sz of [-1, 1]) thin(k.box(k.group, 0.22, 0.08, 0.03, NIGHT, FX, FY - 0.23, FZ + sz * (FL / 2 - 0.06)));
  // Rods from west to east: each player handles two (the handles on their side).
  const bars = [-0.42, -0.14, 0.14, 0.42].map((dz, i) => {
    const g = k.live(new THREE.Group()); g.position.set(FX, FY - 0.05, FZ + dz); k.group.add(g);
    const red = i % 2 === 0, side = red ? -1 : 1;
    const bar = thin(k.cyl(g, 0.012, 0.012, FA + 0.16, METAL, 0, 0, 0, 6)); bar.rotation.z = Math.PI / 2; bar.position.y = 0;
    const handle = thin(k.cyl(g, 0.03, 0.03, 0.08, NIGHT, 0, 0, 0, 8)); handle.rotation.z = Math.PI / 2; handle.position.set(side * (FA / 2 + 0.1), 0, 0);
    const n = i === 0 || i === 3 ? 1 : 2;
    for (let j = 0; j < n; j++) {
      const x = n === 1 ? 0 : (j - 0.5) * 0.26;
      thin(k.box(g, 0.045, 0.13, 0.04, red ? '#d04050' : '#3b6ad0', x, -0.13, 0));
      thin(k.box(g, 0.04, 0.04, 0.04, '#f0c8a0', x, 0.0, 0));
    }
    k.fuse(g);
    return g;
  });
  const foosballBall = k.live(thin(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), k.mat('#f4f4f4')))); k.group.add(foosballBall);

  // Plastic plant in the northwest corner of the west wall (between the machines and the north wall).
  const o = walls.o;
  k.cyl(o, 0.22, 0.18, 0.4, '#2a2850', 4.2, 0, -4.4, 10);
  const leaves = [0, 1, 2, 3, 4, 5].map(i => {
    const a = i * 1.05, height = 0.6 + (i % 3) * 0.2;
    const p = new THREE.Group(); p.position.set(4.2, 0.4, -4.4); p.rotation.set(Math.cos(a) * 0.4, a, Math.sin(a) * 0.4); o.add(p);
    k.box(p, 0.03, height, 0.03, '#2f6a4a', 0, 0, 0);
    k.box(p, 0.2, 0.26, 0.04, i % 2 ? '#38b764' : '#2f8a54', 0, height - 0.12, 0.02);
    return p;
  });
  rock(k, leaves, 0.03, 0.45);

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#eee8ff', '#7a6a9a', 2.0], night: ['#b8a8f0', '#5a4a88', 1.6], sun: { dir: [2, 8, 10], i: 1.3, moon: 0.35 } });
  // Three real lights: each row of machines and the table. The rest are pools and halos.
  const rowN = light.practice('#7ad8ff', 3.2, 0, 1.6, -3.4, { reach: 6, day: 1, blink: 'tube' });
  const rowO = light.practice('#ff8ac0', 3.2, -3.4, 1.6, 0, { reach: 6, day: 1, blink: 'tube' });
  const table = light.practice('#a0c8ff', 2.4, 0, 1.4, 0, { reach: 4.5, day: 1 });
  const neons = light.practice('#d0a8ff', 1, 0, 2.8, 0, { day: 0.55, blink: 'neon', emissive: [neon, pinkNeon, cyanNeon, amberNeon], fake: true });
  const plushies = light.practice('#ffd0e8', 1, 0, 2, 0, { day: 1, emissive: [plushiesMarquee, popcornLight], fake: true });
  fronts.forEach((f, i) => {
    const row = i < 3 ? rowN : rowO;
    puddle(k, f.floor, f.x, 0.012, -3.4, 1.4, 1.5, f.color, 0.3, () => row.f);
    halo(k, f.wall, f.x, 1.47, -4.2, 0.5, f.color, 0.18, () => row.f);
  });
  puddle(k, k.group, 0, 0.775, 0, 3.0, 2.6, '#7ab8ff', 0.18, () => table.f);
  halo(k, k.group, 0, 0.9, 0, 0.9, '#7ab8ff', 0.16, () => table.f);
  // Table light on the faces: a cool halo between each chair and the screen. It only tints whoever faces
  // the camera; for someone with their back to it, their own body blocks it.
  for (const { pos } of seats) halo(k, k.group, pos.x * 0.86, 1.08, pos.z * 0.86, 0.32, '#8ad0ff', 0.16, () => table.f);
  puddle(k, eb, XG, 0.012, -3.7, 1.4, 1.2, '#ff9ad0', 0.26, () => plushies.f);
  halo(k, e, XG, 1.5, -4.3, 0.55, '#ffc0e0', 0.2, () => plushies.f);
  puddle(k, eb, XC, 0.012, -3.9, 1.1, 1.0, '#fff0b0', 0.22, () => plushies.f);
  halo(k, e, XC, 1.3, -4.4, 0.4, '#fff0b0', 0.25, () => plushies.f);
  halo(k, walls.n, -1.4, 2.6, -4.85, 0.7, PINK, 0.22, () => neons.f);
  halo(k, walls.o, 1.4, 2.6, -4.85, 0.6, CYAN, 0.22, () => neons.f);
  halo(k, s, XM, 2.75, -4.85, 0.55, CYAN, 0.2, () => neons.f);
  puddle(k, sb, XM, 0.012, -3.7, 2.2, 1.0, '#fff4e0', 0.18, () => plushies.f);

  // ---------------------------------------------------------------- particles

  // Floating neon specks, popcorn popping in the case and sparks on the claw.
  particles(k, k.group, 12, {
    color: '#d0a8ff', size: 0.03, life: 12, shine: true,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 8 + Math.sin(t * 0.3 + q[2] * 6) * 0.3, 1.0 + ((q[1] + u * 0.5) % 1) * 1.7, (q[2] - 0.5) * 8),
  });
  particles(k, e, 8, {
    color: '#fff4d0', size: 0.045, life: 0.9,
    pos: (q, u, _t, out) => out.set(XC - 0.3 + q[0] * 0.6, 1.0 + Math.sin(u * Math.PI) * (0.25 + q[1] * 0.2), ZC - 0.15 + q[2] * 0.3),
  });
  particles(k, e, 6, {
    color: '#fff0f8', size: 0.025, life: 3, shine: true,
    pos: (q, u, t, out) => out.set(XG + (q[0] - 0.5) * 0.8, 1.0 + ((q[1] + u) % 1) * 0.95, ZG + (q[2] - 0.5) * 0.7 + Math.sin(t + q[0] * 6) * 0.02),
  });

  // ---------------------------------------------------------------- life

  const frac = (x: number) => x - Math.floor(x);
  let last = -1, tickets = 1200 + Math.floor(Math.random() * 300);
  paintTickets(tickets);
  k.each(({ t, moving, end, hour }) => {
    const live = moving && !end;
    const col = exterior(hour);
    outside.color.copy(col.horizon).lerp(col.sky, 0.4);
    // Screens at 10 frames per second; still without motion; off when the room closes.
    const step = live ? Math.floor(t * 10) : 0;
    if (step !== last) {
      last = step;
      for (const p of screens) {
        p.game(p.g, live ? t + p.phase : p.phase + 3, p.w, p.h);
        if (end) { p.g.fillStyle = 'rgba(10,10,20,0.75)'; p.g.fillRect(0, 0, p.w, p.h); }
        p.tex.needsUpdate = true;
      }
      // The counter adds in bursts, as when someone wins tickets.
      if (live && frac(t / 9) < 0.25) paintTickets(++tickets);
    }
    strip.scale.z = live ? 0.4 + frac(t / 9) * 2.4 : 1;
    strip.position.z = -4.26 + 0.1 * strip.scale.z;
    // With someone playing, the buttons blink fast.
    liveButtons.forEach((b, i) => { b.emissiveIntensity = end ? 0.1 : live && Math.sin(t * (machines[i].use ? 14 : 2.3) + i * 1.9) > 0.6 ? 1.2 : 0.45; });
    // Dance machine: with someone on it, the screen speeds up, the tubes pulse and each floor arrow lights up
    // with its step (the same rhythm as `dance`: one step every half cycle at 5.6 rad/s).
    dancing = live && dance.use > 0;
    const hit = dancing ? Math.abs(Math.sin(t * 5.6)) : 0, which = Math.floor(t * 5.6 / Math.PI) % 4;
    danceTubes.forEach((m, i) => { m.emissiveIntensity = end ? 0.15 : dancing ? 0.6 + 1.2 * (i === which % 2 ? hit : 0.3) : 0.8; });
    floorArrows.forEach((m, i) => { m.emissiveIntensity = end ? 0.1 : dancing ? (i === which ? 1.6 * hit + 0.3 : 0.3) : live ? 0.25 + 0.25 * Math.max(0, Math.sin(t * 1.2 - i * 1.5)) : 0.25; });
    // Hockey: with both playing, the puck goes back and forth bouncing off the rails and each mallet follows it in its half.
    const play = live && hockey[0].use + hockey[1].use > 0;
    air.visible = play;
    const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1) * 2 - 1;
    const dx = play ? tri(t * 0.55) * (HL / 2 - 0.1) : 0, dz = play ? tri(t * 0.83 + 0.3) * (HW / 2 - 0.09) : 0;
    disc.position.set(HX + dx, HY + 0.028, HZ + dz);
    decks.forEach((m, i) => {
      const side = i ? 1 : -1, near = play && Math.sign(dx) === side ? Math.min(1, Math.abs(dx) / (HL / 2)) : 0;
      m.position.set(HX + side * (HL / 2 - 0.12 - 0.18 * near), HY + 0.02, HZ + (play ? dz * (0.4 + 0.5 * near) : 0));
    });
    // Foosball: with both playing, the ball goes back and forth between the goals and each rod spins and slides after it.
    const kick = live && foosball[0].use + foosball[1].use > 0;
    const bz = kick ? tri(t * 0.62 + 0.2) * (FL / 2 - 0.12) : 0, bx = kick ? tri(t * 1.07) * (FA / 2 - 0.1) : 0;
    foosballBall.position.set(FX + bx, FY - 0.21, FZ + bz);
    bars.forEach((g, i) => {
      g.rotation.x = kick ? Math.sin(t * 7 + i * 1.3) * 0.5 + (Math.abs(bz - (g.position.z - FZ)) < 0.1 ? Math.sin(t * 20) * 0.8 : 0) : 0;
      g.position.x = FX + (kick ? THREE.MathUtils.clamp(bx * 0.8, -0.08, 0.08) : 0);
    });
    // Claw: it travels across the case, goes down, closes its fingers and rises.
    const c = live ? frac(t / (clawMachine.use ? 4 : 8)) : 0; // with someone playing, the claw moves faster
    const low = c < 0.6 ? 0 : c < 0.72 ? (c - 0.6) / 0.12 : c < 0.82 ? 1 : 1 - (c - 0.82) / 0.18;
    const gx = live ? Math.sin(t * 0.45) * 0.28 : 0, gz = live ? Math.cos(t * 0.31) * 0.22 : 0;
    const idle = c >= 0.6 ? Math.sin(Math.floor(t / 8) * 3.1) * 0.25 : 0;
    claw.position.set(XG + (c >= 0.6 ? idle : gx), 1.92 - low * 0.7, ZG + (c >= 0.6 ? 0 : gz));
    cable.scale.y = 0.1 + low * 0.7; cable.position.y = cable.scale.y / 2 - 0.02;
    const closes = c > 0.72 && c < 0.95 ? 0.5 : 0;
    fingers.forEach(d => { d.rotation.z = closes; });
  });

  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  detailsInSeats(k, 'arcade', seats.map(l => ({ l, backrest: [0.4, 0.26], table: [1.4, 0.76] })));
  return k.room('arcade', '#141428', seats);
}
