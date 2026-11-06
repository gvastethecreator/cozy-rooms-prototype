// Oficina: un estudio en un loft. Mesa de reuniones al centro; pared de ladrillo con pizarra, tele de videollamada,
// impresora y reloj al norte; ventanal de acero con persianas, jardinera y alfombra de golf al oeste; cocina con
// espresso, bebedero y lockers al este; escritorio, corcho, puerta y perchero al sur, con una mesa de ping pong
// delante del corcho (la mesa de reuniones es más corta de ese lado para dejarle lugar). Frente a la pizarra uno le
// explica algo a otro; en la cocina uno le prepara un café a otro. Cada pared se arma en su marco local (cara
// interna en z = -5, la sala hacia +z), así todo lo alto baja con su pared en las cuatro vistas.
import * as THREE from 'three';
import {
  ALTO, Kit, Luces, azar, charco, fino, halo, lugar, mecer, particulas, reloj, textura, vapor, ventana,
  type Lugar, type Sala,
} from './comun';
import { GIROS, detallesEnAsientos, dorso, marcoDe, pantalla } from './piezas';
import { PINGPONG } from '../personajes3d/acciones';

const BLANCO = '#eef1f3', PAPEL = '#fbfaf5', GRIS = '#a7b4c4', GRIS_OSC = '#7a8ba2', PIZARRA = '#55667d', TINTA = '#3a4a5e';
const NEGRO = '#24303f', NEGRO2 = '#141b26', AZUL = '#2f5180', AZUL_OSC = '#1f3550', CIELO = '#6fd0ff', NARANJA = '#d4682f';
const VERDE = '#4c8a54', VERDE_OSC = '#2f5e3e', VERDE_CLARO = '#86c46c', MADERA = '#a07a52', MADERA_CLARA = '#c9a478';
const ROJO = '#e05a5a', CREMA = '#ffd8a8', ALU = '#c3cad2', PETROLEO = '#4f7a78', MACETA = '#9aa3ad';
const MESA = 0.86;

