// Goblin: duendecito verde y flaco, cabeza en punta, una oreja enorme parada y la otra caída, ojos de no haber
// dormido y un colmillo afuera. Hoja: assets/personajes/goblin/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const VERDE = '#7a9a3b', OSCURO = '#5f7c26', TINTA = '#141418';
const C: V3 = [0, 0.43, 0.01];

const ESTILO: EstiloCara = {
  piel: VERDE, trazo: 0.03,
  ojos: { x: 0.215, y: 0.4, r: [0.19, 0.14], pupila: 0.45 },
};

/** Ojos de párpado pesado, sonrisita torcida con un colmillo; al hablar, boca abierta con lengua. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  // Las pupilas miran un poco hacia arriba, con desgano.
  pintarCara(ESTILO, g, w, h, { ...e, mirada: e.mirada * 0.6 });
  const cx = w / 2, y = h * 0.74, m = w * 0.15, dormido = e.estado === 'ausente';
  g.strokeStyle = TINTA; g.lineCap = g.lineJoin = 'round';
  // Ojeras.
  g.lineWidth = w * 0.016;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(cx + l * w * 0.215, h * 0.47, w * 0.17, Math.PI * 0.25, Math.PI * 0.75); g.stroke(); }
  g.lineWidth = w * 0.04;
  let colmillo = y;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + 0.16 * e.boca);
    g.beginPath(); g.ellipse(cx, y + alto * 0.4, m * 1.1, alto, 0, 0, Math.PI * 2);
    g.fillStyle = '#5c1a24'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#f08a9a'; g.beginPath(); g.ellipse(cx, y + alto * 1.2, m * 0.8, alto * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
    colmillo = y + alto * 0.4 - alto;
  } else {
    const k = dormido ? 0.6 : 1;
    g.beginPath(); g.moveTo(cx - m * k, y - h * 0.03); g.quadraticCurveTo(cx, y + h * 0.05, cx + m * 1.1 * k, y - h * 0.05); g.stroke();
  }
  // Colmillo de su izquierda (a la derecha en el lienzo).
  if (!dormido) {
    const fx = cx + m * 0.6;
    g.fillStyle = '#fbfbf3'; g.lineWidth = w * 0.015;
    g.beginPath(); g.moveTo(fx - w * 0.04, colmillo); g.lineTo(fx, colmillo + h * 0.13); g.lineTo(fx + w * 0.04, colmillo); g.closePath(); g.fill(); g.stroke();
  }
}

/** Oreja de hoja: base en el origen, punta hacia +x. */
const OREJA: [number, number][] = [[0, -0.045], [0.1, -0.065], [0.22, -0.055], [0.34, -0.025], [0.42, 0.0], [0.33, 0.035], [0.2, 0.06], [0.08, 0.065], [0, 0.05]];
const dedos = (x: number, y: number, z: number): Pieza[] => [-0.02, 0, 0.02].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx * 0.5, y, z], a: [x + dx * 1.2, y - 0.035, z + 0.04], r: 0.015 }, color: VERDE, espejo: true, contorno: 0.5,
}));

export default {
  temple: 'lento',
  talla: 1.25,
  caracter: {
    giroMax: 1.1, ritmo: 1.2, respira: 0.018, manos: 'mano',
    escucha: { ladeo: 0.16, parpado: 0.55, ceja: 0 },
    reposo: { parpado: 0.4, ceja: 0 },
    // Bosteza largo, echando la cabeza atrás, y se le cierran los ojos.
    gestoPropio: {
      duracion: 2.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.3, 0.7, 1);
        p.boca = Math.max(p.boca, e); p.cabeceo -= 0.18 * e; p.parpado = Math.max(p.parpado, 0.95 * e);
        p.brazo[0].alza += 0.3 * e; p.brazo[1].alza += 0.3 * e; p.inclina -= 0.05 * e;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.28, 0] },
    brazoI: { padre: 'torso', en: [0.085, 0.23, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.17, 0.11, 0.05], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.07, 0.2], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.06, 0.21], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.41, 0.2], t: [0.32, 0.22], sobre: { centro: C, r: [0.205, 0.16, 0.205] }, pintar: cara },
  cadenas: [
    // La oreja grande de su izquierda tiembla un poco cuando mueve la cabeza; la chica queda caída.
    { nombre: 'oreja', en: 'cabeza', puntos: [[0.14, 0.5, -0.01], [0.23, 0.68, -0.03], [0.3, 0.86, -0.05]], mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 2.4 } },
  ],
  piezas: [
    // Cabeza de cebolla con la punta arriba y una naricita en punta que se ve de perfil.
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0, 0.27], [0.12, 0.28], [0.19, 0.34], [0.2, 0.42], [0.18, 0.5], [0.12, 0.57], [0.06, 0.62], [0.018, 0.67], [0, 0.68]], seg: 20 }, pos: [0, 0, 0.01], color: VERDE },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0, 0.4, 0.18], a: [0, 0.385, 0.24], r: 0.03, r2: 0.006 }, color: VERDE, contorno: 0.6 },
    { en: 'oreja.0', forma: { tipo: 'extrusion', contorno: OREJA, prof: 0.018, bisel: 0.006 }, pos: [0.14, 0.5, -0.01], rot: [0, 45, 64], esc: [1, 1.75, 1], color: VERDE },
    { en: 'oreja.0', forma: { tipo: 'extrusion', contorno: OREJA.map(([x, y]) => [x * 0.78 + 0.02, y * 0.55 + 0.004] as [number, number]), prof: 0.006 }, pos: [0.15, 0.5, 0.0], rot: [0, 45, 64], esc: [1, 1.75, 1], color: OSCURO, contorno: 0 },
    // Segunda hoja de la oreja grande, doblada 50° sobre su eje largo: ahuecada, de canto no se ve como un palito.
    { en: 'oreja.0', forma: { tipo: 'extrusion', contorno: OREJA.map(([x, y]) => [x * 0.95, y * 0.85] as [number, number]), prof: 0.014, bisel: 0.005 }, pos: [0.14, 0.5, -0.01], rot: [95.5, 70.3, -23.2], esc: [1, 1.75, 1], color: VERDE, contorno: 0.7 },
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: OREJA, prof: 0.016, bisel: 0.006 }, pos: [-0.17, 0.47, -0.01], rot: [0, -40, 214], esc: [0.62, 1.2, 1], color: VERDE },

    // Cuerpito de pera con panza redonda.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.12, 0.135, 0.1] }, pos: [0, 0.115, 0], color: VERDE },
    { en: 'torso', forma: { tipo: 'capsula', de: [0, 0.2, 0], a: [0, 0.3, 0], r: 0.045 }, color: VERDE, contorno: 0 },

    // Bracitos y piernas gorditas, manos en las rodillas y pies redondos.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.085, 0.23, 0], a: [0.17, 0.11, 0.05], r: 0.03 }, color: VERDE, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.17, 0.11, 0.05], a: [0.13, 0.07, 0.2], r: 0.029 }, color: VERDE, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.042, 0.028, 0.04] }, pos: [0.13, 0.07, 0.21], color: VERDE, espejo: true },
    ...dedos(0.13, 0.065, 0.225),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.07, 0.05, 0.03], a: [0.12, 0.06, 0.21], r: 0.052 }, color: VERDE, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.06, 0.21], a: [0.125, -0.2, 0.22], r: 0.042, r2: 0.036 }, color: VERDE, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.056, 0.034, 0.075] }, pos: [0.13, -0.215, 0.25], color: VERDE, espejo: true },
  ],
} satisfies Descripcion;
