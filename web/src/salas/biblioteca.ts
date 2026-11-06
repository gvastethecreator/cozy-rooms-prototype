// Biblioteca: mesa redonda de lectura con lámparas verdes al centro; estanterías altas con escalera, fichero y un
// óleo al norte, con un gramófono al noreste y una mesita de ajedrez al noroeste; estanterías, busto y mapa al
// oeste (ahí uno saca un libro y se lo presta a otro); ventanal con banco de lectura (dos van a sentarse ahí a
// charlar), telescopio y globo al este; reloj de péndulo, escritorio y un rincón con sillón de cuero (alguien va a
// leer un rato) al sur. Cada pared se arma en su marco local (cara interna en z = -5, la sala hacia +z), así todo lo
// alto baja con su pared en las cuatro vistas; el banco y el sillón van en el piso, porque alguien se sienta ahí.
import * as THREE from 'three';
import {
  ALTO, Kit, Luces, azar, charco, fino, halo, llamas, lugar, mecer, mirarAlCentro, particulas, reloj, textura, vapor, ventana,
  type Sala,
} from './comun';
import { GIROS, detallesEnAsientos, dorso, marcoDe } from './piezas';

const MADERA = '#6e4c34', MADERA_OSC = '#4e3628', MADERA_CLARA = '#94683f', ORO = '#c49a52', VERDE = '#426c56', VERDE_OSC = '#2f4a3f';
const CUERO = '#7a3b2e', CUERO_OSC = '#5a2a22', PAPEL = '#f4e5bf', CREMA = '#e6d4ac', MARMOL = '#d8d4cc', HOJA = '#5c754d';
const LOMOS = ['#7c4543', '#426879', '#668050', '#a58045', '#503a57', '#bd9968', '#8d4641', '#2f4a3f', '#c4584f', '#3a5f69', CREMA, '#5c3a2a'];
const MESA = 0.88;

/** Adorno chico para un hueco de estante: florero, vela, planta, reloj de arena o calavera de estudio. */
function adorno(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, tipo: number) {
  if (tipo === 0) { k.cil(padre, 0.05, 0.07, 0.18, ['#3a5f69', '#c4584f', CREMA][Math.floor(x * 7) & 1 ? 0 : 2], x, y, z, 8); return; }
  if (tipo === 1) { fino(k.cil(padre, 0.05, 0.06, 0.03, ORO, x, y, z, 8)); fino(k.cil(padre, 0.025, 0.025, 0.16, PAPEL, x, y + 0.03, z, 6)); return; }
  if (tipo === 2) { k.cil(padre, 0.06, 0.05, 0.08, '#b0704a', x, y, z, 8); for (let i = 0; i < 3; i++) fino(k.caja(padre, 0.04, 0.12, 0.03, HOJA, x + (i - 1) * 0.03, y + 0.08, z, i)); return; }
  if (tipo === 3) { for (const [yy, s] of [[0, 1], [0.12, -1]] as const) fino(k.cil(padre, s > 0 ? 0.012 : 0.05, s > 0 ? 0.05 : 0.012, 0.1, '#e8dcc0', x, y + 0.02 + yy * 0.85, z, 8)); for (const yy of [0, 0.2]) fino(k.cil(padre, 0.06, 0.06, 0.02, MADERA, x, y + yy, z, 8)); return; }
  const craneo = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), k.mat(MARMOL)); craneo.position.set(x, y + 0.085, z); padre.add(craneo);
  fino(k.caja(padre, 0.08, 0.04, 0.07, MARMOL, x, y, z + 0.02));
}

/**
 * Estantería de pared llena de libros con variedad: altos y anchos distintos, filetes dorados, alguno caído,
 * pilas acostadas, huecos y adornos. Va en el marco local de una pared, de x0 a x1. Con `suelo` (el mismo marco en
 * el piso), el zócalo, los laterales y los libros del primer estante quedan ahí: con la pared baja, la estantería
 * se ve cortada a la altura del segundo estante, con los libros a la vista, en vez de desaparecer.
 */
function estanteria(k: Kit, padre: THREE.Object3D, x0: number, x1: number, alto: number, semilla: number, filas = 5, suelo?: THREE.Object3D) {
  const r = azar(semilla), ancho = x1 - x0, cx = (x0 + x1) / 2, fondo = 0.42, zc = -5 + fondo / 2, frente = zc + fondo / 2 - 0.02;
  const paso = (alto - 0.14) / filas, corte = suelo ? 0.14 + paso : 0, abajo = suelo ?? padre;
  const tramos = Math.max(1, Math.round(ancho / 1.05));
  // El fondo va entero con la pared: con la pared baja se ven los libros desde atrás. Los laterales, partidos en el corte.
  k.caja(padre, ancho, alto, 0.03, MADERA_OSC, cx, 0, -4.97);
  for (const [p, y, h] of [[abajo, 0, corte], [padre, corte, alto - corte]] as const) {
    if (h > 0) for (let i = 0; i <= tramos; i++) k.caja(p, 0.07, h, fondo, MADERA, x0 + (ancho * i) / tramos, y, zc);
  }
  k.caja(abajo, ancho + 0.06, 0.14, fondo + 0.02, MADERA_OSC, cx, 0, zc);
  k.caja(padre, ancho + 0.14, 0.08, fondo + 0.08, MADERA, cx, alto, zc + 0.02);
  fino(k.caja(padre, ancho + 0.1, 0.03, 0.03, ORO, cx, alto - 0.05, zc + fondo / 2 + 0.02));
  for (let f = 0; f < filas; f++) {
    const y = 0.14 + f * paso;
    if (f > 0) k.caja(padre, ancho, 0.035, fondo - 0.02, MADERA_CLARA, cx, y - 0.035, zc);
    const fila = f === 0 ? abajo : padre;
    for (let t = 0; t < tramos; t++) {
      let x = x0 + (ancho * t) / tramos + 0.05;
      const fin = x0 + (ancho * (t + 1)) / tramos - 0.05;
      let caido = false;
      while (x < fin - 0.06) {
        const p = r();
        if (p < 0.05) { x += 0.06 + r() * 0.1; caido = true; continue; }
        if (p < 0.12 && fin - x > 0.34) { // pila acostada, a veces con un adorno arriba
          let yy = y;
          for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
            const h = 0.035 + r() * 0.03;
            fino(k.caja(fila, 0.22 + r() * 0.08, h, 0.22 + r() * 0.06, LOMOS[Math.floor(r() * LOMOS.length)], x + 0.15, yy, frente - 0.14, (r() - 0.5) * 0.2));
            yy += h;
          }
          if (r() < 0.5) adorno(k, fila, x + 0.15, yy, frente - 0.14, Math.floor(r() * 5));
          x += 0.34; continue;
        }
        if (p < 0.17 && fin - x > 0.2) { adorno(k, fila, x + 0.09, y, frente - 0.12, Math.floor(r() * 5)); x += 0.2; caido = true; continue; }
        const w = 0.045 + r() * 0.065, h = Math.min(paso - 0.08, 0.2 + r() * 0.2), d = 0.22 + r() * 0.1;
        const libro = fino(k.caja(fila, w, h, d, LOMOS[Math.floor(r() * LOMOS.length)], x + w / 2, y, frente - d / 2));
        if (r() < 0.35) fino(k.caja(fila, w + 0.004, 0.014, d + 0.004, ORO, x + w / 2, y + h * 0.8, frente - d / 2));
        if (r() < 0.2) fino(k.caja(fila, w + 0.004, 0.01, d + 0.004, ORO, x + w / 2, y + h * 0.15, frente - d / 2));
        if (caido && r() < 0.5) { libro.rotation.z = -0.26; libro.position.x += Math.sin(0.26) * h / 2; x += 0.05; }
        caido = false;
        x += w + 0.005;
      }
    }
  }
}

