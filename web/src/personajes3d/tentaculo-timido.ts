// Tentáculo Tímido: pulpito verde agua de cabeza enorme, ojos grandes y llorosos, cachetes rosados. Brazos,
// piernas y dos tentáculos extra a los costados, todos con ventosas. Hoja: assets/personajes/tentaculo-timido/fuente.webp.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { pintarCara, type EstiloCara, type Expresion, type Ojo } from './cara';

const VERDE = '#8fdea6', VENTOSA = '#5bb27a', TINTA = '#141418';
const R = 0.25, CY = 0.46;

const ESTILO: EstiloCara = {
  piel: VERDE, trazo: 0.035,
  ojos: { x: 0.205, y: 0.47, r: [0.175, 0.2], pupila: 0.78 },
  cejas: { y: 0.1, largo: 0.13, grosor: 0.03, angulo: -0.35 },
  boca: { y: 0.82, ancho: 0.11, sonrisa: 0.7, interior: '#8a2436', lengua: '#ff8fa3' },
  mejillas: { x: 0.37, y: 0.74, r: 0.08, color: '#ff9db0' },
};

/** Ojos de la hoja: pupila enorme con lágrima celeste abajo y dos brillos. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  pintarCara(ESTILO, g, w, h, e);
  if (e.estado === 'ausente' || e.parpado > 0.6) return;
  const o = ESTILO.ojos as Ojo;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * o.x * w, cy = o.y * h, rx = o.r[0] * w, ry = o.r[1] * w, px = cx + e.mirada * rx * 0.35;
    g.save(); g.beginPath(); g.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#6fd6d0';
    g.beginPath(); g.ellipse(px, cy + ry * 0.75, rx * 0.7, ry * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(px - rx * 0.3, cy - ry * 0.3, rx * 0.21, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(px + rx * 0.28, cy + ry * 0.15, rx * 0.12, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = TINTA; g.lineWidth = Math.max(2, w * 0.035);
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }
}

/** Ventosas: puntitos más oscuros a lo largo de un tramo, sin contorno. */
const ventosas = (en: string, de: V3, a: V3, n: number, dz = 0.03): Pieza[] => Array.from({ length: n }, (_, i): Pieza => {
  const k = (i + 0.5) / n;
  return { en, forma: { tipo: 'elipsoide', r: [0.013, 0.016, 0.008], seg: [6, 4] }, pos: [de[0] + (a[0] - de[0]) * k, de[1] + (a[1] - de[1]) * k, de[2] + (a[2] - de[2]) * k + dz], color: VENTOSA, espejo: true, contorno: 0 };
});

export default {
  familia: 'tentaculos', temple: 'timido',
  caracter: {
    giroMax: 0.6, ritmo: 1.6, respira: 0.025, manos: 'mano',
    escucha: { ladeo: 0.15, parpado: 0.42, ceja: 0.2 },
    reposo: { parpado: 0.04, ceja: 0.4 },
    // Vergüenza: se tapa media cara con un tentáculo, baja la cabeza y mira para otro lado.
    gestoPropio: {
      duracion: 2.2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.25, 0.75, 1);
        p.brazo[0].alza += 0.4 * e; p.brazo[0].adelante += 1.5 * e; p.brazo[0].codo += 1.3 * e;
        p.cabeceo += 0.2 * e; p.ladeo -= 0.12 * e; p.mirada -= 0.9 * e; p.parpado = Math.max(p.parpado, 0.3 * e);
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.485, 0.2], t: [0.48, 0.36], sobre: { centro: [0, CY, 0], r: [R, R, R] }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.24, 0] },
    brazoI: { padre: 'torso', en: [0.12, 0.19, 0.03], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.19, 0.11, 0.13], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.11, 0.08, 0.23], espejo: true },
    piernaI: { padre: null, en: [0.085, 0.04, 0.22], espejo: true },
  },
  cadenas: [
    // Dos tentáculos extra enrulados a los costados de la cadera, que se mecen solos.
    { nombre: 'lateral', en: 'torso', espejo: true, puntos: [[0.12, 0.08, -0.01], [0.21, 0.06, 0.0], [0.26, 0.1, 0.02], [0.24, 0.155, 0.04]], r: [0.046, 0.018], color: VERDE, mueve: { tipo: 'ondula', amplitud: 0.22, ritmo: 1.7 } },
  ],
  piezas: [
    // Cabeza enorme sobre un cuerpito redondo con colita atrás.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [R, R * 0.98, R], seg: [26, 18] }, pos: [0, CY, 0], color: VERDE },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.155, 0.15, 0.13] }, pos: [0, 0.14, 0], color: VERDE },
    { en: 'torso', forma: { tipo: 'elipsoide', r: [0.07, 0.07, 0.05] }, pos: [0.055, 0.08, -0.095], color: VERDE, espejo: true, contorno: 0.6 },
    { en: 'lateralI.1', forma: { tipo: 'elipsoide', r: [0.012, 0.014, 0.008], seg: [6, 4] }, pos: [0.22, 0.06, 0.045], color: VENTOSA, espejo: true, contorno: 0 },
    { en: 'lateralI.2', forma: { tipo: 'elipsoide', r: [0.011, 0.012, 0.008], seg: [6, 4] }, pos: [0.265, 0.115, 0.06], color: VENTOSA, espejo: true, contorno: 0 },

    // Brazos-tentáculo cortos, con la puntita enrulada sobre la rodilla.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.12, 0.19, 0.03], a: [0.19, 0.11, 0.13], r: 0.044 }, color: VERDE, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.19, 0.11, 0.13], a: [0.11, 0.08, 0.23], r: 0.042 }, color: VERDE, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.058, 0.042, 0.056] }, pos: [0.105, 0.08, 0.25], color: VERDE, espejo: true },
    { en: 'manoI', forma: { tipo: 'tubo', puntos: [[0.11, 0.075, 0.285], [0.12, 0.045, 0.305], [0.11, 0.03, 0.285]], r: 0.019 }, color: VERDE, espejo: true, contorno: 0.6 },

    // Piernas-tentáculo con ventosas al frente y la punta que se enrula hacia afuera.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.075, 0.06, 0.03], a: [0.085, 0.04, 0.22], r: 0.066 }, color: VERDE, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.085, 0.04, 0.22], a: [0.09, -0.19, 0.23], r: 0.06, r2: 0.045 }, color: VERDE, espejo: true },
    { en: 'piernaI', forma: { tipo: 'tubo', puntos: [[0.09, -0.19, 0.23], [0.105, -0.24, 0.26], [0.145, -0.245, 0.29], [0.16, -0.215, 0.29]], r: 0.036 }, color: VERDE, espejo: true },
    ...ventosas('piernaI', [0.105, 0.02, 0.22], [0.105, -0.17, 0.23], 3, 0.05),
    ...ventosas('piernaI', [0.068, 0.0, 0.22], [0.068, -0.15, 0.23], 2, 0.05),
    ...ventosas('raiz', [0.14, 0.09, 0.09], [0.145, 0.075, 0.19], 2, 0.0),
  ],
} satisfies Descripcion;
