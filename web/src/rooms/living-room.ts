// Living room: the reference room. A fireplace (with the cat, who lets you pet it) and a tube TV with
// a console for two to the west, sofa and window to the north, gallery, lamp and a guitar to the east, door, second
// window and a small kitchen under it to the south. There is room on the sofa between the cushions: someone can go
// sit a while next to someone else. Each wall is built in its own local frame (inner face at
// z = -5, the room toward +z), so the same code works for all four and everything tall goes down with its wall.
import * as THREE from 'three';
import {
  HEIGHT, Kit, Lights, random, puddle, thin, halo, flames, place, rock, particles, fishbowl, clock, texture, steam, window,
  type Room,
} from './common';
import { ROTATIONS, detailsInSeats, frameOf, screen, display } from './pieces';

const WOOD = '#8e5a3a', DARK_WOOD = '#6b3f2c', LIGHT_WOOD = '#b07a4c', CREAM = '#f0d9b5', WINE = '#8f3340', MUSTARD = '#c9932f';
const GREEN = '#3f6b55', DARK_GREEN = '#2f4a3f', LIGHT_GREEN = '#6c9a72', BLUE = '#46608a', RED = '#c4584f', NIGHT = '#2a1c26';
const SPINES = [RED, BLUE, MUSTARD, LIGHT_GREEN, CREAM, WINE, '#5c754d', '#8a6a9a'];

