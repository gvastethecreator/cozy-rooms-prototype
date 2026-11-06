// Arcade: filas de máquinas con juegos vivos al norte y al oeste; máquina de peluches, cambiador de fichas, metegol,
// carrito de pochoclo (en el rincón sureste) y una máquina de baile al este; vidriera a la calle, puerta, hockey de
// aire y mostrador de premios con contador de tickets al sur (ahí uno le regala un peluche a otro). Al hockey y al
// metegol puede venir un tercero a mirar y alentar. Al centro, una mesa de juego con pantalla que ilumina las caras. Cada pared se
// arma en su marco local (cara interna en z = -5, la sala hacia +z), así lo alto baja con su pared en las cuatro
// rotaciones.
import * as THREE from 'three';
import {
  ALTO, Kit, Luces, azar, charco, circuloDeSillas, exterior, fino, halo, mecer, particulas, reloj, textura, ventana,
  type Interes, type Sala,
} from './comun';
import { GIROS, detallesEnAsientos, letrero, marcoDe } from './piezas';

const NOCHE = '#1c1a30', PANEL = '#3a3670', ROSA = '#ff5aa0', CIAN = '#5ee8f0', AMBAR = '#ffc050', CREMA = '#f4ecd8';
const METAL = '#b8bcc8';

// ---------------------------------------------------------------- pantallas

type Juego = (g: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
const JUEGOS: Juego[] = [
  // Invasores que bajan en fila y una nave que dispara.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    const paso = Math.floor(t * 2), dx = (paso % 8 < 4 ? paso % 4 : 4 - (paso % 4)) - 2;
    for (let f = 0; f < 3; f++) for (let c = 0; c < 6; c++) {
      g.fillStyle = ['#ff5aa0', '#a7f070', '#73eff7'][f];
      g.fillRect(5 + c * 4 + dx, 3 + f * 3, 2, 2);
      if (paso % 2) g.fillRect(4 + c * 4 + dx, 4 + f * 3, 1, 1); else g.fillRect(7 + c * 4 + dx, 4 + f * 3, 1, 1);
    }
    const nx = Math.round(w / 2 + Math.sin(t * 1.3) * 9);
    g.fillStyle = '#ffcd75'; g.fillRect(nx - 1, h - 3, 3, 2); g.fillRect(nx, h - 4, 1, 1);
    g.fillStyle = '#f4f4f4'; g.fillRect(nx, h - 6 - Math.floor((t * 20) % 12), 1, 2);
    g.fillStyle = '#38b764'; for (const x of [6, 15, 24]) g.fillRect(x, h - 7, 3, 1);
  },
  // Pong: dos paletas y la pelota que rebota.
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
  // Carreras: ruta con rayas que corren y autos que esquivar.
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
  // Ladrillos que se rompen de a uno, pelota y paleta.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    const rotos = Math.floor(t * 1.5) % 30;
    for (let f = 0; f < 4; f++) for (let c = 0; c < 8; c++) {
      if (((f * 8 + c) * 7) % 32 < rotos) continue;
      g.fillStyle = ['#b13e53', '#ef7d57', '#ffcd75', '#a7f070'][f]; g.fillRect(1 + c * 4, 2 + f * 2, 3, 1);
    }
    const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
    const bx = 1 + tri(t * 0.7) * (w - 3), by = 11 + tri(t * 1.1) * (h - 14);
    g.fillStyle = '#f4f4f4'; g.fillRect(Math.round(bx), Math.round(by), 1, 1);
    g.fillStyle = '#41a6f6'; g.fillRect(Math.round(THREE.MathUtils.clamp(bx - 3, 0, w - 7)), h - 2, 7, 1);
  },
  // Bloques que caen y se apilan.
  (g, t, w, h) => {
    g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#566c86'; g.fillRect(8, 0, 1, h); g.fillRect(23, 0, 1, h); g.fillRect(8, h - 1, 16, 1);
    const pila = ['#b13e53', '#41a6f6', '#ffcd75', '#a7f070', '#5d275d', '#ef7d57'];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) if ((x * 3 + y * 5) % 7 !== 0 || y > 2) {
      g.fillStyle = pila[(x + y * 2) % pila.length]; g.fillRect(9 + x * 2, h - 3 - y * 2, 2, 2);
    }
    const cae = Math.floor((t * 3) % 8);
    g.fillStyle = '#73eff7'; for (const [px, py] of [[0, 0], [1, 0], [2, 0], [1, 1]]) g.fillRect(13 + px * 2, 1 + cae * 1.5 + py * 2, 2, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(25, 2, 5, 1); g.fillRect(25, 4, 3, 1);
  },
  // Nave que avanza entre estrellas y asteroides.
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
/** Mesa de juego: campo de estrellas con un planeta y dos naves que se cruzan. */
const MESA: Juego = (g, t, w, h) => {
  g.fillStyle = '#1a2058'; g.fillRect(0, 0, w, h);
  // Nebulosa: dos manchas de color que le dan cuerpo a la pantalla con el CRT.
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
  for (const [fase, color] of [[0, '#73eff7'], [Math.PI, '#a7f070']] as const) {
    const x = Math.round(w / 2 + Math.cos(a + fase) * 14), y = Math.round(h * 0.6 + Math.sin(a * 1.4 + fase) * 6);
    g.fillStyle = color; g.fillRect(x - 1, y, 3, 2); g.fillRect(x, y - 1, 1, 1);
  }
  if (Math.floor(t * 2) % 5 === 0) { g.fillStyle = '#ffcd75'; g.fillRect(w / 2 - 1, h * 0.6 - 2, 3, 3); }
};

