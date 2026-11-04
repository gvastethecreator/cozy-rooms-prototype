// Migaja Monstruo: migaja dorada y grumosa, con un ojo grande, otro chico y boca de dientes.
// Hoja: assets/personajes/migaja-monstruo/fuente.webp. Cadera en el origen. La migaja entera es la cabeza.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const MIGA = '#e9a43a', PATAS = '#f0b04a', PUNTO = '#a8631c', TINTA = '#141418';
const C: V3 = [0, 0.33, 0], R: V3 = [0.26, 0.27, 0.22];

const OJO_GRANDE: EstiloCara = { piel: MIGA, trazo: 0.03, ojos: { x: 0.2, y: 0.36, r: [0.15, 0.16], blanco: '#fbf3dc', iris: '#3a2410', pupila: 0.42 } };
const OJO_CHICO: EstiloCara = { piel: MIGA, trazo: 0.026, ojos: { x: 0.2, y: 0.42, r: [0.06, 0.065], blanco: '#fbf3dc', iris: '#3a2410', pupila: 0.5 } };

/** Un ojo grande (su izquierda), uno chico, migas pintadas alrededor y la boca: sonrisa cerrada o dientes. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  g.strokeStyle = PUNTO; g.lineWidth = w * 0.02; g.lineCap = 'round';
  for (const [x, y, a] of [[0.12, 0.15, 0.3], [0.85, 0.12, 2], [0.1, 0.62, 1.2], [0.9, 0.7, 3], [0.3, 0.95, 4], [0.72, 0.95, 5.2]]) {
    g.beginPath(); g.arc(x * w, y * h, w * 0.03, a, a + 4); g.stroke();
  }
  for (const [lado, s] of [[1, OJO_GRANDE], [-1, OJO_CHICO]] as const) {
    g.save(); g.beginPath(); g.rect(lado > 0 ? w / 2 : 0, 0, w / 2, h); g.clip();
    pintarCara(s, g, w, h, e); g.restore();
  }
  const cx = w / 2, y = h * 0.72, m = w * 0.17;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.lineJoin = 'round';
  if (e.boca > 0.05 && e.estado !== 'ausente') {
    const alto = h * (0.08 + 0.2 * e.boca);
    g.beginPath(); g.ellipse(cx, y + alto * 0.3, m * 1.25, alto, 0, 0, Math.PI * 2);
    g.fillStyle = '#4a1e0c'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#fff6dc';
    for (const [y0, s] of [[y + alto * 0.3 - alto, 1], [y + alto * 0.3 + alto, -1]] as const) {
      g.beginPath();
      for (let k = 0; k <= 6; k++) g.lineTo(cx - m * 1.25 + (k / 6) * m * 2.5, y0 + (k % 2 ? s * alto * 0.55 : 0));
      g.lineTo(cx + m * 1.3, y0 - s * 4); g.lineTo(cx - m * 1.3, y0 - s * 4); g.fill();
    }
    g.restore(); g.stroke();
  } else {
    const s = e.estado === 'escucha' ? 1.3 : e.estado === 'ausente' ? 0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y + h * 0.1 * s, cx + m, y); g.stroke();
  }
}

/** Grumos repartidos sobre la migaja (espiral de Fibonacci), salvo donde va la cara. */
const grumos: Pieza[] = Array.from({ length: 34 }, (_, i): Pieza | null => {
  const y = 1 - (2 * (i + 0.5)) / 34, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.45 && d[1] > -0.75) return null;
  const t = 0.05 + (i % 3) * 0.008;
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [t, t, t], seg: [9, 6] }, pos: [C[0] + d[0] * R[0] * 0.9, C[1] + d[1] * R[1] * 0.9, C[2] + d[2] * R[2] * 0.9], color: MIGA, contorno: 0.7 };
}).filter((p): p is Pieza => p !== null);
/** Puntitos tostados en la espalda y los costados. */
const puntos: Pieza[] = Array.from({ length: 14 }, (_, i): Pieza => {
  const a = Math.PI * 0.65 + i * 0.52, y = 0.12 + ((i * 7) % 11) / 11 * 0.4;
  const k = Math.sqrt(Math.max(0, 1 - ((y - C[1]) / R[1]) ** 2));
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.014, 0.014, 0.008], seg: [6, 4] }, pos: [Math.cos(a) * R[0] * k * 1.06, y + 0.12, Math.sin(a) * R[2] * k * 1.06], color: PUNTO, contorno: 0 };
});

export default {
  caracter: {
    giroMax: 1.0, ritmo: 1.5, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.14, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0.05, ceja: 0 },
    // Se sacude como una galletita: tiembla entera y se acomoda de un saltito.
    gestoPropio: {
      duracion: 1.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.1, 0.7, 0.85), salto = envolvente(u, 0.72, 0.8, 0.85, 0.95);
        p.lado += 0.07 * Math.sin(u * 70) * e; p.giroCabeza += 0.12 * Math.sin(u * 55) * e;
        p.parpado = Math.max(p.parpado, 0.8 * e); p.rebote += 0.035 * salto;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.12, 0] },
    brazoI: { padre: 'torso', en: [0.2, 0.2, 0.05], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.26, 0.11, 0.13], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.15, 0.08, 0.24], espejo: true },
    piernaI: { padre: null, en: [0.14, 0.04, 0.24], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.36, 0.17], t: [0.4, 0.34], sobre: { centro: C, r: R }, pintar: cara },
  piezas: [
    // Migaja con punta arriba, como una gota grumosa.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R }, pos: C, color: MIGA },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.15, 0.16, 0.13] }, pos: [0, 0.53, -0.01], color: MIGA },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.065, 0.075, 0.06], seg: [10, 7] }, pos: [0, 0.665, -0.01], color: MIGA, contorno: 0.8 },
    ...grumos, ...puntos,

    // Bracitos y patas finitas, manos de tres dedos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.2, 0.05], a: [0.26, 0.11, 0.13], r: 0.026 }, color: PATAS, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.26, 0.11, 0.13], a: [0.15, 0.08, 0.24], r: 0.025 }, color: PATAS, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.042, 0.026, 0.04] }, pos: [0.145, 0.08, 0.255], color: PATAS, espejo: true },
    ...[-0.022, 0.003, 0.028].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.145 + dx, 0.075, 0.27], a: [0.145 + dx, 0.045, 0.29], r: 0.012 }, color: PATAS, espejo: true, contorno: 0.5 })),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.05, 0.03], a: [0.14, 0.04, 0.24], r: 0.034 }, color: PATAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.14, 0.04, 0.24], a: [0.15, -0.22, 0.25], r: 0.03 }, color: PATAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.05, 0.026, 0.075] }, pos: [0.16, -0.24, 0.28], color: PATAS, espejo: true },
  ],
} satisfies Descripcion;
