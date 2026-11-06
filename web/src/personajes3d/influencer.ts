// Influencer del Abismo: bola lila esponjosa con la cara en un hueco negro y un celular enorme que brilla.
// Hoja: assets/personajes/influencer/fuente.webp. Cadera en el origen. La bola entera es la cabeza.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const LILA = '#c3a9ea', CREMA = '#fbf3e3', VACIO = '#0e0c12', PIERNAS = '#2a2730', TELEFONO = '#26252c';
const C: V3 = [0, 0.4, 0], R: V3 = [0.28, 0.28, 0.21];

const OJO = { x: 0.13, y: 0.46, r: [0.09, 0.09] as [number, number], pupila: 0.5 };
const OJOS: EstiloCara = { piel: VACIO, tinta: '#000000', trazo: 0.022, ojos: [OJO, { ...OJO, parpado: 0.5 }] }; // su derecha, caído
// A tamaño de sala: ojos más grandes y separados, y el caído menos caído, para que se vean dentro del hueco negro.
const OJO_CHICO = { ...OJO, x: 0.15, r: [0.13, 0.13] as [number, number] };
const OJOS_CHICOS: EstiloCara = { ...OJOS, ojos: [OJO_CHICO, { ...OJO_CHICO, parpado: 0.3 }] };
const BOCA: EstiloCara = { piel: VACIO, tinta: '#8d80a8', trazo: 0.024, boca: { y: 0.68, ancho: 0.13, sonrisa: -0.35, interior: '#ff8fb1', lengua: '#e2557c' } };

/** Aro crema, hueco negro y adentro un ojo caído con ojera rosa (su derecha) y otro bien abierto. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const cx = w / 2, cy = h / 2;
  g.fillStyle = CREMA; g.beginPath(); g.ellipse(cx, cy, w * 0.495, h * 0.495, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = VACIO; g.beginPath(); g.ellipse(cx, cy, w * 0.37, h * 0.37, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#000000'; g.lineWidth = w * 0.02; g.stroke();
  pintarCara(e.chico ? OJOS_CHICOS : OJOS, g, w, h, e);
  if (e.estado !== 'ausente' && !e.chico) {
    g.strokeStyle = '#e88aa8'; g.lineWidth = w * 0.018;
    g.beginPath(); g.arc(cx - w * 0.13, h * 0.49, w * 0.085, 0.5, Math.PI - 0.5); g.stroke();
  }
  pintarCara(BOCA, g, w, h, e);
}

/** Pelusa del borde y la espalda: bultos repartidos en espiral, salvo en el hueco de la cara. */
const pelusa: Pieza[] = Array.from({ length: 30 }, (_, i): Pieza | null => {
  const y = 1 - (2 * (i + 0.5)) / 30, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.55) return null;
  const t = 0.06 + (i % 3) * 0.008;
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [t, t, t * 0.8], seg: [10, 7] }, pos: [C[0] + d[0] * R[0] * 0.8, C[1] + d[1] * R[1] * 0.8, C[2] + d[2] * R[2] * 0.8], color: LILA, contorno: 0.7 };
}).filter((p): p is Pieza => p !== null);

const brazo = (l: 'I' | 'D', hombro: V3, codo: V3, mano: V3): Pieza[] => [
  { en: 'brazo' + l, forma: { tipo: 'capsula', de: hombro, a: codo, r: 0.04 }, color: LILA },
  { en: 'antebrazo' + l, forma: { tipo: 'capsula', de: codo, a: mano, r: 0.038 }, color: LILA },
];

export default {
  familia: 'bola',
  caracter: {
    giroMax: 0.8, ritmo: 1.2, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.1, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0.08, ceja: 0 },
    // Revisa el celular: lo acerca, lo mira de reojo y desliza con el pulgar.
    gestoPropio: {
      duracion: 2.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.8, 1);
        p.brazo[0].adelante += 0.35 * e; p.brazo[0].codo += 0.25 * e; p.brazo[0].muneca += 0.12 * Math.sin(u * 30) * e;
        p.giroCabeza += 0.3 * e; p.ladeo += 0.1 * e; p.mirada += e; p.parpado = Math.max(p.parpado, 0.4 * e);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.1, 0] },
    // Su izquierda sostiene el celular al lado de la cara; la derecha descansa en la rodilla y es la que gesticula.
    brazoI: { padre: 'torso', en: [0.2, 0.24, 0.08] },
    antebrazoI: { padre: 'brazoI', en: [0.3, 0.2, 0.17] },
    manoI: { padre: 'antebrazoI', en: [0.27, 0.32, 0.23] },
    brazoD: { padre: 'torso', en: [-0.2, 0.17, 0.1] },
    antebrazoD: { padre: 'brazoD', en: [-0.24, 0.1, 0.18] },
    manoD: { padre: 'antebrazoD', en: [-0.14, 0.08, 0.25] },
    piernaI: { padre: null, en: [0.12, 0.04, 0.24], espejo: true },
  },
  cara: { en: 'cabeza', pos: [-0.02, 0.43, 0.19], t: [0.44, 0.44], sobre: { centro: C, r: R }, pintar: cara },
  piezas: [
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R }, pos: C, color: LILA },
    ...pelusa,

    ...brazo('I', [0.2, 0.24, 0.08], [0.3, 0.2, 0.17], [0.27, 0.32, 0.23]),
    ...brazo('D', [-0.2, 0.17, 0.1], [-0.24, 0.1, 0.18], [-0.14, 0.08, 0.25]),
    { en: 'manoD', forma: { tipo: 'elipsoide', r: [0.055, 0.038, 0.05] }, pos: [-0.135, 0.08, 0.265], color: LILA },
    // Celular grande con la pantalla al frente; por detrás, la tapa oscura con la cámara.
    { en: 'manoI', forma: { tipo: 'caja', t: [0.12, 0.2, 0.024], radio: 0.012 }, pos: [0.25, 0.41, 0.26], rot: [0, -12, 0], color: TELEFONO },
    { en: 'manoI', forma: { tipo: 'caja', t: [0.098, 0.17, 0.006], radio: 0 }, pos: [0.247, 0.41, 0.273], rot: [0, -12, 0], color: '#c9fbff', contorno: 0 },
    { en: 'manoI', forma: { tipo: 'cilindro', r: [0.014, 0.014], h: 0.008 }, pos: [0.28, 0.48, 0.246], rot: [90, 0, 0], color: '#5b5966', contorno: 0 },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.045, 0.045] }, pos: [0.29, 0.34, 0.25], color: LILA },
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.24, 0.35, 0.27], a: [0.22, 0.37, 0.28], r: 0.016 }, color: LILA, contorno: 0.6 },

    // Piernas negras gorditas con pies redondos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.06, 0.04], a: [0.12, 0.04, 0.24], r: 0.075 }, color: PIERNAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.04, 0.24], a: [0.12, -0.16, 0.25], r: 0.065 }, color: PIERNAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.045, 0.09] }, pos: [0.12, -0.2, 0.29], color: PIERNAS, espejo: true },
  ],
} satisfies Descripcion;
