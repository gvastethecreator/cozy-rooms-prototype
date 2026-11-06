// Gato Sorpresa: gato gris regordete sentado como persona, con ojos enormes de sorprendido y boquita «:3».
// Hoja: assets/personajes/gato-sorpresa/fuente.webp. Cadera en el origen; el armador lo lleva a la altura común.
import type { Descripcion, Pieza } from './armador';
import { pintarCara, type EstiloCara, type Expresion } from './cara';
import { envolvente } from './animacion';

const GRIS = '#9e9ea4', ROSA = '#f19ab4', HOCICO = '#efe9e4', TINTA = '#141418';

const estilo: EstiloCara = {
  piel: GRIS, trazo: 0.03,
  ojos: { x: 0.205, y: 0.4, r: [0.145, 0.15], blanco: '#e7a63c', pupila: 0.58 },
};

/** Hocico blanco, ojos ámbar, nariz rosa y la boca: «:3» quieto, una «o» al hablar. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const cx = w / 2, ny = h * 0.64;
  g.fillStyle = HOCICO;
  g.beginPath(); g.ellipse(cx, h * 0.76, w * 0.17, h * 0.17, 0, 0, Math.PI * 2); g.fill();
  pintarCara(estilo, g, w, h, e);
  g.fillStyle = ROSA; g.strokeStyle = TINTA; g.lineWidth = w * 0.02; g.lineJoin = g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - w * 0.035, ny - h * 0.03); g.lineTo(cx + w * 0.035, ny - h * 0.03); g.lineTo(cx, ny + h * 0.02); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = w * 0.025;
  if (e.boca > 0.05 && e.estado !== 'ausente') {
    const r = w * (0.04 + e.boca * 0.05);
    g.fillStyle = '#8c2a3e'; g.beginPath(); g.ellipse(cx, ny + h * 0.05 + r, r * 0.85, r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = ROSA; g.beginPath(); g.ellipse(cx, ny + h * 0.05 + r * 1.5, r * 0.55, r * 0.4, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.beginPath(); g.moveTo(cx, ny + h * 0.02); g.lineTo(cx, ny + h * 0.07);
    const k = e.estado === 'ausente' ? 0.6 : 1;
    for (const l of [-1, 1]) { g.moveTo(cx, ny + h * 0.07); g.quadraticCurveTo(cx + l * w * 0.04 * k, ny + h * 0.13, cx + l * w * 0.08 * k, ny + h * 0.05); }
    g.stroke();
  }
}

const dedos = (x: number, y: number, z: number): Pieza[] => [0.024, 0, -0.024].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.02, z + 0.04], r: 0.017 }, color: GRIS, espejo: true, contorno: 0.5,
}));

export default {
  temple: 'vivo',
  caracter: {
    giroMax: 1.1, ritmo: 1.5, respira: 0.022, manos: 'mano',
    escucha: { ladeo: 0.1, parpado: 0.42, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // Se asusta de algo: da un respingo, agranda la boca y mira de costado.
    gestoPropio: {
      duracion: 1.3,
      mover(u, p) {
        const e = envolvente(u, 0, 0.08, 0.6, 1);
        p.rebote += 0.04 * e; p.boca = Math.max(p.boca, 0.6 * e); p.inclina -= 0.06 * e; p.mirada += 0.8 * e;
        p.brazo[0].alza += 0.35 * e; p.brazo[1].alza += 0.35 * e;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.535, 0.2], t: [0.38, 0.29], sobre: { centro: [0, 0.55, 0.02], r: [0.235, 0.2, 0.2] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.38, 0.02] },
    brazoI: { padre: 'torso', en: [0.21, 0.3, 0.06], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.245, 0.17, 0.14], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.15, 0.12, 0.24], espejo: true },
    piernaI: { padre: null, en: [0.1, 0.05, 0.22], espejo: true },
  },
  cadenas: [
    // Colita que se enrula atrás.
    { nombre: 'cola', en: 'torso', puntos: [[0, 0.08, -0.15], [0.02, 0.05, -0.25], [0.05, 0.11, -0.3], [0.03, 0.17, -0.27]], r: [0.04, 0.032], color: GRIS, mueve: { tipo: 'ondula', amplitud: 0.25, ritmo: 1.6 } },
  ],
  piezas: [
    // Cuerpo de pera, con la panza para adelante.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.26, 0.225, 0.215] }, pos: [0, 0.18, 0], color: GRIS },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.2, 0.16, 0.12] }, pos: [0, 0.14, 0.11], color: GRIS, contorno: 0 },

    // Cabeza grande y redonda con orejas puntiagudas, rosadas por dentro.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.235, 0.2, 0.2] }, pos: [0, 0.55, 0.02], color: GRIS },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.12, 0.66, 0.0], a: [0.19, 0.8, -0.01], r: 0.088, r2: 0.01 }, color: GRIS, espejo: true },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.13, 0.675, 0.045], a: [0.18, 0.775, 0.025], r: 0.05, r2: 0.005 }, color: ROSA, espejo: true, contorno: 0 },

    // Bracitos sobre la panza y las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.21, 0.3, 0.06], a: [0.245, 0.17, 0.14], r: 0.048 }, color: GRIS, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.245, 0.17, 0.14], a: [0.15, 0.12, 0.24], r: 0.045 }, color: GRIS, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.055, 0.038, 0.052] }, pos: [0.145, 0.115, 0.26], color: GRIS, espejo: true },
    ...dedos(0.14, 0.11, 0.27),

    // Patas cortas con pies redondos. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.06, 0.03], a: [0.11, 0.05, 0.22], r: 0.085 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.1, 0.05, 0.22], a: [0.1, -0.15, 0.24], r: 0.066 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.045, 0.088] }, pos: [0.1, -0.18, 0.27], color: GRIS, espejo: true },
    ...[-0.022, 0.022].map((dx): Pieza => ({ en: 'piernaI', forma: { tipo: 'capsula', de: [0.1 + dx, -0.17, 0.335], a: [0.1 + dx, -0.19, 0.355], r: 0.004 }, color: TINTA, espejo: true, contorno: 0 })),
  ],
} satisfies Descripcion;
