// Rana Turquesa: rana flaca de brazos y patas de fideo, ojos saltones arriba de la cabeza y sonrisa gigante.
// Hoja: assets/personajes/rana-turquesa/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const TURQ = '#2ec2b8', OSCURO = '#17867f', PANZA = '#ffe543', TINTA = '#141418';

const ESTILO: EstiloCara = {
  piel: TURQ, trazo: 0.028,
  ojos: { x: 0.235, y: 0.33, r: [0.12, 0.13], blanco: '#ffe23a', pupila: 0.42 },
};

/** Ojos amarillos bajo las cúpulas y la sonrisa de oreja a oreja; al hablar, dientes arriba y lengua rosa. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  const cx = w / 2, y = h * 0.66, m = w * 0.4;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.03;
  if (e.boca > 0.05 && e.estado !== 'ausente') {
    const alto = h * (0.12 + 0.24 * e.boca);
    g.beginPath(); g.moveTo(cx - m, y - h * 0.04); g.quadraticCurveTo(cx, y - h * 0.02, cx + m, y - h * 0.04);
    g.quadraticCurveTo(cx + m * 0.5, y + alto * 1.6, cx, y + alto * 1.3); g.quadraticCurveTo(cx - m * 0.5, y + alto * 1.6, cx - m, y - h * 0.04);
    g.fillStyle = '#7a1a2a'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ff7f96'; g.beginPath(); g.ellipse(cx, y + alto * 1.35, m * 0.5, alto * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - m, y - h * 0.06, m * 2, h * 0.09);
    g.restore(); g.stroke();
  } else {
    const s = e.estado === 'ausente' ? 0.5 : 1;
    g.beginPath(); g.moveTo(cx - m * 1.05, y - h * 0.1 * s); g.quadraticCurveTo(cx, y + h * 0.2 * s, cx + m * 1.05, y - h * 0.1 * s); g.stroke();
  }
}

/** Pata palmeada grande, de la rodilla para abajo. */
const pata: [number, number][] = [[-0.03, -0.02], [-0.085, 0.1], [-0.05, 0.09], [-0.026, 0.13], [0, 0.105], [0.026, 0.13], [0.05, 0.09], [0.085, 0.1], [0.03, -0.02]];
const dedos = (x: number, y: number, z: number): Pieza[] => [-0.03, 0, 0.03].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx * 0.5, y, z], a: [x + dx * 1.2, y - 0.04, z + 0.045], r: 0.013 }, color: TURQ, espejo: true, contorno: 0.6,
}));

export default {
  caracter: {
    giroMax: 1.2, ritmo: 1.6, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.12, parpado: 0.5, ceja: 0.2 },
    reposo: { parpado: 0.12, ceja: 0 },
    // Ve una mosca, la sigue con la mirada y la atrapa de un bocado.
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const mira = envolvente(u, 0, 0.15, 0.5, 0.6), bocado = envolvente(u, 0.5, 0.55, 0.6, 0.7), mastica = envolvente(u, 0.65, 0.7, 0.9, 1);
        p.cabeceo -= 0.18 * mira; p.giroCabeza += 0.3 * Math.sin(u * 9) * mira; p.mirada += Math.sin(u * 9) * mira;
        p.inclina += 0.12 * bocado; p.boca = Math.max(p.boca, bocado, 0.2 * Math.abs(Math.sin(u * 40)) * mastica);
        p.parpado = Math.max(p.parpado, 0.6 * mastica);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.36, 0] },
    brazoI: { padre: 'torso', en: [0.085, 0.31, 0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.2, 0.17, 0.02], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.18, 0.12, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.17, 0.07, 0.27], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.5, 0.16], t: [0.38, 0.24], sobre: { centro: [0, 0.47, 0.02], r: [0.19, 0.12, 0.16] }, pintar: cara },
  piezas: [
    // Cabeza ancha con las dos cúpulas de los ojos arriba y la franja oscura por detrás.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.19, 0.12, 0.16] }, pos: [0, 0.47, 0.02], color: TURQ },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.066, 0.064, 0.064] }, pos: [0.09, 0.555, 0.028], color: TURQ, espejo: true },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.04, 0.08, 0.02], seg: [10, 8] }, pos: [0, 0.49, -0.125], rot: [20, 0, 0], color: OSCURO, contorno: 0 },

    // Cuerpo flaco con la panza amarilla; en la espalda, franja y manchas.
    { en: 'torso', forma: { tipo: 'capsula', de: [0, 0.08, 0], a: [0, 0.3, 0], r: 0.095 }, color: TURQ },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.11, 0.07, 0.085] }, pos: [0, 0.05, 0], color: TURQ, contorno: 0 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.075, 0.06, 0.03] }, pos: [0, 0.2, 0.078], color: PANZA, contorno: 0.5 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.035, 0.14, 0.02], seg: [10, 8] }, pos: [0, 0.2, -0.085], color: OSCURO, contorno: 0 },
    ...[0.27, 0.21, 0.15, 0.09].map((y): Pieza => ({ en: 'torso', forma: { tipo: 'elipsoide', r: [0.013, 0.013, 0.01], seg: [8, 5] }, pos: [0, y, -0.104], color: TINTA, contorno: 0 })),
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.011, 0.011, 0.01], seg: [8, 5] }, pos: [0.06, 0.18, -0.08], color: TINTA, espejo: true, contorno: 0 },

    // Brazos de fideo con manos de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.085, 0.31, 0], a: [0.2, 0.17, 0.02], r: 0.026 }, color: TURQ, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.2, 0.17, 0.02], a: [0.18, 0.12, 0.26], r: 0.024 }, color: TURQ, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.035, 0.022, 0.035] }, pos: [0.18, 0.12, 0.27], color: TURQ, espejo: true },
    ...dedos(0.18, 0.115, 0.285),

    // Muslos largos, canillas largas y patas palmeadas enormes.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.06, 0.04, 0.02], a: [0.17, 0.07, 0.27], r: 0.034 }, color: TURQ, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.17, 0.07, 0.27], a: [0.18, -0.36, 0.28], r: 0.03 }, color: TURQ, espejo: true },
    { en: 'piernaI', forma: { tipo: 'extrusion', contorno: pata, prof: 0.02, bisel: 0.008 }, pos: [0.19, -0.385, 0.29], rot: [90, 0, -15], esc: [1.25, 1.25, 1], color: TURQ, espejo: true },
  ],
} satisfies Descripcion;
