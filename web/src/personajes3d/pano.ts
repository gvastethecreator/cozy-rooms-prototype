// Pano: cabeza negra enorme llena de ojos de aro rojo, sobre un cuerpito negro agachado.
// Hoja: assets/personajes/pano/fuente.webp. Cadera en el origen; el armador lo lleva a la altura común.
// Los ojos de adelante van pintados en la cara (parpadean y se entornan); los de atrás y los costados son piezas,
// con un párpado gris en el hueso `parpados`, que sigue al párpado: escondido adentro de la cabeza, sale al cerrarse.
import type { Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';

const CABEZA = '#111115', CUERPO = '#34343a', BLANCO = '#f6f4ee', ROJO = '#e0262e', PARPADO = '#5a5a62', TINTA = '#0b0b10';
const C: V3 = [0, 0.5, 0], R = 0.27;

/**
 * Un ojo pintado: almendra blanca, aro rojo y pupila; el párpado gris baja con `parpado`. Alegre, lo negro de la
 * cabeza sube desde abajo (media luna); de sorpresa, el párpado sube y la pupila se achica.
 */
function ojo(g: CanvasRenderingContext2D, x: number, y: number, rx: number, e: Expresion, cerrado: boolean) {
  const ry = rx * 0.6, alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  if (cerrado) { g.strokeStyle = BLANCO; g.lineWidth = Math.max(2, rx * 0.25); g.beginPath(); g.ellipse(x, y, rx * 0.8, ry * 0.4, 0, 0.2, Math.PI - 0.2); g.stroke(); return; }
  g.fillStyle = BLANCO; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.save(); g.clip();
  const px = x + e.mirada * rx * 0.25;
  g.fillStyle = ROJO; g.beginPath(); g.arc(px, y, ry * 0.85, 0, Math.PI * 2); g.fill();
  g.fillStyle = TINTA; g.beginPath(); g.arc(px, y, ry * 0.38 * (1 - 0.4 * sorpresa), 0, Math.PI * 2); g.fill();
  const parpado = (e.parpado > 0.9 ? e.parpado : e.parpado * (1 - 0.75 * alegre)) * (1 - sorpresa);
  if (parpado > 0.02) { g.fillStyle = PARPADO; g.fillRect(x - rx, y - ry, rx * 2, 2 * ry * parpado); }
  if (alegre > 0.05) {
    const abajo = y + ry - 0.9 * ry * alegre;
    g.fillStyle = CABEZA; g.beginPath(); g.moveTo(x - rx, y + ry); g.lineTo(x - rx, abajo + ry * 0.3 * alegre); g.quadraticCurveTo(x, abajo - ry * 0.5 * alegre, x + rx, abajo + ry * 0.3 * alegre); g.lineTo(x + rx, y + ry); g.fill();
  }
  g.restore();
}

function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const cerrado = e.estado === 'ausente' || e.parpado > 0.92;
  ojo(g, w / 2, h * 0.46, w * 0.27, e, cerrado);
  for (const [x, y, r] of [[0, 0.1, 0.13], [-0.29, 0.21, 0.12], [0.29, 0.21, 0.12], [-0.41, 0.52, 0.09], [0.41, 0.52, 0.09], [-0.28, 0.83, 0.11], [0.28, 0.83, 0.11]])
    ojo(g, w / 2 + x * w, y * h, r * w, e, cerrado);
  // Sonrisa finita blanca; al hablar, boca roja bien abierta.
  const by = h * 0.7;
  g.lineCap = 'round';
  if (e.boca > 0.05 && e.estado !== 'ausente') {
    const alto = h * (0.05 + e.boca * 0.1), m = w * 0.13;
    g.fillStyle = '#b8262e'; g.beginPath(); g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by - alto * 0.2, w / 2 + m, by);
    g.quadraticCurveTo(w / 2, by + alto * 2, w / 2 - m, by); g.fill();
    g.fillStyle = '#f08585'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.75, m * 0.5, alto * 0.35, 0, 0, Math.PI * 2); g.fill();
  } else {
    const alegre = emo(e, 'alegre'), s = (e.estado === 'escucha' ? 1.2 : 0.8) + 1.4 * alegre, m = w * (0.08 + 0.04 * alegre);
    g.strokeStyle = BLANCO; g.lineWidth = w * 0.02;
    g.beginPath(); g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by + h * 0.04 * s, w / 2 + m, by); g.stroke();
  }
}

