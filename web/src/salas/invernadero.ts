// Invernadero: casa de vidrio y hierro sobre un zócalo de ladrillo, con una fuente de peces en el centro. Norte:
// gradas de macetas y monstera; en el rincón noreste, una silla colgante que se hamaca. Este: mesa de trasplante con luz de cultivo, pileta y banano. Sur: puerta
// de vidrio, reloj, farol, estante, limonero, una mesita de té y una cancha de bochas. Oeste: orquídeas, cantero de
// flores (ahí uno le muestra una planta a otro), ventilador, helecho en pedestal y rincón de cactus. Cada pared se arma en su marco local (cara interna en
// z = -5, la sala hacia +z), así lo alto baja con su pared en las cuatro rotaciones. El vidrio muestra el cielo de
// la hora; llueve a ratos sobre el vidrio, los nebulizadores rocían, hay polen de día y luciérnagas de noche.
import * as THREE from 'three';
import {
  Kit, Luces, azar, charco, circuloDeSillas, exterior, fino, halo, mecer, particulas, reloj, textura, vapor, ventana,
  type Lugar, type Sala,
} from './comun';
import { GIROS, bola, detallesEnAsientos, hoja, maceta, marcoDe, segmento, type Lado } from './piezas';

const HIERRO = '#3f6a5c', HIERRO_OSC = '#2c4d43', MADERA = '#9a6a42', MADERA_OSC = '#6a4630', MADERA_CLARA = '#c08a58';
const TERRACOTA = '#c0683f', TIERRA = '#4a3226', PIEDRA = '#b4b09c', PIEDRA_OSC = '#848676', LATON = '#d0a048', CABLE = '#2a2a2a';
const METAL = '#c8ccc8', METAL_OSC = '#8a9090', SACO = '#c0a070', FIBRA = '#8a6a40', ARENA = '#e0c890';
const VERDE = '#38b764', VERDE_OSC = '#24804a', VERDE_CLARO = '#a7f070', HOJA = '#5fae5a', SALVIA = '#8cc4a0', TEAL = '#257179', TALLO = '#5a7a40', CACTUS = '#4a9a68';
const CREMA = '#f4ead2', ROJO = '#d0465a', ROSA = '#f08ab0', LILA = '#b48ae0', AMARILLO = '#ffcd75', NARANJA = '#ef7d57', AZUL = '#3b5dc9', BLANCO = '#f4f4f4';
const MACETAS = [TERRACOTA, TERRACOTA, AZUL, CREMA, TEAL, TERRACOTA];
const FLORES = [ROJO, ROSA, AMARILLO, LILA, NARANJA];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const VANO = 9.5, MONTANTES = 8;
const montante = (i: number) => -VANO / 2 + (VANO * i) / MONTANTES;

/** Ladrillo de zócalo: una baldosa de 1 m de ancho por el alto del zócalo, con musgo en la hilada de abajo. */
function pintarLadrillo(g: CanvasRenderingContext2D) {
  const rr = azar(5);
  g.fillStyle = '#d6c6a8'; g.fillRect(0, 0, 32, 32);
  for (let f = 0; f < 8; f++) for (let x = f % 2 ? -4 : 0; x < 32; x += 8) {
    g.fillStyle = ['#a8523c', '#94462f', '#b8644a', '#86402e', '#a05a40'][Math.floor(rr() * 5)];
    g.fillRect(x + 1, f * 4 + 1, 7, 3);
    if (rr() < 0.3) { g.fillStyle = 'rgba(255,230,200,0.18)'; g.fillRect(x + 1, f * 4 + 1, 7, 1); }
  }
  for (let i = 0; i < 26; i++) { g.fillStyle = rr() < 0.5 ? '#5a8a40' : '#7aa850'; g.fillRect(Math.floor(rr() * 32), 26 + Math.floor(rr() * 6), 1 + Math.floor(rr() * 2), 1); }
}

