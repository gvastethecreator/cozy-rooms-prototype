// Review bench for a 3D character: a contact sheet with the room's four views (31°) in each state,
// the wave, its own gesture (at 60 % of its duration), standing and walking, a strip at room size (240p, like Soft CRT) and the original sheet beside it.
//   /test3d.html?id=<id>            animated
//   /test3d.html?id=<id>&t=0.12     still frame (for captures: mouth open and wave up)
import * as THREE from 'three';
import { createCharacter3D, withFile, pinOutline, type Emotion, type Status, type Character3D } from './index';
import type { Animator } from './animation';
import type { Description } from './builder';
import type { Place } from '../rooms';

const q = new URLSearchParams(location.search);
const id = q.get('id') ?? withFile()[0];
const fixed = q.has('t') ? Number(q.get('t')) : null;
const ROWS: { status: Status; name: string; gesture?: 'wave' | 'own'; foot?: 'idle' | 'walk'; emotion?: Emotion }[] = [
  { status: 'idle', name: 'idle' }, { status: 'talk', name: 'talk' }, { status: 'listen', name: 'listen' },
  { status: 'away', name: 'away (asleep)' }, { status: 'idle', name: 'wave', gesture: 'wave' },
  { status: 'idle', name: 'gesture own', gesture: 'own' },
  { status: 'idle', name: 'from foot', foot: 'idle' }, { status: 'idle', name: 'walking', foot: 'walk' },
  { status: 'idle', name: 'cheerful', emotion: 'cheerful' }, { status: 'idle', name: 'surprise', emotion: 'surprise' },
  { status: 'talk', name: 'anger (talk)', emotion: 'anger' }, { status: 'idle', name: 'sad', emotion: 'sad' },
];
const VIEWS = ['front', 'su left', 'back', 'su right'];
const CELL = 230, SEAT_HEIGHT = 0.45, SEP = 4;
/** The room with Soft CRT: 240 rows for ~11.2 units of height. The strip is drawn SUPER times larger. */
const ROOM_PIXEL = 11.2 / 240, STRIP = 60, SUPER = 4;

