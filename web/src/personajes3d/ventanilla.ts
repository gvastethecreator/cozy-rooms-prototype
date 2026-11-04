// Ventanilla Cero: papel beige doblado en punta, con una esquina caída, un sello rojo y cara de trámite eterno.
// Hoja: assets/personajes/ventanilla/fuente.webp. Cadera en el origen. El papel entero es la cabeza.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const PAPEL = '#ecbd83', DOBLEZ = '#d29f62', SELLO = '#c23a33';
/** Inclinación de las caras del cono de seis lados: de radio 0.28 en y 0.12 a la punta en y 0.7. */
const PENDIENTE = (Math.atan((0.28 * Math.cos(Math.PI / 6)) / 0.58) * 180) / Math.PI;

const ESTILO: EstiloCara = {
  piel: PAPEL, trazo: 0.032,
  ojos: { x: 0.17, y: 0.36, r: [0.095, 0.1], pupila: 0.7 },
  cejas: { y: 0.21, largo: 0.2, grosor: 0.04, angulo: -0.1 },
  boca: { y: 0.56, ancho: 0.16, sonrisa: 0, interior: '#7a2430', lengua: '#ff8a9a' },
};

/** Cara aburrida y el sello circular abajo a su izquierda, con el borde gastado. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const x = w * 0.73, y = h * 0.74, r = w * 0.18;
  g.fillStyle = SELLO; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8f1f1c'; g.lineWidth = w * 0.022;
  g.beginPath(); g.arc(x, y, r * 0.72, 0.3, Math.PI * 1.7); g.stroke();
  g.beginPath(); g.arc(x, y, r * 0.4, 2, Math.PI * 2.6); g.stroke();
  pintarCara(ESTILO, g, w, h, e);
}

export default {
  familia: 'objeto', temple: 'seco',
  caracter: {
    giroMax: 0.7, ritmo: 1.1, respira: 0.012, manos: 'mano',
    escucha: { ladeo: 0.08, parpado: 0.55, ceja: -0.2 },
    reposo: { parpado: 0.45, ceja: 0 },
    // Sella el trámite: levanta la mano derecha y la baja de un golpe seco, sin cambiar la cara.
    gestoPropio: {
      duracion: 1.6,
      mover(u, p) {
        const sube = envolvente(u, 0, 0.35, 0.45, 0.5), golpe = envolvente(u, 0.45, 0.5, 0.6, 0.8);
        p.brazo[1].adelante += 1.3 * sube + 0.5 * golpe; p.brazo[1].codo += 0.9 * sube;
        p.rebote -= 0.012 * golpe; p.cabeceo += 0.08 * golpe; p.parpado = Math.max(p.parpado, 0.6);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.1, 0] },
    brazoI: { padre: 'torso', en: [0.15, 0.13, 0.12], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.17, 0.1, 0.2], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.09, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.03, 0.22], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.34, 0.178], t: [0.36, 0.31], rot: [-PENDIENTE, 0, 0], pintar: cara },
  piezas: [
    // Cono de papel de seis caras con una cara al frente.
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0, 0], [0.27, 0], [0.28, 0.12], [0, 0.7]], seg: 6, plano: true }, pos: [0, 0.06, 0], rot: [0, 30, 0], color: PAPEL },
    // Esquina doblada arriba a su derecha.
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[0, 0], [0.15, -0.02], [0.02, -0.2]], prof: 0.012 }, pos: [-0.16, 0.56, 0.06], rot: [-PENDIENTE, -40, 8], color: DOBLEZ, contorno: 0.6 },

    // Pliegue en diagonal por la espalda, como la hoja de atrás.
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.1, 0.5, -0.07], [0.0, 0.36, -0.15], [-0.12, 0.22, -0.2]], r: 0.007 }, color: DOBLEZ, contorno: 0 },
    // Bracitos cortos con manos en las rodillas y patitas de papel.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.15, 0.13, 0.12], a: [0.17, 0.1, 0.2], r: 0.035 }, color: PAPEL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.17, 0.1, 0.2], a: [0.13, 0.09, 0.26], r: 0.033 }, color: PAPEL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.034, 0.045] }, pos: [0.125, 0.085, 0.27], color: PAPEL, espejo: true },
    ...[-0.02, 0.012].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.125 + dx, 0.08, 0.295], a: [0.125 + dx, 0.05, 0.305], r: 0.013 }, color: PAPEL, espejo: true, contorno: 0.5 })),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.04, 0.05], a: [0.12, 0.03, 0.22], r: 0.045 }, color: PAPEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.03, 0.22], a: [0.12, -0.17, 0.23], r: 0.04 }, color: PAPEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.05, 0.03, 0.065] }, pos: [0.12, -0.2, 0.25], color: PAPEL, espejo: true },
  ],
} satisfies Descripcion;
