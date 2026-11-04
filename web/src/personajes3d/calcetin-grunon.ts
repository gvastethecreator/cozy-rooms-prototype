// Calcetín Gruñón: calcetín alto y sucio con el puño acanalado arriba, manchas verdes y marrones, talón zurcido y
// cara de enojo; al hablar, una boca llena de dientes. Hoja: assets/personajes/calcetin-grunon/fuente.webp.
// Cadera en el origen. La caña de arriba (cara y puño) es la cabeza; el pie del calcetín, el torso.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const TELA = '#a8845c', OSCURO = '#7a5634', PUNO = '#9a8268', PIEL = '#cbad86', VERDE = '#7d8a3a', MARRON = '#a36f3c', TINTA = '#141418';

const ESTILO: EstiloCara = {
  piel: TELA, trazo: 0.03,
  ojos: { x: 0.21, y: 0.34, r: [0.145, 0.11], blanco: '#fbf6e6', pupila: 0.5 },
  cejas: { y: 0.16, largo: 0.3, grosor: 0.07, angulo: 0.5 },
};

/** Ojos de enojo, boca hacia abajo; al hablar, boca negra con dientes en serrucho; al escuchar, sonrisa de costado. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  // Arrugas de la tela alrededor de la cara.
  g.strokeStyle = OSCURO; g.lineWidth = w * 0.018; g.lineCap = 'round';
  for (const [x, y] of [[0.1, 0.62], [0.88, 0.58], [0.12, 0.8], [0.86, 0.82]]) { g.beginPath(); g.arc(x * w, y * h, w * 0.06, 3.6, 5.6); g.stroke(); }
  pintarCara(ESTILO, g, w, h, e);
  const cx = w / 2, y = h * 0.68, m = w * 0.2;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.lineJoin = 'round';
  if (e.boca > 0.05 && e.estado !== 'ausente') {
    const alto = h * (0.07 + 0.18 * e.boca);
    g.beginPath(); g.ellipse(cx, y + alto * 0.3, m * 1.2, alto, 0, 0, Math.PI * 2);
    g.fillStyle = '#2a1410'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#fbf6e6';
    for (const [y0, s] of [[y + alto * 0.3 - alto, 1], [y + alto * 0.3 + alto, -1]] as const) {
      g.beginPath();
      for (let k = 0; k <= 8; k++) g.lineTo(cx - m * 1.2 + (k / 8) * m * 2.4, y0 + (k % 2 ? s * alto * 0.6 : 0));
      g.lineTo(cx + m * 1.3, y0 - s * 4); g.lineTo(cx - m * 1.3, y0 - s * 4); g.fill();
    }
    g.restore(); g.stroke();
  } else if (e.estado === 'escucha') {
    g.beginPath(); g.moveTo(cx - m * 0.8, y - h * 0.01); g.quadraticCurveTo(cx, y + h * 0.07, cx + m * 0.9, y - h * 0.05); g.stroke();
  } else {
    const k = e.estado === 'ausente' ? 0.5 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y + h * 0.05 * k); g.quadraticCurveTo(cx, y - h * 0.07 * k, cx + m * k, y + h * 0.05 * k); g.stroke();
  }
}

/** Mancha chata pegada a la tela, sin contorno: `a` es el ángulo alrededor de la caña (0 = frente). */
const mancha = (en: string, a: number, y: number, r: number, color: string, radio: number): Pieza => ({
  en, forma: { tipo: 'elipsoide', r: [r, r * 0.8, 0.012], seg: [10, 6] }, pos: [Math.sin(a) * radio, y, Math.cos(a) * radio] as V3, rot: [0, (a * 180) / Math.PI, 0], color, contorno: 0,
});
const dedos = (x: number, y: number, z: number): Pieza[] => [-0.02, 0, 0.02].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx * 0.5, y, z], a: [x + dx * 1.1, y - 0.03, z + 0.035], r: 0.011 }, color: PIEL, espejo: true, contorno: 0.5,
}));