document.title = `3D · ${id}`;
document.querySelector<HTMLImageElement>('#sheet')!.src = `/assets/characters/${id}/source.webp`;
document.querySelector('#title')!.textContent = `${id} · ${withFile().join(', ')}`;
const labels = document.querySelector('#labels')!;
for (const f of ROWS) labels.insertAdjacentHTML('beforeend', `<span style="height:${CELL}px">${f.name}</span>`);
document.querySelector('#views')!.innerHTML = VIEWS.map(v => `<span style="width:${CELL}px">${v}</span>`).join('');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a2230');
scene.add(new THREE.HemisphereLight('#fff4e0', '#4a3a50', 1.4));
const sun = new THREE.DirectionalLight('#fff1d6', 2.2); sun.position.set(3, 6, 4); scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(SEP * (ROWS.length + 1) + 4, 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3540' }));
floor.position.x = SEP * (ROWS.length - 2) / 2;
scene.add(floor);
const bench = new THREE.BoxGeometry(0.6, SEAT_HEIGHT, 0.55), wood = new THREE.MeshLambertMaterial({ color: '#7a4a3a' });

const canvas = (c: HTMLCanvasElement, w: number, h: number, antialias: boolean) => {
  const r = new THREE.WebGLRenderer({ canvas: c, antialias });
  r.setPixelRatio(1); r.setSize(w, h, false); r.setScissorTest(true);
  return r;
};
const large = canvas(document.querySelector<HTMLCanvasElement>('#c')!, CELL * 4, CELL * ROWS.length, false);
// Strip: as in the room, it is drawn at a higher resolution with antialiasing and one point per final pixel is taken.
const room = canvas(document.createElement('canvas'), STRIP * 4 * SUPER, STRIP * SUPER, true);
const strip = document.querySelector<HTMLCanvasElement>('#room')!.getContext('2d')!;
strip.canvas.width = STRIP * 4; strip.canvas.height = STRIP;
strip.imageSmoothingEnabled = false;

/** Each row on its seat (x = row · SEP); the strip uses a separate one (x = −SEP), animated with the room pixel. */
async function create(x: number, seed: number, foot: boolean) {
  const p = await createCharacter3D(id, seed);
  if (!foot) { const b = new THREE.Mesh(bench, wood); b.position.set(x, SEAT_HEIGHT / 2, -0.1); scene.add(b); }
  const place: Place = { pos: new THREE.Vector3(x, SEAT_HEIGHT, 0), look: new THREE.Vector2(0, 1), front: 0.32 };
  p.sit(place); scene.add(p.group);
  return p;
}
const characters = await Promise.all(ROWS.map((f, i) => create(i * SEP, 7 + i * 13, !!f.foot)));
const inRoom = await create(-SEP, 7, false);
const t0 = fixed ?? performance.now() / 1000;
characters.forEach((p, i) => {
  const g = ROWS[i].gesture;
  const own = (p as unknown as { d: Description }).d.char.ownGesture?.duration ?? 1;
  if (g) p.gesture(g, t0 - (g === 'wave' ? 0.8 : 0.6 * own));
  const em = ROWS[i].emotion;
  if (em) (p as unknown as { animator: Animator }).animator.expression(em, -10, 1e5); // fully on from the start
});

/** Standing: the bench sets by hand what the routine does in the room when it gets up (`Character3D.walk`). */
function stay(p: Character3D, walk: boolean, t: number) {
  const a = (p as unknown as { animator: Animator }).animator;
  a.foot = 1; a.gear = walk ? 1 : 0; a.step = walk ? t * 7 : 0; a.own = false;
}

const e = THREE.MathUtils.degToRad(31);
const camera = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
const look = (x: number, az: number, center: number) => {
  camera.position.set(x + Math.sin(az) * Math.cos(e) * 10, center + Math.sin(e) * 10, Math.cos(az) * Math.cos(e) * 10);
  camera.lookAt(x, center, 0);
};
let previous = t0;
function frame() {
  const t = fixed ?? performance.now() / 1000, dt = fixed === null ? Math.min(0.1, t - previous) : 1;
  previous = t;
  // The strip animates with the room pixel (minimum face stroke); the large views, without a minimum.
  pinOutline(ROOM_PIXEL);
  inRoom.animate('idle', t, dt, true, false, null);
  pinOutline(0);
  characters.forEach((p, i) => {
    const f = ROWS[i];
    if (f.foot) { stay(p, f.foot === 'walk', t); p.group.position.y = SEAT_HEIGHT; }
    p.animate(f.status, t, dt, true, false, f.status === 'listen' ? new THREE.Vector3(i * SEP + 2, 0.6, 1.5) : null);
    if (f.foot) p.group.position.y += p.footHeight - SEAT_HEIGHT; // keeps whatever floats
  });
  // Large: the minimum stroke, as when zooming in or without the CRT.
  Object.assign(camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, zoom: 1 }).updateProjectionMatrix();
  ROWS.forEach((f, row) => VIEWS.forEach((_, col) => {
    look(row * SEP, col * Math.PI / 2, (f.foot ? characters[row].footHeight : SEAT_HEIGHT) + 0.15);
    const y = (ROWS.length - 1 - row) * CELL;
    large.setViewport(col * CELL, y, CELL, CELL); large.setScissor(col * CELL, y, CELL, CELL);
    large.render(scene, camera);
  }));
  // At room size with Soft CRT: one pixel of outline and face stroke.
  const half = STRIP * ROOM_PIXEL / 2, C = STRIP * SUPER;
  Object.assign(camera, { left: -half, right: half, top: half, bottom: -half }).updateProjectionMatrix();
  pinOutline(ROOM_PIXEL);
  VIEWS.forEach((_, col) => {
    look(-SEP, col * Math.PI / 2, SEAT_HEIGHT + 0.25);
    room.setViewport(col * C, 0, C, C); room.setScissor(col * C, 0, C, C);
    room.render(scene, camera);
  });
  strip.drawImage(room.domElement, 0, 0, STRIP * 4, STRIP);
  requestAnimationFrame(frame);
}
frame();
Object.assign(window, { __ready: true });
