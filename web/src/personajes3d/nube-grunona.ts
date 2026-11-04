// Nube Gruñona: nube de tormenta gris, ceño fruncido y un rayito de mal humor clavado arriba que tiembla.
// Hoja: assets/personajes/nube-grunona/fuente.webp. La nube es cabeza y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara } from './cara';

const GRIS = '#505058', RAYO = '#ffe11a';

const ENOJO: EstiloCara = {
  piel: GRIS, trazo: 0.04,
  ojos: { x: 0.18, y: 0.44, r: [0.16, 0.18], pupila: 0.46 },
  cejas: { y: 0.16, largo: 0.3, grosor: 0.09, angulo: 0.5 },
  boca: { y: 0.8, ancho: 0.18, sonrisa: -0.7, interior: '#5a1420', lengua: '#e8707e' },
};
// Al escuchar se le pasa un poco: cejas relajadas y media sonrisa, como en la hoja.
const CALMA: EstiloCara = { ...ENOJO, cejas: { ...ENOJO.cejas!, angulo: -0.15, grosor: 0.05 }, boca: { ...ENOJO.boca!, sonrisa: -0.1 } };

/** Un bollo de la nube: con contorno, para que se marquen los bordes de cada bulto como en la hoja. */
const bollo = (pos: V3, r: number, espejo = true): Pieza => ({ en: 'cabeza', forma: { tipo: 'elipsoide', r: [r, r * 0.95, r], seg: [14, 10] }, pos, color: GRIS, espejo, contorno: 1 });
const dedos = (x: number, y: number, z: number): Pieza[] => [0.026, 0, -0.026].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.04, z + 0.045], r: 0.018 }, color: GRIS, espejo: true, contorno: 0.6,
}));

export default {
  familia: 'blando', temple: 'seco',
  talla: 1.08,
  caracter: {
    giroMax: 0.7, ritmo: 1.4, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.05, parpado: 0.4, ceja: 0 },
    reposo: { parpado: 0.12, ceja: -0.25 },
    // Refunfuña: se infla, tiembla y frunce más el ceño; el rayito se sacude solo.
    gestoPropio: {
      duracion: 1.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.75, 1);
        p.ceja -= 0.7 * e; p.parpado = Math.max(p.parpado, 0.3 * e);
        p.ladeo += Math.sin(u * 40) * 0.05 * e; p.cabeceo += 0.08 * e; p.rebote += 0.012 * e;
      },
    },
  },
  cara: {
    en: 'cabeza', pos: [0, 0.32, 0.2], t: [0.52, 0.38],
    sobre: { centro: [0, 0.3, 0], r: [0.34, 0.31, 0.245] },
    estilo: ENOJO,
    pintar: (g, w, h, e) => pintarCara(e.estado === 'escucha' ? CALMA : ENOJO, g, w, h, e),
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.06, 0] },
    brazoI: { padre: 'cabeza', en: [0.25, 0.2, 0.1], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.29, 0.1, 0.18], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.16, 0.07, 0.28], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.04, 0.26], espejo: true },
  },
  cadenas: [
    // Hueso del rayito: tiembla de mal humor, más rápido cuando habla.
    { nombre: 'rayo', en: 'cabeza', puntos: [[-0.01, 0.56, 0], [-0.03, 0.75, 0]], huesos: 1, mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 3.2 } },
  ],
  piezas: [
    // Panza de la nube y sus bollos: arriba, a los costados, abajo y atrás.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.3, 0.27, 0.24] }, pos: [0, 0.3, 0], color: GRIS },
    bollo([0, 0.52, -0.03], 0.12, false),
    bollo([0.16, 0.48, -0.03], 0.11),
    bollo([0.29, 0.36, -0.03], 0.1),
    bollo([0.3, 0.2, -0.02], 0.1),
    bollo([0.17, 0.07, 0], 0.1),
    bollo([0, 0.05, 0], 0.1, false),

    // El rayito, clavado arriba y un poco torcido.
    { en: 'rayo.0', forma: { tipo: 'extrusion', contorno: [[0, 0], [0.08, 0.11], [0.03, 0.105], [0.085, 0.21], [-0.025, 0.21], [-0.045, 0.085], [0.005, 0.095]], prof: 0.035, bisel: 0.008 }, pos: [-0.01, 0.57, 0.0], rot: [0, 0, -14], esc: [1.35, 1.35, 1.2], color: RAYO, contorno: 0.8 },

    // Bracitos grises con manos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.25, 0.2, 0.1], a: [0.29, 0.1, 0.18], r: 0.036 }, color: GRIS, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.29, 0.1, 0.18], a: [0.16, 0.07, 0.28], r: 0.034 }, color: GRIS, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.056, 0.038, 0.054] }, pos: [0.155, 0.07, 0.29], color: GRIS, espejo: true },
    ...dedos(0.15, 0.065, 0.295),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.11, 0.075, 0.285], a: [0.097, 0.055, 0.31], r: 0.016 }, color: GRIS, espejo: true, contorno: 0.6 },

    // Piernas cortas y gruesas con pies redondos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.12, 0.05, 0.06], a: [0.12, 0.04, 0.26], r: 0.06 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.04, 0.26], a: [0.125, -0.22, 0.27], r: 0.058 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.07, 0.042, 0.088] }, pos: [0.13, -0.255, 0.3], color: GRIS, espejo: true },
  ],
} satisfies Descripcion;
