// Tavern: the table for the game. A round oak table for twelve in the middle, with a map spread out, dice, miniatures,
// candles and tankards; the master's high-backed chair to the east with a folding screen in front, under a map pinned to
// the wall (the room's display). A stone fireplace with a sleeping dog to the west; the bar with barrels and shelves of
// bottles to the north; the door, a leaded window and a dartboard to the south. A wagon-wheel chandelier with candles
// hangs over the table. At the bar one serves another and two toast; by the fire they warm their hands. Each wall is built
// in its local frame (inner face at z = -5, the room toward +z), so everything tall goes down with its wall in all four views.
import * as THREE from 'three';
import { HEIGHT, Kit, Lights, random, puddle, thin, halo, flames, place, rock, particles, texture, steam, window, lookAtCenter, type Place, type Room } from './common';
import { ROTATIONS, detailsInSeats, back, frameOf, display, sign } from './pieces';

const OAK = '#8a5a34', DARK_OAK = '#5a3820', BLACK_OAK = '#2e1e14', PLASTER = '#e2d2b4', STONE = '#8a8278', IRON = '#2a2826';
const BRASS = '#c9932f', CANDLE = '#f4e6c4', PARCHMENT = '#e9d6a6', INK = '#3a2414', RED = '#9a3a2a', GREEN = '#3f6b45';
const BLUE = '#3e5a86', LEATHER = '#7a4a2a', CREAM = '#fff3d6';
const TABLE = 0.78, R = 1.7, CZ = 0.1;