export function arcade(): Sala {
  const k = new Kit();

  // ---------------------------------------------------------------- piso y paredes

  // Alfombra de arcade: azul medio con confeti de figuras en tonos cercanos y alguna chispa; poco
  // contraste para que con el CRT no se vuelva ruido detrás de los personajes.
  k.piso(textura(128, 128, g => {
    const rr = azar(31);
    g.fillStyle = '#46529a'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 150; i++) {
      const x = rr() * 128, y = rr() * 128, tipo = Math.floor(rr() * 4);
      g.fillStyle = ['#5662b0', '#6054a6', '#4874a6', '#52529c'][Math.floor(rr() * 4)];
      if (tipo === 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 1); g.lineTo(x + 1, y + 4); g.fill(); }
      else if (tipo === 1) { for (let s = 0; s < 5; s++) g.fillRect(x + s, y + (s % 2), 1, 1); }
      else if (tipo === 2) { g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(x, y, 3, 1);
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#a070c0', '#60a0c0', '#c0a060'][i % 3]; g.fillRect(Math.floor(rr() * 128), Math.floor(rr() * 128), 1, 1); }
    // Pisadas gastadas frente a las máquinas y a la puerta.
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(120,130,170,0.12)'; g.fillRect(rr() * 128, 4 + rr() * 14, 3, 2); g.fillRect(4 + rr() * 14, rr() * 128, 2, 3); }
  }), '#20203a', 8);
  const m = k.muros('#5a4a8a', '#2a2850');
  const paredes = { n: marcoDe(m.n, GIROS.n), e: marcoDe(m.e, GIROS.e), s: marcoDe(m.s, GIROS.s), o: marcoDe(m.o, GIROS.o) };
  // Los mismos marcos en el piso: la base de cada máquina (gabinete, panel con joystick y botones), el mostrador y
  // los carritos no bajan con su pared; lo alto (pantallas, marquesinas, vitrinas, estantes) sí.
  const suelo = { n: marcoDe(k.grupo, GIROS.n), e: marcoDe(k.grupo, GIROS.e), s: marcoDe(k.grupo, GIROS.s), o: marcoDe(k.grupo, GIROS.o) };
  // Pintura violeta con textura de rodillo, friso de paneles, franja ochentosa de tres colores y neón arriba.
  const pintura = new THREE.MeshLambertMaterial({ map: textura(16, 16, g => {
    const rr = azar(3);
    g.fillStyle = '#7e6cba'; g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 30; i++) { g.fillStyle = rr() < 0.5 ? '#8472c0' : '#7666b0'; g.fillRect(Math.floor(rr() * 16), Math.floor(rr() * 16), 2, 1); }
  }, [12, 4]) });
  const neon = k.mat('#d0a8ff', 1.3);
  const franjas = [k.mat('#e05a9a', 0.45), k.mat('#f0a040', 0.45), k.mat('#40c0d0', 0.45)];
  for (const lado of Object.values(paredes)) {
    fino(k.caja(lado, 10, ALTO - 0.95, 0.02, pintura, 0, 0.95, -4.99)).receiveShadow = true;
    fino(k.caja(lado, 10, 0.95, 0.03, PANEL, 0, 0, -4.985));
    for (let x = -4.6; x < 4.7; x += 0.92) fino(k.caja(lado, 0.78, 0.6, 0.02, '#46428a', x + 0.46, 0.2, -4.965));
    k.caja(lado, 10, 0.05, 0.06, '#2a2850', 0, 0.93, -4.97);
    franjas.forEach((f, i) => fino(k.caja(lado, 10, 0.07, 0.025, f, 0, 1.5 + i * 0.09, -4.975)));
    fino(k.caja(lado, 10, 0.04, 0.05, neon, 0, 2.9, -4.95));
  }

  // ---------------------------------------------------------------- mesa de juego y sillas

  const asientos = circuloDeSillas(k, '#40406a', '#c05080');
  const vidrioMesa = new THREE.MeshPhongMaterial({ color: '#2a2a48', shininess: 90, specular: '#ffffff' });
  k.caja(k.grupo, 3.3, 0.66, 2.8, '#4a3e7a', 0, 0.04, 0);
  k.caja(k.grupo, 3.36, 0.04, 2.86, NOCHE, 0, 0, 0);
  for (const s of [-1, 1]) {
    fino(k.caja(k.grupo, 3.32, 0.06, 0.02, franjas[0], 0, 0.42, s * 1.41));
    fino(k.caja(k.grupo, 3.32, 0.06, 0.02, franjas[2], 0, 0.32, s * 1.41));
    fino(k.caja(k.grupo, 0.02, 0.06, 2.82, franjas[1], s * 1.66, 0.42, 0));
  }
  k.caja(k.grupo, 3.6, 0.06, 3.1, vidrioMesa, 0, 0.7, 0);
  // Pantalla al centro de la mesa.
  const lienzoMesa = document.createElement('canvas'); lienzoMesa.width = 48; lienzoMesa.height = 36;
  const texMesa = new THREE.CanvasTexture(lienzoMesa);
  texMesa.magFilter = texMesa.minFilter = THREE.NearestFilter; texMesa.colorSpace = THREE.SRGBColorSpace; texMesa.generateMipmaps = false;
  const pantallaMesa = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: texMesa }));
  pantallaMesa.rotation.x = -Math.PI / 2; pantallaMesa.position.set(0, 0.765, 0); k.grupo.add(k.vivo(pantallaMesa));
  fino(k.caja(k.grupo, 1.72, 0.012, 1.32, NOCHE, 0, 0.758, 0));
  // Controles en los cuatro lados, fichas, gaseosas, tickets y una caja de pizza abierta.
  for (const [x, z, ry] of [[0, -1.25, 0], [0, 1.25, Math.PI], [-1.5, 0, Math.PI / 2], [1.5, 0, -Math.PI / 2]] as const) {
    const g = new THREE.Group(); g.position.set(x, 0.76, z); g.rotation.y = ry; k.grupo.add(g);
    fino(k.cil(g, 0.012, 0.012, 0.08, '#2a2a3a', -0.12, 0, 0, 5));
    fino(k.cil(g, 0.03, 0.03, 0.03, '#ef7d57', -0.12, 0.08, 0, 8));
    for (const [bx, c] of [[0.06, '#41a6f6'], [0.14, '#ffcd75'], [0.22, '#a7f070']] as const) fino(k.cil(g, 0.022, 0.022, 0.015, k.mat(c, 0.4), bx, 0, 0.01, 8));
  }
  const ficha = k.pulido('#e8b840', 70, '#fff0c0');
  for (const [x, z] of [[-1.05, -0.95], [1.1, 0.95], [-1.2, 0.8]] as const) {
    fino(k.cil(k.grupo, 0.08, 0.07, 0.09, '#d0d4e0', x, 0.76, z, 10));
    for (let i = 0; i < 4; i++) fino(k.cil(k.grupo, 0.025, 0.025, 0.008, ficha, x + Math.sin(i * 2) * 0.03, 0.82 + i * 0.008, z + Math.cos(i * 2) * 0.03, 8));
  }
  for (const [x, z, c] of [[0.95, -1.0, '#c4473f'], [-0.9, 1.05, '#3b5dc9'], [1.3, 0.55, '#38b764']] as const) {
    fino(k.cil(k.grupo, 0.05, 0.045, 0.16, c, x, 0.76, z, 10));
    fino(k.cil(k.grupo, 0.052, 0.052, 0.02, CREMA, x, 0.92, z, 10));
    fino(k.caja(k.grupo, 0.012, 0.14, 0.012, '#ff8ab0', x + 0.015, 0.92, z)).rotation.z = 0.25;
  }
  const papel = k.mat('#f4c8d8');
  for (let i = 0; i < 6; i++) fino(k.caja(k.grupo, 0.07, 0.006, 0.12, papel, 0.4 + i * 0.06, 0.76 + (i % 2) * 0.006, 1.0 + Math.sin(i) * 0.03, i * 0.4));
  fino(k.caja(k.grupo, 0.5, 0.025, 0.5, '#e8dcc4', -0.85, 0.76, -0.95, 0.3));
  const tapa = fino(k.caja(k.grupo, 0.5, 0.5, 0.02, '#e8dcc4', -0.85, 0.785, -1.2, 0.3)); tapa.rotation.x = -0.2;
  fino(k.cil(k.grupo, 0.21, 0.21, 0.02, '#e0a050', -0.85, 0.785, -0.95, 12));
  for (let i = 0; i < 5; i++) fino(k.caja(k.grupo, 0.04, 0.01, 0.04, '#c4473f', -0.85 + Math.sin(i * 1.3) * 0.12, 0.805, -0.95 + Math.cos(i * 1.3) * 0.12));

  // ---------------------------------------------------------------- máquinas

  type Pantalla = { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; juego: Juego; w: number; h: number; fase: number };
  const pantallas: Pantalla[] = [];
  const crearPantalla = (w: number, h: number, juego: Juego, fase: number) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false;
    pantallas.push({ g: c.getContext('2d')!, tex, juego, w, h, fase });
    return new THREE.MeshBasicMaterial({ map: tex });
  };
  pantallas.push({ g: lienzoMesa.getContext('2d')!, tex: texMesa, juego: MESA, w: 48, h: 36, fase: 0 });

  const COLORES = ['#c0507a', '#3b8ab0', '#d89a40', '#6a5ac0', '#3a9a7a', '#c06040'];
  const frentes: { x: number; color: string; pared: THREE.Group; piso: THREE.Group }[] = [];
  const botonesVivos: THREE.MeshLambertMaterial[] = [];
  const maquinas: Interes[] = [];
  let n = 0;
  for (const [pared, piso] of [[paredes.n, suelo.n], [paredes.o, suelo.o]]) for (const x of [-2.8, 0, 2.8]) {
    const i = n++, color = COLORES[i], W = 0.92;
    const c = new THREE.Group(); c.position.set(x, 0, -4.52); pared.add(c);
    const cb = new THREE.Group(); cb.position.set(x, 0, -4.52); piso.add(cb);
    maquinas.push(k.punto(pared, x, -4.52, 'manos'));
    // Gabinete: base, panel de control inclinado, cuerpo con pantalla y marquesina iluminada.
    k.caja(cb, W, 0.92, 0.76, color, 0, 0, 0);
    k.caja(cb, W - 0.1, 0.5, 0.02, NOCHE, 0, 0.18, 0.38);
    for (const dx of [-0.1, 0.1]) fino(k.caja(cb, 0.06, 0.1, 0.02, k.mat('#ff9040', 0.9), dx, 0.55, 0.39));
    const panel = k.caja(cb, W + 0.04, 0.1, 0.42, NOCHE, 0, 0.88, 0.2); panel.rotation.x = 0.22;
    k.caja(c, W, 1.08, 0.5, color, 0, 0.92, -0.13);
    for (const s of [-1, 1]) {
      fino(k.caja(cb, 0.02, 0.9, 0.6, COLORES[(i + 2) % 6], s * (W / 2 + 0.005), 0.1, -0.05));
      fino(k.caja(c, 0.02, 1.0, 0.6, COLORES[(i + 2) % 6], s * (W / 2 + 0.005), 1.0, -0.05));
    }
    k.caja(c, W - 0.08, 0.72, 0.04, '#121424', 0, 1.1, 0.12);
    const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.5), crearPantalla(32, 24, JUEGOS[i], i * 1.7));
    pantalla.position.set(0, 1.47, 0.145); pantalla.rotation.x = -0.08; c.add(k.vivo(pantalla));
    k.caja(c, W + 0.04, 0.34, 0.6, color, 0, 2.0, -0.12);
    const marquesina = new THREE.MeshBasicMaterial({ map: textura(32, 8, g => {
      g.fillStyle = ['#ff5aa0', '#41a6f6', '#ffcd75', '#a070f0', '#38b764', '#ef7d57'][i]; g.fillRect(0, 0, 32, 8);
      g.fillStyle = '#1a1c2c'; g.fillRect(0, 6, 32, 2);
      g.fillStyle = '#f4f4f4'; for (let l = 0; l < 5; l++) g.fillRect(6 + l * 4, 2, 3, 3);
      g.fillStyle = ['#ffcd75', '#ff5aa0', '#5d275d', '#73eff7', '#ffcd75', '#f4f4f4'][i]; g.fillRect(1, 1, 3, 4); g.fillRect(28, 1, 3, 4);
    }) });
    const frenteMarquesina = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, 0.26), marquesina);
    frenteMarquesina.position.set(0, 2.17, 0.185); c.add(frenteMarquesina);
    // Joystick y botones sobre el panel.
    fino(k.cil(cb, 0.014, 0.014, 0.12, '#2a2a3a', -0.22, 0.95, 0.24, 5));
    fino(k.cil(cb, 0.04, 0.04, 0.04, '#ef7d57', -0.22, 1.07, 0.24, 8));
    const luzBotones = k.mat(['#41a6f6', '#ffcd75', '#a7f070'][i % 3], 0.5);
    botonesVivos.push(luzBotones);
    for (const [bx, bz] of [[0.05, 0.27], [0.15, 0.25], [0.25, 0.23], [0.1, 0.17], [0.2, 0.15]] as const) fino(k.cil(cb, 0.025, 0.025, 0.02, luzBotones, bx, 0.96, bz, 8));
    frentes.push({ x, color: ['#ff8ac0', '#7ad8ff', '#ffd080', '#c0a0ff', '#80f0c0', '#ffa080'][i], pared, piso });
  }

  // ---------------------------------------------------------------- norte y oeste: letreros sobre las máquinas

  const neonRosa = k.mat(ROSA, 1.7), neonCian = k.mat(CIAN, 1.6), neonAmbar = k.mat(AMBAR, 1.6);
  letrero(k, paredes.n, 'ARCADE', -1.4, 2.83, -4.93, 0.07, neonRosa, NOCHE);
  letrero(k, paredes.o, 'PLAY', 1.4, 2.83, -4.93, 0.07, neonCian, NOCHE);
  // Estrella y rayo de neón para cerrar cada pared.
  for (const [pared, x] of [[paredes.n, 1.45], [paredes.o, -1.45]] as const) {
    k.caja(pared, 0.5, 0.5, 0.03, NOCHE, x, 2.33, -4.98);
    for (const [dx, dy, w, h] of [[0, 0.06, 0.05, 0.38], [-0.13, 0.2, 0.31, 0.05], [-0.08, 0.1, 0.05, 0.12], [0.08, 0.1, 0.05, 0.12]] as const)
      fino(k.caja(pared, w, h, 0.03, neonAmbar, x + dx, 2.33 + dy, -4.95));
  }

  // ---------------------------------------------------------------- este: peluches, fichas y pochoclo

  const e = paredes.e, eb = suelo.e;
  // Máquina de peluches: base rosa, vitrina de vidrio con la pila de premios y una garra que busca.
  const XG = -2.6, ZG = -4.45;
  const peluchera = k.punto(e, XG, ZG, 'manos', 0.75); // al frente de la vitrina
  k.bebida = 'vaso';
  k.caja(eb, 1.0, 0.9, 0.9, '#d05a90', XG, 0, ZG);
  fino(k.caja(eb, 0.3, 0.3, 0.02, NOCHE, XG + 0.25, 0.3, ZG + 0.46));
  fino(k.caja(eb, 0.24, 0.06, 0.12, '#2a2a3a', XG - 0.2, 0.9, ZG + 0.4));
  fino(k.cil(eb, 0.03, 0.03, 0.04, '#ef7d57', XG - 0.25, 0.96, ZG + 0.4, 8));
  fino(k.cil(eb, 0.025, 0.025, 0.02, k.mat('#a7f070', 0.8), XG - 0.12, 0.96, ZG + 0.4, 8));
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.43, 0.43]) k.caja(e, 0.05, 1.12, 0.05, METAL, XG + dx, 0.9, ZG + dz);
  const vidrio = new THREE.MeshBasicMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[0.92, 0, 0.44, 0], [0.82, 0.47, 0, Math.PI / 2], [0.82, -0.47, 0, Math.PI / 2]] as const) {
    const v = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), vidrio)); v.position.set(XG + x, 1.45, ZG + z); v.rotation.y = ry; e.add(v);
  }
  k.caja(e, 1.04, 0.32, 0.94, '#d05a90', XG, 2.02, ZG);
  const marquesinaPeluches = k.mat('#ffd0e8', 1.1);
  fino(k.caja(e, 0.9, 0.18, 0.02, marquesinaPeluches, XG, 2.09, ZG + 0.475));
  const PELUCHE = ['#ffcd75', '#73eff7', '#ff8ab0', '#a7f070', '#c0a0ff', '#ef7d57'];
  const rp = azar(17);
  for (let i = 0; i < 16; i++) {
    const x = XG + (rp() - 0.5) * 0.7, z = ZG + (rp() - 0.5) * 0.6, y = 0.9 + (i > 9 ? 0.12 : 0), c = PELUCHE[i % PELUCHE.length];
    fino(k.caja(eb, 0.15, 0.13, 0.13, c, x, y, z, rp() * 3));
    fino(k.caja(eb, 0.04, 0.04, 0.03, c, x - 0.04, y + 0.13, z, 0)); fino(k.caja(eb, 0.04, 0.04, 0.03, c, x + 0.04, y + 0.13, z, 0));
  }
  fino(k.caja(e, 0.26, 0.4, 0.26, '#e8e0f0', XG + 0.3, 0.9, ZG + 0.25));
  const garra = k.vivo(new THREE.Group()); e.add(garra);
  const cable = fino(k.caja(garra, 0.012, 1, 0.012, '#d8dce4', 0, 0, 0));
  k.caja(garra, 0.1, 0.06, 0.1, METAL, 0, -0.06, 0).castShadow = false;
  const dedos = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.rotation.y = (i / 3) * Math.PI * 2; p.position.y = -0.06; garra.add(p);
    const d = new THREE.Group(); d.position.x = 0.04; p.add(d);
    fino(k.caja(d, 0.015, 0.12, 0.015, METAL, 0, -0.12, 0));
    return d;
  });
  // Cambiador de fichas con visor y bandeja, y un rayo de neón arriba.
  const XF = 0.4;
  k.caja(eb, 0.62, 0.95, 0.45, '#3b8ab0', XF, 0, -4.76);
  k.caja(e, 0.62, 0.6, 0.45, '#3b8ab0', XF, 0.95, -4.76);
  k.caja(e, 0.66, 0.08, 0.49, '#2a5a80', XF, 1.55, -4.76);
  const visorFichas = new THREE.MeshBasicMaterial({ map: textura(24, 10, g => {
    g.fillStyle = '#1a1c2c'; g.fillRect(0, 0, 24, 10);
    g.fillStyle = '#ffcd75'; g.beginPath(); g.arc(5, 5, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ef7d57'; g.fillRect(4, 4, 2, 2);
    g.fillStyle = '#a7f070'; for (let i = 0; i < 4; i++) g.fillRect(10 + i * 3, 3, 2, 4);
  }) });
  const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.21), visorFichas); visor.position.set(XF, 1.25, -4.53); e.add(visor);
  fino(k.caja(eb, 0.3, 0.12, 0.04, k.mat('#ffd890', 0.5), XF, 0.8, -4.52));
  k.caja(eb, 0.4, 0.06, 0.16, METAL, XF, 0.32, -4.47);
  for (let i = 0; i < 5; i++) fino(k.cil(eb, 0.025, 0.025, 0.008, ficha, XF - 0.1 + i * 0.05, 0.38, -4.46 + Math.sin(i) * 0.03, 8));
  k.caja(e, 0.6, 0.6, 0.03, NOCHE, XF, 2.05, -4.98);
  for (const [dx, dy, w, h, rz] of [[0.04, 0.42, 0.06, 0.3, -0.35], [-0.03, 0.27, 0.22, 0.05, 0], [-0.05, 0.08, 0.06, 0.3, -0.35]] as const)
    fino(k.caja(e, w, h, 0.03, neonAmbar, XF + dx, 2.05 + dy, -4.95)).rotation.z = rz;
  // Carrito de pochoclo: ruedas, vitrina con la olla y el pochoclo que salta.
  const XC = 4.0, ZC = -4.55;
  for (const dx of [-0.3, 0.3]) { const rueda = k.cil(eb, 0.14, 0.14, 0.04, NOCHE, 0, 0, 0, 12); rueda.rotation.x = Math.PI / 2; rueda.position.set(XC + dx, 0.14, ZC + 0.32); }
  k.caja(eb, 0.86, 0.78, 0.6, '#c4473f', XC, 0.12, ZC);
  for (let i = 0; i < 4; i++) fino(k.caja(eb, 0.08, 0.6, 0.02, CREMA, XC - 0.3 + i * 0.2, 0.2, ZC + 0.31));
  k.caja(eb, 0.86, 0.04, 0.6, '#d8dce4', XC, 0.9, ZC);
  for (const dx of [-0.41, 0.41]) for (const dz of [-0.28, 0.28]) fino(k.caja(e, 0.03, 0.62, 0.03, '#d8dce4', XC + dx, 0.94, ZC + dz));
  const vitrina = new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, x, z, ry] of [[0.8, 0, 0.29, 0], [0.56, 0.42, 0, Math.PI / 2], [0.56, -0.42, 0, Math.PI / 2]] as const) {
    const v = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.6), vitrina)); v.position.set(XC + x, 1.24, ZC + z); v.rotation.y = ry; e.add(v);
  }
  const pochoclo = k.mat('#fff0c0', 0.25);
  for (let i = 0; i < 14; i++) fino(k.caja(eb, 0.07, 0.06, 0.07, i % 4 ? pochoclo : '#ffd870', XC - 0.3 + (i % 7) * 0.1, 0.94 + Math.floor(i / 7) * 0.05, ZC - 0.1 + (i % 3) * 0.08, i));
  k.cil(e, 0.13, 0.11, 0.12, METAL, XC + 0.1, 1.36, ZC, 10);
  fino(k.caja(e, 0.02, 0.18, 0.02, METAL, XC + 0.1, 1.48, ZC));
  k.caja(e, 0.92, 0.06, 0.66, '#c4473f', XC, 1.56, ZC);
  const luzPochoclo = k.mat('#fff0b0', 1.0);
  fino(k.caja(e, 0.6, 0.02, 0.3, luzPochoclo, XC, 1.54, ZC));
  for (let i = 0; i < 5; i++) fino(k.caja(e, 0.18, 0.18, 0.66, i % 2 ? CREMA : '#c4473f', XC - 0.36 + i * 0.18, 1.62, ZC, 0)).rotation.z = Math.PI / 4;

  // Máquina de baile entre los peluches y el cambiador: gabinete con pantalla de flechas que suben, parlantes,
  // tubos de luz al ritmo y la plataforma en el piso (en la sala: se ve aunque la pared baje) con cuatro flechas.
  const XB = -1.0;
  const baile = k.punto(e, XB, -4.53, 'bailar', 0.5);
  k.caja(eb, 0.92, 0.95, 0.46, PANEL, XB, 0, -4.75);
  k.caja(e, 0.92, 1.15, 0.36, '#2a2650', XB, 0.95, -4.8);
  k.caja(e, 0.98, 0.26, 0.5, PANEL, XB, 2.1, -4.76);
  for (const dx of [-0.24, 0.24]) for (const [r, c, z] of [[0.14, NOCHE, -4.51], [0.07, '#5a5680', -4.49]] as const) {
    const parlante = k.cil(eb, r, r, 0.03, c, 0, 0, 0, 12);
    parlante.rotation.x = Math.PI / 2; parlante.position.set(XB + dx, 0.55, z); parlante.castShadow = false;
  }
  let bailando = false;
  const FLECHAS = ['00100', '01110', '11111', '00100', '00100'];
  const flecha = (g: CanvasRenderingContext2D, x: number, y: number, giro: number, color: string) => {
    g.fillStyle = color;
    FLECHAS.forEach((fila, f) => [...fila].forEach((c, col) => {
      if (c !== '1') return;
      const [dx, dy] = [[col, f], [4 - f, col], [4 - col, 4 - f], [f, 4 - col]][giro];
      g.fillRect(x + dx, y + dy, 1, 1);
    }));
  };
  const COLOR_FLECHA = [ROSA, CIAN, AMBAR, '#a7f070'], GIRO_FLECHA = [3, 2, 0, 1]; // izquierda, abajo, arriba, derecha
  const pantallaBaile = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.66), crearPantalla(26, 28, (g, t, w, h) => {
    g.fillStyle = '#16102c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2050'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    const ritmo = bailando ? 1.4 : 0.5;
    for (let c = 0; c < 4; c++) {
      flecha(g, 1 + c * 6, 2, GIRO_FLECHA[c], '#6a6090');
      for (let k2 = 0; k2 < 3; k2++) {
        const v = (t * ritmo + k2 / 3 + c * 0.37) % 1, y = Math.round(h - 4 - v * (h - 4));
        if ((c * 3 + k2) % 2 === 0 || bailando) flecha(g, 1 + c * 6, y, GIRO_FLECHA[c], COLOR_FLECHA[c]);
      }
    }
    if (bailando && Math.sin(t * 5.6) > 0.7) { g.fillStyle = '#ffcd75'; g.fillRect(4, h - 3, w - 8, 2); } // ¡PERFECT!
  }, 2.1));
  pantallaBaile.position.set(XB, 1.55, -4.615); e.add(k.vivo(pantallaBaile));
  const tubosBaile = [ROSA, CIAN].map(c => k.mat(c, 1.0));
  for (const [i, dx] of [[0, -0.5], [1, 0.5]] as const) fino(k.caja(e, 0.05, 1.9, 0.05, tubosBaile[i], XB + dx, 0.2, -4.56));
  letrero(k, e, 'DANCE', XB, 2.78, -4.93, 0.05, neonRosa, NOCHE);
  // Plataforma: base de metal y tres por tres paneles; las cuatro flechas se encienden con cada paso.
  const PX = 4.05, PZ = XB;
  k.caja(k.grupo, 0.9, 0.02, 0.9, METAL, PX, 0.004, PZ);
  const flechasPiso = COLOR_FLECHA.map((c, i) => {
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: 0.25, map: textura(10, 10, g => {
      g.fillStyle = '#3a3670'; g.fillRect(0, 0, 10, 10); flecha(g, 2, 2, GIRO_FLECHA[i], '#ffffff');
    }) });
    // Hacia la máquina (+x del mundo) es "arriba" en la plataforma.
    const [dx, dz] = [[0, -0.28], [-0.28, 0], [0.28, 0], [0, 0.28]][i];
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), mat);
    p.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); p.position.set(PX + dx, 0.026, PZ + dz); p.receiveShadow = true;
    k.grupo.add(p);
    return mat;
  });
  for (const [dx, dz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28], [0, 0]]) fino(k.caja(k.grupo, 0.26, 0.012, 0.26, '#2a2650', PX + dx, 0.024, PZ + dz));

  // ---------------------------------------------------------------- sur: vidriera, puerta, reloj y premios

  const s = paredes.s, sb = suelo.s;
  ventana(k, s, { x: -2.6, z: -4.99, giro: 0, base: 0.9, ancho: 2.4, alto: 1.6, marco: '#2a2850', paisaje: 'ciudad', haz: 1.2, hojas: [4, 2] });
  // Puerta vidriada con barra antipánico; afuera se ve la hora.
  const XP = -0.4;
  k.caja(s, 1.2, 2.35, 0.08, '#2a2850', XP, 0, -4.97);
  for (const x of [-0.5, 0.5]) k.caja(s, 0.08, 2.25, 0.06, METAL, XP + x, 0, -4.92);
  k.caja(s, 1.08, 0.1, 0.06, METAL, XP, 2.2, -4.92);
  k.caja(s, 1.08, 0.2, 0.06, METAL, XP, 0, -4.92);
  const afuera = new THREE.MeshBasicMaterial();
  fino(k.caja(s, 0.94, 2.0, 0.02, afuera, XP, 0.2, -4.94));
  fino(k.caja(s, 0.9, 0.06, 0.08, '#d8dce4', XP, 1.0, -4.86));
  k.caja(s, 1.1, 0.02, 0.6, '#2a2850', XP, 0, -4.6);
  reloj(k, s, XP, 2.62, -4.99, 0, 0.18, '#f4f4f4', '#2a2850');
  // Mostrador de premios: vitrina con juguetes, estantes de peluches, contador de tickets y letrero.
  const XM = 2.7;
  k.caja(sb, 2.0, 0.85, 0.5, '#3a3670', XM, 0, -4.4);
  k.caja(sb, 2.04, 0.04, 0.54, '#d8dce4', XM, 0.85, -4.4);
  fino(k.caja(sb, 1.9, 0.5, 0.02, k.mat('#fff4e0', 0.5), XM, 0.25, -4.14));
  for (let i = 0; i < 8; i++) fino(k.caja(sb, 0.12, 0.12, 0.1, PELUCHE[i % 6], XM - 0.8 + i * 0.23, 0.38, -4.25, i * 0.4));
  for (let f = 0; f < 3; f++) {
    const y = 1.2 + f * 0.42;
    k.caja(s, 2.0, 0.04, 0.3, '#d8dce4', XM, y, -4.85);
    for (let i = 0; i < 9; i++) {
      const c = PELUCHE[(i + f * 2) % 6], x = XM - 0.86 + i * 0.215;
      fino(k.caja(s, 0.15, 0.17, 0.14, c, x, y + 0.04, -4.84, (i % 3 - 1) * 0.25));
      fino(k.caja(s, 0.045, 0.045, 0.03, c, x - 0.045, y + 0.21, -4.84)); fino(k.caja(s, 0.045, 0.045, 0.03, c, x + 0.045, y + 0.21, -4.84));
      fino(k.caja(s, 0.06, 0.02, 0.01, NOCHE, x, y + 0.13, -4.765));
    }
  }
  letrero(k, s, 'PRIZES', XM, 2.95, -4.93, 0.055, neonCian, NOCHE);
  // Contador de tickets: números rojos que suben y una tira que sale.
  const lienzoTickets = document.createElement('canvas'); lienzoTickets.width = 24; lienzoTickets.height = 8;
  const texTickets = new THREE.CanvasTexture(lienzoTickets);
  texTickets.magFilter = texTickets.minFilter = THREE.NearestFilter; texTickets.colorSpace = THREE.SRGBColorSpace; texTickets.generateMipmaps = false;
  const DIGITOS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const pintarTickets = (valor: number) => {
    const g = lienzoTickets.getContext('2d')!;
    g.fillStyle = '#1a0a10'; g.fillRect(0, 0, 24, 8);
    String(valor).padStart(5, '0').split('').forEach((d, i) => {
      [...DIGITOS[Number(d)]].forEach((b, j) => { g.fillStyle = b === '1' ? '#ff4a4a' : '#3a1418'; g.fillRect(2 + i * 4 + (j % 3), 1 + Math.floor(j / 3), 1, 1); });
    });
    texTickets.needsUpdate = true;
  };
  k.caja(sb, 0.42, 0.34, 0.32, '#c4473f', XM + 0.6, 0.89, -4.42);
  const visorTickets = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshBasicMaterial({ map: texTickets }));
  visorTickets.position.set(XM + 0.6, 1.12, -4.255); sb.add(visorTickets);
  const tira = k.vivo(fino(k.caja(sb, 0.08, 0.004, 0.2, papel, XM + 0.6, 0.95, -4.16)));
  for (let i = 0; i < 4; i++) fino(k.caja(sb, 0.09, 0.006, 0.16, papel, XM - 0.3 + i * 0.03, 0.89 + i * 0.006, -4.3, i * 0.3));

  // Hockey de aire bajo la vidriera, para dos: superficie con agujeritos, arcos en las puntas, baranda de neón,
  // disco y dos mazos. Está en la sala (no en la pared): se ve en las cuatro vistas, con o sin la pared baja.
  const HX = 2.45, HZ = 4.3, HL = 1.3, HW = 0.66, HY = 0.72;
  const hockey = k.pareja(k.grupo, 'hockey', [HX - HL / 2 - 0.42, HZ], [HX + HL / 2 + 0.42, HZ], [HX, HZ]);
  hockey[0].publico = true;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.caja(k.grupo, 0.07, HY - 0.2, 0.07, NOCHE, HX + sx * (HL / 2 - 0.1), 0, HZ + sz * (HW / 2 - 0.08));
  k.caja(k.grupo, HL, 0.22, HW, PANEL, HX, HY - 0.22, HZ);
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, HL - 0.1, 0.05, 0.01, k.mat(ROSA, 0.6), HX, HY - 0.14, HZ + sz * (HW / 2 + 0.005)));
  fino(k.caja(k.grupo, HL - 0.06, 0.02, HW - 0.06, new THREE.MeshLambertMaterial({ map: textura(52, 26, g => {
    g.fillStyle = '#e8f0f8'; g.fillRect(0, 0, 52, 26);
    g.fillStyle = '#b8c8dc'; for (let y = 2; y < 26; y += 3) for (let x = (y % 2) + 2; x < 52; x += 3) g.fillRect(x, y, 1, 1);
    g.fillStyle = '#e04050'; g.fillRect(25, 0, 2, 26);
    g.strokeStyle = '#4060d0'; g.lineWidth = 1;
    g.beginPath(); g.arc(26, 13, 5, 0, Math.PI * 2); g.stroke();
    for (const x of [0, 52]) { g.beginPath(); g.arc(x, 13, 7, 0, Math.PI * 2); g.stroke(); }
  }) }), HX, HY, HZ));
  const baranda = k.mat(CIAN, 0.5);
  for (const sz of [-1, 1]) k.caja(k.grupo, HL, 0.05, 0.04, baranda, HX, HY, HZ + sz * (HW / 2 - 0.02));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.caja(k.grupo, 0.04, 0.05, HW / 2 - 0.12, baranda, HX + sx * (HL / 2 - 0.02), HY, HZ + sz * (HW / 4 + 0.06));
  for (const sx of [-1, 1]) fino(k.caja(k.grupo, 0.02, 0.03, 0.2, NOCHE, HX + sx * (HL / 2 - 0.01), HY + 0.005, HZ));
  const disco = k.vivo(fino(k.cil(k.grupo, 0.045, 0.045, 0.016, k.mat('#ff4060', 0.4), HX, HY + 0.02, HZ, 12)));
  const mazos = [ROSA, CIAN].map(c => {
    const g = k.vivo(new THREE.Group()); k.grupo.add(g);
    const mat = k.mat(c, 0.35);
    fino(k.cil(g, 0.055, 0.06, 0.025, mat, 0, 0, 0, 12)); fino(k.cil(g, 0.022, 0.022, 0.06, mat, 0, 0.025, 0, 8));
    k.fundir(g);
    return g;
  });
  // Aire que sale de la mesa encendida.
  const aire = particulas(k, k.grupo, 10, {
    color: '#e8f8ff', tam: 0.015, vida: 0.8, brillo: true,
    pos: (q, u, _t, out) => out.set(HX + (q[0] - 0.5) * (HL - 0.1), HY + 0.03 + u * 0.12, HZ + (q[1] - 0.5) * (HW - 0.1)),
  });

  // Dos que se juntan a charlar en el rincón noreste, entre las máquinas y los peluches.
  k.pareja(k.grupo, 'charlar', [3.75, -3.85], [4.5, -3.85]);
  // En el mostrador de premios, uno canjea los tickets por un peluche y se lo regala al otro, que lo abraza.
  const [premio] = k.pareja(k.grupo, 'prestar', [-2.75, 3.7], [-2.0, 3.7]);
  premio.lleva = 'peluche';

  // Metegol contra la pared este, para dos (uno a cada lado): mueble de madera, cancha con líneas, arcos, cuatro barras
  // con sus jugadores (rojos de un lado, azules del otro) y la pelota. Jugando, las barras giran y se corren y la
  // pelota va de un arco al otro. Está en la sala (no en la pared): se ve en las cuatro vistas.
  const FX = 3.6, FZ = 2.35, FA = 0.7, FL = 1.2, FY = 0.8;
  const metegol = k.pareja(k.grupo, 'metegol', [FX - FA / 2 - 0.45, FZ], [FX + FA / 2 + 0.45, FZ], [FX, FZ]);
  metegol[0].publico = true;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.caja(k.grupo, 0.07, FY - 0.25, 0.07, '#5a3a26', FX + sx * (FA / 2 - 0.06), 0, FZ + sz * (FL / 2 - 0.08));
  k.caja(k.grupo, FA, 0.06, FL, '#5a3a26', FX, FY - 0.3, FZ);
  for (const sx of [-1, 1]) k.caja(k.grupo, 0.05, 0.3, FL, '#8a5a3a', FX + sx * (FA / 2 - 0.025), FY - 0.25, FZ);
  for (const sz of [-1, 1]) k.caja(k.grupo, FA - 0.1, 0.3, 0.05, '#8a5a3a', FX, FY - 0.25, FZ + sz * (FL / 2 - 0.025));
  fino(k.caja(k.grupo, FA - 0.1, 0.012, FL - 0.1, new THREE.MeshLambertMaterial({ map: textura(12, 22, g => {
    g.fillStyle = '#3f9a4a'; g.fillRect(0, 0, 12, 22);
    g.fillStyle = '#4caa56'; for (let y = 0; y < 22; y += 4) g.fillRect(0, y, 12, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 10, 12, 1); g.fillRect(4, 0, 4, 1); g.fillRect(4, 21, 4, 1);
    g.strokeStyle = '#f4f4f4'; g.lineWidth = 1; g.beginPath(); g.arc(6, 10.5, 2.5, 0, Math.PI * 2); g.stroke();
  }) }), FX, FY - 0.24, FZ));
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, 0.22, 0.08, 0.03, NOCHE, FX, FY - 0.23, FZ + sz * (FL / 2 - 0.06)));
  // Barras de oeste a este: cada jugador maneja dos (las manijas, de su lado).
  const barras = [-0.42, -0.14, 0.14, 0.42].map((dz, i) => {
    const g = k.vivo(new THREE.Group()); g.position.set(FX, FY - 0.05, FZ + dz); k.grupo.add(g);
    const rojo = i % 2 === 0, lado = rojo ? -1 : 1;
    const barra = fino(k.cil(g, 0.012, 0.012, FA + 0.16, METAL, 0, 0, 0, 6)); barra.rotation.z = Math.PI / 2; barra.position.y = 0;
    const manija = fino(k.cil(g, 0.03, 0.03, 0.08, NOCHE, 0, 0, 0, 8)); manija.rotation.z = Math.PI / 2; manija.position.set(lado * (FA / 2 + 0.1), 0, 0);
    const n = i === 0 || i === 3 ? 1 : 2;
    for (let j = 0; j < n; j++) {
      const x = n === 1 ? 0 : (j - 0.5) * 0.26;
      fino(k.caja(g, 0.045, 0.13, 0.04, rojo ? '#d04050' : '#3b6ad0', x, -0.13, 0));
      fino(k.caja(g, 0.04, 0.04, 0.04, '#f0c8a0', x, 0.0, 0));
    }
    k.fundir(g);
    return g;
  });
  const pelotaMetegol = k.vivo(fino(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), k.mat('#f4f4f4')))); k.grupo.add(pelotaMetegol);

  // Planta de plástico en la esquina noroeste del oeste (entre máquinas y pared norte).
  const o = paredes.o;
  k.cil(o, 0.22, 0.18, 0.4, '#2a2850', 4.2, 0, -4.4, 10);
  const hojas = [0, 1, 2, 3, 4, 5].map(i => {
    const a = i * 1.05, alto = 0.6 + (i % 3) * 0.2;
    const p = new THREE.Group(); p.position.set(4.2, 0.4, -4.4); p.rotation.set(Math.cos(a) * 0.4, a, Math.sin(a) * 0.4); o.add(p);
    k.caja(p, 0.03, alto, 0.03, '#2f6a4a', 0, 0, 0);
    k.caja(p, 0.2, 0.26, 0.04, i % 2 ? '#38b764' : '#2f8a54', 0, alto - 0.12, 0.02);
    return p;
  });
  mecer(k, hojas, 0.03, 0.45);

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#eee8ff', '#7a6a9a', 2.0], noche: ['#b8a8f0', '#5a4a88', 1.6], sol: { dir: [2, 8, 10], i: 1.3, luna: 0.35 } });
  // Tres luces reales: cada fila de máquinas y la mesa. El resto son charcos y halos.
  const filaN = luz.practica('#7ad8ff', 3.2, 0, 1.6, -3.4, { alcance: 6, deDia: 1, parpadeo: 'tubo' });
  const filaO = luz.practica('#ff8ac0', 3.2, -3.4, 1.6, 0, { alcance: 6, deDia: 1, parpadeo: 'tubo' });
  const mesa = luz.practica('#a0c8ff', 2.4, 0, 1.4, 0, { alcance: 4.5, deDia: 1 });
  const neones = luz.practica('#d0a8ff', 1, 0, 2.8, 0, { deDia: 0.55, parpadeo: 'neon', emisivos: [neon, neonRosa, neonCian, neonAmbar], falsa: true });
  const peluches = luz.practica('#ffd0e8', 1, 0, 2, 0, { deDia: 1, emisivos: [marquesinaPeluches, luzPochoclo], falsa: true });
  frentes.forEach((f, i) => {
    const fila = i < 3 ? filaN : filaO;
    charco(k, f.piso, f.x, 0.012, -3.4, 1.4, 1.5, f.color, 0.3, () => fila.f);
    halo(k, f.pared, f.x, 1.47, -4.2, 0.5, f.color, 0.18, () => fila.f);
  });
  charco(k, k.grupo, 0, 0.775, 0, 3.0, 2.6, '#7ab8ff', 0.18, () => mesa.f);
  halo(k, k.grupo, 0, 0.9, 0, 0.9, '#7ab8ff', 0.16, () => mesa.f);
  // Luz de la mesa en las caras: un halo frío entre cada silla y la pantalla. Solo tiñe a quien la mira
  // de frente a la cámara; a quien está de espaldas lo tapa su propio cuerpo.
  for (const { pos } of asientos) halo(k, k.grupo, pos.x * 0.86, 1.08, pos.z * 0.86, 0.32, '#8ad0ff', 0.16, () => mesa.f);
  charco(k, eb, XG, 0.012, -3.7, 1.4, 1.2, '#ff9ad0', 0.26, () => peluches.f);
  halo(k, e, XG, 1.5, -4.3, 0.55, '#ffc0e0', 0.2, () => peluches.f);
  charco(k, eb, XC, 0.012, -3.9, 1.1, 1.0, '#fff0b0', 0.22, () => peluches.f);
  halo(k, e, XC, 1.3, -4.4, 0.4, '#fff0b0', 0.25, () => peluches.f);
  halo(k, paredes.n, -1.4, 2.6, -4.85, 0.7, ROSA, 0.22, () => neones.f);
  halo(k, paredes.o, 1.4, 2.6, -4.85, 0.6, CIAN, 0.22, () => neones.f);
  halo(k, s, XM, 2.75, -4.85, 0.55, CIAN, 0.2, () => neones.f);
  charco(k, sb, XM, 0.012, -3.7, 2.2, 1.0, '#fff4e0', 0.18, () => peluches.f);

  // ---------------------------------------------------------------- partículas

  // Motas de neón que flotan, pochoclo que salta en la vitrina y chispas en la garra.
  particulas(k, k.grupo, 12, {
    color: '#d0a8ff', tam: 0.03, vida: 12, brillo: true,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 8 + Math.sin(t * 0.3 + q[2] * 6) * 0.3, 1.0 + ((q[1] + u * 0.5) % 1) * 1.7, (q[2] - 0.5) * 8),
  });
  particulas(k, e, 8, {
    color: '#fff4d0', tam: 0.045, vida: 0.9,
    pos: (q, u, _t, out) => out.set(XC - 0.3 + q[0] * 0.6, 1.0 + Math.sin(u * Math.PI) * (0.25 + q[1] * 0.2), ZC - 0.15 + q[2] * 0.3),
  });
  particulas(k, e, 6, {
    color: '#fff0f8', tam: 0.025, vida: 3, brillo: true,
    pos: (q, u, t, out) => out.set(XG + (q[0] - 0.5) * 0.8, 1.0 + ((q[1] + u) % 1) * 0.95, ZG + (q[2] - 0.5) * 0.7 + Math.sin(t + q[0] * 6) * 0.02),
  });

  // ---------------------------------------------------------------- vida

  const frac = (x: number) => x - Math.floor(x);
  let ultimo = -1, tickets = 1200 + Math.floor(Math.random() * 300);
  pintarTickets(tickets);
  k.cada(({ t, mov, fin, hora }) => {
    const vivo = mov && !fin;
    const col = exterior(hora);
    afuera.color.copy(col.horizonte).lerp(col.cielo, 0.4);
    // Pantallas a 10 cuadros por segundo; quietas sin movimiento; apagadas al cerrar la sala.
    const paso = vivo ? Math.floor(t * 10) : 0;
    if (paso !== ultimo) {
      ultimo = paso;
      for (const p of pantallas) {
        p.juego(p.g, vivo ? t + p.fase : p.fase + 3, p.w, p.h);
        if (fin) { p.g.fillStyle = 'rgba(10,10,20,0.75)'; p.g.fillRect(0, 0, p.w, p.h); }
        p.tex.needsUpdate = true;
      }
      // El contador suma de a ráfagas, como cuando alguien gana tickets.
      if (vivo && frac(t / 9) < 0.25) pintarTickets(++tickets);
    }
    tira.scale.z = vivo ? 0.4 + frac(t / 9) * 2.4 : 1;
    tira.position.z = -4.26 + 0.1 * tira.scale.z;
    // Con alguien jugando, los botones titilan rápido.
    botonesVivos.forEach((b, i) => { b.emissiveIntensity = fin ? 0.1 : vivo && Math.sin(t * (maquinas[i].uso ? 14 : 2.3) + i * 1.9) > 0.6 ? 1.2 : 0.45; });
    // Máquina de baile: con alguien arriba, la pantalla acelera, los tubos laten y cada flecha del piso se enciende
    // con su paso (el mismo ritmo de `bailar`: un paso cada medio ciclo de 5,6 rad/s).
    bailando = vivo && baile.uso > 0;
    const golpe = bailando ? Math.abs(Math.sin(t * 5.6)) : 0, cual = Math.floor(t * 5.6 / Math.PI) % 4;
    tubosBaile.forEach((m, i) => { m.emissiveIntensity = fin ? 0.15 : bailando ? 0.6 + 1.2 * (i === cual % 2 ? golpe : 0.3) : 0.8; });
    flechasPiso.forEach((m, i) => { m.emissiveIntensity = fin ? 0.1 : bailando ? (i === cual ? 1.6 * golpe + 0.3 : 0.3) : vivo ? 0.25 + 0.25 * Math.max(0, Math.sin(t * 1.2 - i * 1.5)) : 0.25; });
    // Hockey: con los dos jugando, el disco va y viene rebotando en las barandas y cada mazo lo sigue en su mitad.
    const juega = vivo && hockey[0].uso + hockey[1].uso > 0;
    aire.visible = juega;
    const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1) * 2 - 1;
    const dx = juega ? tri(t * 0.55) * (HL / 2 - 0.1) : 0, dz = juega ? tri(t * 0.83 + 0.3) * (HW / 2 - 0.09) : 0;
    disco.position.set(HX + dx, HY + 0.028, HZ + dz);
    mazos.forEach((m, i) => {
      const lado = i ? 1 : -1, cerca = juega && Math.sign(dx) === lado ? Math.min(1, Math.abs(dx) / (HL / 2)) : 0;
      m.position.set(HX + lado * (HL / 2 - 0.12 - 0.18 * cerca), HY + 0.02, HZ + (juega ? dz * (0.4 + 0.5 * cerca) : 0));
    });
    // Metegol: con los dos jugando, la pelota va y viene entre los arcos y cada barra gira y se corre tras ella.
    const patean = vivo && metegol[0].uso + metegol[1].uso > 0;
    const bz = patean ? tri(t * 0.62 + 0.2) * (FL / 2 - 0.12) : 0, bx = patean ? tri(t * 1.07) * (FA / 2 - 0.1) : 0;
    pelotaMetegol.position.set(FX + bx, FY - 0.21, FZ + bz);
    barras.forEach((g, i) => {
      g.rotation.x = patean ? Math.sin(t * 7 + i * 1.3) * 0.5 + (Math.abs(bz - (g.position.z - FZ)) < 0.1 ? Math.sin(t * 20) * 0.8 : 0) : 0;
      g.position.x = FX + (patean ? THREE.MathUtils.clamp(bx * 0.8, -0.08, 0.08) : 0);
    });
    // Garra: recorre la vitrina, baja, cierra los dedos y sube.
    const c = vivo ? frac(t / (peluchera.uso ? 4 : 8)) : 0; // con alguien jugando, la garra va más rápido
    const baja = c < 0.6 ? 0 : c < 0.72 ? (c - 0.6) / 0.12 : c < 0.82 ? 1 : 1 - (c - 0.82) / 0.18;
    const gx = vivo ? Math.sin(t * 0.45) * 0.28 : 0, gz = vivo ? Math.cos(t * 0.31) * 0.22 : 0;
    const quieto = c >= 0.6 ? Math.sin(Math.floor(t / 8) * 3.1) * 0.25 : 0;
    garra.position.set(XG + (c >= 0.6 ? quieto : gx), 1.92 - baja * 0.7, ZG + (c >= 0.6 ? 0 : gz));
    cable.scale.y = 0.1 + baja * 0.7; cable.position.y = cable.scale.y / 2 - 0.02;
    const cierra = c > 0.72 && c < 0.95 ? 0.5 : 0;
    dedos.forEach(d => { d.rotation.z = cierra; });
  });

  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  detallesEnAsientos(k, 'arcade', asientos.map(l => ({ l, respaldo: [0.4, 0.26], mesa: [1.4, 0.76] })));
  return k.sala('arcade', '#141428', asientos);
}
