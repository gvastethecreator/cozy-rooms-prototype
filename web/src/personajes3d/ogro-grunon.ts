// Ogro Gruñón: ogro verde oliva, rechoncho y sin cuello, de cejas fruncidas, ojos naranjas y manchas en la espalda.
// Hoja: assets/personajes/ogro-grunon/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const OLIVA = '#86733f', MANCHA = '#614d26', PANZA = '#937c49', TINTA = '#141418';

const OJOS: EstiloCara = {
  piel: OLIVA, trazo: 0.03,
  ojos: { x: 0.17, y: 0.36, r: [0.1, 0.07], blanco: '#ff9a3a', iris: '#2a1a08', pupila: 0.45 },
  cejas: { y: 0.14, largo: 0.26, grosor: 0.07, angulo: 0.42, color: '#5c4826' },
};

/** Ojos naranjas bajo el ceño, arrugas en la frente y una mueca para abajo; al hablar, grita. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(OJOS, g, w, h, { ...e, parpado: Math.max(e.parpado, 0.3) });
  const dormido = e.estado === 'ausente';
  g.strokeStyle = TINTA; g.lineCap = 'round'; g.lineWidth = w * 0.018;
  // Arruga del entrecejo y mejillas cachetonas.
  g.beginPath(); g.moveTo(w / 2, h * 0.08); g.lineTo(w / 2, h * 0.18); g.stroke();
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * w * 0.3, h * 0.58, w * 0.07, l > 0 ? Math.PI * 0.6 : Math.PI * 0.1, l > 0 ? Math.PI * 0.9 : Math.PI * 0.4); g.stroke(); }
  const cx = w / 2, y = h * 0.66, m = w * 0.16;
  g.lineWidth = w * 0.028;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.08 + 0.2 * e.boca);
    g.beginPath(); g.moveTo(cx - m * 1.2, y + alto * 0.2); g.quadraticCurveTo(cx, y - alto * 0.6, cx + m * 1.2, y + alto * 0.2);
    g.quadraticCurveTo(cx + m, y + alto * 1.5, cx, y + alto * 1.4); g.quadraticCurveTo(cx - m, y + alto * 1.5, cx - m * 1.2, y + alto * 0.2);
    g.fillStyle = '#3a1608'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#d06a5a'; g.beginPath(); g.ellipse(cx, y + alto * 1.3, m * 0.8, alto * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else {
    // Mueca para abajo; escuchando, de costado, medio sobrador.
    const ladeo = e.estado === 'escucha' ? 1 : 0, s = dormido ? 0.4 : 1;
    g.beginPath(); g.moveTo(cx - m, y + h * 0.05 * s); g.quadraticCurveTo(cx, y - h * (0.06 - ladeo * 0.08) * s, cx + m, y + h * (0.05 - ladeo * 0.08) * s); g.stroke();
  }
}

/** Manchas oscuras de la espalda y los costados: [x, y, z, rx, ry]. */
const manchas: Pieza[] = ([[0.12, 0.34, -0.2, 0.08, 0.06], [-0.1, 0.2, -0.24, 0.1, 0.07], [0.15, 0.1, -0.22, 0.07, 0.05], [-0.04, 0.42, -0.14, 0.06, 0.05], [0.24, 0.22, -0.12, 0.05, 0.06], [-0.22, 0.32, -0.1, 0.05, 0.05], [0.0, 0.62, -0.08, 0.06, 0.04]] as const)
  .map(([x, y, z, rx, ry]): Pieza => ({ en: y > 0.5 ? 'cabeza' : 'torso', forma: { tipo: 'elipsoide', r: [rx, ry, 0.04], seg: [10, 6] }, pos: [x, y, z], rot: [0, Math.atan2(x, -z) * -57.3, 0], color: MANCHA, contorno: 0 }));
const dedos = (x: number, y: number, z: number): Pieza[] => [-0.032, 0, 0.032].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'elipsoide', r: [0.024, 0.026, 0.03], seg: [10, 6] }, pos: [x + dx, y - 0.015, z + 0.035], color: OLIVA, espejo: true, contorno: 0.5,
}));

export default {
  temple: 'seco',
  talla: 1.05,
  caracter: {
    giroMax: 0.7, ritmo: 1.1, respira: 0.03, manos: 'mano',
    escucha: { ladeo: 0.06, parpado: 0.55, ceja: -0.1 },
    reposo: { parpado: 0.35, ceja: -0.4 },
    // Se cruza de brazos, resopla y mira para otro lado.
    gestoPropio: {
      duracion: 2.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.8, 1), resopla = envolvente(u, 0.3, 0.4, 0.5, 0.6);
        for (const b of p.brazo) { b.alza += 0.45 * e; b.adelante += 0.9 * e; b.codo += 1.7 * e; }
        p.giroCabeza += 0.45 * envolvente(u, 0.35, 0.5, 0.8, 0.95); p.cabeceo -= 0.1 * e;
        p.respira += 0.05 * resopla; p.ceja -= 0.4 * e;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.05, 0] },
    cabeza: { padre: 'torso', en: [0, 0.4, 0.04] },
    brazoI: { padre: 'torso', en: [0.25, 0.36, 0.03], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.32, 0.17, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.22, 0.1, 0.27], espejo: true },
    piernaI: { padre: null, en: [0.2, 0.06, 0.27], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.54, 0.17], t: [0.36, 0.26], sobre: { centro: [0, 0.53, 0.03], r: [0.2, 0.16, 0.17] }, pintar: cara },
  piezas: [
    // Cabeza chica hundida en un cuerpo enorme, con papada.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.2, 0.16, 0.17] }, pos: [0, 0.53, 0.03], color: OLIVA },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.17, 0.06, 0.1] }, pos: [0, 0.42, 0.1], color: OLIVA, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.31, 0.29, 0.27], seg: [22, 14] }, pos: [0, 0.26, -0.02], color: OLIVA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.24, 0.13, 0.13] }, pos: [0, 0.13, 0.15], color: PANZA, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.1, 0.05, 0.05] }, pos: [0.1, 0.33, 0.21], rot: [0, 20, -10], color: OLIVA, espejo: true, contorno: 0.5 },
    ...manchas,

    // Brazos gruesos con manos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.25, 0.36, 0.03], a: [0.32, 0.17, 0.1], r: 0.065 }, color: OLIVA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.32, 0.17, 0.1], a: [0.22, 0.11, 0.27], r: 0.058 }, color: OLIVA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.07, 0.048, 0.065] }, pos: [0.22, 0.1, 0.29], color: OLIVA, espejo: true },
    ...dedos(0.22, 0.1, 0.3),

    // Muslos gordos y canillas cortas, con pies redondos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.16, 0.08, 0.04], a: [0.2, 0.06, 0.27], r: 0.1 }, color: OLIVA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.2, 0.06, 0.27], a: [0.21, -0.2, 0.28], r: 0.085 }, color: OLIVA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.09, 0.05, 0.11] }, pos: [0.21, -0.24, 0.31], color: OLIVA, espejo: true },
  ],
} satisfies Descripcion;
