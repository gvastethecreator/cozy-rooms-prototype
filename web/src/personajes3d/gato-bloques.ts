// Gato Bloques: cuatro cubos grises apilados, cada uno con su carita de gato (ojos redondos, de estrella, felices y
// redondos otra vez). Hoja: assets/personajes/gato-bloques/fuente.webp. Cadera en el origen. La pila va en el torso y
// el cubo de arriba es la cabeza, que se ladea al escuchar. Un solo lienzo pinta las cuatro caras: la del cubo de
// arriba es una ventana aparte, en la cabeza. Al dormirse casi no se inclina (`ausente`), para que la pila no se caiga.
import type { Descripcion, Pieza } from './armador';
import { emo, type Expresion } from './cara';

const GRIS = '#83848a', ROSA = '#f28a9e', TINTA = '#141418';
const ALTO = 0.2, HUECO = 0.014, ANCHO = 0.42, FONDO = 0.3;
const PISOS = [0, 1, 2, 3].map(i => 0.005 + ALTO / 2 + i * (ALTO + HUECO)); // centro de cada cubo, de abajo arriba
const ALTO_CARA = 4 * ALTO + 3 * HUECO;

type Ojo = 'redondo' | 'estrella' | 'feliz';
const OJOS: Ojo[] = ['redondo', 'estrella', 'feliz', 'redondo']; // de arriba abajo, como en la hoja

function estrella(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath(); g.fill();
}

