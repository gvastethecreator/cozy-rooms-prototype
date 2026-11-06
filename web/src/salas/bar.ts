// Bar: bodegón de barrio. Barra larga con contrabarra espejada, botellas iluminadas, canillas de cerveza y heladera
// al norte; ventana a la calle, radiador, pizarra de tragos y rocola al este; puerta, reloj, percha y piano al sur;
// barriles, dardos (también de a dos), trofeos y una mesa alta al oeste; un flipper en el rincón noroeste, lugar
// para brindar en la punta oeste de la barra y una mesa de pool contra la pared sur (la mesa larga es más corta de ese
// lado para dejarle lugar). Cada pared se arma en su marco local (cara interna en z = -5, la sala hacia
// +z), así lo alto baja con su pared en las cuatro rotaciones.
import * as THREE from 'three';
import {
  ALTO, Kit, Luces, azar, charco, exterior, fino, halo, llamas, lugar, mecer, particulas, reloj, textura, vapor, ventana,
  type Lugar, type Sala,
} from './comun';
import { GIROS, detallesEnAsientos, letrero, marcoDe, pantalla } from './piezas';
import { POOL } from '../personajes3d/acciones';

const MADERA = '#8a5232', MADERA_OSC = '#5c3222', MADERA_CLARA = '#b8804c', LATON = '#d9a640', CREMA = '#f2dfb8';
const VINO = '#8f2f3a', ROJO = '#c4473f', VERDE = '#3f7a5a', VERDE_CLARO = '#6c9a72', NOCHE = '#2a1a20', ROSA = '#ff5aa0', AMBAR = '#f0a838';
const METAL = '#b8bcc4';

const lienzo = (w: number, h: number, pintar: (g: CanvasRenderingContext2D) => void) => new THREE.MeshLambertMaterial({ map: textura(w, h, pintar) });

