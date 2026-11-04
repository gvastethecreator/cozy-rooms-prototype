// Banco de revisión de un personaje 3D: hoja de contacto con las cuatro vistas de la sala (31°) en cada estado,
// el saludo, una tira a tamaño de sala (240p, como Soft CRT) y la hoja original al lado.
//   /prueba3d.html?id=<id>            animado
//   /prueba3d.html?id=<id>&t=0.12     cuadro fijo (para capturas: boca abierta y saludo arriba)
import * as THREE from 'three';
import { crearPersonaje3D, conArchivo, fijarContorno, type Estado, type Personaje3D } from './index';
import type { Lugar } from '../salas';

const q = new URLSearchParams(location.search);
const id = q.get('id') ?? conArchivo()[0];
const fijo = q.has('t') ? Number(q.get('t')) : null;
const FILAS: { estado: Estado; nombre: string; saluda?: boolean }[] = [
  { estado: 'quieto', nombre: 'quieto' }, { estado: 'habla', nombre: 'habla' }, { estado: 'escucha', nombre: 'escucha' },
  { estado: 'ausente', nombre: 'ausente (dormido)' }, { estado: 'quieto', nombre: 'saluda', saluda: true },
];
const VISTAS = ['frente', 'su izquierda', 'espalda', 'su derecha'];
const CELDA = 230, ALTO_ASIENTO = 0.45, SEP = 4;

document.title = `3D · ${id}`;
document.querySelector<HTMLImageElement>('#hoja')!.src = `/assets/personajes/${id}/fuente.webp`;
document.querySelector('#titulo')!.textContent = `${id} · ${conArchivo().join(', ')}`;
const rotulos = document.querySelector('#rotulos')!;
for (const f of FILAS) rotulos.insertAdjacentHTML('beforeend', `<span style="height:${CELDA}px">${f.nombre}</span>`);
document.querySelector('#vistas')!.innerHTML = VISTAS.map(v => `<span style="width:${CELDA}px">${v}</span>`).join('');

const escena = new THREE.Scene();
escena.background = new THREE.Color('#2a2230');
escena.add(new THREE.HemisphereLight('#fff4e0', '#4a3a50', 1.4));
const sol = new THREE.DirectionalLight('#fff1d6', 2.2); sol.position.set(3, 6, 4); escena.add(sol);
const piso = new THREE.Mesh(new THREE.PlaneGeometry(SEP * FILAS.length + 4, 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3540' }));
piso.position.x = SEP * (FILAS.length - 1) / 2;
escena.add(piso);
const banco = new THREE.BoxGeometry(0.6, ALTO_ASIENTO, 0.55), madera = new THREE.MeshLambertMaterial({ color: '#7a4a3a' });

const lienzo = (sel: string, w: number, h: number) => {
  const r = new THREE.WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>(sel)!, antialias: false });
  r.setPixelRatio(1); r.setSize(w, h, false); r.setScissorTest(true);
  return r;
};
const grande = lienzo('#c', CELDA * 4, CELDA * FILAS.length);
const sala = lienzo('#sala', 60 * 4, 60); // tamaño real en la sala a 240p; el CSS lo agranda sin suavizar

const personajes = await Promise.all(FILAS.map(async (_, i): Promise<Personaje3D> => {
  const p = await crearPersonaje3D(id, 7 + i * 13);
  if (!p) throw new Error(`«${id}» no tiene archivo 3D (${conArchivo().join(', ')})`);
  const x = i * SEP, b = new THREE.Mesh(banco, madera);
  b.position.set(x, ALTO_ASIENTO / 2, -0.1); escena.add(b);
  const lugar: Lugar = { pos: new THREE.Vector3(x, ALTO_ASIENTO, 0), mira: new THREE.Vector2(0, 1), frente: 0.32 };
  p.sentar(lugar); escena.add(p.grupo);
  return p;
}));
const t0 = fijo ?? performance.now() / 1000;
personajes.forEach((p, i) => { if (FILAS[i].saluda) p.gesto('saludar', t0 - 0.8); });

const e = THREE.MathUtils.degToRad(31);
const camara = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
const mirar = (x: number, az: number, centro: number) => {
  camara.position.set(x + Math.sin(az) * Math.cos(e) * 10, centro + Math.sin(e) * 10, Math.cos(az) * Math.cos(e) * 10);
  camara.lookAt(x, centro, 0);
};
let previo = t0;
function cuadro() {
  const t = fijo ?? performance.now() / 1000, dt = fijo === null ? Math.min(0.1, t - previo) : 1;
  previo = t;
  personajes.forEach((p, i) => p.animar(FILAS[i].estado, t, dt, true, false, FILAS[i].estado === 'escucha' ? new THREE.Vector3(i * SEP + 2, 0.6, 1.5) : null));
  // Grande: el trazo mínimo, como al acercar o sin CRT.
  Object.assign(camara, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, zoom: 1 }).updateProjectionMatrix();
  fijarContorno(0);
  FILAS.forEach((_, fila) => VISTAS.forEach((_, col) => {
    mirar(fila * SEP, col * Math.PI / 2, ALTO_ASIENTO + 0.15);
    const y = (FILAS.length - 1 - fila) * CELDA;
    grande.setViewport(col * CELDA, y, CELDA, CELDA); grande.setScissor(col * CELDA, y, CELDA, CELDA);
    grande.render(escena, camara);
  }));
  // A tamaño de sala con Soft CRT: 240 filas para ~11,2 unidades de alto, un píxel de contorno.
  const mitad = 60 * (11.2 / 240) / 2;
  Object.assign(camara, { left: -mitad, right: mitad, top: mitad, bottom: -mitad }).updateProjectionMatrix();
  fijarContorno(11.2 / 240);
  VISTAS.forEach((_, col) => {
    mirar(0, col * Math.PI / 2, ALTO_ASIENTO + 0.25);
    sala.setViewport(col * 60, 0, 60, 60); sala.setScissor(col * 60, 0, 60, 60);
    sala.render(escena, camara);
  });
  requestAnimationFrame(cuadro);
}
cuadro();
Object.assign(window, { __listo: true });