export function invernadero(): Sala {
  const k = new Kit(), r = azar(2207);
  type P = THREE.Object3D;

  // ---------------------------------------------------------------- piezas

  // Plantas: cada una se arma sobre la tierra de su maceta.
  const helecho = (p: P, x: number, y: number, z: number, s = 1, color = VERDE) => {
    for (let i = 0; i < 10; i++) {
      const g = i * 0.63 + r() * 0.3, c = i % 3 ? color : VERDE_OSC;
      const a = hoja(k, p, x, y, z, 0.26 * s, 0.12 * s, c, 0.75 + (i % 2) * 0.3, g);
      hoja(k, p, a.x, a.y, a.z, 0.24 * s, 0.1 * s, c, -0.35 - r() * 0.3, g);
    }
  };
  const suculenta = (p: P, x: number, y: number, z: number, s = 1) => {
    for (let i = 0; i < 8; i++) hoja(k, p, x, y, z, 0.12 * s, 0.07 * s, SALVIA, 0.25, i * 0.785);
    for (let i = 0; i < 4; i++) hoja(k, p, x, y, z, 0.09 * s, 0.06 * s, VERDE_CLARO, 0.8, i * 1.57 + 0.4);
  };
  const cactus = (p: P, x: number, y: number, z: number, s = 1) => {
    const c = CACTUS;
    k.cil(p, 0.07 * s, 0.08 * s, 0.36 * s, c, x, y, z, 8);
    bola(k, p, x, y + 0.29 * s, z, 0.07 * s, c);
    segmento(k, p, V(x, y + 0.18 * s, z), V(x + 0.13 * s, y + 0.18 * s, z), 0.06 * s, c);
    k.cil(p, 0.035 * s, 0.04 * s, 0.16 * s, c, x + 0.13 * s, y + 0.16 * s, z, 6);
    fino(k.caja(p, 0.06 * s, 0.05 * s, 0.06 * s, ROSA, x, y + 0.43 * s, z));
  };
  const flores = (p: P, x: number, y: number, z: number, s = 1, color = ROJO) => {
    for (let i = 0; i < 7; i++) hoja(k, p, x, y, z, 0.14 * s, 0.11 * s, HOJA, 0.35 + (i % 2) * 0.3, i * 0.9);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r(), d = (0.03 + r() * 0.07) * s;
      fino(k.caja(p, 0.06 * s, 0.055 * s, 0.06 * s, i % 4 === 3 ? BLANCO : color, x + Math.sin(a) * d, y + (0.1 + r() * 0.08) * s, z + Math.cos(a) * d, a));
    }
  };
  const lengua = (p: P, x: number, y: number, z: number, s = 1) => {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, h = (0.32 + (i % 3) * 0.1) * s;
      const b = fino(k.caja(p, 0.07 * s, h, 0.015, i % 2 ? VERDE_OSC : HOJA, x + Math.sin(a) * 0.04 * s, y, z + Math.cos(a) * 0.04 * s, a));
      b.rotation.x = Math.cos(a) * 0.15; b.rotation.z = Math.sin(a) * 0.15;
    }
  };
  const orquidea = (p: P, x: number, y: number, z: number, s = 1, color = BLANCO) => {
    for (const g of [0.3, 3.4]) hoja(k, p, x, y, z, 0.17 * s, 0.09 * s, VERDE_OSC, 0.15, g);
    const b = V(x + 0.02, y + 0.3 * s, z), c = V(x + 0.15 * s, y + 0.36 * s, z + 0.02);
    segmento(k, p, V(x, y, z), b, 0.014, TALLO); segmento(k, p, b, c, 0.014, TALLO);
    for (let i = 0; i < 4; i++) fino(k.caja(p, 0.065 * s, 0.055 * s, 0.03, i ? color : ROSA, b.x + (c.x - b.x) * (i / 3), b.y + (c.y - b.y) * (i / 3) - 0.035, b.z + 0.015));
  };
  const surtido = (p: P, x: number, y: number, z: number, i: number, s = 1) => {
    const top = maceta(k, p, x, y, z, (0.09 + r() * 0.04) * s, (0.12 + r() * 0.07) * s, MACETAS[Math.floor(r() * MACETAS.length)]);
    const tipo = i % 7;
    if (tipo === 0) helecho(p, x, top, z, 0.85 * s);
    else if (tipo === 1) suculenta(p, x, top, z, s);
    else if (tipo === 2 || tipo === 6) flores(p, x, top, z, 0.9 * s, FLORES[Math.floor(r() * FLORES.length)]);
    else if (tipo === 3) cactus(p, x, top, z, 0.85 * s);
    else if (tipo === 4) orquidea(p, x, top, z, s, r() < 0.5 ? BLANCO : LILA);
    else lengua(p, x, top, z, 0.85 * s);
  };
  const plantines = (p: P, x: number, y: number, z: number, ancho = 0.5, fondo = 0.32) => {
    k.caja(p, ancho, 0.05, fondo, CABLE, x, y, z);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const px = x - ancho / 2 + (i + 0.5) * ancho / 5, pz = z - fondo / 2 + (j + 0.5) * fondo / 3;
      fino(k.caja(p, 0.02, 0.05, 0.02, TALLO, px, y + 0.05, pz));
      fino(k.caja(p, 0.07, 0.014, 0.035, VERDE_CLARO, px, y + 0.1, pz, (i + j) * 0.7));
    }
  };
  /** Maceta colgante con cadenas y tiras que caen. El grupo pivota en el gancho. */
  const colgante = (p: P, x: number, ytop: number, z: number, largo: number, color = HOJA) => {
    const g = new THREE.Group(); g.position.set(x, ytop, z); p.add(g);
    fino(k.caja(g, 0.015, largo, 0.015, CABLE, 0, -largo, 0));
    for (const a of [0, 2.1, 4.2]) fino(segmento(k, g, V(0, -largo, 0), V(Math.sin(a) * 0.18, -largo - 0.18, Math.cos(a) * 0.18), 0.012, CABLE));
    k.cil(g, 0.2, 0.13, 0.16, FIBRA, 0, -largo - 0.34, 0, 10);
    fino(k.cil(g, 0.19, 0.19, 0.02, TIERRA, 0, -largo - 0.2, 0, 10));
    helecho(g, 0, -largo - 0.18, 0, 0.7, color);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r() * 0.4;
      let px = Math.sin(a) * 0.19, pz = Math.cos(a) * 0.19, py = -largo - 0.22;
      for (let j = 0; j < 4 + (i % 3); j++) {
        hoja(k, g, px, py, pz, 0.11, 0.08, j % 2 ? color : VERDE_CLARO, -1.2, a + j);
        px += Math.sin(a) * 0.015; pz += Math.cos(a) * 0.015; py -= 0.09;
      }
    }
    return g;
  };
  const banano = (p: P, x: number, z: number) => {
    const top = maceta(k, p, x, 0, z, 0.3, 0.45, TERRACOTA);
    k.cil(p, 0.08, 0.1, 0.75, TALLO, x, top, z, 8);
    const copa = new THREE.Group(); copa.position.set(x, top + 0.7, z); p.add(copa);
    for (let i = 0; i < 6; i++) {
      const g = i * 1.1, inc = 0.5 + (i % 3) * 0.3;
      const base = hoja(k, copa, 0, 0, 0, 0.25, 0.05, TALLO, inc + 0.4, g);
      hoja(k, copa, base.x, base.y, base.z, 0.9 - (i % 2) * 0.2, 0.34, i % 2 ? VERDE : HOJA, inc - 0.25, g, true);
    }
    return copa;
  };
  const limonero = (p: P, x: number, z: number) => {
    k.caja(p, 0.62, 0.5, 0.62, MADERA, x, 0, z);
    for (const y of [0.16, 0.33]) fino(k.caja(p, 0.64, 0.025, 0.64, MADERA_OSC, x, y, z));
    fino(k.caja(p, 0.56, 0.02, 0.56, TIERRA, x, 0.5, z));
    k.cil(p, 0.04, 0.06, 0.75, MADERA_OSC, x, 0.5, z, 6);
    const copa = new THREE.Group(); copa.position.set(x, 1.2, z); p.add(copa);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.15, cx = Math.sin(a) * 0.24, cz = Math.cos(a) * 0.24, cy = (i % 2) * 0.18;
      bola(k, copa, cx, cy, cz, 0.24, i % 3 ? VERDE_OSC : HOJA, 0.85);
      for (let j = 0; j < 2; j++) {
        const b = j * 2.4 + a, e = 0.5 + j * 0.6;
        fino(bola(k, copa, cx + Math.sin(b) * 0.22, cy + 0.1 + Math.sin(e) * 0.12, cz + Math.cos(b) * 0.22, 0.045, AMARILLO));
      }
    }
    bola(k, copa, 0, 0.3, 0, 0.26, VERDE_OSC, 0.9);
    return copa;
  };
  const regadera = (p: P, x: number, y: number, z: number, giro: number, color = HIERRO) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = giro; p.add(g);
    k.cil(g, 0.1, 0.11, 0.2, color, 0, 0, 0, 10);
    segmento(k, g, V(0.08, 0.05, 0), V(0.3, 0.24, 0), 0.03, color);
    fino(k.cil(g, 0.035, 0.025, 0.04, LATON, 0.31, 0.22, 0, 8)).rotation.z = -0.9;
    segmento(k, g, V(-0.1, 0.18, 0), V(-0.02, 0.29, 0), 0.025, color);
    segmento(k, g, V(-0.02, 0.29, 0), V(0.06, 0.2, 0), 0.025, color);
    return g;
  };
  const farol = (p: P, x: number, y: number, z: number, vidrioFarol: THREE.Material) => {
    k.caja(p, 0.16, 0.03, 0.16, HIERRO_OSC, x, y, z);
    fino(k.caja(p, 0.12, 0.18, 0.12, vidrioFarol, x, y + 0.03, z));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fino(k.caja(p, 0.02, 0.18, 0.02, HIERRO_OSC, x + dx * 0.065, y + 0.03, z + dz * 0.065));
    fino(k.cil(p, 0.02, 0.11, 0.07, HIERRO_OSC, x, y + 0.21, z, 4));
    fino(k.caja(p, 0.012, 0.08, 0.06, HIERRO_OSC, x, y + 0.28, z));
  };

  // ---------------------------------------------------------------- piso y paredes

  // Adoquín de ladrillo en canasta, con musgo hacia los bordes, anillo de piedra alrededor de la fuente,
  // manchas húmedas, hojas caídas y una rejilla de desagüe.
  k.piso(textura(128, 128, g => {
    const rr = azar(77);
    const tonos = ['#a8583c', '#b8684a', '#985038', '#ae6448', '#8e4c36', '#c07454'];
    g.fillStyle = '#6e5644'; g.fillRect(0, 0, 128, 128);
    for (let cy = 0; cy < 16; cy++) for (let cx = 0; cx < 16; cx++) {
      const x = cx * 8, y = cy * 8, horizontal = (cx + cy) % 2 === 0;
      for (let i = 0; i < 2; i++) {
        g.fillStyle = tonos[Math.floor(rr() * tonos.length)];
        if (horizontal) g.fillRect(x, y + i * 4, 7, 3); else g.fillRect(x + i * 4, y, 3, 7);
        g.fillStyle = 'rgba(255,225,190,0.14)';
        if (horizontal) g.fillRect(x, y + i * 4, 7, 1); else g.fillRect(x + i * 4, y, 1, 7);
      }
    }
    for (let i = 0; i < 1400; i++) {
      const x = Math.floor(rr() * 128), y = Math.floor(rr() * 128);
      const borde = Math.max(Math.abs(x - 64), Math.abs(y - 64)) / 64;
      if (rr() < borde ** 3 * 1.3) { g.fillStyle = rr() < 0.5 ? '#56803e' : '#78a24c'; g.fillRect(x, y, 1 + (rr() < 0.3 ? 1 : 0), 1); }
    }
    // Anillo de lajas grises alrededor de la fuente.
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * Math.PI * 2 + 0.03, a1 = ((i + 1) / 14) * Math.PI * 2 - 0.03;
      g.fillStyle = ['#a8a494', '#9a9888', '#b4b0a0'][i % 3];
      g.beginPath(); g.arc(64, 64, 25, a0, a1); g.arc(64, 64, 17, a1, a0, true); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(60,40,30,0.22)';
    for (const [x, y, rx, ry] of [[20, 14, 9, 4], [110, 40, 5, 8], [96, 112, 10, 4], [12, 90, 4, 9], [64, 8, 12, 3]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#c8a040', '#8ab850', '#d07a40'][i % 3]; g.fillRect(Math.floor(rr() * 128), Math.floor(rr() * 128), 2, 1); }
    g.fillStyle = '#2a2a2a'; g.fillRect(104, 18, 8, 8);
    g.fillStyle = '#6a6a6a'; for (let i = 0; i < 4; i++) g.fillRect(105 + i * 2, 19, 1, 6);
  }), '#5a3a2c', 14);
  const m = k.muros('#8c4b3b', '#6e705e');
  const lados = { n: marcoDe(m.n, GIROS.n), e: marcoDe(m.e, GIROS.e), s: marcoDe(m.s, GIROS.s), o: marcoDe(m.o, GIROS.o) };
  const suelo = { n: marcoDe(k.grupo, GIROS.n), e: marcoDe(k.grupo, GIROS.e), s: marcoDe(k.grupo, GIROS.s), o: marcoDe(k.grupo, GIROS.o) };
  const asientos = circuloDeSillas(k, HIERRO, '#e9a86a');

  // Vidrio del alero y la puerta: toma el color del cielo de la hora.
  const vidrio = new THREE.MeshLambertMaterial({ color: '#b1d6cf', emissive: '#b1d6cf', emissiveIntensity: 0.3 });
  const ladrillos = new Map<number, THREE.Material>();
  const ladrillo = (ancho: number) => {
    let mt = ladrillos.get(ancho);
    if (!mt) ladrillos.set(ancho, mt = new THREE.MeshLambertMaterial({ map: textura(32, 32, pintarLadrillo, [ancho, 1]) }));
    return mt;
  };
  const focos = k.mat('#ffe0a0', 1.5);
  const clima = { lluvia: 0, niebla: 0 };
  const halosGuirnalda: [THREE.Object3D, number, number, number][] = [];

  /** Lo que comparten las cuatro paredes: zócalo, vidrio con vista, alero, nebulizadores, enredaderas y guirnaldas. */
  function armazon(g: THREE.Group, lado: Lado) {
    const tramos = lado === 's' ? [[-5, -0.82], [0.82, 5]] : [[-5, 5]];
    for (const [a, b] of tramos) k.caja(g, b - a, 0.94, 0.12, ladrillo(Math.round(b - a)), (a + b) / 2, 0, -4.93);
    ventana(k, g, { x: 0, z: -4.99, giro: 0, base: 1.0, ancho: VANO, alto: 1.85, marco: HIERRO, paisaje: 'jardin', haz: lado === 'n' || lado === 'o' ? 0.75 : 0, hojas: [MONTANTES, 2] });
    k.caja(g, 10.44, 0.1, 0.3, HIERRO_OSC, 0, 2.92, -5.04);
    // Alero de vidrio inclinado con sus cabios: sugiere el techo sin tapar la sala. Las puntas van cortadas
    // a 45°, así los cuatro aleros se juntan en las esquinas sobre una limatesa en vez de cruzarse.
    const plano = new THREE.BoxGeometry(1, 0.04, 1.0), pos = plano.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, Math.sign(pos.getX(i)) * (5.01 - (pos.getZ(i) + 0.5) * 0.915));
    plano.computeVertexNormals();
    const alero = new THREE.Mesh(plano, vidrio);
    alero.position.set(0, 3.2, -4.55); alero.rotation.x = -0.42; alero.receiveShadow = true; g.add(alero);
    for (let i = 1; i < MONTANTES; i++) { const c = fino(k.caja(g, 0.05, 0.07, 1.06, HIERRO, montante(i), 0, -4.55)); c.position.y = 3.16; c.rotation.x = -0.42; }
    fino(k.caja(g, 8.2, 0.07, 0.07, HIERRO, 0, 3.33, -4.08));
    fino(segmento(k, g, V(5.02, 2.95, -5.02), V(4.08, 3.37, -4.08), 0.07, HIERRO));
    // Caño de nebulizadores.
    const cano = fino(k.cil(g, 0.025, 0.025, 9.4, METAL, 0, 0, -4.72, 6));
    cano.rotation.z = Math.PI / 2; cano.position.y = 2.88;
    for (let i = 0; i < 8; i++) fino(k.caja(g, 0.035, 0.06, 0.035, METAL_OSC, -3.5 + i, 2.8, -4.72));
    // Enredaderas que trepan dos montantes y siguen por el dintel.
    const trepa = lado === 'n' || lado === 's' ? [2, 6] : [1, 5];
    for (const i of trepa) {
      const x = montante(i);
      for (let y = 1.05, j = 0; y < 2.8; y += 0.1, j++) hoja(k, g, x, y, -4.9, 0.13, 0.09, j % 3 ? VERDE : HOJA, 0.4, j % 2 ? 1.25 : -1.25);
      for (let xx = x, j = 0; xx < x + 1.5; xx += 0.11, j++) hoja(k, g, xx, 2.82, -4.88, 0.13 - j * 0.004, 0.09, j % 2 ? VERDE_OSC : VERDE, -0.9 - (j % 3) * 0.2, j % 2 ? 0.6 : -0.6);
    }
    // Gotas que bajan por el vidrio y rocío de los nebulizadores.
    particulas(k, g, 34, {
      color: '#e4f6ff', tam: 0.032, vida: 2.4, brillo: true,
      densidad: () => clima.lluvia,
      pos: (q, u, _t, out) => out.set((q[0] - 0.5) * 9.2 + Math.sin(u * 9 + q[1] * 6) * 0.02, 2.8 - Math.pow(u, 1.6) * 1.75, -4.93),
    });
    particulas(k, g, 30, {
      color: '#eef8ff', tam: 0.05, vida: 2.8, brillo: true,
      densidad: () => clima.niebla,
      pos: (q, u, _t, out) => out.set(-3.5 + Math.floor(q[0] * 8) + (q[1] - 0.5) * u * 0.9, 2.78 - u * 0.75 - q[2] * 0.2, -4.72 + u * (0.35 + q[2] * 0.45)),
    });
    // Dos tiras de focos desde el alero hasta el centro, con su comba.
    for (const x0 of [-2.6, 2.6]) {
      const a = V(x0, 3.3, -4.08), b = V(0, 3.14, 0);
      const punto = (t: number) => a.clone().lerp(b, t).add(V(0, -0.42 * Math.sin(Math.PI * t), 0));
      for (let i = 0; i < 10; i++) fino(segmento(k, g, punto(i / 10), punto((i + 1) / 10), 0.012, CABLE));
      for (let i = 1; i <= 5; i++) {
        const q = punto(i / 6.2);
        fino(k.cil(g, 0.012, 0.012, 0.05, CABLE, q.x, q.y - 0.05, q.z, 4));
        bola(k, g, q.x, q.y - 0.12, q.z, 0.042, focos, 1.2).castShadow = false;
        if (i % 2) halosGuirnalda.push([g, q.x, q.y - 0.08, q.z]); // halo en focos alternados: cada uno es un draw call
      }
    }
  }
  for (const lado of Object.keys(lados) as Lado[]) armazon(lados[lado], lado);
  const copas: THREE.Object3D[] = [], cestas: THREE.Object3D[] = [];

  // ---------------------------------------------------------------- norte: gradas, monstera y palmera

  {
    const g = lados.n;
    ([[0.5, -3.88], [0.78, -4.22], [1.06, -4.56]] as const).forEach(([y, z], f) => {
      k.caja(g, 4.1, 0.05, 0.33, MADERA, -1.2, y - 0.05, z);
      fino(k.caja(g, 4.1, 0.04, 0.03, HIERRO, -1.2, y - 0.09, z + 0.16));
      for (const x of [-3.2, -1.2, 0.8]) fino(k.caja(g, 0.05, y - 0.05, 0.05, HIERRO, x, 0, z + 0.12));
      let i = f * 3;
      for (let x = -3.0; x < 0.7; x += 0.36 + r() * 0.08) surtido(g, x, y, z + (r() - 0.5) * 0.06, i++);
    });
    for (let i = 0; i < 3; i++) k.cil(g, 0.12 - i * 0.005, 0.09, 0.14, TERRACOTA, -2.6, 0.1 * i, -4.35, 10);
    k.caja(g, 0.5, 0.36, 0.3, SACO, -0.6, 0, -4.4, 0.2);
    fino(k.caja(g, 0.3, 0.16, 0.31, CREMA, -0.6, 0.1, -4.4, 0.2));
    // Monstera grande en maceta crema.
    const top = maceta(k, g, 2.1, 0, -4.3, 0.26, 0.42, CREMA);
    for (let i = 0; i < 7; i++) {
      const gi = i * 0.9 + 0.3, inc = 0.9 - (i % 3) * 0.25;
      const tallo = hoja(k, g, 2.1, top, -4.3, 0.42 + (i % 2) * 0.15, 0.04, TALLO, inc + 0.3, gi);
      hoja(k, g, tallo.x, tallo.y, tallo.z, 0.42, 0.38, i % 2 ? VERDE_OSC : VERDE, inc - 0.5, gi, true);
    }
    for (const x of [1.05, 1.35, 3.05]) { const t = maceta(k, g, x, 1.0, -4.88, 0.06, 0.08, x > 3 ? AZUL : TERRACOTA); (x > 1.2 ? cactus : suculenta)(g, x, t, -4.88, 0.55); }
    k.punto(g, -1.2, -3.9, 'regar'); // las gradas de macetas
    cestas.push(colgante(g, -2.2, 3.26, -4.35, 0.75)); colgante(g, 1.4, 3.26, -4.35, 0.6, VERDE);
  }

  // ---------------------------------------------------------------- este: mesa de trasplante, pileta y banano

  const lila = k.mat('#ff9ae8', 1.6), llamaMesa = k.mat('#ffc870', 1.6);
  {
    const g = lados.e;
    for (let i = 0; i < 4; i++) k.caja(g, 3.0, 0.06, 0.17, i % 2 ? MADERA : MADERA_CLARA, -1.5, 0.8, -4.73 + i * 0.185);
    for (const x of [-2.92, -0.08]) for (const z of [-4.75, -4.17]) k.caja(g, 0.07, 0.8, 0.07, MADERA_OSC, x, 0, z);
    k.caja(g, 2.9, 0.04, 0.6, MADERA_OSC, -1.5, 0.2, -4.46);
    k.caja(g, 3.0, 0.25, 0.04, MADERA, -1.5, 0.86, -4.8);
    // Bandejas de plantines bajo la luz de cultivo, tierra con pala, macetas apiladas, guantes, sobres y taza.
    plantines(g, -2.35, 0.86, -4.45); plantines(g, -1.75, 0.86, -4.45);
    bola(k, g, -0.75, 0.86, -4.42, 0.22, TIERRA, 0.4);
    segmento(k, g, V(-0.7, 0.92, -4.4), V(-0.5, 1.1, -4.3), 0.03, METAL);
    segmento(k, g, V(-0.5, 1.1, -4.3), V(-0.42, 1.18, -4.26), 0.035, MADERA_OSC);
    for (let i = 0; i < 4; i++) k.cil(g, 0.1, 0.075, 0.12, TERRACOTA, -0.3, 0.86 + i * 0.05, -4.6, 10);
    for (const [x, ry] of [[-1.15, 0.3], [-1.05, -0.2]] as const) fino(k.caja(g, 0.1, 0.025, 0.17, AMARILLO, x, 0.86, -4.25, ry));
    for (const [i, c] of [ROJO, AZUL, NARANJA].entries()) fino(k.caja(g, 0.1, 0.012, 0.14, c, -1.35 + i * 0.07, 0.86 + i * 0.012, -4.6, 0.3 * i - 0.3));
    fino(k.cil(g, 0.045, 0.04, 0.09, BLANCO, -0.95, 0.86, -4.6, 8));
    vapor(k, g, -0.95, 0.97, -4.6, 4);
    farol(g, -2.85, 0.86, -4.6, llamaMesa);
    regadera(g, -1.0, 0.22, -4.5, 0.4);
    k.caja(g, 0.55, 0.42, 0.32, SACO, -2.3, 0.24, -4.5, -0.1);
    fino(k.caja(g, 0.3, 0.2, 0.33, VERDE, -2.3, 0.32, -4.5, -0.1));
    // Barra de luz de cultivo colgada del alero.
    k.caja(g, 1.3, 0.05, 0.14, METAL, -2.05, 1.6, -4.45);
    fino(k.caja(g, 1.2, 0.012, 0.09, lila, -2.05, 1.59, -4.45));
    for (const x of [-2.6, -1.5]) fino(k.caja(g, 0.01, 1.58, 0.01, CABLE, x, 1.65, -4.45));
    // Pileta de piedra con canilla que gotea y manguera en su rollo.
    for (const x of [1.2, 2.0]) k.caja(g, 0.2, 0.55, 0.45, ladrillo(1), x, 0, -4.62);
    k.caja(g, 1.1, 0.3, 0.52, PIEDRA, 1.6, 0.55, -4.62);
    fino(k.caja(g, 0.95, 0.012, 0.4, k.pulido('#5aa8b0', 90, '#ffffff'), 1.6, 0.85, -4.62));
    segmento(k, g, V(1.6, 0.9, -4.88), V(1.6, 1.18, -4.88), 0.04, LATON);
    segmento(k, g, V(1.6, 1.16, -4.88), V(1.6, 1.16, -4.62), 0.035, LATON);
    fino(k.cil(g, 0.02, 0.02, 0.06, LATON, 1.6, 1.1, -4.62, 6));
    fino(k.caja(g, 0.1, 0.02, 0.02, ROJO, 1.6, 1.22, -4.86));
    particulas(k, g, 3, {
      color: '#dff6ff', tam: 0.03, vida: 1.3, brillo: true,
      pos: (_q, u, _t, out) => out.set(1.6, 1.08 - u * u * 0.22, -4.62),
    });
    const rollo = k.cil(g, 0.24, 0.24, 0.08, VERDE_OSC, 2.75, 0, -4.82, 14); rollo.rotation.x = Math.PI / 2; rollo.position.y = 0.62;
    const eje = fino(k.cil(g, 0.06, 0.06, 0.1, HIERRO_OSC, 2.75, 0, -4.8, 8));
    eje.rotation.x = Math.PI / 2; eje.position.y = 0.62;
    for (const x of [-0.6, 2.95]) { const t = maceta(k, g, x, 1.0, -4.88, 0.06, 0.08, x > 0 ? CREMA : TERRACOTA); suculenta(g, x, t, -4.88, 0.55); }
    copas.push(banano(g, 4.0, -4.0));
    k.punto(g, -1.5, -4.46, 'manos'); // la mesa de trasplante
    cestas.push(colgante(g, 2.6, 3.26, -4.35, 0.85)); colgante(g, -0.3, 3.26, -4.35, 0.7, VERDE);
  }

  // ---------------------------------------------------------------- sur: puerta, estante, herramientas y limonero

  const llamaFarol = k.mat('#ffd080', 1.6);
  {
    const g = lados.s;
    for (const x of [-0.78, 0.78]) k.caja(g, 0.08, 2.35, 0.12, HIERRO_OSC, x, 0, -4.9);
    k.caja(g, 1.64, 0.1, 0.12, HIERRO_OSC, 0, 2.3, -4.9);
    for (const lado of [-1, 1]) {
      const x = lado * 0.37;
      k.caja(g, 0.7, 0.5, 0.05, HIERRO, x, 0.02, -4.88);
      fino(k.caja(g, 0.62, 1.66, 0.03, vidrio, x, 0.56, -4.89));
      for (const y of [0.52, 1.35, 2.22]) fino(k.caja(g, 0.7, 0.05, 0.06, HIERRO, x, y, -4.87));
      fino(k.caja(g, 0.04, 1.7, 0.06, HIERRO, x + lado * 0.33, 0.52, -4.87));
      fino(k.caja(g, 0.035, 0.16, 0.04, LATON, lado * 0.08, 1.0, -4.83));
    }
    reloj(k, g, 0, 2.6, -4.9, 0, 0.17, CREMA, HIERRO_OSC);
    // Farol de pared junto a la puerta.
    fino(k.caja(g, 0.04, 0.04, 0.22, HIERRO_OSC, 1.15, 2.05, -4.85));
    farol(g, 1.15, 1.72, -4.72, llamaFarol);
    // Estante de hierro y madera con macetas, bolsas y una radio vieja.
    for (const x of [-3.0, -1.8]) for (const z of [-4.86, -4.5]) fino(k.caja(g, 0.04, 1.7, 0.04, HIERRO_OSC, x, 0, z));
    [0.42, 0.95, 1.48].forEach((y, f) => {
      k.caja(g, 1.3, 0.04, 0.4, MADERA, -2.4, y, -4.68);
      if (f === 2) return;
      for (let i = 0; i < 3; i++) surtido(g, -2.85 + i * 0.42, y + 0.04, -4.68, f * 3 + i + 1, 0.9);
    });
    k.caja(g, 0.36, 0.22, 0.16, TERRACOTA, -2.75, 1.52, -4.7);
    fino(k.cil(g, 0.05, 0.05, 0.02, CREMA, -2.68, 1.6, -4.61, 10)).rotation.x = Math.PI / 2;
    fino(k.caja(g, 0.012, 0.18, 0.012, METAL, -2.62, 1.74, -4.72));
    for (let i = 0; i < 3; i++) k.caja(g, 0.42, 0.05, 0.3, [SACO, MADERA_CLARA, SACO][i], -2.1, 1.52 + i * 0.05, -4.68, i * 0.15);
    k.caja(g, 0.5, 0.36, 0.3, SACO, -2.4, 0, -4.66, -0.1);
    // Herramientas apoyadas en el zócalo: rastrillo, pala y escoba.
    for (const [x0, x1, cabeza] of [[2.0, 2.15, 'rastrillo'], [2.35, 2.45, 'pala'], [2.7, 2.78, 'escoba']] as const) {
      segmento(k, g, V(x0, 0.25, -4.62), V(x1, 1.55, -4.83), 0.035, MADERA_CLARA);
      if (cabeza === 'rastrillo') { fino(k.caja(g, 0.32, 0.04, 0.04, METAL_OSC, x0, 0.18, -4.6)); for (let i = 0; i < 6; i++) fino(k.caja(g, 0.015, 0.1, 0.015, METAL_OSC, x0 - 0.14 + i * 0.056, 0.08, -4.58)); }
      else if (cabeza === 'pala') fino(k.caja(g, 0.18, 0.26, 0.03, METAL_OSC, x0, 0, -4.6));
      else fino(k.caja(g, 0.24, 0.26, 0.08, SACO, x0, 0, -4.6));
    }
    for (const x of [-3.6, 3.0]) { const t = maceta(k, g, x, 1.0, -4.88, 0.06, 0.08, TERRACOTA); flores(g, x, t, -4.88, 0.5, x < 0 ? ROSA : AMARILLO); }
    copas.push(limonero(g, 4.0, -4.0));
    k.punto(g, 4.0, -4.0, 'oler');
    cestas.push(colgante(g, -1.5, 3.26, -4.35, 0.7, VERDE)); colgante(g, 2.8, 3.26, -4.35, 0.6);
    // Polillas alrededor del farol de noche.
    particulas(k, g, 6, {
      color: '#fff0c0', tam: 0.035, vida: 4, brillo: true, densidad: h => h.noche,
      pos: (q, _u, t, out) => out.set(1.15 + Math.sin(t * 2.3 + q[0] * 9) * 0.28, 1.85 + Math.sin(t * 3.1 + q[1] * 7) * 0.18, -4.5 + Math.cos(t * 2.7 + q[2] * 8) * 0.22),
    });
  }

  // ---------------------------------------------------------------- oeste: orquídeas, cantero, ventilador y cactus

  const rotor = k.vivo(new THREE.Group());
  {
    const g = lados.o;
    // Escalerita de orquídeas.
    k.punto(g, -2.45, -4.6, 'oler');
    for (const x of [-3.15, -1.75]) fino(k.caja(g, 0.04, 1.4, 0.04, HIERRO_OSC, x, 0, -4.55));
    [0.45, 0.85, 1.25].forEach((y, f) => {
      k.caja(g, 1.45, 0.035, 0.3, HIERRO, -2.45, y, -4.62);
      fino(k.caja(g, 1.45, 0.06, 0.015, HIERRO, -2.45, y + 0.03, -4.47));
      for (let i = 0; i < 3; i++) {
        const x = -2.95 + i * 0.5, t = maceta(k, g, x, y + 0.035, -4.62, 0.08, 0.13, f === 1 ? CREMA : BLANCO);
        (f === 2 && i === 1 ? helecho : orquidea)(g, x, t, -4.62, f === 2 && i === 1 ? 0.7 : 0.9, [BLANCO, LILA, ROSA][(i + f) % 3]);
      }
    });
    // Termómetro en un montante.
    const xt = montante(3);
    fino(k.caja(g, 0.09, 0.46, 0.02, BLANCO, xt, 1.3, -4.88));
    fino(k.caja(g, 0.016, 0.32, 0.025, ROJO, xt, 1.38, -4.87));
    fino(bola(k, g, xt, 1.31, -4.86, 0.025, ROJO));
    // Cantero elevado lleno de flores.
    k.caja(g, 2.3, 0.5, 0.58, MADERA, 0.2, 0, -4.52);
    for (const y of [0.16, 0.33]) fino(k.caja(g, 2.32, 0.025, 0.6, MADERA_OSC, 0.2, y, -4.52));
    fino(k.caja(g, 2.2, 0.02, 0.5, TIERRA, 0.2, 0.5, -4.52));
    for (let i = 0; i < 9; i++) {
      const x = -0.75 + i * 0.24, z = -4.52 + (i % 2 ? 0.1 : -0.1);
      if (i % 3 === 1) {
        for (const dz of [-0.06, 0.06]) {
          segmento(k, g, V(x, 0.5, z + dz), V(x, 0.78, z + dz), 0.014, TALLO);
          fino(k.cil(g, 0.045, 0.03, 0.08, FLORES[(i + (dz > 0 ? 1 : 0)) % 5], x, 0.76, z + dz, 6));
          hoja(k, g, x, 0.5, z + dz, 0.2, 0.06, HOJA, 1.1, dz * 10);
        }
      } else flores(g, x, 0.5, z, 1.05, FLORES[i % 5]);
    }
    // Ventilador de extracción en el vidrio: gira siempre que haya movimiento.
    const aro = k.cil(g, 0.36, 0.36, 0.1, HIERRO_OSC, 0.2, 0, -4.9, 16); aro.rotation.x = Math.PI / 2; aro.position.y = 2.25;
    const boca = fino(k.cil(g, 0.31, 0.31, 0.11, CABLE, 0.2, 0, -4.89, 16));
    boca.rotation.x = Math.PI / 2; boca.position.y = 2.25;
    rotor.position.set(0.2, 2.25, -4.82); g.add(rotor);
    for (let i = 0; i < 5; i++) { const pala = fino(k.caja(rotor, 0.11, 0.26, 0.012, METAL, 0, 0, 0)); pala.geometry.translate(0, 0.15, 0); pala.position.set(0, 0, 0); pala.rotation.z = (i / 5) * Math.PI * 2; }
    fino(k.cil(rotor, 0.05, 0.05, 0.03, LATON, 0, 0, 0, 8)).rotation.x = Math.PI / 2;
    k.fundir(rotor);
    // Helecho grande sobre un pedestal.
    k.cil(g, 0.14, 0.17, 0.7, PIEDRA, 2.4, 0, -4.4, 8);
    k.cil(g, 0.22, 0.22, 0.05, PIEDRA, 2.4, 0.7, -4.4, 8);
    helecho(g, 2.4, maceta(k, g, 2.4, 0.75, -4.4, 0.18, 0.22, TERRACOTA), -4.4, 1.6);
    // Rincón seco: cantero de arena con cactus, agave y piedras.
    k.caja(g, 1.35, 0.28, 1.35, PIEDRA_OSC, 4.05, 0, -4.05);
    fino(k.caja(g, 1.25, 0.02, 1.25, ARENA, 4.05, 0.28, -4.05));
        k.cil(g, 0.11, 0.12, 1.45, CACTUS, 4.15, 0.28, -4.2, 8);
    bola(k, g, 4.15, 1.63, -4.2, 0.11, CACTUS);
    for (const [lado, y0, alto] of [[-1, 0.8, 0.45], [1, 1.05, 0.35]] as const) {
      segmento(k, g, V(4.15, y0, -4.2), V(4.15 + lado * 0.24, y0, -4.2), 0.1, CACTUS);
      k.cil(g, 0.07, 0.08, alto, CACTUS, 4.15 + lado * 0.24, y0 - 0.04, -4.2, 8);
      bola(k, g, 4.15 + lado * 0.24, y0 + alto - 0.1, -4.2, 0.07, CACTUS);
    }
    fino(k.caja(g, 0.07, 0.06, 0.07, ROSA, 4.15, 1.84, -4.2));
    for (const [x, z, rad] of [[3.6, -3.65, 0.13], [4.45, -3.7, 0.1]] as const) { bola(k, g, x, 0.28, z, rad, CACTUS, 0.9); fino(k.caja(g, 0.05, 0.04, 0.05, AMARILLO, x, 0.28 + rad * 1.8, z)); }
    for (let i = 0; i < 8; i++) hoja(k, g, 3.65, 0.3, -4.5, 0.38, 0.08, SALVIA, 0.75, i * 0.785);
    for (const [x, z] of [[3.85, -3.55], [4.5, -4.5], [3.5, -4.15]]) fino(bola(k, g, x, 0.28, z, 0.06, PIEDRA, 0.6));
    cestas.push(colgante(g, 1.6, 3.26, -4.35, 0.65, VERDE)); colgante(g, -1.1, 3.26, -4.35, 0.7);
  }

  // ---------------------------------------------------------------- piso: cosas bajas entre las sillas y junto a las paredes

  {
    // Noreste: macetas vacías apiladas junto a la mesa de trasplante (el rincón es de la hamaca).
    const n = suelo.n;
    for (let i = 0; i < 4; i++) k.cil(n, 0.15, 0.11, 0.18, TERRACOTA, 4.5, i * 0.07, -3.2, 10);
    // Sureste: regadera verde y un helecho bajo.
    const e = suelo.e;
    regadera(e, 2.75, 0, -2.85, 2.2);
    helecho(e, 3.15, maceta(k, e, 3.15, 0, -3.3, 0.14, 0.2, TEAL), -3.3, 0.9);
    const manguera = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 5, 18), k.mat(VERDE_OSC));
    manguera.rotation.x = Math.PI / 2; manguera.position.set(2.2, 0.035, -4.1); manguera.castShadow = true; e.add(manguera);
    // Suroeste: enano de jardín y hongos; felpudo y botas junto a la puerta.
    const s = suelo.s;
    k.cil(s, 0.09, 0.1, 0.18, AZUL, 2.85, 0, -2.9, 8);
    bola(k, s, 2.85, 0.18, -2.9, 0.07, CREMA);
    fino(bola(k, s, 2.85, 0.2, -2.83, 0.06, BLANCO, 0.8));
    k.cil(s, 0.0, 0.09, 0.2, ROJO, 2.85, 0.3, -2.9, 8);
    for (const [x, z, c] of [[3.15, -3.15, ROJO], [3.3, -3.0, CREMA]] as const) { fino(k.cil(s, 0.015, 0.02, 0.06, CREMA, x, 0, z, 6)); fino(k.cil(s, 0.06, 0.02, 0.04, c, x, 0.06, z, 8)); }
    k.caja(s, 1.2, 0.025, 0.6, FIBRA, 0, 0, -4.45);
    fino(k.caja(s, 1.0, 0.026, 0.4, SACO, 0, 0, -4.45));
    for (const dx of [-0.07, 0.07]) { k.caja(s, 0.1, 0.3, 0.12, AMARILLO, 1.1 + dx, 0, -4.6); fino(k.caja(s, 0.1, 0.06, 0.22, AMARILLO, 1.1 + dx, 0, -4.55)); }
    // Noroeste: canasta con limones recién cosechados.
    const o = suelo.o;
    k.cil(o, 0.26, 0.2, 0.2, FIBRA, 2.9, 0, -2.95, 12);
    for (let i = 0; i < 7; i++) fino(bola(k, o, 2.9 + Math.sin(i * 0.9) * 0.13, 0.16 + (i === 6 ? 0.06 : 0), -2.95 + Math.cos(i * 0.9) * 0.13, 0.055, i % 3 ? AMARILLO : VERDE_CLARO));
    segmento(k, o, V(2.66, 0.2, -2.95), V(2.9, 0.42, -2.95), 0.025, FIBRA);
    segmento(k, o, V(2.9, 0.42, -2.95), V(3.14, 0.2, -2.95), 0.025, FIBRA);
  }

  // ---------------------------------------------------------------- centro: fuente con peces, nenúfares y rana

  k.cil(k.grupo, 1.3, 1.36, 0.28, PIEDRA_OSC, 0, 0, 0, 8);
  fino(k.cil(k.grupo, 1.16, 1.16, 0.01, '#2a5a52', 0, 0.28, 0, 8));
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    k.caja(k.grupo, 1.04, 0.1, 0.26, PIEDRA, Math.sin(a) * 1.2, 0.28, Math.cos(a) * 1.2, a);
  }
  const agua = new THREE.MeshPhongMaterial({ color: '#5ab0b0', emissive: '#1a4a50', shininess: 110, specular: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false });
  const lamina = k.efecto(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.02, 8), agua));
  lamina.position.y = 0.3; k.grupo.add(lamina);
  k.cil(k.grupo, 0.12, 0.16, 0.5, PIEDRA, 0, 0.3, 0, 8);
  k.cil(k.grupo, 0.42, 0.2, 0.14, PIEDRA, 0, 0.8, 0, 10);
  const aguaTaza = new THREE.MeshPhongMaterial({ color: '#8ad0d0', emissive: '#2a6a70', shininess: 110, specular: '#ffffff' });
  fino(k.cil(k.grupo, 0.36, 0.36, 0.015, aguaTaza, 0, 0.935, 0, 10));
  k.cil(k.grupo, 0.04, 0.06, 0.16, PIEDRA, 0, 0.94, 0, 8);
  bola(k, k.grupo, 0, 1.08, 0, 0.055, PIEDRA);
  particulas(k, k.grupo, 28, {
    color: '#dff6ff', tam: 0.035, vida: 0.9, brillo: true,
    pos: (q, u, _t, out) => { const a = q[0] * Math.PI * 2, rr = 0.42 + u * 0.07; out.set(Math.sin(a) * rr, 0.93 - u * u * 0.62, Math.cos(a) * rr); },
  });
  particulas(k, k.grupo, 10, {
    color: '#eafaff', tam: 0.03, vida: 1.1, brillo: true,
    pos: (q, u, _t, out) => { const a = q[0] * Math.PI * 2, rr = u * 0.3; out.set(Math.sin(a) * rr, 1.17 + Math.sin(u * Math.PI) * 0.16 - u * 0.22, Math.cos(a) * rr); },
  });
  const ondas = [0, 1, 2].map(() => {
    const mt = new THREE.MeshBasicMaterial({ color: '#cfeee8', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    const o = k.efecto(new THREE.Mesh(new THREE.TorusGeometry(1, 0.014, 4, 32), mt));
    o.rotation.x = Math.PI / 2; o.position.y = 0.316; k.grupo.add(o);
    return { o: k.vivo(o), mt };
  });
  // Nenúfares, una flor de loto y una rana que infla el buche.
  for (const [x, z, rad] of [[0.75, 0.35, 0.16], [-0.55, 0.7, 0.13], [-0.8, -0.3, 0.15], [0.3, -0.85, 0.12]] as const) fino(k.cil(k.grupo, rad, rad, 0.012, HOJA, x, 0.305, z, 10));
  for (let i = 0; i < 7; i++) hoja(k, k.grupo, 0.75, 0.32, 0.35, 0.12, 0.07, i % 2 ? ROSA : BLANCO, 0.7, i * 0.9);
  fino(bola(k, k.grupo, 0.75, 0.32, 0.35, 0.03, AMARILLO));
  const rana = new THREE.Group(); rana.position.set(-0.8, 0.317, -0.3); rana.rotation.y = 0.9; k.grupo.add(rana);
  k.caja(rana, 0.1, 0.05, 0.12, HOJA, 0, 0, 0);
  for (const dx of [-0.035, 0.035]) { fino(bola(k, rana, dx, 0.04, 0.04, 0.022, VERDE_CLARO)); fino(k.caja(rana, 0.012, 0.012, 0.01, '#1a1c2c', dx, 0.06, 0.06)); }
  for (const dx of [-0.06, 0.06]) fino(k.caja(rana, 0.03, 0.02, 0.07, VERDE_OSC, dx, 0, -0.02));
  const buche = k.vivo(fino(bola(k, rana, 0, 0.0, 0.055, 0.028, VERDE_CLARO)));
  const koi = [NARANJA, BLANCO, '#ffb040'].map((c, i) => {
    const g = k.vivo(new THREE.Group()); k.grupo.add(g);
    fino(k.caja(g, 0.07, 0.012, 0.18, k.plano(c), 0, 0, 0));
    fino(k.caja(g, 0.1, 0.01, 0.05, k.plano(c), 0, 0, -0.11));
    if (i === 1) fino(k.caja(g, 0.05, 0.013, 0.06, k.plano(NARANJA), 0, 0, 0.03));
    k.fundir(g);
    return g;
  });
  // Farolito que junta las guirnaldas sobre la fuente.
  fino(k.caja(k.grupo, 0.012, 0.7, 0.012, CABLE, 0, 3.1, 0));
  const aroGuirnalda = fino(k.cil(k.grupo, 0.12, 0.12, 0.025, LATON, 0, 3.1, 0, 10));
  aroGuirnalda.castShadow = false;

  // ---------------------------------------------------------------- té y bochas, junto a la pared sur

  // Mesita de té de hierro y madera, para dos: carpeta tejida, tetera, dos tazas, galletitas y un florerito. Los dos
  // brindan con las tazas (que dejan la mesa mientras tanto) y la tetera humea más.
  const TX = -2.55, TZ = 3.85, TY = 0.55;
  const te = k.pareja(k.grupo, 'brindar', [TX - 0.66, TZ], [TX + 0.66, TZ], [TX, TZ]);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; segmento(k, k.grupo, V(TX + Math.cos(a) * 0.08, TY, TZ + Math.sin(a) * 0.08), V(TX + Math.cos(a) * 0.24, 0, TZ + Math.sin(a) * 0.24), 0.03, HIERRO_OSC); }
  fino(k.cil(k.grupo, 0.17, 0.17, 0.015, HIERRO_OSC, TX, 0.2, TZ, 10));
  k.cil(k.grupo, 0.32, 0.32, 0.035, k.pulido(MADERA_CLARA, 40), TX, TY, TZ, 16);
  fino(k.cil(k.grupo, 0.24, 0.24, 0.004, CREMA, TX, TY + 0.035, TZ, 14));
  bola(k, k.grupo, TX, TY + 0.04, TZ - 0.05, 0.075, TEAL, 0.85);
  fino(k.cil(k.grupo, 0.025, 0.02, 0.03, TEAL, TX, TY + 0.165, TZ - 0.05, 8));
  segmento(k, k.grupo, V(TX + 0.06, TY + 0.08, TZ - 0.05), V(TX + 0.14, TY + 0.14, TZ - 0.05), 0.025, TEAL);
  const asa = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 4, 10), k.mat(TEAL)); asa.position.set(TX - 0.075, TY + 0.11, TZ - 0.05); k.grupo.add(asa);
  const tazas = k.vivo(new THREE.Group()); k.grupo.add(tazas);
  for (const dx of [-0.17, 0.17]) {
    fino(k.cil(tazas, 0.06, 0.06, 0.008, BLANCO, TX + dx, TY + 0.04, TZ + 0.08, 10));
    fino(k.cil(tazas, 0.035, 0.03, 0.05, BLANCO, TX + dx, TY + 0.048, TZ + 0.08, 10));
  }
  k.fundir(tazas);
  fino(k.cil(k.grupo, 0.07, 0.07, 0.008, CREMA, TX + 0.02, TY + 0.04, TZ + 0.2, 10));
  for (let i = 0; i < 4; i++) fino(k.cil(k.grupo, 0.022, 0.022, 0.01, MADERA_CLARA, TX + 0.02 + Math.cos(i * 1.6) * 0.035, TY + 0.05, TZ + 0.2 + Math.sin(i * 1.6) * 0.035, 8));
  fino(k.cil(k.grupo, 0.025, 0.03, 0.08, AZUL, TX - 0.18, TY + 0.04, TZ - 0.15, 8));
  fino(bola(k, k.grupo, TX - 0.18, TY + 0.14, TZ - 0.15, 0.03, ROSA));
  vapor(k, k.grupo, TX + 0.15, TY + 0.15, TZ - 0.05, 5);

  // Cancha de bochas a lo largo de la pared sur, para dos: piso de arena con borde de madera, el bochín y cuatro
  // bochas. Los dos tiran desde la punta oeste, por turnos; las bochas vuelan, ruedan y quedan junto al bochín.
  const BX0 = -0.4, BX1 = 2.6, BZ = 3.86, BW = 0.6;
  const bochas = k.pareja(k.grupo, 'bochas', [BX0 - 0.45, BZ - 0.26], [BX0 - 0.45, BZ + 0.26], [BX1 - 0.35, BZ]);
  fino(k.caja(k.grupo, BX1 - BX0, 0.01, BW, new THREE.MeshLambertMaterial({ map: textura(30, 6, g => {
    const rr = azar(41);
    for (let i = 0; i < 180; i++) { g.fillStyle = ['#e0c890', '#d4b880', '#e8d4a0', '#c8ac78'][Math.floor(rr() * 4)]; g.fillRect(i % 30, Math.floor(i / 30), 1, 1); }
  }) }), (BX0 + BX1) / 2, 0.003, BZ));
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, BX1 - BX0 + 0.06, 0.03, 0.03, MADERA, (BX0 + BX1) / 2, 0.003, BZ + sz * (BW / 2 + 0.015)));
  fino(k.caja(k.grupo, 0.03, 0.03, BW, MADERA, BX1 + 0.015, 0.003, BZ));
  fino(bola(k, k.grupo, BX1 - 0.35, 0.013, BZ, 0.022, k.mat('#ff7040', 0.3))); // el bochín
  // Las cuatro bochas en una sola malla (una llamada de dibujo): dos de acero y dos de bronce.
  const bolas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 8, 6), k.pulido('#ffffff', 70, '#ffffff'), 4);
  [METAL, LATON, METAL, LATON].forEach((c, i) => bolas.setColorAt(i, new THREE.Color(c)));
  bolas.receiveShadow = true; bolas.frustumCulled = false; k.grupo.add(bolas);
  const pos = new THREE.Vector3(), matriz = new THREE.Matrix4();
  const reposo = [[-0.12, 0.1], [0.1, -0.12], [0.16, 0.08], [-0.08, -0.14]];
  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    tazas.visible = !(vivo && te[0].uso + te[1].uso > 0); // las tazas están en las manos
    // Bochas: cada una sale 1,6 s después de la anterior, vuela, rueda y queda; después de las cuatro, de nuevo.
    const juegan = vivo && bochas[0].uso + bochas[1].uso > 0, v = t % 6.4;
    reposo.forEach(([dx, dz], i) => {
      const fx = BX1 - 0.35 + dx, fz = BZ + dz, u = (v - i * 1.6 - 0.8) / 0.9;
      if (!juegan) pos.set(fx, 0.05, fz);
      else if (u < 0) pos.set(BX0 - 0.35, -1, BZ); // todavía en la mano
      else {
        const k2 = Math.min(1, u), x0 = BX0 - 0.3, z0 = BZ + (i % 2 ? 0.26 : -0.26);
        pos.set(THREE.MathUtils.lerp(x0, fx, k2), 0.05 + Math.sin(Math.min(1, k2 * 1.25) * Math.PI) * 0.3 + (k2 < 0.8 ? 0.35 * (1 - k2 / 0.8) : 0), THREE.MathUtils.lerp(z0, fz, k2));
      }
      bolas.setMatrixAt(i, matriz.makeTranslation(pos.x, pos.y, pos.z));
    });
    bolas.instanceMatrix.needsUpdate = true;
  });

  // ---------------------------------------------------------------- mariposas, caracol, polen y luciérnagas

  const mariposas = ['#ef7d57', '#73b0f6'].map(c => {
    const g = k.vivo(new THREE.Group()); k.grupo.add(g);
    const alas = [-1, 1].map(lado => {
      const a = new THREE.Group(); a.position.x = lado * 0.012; g.add(a);
      fino(k.caja(a, 0.13, 0.012, 0.15, c, lado * 0.065, 0, 0.02));
      fino(k.caja(a, 0.09, 0.013, 0.08, c, lado * 0.05, 0, -0.07));
      k.fundir(a);
      return a;
    });
    fino(k.caja(g, 0.025, 0.03, 0.17, CABLE, 0, 0, 0));
    return { g, alas };
  });
  const caracol = k.vivo(new THREE.Group()); lados.n.add(caracol);
  fino(k.caja(caracol, 0.11, 0.025, 0.035, CREMA, 0, 0, 0));
  fino(bola(k, caracol, -0.01, 0.015, 0, 0.04, TERRACOTA));
  for (const dz of [-0.01, 0.01]) fino(k.caja(caracol, 0.008, 0.04, 0.008, CREMA, 0.05, 0.02, dz));
  k.fundir(caracol);
  particulas(k, k.grupo, 24, {
    color: '#ffe9a0', tam: 0.03, vida: 18, brillo: true,
    densidad: h => h.dia,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 7.5 + Math.sin(t * 0.3 + q[2] * 8) * 0.3, 0.5 + q[1] * 1.8 + Math.sin(t * 0.5 + q[0] * 9) * 0.15, (q[2] - 0.5) * 7.5 + u * 0.6),
  });
  particulas(k, k.grupo, 22, {
    color: '#c8ff70', tam: 0.05, vida: 6, brillo: true,
    densidad: h => h.noche,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 8.4 + Math.sin(t * 0.4 + q[2] * 8) * 0.5, 0.35 + q[1] * 1.9 + Math.sin(t * 0.9 + q[0] * 9) * 0.2, (q[2] - 0.5) * 8.4 + Math.cos(t * 0.35 + q[1] * 7) * 0.5 + u * 0.2),
  });
  mecer(k, copas, 0.025, 0.45);
  mecer(k, cestas, 0.05, 0.55, 'x');

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#f2fadc', '#7f9a72', 2.0], noche: ['#c8d2f4', '#7a8c78', 2.9], sol: { dir: [-7, 10, -5], i: 1.9, luna: 0.9 } });
  const guirnalda = luz.practica('#ffcf80', 5, -1.3, 2.7, -1.3, { alcance: 7.5, deDia: 0, parpadeo: 'vela', emisivos: [focos] });
  luz.practica('#ffcf80', 5, 1.3, 2.7, 1.3, { alcance: 7.5, deDia: 0, parpadeo: 'vela' });
  const cultivo = luz.practica('#ff70d8', 2.6, 4.45, 1.45, -2.05, { alcance: 3.2, deDia: 0.55, emisivos: [lila] });
  const mesa = luz.practica('#ffc870', 1.6, 4.6, 1.0, -2.85, { deDia: 0.05, parpadeo: 'vela', emisivos: [llamaMesa], falsa: true });
  const puerta = luz.practica('#ffc070', 2, -1.15, 1.8, 4.7, { deDia: 0.05, parpadeo: 'vela', emisivos: [llamaFarol], falsa: true });
  const estanque = luz.practica('#7ae0d0', 1, 0, 0.3, 0, { deDia: 0, falsa: true });
  for (const [g, x, y, z] of halosGuirnalda) halo(k, g, x, y, z, 0.26, '#ffd890', 0.6, () => guirnalda.f);
  charco(k, k.grupo, 0, 0.02, 0, 7.5, 7.5, '#ffcf80', 0.22, () => guirnalda.f);
  // De noche el vidrio devuelve la luz cálida de adentro.
  for (const g of Object.values(lados)) charco(k, g, 0, 1.95, -4.93, 9.4, 2.2, '#ffd8a0', 0.3, () => guirnalda.f).rotation.set(0, 0, 0);
  charco(k, k.grupo, 0, 0.322, 0, 2.3, 2.3, '#7ae0d0', 0.35, () => estanque.f);
  charco(k, lados.e, -2.05, 0.93, -4.45, 1.6, 0.8, '#ff80e0', 0.4, () => cultivo.f);
  charco(k, lados.e, -2.05, 0.04, -3.9, 2.0, 1.3, '#ff80e0', 0.2, () => cultivo.f);
  halo(k, lados.e, -2.05, 1.56, -4.45, 0.45, '#ff9ae8', 0.4, () => cultivo.f);
  charco(k, lados.e, -2.85, 0.935, -4.5, 0.9, 0.7, '#ffc870', 0.4, () => mesa.f);
  halo(k, lados.e, -2.85, 0.98, -4.6, 0.22, '#ffc870', 0.55, () => mesa.f);
  charco(k, lados.s, 1.15, 0.04, -4.3, 1.8, 1.5, '#ffc070', 0.3, () => puerta.f);
  halo(k, lados.s, 1.15, 1.82, -4.72, 0.3, '#ffd080', 0.55, () => puerta.f);

  // ---------------------------------------------------------------- vida

  const cielo = new THREE.Color(), tinte = new THREE.Color(TEAL);
  k.cada(({ t, mov, fin, hora }) => {
    const vivo = mov && !fin;
    const fuera = exterior(hora);
    vidrio.color.copy(fuera.horizonte).lerp(fuera.cielo, 0.5);
    vidrio.emissive.copy(vidrio.color);
    vidrio.emissiveIntensity = 0.3 + hora.dia * 0.15;
    cielo.copy(fuera.cielo).lerp(tinte, 0.55);
    agua.color.copy(cielo).offsetHSL(0, 0, 0.1);
    agua.emissive.copy(cielo).multiplyScalar(0.35 + hora.noche * 0.25);
    aguaTaza.color.copy(agua.color);
    // Chaparrón cada cinco minutos (empieza lloviendo) y rocío de los nebulizadores cada 45 s.
    clima.lluvia = vivo ? 0.2 + 0.8 * THREE.MathUtils.clamp(Math.sin(t * (Math.PI * 2) / 300 + 1.2) * 2, 0, 1) : 0.4;
    const fase = (t % 45) / 45;
    clima.niebla = vivo && fase < 0.18 ? Math.sin((Math.PI * fase) / 0.18) : 0;
    ondas.forEach(({ o, mt }, i) => {
      const f = vivo ? (t * 0.35 + i / 3) % 1 : 0.3 + i * 0.2;
      o.scale.setScalar(0.48 + f * 0.62);
      mt.opacity = 0.45 * (1 - f) * (fin ? 0.4 : 1);
    });
    koi.forEach((g, i) => {
      const sentido = i % 2 ? -1 : 1, a = (vivo ? t * (0.22 + i * 0.07) : 0) * sentido + i * 2.1, rad = 0.72 + Math.sin((vivo ? t * 0.4 : 0) + i) * 0.14;
      g.position.set(Math.sin(a) * rad, 0.289, Math.cos(a) * rad);
      g.rotation.y = Math.atan2(Math.cos(a) * sentido, -Math.sin(a) * sentido);
    });
    buche.scale.setScalar(vivo && Math.sin(t * 0.8) > 0.6 ? 1 + Math.abs(Math.sin(t * 9)) * 0.7 : 1);
    mariposas.forEach(({ g, alas }, i) => {
      g.visible = hora.dia > 0.3;
      const tt = vivo ? t * (0.3 + i * 0.07) + i * 3 : i * 3;
      if (i === 0) g.position.set(Math.sin(tt) * 1.6, 1.55 + Math.sin(tt * 2.1) * 0.25, Math.cos(tt) * 1.6);
      else g.position.set(-3.9 + Math.sin(tt * 1.3) * 0.5, 1.0 + Math.sin(tt * 2.6) * 0.2, 0.1 + Math.cos(tt) * 1.0);
      g.rotation.y = i === 0 ? Math.atan2(Math.cos(tt), -Math.sin(tt)) : Math.atan2(Math.cos(tt * 1.3) * 0.65, -Math.sin(tt));
      alas.forEach((a, j) => { a.rotation.z = (j ? 1 : -1) * (vivo ? Math.sin(t * 11 + i) * 0.75 : 0.35); });
    });
    rotor.rotation.z = vivo ? -t * 4 : 0.3;
    // El caracol recorre el alféizar norte de ida y vuelta en diez minutos.
    const u = vivo ? (t / 300) % 2 : 0.4, ida = u < 1;
    caracol.position.set(1.0 + (ida ? u : 2 - u) * 2.2, 1.0, -4.86);
    caracol.rotation.y = ida ? 0 : Math.PI;
  });

  // ---------------------------------------------------------------- planta para mostrar y hamaca

  // Junto al cantero, uno saca una maceta con flor y se la muestra al otro, que la huele.
  const [planta] = k.pareja(k.grupo, 'prestar', [-3.65, -0.6], [-3.65, 0.15]);
  planta.lleva = 'maceta';

  // Silla silla en el rincón noreste: un pie de hierro en C sostiene, sobre el asiento, un aro del que bajan tres
  // cuerdas al canasto (las cuerdas pasan por los costados, lejos de la cabeza de quien se sienta). El canasto se
  // hamaca como un péndulo; quien se sienta va con él (`Lugar.balanceo`). Sin movimiento, quieta.
  const HX = 3.45, HZ = -3.45, PIVOTE = 2.3, LARGO = 1.8, mira = new THREE.Vector2(-HX, -HZ).normalize();
  const atras = new THREE.Vector2(HX, HZ).addScaledVector(mira, -0.72);
  fino(k.cil(k.grupo, 0.32, 0.36, 0.04, HIERRO_OSC, atras.x, 0, atras.y, 12));
  const arco = (u: number) => { // del pie a la vertical del asiento, por arriba
    const a = Math.min(1, u * 1.6), b = Math.max(0, (u - 0.6) / 0.4);
    return V(THREE.MathUtils.lerp(atras.x, HX, b), 0.04 + a * (PIVOTE + 0.18 - 0.04) - b * b * 0.18, THREE.MathUtils.lerp(atras.y, HZ, b));
  };
  for (let i = 0; i < 12; i++) segmento(k, k.grupo, arco(i / 12), arco((i + 1) / 12), 0.06, HIERRO);
  const silla = k.vivo(new THREE.Group()); silla.position.set(HX, PIVOTE, HZ); silla.rotation.y = Math.atan2(mira.x, mira.y); k.grupo.add(silla);
  const vaiven = new THREE.Group(); silla.add(vaiven);
  const mimbre = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: textura(16, 8, g => {
    g.fillStyle = '#b88a50'; g.fillRect(0, 0, 16, 8);
    g.fillStyle = '#d8b070'; for (let y = 0; y < 8; y += 2) for (let x = (y / 2) % 2; x < 16; x += 2) g.fillRect(x, y, 1, 1);
  }, [6, 2]) });
  const ARO = -0.75, RIM = 0.46, SEAT = -LARGO;
  const rim = (a: number, y: number) => V(Math.sin(a) * RIM, y, Math.cos(a) * RIM);
  for (const a of [0, 2.1, 4.2]) segmento(k, vaiven, V(0, 0, 0), rim(a + 1.05, ARO), 0.02, MADERA_OSC); // del gancho al aro
  const aro = new THREE.Mesh(new THREE.TorusGeometry(RIM, 0.022, 4, 18), mimbre); aro.rotation.x = Math.PI / 2; aro.position.y = ARO; vaiven.add(aro);
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) segmento(k, vaiven, rim(a, ARO), rim(a, SEAT - 0.02), 0.022, MADERA_OSC); // costados y atrás
  const canasto = new THREE.Mesh(new THREE.CylinderGeometry(RIM, RIM * 0.82, 0.14, 14), mimbre); canasto.position.y = SEAT - 0.1; vaiven.add(canasto);
  const respaldo = new THREE.Mesh(new THREE.CylinderGeometry(RIM, RIM, 0.32, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), mimbre); respaldo.position.y = SEAT + 0.13; vaiven.add(respaldo);
  const almohadon = k.cil(vaiven, RIM * 0.9, RIM * 0.9, 0.07, TEAL, 0, SEAT - 0.06, 0, 14); almohadon.castShadow = false;
  [aro, canasto, respaldo].forEach(m => { m.castShadow = true; m.receiveShadow = true; });
  k.fundir(vaiven);
  const hamaca: Lugar = { pos: V(HX, PIVOTE + SEAT, HZ), mira, frente: 0.3, balanceo: 0 };
  const sentado = k.sentarse(hamaca, ['contemplar', 'celular', 'dormitar', 'leer', 'beber']);
  let amplitud = 0;
  k.cada(({ t, dt, mov, fin }) => {
    // Vacía se mece apenas; con alguien, más. La amplitud cambia despacio: nunca salta.
    const meta = mov && !fin ? (sentado.uso > 0 ? 0.1 : 0.02) : 0;
    amplitud = mov ? amplitud + (meta - amplitud) * Math.min(1, dt * 0.7) : 0;
    const th = amplitud * Math.sin(t * Math.sqrt(9.8 / LARGO));
    vaiven.rotation.x = th;
    vaiven.updateWorldMatrix(true, false);
    vaiven.localToWorld(hamaca.pos.set(0, SEAT, 0));
    hamaca.balanceo = th;
  });

  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  detallesEnAsientos(k, 'invernadero', asientos.map(l => ({ l, respaldo: [0.4, 0.26] })));
  return k.sala('invernadero', '#172b24', asientos);
}