export function oficina(): Sala {
  const k = new Kit();

  // ---------------------------------------------------------------- piso, paredes y alfombra

  // Cemento alisado en losas grandes, con tonos, poros y juntas.
  k.piso(textura(128, 128, g => {
    const r = azar(71);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      g.fillStyle = ['#8d97a3', '#8a94a0', '#939da9', '#87919d'][Math.floor(r() * 4)]; g.fillRect(x * 16, y * 16, 16, 16);
    }
    for (let i = 0; i < 520; i++) { g.fillStyle = r() < 0.5 ? '#86909c' : '#99a3ae'; g.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1); }
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(60,70,84,0.18)'; g.fillRect(Math.floor(r() * 120), Math.floor(r() * 124), 6 + Math.floor(r() * 6), 1); }
    g.fillStyle = '#7d8793'; for (let i = 0; i < 128; i += 16) { g.fillRect(i, 0, 1, 128); g.fillRect(0, i, 128, 1); }
  }), '#3a4552', 28);
  const m = k.muros('#d6dade', '#4a5a6e');
  const n = marcoDe(m.n, GIROS.n), e = marcoDe(m.e, GIROS.e), s = marcoDe(m.s, GIROS.s), o = marcoDe(m.o, GIROS.o);
  // Los mismos marcos en el piso: lo bajo (la cocina, el escritorio, los muebles de la tele y la impresora, la jardinera)
  // no baja con su pared; lo alto (alacenas, lockers, pizarra, corcho) sí. Así el frente de la vista no queda vacío.
  const nb = marcoDe(k.grupo, GIROS.n), eb = marcoDe(k.grupo, GIROS.e), sb = marcoDe(k.grupo, GIROS.s), ob = marcoDe(k.grupo, GIROS.o);

  // Norte: ladrillo a la vista. Las otras tres: pintura cálida sobre un friso petróleo con moldura.
  const ladrillo = new THREE.MeshLambertMaterial({ map: textura(32, 32, g => {
    const r = azar(5);
    g.fillStyle = '#cfc6ba'; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 32; x += 8) {
      g.fillStyle = ['#a4553f', '#9a4d39', '#b0624a', '#8e4634', '#a85a42', '#b56a50'][Math.floor(r() * 6)]; g.fillRect(x + 1, y + 1, 7, 3);
      if (r() < 0.3) { g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + 1 + Math.floor(r() * 5), y + 1, 2, 1); }
      if (r() < 0.2) { g.fillStyle = 'rgba(40,20,16,0.25)'; g.fillRect(x + 2 + Math.floor(r() * 4), y + 3, 3, 1); }
    }
  }, [8, 4]) });
  fino(k.caja(n, 10, ALTO, 0.02, ladrillo, 0, 0, -4.99)).receiveShadow = true;
  for (const lado of [e, s, o]) {
    fino(k.caja(lado, 10, ALTO - 0.95, 0.02, '#e4e1d9', 0, 0.95, -4.99)).receiveShadow = true;
    fino(k.caja(lado, 10, 0.95, 0.02, PETROLEO, 0, 0, -4.99)).receiveShadow = true;
    fino(k.caja(lado, 10, 0.05, 0.04, BLANCO, 0, 0.93, -4.97));
  }

  // Alfombra de placas modulares bajo la mesa y las sillas, con el pelo en direcciones cruzadas. Termina antes del ping
  // pong (z = 3,05): la mesa no queda mitad sobre la alfombra y mitad sobre el cemento.
  const alfombra = new THREE.MeshLambertMaterial({ map: textura(96, 96, g => {
    const r = azar(13);
    for (let ty = 0; ty < 12; ty++) for (let tx = 0; tx < 12; tx++) {
      const x = tx * 8, y = ty * 8, cruzada = (tx + ty) % 2 === 1;
      g.fillStyle = ['#5a7699', '#57739a', '#5d7a9c'][Math.floor(r() * 3)]; g.fillRect(x, y, 8, 8);
      g.fillStyle = '#516c90';
      for (let i = 1; i < 8; i += 2) cruzada ? g.fillRect(x + i, y, 1, 8) : g.fillRect(x, y + i, 8, 1);
    }
    g.fillStyle = '#44587a'; g.fillRect(0, 0, 96, 2); g.fillRect(0, 94, 96, 2); g.fillRect(0, 0, 2, 96); g.fillRect(94, 0, 2, 96);
  }) });
  k.caja(k.grupo, 7.9, 0.022, 7.0, alfombra, 0, 0, -0.45).castShadow = false;

  // ---------------------------------------------------------------- mesa de reuniones y sillas

  const chapa = new THREE.MeshPhongMaterial({ shininess: 60, specular: '#5a5048', map: textura(64, 64, g => {
    const r = azar(29);
    g.fillStyle = '#c9a478'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y++) { g.fillStyle = r() < 0.5 ? 'rgba(140,96,58,0.22)' : 'rgba(230,196,150,0.18)'; g.fillRect(0, y, 64, 1); }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,80,48,0.3)'; g.fillRect(Math.floor(r() * 50), Math.floor(r() * 64), 14, 1); }
  }, [2, 1]) });
  // La mesa va de z = -2,4 a 1,75: del lado sur le deja lugar al ping pong.
  const MZ0 = -0.325;
  k.caja(k.grupo, 5.0, 0.1, 4.15, MADERA, 0, 0.72, MZ0);
  k.caja(k.grupo, 4.9, 0.04, 4.05, chapa, 0, 0.82, MZ0);
  for (const x of [-2.1, 2.1]) { k.caja(k.grupo, 0.14, 0.72, 3.4, BLANCO, x, 0, MZ0); k.caja(k.grupo, 0.5, 0.04, 3.5, GRIS, x, 0, MZ0); }
  k.caja(k.grupo, 4.0, 0.08, 0.3, GRIS, 0, 0.6, 0); // bandeja de cables
  // Pasacables con regleta al centro.
  fino(k.caja(k.grupo, 0.5, 0.012, 0.2, NEGRO, 0, MESA, 0));
  for (let i = 0; i < 3; i++) fino(k.caja(k.grupo, 0.07, 0.01, 0.05, i === 1 ? BLANCO : GRIS_OSC, -0.14 + i * 0.14, MESA + 0.012, 0));

  // Sillas ergonómicas: base de cinco patas con ruedas, pistón, asiento tapizado y respaldo bajo.
  const sillas: Lugar[] = [];
  const silla = (x: number, z: number, mira: THREE.Vector2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(mira.x, mira.y); k.grupo.add(g);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      fino(k.caja(g, 0.05, 0.04, 0.3, NEGRO, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, a));
      fino(k.cil(g, 0.035, 0.035, 0.05, NEGRO2, Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29, 6));
    }
    k.cil(g, 0.035, 0.035, 0.3, ALU, 0, 0.08, 0, 6);
    k.caja(g, 0.52, 0.05, 0.52, NEGRO, 0, 0.36, 0);
    k.caja(g, 0.58, 0.1, 0.58, AZUL, 0, 0.4, 0.01);
    fino(k.caja(g, 0.5, 0.012, 0.04, AZUL_OSC, 0, 0.5, 0.26));
    k.caja(g, 0.06, 0.2, 0.05, NEGRO, 0, 0.42, -0.29);
    k.caja(g, 0.56, 0.22, 0.09, AZUL_OSC, 0, 0.58, -0.31); // bajo: a quien está de espaldas se le ve medio cuerpo
    fino(k.caja(g, 0.5, 0.03, 0.02, AZUL, 0, 0.7, -0.26));
    sillas.push(lugar(x, 0.5, z, mira, 0.3));
  };
  for (const x of [-2.3, 0, 2.3]) { silla(x, -3.2, new THREE.Vector2(0, 1)); silla(x, 2.55, new THREE.Vector2(0, -1)); }
  silla(-3.2, 0, new THREE.Vector2(1, 0)); silla(3.2, 0, new THREE.Vector2(-1, 0));
  const ordenadas = [sillas[0], sillas[2], sillas[4], sillas[6], sillas[7], sillas[1], sillas[3], sillas[5]];

  // ---------------------------------------------------------------- sobre la mesa

  // Pantallas con código que corre: una textura alta que se desplaza.
  const codigo = (semilla: number) => textura(32, 64, g => {
    const r = azar(semilla);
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
  const texCodigo = [codigo(3), codigo(8)];
  const matCodigo = texCodigo.map(pantalla);
  const portatil = (x: number, z: number, giro: number, mat: THREE.Material) => {
    const g = new THREE.Group(); g.position.set(x, MESA, z); g.rotation.y = giro; k.grupo.add(g);
    k.caja(g, 0.46, 0.022, 0.32, ALU, 0, 0, 0);
    fino(k.caja(g, 0.4, 0.004, 0.13, NEGRO, 0, 0.022, -0.05));
    fino(k.caja(g, 0.12, 0.003, 0.07, GRIS, 0, 0.022, 0.1));
    const tapa = new THREE.Group(); tapa.position.set(0, 0.022, -0.16); tapa.rotation.x = -0.28; g.add(tapa);
    k.caja(tapa, 0.46, 0.3, 0.016, ALU, 0, 0, 0);
    fino(k.caja(tapa, 0.42, 0.26, 0.004, mat, 0, 0.02, 0.01));
  };
  // Cada uno mira a su plaza: +z local apunta a quien lo usa.
  portatil(-2.3, -1.95, Math.PI, matCodigo[0]);
  portatil(2.3, -1.9, Math.PI + 0.12, matCodigo[1]);
  portatil(0, 1.3, 0, matCodigo[0]);
  portatil(-1.95, 0.1, -Math.PI / 2, matCodigo[1]);
  // Tazas con café humeante y sus posavasos.
  const taza = (x: number, z: number, c: string, humo = true) => {
    fino(k.cil(k.grupo, 0.075, 0.075, 0.01, NEGRO, x, MESA, z, 10));
    k.cil(k.grupo, 0.055, 0.048, 0.1, c, x, MESA + 0.01, z, 10);
    fino(k.cil(k.grupo, 0.048, 0.048, 0.006, '#5a3626', x, MESA + 0.104, z, 10));
    fino(k.caja(k.grupo, 0.02, 0.05, 0.016, c, x + 0.065, MESA + 0.035, z));
    if (humo) vapor(k, k.grupo, x, MESA + 0.13, z, 3);
  };
  taza(-1.85, -2.0, PAPEL); taza(0.4, -2.05, NARANJA); taza(-1.85, 1.43, AZUL); taza(2.75, 0.25, VERDE_CLARO, false);
  // Libretas, lápices, hojas sueltas, una tableta y un vaso de lápices.
  const libreta = (x: number, z: number, ry: number, tapa: string) => {
    k.caja(k.grupo, 0.3, 0.02, 0.4, tapa, x, MESA, z, ry);
    fino(k.caja(k.grupo, 0.27, 0.006, 0.37, PAPEL, x, MESA + 0.02, z, ry));
    fino(k.caja(k.grupo, 0.012, 0.012, 0.18, NEGRO, x + 0.06, MESA + 0.027, z, ry + 0.3));
  };
  libreta(0, -1.95, 0.08, NARANJA); libreta(-2.25, 1.3, -0.1, VERDE_OSC); libreta(2.65, -0.4, 0.2, AZUL);
  for (const [x, z, ry] of [[2.2, 1.25, 0.15], [2.32, 1.35, -0.2], [-0.45, -1.7, 0.4]] as const) fino(k.caja(k.grupo, 0.3, 0.004, 0.4, PAPEL, x, MESA, z, ry));
  k.caja(k.grupo, 0.36, 0.014, 0.26, NEGRO2, 2.6, MESA + 0.004, 1.2, 0.25);
  fino(k.caja(k.grupo, 0.32, 0.002, 0.22, k.mat('#3b5dc9', 0.5), 2.6, MESA + 0.018, 1.2, 0.25));
  k.cil(k.grupo, 0.05, 0.045, 0.12, PIZARRA, -0.8, MESA, -0.5, 8);
  for (const [dx, c] of [[-0.015, ROJO], [0.015, AZUL], [0, VERDE]] as const) fino(k.caja(k.grupo, 0.014, 0.12, 0.014, c, -0.8 + dx, MESA + 0.08, -0.5 + dx, dx * 20)).rotation.z = dx * 10;
  // Altavoz de conferencia con anillo de luz, jarra de agua con vasos y una suculenta.
  k.cil(k.grupo, 0.2, 0.22, 0.05, NEGRO, 0.55, MESA, 0.35, 14);
  const anillo = k.mat('#86c46d', 1.6);
  fino(k.cil(k.grupo, 0.15, 0.15, 0.012, anillo, 0.55, MESA + 0.05, 0.35, 14));
  fino(k.cil(k.grupo, 0.11, 0.11, 0.016, NEGRO2, 0.55, MESA + 0.052, 0.35, 12));
  const vidrio = new THREE.MeshPhongMaterial({ color: '#cfe6f0', shininess: 90, specular: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });
  fino(k.cil(k.grupo, 0.08, 0.09, 0.26, vidrio, -0.4, MESA, 0.45, 10));
  fino(k.cil(k.grupo, 0.075, 0.085, 0.16, k.mat('#9fd4e8'), -0.4, MESA + 0.005, 0.45, 10));
  for (const [x, z] of [[-0.2, 0.62], [-0.62, 0.3]] as const) fino(k.cil(k.grupo, 0.045, 0.04, 0.11, vidrio, x, MESA, z, 8));
  k.cil(k.grupo, 0.13, 0.11, 0.12, MACETA, 0.05, MESA, -0.45, 8);
  const suculenta = [0, 1, 2].map(i => fino(k.caja(k.grupo, 0.06, 0.11, 0.06, VERDE_CLARO, 0.05 + Math.sin(i * 2.1) * 0.05, MESA + 0.1, -0.45 + Math.cos(i * 2.1) * 0.05, i)));
  // Caja de donas abierta: alguien trajo para la reunión.
  k.caja(k.grupo, 0.56, 0.06, 0.4, CREMA, 1.25, MESA, -0.6, 0.2);
  const tapaCaja = fino(k.caja(k.grupo, 0.56, 0.012, 0.4, '#ffe2c2', 1.3, MESA + 0.25, -0.86, 0.2)); tapaCaja.rotation.x = -1.2;
  for (let i = 0; i < 5; i++) {
    const dx = (i % 3 - 1) * 0.16, dz = (Math.floor(i / 3) - 0.5) * 0.16;
    fino(k.cil(k.grupo, 0.065, 0.065, 0.035, '#d39a5a', 1.25 + dx, MESA + 0.06, -0.6 + dz, 10));
    fino(k.cil(k.grupo, 0.058, 0.058, 0.012, ['#e8a0c0', '#5a3626', PAPEL, '#e8a0c0', '#5a3626'][i], 1.25 + dx, MESA + 0.095, -0.6 + dz, 10));
  }
  // Post-its sueltos y un taco.
  for (const [x, z, c, ry] of [[-1.5, 0.9, CREMA, 0.12], [0.7, -1.05, VERDE_CLARO, -0.18], [1.6, 1.15, CIELO, 0.22], [-1.0, -1.2, '#e8a0c0', 0.5]] as const) {
    fino(k.caja(k.grupo, 0.14, 0.006, 0.14, c, x, MESA, z, ry));
  }
  k.caja(k.grupo, 0.16, 0.05, 0.16, '#ffe16b', -1.55, MESA, -0.6, -0.3);

  // ---------------------------------------------------------------- norte: ladrillo, pizarra, tele, impresora y reloj

  // Pizarra blanca con un diagrama, un gráfico y un tablero de tareas con post-its.
  const pizarra = new THREE.MeshLambertMaterial({ map: textura(112, 54, g => {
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
    // Tablero de tareas: tres columnas.
    g.fillStyle = '#3a4a5e';
    for (const x of [70, 84, 98]) { g.fillRect(x, 4, 10, 1); g.fillRect(x - 2, 8, 1, 44); }
    g.fillStyle = '#e05a5a'; g.fillRect(70, 2, 6, 1);
  }) });
  k.caja(n, 2.9, 1.42, 0.05, ALU, -1.6, 0.92, -4.95);
  k.punto(n, -1.6, -4.95, 'mirar');
  fino(k.caja(n, 2.8, 1.32, 0.012, pizarra, -1.6, 0.97, -4.92));
  k.caja(n, 2.6, 0.04, 0.12, ALU, -1.6, 0.9, -4.88);
  for (const [i, c] of [AZUL, ROJO, VERDE, NEGRO].entries()) fino(k.caja(n, 0.13, 0.025, 0.025, c, -2.6 + i * 0.17, 0.94, -4.88)).rotation.y = 0.05 * i;
  fino(k.caja(n, 0.16, 0.05, 0.06, NEGRO, -0.7, 0.94, -4.88));
  const notas: THREE.Mesh[] = [];
  for (const [col, x] of [-1.08, -0.72, -0.37].entries()) for (let f = 0; f < 4 - col; f++) {
    const nota = fino(k.caja(n, 0.15, 0.15, 0.01, [CREMA, '#ffe16b', VERDE_CLARO, CIELO, '#e8a0c0'][(col * 2 + f) % 5], x + (f % 2 ? 0.03 : -0.02), 1.9 - f * 0.22, -4.905));
    nota.rotation.z = ((col + f) % 3 - 1) * 0.08;
    if (col === 1 && f === 1) notas.push(nota);
  }
  mecer(k, notas, 0.18, 1.6, 'x'); // una nota a medio despegar aletea con el aire

  // Tele de videollamada con cuatro cuadros; el que habla se resalta.
  const texLlamada = textura(64, 144, g => {
    const fondos = ['#3b5dc9', '#257179', '#5d275d', '#b13e53'], pieles = ['#ffcd75', '#ef7d57', '#f4f4f4', '#a7f070'];
    for (let fr = 0; fr < 4; fr++) {
      const y0 = fr * 36;
      g.fillStyle = '#1a1c2c'; g.fillRect(0, y0, 64, 36);
      for (let i = 0; i < 4; i++) {
        const x = 1 + (i % 2) * 31, y = y0 + 1 + Math.floor(i / 2) * 17;
        g.fillStyle = fondos[i]; g.fillRect(x, y, 30, 16);
        g.fillStyle = pieles[i]; g.beginPath(); g.arc(x + 15, y + 7, 3.5, 0, Math.PI * 2); g.fill();
        g.fillRect(x + 9, y + 12, 12, 4);
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 1, y + 13, 7, 2);
        if (i === fr) { g.strokeStyle = '#a7f070'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, 29, 15); }
      }
    }
  });
  texLlamada.wrapT = THREE.RepeatWrapping; texLlamada.repeat.set(1, 0.25);
  const matTele = pantalla(texLlamada);
  k.caja(n, 1.36, 0.8, 0.06, NEGRO2, 1.0, 1.3, -4.95);
  fino(k.caja(n, 1.26, 0.7, 0.01, matTele, 1.0, 1.35, -4.917));
  k.caja(n, 0.34, 0.05, 0.07, NEGRO, 1.0, 2.1, -4.93);
  const ledCamara = fino(k.caja(n, 0.02, 0.02, 0.01, k.mat('#e05a5b', 2), 1.12, 2.115, -4.893));
  k.caja(nb, 1.3, 0.5, 0.42, MADERA, 1.0, 0, -4.76);
  dorso(k, nb, 0.35, 1.65, 0.5, -4.97, MADERA_CLARA, MADERA_CLARA);
  k.caja(nb, 1.34, 0.03, 0.46, k.pulido(MADERA_CLARA, 40), 1.0, 0.5, -4.76);
  for (const x of [0.68, 1.32]) fino(k.caja(nb, 0.6, 0.4, 0.01, MADERA_CLARA, x, 0.05, -4.545));
  k.caja(nb, 0.16, 0.24, 0.16, NEGRO, 0.5, 0.53, -4.78);
  fino(k.cil(nb, 0.05, 0.05, 0.01, GRIS_OSC, 0.5, 0.66, -4.7, 8)).rotation.x = Math.PI / 2;
  k.cil(nb, 0.09, 0.08, 0.14, BLANCO, 1.5, 0.53, -4.75, 8);
  const hojasConsola = [0, 1, 2].map(i => fino(k.caja(nb, 0.04, 0.22 + i * 0.05, 0.02, i === 1 ? VERDE_OSC : VERDE, 1.5 + (i - 1) * 0.04, 0.64, -4.75, i * 0.6)));
  mecer(k, hojasConsola, 0.05, 0.8);

  // Impresora multifunción sobre un mueble, con resmas, papelera y estante de carpetas.
  k.caja(nb, 1.5, 0.72, 0.55, BLANCO, 3.05, 0, -4.72);
  dorso(k, nb, 2.3, 3.8, 0.72, -4.995, GRIS, '#dfe4e8');
  const fotocopia = k.punto(nb, 3.05, -4.72, 'manos'); // con alguien usándola, saca hojas una tras otra
  for (const x of [2.68, 3.42]) { fino(k.caja(nb, 0.7, 0.62, 0.01, '#dfe4e8', x, 0.05, -4.44)); fino(k.caja(nb, 0.12, 0.02, 0.02, GRIS_OSC, x + (x < 3 ? 0.25 : -0.25), 0.55, -4.43)); }
  const imp = new THREE.Group(); imp.position.set(2.85, 0.72, -4.72); nb.add(imp);
  k.caja(imp, 0.66, 0.36, 0.5, '#dfe3e6', 0, 0, 0);
  k.caja(imp, 0.66, 0.06, 0.5, GRIS, 0, 0.36, 0);
  fino(k.caja(imp, 0.6, 0.02, 0.42, NEGRO, 0, 0.42, 0));
  for (const y of [0.04, 0.12]) fino(k.caja(imp, 0.6, 0.008, 0.01, GRIS_OSC, 0, y, 0.251));
  fino(k.caja(imp, 0.5, 0.025, 0.12, NEGRO, 0, 0.22, 0.2));
  fino(k.caja(imp, 0.36, 0.01, 0.2, PAPEL, 0, 0.245, 0.17));
  fino(k.caja(imp, 0.18, 0.05, 0.08, NEGRO, 0.2, 0.3, 0.24)).rotation.x = -0.5;
  const pantallita = k.mat('#6fd0fe', 1.3);
  fino(k.caja(imp, 0.1, 0.035, 0.01, pantallita, 0.18, 0.31, 0.28)).rotation.x = -0.5;
  const ledImp = fino(k.caja(imp, 0.02, 0.02, 0.01, k.mat('#86c46e', 2), 0.27, 0.31, 0.275));
  const hoja = k.vivo(fino(k.caja(imp, 0.34, 0.004, 0.3, PAPEL, 0, 0.27, 0.1)));
  for (let i = 0; i < 3; i++) k.caja(nb, 0.42, 0.1, 0.3, i === 1 ? PAPEL : '#e9e3d4', 3.55, 0.72 + i * 0.1, -4.75, i * 0.05);
  k.cil(nb, 0.2, 0.17, 0.5, AZUL, 4.35, 0, -4.6, 10);
  for (const [dx, dz] of [[-0.05, 0.03], [0.06, -0.04], [0, 0.07]] as const) fino(k.cil(nb, 0.06, 0.06, 0.08, PAPEL, 4.35 + dx, 0.47, -4.6 + dz, 5));
  k.caja(n, 1.5, 0.04, 0.28, MADERA, 3.05, 1.72, -4.86);
  for (const x of [2.45, 3.65]) fino(k.caja(n, 0.03, 0.12, 0.2, NEGRO, x, 1.6, -4.88));
  for (let i = 0; i < 6; i++) {
    const c = [AZUL, NARANJA, VERDE, AZUL, PIZARRA, ROJO][i];
    k.caja(n, 0.08, 0.3, 0.24, c, 2.42 + i * 0.1, 1.76, -4.86, 0);
    fino(k.caja(n, 0.05, 0.08, 0.005, PAPEL, 2.42 + i * 0.1, 1.86, -4.738));
  }
  fino(k.caja(n, 0.08, 0.28, 0.24, AZUL_OSC, 3.04, 1.76, -4.86)).rotation.z = 0.25;
  k.cil(n, 0.08, 0.06, 0.08, '#ffcd75', 3.35, 1.76, -4.84, 8);
  fino(k.cil(n, 0.015, 0.015, 0.06, '#ffcd75', 3.35, 1.84, -4.84, 6));
  fino(k.cil(n, 0.06, 0.03, 0.08, '#ffcd75', 3.35, 1.9, -4.84, 8));
  k.cil(n, 0.1, 0.08, 0.14, BLANCO, 3.65, 1.76, -4.84, 8);
  const lianas = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.position.set(3.6 + i * 0.07, 1.86, -4.78 + (i % 2) * 0.04); n.add(p);
    for (let j = 0; j < 3 + i * 2; j++) fino(k.caja(p, 0.07, 0.06, 0.025, i % 2 ? VERDE_CLARO : VERDE, Math.sin(j * 1.7) * 0.03, -0.08 - j * 0.09, 0));
    return p;
  });
  mecer(k, lianas, 0.07, 0.6, 'x');
  reloj(k, n, 3.05, 2.42, -4.99, 0, 0.27, PAPEL, NEGRO);
  // Rejilla del aire acondicionado y un ficus alto en la esquina.
  fino(k.caja(n, 0.9, 0.3, 0.03, GRIS, -3.9, 2.55, -4.97));
  for (let i = 0; i < 4; i++) fino(k.caja(n, 0.82, 0.03, 0.02, GRIS_OSC, -3.9, 2.6 + i * 0.06, -4.95));
  ficus(k, n, -4.35, -4.35, 1);

  // ---------------------------------------------------------------- oeste: ventanal con persianas, jardinera y bicicleta

  ventana(k, o, { x: 0, z: -4.99, giro: 0, base: 0.8, ancho: 4.4, alto: 1.8, marco: TINTA, paisaje: 'ciudad', haz: 0.9, hojas: [3, 9] });
  // Persiana veneciana bajada con las tablillas abiertas: dibuja las rayas de luz en el piso.
  k.caja(o, 4.6, 0.09, 0.09, '#e6eaee', 0, 2.62, -4.88);
  for (let i = 1; i < 9; i++) fino(k.caja(o, 4.4, 0.045, 0.03, '#e6eaee', 0, 0.8 + (1.8 * i) / 9 - 0.03, -4.89)).rotation.x = 0.55;
  fino(k.caja(o, 4.4, 0.04, 0.05, '#cfd6dd', 0, 0.82, -4.88));
  const cordon = new THREE.Group(); cordon.position.set(2.05, 2.62, -4.84); o.add(cordon);
  fino(k.caja(cordon, 0.012, 0.95, 0.012, '#cfd6dd', 0, -0.95, 0));
  fino(k.cil(cordon, 0.022, 0.016, 0.06, BLANCO, 0, -1.0, 0, 6));
  mecer(k, [cordon], 0.05, 0.7, 'x');
  // Jardinera baja bajo el ventanal: lenguas de suegra, helechos y un cactus.
  k.caja(ob, 4.6, 0.42, 0.38, MADERA, 0, 0, -4.77);
  k.caja(ob, 4.66, 0.03, 0.42, MADERA_CLARA, 0, 0.42, -4.77);
  fino(k.caja(ob, 4.5, 0.02, 0.3, '#3a2a20', 0, 0.43, -4.77));
  const plantas: THREE.Object3D[] = [];
  const r = azar(97);
  for (let x = -2.05; x <= 2.1; x += 0.54) {
    const p = new THREE.Group(); p.position.set(x + (r() - 0.5) * 0.08, 0.44, -4.77 + (r() - 0.5) * 0.1); ob.add(p);
    const tipo = Math.floor(r() * 3);
    if (tipo === 0) for (let j = 0; j < 4; j++) k.caja(p, 0.05, 0.32 + r() * 0.2, 0.02, VERDE_OSC, (j - 1.5) * 0.04, 0, (r() - 0.5) * 0.06, j * 0.8);
    else if (tipo === 1) for (let j = 0; j < 5; j++) fino(k.caja(p, 0.2, 0.04, 0.06, VERDE_CLARO, 0, 0.1 + j * 0.035, 0, j * 1.25)).rotation.z = 0.35;
    else { k.cil(p, 0.06, 0.07, 0.22, '#3f7a52', 0, 0, 0, 8); fino(k.caja(p, 0.04, 0.1, 0.04, '#3f7a52', 0.07, 0.08, 0)); fino(k.caja(p, 0.04, 0.04, 0.04, '#3f7a52', -0.06, 0.12, 0)); }
    plantas.push(p);
  }
  mecer(k, plantas, 0.035, 0.5);
  // Regadera sobre la jardinera: quien riega se la lleva, caen gotas y la tierra se moja.
  const RX = 1.0;
  const riego = k.punto(ob, RX, -4.77, 'regar', 0.8);
  const rincon = new THREE.Group(); ob.add(rincon);
  const regadera = k.vivo(new THREE.Group()); regadera.position.set(RX + 0.35, 0.45, -4.74); rincon.add(regadera);
  k.cil(regadera, 0.07, 0.08, 0.14, '#4a9a6a', 0, 0, 0, 10);
  fino(k.caja(regadera, 0.02, 0.02, 0.16, '#4a9a6a', 0, 0.1, 0.1)).rotation.x = -0.9;
  fino(k.caja(regadera, 0.02, 0.1, 0.1, '#4a9a6a', 0, 0.15, -0.03));
  k.fundir(regadera);
  const mojado = k.vivo(fino(k.caja(rincon, 0.6, 0.004, 0.28, '#1e140e', RX, 0.44, -4.77)));
  const gotas = particulas(k, rincon, 8, {
    color: '#9fd8ff', tam: 0.025, vida: 0.7, brillo: true,
    pos: (q, u, _t, out) => out.set(RX + (q[0] - 0.5) * 0.4, 0.95 - u * 0.5, -4.6 + (q[1] - 0.5) * 0.25),
  });
  k.cada(({ mov, fin }) => { const riega = mov && !fin && riego.uso > 0; regadera.visible = !riega; gotas.visible = riega; mojado.visible = riega; });
  // Bicicleta colgada en la pared sur del ventanal y un póster enmarcado al norte.
  const bici = new THREE.Group(); bici.position.set(-3.3, 1.55, -4.84); o.add(bici);
  for (const x of [-0.42, 0.42]) {
    const rueda = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 6, 18), k.mat(NEGRO2)); rueda.position.x = x; bici.add(rueda);
    fino(k.cil(bici, 0.03, 0.03, 0.04, GRIS, x, -0.02, 0, 6)).rotation.x = Math.PI / 2;
  }
  for (const [x, y, largo, rz] of [[0, 0.05, 0.62, 0], [-0.2, -0.05, 0.5, 1.1], [0.18, -0.08, 0.42, -1.2], [-0.28, 0.12, 0.34, 0.5], [0.36, 0.1, 0.3, -1.4]] as const) {
    fino(k.caja(bici, largo, 0.035, 0.035, ROJO, x, y, 0)).rotation.z = rz;
  }
  fino(k.caja(bici, 0.18, 0.04, 0.07, NEGRO, -0.12, 0.27, 0));
  fino(k.caja(bici, 0.05, 0.04, 0.34, NEGRO, 0.36, 0.32, 0.02));
  for (const x of [-0.42, 0.42]) fino(k.caja(o, 0.05, 0.05, 0.16, GRIS_OSC, -3.3 + x, 1.83, -4.92));
  k.caja(o, 0.82, 1.02, 0.04, NEGRO, 3.25, 1.2, -4.97);
  fino(k.caja(o, 0.72, 0.92, 0.045, new THREE.MeshLambertMaterial({ map: textura(18, 24, g => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 18, 24);
    g.fillStyle = '#ef7d57'; g.beginPath(); g.arc(9, 8, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#29366f'; g.fillRect(2, 15, 14, 2); g.fillStyle = '#41a6f6'; g.fillRect(2, 18, 9, 2); g.fillStyle = '#ffcd75'; g.fillRect(12, 18, 4, 2);
  }) }), 3.25, 1.25, -4.96));

  // ---------------------------------------------------------------- este: cocina, bebedero y lockers

  // Azulejos de subte con junta gris entre la mesada y las alacenas.
  const azulejos = new THREE.MeshLambertMaterial({ map: textura(16, 16, g => {
    g.fillStyle = '#b8c0c8'; g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 16; x += 8) { g.fillStyle = '#f2f4f2'; g.fillRect(x + 1, y + 1, 7, 3); g.fillStyle = '#ffffff'; g.fillRect(x + 1, y + 1, 3, 1); }
  }, [6, 3]) });
  fino(k.caja(e, 3.5, 0.72, 0.012, azulejos, -3.0, 0.92, -4.975));
  k.caja(eb, 3.4, 0.86, 0.58, PETROLEO, -3.0, 0.02, -4.7);
  dorso(k, eb, -4.7, -1.3, 0.88, -4.99, NEGRO, '#5d8987'); // con la pared baja se ven de atrás: paneles, no una caja lisa
  k.caja(eb, 3.4, 0.08, 0.5, NEGRO, -3.0, 0, -4.74);
  for (let i = 0; i < 4; i++) {
    const x = -4.28 + i * 0.85;
    fino(k.caja(eb, 0.8, 0.78, 0.01, '#5d8987', x, 0.08, -4.405));
    fino(k.caja(eb, 0.14, 0.02, 0.025, ALU, x, 0.76, -4.39));
  }
  k.caja(eb, 3.46, 0.05, 0.64, k.pulido(MADERA_CLARA, 35), -3.0, 0.88, -4.69);
  const MESADA = 0.93;
  // Pileta con canilla y escurridor con platos.
  fino(k.caja(eb, 0.55, 0.012, 0.38, '#8d98a4', -4.15, MESADA, -4.7));
  fino(k.caja(eb, 0.48, 0.006, 0.32, NEGRO, -4.15, MESADA + 0.008, -4.7));
  k.cil(eb, 0.025, 0.03, 0.3, ALU, -4.15, MESADA, -4.92, 6);
  fino(k.caja(eb, 0.035, 0.03, 0.2, ALU, -4.15, MESADA + 0.28, -4.84));
  fino(k.caja(eb, 0.06, 0.03, 0.04, ALU, -4.05, MESADA + 0.04, -4.92));
  fino(k.caja(eb, 0.36, 0.02, 0.26, GRIS, -3.6, MESADA, -4.72));
  for (let i = 0; i < 4; i++) fino(k.cil(eb, 0.11, 0.11, 0.012, [PAPEL, CIELO, PAPEL, CREMA][i], -3.72 + i * 0.07, MESADA + 0.14, -4.72, 12)).rotation.z = Math.PI / 2 - 0.15;
  // Máquina de espresso con molinillo, manómetro, taza humeante y luz de lista.
  const cromo = k.pulido('#c0c6cc', 80, '#ffffff');
  k.caja(eb, 0.5, 0.42, 0.4, cromo, -2.5, MESADA, -4.75);
  k.caja(eb, 0.52, 0.06, 0.42, NEGRO, -2.5, MESADA + 0.42, -4.75);
  for (let i = 0; i < 3; i++) fino(k.cil(eb, 0.03, 0.03, 0.03, PAPEL, -2.66 + i * 0.16, MESADA + 0.48, -4.75, 8));
  fino(k.caja(eb, 0.4, 0.02, 0.12, NEGRO, -2.5, MESADA, -4.52));
  fino(k.cil(eb, 0.05, 0.05, 0.06, NEGRO, -2.5, MESADA + 0.22, -4.53, 8));
  fino(k.caja(eb, 0.035, 0.03, 0.2, NEGRO, -2.5, MESADA + 0.21, -4.42));
  fino(k.cil(eb, 0.06, 0.06, 0.02, PAPEL, -2.3, MESADA + 0.3, -4.54, 10)).rotation.x = Math.PI / 2;
  fino(k.caja(eb, 0.004, 0.04, 0.004, ROJO, -2.3, MESADA + 0.29, -4.525)).rotation.z = 0.7;
  k.cil(eb, 0.045, 0.04, 0.07, PAPEL, -2.5, MESADA + 0.02, -4.52, 8);
  vapor(k, eb, -2.5, MESADA + 0.14, -4.52, 4);
  // Quien pasa a buscar un café: la máquina larga un chorro de vapor y la luz parpadea mientras sirve.
  const cafe = k.punto(eb, -2.5, -4.52, 'beber', 0.45);
  const chorroVapor = new THREE.Group(); eb.add(chorroVapor);
  const vaporFuerte = vapor(k, chorroVapor, -2.5, MESADA + 0.5, -4.6, 8);
  const ledCafe = fino(k.caja(eb, 0.035, 0.035, 0.01, k.mat('#86c46f', 2), -2.68, MESADA + 0.34, -4.545));
  k.caja(eb, 0.18, 0.28, 0.18, NEGRO, -1.98, MESADA, -4.78);
  fino(k.cil(eb, 0.09, 0.05, 0.2, k.mat('#6b4a36'), -1.98, MESADA + 0.28, -4.78, 8));
  // Pava eléctrica, frutera, rollo de cocina y frascos.
  k.cil(eb, 0.1, 0.12, 0.22, PAPEL, -3.15, MESADA, -4.8, 10);
  fino(k.caja(eb, 0.03, 0.14, 0.12, NEGRO, -3.03, MESADA + 0.06, -4.8));
  k.cil(eb, 0.18, 0.12, 0.08, MADERA, -1.55, MESADA, -4.62, 12);
  for (const [dx, dz, c] of [[-0.06, 0.02, NARANJA], [0.06, -0.02, '#ffcd75'], [0, 0.07, ROJO], [0.02, -0.07, VERDE_CLARO]] as const) {
    const fruta = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), k.mat(c)); fruta.position.set(-1.55 + dx, MESADA + 0.11, -4.62 + dz); eb.add(fruta);
  }
  k.cil(e, 0.06, 0.06, 0.26, PAPEL, -4.6, 1.15, -4.92, 8).rotation.z = Math.PI / 2;
  fino(k.caja(e, 0.3, 0.02, 0.06, ALU, -4.6, 1.27, -4.96));
  // Alacenas con manijas y tira de luz debajo; estante abierto con tazas sobre la pileta.
  k.caja(e, 2.3, 0.7, 0.36, BLANCO, -2.45, 1.65, -4.8);
  for (let i = 0; i < 4; i++) {
    const x = -3.31 + i * 0.575;
    fino(k.caja(e, 0.55, 0.66, 0.01, '#f6f7f4', x, 1.67, -4.615));
    fino(k.caja(e, 0.02, 0.14, 0.025, ALU, x + (i % 2 ? -0.22 : 0.22), 1.7, -4.6));
  }
  const tira = k.mat('#fff2d0', 1.4);
  fino(k.caja(e, 2.2, 0.02, 0.04, tira, -2.45, 1.63, -4.66));
  k.caja(e, 1.0, 0.04, 0.3, MADERA, -4.15, 1.62, -4.84);
  for (let i = 0; i < 5; i++) {
    const c = [ROJO, CIELO, '#ffcd75', VERDE_CLARO, PAPEL][i];
    k.cil(e, 0.045, 0.04, 0.1, c, -4.52 + i * 0.18, 1.66, -4.82, 8);
    fino(k.caja(e, 0.02, 0.05, 0.015, c, -4.47 + i * 0.18, 1.68, -4.82));
  }
  k.caja(e, 1.0, 0.04, 0.3, MADERA, -4.15, 2.05, -4.84);
  for (let i = 0; i < 3; i++) {
    fino(k.cil(e, 0.07, 0.07, 0.2, vidrio, -4.45 + i * 0.28, 2.09, -4.84, 8));
    fino(k.cil(e, 0.065, 0.065, 0.12, k.mat(['#6b4a36', '#e9d8b0', '#c46a3e'][i]), -4.45 + i * 0.28, 2.095, -4.84, 8));
  }
  // Bebedero con bidón; cada tanto sube un borbotón de burbujas.
  const bx = 0.95;
  k.punto(eb, bx, -4.72, 'beber');
  k.caja(eb, 0.38, 1.0, 0.36, BLANCO, bx, 0, -4.72);
  fino(k.caja(eb, 0.3, 0.3, 0.01, '#dfe4e8', bx, 0.12, -4.535));
  fino(k.caja(eb, 0.26, 0.12, 0.08, GRIS, bx, 0.62, -4.52));
  fino(k.caja(eb, 0.24, 0.02, 0.12, GRIS_OSC, bx, 0.58, -4.5));
  for (const [dx, c] of [[-0.07, CIELO], [0.07, ROJO]] as const) fino(k.caja(eb, 0.035, 0.05, 0.04, c, bx + dx, 0.68, -4.5));
  const bidon = new THREE.MeshPhongMaterial({ color: '#8fd4f0', shininess: 90, specular: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false });
  fino(k.cil(eb, 0.16, 0.16, 0.42, bidon, bx, 1.04, -4.72, 12));
  fino(k.cil(eb, 0.08, 0.16, 0.06, bidon, bx, 1.0, -4.72, 12));
  fino(k.cil(eb, 0.155, 0.155, 0.3, k.mat('#5ab8e0'), bx, 1.06, -4.72, 12));
  k.cil(eb, 0.05, 0.05, 0.3, PAPEL, bx + 0.24, 0.55, -4.75, 8);
  const subida = { t: 0 };
  particulas(k, eb, 6, {
    color: '#e8f8ff', tam: 0.03, vida: 0.9, brillo: true,
    pos: (q, u, _t, out) => {
      const activo = subida.t % 9 < 1.6;
      out.set(bx + (q[0] - 0.5) * 0.14, activo ? 1.06 + u * 0.36 : 0.5, -4.72 + (q[2] - 0.5) * 0.14);
    },
  });
  // Lockers metálicos con rejillas y etiquetas; uno quedó entreabierto. Una planta arriba.
  for (let i = 0; i < 4; i++) {
    const x = 2.55 + i * 0.44, c = ['#5d7f9a', '#d4a24a', '#5d7f9a', '#c9584f'][i];
    k.caja(e, 0.42, 1.9, 0.45, GRIS_OSC, x, 0, -4.76);
    const puerta = fino(k.caja(e, 0.38, 1.82, 0.02, c, x, 0.04, -4.53));
    if (i === 2) { puerta.rotation.y = -0.45; puerta.position.x += 0.06; puerta.position.z += 0.08; fino(k.caja(e, 0.3, 0.6, 0.02, AZUL, x, 0.9, -4.7)); }
    else {
      for (let j = 0; j < 4; j++) fino(k.caja(e, 0.22, 0.02, 0.01, NEGRO, x, 1.6 + j * 0.05, -4.515));
      fino(k.caja(e, 0.12, 0.05, 0.01, PAPEL, x, 1.42, -4.515));
      fino(k.caja(e, 0.03, 0.12, 0.03, ALU, x + 0.14, 0.95, -4.51));
    }
  }
  k.cil(e, 0.14, 0.11, 0.2, '#c46a3e', 3.0, 1.9, -4.75, 8);
  const potus = [0, 1, 2, 3].map(i => {
    const p = new THREE.Group(); p.position.set(2.92 + i * 0.06, 2.06, -4.6 + (i % 2) * 0.05); e.add(p);
    for (let j = 0; j < 2 + i; j++) fino(k.caja(p, 0.07, 0.06, 0.025, i % 2 ? VERDE_CLARO : VERDE, Math.sin(j) * 0.03, -0.06 - j * 0.09, 0));
    return p;
  });
  mecer(k, potus, 0.06, 0.55, 'x');
  for (const [x, y, w, h, c] of [[-0.3, 1.55, 0.5, 0.65, '#41a6f6'], [0.25, 1.75, 0.36, 0.4, '#ffcd75']] as const) {
    k.caja(e, w + 0.06, h + 0.06, 0.035, NEGRO, x, y - 0.03, -4.975);
    fino(k.caja(e, w, h, 0.04, c, x, y, -4.97));
    fino(k.caja(e, w * 0.6, h * 0.2, 0.045, PAPEL, x, y + h * 0.2, -4.965));
  }

  // ---------------------------------------------------------------- sur: escritorio con monitores, corcho, puerta y perchero

  // Escritorio en la esquina suroeste, dos monitores con gráficos en vivo, lámpara y ventilador.
  const dx0 = 3.2;
  k.caja(sb, 1.7, 0.05, 0.75, k.pulido(MADERA_CLARA, 40), dx0, 0.72, -4.6);
  for (const x of [dx0 - 0.8, dx0 + 0.8]) k.caja(sb, 0.05, 0.72, 0.7, NEGRO, x, 0, -4.6);
  fino(k.caja(sb, 1.55, 0.4, 0.02, GRIS, dx0, 0.3, -4.93)); // faldón: de atrás, el escritorio no queda hueco
  k.caja(sb, 0.42, 0.6, 0.6, BLANCO, dx0 + 0.5, 0, -4.62);
  for (let i = 0; i < 3; i++) fino(k.caja(sb, 0.38, 0.17, 0.01, '#dfe4e8', dx0 + 0.5, 0.03 + i * 0.19, -4.315));
  const texGrafico = textura(64, 32, g => {
    g.fillStyle = '#16233a'; g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#29366f'; for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 1, 32); for (let y = 0; y < 32; y += 8) g.fillRect(0, y, 64, 1);
    const r = azar(17); let y = 18;
    for (let x = 0; x < 64; x++) { y = Math.max(4, Math.min(28, y + Math.round((r() - 0.5) * 4))); g.fillStyle = '#a7f070'; g.fillRect(x, y, 1, 1); g.fillStyle = 'rgba(167,240,112,0.25)'; g.fillRect(x, y + 1, 1, 31 - y); }
    for (let x = 2; x < 64; x += 6) { const h = 2 + Math.floor(r() * 6); g.fillStyle = '#ef7d57'; g.fillRect(x, 31 - h, 3, h); }
  }, [0.5, 1]);
  const matGrafico = pantalla(texGrafico);
  const texTabla = codigo(21);
  const matTabla = pantalla(texTabla);
  for (const [x, ry, mat] of [[dx0 - 0.32, 0.18, matGrafico], [dx0 + 0.3, -0.18, matTabla]] as const) {
    const mon = new THREE.Group(); mon.position.set(x, 0.77, -4.78); mon.rotation.y = ry; sb.add(mon);
    k.caja(mon, 0.24, 0.015, 0.16, NEGRO, 0, 0, 0);
    k.caja(mon, 0.05, 0.25, 0.04, NEGRO, 0, 0, -0.03);
    k.caja(mon, 0.6, 0.38, 0.04, NEGRO2, 0, 0.22, 0);
    fino(k.caja(mon, 0.56, 0.33, 0.004, mat, 0, 0.245, 0.022));
  }
  fino(k.caja(sb, 0.5, 0.02, 0.16, NEGRO, dx0 - 0.05, 0.77, -4.38));
  fino(k.caja(sb, 0.08, 0.025, 0.12, GRIS, dx0 + 0.36, 0.77, -4.38));
  k.cil(sb, 0.045, 0.04, 0.1, NARANJA, dx0 - 0.55, 0.77, -4.35, 8);
  // Lámpara de escritorio articulada.
  k.cil(sb, 0.08, 0.09, 0.03, NEGRO, dx0 - 0.7, 0.77, -4.8, 10);
  const brazoA = fino(k.caja(sb, 0.025, 0.42, 0.025, NEGRO, dx0 - 0.7, 0.78, -4.75)); brazoA.rotation.x = 0.35;
  const brazoB = fino(k.caja(sb, 0.025, 0.025, 0.36, NEGRO, dx0 - 0.7, 1.16, -4.5)); brazoB.rotation.x = -0.4;
  const focoMesa = k.mat('#ffe4a8', 1.5);
  k.cil(sb, 0.04, 0.11, 0.13, NARANJA, dx0 - 0.7, 1.0, -4.34, 10);
  fino(k.cil(sb, 0.09, 0.09, 0.01, focoMesa, dx0 - 0.7, 0.995, -4.34, 10));
  // Ventilador de escritorio que gira de verdad.
  const vx = dx0 + 0.62;
  fino(k.cil(sb, 0.08, 0.09, 0.03, GRIS_OSC, vx, 0.77, -4.5, 10));
  fino(k.cil(sb, 0.02, 0.02, 0.16, GRIS_OSC, vx, 0.8, -4.5, 6));
  const aro = fino(k.cil(sb, 0.15, 0.15, 0.06, GRIS, vx, 0, -4.5, 12)); aro.rotation.x = Math.PI / 2; aro.position.set(vx, 1.08, -4.46);
  const aspas = k.vivo(new THREE.Group()); aspas.position.set(vx, 1.08, -4.42); sb.add(aspas);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const aspa = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.012), k.mat(CIELO)); aspa.rotation.z = a; aspa.position.set(Math.sin(-a) * 0.065, Math.cos(a) * 0.065, 0);
    aspas.add(aspa);
  }
  fino(k.cil(sb, 0.03, 0.03, 0.05, NEGRO, vx, 0, -4.5, 8)).rotation.x = Math.PI / 2;
  // Silla de escritorio libre, girada como si alguien acabara de levantarse.
  const libre = new THREE.Group(); libre.position.set(dx0 - 0.1, 0, -3.95); libre.rotation.y = Math.PI + 0.5; sb.add(libre);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; fino(k.caja(libre, 0.05, 0.04, 0.28, NEGRO, Math.sin(a) * 0.14, 0.04, Math.cos(a) * 0.14, a)); }
  k.cil(libre, 0.03, 0.03, 0.3, ALU, 0, 0.06, 0, 6);
  k.caja(libre, 0.5, 0.09, 0.5, NARANJA, 0, 0.38, 0);
  k.caja(libre, 0.5, 0.42, 0.08, NARANJA, 0, 0.5, -0.27);
  fino(k.caja(libre, 0.36, 0.5, 0.06, '#5d7f9a', 0, 0.48, -0.32)); // campera colgada del respaldo
  // Corcho con notas, fotos y chinches sobre un mueble bajo con libros y una lámpara de lava.
  k.caja(s, 1.9, 1.05, 0.05, MADERA, 0.4, 1.15, -4.96);
  fino(k.caja(s, 1.8, 0.95, 0.055, new THREE.MeshLambertMaterial({ map: textura(54, 28, g => {
    const r2 = azar(41);
    g.fillStyle = '#b98a5a'; g.fillRect(0, 0, 54, 28);
    for (let i = 0; i < 160; i++) { g.fillStyle = r2() < 0.5 ? '#a87a4c' : '#c79a68'; g.fillRect(Math.floor(r2() * 54), Math.floor(r2() * 28), 1, 1); }
    const notasC: [number, number, number, number, string][] = [[3, 3, 9, 11, '#fbfaf5'], [14, 2, 8, 8, '#ffe16b'], [25, 4, 10, 7, '#f4f4f4'], [38, 2, 12, 9, '#a7f070'], [5, 16, 8, 9, '#41a6f6'], [16, 14, 11, 12, '#fbfaf5'], [30, 15, 8, 8, '#e8a0c0'], [41, 14, 10, 11, '#f4f4f4']];
    for (const [x, y, w, h, c] of notasC) {
      g.fillStyle = c; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(40,50,70,0.55)'; for (let l = y + 3; l < y + h - 1; l += 2) g.fillRect(x + 1, l, w - 2 - (l % 3), 1);
      g.fillStyle = '#e05a5a'; g.fillRect(x + Math.floor(w / 2), y, 1, 1);
    }
    g.fillStyle = '#3b5dc9'; g.fillRect(27, 6, 6, 3); g.fillStyle = '#38b764'; g.fillRect(43, 17, 6, 5);
  }) }), 0.4, 1.2, -4.95));
  k.caja(sb, 2.0, 0.78, 0.4, BLANCO, 0.4, 0, -4.78);
  dorso(k, sb, -0.6, 1.4, 0.78, -4.98, GRIS, '#dfe4e8');
  for (const y of [0.08, 0.42]) k.caja(sb, 1.9, 0.03, 0.36, '#dfe4e8', 0.4, y, -4.76);
  for (let f = 0; f < 2; f++) {
    let x = -0.5;
    const r3 = azar(53 + f);
    while (x < 1.25) {
      const w = 0.06 + r3() * 0.06, h = 0.22 + r3() * 0.08;
      if (r3() < 0.12) { k.caja(sb, 0.3, 0.06, 0.24, [AZUL, NARANJA][f], x + 0.15, 0.11 + f * 0.34, -4.76, 0.1); x += 0.34; continue; }
      fino(k.caja(sb, w, h, 0.26, [AZUL, NARANJA, VERDE, PAPEL, PIZARRA, ROJO, '#ffcd75'][Math.floor(r3() * 7)], x + w / 2, 0.11 + f * 0.34, -4.76));
      x += w + 0.01;
    }
  }
  k.cil(sb, 0.07, 0.09, 0.08, NEGRO, 1.1, 0.78, -4.78, 8);
  const lava = k.mat('#ef7d58', 1.4);
  fino(k.cil(sb, 0.045, 0.07, 0.24, k.mat('#b13e53', 0.6), 1.1, 0.86, -4.78, 8));
  const burbujasLava = [0, 1].map(i => k.vivo(fino(k.caja(sb, 0.04, 0.05, 0.04, lava, 1.1, 0.9 + i * 0.08, -4.78))));
  fino(k.cil(sb, 0.035, 0.045, 0.05, NEGRO, 1.1, 1.1, -4.78, 8));
  k.cil(sb, 0.09, 0.08, 0.13, '#c46a3e', -0.3, 0.78, -4.78, 8);
  const cactus = [0, 1].map(i => fino(k.caja(sb, 0.05, 0.18 - i * 0.06, 0.05, '#3f7a52', -0.3 + i * 0.06, 0.88, -4.78)));
  mecer(k, cactus, 0.02, 0.6);
  // Puerta con ventanita, cartel de salida que brilla, interruptor y felpudo.
  const px = -2.55;
  k.caja(s, 1.15, 2.25, 0.08, NEGRO, px, 0, -4.97);
  k.caja(s, 1.0, 2.15, 0.06, MADERA, px, 0, -4.92);
  fino(k.caja(s, 0.24, 0.9, 0.065, k.mat('#9fc8e8'), px - 0.22, 1.0, -4.915));
  fino(k.caja(s, 0.06, 0.2, 0.05, ALU, px + 0.36, 1.0, -4.88));
  fino(k.caja(s, 0.16, 0.03, 0.06, ALU, px + 0.32, 1.12, -4.86));
  const salida = new THREE.MeshLambertMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: textura(24, 10, g => {
    g.fillStyle = '#2fa05a'; g.fillRect(0, 0, 24, 10);
    g.fillStyle = '#f4fff0';
    for (const [x, rows] of [[2, ['111', '100', '110', '100', '111']], [6, ['101', '101', '010', '101', '101']], [10, ['1', '1', '1', '1', '1']], [12, ['111', '010', '010', '010', '010']]] as const)
      rows.forEach((fila, y) => [...fila].forEach((c, i) => { if (c === '1') g.fillRect(x + i, 2 + y, 1, 1); }));
    g.fillRect(17, 4, 4, 1); g.fillRect(19, 3, 1, 3); g.fillRect(20, 4, 1, 1);
  }), emissiveIntensity: 1.2 });
  k.caja(s, 0.5, 0.22, 0.08, BLANCO, px, 2.4, -4.94);
  fino(k.caja(s, 0.46, 0.18, 0.01, salida, px, 2.42, -4.895));
  fino(k.caja(s, 0.08, 0.12, 0.02, BLANCO, px + 0.8, 1.05, -4.97));
  k.caja(sb, 0.95, 0.025, 0.55, '#5a4a3a', px, 0, -4.4).castShadow = false;
  // Perchero en la esquina sureste con abrigo, bufanda, paraguas y una mochila.
  const cx = -4.25;
  k.cil(s, 0.22, 0.24, 0.04, NEGRO, cx, 0, -4.4, 10);
  k.cil(s, 0.025, 0.025, 1.8, MADERA, cx, 0.04, -4.4, 6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; fino(k.caja(s, 0.03, 0.03, 0.2, MADERA, cx + Math.sin(a) * 0.08, 1.74, -4.4 + Math.cos(a) * 0.08, a)).rotation.x = -0.6; }
  const abrigo = new THREE.Group(); abrigo.position.set(cx + 0.1, 1.78, -4.36); s.add(abrigo);
  k.caja(abrigo, 0.34, 0.75, 0.14, '#7a5a3a', 0.1, -0.85, 0);
  fino(k.caja(abrigo, 0.08, 0.6, 0.15, '#c9584f', -0.05, -0.65, 0.02));
  mecer(k, [abrigo], 0.03, 0.45, 'x');
  k.caja(sb, 0.32, 0.4, 0.18, VERDE_OSC, cx - 0.12, 0, -4.05, 0.4);
  fino(k.caja(sb, 0.24, 0.12, 0.03, VERDE, cx - 0.12, 0.2, -3.96, 0.4));
  const paraguas = fino(k.cil(sb, 0.02, 0.08, 0.85, AZUL_OSC, cx + 0.32, 0.02, -4.6, 6)); paraguas.rotation.z = 0.12;
  // Ficus en la esquina suroeste, detrás del escritorio.
  ficus(k, s, 4.4, -4.4, 2);

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#f2f7ff', '#7a8597', 1.55], noche: ['#8c9ad0', '#3a4256', 1.0], sol: { dir: [-9, 7, 1.5], i: 1.65, luna: 0.5 } });
  const techo = luz.practica('#f4f8ff', 2.2, 0, 2.75, 0, { alcance: 8.5, deDia: 0.46, parpadeo: 'tubo' }); // igual de día; de noche mandan las lámparas
  const lampara = luz.practica('#ffd7a0', 2.3, -2.5, 1.1, 3.95, { alcance: 4, deDia: 0.12, emisivos: [focoMesa] });
  const cocina = luz.practica('#fff0d0', 2.0, 4.1, 1.5, -2.45, { alcance: 4, deDia: 0.25, emisivos: [tira] });
  const pantallas = luz.practica('#6fd0ff', 1, 0, 1, 0, { deDia: 1, parpadeo: 'tubo', emisivos: [...matCodigo, matGrafico, matTabla, matTele, pantallita], falsa: true });
  const cartel = luz.practica('#38c76a', 1, 0, 1, 0, { deDia: 1, emisivos: [salida], falsa: true });
  const lavaLuz = luz.practica('#ef7d57', 1, 0, 1, 0, { deDia: 0.3, emisivos: [lava], falsa: true });
  // Charcos y halos: el tubo sobre la mesa, la lámpara, la tira de la cocina, las pantallas y el cartel.
  charco(k, k.grupo, 0, MESA + 0.01, MZ0, 4.6, 3.8, '#eef4ff', 0.12, () => techo.f);
  charco(k, sb, dx0 - 0.55, 0.775, -4.45, 1.0, 0.7, '#ffd7a0', 0.4, () => lampara.f);
  charco(k, sb, dx0 - 0.4, 0.03, -3.9, 2.0, 1.6, '#ffd7a0', 0.22, () => lampara.f);
  halo(k, sb, dx0 - 0.7, 0.98, -4.34, 0.2, '#ffe4a8', 0.45, () => lampara.f);
  charco(k, eb, -2.45, MESADA + 0.005, -4.68, 2.4, 0.6, '#fff0d0', 0.38, () => cocina.f);
  charco(k, k.grupo, 4.2, 0.03, -2.45, 1.4, 2.6, '#fff0d0', 0.16, () => cocina.f);
  for (const [x, z, ry] of [[-2.3, -2.2, 0], [2.3, -2.15, 0], [0, 1.55, 0], [-2.2, 0.1, Math.PI / 2]] as const) {
    charco(k, k.grupo, x, MESA + 0.012, z, 0.6, 0.4, '#6fd0ff', 0.22, () => pantallas.f).rotation.z = ry;
  }
  halo(k, n, 1.0, 1.7, -4.8, 0.7, '#7aa8ff', 0.22, () => pantallas.f);
  halo(k, sb, dx0, 1.0, -4.6, 0.45, '#6fd0ff', 0.22, () => pantallas.f);
  halo(k, s, px, 2.5, -4.85, 0.3, '#38c76a', 0.45, () => cartel.f);
  halo(k, sb, 1.1, 0.98, -4.7, 0.16, '#ef7d57', 0.4, () => lavaLuz.f);

  // ---------------------------------------------------------------- golf y charla

  // Alfombra de golf a lo largo del ventanal, para dos: césped con franjas, línea de salida, hoyo con bandera y la
  // pelota que rueda cuando alguien patea. Es chata: se camina por encima.
  const GX = -4.1, GZ0 = 1.3, GZ1 = -1.9;
  const golf = k.pareja(k.grupo, 'golf', [-3.45, 0.95], [-3.45, 1.7], [GX, GZ0]);
  fino(k.caja(k.grupo, 0.62, 0.012, GZ0 - GZ1 + 0.6, new THREE.MeshLambertMaterial({ map: textura(8, 48, g => {
    for (let y = 0; y < 48; y++) { g.fillStyle = Math.floor(y / 4) % 2 ? '#4c9a54' : '#56a85c'; g.fillRect(0, y, 8, 1); }
    g.fillStyle = '#f4f4f4'; g.fillRect(1, 38, 6, 1);
  }) }), GX, 0.003, (GZ0 + GZ1) / 2));
  fino(k.cil(k.grupo, 0.05, 0.05, 0.004, NEGRO2, GX, 0.016, GZ1 + 0.1, 10));
  k.cil(k.grupo, 0.008, 0.008, 0.6, BLANCO, GX, 0.016, GZ1 + 0.1, 5).castShadow = false;
  const bandera = k.vivo(new THREE.Group()); bandera.position.set(GX, 0.5, GZ1 + 0.1); k.grupo.add(bandera);
  fino(k.caja(bandera, 0.006, 0.1, 0.16, ROJO, 0, 0, 0.08));
  mecer(k, [bandera], 0.2, 1.4, 'x');
  const pelota = k.vivo(fino(k.cil(k.grupo, 0.022, 0.022, 0.04, BLANCO, GX, 0.016, GZ0, 8)));
  // Frente a la pizarra, uno le explica algo al otro (que está a su derecha): escribe, se da vuelta y señala.
  k.pareja(n, 'pizarra', [-2.0, -4.45], [-1.22, -4.45], [-1.6, -4.95]);
  // Charla de pie entre los lockers y la puerta.
  k.pareja(k.grupo, 'charlar', [3.7, 3.05], [3.7, 3.8]);
  // En la cocina, uno le prepara un café al otro y brindan con las tazas.
  const cafePar = k.pareja(e, 'servir', [-2.5 + 0.42, -3.92], [-2.5 - 0.42, -3.92]);

  // Ping pong delante del corcho, para dos: tablero azul con líneas blancas, red, patas en A y la pelota, que va y
  // viene con los golpes (`PINGPONG`: el de la punta este saca). Está en la sala (no en la pared). Casi de medida real
  // (2,3 × 1,3; la reglamentaria es 2,74 × 1,53): una más chica, al lado de los personajes, se leía como mesa ratona.
  const TX = 0, TZ = 3.85, TL = 2.3, TW = 1.3, TY = 0.74;
  const ping = k.pareja(k.grupo, 'pingpong', [TX - TL / 2 - 0.45, TZ], [TX + TL / 2 + 0.45, TZ], [TX, TZ]);
  k.caja(k.grupo, TL, 0.03, TW, '#2f5d8a', TX, TY - 0.03, TZ);
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, TL, 0.004, 0.02, BLANCO, TX, TY, TZ + sz * (TW / 2 - 0.01)));
  for (const sx of [-1, 1]) fino(k.caja(k.grupo, 0.02, 0.004, TW, BLANCO, TX + sx * (TL / 2 - 0.01), TY, TZ));
  fino(k.caja(k.grupo, TL, 0.004, 0.01, BLANCO, TX, TY, TZ));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pata = k.caja(k.grupo, 0.05, TY - 0.03, 0.05, NEGRO, TX + sx * (TL / 2 - 0.3), 0, TZ + sz * (TW / 2 - 0.14)); pata.rotation.z = sx * 0.12;
  }
  k.caja(k.grupo, TL - 0.7, 0.05, 0.05, NEGRO, TX, 0.25, TZ);
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, 0.03, 0.17, 0.03, NEGRO, TX, TY, TZ + sz * (TW / 2 + 0.02)));
  fino(k.caja(k.grupo, 0.012, 0.12, TW + 0.04, k.mat('#f4f4f0'), TX, TY + 0.03, TZ));
  fino(k.caja(k.grupo, 0.016, 0.018, TW + 0.04, BLANCO, TX, TY + 0.15, TZ));
  const pelotita = k.vivo(fino(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), k.mat('#fff4e0', 0.4)))); k.grupo.add(pelotita);
  // Golpes cada medio ciclo, alternados; el primero, el de la punta este (puesto 2), que saca.
  const P = PINGPONG.periodo, PRIMERO = (PINGPONG.golpe - P / 2 + P) % P, PALETA = TL / 2 + 0.12, PIQUE = TL * 0.27;
  k.cada(({ t, mov, fin }) => {
    const desde = ping[0].desde, juegan = mov && !fin && ping[0].uso + ping[1].uso > 0 && desde !== undefined;
    pelotita.visible = juegan;
    if (!juegan) return;
    const tau = t - desde!, n = Math.floor((tau - PRIMERO) / (P / 2));
    if (n < 0) { pelotita.position.set(TX + PALETA, TY + 0.25 + 0.15 * Math.abs(Math.sin(tau * 5)), TZ + 0.1); return; } // la tira para sacar
    const dir = n % 2 ? 1 : -1, f = (tau - PRIMERO - n * (P / 2)) / (P / 2), x0 = -dir * PALETA, xp = dir * PIQUE, x1 = dir * PALETA;
    const z = 0.18 * Math.sin(n * 1.3), z1 = 0.18 * Math.sin((n + 1) * 1.3);
    // Hasta el pique en la mitad del otro (60 % del tiempo) y del pique a la paleta del otro.
    const x = f < 0.6 ? THREE.MathUtils.lerp(x0, xp, f / 0.6) : THREE.MathUtils.lerp(xp, x1, (f - 0.6) / 0.4);
    const y = f < 0.6 ? THREE.MathUtils.lerp(0.25, 0, f / 0.6) + Math.sin(Math.PI * f / 0.6) * 0.18 : Math.sin(Math.PI * (f - 0.6) / 0.4 * 0.5) * 0.25 + Math.sin(Math.PI * (f - 0.6) / 0.4) * 0.08;
    pelotita.position.set(TX + x, TY + 0.025 + y, TZ + THREE.MathUtils.lerp(z, z1, f));
  });

  // ---------------------------------------------------------------- vida

  mecer(k, suculenta, 0.04, 0.9);
  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    subida.t = vivo ? t : 5;
    // Código y gráficos que corren; la llamada cambia de quien habla cada pocos segundos.
    if (vivo) {
      texCodigo[0].offset.y = (t * 0.035) % 1; texCodigo[1].offset.y = (t * 0.05 + 0.3) % 1;
      texTabla.offset.y = (t * 0.02) % 1; texGrafico.offset.x = (t * 0.03) % 1;
      texLlamada.offset.y = 0.75 - Math.floor((t / 3.2) % 4) * 0.25;
    }
    (anillo).emissiveIntensity = fin ? 0.15 : vivo ? 0.9 + Math.max(0, Math.sin(t * 7) * Math.sin(t * 1.3)) * 1.2 : 1.4;
    (ledCamara.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? (Math.sin(t * 2) > -0.6 ? 2 : 0.3) : 1.6;
    (ledImp.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo && (t % 12) < 3 ? (Math.sin(t * 9) > 0 ? 2 : 0.3) : 1.4;
    (ledCafe.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? (cafe.uso + cafePar[0].uso ? (Math.sin(t * 12) > 0 ? 2 : 0.3) : 1.2 + Math.sin(t * 1.4) * 0.6) : 1.6;
    // La impresora saca una hoja cada doce segundos; con alguien al lado, una tras otra.
    const ciclo = vivo ? (fotocopia.uso ? (t % 1.4) / 1.2 : (t % 12) / 3) : 1;
    // Café: chorro de vapor y luz que parpadea mientras sirve.
    vaporFuerte.visible = vivo && cafe.uso + cafePar[0].uso > 0;
    // Golf: con los dos jugando, la pelota sale de la línea y rueda hasta el hoyo cada 1,8 s (patean por turnos).
    const tiro = vivo && golf[0].uso + golf[1].uso > 0 ? Math.min(1, ((t % 1.8) / 1.8) / 0.75) : 0;
    pelota.position.z = GZ0 + (GZ1 + 0.1 - GZ0) * (1 - (1 - tiro) * (1 - tiro));
    pelota.visible = tiro < 0.98;
    hoja.visible = ciclo < 1;
    hoja.position.z = 0.1 + Math.min(1, ciclo) * 0.2;
    hoja.position.y = 0.27 - Math.min(1, ciclo) * 0.025;
    aspas.rotation.z = vivo ? t * 14 : 0;
    burbujasLava.forEach((b, i) => { b.position.y = 0.92 + (vivo ? ((t * 0.08 + i * 0.5) % 1) * 0.16 : i * 0.08); b.scale.x = vivo ? 1 + Math.sin(t * 0.9 + i) * 0.25 : 1; });
  });

  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  detallesEnAsientos(k, 'oficina', ordenadas.map(l => ({ l, respaldo: [0.31, 0.3], mesa: [1.0, MESA] })));
  return k.sala('oficina', '#141b26', ordenadas);
}

/** Ficus de hoja grande en maceta de cemento; se mece apenas con el aire acondicionado. */
function ficus(k: Kit, padre: THREE.Object3D, x: number, z: number, semilla: number) {
  const r = azar(semilla * 131);
  k.cil(padre, 0.28, 0.22, 0.5, MACETA, x, 0, z, 10);
  fino(k.cil(padre, 0.26, 0.26, 0.03, '#3a2a20', x, 0.48, z, 10));
  k.cil(padre, 0.035, 0.05, 1.3, '#6b4a36', x, 0.5, z, 6);
  const ramas = [0, 1, 2, 3].map(i => {
    const g = new THREE.Group(); g.position.set(x, 0.9 + i * 0.25, z); g.rotation.y = i * 1.7; padre.add(g);
    for (let j = 0; j < 4; j++) {
      const a = j * 1.6 + r(), d = 0.12 + r() * 0.18;
      const hojaF = k.caja(g, 0.2, 0.26, 0.03, i % 2 ? VERDE_OSC : '#3f7a4c', Math.sin(a) * d, r() * 0.25, Math.cos(a) * d, a);
      hojaF.rotation.x = 0.5 + r() * 0.4;
    }
    return g;
  });
  mecer(k, ramas, 0.035, 0.4);
}
