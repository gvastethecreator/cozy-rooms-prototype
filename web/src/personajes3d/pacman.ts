// Pac-Man: bola amarilla con ojos de sueño, ojeras y piernitas con zapatos negros. Al hablar, la bola se abre en
// cuña: la mitad de abajo es la mandíbula, y adentro se ve el negro del contorno.
// Hoja: assets/personajes/pacman/fuente.webp. La bola es cabeza y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const AMARILLO = '#ffd80a', ZAPATO = '#16161a', TINTA = '#141418';
const R = 0.3, CY = 0.33, CORTE = 0.5; // radio, centro y dónde se corta la bola (fracción desde arriba)

const ESTILO: EstiloCara = {
  piel: AMARILLO, trazo: 0.045,
  ojos: { x: 0.22, y: 0.47, r: [0.19, 0.13], pupila: 0.5 },
  cejas: { y: 0.17, largo: 0.3, grosor: 0.05, angulo: -0.3 },
};

/** Ojos de la hoja con sus ojeras, y la boquita recta que desaparece cuando la cuña se abre. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  g.strokeStyle = TINTA; g.lineCap = 'round'; g.lineWidth = w * 0.035;
  if (e.estado !== 'ausente') for (const l of [-1, 1]) for (const k of [0]) {
    const cx = w / 2 + l * 0.22 * w, cy = h * (0.75 + k * 0.08), m = w * (0.1 - k * 0.025);
    g.beginPath(); g.moveTo(cx - m, cy - h * 0.02); g.quadraticCurveTo(cx, cy + h * 0.035, cx + m, cy - h * 0.02); g.stroke();
  }
  if (e.boca > 0.05) return;
  g.lineWidth = w * 0.04;
  const by = h * 0.92, m = e.estado === 'ausente' ? w * 0.03 : w * 0.05;
  g.beginPath();
  if (e.estado === 'escucha') { g.moveTo(w / 2 - w * 0.08, by - h * 0.04); g.quadraticCurveTo(w / 2, by + h * 0.04, w / 2 + w * 0.09, by - h * 0.06); }
  else { g.moveTo(w / 2 - m, by); g.lineTo(w / 2 + m, by); }
  g.stroke();
}

const dedos = (x: number, y: number, z: number): Pieza[] => [0.025, 0, -0.025].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.02], a: [x + dx * 1.15, y - 0.035, z + 0.042], r: 0.016 }, color: AMARILLO, espejo: true, contorno: 0.6,
}));
const yCorte = CY + R * Math.cos(Math.PI * CORTE), rCorte = R * Math.sin(Math.PI * CORTE) - 0.004;

export default {
  familia: 'bola', temple: 'lento',
  caracter: {
    giroMax: 0.8, ritmo: 0.9, respira: 0.014, manos: 'mano', apertura: 0.8,
    escucha: { ladeo: 0.06, parpado: 0.38, ceja: 0.35 },
    reposo: { parpado: 0.42, ceja: 0 },
    // Bostezo enorme: la cuña se abre despacio, cierra los ojos y echa la bola atrás.
    gestoPropio: {
      duracion: 2.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.35, 0.7, 1);
        p.boca = Math.max(p.boca, e); p.parpado = Math.max(p.parpado, 0.5 + 0.5 * e);
        p.cabeceo -= 0.18 * e; p.ceja += 0.4 * e;
        p.brazo[1].alza += 0.6 * e; p.brazo[1].adelante += 0.3 * e; p.brazo[0].alza += 0.6 * e; p.brazo[0].adelante += 0.3 * e;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.48, 0.2], t: [0.46, 0.29], sobre: { centro: [0, CY, 0], r: [R, R, R] }, estilo: ESTILO, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.06, 0] },
    mandibula: { padre: 'cabeza', en: [0, yCorte, -0.14] },
    brazoI: { padre: 'cabeza', en: [0.25, 0.17, 0.08], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.28, 0.08, 0.17], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.16, 0.07, 0.26], espejo: true },
    piernaI: { padre: null, en: [0.12, 0.04, 0.25], espejo: true },
  },
  piezas: [
    // La bola partida: arriba la cabeza con los ojos, abajo la mandíbula. Las dos juntas se ven redondas.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [R, R, R], seg: [28, 18], arriba: CORTE }, pos: [0, CY, 0], color: AMARILLO },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [R * 0.993, R * 0.993, R * 0.993], seg: [28, 18], arriba: 1 - CORTE }, pos: [0, CY, 0], rot: [180, 0, 0], color: AMARILLO },
    // Tapas negras en el corte: lo que se ve de la boca cuando la cuña se abre.
    { en: 'cabeza', forma: { tipo: 'cilindro', r: [rCorte, rCorte], h: 0.004, seg: 28 }, pos: [0, yCorte + 0.004, 0], color: TINTA, contorno: 0 },
    { en: 'mandibula', forma: { tipo: 'cilindro', r: [rCorte, rCorte], h: 0.004, seg: 28 }, pos: [0, yCorte - 0.004, 0], color: TINTA, contorno: 0 },

    // Bracitos finos con manos de cuatro dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.25, 0.17, 0.08], a: [0.28, 0.08, 0.17], r: 0.03 }, color: AMARILLO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.28, 0.08, 0.17], a: [0.16, 0.07, 0.26], r: 0.03 }, color: AMARILLO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.052, 0.036, 0.05] }, pos: [0.15, 0.07, 0.27], color: AMARILLO, espejo: true },
    ...dedos(0.15, 0.065, 0.275),
    { en: 'manoI', forma: { tipo: 'capsula', de: [0.11, 0.075, 0.265], a: [0.097, 0.055, 0.29], r: 0.014 }, color: AMARILLO, espejo: true, contorno: 0.6 },

    // Muslos cortos, canillas rectas y zapatos negros grandes.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.05, 0.05], a: [0.12, 0.04, 0.25], r: 0.05 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.12, 0.04, 0.25], a: [0.125, -0.22, 0.26], r: 0.045 }, color: AMARILLO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.075, 0.045, 0.1] }, pos: [0.13, -0.255, 0.29], color: ZAPATO, espejo: true },
  ],
} satisfies Descripcion;
