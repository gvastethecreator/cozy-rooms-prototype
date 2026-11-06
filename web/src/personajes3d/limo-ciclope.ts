// Limo Cíclope: bloque de limo verde lleno de agujeros, con un solo ojo enorme y gotas que chorrean.
// Hoja: assets/personajes/limo-ciclope/fuente.webp. El bloque es cabeza y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';
import { envolvente } from './animacion';

const LIMO = '#8ca428', LIMO_OSC = '#6a841b', HUECO = '#2f3a10', TINTA = '#141418';

/**
 * Ojo único con párpados de limo, gotas que caen del párpado y una boca ancha. Alegre, el párpado de abajo sube (el
 * ojo en media luna) y sonríe; de sorpresa, el párpado pesado sube del todo y la pupila se achica.
 */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const cx = w / 2, cy = h * 0.38, rx = w * 0.3, ry = w * 0.16, dormido = e.estado === 'ausente', alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = TINTA; g.lineWidth = w * 0.03;
  // Bolsas de limo alrededor del ojo.
  g.fillStyle = LIMO_OSC;
  g.beginPath(); g.ellipse(cx, cy + ry * 0.2, rx * 1.2, ry * 1.55, 0, 0, Math.PI * 2); g.fill();
  if (dormido || e.parpado * (1 - sorpresa) > 0.92) {
    g.beginPath(); g.ellipse(cx, cy, rx * 0.85, ry * 0.4, 0, 0.1, Math.PI - 0.1); g.stroke();
  } else {
    g.fillStyle = '#f4efdc';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    const px = cx + e.mirada * rx * 0.3, pr = ry * 0.85;
    g.fillStyle = '#3fa63a'; g.beginPath(); g.arc(px, cy, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = TINTA; g.beginPath(); g.arc(px, cy, pr * 0.5 * (1 - 0.4 * sorpresa), 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px + pr * 0.35, cy - pr * 0.35, pr * 0.22, 0, Math.PI * 2); g.fill();
    // Párpado pesado: siempre tapa un poco y baja con el parpadeo.
    const q = e.parpado > 0.9 ? e.parpado : Math.max(0.15 * (1 - 0.7 * alegre), e.parpado * (1 - 0.75 * alegre));
    const borde = cy - ry + 2 * ry * q * (1 - sorpresa);
    g.fillStyle = LIMO; g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, borde - cy + ry + 2);
    g.beginPath(); g.moveTo(cx - rx, borde); g.quadraticCurveTo(cx, borde + ry * 0.25, cx + rx, borde); g.stroke();
    if (alegre > 0.05) {
      const abajo = cy + ry - 0.85 * ry * alegre, arco = ry * 0.35 * alegre;
      g.beginPath(); g.moveTo(cx - rx - 2, cy + ry + 2); g.lineTo(cx - rx - 2, abajo + arco); g.quadraticCurveTo(cx, abajo - arco, cx + rx + 2, abajo + arco); g.lineTo(cx + rx + 2, cy + ry + 2); g.fill();
      g.beginPath(); g.moveTo(cx - rx, abajo + arco * 0.9); g.quadraticCurveTo(cx, abajo - arco, cx + rx, abajo + arco * 0.9); g.stroke();
    }
    g.restore();
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }
  // Pliegue del párpado y gotas que cuelgan de él.
  g.beginPath(); g.ellipse(cx, cy + ry * 0.2, rx * 1.2, ry * 1.55, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  g.fillStyle = LIMO;
  for (const [x, l] of [[-0.7, 0.9], [0.62, 1.3], [0.85, 0.7]]) {
    const gx = cx + x * rx, top = cy + ry * 0.5;
    g.beginPath(); g.moveTo(gx - 3, top); g.lineTo(gx - 3, top + ry * l); g.arc(gx, top + ry * l, 3, Math.PI, 0, true); g.lineTo(gx + 3, top); g.fill();
    g.lineWidth = w * 0.02; g.stroke(); g.lineWidth = w * 0.03;
  }
  // Boca: mueca seria, abierta de par en par al hablar, sonrisita al escuchar.
  const by = h * 0.84, m = w * 0.22;
  g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + e.boca * 0.14);
    g.fillStyle = '#5a1420';
    g.moveTo(cx - m, by - alto * 0.3); g.quadraticCurveTo(cx, by - alto * 0.5, cx + m, by - alto * 0.3);
    g.quadraticCurveTo(cx + m * 0.6, by + alto, cx, by + alto); g.quadraticCurveTo(cx - m * 0.6, by + alto, cx - m, by - alto * 0.3);
    g.fill(); g.save(); g.clip();
    g.fillStyle = '#f08a98'; g.beginPath(); g.ellipse(cx, by + alto, m * 0.6, alto * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    const s = dormido ? 0 : (e.estado === 'escucha' ? 0.5 : -0.25) + 1.0 * alegre, k = dormido ? 0.5 : 0.8 + 0.15 * alegre;
    g.moveTo(cx - m * k, by); g.quadraticCurveTo(cx, by + s * m * 0.6, cx + m * k, by); g.stroke();
  }
}

/** Agujero de esponja: un disco oscuro apenas hundido en la cara que se elija. */
const hueco = (pos: V3, r: number, eje: 'z' | 'x'): Pieza => ({
  en: 'cabeza', forma: { tipo: 'elipsoide', r: eje === 'z' ? [r, r, 0.012] : [0.012, r, r], seg: [10, 6] }, pos, color: HUECO, contorno: 0, espejo: eje === 'x',
});
/** Chorro que cuelga de un borde, con su gota en la punta. */
const chorro = (en: string, x: number, y: number, z: number, largo: number, espejo = false): Pieza =>
  ({ en, forma: { tipo: 'capsula', de: [x, y, z], a: [x, y - largo, z + 0.004], r: 0.022 }, color: LIMO, espejo, contorno: 0.6 });

