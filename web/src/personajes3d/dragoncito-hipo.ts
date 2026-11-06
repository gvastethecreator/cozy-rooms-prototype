// Dragoncito Hipo: dragón bebé turquesa con gorro de aviador y antiparras, pañuelo rojo, arnés de cuero, panza
// clara, púas amarillas, alitas chicas y cola. Tiene hipo: salta, cierra los ojos y le saltan chispitas.
// Hoja: assets/personajes/dragoncito-hipo/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { pintarCara, type EstiloCara, type Expresion } from './cara';
import { envolvente } from './animacion';

const TURQUESA = '#22b39b', AMARILLO = '#f5dc66', GORRO = '#6e4427', CUERO = '#5e3a20', HEBILLA = '#d4b25a', PANZA = '#c8edb6', ALA = '#a8e4c2', ROJO = '#e5333d';
const CABEZA: V3 = [0, 0.47, 0.02], RC: V3 = [0.21, 0.19, 0.19];
const CUERPO: V3 = [0, 0.13, 0], RB: V3 = [0.165, 0.155, 0.15];

const OJOS: EstiloCara = { piel: TURQUESA, trazo: 0.03, ojos: { x: 0.215, y: 0.5, r: [0.115, 0.165], pupila: 0.5 } };

/** Ojos con el pintor común. Con hipo (`propio`, ver el gesto), chispitas que saltan a los costados del hocico. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(OJOS, g, w, h, e);
  if (e.propio <= 0) return;
  const k = e.propio;
  for (const [x, y, s, c] of [[0.1, 0.85, 1, '#ffb020'], [0.9, 0.8, 0.8, '#ffe14a'], [0.18, 0.55, 0.6, '#ff7a1a'], [0.84, 0.45, 0.7, '#ffb020']] as const) {
    const cx = w * (x + (x < 0.5 ? -0.05 : 0.05) * k), cy = h * (y - 0.25 * k), r = w * 0.06 * s * (1 - k * 0.5);
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * 0.35 : r; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
    g.fill();
  }
}

/** Púa amarilla: un cono que sale del punto `p` en la dirección `n` (de largo `h`). */
const pua = (en: string, p: V3, n: V3, h: number, espejo = false): Pieza => {
  const l = Math.hypot(...n), d = n.map(x => x / l) as V3;
  return { en, forma: { tipo: 'capsula', de: [p[0] - d[0] * h * 0.25, p[1] - d[1] * h * 0.25, p[2] - d[2] * h * 0.25], a: [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h], r: h * 0.42, r2: 0.004 }, color: AMARILLO, espejo, contorno: 0.7 };
};
/** Punto de la línea del medio de un elipsoide, `a` grados desde arriba hacia atrás, con su normal. */
const lomo = (c: V3, r: V3, a: number): [V3, V3] => {
  const t = (a * Math.PI) / 180;
  return [[0, c[1] + r[1] * Math.cos(t), c[2] - r[2] * Math.sin(t)], [0, Math.cos(t) / r[1], -Math.sin(t) / r[2]]];
};

const COLA: V3[] = [[0, 0.05, -0.12], [0.03, 0.02, -0.25], [0.08, 0.03, -0.36], [0.13, 0.09, -0.42]];
const RAIZ_ALA: V3 = [0.1, 0.22, -0.11];
const LLAMA: V3 = [0, 0.41, 0.3];

const dedos = (en: string, x: number, y: number, z: number, r: number): Pieza[] => [0.026, 0, -0.026].map((dx): Pieza => ({
  en, forma: { tipo: 'elipsoide', r: [r, r * 0.9, r * 1.1], seg: [8, 6] }, pos: [x + dx, y, z], color: TURQUESA, espejo: true, contorno: 0.6,
}));

