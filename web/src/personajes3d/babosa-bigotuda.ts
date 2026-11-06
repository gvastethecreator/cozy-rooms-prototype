// Babosa Bigotuda: babosa amarilla con forma de pera, ojos en tallos y un bigote enorme y orgulloso, con las
// puntas enruladas. Atrás, la cola de babosa y un espiral. Hoja: assets/personajes/babosa-bigotuda/fuente.webp.
// El cuerpo es cabeza y cuerpo a la vez; cadera en el origen. Los ojos son esferas 3D en tallos que se bambolean;
// cada uno lleva su ventana de la cara, que pinta pupila y párpado. La boca es 3D: el labio de abajo baja al hablar.
import type { Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';
import { envolvente } from './animacion';

const AMARILLO = '#bdd116', CAFE = '#7b4626', TINTA = '#141418';
const OJO_X = 0.105, OJO_Y = 0.634, OJO_Z = 0.03, OJO_R = 0.078, VENTANA: [number, number] = [0.36, 0.18];
const BOCA: V3 = [0, 0.33, 0.215];

/**
 * Pupilas y párpados sobre los ojos 3D; lo demás queda transparente. El párpado nunca sube del todo (orgullo), salvo
 * de sorpresa (y la pupila se achica). Alegre, sube el párpado de abajo y el ojo queda en media luna.
 */
function ojos(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const r = (OJO_R / VENTANA[0]) * w * 0.97, dormido = e.estado === 'ausente', alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  g.lineCap = 'round'; g.strokeStyle = TINTA; g.lineWidth = w * 0.028;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * (OJO_X / VENTANA[0]) * w, cy = h / 2;
    g.fillStyle = '#fbfbf3'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    const px = cx + (e.mirada * 0.35 + 0.15) * r, py = cy + r * (0.1 - 0.25 * alegre), pr = r * 0.38 * (1 - 0.35 * sorpresa);
    g.fillStyle = TINTA; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.35, py - pr * 0.35, pr * 0.3, 0, Math.PI * 2); g.fill();
    // Alegre, el párpado de arriba sube (salvo al parpadear) y el de abajo hace la media luna.
    const q = Math.min(1, e.parpado * (1 - sorpresa)), p = dormido ? 1 : Math.max(0.28 * (1 - sorpresa) * (1 - 0.9 * alegre), q > 0.9 ? q : q * (1 - 0.75 * alegre));
    const borde = cy - r + 2 * r * p;
    g.save(); g.beginPath(); g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = AMARILLO; g.fillRect(cx - r - 2, cy - r - 2, 2 * r + 4, borde - cy + r + 2);
    g.beginPath(); g.moveTo(cx - r, borde - l * r * 0.06); g.quadraticCurveTo(cx, borde + r * (p > 0.95 ? 0.3 : 0.1), cx + r, borde + l * r * 0.06); g.stroke();
    if (alegre > 0.05 && !dormido) {
      const abajo = cy + r - 0.75 * r * alegre;
      g.fillStyle = AMARILLO; g.beginPath(); g.moveTo(cx - r - 2, cy + r + 2); g.lineTo(cx - r - 2, abajo + r * 0.1);
      g.quadraticCurveTo(cx, abajo - r * 0.3 * alegre, cx + r + 2, abajo + r * 0.1); g.lineTo(cx + r + 2, cy + r + 2); g.fill();
      g.beginPath(); g.moveTo(cx - r, abajo + r * 0.1); g.quadraticCurveTo(cx, abajo - r * 0.3 * alegre, cx + r, abajo + r * 0.1); g.stroke();
    }
    g.restore();
  }
}

/** Mitad del bigote: dos tramos que se afinan hacia afuera y la punta enrulada hacia arriba. Cuelga de su cadena. */
const BIGOTE: Pieza[] = [
  { en: 'bigoteI.0', forma: { tipo: 'capsula', de: [0.015, 0.428, 0.222], a: [0.11, 0.408, 0.196], r: 0.06, r2: 0.054 }, color: CAFE, espejo: true },
  { en: 'bigoteI.0', forma: { tipo: 'elipsoide', r: [0.054, 0.054, 0.054] }, pos: [0.11, 0.408, 0.196], color: CAFE, espejo: true, contorno: 0 },
  { en: 'bigoteI.1', forma: { tipo: 'capsula', de: [0.11, 0.408, 0.196], a: [0.2, 0.405, 0.14], r: 0.054, r2: 0.034 }, color: CAFE, espejo: true },
  { en: 'bigoteI.1', forma: { tipo: 'toro', R: 0.045, r: 0.028, arco: 4.4 }, pos: [0.225, 0.448, 0.125], rot: [0, -30, -95], color: CAFE, espejo: true },
  { en: 'bigoteI.1', forma: { tipo: 'elipsoide', r: [0.022, 0.022, 0.022] }, pos: [0.195, 0.47, 0.135], color: CAFE, espejo: true, contorno: 0.6 },
  // Brillo del pelo.
  { en: 'bigoteI.0', forma: { tipo: 'capsula', de: [0.04, 0.45, 0.255], a: [0.11, 0.437, 0.232], r: 0.009 }, color: '#a8683c', espejo: true, contorno: 0 },
];

/** Espiral de la espalda, en la cola de babosa. */
const ESPIRAL: V3[] = Array.from({ length: 16 }, (_, i) => {
  const a = i * 0.7, r = 0.006 + i * 0.0032;
  return [Math.cos(a) * r, 0.22 + Math.sin(a) * r, -0.309];
});

