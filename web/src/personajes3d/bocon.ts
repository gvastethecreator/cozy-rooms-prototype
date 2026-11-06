// Bocón: blob naranja con orejitas y púas en la espalda; la cara entera es una boca de dientes disparejos.
// Hoja: assets/personajes/bocon/fuente.webp. Cadera en el origen. Cabeza y cuerpo son una sola masa.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { emo, type Expresion } from './cara';

const NARANJA = '#fc7a0a', PUA = '#e0560c', TINTA = '#141418', DIENTE = '#fbf1d6';

/** Dientes disparejos: [posición en la boca (−1 a 1), ancho, largo]. Dos colmillos y algunos chicos. */
const ARRIBA: [number, number, number][] = [[-0.55, 0.09, 0.13], [-0.2, 0.06, 0.07], [0.12, 0.07, 0.08], [0.52, 0.09, 0.12]];
const ABAJO: [number, number, number][] = [[-0.45, 0.08, 0.08], [-0.05, 0.07, 0.1], [0.35, 0.08, 0.07]];

function diente(g: CanvasRenderingContext2D, x: number, y: number, ancho: number, largo: number, s: number) {
  g.beginPath(); g.moveTo(x - ancho / 2, y); g.lineTo(x - ancho * 0.4, y + s * largo * 0.8);
  g.quadraticCurveTo(x, y + s * largo * 1.15, x + ancho * 0.4, y + s * largo * 0.8); g.lineTo(x + ancho / 2, y);
  g.fill(); g.stroke();
}

/**
 * Dos ojitos de punto y la boca: sonrisa con colmillos colgando, o abierta enorme con lengua. Alegre, los ojos en
 * «^ ^» y la sonrisa más curva; de sorpresa, los ojos grandes y la boca más redonda.
 */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const lw = w * 0.028, dormido = e.estado === 'ausente', alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = TINTA; g.fillStyle = TINTA; g.lineWidth = lw;
  const abierta = e.boca > 0.05 && !dormido;
  const oy = h * (abierta ? 0.12 : 0.22), ox = w * 0.16;
  for (const l of [-1, 1]) {
    const x = w / 2 + l * ox;
    if (alegre > 0.4 && !dormido) { g.beginPath(); g.arc(x, oy + h * 0.03, w * 0.045, Math.PI + 0.3, -0.3); g.stroke(); }
    else if (dormido || e.parpado * (1 - sorpresa) > 0.4) { g.beginPath(); g.arc(x, oy - h * 0.02, w * 0.045, 0.3, Math.PI - 0.3); g.stroke(); }
    else { const k = 1 + 0.45 * sorpresa; g.beginPath(); g.ellipse(x, oy, w * 0.034 * k, w * 0.04 * k * (1 - e.parpado * (1 - sorpresa)), 0, 0, Math.PI * 2); g.fill(); }
  }
  const cx = w / 2, m = w * 0.4;
  g.lineWidth = lw * 0.8;
  if (abierta) {
    const top = h * 0.24, alto = h * (0.3 + 0.42 * e.boca), mm = m * (0.82 + 0.12 * e.boca) * (1 - 0.3 * sorpresa);
    g.beginPath(); g.ellipse(cx, top + alto / 2, mm, alto / 2, 0, 0, Math.PI * 2);
    g.fillStyle = '#721118'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#f45053'; g.beginPath(); g.ellipse(cx, top + alto * 0.95, mm * 0.6, alto * 0.32, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = DIENTE; g.strokeStyle = TINTA;
    for (const [p, a, l] of ARRIBA) diente(g, cx + p * mm * 0.8, top - 2, a * w * 1.1, l * h * 1.4, 1);
    for (const [p, a, l] of ABAJO) diente(g, cx + p * mm * 0.8, top + alto + 2, a * w * 1.1, l * h * 1.3, -1);
    g.restore();
    g.lineWidth = lw; g.beginPath(); g.ellipse(cx, top + alto / 2, mm, alto / 2, 0, 0, Math.PI * 2); g.stroke();
  } else {
    // Sonrisa de lado a lado; los dientes cuelgan debajo de la línea.
    const y = h * 0.42, curva = h * ((e.estado === 'escucha' ? 0.16 : 0.12) + 0.08 * alegre);
    const punto = (u: number) => [cx + u * m, y + (1 - u * u) * curva] as const;
    g.fillStyle = DIENTE; g.strokeStyle = TINTA;
    for (const [p, a, l] of ARRIBA) { const [x, yy] = punto(p); diente(g, x, yy - 1, a * w, l * h * (dormido ? 0.8 : 1), 1); }
    g.lineWidth = lw;
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y + curva * 2, cx + m, y); g.stroke();
  }
}