export default {
  temple: 'vivo',
  caracter: {
    giroMax: 1.1, ritmo: 1.7, respira: 0.025, manos: 'mano', apertura: 0.45,
    escucha: { ladeo: 0.1, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0.05, ceja: 0 },
    // Hipo: salta de golpe, cierra los ojos, abre la boca, sacude los brazos y le saltan chispitas.
    gestoPropio: {
      duracion: 1.1,
      mover(u, p) {
        const golpe = envolvente(u, 0.05, 0.14, 0.26, 0.5);
        p.rebote += 0.045 * golpe; p.cabeceo -= 0.16 * golpe; p.boca = Math.max(p.boca, 0.55 * golpe);
        p.parpado = Math.max(p.parpado, golpe);
        if (envolvente(u, 0.08, 0.12, 0.85, 1) > 0.3) p.propio = Math.max(p.propio, u);
        for (const b of p.brazo) { b.alza += 0.35 * golpe; b.codo += 0.3 * golpe; }
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.535, 0.18], t: [0.32, 0.17], sobre: { centro: CABEZA, r: RC }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.28, 0] },
    mandibula: { padre: 'cabeza', en: [0, 0.38, 0.1] },
    // Llamarada: crece con la boca (al hablar, con el hipo). Apagada, se esconde adentro del hocico.
    llama: { padre: 'cabeza', en: LLAMA, sigue: { canal: 'boca', de: [0, 0, 0] } },
    brazoI: { padre: 'torso', en: [0.14, 0.22, 0.04], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.19, 0.13, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.085, 0.205], espejo: true },
    piernaI: { padre: null, en: [0.1, 0.05, 0.2], espejo: true },
  },
  cadenas: [
    { nombre: 'cola', en: 'torso', puntos: COLA, r: [0.06, 0.014], color: TURQUESA, mueve: { tipo: 'ondula', amplitud: 0.18, ritmo: 2 } },
    { nombre: 'ala', en: 'torso', espejo: true, puntos: [RAIZ_ALA, [0.2, 0.25, -0.15], [0.3, 0.27, -0.19]], mueve: { tipo: 'aletea', amplitud: 0.25, ritmo: 3.5 } },
  ],
  piezas: [
    // Cuerpo, panza clara con sus franjas, y la cabeza grande.
    { en: 'torso', forma: { tipo: 'elipsoide', r: RB }, pos: CUERPO, color: TURQUESA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.105, 0.12, 0.06] }, pos: [0, 0.12, 0.11], color: PANZA, contorno: 0 },
    ...[0.18, 0.13, 0.08].map((y): Pieza => ({ en: 'torso', forma: { tipo: 'capsula', de: [-0.075, y, 0.152], a: [0.075, y, 0.152], r: 0.005 }, color: '#86c99a', contorno: 0 })),
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: RC, seg: [22, 14] }, pos: CABEZA, color: TURQUESA },

    // Hocico ancho y corto con sus narices; abajo, la mandíbula con la lengua. Adentro, la boca y un colmillo.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.135, 0.072, 0.105] }, pos: [0, 0.422, 0.225], color: TURQUESA },
    ...[1, -1].map((l): Pieza => ({ en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.014, 0.01, 0.008], seg: [8, 6] }, pos: [l * 0.045, 0.452, 0.316], color: '#0f5a4c', contorno: 0 })),
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.11, 0.03, 0.085] }, pos: [0, 0.38, 0.225], color: '#6a1624', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [0.055, 0.375, 0.29], a: [0.055, 0.345, 0.29], r: 0.009, r2: 0.002 }, color: '#ffffff', contorno: 0.4 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.118, 0.035, 0.09] }, pos: [0, 0.36, 0.212], color: TURQUESA },
    { en: 'llama', forma: { tipo: 'capsula', de: LLAMA, a: [0, 0.44, 0.6], r: 0.06, r2: 0.012 }, color: '#ff8a1e', contorno: 0.6 },
    ...[1, -1].map((l): Pieza => ({ en: 'llama', forma: { tipo: 'capsula', de: [l * 0.02, 0.41, 0.4], a: [l * 0.07, 0.46, 0.54], r: 0.03, r2: 0.006 }, color: '#ffe14a', contorno: 0.5 })),
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.065, 0.012, 0.05] }, pos: [0, 0.39, 0.235], color: '#f2738c', contorno: 0 },

    // Gorro de aviador con antiparras sobre la frente.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.218, 0.17, 0.2], arriba: 0.42 }, pos: [0, 0.505, -0.01], rot: [-18, 0, 0], color: GORRO },
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.03, 0.1, 0.07], radio: 0.012 }, pos: [0.205, 0.5, -0.04], color: GORRO, espejo: true, contorno: 0.6 },
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.042, r: 0.014 }, pos: [0.06, 0.655, 0.085], rot: [-60, 10, 0], color: '#7d7a76', espejo: true, contorno: 0.6 },
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [0.036, 0.036], h: 0.01 }, pos: [0.06, 0.656, 0.084], rot: [30, 10, 0], color: '#86d6f0', espejo: true, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.012, 0.012, 0.004], seg: [8, 6] }, pos: [0.07, 0.668, 0.092], rot: [30, 10, 0], color: '#ffffff', espejo: true, contorno: 0 },

    // Púas: la de arriba, las de la nuca, las de los cachetes y las del lomo.
    ...[8, 45, 80, 110].map(a => { const [p, n] = lomo(CABEZA, [RC[0], RC[1] + 0.012, RC[2] + 0.01], a); return pua('cabeza', p, n, a < 20 ? 0.085 : 0.065); }),
    pua('cabeza', [0.2, 0.52, -0.03], [1, 0.5, -0.3], 0.06, true),
    pua('cabeza', [0.205, 0.44, -0.02], [1, -0.1, -0.3], 0.055, true),
    ...[35, 70, 105].map(a => { const [p, n] = lomo(CUERPO, RB, a); return pua('torso', p, n, 0.05); }),

    // Pañuelo rojo con su punta adelante y el nudo a su izquierda.
    { en: 'torso', forma: { tipo: 'toro', R: 0.115, r: 0.032 }, pos: [0, 0.26, 0.0], rot: [90, 0, 0], color: ROJO },
    { en: 'torso', forma: { tipo: 'extrusion', contorno: [[-0.09, 0], [0.09, 0], [0.0, -0.1]], prof: 0.015, bisel: 0.006 }, pos: [0, 0.27, 0.148], rot: [-22, 0, 0], color: ROJO, contorno: 0.7 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.03, 0.022, 0.022] }, pos: [0.1, 0.27, 0.07], color: ROJO, contorno: 0.6 },
    { en: 'torso', forma: { tipo: 'capsula', de: [0.11, 0.265, 0.07], a: [0.16, 0.24, 0.05], r: 0.014, r2: 0.006 }, color: ROJO, contorno: 0.6 },

    // Arnés: tiras de cuero adelante y atrás con hebillas.
    ...[1, -1].flatMap((l): Pieza[] => [
      { en: 'torso', forma: { tipo: 'tubo', puntos: [[l * 0.085, 0.27, -0.06], [l * 0.09, 0.27, 0.07], [l * 0.085, 0.2, 0.138], [l * 0.085, 0.07, 0.14], [l * 0.08, 0.0, 0.11]], r: 0.012 }, color: CUERO, contorno: 0.5 },
      { en: 'torso', forma: { tipo: 'tubo', puntos: [[l * 0.085, 0.27, -0.06], [l * 0.085, 0.2, -0.14], [l * 0.085, 0.07, -0.145], [l * 0.08, 0.0, -0.11]], r: 0.012 }, color: CUERO, contorno: 0.5 },
      { en: 'torso', forma: { tipo: 'caja', t: [0.035, 0.03, 0.01], radio: 0.004 }, pos: [l * 0.085, 0.17, 0.148], color: HEBILLA, contorno: 0 },
    ]),
    { en: 'torso', forma: { tipo: 'tubo', puntos: [[-0.09, 0.15, -0.135], [0, 0.155, -0.155], [0.09, 0.15, -0.135]], r: 0.011 }, color: CUERO, contorno: 0.5 },

    // Alitas verde claro con dos varillas.
    { en: 'alaI.0', forma: { tipo: 'extrusion', contorno: [[0, 0.06], [0.165, 0.12], [0.33, 0.15], [0.3, 0.03], [0.23, 0.05], [0.18, -0.06], [0.105, 0], [0.03, -0.075]], prof: 0.012, bisel: 0.004 }, pos: RAIZ_ALA, rot: [0, -30, 0], color: ALA, espejo: true, contorno: 0.6 },
    ...[[0.33, 0.15], [0.18, -0.06]].map(([x, y]): Pieza => ({ en: 'alaI.0', forma: { tipo: 'capsula', de: [0, 0.05, 0.008], a: [x * 0.95, y * 0.95, 0.008], r: 0.006 }, pos: RAIZ_ALA, rot: [0, -30, 0], color: '#5fc3a0', espejo: true, contorno: 0 })),

    // Púas de la cola.
    ...[[1, 0.3], [2, 0.6]].map(([k, u]): Pieza => {
      const i = Math.floor(u * 3), f = u * 3 - i, a = COLA[i], b = COLA[i + 1];
      const p: V3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.035, a[2] + (b[2] - a[2]) * f];
      return pua(`cola.${k}`, p, [0, 1, -0.3], 0.045);
    }),

    // Brazos con manos de tres dedos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.14, 0.22, 0.04], a: [0.19, 0.13, 0.1], r: 0.042 }, color: TURQUESA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.19, 0.13, 0.1], a: [0.13, 0.085, 0.205], r: 0.038 }, color: TURQUESA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.048, 0.035, 0.045] }, pos: [0.125, 0.08, 0.22], color: TURQUESA, espejo: true },
    ...dedos('manoI', 0.125, 0.07, 0.255, 0.018),

    // Piernas gorditas: muslo en la raíz; canilla y pie con dedos colgados de la rodilla.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.08, 0.06, 0.03], a: [0.1, 0.05, 0.2], r: 0.07 }, color: TURQUESA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.1, 0.05, 0.2], a: [0.105, -0.12, 0.21], r: 0.06 }, color: TURQUESA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.04, 0.085] }, pos: [0.105, -0.15, 0.24], color: TURQUESA, espejo: true },
    ...dedos('piernaI', 0.105, -0.16, 0.31, 0.024),
  ],
} satisfies Descripcion;
