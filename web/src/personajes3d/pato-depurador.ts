// Pato Depurador: patito de goma con casco de obra y anteojos enormes, siempre serio.
// Hoja: assets/personajes/pato-depurador/fuente.webp. Cadera en el origen; el armador lo lleva a la altura común.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';

const AMARILLO = '#ffd21f', CASCO = '#f4bf12', PICO = '#ff8c1a', PICO_BAJO = '#ef7414', NEGRO = '#141418';

const dedos = (x: number, y: number, z: number): Pieza[] => [-0.028, 0, 0.028].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + (dx ? 0.02 : 0.028)], a: [x + dx * 1.2, y - 0.035, z + (dx ? 0.05 : 0.062)], r: 0.018 }, color: AMARILLO, espejo: true,
}));

export default {
  caracter: {
    giroMax: 1.4, ritmo: 1.7, respira: 0.022, manos: 'alas', apertura: 0.5,
    escucha: { ladeo: 0.1, parpado: 0.42, ceja: -0.6 },
    reposo: { parpado: 0.18, ceja: -0.3 },
    // Lleva el ala a los anteojos y los acomoda.
    gestoPropio: {
      duracion: 1.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.3, 0.7, 1), toque = Math.sin(Math.PI * 4 * Math.min(1, Math.max(0, (u - 0.3) / 0.4))) * envolvente(u, 0.28, 0.35, 0.65, 0.72);
        p.brazo[0].alza += 0.5 * e; p.brazo[0].adelante += 1.5 * e; p.brazo[0].codo += 1.6 * e + 0.12 * toque;
        p.cabeceo -= 0.1 * e; p.ceja -= 0.3 * e; p.parpado = Math.max(p.parpado, 0.3 * e);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.34, 0.02] },
    mandibula: { padre: 'cabeza', en: [0, 0.45, 0.18] },
    brazoI: { padre: 'torso', en: [0.2, 0.3, 0.03], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.25, 0.18, 0.12], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.17, 0.16, 0.25], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.04, 0.27], espejo: true },
  },
  // Ojos enormes con párpado de enojado y cejas gruesas que bajan hacia el pico, como en la hoja.
  cara: {
    en: 'cabeza', pos: [0, 0.57, 0.2], t: [0.36, 0.19],
    sobre: { centro: [0, 0.54, 0.03], r: [0.225, 0.205, 0.205] },
    estilo: {
      piel: AMARILLO, trazo: 0.03,
      ojos: { x: 0.262, y: 0.56, r: [0.235, 0.25], pupila: 0.38 },
      cejas: { y: 0.2, largo: 0.36, grosor: 0.075, angulo: 0.38 },
    },
  },
  cadenas: [
    // Colita que se queda atrás cuando el cuerpo se mueve.
    { nombre: 'cola', en: 'torso', puntos: [[0, 0.15, -0.16], [0, 0.22, -0.23], [0, 0.28, -0.27]], r: [0.065, 0.016], color: AMARILLO, mueve: { tipo: 'cuelga', amplitud: 0.15, ritmo: 2.1 } },
  ],
  piezas: [
    // Cuerpo de patito: panza redonda y cuello que sube a la cabeza.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.215, 0.2, 0.205] }, pos: [0, 0.16, 0], color: AMARILLO },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.17, 0.15, 0.11] }, pos: [0, 0.14, 0.11], color: AMARILLO, contorno: 0 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.14, 0.12, 0.13] }, pos: [0, 0.33, 0.02], color: AMARILLO, contorno: 0 },
    // Mechón de plumas en la espalda, como el dibujo de atrás.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.03, 0.05, 0.02] }, pos: [0.045, 0.12, -0.2], rot: [10, 0, -25], color: CASCO, espejo: true, contorno: 0.5 },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.03, 0.055, 0.02] }, pos: [0, 0.13, -0.212], rot: [10, 0, 0], color: CASCO, contorno: 0.5 },

    // Cabeza, casco de obra con sus tres nervios y ala.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.225, 0.205, 0.205] }, pos: [0, 0.54, 0.03], color: AMARILLO },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.215, 0.165, 0.21], arriba: 0.5 }, pos: [0, 0.645, 0.0], color: CASCO },
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [0.24, 0.246], h: 0.03 }, pos: [0, 0.648, 0.01], rot: [-14, 0, 0], color: CASCO },
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.208, r: 0.018, arco: Math.PI }, pos: [0, 0.645, 0.0], rot: [0, 90, 0], esc: [1, 0.79, 1], color: CASCO, contorno: 0.6 },
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.19, r: 0.014, arco: Math.PI }, pos: [0.088, 0.645, 0.0], rot: [0, 90, 0], esc: [1, 0.78, 1], color: CASCO, espejo: true, contorno: 0.5 },

    // Pico de dos partes: la de abajo es la mandíbula. Adentro, boca oscura y lengua.
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[-0.085, 0], [-0.1, 0.05], [-0.08, 0.11], [-0.035, 0.135], [0.035, 0.135], [0.08, 0.11], [0.1, 0.05], [0.085, 0]], prof: 0.03, bisel: 0.012 }, pos: [0, 0.468, 0.165], rot: [98, 0, 0], color: PICO },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.075, 0.035, 0.06] }, pos: [0, 0.44, 0.185], color: '#7a1d28', contorno: 0 },
    { en: 'mandibula', forma: { tipo: 'extrusion', contorno: [[-0.07, 0], [-0.085, 0.045], [-0.065, 0.1], [-0.03, 0.118], [0.03, 0.118], [0.065, 0.1], [0.085, 0.045], [0.07, 0]], prof: 0.026, bisel: 0.01 }, pos: [0, 0.438, 0.165], rot: [92, 0, 0], color: PICO_BAJO },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.045, 0.012, 0.045] }, pos: [0, 0.455, 0.215], color: '#ff7d95', contorno: 0 },

    // Anteojos redondos sobre los ojos pintados.
    { en: 'cabeza', forma: { tipo: 'toro', R: 0.09, r: 0.011 }, pos: [0.095, 0.553, 0.232], rot: [0, 12, 0], color: NEGRO, espejo: true, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.012, 0.56, 0.24], [0, 0.568, 0.244], [-0.012, 0.56, 0.24]], r: 0.01 }, color: NEGRO, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.183, 0.56, 0.21], [0.215, 0.56, 0.1], [0.22, 0.56, 0.0]], r: 0.009 }, color: NEGRO, espejo: true, contorno: 0 },

    // Alas con manito de tres dedos, apoyadas en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.3, 0.03], a: [0.25, 0.18, 0.12], r: 0.05 }, color: AMARILLO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.25, 0.18, 0.12], a: [0.17, 0.16, 0.25], r: 0.045 }, color: AMARILLO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.058, 0.036, 0.055] }, pos: [0.16, 0.155, 0.275], color: AMARILLO, espejo: true },
    ...dedos(0.16, 0.15, 0.27),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.12, 0.16, 0.26], a: [0.105, 0.14, 0.285], r: 0.016 }, color: AMARILLO, espejo: true },

    // Piernas cortas y patas palmeadas que cuelgan del asiento. Los muslos no se mueven: van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.06, 0.07], a: [0.12, 0.04, 0.27], r: 0.07 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.04, 0.27], a: [0.125, -0.16, 0.29], r: 0.052 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'extrusion', contorno: [[-0.03, -0.02], [-0.075, 0.085], [-0.045, 0.078], [-0.024, 0.115], [0, 0.092], [0.024, 0.115], [0.045, 0.078], [0.075, 0.085], [0.03, -0.02]], prof: 0.026, bisel: 0.008 }, pos: [0.125, -0.2, 0.285], rot: [90, 0, 0], esc: [1.2, 1.2, 1.2], color: '#ff7a14', espejo: true },
  ],
} satisfies Descripcion;
