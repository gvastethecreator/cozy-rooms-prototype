// Murciélago Albóndiga: bola azul índigo con panza clara, orejas enormes, alitas enanas a los costados y dos
// colmillitos que se ven al hablar. Hoja: assets/personajes/murcielago-albondiga/fuente.webp. La bola es cabeza
// y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { pintarCara, type EstiloCara, type Expresion } from './cara';
import { envolvente } from './animacion';

const AZUL = '#2e2d9c', CLARO = '#6266d8', PANZA = '#7590ea', ALA = '#585bcc', TINTA = '#141418';
const CENTRO: V3 = [0, 0.27, 0], R: V3 = [0.31, 0.27, 0.28]; // más ancha que alta, como la hoja

const OJOS: EstiloCara = { piel: AZUL, trazo: 0.03, ojos: { x: 0.2, y: 0.36, r: [0.18, 0.2], pupila: 0.36 } };

/** Ojos grandes con el pintor común; la boca es propia: sonrisita, y al hablar dos colmillos y la lengua. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(OJOS, g, w, h, e);
  const cx = w / 2, by = h * 0.72, m = w * 0.08, dormido = e.estado === 'ausente';
  g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.lineCap = 'round';
  g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.08 + e.boca * 0.14), ancho = m * 1.5;
    g.fillStyle = '#5c1222'; g.moveTo(cx - ancho, by); g.quadraticCurveTo(cx, by - h * 0.03, cx + ancho, by);
    g.quadraticCurveTo(cx + ancho, by + alto, cx, by + alto); g.quadraticCurveTo(cx - ancho, by + alto, cx - ancho, by); g.fill();
    g.save(); g.clip();
    g.fillStyle = '#f0607a'; g.beginPath(); g.ellipse(cx, by + alto, ancho * 0.7, alto * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.restore(); g.stroke();
    // Colmillos.
    g.fillStyle = '#ffffff'; g.lineWidth = w * 0.015;
    for (const l of [-1, 1]) {
      g.beginPath(); g.moveTo(cx + l * ancho * 0.75, by - h * 0.005); g.lineTo(cx + l * ancho * 0.35, by - h * 0.012); g.lineTo(cx + l * ancho * 0.55, by + alto * 0.42); g.closePath(); g.fill(); g.stroke();
    }
    return;
  }
  const s = dormido ? 0.2 : e.estado === 'escucha' ? 0.9 : 0.6, k = dormido ? 0.6 : 1;
  g.moveTo(cx - m * k, by); g.quadraticCurveTo(cx, by + s * m, cx + m * k, by); g.stroke();
}

/** Ala chica de murciélago, con el borde de abajo festoneado y dos varillas. Medidas desde la raíz. */
const ALA_CONTORNO: [number, number][] = [[0, 0.05], [0.1, 0.08], [0.2, 0.1], [0.18, 0.02], [0.14, 0.035], [0.11, -0.04], [0.07, 0], [0.02, -0.05]];
const RAIZ_ALA: V3 = [0.27, 0.31, -0.06], OREJA: V3 = [0.17, 0.42, 0];

