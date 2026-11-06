// Red Baron: criatura roja, arrugada y encorvada, de narizota caída, ojos amarillos con ojeras, panza y verrugas.
// Hoja: assets/personajes/red-baron/fuente.webp. Cadera en el origen. La nariz es una cadena que cuelga.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const ROJO = '#d04d41', ROJO_OSC = '#a83a2b', TINTA = '#141418';

const OJOS: EstiloCara = {
  piel: ROJO, trazo: 0.028,
  ojos: { x: 0.2, y: 0.36, r: [0.13, 0.1], blanco: '#f8f967', pupila: 0.38 },
  cejas: { y: 0.14, largo: 0.24, grosor: 0.022, angulo: -0.25 },
};

/** Ojos amarillos cansados con ojeras, frente arrugada y boca caída debajo de la nariz. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(OJOS, g, w, h, { ...e, parpado: Math.max(e.parpado, 0.35) });
  const dormido = e.estado === 'ausente';
  g.strokeStyle = TINTA; g.lineCap = 'round'; g.lineWidth = w * 0.014;
  // Arrugas de la frente y ojeras.
  for (const y of [0.05, 0.09]) { g.beginPath(); g.moveTo(w * 0.3, h * y); g.quadraticCurveTo(w / 2, h * (y - 0.03), w * 0.7, h * y); g.stroke(); }
  for (const l of [-1, 1]) {
    const x = w / 2 + l * w * 0.2;
    g.beginPath(); g.arc(x, h * 0.42, w * 0.11, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.beginPath(); g.arc(x, h * 0.46, w * 0.09, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  }
  const cx = w / 2, y = h * 0.78, m = w * 0.17;
  g.lineWidth = w * 0.024;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + 0.16 * e.boca);
    g.beginPath(); g.ellipse(cx, y + alto * 0.4, m, alto, 0, 0, Math.PI * 2);
    g.fillStyle = '#5a1410'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#f0848a'; g.beginPath(); g.ellipse(cx, y + alto * 1.1, m * 0.7, alto * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    const s = dormido ? 0.5 : e.estado === 'escucha' ? -0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y + h * 0.04 * s); g.quadraticCurveTo(cx, y - h * 0.05 * s, cx + m, y + h * 0.04 * s); g.stroke();
  }
}

/** Verrugas sobre el cuerpo (espiral de Fibonacci), salvo debajo de la cabeza: bultos que salen de la piel. */
const C: V3 = [0, 0.24, -0.03], R: V3 = [0.25, 0.26, 0.24];
const N = 46;
const granos: Pieza[] = Array.from({ length: N }, (_, i): Pieza | null => {
  const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (y > 0.8 || y < -0.75 || (d[2] > 0.45 && y > 0.25)) return null;
  const t = 0.013 + (i % 4) * 0.0045;
  return { en: 'torso', forma: { tipo: 'elipsoide', r: [t, t, t], seg: [8, 5] }, pos: [C[0] + d[0] * R[0], C[1] + d[1] * R[1], C[2] + d[2] * R[2]], color: i % 3 ? ROJO_OSC : ROJO, contorno: 0 };
}).filter((p): p is Pieza => p !== null);
/** Pliegue de piel: una línea sobre el elipsoide (c, r) a la altura `y`, de `a0` a `a1` grados (0 = adelante), que cae `cae` en el medio. */
const pliegue = (c: V3, r: V3, y: number, a0: number, a1: number, cae: number): Pieza => ({
  en: 'torso', color: '#5e1d15', contorno: 0,
  forma: { tipo: 'tubo', r: 0.0055, puntos: Array.from({ length: 9 }, (_, k): V3 => {
    const u = k / 8, a = ((a0 + (a1 - a0) * u) * Math.PI) / 180, yy = y - cae * (1 - (2 * u - 1) ** 2);
    const e = Math.sqrt(Math.max(0, 1 - ((yy - c[1]) / r[1]) ** 2)) * 1.02;
    return [c[0] + r[0] * e * Math.sin(a), yy, c[2] + r[2] * e * Math.cos(a)];
  }) },
});
const PANZA: V3 = [0, 0.14, 0.12], RP: V3 = [0.19, 0.15, 0.13];
const pliegues: Pieza[] = [
  // Pecho caído y la panza, adelante; la espalda arrugada, atrás.
  pliegue(C, R, 0.34, -55, 55, 0.035), pliegue(C, R, 0.29, -45, 45, 0.03),
  pliegue(PANZA, RP, 0.22, -60, 60, 0.02), pliegue(PANZA, RP, 0.03, -55, 55, -0.025),
  pliegue(C, R, 0.1, 140, 222, 0.02), pliegue(C, R, 0.19, 118, 198, -0.015), pliegue(C, R, 0.27, 165, 242, 0.02), pliegue(C, R, 0.36, 128, 212, 0.015),
];
/** Verrugas de la panza y de la coronilla (la cara queda limpia). */
const bulto = (en: string, c: V3, r: V3, d: V3, t: number, color = ROJO_OSC): Pieza => {
  const l = Math.hypot(...d);
  return { en, forma: { tipo: 'elipsoide', r: [t, t, t], seg: [8, 5] }, pos: [c[0] + (d[0] / l) * r[0], c[1] + (d[1] / l) * r[1], c[2] + (d[2] / l) * r[2]], color, contorno: 0 };
};
const verrugas: Pieza[] = [
  ...([[0.5, 0.3, 0.8], [-0.45, 0.1, 0.9], [0.15, -0.2, 1], [-0.6, -0.35, 0.7], [0.7, -0.1, 0.7], [-0.15, 0.4, 0.9], [0.35, -0.55, 0.75]] as V3[]).map((d, k) => bulto('torso', PANZA, RP, d, 0.014 + (k % 3) * 0.004, k % 2 ? ROJO : ROJO_OSC)),
  ...([[0.3, 0.9, -0.3], [-0.4, 0.8, -0.4], [0, 0.6, -0.8], [0.7, 0.4, -0.5], [-0.75, 0.3, -0.4], [0.1, 0.95, 0.1]] as V3[]).map((d, k) => bulto('cabeza', [0, 0.53, 0.05], [0.18, 0.185, 0.165], d, 0.012 + (k % 2) * 0.004)),
];
/** Pelitos sueltos en la coronilla. */
const pelos: Pieza[] = [[-0.08, 0.02], [-0.03, -0.04], [0.03, 0.0], [0.08, -0.05], [0.0, -0.1]].map(([x, z]): Pieza => ({
  en: 'cabeza', forma: { tipo: 'tubo', puntos: [[x, 0.69, z + 0.04], [x * 1.2, 0.715, z + 0.035], [x * 1.4, 0.73, z + 0.02]], r: 0.004 }, color: TINTA, contorno: 0,
}));
const deditos = (en: string, x: number, y: number, z: number, r: number): Pieza[] => [-r * 1.3, 0, r * 1.3].map((dx): Pieza => ({
  en, forma: { tipo: 'elipsoide', r: [r, r, r * 1.2], seg: [10, 6] }, pos: [x + dx, y, z], color: ROJO, espejo: true, contorno: 0.5,
}));

