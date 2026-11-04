// Cubo Amarillo: un cubo blando con dos puntitos de ojos y la boca recta, totalmente inexpresivo.
// Hoja: assets/personajes/cubo-amarillo/fuente.webp. El cubo es cabeza y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza } from './armador';
import type { Expresion } from './cara';

const AMARILLO = '#f9cc06', BRILLO = '#fff6b8', TINTA = '#141418';

/** Cara pintada: puntos, boca recta con su rayita; media luna al hablar, párpados de «ya sé» al escuchar. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  g.fillStyle = g.strokeStyle = TINTA; g.lineCap = 'round'; g.lineWidth = w * 0.05;
  const ox = w * 0.19, oy = h * 0.36, r = w * 0.07;
  const dormido = e.estado === 'ausente', escucha = e.estado === 'escucha';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * ox;
    g.beginPath();
    if (dormido || e.parpado > 0.6) { g.moveTo(cx - r * 1.2, oy); g.quadraticCurveTo(cx, oy + r * 0.9, cx + r * 1.2, oy); g.stroke(); continue; }
    if (escucha || e.parpado > 0.3) {
      // Medio punto debajo de un párpado recto, un poco caído hacia afuera.
      g.arc(cx, oy + r * 0.3, r * 0.95, 0, Math.PI); g.fill();
      g.beginPath(); g.moveTo(cx - l * r * 1.7, oy - r * 0.05); g.lineTo(cx + l * r * 1.5, oy + r * 0.35); g.stroke();
      continue;
    }
    g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
  }
  const by = h * 0.66, m = w * 0.21;
  g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    // Media luna negra: arriba recta, abajo redonda; crece con la sílaba.
    const alto = h * (0.1 + e.boca * 0.14), ancho = m * 0.62;
    g.moveTo(w / 2 - ancho, by - alto * 0.3); g.lineTo(w / 2 + ancho, by - alto * 0.3);
    g.quadraticCurveTo(w / 2 + ancho, by + alto, w / 2, by + alto); g.quadraticCurveTo(w / 2 - ancho, by + alto, w / 2 - ancho, by - alto * 0.3);
    g.fill();
  } else if (escucha) {
    g.moveTo(w / 2 - m * 0.55, by - h * 0.02); g.quadraticCurveTo(w / 2, by + h * 0.09, w / 2 + m * 0.55, by - h * 0.02); g.stroke();
  } else {
    const k = dormido ? 0.4 : 1;
    g.moveTo(w / 2 - m * k, by); g.lineTo(w / 2 + m * k, by); g.stroke();
    if (!dormido) { g.lineWidth = w * 0.035; g.beginPath(); g.moveTo(w / 2 - w * 0.035, by + h * 0.075); g.lineTo(w / 2 + w * 0.035, by + h * 0.075); g.stroke(); }
  }
}

const dedos = (x: number, y: number, z: number): Pieza[] => [0.026, 0, -0.026].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.017 }, color: AMARILLO, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'blando', temple: 'lento',
  caracter: {
    giroMax: 0.6, ritmo: 1.1, respira: 0.01, manos: 'mano',
    escucha: { ladeo: 0.03, parpado: 0, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
  },
  cara: { en: 'cabeza', pos: [0, 0.31, 0.257], t: [0.48, 0.4], pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.05, 0] },
    brazoI: { padre: 'cabeza', en: [0.275, 0.17, 0.06], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.32, 0.08, 0.15], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.18, 0.06, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.03, 0.27], espejo: true },
  },
  piezas: [
    // El cubo, con un brillo en la esquina de arriba.
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.56, 0.5, 0.5], radio: 0.09 }, pos: [0, 0.29, 0], color: AMARILLO },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.15, 0.525, 0.21], a: [0.215, 0.49, 0.21], r: 0.02 }, color: BRILLO, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.014, 0.014, 0.01], seg: [8, 6] }, pos: [0.235, 0.455, 0.225], color: BRILLO, contorno: 0 },

    // Brazos finitos que salen de los costados y bajan a las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.275, 0.17, 0.06], a: [0.32, 0.08, 0.15], r: 0.036 }, color: AMARILLO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.32, 0.08, 0.15], a: [0.18, 0.06, 0.26], r: 0.034 }, color: AMARILLO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.06, 0.04, 0.058] }, pos: [0.165, 0.06, 0.28], color: AMARILLO, espejo: true },
    ...dedos(0.16, 0.055, 0.285),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.115, 0.065, 0.27], a: [0.1, 0.045, 0.295], r: 0.015 }, color: AMARILLO, espejo: true, contorno: 0.6 },

    // Piernas cortas y gorditas con pies redondos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.05, 0.06], a: [0.12, 0.03, 0.27], r: 0.062 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.03, 0.27], a: [0.125, -0.22, 0.28], r: 0.056 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.066, 0.042, 0.088] }, pos: [0.13, -0.255, 0.31], color: AMARILLO, espejo: true },
  ],
} satisfies Descripcion;
