// Shader Boss: humanoide verde lima brillante, cabeza de bola, cejas blancas en rulo y sonrisa de jefe que ya ganó.
// Hoja: assets/personajes/shader-boss/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const LIMA = '#7fe21c', BRILLO = '#e9ffb8', TINTA = '#141418';

const ESTILO: EstiloCara = {
  piel: LIMA, trazo: 0.04,
  ojos: { x: 0.2, y: 0.45, r: [0.125, 0.105], iris: '#c8326e', pupila: 0.5 },
  boca: { y: 0.8, ancho: 0.56, sonrisa: 0.75, interior: '#7a1830', lengua: '#ff86a6' },
};

/** Cara común más las cejas blancas en rulo de la hoja, que bajan hacia la nariz como de villano. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  const y = h * (0.2 - e.ceja * 0.05);
  for (const l of [-1, 1]) {
    const x = (k: number) => w / 2 + l * k * w;
    g.beginPath();
    g.moveTo(x(0.07), y + h * 0.13);
    g.quadraticCurveTo(x(0.2), y - h * 0.02, x(0.33), y + h * 0.02);
    g.arc(x(0.29), y + h * 0.07, h * 0.055, -0.6 * l, Math.PI * 1.4 * l, l < 0);
    for (const [c, a] of [[TINTA, 0.085], ['#ffffff', 0.045]] as const) { g.strokeStyle = c; g.lineWidth = w * a; g.stroke(); }
  }
}

/** Brillo de plástico: una mancha clara pegada a la superficie. */
const brillo = (en: string, pos: V3, r: V3, rot: V3, espejo = false): Pieza => ({ en, forma: { tipo: 'elipsoide', r, seg: [10, 6] }, pos, rot, color: BRILLO, espejo, contorno: 0 });

export default {
  caracter: {
    giroMax: 1.0, ritmo: 1.4, respira: 0.014, manos: 'mano',
    escucha: { ladeo: 0.1, parpado: 0.5, ceja: -0.2 },
    reposo: { parpado: 0.3, ceja: -0.3 },
    // Se echa atrás, junta las manos y se ríe por lo bajo: el plan ya salió bien.
    gestoPropio: {
      duracion: 2.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.8, 1), risa = Math.abs(Math.sin(u * Math.PI * 9)) * e;
        p.inclina -= 0.1 * e; p.cabeceo -= 0.14 * e + 0.03 * risa;
        p.boca = Math.max(p.boca, 0.35 * risa); p.parpado = Math.max(p.parpado, 0.55 * e); p.ceja -= 0.3 * e;
        for (const i of [0, 1] as const) {
          p.brazo[i].alza -= 0.25 * e; p.brazo[i].adelante += 0.55 * e; p.brazo[i].codo += 0.5 * e;
          p.brazo[i].muneca += 0.25 * Math.sin(u * Math.PI * 12 + i * Math.PI) * e;
        }
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.3, 0] },
    brazoI: { padre: 'torso', en: [0.14, 0.24, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.19, 0.12, 0.05], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.14, 0.11, 0.19], espejo: true },
    piernaI: { padre: null, en: [0.095, 0.05, 0.24], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.55, 0.16], t: [0.4, 0.34], sobre: { centro: [0, 0.52, 0], r: [0.22, 0.22, 0.22] }, pintar: cara },
  piezas: [
    // Cabeza de bola con nariz recta y brillo arriba a la derecha.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.22, 0.22, 0.22], seg: [22, 14] }, pos: [0, 0.52, 0], color: LIMA },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.042, 0.075, 0.05], radio: 0.014 }, pos: [0, 0.5, 0.215], rot: [-8, 0, 0], color: LIMA, contorno: 0.5 },
    brillo('cabeza', [-0.09, 0.66, 0.12], [0.06, 0.028, 0.02], [-40, -30, 25]),
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0, 0.27, 0], a: [0, 0.33, 0], r: 0.05 }, color: LIMA, contorno: 0 },

    // Torso de muñeco, hombros anchos.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.15, 0.155, 0.11] }, pos: [0, 0.15, 0], color: LIMA },
    brillo('torso', [-0.06, 0.22, 0.07], [0.025, 0.045, 0.012], [-20, -30, 10]),

    // Brazos con manos de guante apoyadas en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.14, 0.24, 0], a: [0.19, 0.12, 0.05], r: 0.05 }, color: LIMA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.19, 0.12, 0.05], a: [0.14, 0.11, 0.19], r: 0.047 }, color: LIMA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.065, 0.042, 0.066] }, pos: [0.13, 0.115, 0.23], color: LIMA, espejo: true },
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.09, 0.115, 0.21], a: [0.075, 0.1, 0.245], r: 0.017 }, color: LIMA, espejo: true, contorno: 0.6 },

    // Muslos fijos y piernas con pie redondo.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.075, 0.045, 0.02], a: [0.095, 0.05, 0.24], r: 0.07 }, color: LIMA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.095, 0.05, 0.24], a: [0.1, -0.17, 0.25], r: 0.06 }, color: LIMA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.048, 0.1] }, pos: [0.1, -0.215, 0.29], color: LIMA, espejo: true },
    brillo('piernaI', [0.075, -0.05, 0.29], [0.012, 0.05, 0.01], [0, 0, 0], true),
  ],
} satisfies Descripcion;
