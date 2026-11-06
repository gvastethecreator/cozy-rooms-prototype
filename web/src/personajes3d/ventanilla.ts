// Ventanilla Cero: papel beige doblado en punta, con una esquina caída, un sello rojo y cara de trámite eterno.
// Hoja: assets/personajes/ventanilla/fuente.webp. Cadera en el origen. El papel entero es la cabeza.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const PAPEL = '#e8c9a0', DOBLEZ = '#c9a77a', SELLO = '#c23a33';
/** Frente plano del papel; el bisel de 0,08 lo agranda hasta la silueta y lo lleva hacia atrás. */
const PAPEL_FRENTE: [number, number][] = [[-0.19, 0.14], [0.19, 0.14], [0.19, 0.46], [-0.04, 0.7], [-0.19, 0.52]];
const FRENTE = 0.16; // prof / 2 + bisel
/** De costado se afina hacia la punta: la espalda va de entera abajo a un quinto arriba (`afina`, de y 0,06 a 0,78). */
const AFINA: [number, number] = [1, 0.2];
const atras = (y: number) => -FRENTE * (AFINA[0] + (AFINA[1] - AFINA[0]) * (y - 0.06) / 0.72);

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
    antebrazoI: { padre: 'brazoI', en: [0.18, 0.1, 0.24], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.09, 0.3], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.03, 0.29], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.315, FRENTE + 0.004], t: [0.36, 0.31], pintar: cara },
  piezas: [
    // Papel doblado: el frente plano con la punta corrida a su derecha y los bordes biselados hacia atrás.
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: PAPEL_FRENTE, prof: 0.16, bisel: 0.08, afina: AFINA }, color: PAPEL },
    // Esquina de arriba a su derecha doblada hacia adelante, que asoma por el costado.
    { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[-0.07, 0.69], [-0.285, 0.5], [-0.15, 0.43]], prof: 0.02 }, pos: [0, 0, FRENTE + 0.01], color: DOBLEZ, contorno: 0.6 },
    // Doblez que baja de la punta hasta el costado.
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[-0.025, 0.66, FRENTE + 0.002], [0.07, 0.55, FRENTE + 0.002], [0.185, 0.49, FRENTE + 0.002]], r: 0.005 }, color: DOBLEZ, contorno: 0 },
    // Pliegue en diagonal por la espalda, como la hoja de atrás (sobre la espalda inclinada).
    { en: 'cabeza', forma: { tipo: 'tubo', puntos: [[0.1, 0.5, atras(0.5) - 0.003], [0.0, 0.36, atras(0.36) - 0.003], [-0.15, 0.2, atras(0.2) - 0.003]], r: 0.007 }, color: DOBLEZ, contorno: 0 },
    // Bracitos cortos con manos en las rodillas y patitas de papel.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.15, 0.13, 0.12], a: [0.18, 0.1, 0.24], r: 0.035 }, color: PAPEL, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.18, 0.1, 0.24], a: [0.13, 0.09, 0.3], r: 0.033 }, color: PAPEL, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.034, 0.045] }, pos: [0.125, 0.085, 0.31], color: PAPEL, espejo: true },
    ...[-0.02, 0.012].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.125 + dx, 0.08, 0.335], a: [0.125 + dx, 0.05, 0.345], r: 0.013 }, color: PAPEL, espejo: true, contorno: 0.5 })),
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.04, 0.05], a: [0.12, 0.03, 0.29], r: 0.045 }, color: PAPEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.03, 0.29], a: [0.12, -0.17, 0.3], r: 0.04 }, color: PAPEL, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.05, 0.03, 0.065] }, pos: [0.12, -0.2, 0.32], color: PAPEL, espejo: true },
  ],
} satisfies Descripcion;
