// Office: a loft studio. A meeting table in the center; a brick wall with a whiteboard, a video call TV,
// a printer and a clock to the north; a steel window with blinds, a planter and a golf mat to the west; a kitchen with
// an espresso machine, a water cooler and lockers to the east; a desk, a corkboard, a door and a coat rack to the south, with a ping pong table
// in front of the corkboard (the meeting table is shorter on that side to make room for it). At the whiteboard one
// explains something to another; in the kitchen one makes a coffee for another. Each wall is built in its local frame (inner
// face at z = -5, the room toward +z), so everything tall goes down with its wall in all four views.
import * as THREE from 'three';
import {
  HEIGHT, Kit, Lights, random, puddle, thin, halo, place, rock, particles, clock, texture, steam, window,
  type Place, type Room,
} from './common';
import { ROTATIONS, detailsInSeats, back, frameOf, screen, display } from './pieces';
import { PINGPONG } from '../characters3d/actions';

const WHITE = '#eef1f3', PAPER = '#fbfaf5', GRAY = '#a7b4c4', DARK_GRAY = '#7a8ba2', BOARD = '#55667d', INK = '#3a4a5e';
const BLACK = '#24303f', BLACK2 = '#141b26', BLUE = '#2f5180', DARK_BLUE = '#1f3550', SKY = '#6fd0ff', ORANGE = '#d4682f';
const GREEN = '#4c8a54', DARK_GREEN = '#2f5e3e', LIGHT_GREEN = '#86c46c', WOOD = '#a07a52', LIGHT_WOOD = '#c9a478';
const RED = '#e05a5a', CREAM = '#ffd8a8', ALU = '#c3cad2', PETROL = '#4f7a78', POT = '#9aa3ad';
const TABLE = 0.86;

