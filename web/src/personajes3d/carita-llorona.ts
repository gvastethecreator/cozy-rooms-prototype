// Carita Llorona: emoji amarillo enorme llorando a mares, sobre un cuerpito rosa con brazos y piernas de fideo.
// Hoja: assets/personajes/carita-llorona/fuente.webp. Cadera en el origen. La cabeza es casi todo el personaje.
import type { Descripcion, Pieza } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion, type Ojo } from './cara';

const AMARILLO = '#fddf57', ROSA = '#fe86a6', ROSA_OSC = '#f06e92', TINTA = '#141418', LAGRIMA = '#6cc4ee';

const OJOS: EstiloCara = {
  piel: AMARILLO, trazo: 0.026,
  ojos: { x: 0.21, y: 0.4, r: [0.16, 0.17], iris: '#1d2233', pupila: 0.62 },
  cejas: { y: 0.12, largo: 0.22, grosor: 0.03, angulo: -0.4 },
  mejillas: { x: 0.39, y: 0.64, r: 0.07, color: '#ff9aa6' },
};

/** Ojos brillosos con la lágrima juntada abajo y cayendo por la mejilla; boca temblorosa o abierta. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(OJOS, g, w, h, e);
  const o = OJOS.ojos as Ojo, dormido = e.estado === 'ausente';
  g.lineCap = g.lineJoin = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * o.x * w, cy = o.y * h, rx = o.r[0] * w, ry = o.r[1] * w;
    g.fillStyle = LAGRIMA;
    if (!dormido && e.parpado < 0.92) {
      // Lago de lágrimas en la mitad de abajo del ojo, con su brillo.
      g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.clip();
      g.beginPath(); g.ellipse(cx, cy + ry * 0.95, rx * 1.1, ry * 0.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx - rx * 0.4, cy - ry * 0.35, rx * 0.16, 0, Math.PI * 2); g.fill();
      g.restore();
      g.strokeStyle = TINTA; g.lineWidth = w * 0.022; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    }
    // Chorro que baja por la mejilla; se alarga y se acorta para que parezca que corre.
    const largo = h * (0.16 + 0.06 * Math.sin(e.t * 0.6 + l));
    g.globalAlpha = 0.85;
    g.beginPath(); g.moveTo(cx + l * rx * 0.55 - w * 0.025, cy + ry * 0.7); g.lineTo(cx + l * rx * 0.6 + w * 0.025, cy + ry * 0.7);
    g.lineTo(cx + l * rx * 0.7 + w * 0.018, cy + ry * 0.7 + largo); g.arc(cx + l * rx * 0.7, cy + ry * 0.7 + largo, w * 0.018, 0, Math.PI); g.fill();
    g.globalAlpha = 1;
  }
  const cx = w / 2, y = h * 0.74, m = w * 0.08;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.022;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.05 + 0.13 * e.boca), mm = m * 1.6;
    g.beginPath(); g.moveTo(cx - mm, y - alto * 0.3); g.quadraticCurveTo(cx, y - alto * 0.5, cx + mm, y - alto * 0.3);
    g.quadraticCurveTo(cx + mm * 0.8, y + alto * 1.3, cx, y + alto * 1.2); g.quadraticCurveTo(cx - mm * 0.8, y + alto * 1.3, cx - mm, y - alto * 0.3);
    g.fillStyle = '#8a1e2e'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#ff7f96'; g.beginPath(); g.ellipse(cx, y + alto * 1.1, mm * 0.6, alto * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(cx - mm, y - alto * 0.6, mm * 2, alto * 0.35);
    g.restore(); g.stroke();
  } else if (e.estado === 'escucha' || dormido) {
    // Sonrisita resignada.
    g.beginPath(); g.moveTo(cx - m * 1.3, y - h * 0.02); g.quadraticCurveTo(cx, y + h * 0.06, cx + m * 1.3, y - h * 0.03); g.stroke();
  } else {
    // Puchero tembloroso: una línea ondulada.
    g.beginPath(); g.moveTo(cx - m * 1.2, y + h * 0.02);
    for (let k = 1; k <= 4; k++) g.quadraticCurveTo(cx - m * 1.2 + (k - 0.5) * m * 0.6, y + (k % 2 ? -1 : 1) * h * 0.035, cx - m * 1.2 + k * m * 0.6, y + h * 0.005);
    g.stroke();
  }
}

const dedos = (x: number, y: number, z: number): Pieza[] => [-0.022, 0, 0.022].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z], a: [x + dx * 1.15, y - 0.035, z + 0.03], r: 0.012 }, color: AMARILLO, espejo: true, contorno: 0.5,
}));

export default {
  familia: 'bola', temple: 'timido',
  estira: false, // piernas cortas: cuelgan del asiento
  caracter: {
    giroMax: 1.0, ritmo: 2.2, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.14, parpado: 0.42, ceja: -0.2 },
    reposo: { parpado: 0.08, ceja: 0.2 },
    // Sollozo: tiembla entero, baja la cabeza y aprieta los ojos.
    gestoPropio: {
      duracion: 2.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.75, 1), hipo = Math.abs(Math.sin(u * 30)) * e;
        p.cabeceo += 0.18 * e; p.parpado = Math.max(p.parpado, 0.75 * e); p.ceja += 0.5 * e;
        p.rebote += 0.012 * hipo; p.ladeo += 0.05 * Math.sin(u * 30) * e;
        p.brazo[0].alza += 0.15 * hipo; p.brazo[1].alza += 0.15 * hipo;
      },
    },
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, 0.18, 0] },
    brazoI: { padre: 'torso', en: [0.11, 0.17, 0.0], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.16, 0.08, 0.06], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.13, 0.06, 0.2], espejo: true },
    piernaI: { padre: null, en: [0.09, 0.05, 0.2], espejo: true },
  },
  cara: { en: 'cabeza', pos: [0, 0.45, 0.22], t: [0.48, 0.4], sobre: { centro: [0, 0.46, 0], r: [0.27, 0.27, 0.26] }, pintar: cara },
  piezas: [
    // La gran cara amarilla con su brillo arriba.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.27, 0.27, 0.26], seg: [24, 16] }, pos: [0, 0.46, 0], color: AMARILLO },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.06, 0.025, 0.04], seg: [10, 6] }, pos: [0.1, 0.71, 0.06], rot: [-20, 0, -25], color: '#fff6c4', contorno: 0 },

    // Cuerpito rosa, como una mallita.
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.15, 0.11, 0.11] }, pos: [0, 0.1, 0], color: ROSA },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.09, 0.04, 0.08] }, pos: [0, 0.04, -0.02], color: ROSA_OSC, contorno: 0 },

    // Bracitos amarillos con manos de tres dedos sobre las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.11, 0.17, 0], a: [0.16, 0.08, 0.06], r: 0.026 }, color: AMARILLO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.16, 0.08, 0.06], a: [0.13, 0.06, 0.2], r: 0.024 }, color: AMARILLO, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.036, 0.026, 0.035] }, pos: [0.13, 0.06, 0.21], color: AMARILLO, espejo: true },
    ...dedos(0.13, 0.055, 0.225),

    // Muslos rosas, rodilla amarilla y canillas y zapatitos rosas.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.07, 0.06, 0.02], a: [0.09, 0.05, 0.2], r: 0.042 }, color: ROSA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.036, 0.04, 0.036] }, pos: [0.09, 0.03, 0.2], color: AMARILLO, espejo: true, contorno: 0.6 },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.09, 0.02, 0.2], a: [0.095, -0.19, 0.21], r: 0.034 }, color: ROSA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.05, 0.03, 0.075] }, pos: [0.1, -0.215, 0.24], color: ROSA, espejo: true },
  ],
} satisfies Descripcion;