export function tavern(): Room {
  const k = new Kit();
  k.drink = 'tumbler';

  // ---------------------------------------------------------------- floor and walls

  // Wide, worn dark planks with nails.
  k.floor(texture(128, 128, g => {
    const r = random(19);
    for (let x = 0; x < 128; x += 16) for (let y = -Math.floor(r() * 64); y < 128; y += 64) {
      g.fillStyle = ['#5e3e26', '#563822', '#64422a', '#4e321e'][Math.floor(r() * 4)]; g.fillRect(x, y, 16, 64);
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(30,18,10,0.3)'; g.fillRect(x + 2 + Math.floor(r() * 12), y + Math.floor(r() * 56), 1, 6 + Math.floor(r() * 10)); }
      g.fillStyle = '#2a1a10'; g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 13, y + 3, 1, 1);
      g.fillStyle = '#3a2616'; g.fillRect(x, y, 16, 1);
    }
    g.fillStyle = '#2e1e12'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 1, 128);
  }), '#2a1a10', 6);
  const m = k.outerWalls(PLASTER, BLACK_OAK);
  const n = frameOf(m.n, ROTATIONS.n), e = frameOf(m.e, ROTATIONS.e), s = frameOf(m.s, ROTATIONS.s), o = frameOf(m.o, ROTATIONS.o);
  const nb = frameOf(k.group, ROTATIONS.n), eb = frameOf(k.group, ROTATIONS.e), sb = frameOf(k.group, ROTATIONS.s), ob = frameOf(k.group, ROTATIONS.o);

  // Half-timbered walls: board wainscot, plaster above and dark posts and a beam. The west wall is all stone.
  const boards = new THREE.MeshLambertMaterial({ map: texture(32, 16, g => {
    const r = random(3);
    for (let x = 0; x < 32; x += 4) { g.fillStyle = ['#6a4428', '#5e3c22', '#704a2c'][Math.floor(r() * 3)]; g.fillRect(x, 0, 4, 16); g.fillStyle = '#3a2414'; g.fillRect(x, 0, 1, 16); }
  }, [10, 1]) });
  for (const side of [n, e, s]) {
    thin(k.box(side, 10, HEIGHT - 1.0, 0.02, PLASTER, 0, 1.0, -4.99)).receiveShadow = true;
    thin(k.box(side, 10, 1.0, 0.02, boards, 0, 0, -4.99)).receiveShadow = true;
    k.box(side, 10, 0.08, 0.06, BLACK_OAK, 0, 0.98, -4.96);
    k.box(side, 10, 0.18, 0.1, BLACK_OAK, 0, HEIGHT - 0.18, -4.94);
    for (const x of [-4.85, -1.6, 1.6, 4.85]) k.box(side, 0.18, HEIGHT, 0.1, BLACK_OAK, x, 0, -4.94);
  }
  const stone = new THREE.MeshLambertMaterial({ map: texture(32, 32, g => {
    const r = random(41);
    g.fillStyle = '#4a4440'; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 6) for (let x = (y / 6) % 2 ? -5 : 0; x < 32; x += 10) {
      g.fillStyle = ['#8a8278', '#7c756c', '#968e82', '#726a62', '#847a6e'][Math.floor(r() * 5)]; g.fillRect(x + 1, y + 1, 8 + Math.floor(r() * 2), 5);
      g.fillStyle = 'rgba(255,240,220,0.12)'; g.fillRect(x + 1, y + 1, 4, 1);
    }
  }, [6, 2]) });
  thin(k.box(o, 10, HEIGHT, 0.02, stone, 0, 0, -4.99)).receiveShadow = true;
  k.box(o, 10, 0.18, 0.1, BLACK_OAK, 0, HEIGHT - 0.18, -4.94);

  // Round rug under the table: a red field with an ochre ring.
  thin(k.cyl(k.group, 3.2, 3.2, 0.02, '#7a2e24', 0, 0, CZ, 28)).receiveShadow = true;
  thin(k.cyl(k.group, 2.95, 2.95, 0.022, '#c9933f', 0, 0, CZ, 28)).receiveShadow = true;
  thin(k.cyl(k.group, 2.8, 2.8, 0.024, '#8a3428', 0, 0, CZ, 28)).receiveShadow = true;

  // ---------------------------------------------------------------- table and chairs

  const top = new THREE.MeshLambertMaterial({ map: texture(64, 64, g => {
    const r = random(77);
    for (let x = 0; x < 64; x += 8) { g.fillStyle = ['#94623a', '#8a5a34', '#9a6a40', '#845632'][Math.floor(r() * 4)]; g.fillRect(x, 0, 8, 64); g.fillStyle = '#5a3820'; g.fillRect(x, 0, 1, 64); }
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(60,34,18,0.25)'; g.fillRect(Math.floor(r() * 64), Math.floor(r() * 60), 1, 3 + Math.floor(r() * 6)); }
  }) });
  k.cyl(k.group, R, R, 0.08, top, 0, TABLE - 0.08, CZ, 24);
  k.cyl(k.group, R + 0.03, R + 0.03, 0.04, DARK_OAK, 0, TABLE - 0.11, CZ, 24);
  // A thick central post on a cross foot.
  k.cyl(k.group, 0.22, 0.26, TABLE - 0.1, DARK_OAK, 0, 0, CZ, 10);
  for (const a of [0, Math.PI / 2]) k.box(k.group, 1.6, 0.12, 0.18, DARK_OAK, 0, 0, CZ, a);

  // Wooden chairs with a low spindle back; the master's (seat 0, to the east) is taller and carved.
  const SR = R + 0.62;
  const chair = (angle: number, master = false) => {
    const x = Math.cos(angle) * SR, z = CZ + Math.sin(angle) * SR, look = lookAtCenter(x, z, 0, CZ);
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(look.x, look.y); k.group.add(g);
    const w = master ? 0.58 : 0.5;
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(g, 0.06, 0.44, 0.06, DARK_OAK, a * (w / 2 - 0.04), 0, b * 0.2);
    k.box(g, w, 0.06, 0.48, master ? RED : OAK, 0, 0.44, 0);
    const height = master ? 0.85 : 0.42;
    for (const a of [-1, 1]) k.box(g, 0.06, height, 0.06, DARK_OAK, a * (w / 2 - 0.04), 0.5, -0.21);
    k.box(g, w, 0.07, 0.06, DARK_OAK, 0, 0.5 + height - 0.07, -0.21);
    for (let i = 0; i < 3; i++) thin(k.box(g, 0.03, height - 0.12, 0.03, OAK, (i - 1) * w * 0.25, 0.5, -0.21));
    if (master) {
      k.box(g, w + 0.1, 0.12, 0.08, DARK_OAK, 0, 0.5 + height, -0.21);
      for (const a of [-1, 1]) thin(k.cyl(g, 0.045, 0.045, 0.1, BRASS, a * (w / 2 + 0.02), 0.5 + height + 0.06, -0.21, 8));
      for (const a of [-1, 1]) k.box(g, 0.06, 0.2, 0.42, DARK_OAK, a * (w / 2), 0.5, -0.02);
    }
    return place(x, 0.5, z, look, 0.32);
  };
  // Twelve around the table, one every 30°. The game master takes the head (`Room.head`); without one, whoever arrives first.
  // The rest fill in alternately to each side.
  const ring = Array.from({ length: 12 }, (_, i) => chair((i * Math.PI) / 6, i === 0));
  const seats: Place[] = [ring[0]];
  for (let i = 1; i < 6; i++) seats.push(ring[i], ring[12 - i]);
  seats.push(ring[6]);

  // ---------------------------------------------------------------- on the table

  // A hand-drawn map in the middle: coast, forest, mountains, a road and a red cross. 16:9 like the board it shows (Q187).
  const mapTex = texture(64, 36, g => {
    g.fillStyle = PARCHMENT; g.fillRect(0, 0, 64, 36);
    g.translate(8, 0);
    const r = random(57);
    for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? 'rgba(160,120,70,0.25)' : 'rgba(250,236,200,0.4)'; g.fillRect(Math.floor(r() * 48), Math.floor(r() * 36), 1, 1); }
    g.fillStyle = '#7aa0b0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(14, 0); g.lineTo(11, 8); g.lineTo(15, 15); g.lineTo(8, 24); g.lineTo(0, 26); g.fill();
    g.fillStyle = '#6a8a4a'; for (const [x, y] of [[22, 8], [26, 10], [24, 14], [29, 7], [20, 12]]) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#8a6a4a'; for (const [x, y] of [[36, 22], [41, 20], [39, 26]]) { g.beginPath(); g.moveTo(x - 3, y + 3); g.lineTo(x, y - 3); g.lineTo(x + 3, y + 3); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([2, 1]); g.beginPath(); g.moveTo(14, 30); g.lineTo(22, 22); g.lineTo(30, 18); g.lineTo(37, 14); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#b02a20'; g.fillRect(36, 12, 3, 1); g.fillRect(37, 11, 1, 3);
    g.strokeStyle = 'rgba(58,36,20,0.6)'; g.strokeRect(1.5, 1.5, 45, 33);
  });
  const mapMat = new THREE.MeshLambertMaterial({ map: mapTex });
  // The room's board is drawn on this map while it has shapes (Q187: in Game, the map goes on the board).
  k.whiteboard = { mesh: k.live(thin(k.box(k.group, 1.6, 0.006, 0.9, mapMat, -0.1, TABLE, CZ - 0.05, 0.12))), w: 1.6, h: 0.9, paper: PARCHMENT, flat: true, px: 512 };
  // Dice: d20s and d6s in bright colors, a few in a leather tray near the master.
  const dice = [RED, BLUE, GREEN, BRASS, '#6a3a7a', CREAM];
  const d20 = new THREE.IcosahedronGeometry(0.035, 0);
  const rnd = random(101);
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2, d = 0.75 + rnd() * 0.75, x = Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    if (i % 2) k.box(k.group, 0.045, 0.045, 0.045, dice[i % dice.length], x, TABLE, z, rnd() * 3);
    else { const die = new THREE.Mesh(d20, k.mat(dice[i % dice.length])); die.position.set(x, TABLE + 0.033, z); die.rotation.set(rnd() * 3, rnd() * 3, 0); die.castShadow = true; k.group.add(die); }
  }
  k.box(k.group, 0.32, 0.03, 0.22, LEATHER, 1.05, TABLE, CZ - 0.42, 0.4);
  for (let i = 0; i < 3; i++) { const die = new THREE.Mesh(d20, k.mat(dice[i])); die.position.set(1.0 + i * 0.06, TABLE + 0.06, CZ - 0.4 - i * 0.03); die.rotation.set(i, i * 2, 0); k.group.add(die); }
  // Miniatures beside the map, lined up for the master: the map stays clear for the board's tokens.
  for (const [x, z, c, big] of [[0.86, -0.3, BLUE, 0], [0.86, -0.16, GREEN, 0], [0.86, -0.02, RED, 0], [0.86, 0.12, BRASS, 0], [0.9, 0.3, '#4a5a3a', 1]] as const) {
    const h = big ? 0.12 : 0.07;
    thin(k.cyl(k.group, big ? 0.05 : 0.03, big ? 0.05 : 0.03, 0.01, IRON, x, TABLE + 0.006, CZ + z, 8));
    k.cyl(k.group, big ? 0.035 : 0.018, big ? 0.045 : 0.024, h, c, x, TABLE + 0.016, CZ + z, 6);
    thin(k.box(k.group, big ? 0.06 : 0.03, big ? 0.05 : 0.03, big ? 0.06 : 0.03, big ? '#4a5a3a' : '#e8c8a0', x, TABLE + 0.016 + h, CZ + z));
  }
  // At each player's place, a character sheet; tankards at every other place, and a pencil or a coin purse.
  const tankard = (x: number, z: number) => {
    k.cyl(k.group, 0.05, 0.055, 0.14, OAK, x, TABLE, z, 10);
    for (const y of [0.025, 0.11]) thin(k.cyl(k.group, 0.057, 0.057, 0.012, IRON, x, TABLE + y, z, 10));
    thin(k.cyl(k.group, 0.045, 0.045, 0.01, '#e8d8a8', x, TABLE + 0.135, z, 10));
    thin(k.box(k.group, 0.02, 0.09, 0.035, IRON, x + 0.07, TABLE + 0.025, z));
  };
  ring.forEach((_, i) => {
    if (i === 0) return;
    const a = (i * Math.PI) / 6, d = R - 0.28, x = Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    thin(k.box(k.group, 0.2, 0.004, 0.26, i % 3 ? '#f2e6c8' : PARCHMENT, x, TABLE, z, -a + Math.PI / 2 + (rnd() - 0.5) * 0.4));
    const t = a + 0.26, td = R - 0.2;
    if (i % 2) tankard(Math.cos(t) * td, CZ + Math.sin(t) * td);
    else thin(k.box(k.group, 0.01, 0.01, 0.14, '#c9a060', Math.cos(a - 0.18) * d, TABLE + 0.004, CZ + Math.sin(a - 0.18) * d, -a));
  });
  // The master's folding screen: three panels facing the master, with art on the players' side, and their notes behind it.
  const screenArt = new THREE.MeshLambertMaterial({ map: texture(24, 8, g => {
    g.fillStyle = '#5a2a20'; g.fillRect(0, 0, 24, 8);
    g.fillStyle = BRASS; g.fillRect(0, 0, 24, 1); g.fillRect(0, 7, 24, 1);
    g.fillStyle = '#e8c070'; g.beginPath(); g.moveTo(4, 6); g.lineTo(6, 2); g.lineTo(8, 6); g.fill();
    g.fillStyle = '#c9584f'; g.beginPath(); g.arc(12, 4, 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7aa0b0'; g.fillRect(16, 3, 4, 3);
  }) });
  const dm = new THREE.Group(); dm.position.set(R - 0.42, TABLE, CZ); dm.rotation.y = -Math.PI / 2; k.group.add(dm);
  for (const i of [-1, 0, 1]) { const p = k.box(dm, 0.3, 0.26, 0.02, screenArt, i * 0.28, 0, -Math.abs(i) * 0.06, -i * 0.35); p.castShadow = true; }
  thin(k.box(dm, 0.26, 0.004, 0.2, '#f2e6c8', 0.05, 0, -0.22, 0.1));
  thin(k.box(dm, 0.24, 0.004, 0.18, PARCHMENT, -0.18, 0.004, -0.2, -0.15));
  // Three thick candles on the table, with drips; a coin pile and a scroll.
  const tableFlame = k.mat('#ffb050', 1.7);
  const tableFlames = [[-0.75, -0.55], [0.55, 0.75], [-0.6, 0.75]].map(([x, z], i) => {
    const h = [0.16, 0.22, 0.12][i];
    thin(k.cyl(k.group, 0.07, 0.07, 0.012, BRASS, x, TABLE, CZ + z, 10));
    k.cyl(k.group, 0.04, 0.045, h, CANDLE, x, TABLE + 0.012, CZ + z, 8);
    thin(k.box(k.group, 0.015, 0.05, 0.015, CANDLE, x + 0.04, TABLE + 0.012 + h - 0.06, CZ + z));
    return thin(k.box(k.group, 0.025, 0.05, 0.025, tableFlame, x, TABLE + 0.012 + h + 0.005, CZ + z));
  });
  flames(k, tableFlames, 0.05, 11);
  for (let i = 0; i < 6; i++) thin(k.cyl(k.group, 0.028, 0.028, 0.008, BRASS, 0.35 + (i % 3) * 0.04, TABLE + Math.floor(i / 3) * 0.008, CZ + 0.42 + (i % 2) * 0.03, 8));
  const scroll = k.cyl(k.group, 0.03, 0.03, 0.4, PARCHMENT, -0.95, TABLE + 0.03, CZ + 0.25, 8); scroll.rotation.z = Math.PI / 2; scroll.rotation.y = 0.6;

  // ---------------------------------------------------------------- east: the pinned map (display), notices and a shield

  // Board with the idle map pinned at its corners; the last attachment is pinned on top, like a new notice.
  const MW = 1.8, MH = 1.2, MY = 1.0;
  k.box(e, MW + 0.16, MH + 0.16, 0.05, DARK_OAK, 0, MY - 0.08, -4.94);
  const idle = thin(k.box(e, MW, MH, 0.01, new THREE.MeshLambertMaterial({ map: texture(60, 40, g => {
    g.imageSmoothingEnabled = false;
    g.drawImage(mapTex.image as HTMLCanvasElement, 0, 0, 60, 40);
    g.fillStyle = 'rgba(58,36,20,0.85)'; g.fillRect(22, 2, 16, 3);
  }) }), 0, MY, -4.905));
  display(k, e, MW, MH, 0, MY + MH / 2, -4.897, { glow: false, bg: PARCHMENT, ink: INK, covers: idle });
  for (const sx of [-1, 1]) for (const sy of [0, 1]) thin(k.box(e, 0.04, 0.04, 0.02, BRASS, sx * (MW / 2 - 0.05), MY + sy * MH - 0.07 + (sy ? 0 : 0.06), -4.89));
  k.point(e, 0, -4.9, 'look', 1.15);
  // Notice board with wanted posters to the north of the map; a round shield and crossed swords to the south.
  k.box(e, 1.0, 0.8, 0.04, OAK, -2.9, 1.25, -4.95);
  const posters = new THREE.MeshLambertMaterial({ map: texture(25, 20, g => {
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 25, 20);
    for (const [x, y, w, h] of [[1, 1, 7, 9], [9, 2, 7, 8], [17, 1, 7, 10], [3, 11, 8, 8], [13, 12, 9, 7]]) {
      g.fillStyle = PARCHMENT; g.fillRect(x, y, w, h);
      g.fillStyle = INK; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = 'rgba(58,36,20,0.5)'; for (let l = y + 3; l < y + h - 1; l += 2) g.fillRect(x + 1, l, w - 3, 1);
      g.fillStyle = '#b02a20'; g.fillRect(x + Math.floor(w / 2), y, 1, 1);
    }
  }) });
  thin(k.box(e, 0.92, 0.72, 0.045, posters, -2.9, 1.29, -4.94));
  const shield = k.cyl(e, 0.36, 0.36, 0.05, '#7a2e24', 2.9, 0, -4.92, 16); shield.rotation.x = Math.PI / 2; shield.position.y = 1.7;
  const boss = thin(k.cyl(e, 0.09, 0.09, 0.06, BRASS, 2.9, 0, -4.89, 10)); boss.rotation.x = Math.PI / 2; boss.position.y = 1.7;
  thin(k.box(e, 0.72, 0.08, 0.055, BRASS, 2.9, 1.66, -4.915));
  for (const a of [-0.7, 0.7]) {
    const sword = new THREE.Group(); sword.position.set(2.9, 1.25, -4.95); sword.rotation.z = a; e.add(sword);
    thin(k.box(sword, 0.04, 0.95, 0.015, '#b8bcc0', 0, 0, 0));
    thin(k.box(sword, 0.2, 0.03, 0.03, BRASS, 0, -0.02, 0));
    thin(k.box(sword, 0.03, 0.16, 0.03, LEATHER, 0, -0.18, 0));
  }
  // Barrels in the southeast corner, one with a candle on top.
  for (const [x, z] of [[4.3, -4.35], [3.65, -4.5]] as const) barrel(k, eb, x, z, false);
  barrel(k, eb, 4.0, -3.8, false);
  k.cyl(eb, 0.04, 0.045, 0.12, CANDLE, 4.0, 0.75, -3.8, 8);
  const barrelFlame = thin(k.box(eb, 0.025, 0.05, 0.025, tableFlame, 4.0, 0.875, -3.8));
  flames(k, [barrelFlame], 0.05, 10);
  // Wall candle sconces at each side of the map.
  const sconceFlame = k.mat('#ffb050', 1.8);
  const sconces = [-1.25, 1.25].map(x => {
    k.box(e, 0.1, 0.18, 0.05, IRON, x, 1.75, -4.95);
    thin(k.box(e, 0.04, 0.04, 0.18, IRON, x, 1.8, -4.86));
    thin(k.cyl(e, 0.06, 0.05, 0.03, IRON, x, 1.84, -4.78, 8));
    k.cyl(e, 0.03, 0.03, 0.14, CANDLE, x, 1.87, -4.78, 8);
    return thin(k.box(e, 0.025, 0.05, 0.025, sconceFlame, x, 2.02, -4.78));
  });
  flames(k, sconces, 0.05, 9);

  // ---------------------------------------------------------------- west: stone fireplace and the dog

  k.box(o, 2.2, HEIGHT, 0.55, stone, 0, 0, -4.72);
  k.box(o, 2.9, 1.3, 0.85, STONE, 0, 0, -4.55);
  k.box(o, 3.1, 0.14, 1.0, BLACK_OAK, 0, 1.3, -4.5);
  const soot = '#140c08';
  k.box(o, 1.5, 0.95, 0.05, soot, 0, 0.12, -4.12);
  for (const x of [-0.78, 0.78]) k.box(o, 0.08, 0.95, 0.4, '#3a3028', x, 0.12, -3.94);
  k.box(o, 3.0, 0.12, 0.75, '#6a625a', 0, 0, -3.85);
  k.point(o, 0, -4.1, 'warm');
  for (const [x, z, rz, c] of [[-0.05, -3.95, 0.15, '#4a2c1a'], [0.1, -3.88, -0.25, DARK_OAK], [0.0, -4.0, 0.05, '#3a2414']] as const) {
    const t = thin(k.cyl(o, 0.08, 0.075, 0.7, c, x, 0.2, z, 7)); t.rotation.z = Math.PI / 2 + rz; t.position.y = 0.24;
  }
  const emberA = k.mat('#ff9a3c', 1.65), emberB = k.mat('#e0522c', 1.5);
  for (let i = 0; i < 10; i++) thin(k.box(o, 0.08, 0.04, 0.06, i % 2 ? emberA : emberB, -0.45 + i * 0.1, 0.12, -3.92 + Math.sin(i * 2.3) * 0.08));
  const fires = ['#e0522c', '#ff9a3c', '#ffd36b', '#ffd36b', '#ff9a3c', '#e0522c'].map((c, i) =>
    thin(k.box(o, 0.14, 0.5, 0.1, k.mat(c, 1.5), -0.45 + i * 0.18, 0.24, -3.98 + (i % 2) * 0.05)));
  flames(k, fires, 0.5, 7);
  particles(k, o, 12, {
    color: '#ffb050', size: 0.03, life: 1.6, shine: true,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 0.8 + Math.sin(t * 3 + q[2] * 9) * 0.04, 0.3 + u * 0.8, -3.97 + (q[1] - 0.5) * 0.12),
  });
  // A black cauldron hanging at the side, and pokers.
  k.cyl(o, 0.16, 0.12, 0.2, IRON, -0.5, 0.14, -4.15, 10);
  for (const [i, dx] of [-0.06, 0, 0.06].entries()) { const iron = thin(k.box(o, 0.025, 0.8, 0.025, IRON, -1.75 + dx, 0.12, -4.25)); iron.rotation.z = (i - 1) * 0.1; }
  // Mantel: candles, an hourglass, tankards and a boar's head above.
  const mantelFlames = [-1.2, -0.95, 1.1].map((x, i) => {
    const h = [0.24, 0.16, 0.2][i];
    k.cyl(o, 0.035, 0.035, h, CANDLE, x, 1.44, -4.45, 8);
    return thin(k.box(o, 0.025, 0.05, 0.025, sconceFlame, x, 1.44 + h + 0.005, -4.45));
  });
  flames(k, mantelFlames, 0.05, 9);
  for (const y of [1.44, 1.62]) thin(k.cyl(o, 0.07, 0.07, 0.02, OAK, 0.6, y, -4.45, 8));
  thin(k.cyl(o, 0.03, 0.05, 0.08, '#e8d8a8', 0.6, 1.46, -4.45, 8));
  thin(k.cyl(o, 0.05, 0.03, 0.08, '#e8d8a8', 0.6, 1.54, -4.45, 8));
  for (let i = 0; i < 2; i++) k.cyl(o, 0.045, 0.05, 0.13, OAK, 0.2 + i * 0.15, 1.44, -4.42, 8);
  const head = new THREE.Group(); head.position.set(0, 2.15, -4.42); o.add(head);
  k.box(head, 0.36, 0.3, 0.12, OAK, 0, -0.15, -0.02);
  k.box(head, 0.3, 0.26, 0.3, '#5a3a24', 0, -0.13, 0.15);
  k.box(head, 0.16, 0.14, 0.18, '#7a5a3c', 0, -0.17, 0.36);
  for (const sx of [-1, 1]) { thin(k.box(head, 0.03, 0.1, 0.03, CREAM, sx * 0.07, -0.12, 0.42)).rotation.z = sx * 0.4; thin(k.box(head, 0.03, 0.03, 0.01, '#140c08', sx * 0.08, -0.04, 0.3)); thin(k.box(head, 0.08, 0.12, 0.04, '#4a2e1c', sx * 0.15, 0.05, 0.12)); }
  // Firewood stacked at the side of the hearth.
  for (let i = 0; i < 7; i++) { const log = thin(k.cyl(ob, 0.07, 0.07, 0.5, ['#5a3a24', '#6a4a2c', '#4a2e1c'][i % 3], 1.9 + (i % 3) * 0.15 - (i >= 3 ? 0.07 : 0) - (i >= 6 ? 0.07 : 0), 0, -4.5, 7)); log.rotation.x = Math.PI / 2; log.position.y = 0.07 + Math.floor(i / 3) * 0.13; }
  // A big hound asleep on a rug by the fire: it breathes and wags its tail; petted, it lifts its head and hearts rise.
  const DX = -3.6, DZ = 2.0;
  thin(k.cyl(k.group, 0.55, 0.55, 0.02, '#6a4a3a', DX, 0, DZ, 14));
  const dog = k.live(new THREE.Group()); dog.position.set(DX, 0.02, DZ); dog.rotation.y = 0.9; k.group.add(dog);
  const body = k.box(dog, 0.6, 0.24, 0.3, '#8a6a4a', 0, 0, 0);
  const dogHead = new THREE.Group(); dogHead.position.set(0.36, 0.12, 0.05); dog.add(dogHead);
  k.box(dogHead, 0.2, 0.16, 0.18, '#8a6a4a', 0, -0.1, 0);
  thin(k.box(dogHead, 0.12, 0.08, 0.1, '#6a4e36', 0.13, -0.11, 0));
  thin(k.box(dogHead, 0.03, 0.03, 0.04, '#140c08', 0.2, -0.06, 0));
  for (const dz of [-0.08, 0.08]) thin(k.box(dogHead, 0.08, 0.12, 0.03, '#5a3e28', -0.03, -0.1, dz));
  for (const dz of [-0.1, 0.1]) thin(k.box(dog, 0.24, 0.06, 0.08, '#7a5a3c', 0.36, 0, dz + 0.04));
  const tail = new THREE.Group(); tail.position.set(-0.3, 0.12, 0); dog.add(tail);
  thin(k.box(tail, 0.06, 0.05, 0.3, '#7a5a3c', 0, 0, 0.13)).rotation.y = 0.6;
  const pet = k.point(k.group, DX, DZ, 'pet');
  const hearts = particles(k, k.group, 5, {
    color: '#ff8ab0', size: 0.045, life: 1.6, shine: true,
    pos: (q, u, t, out) => out.set(DX + 0.2 + (q[0] - 0.5) * 0.2 + Math.sin(t * 2 + q[1] * 6) * 0.04, 0.45 + u * 0.5, DZ + 0.3 + (q[2] - 0.5) * 0.2),
  });
  let pampered = 0;
  k.each(({ t, dt, moving, end }) => {
    const live = moving && !end;
    pampered += ((live && pet.use ? 1 : 0) - pampered) * Math.min(1, dt * 3);
    const breath = live ? Math.sin(t * 1.3) : 0;
    body.scale.y = 1 + breath * 0.05;
    dogHead.position.y = 0.12 + 0.07 * pampered;
    dogHead.rotation.z = 0.25 * pampered;
    tail.rotation.y = live ? Math.sin(t * (0.6 + pampered * 6)) * (0.15 + pampered * 0.35) : 0;
    hearts.visible = pampered > 0.5;
  });

  // ---------------------------------------------------------------- north: the bar, barrels and shelves

  const ZB = -3.9, XB = -0.8, YB = 1.06;
  k.box(nb, 5.0, 0.98, 0.55, DARK_OAK, XB, 0, ZB);
  back(k, nb, XB - 2.5, XB + 2.5, 0.98, ZB - 0.28, BLACK_OAK, DARK_OAK);
  for (let i = 0; i < 6; i++) {
    const x = XB - 2.5 + (5 / 6) * (i + 0.5);
    thin(k.box(nb, 0.7, 0.66, 0.02, OAK, x, 0.18, ZB + 0.285));
    thin(k.box(nb, 0.6, 0.56, 0.025, '#7a4e2c', x, 0.23, ZB + 0.29));
  }
  k.box(nb, 5.0, 0.12, 0.08, BLACK_OAK, XB, 0, ZB + 0.3);
  k.box(nb, 5.15, 0.08, 0.7, k.polish('#7a4a28', 30, '#5a4030'), XB, 0.98, ZB + 0.02);
  // On the bar: a keg with a brass tap, tankards upside down, a bowl of apples, bread on a board and a lantern.
  barrel(k, nb, XB + 1.6, ZB - 0.05, true, YB, 0.6);
  for (let i = 0; i < 4; i++) k.cyl(nb, 0.05, 0.055, 0.13, OAK, XB - 0.2 + (i % 2) * 0.13, YB, ZB - 0.1 + Math.floor(i / 2) * 0.13, 8);
  k.cyl(nb, 0.17, 0.11, 0.08, OAK, XB - 1.0, YB, ZB, 12);
  for (let i = 0; i < 5; i++) { const a = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k.mat(i % 2 ? RED : '#b8402a')); a.position.set(XB - 1.0 + Math.sin(i * 1.3) * 0.06, YB + 0.1, ZB + Math.cos(i * 1.3) * 0.06); nb.add(a); }
  k.box(nb, 0.4, 0.03, 0.26, OAK, XB - 1.8, YB, ZB, 0.2);
  for (let i = 0; i < 2; i++) { const loaf = k.cyl(nb, 0.08, 0.08, 0.24, '#c08040', XB - 1.85 + i * 0.12, YB + 0.03, ZB + 0.02, 8); loaf.rotation.z = Math.PI / 2; loaf.position.y = YB + 0.11; loaf.rotation.y = 0.2; }
  const lanternGlow = k.mat('#ffcf70', 1.6);
  k.box(nb, 0.16, 0.24, 0.16, IRON, XB + 0.6, YB, ZB);
  thin(k.box(nb, 0.12, 0.18, 0.12, lanternGlow, XB + 0.6, YB + 0.03, ZB));
  thin(k.cyl(nb, 0.03, 0.06, 0.06, IRON, XB + 0.6, YB + 0.24, ZB, 6));
  steam(k, nb, XB - 0.4, YB + 0.14, ZB + 0.15, 3);
  k.cyl(nb, 0.05, 0.05, 0.12, '#e8d8a8', XB - 0.4, YB, ZB + 0.15, 8);
  // Bar stools on the customers' side.
  for (const x of [XB - 2.2]) {
    k.cyl(nb, 0.2, 0.2, 0.06, OAK, x, 0.7, ZB + 0.75, 10);
    for (const a of [0.4, 2.5, 4.6]) thin(k.box(nb, 0.04, 0.7, 0.04, DARK_OAK, x + Math.sin(a) * 0.13, 0, ZB + 0.75 + Math.cos(a) * 0.13));
  }
  // Shelves on the wall with bottles, jars and hanging tankards.
  for (const y of [1.45, 1.95]) {
    k.box(n, 3.6, 0.05, 0.28, OAK, XB, y, -4.85);
    for (const x of [XB - 1.7, XB + 1.7]) thin(k.box(n, 0.04, 0.16, 0.24, IRON, x, y - 0.16, -4.87));
  }
  const bottles = random(29);
  for (let x = XB - 1.6; x < XB + 1.6; x += 0.13 + bottles() * 0.07) {
    const y = bottles() < 0.5 ? 1.5 : 2.0, h = 0.18 + bottles() * 0.12, c = ['#2f5a3a', '#6a2a20', '#8a6a2a', '#3a3a5a', '#4a3020'][Math.floor(bottles() * 5)];
    k.cyl(n, 0.04, 0.045, h, c, x, y, -4.85, 6);
    thin(k.cyl(n, 0.015, 0.02, 0.07, c, x, y + h, -4.85, 6));
  }
  for (let i = 0; i < 6; i++) {
    const x = XB - 1.5 + i * 0.6;
    thin(k.box(n, 0.02, 0.06, 0.02, IRON, x, 1.36, -4.82));
    k.cyl(n, 0.05, 0.055, 0.13, i % 2 ? OAK : '#a8a090', x, 1.22, -4.8, 8);
  }
  // A chalkboard menu by the shelves and the tavern's carved sign above.
  k.box(n, 0.7, 0.9, 0.04, OAK, 2.0, 1.35, -4.96);
  thin(k.box(n, 0.62, 0.82, 0.045, new THREE.MeshLambertMaterial({ map: texture(16, 20, g => {
    g.fillStyle = '#26302a'; g.fillRect(0, 0, 16, 20);
    g.fillStyle = '#f0ece0'; g.fillRect(3, 2, 10, 1);
    const rr = random(7);
    for (let i = 0; i < 6; i++) { g.fillRect(2, 5 + i * 2.4, 6 + rr() * 3, 1); g.fillRect(12, 5 + i * 2.4, 2, 1); }
  }) }), 2.0, 1.39, -4.955));
  k.box(n, 1.2, 0.62, 0.05, DARK_OAK, XB, 2.2, -4.95);
  sign(k, n, 'INN', XB, 2.79, -4.9, 0.07, k.mat(BRASS, 0.2), BLACK_OAK);
  // Barrels on a cradle in the northeast corner, with taps, and a small one on top.
  for (const x of [2.85, 3.55, 4.25]) barrel(k, n, x, -4.55, true, 0.06, 0.65, true);
  barrel(k, n, 3.2, -4.55, true, 0.5, 0.5, true);
  barrel(k, n, 3.9, -4.55, true, 0.5, 0.5, true);
  k.box(n, 1.9, 0.08, 0.7, BLACK_OAK, 3.55, 0, -4.55);
  // At the bar: one gets a drink at the end, one serves another and two toast.
  k.point(nb, XB + 2.2, ZB, 'drink', 0.5);
  k.couple(nb, 'serve', [XB - 1.0, ZB + 0.75], [XB - 0.2, ZB + 0.75]);
  k.couple(k.group, 'toast', [3.0, -3.2], [3.7, -3.2]);

  // ---------------------------------------------------------------- south: door, window, darts and a bench

  // Heavy door with iron bands and a ring.
  const PX = -2.8;
  k.box(s, 1.3, 2.35, 0.08, BLACK_OAK, PX, 0, -4.97);
  k.box(s, 1.1, 2.22, 0.06, new THREE.MeshLambertMaterial({ map: texture(8, 16, g => { for (let x = 0; x < 8; x += 2) { g.fillStyle = ['#6a4428', '#5e3c22', '#704a2c', '#644026'][x / 2]; g.fillRect(x, 0, 2, 16); } }) }), PX, 0, -4.92);
  for (const y of [0.4, 1.8]) thin(k.box(s, 1.1, 0.07, 0.07, IRON, PX, y, -4.88));
  const knocker = thin(k.cyl(s, 0.07, 0.07, 0.02, IRON, PX + 0.35, 0, -4.86, 10)); knocker.rotation.x = Math.PI / 2; knocker.position.y = 1.05;
  k.box(sb, 1.0, 0.02, 0.55, '#5a4a32', PX, 0, -4.45).castShadow = false;
  // A leaded window over a bench, with hills outside.
  window(k, s, { x: 0.6, z: -4.99, rotation: 0, base: 1.0, width: 1.5, height: 1.25, frame: BLACK_OAK, landscape: 'hills', beam: 0.8, leaves: [4, 4], curtains: '#7a2e24' });
  k.box(sb, 2.2, 0.42, 0.45, OAK, 0.6, 0, -4.7);
  back(k, sb, -0.5, 1.7, 0.42, -4.93, BLACK_OAK, OAK);
  k.box(sb, 2.3, 0.05, 0.5, DARK_OAK, 0.6, 0.42, -4.7);
  for (const [x, c] of [[0.1, '#7a2e24'], [1.1, GREEN]] as const) k.box(sb, 0.5, 0.1, 0.42, c, x, 0.47, -4.72);
  k.couple(k.group, 'chat', [-0.6, 3.9], [-1.35, 3.9]);
  // Dartboard on a wooden backing, with a chalk score and a lantern; for one or two.
  const XD = 2.9, YD = 1.7;
  k.point(s, XD, -4.97, 'darts', 1.6);
  k.couple(s, 'darts', [XD - 0.38, -3.9], [XD + 0.38, -3.9], [XD, -4.97]);
  k.box(s, 0.8, 0.8, 0.04, DARK_OAK, XD, YD - 0.4, -4.97);
  const board = k.cyl(s, 0.24, 0.24, 0.04, new THREE.MeshLambertMaterial({ map: texture(16, 16, g => {
    g.fillStyle = '#1a1410'; g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#e8d8b0' : '#1a1410'; g.beginPath(); g.moveTo(8, 8); g.arc(8, 8, 8, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2); g.fill(); }
    g.strokeStyle = '#b02a20'; g.lineWidth = 1; g.beginPath(); g.arc(8, 8, 5, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(8, 8, 7.5, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#2f7a3a'; g.fillRect(7, 7, 2, 2); g.fillStyle = '#b02a20'; g.fillRect(7.5, 7.5, 1, 1);
  }) }), XD, 0, -4.92, 20);
  board.rotation.x = Math.PI / 2; board.position.y = YD;
  for (const [dx, dy] of [[0.04, 0.05], [-0.07, -0.02], [0.02, -0.09]] as const) { const d = thin(k.box(s, 0.012, 0.012, 0.12, BRASS, XD + dx, YD + dy, -4.84)); d.rotation.x = 0.2; }
  k.box(s, 0.5, 0.6, 0.03, '#26302a', XD + 0.85, 1.2, -4.97);
  for (let i = 0; i < 4; i++) thin(k.box(s, 0.2 + (i * 7) % 3 * 0.05, 0.02, 0.035, '#f0ece0', XD + 0.8, 1.32 + i * 0.1, -4.96));
  // A broom by the door; a cloak on a peg over the barrels.
  const broom = thin(k.cyl(sb, 0.02, 0.02, 1.4, '#8a6a40', -1.85, 0, -4.8, 6)); broom.rotation.z = 0.12;
  thin(k.cyl(sb, 0.06, 0.12, 0.3, '#c8a860', -1.95, 0, -4.8, 8));
  thin(k.box(s, 0.04, 0.04, 0.12, IRON, -4.1, 1.75, -4.92));
  const cloak = new THREE.Group(); cloak.position.set(-4.1, 1.75, -4.85); s.add(cloak);
  k.box(cloak, 0.4, 0.95, 0.1, GREEN, 0, -0.98, 0);
  thin(k.box(cloak, 0.2, 0.2, 0.12, '#2f5035', 0, -0.2, 0.01));
  rock(k, [cloak], 0.025, 0.4, 'x');

  // ---------------------------------------------------------------- light

  // Wagon-wheel chandelier over the table: an iron ring with eight candles, hung by a chain.
  const CH = 2.35;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 6, 24), k.mat(BLACK_OAK)); wheel.rotation.x = Math.PI / 2; wheel.position.set(0, CH, CZ); k.group.add(wheel);
  for (let i = 0; i < 4; i++) k.box(k.group, 1.7, 0.04, 0.05, BLACK_OAK, 0, CH - 0.02, CZ, (i * Math.PI) / 4);
  k.cyl(k.group, 0.08, 0.08, 0.1, IRON, 0, CH - 0.05, CZ, 8);
  thin(k.box(k.group, 0.025, HEIGHT - CH, 0.025, IRON, 0, CH, CZ));
  const chandelierFlame = k.mat('#ffc060', 1.8);
  const chandelierFlames = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4 + Math.PI / 8, x = Math.cos(a) * 0.85, z = CZ + Math.sin(a) * 0.85;
    thin(k.cyl(k.group, 0.05, 0.04, 0.03, IRON, x, CH + 0.03, z, 8));
    k.cyl(k.group, 0.025, 0.025, 0.12, CANDLE, x, CH + 0.06, z, 6);
    return thin(k.box(k.group, 0.022, 0.045, 0.022, chandelierFlame, x, CH + 0.185, z));
  });
  flames(k, chandelierFlames, 0.045, 10);

  const light = new Lights(k, { day: ['#ffe2c0', '#4a3020', 0.95], night: ['#6a6890', '#2a1a14', 0.88], sun: { dir: [3, 6, 9], i: 1.1, moon: 0.35 } });
  const fire = light.practice('#ff8a3c', 7, -3.5, 0.7, 0, { reach: 8, day: 0.6, blink: 'fire', emissive: [emberA, emberB, ...fires.map(f => f.material as THREE.MeshLambertMaterial)] });
  const chandelier = light.practice('#ffb860', 4.2, 0, CH - 0.2, CZ, { reach: 7.5, day: 0.45, blink: 'candle', emissive: [chandelierFlame, tableFlame] });
  const candles = light.practice('#ffb050', 1, 0, 1, 0, { day: 0.7, blink: 'candle', emissive: [sconceFlame, lanternGlow], fake: true });
  puddle(k, o, 0, 0.05, -3.0, 3.0, 2.4, '#ff9a50', 0.36, () => fire.f);
  halo(k, o, 0, 0.5, -3.9, 0.65, '#ff9a3c', 0.5, () => fire.f);
  puddle(k, k.group, 0, TABLE + 0.01, CZ, R * 2.1, R * 2.1, '#ffc070', 0.22, () => chandelier.f);
  puddle(k, k.group, 0, 0.04, CZ, 5.6, 5.6, '#ffb060', 0.1, () => chandelier.f);
  halo(k, k.group, 0, CH + 0.18, CZ, 1.0, '#ffc060', 0.22, () => chandelier.f);
  for (const [x, z] of [[-0.75, -0.55], [0.55, 0.75], [-0.6, 0.75]] as const) halo(k, k.group, x, TABLE + 0.25, CZ + z, 0.12, '#ffb050', 0.55, () => candles.f);
  for (const x of [-1.25, 1.25]) halo(k, e, x, 2.04, -4.75, 0.18, '#ffb050', 0.55, () => candles.f);
  halo(k, nb, XB + 0.6, YB + 0.12, ZB, 0.3, '#ffcf70', 0.5, () => candles.f);
  puddle(k, nb, XB + 0.6, YB + 0.005, ZB + 0.05, 0.9, 0.6, '#ffcf70', 0.3, () => candles.f);

  detailsInSeats(k, 'tavern', seats.map(l => ({ l, backrest: [0.21, 0.42] })), 0.3);
  return { ...k.room('tavern', '#140c08', seats), head: ring[0] };
}

