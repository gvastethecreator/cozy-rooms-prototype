// Ojo Flotante: ojo gigante morado con venas rojas, iris verde, una boquita abajo y una gola de baba que gotea.
// A pesar del nombre, en la hoja está sentado sobre piernas arqueadas. Hoja: assets/personajes/ojo-flotante/fuente.webp.
import type { Cadena, Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';

const MORADO = '#b956c4', PIERNA = '#a64cae', VENA = '#e2382e', BABA = '#f4edcf', TINTA = '#141418';
const R = 0.29, CY = 0.39;

/** Punto sobre el ojo: `a` grados desde arriba, `b` grados alrededor (0 = adelante, 90 = su izquierda). */
const sobre = (a: number, b: number, k = 1.004): V3 => {
  const t = (a * Math.PI) / 180, f = (b * Math.PI) / 180;
  return [R * k * Math.sin(t) * Math.sin(f), CY + R * k * Math.cos(t), R * k * Math.sin(t) * Math.cos(f)];
};
/** Venas de los costados y la espalda: rayitas rojas que se ramifican, sin contorno. */
const vena = (a: number, b: number, da: number, db: number): Pieza[] => [
  { en: 'cabeza', forma: { tipo: 'tubo', puntos: [sobre(a, b), sobre(a + da * 0.5, b + db * 0.4), sobre(a + da, b + db)], r: 0.0055 }, color: VENA, contorno: 0 },
  { en: 'cabeza', forma: { tipo: 'tubo', puntos: [sobre(a + da * 0.5, b + db * 0.4), sobre(a + da * 0.75, b + db * 0.4 + 14)], r: 0.0045 }, color: VENA, contorno: 0 },
];

/** Venas de adelante, iris verde con su párpado, y la boca: seria, con dientes al hablar, sonrisa al escuchar. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  // Alegre: el párpado de abajo sube (media luna) y la sonrisa crece; de sorpresa, el párpado sube y la pupila se achica.
  const cx = w / 2, cy = h * 0.36, ri = w * 0.27, dormido = e.estado === 'ausente', alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  g.lineCap = g.lineJoin = 'round';
  // Venas fijas que entran desde los bordes hacia el iris.
  g.strokeStyle = VENA; g.lineWidth = w * 0.018;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, r0 = w * 0.48, r1 = w * 0.3;
    if (Math.abs(a - Math.PI / 2) < 0.4) continue; // la boca queda limpia
    const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0, x1 = cx + Math.cos(a + 0.12) * r1, y1 = cy + Math.sin(a + 0.12) * r1;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
    g.moveTo((x0 + x1) / 2, (y0 + y1) / 2); g.lineTo((x0 + x1) / 2 + Math.cos(a + 1) * w * 0.05, (y0 + y1) / 2 + Math.sin(a + 1) * w * 0.05);
    g.stroke();
  }
  // Iris verde con aro oscuro, pupila y dos brillos; la mirada lo corre un poco.
  const ix = cx + e.mirada * w * 0.05;
  g.fillStyle = '#62d64a'; g.beginPath(); g.arc(ix, cy, ri, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2f9a30'; g.lineWidth = w * 0.03; g.beginPath(); g.arc(ix, cy, ri * 0.72, 0, Math.PI * 2); g.stroke();
  g.fillStyle = TINTA; g.beginPath(); g.arc(ix, cy, ri * 0.48 * (1 - 0.4 * sorpresa), 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(ix + ri * 0.28, cy - ri * 0.3, ri * 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(ix + ri * 0.08, cy - ri * 0.45, ri * 0.08, 0, Math.PI * 2); g.fill();
  // Párpado morado que baja desde arriba; dormido, lo tapa todo y queda la línea de las pestañas.
  const q = Math.min(1, e.parpado), p = dormido ? 1 : (q > 0.9 ? q : q * (1 - 0.75 * alegre)) * (1 - sorpresa), rp = ri * 1.12;
  if (alegre > 0.05 && !dormido) {
    const abajo = cy + rp - 0.8 * rp * alegre, arco = rp * 0.3 * alegre;
    g.save(); g.beginPath(); g.arc(ix, cy, rp, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#a84bb3'; g.beginPath(); g.moveTo(ix - rp, cy + rp); g.lineTo(ix - rp, abajo + arco); g.quadraticCurveTo(ix, abajo - arco, ix + rp, abajo + arco); g.lineTo(ix + rp, cy + rp); g.fill();
    g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(ix - rp, abajo + arco); g.quadraticCurveTo(ix, abajo - arco, ix + rp, abajo + arco); g.stroke();
    g.restore();
  }
  if (p > 0.02) {
    g.save(); g.beginPath(); g.arc(ix, cy, rp, 0, Math.PI * 2); g.clip();
    const borde = cy - rp + 2 * rp * p;
    g.fillStyle = '#a84bb3'; g.fillRect(ix - rp, cy - rp, rp * 2, borde - (cy - rp));
    g.restore();
    g.strokeStyle = TINTA; g.lineWidth = w * 0.03;
    const dx = Math.sqrt(Math.max(0, rp * rp - (borde - cy) ** 2));
    g.beginPath(); g.moveTo(ix - dx, borde); g.quadraticCurveTo(ix, borde + (p > 0.95 ? rp * 0.25 : rp * 0.08), ix + dx, borde); g.stroke();
  }
  g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.beginPath(); g.arc(ix, cy, p > 0.02 ? rp : ri, 0, Math.PI * 2); g.stroke();
  // Boca.
  const by = h * 0.75, m = w * 0.085;
  g.lineWidth = w * 0.03; g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + e.boca * 0.08), ancho = m * 1.2;
    g.fillStyle = '#3a0d12'; g.ellipse(cx, by + alto * 0.3, ancho, alto, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff7e0';
    for (const k of [-1, 0, 1]) {
      g.fillRect(cx + k * ancho * 0.45 - ancho * 0.16, by + alto * 0.3 - alto * 0.9, ancho * 0.32, alto * 0.38);
      g.fillRect(cx + k * ancho * 0.45 - ancho * 0.16 + (k ? 0 : ancho * 0.2), by + alto * 0.3 + alto * 0.55, ancho * 0.3, alto * 0.35);
    }
  } else if (e.estado === 'escucha' || alegre > 0.05) { const k = 1 + 0.4 * alegre; g.moveTo(cx - m * k, by - h * 0.01 * k); g.quadraticCurveTo(cx, by + h * 0.05 * k, cx + m * k, by - h * 0.01 * k); g.stroke(); }
  else { const k = dormido ? 0.5 : 1; g.moveTo(cx - m * k, by + h * 0.008); g.quadraticCurveTo(cx, by - h * 0.012, cx + m * k, by + h * 0.008); g.stroke(); }
}

/** Gota de baba: un tubo que se ensancha en la punta y se mece. */
const gota = (b: number, largo: number, i: number): Cadena => {
  const [x, , z] = sobre(90, b, 0.68);
  return { nombre: `gota${i}`, en: 'cabeza', puntos: [[x, 0.1, z], [x * 1.05, 0.1 - largo * 0.5, z * 1.05], [x * 1.08, 0.1 - largo, z * 1.08]], huesos: 2, r: [0.026, 0.03], color: BABA, contorno: 0.7, mueve: { tipo: 'ondula', amplitud: 0.12, ritmo: 1.8 } };
};
const GOTAS: [number, number][] = [[-55, 0.07], [-22, 0.1], [8, 0.13], [38, 0.08], [70, 0.06], [140, 0.08], [180, 0.11], [-140, 0.07]];

const dedos = (x: number, y: number, z: number): Pieza[] => [0.022, 0, -0.022].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.018], a: [x + dx * 1.15, y - 0.035, z + 0.04], r: 0.015 }, color: PIERNA, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'bola',
  caracter: {
    giroMax: 0.9, ritmo: 1.3, respira: 0.016, manos: 'mano',
    escucha: { ladeo: 0.06, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0.05, ceja: 0 },
    // Mira para todos lados muy rápido, con todo el cuerpo detrás del iris.
    gestoPropio: {
      duracion: 1.6,
      mover(u, p) {
        const salto = [0, -1, 1, -0.6, 0][Math.min(4, Math.floor(u * 5))];
        p.mirada += salto; p.giroCabeza += salto * 0.25; p.parpado = Math.min(p.parpado, 0);
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, CY, 0.2], t: [0.5, 0.5], sobre: { centro: [0, CY, 0], r: [R, R, R] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.03, 0] },
    cabeza: { padre: 'torso', en: [0, 0.08, 0] },
    brazoI: { padre: 'cabeza', en: [0.22, 0.2, 0.1], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.29, 0.11, 0.17], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.22, 0.08, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.22, 0.06, 0.24], espejo: true },
  },
  cadenas: GOTAS.map(([b, l], i) => gota(b, l, i)),
  piezas: [
    // El ojo, con venas en los costados y la espalda (las de adelante van pintadas en la cara).
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [R, R, R], seg: [28, 18] }, pos: [0, CY, 0], color: MORADO },
    ...vena(30, 70, 40, 20), ...vena(35, -70, 40, -20), ...vena(60, 100, 30, 25), ...vena(65, -100, 30, -25),
    ...vena(25, 150, 45, 15), ...vena(25, -150, 45, -15), ...vena(55, 175, 40, -20), ...vena(90, 140, 30, 20),
    ...vena(95, -135, 30, -20), ...vena(15, 180, 35, 30), ...vena(110, 80, 25, 15), ...vena(110, -80, 25, -15),
    // Gola de baba entre el ojo y el asiento.
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.17, r: 0.045 }, pos: [0, 0.11, 0], rot: [90, 0, 0], color: BABA, contorno: 0.8 },
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [0.18, 0.15], h: 0.06 }, pos: [0, 0.12, 0], color: BABA, contorno: 0 },

    // Bracitos que bajan a las rodillas abiertas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.22, 0.2, 0.1], a: [0.29, 0.11, 0.17], r: 0.03 }, color: PIERNA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.29, 0.11, 0.17], a: [0.22, 0.08, 0.26], r: 0.028 }, color: PIERNA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.046, 0.032, 0.046] }, pos: [0.215, 0.08, 0.27], color: PIERNA, espejo: true },
    ...dedos(0.21, 0.075, 0.275),

    // Piernas arqueadas: muslos hacia afuera, canillas finas y pies que miran para los costados.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.07, 0.04], a: [0.22, 0.06, 0.24], r: 0.048 }, color: PIERNA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.22, 0.06, 0.24], a: [0.24, -0.22, 0.25], r: 0.042 }, color: PIERNA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.075, 0.036, 0.058] }, pos: [0.27, -0.25, 0.27], rot: [0, 30, 0], color: PIERNA, espejo: true },
  ],
} satisfies Descripcion;
