// Yeti Frambuesa: yeti peludo color frambuesa con cara de sueño, cuernitos y pies enormes.
// Hoja: assets/personajes/yeti-frambuesa/fuente.webp. Cadera en el origen; el armador lo lleva a la altura común.
import type { Descripcion, Pieza, V3 } from './armador';
import type { Expresion } from './cara';
import { envolvente } from './animacion';

const PELO = '#ec4a7c', PELO_OSC = '#d23866', CARA = '#f7c6a0', MANO = '#f59aa6', CUERNO = '#f2d7a6', TINTA = '#141418';

/** Ojos grandes con las pupilas para arriba y párpados pesados; sonrisa tranquila. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente' || e.parpado > 0.92, oy = h * 0.4, rx = w * 0.15, ry = w * 0.15;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = TINTA; g.lineWidth = w * 0.035;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.17;
    if (dormido) { g.beginPath(); g.ellipse(cx, oy + ry * 0.2, rx * 0.8, ry * 0.4, 0, 0.15, Math.PI - 0.15); g.stroke(); continue; }
    g.fillStyle = '#fbfbf3'; g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    g.fillStyle = TINTA; g.beginPath(); g.arc(cx + e.mirada * rx * 0.3, oy - ry * 0.3, rx * 0.42, 0, Math.PI * 2); g.fill();
    const borde = oy - ry + 2 * ry * Math.max(0.35, e.parpado);
    g.fillStyle = CARA; g.fillRect(cx - rx - 2, oy - ry - 2, rx * 2 + 4, borde - oy + ry + 2);
    g.beginPath(); g.moveTo(cx - rx, borde); g.lineTo(cx + rx, borde); g.stroke();
    g.restore();
    g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }
  const by = h * 0.74, m = w * 0.13;
  g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + e.boca * 0.14);
    g.fillStyle = '#7a1e2c'; g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); g.quadraticCurveTo(w / 2 + m, by + alto, w / 2, by + alto); g.quadraticCurveTo(w / 2 - m, by + alto, w / 2 - m, by); g.fill();
    g.save(); g.clip(); g.fillStyle = '#ff7f8f'; g.beginPath(); g.ellipse(w / 2, by + alto, m * 0.6, alto * 0.45, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.beginPath(); g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); g.quadraticCurveTo(w / 2 + m, by + alto, w / 2, by + alto); g.quadraticCurveTo(w / 2 - m, by + alto, w / 2 - m, by); g.stroke();
  } else {
    const k = dormido ? 0.5 : 0.75, s = e.estado === 'escucha' ? 0.9 : 0.6;
    g.moveTo(w / 2 - m * k, by); g.quadraticCurveTo(w / 2, by + s * m * k, w / 2 + m * k, by); g.stroke();
  }
}

/** Mechón de pelo: un cono que sale de `base` hacia `punta`. */
const mechon = (en: string, base: V3, punta: V3, r: number, espejo = true, color = PELO): Pieza =>
  ({ en, forma: { tipo: 'capsula', de: base, a: punta, r, r2: 0.006 }, color, espejo, contorno: 0.7 });
/** Mechones alrededor de un elipsoide: `a` gira alrededor de la vertical y `b` sube, en grados. */
const pelaje = (en: string, c: V3, r: V3, puntos: [number, number][], largo: number, grosor: number): Pieza[] => puntos.map(([a, b]) => {
  const ra = (a * Math.PI) / 180, rb = (b * Math.PI) / 180, n: V3 = [Math.sin(ra) * Math.cos(rb), Math.sin(rb), Math.cos(ra) * Math.cos(rb)];
  const base: V3 = [c[0] + n[0] * r[0] * 0.85, c[1] + n[1] * r[1] * 0.85, c[2] + n[2] * r[2] * 0.85];
  // La punta sale un poco hacia afuera y sobre todo cae: pelo largo y pesado, no púas.
  const punta: V3 = [base[0] + n[0] * (r[0] * 0.15 + largo * 0.5), base[1] + n[1] * largo * 0.3 - largo, base[2] + n[2] * (r[2] * 0.15 + largo * 0.5)];
  return mechon(en, base, punta, grosor, a !== 0 && a !== 180);
});

const dedos = (x: number, y: number, z: number): Pieza[] => [0.03, 0, -0.03].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.05, z + 0.05], r: 0.021 }, color: MANO, espejo: true, contorno: 0.6,
}));