/**
 * Oak barrel with iron hoops, standing or lying with one end toward the room (+z of the frame), with a brass tap low on
 * that end (`tap`). `y`: where it rests; `size`: its length.
 */
function barrel(k: Kit, parent: THREE.Object3D, x: number, z: number, lying: boolean, y = 0, size = 0.75, tap = false) {
  const rad = size * 0.42, g = new THREE.Group(); parent.add(g);
  // Built standing and centered; lying, it turns so its top end faces the room.
  g.position.set(x, y + (lying ? rad : size / 2), z);
  if (lying) g.rotation.x = Math.PI / 2;
  k.cyl(g, rad * 0.9, rad * 0.9, size, OAK, 0, -size / 2, 0, 12);
  k.cyl(g, rad, rad, size * 0.5, '#7a4e2c', 0, -size / 4, 0, 12);
  for (const f of [0.08, 0.92]) thin(k.cyl(g, rad * 0.93, rad * 0.93, 0.04, IRON, 0, -size / 2 + f * size - 0.02, 0, 12));
  if (tap) {
    thin(k.box(g, 0.035, 0.08, 0.035, BRASS, 0, size / 2, rad * 0.55));
    thin(k.box(g, 0.03, 0.03, 0.06, BRASS, 0, size / 2 + 0.06, rad * 0.62));
  }
}