const dedos = (en: string, x: number, y: number, z: number): Pieza[] => [0.025, 0, -0.025].map((dx): Pieza => ({
  en, forma: { tipo: 'elipsoide', r: [0.017, 0.016, 0.02], seg: [8, 6] }, pos: [x + dx, y, z], color: AZUL, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'vuela', temple: 'vivo',
  anda: 'flota', // de pie vuela, como la mosca
  caracter: {
    giroMax: 1, ritmo: 1.6, respira: 0.025, manos: 'mano',
    escucha: { ladeo: 0.12, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0.05, ceja: 0 },
    // Se sacude como un perro: la bola tiembla de lado a lado, las orejas se agitan y da un saltito.
    gestoPropio: {
      duracion: 1.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.1, 0.7, 1);
        p.ladeo += Math.sin(u * 34) * 0.14 * e; p.giroCabeza += Math.sin(u * 34 + 1) * 0.08 * e;
        p.rebote += 0.03 * Math.sin(Math.PI * u); p.parpado = Math.max(p.parpado, 0.9 * e);
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.37, 0.24], t: [0.36, 0.24], sobre: { centro: CENTRO, r: R }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.06, 0] },
    brazoI: { padre: 'cabeza', en: [0.23, 0.2, 0.13], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.22, 0.12, 0.2], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.165, 0.085, 0.27], espejo: true },
    piernaI: { padre: null, en: [0.15, 0.04, 0.24], espejo: true },
  },
  cadenas: [
    { nombre: 'oreja', en: 'cabeza', espejo: true, puntos: [[0.165, 0.45, 0], [0.205, 0.58, 0], [0.235, 0.7, 0]], mueve: { tipo: 'cuelga', amplitud: 0.15, ritmo: 2.2 } },
    { nombre: 'ala', en: 'cabeza', espejo: true, puntos: [RAIZ_ALA, [0.37, 0.36, -0.1], [0.46, 0.39, -0.14]], mueve: { tipo: 'aletea', amplitud: 0.22, ritmo: 3.2 } },
  ],
  piezas: [
    // La bola y la panza clara.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R, seg: [24, 16] }, pos: CENTRO, color: AZUL },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.21, 0.15, 0.1] }, pos: [0, 0.14, 0.18], color: PANZA, contorno: 0 },

    // Orejas grandes, con el adentro más claro.
    { en: 'orejaI.0', forma: { tipo: 'extrusion', contorno: [[-0.125, -0.01], [0.13, 0.01], [0.115, 0.16], [0.08, 0.31], [0.0, 0.18]], prof: 0.06, bisel: 0.015 }, pos: OREJA, rot: [0, 32, -6], color: AZUL, espejo: true },
    { en: 'orejaI.0', forma: { tipo: 'extrusion', contorno: [[-0.055, 0.05], [0.08, 0.06], [0.065, 0.24], [0.015, 0.15]], prof: 0.01 }, pos: [OREJA[0] + 0.035, OREJA[1], 0.03], rot: [0, 32, -6], color: CLARO, espejo: true, contorno: 0 },

    // Alitas que aletean despacio a los costados.
    { en: 'alaI.0', forma: { tipo: 'extrusion', contorno: ALA_CONTORNO, prof: 0.012, bisel: 0.004 }, pos: RAIZ_ALA, rot: [0, -25, 0], color: ALA, espejo: true, contorno: 0.6 },
    ...[[0.2, 0.1], [0.11, -0.04]].map(([x, y]): Pieza => ({ en: 'alaI.0', forma: { tipo: 'capsula', de: [0, 0.04, 0.008], a: [x * 0.95, y * 0.95, 0.008], r: 0.006 }, pos: RAIZ_ALA, rot: [0, -25, 0], color: '#4848bd', espejo: true, contorno: 0 })),

    // Bracitos con patitas de tres dedos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.23, 0.2, 0.13], a: [0.22, 0.12, 0.2], r: 0.036 }, color: AZUL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.22, 0.12, 0.2], a: [0.165, 0.085, 0.27], r: 0.033 }, color: AZUL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.045, 0.034, 0.045] }, pos: [0.16, 0.08, 0.28], color: AZUL, espejo: true },
    ...dedos('manoI', 0.16, 0.07, 0.315),

    // Patas cortas: muslo en la raíz, canilla y pie con dedos colgados de la rodilla.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.05, 0.06], a: [0.15, 0.04, 0.24], r: 0.06 }, color: AZUL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.15, 0.04, 0.24], a: [0.16, -0.11, 0.25], r: 0.05 }, color: AZUL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.06, 0.035, 0.07] }, pos: [0.16, -0.135, 0.28], color: AZUL, espejo: true },
    ...dedos('piernaI', 0.16, -0.145, 0.34),
  ],
} satisfies Descripcion;
