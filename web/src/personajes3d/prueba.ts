// Banco de revisión de un personaje 3D: hoja de contacto con las cuatro vistas de la sala (31°) en cada estado,
// el saludo, el gesto propio (a 60 % de su duración), de pie y caminando, una tira a tamaño de sala (240p, como Soft CRT) y la hoja original al lado.
//   /prueba3d.html?id=<id>            animado
//   /prueba3d.html?id=<id>&t=0.12     cuadro fijo (para capturas: boca abierta y saludo arriba)
import * as THREE from 'three';
import { crearPersonaje3D, conArchivo, fijarContorno, type Emocion, type Estado, type Personaje3D } from './index';
import type { Animador } from './animacion';
import type { Descripcion } from './armador';
import type { Lugar } from '../salas';

const q = new URLSearchParams(location.search);
const id = q.get('id') ?? conArchivo()[0];
const fijo = q.has('t') ? Number(q.get('t')) : null;
const FILAS: { estado: Estado; nombre: string; gesto?: 'saludar' | 'propio'; pie?: 'quieto' | 'camina'; emocion?: Emocion }[] = [
  { estado: 'quieto', nombre: 'quieto' }, { estado: 'habla', nombre: 'habla' }, { estado: 'escucha', nombre: 'escucha' },
  { estado: 'ausente', nombre: 'ausente (dormido)' }, { estado: 'quieto', nombre: 'saluda', gesto: 'saludar' },
  { estado: 'quieto', nombre: 'gesto propio', gesto: 'propio' },
  { estado: 'quieto', nombre: 'de pie', pie: 'quieto' }, { estado: 'quieto', nombre: 'caminando', pie: 'camina' },
  { estado: 'quieto', nombre: 'alegre', emocion: 'alegre' }, { estado: 'quieto', nombre: 'sorpresa', emocion: 'sorpresa' },
  { estado: 'habla', nombre: 'enojo (habla)', emocion: 'enojo' }, { estado: 'quieto', nombre: 'triste', emocion: 'triste' },
];
const VISTAS = ['frente', 'su izquierda', 'espalda', 'su derecha'];
const CELDA = 230, ALTO_ASIENTO = 0.45, SEP = 4;
/** La sala con Soft CRT: 240 filas para ~11,2 unidades de alto. La tira se dibuja SUPER veces más grande. */
const PIXEL_SALA = 11.2 / 240, TIRA = 60, SUPER = 4;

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
const piso = new THREE.Mesh(new THREE.PlaneGeometry(SEP * (FILAS.length + 1) + 4, 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3540' }));
piso.position.x = SEP * (FILAS.length - 2) / 2;
escena.add(piso);
const banco = new THREE.BoxGeometry(0.6, ALTO_ASIENTO, 0.55), madera = new THREE.MeshLambertMaterial({ color: '#7a4a3a' });

const lienzo = (c: HTMLCanvasElement, w: number, h: number, antialias: boolean) => {
  const r = new THREE.WebGLRenderer({ canvas: c, antialias });
  r.setPixelRatio(1); r.setSize(w, h, false); r.setScissorTest(true);
  return r;
};
const grande = lienzo(document.querySelector<HTMLCanvasElement>('#c')!, CELDA * 4, CELDA * FILAS.length, false);
// Tira: como en la sala, se dibuja a más resolución con antialias y se toma un punto por píxel final.
const sala = lienzo(document.createElement('canvas'), TIRA * 4 * SUPER, TIRA * SUPER, true);
const tira = document.querySelector<HTMLCanvasElement>('#sala')!.getContext('2d')!;
tira.canvas.width = TIRA * 4; tira.canvas.height = TIRA;
tira.imageSmoothingEnabled = false;

/** Cada fila en su asiento (x = fila · SEP); la tira usa uno aparte (x = −SEP), animado con el píxel de la sala. */
async function crear(x: number, semilla: number, pie: boolean) {
  const p = await crearPersonaje3D(id, semilla);
  if (!pie) { const b = new THREE.Mesh(banco, madera); b.position.set(x, ALTO_ASIENTO / 2, -0.1); escena.add(b); }
  const lugar: Lugar = { pos: new THREE.Vector3(x, ALTO_ASIENTO, 0), mira: new THREE.Vector2(0, 1), frente: 0.32 };
  p.sentar(lugar); escena.add(p.grupo);
  return p;
}
const personajes = await Promise.all(FILAS.map((f, i) => crear(i * SEP, 7 + i * 13, !!f.pie)));
const enSala = await crear(-SEP, 7, false);
const t0 = fijo ?? performance.now() / 1000;
personajes.forEach((p, i) => {
  const g = FILAS[i].gesto;
  const propio = (p as unknown as { d: Descripcion }).d.caracter.gestoPropio?.duracion ?? 1;
  if (g) p.gesto(g, t0 - (g === 'saludar' ? 0.8 : 0.6 * propio));
  const em = FILAS[i].emocion;
  if (em) (p as unknown as { animador: Animador }).animador.expresion(em, -10, 1e5); // de lleno desde el principio
});

/** De pie: el banco pone a mano lo que en la sala hace la rutina al levantarse (`Personaje3D.andar`). */
function deEstar(p: Personaje3D, camina: boolean, t: number) {
  const a = (p as unknown as { animador: Animador }).animador;
  a.pie = 1; a.marcha = camina ? 1 : 0; a.paso = camina ? t * 7 : 0; a.propios = false;
}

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
  // La tira se anima con el píxel de la sala (trazo mínimo de la cara); las vistas grandes, sin mínimo.
  fijarContorno(PIXEL_SALA);
  enSala.animar('quieto', t, dt, true, false, null);
  fijarContorno(0);
  personajes.forEach((p, i) => {
    const f = FILAS[i];
    if (f.pie) { deEstar(p, f.pie === 'camina', t); p.grupo.position.y = ALTO_ASIENTO; }
    p.animar(f.estado, t, dt, true, false, f.estado === 'escucha' ? new THREE.Vector3(i * SEP + 2, 0.6, 1.5) : null);
    if (f.pie) p.grupo.position.y += p.altoDePie - ALTO_ASIENTO; // conserva lo que flota
  });
  // Grande: el trazo mínimo, como al acercar o sin CRT.
  Object.assign(camara, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, zoom: 1 }).updateProjectionMatrix();
  FILAS.forEach((f, fila) => VISTAS.forEach((_, col) => {
    mirar(fila * SEP, col * Math.PI / 2, (f.pie ? personajes[fila].altoDePie : ALTO_ASIENTO) + 0.15);
    const y = (FILAS.length - 1 - fila) * CELDA;
    grande.setViewport(col * CELDA, y, CELDA, CELDA); grande.setScissor(col * CELDA, y, CELDA, CELDA);
    grande.render(escena, camara);
  }));
  // A tamaño de sala con Soft CRT: un píxel de contorno y de trazo de la cara.
  const mitad = TIRA * PIXEL_SALA / 2, C = TIRA * SUPER;
  Object.assign(camara, { left: -mitad, right: mitad, top: mitad, bottom: -mitad }).updateProjectionMatrix();
  fijarContorno(PIXEL_SALA);
  VISTAS.forEach((_, col) => {
    mirar(-SEP, col * Math.PI / 2, ALTO_ASIENTO + 0.25);
    sala.setViewport(col * C, 0, C, C); sala.setScissor(col * C, 0, C, C);
    sala.render(escena, camara);
  });
  tira.drawImage(sala.domElement, 0, 0, TIRA * 4, TIRA);
  requestAnimationFrame(cuadro);
}
cuadro();
Object.assign(window, { __listo: true });
