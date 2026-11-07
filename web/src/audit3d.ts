// Audit bench for the 3D characters (development only):
//   /audit3d.html?id=<id>        front, 3/4 and profile (both sides) seated, talking, drinking, eating, on the phone and walking,
//                                a row at room size (240p) and the original illustration beside it. Still frame.
//   /audit3d.html?id=<id>&talk   the five ways of talking (`style` in animation.ts), one per row.
//   /audit3d.html?id=<id>&items  actions with the bigger hand items: laptop, guitar, golf club, plush, book.
//   /audit3d.html?jumps[=ids]    runs a scripted day for each character at 60 fps (actions, a change mid-action, talking,
//                                getting up, walking, coming back, sitting) and lists the frames where a bone jumps.
import * as THREE from 'three';
import { createCharacter3D, withFile, pinOutline, type Character3D, type Status } from './characters3d/index';
import type { Animator } from './characters3d/animation';
import type { Action, Item } from './characters3d/actions';
import type { Place } from './rooms';

const q = new URLSearchParams(location.search);
const SEAT = 0.45, SEP = 4;
const out = document.querySelector('#out')!;
const internals = (p: Character3D) => p as unknown as { animator: Animator; items: Map<Item, THREE.Group> };
const seat = (x: number): Place => ({ pos: new THREE.Vector3(x, SEAT, 0), look: new THREE.Vector2(0, 1), front: 0.32 });

if (q.has('jumps')) await jumps(q.get('jumps') ? q.get('jumps')!.split(',') : withFile());
else await sheet(q.get('id') ?? withFile()[0]);
Object.assign(window, { __ready: true });

