// Tostadora Filósofa: tostadora cromada con boina, anteojos redondos y bigote. Al hablar, las tostadas saltan.
// Hoja: assets/personajes/tostadora-filosofa/fuente.webp. La caja es cabeza y cuerpo; cadera en el origen.
// Las tostadas cuelgan de la `mandibula`, que sube derecha con la boca (`sigue`): saltan como disparadas.
import type { Descripcion, Pieza } from './armador';
import { pintarCara, type EstiloCara, type Expresion } from './cara';
import { envolvente } from './animacion';

const CROMO = '#a4a7af', RANURA = '#3a3a42', TOSTADA = '#f2b33d', MIGA = '#ffd27a', NEGRO = '#1d1d23', GUANTE = '#b4b5bc', TINTA = '#141418';

const estilo: EstiloCara = {
  piel: CROMO, trazo: 0.028,
  ojos: { x: 0.215, y: 0.36, r: [0.145, 0.155], pupila: 0.4 },
  cejas: { y: 0.05, largo: 0.2, grosor: 0.028, angulo: -0.2 },
  boca: { y: 0.86, ancho: 0.19, sonrisa: 0.25 },
};

/** Cara común, más los anteojos redondos y el bigote de manubrio encima. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(estilo, g, w, h, e);
  const oy = 0.36 * h, ox = 0.215 * w, r = 0.18 * w;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.026;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * ox, oy, r, 0, Math.PI * 2); g.stroke(); }
  g.beginPath(); g.moveTo(w / 2 - ox + r, oy); g.quadraticCurveTo(w / 2, oy - r * 0.35, w / 2 + ox - r, oy); g.stroke();
  for (const l of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + l * (ox + r), oy - r * 0.2); g.lineTo(w / 2 + l * w * 0.48, oy - r * 0.35); g.stroke(); }
  // Bigote: dos lóbulos gordos que terminan en rulo hacia arriba.
  const my = 0.7 * h - e.boca * h * 0.04;
  g.fillStyle = TINTA;
  for (const l of [-1, 1]) {
    const x = (k: number) => w / 2 + l * k * w;
    g.beginPath();
    g.moveTo(x(0), my - h * 0.06);
    g.quadraticCurveTo(x(0.14), my - h * 0.11, x(0.24), my - h * 0.01);
    g.quadraticCurveTo(x(0.3), my - h * 0.08, x(0.28), my - h * 0.12);
    g.quadraticCurveTo(x(0.36), my - h * 0.05, x(0.28), my + h * 0.06);
    g.quadraticCurveTo(x(0.14), my + h * 0.11, x(0), my + h * 0.04);
    g.fill();
  }
}

const tostada = (x: number, rz: number): Pieza => ({
  en: 'mandibula', color: TOSTADA, pos: [x, 0.455, -0.02], rot: [0, 0, rz], contorno: 0.8,
  forma: { tipo: 'extrusion', prof: 0.034, bisel: 0.008, contorno: [[-0.055, 0], [0.055, 0], [0.058, 0.09], [0.072, 0.115], [0.06, 0.14], [0.025, 0.148], [0, 0.138], [-0.025, 0.148], [-0.06, 0.14], [-0.072, 0.115], [-0.058, 0.09]] },
});

const dedos = (x: number, y: number, z: number): Pieza[] => [0.026, 0, -0.026].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.017 }, color: GUANTE, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'objeto',
  caracter: {
    giroMax: 0.7, ritmo: 1.2, respira: 0.01, manos: 'mano', apertura: 0,
    escucha: { ladeo: 0.07, parpado: 0.45, ceja: 0.15 },
    reposo: { parpado: 0.12, ceja: 0 },
    // Se toca el bigote y mira para arriba, pensando.
    gestoPropio: {
      duracion: 2.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.25, 0.75, 1), roce = Math.sin(Math.PI * 6 * u) * envolvente(u, 0.25, 0.32, 0.68, 0.75);
        p.brazo[1].alza += 0.35 * e; p.brazo[1].adelante += 1.35 * e; p.brazo[1].codo += 1.55 * e + 0.1 * roce;
        p.cabeceo -= 0.12 * e; p.ladeo += 0.06 * e; p.ceja += 0.4 * e; p.parpado = Math.max(p.parpado, 0.35 * e);
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.32, 0.172], t: [0.5, 0.36], pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.05, 0] },
    // Las tostadas saltan derechas hacia arriba al hablar: la mandíbula se traslada, no gira.
    mandibula: { padre: 'cabeza', en: [0, 0.455, 0], sigue: { canal: 'boca', mueve: [0, 0.2, 0] } },
    brazoI: { padre: 'cabeza', en: [0.272, 0.2, 0.05], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.3, 0.1, 0.15], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.07, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.11, 0.03, 0.27], espejo: true },
  },
  piezas: [
    // La caja cromada con su ranura y la palanca del costado izquierdo.
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.56, 0.42, 0.34], radio: 0.08 }, pos: [0, 0.3, 0], color: CROMO },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.34, 0.02, 0.07], radio: 0.008 }, pos: [0, 0.508, -0.02], color: RANURA, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [-0.17, 0.47, 0.163], a: [0.13, 0.47, 0.163], r: 0.012 }, color: '#f2f3f6', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.012, 0.2, 0.026], radio: 0 }, pos: [0.281, 0.31, -0.05], color: RANURA, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.05, 0.026, 0.07], radio: 0.008 }, pos: [0.298, 0.37, -0.05], color: '#55575e', contorno: 0.6 },

    // Boina negra ladeada, con su cabito. Va con las tostadas: al saltar la levantan en vez de atravesarla.
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.2, 0.065, 0.18] }, pos: [0.02, 0.655, -0.04], rot: [-8, 0, -8], color: NEGRO },
    { en: 'mandibula', forma: { tipo: 'capsula', de: [0.03, 0.715, -0.05], a: [0.04, 0.75, -0.06], r: 0.014 }, color: NEGRO, contorno: 0.6 },

    // Las dos tostadas, asomando de la ranura.
    tostada(0.072, -8), tostada(-0.072, 8),
    { en: 'mandibula', forma: { tipo: 'caja', t: [0.09, 0.08, 0.004], radio: 0 }, pos: [0.072, 0.535, -0.0015], rot: [0, 0, -8], color: MIGA, contorno: 0, espejo: true },

    // Brazos negros con guantes claros, apoyados en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.272, 0.2, 0.05], a: [0.3, 0.1, 0.15], r: 0.038 }, color: NEGRO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.3, 0.1, 0.15], a: [0.17, 0.07, 0.26], r: 0.036 }, color: NEGRO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.062, 0.042, 0.06] }, pos: [0.165, 0.065, 0.28], color: GUANTE, espejo: true },
    ...dedos(0.16, 0.06, 0.285),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.112, 0.07, 0.27], a: [0.097, 0.05, 0.295], r: 0.016 }, color: GUANTE, espejo: true, contorno: 0.6 },

    // Piernas negras con zapatos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.05, 0.05], a: [0.11, 0.03, 0.27], r: 0.058 }, color: NEGRO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.11, 0.03, 0.27], a: [0.112, -0.22, 0.28], r: 0.052 }, color: NEGRO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.064, 0.042, 0.092] }, pos: [0.113, -0.255, 0.31], color: '#101014', espejo: true },
  ],
} satisfies Descripcion;
