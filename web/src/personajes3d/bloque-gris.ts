// Bloque Gris: hombre de piedra cuadrado, ceño fruncido, nariz de ladrillo y cinturón marrón con rombo.
// Hoja: assets/personajes/bloque-gris/fuente.webp. Cadera en el origen. El bloque es cabeza y cuerpo a la vez y va
// en el torso: de piedra, gira entero hacia quien habla y al dormirse apenas se inclina (`ausente`).
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const PIEDRA = '#8f8a82', SOMBRA = '#6f6b65', NARIZ = '#b06a52', CINTO = '#7a4632', CINTO_CLARO = '#a08068', TINTA = '#141418';
const AN = 0.5, FO = 0.44, BASE = 0.02, ALTO = 0.64; // el bloque: ancho, fondo, piso y alto

const ESTILO: EstiloCara = {
  piel: PIEDRA, trazo: 0.025,
  ojos: { x: 0.24, y: 0.3, r: [0.125, 0.085], blanco: '#f4eedb', pupila: 0.45 },
  boca: { y: 0.72, ancho: 0.26, sonrisa: -0.05, interior: '#5a1e1c', lengua: '#c4646a' },
};

/** Ojos cansados de párpado pesado con ojeras, grietas en las mejillas y la boca recta de pocos amigos. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  g.strokeStyle = SOMBRA; g.lineWidth = w * 0.018; g.lineCap = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.25;
    // Ojera y grieta que baja de la mejilla hacia la boca.
    g.beginPath(); g.arc(cx, h * 0.33, w * 0.1, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.beginPath(); g.moveTo(w / 2 + l * w * 0.42, h * 0.45); g.lineTo(w / 2 + l * w * 0.36, h * 0.58); g.lineTo(w / 2 + l * w * 0.4, h * 0.72); g.stroke();
    // Ceño: rayita gruesa sobre cada ojo, que baja hacia adentro.
    if (e.estado !== 'ausente') {
      const y = h * 0.16 - e.ceja * h * 0.04;
      g.strokeStyle = TINTA; g.lineWidth = w * 0.03;
      g.beginPath(); g.moveTo(cx - l * w * 0.1, y + h * 0.03); g.lineTo(cx + l * w * 0.1, y - h * 0.01); g.stroke();
      g.strokeStyle = SOMBRA; g.lineWidth = w * 0.018;
    }
  }
}

const dedos = (x: number, y: number, z: number): Pieza[] => [0.034, 0, -0.034].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.025], a: [x + dx * 1.1, y - 0.045, z + 0.06], r: 0.022 }, color: PIEDRA, espejo: true, contorno: 0.5,
}));

export default {
  familia: 'objeto', temple: 'seco',
  caracter: {
    ausente: { inclina: 0.04, cabeceo: 0 }, // de piedra: al dormirse apenas se inclina
    giroMax: 1.8, ritmo: 1.0, respira: 0.008, manos: 'mano',
    escucha: { ladeo: 0.04, parpado: 0.45, ceja: -0.2 },
    reposo: { parpado: 0.38, ceja: -0.3 },
    // Se rasca la nariz de piedra con el dedo, sin cambiar la cara.
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const e = envolvente(u, 0, 0.25, 0.75, 1), rasca = Math.sin(u * 40) * envolvente(u, 0.25, 0.3, 0.7, 0.75);
        p.brazo[1].alza += 0.4 * e; p.brazo[1].adelante += 1.3 * e; p.brazo[1].codo += 1.7 * e + 0.15 * rasca;
        p.inclina += 0.04 * e; p.parpado = Math.max(p.parpado, 0.55 * e);
      },
    },
  },
  cara: { en: 'torso', pos: [0, 0.47, FO / 2 + 0.002], t: [0.46, 0.34], pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    brazoI: { padre: 'torso', en: [0.25, 0.4, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.33, 0.2, 0.08], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.18, 0.1, 0.3], espejo: true },
    piernaI: { padre: null, en: [0.13, 0.05, 0.33], espejo: true },
  },
  piezas: [
    // Bloque de piedra con aristas apenas gastadas y cinturón de dos franjas con su rombo.
    { en: 'torso', forma: { tipo: 'caja', t: [AN, ALTO, FO], radio: 0.035 }, pos: [0, BASE + ALTO / 2, 0], color: PIEDRA },
    { en: 'torso', forma: { tipo: 'caja', t: [AN + 0.016, 0.05, FO + 0.016], radio: 0.01 }, pos: [0, 0.135, 0], color: CINTO_CLARO, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'caja', t: [AN + 0.016, 0.07, FO + 0.016], radio: 0.012 }, pos: [0, 0.075, 0], color: CINTO, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'caja', t: [0.075, 0.075, 0.025], radio: 0.008 }, pos: [0, 0.11, FO / 2 + 0.015], rot: [0, 0, 45], esc: [0.75, 1.2, 1], color: '#a8583e', contorno: 0.6 },

    // Nariz de ladrillo en cuña, que asoma de perfil.
    { en: 'torso', forma: { tipo: 'extrusion', contorno: [[0, 0.07], [0, -0.07], [0.085, -0.08], [0.03, 0.06]], prof: 0.065, bisel: 0.008 }, pos: [0, 0.5, FO / 2 - 0.005], rot: [0, -90, 0], color: NARIZ },

    // Brazos gruesos y redondos, manos grandes sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.25, 0.4, 0], a: [0.33, 0.2, 0.08], r: 0.075 }, color: PIEDRA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.33, 0.2, 0.08], a: [0.18, 0.11, 0.28], r: 0.065 }, color: PIEDRA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.075, 0.05, 0.07] }, pos: [0.175, 0.105, 0.31], color: PIEDRA, espejo: true },
    ...dedos(0.17, 0.095, 0.32),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.11, 0.11, 0.3], a: [0.095, 0.085, 0.34], r: 0.022 }, color: PIEDRA, espejo: true, contorno: 0.5 },

    // Piernas cuadradas y pies de bloque. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'caja', t: [0.15, 0.13, 0.32], radio: 0.03 }, pos: [0.13, 0.06, 0.18], color: PIEDRA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.14, 0.3, 0.14], radio: 0.03 }, pos: [0.13, -0.09, 0.32], color: PIEDRA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.16, 0.08, 0.2], radio: 0.025 }, pos: [0.13, -0.24, 0.35], color: SOMBRA, espejo: true },
  ],
} satisfies Descripcion;
