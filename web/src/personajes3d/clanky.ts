// Clanky: televisor portátil con patas de caño, guantes, zapatillas y anteojos de sol. Cara en la pantalla.
// Hojas: assets/personajes/clanky/fuente.webp y referencia-clanky.png. Cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';

const CAJA = '#e6c08c', MARCO = '#caa26c', CANO = '#2a2a30', ANILLO = '#43434b', GUANTE = '#f2e8d2', ZAPA = '#2f6b78', SUELA = '#efe2c4';

/** Caño negro con anillos: el brazo y la pierna segmentados de la hoja. */
const cano = (en: string, de: V3, a: V3, anillos = 3): Pieza[] => [
  { en, forma: { tipo: 'capsula', de, a, r: 0.024 }, color: CANO, espejo: true },
  ...Array.from({ length: anillos }, (_, i): Pieza => {
    const k = (i + 1) / (anillos + 1);
    return { en, forma: { tipo: 'elipsoide', r: [0.031, 0.031, 0.031], seg: [8, 5] }, pos: [de[0] + (a[0] - de[0]) * k, de[1] + (a[1] - de[1]) * k, de[2] + (a[2] - de[2]) * k], color: ANILLO, espejo: true, contorno: 0.6 };
  }),
];

const rejilla = (x: number, z: number, lateral: boolean): Pieza[] => [0.4, 0.378, 0.356, 0.334, 0.226, 0.204, 0.182, 0.16].map(y => ({
  en: 'cabeza', forma: { tipo: 'caja', t: lateral ? [0.008, 0.011, 0.12] : [0.12, 0.011, 0.008], radio: 0 }, pos: [x, y, z], color: '#3b2f22', espejo: true, contorno: 0,
}));

/** Pantalla verde con cejas y boca; apagada y con una «z» cuando está ausente. */
function pantalla(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const apagada = e.estado === 'ausente';
  const fondo = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.7);
  fondo.addColorStop(0, apagada ? '#2f5a20' : '#a6ee55');
  fondo.addColorStop(1, apagada ? '#16290f' : '#5aa62a');
  g.fillStyle = fondo; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.strokeStyle = apagada ? '#0d1a08' : '#1d3a10'; g.lineCap = 'round'; g.lineWidth = 5;
  // Cejas por encima de los anteojos.
  const cy = 19 - e.ceja * 5, alegre = emo(e, 'alegre'), enojo = emo(e, 'enojo'), triste = emo(e, 'triste');
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(w / 2 + s * 14, cy + 2 - e.ceja * 2 + 7 * enojo - 5 * triste); g.quadraticCurveTo(w / 2 + s * 27, cy - 4, w / 2 + s * 40, cy + 1);
    g.stroke();
  }
  // Boca: seria, abierta al hablar, sonrisa al escuchar, dormida al estar ausente.
  const by = 76;
  g.beginPath();
  if (apagada) { g.moveTo(w / 2 - 9, by); g.lineTo(w / 2 + 9, by); g.stroke(); }
  else if (e.boca > 0.05) {
    const alto = 5 + e.boca * 15, ancho = 10 + e.boca * 4;
    g.fillStyle = '#1d2a12';
    g.ellipse(w / 2, by + alto / 2 - 4, ancho, alto / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff8aa0';
    g.beginPath(); g.ellipse(w / 2, by + alto - 6, ancho * 0.6, Math.max(2, alto * 0.22), 0, 0, Math.PI * 2); g.fill();
  } else {
    // Sonrisa al escuchar o alegre; para abajo enojado o triste.
    const c = (e.estado === 'escucha' ? 1 : -0.4) + 1.2 * alegre - 1.1 * (enojo + triste);
    g.moveTo(w / 2 - 12, by); g.quadraticCurveTo(w / 2, by + c * 9, w / 2 + 12, by); g.stroke();
  }
  if (apagada) {
    g.fillStyle = '#7fd04a'; g.font = 'bold 16px monospace';
    const k = e.t % 3;
    g.fillText('z', w - 30 + k * 4, 30 - k * 6);
  }
}