export function bar(): Sala {
  const k = new Kit();
  const r = azar(2203);

  // ---------------------------------------------------------------- piso y paredes

  // Baldosas hidráulicas color pizarra con rosetas apagadas (fondo frío para que la mesa y los personajes resalten), juntas, alguna rajada y el gastado del paso
  // entre la puerta (sureste) y la barra (norte).
  k.piso(textura(160, 160, g => {
    const rr = azar(77);
    const cuarto = (cx: number, cy: number, sx: number, sy: number) => {
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) if (dx * dx + dy * dy <= 5) g.fillRect(cx + dx * sx, cy + dy * sy, 1, 1);
    };
    for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) {
      const x = i * 8, y = j * 8;
      g.fillStyle = ['#6e7488', '#686e82', '#72788c', '#6a7084'][Math.floor(rr() * 4)];
      g.fillRect(x, y, 8, 8);
      // Motivo de poco contraste: con el CRT un dibujo fuerte se vuelve ruido detrás de los personajes.
      g.fillStyle = rr() < 0.15 ? '#7a6e78' : '#80808e';
      cuarto(x, y, 1, 1); cuarto(x + 7, y, -1, 1); cuarto(x, y + 7, 1, -1); cuarto(x + 7, y + 7, -1, -1);
      g.fillStyle = '#8a8478'; g.fillRect(x + 3, y + 2, 2, 4); g.fillRect(x + 2, y + 3, 4, 2);
      g.fillStyle = 'rgba(40,40,56,0.3)'; g.fillRect(x, y + 7, 8, 1); g.fillRect(x + 7, y, 1, 8);
      if (rr() < 0.05) { g.fillStyle = 'rgba(70,40,30,0.55)'; for (let s = 0; s < 6; s++) g.fillRect(x + 1 + s, y + 1 + Math.floor(s * 0.8 + rr()), 1, 1); }
    }
    // Paso gastado de la puerta a la barra y manchas de vasos y zapatos frente a la barra.
    for (let s = 0; s < 260; s++) {
      const u = rr(), px = 134 - u * 70 + (rr() - 0.5) * 22, py = 158 - u * 130 + (rr() - 0.5) * 16;
      g.fillStyle = `rgba(150,130,110,${0.06 + rr() * 0.08})`; g.fillRect(px, py, 2 + rr() * 3, 2 + rr() * 2);
    }
    for (let s = 0; s < 40; s++) { g.fillStyle = 'rgba(60,50,50,0.18)'; g.beginPath(); g.arc(20 + rr() * 110, 14 + rr() * 12, 1 + rr() * 2.5, 0, Math.PI * 2); g.fill(); }
  }), '#4a2a20', 18);
  const m = k.muros('#8a4230', '#3e2218');
  const paredes = { n: marcoDe(m.n, GIROS.n), e: marcoDe(m.e, GIROS.e), s: marcoDe(m.s, GIROS.s), o: marcoDe(m.o, GIROS.o) };
  // Los mismos marcos en el piso: lo bajo que define la sala (la barra, la base del flipper y de la rocola, el piano,
  // los barriles) no baja con su pared; lo alto (espejo, estantes, cabezal, arco) sí.
  const suelo = { n: marcoDe(k.grupo, GIROS.n), e: marcoDe(k.grupo, GIROS.e), s: marcoDe(k.grupo, GIROS.s), o: marcoDe(k.grupo, GIROS.o) };

  // Ladrillo visto arriba (con hollín cerca del techo) sobre un friso de madera con paneles y pasamanos.
  const ladrillo = lienzo(32, 16, g => {
    const rr = azar(5);
    g.fillStyle = '#b88c6c'; g.fillRect(0, 0, 32, 16);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 32; x += 8) {
      g.fillStyle = ['#a8543c', '#9a4a34', '#b4603f', '#8e4430', '#a24e3a'][Math.floor(rr() * 5)];
      g.fillRect(x + 1, y + 1, 7, 3);
      if (rr() < 0.3) { g.fillStyle = 'rgba(255,220,180,0.18)'; g.fillRect(x + 2, y + 1, 3, 1); }
    }
  });
  if (ladrillo.map) { ladrillo.map.wrapS = ladrillo.map.wrapT = THREE.RepeatWrapping; ladrillo.map.repeat.set(6, 2.4); }
  for (const lado of Object.values(paredes)) {
    fino(k.caja(lado, 10, ALTO - 1.14, 0.02, ladrillo, 0, 1.14, -4.99)).receiveShadow = true;
    fino(k.caja(lado, 10, 1.1, 0.03, MADERA_OSC, 0, 0, -4.985));
    for (let x = -4.55; x < 4.6; x += 0.91) fino(k.caja(lado, 0.7, 0.66, 0.025, MADERA, x + 0.455, 0.26, -4.965));
    k.caja(lado, 10, 0.07, 0.08, MADERA_CLARA, 0, 1.08, -4.96);
  }

  // ---------------------------------------------------------------- mesa larga y banquetas

  // La mesa larga va de z = -2,4 a 1,75: del lado sur le deja lugar al pool.
  const MZ0 = -0.325, MZH = 2.075;
  const tablero = (x: number, z: number, radio: number, h: number, y: number, mat: THREE.Material) => {
    const borde = new THREE.Shape();
    borde.moveTo(-x + radio, -z);
    borde.lineTo(x - radio, -z); borde.quadraticCurveTo(x, -z, x, -z + radio);
    borde.lineTo(x, z - radio); borde.quadraticCurveTo(x, z, x - radio, z);
    borde.lineTo(-x + radio, z); borde.quadraticCurveTo(-x, z, -x, z - radio);
    borde.lineTo(-x, -z + radio); borde.quadraticCurveTo(-x, -z, -x + radio, -z);
    const mesa = new THREE.Mesh(new THREE.ExtrudeGeometry(borde, { depth: h, bevelEnabled: false, curveSegments: 3 }), mat);
    mesa.rotation.x = -Math.PI / 2; mesa.position.set(0, y, MZ0);
    mesa.castShadow = mesa.receiveShadow = true;
    k.grupo.add(mesa);
  };
  tablero(2.85, MZH, 0.6, 0.1, 0.78, k.mat(MADERA_OSC));
  tablero(2.75, MZH - 0.1, 0.5, 0.04, 0.88, k.pulido('#b0703f', 60, '#7a6050'));
  for (const x of [-1.6, 1.6]) {
    k.cil(k.grupo, 0.1, 0.12, 0.78, NOCHE, x, 0, MZ0, 8);
    k.caja(k.grupo, 0.14, 0.05, 2.2, NOCHE, x, 0, MZ0);
  }
  // La sexta va en la punta, junto a la de la izquierda: en el medio de la barra quedaba encerrada entre sus vecinas,
  // la barra y la mesa, y no podía levantarse a caminar.
  const banquetas: Lugar[] = [];
  for (const [x, z] of [[-2.3, 2.55], [0, 2.55], [2.3, 2.55], [3.2, 0], [2.3, -3.2], [-3.2, -1.25], [-2.3, -3.2], [-3.2, 0]]) {
    k.cil(k.grupo, 0.32, 0.3, 0.1, VINO, x, 0.5, z, 12);
    fino(k.cil(k.grupo, 0.3, 0.3, 0.012, '#b04450', x, 0.6, z, 12));
    k.cil(k.grupo, 0.05, 0.05, 0.5, NOCHE, x, 0, z, 6);
    k.cil(k.grupo, 0.24, 0.26, 0.04, NOCHE, x, 0, z, 10);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 4, 14), k.mat(LATON));
    aro.rotation.x = Math.PI / 2; aro.position.set(x, 0.24, z); k.grupo.add(aro);
    // Las de las puntas miran a lo largo de la mesa; las de los costados, de frente.
    const punta = Math.abs(x) > 3;
    banquetas.push(lugar(x, 0.6, z, new THREE.Vector2(punta ? -Math.sign(x) : 0, punta ? 0 : -Math.sign(z))));
  }

  // Sobre la mesa: un trago distinto frente a cada banqueta, posavasos, vela en frasco, maní, cartas y menú.
  const Y = 0.92;
  const cerveza = k.mat('#e8a030', 0.25), espuma = k.mat('#fff4dc', 0.1), vidrio = k.mat('#d8ecec', 0.15), vinoTinto = k.mat('#9a2038', 0.15);
  const pintas: [number, number][] = [];
  banquetas.forEach(({ pos }, i) => {
    const punta = Math.abs(pos.x) > 3, x = punta ? Math.sign(pos.x) * 2.4 : pos.x * 0.92, z = punta ? pos.z + 0.2 : pos.z - Math.sign(pos.z) * 1.18;
    fino(k.cil(k.grupo, 0.08, 0.08, 0.008, [CREMA, ROJO, VERDE][i % 3], x, Y, z, 10));
    const tipo = i % 4;
    if (tipo === 0) { // pinta de rubia con espuma
      fino(k.cil(k.grupo, 0.05, 0.042, 0.15, cerveza, x, Y + 0.008, z, 10));
      fino(k.cil(k.grupo, 0.052, 0.05, 0.03, espuma, x, Y + 0.158, z, 10));
      pintas.push([x, z]);
    } else if (tipo === 1) { // copa de cóctel con cereza
      fino(k.cil(k.grupo, 0.04, 0.045, 0.008, vidrio, x, Y + 0.008, z, 8));
      fino(k.cil(k.grupo, 0.008, 0.008, 0.08, vidrio, x, Y + 0.016, z, 5));
      fino(k.cil(k.grupo, 0.075, 0.008, 0.07, k.mat('#ff7aa8', 0.35), x, Y + 0.096, z, 10));
      fino(k.caja(k.grupo, 0.025, 0.025, 0.025, ROJO, x + 0.03, Y + 0.17, z));
    } else if (tipo === 2) { // copa de tinto
      fino(k.cil(k.grupo, 0.04, 0.045, 0.008, vidrio, x, Y + 0.008, z, 8));
      fino(k.cil(k.grupo, 0.008, 0.008, 0.08, vidrio, x, Y + 0.016, z, 5));
      fino(k.cil(k.grupo, 0.05, 0.035, 0.08, vinoTinto, x, Y + 0.096, z, 10));
    } else { // whisky con hielo
      fino(k.cil(k.grupo, 0.05, 0.046, 0.085, k.mat('#d88a2a', 0.3), x, Y + 0.008, z, 10));
      for (const [dx, dz] of [[-0.015, 0.01], [0.018, -0.012]]) fino(k.caja(k.grupo, 0.03, 0.03, 0.03, '#f4fbff', x + dx, Y + 0.07, z + dz, dx * 20));
    }
  });
  // Vela en frasco rojo al centro.
  fino(k.cil(k.grupo, 0.07, 0.065, 0.11, k.mat(ROJO, 0.4), 0, Y, 0, 10));
  const llamaMesa = k.mat('#ffc060', 1.8);
  llamas(k, [fino(k.caja(k.grupo, 0.03, 0.06, 0.03, llamaMesa, 0, Y + 0.12, 0))], 0.06, 11);
  // Maní, mazo de cartas desparramado, menú en carpa y una botella con una flor.
  fino(k.cil(k.grupo, 0.13, 0.09, 0.06, '#d8c8a8', 0.6, Y, -0.45, 10));
  for (let i = 0; i < 7; i++) fino(k.caja(k.grupo, 0.035, 0.03, 0.025, '#c08a4a', 0.6 + Math.sin(i * 2.4) * 0.06, Y + 0.05, -0.45 + Math.cos(i * 2.4) * 0.06, i));
  for (let i = 0; i < 5; i++) fino(k.caja(k.grupo, 0.12, 0.006, 0.17, i === 4 ? ROJO : CREMA, -0.9 + i * 0.07 - (i === 4 ? 0.25 : 0), Y + i * 0.006, 0.55 + Math.sin(i) * 0.04, i * 0.35 - 0.4));
  for (const s of [-1, 1]) fino(k.caja(k.grupo, 0.18, 0.16, 0.012, CREMA, 0.7, Y, 0.55 + s * 0.035, 0)).rotation.x = s * 0.22;
  fino(k.caja(k.grupo, 0.14, 0.06, 0.015, ROJO, 0.7, Y + 0.08, 0.6));
  fino(k.cil(k.grupo, 0.04, 0.05, 0.2, k.mat('#3f8a52', 0.3), -0.55, Y, -0.35, 8));
  fino(k.cil(k.grupo, 0.014, 0.018, 0.08, k.mat('#3f8a52', 0.3), -0.55, Y + 0.2, -0.35, 6));
  const flor = new THREE.Group(); flor.position.set(-0.55, Y + 0.26, -0.35); k.grupo.add(flor);
  fino(k.caja(flor, 0.012, 0.16, 0.012, '#5c754d', 0, 0, 0));
  fino(k.caja(flor, 0.06, 0.05, 0.06, '#ffd36b', 0, 0.16, 0));
  mecer(k, [flor], 0.05, 0.6);

  // Dos lámparas colgantes esmaltadas, con su florón en el techo; se mecen apenas.
  const pantallaCuelga = k.mat('#fff0c8', 1.6);
  const lamparas = [-1.1, 1.1].map(lx => {
    const g = new THREE.Group(); g.position.set(lx, ALTO, 0);
    fino(k.cil(g, 0.08, 0.08, 0.03, '#3a2a24', 0, -0.03, 0, 10));
    fino(k.caja(g, 0.02, 1.05, 0.02, NOCHE, 0, -1.05, 0));
    k.cil(g, 0.07, 0.07, 0.08, LATON, 0, -1.12, 0, 8);
    k.cil(g, 0.08, 0.36, 0.22, VERDE, 0, -1.34, 0, 14);
    fino(k.cil(g, 0.3, 0.3, 0.02, CREMA, 0, -1.35, 0, 14));
    fino(k.caja(g, 0.13, 0.08, 0.13, pantallaCuelga, 0, -1.39, 0));
    k.grupo.add(g);
    return k.vivo(g);
  });

  // ---------------------------------------------------------------- norte: barra y contrabarra

  const n = paredes.n, nb = suelo.n, X0 = 0.4;
  // Mueble bajo de la contrabarra con puertas y heladera vidriada al este.
  k.caja(nb, 5.0, 0.9, 0.45, MADERA_OSC, -0.2, 0, -4.77);
  for (let i = 0; i < 6; i++) {
    const x = -2.7 + 0.415 + i * 0.83;
    fino(k.caja(nb, 0.7, 0.68, 0.02, MADERA, x, 0.11, -4.54));
    fino(k.caja(nb, 0.03, 0.12, 0.03, LATON, x + (i % 2 ? -0.28 : 0.28), 0.5, -4.52));
  }
  const frio = k.mat('#d8f0ff', 0.9);
  for (const dx of [-0.55, 0.55]) k.caja(nb, 0.05, 0.9, 0.45, METAL, 2.92 + dx, 0, -4.77);
  k.caja(nb, 1.15, 0.08, 0.45, METAL, 2.92, 0, -4.77);
  k.caja(nb, 1.15, 0.06, 0.45, METAL, 2.92, 0.84, -4.77);
  fino(k.caja(nb, 1.05, 0.76, 0.02, frio, 2.92, 0.08, -4.97));
  for (let f = 0; f < 2; f++) for (let i = 0; i < 7; i++) {
    const c = [VERDE, '#7a4a2a', '#c8a050'][(i + f) % 3];
    fino(k.cil(nb, 0.035, 0.04, 0.22, c, 2.5 + i * 0.14, 0.1 + f * 0.36, -4.82, 6));
    fino(k.caja(nb, 1.0, 0.02, 0.3, '#e8f0f4', 2.92, 0.08 + f * 0.36, -4.78));
  }
  const vidrioHeladera = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.72), new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.18, depthWrite: false })));
  vidrioHeladera.position.set(2.92, 0.44, -4.54); nb.add(vidrioHeladera);
  for (const x of [2.42, 2.92, 3.42]) fino(k.caja(nb, 0.04, 0.78, 0.03, METAL, x, 0.06, -4.54));
  k.caja(nb, 6.3, 0.05, 0.5, k.pulido(MADERA_CLARA, 40), X0, 0.9, -4.76);
  // Espejo con marco de bronce detrás de los estantes.
  const espejo = new THREE.MeshPhongMaterial({ color: '#7a8a98', shininess: 110, specular: '#ffffff' });
  fino(k.caja(n, 5.6, 1.36, 0.02, espejo, X0, 1.0, -4.985));
  for (const y of [0.97, 2.36]) k.caja(n, 5.76, 0.06, 0.05, LATON, X0, y, -4.97);
  for (const x of [X0 - 2.85, X0 + 2.85]) k.caja(n, 0.06, 1.45, 0.05, LATON, x, 0.97, -4.97);
  // Tres estantes con ménsulas y una tira de luz ámbar debajo de cada uno.
  const tira = k.mat('#ffd890', 1.4);
  const vidrios = ['#e09030', '#3f8a52', '#d8ece4', '#9a2a3a', '#4a78c0', '#b06a2a', '#f0d060'].map(c => k.mat(c, 0.45));
  for (let f = 0; f < 3; f++) {
    const y = 1.12 + f * 0.42;
    k.caja(n, 5.5, 0.04, 0.26, MADERA_CLARA, X0, y, -4.86);
    for (const x of [X0 - 2.5, X0, X0 + 2.5]) fino(k.caja(n, 0.04, 0.1, 0.2, LATON, x, y - 0.1, -4.88));
    fino(k.caja(n, 5.4, 0.015, 0.02, tira, X0, y - 0.02, -4.74));
    let x = X0 - 2.6;
    while (x < X0 + 2.55) {
      const tipo = Math.floor(r() * 4), mat = vidrios[Math.floor(r() * vidrios.length)], yb = y + 0.04;
      let ancho = 0.1;
      if (tipo === 0) { // vino: cuerpo alto y cuello largo
        fino(k.cil(n, 0.045, 0.045, 0.2, mat, x, yb, -4.84, 8)); fino(k.cil(n, 0.015, 0.03, 0.1, mat, x, yb + 0.2, -4.84, 6));
        ancho = 0.09;
      } else if (tipo === 1) { // whisky: cuadrada con tapón
        fino(k.caja(n, 0.1, 0.18, 0.07, mat, x, yb, -4.84)); fino(k.cil(n, 0.018, 0.018, 0.05, mat, x, yb + 0.18, -4.84, 6));
        fino(k.cil(n, 0.022, 0.022, 0.02, MADERA_OSC, x, yb + 0.23, -4.84, 6));
        ancho = 0.1;
      } else if (tipo === 2) { // licor: alta y fina
        fino(k.cil(n, 0.035, 0.04, 0.27, mat, x, yb, -4.84, 8)); fino(k.cil(n, 0.012, 0.012, 0.05, mat, x, yb + 0.27, -4.84, 5));
        ancho = 0.08;
      } else { // redonda de aperitivo
        fino(k.cil(n, 0.06, 0.065, 0.13, mat, x, yb, -4.84, 10)); fino(k.cil(n, 0.02, 0.04, 0.06, mat, x, yb + 0.13, -4.84, 6));
        ancho = 0.13;
      }
      if (r() < 0.55) fino(k.caja(n, ancho * 0.7, 0.07, 0.01, r() < 0.5 ? CREMA : '#f4e8c8', x, yb + 0.04, -4.8));
      x += ancho + 0.035 + (r() < 0.08 ? 0.18 : 0);
    }
  }
  // Botellas de uso a mano en el borde de la contrabarra (delante del estante de abajo): con la pared baja, el bar
  // sigue teniendo sus botellas.
  for (let i = 0; i < 13; i++) {
    const x = X0 - 2.95 + i * 0.47 + Math.sin(i * 2.3) * 0.06, z = -4.62 + Math.cos(i * 1.7) * 0.04, mat = vidrios[(i * 3) % vidrios.length];
    if (i % 3 === 1) { fino(k.caja(nb, 0.09, 0.17, 0.07, mat, x, 0.95, z)); fino(k.cil(nb, 0.016, 0.016, 0.06, mat, x, 1.12, z, 6)); continue; }
    const alto = 0.19 + (i % 4) * 0.025;
    fino(k.cil(nb, 0.04, 0.045, alto, mat, x, 0.95, z, 8)); fino(k.cil(nb, 0.013, 0.028, 0.09, mat, x, 0.95 + alto, z, 6));
  }
  // Potus en una maceta sobre el estante de arriba, colgando hacia el espejo.
  fino(k.cil(n, 0.09, 0.07, 0.12, '#b07a4c', X0 + 2.55, 1.98, -4.84, 8));
  const potus = [0, 1, 2].map(i => {
    const p = new THREE.Group(); p.position.set(X0 + 2.5 + i * 0.07, 2.08, -4.8 + (i % 2) * 0.04); n.add(p);
    for (let j = 0; j < 4 + i * 2; j++) fino(k.caja(p, 0.07, 0.06, 0.03, j % 2 ? VERDE_CLARO : VERDE, Math.sin(j * 1.3) * 0.03, -0.06 - j * 0.09, 0));
    return p;
  });
  mecer(k, potus, 0.05, 0.5, 'x');
  // Letrero de neón sobre el espejo.
  const neon = k.mat(ROSA, 1.7);
  letrero(k, n, 'BAR', X0, 2.96, -4.93, 0.076, neon, NOCHE);
  // Chapa antigua de cerveza a la izquierda y fotos a la derecha.
  k.caja(n, 0.8, 0.6, 0.03, '#3a2418', -3.9, 1.45, -4.98);
  fino(k.caja(n, 0.72, 0.52, 0.035, lienzo(18, 13, g => {
    g.fillStyle = '#e8c070'; g.fillRect(0, 0, 18, 13);
    g.fillStyle = '#b13e53'; g.fillRect(0, 0, 18, 3); g.fillRect(0, 11, 18, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(6, 4, 6, 2);
    g.fillStyle = '#d88a2a'; g.fillRect(6, 6, 6, 5);
    g.fillStyle = '#5a3020'; g.fillRect(12, 7, 2, 1); g.fillRect(13, 7, 1, 3); g.fillRect(12, 9, 2, 1);
  }), -3.9, 1.49, -4.975));
  for (const [x, y, c] of [[4.15, 1.6, '#9fb7d8'], [4.55, 1.85, '#c9932f'], [4.3, 2.2, '#6c9a72']] as const) {
    k.caja(n, 0.3, 0.36, 0.03, MADERA_OSC, x, y, -4.98);
    fino(k.caja(n, 0.22, 0.28, 0.035, c, x, y + 0.04, -4.975));
  }

  // Barra: frente con paneles, apoyapiés de bronce y tapa lustrada.
  const ZB = -3.95;
  k.punto(nb, X0 + 3.2, ZB, 'beber'); // en la punta de la barra: el frente lo tapan las banquetas
  k.bebida = 'vaso';
  k.caja(nb, 6.4, 0.98, 0.5, MADERA_OSC, X0, 0, ZB);
  for (let i = 0; i < 7; i++) {
    const x = X0 - 3.2 + 0.457 * (2 * i + 1);
    fino(k.caja(nb, 0.76, 0.6, 0.02, MADERA, x, 0.24, ZB + 0.26));
    fino(k.caja(nb, 0.66, 0.5, 0.025, '#9a5e38', x, 0.29, ZB + 0.265));
  }
  const apoyapies = k.cil(nb, 0.025, 0.025, 6.2, LATON, X0, 0, ZB + 0.34, 8);
  apoyapies.rotation.z = Math.PI / 2; apoyapies.position.y = 0.2;
  for (let x = X0 - 3; x <= X0 + 3.05; x += 1.5) fino(k.caja(nb, 0.03, 0.03, 0.1, LATON, x, 0.19, ZB + 0.29));
  k.caja(nb, 6.55, 0.07, 0.66, k.pulido('#a8683f', 60, '#7a6050'), X0, 0.98, ZB + 0.02);
  const YB = 1.05;
  // Columna de canillas con tres manijas y bandeja de goteo; una pinta se sirve sola.
  const XC = 1.2, ZC = -4.12;
  k.cil(nb, 0.05, 0.06, 0.38, LATON, XC, YB, ZC, 10);
  k.caja(nb, 0.66, 0.08, 0.08, LATON, XC, YB + 0.33, ZC);
  k.caja(nb, 0.66, 0.03, 0.18, '#3a3a40', XC, YB, ZC + 0.02);
  const manijas = [NOCHE, CREMA, ROJO].map((c, i) => {
    const x = XC - 0.24 + i * 0.24;
    fino(k.caja(nb, 0.04, 0.07, 0.05, LATON, x, YB + 0.27, ZC + 0.05));
    const p = new THREE.Group(); p.position.set(x, YB + 0.41, ZC + 0.02); nb.add(p);
    fino(k.caja(p, 0.045, 0.18, 0.045, c, 0, 0, 0));
    return k.vivo(p);
  });
  const vaso = k.efecto(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.043, 0.16, 10), new THREE.MeshBasicMaterial({ color: '#e8f6f6', transparent: true, opacity: 0.28, depthWrite: false })));
  vaso.position.set(XC, YB + 0.11, ZC + 0.06); nb.add(k.vivo(vaso));
  const nivel = k.vivo(fino(k.cil(nb, 0.044, 0.04, 0.14, cerveza, XC, YB + 0.03, ZC + 0.06, 10)));
  const corona = k.vivo(fino(k.cil(nb, 0.046, 0.046, 0.025, espuma, XC, YB + 0.17, ZC + 0.06, 10)));
  const chorro = k.vivo(fino(k.caja(nb, 0.014, 0.12, 0.014, k.mat('#ffc050', 0.5), XC, YB + 0.13, ZC + 0.06)));
  // Caja registradora de bronce con visor verde.
  const XR = -2.2;
  k.caja(nb, 0.46, 0.22, 0.38, k.pulido('#b8863a', 50), XR, YB, -4.0);
  k.caja(nb, 0.46, 0.12, 0.2, '#8a6028', XR, YB + 0.22, -4.08).rotation.x = -0.35;
  for (let i = 0; i < 8; i++) fino(k.caja(nb, 0.035, 0.02, 0.035, CREMA, XR - 0.15 + (i % 4) * 0.1, YB + 0.28, -4.02 - Math.floor(i / 4) * 0.06));
  k.caja(nb, 0.2, 0.1, 0.06, '#8a6028', XR, YB + 0.34, -4.17);
  fino(k.caja(nb, 0.16, 0.06, 0.02, k.mat('#7aff9a', 1.0), XR, YB + 0.36, -4.13));
  // Limones, vasos boca abajo sobre la alfombrilla, coctelera, frasco de propinas y un café humeante.
  fino(k.cil(nb, 0.15, 0.1, 0.07, '#e8e0d0', -1.4, YB, -3.92, 10));
  for (let i = 0; i < 5; i++) fino(k.caja(nb, 0.06, 0.05, 0.05, i === 4 ? '#7ab03a' : '#f0d040', -1.4 + Math.sin(i * 1.3) * 0.06, YB + 0.06, -3.92 + Math.cos(i * 1.3) * 0.05, i));
  fino(k.caja(nb, 0.5, 0.012, 0.28, '#2a2a30', -0.6, YB, -3.95));
  for (let i = 0; i < 6; i++) fino(k.cil(nb, 0.042, 0.05, 0.11, vidrio, -0.78 + (i % 3) * 0.17, YB + 0.012, -4.02 + Math.floor(i / 3) * 0.13, 8));
  fino(k.cil(nb, 0.045, 0.04, 0.18, METAL, 0.25, YB, -3.88, 8));
  fino(k.cil(nb, 0.03, 0.045, 0.06, METAL, 0.25, YB + 0.18, -3.88, 8));
  fino(k.cil(nb, 0.02, 0.03, 0.05, METAL, 0.42, YB, -3.84, 6));
  fino(k.cil(nb, 0.06, 0.06, 0.13, vidrio, 2.3, YB, -3.9, 8));
  for (let i = 0; i < 3; i++) fino(k.caja(nb, 0.06, 0.03, 0.04, '#7ab07a', 2.3 + (i - 1) * 0.02, YB + 0.03 + i * 0.03, -3.9, i));
  fino(k.cil(nb, 0.07, 0.07, 0.01, CREMA, 3.2, YB, -3.85, 10));
  fino(k.cil(nb, 0.045, 0.038, 0.07, CREMA, 3.2, YB + 0.01, -3.85, 10));
  fino(k.caja(nb, 0.02, 0.04, 0.02, CREMA, 3.255, YB + 0.03, -3.85));
  vapor(k, nb, 3.2, YB + 0.1, -3.85, 4);
  fino(k.caja(nb, 0.5, 0.012, 0.16, CREMA, 3.0, YB, -4.18, 0.2));

  // Dos que brindan en la punta oeste de la barra, frente a frente, entre el flipper y la banqueta del norte: quedan
  // cerca de tres banquetas (en la punta este, lejos de todos, casi nunca se juntaban).
  k.pareja(n, 'brindar', [-3.05, -3.3], [-3.05, -2.6]);

  // Flipper en el rincón noroeste, entre los barriles y la punta de la barra: patas, mesa inclinada con el tablero
  // bajo el vidrio, hongos que se encienden, dos paletas, la bola y el cabezal con su dibujo y el puntaje. Más grande
  // que uno real y con el cabezal alto: desde la vista 1 queda lejos y de espaldas, y uno chico no se leía.
  const PX = -3.74, PZ0 = -3.5, PZ1 = -4.72, PW = 0.8, PL = PZ0 - PZ1;
  const flipper = k.punto(nb, PX, PZ0, 'pinball', 0.45);
  for (const sx of [-1, 1]) for (const [z, alto] of [[PZ0 - 0.06, 0.62], [PZ1 + 0.06, 0.68]] as const) {
    k.caja(nb, 0.05, alto, 0.05, NOCHE, PX + sx * (PW / 2 - 0.05), 0, z);
    fino(k.caja(nb, 0.09, 0.03, 0.09, METAL, PX + sx * (PW / 2 - 0.05), 0, z));
  }
  const mesaFlipper = new THREE.Group(); mesaFlipper.position.set(PX, 0.62, (PZ0 + PZ1) / 2); mesaFlipper.rotation.x = -0.1; nb.add(mesaFlipper);
  k.caja(mesaFlipper, PW, 0.24, PL, ROJO, 0, 0, 0);
  for (const sx of [-1, 1]) fino(k.caja(mesaFlipper, 0.02, 0.18, PL - 0.06, k.mat(AMBAR, 0.5), sx * (PW / 2 + 0.006), 0.03, 0));
  fino(k.caja(mesaFlipper, PW - 0.06, 0.012, PL - 0.06, new THREE.MeshLambertMaterial({ map: textura(20, 34, g => {
    g.fillStyle = '#1a2450'; g.fillRect(0, 0, 20, 34);
    g.fillStyle = '#2c3a78'; for (let y = 0; y < 34; y += 6) g.fillRect(0, y, 20, 3);
    g.fillStyle = '#ffcd75'; g.fillRect(2, 26, 1, 5); g.fillRect(17, 26, 1, 5); g.fillRect(3, 30, 4, 1); g.fillRect(13, 30, 4, 1);
    g.fillStyle = '#ff5aa0'; g.fillRect(4, 21, 2, 4); g.fillRect(14, 21, 2, 4);
    g.fillStyle = '#73eff7'; for (const [x, y] of [[4, 4], [9, 3], [15, 5], [9, 14]] as const) g.fillRect(x, y, 2, 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(18, 2, 1, 30);
  }) }), 0, 0.24, 0));
  const hongos = k.mat(ROSA, 0.4);
  for (const [x, z] of [[-0.12, -0.18], [0.12, -0.2], [0, -0.05]]) {
    fino(k.cil(mesaFlipper, 0.045, 0.05, 0.05, CREMA, x, 0.25, z, 10));
    fino(k.cil(mesaFlipper, 0.05, 0.05, 0.02, hongos, x, 0.3, z, 10));
  }
  const vidrioFlipper = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.04, PL - 0.04), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.12, depthWrite: false })));
  vidrioFlipper.rotation.x = -Math.PI / 2; vidrioFlipper.position.y = 0.33; mesaFlipper.add(vidrioFlipper);
  const paletas = [-1, 1].map(sx => {
    const g = new THREE.Group(); g.position.set(sx * 0.1, 0.27, PL / 2 - 0.16); mesaFlipper.add(k.vivo(g));
    fino(k.caja(g, 0.11, 0.025, 0.03, CREMA, -sx * 0.05, -0.012, 0));
    return g;
  });
  const bola = k.vivo(fino(k.cil(mesaFlipper, 0.022, 0.022, 0.03, k.pulido(METAL, 90, '#ffffff'), 0, 0.26, 0, 8)));
  for (const sx of [-1, 1]) fino(k.caja(mesaFlipper, 0.04, 0.04, 0.03, LATON, sx * 0.2, 0.06, PL / 2 + 0.01));
  k.caja(mesaFlipper, 0.12, 0.05, 0.04, LATON, 0.24, -0.05, PL / 2 + 0.02); // el lanzador
  // Cabezal: caja alta al fondo con el dibujo iluminado y el puntaje que sube mientras alguien juega.
  k.caja(n, PW, 0.08, 0.16, NOCHE, PX, 0.92, PZ1 + 0.08);
  k.caja(n, PW + 0.04, 1.0, 0.18, ROJO, PX, 1.0, PZ1 + 0.09);
  for (const sx of [-1, 1]) fino(k.caja(n, 0.025, 0.96, 0.03, k.mat(AMBAR, 0.5), PX + sx * (PW / 2 + 0.02), 1.02, PZ1 + 0.18));
  const lienzoCabezal = document.createElement('canvas'); lienzoCabezal.width = 24; lienzoCabezal.height = 28;
  const texCabezal = new THREE.CanvasTexture(lienzoCabezal);
  texCabezal.magFilter = texCabezal.minFilter = THREE.NearestFilter; texCabezal.colorSpace = THREE.SRGBColorSpace; texCabezal.generateMipmaps = false;
  const CIFRAS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const pintarCabezal = (puntos: number, destello: boolean) => {
    const g = lienzoCabezal.getContext('2d')!;
    g.fillStyle = '#2a1030'; g.fillRect(0, 0, 24, 28);
    g.fillStyle = destello ? '#ffcd75' : '#ff5aa0';
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 - Math.PI / 2; g.fillRect(Math.round(12 + Math.cos(a) * 6) - 1, Math.round(10 + Math.sin(a) * 6) - 1, 3, 3); }
    g.fillRect(10, 8, 5, 5);
    g.fillStyle = '#73eff7'; g.fillRect(2, 2, 2, 2); g.fillRect(20, 3, 2, 2); g.fillRect(3, 16, 1, 1); g.fillRect(20, 15, 1, 1);
    g.fillStyle = '#0a0a12'; g.fillRect(1, 20, 22, 7);
    String(puntos % 100000).padStart(5, '0').split('').forEach((d, i) => {
      [...CIFRAS[Number(d)]].forEach((b, j) => { if (b === '1') { g.fillStyle = '#ff8a3a'; g.fillRect(2 + i * 4 + (j % 3), 21 + Math.floor(j / 3), 1, 1); } });
    });
    texCabezal.needsUpdate = true;
  };
  const cabezal = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.06, 0.9), pantalla(texCabezal));
  cabezal.position.set(PX, 1.5, PZ1 + 0.185); n.add(cabezal);
  let puntaje = 31250;
  pintarCabezal(puntaje, false);
  // El cabezal tiñe la pared y el piso; más fuerte mientras alguien juega.
  halo(k, n, PX, 1.5, PZ1 + 0.4, 0.6, ROSA, 0.28, () => (flipper.uso ? 1 : 0.55));
  charco(k, nb, PX, 0.012, PZ0 + 0.1, 0.9, 0.9, ROSA, 0.2, () => (flipper.uso ? 1 : 0.5));

  // ---------------------------------------------------------------- este: ventana, radiador, pizarra y rocola

  const e = paredes.e, eb = suelo.e;
  ventana(k, e, { x: -2.4, z: -4.99, giro: 0, base: 1.2, ancho: 1.8, alto: 1.45, marco: '#4a2c1e', paisaje: 'ciudad', haz: 1.25, cortinas: VINO, hojas: [3, 2] });
  fino(k.cil(e, 0.07, 0.06, 0.1, '#b07a4c', -3.0, 1.2, -4.85, 8));
  const cactus = [0, 1].map(i => fino(k.caja(e, 0.05, 0.14 - i * 0.04, 0.05, VERDE_CLARO, -3.0 + i * 0.05, 1.3, -4.85)));
  mecer(k, cactus, 0.02, 0.5);
  fino(k.cil(e, 0.035, 0.04, 0.22, k.mat('#3f8a52', 0.3), -1.8, 1.2, -4.85, 6));
  // Radiador de fundición pintado de crema bajo la ventana.
  for (let i = 0; i < 11; i++) fino(k.caja(eb, 0.07, 0.6, 0.12, '#d8c8b0', -3.0 + i * 0.12, 0.2, -4.86));
  k.caja(eb, 1.36, 0.05, 0.14, '#c8b8a0', -2.4, 0.16, -4.86);
  k.caja(eb, 1.36, 0.05, 0.14, '#c8b8a0', -2.4, 0.8, -4.86);
  // Pizarra de tragos con marco y repisa de tizas.
  k.caja(e, 1.4, 1.05, 0.04, MADERA_OSC, 0.6, 1.35, -4.98);
  fino(k.caja(e, 1.28, 0.93, 0.045, lienzo(64, 46, g => {
    const rr = azar(9);
    g.fillStyle = '#26352e'; g.fillRect(0, 0, 64, 46);
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 12; i++) g.fillRect(rr() * 60, rr() * 42, 6 + rr() * 10, 3);
    g.fillStyle = '#f0ece0'; g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.fillText('DRINKS', 32, 10);
    g.fillRect(14, 12, 36, 1);
    for (let i = 0; i < 6; i++) {
      const y = 17 + i * 4.5;
      g.fillStyle = i % 2 ? '#f0ece0' : '#ffd890'; g.fillRect(5, y, 14 + rr() * 16, 1);
      g.fillStyle = '#f0ece0'; for (let x = 38; x < 52; x += 3) g.fillRect(x, y, 1, 1);
      g.fillStyle = '#ff9ac0'; g.fillRect(53, y, 6, 1);
    }
    g.strokeStyle = '#f0ece0'; g.beginPath(); g.moveTo(48, 38); g.lineTo(58, 38); g.lineTo(53, 42); g.closePath(); g.stroke();
    g.fillRect(53, 42, 1, 3);
  }), 0.6, 1.41, -4.975));
  k.caja(e, 1.3, 0.04, 0.08, MADERA_OSC, 0.6, 1.33, -4.94);
  for (const [x, c] of [[0.2, CREMA], [0.32, '#ff9ac0'], [0.9, '#ffd890']] as const) fino(k.caja(e, 0.07, 0.02, 0.02, c, x, 1.37, -4.93));
  // Rocola: mueble de madera con arco de luces que cambian, tubos de burbujas y un disco girando.
  const JX = 2.6, JZ = -4.68;
  k.punto(e, JX, JZ, 'manos');
  k.caja(e, 1.0, 1.1, 0.62, '#6a2c24', JX, 0, JZ);
  const arco = k.cil(e, 0.5, 0.5, 0.62, '#6a2c24', 0, 0, 0, 18); arco.rotation.x = Math.PI / 2; arco.position.set(JX, 1.1, JZ);
  const cromo = new THREE.MeshPhongMaterial({ color: '#d8dce4', shininess: 90, specular: '#ffffff' });
  const coloresRocola = [ROSA, AMBAR, '#5ee8e0', '#8aff7a'];
  const tubos = coloresRocola.map(c => k.mat(c, 1.2));
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const seg = fino(k.caja(e, 0.08, 0.16, 0.05, tubos[i % 4], JX + Math.cos(a) * 0.42, 1.1 + Math.sin(a) * 0.42, JZ + 0.3));
    seg.rotation.z = a - Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    fino(k.caja(e, 0.08, 1.0, 0.05, tubos[s < 0 ? 0 : 1], JX + s * 0.42, 0.1, JZ + 0.3));
    k.caja(e, 0.05, 1.12, 0.06, cromo, JX + s * 0.49, 0, JZ + 0.3);
  }
  fino(k.caja(e, 0.62, 0.34, 0.03, k.mat('#ffe0b0', 0.5), JX, 0.98, JZ + 0.31));
  const disco = k.vivo(new THREE.Group()); disco.position.set(JX, 1.15, JZ + 0.33); e.add(disco);
  const vinilo = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 16), k.mat('#141018'));
  vinilo.rotation.x = Math.PI / 2; vinilo.castShadow = false; disco.add(vinilo);
  const sello = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.012), k.mat(ROSA, 0.6));
  sello.position.set(0.03, 0, 0.004); disco.add(sello);
  for (let i = 0; i < 10; i++) fino(k.caja(e, 0.04, 0.025, 0.02, CREMA, JX - 0.23 + (i % 5) * 0.115, 0.8 + Math.floor(i / 5) * 0.06, JZ + 0.315));
  for (let i = 0; i < 6; i++) fino(k.caja(e, 0.6, 0.025, 0.02, '#3a1a18', JX, 0.18 + i * 0.08, JZ + 0.315));
  k.caja(e, 1.04, 0.06, 0.66, cromo, JX, 1.1, JZ);
  particulas(k, e, 12, {
    color: '#fff0d0', tam: 0.03, vida: 2.2, brillo: true,
    pos: (q, u, _t, out) => out.set(JX + (q[0] < 0.5 ? -0.42 : 0.42), 0.12 + u * 0.95, JZ + 0.33),
  });
  // Cartel de neón con un chopp sobre la rocola.
  const neonAmbar = k.mat('#ffc050', 1.6), neonBlanco = k.mat('#fff4dc', 1.4);
  k.caja(e, 0.62, 0.62, 0.03, NOCHE, JX, 2.05, -4.98);
  for (const [x, y, w, h, mat] of [[-0.14, 0.1, 0.03, 0.36, neonAmbar], [0.1, 0.1, 0.03, 0.36, neonAmbar], [-0.02, 0.1, 0.27, 0.03, neonAmbar], [-0.02, 0.43, 0.3, 0.03, neonBlanco], [-0.08, 0.47, 0.06, 0.06, neonBlanco], [0.04, 0.48, 0.07, 0.05, neonBlanco], [0.17, 0.2, 0.03, 0.18, neonAmbar], [0.15, 0.36, 0.06, 0.03, neonAmbar], [0.15, 0.2, 0.06, 0.03, neonAmbar]] as const)
    fino(k.caja(e, w, h, 0.03, mat, JX + x, 2.05 + y, -4.95));

  // ---------------------------------------------------------------- sur: puerta, reloj, percha, carteles y piano

  const s = paredes.s, sb = suelo.s;
  const XP = -3.3;
  k.caja(s, 1.3, 2.4, 0.08, '#4a2c1e', XP, 0, -4.97);
  k.caja(s, 1.08, 2.24, 0.06, MADERA, XP, 0, -4.92);
  fino(k.caja(s, 0.86, 0.8, 0.03, MADERA_CLARA, XP, 0.2, -4.88));
  const cieloPuerta = new THREE.MeshBasicMaterial();
  fino(k.caja(s, 0.8, 1.0, 0.02, cieloPuerta, XP, 1.1, -4.885));
  for (const x of [-0.13, 0.13]) fino(k.caja(s, 0.03, 1.0, 0.04, MADERA, XP + x, 1.1, -4.88));
  fino(k.caja(s, 0.8, 0.03, 0.04, MADERA, XP, 1.6, -4.88));
  fino(k.caja(s, 0.06, 0.3, 0.05, LATON, XP + 0.42, 0.95, -4.86));
  k.caja(sb, 1.1, 0.025, 0.6, '#5a3a2a', XP, 0, -4.55);
  const neonVerde = k.mat('#7affb0', 1.6);
  letrero(k, s, 'OPEN', XP, 1.95, -4.83, 0.04, neonVerde, '#1a1418');
  reloj(k, s, XP, 2.72, -4.99, 0, 0.2, CREMA, NOCHE);
  // Percha con abrigo, sombrero y una bufanda que se mece.
  fino(k.caja(s, 0.8, 0.07, 0.04, MADERA_OSC, -1.85, 1.78, -4.97));
  for (const dx of [-0.25, 0, 0.25]) fino(k.caja(s, 0.03, 0.03, 0.09, LATON, -1.85 + dx, 1.76, -4.91));
  k.caja(s, 0.36, 0.8, 0.14, '#46608a', -2.1, 0.98, -4.86);
  fino(k.cil(s, 0.15, 0.15, 0.02, '#3a2a24', -1.85, 1.82, -4.88, 12));
  fino(k.cil(s, 0.09, 0.1, 0.1, '#3a2a24', -1.85, 1.84, -4.88, 10));
  const bufanda = new THREE.Group(); bufanda.position.set(-1.6, 1.76, -4.88); s.add(bufanda);
  fino(k.caja(bufanda, 0.1, 0.62, 0.04, '#c9932f', 0, -0.62, 0));
  fino(k.caja(bufanda, 0.1, 0.03, 0.045, ROJO, 0, -0.45, 0));
  mecer(k, [bufanda], 0.05, 0.5, 'x');
  // Dos carteles de recitales enmarcados y un aplique entre ellos.
  const carteles: [number, number, THREE.Material][] = [
    [-0.45, 1.75, lienzo(10, 14, g => { g.fillStyle = '#ffcd75'; g.fillRect(0, 0, 10, 14); g.fillStyle = '#1a1c2c'; g.fillRect(4, 3, 2, 7); g.fillRect(3, 9, 4, 2); g.fillRect(6, 3, 2, 1); g.fillStyle = '#b13e53'; g.fillRect(1, 12, 8, 1); })],
    [0.75, 1.75, lienzo(10, 14, g => { g.fillStyle = '#29366f'; g.fillRect(0, 0, 10, 14); g.fillStyle = '#ef7d57'; g.beginPath(); g.arc(5, 5, 3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f4f4f4'; g.fillRect(1, 10, 8, 1); g.fillRect(2, 12, 6, 1); })],
  ];
  for (const [x, y, mat] of carteles) {
    k.caja(s, 0.62, 0.84, 0.03, '#2a1a20', x, y - 0.42, -4.98);
    fino(k.caja(s, 0.54, 0.76, 0.035, mat, x, y - 0.38, -4.975));
  }
  const aplique = k.mat('#ffd9a0', 1.2);
  fino(k.caja(s, 0.08, 0.14, 0.04, LATON, 0.15, 1.95, -4.98));
  fino(k.cil(s, 0.08, 0.12, 0.16, aplique, 0.15, 2.0, -4.86, 10));
  // Piano vertical con la tapa abierta, partitura, lámpara de banquero, foto y un whisky olvidado.
  const XPi = 2.5;
  const lustre = k.pulido('#3a2026', 70, '#8a7070');
  k.caja(sb, 1.5, 1.25, 0.5, lustre, XPi, 0, -4.73);
  k.caja(sb, 1.56, 0.05, 0.56, lustre, XPi, 1.25, -4.73);
  k.caja(sb, 1.46, 0.1, 0.26, lustre, XPi, 0.66, -4.36);
  fino(k.caja(sb, 1.36, 0.025, 0.15, lienzo(52, 4, g => {
    g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, 52, 4);
    g.fillStyle = '#1a1418'; for (let i = 0; i < 52; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) g.fillRect(i * 1 + 0.5, 0, 0.6, 2.4);
  }), XPi, 0.76, -4.33));
  for (const x of [-0.7, 0.7]) k.caja(sb, 0.06, 0.66, 0.3, lustre, XPi + x, 0, -4.35);
  fino(k.caja(sb, 0.5, 0.32, 0.02, CREMA, XPi, 0.96, -4.47)).rotation.x = -0.25;
  for (const x of [-0.08, 0, 0.08]) fino(k.caja(sb, 0.04, 0.03, 0.06, LATON, XPi + x, 0.04, -4.45));
  const bronce = '#c9932f', pantallaBanquero = k.mat('#7ad0a0', 1.1);
  fino(k.cil(sb, 0.08, 0.09, 0.03, bronce, XPi - 0.45, 1.3, -4.75, 10));
  fino(k.caja(sb, 0.025, 0.24, 0.025, bronce, XPi - 0.45, 1.33, -4.75));
  fino(k.caja(sb, 0.36, 0.1, 0.16, pantallaBanquero, XPi - 0.45, 1.55, -4.7)).rotation.x = 0.25;
  k.caja(sb, 0.26, 0.3, 0.03, MADERA_CLARA, XPi + 0.2, 1.3, -4.86).rotation.x = -0.12;
  fino(k.caja(sb, 0.2, 0.24, 0.035, '#9fb7d8', XPi + 0.2, 1.33, -4.855)).rotation.x = -0.12;
  fino(k.cil(sb, 0.045, 0.04, 0.08, k.mat('#d88a2a', 0.3), XPi + 0.5, 1.3, -4.62, 8));
  for (let i = 0; i < 3; i++) fino(k.caja(sb, 0.34, 0.012, 0.24, i === 1 ? CREMA : '#e8dcc4', XPi - 0.05 + i * 0.02, 1.3 + i * 0.012, -4.62, i * 0.1 - 0.1));

  // ---------------------------------------------------------------- pool, contra la pared sur

  // Mesa de pool entre el piano y la puerta, para dos: patas torneadas, paño verde, bandas de madera, seis troneras y
  // las bolas. Juegan desde las cabeceras, por turnos (el de la cabecera oeste tira primero): la blanca cruza la mesa
  // con cada tiro y una de color va a una tronera; al tiro siguiente vuelve a su lugar. Está en la sala (no en la
  // pared): se ve en las cuatro vistas, y es más baja que los que están sentados en las banquetas del sur. Mide
  // casi lo de una de 7 pies (2,2 × 1,25): una más chica, al lado de los personajes, se leía como mesa ratona.
  const QX = 0.45, QZ = 4.15, QL = 2.2, QW = 1.25, QY = 0.78, E = QL / 1.8;
  const pool = k.pareja(k.grupo, 'pool', [QX - QL / 2 - 0.5, QZ], [QX + QL / 2 + 0.5, QZ], [QX, QZ]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.cil(k.grupo, 0.08, 0.06, QY - 0.18, MADERA_OSC, QX + sx * (QL / 2 - 0.16), 0, QZ + sz * (QW / 2 - 0.16), 8);
    fino(k.cil(k.grupo, 0.1, 0.1, 0.05, MADERA, QX + sx * (QL / 2 - 0.16), 0, QZ + sz * (QW / 2 - 0.16), 8));
  }
  k.caja(k.grupo, QL - 0.04, 0.16, QW - 0.04, MADERA_OSC, QX, QY - 0.16, QZ);
  fino(k.caja(k.grupo, QL - 0.14, 0.02, QW - 0.14, '#2f7a52', QX, QY - 0.01, QZ));
  for (const sz of [-1, 1]) k.caja(k.grupo, QL, 0.06, 0.08, MADERA, QX, QY - 0.02, QZ + sz * (QW / 2 - 0.04));
  for (const sx of [-1, 1]) k.caja(k.grupo, 0.08, 0.06, QW - 0.16, MADERA, QX + sx * (QL / 2 - 0.04), QY - 0.02, QZ);
  for (const sz of [-1, 1]) fino(k.caja(k.grupo, QL - 0.18, 0.012, 0.012, LATON, QX, QY + 0.04, QZ + sz * (QW / 2 - 0.006)));
  const troneras: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([sx, sz]) => [sx * (QL / 2 - 0.07), sz * (QW / 2 - 0.07)]);
  for (const [x, z] of troneras) fino(k.cil(k.grupo, 0.05, 0.05, 0.012, '#141014', QX + x, QY + 0.035, QZ + z, 10));
  // Las bolas en una sola malla: la blanca y siete de color.
  const COLORES_POOL = ['#f8f4ea', '#f2c240', '#3b5dc9', '#c4473f', '#7a3fa0', '#ef8a3a', '#3f8a52', '#1a1418'];
  const bolas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshLambertMaterial(), COLORES_POOL.length);
  COLORES_POOL.forEach((c, i) => bolas.setColorAt(i, new THREE.Color(c)));
  bolas.receiveShadow = true; bolas.frustumCulled = false; k.grupo.add(k.vivo(bolas));
  const REPOSO: [number, number][] = [[-0.55 * E, 0], [0.3 * E, 0], [0.3 * E + 0.06, -0.036], [0.3 * E + 0.06, 0.036], [0.3 * E + 0.12, -0.072], [0.3 * E + 0.12, 0], [0.3 * E + 0.12, 0.072], [-0.15 * E, 0.32]];
  const mBola = new THREE.Matrix4(), qBola = new THREE.Quaternion(), vBola = new THREE.Vector3(), eBola = new THREE.Vector3();
  const ponerBola = (i: number, x: number, z: number, escala = 1) => bolas.setMatrixAt(i, mBola.compose(vBola.set(QX + x, QY + 0.032 + 0.005, QZ + z), qBola, eBola.setScalar(Math.max(0.001, escala))));
  k.cada(({ t, mov, fin }) => {
    const desde = pool[0].desde, juegan = mov && !fin && pool[0].uso + pool[1].uso > 0 && desde !== undefined;
    // Tiros cada medio ciclo: el de la cabecera oeste (hacia el este) en 1,4 s y después alternados.
    const H = POOL.periodo / 2, tau = juegan ? t - desde! : 0, n = juegan ? Math.floor((tau - POOL.tiro) / H) : -1;
    REPOSO.forEach(([x, z], i) => { if (i) ponerBola(i, x, z); });
    if (n < 0) ponerBola(0, REPOSO[0][0], REPOSO[0][1]);
    else {
      const dir = n % 2 ? -1 : 1, desdeTiro = tau - (POOL.tiro + n * H), f = Math.min(1, desdeTiro / 1.3), suave = 1 - (1 - f) * (1 - f);
      ponerBola(0, (-dir * 0.55 + dir * 1.1 * suave) * E, 0.18 * Math.sin(n * 1.9) * suave);
      // La de color: rueda a la tronera de la otra punta y cae; la del tiro anterior vuelve a su lugar.
      const j = 1 + (n % 6), [rx, rz] = REPOSO[j], [tx, tz] = troneras[dir > 0 ? (rz < 0 ? 2 : 5) : (rz < 0 ? 0 : 3)];
      const g = THREE.MathUtils.clamp((desdeTiro - 0.35) / 0.85, 0, 1), cae = THREE.MathUtils.clamp((desdeTiro - 1.05) / 0.15, 0, 1);
      ponerBola(j, THREE.MathUtils.lerp(rx, tx, 1 - (1 - g) * (1 - g)), THREE.MathUtils.lerp(rz, tz, 1 - (1 - g) * (1 - g)), 1 - cae);
      if (n > 0) { const jj = 1 + ((n - 1) % 6); if (jj !== j) ponerBola(jj, REPOSO[jj][0], REPOSO[jj][1], Math.min(1, desdeTiro / 0.5)); }
    }
    bolas.instanceMatrix.needsUpdate = true;
  });
  // Lámpara de pool: campana larga verde con borde de bronce, colgada del techo por dos varillas; de noche arma el
  // charco de luz sobre el paño (sin lámpara, la mesa era un rectángulo negro en su rincón).
  const lamparaPool = new THREE.Group(); lamparaPool.position.set(QX, 0, QZ); k.grupo.add(lamparaPool);
  for (const x of [-0.38, 0.38]) {
    fino(k.cil(lamparaPool, 0.05, 0.05, 0.03, '#3a2a24', x, ALTO - 0.03, 0, 8));
    k.caja(lamparaPool, 0.025, ALTO - 1.8, 0.025, NOCHE, x, 1.8, 0);
  }
  const focoPool = k.mat('#fff0c8', 1.6);
  k.caja(lamparaPool, 1.1, 0.16, 0.36, VERDE, 0, 1.64, 0);
  k.caja(lamparaPool, 0.98, 0.06, 0.24, VERDE, 0, 1.8, 0);
  fino(k.caja(lamparaPool, 1.14, 0.035, 0.4, LATON, 0, 1.62, 0));
  fino(k.caja(lamparaPool, 1.02, 0.02, 0.28, LATON, 0, 1.79, 0));
  fino(k.caja(lamparaPool, 1.04, 0.01, 0.3, focoPool, 0, 1.612, 0));

  // Rincón de la entrada (sureste, al lado de la puerta): perchero de pie con un sobretodo y un sombrero, y un
  // paragüero. Es lo más cerca de la cámara en la vista de entrada: finito, para no tapar a nadie.
  const PX2 = 4.62, PZ2 = 4.62;
  fino(k.cil(k.grupo, 0.2, 0.24, 0.04, NOCHE, PX2, 0, PZ2, 10));
  k.cil(k.grupo, 0.025, 0.025, 1.6, MADERA_OSC, PX2, 0.04, PZ2, 6);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; fino(k.caja(k.grupo, 0.03, 0.03, 0.2, LATON, PX2 + Math.sin(a) * 0.08, 1.54, PZ2 + Math.cos(a) * 0.08, a)).rotation.x = -0.6; }
  k.caja(k.grupo, 0.36, 0.78, 0.14, '#5a3a2a', PX2 - 0.1, 0.76, PZ2 - 0.04, 0.6);
  fino(k.caja(k.grupo, 0.08, 0.6, 0.15, ROJO, PX2 - 0.18, 0.9, PZ2 - 0.1, 0.6));
  fino(k.cil(k.grupo, 0.15, 0.15, 0.02, NOCHE, PX2, 1.64, PZ2, 12));
  fino(k.cil(k.grupo, 0.09, 0.1, 0.1, NOCHE, PX2, 1.66, PZ2, 10));
  k.cil(k.grupo, 0.13, 0.11, 0.46, '#46608a', 4.62, 0, 3.72, 10);
  fino(k.cil(k.grupo, 0.135, 0.135, 0.04, LATON, 4.62, 0.42, 3.72, 10));
  for (const [dx, c, rz] of [[-0.04, ROJO, 0.12], [0.05, VERDE, -0.1]] as const) {
    const paraguas = fino(k.cil(k.grupo, 0.035, 0.012, 0.75, c, 4.62 + dx, 0.12, 3.72, 6)); paraguas.rotation.z = rz;
    fino(k.caja(k.grupo, 0.02, 0.08, 0.02, NOCHE, 4.62 + dx - rz * 0.4, 0.86, 3.72));
  }

  // ---------------------------------------------------------------- oeste: barriles, dardos y trofeos

  const o = paredes.o, ob = suelo.o;
  // Barriles de chopp y cajones con envases en la esquina detrás de la barra.
  const acero = k.pulido(METAL, 60, '#ffffff');
  for (const [x, y] of [[3.7, 0], [4.3, 0], [4.0, 0.56]] as const) {
    k.cil(ob, 0.24, 0.24, 0.55, acero, x, y, -4.62, 14);
    for (const yy of [0.06, 0.48]) fino(k.cil(ob, 0.25, 0.25, 0.03, '#8a9098', x, y + yy, -4.62, 14));
  }
  k.caja(ob, 0.55, 0.3, 0.4, MADERA_CLARA, 2.9, 0, -4.72);
  k.caja(ob, 0.55, 0.3, 0.4, '#9a6a3c', 2.95, 0.3, -4.74, 0.08);
  for (let i = 0; i < 6; i++) fino(k.cil(ob, 0.03, 0.035, 0.1, k.mat('#3f8a52', 0.3), 2.75 + (i % 3) * 0.14, 0.6, -4.82 + Math.floor(i / 3) * 0.14, 6));
  // Tablero de dardos en su gabinete abierto, con tanteador de tiza en las puertas y una lámpara arriba.
  const XD = 1.5, YD = 1.75;
  k.punto(o, XD, -4.97, 'dardos', 1.6);
  k.pareja(o, 'dardos', [XD - 0.38, -3.9], [XD + 0.38, -3.9], [XD, -4.97]); // y de a dos, por turnos
  k.caja(o, 0.95, 0.95, 0.05, MADERA_OSC, XD, YD - 0.475, -4.97);
  const tiza = lienzo(16, 24, g => {
    g.fillStyle = '#26352e'; g.fillRect(0, 0, 16, 24);
    g.fillStyle = '#f0ece0'; g.fillRect(7, 1, 1, 22); g.fillRect(2, 2, 3, 1); g.fillRect(10, 2, 3, 1);
    const rr = azar(13);
    for (let i = 0; i < 7; i++) { g.fillRect(1 + rr() * 4, 5 + i * 2.5, 2 + rr() * 2, 1); g.fillRect(9 + rr() * 4, 5 + i * 2.5, 2 + rr() * 2, 1); }
  });
  for (const sx of [-1, 1]) {
    k.caja(o, 0.47, 0.95, 0.03, MADERA, XD + sx * 0.72, YD - 0.475, -4.975);
    fino(k.caja(o, 0.4, 0.86, 0.035, tiza, XD + sx * 0.72, YD - 0.43, -4.97));
  }
  const diana = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24), [k.mat('#1a1414'), new THREE.MeshLambertMaterial({ map: textura(48, 48, g => {
    g.fillStyle = '#1a1414'; g.fillRect(0, 0, 48, 48);
    const anillo = (r1: number, colorA: string, colorB: string) => {
      for (let i = 0; i < 20; i++) {
        g.fillStyle = i % 2 ? colorA : colorB; g.beginPath(); g.moveTo(24, 24);
        g.arc(24, 24, r1, (i - 0.5) * Math.PI / 10, (i + 0.5) * Math.PI / 10); g.closePath(); g.fill();
      }
    };
    anillo(21, '#c4473f', '#3f8a52'); anillo(19, '#1a1414', '#f0dcb0'); anillo(13, '#c4473f', '#3f8a52'); anillo(11.5, '#1a1414', '#f0dcb0');
    g.fillStyle = '#3f8a52'; g.beginPath(); g.arc(24, 24, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c4473f'; g.beginPath(); g.arc(24, 24, 1.5, 0, Math.PI * 2); g.fill();
  }) }), k.mat('#1a1414')]);
  diana.rotation.x = Math.PI / 2; diana.position.set(XD, YD, -4.92); diana.castShadow = true; o.add(diana);
  const dardo = (padre: THREE.Object3D, color: string) => {
    fino(k.caja(padre, 0.014, 0.014, 0.1, METAL, 0, 0, 0.05));
    fino(k.caja(padre, 0.05, 0.004, 0.035, color, 0, 0, 0.1));
    fino(k.caja(padre, 0.004, 0.05, 0.035, color, 0, 0, 0.1));
  };
  for (const [dx, dy, c] of [[0.06, 0.08, ROJO], [-0.1, -0.05, '#46608a']] as const) {
    const d = new THREE.Group(); d.position.set(XD + dx, YD + dy, -4.89); d.rotation.x = -0.1; o.add(d); dardo(d, c);
  }
  // Un dardo vuela al tablero cada tanto y queda clavado un rato.
  const volador = k.vivo(new THREE.Group()); o.add(volador); dardo(volador, '#ffcd75');
  fino(k.caja(o, 0.5, 0.04, 0.12, LATON, XD, YD + 0.58, -4.9));
  const lamparaDardos = k.mat('#fff0c8', 1.3);
  fino(k.caja(o, 0.42, 0.03, 0.05, lamparaDardos, XD, YD + 0.56, -4.82));
  // Repisa con trofeos de dardos, una foto del equipo y un banderín.
  const XT = -1.6, YT = 1.55;
  k.caja(o, 1.3, 0.04, 0.24, MADERA_CLARA, XT, YT, -4.87);
  for (const x of [-0.5, 0.5]) fino(k.caja(o, 0.04, 0.14, 0.18, LATON, XT + x, YT - 0.14, -4.9));
  const oro = k.pulido('#e8b840', 80, '#fff0c0');
  for (const [dx, alto] of [[-0.42, 0.3], [-0.2, 0.22], [0.42, 0.26]] as const) {
    fino(k.caja(o, 0.1, 0.05, 0.1, '#3a2418', XT + dx, YT + 0.04, -4.86));
    fino(k.cil(o, 0.015, 0.015, alto * 0.4, oro, XT + dx, YT + 0.09, -4.86, 6));
    fino(k.cil(o, 0.06, 0.03, alto * 0.45, oro, XT + dx, YT + 0.09 + alto * 0.4, -4.86, 10));
  }
  k.caja(o, 0.3, 0.24, 0.03, MADERA_OSC, XT + 0.12, YT + 0.04, -4.95).rotation.x = -0.1;
  fino(k.caja(o, 0.24, 0.18, 0.035, '#c8a878', XT + 0.12, YT + 0.07, -4.945)).rotation.x = -0.1;
  const banderin = new THREE.Group(); banderin.position.set(XT, YT + 0.95, -4.95); o.add(banderin);
  fino(k.caja(banderin, 0.7, 0.03, 0.02, MADERA_OSC, 0, 0, 0));
  fino(k.caja(banderin, 0.6, 0.3, 0.015, ROJO, 0, -0.32, 0.01));
  fino(k.caja(banderin, 0.4, 0.04, 0.02, CREMA, 0, -0.2, 0.015));
  mecer(k, [banderin], 0.03, 0.5, 'x');
  // Mesa alta bajo los trofeos: pie de hierro, tapa redonda, dos pintas y una vela. Ahí se juntan dos a charlar.
  const MX = -1.35, MZ = -4.55;
  fino(k.cil(ob, 0.18, 0.2, 0.03, NOCHE, MX, 0, MZ, 12));
  k.cil(ob, 0.03, 0.03, 1.0, NOCHE, MX, 0.03, MZ, 6);
  k.cil(ob, 0.25, 0.25, 0.04, k.pulido('#a8683f', 60, '#7a6050'), MX, 1.0, MZ, 14);
  for (const [dx, dz] of [[-0.08, 0.06], [0.1, -0.04]]) {
    fino(k.cil(ob, 0.04, 0.035, 0.12, cerveza, MX + dx, 1.04, MZ + dz, 8));
    fino(k.cil(ob, 0.042, 0.042, 0.025, espuma, MX + dx, 1.16, MZ + dz, 8));
  }
  fino(k.cil(ob, 0.035, 0.035, 0.06, k.mat(ROJO, 0.4), MX - 0.05, 1.04, MZ - 0.1, 8));
  k.pareja(o, 'charlar', [MX + 0.38, -3.95], [MX - 0.38, -3.95]);

  // Aplique y palmera en la esquina suroeste.
  fino(k.caja(o, 0.08, 0.14, 0.04, LATON, -0.3, 1.95, -4.98));
  fino(k.cil(o, 0.08, 0.12, 0.16, aplique, -0.3, 2.0, -4.86, 10));
  k.cil(ob, 0.26, 0.2, 0.46, '#b5553a', -4.2, 0, -4.3, 10);
  fino(k.cil(ob, 0.24, 0.24, 0.03, '#3a2a20', -4.2, 0.45, -4.3, 10));
  const palmera = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const a = i * 0.9, alto = 0.8 + (i % 3) * 0.3;
    const p = new THREE.Group(); p.position.set(-4.2 + Math.sin(a) * 0.06, 0.46, -4.3 + Math.cos(a) * 0.06); p.rotation.set(Math.cos(a) * 0.4, a, Math.sin(a) * 0.4); ob.add(p);
    k.caja(p, 0.035, alto, 0.035, '#5a6a3a', 0, 0, 0);
    for (let j = 0; j < 3; j++) k.caja(p, 0.3 - j * 0.06, 0.05, 0.1, i % 2 ? VERDE : '#4c8a54', 0, alto - 0.08 - j * 0.14, 0.02);
    return p;
  });
  mecer(k, palmera, 0.04, 0.45);

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#fff0dc', '#a06a50', 1.9], noche: ['#8a86b8', '#3e2a36', 0.85], sol: { dir: [10, 8, -3], i: 1.5, luna: 0.4 } });
  const rosa = luz.practica(ROSA, 3.5, X0, 2.5, -3.9, { alcance: 6, deDia: 1, parpadeo: 'neon', emisivos: [neon] });
  const calidas = lamparas.map((l, i) => luz.practica('#ffd8a0', 5, l.position.x, 1.75, 0, { alcance: 6, deDia: 0.45, parpadeo: i ? 'vela' : undefined, emisivos: i ? [] : [pantallaCuelga] }));
  const contrabarra = luz.practica('#ffcf80', 2.4, X0, 1.6, -4.4, { alcance: 4, deDia: 0.5, emisivos: [tira], falsa: true });
  const rocola = luz.practica('#ff90c0', 2, 3.9, 1.2, 2.6, { deDia: 1, emisivos: tubos, falsa: true });
  const heladera = luz.practica('#d8f0ff', 1, 2.92, 0.5, -4.4, { deDia: 1, emisivos: [frio], falsa: true });
  const banquero = luz.practica('#9ae0b0', 1, -2.05, 1.5, 4.6, { deDia: 0.2, emisivos: [pantallaBanquero], falsa: true });
  const apliques = luz.practica('#ffc890', 1, 0, 2, 0, { deDia: 0.15, emisivos: [aplique, lamparaDardos], falsa: true });
  const vela = luz.practica('#ffb050', 1, 0, Y + 0.2, 0, { deDia: 1, parpadeo: 'vela', emisivos: [llamaMesa], falsa: true });
  const verde = luz.practica('#7affb0', 1, XP, 1.5, -4.8, { deDia: 1, parpadeo: 'neon', emisivos: [neonVerde, neonAmbar, neonBlanco], falsa: true });
  // Charcos y halos: lo que más se lee después del CRT.
  const plano = (mesh: THREE.Mesh) => { mesh.rotation.set(0, 0, 0); return mesh; };
  calidas.forEach((c, i) => {
    charco(k, k.grupo, lamparas[i].position.x, Y + 0.005, 0, 2.0, 2.0, '#ffd8a0', 0.3, () => c.f);
    halo(k, lamparas[i], 0, -1.42, 0, 0.42, '#ffe0a8', 0.4, () => c.f);
  });
  charco(k, k.grupo, 0, Y + 0.008, 0, 0.8, 0.8, '#ffb050', 0.4, () => vela.f);
  const luzPool = luz.practica('#fff0c8', 1, QX, 1.6, QZ, { deDia: 0.3, emisivos: [focoPool], falsa: true });
  charco(k, k.grupo, QX, QY + 0.012, QZ, QL + 0.3, QW + 0.5, '#fff4d0', 0.42, () => luzPool.f);
  charco(k, k.grupo, QX, 0.02, QZ, QL + 2.2, QW + 1.6, '#ffe8b0', 0.16, () => luzPool.f);
  for (const x of [-0.32, 0, 0.32]) halo(k, lamparaPool, x, 1.6, 0, 0.32, '#fff0c8', 0.35, () => luzPool.f);
  halo(k, k.grupo, 0, Y + 0.17, 0, 0.14, '#ffb050', 0.6, () => vela.f);
  charco(k, n, X0, 0.05, -3.2, 5.5, 1.4, ROSA, 0.12, () => rosa.f);
  halo(k, n, X0, 2.72, -4.85, 0.75, ROSA, 0.32, () => rosa.f);
  plano(charco(k, n, X0, 1.75, -4.95, 5.6, 1.6, '#ffcf80', 0.22, () => contrabarra.f));
  charco(k, nb, 2.92, 0.05, -4.1, 1.3, 0.9, '#d8f0ff', 0.22, () => heladera.f);
  charco(k, e, JX, 0.05, -3.95, 1.8, 1.5, '#ff90c0', 0.3, () => rocola.f);
  halo(k, e, JX, 1.2, -4.25, 0.6, '#ffb0d0', 0.28, () => rocola.f);
  halo(k, e, JX, 2.3, -4.85, 0.45, AMBAR, 0.3, () => verde.f);
  charco(k, sb, XPi - 0.45, 1.31, -4.72, 0.9, 0.5, '#9ae0b0', 0.35, () => banquero.f);
  halo(k, sb, XPi - 0.45, 1.5, -4.62, 0.22, '#9ae0b0', 0.45, () => banquero.f);
  halo(k, s, XP, 1.45, -4.8, 0.3, '#7affb0', 0.3, () => verde.f);
  for (const [lado, x] of [[s, 0.15], [o, -0.3]] as const) {
    plano(charco(k, lado, x, 2.25, -4.97, 0.7, 1.0, '#ffc890', 0.32, () => apliques.f));
    halo(k, lado, x, 2.08, -4.82, 0.2, '#ffd9a0', 0.5, () => apliques.f);
  }
  plano(charco(k, o, XD, YD, -4.86, 1.0, 0.9, '#fff0c8', 0.18, () => apliques.f));
  // Humo tenue que flota bajo las lámparas, más denso de noche, y burbujas en las pintas.
  particulas(k, k.grupo, 14, {
    color: '#e8d8f0', tam: 0.06, vida: 14, brillo: true,
    densidad: h => 0.3 + h.noche * 0.6,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 4.5 + Math.sin(t * 0.2 + q[2] * 6) * 0.3, 1.3 + u * 1.5, (q[1] - 0.5) * 3.5 + Math.cos(t * 0.17 + q[0] * 5) * 0.3),
  });
  particulas(k, k.grupo, 10, {
    color: '#fff8e0', tam: 0.012, vida: 1.4, brillo: true,
    pos: (q, u, _t, out) => { const [x, z] = pintas[Math.floor(q[0] * pintas.length)]; out.set(x + (q[1] - 0.5) * 0.05, Y + 0.02 + u * 0.13, z + (q[2] - 0.5) * 0.05); },
  });

  // ---------------------------------------------------------------- vida

  const frac = (x: number) => x - Math.floor(x);
  const blanco = new THREE.Vector3(), desde = new THREE.Vector3(0.35, 1.5, -3.5);
  let pasoFlipper = -1;
  k.cada(({ t, mov, fin, hora }) => {
    const vivo = mov && !fin;
    // Flipper: con alguien jugando, la bola recorre el tablero, las paletas golpean cuando baja, los hongos destellan
    // y el puntaje sube; si no, la bola espera en el lanzador.
    const juega = vivo && flipper.uso > 0, tb = t * 1.4, baja = Math.abs(Math.sin(tb));
    bola.position.set(juega ? Math.sin(tb * 1.7) * 0.2 : 0.24, 0.26, juega ? PL / 2 - 0.2 - (1 - baja) * (PL - 0.35) : PL / 2 - 0.08);
    const golpe = juega && baja > 0.8;
    paletas.forEach((p, i) => { p.rotation.y = -(i ? 1 : -1) * (golpe ? 0.3 : -0.4); });
    hongos.emissiveIntensity = fin ? 0.1 : juega && Math.sin(t * 9) > 0.3 ? 1.8 : 0.4;
    const paso = Math.floor(t * 5);
    if (juega && paso !== pasoFlipper) { pasoFlipper = paso; puntaje += 250 * (1 + paso % 3); pintarCabezal(puntaje, paso % 2 === 0); }
    const afuera = exterior(hora);
    cieloPuerta.color.copy(afuera.horizonte).lerp(afuera.cielo, 0.5);
    // Rocola: el arco de luces corre de un color al siguiente; el disco gira.
    tubos.forEach((m, i) => { m.emissiveIntensity = fin ? 0.15 : vivo ? 0.5 + Math.max(0, Math.sin(t * 1.6 - i * 1.5)) * 1.1 : 1; });
    disco.rotation.z = vivo ? -t * 3.5 : 0;
    lamparas.forEach((l, i) => { l.rotation.z = vivo ? Math.sin(t * 0.9 + i) * 0.03 : 0; calidas[i].luz.position.x = l.position.x - l.rotation.z * 1.25; });
    // Pinta servida sola cada diez segundos: manija baja, chorro, nivel y espuma suben, y se la llevan.
    const u = vivo ? frac(t / 10) : 0.6;
    const llenado = THREE.MathUtils.clamp((u - 0.08) / 0.37, 0, 1);
    const sirve = u > 0.08 && u < 0.45;
    manijas[1].rotation.x = sirve ? 0.5 : 0;
    chorro.visible = sirve;
    const presente = u < 0.9;
    vaso.visible = presente;
    nivel.visible = presente && llenado > 0.02;
    nivel.scale.y = Math.max(0.02, llenado); nivel.position.y = YB + 0.03 + 0.07 * nivel.scale.y;
    corona.visible = presente && llenado > 0.25;
    corona.position.y = YB + 0.03 + 0.14 * llenado + 0.0125;
    const fondoChorro = YB + 0.05 + 0.14 * llenado;
    chorro.scale.y = (YB + 0.27 - fondoChorro) / 0.12; chorro.position.y = (YB + 0.27 + fondoChorro) / 2;
    // Dardo: vuela en un arco, se clava y queda; cada tiro cae en otro lugar del tablero.
    const ciclo = Math.floor(t / 6.5), w = vivo ? frac(t / 6.5) : 1;
    volador.visible = vivo && w < 0.85;
    if (volador.visible) {
      blanco.set(XD + Math.sin(ciclo * 2.7) * 0.14, YD + Math.cos(ciclo * 1.9) * 0.14, -4.89);
      const v = THREE.MathUtils.clamp(w / 0.08, 0, 1);
      volador.position.lerpVectors(desde, blanco, v);
      volador.position.y += Math.sin(v * Math.PI) * 0.25;
      volador.rotation.x = v < 1 ? (0.5 - v) * 0.6 : -0.1;
    }
  });

  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  detallesEnAsientos(k, 'bar', banquetas.map(l => ({ l })));
  return k.sala('bar', '#160e12', banquetas);
}
