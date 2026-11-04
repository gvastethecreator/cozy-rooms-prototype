// Orco: gris verdoso y fortachón, sin cuello, con la frente pesada, orejas en punta, colmillos de abajo y cara de
// pocos amigos. Hoja: assets/personajes/orco/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const PIEL = '#6e8a7e', CEJA = '#4a5c55', OREJA = '#566c62', HUESO = '#f1e6c4', TINTA = '#141418';
const C: V3 = [0, 0.53, 0.04], R: V3 = [0.25, 0.2, 0.21];

const ESTILO: EstiloCara = {
  piel: PIEL, trazo: 0.03,
  ojos: { x: 0.19, y: 0.32, r: [0.14, 0.105], blanco: HUESO, pupila: 0.55 },
};

/** Ojitos de párpado pesado bajo la frente, nariz de dos agujeros y boca ancha; al hablar, bocota rosa. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  const cx = w / 2, dormido = e.estado === 'ausente';
  g.fillStyle = TINTA;
  for (const l of [-1, 1]) { g.beginPath(); g.ellipse(cx + l * w * 0.045, h * 0.47, w * 0.03, w * 0.022, 0, 0, Math.PI * 2); g.fill(); }
  const y = h * 0.66, m = w * 0.28;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.045; g.lineCap = g.lineJoin = 'round';
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.1 + 0.24 * e.boca);
    g.beginPath(); g.moveTo(cx - m, y); g.quadraticCurveTo(cx, y - h * 0.04, cx + m, y);
    g.quadraticCurveTo(cx + m * 0.8, y + alto * 1.6, cx, y + alto * 1.5); g.quadraticCurveTo(cx - m * 0.8, y + alto * 1.6, cx - m, y);
    g.fillStyle = '#7a2c34'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#d06a78'; g.beginPath(); g.ellipse(cx, y + alto * 1.5, m * 0.7, alto * 0.7, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
  } else if (e.estado === 'escucha') {
    // Media sonrisa de costado.
    g.beginPath(); g.moveTo(cx - m * 0.9, y + h * 0.02); g.quadraticCurveTo(cx, y + h * 0.04, cx + m * 0.9, y - h * 0.05); g.stroke();
  } else {
    const k = dormido ? 0.6 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y + h * 0.03); g.quadraticCurveTo(cx, y - h * 0.03, cx + m * k, y + h * 0.03); g.stroke();
  }
}

const dedos = (x: number, y: number, z: number): Pieza[] => [-0.036, 0, 0.036].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.1, y - 0.05, z + 0.05], r: 0.024 }, color: PIEL, espejo: true, contorno: 0.5,
}));
const garras = (x: number, y: number, z: number): Pieza[] => [-0.04, 0, 0.04].map((dx): Pieza => ({
  en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.024, 0.026, 0.026], seg: [8, 6] }, pos: [x + dx, y, z], color: PIEL, espejo: true, contorno: 0.5,
}));

export default {
  temple: 'seco',
  talla: 1.05,
  caracter: {
    giroMax: 0.9, ritmo: 1.1, respira: 0.022, manos: 'mano',
    escucha: { ladeo: 0.08, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0.35, ceja: 0 },
    // Saca músculo con los dos brazos y resopla.
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const e = envolvente(u, 0, 0.25, 0.75, 1), apriete = Math.sin(u * 30) * envolvente(u, 0.3, 0.35, 0.65, 0.7);
        for (const b of p.brazo) { b.alza += 1.1 * e; b.adelante += 0.2 * e; b.codo += 1.6 * e + 0.1 * apriete; }
        p.respira += 0.03 * e; p.cabeceo -= 0.08 * e; p.parpado = Math.max(p.parpado, 0.55 * e);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.38, 0.02] },
    brazoI: { padre: 'torso', en: [0.22, 0.34, 0.02], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.3, 0.18, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.15, 0.3], espejo: true },
    piernaI: { padre: null, en: [0.14, 0.08, 0.3], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.5, 0.22], t: [0.36, 0.24], sobre: { centro: C, r: R }, pintar: cara },
  piezas: [
    // Cabeza ancha pegada al cuerpo, frente pesada, orejas en punta y colmillos.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R }, pos: C, color: PIEL },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [-0.13, 0.6, 0.19], a: [0.13, 0.6, 0.19], r: 0.048 }, color: CEJA, contorno: 0.7 },
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[0, -0.05], [0.16, 0.05], [0.02, 0.06]], prof: 0.02, bisel: 0.008 }, pos: [0.225, 0.53, 0.0], rot: [0, -20, 0], color: PIEL, espejo: true },
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[0.02, -0.02], [0.12, 0.04], [0.03, 0.045]], prof: 0.006 }, pos: [0.235, 0.53, 0.012], rot: [0, -20, 0], color: OREJA, espejo: true, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.1, 0.42, 0.225], a: [0.105, 0.475, 0.235], r: 0.02, r2: 0.005 }, color: HUESO, espejo: true, contorno: 0.6 },

    // Cuerpo de barril con panza, sin cuello.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.23, 0.23, 0.19] }, pos: [0, 0.22, 0], color: PIEL },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.17, 0.12, 0.16] }, pos: [0, 0.4, 0.01], color: PIEL, contorno: 0 },

    // Brazos gruesos con manos grandes de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.22, 0.34, 0.02], a: [0.3, 0.18, 0.1], r: 0.068 }, color: PIEL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.3, 0.18, 0.1], a: [0.17, 0.15, 0.28], r: 0.06 }, color: PIEL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.072, 0.05, 0.068] }, pos: [0.17, 0.15, 0.31], color: PIEL, espejo: true },
    ...dedos(0.17, 0.14, 0.32),

    // Piernas cortas y gruesas con pies anchos de tres dedos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.08, 0.06], a: [0.14, 0.08, 0.3], r: 0.09 }, color: PIEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.14, 0.08, 0.3], a: [0.15, -0.18, 0.31], r: 0.085 }, color: PIEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.1, 0.05, 0.11] }, pos: [0.15, -0.22, 0.34], color: PIEL, espejo: true },
    ...garras(0.15, -0.235, 0.44),
  ],
} satisfies Descripcion;