export default {
  familia: 'blando', temple: 'seco',
  talla: 1.15,
  caracter: {
    giroMax: 1.0, ritmo: 1.4, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.12, parpado: 0.5, ceja: -0.6 },
    reposo: { parpado: 0.15, ceja: -0.2 },
    // Niega con la cabeza, rezongando, con la boca entreabierta.
    gestoPropio: {
      duracion: 1.5,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.8, 1);
        p.giroCabeza += 0.3 * Math.sin(u * Math.PI * 6) * e; p.ceja -= 0.5 * e;
        p.boca = Math.max(p.boca, 0.25 * Math.abs(Math.sin(u * 30)) * e); p.inclina += 0.04 * e;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.36, -0.01] },
    brazoI: { padre: 'torso', en: [0.16, 0.32, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.21, 0.17, 0.05], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.1, 0.24], espejo: true },
    piernaI: { padre: null, en: [0.11, 0.05, 0.25], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.5, 0.16], t: [0.31, 0.28], sobre: { centro: [0, 0.5, -0.01], r: [0.178, 0.3, 0.178] }, pintar: cara },
  piezas: [
    // Pie del calcetín: caña que se ensancha abajo y la punta oscura que se apoya en el asiento.
    { en: 'torso', forma: { tipo: 'torno', perfil: [[0, -0.01], [0.16, 0], [0.19, 0.06], [0.185, 0.18], [0.17, 0.32], [0.16, 0.4], [0, 0.42]] }, pos: [0, 0.02, -0.01], color: TELA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.17, 0.09, 0.17] }, pos: [0, 0.07, 0.08], color: OSCURO },
    // Talón zurcido, por detrás.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.13, 0.1, 0.05] }, pos: [0, 0.1, -0.16], rot: [10, 0, 0], color: OSCURO, contorno: 0 },
    mancha('torso', -0.5, 0.29, 0.065, VERDE, 0.175), mancha('torso', 0.6, 0.26, 0.055, MARRON, 0.178), mancha('torso', 2.7, 0.22, 0.065, VERDE, 0.188),
    mancha('torso', -2.4, 0.33, 0.06, MARRON, 0.17), mancha('torso', 1.6, 0.2, 0.055, MARRON, 0.188),

    // Caña de arriba con la cara, el puño acanalado y el agujero oscuro.
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0.14, 0.33], [0.162, 0.4], [0.172, 0.5], [0.172, 0.6], [0.175, 0.64], [0.15, 0.66]] }, pos: [0, 0, -0.01], color: TELA },
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0.16, 0.62], [0.195, 0.63], [0.208, 0.68], [0.206, 0.73], [0.19, 0.75], [0.165, 0.745], [0.16, 0.7]], seg: 20 }, pos: [0, 0, -0.01], color: PUNO },
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [0.165, 0.165], h: 0.01, seg: 16 }, pos: [0, 0.725, -0.01], color: '#3b2a1c', contorno: 0 },
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k): Pieza => {
      const a = (k / 12) * Math.PI * 2;
      return { en: 'cabeza', forma: { tipo: 'caja', t: [0.008, 0.08, 0.008], radio: 0 }, pos: [Math.sin(a) * 0.208, 0.687, Math.cos(a) * 0.208 - 0.01], rot: [0, (a * 180) / Math.PI, 0], color: '#8a7660', contorno: 0 };
    }),
    mancha('cabeza', 2.2, 0.52, 0.06, VERDE, 0.178), mancha('cabeza', -2.0, 0.58, 0.055, MARRON, 0.178), mancha('cabeza', 3.1, 0.45, 0.055, MARRON, 0.175),

    // Bracitos y piernitas de fideo, manos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.16, 0.32, 0], a: [0.21, 0.17, 0.05], r: 0.02 }, color: PIEL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.21, 0.17, 0.05], a: [0.13, 0.1, 0.24], r: 0.019 }, color: PIEL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.036, 0.022, 0.034] }, pos: [0.13, 0.1, 0.25], color: PIEL, espejo: true },
    ...dedos(0.13, 0.095, 0.265),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.09, 0.05, 0.08], a: [0.11, 0.05, 0.25], r: 0.024 }, color: PIEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.11, 0.05, 0.25], a: [0.12, -0.25, 0.26], r: 0.021 }, color: PIEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.04, 0.022, 0.06] }, pos: [0.125, -0.265, 0.285], color: PIEL, espejo: true },
  ],
} satisfies Descripcion;
