// Moklo: muñeco blanco de cera, cabezón y sin un solo ojo; solo unos labios rosados gigantes que se abren al hablar.
// Hoja: assets/personajes/moklo/fuente.webp. Cadera en el origen. No tiene cara pintada: la boca es 3D (mandíbula).
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';

const CERA = '#fcf2dc', SOMBRA = '#efe2c4', LABIO = '#f88696', LABIO_OSC = '#e86a80', BRILLO = '#ffe4ea';

const dedos = (x: number, y: number, z: number): Pieza[] => [-0.024, 0.006, 0.034].map((dx, i): Pieza => ({
  en: 'manoI', forma: { tipo: 'elipsoide', r: [0.02, 0.022, 0.026], seg: [10, 6] }, pos: [x + dx, y - 0.012, z + (i === 2 ? 0.01 : 0.03)], color: CERA, espejo: true, contorno: 0.5,
}));

export default {
  estira: false, // piernas cortas: cuelgan del asiento
  caracter: {
    giroMax: 1.1, ritmo: 1.4, respira: 0.018, manos: 'mano', apertura: 0.55,
    escucha: { ladeo: 0.16, parpado: 0, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // Tira un beso: lleva la mano a los labios, los frunce y la suelta hacia adelante.
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const lleva = envolvente(u, 0, 0.25, 0.5, 0.65), suelta = envolvente(u, 0.5, 0.65, 0.8, 1);
        const b = p.brazo[1];
        b.alza += 0.6 * lleva + 0.9 * suelta; b.adelante += 1.4 * lleva + 1.1 * suelta; b.codo += 1.9 * lleva + 0.4 * suelta;
        p.cabeceo += 0.08 * lleva - 0.12 * suelta; p.ladeo += 0.12 * suelta;
        p.boca = Math.max(p.boca, 0.25 * suelta);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.22, 0] },
    // Los labios se fruncen al escuchar (se angostan y se adelantan); la mandíbula, el de abajo, va con ellos.
    labios: { padre: 'cabeza', en: [0, 0.48, 0.2], sigue: { canal: 'escucha', a: [0.78, 1.12, 1.35] } },
    mandibula: { padre: 'labios', en: [0, 0.48, 0.2] },
    brazoI: { padre: 'torso', en: [0.12, 0.2, 0.0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.17, 0.1, 0.06], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.07, 0.19], espejo: true },
    piernaI: { padre: null, en: [0.08, 0.05, 0.2], espejo: true },
  },
  piezas: [
    // Cabezota redonda con su brillo arriba.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.26, 0.25, 0.25], seg: [24, 16] }, pos: [0, 0.48, 0], color: CERA },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.055, 0.022, 0.035], seg: [10, 6] }, pos: [0.1, 0.71, 0.06], rot: [-20, 0, -25], color: '#ffffff', contorno: 0 },

    // Los labios: el de arriba con su arco de cupido, el de abajo en la mandíbula; adentro, la boca oscura.
    { en: 'labios', forma: { tipo: 'elipsoide', r: [0.12, 0.055, 0.05] }, pos: [0, 0.47, 0.215], color: '#5a0f1e', contorno: 0 },
    { en: 'labios', forma: { tipo: 'elipsoide', r: [0.09, 0.048, 0.06] }, pos: [0.058, 0.52, 0.225], rot: [0, 0, -10], color: LABIO, espejo: true, contorno: 0.8 },
    { en: 'labios', forma: { tipo: 'elipsoide', r: [0.05, 0.035, 0.04] }, pos: [0.13, 0.495, 0.19], rot: [0, 30, -25], color: LABIO_OSC, espejo: true, contorno: 0.6 },
    { en: 'labios', forma: { tipo: 'elipsoide', r: [0.022, 0.01, 0.01], seg: [8, 5] }, pos: [0.065, 0.54, 0.282], color: BRILLO, espejo: true, contorno: 0 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.135, 0.056, 0.065] }, pos: [0, 0.465, 0.23], color: LABIO, contorno: 0.8 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.03, 0.01, 0.01], seg: [8, 5] }, pos: [0.045, 0.465, 0.294], color: BRILLO, contorno: 0 },

    // Cuerpo de pera, con la colita redonda de cera atrás.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.15, 0.15, 0.13] }, pos: [0, 0.12, -0.01], color: CERA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.07, 0.06, 0.04] }, pos: [0.06, 0.07, -0.12], color: SOMBRA, espejo: true, contorno: 0.5 },

    // Bracitos cortos con manos de mitón sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.12, 0.2, 0], a: [0.17, 0.1, 0.06], r: 0.034 }, color: CERA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.17, 0.1, 0.06], a: [0.13, 0.07, 0.19], r: 0.032 }, color: CERA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.044, 0.032, 0.042] }, pos: [0.13, 0.07, 0.2], color: CERA, espejo: true },
    ...dedos(0.13, 0.07, 0.2),

    // Piernas cortas y gorditas, de pie redondo.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.075, 0.06, 0.02], a: [0.08, 0.05, 0.2], r: 0.058 }, color: CERA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.08, 0.05, 0.2], a: [0.085, -0.14, 0.21], r: 0.05 }, color: CERA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.058, 0.035, 0.07] }, pos: [0.085, -0.17, 0.23], color: CERA, espejo: true },
  ],
} satisfies Descripcion;