/** Una carita por cubo: ojos según el piso, naricita rosa, boca en «w» y bigotes; al hablar, todas abren la boca. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente', escucha = e.estado === 'escucha';
  const hc = (ALTO / ALTO_CARA) * h, paso = ((ALTO + HUECO) / ALTO_CARA) * h;
  g.lineCap = g.lineJoin = 'round';
  const alegre = emo(e, 'alegre') > 0.5, sorpresa = emo(e, 'sorpresa');
  OJOS.forEach((t0, i) => {
    const tipo: Ojo = alegre ? 'feliz' : sorpresa > 0.5 ? 'redondo' : t0;
    const y0 = i * paso, oy = y0 + hc * 0.42, r = w * 0.115, mx = e.mirada * r * 0.3;
    // Una sola cara por piso que parpadea a destiempo, para que la pila no se vea sincronizada.
    const cierra = dormido || e.parpado > 0.92 || (i === 1 && e.parpado > 0.6);
    g.strokeStyle = TINTA; g.lineWidth = w * 0.045;
    for (const l of [-1, 1]) {
      const cx = w / 2 + l * w * 0.26;
      if (e.chico && !cierra && (tipo !== 'feliz' || escucha)) {
        // A tamaño de sala: dos puntos negros con brillo, sin blanco ni contorno (el contorno los volvía manchas).
        g.fillStyle = TINTA; g.beginPath(); g.ellipse(cx + mx, oy, r * 0.8, r * 0.9, 0, 0, Math.PI * 2); g.fill();
        continue;
      }
      if (cierra || tipo === 'feliz' && !escucha) {
        // Cerrado: arco hacia abajo; feliz: arco hacia arriba («^»).
        g.beginPath();
        if (tipo === 'feliz' && !cierra) g.arc(cx, oy + r * 0.5, r * 0.85, Math.PI * 1.15, Math.PI * 1.85);
        else g.arc(cx, oy - r * 0.3, r * 0.85, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#fbfbf3';
      g.beginPath(); g.ellipse(cx, oy, r, r * 1.05, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = TINTA;
      if (tipo === 'estrella' && !escucha) {
        g.beginPath(); g.arc(cx + mx, oy, r * 0.72, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; estrella(g, cx + mx, oy, r * 0.5);
      } else {
        g.beginPath(); g.arc(cx + mx, oy + r * 0.05, r * 0.62, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + mx + r * 0.22, oy - r * 0.22, r * 0.2, 0, Math.PI * 2); g.fill();
      }
      // Escucha: párpado a media asta, la cara de gato que no se impresiona.
      const p = escucha ? Math.max(0.45, e.parpado) : e.parpado;
      if (p > 0.02) {
        const borde = oy - r * 1.05 + 2.1 * r * p;
        g.fillStyle = GRIS; g.fillRect(cx - r - 2, oy - r * 1.05 - 2, r * 2 + 4, borde - (oy - r * 1.05) + 2);
        g.beginPath(); g.moveTo(cx - r * 1.1, borde); g.lineTo(cx + r * 1.1, borde); g.stroke();
      }
      g.beginPath(); g.ellipse(cx, oy, r, r * 1.05, 0, 0, Math.PI * 2); g.stroke();
    }
    // Nariz, boca y bigotes.
    const ny = y0 + hc * 0.66, s = w * 0.04;
    g.fillStyle = ROSA; g.beginPath(); g.moveTo(w / 2 - s, ny - s * 0.6); g.lineTo(w / 2 + s, ny - s * 0.6); g.lineTo(w / 2, ny + s * 0.5); g.fill();
    g.strokeStyle = TINTA; g.lineWidth = w * 0.035;
    const boca = Math.max(e.boca, 0.6 * sorpresa);
    if (boca > 0.05 && !dormido) {
      const a = hc * (0.08 + 0.14 * boca);
      g.fillStyle = '#c8475e'; g.beginPath(); g.ellipse(w / 2, ny + s * 0.6 + a * 0.6, w * 0.08, a, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (!e.chico) {
      const m = w * 0.055;
      g.beginPath(); g.arc(w / 2 - m / 2, ny + s * 0.5, m / 2, 0.1, Math.PI - 0.1); g.arc(w / 2 + m / 2, ny + s * 0.5, m / 2, 0.1, Math.PI - 0.1); g.stroke();
    }
    g.lineWidth = w * 0.02; g.strokeStyle = '#44444a';
    if (!e.chico) for (const l of [-1, 1]) for (const dy of [-0.05, 0.03]) {
      g.beginPath(); g.moveTo(w / 2 + l * w * 0.36, ny + dy * hc); g.lineTo(w / 2 + l * w * 0.49, ny + dy * hc * 1.6); g.stroke();
    }
  });
}

const cubo = (y: number, i: number): Pieza => ({ en: i === 3 ? 'cabeza' : 'torso', forma: { tipo: 'caja', t: [ANCHO, ALTO, FONDO], radio: 0.035 }, pos: [0, y, 0], color: GRIS });
const dedos = (x: number, y: number, z: number): Pieza[] => [0.022, 0, -0.022].map((dx): Pieza => ({
  en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y, z + 0.015], a: [x + dx * 1.1, y - 0.03, z + 0.04], r: 0.014 }, color: GRIS, espejo: true, contorno: 0.5,
}));

export default {
  familia: 'objeto', temple: 'lento',
  talla: 1.12,
  caracter: {
    giroMax: 1.6, ritmo: 1.3, respira: 0.012, manos: 'mano',
    ausente: { inclina: 0.03, cabeceo: 0.12 },
    escucha: { ladeo: 0.07, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // La pila se tambalea: se mece de lado a lado y se acomoda.
    gestoPropio: {
      duracion: 1.6,
      mover(u, p) {
        const k = Math.sin(u * Math.PI * 4) * (1 - u);
        p.lado += 0.07 * k; p.mirada += k;
      },
    },
  },
  cara: {
    en: 'torso', pos: [0, 0.005 + ALTO_CARA / 2, FONDO / 2 + 0.002], t: [ANCHO - 0.04, ALTO_CARA], pintar: cara,
    ventanas: [
      { en: 'torso', pos: [0, 0.005 + (3 * ALTO + 2.5 * HUECO) / 2, FONDO / 2 + 0.002], t: [ANCHO - 0.04, 3 * ALTO + 2.5 * HUECO] },
      { en: 'cabeza', pos: [0, PISOS[3], FONDO / 2 + 0.002], t: [ANCHO - 0.04, ALTO + HUECO] },
    ],
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0, 0] },
    cabeza: { padre: 'torso', en: [0, PISOS[3] - ALTO / 2, 0] },
    brazoI: { padre: 'torso', en: [0.21, 0.15, 0.02], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.265, 0.07, 0.08], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.14, 0.03, 0.2], espejo: true },
    piernaI: { padre: null, en: [0.1, 0.02, 0.2], espejo: true },
  },
  piezas: [
    ...PISOS.map(cubo),

    // Bracitos que salen del cubo de abajo y apoyan las manos en las rodillas.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.2, 0.15, 0.02], a: [0.265, 0.07, 0.08], r: 0.034 }, color: GRIS, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.265, 0.07, 0.08], a: [0.14, 0.03, 0.2], r: 0.032 }, color: GRIS, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.034, 0.048] }, pos: [0.135, 0.03, 0.215], color: GRIS, espejo: true },
    ...dedos(0.135, 0.025, 0.225),

    // Patitas cortas y redondas. Los muslos van en la raíz.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.04, 0.02], a: [0.1, 0.02, 0.2], r: 0.05 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.1, 0.02, 0.2], a: [0.1, -0.2, 0.21], r: 0.046 }, color: GRIS, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.052, 0.034, 0.065] }, pos: [0.1, -0.23, 0.235], color: GRIS, espejo: true },
  ],
} satisfies Descripcion;