export function livingRoom(): Room {
  const k = new Kit();
  const r = random(1907);

  // ---------------------------------------------------------------- floor, walls and rug

  // Polished boards of varying length and tone, with grain and the odd knot.
  k.floor(texture(128, 128, g => {
    const rr = random(41);
    for (let f = 0; f < 32; f++) {
      let x = -Math.floor(rr() * 30);
      while (x < 128) {
        const length = 22 + Math.floor(rr() * 30);
        g.fillStyle = ['#8e5a3a', '#7e4f33', '#9a6440', '#86553a', '#a06a44'][Math.floor(rr() * 5)];
        g.fillRect(x, f * 4, length, 4);
        g.fillStyle = 'rgba(70,36,22,0.35)'; g.fillRect(x + 2, f * 4 + 1 + Math.floor(rr() * 2), length - 4, 1);
        if (rr() < 0.18) { g.fillStyle = '#5e3a28'; g.fillRect(x + 5 + Math.floor(rr() * (length - 10)), f * 4 + 1, 2, 2); }
        g.fillStyle = '#4e2e20'; g.fillRect(x, f * 4, 1, 4);
        x += length;
      }
      g.fillStyle = '#4e2e20'; g.fillRect(0, f * 4 + 3, 128, 1);
    }
  }), '#3a2219', 24);
  const m = k.outerWalls('#5e3d2c', '#3e2620');
  const walls = { n: frameOf(m.n, ROTATIONS.n), e: frameOf(m.e, ROTATIONS.e), s: frameOf(m.s, ROTATIONS.s), o: frameOf(m.o, ROTATIONS.o) };

  // Striped wallpaper over a wooden wainscot with moldings, on all four walls.
  const paper = new THREE.MeshLambertMaterial({ map: texture(16, 16, g => {
    g.fillStyle = '#b4876a'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#a77a5e'; g.fillRect(0, 0, 3, 16); g.fillRect(8, 0, 1, 16);
    g.fillStyle = '#c89a78'; for (let y = 2; y < 16; y += 7) g.fillRect(12, y, 2, 2);
  }, [20, 4]) });
  for (const side of Object.values(walls)) {
    const p = thin(k.box(side, 10, HEIGHT - 1.08, 0.02, paper, 0, 1.08, -4.99));
    p.receiveShadow = true;
    k.box(side, 10, 0.06, 0.06, DARK_WOOD, 0, 1.0, -4.97);
    for (let x = -4.6; x < 4.7; x += 0.92) thin(k.box(side, 0.6, 0.62, 0.025, '#664232', x + 0.46, 0.28, -4.98));
  }

  // Rug with a border, a medallion and fringes.
  const carpet = new THREE.MeshLambertMaterial({ map: texture(66, 60, g => {
    g.fillStyle = '#8f3340'; g.fillRect(0, 0, 66, 60);
    g.fillStyle = '#c4584f'; g.fillRect(3, 3, 60, 54);
    g.fillStyle = '#8f3340'; g.fillRect(6, 6, 54, 48);
    g.fillStyle = '#e0b070'; for (let i = 4; i < 62; i += 4) { g.fillRect(i, 4, 2, 1); g.fillRect(i, 55, 2, 1); }
    for (let i = 4; i < 56; i += 4) { g.fillRect(4, i, 1, 2); g.fillRect(61, i, 1, 2); }
    g.fillStyle = '#5c1f2b'; g.beginPath(); g.ellipse(33, 30, 14, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e0b070'; g.beginPath(); g.ellipse(33, 30, 8, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#46608a'; g.beginPath(); g.ellipse(33, 30, 4, 3, 0, 0, Math.PI * 2); g.fill();
    for (const [x, y] of [[13, 12], [53, 12], [13, 48], [53, 48]]) { g.fillStyle = '#e0b070'; g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 1, y - 3, 2, 6); }
  }) });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.03, 6.0), [k.mat('#5c1f2b'), k.mat('#5c1f2b'), carpet, k.mat('#5c1f2b'), k.mat('#5c1f2b'), k.mat('#5c1f2b')]);
  rug.position.set(0, 0.015, 0.1); rug.receiveShadow = true; k.group.add(rug);
  for (let x = -3.2; x <= 3.2; x += 0.16) for (const z of [-2.93, 3.13]) thin(k.box(k.group, 0.05, 0.012, 0.12, CREAM, x, 0, z));

  // ---------------------------------------------------------------- center furniture

  // Polished coffee table with a low shelf.
  k.box(k.group, 2.1, 0.08, 1.1, k.polish('#7a4a30', 55), 0, 0.4, 0);
  k.box(k.group, 2.18, 0.04, 1.18, DARK_WOOD, 0, 0.36, 0);
  for (const [x, z] of [[-0.95, -0.47], [0.95, -0.47], [-0.95, 0.47], [0.95, 0.47]]) k.box(k.group, 0.09, 0.36, 0.09, DARK_WOOD, x, 0, z);
  k.box(k.group, 1.9, 0.03, 0.95, WOOD, 0, 0.1, 0);
  for (const [x, c, ry] of [[-0.55, BLUE, 0.1], [-0.52, MUSTARD, -0.15], [0.5, RED, 0.2]] as const) thin(k.box(k.group, 0.42, 0.04, 0.3, c, x, 0.13 + (x < 0 && c === MUSTARD ? 0.04 : 0), 0.05, ry));
  thin(k.cyl(k.group, 0.17, 0.12, 0.12, '#b07a4c', 0.15, 0.13, -0.1, 10));
  // Steaming teapot, two cups, cookies, a candle in a jar, books and a succulent.
  const y0 = 0.48;
  const teapot = new THREE.Group(); teapot.position.set(-0.45, y0, 0.12); k.group.add(teapot);
  k.cyl(teapot, 0.14, 0.12, 0.17, '#fff3d6', 0, 0, 0, 12);
  thin(k.cyl(teapot, 0.08, 0.1, 0.04, '#fff3d6', 0, 0.17, 0, 10));
  thin(k.cyl(teapot, 0.025, 0.025, 0.04, RED, 0, 0.21, 0, 6));
  const beak = thin(k.box(teapot, 0.14, 0.04, 0.045, '#fff3d6', 0.16, 0.09, 0)); beak.rotation.z = 0.6;
  const handle = thin(k.box(teapot, 0.04, 0.13, 0.03, '#fff3d6', -0.16, 0.04, 0));
  handle.rotation.z = 0.15;
  thin(k.cyl(teapot, 0.141, 0.121, 0.035, RED, 0, 0.07, 0, 12));
  steam(k, k.group, -0.25, 0.62, 0.12, 5);
  for (const [x, z, c] of [[0.1, 0.3, BLUE], [-0.15, -0.3, LIGHT_GREEN]] as const) {
    thin(k.cyl(k.group, 0.1, 0.1, 0.015, '#fff3d6', x, y0, z, 10));
    thin(k.cyl(k.group, 0.055, 0.045, 0.09, c, x, y0 + 0.015, z, 10));
    thin(k.cyl(k.group, 0.048, 0.048, 0.006, '#7a4a28', x, y0 + 0.1, z, 10));
    thin(k.box(k.group, 0.025, 0.05, 0.018, c, x + 0.065, y0 + 0.04, z));
    steam(k, k.group, x, y0 + 0.12, z, 3);
  }
  thin(k.cyl(k.group, 0.17, 0.17, 0.02, CREAM, 0.68, y0, 0.22, 12));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    thin(k.cyl(k.group, 0.045, 0.045, 0.02, i % 2 ? '#c9932f' : '#a06a3a', 0.68 + Math.sin(a) * 0.08, y0 + 0.02 + (i === 4 ? 0.02 : 0), 0.22 + Math.cos(a) * 0.07, 8));
  }
  thin(k.cyl(k.group, 0.07, 0.07, 0.11, k.mat('#e6c48a', 0.15), 0.55, y0, -0.25, 10));
  const tableFlame = k.mat('#ffb050', 1.8);
  const jarFlame = thin(k.box(k.group, 0.03, 0.06, 0.03, tableFlame, 0.55, y0 + 0.1, -0.25));
  flames(k, [jarFlame], 0.06, 11);
  for (const [i, c] of [BLUE, MUSTARD, WINE].entries()) thin(k.box(k.group, 0.32 - i * 0.03, 0.045, 0.22, c, -0.75, y0 + i * 0.045, -0.22, 0.15 - i * 0.2));
  thin(k.cyl(k.group, 0.06, 0.05, 0.07, '#d6b48e', 0.88, y0, -0.3, 8));
  const succulent = [0, 1, 2, 3].map(i => thin(k.box(k.group, 0.035, 0.07, 0.035, LIGHT_GREEN, 0.88 + Math.sin(i * 1.6) * 0.025, y0 + 0.06, -0.3 + Math.cos(i * 1.6) * 0.025, i)));
  rock(k, succulent, 0.05, 0.9);

  // Sofa to the north: base, three-cushion backrest, arms, cushions and a blanket over the arm.
  k.box(k.group, 6.8, 0.36, 1.1, DARK_GREEN, 0, 0.1, -3.33);
  for (const x of [-3.3, 3.3]) for (const z of [-3.8, -2.86]) k.box(k.group, 0.1, 0.1, 0.1, NIGHT, x, 0, z);
  k.box(k.group, 6.8, 0.68, 0.3, GREEN, 0, 0.42, -3.78);
  for (const x of [-2.3, 0, 2.3]) {
    k.box(k.group, 2.18, 0.12, 0.88, LIGHT_GREEN, x, 0.46, -3.2);
    k.box(k.group, 2.1, 0.5, 0.16, LIGHT_GREEN, x, 0.58, -3.6, 0).rotation.x = -0.12;
  }
  for (const side of [-1, 1]) k.box(k.group, 0.34, 0.74, 1.12, GREEN, side * 3.57, 0.1, -3.33);
  // Between the cushions, a spot to sit a while next to someone else (they are not seats).
  for (const x of [-1.15, 1.15]) k.extras.push(place(x, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43));
  for (const side of [-1, 1] as const) {
    thin(k.box(k.group, 0.36, 0.34, 0.12, side < 0 ? MUSTARD : RED, side * 3.15, 0.6, -3.48, side * 0.25)).rotation.x = -0.25;
    thin(k.box(k.group, 0.28, 0.28, 0.1, CREAM, side * 2.95, 0.58, -3.42, -side * 0.3)).rotation.x = -0.2;
  }
  const blanket = new THREE.MeshLambertMaterial({ map: texture(8, 8, g => { g.fillStyle = '#d8c09a'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#8f3340'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 1); g.fillRect(2, 0, 1, 8); g.fillRect(5, 0, 1, 8); }) });
  k.box(k.group, 0.4, 0.05, 1.0, blanket, 3.57, 0.84, -3.3);
  k.box(k.group, 0.05, 0.5, 0.9, blanket, 3.76, 0.36, -3.3);

  // Armchairs to the east and west with a seat cushion and a pillow. Low, rounded backrest and arms (a roll on top): from
  // the back view, a tall one hid whoever was seated and only the head showed.
  const roll = (length: number, radio: number, x: number, y: number, z: number, axis: 'x' | 'z') => {
    const c = k.cyl(k.group, radio, radio, length, '#5c1f2b', 0, 0, 0, 10);
    c.rotation[axis === 'x' ? 'z' : 'x'] = Math.PI / 2; c.position.set(x, y, z);
  };
  // Two on each side, facing each other in pairs across the rug, with a lane between them: on the west one, to the fire
  // (the backs leave no way around it).
  const ARMCHAIRS = [-1.0, 1.0];
  for (const side of [-1, 1]) for (const zc of ARMCHAIRS) {
    const x = side * 3.2;
    k.box(k.group, 1.05, 0.38, 1.05, WINE, x, 0.1, zc);
    k.box(k.group, 0.2, 0.52, 1.05, '#5c1f2b', x + side * 0.45, 0.28, zc);
    roll(1.05, 0.1, x + side * 0.45, 0.8, zc, 'z');
    for (const z of [-0.55, 0.55]) {
      k.box(k.group, 1.05, 0.48, 0.22, '#5c1f2b', x, 0.1, zc + z);
      roll(1.05, 0.11, x, 0.58, zc + z, 'x');
    }
    for (const z of [-0.45, 0.45]) for (const dx of [-0.42, 0.42]) k.box(k.group, 0.08, 0.1, 0.08, NIGHT, x + dx, 0, zc + z);
    k.box(k.group, 0.8, 0.12, 0.86, RED, x, 0.48, zc);
    thin(k.box(k.group, 0.12, 0.3, 0.32, (side < 0) === (zc < 0) ? MUSTARD : CREAM, x + side * 0.3, 0.6, zc + side * 0.26, 0.2)).rotation.z = side * 0.25;
  }
  // Tufted poufs to the south: a woven fabric body, piping on both edges, a domed top and sunken buttons
  // (plain ones looked like bins).
  const fabric = (base: string, thread: string) => new THREE.MeshLambertMaterial({ map: texture(8, 8, g => {
    g.fillStyle = base; g.fillRect(0, 0, 8, 8);
    g.fillStyle = thread; for (let i = 0; i < 8; i += 2) g.fillRect(i, 0, 1, 8);
    g.fillStyle = 'rgba(60,30,10,0.06)'; for (let j = 1; j < 8; j += 4) g.fillRect(0, j, 8, 1);
  }, [8, 3]) });
  const poufFabric = fabric(MUSTARD, '#cf9a38'), poufLid = fabric('#e0aa40', '#e6b44e');
  const cord = k.mat('#9a6a22'), button = k.mat('#7a4e18');
  const dome = new THREE.SphereGeometry(0.4, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const POUFS = [-2.6, -1.3, 0, 1.3, 2.6];
  for (const x of POUFS) {
    k.cyl(k.group, 0.4, 0.42, 0.37, poufFabric, x, 0.02, 3.2, 16);
    for (const [r, y] of [[0.42, 0.05], [0.402, 0.39]] as const) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 5, 20), cord);
      c.rotation.x = Math.PI / 2; c.position.set(x, y, 3.2); k.group.add(thin(c));
    }
    const lid = new THREE.Mesh(dome, poufLid); lid.scale.y = 0.22; lid.position.set(x, 0.39, 3.2); lid.receiveShadow = true; k.group.add(lid);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI / 2 + 0.4, d = i < 4 ? 0.21 : 0;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), button);
      b.scale.y = 0.6; b.position.set(x + Math.sin(a) * d, 0.39 + 0.088 * Math.sqrt(1 - (d / 0.4) ** 2) - 0.004, 3.2 + Math.cos(a) * d); k.group.add(thin(b));
    }
  }
  // Side tables next to the sofa: a lamp to the west, books and a cup to the east.
  for (const side of [-1, 1]) {
    k.cyl(k.group, 0.3, 0.3, 0.04, k.polish(WOOD, 45), side * 4.3, 0.52, -3.5, 14);
    k.cyl(k.group, 0.04, 0.06, 0.52, DARK_WOOD, side * 4.3, 0, -3.5, 6);
    k.cyl(k.group, 0.2, 0.22, 0.03, DARK_WOOD, side * 4.3, 0, -3.5, 10);
  }
  k.cyl(k.group, 0.1, 0.12, 0.2, '#46608a', -4.3, 0.56, -3.5, 10);
  k.cyl(k.group, 0.015, 0.015, 0.25, '#c9932f', -4.3, 0.76, -3.5, 6);
  const tableLampShade = k.mat('#ffd9a0', 1.1);
  thin(k.cyl(k.group, 0.13, 0.2, 0.22, tableLampShade, -4.3, 0.95, -3.5, 12));
  for (const [i, c] of [RED, CREAM].entries()) thin(k.box(k.group, 0.3, 0.06, 0.22, c, 4.28, 0.56 + i * 0.06, -3.52, 0.3 - i * 0.5));
  thin(k.cyl(k.group, 0.05, 0.045, 0.09, MUSTARD, 4.4, 0.68, -3.42, 8));

  // A cat asleep on a cushion by the fireplace: it breathes and moves its tail.
  k.cyl(k.group, 0.42, 0.44, 0.1, GREEN, -3.75, 0, 1.75, 14);
  const cat = k.live(new THREE.Group()); cat.position.set(-3.75, 0.1, 1.75); cat.rotation.y = 0.6; k.group.add(cat);
  const body = k.cyl(cat, 0.2, 0.22, 0.17, '#e0823c', 0, 0, 0, 12);
  body.scale.z = 0.8;
  const head = new THREE.Group(); head.position.set(0.17, 0.1, 0.08); cat.add(head);
  k.box(head, 0.15, 0.12, 0.14, '#e0823c', 0, -0.06, 0);
  for (const dz of [-0.04, 0.04]) thin(k.box(head, 0.03, 0.05, 0.03, '#c86a2c', 0.01, 0.06, dz));
  thin(k.box(head, 0.02, 0.012, 0.09, NIGHT, 0.075, -0.01, 0));
  for (let i = 0; i < 3; i++) thin(k.box(cat, 0.05, 0.172, 0.02, '#c86a2c', -0.1 + i * 0.07, 0, 0.17 - i * 0.02));
  const tail = new THREE.Group(); tail.position.set(-0.16, 0.03, 0.08); cat.add(tail);
  thin(k.box(tail, 0.06, 0.05, 0.28, '#e0823c', 0, 0, 0.12)).rotation.y = -0.3;
  thin(k.box(tail, 0.06, 0.05, 0.08, '#fff3d6', 0.05, 0, 0.27));
  // It can be petted: it lifts its head, purrs (the body vibrates), the tail arches and little hearts rise.
  const cuddles = k.point(k.group, -3.75, 1.75, 'pet');
  const hearts = particles(k, k.group, 5, {
    color: '#ff8ab0', size: 0.045, life: 1.6, shine: true,
    pos: (q, u, t, out) => out.set(-3.62 + (q[0] - 0.5) * 0.2 + Math.sin(t * 2 + q[1] * 6) * 0.04, 0.42 + u * 0.5, 1.82 + (q[2] - 0.5) * 0.2),
  });
  let pampered = 0;
  k.each(({ t, dt, moving, end }) => {
    const live = moving && !end;
    pampered += ((live && cuddles.use ? 1 : 0) - pampered) * Math.min(1, dt * 3);
    const resp = live ? Math.sin(t * 1.5) : 0, rum = live ? Math.sin(t * 40) * 0.012 * pampered : 0;
    body.scale.y = 1 + resp * 0.06 + rum;
    head.position.y = 0.1 + resp * 0.006 + 0.04 * pampered;
    tail.rotation.y = live ? Math.sin(t * (0.7 + pampered * 2.3)) * (0.25 + pampered * 0.2) + Math.sin(t * 1.9) * 0.08 : 0;
    head.rotation.z = pampered > 0.1 ? 0.3 * pampered : live && Math.sin(t * 0.23) > 0.92 ? 0.15 : 0; // lifts its head for a moment
    hearts.visible = pampered > 0.5;
  });

  // ---------------------------------------------------------------- west: fireplace

  const o = walls.o;
  const brick = new THREE.MeshLambertMaterial({ map: texture(16, 32, g => {
    g.fillStyle = '#6a3a30'; g.fillRect(0, 0, 16, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 16; x += 8) {
      g.fillStyle = ['#8a4a3a', '#7d4434', '#94553f'][(x + y) % 3 === 0 ? 0 : (x + y) % 3]; g.fillRect(x + 1, y + 1, 7, 3);
    }
  }, [2, 6]) });
  k.box(o, 1.7, HEIGHT, 0.6, brick, 0, 0, -4.7);
  k.box(o, 2.5, 1.42, 0.8, '#b8957a', 0, 0, -4.6);
  k.box(o, 2.75, 0.12, 1.0, DARK_WOOD, 0, 1.42, -4.55);
  k.box(o, 2.6, 0.04, 0.9, WOOD, 0, 1.54, -4.55);
  // Opening: a dark hollow with sides, so the fire shows inside.
  const soot = '#170f17';
  k.box(o, 1.3, 0.96, 0.05, soot, 0, 0.12, -4.2);
  k.point(o, 0, -4.2, 'warm');
  for (const x of [-0.68, 0.68]) k.box(o, 0.08, 0.96, 0.42, '#2a1a1a', x, 0.12, -4.0);
  k.box(o, 1.44, 0.14, 0.44, '#8a6e5a', 0, 1.06, -3.99);
  k.box(o, 2.7, 0.12, 0.7, '#8a6e5a', 0, 0, -3.95);
  // Logs, andirons, embers and flames.
  for (const [x, z, rz, c] of [[-0.05, -4.0, 0.15, '#4a2c23'], [0.1, -3.92, -0.25, DARK_WOOD]] as const) {
    const t = thin(k.cyl(o, 0.07, 0.065, 0.62, c, x, 0.2, z, 7)); t.rotation.z = Math.PI / 2 + rz; t.position.y = 0.24;
  }
  for (const x of [-0.32, 0.32]) thin(k.box(o, 0.04, 0.16, 0.3, NIGHT, x, 0.12, -3.95));
  const emberA = k.mat('#ff9a3c', 1.65), emberB = k.mat('#e0522c', 1.5);
  for (let i = 0; i < 9; i++) thin(k.box(o, 0.07, 0.04, 0.06, i % 2 ? emberA : emberB, -0.4 + i * 0.1, 0.12, -3.95 + Math.sin(i * 2.3) * 0.08));
  const fires = ['#e0522c', '#ff9a3c', '#ffd36b', '#ff9a3c', '#e0522c'].map((c, i) =>
    thin(k.box(o, 0.13, 0.45, 0.1, k.mat(c, 1.5), -0.36 + i * 0.18, 0.24, -4.02 + (i % 2) * 0.05)));
  flames(k, fires, 0.45, 7);
  // Sparks rising and smoke vanishing up the flue.
  particles(k, o, 10, {
    color: '#ffb050', size: 0.03, life: 1.6, shine: true,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 0.7 + Math.sin(t * 3 + q[2] * 9) * 0.04, 0.3 + u * 0.75, -4.0 + (q[1] - 0.5) * 0.12),
  });
  // Mantel: clock, candles, a vase with flowers, photos and a mirror above.
  clock(k, o, 0, 1.75, -4.62, 0, 0.16, CREAM, DARK_WOOD);
  const candleFlame = k.mat('#ff9a3c', 1.7);
  const candles = [-1.05, -0.8, 0.95].map((x, i) => {
    const height = [0.22, 0.14, 0.18][i];
    thin(k.cyl(o, 0.05, 0.06, 0.03, '#c9932f', x, 1.58, -4.5, 8));
    thin(k.cyl(o, 0.032, 0.032, height, '#fff3d6', x, 1.61, -4.5, 8));
    return thin(k.box(o, 0.03, 0.06, 0.03, candleFlame, x, 1.61 + height + 0.01, -4.5));
  });
  flames(k, candles, 0.06, 9);
  thin(k.cyl(o, 0.07, 0.05, 0.2, BLUE, 0.55, 1.58, -4.55, 8));
  const flowers = [0, 1, 2, 3, 4].map(i => {
    const stem = new THREE.Group(); stem.position.set(0.55 + Math.sin(i * 1.3) * 0.04, 1.78, -4.55 + Math.cos(i * 1.3) * 0.04); stem.rotation.z = (i - 2) * 0.18; o.add(stem);
    thin(k.box(stem, 0.015, 0.22, 0.015, '#5c754d', 0, 0, 0));
    thin(k.box(stem, 0.06, 0.05, 0.06, [RED, '#ffd36b', CREAM, RED, '#e8a0c0'][i], 0, 0.22, 0));
    return stem;
  });
  rock(k, flowers, 0.04, 0.6);
  thin(k.box(o, 0.2, 0.26, 0.03, LIGHT_WOOD, 0.25, 1.58, -4.72, 0)).rotation.x = -0.12;
  thin(k.box(o, 0.15, 0.2, 0.031, '#9fb7d8', 0.25, 1.61, -4.71, 0)).rotation.x = -0.12;
  // Round mirror over the mantel: it reflects some of the room's light.
  const mirrorFrame = k.cyl(o, 0.42, 0.42, 0.05, '#c9932f', 0, 0, 0, 20); mirrorFrame.rotation.x = Math.PI / 2; mirrorFrame.position.set(0, 2.25, -4.38);
  const mirror = thin(k.cyl(o, 0.36, 0.36, 0.055, new THREE.MeshPhongMaterial({ color: '#8a9ab0', shininess: 120, specular: '#ffffff' }), 0, 0, 0, 20)); mirror.rotation.x = Math.PI / 2; mirror.position.set(0, 2.25, -4.37);
  // Log holder, pokers and the fire's light on the floor.
  k.cyl(o, 0.22, 0.2, 0.3, '#7a5a3a', 1.75, 0, -4.55, 10);
  for (const [dx, rz] of [[-0.06, 0.5], [0.05, -0.35], [0.0, 0.15], [0.08, 0.6]] as const) {
    const log = thin(k.cyl(o, 0.045, 0.045, 0.3, '#5a3426', 1.75 + dx, 0.3, -4.55 + dx, 6)); log.rotation.z = rz; log.position.y = 0.38;
  }
  for (const [i, dx] of [-0.08, 0, 0.08].entries()) {
    const iron = thin(k.box(o, 0.025, 0.75, 0.025, NIGHT, -1.6 + dx, 0.12, -4.45)); iron.rotation.z = (i - 1) * 0.1;
  }
  thin(k.box(o, 0.24, 0.1, 0.1, NIGHT, -1.6, 0.06, -4.45));

  // Tube TV with a console in the southwest corner, for two: a low cabinet with drawers, the console with its light, two
  // wired joysticks (they disappear from the cabinet when someone picks them up) and the screen: a title screen that flickers by itself
  // and, with two playing, a paddle match.
  const TX = -3.0, TZ = -4.62;
  const console = k.couple(o, 'remote', [TX + 0.42, -3.72], [TX - 0.42, -3.72], [TX, TZ]);
  const tv = new THREE.Group(); o.add(tv);
  k.box(tv, 0.95, 0.48, 0.42, DARK_WOOD, TX, 0, TZ);
  k.box(tv, 1.0, 0.04, 0.46, k.polish(WOOD, 50), TX, 0.48, TZ);
  for (const dx of [-0.23, 0.23]) { thin(k.box(tv, 0.4, 0.3, 0.02, WOOD, TX + dx, 0.1, TZ + 0.21)); thin(k.box(tv, 0.08, 0.025, 0.03, '#c9932f', TX + dx, 0.3, TZ + 0.225)); }
  k.box(tv, 0.7, 0.56, 0.42, WOOD, TX, 0.52, TZ - 0.02);
  k.box(tv, 0.7, 0.56, 0.03, CREAM, TX, 0.52, TZ + 0.2);
  for (const sx of [-1, 1]) thin(k.box(tv, 0.012, 0.3, 0.012, '#c8c8d0', TX + sx * 0.08, 1.08, TZ - 0.05)).rotation.z = -sx * 0.45;
  for (const y of [0.88, 0.8]) thin(k.cyl(tv, 0.022, 0.022, 0.02, '#c8c8d0', TX + 0.29, y, TZ + 0.215, 8)).rotation.x = Math.PI / 2;
  const tvCanvas = document.createElement('canvas'); tvCanvas.width = 32; tvCanvas.height = 24;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.magFilter = tvTex.minFilter = THREE.NearestFilter; tvTex.colorSpace = THREE.SRGBColorSpace; tvTex.generateMipmaps = false;
  const image = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), screen(tvTex));
  image.position.set(TX - 0.05, 0.8, TZ + 0.217); tv.add(image);
  // The last attachment goes on the TV, except while two play the console.
  display(k, tv, 0.5, 0.4, TX - 0.05, 0.8, TZ + 0.219, { glow: true, bg: '#10142c', ink: '#f4f4f4', covers: image, busy: () => console[0].use > 0 });
  const paintTv = (t: number, playing: boolean) => {
    const g = tvCanvas.getContext('2d')!;
    g.fillStyle = '#10142c'; g.fillRect(0, 0, 32, 24);
    if (playing) {
      const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
      const bx = 3 + tri(t * 0.7) * 25, by = 2 + tri(t * 1.1) * 19;
      g.fillStyle = '#566c86'; for (let y = 1; y < 24; y += 3) g.fillRect(16, y, 1, 2);
      g.fillStyle = '#ff5aa0'; g.fillRect(1, Math.round(THREE.MathUtils.clamp(by - 3, 0, 18)), 2, 6);
      g.fillStyle = '#73eff7'; g.fillRect(29, Math.round(THREE.MathUtils.clamp(by - 3 + Math.sin(t * 2.3) * 3, 0, 18)), 2, 6);
      g.fillStyle = '#f4f4f4'; g.fillRect(Math.round(bx), Math.round(by), 2, 2);
      g.fillStyle = '#ffcd75'; g.fillRect(10, 1, 2, 3); g.fillRect(20, 1, 2, 3);
    } else {
      g.fillStyle = '#ff5aa0'; g.fillRect(6, 5, 20, 4); g.fillStyle = '#73eff7'; g.fillRect(9, 10, 14, 3);
      if (Math.floor(t * 1.5) % 2) { g.fillStyle = '#f4f4f4'; g.fillRect(10, 17, 12, 2); }
    }
    tvTex.needsUpdate = true;
  };
  k.box(tv, 0.28, 0.06, 0.2, '#c8c8d0', TX + 0.05, 0.38, TZ + 0.02);
  const consoleLed = k.mat('#ff4a4a', 1.0);
  thin(k.box(tv, 0.03, 0.015, 0.01, consoleLed, TX - 0.05, 0.4, TZ + 0.125));
  const joysticks = k.live(new THREE.Group()); tv.add(joysticks);
  for (const [dx, c] of [[0.36, '#ff5aa0'], [-0.36, '#5ee8f0']] as const) {
    thin(k.box(joysticks, 0.14, 0.035, 0.07, '#2c2c3a', TX + dx, 0.52, TZ + 0.1, dx));
    thin(k.box(joysticks, 0.03, 0.012, 0.025, c, TX + dx + 0.03, 0.555, TZ + 0.1, dx));
  }
  k.fuse(joysticks);
  halo(k, tv, TX - 0.05, 0.8, TZ + 0.4, 0.5, '#a0c8ff', 0.4, () => (console[0].use ? 1 : 0.55));
  puddle(k, tv, TX, 0.012, TZ + 0.9, 1.4, 1.1, '#a0c8ff', 0.22, () => (console[0].use ? 1 : 0.5));
  let tvStep = -1;
  k.each(({ t, moving, end }) => {
    const playing = moving && !end && console[0].use + console[1].use > 0, step = moving && !end ? Math.floor(t * 10) : 0;
    joysticks.visible = !playing;
    consoleLed.emissiveIntensity = playing ? 1.2 : 0.3;
    if (step !== tvStep) { tvStep = step; paintTv(step / 10, playing); }
  });

  // ---------------------------------------------------------------- north: window, shelf and clock

  const n = walls.n;
  window(k, n, { x: -1.3, z: -4.99, rotation: 0, base: 1.2, width: 2.4, height: 1.45, frame: '#e8dcc4', landscape: 'hills', beam: 1.55, curtains: WINE, leaves: [3, 2] });
  for (const [x, c] of [[-2.15, RED], [-0.5, '#e8a0c0']] as const) {
    thin(k.cyl(n, 0.07, 0.055, 0.1, LIGHT_WOOD, x, 1.2, -4.85, 8));
    const potLeaves = [0, 1, 2].map(i => thin(k.box(n, 0.05, 0.12, 0.03, LIGHT_GREEN, x + (i - 1) * 0.04, 1.3, -4.85, i)));
    thin(k.box(n, 0.05, 0.05, 0.05, c, x, 1.42, -4.85));
    rock(k, potLeaves, 0.06, 0.8);
  }
  // Tall shelf with books, objects and a hanging plant.
  k.box(n, 1.9, 2.5, 0.45, DARK_WOOD, 2.9, 0, -4.72);
  k.box(n, 1.74, 2.36, 0.02, '#4a2c23', 2.9, 0.07, -4.48);
  for (let f = 0; f < 5; f++) {
    k.box(n, 1.76, 0.05, 0.42, WOOD, 2.9, 0.12 + f * 0.5, -4.7);
    if (f === 4) continue;
    let x = 2.08;
    while (x < 3.62) {
      const w = 0.07 + r() * 0.07, h = 0.26 + r() * 0.14;
      if (r() < 0.12 && x < 3.4) { // gap with an object
        const c = [MUSTARD, BLUE, '#fff3d6'][Math.floor(r() * 3)];
        thin(k.cyl(n, 0.07, 0.06, 0.16, c, x + 0.1, 0.17 + f * 0.5, -4.6, 8));
        x += 0.24; continue;
      }
      const book = thin(k.box(n, w, h, 0.3, SPINES[Math.floor(r() * SPINES.length)], x + w / 2, 0.17 + f * 0.5, -4.62));
      if (r() < 0.08) { book.rotation.z = 0.22; book.position.x += 0.04; }
      x += w + 0.012;
    }
  }
  k.cyl(n, 0.12, 0.1, 0.16, '#b07a4c', 3.4, 2.5, -4.62, 8);
  const vines = [0, 1, 2, 3].map(i => {
    const p = new THREE.Group(); p.position.set(3.32 + i * 0.06, 2.6, -4.55 + (i % 2) * 0.06); n.add(p);
    for (let j = 0; j < 3 + i; j++) thin(k.box(p, 0.07, 0.07, 0.03, j % 2 ? LIGHT_GREEN : GREEN, Math.sin(j) * 0.03, -0.1 - j * 0.1, 0));
    return p;
  });
  rock(k, vines, 0.06, 0.5, 'x');
  thin(k.box(n, 0.5, 0.36, 0.05, LIGHT_WOOD, 2.4, 2.55, -4.6, 0));
  clock(k, n, 0.75, 2.3, -4.99, 0, 0.26, CREAM, DARK_WOOD);
  thin(k.box(n, 0.36, 0.46, 0.04, DARK_WOOD, -3.5, 1.8, -4.97));
  thin(k.box(n, 0.28, 0.38, 0.045, '#9fb7d8', -3.5, 1.84, -4.96));
  thin(k.box(n, 0.28, 0.22, 0.04, MUSTARD, -3.9, 2.35, -4.97));
  thin(k.box(n, 0.22, 0.16, 0.045, '#6c9a72', -3.9, 2.38, -4.96));

  // ---------------------------------------------------------------- east: gallery, sconces, lamp and fishbowl

  const e = walls.e;
  const paint = (w: number, h: number, drawing: (g: CanvasRenderingContext2D) => void) => new THREE.MeshLambertMaterial({ map: texture(w, h, drawing) });
  const paintings: [number, number, number, number, THREE.Material][] = [
    [0, 1.95, 0.9, 0.7, paint(18, 14, g => { g.fillStyle = '#9fc8e8'; g.fillRect(0, 0, 18, 14); g.fillStyle = '#ffd36b'; g.fillRect(12, 2, 3, 3); g.fillStyle = '#6c9a72'; g.fillRect(0, 8, 18, 6); g.fillStyle = '#3f6b55'; g.fillRect(0, 10, 9, 4); g.fillStyle = '#f0d9b5'; g.fillRect(4, 7, 3, 3); })],
    [-0.75, 2.3, 0.4, 0.5, paint(8, 10, g => { g.fillStyle = '#e8d8b8'; g.fillRect(0, 0, 8, 10); g.fillStyle = '#c4584f'; g.beginPath(); g.arc(4, 4, 2.4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#46608a'; g.fillRect(1, 7, 6, 3); })],
    [-0.75, 1.6, 0.4, 0.4, paint(8, 8, g => { g.fillStyle = '#2a1c26'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#ffd36b'; g.fillRect(2, 2, 4, 4); })],
    [0.75, 2.25, 0.45, 0.4, paint(9, 8, g => { g.fillStyle = '#c9932f'; g.fillRect(0, 0, 9, 8); g.fillStyle = '#8f3340'; g.fillRect(0, 5, 9, 3); g.fillStyle = '#fff3d6'; g.fillRect(3, 2, 2, 3); })],
    [0.78, 1.62, 0.36, 0.46, paint(7, 9, g => { g.fillStyle = '#3f6b55'; g.fillRect(0, 0, 7, 9); g.fillStyle = '#e8a0c0'; g.fillRect(2, 2, 3, 3); g.fillStyle = '#6c9a72'; g.fillRect(3, 5, 1, 4); })],
  ];
  for (const [x, y, w, h, mat] of paintings) {
    k.box(e, w + 0.08, h + 0.08, 0.05, DARK_WOOD, x, y - h / 2 - 0.04, -4.97);
    thin(k.box(e, w, h, 0.055, mat, x, y - h / 2, -4.965));
  }
  // Sconces: two warm shades that wash the wall with light.
  const sconces: THREE.MeshLambertMaterial[] = [];
  for (const x of [-1.55, 1.55]) {
    thin(k.box(e, 0.08, 0.16, 0.04, '#c9932f', x, 1.72, -4.98));
    thin(k.box(e, 0.03, 0.03, 0.18, '#c9932f', x, 1.8, -4.88));
    const pan = k.mat(x < 0 ? '#ffd9a0' : '#ffd9a1', 1.2);
    sconces.push(pan);
    thin(k.cyl(e, 0.09, 0.13, 0.18, pan, x, 1.8, -4.8, 10));
  }
  // Floor lamp between the sofa and the armchair.
  k.cyl(e, 0.18, 0.22, 0.05, NIGHT, -2.2, 0, -4.5, 10);
  k.cyl(e, 0.025, 0.025, 1.75, '#c9932f', -2.2, 0.05, -4.5, 6);
  const floorLampShade = k.mat('#ffd36b', 1.0);
  thin(k.cyl(e, 0.2, 0.3, 0.34, floorLampShade, -2.2, 1.72, -4.5, 12));
  // Classical guitar on its stand, between the lamp and the paintings. Whoever plays it stands in front, facing
  // the circle; meanwhile the stand is empty and notes rise.
  // Everything in its own group: the scene hides the wall's direct children when it goes down; in here the
  // guitar on the stand and the notes take turns.
  const GZ = -1.3;
  const guitar = k.point(e, GZ, -3.0, 'guitar', -1.0);
  const corner = new THREE.Group(); e.add(corner);
  for (const dx of [-0.12, 0.12]) thin(k.box(corner, 0.025, 0.42, 0.025, NIGHT, GZ + dx, 0, -4.62)).rotation.x = 0.25;
  thin(k.box(corner, 0.3, 0.03, 0.12, NIGHT, GZ, 0.2, -4.55));
  const onStand = k.live(new THREE.Group()); onStand.position.set(GZ, 0.02, -4.66); onStand.rotation.x = -0.22; corner.add(onStand);
  const wood = k.mat('#d07a34');
  k.cyl(onStand, 0.17, 0.17, 0.08, wood, 0, 0.2, 0, 14).rotation.x = Math.PI / 2;
  k.cyl(onStand, 0.13, 0.13, 0.08, wood, 0, 0.42, 0, 14).rotation.x = Math.PI / 2;
  thin(k.cyl(onStand, 0.05, 0.05, 0.082, '#2a1a14', 0, 0.36, 0, 10)).rotation.x = Math.PI / 2;
  thin(k.box(onStand, 0.05, 0.42, 0.03, DARK_WOOD, 0, 0.55, 0.02));
  thin(k.box(onStand, 0.08, 0.1, 0.03, NIGHT, 0, 0.97, 0.02));
  k.fuse(onStand);
  const notes = particles(k, corner, 4, {
    color: '#fff0b0', size: 0.05, life: 1.8, shine: true,
    pos: (q, u, t, out) => out.set(GZ + (q[0] - 0.5) * 0.5 + Math.sin(t * 3 + q[1] * 6) * 0.06, 1.0 + u * 0.7, -3.6 + (q[2] - 0.5) * 0.3),
  });
  k.each(({ moving, end }) => { const due = moving && !end && guitar.use > 0; onStand.visible = !due; notes.visible = due; });

  // Sideboard to the southeast with a fishbowl, a plant and records.
  k.box(e, 1.9, 0.78, 0.55, WOOD, 2.6, 0, -4.68);
  k.point(e, 2.6, -4.68, 'look'); // the fishbowl
  k.box(e, 1.96, 0.05, 0.6, k.polish(DARK_WOOD, 50), 2.6, 0.78, -4.68);
  for (const x of [2.15, 3.05]) { thin(k.box(e, 0.85, 0.62, 0.02, LIGHT_WOOD, x, 0.08, -4.39)); thin(k.box(e, 0.05, 0.05, 0.03, '#c9932f', x + 0.3, 0.4, -4.37)); }
  fishbowl(k, e, 2.95, 0.83, -4.72, 0.8, 0.5, 0.36);
  k.cyl(e, 0.13, 0.11, 0.2, RED, 1.95, 0.83, -4.66, 8);
  const sideboardLeaves = [0, 1, 2, 3, 4].map(i => thin(k.box(e, 0.12, 0.22 + (i % 2) * 0.08, 0.05, GREEN, 1.95 + Math.sin(i * 1.3) * 0.06, 1.03, -4.66 + Math.cos(i * 1.3) * 0.05, i * 1.2)));
  rock(k, sideboardLeaves, 0.07, 0.6);

  // ---------------------------------------------------------------- south: door, console, window and plant

  const s = walls.s;
  // Door with a handle, a doormat and a coat rack with a coat and a scarf.
  k.box(s, 1.2, 2.3, 0.08, '#e8dcc4', -3.5, 0, -4.97);
  k.box(s, 1.0, 2.15, 0.06, WOOD, -3.5, 0, -4.92);
  for (const y of [0.25, 1.25]) thin(k.box(s, 0.8, 0.8, 0.03, LIGHT_WOOD, -3.5, y, -4.88));
  thin(k.cyl(s, 0.04, 0.04, 0.06, '#c9932f', -3.1, 1.05, -4.86, 8)).rotation.x = Math.PI / 2;
  k.box(s, 1.0, 0.03, 0.55, '#7a5a3a', -3.5, 0, -4.4);
  thin(k.box(s, 0.6, 0.06, 0.04, DARK_WOOD, -2.4, 1.75, -4.96));
  for (const dx of [-0.2, 0, 0.2]) thin(k.box(s, 0.03, 0.03, 0.08, '#c9932f', -2.4 + dx, 1.73, -4.9));
  k.box(s, 0.34, 0.7, 0.14, BLUE, -2.6, 1.05, -4.86);
  const scarf = new THREE.Group(); scarf.position.set(-2.2, 1.74, -4.88); s.add(scarf);
  thin(k.box(scarf, 0.1, 0.6, 0.04, RED, 0, -0.6, 0));
  thin(k.box(scarf, 0.1, 0.03, 0.045, '#fff3d6', 0, -0.4, 0));
  rock(k, [scarf], 0.05, 0.5, 'x');
  // Low console with a record player, records and a poster.
  k.box(s, 2.2, 0.68, 0.5, DARK_WOOD, 0.5, 0, -4.72);
  k.point(s, 0.5, -4.72, 'hands'); // the record player
  k.box(s, 2.26, 0.05, 0.54, k.polish(WOOD, 50), 0.5, 0.68, -4.72);
  for (let i = 0; i < 12; i++) thin(k.box(s, 0.03, 0.5, 0.42, [NIGHT, RED, MUSTARD, BLUE][i % 4], -0.4 + i * 0.045, 0.1, -4.72));
  k.box(s, 0.62, 0.12, 0.44, '#d6b48e', 0.95, 0.73, -4.72);
  const disc = k.live(new THREE.Group()); disc.position.set(0.9, 0.86, -4.72); s.add(disc);
  disc.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 16), k.mat(NIGHT)), { castShadow: false }));
  const stamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 10), k.mat(RED)); stamp.position.set(0, 0.002, 0.08); disc.add(stamp);
  const arm = thin(k.box(s, 0.02, 0.02, 0.26, '#d8d0c0', 1.15, 0.87, -4.7)); arm.rotation.y = 0.35;
  k.each(({ t, moving, end }) => { disc.rotation.y = moving && !end ? t * 3.4 : 0; });
  k.box(s, 0.8, 1.0, 0.04, DARK_WOOD, 0.5, 1.25, -4.97);
  thin(k.box(s, 0.7, 0.9, 0.045, paint(14, 18, g => {
    g.fillStyle = '#1a1c2c'; g.fillRect(0, 0, 14, 18);
    g.fillStyle = '#ffcd75'; g.beginPath(); g.arc(7, 7, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b13e53'; g.fillRect(0, 12, 14, 2); g.fillStyle = '#ef7d57'; g.fillRect(0, 14, 14, 4);
  }), 0.5, 1.3, -4.96));
  window(k, s, { x: 2.8, z: -4.99, rotation: 0, base: 1.25, width: 1.4, height: 1.3, frame: '#e8dcc4', landscape: 'garden', curtains: '#c9932f', leaves: [2, 2] });
  // Small kitchen under the window: a cabinet with doors, a counter with a sink and tap, a two-burner stove with the kettle,
  // cups and a cookie jar. For two: one makes the tea and hands it to the other, and then they toast with the
  // cups; meanwhile the burner lights and the kettle steams. It belongs to the wall: it goes down with it and covers nobody.
  const KX = 2.75, KZ = -4.72, KY = 0.89, METAL = '#b8bcc4';
  const kitchen = k.couple(s, 'serve', [KX + 0.42, -3.92], [KX - 0.42, -3.92]);
  k.box(s, 1.7, 0.84, 0.5, CREAM, KX, 0, KZ);
  for (const [dx, mx] of [[-0.42, 0.3], [0.42, -0.3]] as const) {
    thin(k.box(s, 0.78, 0.66, 0.02, '#e2cfa8', KX + dx, 0.09, KZ + 0.26));
    thin(k.box(s, 0.04, 0.12, 0.03, DARK_WOOD, KX + dx + mx, 0.48, KZ + 0.28));
  }
  k.box(s, 1.76, 0.05, 0.56, k.polish('#d8d0c4', 60), KX, 0.84, KZ);
  thin(k.box(s, 0.46, 0.012, 0.34, '#7a8088', KX - 0.45, KY, KZ));
  thin(k.cyl(s, 0.016, 0.016, 0.24, METAL, KX - 0.45, KY, KZ - 0.21, 6));
  thin(k.box(s, 0.03, 0.03, 0.16, METAL, KX - 0.45, KY + 0.22, KZ - 0.14));
  k.box(s, 0.58, 0.04, 0.38, NIGHT, KX + 0.42, KY, KZ);
  const burner = k.mat('#ff6a3a', 0.15);
  for (const dx of [-0.14, 0.14]) thin(k.cyl(s, 0.09, 0.09, 0.014, burner, KX + 0.42 + dx, KY + 0.04, KZ, 10));
  // The kettle, red with a black handle, on the right burner.
  const PX = KX + 0.56;
  k.cyl(s, 0.11, 0.12, 0.17, RED, PX, KY + 0.055, KZ, 12);
  thin(k.cyl(s, 0.06, 0.09, 0.04, RED, PX, KY + 0.225, KZ, 10));
  thin(k.box(s, 0.03, 0.12, 0.03, NIGHT, PX - 0.06, KY + 0.28, KZ)).rotation.z = 0.5;
  thin(k.box(s, 0.03, 0.12, 0.03, NIGHT, PX + 0.06, KY + 0.28, KZ)).rotation.z = -0.5;
  thin(k.box(s, 0.13, 0.04, 0.04, RED, PX - 0.14, KY + 0.15, KZ)).rotation.z = 0.5;
  const kettleSteam = steam(k, s, PX - 0.2, KY + 0.22, KZ, 6);
  // Cups, a cookie jar and a tea towel hanging from the front.
  for (const [dx, c] of [[-0.1, BLUE], [0.05, MUSTARD]] as const) thin(k.cyl(s, 0.045, 0.04, 0.09, c, KX + dx, KY, KZ + 0.12, 10));
  thin(k.cyl(s, 0.08, 0.08, 0.18, k.mat('#e8f0f0', 0.1), KX + 0.05, KY, KZ - 0.12, 10));
  thin(k.cyl(s, 0.07, 0.07, 0.07, '#c98a44', KX + 0.05, KY + 0.02, KZ - 0.12, 10));
  thin(k.cyl(s, 0.085, 0.085, 0.03, WOOD, KX + 0.05, KY + 0.18, KZ - 0.12, 10));
  thin(k.box(s, 0.2, 0.3, 0.015, k.mat('#fff3d6'), KX - 0.2, 0.5, KZ + 0.28));
  thin(k.box(s, 0.2, 0.04, 0.017, RED, KX - 0.2, 0.62, KZ + 0.28));
  halo(k, s, KX + 0.42, KY + 0.08, KZ + 0.1, 0.3, '#ff8a4a', 0.5, () => (kitchen[0].use ? 1 : 0));
  k.each(({ moving, end }) => {
    const turnOn = moving && !end && kitchen[0].use + kitchen[1].use > 0;
    burner.emissiveIntensity = turnOn ? 1.4 : 0.15;
    kettleSteam.visible = turnOn;
  });
  // Tall plant in the southwest corner (in this frame: x = 4.2).
  k.cyl(s, 0.3, 0.24, 0.5, '#b07a4c', 4.25, 0, -4.25, 10);
  thin(k.cyl(s, 0.28, 0.28, 0.03, '#3a2a20', 4.25, 0.49, -4.25, 10));
  const largeLeaves = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const a = i * 0.9, height = 0.7 + (i % 3) * 0.25;
    const p = new THREE.Group(); p.position.set(4.25 + Math.sin(a) * 0.08, 0.5, -4.25 + Math.cos(a) * 0.08); p.rotation.set(Math.cos(a) * 0.35, a, Math.sin(a) * 0.35); s.add(p);
    k.box(p, 0.04, height, 0.04, '#4a6a3a', 0, 0, 0);
    k.box(p, 0.26, 0.3, 0.04, i % 2 ? GREEN : '#4c8a54', 0, height - 0.1, 0.03);
    return p;
  });
  rock(k, largeLeaves, 0.04, 0.45);

  // Two who meet to chat by the door.
  k.couple(k.group, 'chat', [3.35, 3.95], [4.1, 3.95]);

  // ---------------------------------------------------------------- light

  const light = new Lights(k, { day: ['#ffe6c8', '#5a3a30', 1.15], night: ['#7d88b8', '#3a2a30', 0.9], sun: { dir: [-3, 9, -8], i: 1.35, moon: 0.45 } });
  const fire = light.practice('#ff8a3c', 8, -3.55, 0.65, 0, { reach: 8.5, day: 0.55, blink: 'fire', emissive: [emberA, emberB, ...fires.map(f => f.material as THREE.MeshLambertMaterial)] });
  const foot = light.practice('#ffcf80', 4.5, 4.5, 1.85, -2.2, { reach: 6, day: 0.12, emissive: [floorLampShade] });
  const table = light.practice('#ffcf80', 2.4, -4.3, 1.05, -3.3, { reach: 3.5, day: 0.1, emissive: [tableLampShade], fake: true });
  const wall = light.practice('#ffc890', 2.2, 4.6, 1.9, 0, { reach: 4, day: 0.08, emissive: sconces });
  const candle = light.practice('#ffb050', 1.3, 0.55, 0.75, -0.25, { reach: 2.4, day: 1, blink: 'candle', emissive: [tableFlame, candleFlame], fake: true });
  // Pools and halos: what reads best after the CRT.
  const plane = (mesh: THREE.Mesh, rx: number, ry: number) => { mesh.rotation.set(rx, ry, 0); return mesh; };
  puddle(k, o, 0, 0.05, -3.1, 2.8, 2.2, '#ff9a50', 0.34, () => fire.f);
  halo(k, o, 0, 0.45, -3.95, 0.55, '#ff9a3c', 0.5, () => fire.f);
  puddle(k, e, -2.2, 0.05, -4.0, 2.0, 1.9, '#ffcf80', 0.3, () => foot.f);
  halo(k, e, -2.2, 1.85, -4.5, 0.5, '#ffd36b', 0.45, () => foot.f);
  puddle(k, k.group, -4.3, 0.555, -3.5, 0.8, 0.8, '#ffcf80', 0.45, () => table.f);
  halo(k, k.group, -4.3, 1.05, -3.5, 0.32, '#ffd9a0', 0.45, () => table.f);
  for (const x of [-1.55, 1.55]) {
    plane(puddle(k, e, x, 2.05, -4.97, 0.7, 1.0, '#ffc890', 0.35, () => wall.f), 0, 0);
    halo(k, e, x, 1.88, -4.8, 0.22, '#ffd9a0', 0.5, () => wall.f);
  }
  puddle(k, k.group, 0.4, 0.485, -0.1, 1.3, 1.0, '#ffb050', 0.4, () => candle.f);
  halo(k, k.group, 0.55, 0.62, -0.25, 0.14, '#ffb050', 0.6, () => candle.f);
  for (const [x, z] of [[-1.05, -4.5], [-0.8, -4.5], [0.95, -4.5]] as const) halo(k, o, x, 1.86, z, 0.1, '#ffb050', 0.5, () => candle.f);

  // Twelve: three on the sofa, four armchairs and five poufs. In seat order: the sofa, the north armchairs, the middle poufs,
  // the south armchairs and the outer poufs.
  const sofa = (x: number) => place(x, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43);
  const armchair = (side: number, z: number) => place(side * 3.2, 0.6, z, new THREE.Vector2(-side, 0), 0.4);
  const pouf = (x: number) => place(x, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36);
  const armchairs = [armchair(-1, ARMCHAIRS[0]), armchair(1, ARMCHAIRS[0]), armchair(-1, ARMCHAIRS[1]), armchair(1, ARMCHAIRS[1])];
  const seats = [sofa(-2.3), sofa(0), sofa(2.3), armchairs[0], armchairs[1], pouf(-1.3), pouf(0), pouf(1.3), armchairs[2], armchairs[3], pouf(-2.6), pouf(2.6)];
  // Empty seats with a detail (a book, a coat, a cup): hidden when someone has that seat.
  // On the sofa and the poufs, on the seat; on the armchairs, also hanging from the backrest.
  detailsInSeats(k, 'living-room', seats.map(l => ({ l, backrest: armchairs.includes(l) ? [0.45, 0.3] as [number, number] : undefined })));
  return k.room('living-room', '#170f17', seats);
}
