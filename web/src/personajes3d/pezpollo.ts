// Pezpollo: un pollo crudo en cuclillas con cara de pez asomando de la capucha de piel, mirando fijo.
// Hoja: assets/personajes/pezpollo/fuente.webp. Cadera en el origen; el armador lo lleva a la altura común.
import type { Descripcion, Pieza } from './armador';
import { pintarCara, type EstiloCara, type Expresion } from './cara';
import { envolvente } from './animacion';

const PIEL = '#f2a08c', PIEL_OSC = '#df8774', PEZ = '#5d5a42', LABIO = '#bcae8c', PATA = '#f1bf4c', ESCAMA = '#c9c6bb';

const estilo: EstiloCara = {
  piel: PEZ, trazo: 0.05,
  ojos: { x: 0.32, y: 0.34, r: [0.12, 0.12], blanco: '#e9d68e', pupila: 0.42 },
  boca: { y: 0.72, ancho: 0.4, sonrisa: -0.55, interior: '#5a2026', lengua: '#e48a8a' },
};

/** La cara de pez: óvalo oliva con pintas, ojos a los costados y una jeta caída. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  g.fillStyle = PEZ;
  g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3a3828';
  for (const [x, y] of [[0.3, 0.12], [0.45, 0.08], [0.6, 0.13], [0.7, 0.22], [0.25, 0.22], [0.4, 0.2], [0.55, 0.24], [0.5, 0.38], [0.16, 0.45], [0.84, 0.45], [0.2, 0.6], [0.8, 0.6]])
    { g.beginPath(); g.arc(x * w, y * h, w * 0.018, 0, Math.PI * 2); g.fill(); }
  // Labios gruesos detrás del trazo de la boca.
  if (e.boca <= 0.05 || e.estado === 'ausente') {
    g.strokeStyle = LABIO; g.lineWidth = w * 0.13; g.lineCap = 'round';
    const s = e.estado === 'escucha' ? -0.05 : -0.55, m = w * 0.21;
    g.beginPath(); g.moveTo(w / 2 - m, h * 0.72); g.quadraticCurveTo(w / 2, h * 0.72 + s * m * 0.8, w / 2 + m, h * 0.72); g.stroke();
  }
  pintarCara(estilo, g, w, h, e);
}

const dedos = (x: number, y: number, z: number): Pieza[] => [0.03, 0, -0.03].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.2, y - 0.05, z + 0.05], r: 0.02 }, color: PIEL, espejo: true, contorno: 0.6,
}));
const garras = (x: number, y: number, z: number): Pieza[] => [-35, 0, 35].map((a): Pieza => {
  const r = (a * Math.PI) / 180;
  return { en: 'piernaI', forma: { tipo: 'capsula', de: [x, y, z], a: [x + Math.sin(r) * 0.08, y - 0.01, z + Math.cos(r) * 0.08], r: 0.022 }, color: PATA, espejo: true, contorno: 0.7 };
});

export default {
  talla: 1.05,
  caracter: {
    giroMax: 0.55, ritmo: 1.0, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.04, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // Abre y cierra la boca como pez fuera del agua, sin dejar de mirar.
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const e = envolvente(u, 0, 0.1, 0.85, 1);
        p.boca = Math.max(p.boca, e * (0.5 + 0.5 * Math.sin(u * Math.PI * 8 - Math.PI / 2)) * 0.5);
        p.cabeceo += 0.04 * e;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.53, 0.24], t: [0.26, 0.3], sobre: { centro: [0, 0.53, 0.1], r: [0.13, 0.15, 0.15] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.4, 0.02] },
    brazoI: { padre: 'torso', en: [0.2, 0.33, 0.02], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.28, 0.17, 0.08], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.22, 0.1, 0.24], espejo: true },
    piernaI: { padre: null, en: [0.22, 0.06, 0.24], espejo: true },
  },
  piezas: [
    // Cuerpo de pollo crudo: barriga grande y pliegues de piel.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.25, 0.25, 0.21] }, pos: [0, 0.2, 0], color: PIEL },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.19, 0.15, 0.12] }, pos: [0, 0.16, 0.1], color: PIEL, contorno: 0 },
    ...[0.12, 0.2, 0.28].map((y): Pieza => ({ en: 'torso', forma: { tipo: 'toro', R: 0.06, r: 0.009, arco: Math.PI }, pos: [0, y, 0.2 - Math.abs(y - 0.18) * 0.3], rot: [0, 0, 180], esc: [1, 0.35, 1], color: PIEL_OSC, contorno: 0 })),
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.15, 0.1, 0.13] }, pos: [0, 0.38, 0.0], color: PIEL, contorno: 0 },

    // Capucha de piel con la cabeza de pez adentro; atrás asoma la nuca con su aleta.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.165, 0.19, 0.17] }, pos: [0, 0.55, 0.0], color: PIEL },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.13, 0.15, 0.15] }, pos: [0, 0.53, 0.1], color: PEZ, contorno: 0.6 },
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.13, r: 0.03 }, pos: [0, 0.54, 0.15], esc: [0.97, 1.1, 1], rot: [-6, 0, 0], color: PIEL, contorno: 0.7 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.09, 0.11, 0.05] }, pos: [0, 0.57, -0.145], color: PEZ, contorno: 0.6 },
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[0, -0.06], [0.022, 0], [0, 0.06], [-0.022, 0]], prof: 0.01 }, pos: [0, 0.57, -0.19], rot: [0, 0, 18], color: ESCAMA, contorno: 0.6 },

    // Brazos gruesos con las manos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.33, 0.02], a: [0.28, 0.17, 0.08], r: 0.065 }, color: PIEL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.28, 0.17, 0.08], a: [0.22, 0.11, 0.23], r: 0.055 }, color: PIEL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.066, 0.04, 0.062] }, pos: [0.21, 0.1, 0.26], color: PIEL, espejo: true },
    ...dedos(0.205, 0.09, 0.27),

    // En cuclillas: muslos gordos abiertos (en la raíz) y patas de pollo amarillas con anillos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.07, 0.04], a: [0.21, 0.07, 0.22], r: 0.1 }, color: PIEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.22, 0.02, 0.25], a: [0.22, -0.22, 0.26], r: 0.036 }, color: PATA, espejo: true },
    ...[-0.04, -0.09, -0.14].map((y): Pieza => ({ en: 'piernaI', forma: { tipo: 'cilindro', r: [0.04, 0.04], h: 0.008 }, pos: [0.22, y, 0.255], color: '#d9a43a', espejo: true, contorno: 0 })),
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.04, 0.03, 0.04] }, pos: [0.22, -0.23, 0.27], color: PATA, espejo: true },
    ...garras(0.22, -0.235, 0.27),
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.22, -0.235, 0.26], a: [0.22, -0.24, 0.21], r: 0.018 }, color: PATA, espejo: true, contorno: 0.6 },
  ],
} satisfies Descripcion;