/** Ojo de pieza sobre la cabeza: `a` gira alrededor de la vertical y `b` baja (negativo sube), en grados. */
const ojo3d = (a: number, b: number, s: number): Pieza[] => {
  const ra = (a * Math.PI) / 180, rb = (b * Math.PI) / 180, n: V3 = [Math.sin(ra), -Math.cos(ra) * Math.sin(rb), Math.cos(ra) * Math.cos(rb)];
  const en = (k: number): V3 => [C[0] + n[0] * (R + k), C[1] + n[1] * (R + k), C[2] + n[2] * (R + k)];
  return [
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [s, s * 0.62, 0.02], seg: [12, 6] }, pos: en(-0.012), rot: [b, a, 0], color: BLANCO, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [s * 0.52, s * 0.52, 0.02], seg: [10, 6] }, pos: en(-0.006), rot: [b, a, 0], color: ROJO, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [s * 0.22, s * 0.22, 0.02], seg: [8, 4] }, pos: en(-0.001), rot: [b, a, 0], color: TINTA, contorno: 0 },
    { en: 'parpados', forma: { tipo: 'elipsoide', r: [s * 1.06, s * 0.68, 0.02], seg: [12, 6] }, pos: en(0.003), rot: [b, a, 0], color: PARPADO, contorno: 0 },
  ];
};

const dedos = (x: number, y: number, z: number): Pieza[] => [0.022, 0, -0.022].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.04, z + 0.04], r: 0.014 }, color: CUERPO, espejo: true, contorno: 0.5,
}));

export default {
  caracter: {
    giroMax: 1.0, ritmo: 1.3, respira: 0.018, manos: 'mano',
    escucha: { ladeo: 0.12, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0.05, ceja: 0 },
  },
  cara: { en: 'cabeza', pos: [0, 0.49, 0.2], t: [0.48, 0.46], sobre: { centro: C, r: [R, R, R] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.27, 0.01] },
    // Al 85 % del tamaño los párpados quedan adentro de la cabeza; con el ojo cerrado, sobre los ojos.
    parpados: { padre: 'cabeza', en: C, sigue: { canal: 'parpado', de: [0.85, 0.85, 0.85] } },
    brazoI: { padre: 'torso', en: [0.1, 0.2, 0.02], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.15, 0.1, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.1, 0.08, 0.2], espejo: true },
    piernaI: { padre: null, en: [0.09, 0.04, 0.22], espejo: true },
  },
  piezas: [
    // Cuerpito agachado y cuello finito.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.12, 0.14, 0.1] }, pos: [0, 0.13, 0], color: CUERPO },
    { en: 'torso', forma: { tipo: 'capsula', de: [0, 0.2, 0], a: [0, 0.28, 0.01], r: 0.04 }, color: CUERPO, contorno: 0.6 },

    // La cabeza llena de ojos.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [R, R, R], seg: [22, 14] }, pos: C, color: CABEZA },
    ...ojo3d(0, -72, 0.075), ...ojo3d(180, -58, 0.07),
    ...[[90, -12, 0.075], [82, 34, 0.06], [122, -42, 0.065], [128, 12, 0.07], [160, -18, 0.065], [152, 42, 0.06]].flatMap(([a, b, s]) => [...ojo3d(a, b, s), ...ojo3d(-a, b, s)]),
    ...ojo3d(180, 14, 0.075),

    // Bracitos con las manos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.1, 0.2, 0.02], a: [0.15, 0.1, 0.1], r: 0.03 }, color: CUERPO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.15, 0.1, 0.1], a: [0.1, 0.08, 0.2], r: 0.028 }, color: CUERPO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.042, 0.026, 0.045] }, pos: [0.095, 0.075, 0.22], color: CUERPO, espejo: true },
    ...dedos(0.09, 0.07, 0.235),

    // Piernas cortas y gruesas. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.08, 0.05, 0.02], a: [0.09, 0.04, 0.22], r: 0.055 }, color: CUERPO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.09, 0.04, 0.22], a: [0.09, -0.16, 0.23], r: 0.048 }, color: CUERPO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.054, 0.035, 0.07] }, pos: [0.09, -0.19, 0.25], color: CUERPO, espejo: true },
  ],
} satisfies Descripcion;
