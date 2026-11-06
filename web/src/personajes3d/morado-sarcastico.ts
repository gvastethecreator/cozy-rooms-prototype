// Morado Sarcástico: bicho morado con forma de poroto, párpados caídos y una sonrisa de «sí, claro».
// Hoja: assets/personajes/morado-sarcastico/fuente.webp. Cadera en el origen. Cabeza y cuerpo son una sola pieza.
import type { Descripcion } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion } from './cara';

const MORADO = '#6a3d90', MORADO_OSC = '#53306f', TINTA = '#141418';

const OJOS: EstiloCara = {
  piel: MORADO, trazo: 0.026,
  ojos: { x: 0.18, y: 0.36, r: [0.135, 0.09], blanco: '#f6edc0', pupila: 0.6 },
  cejas: { y: 0.12, largo: 0.24, grosor: 0.028, angulo: -0.15 },
};

/** Ojos a media asta, arrugas de costado y la sonrisa ladeada; al hablar, abierta con lengua. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  // Los párpados nunca suben del todo: es su cara de aburrido.
  pintarCara(OJOS, g, w, h, { ...e, parpado: Math.max(e.parpado, 0.42) });
  const dormido = e.estado === 'ausente';
  g.strokeStyle = TINTA; g.lineCap = 'round'; g.lineWidth = w * 0.016;
  for (const l of [-1, 1]) {
    const x = w / 2 + l * w * 0.31;
    g.beginPath(); g.moveTo(x, h * 0.33); g.lineTo(x + l * w * 0.05, h * 0.3); g.moveTo(x, h * 0.38); g.lineTo(x + l * w * 0.05, h * 0.39); g.stroke();
  }
  const cx = w / 2, y = h * 0.62, m = w * 0.27;
  g.lineWidth = w * 0.026;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.08 + 0.2 * e.boca);
    g.beginPath(); g.moveTo(cx - m, y - h * 0.03); g.quadraticCurveTo(cx, y + h * 0.04, cx + m * 1.05, y - h * 0.05);
    g.quadraticCurveTo(cx + m * 0.6, y + alto * 1.6, cx, y + alto * 1.4); g.quadraticCurveTo(cx - m * 0.6, y + alto * 1.4, cx - m, y - h * 0.03);
    g.fillStyle = '#3a0f2a'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#e57277'; g.beginPath(); g.ellipse(cx, y + alto * 1.4, m * 0.45, alto * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - m, y - h * 0.06, m * 2.1, h * 0.07);
    g.restore(); g.stroke();
  } else {
    // Sonrisa de costado a costado, con dientes, más alta de un lado.
    const s = dormido ? 0.5 : e.estado === 'escucha' ? 1.15 : 1;
    g.beginPath(); g.moveTo(cx - m, y - h * 0.04 * s); g.quadraticCurveTo(cx, y + h * 0.16 * s, cx + m * 1.05, y - h * 0.07 * s);
    g.quadraticCurveTo(cx, y + h * 0.05 * s, cx - m, y - h * 0.04 * s);
    if (!dormido) { g.fillStyle = '#ffffff'; g.fill(); }
    g.stroke();
  }
}

export default {
  temple: 'lento',
  caracter: {
    giroMax: 0.9, ritmo: 1.2, respira: 0.015, manos: 'mano',
    escucha: { ladeo: 0.18, parpado: 0.5, ceja: 0.45 },
    reposo: { parpado: 0.45, ceja: 0.1 },
    // Revoleo de ojos: mira para arriba de costado, levanta las cejas y ladea la cabeza.
    gestoPropio: {
      duracion: 1.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.25, 0.7, 1);
        p.mirada += Math.sin(u * Math.PI * 2) * e; p.ceja += 0.8 * e; p.ladeo -= 0.2 * e; p.cabeceo -= 0.1 * e;
        p.parpado = Math.min(p.parpado, 0.2);
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.22, 0] },
    brazoI: { padre: 'torso', en: [0.15, 0.24, 0.0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.2, 0.11, 0.06], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.14, 0.07, 0.22], espejo: true },
    piernaI: { padre: null, en: [0.11, 0.04, 0.24], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.56, 0.17], t: [0.44, 0.3], sobre: { centro: [0, 0.52, -0.005], r: [0.235, 0.25, 0.195] }, pintar: cara },
  piezas: [
    // Poroto: ancho arriba (la cara, más de la mitad del alto) y más fino abajo, de una sola masa, como en la hoja.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.235, 0.25, 0.195], seg: [24, 16] }, pos: [0, 0.52, -0.005], color: MORADO },
    { en: 'torso', forma: { tipo: 'torno', perfil: [[0, 0], [0.09, 0.005], [0.125, 0.05], [0.14, 0.14], [0.165, 0.25], [0.19, 0.35], [0.08, 0.47]], seg: 22 }, color: MORADO },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.07, 0.12, 0.03], seg: [10, 8] }, pos: [-0.05, 0.24, -0.155], rot: [0, 0, 8], color: '#7a4ba1', contorno: 0 },

    // Brazos flacos y largos, manos de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.15, 0.24, 0], a: [0.2, 0.11, 0.06], r: 0.024 }, color: MORADO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.2, 0.11, 0.06], a: [0.14, 0.07, 0.22], r: 0.022 }, color: MORADO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.04, 0.026, 0.038] }, pos: [0.14, 0.065, 0.235], color: MORADO, espejo: true },
    ...[-0.022, 0, 0.022].map(dx => ({ en: 'manoI', forma: { tipo: 'capsula' as const, de: [0.14 + dx, 0.06, 0.255] as [number, number, number], a: [0.14 + dx * 1.2, 0.03, 0.27] as [number, number, number], r: 0.012 }, color: MORADO_OSC, espejo: true, contorno: 0.5 })),

    // Piernas largas de fideo y pies planos, puntas hacia afuera.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.07, 0.05, 0.02], a: [0.11, 0.04, 0.24], r: 0.034 }, color: MORADO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.11, 0.04, 0.24], a: [0.12, -0.36, 0.25], r: 0.03 }, color: MORADO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.045, 0.022, 0.085] }, pos: [0.135, -0.375, 0.29], rot: [0, 18, 0], color: MORADO, espejo: true },
  ],
} satisfies Descripcion;