export default {
  familia: 'objeto',
  caracter: {
    giroMax: 0.75, ritmo: 1.2, respira: 0.008, manos: 'mano', servo: true,
    escucha: { ladeo: 0.08, parpado: 0, ceja: 0.4 },
    reposo: { parpado: 0, ceja: 0 },
  },
  cara: { en: 'cabeza', pos: [0, 0.29, 0.201], t: [0.37, 0.29], emisiva: true, pintar: pantalla },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.06, 0] },
    brazoI: { padre: 'cabeza', en: [0.27, 0.2, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.31, 0.08, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.07, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.1, 0.01, 0.3], espejo: true },
  },
  piezas: [
    // La caja es cabeza y cuerpo a la vez.
    { en: 'torso', forma: { tipo: 'capsula', de: [0.13, 0.03, 0.02], a: [-0.13, 0.03, 0.02], r: 0.026 }, color: CANO },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.5, 0.42, 0.38], radio: 0.06 }, pos: [0, 0.29, 0], color: CAJA },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.42, 0.34, 0.03], radio: 0.03 }, pos: [0, 0.29, 0.183], color: MARCO, contorno: 0.5 },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[-0.11, 0.49, 0], [-0.11, 0.56, 0], [-0.075, 0.588, 0], [0.075, 0.588, 0], [0.11, 0.56, 0], [0.11, 0.49, 0]], r: 0.024 }, color: CAJA },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.07, 0.03, 0.07], radio: 0.01 }, pos: [0.11, 0.5, 0], color: MARCO, espejo: true },
    ...rejilla(0.1, -0.192, false),
    ...rejilla(0.252, -0.04, true),
    // Anteojos de sol en 3D sobre la pantalla, con sus brillos.
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[-0.066, 0.034], [0.066, 0.034], [0.062, -0.008], [0.036, -0.036], [-0.04, -0.036], [-0.063, -0.008]], prof: 0.012, bisel: 0.004 }, pos: [0.078, 0.33, 0.214], color: '#111114', espejo: true, contorno: 0.5 },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.014, 0.352, 0.218], [0, 0.357, 0.22], [-0.014, 0.352, 0.218]], r: 0.008 }, color: '#111114', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.142, 0.356, 0.212], [0.17, 0.356, 0.204], [0.19, 0.356, 0.196]], r: 0.007 }, color: '#111114', espejo: true, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.011, 0.05, 0.004], radio: 0 }, pos: [0.05, 0.335, 0.225], rot: [0, 0, -35], color: '#f4f4f4', espejo: true, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.007, 0.03, 0.004], radio: 0 }, pos: [0.068, 0.33, 0.225], rot: [0, 0, -35], color: '#f4f4f4', espejo: true, contorno: 0 },
    // Encastres de los brazos a los costados.
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [0.045, 0.045], h: 0.03 }, pos: [0.258, 0.2, 0], rot: [0, 0, 90], color: '#d9cfba', espejo: true },

    // Brazos de caño y guantes de dibujo animado, apoyados en las rodillas.
    ...cano('brazoI', [0.27, 0.2, 0], [0.31, 0.08, 0.1]),
    ...cano('antebrazoI', [0.31, 0.08, 0.1], [0.17, 0.07, 0.26]),
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.042, 0.04, 0.03] }, pos: [0.165, 0.07, 0.265], rot: [0, 30, 0], color: GUANTE, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.062, 0.04, 0.066] }, pos: [0.14, 0.07, 0.31], color: GUANTE, espejo: true },
    ...[0.03, 0, -0.03].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.14 + dx, 0.065, 0.335], a: [0.14 + dx * 1.2, 0.03, 0.365], r: 0.02 }, color: GUANTE, espejo: true })),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.095, 0.075, 0.3], a: [0.08, 0.055, 0.33], r: 0.018 }, color: GUANTE, espejo: true },

    // Piernas de caño y zapatillas con puntera y cordones. Los muslos no se mueven: van en la raíz.
    ...cano('raiz', [0.1, 0.03, 0.02], [0.1, 0.01, 0.3]),
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.038, 0.038, 0.038] }, pos: [0.1, 0.01, 0.3], color: CANO, espejo: true },
    ...cano('piernaI', [0.1, 0.01, 0.3], [0.1, -0.39, 0.31], 4),
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.046, 0.03, 0.046] }, pos: [0.1, -0.39, 0.31], color: SUELA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.062, 0.048, 0.1] }, pos: [0.1, -0.425, 0.35], color: ZAPA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.135, 0.03, 0.235], radio: 0.012 }, pos: [0.1, -0.468, 0.355], color: SUELA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.06, 0.036, 0.05] }, pos: [0.1, -0.44, 0.43], color: SUELA, espejo: true, contorno: 0.5 },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.06, 0.008, 0.012], radio: 0 }, pos: [0.1, -0.385, 0.372], rot: [-30, 0, 0], color: '#ffffff', espejo: true, contorno: 0 },
    { en: 'piernaI', forma: { tipo: 'caja', t: [0.06, 0.008, 0.012], radio: 0 }, pos: [0.1, -0.397, 0.392], rot: [-30, 0, 0], color: '#ffffff', espejo: true, contorno: 0 },
  ],
} satisfies Descripcion;