const dedos = (en: string, x: number, y: number, z: number, r: number): Pieza[] => [0.028, 0, -0.028].map((dx): Pieza => ({
  en, forma: { tipo: 'elipsoide', r: [r, r * 0.9, r * 1.1], seg: [8, 6] }, pos: [x + dx, y, z], color: AMARILLO, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'blando',
  anda: 'desliza', // de pie se apoya en el piso y avanza como una babosa
  caracter: {
    giroMax: 0.8, ritmo: 1.2, respira: 0.02, manos: 'mano', apertura: 0.36,
    escucha: { ladeo: 0.08, parpado: 0.55, ceja: 0 },
    reposo: { parpado: 0.3, ceja: 0 },
    // Se acaricia el bigote con orgullo: saca pecho, levanta la cabeza, entrecierra los ojos y el bigote rebota.
    gestoPropio: {
      duracion: 2.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.75, 1), b = p.brazo[1];
        b.adelante += 1.3 * e; b.alza += 0.35 * e; b.codo += 1.4 * e; b.muneca += Math.sin(u * 18) * 0.3 * e;
        p.inclina -= 0.08 * e; p.cabeceo -= 0.1 * e; p.parpado = Math.max(p.parpado, 0.6 * e);
        p.ladeo += Math.sin(u * 14) * 0.05 * e;
      },
    },
  },
  cara: {
    en: 'cabeza', pos: [0, OJO_Y, OJO_Z + OJO_R + 0.004], t: VENTANA, pintar: ojos,
    ventanas: [{ en: 'talloI.0', pos: [OJO_X, OJO_Y, OJO_Z + OJO_R], t: [0.17, 0.17], sobre: { centro: [OJO_X, OJO_Y, OJO_Z], r: [OJO_R + 0.002, OJO_R + 0.002, OJO_R + 0.002] }, espejo: true }],
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.06, 0] },
    mandibula: { padre: 'cabeza', en: [0, 0.36, 0.09] },
    brazoI: { padre: 'cabeza', en: [0.24, 0.22, 0.1], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.27, 0.14, 0.18], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.18, 0.1, 0.27], espejo: true },
    piernaI: { padre: null, en: [0.18, 0.05, 0.25], espejo: true },
  },
  cadenas: [
    { nombre: 'tallo', en: 'cabeza', espejo: true, puntos: [[0.06, 0.4, 0.02], [OJO_X, OJO_Y, OJO_Z]], huesos: 1, r: [0.028, 0.026], color: AMARILLO, mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 2 } },
    { nombre: 'bigote', en: 'cabeza', espejo: true, puntos: [[0.015, 0.428, 0.222], [0.11, 0.408, 0.196], [0.22, 0.42, 0.13]], mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 3 } },
  ],
  piezas: [
    // Cuerpo de pera, más la cola de babosa que sale atrás y abajo, con su espiral.
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0, -0.01], [0.22, -0.01], [0.29, 0.05], [0.31, 0.14], [0.28, 0.25], [0.22, 0.34], [0.16, 0.41], [0.09, 0.45], [0, 0.462]], seg: 22 }, color: AMARILLO },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.21, 0.12, 0.22] }, pos: [0, 0.09, -0.17], color: AMARILLO },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: ESPIRAL, r: 0.008 }, color: '#8c9010', contorno: 0 },

    // Ojos en tallos: el párpado de arriba es fijo; el lienzo pinta el resto.
    { en: 'talloI.0', forma: { tipo: 'elipsoide', r: [OJO_R, OJO_R, OJO_R] }, pos: [OJO_X, OJO_Y, OJO_Z], color: '#fbfbf3', espejo: true },
    { en: 'talloI.0', forma: { tipo: 'elipsoide', r: [OJO_R + 0.004, OJO_R + 0.004, OJO_R + 0.004], arriba: 0.3 }, pos: [OJO_X, OJO_Y, OJO_Z], rot: [25, 0, 0], color: AMARILLO, espejo: true, contorno: 0.7 },

    // Bigote: el nudo del medio (las mitades van en sus cadenas).
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.06, 0.055, 0.045] }, pos: [0, 0.43, 0.225], color: CAFE },
    ...BIGOTE,

    // Boca 3D debajo del bigote: el hueco, los dientes de arriba y el labio de abajo, que baja al hablar.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.075, 0.045, 0.03] }, pos: BOCA, color: '#5c1622', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.075, 0.02, 0.01], radio: 0.004 }, pos: [0, 0.358, 0.24], color: '#fbf8ef', contorno: 0 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.05, 0.015, 0.03] }, pos: [0, 0.3, 0.22], color: '#f06478', contorno: 0 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.09, 0.05, 0.04] }, pos: [BOCA[0], BOCA[1], BOCA[2] + 0.01], color: AMARILLO, contorno: 0.7 },

    // Bracitos con manos de tres dedos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.24, 0.22, 0.1], a: [0.27, 0.14, 0.18], r: 0.045 }, color: AMARILLO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.27, 0.14, 0.18], a: [0.18, 0.1, 0.27], r: 0.042 }, color: AMARILLO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.055, 0.038, 0.05] }, pos: [0.175, 0.095, 0.28], color: AMARILLO, espejo: true },
    ...dedos('manoI', 0.175, 0.08, 0.32, 0.02),

    // Patas: muslo en la raíz; canilla y pie con dedos colgados de la rodilla.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.14, 0.07, 0.08], a: [0.18, 0.05, 0.25], r: 0.07 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.18, 0.05, 0.25], a: [0.19, -0.12, 0.26], r: 0.06 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.075, 0.04, 0.08] }, pos: [0.2, -0.15, 0.29], color: AMARILLO, espejo: true },
    ...dedos('piernaI', 0.2, -0.16, 0.36, 0.024),
  ],
} satisfies Descripcion;
