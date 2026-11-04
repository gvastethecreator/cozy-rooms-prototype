// Germen Azul: microbio azul redondo lleno de bolitas, guantes blancos de dibujo animado y zapatillas rojas; cara de
// enojo y, al hablar, grita con la boca enorme. Hoja: assets/personajes/germen-azul/fuente.webp. Cadera en el
// origen. La bola entera es la cabeza.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const AZUL = '#1f8fdc', BOLITA = '#2ea3f0', BLANCO = '#f6f6f2', ROJO = '#e0262e', TINTA = '#141418';
const C: V3 = [0, 0.33, 0], R = 0.27;

const ESTILO: EstiloCara = {
  piel: AZUL, trazo: 0.028,
  ojos: { x: 0.18, y: 0.34, r: [0.155, 0.165], pupila: 0.48 },
  cejas: { y: 0.12, largo: 0.3, grosor: 0.06, angulo: 0.55 },
};

/** Ojos enojados con el ceño arrugado; sonrisa torcida; al hablar, grita: boca enorme con dientes y lengua roja. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const escucha = e.estado === 'escucha', dormido = e.estado === 'ausente';
  // Al escuchar se relaja: cejas arqueadas en vez de enojadas.
  pintarCara(escucha ? { ...ESTILO, cejas: { ...ESTILO.cejas!, angulo: -0.25 } } : ESTILO, g, w, h, { ...e, ceja: escucha ? 0.4 : e.ceja });
  g.strokeStyle = TINTA; g.lineCap = g.lineJoin = 'round';
  if (!escucha && !dormido) {
    // Arrugas del ceño entre los ojos.
    g.lineWidth = w * 0.014;
    for (const dx of [-0.03, 0, 0.03]) { g.beginPath(); g.moveTo(w / 2 + dx * w, h * 0.12); g.lineTo(w / 2 + dx * w * 1.3, h * 0.2); g.stroke(); }
  }
  const cx = w / 2, y = h * 0.66, m = w * 0.2;
  g.lineWidth = w * 0.028;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.1 + 0.24 * e.boca), ancho = m * (0.85 + 0.25 * e.boca);
    g.beginPath(); g.ellipse(cx, y + alto * 0.3, ancho, alto, 0, 0, Math.PI * 2);
    g.fillStyle = '#1a0a0c'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#e8324a'; g.beginPath(); g.ellipse(cx, y + alto * 1.15, ancho * 0.75, alto * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = BLANCO;
    g.beginPath();
    for (let k = 0; k <= 8; k++) g.lineTo(cx - ancho + (k / 8) * ancho * 2, y + alto * 0.3 - alto + (k % 2 ? alto * 0.35 : 0));
    g.lineTo(cx + ancho, y - alto); g.lineTo(cx - ancho, y - alto); g.fill();
    g.restore(); g.stroke();
  } else {
    const k = dormido ? 0.45 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y - h * 0.02); g.quadraticCurveTo(cx, y + h * 0.1 * k, cx + m * k, y - h * 0.04 * k); g.stroke();
  }
}

/** Bolitas repartidas sobre la bola (espiral de Fibonacci), salvo donde va la cara. */
const bolitas: Pieza[] = Array.from({ length: 26 }, (_, i): Pieza | null => {
  const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996, d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
  if (d[2] > 0.35 && d[1] > -0.6 && d[1] < 0.75) return null;
  if (d[1] < -0.85) return null;
  const t = i % 3 ? 0.042 : 0.05;
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [t, t, t], seg: [10, 7] }, pos: [C[0] + d[0] * R * 0.98, C[1] + d[1] * R * 0.98, C[2] + d[2] * R * 0.98], color: BOLITA, contorno: 0.6 };
}).filter((p): p is Pieza => p !== null);
/** Guante de dibujo animado: mano redonda, tres dedos gorditos y el puño enrollado. */
const guante = (x: number, y: number, z: number): Pieza[] => [
  { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.06, 0.045, 0.06] }, pos: [x, y, z], color: BLANCO, espejo: true },
  ...[-0.03, 0, 0.03].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y - 0.005, z + 0.035], a: [x + dx * 1.15, y - 0.05, z + 0.06], r: 0.022 }, color: BLANCO, espejo: true, contorno: 0.6 })),
  { en: 'manoI', forma: { tipo: 'toro', R: 0.035, r: 0.018 }, pos: [x + 0.01, y + 0.04, z - 0.04], rot: [70, 0, 0], color: BLANCO, espejo: true, contorno: 0.7 },
];

export default {
  familia: 'bola', temple: 'vivo',
  caracter: {
    giroMax: 1.2, ritmo: 1.9, respira: 0.025, manos: 'mano',
    escucha: { ladeo: 0.14, parpado: 0.5, ceja: 0.4 },
    reposo: { parpado: 0.15, ceja: -0.3 },
    // Berrinche: se infla, tiembla de rabia y grita un instante.
    gestoPropio: {
      duracion: 1.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.75, 1), grito = envolvente(u, 0.35, 0.45, 0.7, 0.85);
        p.respira += 0.05 * e; p.lado += 0.04 * Math.sin(u * 80) * e; p.ceja -= 0.6 * e;
        p.boca = Math.max(p.boca, grito); p.inclina += 0.08 * grito; p.rebote += 0.015 * grito;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.08, 0] },
    brazoI: { padre: 'torso', en: [0.2, 0.22, 0.08], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.25, 0.1, 0.16], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.14, 0.05, 0.27], espejo: true },
    piernaI: { padre: null, en: [0.13, 0.03, 0.27], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.35, 0.2], t: [0.42, 0.34], sobre: { centro: C, r: [R, R, R] }, pintar: cara },
  piezas: [
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [R, R, R], seg: [22, 14] }, pos: C, color: AZUL },
    ...bolitas,

    // Bracitos finitos y guantes blancos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.22, 0.08], a: [0.25, 0.1, 0.16], r: 0.022 }, color: AZUL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.25, 0.1, 0.16], a: [0.14, 0.06, 0.26], r: 0.022 }, color: AZUL, espejo: true },
    ...guante(0.14, 0.06, 0.28),

    // Piernitas azules y zapatillas rojas con puntera y suela blancas. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.08, 0.05, 0.1], a: [0.13, 0.03, 0.27], r: 0.024 }, color: AZUL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.13, 0.03, 0.27], a: [0.14, -0.2, 0.28], r: 0.022 }, color: AZUL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.06, 0.095] }, pos: [0.145, -0.215, 0.3], color: ROJO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.064, 0.044, 0.055] }, pos: [0.145, -0.235, 0.37], color: BLANCO, espejo: true, contorno: 0.6 },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.14, 0.024, 0.21], radio: 0.01 }, pos: [0.145, -0.262, 0.315], color: BLANCO, espejo: true, contorno: 0.6 },
  ],
} satisfies Descripcion;
