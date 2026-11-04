// Roca Tuerta: piedra marrón agrietada con un solo ojo hundido en un hueco, agachada y desconfiada.
// Hoja: assets/personajes/roca-tuerta/fuente.webp. Cadera en el origen. La piedra entera es la cabeza.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const ROCA = '#7e5133', PATAS = '#8c5d3c', GRIETA = '#4a2c18', HUECO = '#2e1a0e';
const C: V3 = [0, 0.36, 0], R: V3 = [0.31, 0.29, 0.28];

const ESTILO: EstiloCara = {
  piel: '#7d4f30', trazo: 0.03,
  ojos: { x: 0, y: 0.36, r: [0.15, 0.14], blanco: '#f4e7c6', iris: '#7a4a22', pupila: 0.6 },
  boca: { y: 0.78, ancho: 0.3, sonrisa: 0.45, interior: '#5a1620', lengua: '#ff7d95' },
};

/** El hueco irregular del ojo con sus grietas, y encima el ojo y la boca del pintor común. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const cx = w / 2, cy = h * 0.36, p = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r * w, cy + Math.sin(a) * r * w * 0.92];
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = GRIETA; g.lineWidth = w * 0.022;
  for (const [a, b] of [[-2.6, 0.42], [-0.5, 0.4], [2.5, 0.36], [0.6, 0.33]]) {
    const [x0, y0] = p(a, 0.2), [x1, y1] = p(a + 0.25, b * 0.7), [x2, y2] = p(a - 0.1, b);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.beginPath();
  [0.26, 0.21, 0.27, 0.22, 0.25, 0.2, 0.27, 0.22, 0.24].forEach((r, i) => g.lineTo(...p((i / 9) * Math.PI * 2 - 0.3, r)));
  g.closePath(); g.fillStyle = HUECO; g.fill(); g.strokeStyle = '#140b05'; g.lineWidth = w * 0.03; g.stroke();
  pintarCara(ESTILO, g, w, h, e);
}

/** Bultos de la piedra: el contorno de cada uno marca la grieta donde se junta con los demás. */
const bulto = (dir: V3, r: number, k = 0.7): Pieza => {
  const n = Math.hypot(...dir), d = dir.map(x => x / n) as V3;
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [r, r * 0.95, r * 0.9], seg: [12, 8] }, pos: [C[0] + d[0] * R[0] * k, C[1] + d[1] * R[1] * k, C[2] + d[2] * R[2] * k], color: ROCA, contorno: 0.8 };
};

/** Grietas de la espalda y los costados: líneas sobre la piedra, dadas en grados (longitud desde el frente, latitud). */
const grieta = (puntos: [number, number][]): Pieza => ({
  en: 'cabeza', color: GRIETA, contorno: 0,
  forma: { tipo: 'tubo', r: 0.012, puntos: puntos.map(([lon, lat]): V3 => {
    const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180, k = 1.035;
    return [Math.sin(a) * Math.cos(b) * R[0] * k + C[0], Math.sin(b) * R[1] * k + C[1], Math.cos(a) * Math.cos(b) * R[2] * k + C[2]];
  }) },
});
const GRIETAS: [number, number][][] = [
  [[120, 60], [150, 35], [175, 40], [200, 20], [230, 30], [260, 50]], [[150, 35], [140, 5], [160, -20], [150, -45]],
  [[200, 20], [195, -10], [215, -30], [205, -55]], [[140, 5], [175, -5], [195, -10]], [[230, 30], [250, 0], [240, -30]],
  [[100, 20], [120, -5], [140, 5]], [[175, 40], [180, 70], [120, 60]], [[250, 0], [280, 10], [300, -15]],
  [[100, 20], [80, -10], [90, -40]], [[160, -20], [180, -35], [205, -55]], [[30, 72], [90, 60], [120, 60]], [[-40, 68], [260, 50]],
];

export default {
  familia: 'bola', temple: 'seco',
  caracter: {
    giroMax: 0.6, ritmo: 1.0, respira: 0.01, manos: 'mano',
    escucha: { ladeo: 0.06, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0.18, ceja: 0 },
    // Desconfía: entrecierra el ojo y mira de reojo a un lado y al otro, despacio.
    gestoPropio: {
      duracion: 2.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.85, 1), lado = Math.sin(u * Math.PI * 2);
        p.parpado = Math.max(p.parpado, 0.55 * e); p.mirada += lado * e;
        p.giroCabeza += 0.25 * lado * e; p.inclina += 0.08 * e; p.cabeceo += 0.06 * e;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.12, 0] },
    brazoI: { padre: 'torso', en: [0.2, 0.15, 0.1], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.22, 0.08, 0.18], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.14, 0.07, 0.25], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.03, 0.25], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.41, 0.2], t: [0.46, 0.4], sobre: { centro: C, r: R }, pintar: cara },
  piezas: [
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R, seg: [16, 11] }, pos: C, color: ROCA },
    ...([[0.6, 0.7, -0.4], [-0.5, 0.75, -0.4], [0, 0.55, -0.85], [0.8, 0.1, -0.6], [-0.8, 0.15, -0.55], [0.5, -0.3, -0.8], [-0.45, -0.35, -0.8], [0, 0.95, 0.2], [0.9, 0.3, 0.25], [-0.9, 0.35, 0.2], [0.05, 0.1, -1]] as V3[])
      .map((d, i) => bulto(d, 0.14 + (i % 3) * 0.012)),
    ...GRIETAS.map(grieta),

    // Bracitos y patas cortas del mismo marrón, con las manos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.15, 0.1], a: [0.22, 0.08, 0.18], r: 0.045 }, color: PATAS, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.22, 0.08, 0.18], a: [0.14, 0.07, 0.25], r: 0.042 }, color: PATAS, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.06, 0.04, 0.058] }, pos: [0.13, 0.075, 0.27], color: PATAS, espejo: true },
    ...[-0.025, 0.012].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.13 + dx, 0.07, 0.3], a: [0.13 + dx, 0.04, 0.315], r: 0.016 }, color: PATAS, espejo: true, contorno: 0.5 })),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.04, 0.04], a: [0.12, 0.03, 0.25], r: 0.062 }, color: PATAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.03, 0.25], a: [0.12, -0.2, 0.26], r: 0.052 }, color: PATAS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.058, 0.04, 0.08] }, pos: [0.12, -0.235, 0.29], color: PATAS, espejo: true },
  ],
} satisfies Descripcion;