async function sheet(id: string) {
  type Row = { name: string; status: Status; act?: [Action, number, Item]; walk?: boolean; style?: number };
  const ROWS: Row[] = q.has('items') ? ([['type', 'cup'], ['guitar', 'cup'], ['golf', 'cup'], ['hug', 'plush'], ['read', 'cup']] as [Action, Item][]).map(([a, o]) => ({ name: a, status: 'idle', act: [a, 1.5, o] }))
    : q.has('talk') ? [0, 1, 2, 3, 4].map(style => ({ name: `talk ${style}`, status: 'talk', style })) : [
    { name: 'idle', status: 'idle' }, { name: 'talk', status: 'talk' },
    { name: 'drink', status: 'idle', act: ['drink', 1.35, 'tumbler'] }, { name: 'eat', status: 'idle', act: ['eat', 0.68, 'cup'] },
    { name: 'phone', status: 'idle', act: ['phone', 3, 'cup'] }, { name: 'walk', status: 'idle', walk: true },
  ];
  const VIEWS: [string, number][] = [['front', 0], ['3/4 R', -45], ['profile R', -90], ['3/4 L', 45]];
  const CELL = 170, T = 0.12;
  document.title = `audit · ${id}`;
  document.querySelector('#title')!.textContent = id;
  document.querySelector<HTMLImageElement>('#sheet')!.src = `/assets/characters/${id}/source.webp`;
  document.querySelector('#labels')!.innerHTML = [...ROWS.map(f => f.name), 'room'].map(n => `<span style="height:${CELL}px">${n}</span>`).join('');
  document.querySelector('#views')!.innerHTML = VIEWS.map(v => `<span style="width:${CELL}px">${v[0]}</span>`).join('');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a2230');
  scene.add(new THREE.HemisphereLight('#fff4e0', '#4a3a50', 1.4));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.2); sun.position.set(3, 6, 4); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SEP * (ROWS.length + 4), 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3540' }));
  floor.position.x = SEP * ROWS.length / 2; scene.add(floor);
  const bench = new THREE.BoxGeometry(0.6, SEAT, 0.55), wood = new THREE.MeshLambertMaterial({ color: '#7a4a3a' });

  const renderer = (c: HTMLCanvasElement, w: number, h: number, antialias: boolean) => {
    const r = new THREE.WebGLRenderer({ canvas: c, antialias });
    r.setPixelRatio(1); r.setSize(w, h, false); r.setScissorTest(true);
    return r;
  };
  const large = renderer(document.querySelector<HTMLCanvasElement>('#c')!, CELL * VIEWS.length, CELL * ROWS.length, true);
  // Room row: as in the room (240 rows for ~11.2 units), drawn 4× larger with antialias and one point per final pixel.
  const ROOM_PIXEL = 11.2 / 240, STRIP = 34, SUPER = 4;
  const small = renderer(document.createElement('canvas'), STRIP * VIEWS.length * SUPER, STRIP * SUPER, true);
  const strip = document.querySelector<HTMLCanvasElement>('#room')!;
  strip.width = STRIP * VIEWS.length; strip.height = STRIP;
  strip.style.width = `${CELL * VIEWS.length}px`; strip.style.height = `${CELL}px`;
  const sg = strip.getContext('2d')!; sg.imageSmoothingEnabled = false;

  const chars: Character3D[] = [];
  for (const [i, f] of [...ROWS, { name: 'room', status: 'idle' } as Row].entries()) {
    const p = await createCharacter3D(id, 7 + i * 13), x = i * SEP;
    if (!f.walk) { const b = new THREE.Mesh(bench, wood); b.position.set(x, SEAT / 2, -0.1); scene.add(b); }
    p.sit(seat(x)); p.aimed = true; scene.add(p.group);
    if (f.act) p.act(f.act[0], T - f.act[1], null, f.act[2]);
    if (f.style !== undefined) Object.assign(internals(p).animator, { talked: true, style: f.style });
    chars.push(p);
  }
  const e = THREE.MathUtils.degToRad(31), camera = new THREE.OrthographicCamera(-0.6, 0.6, 0.6, -0.6, 8.5, 11.5); // near/far: only its own row (the neighbors are 4 away)
  const look = (x: number, az: number, center: number) => {
    camera.position.set(x + Math.sin(az) * Math.cos(e) * 10, center + Math.sin(e) * 10, Math.cos(az) * Math.cos(e) * 10);
    camera.lookAt(x, center, 0);
  };
  // A still frame: several passes so the springs, the reach and the face settle (dt = 1, as in test3d with ?t=).
  for (let k = 0; k < 12; k++) chars.forEach((p, i) => {
    const f = ROWS[i] ?? { status: 'idle' as Status };
    pinOutline(i === ROWS.length ? ROOM_PIXEL : 0);
    if (f.walk) { const a = internals(p).animator; a.foot = 1; a.gear = 1; a.step = 1.1; a.own = false; p.group.position.y = SEAT; }
    p.animate(f.status, T, 1, true, false, null);
    if (f.walk) p.group.position.y += p.footHeight - SEAT;
  });
  pinOutline(0);
  ROWS.forEach((f, row) => VIEWS.forEach(([, az], col) => {
    look(row * SEP, THREE.MathUtils.degToRad(az), f.walk ? (chars[row].footHeight + 0.82) / 2 : 0.62); // feet included
    const y = (ROWS.length - 1 - row) * CELL;
    large.setViewport(col * CELL, y, CELL, CELL); large.setScissor(col * CELL, y, CELL, CELL);
    large.render(scene, camera);
  }));
  const half = STRIP * ROOM_PIXEL / 2, C = STRIP * SUPER;
  Object.assign(camera, { left: -half, right: half, top: half, bottom: -half }).updateProjectionMatrix();
  pinOutline(ROOM_PIXEL);
  VIEWS.forEach(([, az], col) => {
    look(ROWS.length * SEP, THREE.MathUtils.degToRad(az), SEAT + 0.3);
    small.setViewport(col * C, 0, C, C); small.setScissor(col * C, 0, C, C);
    small.render(scene, camera);
  });
  sg.drawImage(small.domElement, 0, 0, STRIP * VIEWS.length, STRIP);
  out.textContent = `draw calls (large grid, last pass): ${large.info.render.calls}`;
}

/**
 * The scripted day. A jump is a frame where some bone (or the held item) accelerates far more than in the frames around it:
 * the second difference of its world position against the largest of its neighbors (±3 frames).
 */