export function biblioteca(): Sala {
  const k = new Kit();

  // ---------------------------------------------------------------- piso, paredes y alfombra

  // Parquet en damero: bloques de tablillas alternadas, con tonos y vetas.
  k.piso(textura(64, 64, g => {
    const r = azar(61);
    for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
      const x = bx * 8, y = by * 8, vertical = (bx + by) % 2 === 0;
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ['#966e4c', '#916a49', '#9c7450', '#936c47', '#98704e'][Math.floor(r() * 5)];
        vertical ? g.fillRect(x + i * 2, y, 2, 8) : g.fillRect(x, y + i * 2, 8, 2);
        g.fillStyle = 'rgba(60,36,24,0.16)';
        vertical ? g.fillRect(x + i * 2, y, 1, 8) : g.fillRect(x, y + i * 2, 8, 1);
        if (r() < 0.25) { g.fillStyle = 'rgba(230,190,140,0.1)'; vertical ? g.fillRect(x + i * 2 + 1, y + Math.floor(r() * 6), 1, 2) : g.fillRect(x + Math.floor(r() * 6), y + i * 2 + 1, 2, 1); }
      }
    }
  }, [3, 3]), '#4e3628', 22);
  const m = k.muros('#5c7d66', MADERA_OSC);
  const n = marcoDe(m.n, GIROS.n), e = marcoDe(m.e, GIROS.e), s = marcoDe(m.s, GIROS.s), o = marcoDe(m.o, GIROS.o);
  // Marcos de pared en el piso: lo que está acá no baja con la pared (el banco y el sillón, donde alguien se sienta).
  const nSuelo = marcoDe(k.grupo, GIROS.n), eSuelo = marcoDe(k.grupo, GIROS.e), sSuelo = marcoDe(k.grupo, GIROS.s), oSuelo = marcoDe(k.grupo, GIROS.o);

  // Empapelado verde con rombos y flores de lis sobre un friso de paneles de madera, con cornisa.
  const papel = new THREE.MeshLambertMaterial({ map: textura(16, 16, g => {
    g.fillStyle = '#5c7d66'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#65876e';
    for (const [x, y] of [[4, 4], [12, 12]]) { g.fillRect(x - 1, y - 3, 2, 6); g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 2, y - 2, 4, 4); }
    g.fillStyle = '#6f9178'; g.fillRect(3, 3, 2, 2); g.fillRect(11, 11, 2, 2);
    g.fillStyle = '#56765f'; for (let i = 0; i < 16; i += 2) { g.fillRect(i, 8 - Math.abs(8 - i) / 2 | 0, 1, 1); }
  }, [16, 3]) });
  for (const lado of [n, e, s, o]) {
    fino(k.caja(lado, 10, ALTO - 1.0, 0.02, papel, 0, 1.0, -4.99)).receiveShadow = true;
    fino(k.caja(lado, 10, 1.0, 0.02, MADERA_OSC, 0, 0, -4.99)).receiveShadow = true;
    for (let x = -4.55; x < 4.6; x += 0.91) fino(k.caja(lado, 0.72, 0.6, 0.025, MADERA, x + 0.45, 0.24, -4.98));
    fino(k.caja(lado, 10, 0.06, 0.05, MADERA_CLARA, 0, 0.98, -4.97));
    fino(k.caja(lado, 10, 0.1, 0.07, MADERA, 0, ALTO - 0.1, -4.97));
  }

  // Alfombra redonda con guarda, campo granate, pétalos y medallón azul.
  const alfombra = new THREE.MeshLambertMaterial({ map: textura(96, 96, g => {
    const c = 48;
    const disco = (rad: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, rad, 0, Math.PI * 2); g.fill(); };
    disco(48, '#6a3a34'); disco(46, '#c49a52'); disco(44, '#7c3434'); disco(41, '#e6d4ac'); disco(40, '#8d4641');
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#c49a52' : '#e6d4ac'; g.beginPath(); g.arc(c + Math.cos(a) * 42.5, c + Math.sin(a) * 42.5, 1.2, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#426879' : '#5c754d';
      g.beginPath(); g.ellipse(c + Math.cos(a) * 30, c + Math.sin(a) * 30, 6, 3, a, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e6d4ac'; g.fillRect(Math.round(c + Math.cos(a) * 30) - 1, Math.round(c + Math.sin(a) * 30) - 1, 2, 2);
    }
    disco(20, '#c49a52'); disco(18, '#2f3f5f'); disco(10, '#8d4641'); disco(5, '#c49a52');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.fillStyle = '#e6d4ac'; g.fillRect(Math.round(c + Math.cos(a) * 14) - 1, Math.round(c + Math.sin(a) * 14) - 1, 3, 3); }
  }) });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.75, 40), alfombra);
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; k.grupo.add(rug);

  // ---------------------------------------------------------------- mesa y sillas

  // Mesa de pedestal con patas de garra y tapa de cuero verde con borde lustrado.
  k.cil(k.grupo, 1.85, 1.85, 0.1, k.pulido('#7a5234', 45), 0, 0.76, 0, 32);
  fino(k.cil(k.grupo, 1.52, 1.52, 0.03, VERDE_OSC, 0, 0.855, 0, 32));
  fino(k.cil(k.grupo, 1.47, 1.47, 0.032, '#3b5c4a', 0, 0.856, 0, 32));
  k.cil(k.grupo, 1.8, 1.7, 0.08, MADERA, 0, 0.68, 0, 32);
  k.cil(k.grupo, 0.2, 0.3, 0.6, MADERA, 0, 0.1, 0, 12);
  k.cil(k.grupo, 0.36, 0.36, 0.1, MADERA_OSC, 0, 0.6, 0, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.caja(k.grupo, 0.14, 0.14, 0.8, MADERA, Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4, a);
    fino(k.cil(k.grupo, 0.07, 0.08, 0.06, ORO, Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78, 8));
  }
  // Sillas de cuero con tachas: mismas posiciones y alturas que las plazas verificadas.
  const posiciones = [[-1.25, -2.7], [1.25, -2.7], [2.7, -1.25], [2.7, 1.25], [1.25, 2.7], [-1.25, 2.7], [-2.7, 1.25], [-2.7, -1.25]];
  const asientos = posiciones.map(([x, z]) => {
    const mira = mirarAlCentro(x, z), g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(mira.x, mira.y); k.grupo.add(g);
    for (const a of [-0.32, 0.32]) for (const b of [-0.3, 0.32]) k.cil(g, 0.045, 0.035, 0.44, MADERA_OSC, a, 0, b, 6);
    k.caja(g, 0.86, 0.1, 0.82, MADERA, 0, 0.42, 0);
    k.caja(g, 0.8, 0.1, 0.76, CUERO, 0, 0.52, 0.01);
    fino(k.caja(g, 0.82, 0.02, 0.02, ORO, 0, 0.47, 0.42));
    // Respaldo bajo: a quien está de espaldas a la cámara se le ve medio cuerpo.
    k.caja(g, 0.86, 0.4, 0.12, MADERA, 0, 0.48, -0.4);
    k.caja(g, 0.68, 0.24, 0.05, CUERO, 0, 0.58, -0.33);
    for (let i = 0; i < 3; i++) fino(k.caja(g, 0.025, 0.025, 0.01, ORO, (i - 1) * 0.2, 0.76, -0.305));
    for (const a of [-0.38, 0.38]) fino(k.cil(g, 0.04, 0.03, 0.08, MADERA_OSC, a, 0.88, -0.4, 6));
    return lugar(x, 0.62, z, mira, 0.4);
  });

  // ---------------------------------------------------------------- sobre la mesa

  // Lámparas de banquero: base de bronce, pantalla de vidrio verde que brilla por debajo.
  const pantallasLampara: THREE.MeshLambertMaterial[] = [];
  for (const x of [-0.8, 0.8]) {
    fino(k.caja(k.grupo, 0.3, 0.035, 0.18, ORO, x, MESA, 0));
    fino(k.cil(k.grupo, 0.018, 0.018, 0.3, ORO, x, MESA + 0.035, 0, 6));
    k.caja(k.grupo, 0.44, 0.13, 0.22, k.mat('#3f7a52', 0.45), x, MESA + 0.29, 0);
    fino(k.caja(k.grupo, 0.46, 0.03, 0.24, ORO, x, MESA + 0.27, 0));
    const foco = k.mat(x < 0 ? '#ffe9a2' : '#ffe9a3', 1.4);
    pantallasLampara.push(foco);
    fino(k.caja(k.grupo, 0.38, 0.02, 0.18, foco, x, MESA + 0.265, 0));
    fino(k.caja(k.grupo, 0.008, 0.1, 0.008, ORO, x + 0.12, MESA + 0.17, 0.1));
  }
  // Libro abierto en el que alguien da vuelta las páginas.
  const lx = 0.25, lz = 0.6;
  k.caja(k.grupo, 0.62, 0.02, 0.44, '#7c4543', lx, MESA, lz, 0.25);
  const libroAbierto = new THREE.Group(); libroAbierto.position.set(lx, MESA + 0.02, lz); libroAbierto.rotation.y = 0.25; k.grupo.add(libroAbierto);
  for (const lado of [-1, 1]) fino(k.caja(libroAbierto, 0.28, 0.035, 0.4, PAPEL, lado * 0.145, 0, 0)).rotation.z = lado * -0.06;
  for (const lado of [-1, 1]) for (let i = 0; i < 6; i++) fino(k.caja(libroAbierto, 0.2, 0.004, 0.012, '#8a7a60', lado * 0.15, 0.04, -0.14 + i * 0.05));
  const pagina = k.vivo(new THREE.Group()); pagina.position.set(0, 0.04, 0); libroAbierto.add(pagina);
  fino(k.caja(pagina, 0.27, 0.004, 0.38, '#fbf0d0', 0.135, 0, 0));
  // Pila de libros, lupa, tintero con pluma, anteojos, mapa enrollado, vela y té.
  for (const [i, c] of ['#426879', '#a58045', '#503a57', '#8d4641'].entries()) {
    k.caja(k.grupo, 0.36 - i * 0.03, 0.06, 0.26 - i * 0.01, c, -0.95, MESA + i * 0.06, -0.85, 0.5 + i * 0.25);
    fino(k.caja(k.grupo, 0.34 - i * 0.03, 0.045, 0.24 - i * 0.01, CREMA, -0.94, MESA + i * 0.06 + 0.008, -0.85, 0.5 + i * 0.25));
  }
  const lupa = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16), k.mat(ORO)); lupa.rotation.x = -Math.PI / 2; lupa.position.set(0.95, MESA + 0.015, -0.7); k.grupo.add(lupa);
  fino(k.cil(k.grupo, 0.075, 0.075, 0.006, new THREE.MeshPhongMaterial({ color: '#cfe6f0', shininess: 100, specular: '#ffffff', transparent: true, opacity: 0.5 }), 0.95, MESA + 0.012, -0.7, 14));
  fino(k.caja(k.grupo, 0.16, 0.025, 0.03, MADERA_OSC, 1.09, MESA, -0.78, -0.5));
  k.cil(k.grupo, 0.05, 0.06, 0.07, '#1d2433', -0.55, MESA, 0.95, 8);
  fino(k.cil(k.grupo, 0.025, 0.025, 0.02, ORO, -0.55, MESA + 0.07, 0.95, 6));
  const pluma = fino(k.caja(k.grupo, 0.02, 0.28, 0.06, '#f4f0e6', -0.53, MESA + 0.12, 0.95)); pluma.rotation.z = -0.4;
  for (const dx of [-0.045, 0.045]) { const lente = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 4, 12), k.mat('#2a1c26')); lente.rotation.x = -Math.PI / 2; lente.position.set(0.3 + dx, MESA + 0.008, -1.05); k.grupo.add(lente); }
  fino(k.caja(k.grupo, 0.03, 0.006, 0.006, '#2a1c26', 0.3, MESA + 0.008, -1.05));
  const rollo = fino(k.cil(k.grupo, 0.045, 0.045, 0.55, '#e8d8b0', 1.15, MESA, 0.55, 8)); rollo.rotation.set(0, 0.6, Math.PI / 2); rollo.position.y = MESA + 0.045;
  fino(k.cil(k.grupo, 0.05, 0.05, 0.03, '#8d4641', 1.15, MESA, 0.55, 8)).position.y = MESA + 0.045;
  fino(k.cil(k.grupo, 0.07, 0.08, 0.03, ORO, -1.15, MESA, 0.35, 8));
  fino(k.cil(k.grupo, 0.03, 0.03, 0.14, PAPEL, -1.15, MESA + 0.03, 0.35, 6));
  const llamaMesa = k.mat('#ffb050', 1.8);
  const velaMesa = fino(k.caja(k.grupo, 0.025, 0.05, 0.025, llamaMesa, -1.15, MESA + 0.18, 0.35));
  fino(k.cil(k.grupo, 0.09, 0.09, 0.012, CREMA, -0.25, MESA, -0.65, 10));
  k.cil(k.grupo, 0.05, 0.04, 0.06, '#e6eef0', -0.25, MESA + 0.012, -0.65, 10);
  fino(k.cil(k.grupo, 0.045, 0.045, 0.005, '#b06a3a', -0.25, MESA + 0.07, -0.65, 10));
  vapor(k, k.grupo, -0.25, MESA + 0.1, -0.65, 3);

  // ---------------------------------------------------------------- norte: estanterías, escalera, fichero y óleo

  estanteria(k, n, -4.55, -0.85, 2.75, 11, 5, nSuelo);
  estanteria(k, n, 0.85, 4.55, 2.75, 23, 5, nSuelo);
  k.punto(n, -2.7, -4.8, 'alcanzar');
  k.punto(n, 2.7, -4.8, 'alcanzar');
  // Escalera de biblioteca colgada de un riel de bronce, con ruedas al pie.
  const riel = fino(k.cil(n, 0.02, 0.02, 3.7, ORO, 2.7, 0, -4.5, 6)); riel.rotation.z = Math.PI / 2; riel.position.y = 2.55;
  for (const x of [0.95, 4.45]) fino(k.caja(n, 0.04, 0.04, 0.12, ORO, x, 2.53, -4.53));
  const escalera = new THREE.Group(); escalera.position.set(3.0, 0, -3.85); escalera.rotation.x = -0.25; n.add(escalera);
  for (const x of [-0.22, 0.22]) k.caja(escalera, 0.05, 2.62, 0.07, MADERA_CLARA, x, 0, 0);
  for (let y = 0.3; y < 2.5; y += 0.3) fino(k.caja(escalera, 0.44, 0.035, 0.06, MADERA_CLARA, 0, y, 0));
  for (const x of [-0.22, 0.22]) { fino(k.cil(escalera, 0.04, 0.04, 0.03, '#2a1c26', x, 0.0, 0.02, 8)).rotation.z = Math.PI / 2; fino(k.caja(escalera, 0.03, 0.08, 0.1, ORO, x, 2.58, -0.03)); }
  // Fichero de cajoncitos con portaetiquetas de bronce.
  const cajones = new THREE.MeshLambertMaterial({ map: textura(32, 36, g => {
    g.fillStyle = '#3d2a20'; g.fillRect(0, 0, 32, 36);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 3 ? '#6e4a32' : '#74503a'; g.fillRect(x * 8 + 1, y * 6 + 1, 7, 5);
      g.fillStyle = '#e6d4ac'; g.fillRect(x * 8 + 3, y * 6 + 2, 3, 1);
      g.fillStyle = '#c49a52'; g.fillRect(x * 8 + 4, y * 6 + 4, 1, 1);
    }
  }) });
  k.caja(nSuelo, 1.3, 1.12, 0.5, MADERA, 0, 0, -4.74);
  dorso(k, nSuelo, -0.65, 0.65, 1.12, -4.99, MADERA_OSC, MADERA_CLARA); // con la pared baja se lo ve de atrás
  fino(k.caja(nSuelo, 1.22, 1.0, 0.012, cajones, 0, 0.08, -4.485));
  k.caja(nSuelo, 1.38, 0.05, 0.56, k.pulido(MADERA_CLARA, 40), 0, 1.12, -4.74);
  for (const [i, c] of [CREMA, PAPEL].entries()) fino(k.caja(nSuelo, 0.18, 0.05, 0.12, c, -0.35 + i * 0.03, 1.17 + i * 0.05, -4.7, i * 0.3));
  fino(k.cil(nSuelo, 0.06, 0.07, 0.04, ORO, 0.4, 1.17, -4.68, 10));
  fino(k.cil(nSuelo, 0.012, 0.012, 0.04, ORO, 0.4, 1.21, -4.68, 6));
  // Óleo de paisaje con marco dorado y su lámpara de cuadro.
  const oleo = new THREE.MeshLambertMaterial({ map: textura(28, 22, g => {
    const cielo = g.createLinearGradient(0, 0, 0, 12); cielo.addColorStop(0, '#41a6f6'); cielo.addColorStop(1, '#ffcd75');
    g.fillStyle = cielo; g.fillRect(0, 0, 28, 13);
    g.fillStyle = '#566c86'; g.beginPath(); g.moveTo(0, 13); g.lineTo(7, 5); g.lineTo(12, 10); g.lineTo(18, 4); g.lineTo(28, 12); g.lineTo(28, 14); g.lineTo(0, 14); g.fill();
    g.fillStyle = '#f4f4f4'; g.fillRect(17, 4, 2, 1); g.fillRect(6, 6, 2, 1);
    g.fillStyle = '#38b764'; g.fillRect(0, 13, 28, 9);
    g.fillStyle = '#73eff7'; g.fillRect(6, 15, 14, 3);
    g.fillStyle = '#257179'; for (const x of [2, 4, 22, 25]) g.fillRect(x, 10, 2, 8);
    g.fillStyle = '#5d275d'; g.fillRect(0, 19, 28, 3);
  }) });
  k.caja(n, 1.18, 0.9, 0.06, ORO, 0, 1.45, -4.96);
  fino(k.caja(n, 1.04, 0.76, 0.065, oleo, 0, 1.52, -4.955));
  fino(k.caja(n, 0.5, 0.04, 0.06, ORO, 0, 2.43, -4.86));
  const lamparaCuadro = k.mat('#ffe9a4', 1.4);
  fino(k.caja(n, 0.46, 0.015, 0.04, lamparaCuadro, 0, 2.42, -4.85));
  fino(k.caja(n, 0.04, 0.12, 0.03, ORO, 0, 2.43, -4.93));

  // ---------------------------------------------------------------- oeste: estanterías, busto y mapa

  estanteria(k, o, 1.0, 4.55, 2.75, 37, 5, oSuelo);
  estanteria(k, o, -3.6, -1.0, 2.75, 53, 5, oSuelo);
  k.punto(o, 2.7, -4.8, 'alcanzar');
  // Pedestal de mármol con un busto y una placa.
  k.caja(oSuelo, 0.5, 0.08, 0.5, MARMOL, 0, 0, -4.6);
  k.cil(oSuelo, 0.18, 0.2, 1.0, MARMOL, 0, 0.08, -4.6, 10);
  k.caja(oSuelo, 0.46, 0.06, 0.46, MARMOL, 0, 1.08, -4.6);
  k.caja(oSuelo, 0.34, 0.16, 0.22, MARMOL, 0, 1.14, -4.62);
  k.cil(oSuelo, 0.07, 0.08, 0.1, MARMOL, 0, 1.3, -4.62, 8);
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), k.mat(MARMOL)); cabeza.position.set(0, 1.5, -4.6); cabeza.scale.set(0.85, 1.05, 0.95); cabeza.castShadow = true; oSuelo.add(cabeza);
  fino(k.caja(oSuelo, 0.16, 0.05, 0.05, '#c8c2b8', 0, 1.6, -4.66));
  fino(k.caja(oSuelo, 0.22, 0.07, 0.01, ORO, 0, 0.7, -4.405));
  // Mapa antiguo enmarcado entre dos apliques de vela.
  const mapa = new THREE.MeshLambertMaterial({ map: textura(30, 20, g => {
    const r = azar(7);
    g.fillStyle = '#e8d4a4'; g.fillRect(0, 0, 30, 20);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,110,60,0.18)'; g.fillRect(Math.floor(r() * 30), Math.floor(r() * 20), 2, 1); }
    g.fillStyle = '#8fb0a0'; g.fillRect(1, 1, 28, 18);
    g.fillStyle = '#c9a874';
    for (const [x, y, rx, ry] of [[7, 7, 5, 4], [9, 13, 3, 4], [19, 6, 6, 3], [22, 12, 4, 3], [25, 16, 2, 1]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(80,60,40,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1, 10.5); g.lineTo(29, 10.5); g.moveTo(15.5, 1); g.lineTo(15.5, 19); g.stroke();
    g.fillStyle = '#8d4641'; g.fillRect(26, 2, 1, 4); g.fillRect(24, 3, 5, 1);
    g.strokeStyle = '#6b4a2a'; g.strokeRect(0.5, 0.5, 29, 19);
  }) });
  k.caja(o, 1.6, 1.1, 0.05, MADERA_OSC, 0, 1.75, -4.96);
  fino(k.caja(o, 1.5, 1.0, 0.055, mapa, 0, 1.8, -4.955));
  const velasAplique: THREE.Mesh[] = [];
  const llamaAplique = k.mat('#ffb051', 1.7);
  for (const x of [-0.75, 0.75]) {
    fino(k.caja(o, 0.08, 0.2, 0.04, ORO, x * 1.3, 1.8, -4.97));
    fino(k.caja(o, 0.03, 0.03, 0.18, ORO, x * 1.3, 1.85, -4.88));
    fino(k.cil(o, 0.05, 0.04, 0.03, ORO, x * 1.3, 1.85, -4.8, 8));
    fino(k.cil(o, 0.022, 0.022, 0.12, PAPEL, x * 1.3, 1.88, -4.8, 6));
    velasAplique.push(fino(k.caja(o, 0.025, 0.05, 0.025, llamaAplique, x * 1.3, 2.01, -4.8)));
  }
  // Pila de libros en el piso, junto a la estantería sur.
  for (let i = 0; i < 6; i++) k.caja(oSuelo, 0.34 - (i % 3) * 0.03, 0.07, 0.26, LOMOS[(i * 5) % LOMOS.length], -4.0, i * 0.07, -4.5, i * 0.35);

  // ---------------------------------------------------------------- este: ventanal con banco, helechos, telescopio y globo

  ventana(k, e, { x: 0, z: -4.99, giro: 0, base: 1.0, ancho: 2.6, alto: 1.75, marco: ORO, paisaje: 'jardin', haz: 1.1, hojas: [3, 3], cortinas: '#885b54' });
  // Banco de lectura bajo la ventana: almohadón, almohadas, libros y una manta (en las puntas: el medio es para
  // sentarse). Dos van a sentarse ahí un rato a charlar o a mostrarse el celular.
  k.caja(eSuelo, 2.4, 0.42, 0.55, MADERA, 0, 0, -4.72);
  for (const x of [-0.6, 0.6]) fino(k.caja(eSuelo, 1.1, 0.3, 0.01, MADERA_CLARA, x, 0.06, -4.44));
  k.caja(eSuelo, 2.36, 0.1, 0.52, CUERO, 0, 0.42, -4.72);
  for (const [x, c, rz] of [[-1.05, '#426879', 0.25], [-0.85, '#c49a52', -0.1], [1.02, VERDE, -0.2]] as const) fino(k.caja(eSuelo, 0.3, 0.3, 0.12, c, x, 0.5, -4.86, 0)).rotation.z = rz;
  const manta = new THREE.MeshLambertMaterial({ map: textura(8, 8, g => { g.fillStyle = '#d8c09a'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#426c56'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 1); g.fillRect(2, 0, 1, 8); g.fillRect(5, 0, 1, 8); }) });
  k.caja(eSuelo, 0.36, 0.04, 0.5, manta, 0.98, 0.52, -4.7, 0.1);
  k.caja(eSuelo, 0.36, 0.3, 0.04, manta, 0.98, 0.24, -4.45, 0.1);
  for (const [i, c] of ['#8d4641', '#3a5f69', CREMA].entries()) k.caja(eSuelo, 0.26, 0.05, 0.2, c, -1.0, 0.52 + i * 0.05, -4.6, i * 0.3);
  const [banco] = k.pareja(eSuelo, 'charlar', [-0.5, -4.05], [0.5, -4.05]);
  banco.asiento = k.asiento(eSuelo, -0.5, 0.52, -4.68, 0, 1, 0.3);
  banco.par!.asiento = k.asiento(eSuelo, 0.5, 0.52, -4.68, 0, 1, 0.3);
  // Helechos sobre pies de madera a los dos lados de la ventana.
  const frondas: THREE.Object3D[] = [];
  for (const x of [-1.95, 1.95]) {
    k.cil(e, 0.16, 0.2, 0.62, MADERA, x, 0, -4.65, 8);
    k.cil(e, 0.18, 0.14, 0.24, '#b0704a', x, 0.62, -4.65, 10);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const f = new THREE.Group(); f.position.set(x, 0.84, -4.65); f.rotation.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9); e.add(f);
      fino(k.caja(f, 0.09, 0.42, 0.03, i % 2 ? HOJA : '#4c8a54', 0, 0, 0)).rotation.y = a;
      frondas.push(f);
    }
  }
  mecer(k, frondas, 0.05, 0.6);
  // Estantería baja al noreste y un telescopio de bronce mirando por la ventana.
  estanteria(k, e, -4.55, -3.1, 1.3, 71, 2, eSuelo);
  k.cil(e, 0.1, 0.12, 0.2, '#3a5f69', -4.2, 1.38, -4.75, 8);
  adorno(k, e, -3.5, 1.38, -4.75, 3);
  const tele = new THREE.Group(); tele.position.set(-2.35, 0, -4.3); tele.rotation.y = 0.9; e.add(tele);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const pata = fino(k.caja(tele, 0.03, 1.15, 0.03, MADERA_OSC, Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17)); pata.rotation.set(Math.cos(a) * -0.16, 0, Math.sin(a) * 0.16); }
  const tubo = k.cil(tele, 0.05, 0.07, 0.9, ORO, 0, 0, 0, 10); tubo.rotation.x = Math.PI / 2 - 0.45; tubo.position.set(0, 1.18, 0);
  fino(k.cil(tele, 0.075, 0.075, 0.06, MADERA_OSC, 0, 1.12, 0, 10));

  // Globo terráqueo sobre pie de madera, inclinado en su eje y girando despacio.
  const globoTex = textura(48, 24, g => {
    g.fillStyle = '#5a8fa8'; g.fillRect(0, 0, 48, 24);
    g.fillStyle = '#d8c48e';
    for (const [x, y, w, h] of [[4, 4, 8, 6], [7, 10, 4, 9], [18, 3, 7, 5], [19, 9, 6, 8], [27, 3, 14, 7], [36, 11, 5, 4], [40, 16, 5, 4]]) g.fillRect(x, y, w, h);
    g.fillStyle = '#a7b07a'; g.fillRect(6, 5, 3, 3); g.fillRect(29, 4, 5, 3); g.fillRect(20, 11, 3, 3);
    g.fillStyle = 'rgba(255,255,255,0.25)'; for (let x = 0; x < 48; x += 6) g.fillRect(x, 0, 1, 24); g.fillRect(0, 12, 48, 1);
  });
  const gx = 3.6, gz = -4.3;
  k.punto(e, gx, gz, 'manos'); // lo hace girar
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const pata = fino(k.caja(e, 0.05, 0.75, 0.05, MADERA_OSC, gx + Math.sin(a) * 0.22, 0, gz + Math.cos(a) * 0.22)); pata.rotation.set(Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); }
  k.cil(e, 0.4, 0.4, 0.04, MADERA, gx, 0.72, gz, 16);
  const eje = new THREE.Group(); eje.position.set(gx, 1.08, gz); eje.rotation.z = 0.4; e.add(eje);
  const meridiano = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.015, 4, 24), k.mat(ORO)); meridiano.castShadow = true; eje.add(meridiano);
  const globo = k.vivo(new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), new THREE.MeshLambertMaterial({ map: globoTex })));
  globo.castShadow = true; eje.add(globo);

  // ---------------------------------------------------------------- sur: reloj de péndulo, escritorio y rincón de lectura

  // Reloj de pie con esfera que marca la hora local y péndulo que oscila.
  const rx = -2.6;
  k.caja(s, 0.74, 0.3, 0.42, MADERA_OSC, rx, 0, -4.76);
  k.caja(s, 0.62, 1.4, 0.36, MADERA, rx, 0.3, -4.78);
  k.caja(s, 0.72, 0.62, 0.4, MADERA, rx, 1.7, -4.77);
  k.caja(s, 0.8, 0.08, 0.44, MADERA_OSC, rx, 2.32, -4.76);
  fino(k.caja(s, 0.46, 0.12, 0.3, MADERA_CLARA, rx, 2.4, -4.78));
  fino(k.cil(s, 0.04, 0.04, 0.12, ORO, rx, 2.52, -4.78, 8));
  fino(k.caja(s, 0.48, 1.2, 0.02, '#2a2420', rx, 0.4, -4.59));
  fino(k.caja(s, 0.04, 1.2, 0.03, ORO, rx - 0.25, 0.4, -4.585));
  fino(k.caja(s, 0.04, 1.2, 0.03, ORO, rx + 0.25, 0.4, -4.585));
  reloj(k, s, rx, 2.0, -4.6, 0, 0.2, '#f4ead0', MADERA_OSC);
  const pendulo = k.vivo(new THREE.Group()); pendulo.position.set(rx, 1.58, -4.66); s.add(pendulo);
  fino(k.caja(pendulo, 0.025, 0.85, 0.02, ORO, 0, -0.85, 0));
  const pesa = fino(k.cil(pendulo, 0.12, 0.12, 0.03, ORO, 0, -0.93, 0, 16)); pesa.rotation.x = Math.PI / 2;
  // Escritorio de escribir con lámpara verde, tintero, carta a medio escribir y velas.
  const ex = 0.3;
  k.caja(sSuelo, 1.5, 0.06, 0.62, k.pulido('#7a5234', 45), ex, 0.74, -4.66);
  for (const x of [ex - 0.55, ex + 0.55]) k.caja(sSuelo, 0.4, 0.74, 0.58, MADERA, x, 0, -4.67);
  for (const x of [ex - 0.55, ex + 0.55]) for (let i = 0; i < 3; i++) { fino(k.caja(sSuelo, 0.34, 0.2, 0.01, MADERA_CLARA, x, 0.06 + i * 0.23, -4.375)); fino(k.caja(sSuelo, 0.06, 0.02, 0.02, ORO, x, 0.17 + i * 0.23, -4.37)); }
  fino(k.caja(sSuelo, 1.3, 0.3, 0.32, MADERA_OSC, ex, 0.8, -4.85));
  for (let i = 0; i < 5; i++) fino(k.caja(sSuelo, 0.22, 0.24, 0.01, MADERA_CLARA, ex - 0.5 + i * 0.25, 0.83, -4.685));
  fino(k.caja(sSuelo, 0.3, 0.004, 0.4, PAPEL, ex + 0.05, 0.8, -4.4, 0.15));
  for (let i = 0; i < 4; i++) fino(k.caja(sSuelo, 0.2 - (i % 2) * 0.05, 0.003, 0.012, '#3a3040', ex + 0.04, 0.805, -4.52 + i * 0.05, 0.15));
  k.cil(sSuelo, 0.035, 0.045, 0.05, '#1d2433', ex - 0.25, 0.8, -4.45, 8);
  const pluma2 = fino(k.caja(sSuelo, 0.015, 0.22, 0.05, '#f4f0e6', ex - 0.24, 0.85, -4.45)); pluma2.rotation.z = 0.5;
  const bancoLamp = k.mat('#ffe9a5', 1.4);
  fino(k.caja(sSuelo, 0.24, 0.03, 0.14, ORO, ex + 0.45, 0.8, -4.62));
  fino(k.cil(sSuelo, 0.014, 0.014, 0.24, ORO, ex + 0.45, 0.83, -4.62, 6));
  k.caja(sSuelo, 0.36, 0.1, 0.18, k.mat('#3f7a52', 0.45), ex + 0.45, 1.03, -4.6);
  fino(k.caja(sSuelo, 0.3, 0.015, 0.14, bancoLamp, ex + 0.45, 1.02, -4.6));
  const velasEscritorio = [-0.48, -0.38].map((dx, i) => {
    fino(k.cil(sSuelo, 0.04, 0.05, 0.03, ORO, ex + dx, 0.8, -4.7, 8));
    fino(k.cil(sSuelo, 0.02, 0.02, 0.16 - i * 0.05, PAPEL, ex + dx, 0.83, -4.7, 6));
    return fino(k.caja(sSuelo, 0.02, 0.04, 0.02, llamaMesa, ex + dx, 0.99 - i * 0.05 + 0.01, -4.7));
  });
  // Silla del escritorio, apenas separada.
  const silla = new THREE.Group(); silla.position.set(ex, 0, -4.0); silla.rotation.y = 0.2; sSuelo.add(silla);
  for (const a of [-0.2, 0.2]) for (const b of [-0.18, 0.18]) k.cil(silla, 0.03, 0.025, 0.44, MADERA_OSC, a, 0, b, 6);
  k.caja(silla, 0.5, 0.06, 0.46, MADERA, 0, 0.44, 0);
  k.caja(silla, 0.44, 0.04, 0.4, CUERO, 0, 0.5, 0);
  k.caja(silla, 0.5, 0.5, 0.05, MADERA, 0, 0.5, 0.21);
  // Tres láminas botánicas sobre el escritorio.
  for (let i = 0; i < 3; i++) {
    const x = ex - 0.5 + i * 0.5;
    k.caja(s, 0.36, 0.46, 0.04, MADERA_OSC, x, 1.45, -4.97);
    fino(k.caja(s, 0.3, 0.4, 0.045, CREMA, x, 1.48, -4.96));
    fino(k.caja(s, 0.02, 0.24, 0.05, HOJA, x, 1.54, -4.955));
    fino(k.caja(s, 0.12, 0.08, 0.05, ['#8d4641', '#c49a52', '#426879'][i], x + (i - 1) * 0.02, 1.7, -4.955, 0)).rotation.z = 0.4;
  }
  // Rincón de lectura: sillón orejero de cuero, lámpara de pie, mesita con té, libros y un puf.
  const sillon = new THREE.Group(); sillon.position.set(3.75, 0, -4.15); sillon.rotation.y = 0.55; sSuelo.add(sillon);
  for (const a of [-0.38, 0.38]) for (const b of [-0.32, 0.32]) k.cil(sillon, 0.04, 0.03, 0.14, MADERA_OSC, a, 0, b, 6);
  k.caja(sillon, 0.95, 0.32, 0.85, CUERO, 0, 0.14, 0);
  k.caja(sillon, 0.78, 0.12, 0.7, '#8a4535', 0, 0.46, 0.05);
  k.caja(sillon, 0.95, 0.8, 0.2, CUERO, 0, 0.46, -0.36);
  for (const a of [-1, 1]) {
    k.caja(sillon, 0.16, 0.36, 0.78, CUERO_OSC, a * 0.45, 0.46, 0);
    k.caja(sillon, 0.2, 0.42, 0.22, CUERO_OSC, a * 0.42, 0.82, -0.28);
  }
  for (let i = 0; i < 5; i++) fino(k.caja(sillon, 0.03, 0.03, 0.01, ORO, -0.3 + i * 0.15, 0.9, -0.255));
  fino(k.caja(sillon, 0.3, 0.06, 0.22, '#426879', 0.18, 0.58, 0.12, 0.4));
  k.cil(sSuelo, 0.24, 0.26, 0.38, CUERO_OSC, 2.75, 0, -3.65, 12);
  fino(k.cil(sSuelo, 0.22, 0.22, 0.02, ORO, 2.75, 0.38, -3.65, 12));
  k.cil(sSuelo, 0.24, 0.24, 0.04, k.pulido(MADERA, 40), 2.75, 0.62, -4.6, 14);
  k.cil(sSuelo, 0.03, 0.05, 0.6, MADERA_OSC, 2.75, 0.02, -4.6, 6);
  k.cil(sSuelo, 0.16, 0.18, 0.03, MADERA_OSC, 2.75, 0, -4.6, 10);
  fino(k.cil(sSuelo, 0.08, 0.08, 0.012, CREMA, 2.68, 0.66, -4.56, 10));
  k.cil(sSuelo, 0.045, 0.04, 0.06, '#e6eef0', 2.68, 0.672, -4.56, 8);
  vapor(k, sSuelo, 2.68, 0.76, -4.56, 3);
  for (const [i, c] of ['#503a57', '#a58045'].entries()) fino(k.caja(sSuelo, 0.24, 0.05, 0.18, c, 2.82, 0.66 + i * 0.05, -4.68, i * 0.4));
  k.cil(s, 0.2, 0.24, 0.04, MADERA_OSC, 4.45, 0, -4.55, 10);
  k.cil(s, 0.022, 0.022, 1.55, ORO, 4.45, 0.04, -4.55, 6);
  const pantallaPie = k.mat('#ffd98b', 1.1);
  k.cil(s, 0.18, 0.28, 0.32, k.mat('#c9a070', 0.25), 4.45, 1.5, -4.55, 12);
  fino(k.cil(s, 0.24, 0.24, 0.01, pantallaPie, 4.45, 1.495, -4.55, 12));
  for (let i = 0; i < 7; i++) k.caja(sSuelo, 0.3 - (i % 3) * 0.03, 0.06, 0.24, LOMOS[(i * 7 + 2) % LOMOS.length], 2.2, i * 0.06, -4.6, i * 0.4 - 0.6);

  // ---------------------------------------------------------------- ajedrez, gramófono y charla

  // Mesita de ajedrez en el rincón noroeste, para dos: pie torneado, tablero de damero con borde, piezas, un reloj
  // de ajedrez que alterna la luz y dos piezas que se mueven por turnos mientras juegan.
  const AX = -3.5, AZ = -3.35, AY = 0.56, CASILLA = 0.055, NEGRO = '#2a1c1a';
  const ajedrez = k.pareja(k.grupo, 'ajedrez', [AX - 0.58, AZ], [AX + 0.58, AZ], [AX, AZ]);
  fino(k.cil(k.grupo, 0.2, 0.22, 0.04, MADERA_OSC, AX, 0, AZ, 12));
  k.cil(k.grupo, 0.045, 0.06, AY - 0.04, MADERA, AX, 0.04, AZ, 8);
  k.caja(k.grupo, 0.56, 0.04, 0.56, MADERA_OSC, AX, AY - 0.04, AZ);
  fino(k.caja(k.grupo, CASILLA * 8, 0.012, CASILLA * 8, new THREE.MeshLambertMaterial({ map: textura(8, 8, g => {
    for (let i = 0; i < 64; i++) { g.fillStyle = (i + Math.floor(i / 8)) % 2 ? '#3a2418' : '#e8d4a8'; g.fillRect(i % 8, Math.floor(i / 8), 1, 1); }
  }) }), AX, AY, AZ));
  const casilla = (c: number, f: number) => [AX + (c - 3.5) * CASILLA, AZ + (f - 3.5) * CASILLA] as const;
  const pieza = (padre: THREE.Object3D, color: string, x: number, z: number, alto: number) => {
    fino(k.cil(padre, 0.018, 0.022, alto, color, x, AY + 0.012, z, 8));
    fino(k.cil(padre, 0.014, 0.014, 0.02, color, x, AY + 0.012 + alto, z, 8));
  };
  for (const [c, f, color, alto] of [[0, 1, CREMA, 0.04], [2, 1, CREMA, 0.04], [5, 1, CREMA, 0.04], [3, 0, CREMA, 0.07], [6, 0, CREMA, 0.055], [1, 6, NEGRO, 0.04], [4, 6, NEGRO, 0.04], [6, 6, NEGRO, 0.04], [4, 7, NEGRO, 0.07], [2, 7, NEGRO, 0.055]] as const) {
    const [x, z] = casilla(c, f); pieza(k.grupo, color, x, z, alto);
  }
  const moviles = [CREMA, NEGRO].map(color => { const g = k.vivo(new THREE.Group()); k.grupo.add(g); pieza(g, color, 0, 0, 0.06); g.position.y = 0; k.fundir(g); return g; });
  k.caja(k.grupo, 0.14, 0.06, 0.06, MADERA, AX, AY, AZ + 0.25);
  const relojes = [k.mat('#ff6a4a', 1.2), k.mat('#ff6a4b', 1.2)];
  relojes.forEach((m, i) => fino(k.caja(k.grupo, 0.03, 0.02, 0.012, m, AX + (i ? 0.035 : -0.035), AY + 0.02, AZ + 0.282)));

  // Gramófono en el rincón noreste: mueble, plato que gira, brazo y una bocina de bronce; con alguien dándole cuerda,
  // suena: el disco gira y suben notas.
  const GX = 3.85, GZ = -4.1;
  const gramofono = k.punto(n, GX, GZ + 0.24, 'gramofono', 0.5); // con nombre propio: así suena (`sonido.ts`)
  const musica = new THREE.Group(); nSuelo.add(musica);
  k.caja(musica, 0.5, 0.48, 0.46, MADERA_OSC, GX, 0, GZ);
  k.caja(musica, 0.54, 0.04, 0.5, k.pulido(MADERA_CLARA, 40), GX, 0.48, GZ);
  fino(k.caja(musica, 0.4, 0.3, 0.02, MADERA, GX, 0.08, GZ + 0.23));
  const plato = k.vivo(new THREE.Group()); plato.position.set(GX - 0.05, 0.53, GZ + 0.03); musica.add(plato);
  fino(k.cil(plato, 0.17, 0.17, 0.012, '#1a1414', 0, 0, 0, 16));
  fino(k.caja(plato, 0.06, 0.016, 0.06, '#c4584f', 0.06, 0, 0));
  fino(k.cil(musica, 0.03, 0.03, 0.08, ORO, GX + 0.17, 0.52, GZ - 0.12, 8));
  const brazoG = fino(k.caja(musica, 0.02, 0.02, 0.22, ORO, GX + 0.09, 0.6, GZ - 0.05)); brazoG.rotation.y = 0.6;
  const bocina = k.cil(musica, 0.22, 0.03, 0.42, k.pulido(ORO, 60, '#fff0c0'), 0, 0, 0, 14);
  bocina.position.set(GX + 0.12, 0.92, GZ - 0.12); bocina.rotation.set(-0.7, 0, 0.35);
  const boca = fino(k.cil(musica, 0.2, 0.2, 0.01, '#2a1a12', 0, 0, 0, 14)); boca.position.copy(bocina.position).add(new THREE.Vector3(-0.07, 0.17, 0.13)); boca.rotation.copy(bocina.rotation);
  for (let i = 0; i < 3; i++) fino(k.cil(musica, 0.06, 0.06, 0.004, ['#c4584f', '#426879', '#a58045'][i], GX - 0.36, 0.005 + i * 0.006, GZ + 0.15 + i * 0.01, 12));
  const notas = particulas(k, musica, 5, {
    color: '#fff0b0', tam: 0.05, vida: 2, brillo: true,
    pos: (q, u, t, out) => out.set(GX + 0.05 + (q[0] - 0.5) * 0.4 + Math.sin(t * 2.5 + q[1] * 6) * 0.08, 1.05 + u * 0.8, GZ + 0.2 + (q[2] - 0.5) * 0.3),
  });

  // Dos que charlan de pie frente al reloj de péndulo.
  k.pareja(k.grupo, 'charlar', [1.35, 3.75], [2.1, 3.75]);
  // Junto a las estanterías del oeste, uno saca un libro y se lo da al otro, que lo hojea mientras el primero le cuenta.
  const [libro] = k.pareja(k.grupo, 'prestar', [-4.05, 1.55], [-4.05, 2.3]);
  libro.lleva = 'libro';

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    // Ajedrez: con los dos jugando, cada 2,3 s mueve uno (blancas y negras por turno) y el reloj cambia de lado.
    const juegan = vivo && ajedrez[0].uso + ajedrez[1].uso > 0, turno = Math.floor(t / 2.3), u = (t % 2.3) / 2.3;
    moviles.forEach((g, i) => {
      const jugada = Math.floor(turno / 2) + i * 3, mueve = juegan && turno % 2 === i;
      const [x0, z0] = casilla(1 + (jugada * 3) % 6, i ? 5 - (jugada % 2) : 2 + (jugada % 2)), [x1, z1] = casilla(1 + ((jugada + 1) * 3) % 6, i ? 5 - ((jugada + 1) % 2) : 2 + ((jugada + 1) % 2));
      const k2 = mueve ? THREE.MathUtils.smoothstep(u, 0.55, 0.8) : turno % 2 === i ? 0 : 1;
      g.position.set(THREE.MathUtils.lerp(x0, x1, k2), Math.sin(k2 * Math.PI) * 0.06, THREE.MathUtils.lerp(z0, z1, k2));
    });
    relojes.forEach((m, i) => { m.emissiveIntensity = juegan ? (turno % 2 === i ? 1.8 : 0.15) : 0.4; });
    // Gramófono: suena con alguien al lado.
    const suena = vivo && gramofono.uso > 0;
    plato.rotation.y = suena ? -t * 3.5 : 0;
    notas.visible = suena;
  });

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#fff0cf', '#5a4636', 1.5], noche: ['#8a94c4', '#3e3430', 1.2], sol: { dir: [8, 7, 1], i: 2.2, luna: 0.45 } });
  const lamparas = [-0.8, 0.8].map((x, i) => luz.practica('#ffd98a', 3.2, x, 1.05, 0, { alcance: 4.5, deDia: 0.25, emisivos: [pantallasLampara[i]] }));
  const pie = luz.practica('#ffcf80', 3.0, -4.35, 1.45, 4.35, { alcance: 5, deDia: 0.1, emisivos: [pantallaPie] });
  const cuadro = luz.practica('#ffe0a0', 1, 0, 2.3, -4.7, { deDia: 0.2, emisivos: [lamparaCuadro], falsa: true });
  const escritorio = luz.practica('#ffd98a', 1, -0.75, 1.0, 4.6, { deDia: 0.15, emisivos: [bancoLamp], falsa: true });
  const velas = luz.practica('#ffb050', 1, 0, 1, 0, { deDia: 0.6, parpadeo: 'vela', emisivos: [llamaMesa, llamaAplique], falsa: true });
  llamas(k, [velaMesa, ...velasEscritorio, ...velasAplique], 0.05, 9);
  for (const l of lamparas) {
    charco(k, k.grupo, l.luz.position.x, MESA + 0.01, 0, 1.6, 1.4, '#ffd98a', 0.32, () => l.f);
    halo(k, k.grupo, l.luz.position.x, MESA + 0.26, 0, 0.28, '#ffe9a2', 0.4, () => l.f);
  }
  charco(k, s, 4.0, 0.03, -4.0, 2.4, 2.2, '#ffcf80', 0.3, () => pie.f);
  halo(k, s, 4.45, 1.55, -4.55, 0.45, '#ffd98b', 0.45, () => pie.f);
  charco(k, n, 0, 1.9, -4.9, 1.3, 1.1, '#ffe0a0', 0.32, () => cuadro.f).rotation.set(0, 0, 0);
  halo(k, n, 0, 2.38, -4.8, 0.2, '#ffe9a4', 0.4, () => cuadro.f);
  charco(k, sSuelo, ex + 0.3, 0.805, -4.5, 0.9, 0.6, '#ffd98a', 0.38, () => escritorio.f);
  halo(k, sSuelo, ex + 0.45, 1.02, -4.6, 0.2, '#ffe9a5', 0.4, () => escritorio.f);
  halo(k, k.grupo, -1.15, MESA + 0.2, 0.35, 0.12, '#ffb050', 0.55, () => velas.f);
  for (const dx of [-0.48, -0.38]) halo(k, sSuelo, ex + dx, 0.98, -4.7, 0.09, '#ffb050', 0.5, () => velas.f);
  for (const x of [-0.975, 0.975]) {
    halo(k, o, x, 2.02, -4.8, 0.14, '#ffb050', 0.55, () => velas.f);
    charco(k, o, x, 2.05, -4.95, 0.6, 0.7, '#ffb050', 0.22, () => velas.f).rotation.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- vida

  // Polvo que flota en toda la sala, más visible con el sol.
  particulas(k, k.grupo, 26, {
    color: '#e6cd8b', tam: 0.028, vida: 16, brillo: true,
    densidad: h => 0.35 + h.dia * 0.65,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 7 + Math.sin(t * 0.21 + q[2] * 7) * 0.25, 0.6 + ((q[1] + u * 0.4) % 1) * 2, (q[2] - 0.5) * 7 + Math.cos(t * 0.17 + q[0] * 6) * 0.25),
  });
  // Polillas que rondan la lámpara de pie de noche.
  particulas(k, s, 4, {
    color: '#fff0c8', tam: 0.03, vida: 7, brillo: true,
    densidad: h => h.noche,
    pos: (q, u, t, out) => {
      const a = u * Math.PI * 2 * (q[0] < 0.5 ? 1 : -1) + q[1] * 6;
      out.set(4.45 + Math.cos(a) * (0.3 + q[2] * 0.15), 1.6 + Math.sin(t * 2.3 + q[0] * 9) * 0.12, -4.4 + Math.sin(a) * (0.3 + q[2] * 0.15) * 0.6);
    },
  });

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    pendulo.rotation.z = vivo ? Math.sin(t * 2.6) * 0.16 : 0;
    globo.rotation.y = vivo ? t * 0.15 : 0.8;
    // Cada nueve segundos se da vuelta una página, de derecha a izquierda.
    const u = vivo ? Math.min(1, ((t % 9) - 7) / 1.2) : 0;
    pagina.rotation.z = u > 0 ? Math.PI * (u * u * (3 - 2 * u)) : 0;
    pagina.position.y = 0.04 + Math.sin(Math.max(0, u) * Math.PI) * 0.01;
  });

  // El sillón orejero: alguien va a leer un rato (al final de la lista: con rutinas rápidas va primero).
  k.sentarse(k.asiento(sillon, 0, 0.58, 0.08, 0, 1, 0.3), ['leer', 'leer', 'dormitar']);

  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  detallesEnAsientos(k, 'biblioteca', asientos.map(l => ({ l, respaldo: [0.4, 0.26], mesa: [1.3, MESA] })));
  return k.sala('biblioteca', '#151b16', asientos);
}