export function office(): Room {
  const k = new Kit();

  // ---------------------------------------------------------------- floor, walls and rug

  // Polished concrete in large slabs, with tones, pores and joints.
  k.floor(texture(128, 128, g => {
    const r = random(71);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      g.fillStyle = ['#8d97a3', '#8a94a0', '#939da9', '#87919d'][Math.floor(r() * 4)]; g.fillRect(x * 16, y * 16, 16, 16);
    }
    for (let i = 0; i < 520; i++) { g.fillStyle = r() < 0.5 ? '#86909c' : '#99a3ae'; g.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1); }
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(60,70,84,0.18)'; g.fillRect(Math.floor(r() * 120), Math.floor(r() * 124), 6 + Math.floor(r() * 6), 1); }
    g.fillStyle = '#7d8793'; for (let i = 0; i < 128; i += 16) { g.fillRect(i, 0, 1, 128); g.fillRect(0, i, 128, 1); }
  }), '#3a4552', 28);
  const m = k.outerWalls('#d6dade', '#4a5a6e');
  const n = frameOf(m.n, ROTATIONS.n), e = frameOf(m.e, ROTATIONS.e), s = frameOf(m.s, ROTATIONS.s), o = frameOf(m.o, ROTATIONS.o);
  // The same frames on the floor: the low things (the kitchen, the desk, the TV and printer cabinets, the planter)
  // do not go down with their wall; the tall ones (cupboards, lockers, whiteboard, corkboard) do. So the front of the view is not empty.
  const nb = frameOf(k.group, ROTATIONS.n), eb = frameOf(k.group, ROTATIONS.e), sb = frameOf(k.group, ROTATIONS.s), ob = frameOf(k.group, ROTATIONS.o);

  // North: exposed brick. The other three: warm paint over a petrol-blue wainscot with a molding.
  const brick = new THREE.MeshLambertMaterial({ map: texture(32, 32, g => {
    const r = random(5);
    g.fillStyle = '#cfc6ba'; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 32; x += 8) {
      g.fillStyle = ['#a4553f', '#9a4d39', '#b0624a', '#8e4634', '#a85a42', '#b56a50'][Math.floor(r() * 6)]; g.fillRect(x + 1, y + 1, 7, 3);
      if (r() < 0.3) { g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + 1 + Math.floor(r() * 5), y + 1, 2, 1); }
      if (r() < 0.2) { g.fillStyle = 'rgba(40,20,16,0.25)'; g.fillRect(x + 2 + Math.floor(r() * 4), y + 3, 3, 1); }
    }
  }, [8, 4]) });
  thin(k.box(n, 10, HEIGHT, 0.02, brick, 0, 0, -4.99)).receiveShadow = true;
  for (const side of [e, s, o]) {
    thin(k.box(side, 10, HEIGHT - 0.95, 0.02, '#e4e1d9', 0, 0.95, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 0.95, 0.02, PETROL, 0, 0, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 0.05, 0.04, WHITE, 0, 0.93, -4.97));
  }

  // Modular carpet tiles under the table and chairs, with the pile in crossed directions. It ends before the ping
  // pong table (z = 3.05): the table is not half on the carpet and half on the concrete.
  const carpet = new THREE.MeshLambertMaterial({ map: texture(96, 96, g => {
    const r = random(13);
    for (let ty = 0; ty < 12; ty++) for (let tx = 0; tx < 12; tx++) {
      const x = tx * 8, y = ty * 8, crossed = (tx + ty) % 2 === 1;
      g.fillStyle = ['#5a7699', '#57739a', '#5d7a9c'][Math.floor(r() * 3)]; g.fillRect(x, y, 8, 8);
      g.fillStyle = '#516c90';
      for (let i = 1; i < 8; i += 2) crossed ? g.fillRect(x + i, y, 1, 8) : g.fillRect(x, y + i, 8, 1);
    }
    g.fillStyle = '#44587a'; g.fillRect(0, 0, 96, 2); g.fillRect(0, 94, 96, 2); g.fillRect(0, 0, 2, 96); g.fillRect(94, 0, 2, 96);
  }) });
  k.box(k.group, 7.9, 0.022, 7.0, carpet, 0, 0, -0.45).castShadow = false;

  // ---------------------------------------------------------------- meeting table and chairs

  const plate = new THREE.MeshPhongMaterial({ shininess: 60, specular: '#5a5048', map: texture(64, 64, g => {
    const r = random(29);
    g.fillStyle = '#c9a478'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y++) { g.fillStyle = r() < 0.5 ? 'rgba(140,96,58,0.22)' : 'rgba(230,196,150,0.18)'; g.fillRect(0, y, 64, 1); }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,80,48,0.3)'; g.fillRect(Math.floor(r() * 50), Math.floor(r() * 64), 14, 1); }
  }, [2, 1]) });
  // The table runs from z = -2.4 to 1.75: on the south side it leaves room for the ping pong table.
  const MZ0 = -0.325;
  k.box(k.group, 5.0, 0.1, 4.15, WOOD, 0, 0.72, MZ0);
  k.box(k.group, 4.9, 0.04, 4.05, plate, 0, 0.82, MZ0);
  for (const x of [-2.1, 2.1]) { k.box(k.group, 0.14, 0.72, 3.4, WHITE, x, 0, MZ0); k.box(k.group, 0.5, 0.04, 3.5, GRAY, x, 0, MZ0); }
  k.box(k.group, 4.0, 0.08, 0.3, GRAY, 0, 0.6, 0); // cable tray
  // Cable grommet with a power strip in the center.
  thin(k.box(k.group, 0.5, 0.012, 0.2, BLACK, 0, TABLE, 0));
  for (let i = 0; i < 3; i++) thin(k.box(k.group, 0.07, 0.01, 0.05, i === 1 ? WHITE : DARK_GRAY, -0.14 + i * 0.14, TABLE + 0.012, 0));

  // Ergonomic chairs: a five-leg base with casters, a gas lift, an upholstered seat and a low backrest.
  const chairs: Place[] = [];
  const chair = (x: number, z: number, look: THREE.Vector2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(look.x, look.y); k.group.add(g);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      thin(k.box(g, 0.05, 0.04, 0.3, BLACK, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, a));
      thin(k.cyl(g, 0.035, 0.035, 0.05, BLACK2, Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29, 6));
    }
    k.cyl(g, 0.035, 0.035, 0.3, ALU, 0, 0.08, 0, 6);
    k.box(g, 0.52, 0.05, 0.52, BLACK, 0, 0.36, 0);
    k.box(g, 0.58, 0.1, 0.58, BLUE, 0, 0.4, 0.01);
    thin(k.box(g, 0.5, 0.012, 0.04, DARK_BLUE, 0, 0.5, 0.26));
    k.box(g, 0.06, 0.2, 0.05, BLACK, 0, 0.42, -0.29);
    k.box(g, 0.56, 0.22, 0.09, DARK_BLUE, 0, 0.58, -0.31); // low: someone with their back to the camera shows half of their body
    thin(k.box(g, 0.5, 0.03, 0.02, BLUE, 0, 0.7, -0.26));
    chairs.push(place(x, 0.5, z, look, 0.3));
  };
  // Twelve: four on the north side (facing the camera in the first view), three at each end and two on the south side. Four
  // south chairs, 1.25 m apart with the ping pong table behind them, left no way out to get up and walk. In seat order:
  // the north row, the middle of the ends, the south chairs and the ends' outer ones.
  const N = [-1.875, -0.625, 0.625, 1.875].map(x => [x, -3.2, 0, 1]), W = (z: number) => [-3.2, z, 1, 0], E = (z: number) => [3.2, z, -1, 0];
  for (const [x, z, lx, lz] of [...N, W(MZ0), E(MZ0), [-2.3, 2.55, 0, -1], [2.3, 2.55, 0, -1], W(MZ0 - 1.3), E(MZ0 - 1.3), W(MZ0 + 1.3), E(MZ0 + 1.3)]) {
    chair(x, z, new THREE.Vector2(lx, lz));
  }

  // ---------------------------------------------------------------- on the table

  // Screens with scrolling code: a tall texture that moves.
  const code = (seed: number) => texture(32, 64, g => {
    const r = random(seed);
    g.fillStyle = '#16233a'; g.fillRect(0, 0, 32, 64);
    for (let y = 1; y < 64; y += 3) {
      let x = 2 + Math.floor(r() * 3) * 2;
      while (x < 30 && r() < 0.85) {
        const w = 2 + Math.floor(r() * 7);
        g.fillStyle = ['#6fd0ff', '#86c46c', '#ffd8a8', '#e8a0c0', '#c8d4e4', '#c8d4e4'][Math.floor(r() * 6)];
        g.fillRect(x, y, Math.min(w, 30 - x), 1); x += w + 1;
      }
    }
  }, [1, 0.5]);
  const codeTex = [code(3), code(8)];
  const codeMat = codeTex.map(screen);
  const laptop = (x: number, z: number, rotation: number, mat: THREE.Material) => {
    const g = new THREE.Group(); g.position.set(x, TABLE, z); g.rotation.y = rotation; k.group.add(g);
    k.box(g, 0.46, 0.022, 0.32, ALU, 0, 0, 0);
    thin(k.box(g, 0.4, 0.004, 0.13, BLACK, 0, 0.022, -0.05));
    thin(k.box(g, 0.12, 0.003, 0.07, GRAY, 0, 0.022, 0.1));
    const lid = new THREE.Group(); lid.position.set(0, 0.022, -0.16); lid.rotation.x = -0.28; g.add(lid);
    k.box(lid, 0.46, 0.3, 0.016, ALU, 0, 0, 0);
    thin(k.box(lid, 0.42, 0.26, 0.004, mat, 0, 0.02, 0.01));
  };
  // Each one faces its seat: local +z points at whoever uses it.
  laptop(-1.875, -1.95, Math.PI, codeMat[0]);
  laptop(1.875, -1.9, Math.PI + 0.12, codeMat[1]);
  laptop(1.95, MZ0, Math.PI / 2, codeMat[0]);
  laptop(-1.95, MZ0, -Math.PI / 2, codeMat[1]);
  // Mugs of steaming coffee and their coasters.
  const cup = (x: number, z: number, c: string, smoke = true) => {
    thin(k.cyl(k.group, 0.075, 0.075, 0.01, BLACK, x, TABLE, z, 10));
    k.cyl(k.group, 0.055, 0.048, 0.1, c, x, TABLE + 0.01, z, 10);
    thin(k.cyl(k.group, 0.048, 0.048, 0.006, '#5a3626', x, TABLE + 0.104, z, 10));
    thin(k.box(k.group, 0.02, 0.05, 0.016, c, x + 0.065, TABLE + 0.035, z));
    if (smoke) steam(k, k.group, x, TABLE + 0.13, z, 3);
  };
  cup(-1.85, -2.0, PAPER); cup(0.4, -2.05, ORANGE); cup(-1.85, 1.43, BLUE); cup(2.75, 0.25, LIGHT_GREEN, false);
  // Notebooks, pencils, loose sheets, a tablet and a pencil cup.
  const notebook = (x: number, z: number, ry: number, lid: string) => {
    k.box(k.group, 0.3, 0.02, 0.4, lid, x, TABLE, z, ry);
    thin(k.box(k.group, 0.27, 0.006, 0.37, PAPER, x, TABLE + 0.02, z, ry));
    thin(k.box(k.group, 0.012, 0.012, 0.18, BLACK, x + 0.06, TABLE + 0.027, z, ry + 0.3));
  };
  notebook(0, -1.95, 0.08, ORANGE); notebook(-2.25, 1.3, -0.1, DARK_GREEN); notebook(2.65, -0.4, 0.2, BLUE);
  for (const [x, z, ry] of [[2.2, 1.25, 0.15], [2.32, 1.35, -0.2], [-0.45, -1.7, 0.4]] as const) thin(k.box(k.group, 0.3, 0.004, 0.4, PAPER, x, TABLE, z, ry));
  k.box(k.group, 0.36, 0.014, 0.26, BLACK2, 2.6, TABLE + 0.004, 1.2, 0.25);
  thin(k.box(k.group, 0.32, 0.002, 0.22, k.mat('#3b5dc9', 0.5), 2.6, TABLE + 0.018, 1.2, 0.25));
  k.cyl(k.group, 0.05, 0.045, 0.12, BOARD, -0.8, TABLE, -0.5, 8);
  for (const [dx, c] of [[-0.015, RED], [0.015, BLUE], [0, GREEN]] as const) thin(k.box(k.group, 0.014, 0.12, 0.014, c, -0.8 + dx, TABLE + 0.08, -0.5 + dx, dx * 20)).rotation.z = dx * 10;
  // Conference speaker with a light ring, a water jug with glasses and a succulent.
  k.cyl(k.group, 0.2, 0.22, 0.05, BLACK, 0.55, TABLE, 0.35, 14);
  const ring = k.mat('#86c46d', 1.6);
  thin(k.cyl(k.group, 0.15, 0.15, 0.012, ring, 0.55, TABLE + 0.05, 0.35, 14));
  thin(k.cyl(k.group, 0.11, 0.11, 0.016, BLACK2, 0.55, TABLE + 0.052, 0.35, 12));
  const glass = new THREE.MeshPhongMaterial({ color: '#cfe6f0', shininess: 90, specular: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });
  thin(k.cyl(k.group, 0.08, 0.09, 0.26, glass, -0.4, TABLE, 0.45, 10));
  thin(k.cyl(k.group, 0.075, 0.085, 0.16, k.mat('#9fd4e8'), -0.4, TABLE + 0.005, 0.45, 10));
  for (const [x, z] of [[-0.2, 0.62], [-0.62, 0.3]] as const) thin(k.cyl(k.group, 0.045, 0.04, 0.11, glass, x, TABLE, z, 8));
  k.cyl(k.group, 0.13, 0.11, 0.12, POT, 0.05, TABLE, -0.45, 8);
  const succulent = [0, 1, 2].map(i => thin(k.box(k.group, 0.06, 0.11, 0.06, LIGHT_GREEN, 0.05 + Math.sin(i * 2.1) * 0.05, TABLE + 0.1, -0.45 + Math.cos(i * 2.1) * 0.05, i)));
  // An open box of donuts: someone brought them for the meeting.
  k.box(k.group, 0.56, 0.06, 0.4, CREAM, 1.25, TABLE, -0.6, 0.2);
  const boxLid = thin(k.box(k.group, 0.56, 0.012, 0.4, '#ffe2c2', 1.3, TABLE + 0.25, -0.86, 0.2)); boxLid.rotation.x = -1.2;
  for (let i = 0; i < 5; i++) {
    const dx = (i % 3 - 1) * 0.16, dz = (Math.floor(i / 3) - 0.5) * 0.16;
    thin(k.cyl(k.group, 0.065, 0.065, 0.035, '#d39a5a', 1.25 + dx, TABLE + 0.06, -0.6 + dz, 10));
    thin(k.cyl(k.group, 0.058, 0.058, 0.012, ['#e8a0c0', '#5a3626', PAPER, '#e8a0c0', '#5a3626'][i], 1.25 + dx, TABLE + 0.095, -0.6 + dz, 10));
  }
  // Loose sticky notes and a pad.
  for (const [x, z, c, ry] of [[-1.5, 0.9, CREAM, 0.12], [0.7, -1.05, LIGHT_GREEN, -0.18], [1.6, 1.15, SKY, 0.22], [-1.0, -1.2, '#e8a0c0', 0.5]] as const) {
    thin(k.box(k.group, 0.14, 0.006, 0.14, c, x, TABLE, z, ry));
  }
  k.box(k.group, 0.16, 0.05, 0.16, '#ffe16b', -1.55, TABLE, -0.6, -0.3);

  // ---------------------------------------------------------------- north: brick, whiteboard, TV, printer and clock

  // Whiteboard with a diagram, a chart and a task board with sticky notes.
  const board = new THREE.MeshLambertMaterial({ map: texture(112, 54, g => {
    g.fillStyle = '#f6f7f2'; g.fillRect(0, 0, 112, 54);
    g.lineWidth = 1;
    g.strokeStyle = '#2f5180';
    for (const [x, y] of [[4, 6], [30, 6], [30, 26], [4, 26]]) g.strokeRect(x + 0.5, y + 0.5, 18, 10);
    g.beginPath(); g.moveTo(23, 11.5); g.lineTo(30, 11.5); g.moveTo(39.5, 17); g.lineTo(39.5, 26); g.moveTo(30, 31.5); g.lineTo(23, 31.5); g.stroke();
    g.fillStyle = '#2f5180'; for (const [x, y] of [[28, 10], [38, 24], [24, 30]]) g.fillRect(x, y, 3, 3);
    for (const [x, y] of [[6, 9], [32, 9], [32, 29], [6, 29]]) { g.fillRect(x, y, 12, 1); g.fillRect(x, y + 3, 8, 1); }
    g.strokeStyle = '#3a4a5e'; g.beginPath(); g.moveTo(6.5, 40); g.lineTo(6.5, 51.5); g.lineTo(52, 51.5); g.stroke();
    g.fillStyle = '#4c8a54'; [5, 8, 6, 10, 9].forEach((h, i) => g.fillRect(10 + i * 8, 51 - h, 5, h));
    g.strokeStyle = '#e05a5a'; g.beginPath(); g.moveTo(10, 46); g.lineTo(20, 44); g.lineTo(30, 45); g.lineTo(40, 41); g.lineTo(50, 40); g.stroke();
    g.beginPath(); g.ellipse(58, 12, 6, 4, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e05a5a'; g.fillRect(55, 11, 6, 1);
    g.fillStyle = '#3a4a5e'; for (let i = 0; i < 4; i++) { g.fillRect(52, 30 + i * 5, 2, 2); g.fillRect(56, 30 + i * 5, 6 + (i * 3) % 5, 1); }
    // Task board: three columns.
    g.fillStyle = '#3a4a5e';
    for (const x of [70, 84, 98]) { g.fillRect(x, 4, 10, 1); g.fillRect(x - 2, 8, 1, 44); }
    g.fillStyle = '#e05a5a'; g.fillRect(70, 2, 6, 1);
  }) });
  k.box(n, 2.9, 1.42, 0.05, ALU, -1.6, 0.92, -4.95);
  k.point(n, -1.6, -4.95, 'look');
  // The room's board shows here while it has shapes.
  k.whiteboard = { mesh: k.live(thin(k.box(n, 2.8, 1.32, 0.012, board, -1.6, 0.97, -4.92))), w: 2.8, h: 1.32, paper: '#f6f7f2' };
  k.box(n, 2.6, 0.04, 0.12, ALU, -1.6, 0.9, -4.88);
  for (const [i, c] of [BLUE, RED, GREEN, BLACK].entries()) thin(k.box(n, 0.13, 0.025, 0.025, c, -2.6 + i * 0.17, 0.94, -4.88)).rotation.y = 0.05 * i;
  thin(k.box(n, 0.16, 0.05, 0.06, BLACK, -0.7, 0.94, -4.88));
  const notes: THREE.Mesh[] = [];
  for (const [col, x] of [-1.08, -0.72, -0.37].entries()) for (let f = 0; f < 4 - col; f++) {
    const note = thin(k.box(n, 0.15, 0.15, 0.01, [CREAM, '#ffe16b', LIGHT_GREEN, SKY, '#e8a0c0'][(col * 2 + f) % 5], x + (f % 2 ? 0.03 : -0.02), 1.9 - f * 0.22, -4.905));
    note.rotation.z = ((col + f) % 3 - 1) * 0.08;
    if (col === 1 && f === 1) notes.push(note);
  }
  rock(k, notes, 0.18, 1.6, 'x'); // a half-peeled note flutters in the air

  // Video call TV with four tiles; the speaker is highlighted.
  const callTex = texture(64, 144, g => {
    const rears = ['#3b5dc9', '#257179', '#5d275d', '#b13e53'], skins = ['#ffcd75', '#ef7d57', '#f4f4f4', '#a7f070'];
    for (let fr = 0; fr < 4; fr++) {
      const y0 = fr * 36;
      g.fillStyle = '#1a1c2c'; g.fillRect(0, y0, 64, 36);
      for (let i = 0; i < 4; i++) {
        const x = 1 + (i % 2) * 31, y = y0 + 1 + Math.floor(i / 2) * 17;
        g.fillStyle = rears[i]; g.fillRect(x, y, 30, 16);
        g.fillStyle = skins[i]; g.beginPath(); g.arc(x + 15, y + 7, 3.5, 0, Math.PI * 2); g.fill();
        g.fillRect(x + 9, y + 12, 12, 4);
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 1, y + 13, 7, 2);
        if (i === fr) { g.strokeStyle = '#a7f070'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, 29, 15); }
      }
    }
  });
  callTex.wrapT = THREE.RepeatWrapping; callTex.repeat.set(1, 0.25);
  const tvMat = screen(callTex);
  k.box(n, 1.36, 0.8, 0.06, BLACK2, 1.0, 1.3, -4.95);
  const call = thin(k.box(n, 1.26, 0.7, 0.01, tvMat, 1.0, 1.35, -4.917));
  // The last attachment takes the video call's place, as if someone shared their screen.
  display(k, n, 1.26, 0.7, 1.0, 1.7, -4.909, { glow: true, bg: '#141b26', ink: '#e8f0f8', covers: call });
  k.box(n, 0.34, 0.05, 0.07, BLACK, 1.0, 2.1, -4.93);
  const cameraLed = thin(k.box(n, 0.02, 0.02, 0.01, k.mat('#e05a5b', 2), 1.12, 2.115, -4.893));
  k.box(nb, 1.3, 0.5, 0.42, WOOD, 1.0, 0, -4.76);
  back(k, nb, 0.35, 1.65, 0.5, -4.97, LIGHT_WOOD, LIGHT_WOOD);
  k.box(nb, 1.34, 0.03, 0.46, k.polish(LIGHT_WOOD, 40), 1.0, 0.5, -4.76);
  for (const x of [0.68, 1.32]) thin(k.box(nb, 0.6, 0.4, 0.01, LIGHT_WOOD, x, 0.05, -4.545));
  k.box(nb, 0.16, 0.24, 0.16, BLACK, 0.5, 0.53, -4.78);
  thin(k.cyl(nb, 0.05, 0.05, 0.01, DARK_GRAY, 0.5, 0.66, -4.7, 8)).rotation.x = Math.PI / 2;
  k.cyl(nb, 0.09, 0.08, 0.14, WHITE, 1.5, 0.53, -4.75, 8);
  const consoleLeaves = [0, 1, 2].map(i => thin(k.box(nb, 0.04, 0.22 + i * 0.05, 0.02, i === 1 ? DARK_GREEN : GREEN, 1.5 + (i - 1) * 0.04, 0.64, -4.75, i * 0.6)));
  rock(k, consoleLeaves, 0.05, 0.8);

  // Multifunction printer on a cabinet, with reams, a bin and a shelf of folders.
  k.box(nb, 1.5, 0.72, 0.55, WHITE, 3.05, 0, -4.72);
  back(k, nb, 2.3, 3.8, 0.72, -4.995, GRAY, '#dfe4e8');
  const photocopy = k.point(nb, 3.05, -4.72, 'hands'); // with someone using it, it prints sheet after sheet
  for (const x of [2.68, 3.42]) { thin(k.box(nb, 0.7, 0.62, 0.01, '#dfe4e8', x, 0.05, -4.44)); thin(k.box(nb, 0.12, 0.02, 0.02, DARK_GRAY, x + (x < 3 ? 0.25 : -0.25), 0.55, -4.43)); }
  const imp = new THREE.Group(); imp.position.set(2.85, 0.72, -4.72); nb.add(imp);
  k.box(imp, 0.66, 0.36, 0.5, '#dfe3e6', 0, 0, 0);
  k.box(imp, 0.66, 0.06, 0.5, GRAY, 0, 0.36, 0);
  thin(k.box(imp, 0.6, 0.02, 0.42, BLACK, 0, 0.42, 0));
  for (const y of [0.04, 0.12]) thin(k.box(imp, 0.6, 0.008, 0.01, DARK_GRAY, 0, y, 0.251));
  thin(k.box(imp, 0.5, 0.025, 0.12, BLACK, 0, 0.22, 0.2));
  thin(k.box(imp, 0.36, 0.01, 0.2, PAPER, 0, 0.245, 0.17));
  thin(k.box(imp, 0.18, 0.05, 0.08, BLACK, 0.2, 0.3, 0.24)).rotation.x = -0.5;
  const smallScreen = k.mat('#6fd0fe', 1.3);
  thin(k.box(imp, 0.1, 0.035, 0.01, smallScreen, 0.18, 0.31, 0.28)).rotation.x = -0.5;
  const ledImp = thin(k.box(imp, 0.02, 0.02, 0.01, k.mat('#86c46e', 2), 0.27, 0.31, 0.275));
  const leaf = k.live(thin(k.box(imp, 0.34, 0.004, 0.3, PAPER, 0, 0.27, 0.1)));
  for (let i = 0; i < 3; i++) k.box(nb, 0.42, 0.1, 0.3, i === 1 ? PAPER : '#e9e3d4', 3.55, 0.72 + i * 0.1, -4.75, i * 0.05);
  k.cyl(nb, 0.2, 0.17, 0.5, BLUE, 4.35, 0, -4.6, 10);
  for (const [dx, dz] of [[-0.05, 0.03], [0.06, -0.04], [0, 0.07]] as const) thin(k.cyl(nb, 0.06, 0.06, 0.08, PAPER, 4.35 + dx, 0.47, -4.6 + dz, 5));
  k.box(n, 1.5, 0.04, 0.28, WOOD, 3.05, 1.72, -4.86);
  for (const x of [2.45, 3.65]) thin(k.box(n, 0.03, 0.12, 0.2, BLACK, x, 1.6, -4.88));
  for (let i = 0; i < 6; i++) {
    const c = [BLUE, ORANGE, GREEN, BLUE, BOARD, RED][i];
    k.box(n, 0.08, 0.3, 0.24, c, 2.42 + i * 0.1, 1.76, -4.86, 0);
    thin(k.box(n, 0.05, 0.08, 0.005, PAPER, 2.42 + i * 0.1, 1.86, -4.738));
  }
  thin(k.box(n, 0.08, 0.28, 0.24, DARK_BLUE, 3.04, 1.76, -4.86)).rotation.z = 0.25;
  k.cyl(n, 0.08, 0.06, 0.08, '#ffcd75', 3.35, 1.76, -4.84, 8);
  thin(k.cyl(n, 0.015, 0.015, 0.06, '#ffcd75', 3.35, 1.84, -4.84, 6));
  thin(k.cyl(n, 0.06, 0.03, 0.08, '#ffcd75', 3.35, 1.9, -4.84, 8));
  k.cyl(n, 0.1, 0.08, 0.14, WHITE, 3.65, 1.76, -4.84, 8);
  const vines = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.position.set(3.6 + i * 0.07, 1.86, -4.78 + (i % 2) * 0.04); n.add(p);
    for (let j = 0; j < 3 + i * 2; j++) thin(k.box(p, 0.07, 0.06, 0.025, i % 2 ? LIGHT_GREEN : GREEN, Math.sin(j * 1.7) * 0.03, -0.08 - j * 0.09, 0));
    return p;
  });
  rock(k, vines, 0.07, 0.6, 'x');
  clock(k, n, 3.05, 2.42, -4.99, 0, 0.27, PAPER, BLACK);
  // Air conditioning grille and a tall ficus in the corner.
  thin(k.box(n, 0.9, 0.3, 0.03, GRAY, -3.9, 2.55, -4.97));
  for (let i = 0; i < 4; i++) thin(k.box(n, 0.82, 0.03, 0.02, DARK_GRAY, -3.9, 2.6 + i * 0.06, -4.95));
  ficus(k, n, -4.35, -4.35, 1);

  // ---------------------------------------------------------------- west: window with blinds, planter and bicycle

  window(k, o, { x: 0, z: -4.99, rotation: 0, base: 0.8, width: 4.4, height: 1.8, frame: INK, landscape: 'city', beam: 0.9, leaves: [3, 9] });
  // Venetian blind down with the slats open: it draws the stripes of light on the floor.
  k.box(o, 4.6, 0.09, 0.09, '#e6eaee', 0, 2.62, -4.88);
  for (let i = 1; i < 9; i++) thin(k.box(o, 4.4, 0.045, 0.03, '#e6eaee', 0, 0.8 + (1.8 * i) / 9 - 0.03, -4.89)).rotation.x = 0.55;
  thin(k.box(o, 4.4, 0.04, 0.05, '#cfd6dd', 0, 0.82, -4.88));
  const cord = new THREE.Group(); cord.position.set(2.05, 2.62, -4.84); o.add(cord);
  thin(k.box(cord, 0.012, 0.95, 0.012, '#cfd6dd', 0, -0.95, 0));
  thin(k.cyl(cord, 0.022, 0.016, 0.06, WHITE, 0, -1.0, 0, 6));
  rock(k, [cord], 0.05, 0.7, 'x');
  // Low planter under the window: snake plants, ferns and a cactus.
  k.box(ob, 4.6, 0.42, 0.38, WOOD, 0, 0, -4.77);
  k.box(ob, 4.66, 0.03, 0.42, LIGHT_WOOD, 0, 0.42, -4.77);
  thin(k.box(ob, 4.5, 0.02, 0.3, '#3a2a20', 0, 0.43, -4.77));
  const plants: THREE.Object3D[] = [];
  const r = random(97);
  for (let x = -2.05; x <= 2.1; x += 0.54) {
    const p = new THREE.Group(); p.position.set(x + (r() - 0.5) * 0.08, 0.44, -4.77 + (r() - 0.5) * 0.1); ob.add(p);
    const type = Math.floor(r() * 3);
    if (type === 0) for (let j = 0; j < 4; j++) k.box(p, 0.05, 0.32 + r() * 0.2, 0.02, DARK_GREEN, (j - 1.5) * 0.04, 0, (r() - 0.5) * 0.06, j * 0.8);
    else if (type === 1) for (let j = 0; j < 5; j++) thin(k.box(p, 0.2, 0.04, 0.06, LIGHT_GREEN, 0, 0.1 + j * 0.035, 0, j * 1.25)).rotation.z = 0.35;
    else { k.cyl(p, 0.06, 0.07, 0.22, '#3f7a52', 0, 0, 0, 8); thin(k.box(p, 0.04, 0.1, 0.04, '#3f7a52', 0.07, 0.08, 0)); thin(k.box(p, 0.04, 0.04, 0.04, '#3f7a52', -0.06, 0.12, 0)); }
    plants.push(p);
  }
  rock(k, plants, 0.035, 0.5);
  // Watering can on the planter: whoever waters takes it, drops fall and the soil gets wet.
  const RX = 1.0;
  const watering = k.point(ob, RX, -4.77, 'water', 0.8);
  const corner = new THREE.Group(); ob.add(corner);
  const wateringCan = k.live(new THREE.Group()); wateringCan.position.set(RX + 0.35, 0.45, -4.74); corner.add(wateringCan);
  k.cyl(wateringCan, 0.07, 0.08, 0.14, '#4a9a6a', 0, 0, 0, 10);
  thin(k.box(wateringCan, 0.02, 0.02, 0.16, '#4a9a6a', 0, 0.1, 0.1)).rotation.x = -0.9;
  thin(k.box(wateringCan, 0.02, 0.1, 0.1, '#4a9a6a', 0, 0.15, -0.03));
  k.fuse(wateringCan);
  const wet = k.live(thin(k.box(corner, 0.6, 0.004, 0.28, '#1e140e', RX, 0.44, -4.77)));
  const drops = particles(k, corner, 8, {
    color: '#9fd8ff', size: 0.025, life: 0.7, shine: true,
    pos: (q, u, _t, out) => out.set(RX + (q[0] - 0.5) * 0.4, 0.95 - u * 0.5, -4.6 + (q[1] - 0.5) * 0.25),
  });
  k.each(({ moving, end }) => { const water = moving && !end && watering.use > 0; wateringCan.visible = !water; drops.visible = water; wet.visible = water; });
  // A bicycle hung on the south wall of the window and a framed poster to the north.
  const bike = new THREE.Group(); bike.position.set(-3.3, 1.55, -4.84); o.add(bike);
  for (const x of [-0.42, 0.42]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 6, 18), k.mat(BLACK2)); wheel.position.x = x; bike.add(wheel);
    thin(k.cyl(bike, 0.03, 0.03, 0.04, GRAY, x, -0.02, 0, 6)).rotation.x = Math.PI / 2;
  }
  for (const [x, y, length, rz] of [[0, 0.05, 0.62, 0], [-0.2, -0.05, 0.5, 1.1], [0.18, -0.08, 0.42, -1.2], [-0.28, 0.12, 0.34, 0.5], [0.36, 0.1, 0.3, -1.4]] as const) {
    thin(k.box(bike, length, 0.035, 0.035, RED, x, y, 0)).rotation.z = rz;
  }
  thin(k.box(bike, 0.18, 0.04, 0.07, BLACK, -0.12, 0.27, 0));
  thin(k.box(bike, 0.05, 0.04, 0.34, BLACK, 0.36, 0.32, 0.02));
  for (const x of [-0.42, 0.42]) thin(k.box(o, 0.05, 0.05, 0.16, DARK_GRAY, -3.3 + x, 1.83, -4.92));
  k.box(o, 0.82, 1.02, 0.04, BLACK, 3.25, 1.2, -4.97);
  thin(k.box(o, 0.72, 0.92, 0.045, new THREE.MeshLambertMaterial({ map: texture(18, 24, g => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 18, 24);
    g.fillStyle = '#ef7d57'; g.beginPath(); g.arc(9, 8, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#29366f'; g.fillRect(2, 15, 14, 2); g.fillStyle = '#41a6f6'; g.fillRect(2, 18, 9, 2); g.fillStyle = '#ffcd75'; g.fillRect(12, 18, 4, 2);
  }) }), 3.25, 1.25, -4.96));

  // ---------------------------------------------------------------- east: kitchen, water cooler and lockers

  // Subway tiles with gray grout between the counter and the cupboards.
  const tiles = new THREE.MeshLambertMaterial({ map: texture(16, 16, g => {
    g.fillStyle = '#b8c0c8'; g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 16; x += 8) { g.fillStyle = '#f2f4f2'; g.fillRect(x + 1, y + 1, 7, 3); g.fillStyle = '#ffffff'; g.fillRect(x + 1, y + 1, 3, 1); }
  }, [6, 3]) });
  thin(k.box(e, 3.5, 0.72, 0.012, tiles, -3.0, 0.92, -4.975));
  k.box(eb, 3.4, 0.86, 0.58, PETROL, -3.0, 0.02, -4.7);
  back(k, eb, -4.7, -1.3, 0.88, -4.99, BLACK, '#5d8987'); // with the wall down they are seen from behind: panels, not a plain box
  k.box(eb, 3.4, 0.08, 0.5, BLACK, -3.0, 0, -4.74);
  for (let i = 0; i < 4; i++) {
    const x = -4.28 + i * 0.85;
    thin(k.box(eb, 0.8, 0.78, 0.01, '#5d8987', x, 0.08, -4.405));
    thin(k.box(eb, 0.14, 0.02, 0.025, ALU, x, 0.76, -4.39));
  }
  k.box(eb, 3.46, 0.05, 0.64, k.polish(LIGHT_WOOD, 35), -3.0, 0.88, -4.69);
  const COUNTER = 0.93;
  // Sink with a tap and a dish rack with plates.
  thin(k.box(eb, 0.55, 0.012, 0.38, '#8d98a4', -4.15, COUNTER, -4.7));
  thin(k.box(eb, 0.48, 0.006, 0.32, BLACK, -4.15, COUNTER + 0.008, -4.7));
  k.cyl(eb, 0.025, 0.03, 0.3, ALU, -4.15, COUNTER, -4.92, 6);
  thin(k.box(eb, 0.035, 0.03, 0.2, ALU, -4.15, COUNTER + 0.28, -4.84));
  thin(k.box(eb, 0.06, 0.03, 0.04, ALU, -4.05, COUNTER + 0.04, -4.92));
  thin(k.box(eb, 0.36, 0.02, 0.26, GRAY, -3.6, COUNTER, -4.72));
  for (let i = 0; i < 4; i++) thin(k.cyl(eb, 0.11, 0.11, 0.012, [PAPER, SKY, PAPER, CREAM][i], -3.72 + i * 0.07, COUNTER + 0.14, -4.72, 12)).rotation.z = Math.PI / 2 - 0.15;
  // Espresso machine with a grinder, a pressure gauge, a steaming cup and a ready light.
  const chrome = k.polish('#c0c6cc', 80, '#ffffff');
  k.box(eb, 0.5, 0.42, 0.4, chrome, -2.5, COUNTER, -4.75);
  k.box(eb, 0.52, 0.06, 0.42, BLACK, -2.5, COUNTER + 0.42, -4.75);
  for (let i = 0; i < 3; i++) thin(k.cyl(eb, 0.03, 0.03, 0.03, PAPER, -2.66 + i * 0.16, COUNTER + 0.48, -4.75, 8));
  thin(k.box(eb, 0.4, 0.02, 0.12, BLACK, -2.5, COUNTER, -4.52));
  thin(k.cyl(eb, 0.05, 0.05, 0.06, BLACK, -2.5, COUNTER + 0.22, -4.53, 8));
  thin(k.box(eb, 0.035, 0.03, 0.2, BLACK, -2.5, COUNTER + 0.21, -4.42));
  thin(k.cyl(eb, 0.06, 0.06, 0.02, PAPER, -2.3, COUNTER + 0.3, -4.54, 10)).rotation.x = Math.PI / 2;
  thin(k.box(eb, 0.004, 0.04, 0.004, RED, -2.3, COUNTER + 0.29, -4.525)).rotation.z = 0.7;
  k.cyl(eb, 0.045, 0.04, 0.07, PAPER, -2.5, COUNTER + 0.02, -4.52, 8);
  steam(k, eb, -2.5, COUNTER + 0.14, -4.52, 4);
  // Whoever comes for a coffee: the machine lets out a jet of steam and the light blinks while it pours.
  const coffee = k.point(eb, -2.5, -4.52, 'drink', 0.45);
  const steamJet = new THREE.Group(); eb.add(steamJet);
  const strongSteam = steam(k, steamJet, -2.5, COUNTER + 0.5, -4.6, 8);
  const coffeeLed = thin(k.box(eb, 0.035, 0.035, 0.01, k.mat('#86c46f', 2), -2.68, COUNTER + 0.34, -4.545));
  k.box(eb, 0.18, 0.28, 0.18, BLACK, -1.98, COUNTER, -4.78);
  thin(k.cyl(eb, 0.09, 0.05, 0.2, k.mat('#6b4a36'), -1.98, COUNTER + 0.28, -4.78, 8));
  // Electric kettle, fruit bowl, paper towel roll and jars.
  k.cyl(eb, 0.1, 0.12, 0.22, PAPER, -3.15, COUNTER, -4.8, 10);
  thin(k.box(eb, 0.03, 0.14, 0.12, BLACK, -3.03, COUNTER + 0.06, -4.8));
  k.cyl(eb, 0.18, 0.12, 0.08, WOOD, -1.55, COUNTER, -4.62, 12);
  for (const [dx, dz, c] of [[-0.06, 0.02, ORANGE], [0.06, -0.02, '#ffcd75'], [0, 0.07, RED], [0.02, -0.07, LIGHT_GREEN]] as const) {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), k.mat(c)); fruit.position.set(-1.55 + dx, COUNTER + 0.11, -4.62 + dz); eb.add(fruit);
  }
  k.cyl(e, 0.06, 0.06, 0.26, PAPER, -4.6, 1.15, -4.92, 8).rotation.z = Math.PI / 2;
  thin(k.box(e, 0.3, 0.02, 0.06, ALU, -4.6, 1.27, -4.96));
  // Cupboards with handles and a light strip underneath; an open shelf with mugs over the sink.
  k.box(e, 2.3, 0.7, 0.36, WHITE, -2.45, 1.65, -4.8);
  for (let i = 0; i < 4; i++) {
    const x = -3.31 + i * 0.575;
    thin(k.box(e, 0.55, 0.66, 0.01, '#f6f7f4', x, 1.67, -4.615));
    thin(k.box(e, 0.02, 0.14, 0.025, ALU, x + (i % 2 ? -0.22 : 0.22), 1.7, -4.6));
  }
  const strip = k.mat('#fff2d0', 1.4);
  thin(k.box(e, 2.2, 0.02, 0.04, strip, -2.45, 1.63, -4.66));
  k.box(e, 1.0, 0.04, 0.3, WOOD, -4.15, 1.62, -4.84);
  for (let i = 0; i < 5; i++) {
    const c = [RED, SKY, '#ffcd75', LIGHT_GREEN, PAPER][i];
    k.cyl(e, 0.045, 0.04, 0.1, c, -4.52 + i * 0.18, 1.66, -4.82, 8);
    thin(k.box(e, 0.02, 0.05, 0.015, c, -4.47 + i * 0.18, 1.68, -4.82));
  }
  k.box(e, 1.0, 0.04, 0.3, WOOD, -4.15, 2.05, -4.84);
  for (let i = 0; i < 3; i++) {
    thin(k.cyl(e, 0.07, 0.07, 0.2, glass, -4.45 + i * 0.28, 2.09, -4.84, 8));
    thin(k.cyl(e, 0.065, 0.065, 0.12, k.mat(['#6b4a36', '#e9d8b0', '#c46a3e'][i]), -4.45 + i * 0.28, 2.095, -4.84, 8));
  }
  // Water cooler with a bottle; now and then a burst of bubbles rises.
  const bx = 0.95;
  k.point(eb, bx, -4.72, 'drink');
  k.box(eb, 0.38, 1.0, 0.36, WHITE, bx, 0, -4.72);
  thin(k.box(eb, 0.3, 0.3, 0.01, '#dfe4e8', bx, 0.12, -4.535));
  thin(k.box(eb, 0.26, 0.12, 0.08, GRAY, bx, 0.62, -4.52));
  thin(k.box(eb, 0.24, 0.02, 0.12, DARK_GRAY, bx, 0.58, -4.5));
  for (const [dx, c] of [[-0.07, SKY], [0.07, RED]] as const) thin(k.box(eb, 0.035, 0.05, 0.04, c, bx + dx, 0.68, -4.5));
  const jug = new THREE.MeshPhongMaterial({ color: '#8fd4f0', shininess: 90, specular: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false });
  thin(k.cyl(eb, 0.16, 0.16, 0.42, jug, bx, 1.04, -4.72, 12));
  thin(k.cyl(eb, 0.08, 0.16, 0.06, jug, bx, 1.0, -4.72, 12));
  thin(k.cyl(eb, 0.155, 0.155, 0.3, k.mat('#5ab8e0'), bx, 1.06, -4.72, 12));
  k.cyl(eb, 0.05, 0.05, 0.3, PAPER, bx + 0.24, 0.55, -4.75, 8);
  const upload = { t: 0 };
  particles(k, eb, 6, {
    color: '#e8f8ff', size: 0.03, life: 0.9, shine: true,
    pos: (q, u, _t, out) => {
      const active = upload.t % 9 < 1.6;
      out.set(bx + (q[0] - 0.5) * 0.14, active ? 1.06 + u * 0.36 : 0.5, -4.72 + (q[2] - 0.5) * 0.14);
    },
  });
  // Metal lockers with vents and labels; one was left ajar. A plant on top.
  for (let i = 0; i < 4; i++) {
    const x = 2.55 + i * 0.44, c = ['#5d7f9a', '#d4a24a', '#5d7f9a', '#c9584f'][i];
    k.box(e, 0.42, 1.9, 0.45, DARK_GRAY, x, 0, -4.76);
    const door = thin(k.box(e, 0.38, 1.82, 0.02, c, x, 0.04, -4.53));
    if (i === 2) { door.rotation.y = -0.45; door.position.x += 0.06; door.position.z += 0.08; thin(k.box(e, 0.3, 0.6, 0.02, BLUE, x, 0.9, -4.7)); }
    else {
      for (let j = 0; j < 4; j++) thin(k.box(e, 0.22, 0.02, 0.01, BLACK, x, 1.6 + j * 0.05, -4.515));
      thin(k.box(e, 0.12, 0.05, 0.01, PAPER, x, 1.42, -4.515));
      thin(k.box(e, 0.03, 0.12, 0.03, ALU, x + 0.14, 0.95, -4.51));
    }
  }
  k.cyl(e, 0.14, 0.11, 0.2, '#c46a3e', 3.0, 1.9, -4.75, 8);
  const pothos = [0, 1, 2, 3].map(i => {
    const p = new THREE.Group(); p.position.set(2.92 + i * 0.06, 2.06, -4.6 + (i % 2) * 0.05); e.add(p);
    for (let j = 0; j < 2 + i; j++) thin(k.box(p, 0.07, 0.06, 0.025, i % 2 ? LIGHT_GREEN : GREEN, Math.sin(j) * 0.03, -0.06 - j * 0.09, 0));
    return p;
  });
  rock(k, pothos, 0.06, 0.55, 'x');
  for (const [x, y, w, h, c] of [[-0.3, 1.55, 0.5, 0.65, '#41a6f6'], [0.25, 1.75, 0.36, 0.4, '#ffcd75']] as const) {
    k.box(e, w + 0.06, h + 0.06, 0.035, BLACK, x, y - 0.03, -4.975);
    thin(k.box(e, w, h, 0.04, c, x, y, -4.97));
    thin(k.box(e, w * 0.6, h * 0.2, 0.045, PAPER, x, y + h * 0.2, -4.965));
  }

  // ---------------------------------------------------------------- south: desk with monitors, corkboard, door and coat rack

  // Desk in the southwest corner, two monitors with live charts, a lamp and a fan.
  const dx0 = 3.2;
  k.box(sb, 1.7, 0.05, 0.75, k.polish(LIGHT_WOOD, 40), dx0, 0.72, -4.6);
  for (const x of [dx0 - 0.8, dx0 + 0.8]) k.box(sb, 0.05, 0.72, 0.7, BLACK, x, 0, -4.6);
  thin(k.box(sb, 1.55, 0.4, 0.02, GRAY, dx0, 0.3, -4.93)); // modesty panel: from behind, the desk is not hollow
  k.box(sb, 0.42, 0.6, 0.6, WHITE, dx0 + 0.5, 0, -4.62);
  for (let i = 0; i < 3; i++) thin(k.box(sb, 0.38, 0.17, 0.01, '#dfe4e8', dx0 + 0.5, 0.03 + i * 0.19, -4.315));
  const chartTex = texture(64, 32, g => {
    g.fillStyle = '#16233a'; g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#29366f'; for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 1, 32); for (let y = 0; y < 32; y += 8) g.fillRect(0, y, 64, 1);
    const r = random(17); let y = 18;
    for (let x = 0; x < 64; x++) { y = Math.max(4, Math.min(28, y + Math.round((r() - 0.5) * 4))); g.fillStyle = '#a7f070'; g.fillRect(x, y, 1, 1); g.fillStyle = 'rgba(167,240,112,0.25)'; g.fillRect(x, y + 1, 1, 31 - y); }
    for (let x = 2; x < 64; x += 6) { const h = 2 + Math.floor(r() * 6); g.fillStyle = '#ef7d57'; g.fillRect(x, 31 - h, 3, h); }
  }, [0.5, 1]);
  const chartMat = screen(chartTex);
  const tableTex = code(21);
  const tableMat = screen(tableTex);
  for (const [x, ry, mat] of [[dx0 - 0.32, 0.18, chartMat], [dx0 + 0.3, -0.18, tableMat]] as const) {
    const monitor = new THREE.Group(); monitor.position.set(x, 0.77, -4.78); monitor.rotation.y = ry; sb.add(monitor);
    k.box(monitor, 0.24, 0.015, 0.16, BLACK, 0, 0, 0);
    k.box(monitor, 0.05, 0.25, 0.04, BLACK, 0, 0, -0.03);
    k.box(monitor, 0.6, 0.38, 0.04, BLACK2, 0, 0.22, 0);
    thin(k.box(monitor, 0.56, 0.33, 0.004, mat, 0, 0.245, 0.022));
  }
  thin(k.box(sb, 0.5, 0.02, 0.16, BLACK, dx0 - 0.05, 0.77, -4.38));
  thin(k.box(sb, 0.08, 0.025, 0.12, GRAY, dx0 + 0.36, 0.77, -4.38));
  k.cyl(sb, 0.045, 0.04, 0.1, ORANGE, dx0 - 0.55, 0.77, -4.35, 8);
  // Articulated desk lamp.
  k.cyl(sb, 0.08, 0.09, 0.03, BLACK, dx0 - 0.7, 0.77, -4.8, 10);
  const armA = thin(k.box(sb, 0.025, 0.42, 0.025, BLACK, dx0 - 0.7, 0.78, -4.75)); armA.rotation.x = 0.35;
  const armB = thin(k.box(sb, 0.025, 0.025, 0.36, BLACK, dx0 - 0.7, 1.16, -4.5)); armB.rotation.x = -0.4;
  const tableSpotlight = k.mat('#ffe4a8', 1.5);
  k.cyl(sb, 0.04, 0.11, 0.13, ORANGE, dx0 - 0.7, 1.0, -4.34, 10);
  thin(k.cyl(sb, 0.09, 0.09, 0.01, tableSpotlight, dx0 - 0.7, 0.995, -4.34, 10));
  // Desk fan that really turns.
  const vx = dx0 + 0.62;
  thin(k.cyl(sb, 0.08, 0.09, 0.03, DARK_GRAY, vx, 0.77, -4.5, 10));
  thin(k.cyl(sb, 0.02, 0.02, 0.16, DARK_GRAY, vx, 0.8, -4.5, 6));
  const hoop = thin(k.cyl(sb, 0.15, 0.15, 0.06, GRAY, vx, 0, -4.5, 12)); hoop.rotation.x = Math.PI / 2; hoop.position.set(vx, 1.08, -4.46);
  const blades = k.live(new THREE.Group()); blades.position.set(vx, 1.08, -4.42); sb.add(blades);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.012), k.mat(SKY)); blade.rotation.z = a; blade.position.set(Math.sin(-a) * 0.065, Math.cos(a) * 0.065, 0);
    blades.add(blade);
  }
  thin(k.cyl(sb, 0.03, 0.03, 0.05, BLACK, vx, 0, -4.5, 8)).rotation.x = Math.PI / 2;
  // Free desk chair, turned as if someone had just got up.
  const free = new THREE.Group(); free.position.set(dx0 - 0.1, 0, -3.95); free.rotation.y = Math.PI + 0.5; sb.add(free);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; thin(k.box(free, 0.05, 0.04, 0.28, BLACK, Math.sin(a) * 0.14, 0.04, Math.cos(a) * 0.14, a)); }
  k.cyl(free, 0.03, 0.03, 0.3, ALU, 0, 0.06, 0, 6);
  k.box(free, 0.5, 0.09, 0.5, ORANGE, 0, 0.38, 0);
  k.box(free, 0.5, 0.42, 0.08, ORANGE, 0, 0.5, -0.27);
  thin(k.box(free, 0.36, 0.5, 0.06, '#5d7f9a', 0, 0.48, -0.32)); // a jacket hanging from the backrest
  // Corkboard with notes, photos and pins over a low cabinet with books and a lava lamp.
  k.box(s, 1.9, 1.05, 0.05, WOOD, 0.4, 1.15, -4.96);
  thin(k.box(s, 1.8, 0.95, 0.055, new THREE.MeshLambertMaterial({ map: texture(54, 28, g => {
    const r2 = random(41);
    g.fillStyle = '#b98a5a'; g.fillRect(0, 0, 54, 28);
    for (let i = 0; i < 160; i++) { g.fillStyle = r2() < 0.5 ? '#a87a4c' : '#c79a68'; g.fillRect(Math.floor(r2() * 54), Math.floor(r2() * 28), 1, 1); }
    const notesC: [number, number, number, number, string][] = [[3, 3, 9, 11, '#fbfaf5'], [14, 2, 8, 8, '#ffe16b'], [25, 4, 10, 7, '#f4f4f4'], [38, 2, 12, 9, '#a7f070'], [5, 16, 8, 9, '#41a6f6'], [16, 14, 11, 12, '#fbfaf5'], [30, 15, 8, 8, '#e8a0c0'], [41, 14, 10, 11, '#f4f4f4']];
    for (const [x, y, w, h, c] of notesC) {
      g.fillStyle = c; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(40,50,70,0.55)'; for (let l = y + 3; l < y + h - 1; l += 2) g.fillRect(x + 1, l, w - 2 - (l % 3), 1);
      g.fillStyle = '#e05a5a'; g.fillRect(x + Math.floor(w / 2), y, 1, 1);
    }
    g.fillStyle = '#3b5dc9'; g.fillRect(27, 6, 6, 3); g.fillStyle = '#38b764'; g.fillRect(43, 17, 6, 5);
  }) }), 0.4, 1.2, -4.95));
  k.box(sb, 2.0, 0.78, 0.4, WHITE, 0.4, 0, -4.78);
  back(k, sb, -0.6, 1.4, 0.78, -4.98, GRAY, '#dfe4e8');
  for (const y of [0.08, 0.42]) k.box(sb, 1.9, 0.03, 0.36, '#dfe4e8', 0.4, y, -4.76);
  for (let f = 0; f < 2; f++) {
    let x = -0.5;
    const r3 = random(53 + f);
    while (x < 1.25) {
      const w = 0.06 + r3() * 0.06, h = 0.22 + r3() * 0.08;
      if (r3() < 0.12) { k.box(sb, 0.3, 0.06, 0.24, [BLUE, ORANGE][f], x + 0.15, 0.11 + f * 0.34, -4.76, 0.1); x += 0.34; continue; }
      thin(k.box(sb, w, h, 0.26, [BLUE, ORANGE, GREEN, PAPER, BOARD, RED, '#ffcd75'][Math.floor(r3() * 7)], x + w / 2, 0.11 + f * 0.34, -4.76));
      x += w + 0.01;
    }
  }
  k.cyl(sb, 0.07, 0.09, 0.08, BLACK, 1.1, 0.78, -4.78, 8);
  const lava = k.mat('#ef7d58', 1.4);
  thin(k.cyl(sb, 0.045, 0.07, 0.24, k.mat('#b13e53', 0.6), 1.1, 0.86, -4.78, 8));
  const lavaBubbles = [0, 1].map(i => k.live(thin(k.box(sb, 0.04, 0.05, 0.04, lava, 1.1, 0.9 + i * 0.08, -4.78))));
  thin(k.cyl(sb, 0.035, 0.045, 0.05, BLACK, 1.1, 1.1, -4.78, 8));
  k.cyl(sb, 0.09, 0.08, 0.13, '#c46a3e', -0.3, 0.78, -4.78, 8);
  const cactus = [0, 1].map(i => thin(k.box(sb, 0.05, 0.18 - i * 0.06, 0.05, '#3f7a52', -0.3 + i * 0.06, 0.88, -4.78)));
  rock(k, cactus, 0.02, 0.6);
  // Door with a small window, a glowing exit sign, a switch and a doormat.
  const px = -2.55;
  k.box(s, 1.15, 2.25, 0.08, BLACK, px, 0, -4.97);
  k.box(s, 1.0, 2.15, 0.06, WOOD, px, 0, -4.92);
  thin(k.box(s, 0.24, 0.9, 0.065, k.mat('#9fc8e8'), px - 0.22, 1.0, -4.915));
  thin(k.box(s, 0.06, 0.2, 0.05, ALU, px + 0.36, 1.0, -4.88));
  thin(k.box(s, 0.16, 0.03, 0.06, ALU, px + 0.32, 1.12, -4.86));
  const output = new THREE.MeshLambertMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: texture(24, 10, g => {
    g.fillStyle = '#2fa05a'; g.fillRect(0, 0, 24, 10);
    g.fillStyle = '#f4fff0';
    for (const [x, rows] of [[2, ['111', '100', '110', '100', '111']], [6, ['101', '101', '010', '101', '101']], [10, ['1', '1', '1', '1', '1']], [12, ['111', '010', '010', '010', '010']]] as const)
      rows.forEach((row, y) => [...row].forEach((c, i) => { if (c === '1') g.fillRect(x + i, 2 + y, 1, 1); }));
    g.fillRect(17, 4, 4, 1); g.fillRect(19, 3, 1, 3); g.fillRect(20, 4, 1, 1);
  }), emissiveIntensity: 1.2 });
  k.box(s, 0.5, 0.22, 0.08, WHITE, px, 2.4, -4.94);
  thin(k.box(s, 0.46, 0.18, 0.01, output, px, 2.42, -4.895));
  thin(k.box(s, 0.08, 0.12, 0.02, WHITE, px + 0.8, 1.05, -4.97));
  k.box(sb, 0.95, 0.025, 0.55, '#5a4a3a', px, 0, -4.4).castShadow = false;
  // Coat rack in the southeast corner with a coat, a scarf, an umbrella and a backpack.
  const cx = -4.25;
  k.cyl(s, 0.22, 0.24, 0.04, BLACK, cx, 0, -4.4, 10);
  k.cyl(s, 0.025, 0.025, 1.8, WOOD, cx, 0.04, -4.4, 6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; thin(k.box(s, 0.03, 0.03, 0.2, WOOD, cx + Math.sin(a) * 0.08, 1.74, -4.4 + Math.cos(a) * 0.08, a)).rotation.x = -0.6; }
  const coat = new THREE.Group(); coat.position.set(cx + 0.1, 1.78, -4.36); s.add(coat);
  k.box(coat, 0.34, 0.75, 0.14, '#7a5a3a', 0.1, -0.85, 0);
  thin(k.box(coat, 0.08, 0.6, 0.15, '#c9584f', -0.05, -0.65, 0.02));
  rock(k, [coat], 0.03, 0.45, 'x');
  k.box(sb, 0.32, 0.4, 0.18, DARK_GREEN, cx - 0.12, 0, -4.05, 0.4);
  thin(k.box(sb, 0.24, 0.12, 0.03, GREEN, cx - 0.12, 0.2, -3.96, 0.4));
  const umbrella = thin(k.cyl(sb, 0.02, 0.08, 0.85, DARK_BLUE, cx + 0.32, 0.02, -4.6, 6)); umbrella.rotation.z = 0.12;
  // Ficus in the southwest corner, behind the desk.
  ficus(k, s, 4.4, -4.4, 2);

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#f2f7ff', '#7a8597', 1.55], night: ['#8c9ad0', '#3a4256', 1.0], sun: { dir: [-9, 7, 1.5], i: 1.65, moon: 0.5 } });
  const ceiling = light.practice('#f4f8ff', 2.2, 0, 2.75, 0, { reach: 8.5, day: 0.46, blink: 'tube' }); // the same by day; at night the lamps take over
  const lamp = light.practice('#ffd7a0', 2.3, -2.5, 1.1, 3.95, { reach: 4, day: 0.12, emissive: [tableSpotlight] });
  const kitchen = light.practice('#fff0d0', 2.0, 4.1, 1.5, -2.45, { reach: 4, day: 0.25, emissive: [strip] });
  const screens = light.practice('#6fd0ff', 1, 0, 1, 0, { day: 1, blink: 'tube', emissive: [...codeMat, chartMat, tableMat, tvMat, smallScreen], fake: true });
  const sign = light.practice('#38c76a', 1, 0, 1, 0, { day: 1, emissive: [output], fake: true });
  const lavaLight = light.practice('#ef7d57', 1, 0, 1, 0, { day: 0.3, emissive: [lava], fake: true });
  // Pools and halos: the tube over the table, the lamp, the kitchen strip, the screens and the sign.
  puddle(k, k.group, 0, TABLE + 0.01, MZ0, 4.6, 3.8, '#eef4ff', 0.12, () => ceiling.f);
  puddle(k, sb, dx0 - 0.55, 0.775, -4.45, 1.0, 0.7, '#ffd7a0', 0.4, () => lamp.f);
  puddle(k, sb, dx0 - 0.4, 0.03, -3.9, 2.0, 1.6, '#ffd7a0', 0.22, () => lamp.f);
  halo(k, sb, dx0 - 0.7, 0.98, -4.34, 0.2, '#ffe4a8', 0.45, () => lamp.f);
  puddle(k, eb, -2.45, COUNTER + 0.005, -4.68, 2.4, 0.6, '#fff0d0', 0.38, () => kitchen.f);
  puddle(k, k.group, 4.2, 0.03, -2.45, 1.4, 2.6, '#fff0d0', 0.16, () => kitchen.f);
  for (const [x, z, ry] of [[-2.3, -2.2, 0], [2.3, -2.15, 0], [0, 1.55, 0], [-2.2, 0.1, Math.PI / 2]] as const) {
    puddle(k, k.group, x, TABLE + 0.012, z, 0.6, 0.4, '#6fd0ff', 0.22, () => screens.f).rotation.z = ry;
  }
  halo(k, n, 1.0, 1.7, -4.8, 0.7, '#7aa8ff', 0.22, () => screens.f);
  halo(k, sb, dx0, 1.0, -4.6, 0.45, '#6fd0ff', 0.22, () => screens.f);
  halo(k, s, px, 2.5, -4.85, 0.3, '#38c76a', 0.45, () => sign.f);
  halo(k, sb, 1.1, 0.98, -4.7, 0.16, '#ef7d57', 0.4, () => lavaLight.f);

  // ---------------------------------------------------------------- golf and chat

  // Golf mat along the window, for two: striped grass, a tee line, a hole with a flag and the
  // ball that rolls when someone putts. It is flat: people walk over it.
  const GX = -4.1, GZ0 = 2.0, GZ1 = -1.9;
  // Its two spots are south of the end chairs (the last one at z = 0.975).
  const golf = k.couple(k.group, 'golf', [-3.45, 1.75], [-3.45, 2.45], [GX, GZ0]);
  thin(k.box(k.group, 0.62, 0.012, GZ0 - GZ1 + 0.6, new THREE.MeshLambertMaterial({ map: texture(8, 48, g => {
    for (let y = 0; y < 48; y++) { g.fillStyle = Math.floor(y / 4) % 2 ? '#4c9a54' : '#56a85c'; g.fillRect(0, y, 8, 1); }
    g.fillStyle = '#f4f4f4'; g.fillRect(1, 38, 6, 1);
  }) }), GX, 0.003, (GZ0 + GZ1) / 2));
  thin(k.cyl(k.group, 0.05, 0.05, 0.004, BLACK2, GX, 0.016, GZ1 + 0.1, 10));
  k.cyl(k.group, 0.008, 0.008, 0.6, WHITE, GX, 0.016, GZ1 + 0.1, 5).castShadow = false;
  const flag = k.live(new THREE.Group()); flag.position.set(GX, 0.5, GZ1 + 0.1); k.group.add(flag);
  thin(k.box(flag, 0.006, 0.1, 0.16, RED, 0, 0, 0.08));
  rock(k, [flag], 0.2, 1.4, 'x');
  const ball = k.live(thin(k.cyl(k.group, 0.022, 0.022, 0.04, WHITE, GX, 0.016, GZ0, 8)));
  // At the whiteboard, one explains something to the other (on their right): writes, turns around and points.
  k.couple(n, 'board', [-2.0, -4.45], [-1.22, -4.45], [-1.6, -4.95]);
  // Standing chat between the lockers and the door.
  k.couple(k.group, 'chat', [3.7, 3.05], [3.7, 3.8]);
  // In the kitchen, one makes a coffee for the other and they toast with the mugs.
  const coffeePair = k.couple(e, 'serve', [-2.5 + 0.42, -3.92], [-2.5 - 0.42, -3.92]);

  // Ping pong in front of the corkboard, for two: a blue top with white lines, a net, A-frame legs and the ball, which goes back
  // and forth with the hits (`PINGPONG`: the east end serves). It is in the room (not on the wall). Almost full size
  // (2.3 × 1.3; regulation is 2.74 × 1.53): a smaller one, next to the characters, read as a coffee table.
  const TX = 0, TZ = 3.85, TL = 2.3, TW = 1.3, TY = 0.74;
  const ping = k.couple(k.group, 'pingpong', [TX - TL / 2 - 0.45, TZ], [TX + TL / 2 + 0.45, TZ], [TX, TZ]);
  k.box(k.group, TL, 0.03, TW, '#2f5d8a', TX, TY - 0.03, TZ);
  for (const sz of [-1, 1]) thin(k.box(k.group, TL, 0.004, 0.02, WHITE, TX, TY, TZ + sz * (TW / 2 - 0.01)));
  for (const sx of [-1, 1]) thin(k.box(k.group, 0.02, 0.004, TW, WHITE, TX + sx * (TL / 2 - 0.01), TY, TZ));
  thin(k.box(k.group, TL, 0.004, 0.01, WHITE, TX, TY, TZ));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = k.box(k.group, 0.05, TY - 0.03, 0.05, BLACK, TX + sx * (TL / 2 - 0.3), 0, TZ + sz * (TW / 2 - 0.14)); leg.rotation.z = sx * 0.12;
  }
  k.box(k.group, TL - 0.7, 0.05, 0.05, BLACK, TX, 0.25, TZ);
  for (const sz of [-1, 1]) thin(k.box(k.group, 0.03, 0.17, 0.03, BLACK, TX, TY, TZ + sz * (TW / 2 + 0.02)));
  thin(k.box(k.group, 0.012, 0.12, TW + 0.04, k.mat('#f4f4f0'), TX, TY + 0.03, TZ));
  thin(k.box(k.group, 0.016, 0.018, TW + 0.04, WHITE, TX, TY + 0.15, TZ));
  const smallBall = k.live(thin(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), k.mat('#fff4e0', 0.4)))); k.group.add(smallBall);
  // Hits every half cycle, alternating; the first one by the east end (spot 2), who serves.
  const P = PINGPONG.period, FIRST = (PINGPONG.hit - P / 2 + P) % P, PALETTE = TL / 2 + 0.12, BOUNCE = TL * 0.27;
  k.each(({ t, moving, end }) => {
    const since = ping[0].since, playing = moving && !end && ping[0].use + ping[1].use > 0 && since !== undefined;
    smallBall.visible = playing;
    if (!playing) return;
    const tau = t - since!, n = Math.floor((tau - FIRST) / (P / 2));
    if (n < 0) { smallBall.position.set(TX + PALETTE, TY + 0.25 + 0.15 * Math.abs(Math.sin(tau * 5)), TZ + 0.1); return; } // tossed up to serve
    const dir = n % 2 ? 1 : -1, f = (tau - FIRST - n * (P / 2)) / (P / 2), x0 = -dir * PALETTE, xp = dir * BOUNCE, x1 = dir * PALETTE;
    const z = 0.18 * Math.sin(n * 1.3), z1 = 0.18 * Math.sin((n + 1) * 1.3);
    // Up to the bounce in the middle of the other half (60 % of the time) and from the bounce to the other paddle.
    const x = f < 0.6 ? THREE.MathUtils.lerp(x0, xp, f / 0.6) : THREE.MathUtils.lerp(xp, x1, (f - 0.6) / 0.4);
    const y = f < 0.6 ? THREE.MathUtils.lerp(0.25, 0, f / 0.6) + Math.sin(Math.PI * f / 0.6) * 0.18 : Math.sin(Math.PI * (f - 0.6) / 0.4 * 0.5) * 0.25 + Math.sin(Math.PI * (f - 0.6) / 0.4) * 0.08;
    smallBall.position.set(TX + x, TY + 0.025 + y, TZ + THREE.MathUtils.lerp(z, z1, f));
  });

  // ---------------------------------------------------------------- life

  rock(k, succulent, 0.04, 0.9);
  k.each(({ t, moving, end }) => {
    const live = moving && !end;
    upload.t = live ? t : 5;
    // Scrolling code and charts; the call switches speaker every few seconds.
    if (live) {
      codeTex[0].offset.y = (t * 0.035) % 1; codeTex[1].offset.y = (t * 0.05 + 0.3) % 1;
      tableTex.offset.y = (t * 0.02) % 1; chartTex.offset.x = (t * 0.03) % 1;
      callTex.offset.y = 0.75 - Math.floor((t / 3.2) % 4) * 0.25;
    }
    (ring).emissiveIntensity = end ? 0.15 : live ? 0.9 + Math.max(0, Math.sin(t * 7) * Math.sin(t * 1.3)) * 1.2 : 1.4;
    (cameraLed.material as THREE.MeshLambertMaterial).emissiveIntensity = end ? 0.1 : live ? (Math.sin(t * 2) > -0.6 ? 2 : 0.3) : 1.6;
    (ledImp.material as THREE.MeshLambertMaterial).emissiveIntensity = end ? 0.1 : live && (t % 12) < 3 ? (Math.sin(t * 9) > 0 ? 2 : 0.3) : 1.4;
    (coffeeLed.material as THREE.MeshLambertMaterial).emissiveIntensity = end ? 0.1 : live ? (coffee.use + coffeePair[0].use ? (Math.sin(t * 12) > 0 ? 2 : 0.3) : 1.2 + Math.sin(t * 1.4) * 0.6) : 1.6;
    // The printer prints a sheet every twelve seconds; with someone next to it, one after another.
    const cycle = live ? (photocopy.use ? (t % 1.4) / 1.2 : (t % 12) / 3) : 1;
    // Coffee: a jet of steam and a light that blinks while it pours.
    strongSteam.visible = live && coffee.use + coffeePair[0].use > 0;
    // Golf: with both playing, the ball leaves the line and rolls to the hole every 1.8 s (they putt in turns).
    const shot = live && golf[0].use + golf[1].use > 0 ? Math.min(1, ((t % 1.8) / 1.8) / 0.75) : 0;
    ball.position.z = GZ0 + (GZ1 + 0.1 - GZ0) * (1 - (1 - shot) * (1 - shot));
    ball.visible = shot < 0.98;
    leaf.visible = cycle < 1;
    leaf.position.z = 0.1 + Math.min(1, cycle) * 0.2;
    leaf.position.y = 0.27 - Math.min(1, cycle) * 0.025;
    blades.rotation.z = live ? t * 14 : 0;
    lavaBubbles.forEach((b, i) => { b.position.y = 0.92 + (live ? ((t * 0.08 + i * 0.5) % 1) * 0.16 : i * 0.08); b.scale.x = live ? 1 + Math.sin(t * 0.9 + i) * 0.25 : 1; });
  });

  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  detailsInSeats(k, 'office', chairs.map(l => ({ l, backrest: [0.31, 0.3], table: [1.0, TABLE] })));
  return k.room('office', '#141b26', chairs);
}

/** Big-leaf ficus in a concrete pot; it sways slightly in the air conditioning. */
function ficus(k: Kit, parent: THREE.Object3D, x: number, z: number, seed: number) {
  const r = random(seed * 131);
  k.cyl(parent, 0.28, 0.22, 0.5, POT, x, 0, z, 10);
  thin(k.cyl(parent, 0.26, 0.26, 0.03, '#3a2a20', x, 0.48, z, 10));
  k.cyl(parent, 0.035, 0.05, 1.3, '#6b4a36', x, 0.5, z, 6);
  const branches = [0, 1, 2, 3].map(i => {
    const g = new THREE.Group(); g.position.set(x, 0.9 + i * 0.25, z); g.rotation.y = i * 1.7; parent.add(g);
    for (let j = 0; j < 4; j++) {
      const a = j * 1.6 + r(), d = 0.12 + r() * 0.18;
      const leafF = k.box(g, 0.2, 0.26, 0.03, i % 2 ? DARK_GREEN : '#3f7a4c', Math.sin(a) * d, r() * 0.25, Math.cos(a) * d, a);
      leafF.rotation.x = 0.5 + r() * 0.4;
    }
    return g;
  });
  rock(k, branches, 0.035, 0.4);
}