const dedos = (x: number, y: number, z: number): Pieza[] => [0.026, 0, -0.026].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.045, z + 0.045], r: 0.019 }, color: LIMO, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'blando',
  caracter: {
    giroMax: 0.8, ritmo: 1.4, respira: 0.03, manos: 'mano',
    escucha: { ladeo: 0.06, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0.25, ceja: 0 },
    // Tiembla entero como gelatina.
    gestoPropio: {
      duracion: 1.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.6, 1), temblor = Math.sin(u * Math.PI * 14) * e;
        p.lado += 0.05 * temblor; p.respira += 0.04 * temblor; p.ladeo -= 0.04 * temblor;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.32, 0.182], t: [0.44, 0.38], pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.05, 0] },
    brazoI: { padre: 'cabeza', en: [0.26, 0.2, 0.05], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.31, 0.1, 0.15], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.07, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.03, 0.27], espejo: true },
  },
  cadenas: [
    // Dos gotas largas en el borde de abajo que se bambolean.
    { nombre: 'gota', en: 'cabeza', espejo: true, puntos: [[0.07, 0.1, 0.17], [0.075, 0.04, 0.18], [0.075, -0.01, 0.18]], r: [0.026, 0.02], color: LIMO, contorno: 0.6, mueve: { tipo: 'cuelga', amplitud: 0.25, ritmo: 2.6 } },
  ],
  piezas: [
    // El bloque de esponja.
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.5, 0.48, 0.36], radio: 0.07 }, pos: [0, 0.3, 0], color: LIMO },
    // Agujeros: dos grandes arriba del frente, varios en los costados y la espalda.
    hueco([0.17, 0.45, 0.18], 0.05, 'z'), hueco([-0.17, 0.45, 0.18], 0.05, 'z'), hueco([0.2, 0.12, 0.18], 0.022, 'z'), hueco([-0.21, 0.16, 0.18], 0.018, 'z'),
    // Más agujeros chicos en el frente, lejos del ojo y de la boca (la hoja está llena).
    hueco([0.205, 0.29, 0.18], 0.03, 'z'), hueco([-0.205, 0.31, 0.18], 0.024, 'z'), hueco([0.15, 0.215, 0.18], 0.018, 'z'), hueco([-0.145, 0.235, 0.18], 0.021, 'z'),
    hueco([0.035, 0.5, 0.18], 0.016, 'z'), hueco([-0.06, 0.49, 0.18], 0.012, 'z'), hueco([0, 0.088, 0.18], 0.015, 'z'), hueco([-0.205, 0.42, 0.18], 0.014, 'z'), hueco([0.14, 0.1, 0.18], 0.013, 'z'),
    hueco([0.25, 0.42, 0.06], 0.045, 'x'), hueco([0.25, 0.3, -0.08], 0.05, 'x'), hueco([0.25, 0.17, 0.08], 0.035, 'x'), hueco([0.25, 0.44, -0.12], 0.025, 'x'), hueco([0.25, 0.12, -0.1], 0.03, 'x'), hueco([0.25, 0.27, 0.13], 0.02, 'x'),
    hueco([0.12, 0.44, -0.18], 0.045, 'z'), hueco([-0.14, 0.32, -0.18], 0.05, 'z'), hueco([0.1, 0.22, -0.18], 0.035, 'z'), hueco([-0.05, 0.46, -0.18], 0.025, 'z'), hueco([0.19, 0.3, -0.18], 0.02, 'z'),
    // Chorros en el borde de arriba y en las caras.
    chorro('cabeza', 0.06, 0.52, 0.182, 0.06), chorro('cabeza', -0.12, 0.52, 0.182, 0.04), chorro('cabeza', 0.165, 0.51, 0.182, 0.085), chorro('cabeza', -0.035, 0.52, 0.182, 0.018), chorro('cabeza', 0.0, 0.52, -0.182, 0.07), chorro('cabeza', -0.16, 0.5, -0.182, 0.1),
    chorro('cabeza', 0.252, 0.5, 0.0, 0.08, true), chorro('cabeza', 0.2, 0.08, -0.182, 0.06), chorro('cabeza', -0.2, 0.08, 0.182, 0.05),

    // Brazos de limo que bajan a las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.26, 0.2, 0.05], a: [0.31, 0.1, 0.15], r: 0.042 }, color: LIMO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.31, 0.1, 0.15], a: [0.17, 0.07, 0.26], r: 0.04 }, color: LIMO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.064, 0.042, 0.06] }, pos: [0.165, 0.065, 0.28], color: LIMO, espejo: true },
    ...dedos(0.16, 0.06, 0.29),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.112, 0.07, 0.27], a: [0.097, 0.05, 0.295], r: 0.017 }, color: LIMO, espejo: true, contorno: 0.6 },

    // Piernas gruesas con chorros y pies redondos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.05, 0.05], a: [0.12, 0.03, 0.27], r: 0.074 }, color: LIMO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.03, 0.27], a: [0.122, -0.22, 0.28], r: 0.066 }, color: LIMO, espejo: true },
    chorro('piernaI', 0.17, 0.0, 0.3, 0.09, true), chorro('piernaI', 0.08, -0.02, 0.31, 0.06, true),
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.075, 0.045, 0.095] }, pos: [0.125, -0.255, 0.31], color: LIMO, espejo: true },
    ...[-0.03, 0, 0.03].map((dx): Pieza => ({ en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.022, 0.022, 0.022], seg: [8, 6] }, pos: [0.125 + dx, -0.265, 0.395], color: LIMO, espejo: true, contorno: 0.5 })),
  ],
} satisfies Descripcion;