/** Púas de la espalda, de la coronilla a la cola: triángulos gruesos echados hacia atrás. [y, z, ancho, alto, inclinación]. */
const puas: Pieza[] = ([[0.6, -0.1, 0.05, 0.09, -20], [0.5, -0.19, 0.065, 0.11, -38], [0.39, -0.23, 0.075, 0.12, -55], [0.28, -0.26, 0.075, 0.12, -68], [0.17, -0.27, 0.07, 0.11, -78], [0.07, -0.25, 0.055, 0.08, -88]] as const)
  .map(([y, z, w, h, inc], i): Pieza => ({
    en: i < 2 ? 'cabeza' : 'torso', forma: { tipo: 'extrusion', contorno: [[-w, 0], [w, 0], [w * 0.15, h * 0.9], [0, h], [-w * 0.15, h * 0.9]], prof: 0.035, bisel: 0.012 },
    pos: [0, y, z], rot: [inc, 0, 0], color: PUA, contorno: 0.7,
  }));
const dedos = (x: number, y: number, z: number): Pieza[] => [-0.035, 0, 0.035].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'elipsoide', r: [0.025, 0.026, 0.03], seg: [10, 6] }, pos: [x + dx, y - 0.012, z + 0.04], color: NARANJA, espejo: true, contorno: 0.5,
}));
const garras = (x: number, y: number, z: number): Pieza[] => [-0.04, 0, 0.04].map((dx): Pieza => ({
  en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.028, 0.03, 0.034], seg: [10, 6] }, pos: [x + dx, y, z], color: NARANJA, espejo: true, contorno: 0.5,
}));

export default {
  familia: 'blando', temple: 'vivo',
  caracter: {
    giroMax: 1.1, ritmo: 1.6, respira: 0.026, manos: 'mano',
    escucha: { ladeo: 0.1, parpado: 0.6, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // Bostezo enorme y dos tarascones al aire.
    gestoPropio: {
      duracion: 2,
      mover(u, p) {
        const bosteza = envolvente(u, 0, 0.25, 0.45, 0.55), muerde = envolvente(u, 0.55, 0.6, 0.85, 0.95);
        p.boca = Math.max(p.boca, bosteza, muerde * Math.abs(Math.sin((u - 0.55) * 25)));
        p.cabeceo -= 0.25 * bosteza; p.parpado = Math.max(p.parpado, 0.6 * bosteza);
        p.inclina += 0.08 * muerde; p.respira += 0.04 * bosteza;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.05, 0] },
    cabeza: { padre: 'torso', en: [0, 0.3, 0] },
    brazoI: { padre: 'torso', en: [0.22, 0.28, 0.06], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.28, 0.14, 0.12], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.2, 0.1, 0.27], espejo: true },
    piernaI: { padre: null, en: [0.17, 0.07, 0.26], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.39, 0.19], t: [0.58, 0.42], sobre: { centro: [0, 0.4, 0.01], r: [0.28, 0.23, 0.23] }, pintar: cara },
  piezas: [
    // Una sola masa: la panza ancha abajo y la cabeza-boca arriba.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.29, 0.22, 0.25] }, pos: [0, 0.17, 0], color: NARANJA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.2, 0.12, 0.08] }, pos: [0, 0.1, 0.18], color: '#f06e06', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.28, 0.23, 0.23] }, pos: [0, 0.4, 0.01], color: NARANJA },
    // Orejas redondeadas arriba.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.055, 0.09, 0.04] }, pos: [0.14, 0.61, -0.01], rot: [0, 0, -14], color: NARANJA, espejo: true },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.03, 0.06, 0.02] }, pos: [0.14, 0.61, 0.025], rot: [0, 0, -14], color: PUA, espejo: true, contorno: 0 },
    ...puas,

    // Brazos cortos y gordos con manos de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.22, 0.28, 0.06], a: [0.28, 0.14, 0.12], r: 0.06 }, color: NARANJA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.28, 0.14, 0.12], a: [0.2, 0.11, 0.26], r: 0.055 }, color: NARANJA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.065, 0.045, 0.06] }, pos: [0.2, 0.1, 0.28], color: NARANJA, espejo: true },
    ...dedos(0.2, 0.1, 0.29),

    // Muslos gordos, canillas cortas y patas con tres dedos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.14, 0.08, 0.04], a: [0.17, 0.07, 0.26], r: 0.09 }, color: NARANJA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.17, 0.07, 0.26], a: [0.18, -0.2, 0.27], r: 0.08 }, color: NARANJA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.095, 0.05, 0.11] }, pos: [0.18, -0.24, 0.3], color: NARANJA, espejo: true },
    ...garras(0.18, -0.25, 0.4),
  ],
} satisfies Descripcion;