export default {
  temple: 'lento',
  caracter: {
    giroMax: 0.8, ritmo: 1.0, respira: 0.025, manos: 'mano',
    escucha: { ladeo: 0.1, parpado: 0.5, ceja: 0.3 },
    reposo: { parpado: 0.45, ceja: 0 },
    // Olfatea: levanta la cabeza, sacude la nariz y suspira.
    gestoPropio: {
      duracion: 2,
      mover(u, p) {
        const huele = envolvente(u, 0, 0.15, 0.55, 0.65), suspira = envolvente(u, 0.6, 0.7, 0.85, 1);
        p.cabeceo -= 0.2 * huele + 0.08 * Math.sin(u * 40) * huele; p.parpado = Math.max(p.parpado, 0.7 * huele);
        p.respira += 0.05 * suspira; p.cabeceo += 0.12 * suspira; p.boca = Math.max(p.boca, 0.3 * suspira);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.03, 0] },
    cabeza: { padre: 'torso', en: [0, 0.4, 0.06] },
    brazoI: { padre: 'torso', en: [0.17, 0.36, 0.04], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.25, 0.17, 0.08], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.1, 0.25], espejo: true },
    piernaI: { padre: null, en: [0.15, 0.06, 0.25], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.55, 0.19], t: [0.34, 0.28], sobre: { centro: [0, 0.53, 0.05], r: [0.18, 0.185, 0.165] }, pintar: cara },
  cadenas: [
    // Narizota larga que sale para adelante y cae; se bambolea cuando mueve la cabeza.
    { nombre: 'nariz', en: 'cabeza', puntos: [[0, 0.54, 0.2], [0, 0.53, 0.27], [0, 0.48, 0.31], [0, 0.43, 0.31]], r: [0.034, 0.03], color: ROJO, contorno: 0.8, mueve: { tipo: 'cuelga', amplitud: 0.25, ritmo: 2.4 } },
  ],
  piezas: [
    // Cabeza encorvada hacia adelante, sobre el cuerpo de huevo con panza.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.18, 0.185, 0.165] }, pos: [0, 0.53, 0.05], color: ROJO },
    { en: 'nariz.2', forma: { tipo: 'elipsoide', r: [0.04, 0.045, 0.04] }, pos: [0, 0.43, 0.31], color: ROJO, contorno: 0.8 },
    ...pelos,
    { en: 'torso', forma: { tipo: 'elipsoide', r: R, seg: [22, 14] }, pos: C, color: ROJO },
    { en: 'torso', forma: { tipo: 'elipsoide', r: RP }, pos: PANZA, color: ROJO, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'toro', R: 0.16, r: 0.008, arco: Math.PI * 0.8 }, pos: [0, 0.31, 0.09], rot: [70, 0, 216], color: ROJO_OSC, contorno: 0 },
    ...granos, ...pliegues, ...verrugas,

    // Brazos flacos con manos de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.17, 0.36, 0.04], a: [0.25, 0.17, 0.08], r: 0.038 }, color: ROJO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.25, 0.17, 0.08], a: [0.17, 0.1, 0.25], r: 0.034 }, color: ROJO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.034, 0.05] }, pos: [0.17, 0.095, 0.265], color: ROJO, espejo: true },
    ...deditos('manoI', 0.17, 0.08, 0.3, 0.017),

    // Muslos, canillas flacas y patas anchas con dedos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.08, 0.04], a: [0.15, 0.06, 0.25], r: 0.07 }, color: ROJO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.15, 0.06, 0.25], a: [0.16, -0.24, 0.26], r: 0.045 }, color: ROJO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.035, 0.08] }, pos: [0.165, -0.27, 0.29], color: ROJO, espejo: true },
    ...deditos('piernaI', 0.165, -0.275, 0.365, 0.024),
  ],
} satisfies Descripcion;