async function jumps(ids: string[]) {
  const DT = 1 / 60, lines: string[] = [];
  type Step = { at: number; run: (p: Character3D, t: number) => void };
  const STEPS: Step[] = [
    { at: 2, run: (p, t) => p.act('drink', t, null, 'tumbler') },
    { at: 6, run: (p, t) => p.act('eat', t, null, 'cup') },
    { at: 8, run: (p, t) => p.act('phone', t, null, 'cup') },  // change mid-action
    { at: 11, run: (p, t) => p.act('stretch', t, null, 'cup') }, // phone still running
    { at: 20, run: (p, t) => p.leave([new THREE.Vector2(0, 0.55), new THREE.Vector2(0.8, 1.3), new THREE.Vector2(1.6, 1.3)], new THREE.Vector2(2.1, 1.3), 'drink', 3, 'tumbler', t) },
  ];
  const statusAt = (s: number): Status => (s >= 14 && s < 16.5 ? 'talk' : s >= 16.5 && s < 18 ? 'listen' : 'idle');
  for (const id of ids) {
    const p = await createCharacter3D(id, 11);
    p.sit(seat(0)); p.aimed = true;
    const bones: THREE.Object3D[] = [];
    p.group.traverse(o => { if ((o as THREE.Bone).isBone) bones.push(o); });
    const hist: Float32Array[] = [], meta: string[] = [];
    const t0 = 100, v = new THREE.Vector3();
    let done = 0;
    for (let f = 0; f < 60 * 45; f++) {
      const s = f * DT, t = t0 + s;
      for (const st of STEPS) if (Math.abs(s - st.at) < DT / 2) st.run(p, t);
      p.animate(statusAt(s), t, DT, true, false, statusAt(s) === 'listen' ? new THREE.Vector3(1.5, 0.6, 1.5) : null);
      p.group.updateMatrixWorld(true);
      const items = [...internals(p).items.values()].filter(g => g.visible);
      const a = new Float32Array((bones.length + 1) * 3);
      bones.forEach((b, i) => b.getWorldPosition(v).toArray(a, i * 3));
      if (items[0]) items[0].getWorldPosition(v).toArray(a, bones.length * 3); else a.fill(NaN, bones.length * 3);
      hist.push(a);
      meta.push(`${s.toFixed(2)}s ${p.stage}${p.currentAction ? ' ' + p.currentAction : ''}`);
      if (s > 21 && p.seated && !done) done = f;
      if (done && f > done + 90) break;
    }
    // Acceleration per bone and frame.
    const n = bones.length + 1, F = hist.length, acc = new Float32Array(F * n);
    for (let f = 2; f < F; f++) for (let b = 0; b < n; b++) {
      const [x0, y0, z0] = hist[f - 2].subarray(b * 3), [x1, y1, z1] = hist[f - 1].subarray(b * 3), [x2, y2, z2] = hist[f].subarray(b * 3);
      const d = Math.hypot(x2 - 2 * x1 + x0, y2 - 2 * y1 + y0, z2 - 2 * z1 + z0);
      acc[f * n + b] = Number.isFinite(d) ? d : 0;
    }
    const events: { f: number; b: number; a: number; r: number }[] = [];
    for (let f = 5; f < F - 4; f++) for (let b = 0; b < n; b++) {
      const a = acc[f * n + b];
      if (a < 0.002) continue;
      let around = 0;
      for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) around = Math.max(around, acc[(f + k) * n + b]);
      const r = a / Math.max(around, 1e-4);
      if (r > 3) events.push({ f, b, a, r });
    }
    // One per frame (the worst bone), the biggest first.
    const byFrame = new Map<number, (typeof events)[0]>();
    for (const x of events) if (!byFrame.has(x.f) || byFrame.get(x.f)!.a < x.a) byFrame.set(x.f, x);
    const top = [...byFrame.values()].sort((a, b) => b.a - a.a).slice(0, 6);
    lines.push(`JUMPS ${id}: ${done ? 'sat back' : 'DID NOT SIT BACK'}; ${top.length ? top.map(x => `${(x.a * 1000).toFixed(1)}mm/f² ×${x.r.toFixed(1)} ${x.b < bones.length ? bones[x.b].name : 'item'} @ ${meta[x.f]}`).join(' | ') : 'no jumps'}`);
    p.release();
    console.log(lines[lines.length - 1]);
  }
  out.textContent = lines.join('\n');
}