const CABEZA: V3 = [0, 0.56, 0], R_CABEZA: V3 = [0.21, 0.2, 0.2], CUERPO: V3 = [0, 0.2, 0], R_CUERPO: V3 = [0.23, 0.24, 0.2];

export default {
  talla: 1.05,
  caracter: {
    giroMax: 0.7, ritmo: 0.9, respira: 0.028, manos: 'mano',
    escucha: { ladeo: 0.08, parpado: 0.55, ceja: 0 },
    reposo: { parpado: 0.4, ceja: 0 },
    // Bostezo largo: cierra los ojos, abre grande la boca y estira los brazos.
    gestoPropio: {
      duracion: 2.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.3, 0.7, 1);
        p.boca = Math.max(p.boca, 0.9 * e); p.parpado = Math.max(p.parpado, 0.95 * envolvente(u, 0.2, 0.35, 0.65, 0.8));
        p.cabeceo -= 0.15 * e; p.respira += 0.03 * e;
        for (const b of p.brazo) { b.alza += 0.7 * e; b.codo -= 0.4 * e; }
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.525, 0.215], t: [0.29, 0.25], sobre: { centro: [0, 0.525, 0.155], r: [0.15, 0.13, 0.07] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.38, 0.02] },
    brazoI: { padre: 'torso', en: [0.2, 0.32, 0.03], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.27, 0.16, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.11, 0.25], espejo: true },
    piernaI: { padre: null, en: [0.13, 0.05, 0.25], espejo: true },
  },
  piezas: [
    // Cuerpo peludo con el pecho que cae en mechones.
    { en: 'torso', forma: { tipo: 'elipsoide', r: R_CUERPO }, pos: CUERPO, color: PELO },
    ...pelaje('torso', CUERPO, R_CUERPO, [[90, 20], [90, -20], [140, 10], [180, 0], [180, 35], [160, -25], [120, 40]], 0.1, 0.06),
    ...[-0.1, -0.035, 0.035, 0.1].map((x): Pieza => mechon('torso', [x, 0.36, 0.15], [x * 1.1, 0.27, 0.2], 0.05, false)),

    // Cabeza: melena, cara de durazno, flequillo y cuernitos.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R_CABEZA }, pos: CABEZA, color: PELO },
    ...pelaje('cabeza', CABEZA, R_CABEZA, [[70, 45], [100, 10], [100, -30], [140, 40], [150, -10], [180, 25], [180, -20]], 0.1, 0.06),
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.15, 0.13, 0.07] }, pos: [0, 0.525, 0.155], color: CARA, contorno: 0.8 },
    ...[[0.1, 0.12], [0.035, 0.04]].map(([x, d]): Pieza => mechon('cabeza', [x, 0.72, 0.12], [x + d * 0.3, 0.635, 0.215], 0.045)),
    mechon('cabeza', [0.18, 0.62, 0.1], [0.185, 0.43, 0.13], 0.05),
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.12, 0.7, 0.0], a: [0.16, 0.81, -0.01], r: 0.032, r2: 0.008 }, color: CUERNO, espejo: true },

    // Brazos peludos con manos rosadas sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.32, 0.03], a: [0.27, 0.16, 0.1], r: 0.065 }, color: PELO, espejo: true },
    mechon('brazoI', [0.25, 0.25, 0.04], [0.31, 0.18, 0.0], 0.04),
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.27, 0.16, 0.1], a: [0.19, 0.12, 0.22], r: 0.06 }, color: PELO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.068, 0.04, 0.062] }, pos: [0.165, 0.11, 0.27], color: MANO, espejo: true },
    ...dedos(0.16, 0.1, 0.28),

    // Piernas gruesas y pies enormes con tres dedos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.07, 0.05], a: [0.13, 0.05, 0.25], r: 0.085 }, color: PELO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.13, 0.05, 0.25], a: [0.135, -0.17, 0.27], r: 0.075 }, color: PELO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.1, 0.06, 0.13] }, pos: [0.14, -0.215, 0.31], color: PELO, espejo: true },
    ...[-0.045, 0, 0.045].map((dx): Pieza => ({ en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.03, 0.035, 0.03], seg: [10, 6] }, pos: [0.14 + dx, -0.23, 0.425], color: PELO_OSC, espejo: true, contorno: 0.6 })),
  ],
} satisfies Descripcion;
