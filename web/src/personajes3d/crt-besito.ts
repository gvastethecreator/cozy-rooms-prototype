// CRT Besito: monitor CRT beige con piernas y brazos de dibujo animado (guantes y zapatillas). En la pantalla
// oscura hay dos puntitos de ojos y unos labios rosas enormes que salen de la pantalla, en 3D.
// Hoja: assets/personajes/crt-besito/fuente.webp. Cadera en el origen. `televisor` lo usa también crt-carita.
import type { Cadena, Descripcion, Junta, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';
import { envolvente } from './animacion';

const NEGRO = '#1b1b20', BLANCO = '#f6f4ee', LABIO = '#f2748e', LABIO_SOMBRA = '#d9566f', TINTA = '#141418';

/** Guante de dibujo animado apoyado en la rodilla: palma, puño, tres dedos y pulgar. */
const guante = (x: number, y: number, z: number): Pieza[] => [
  { en: 'manoI', forma: { tipo: 'toro', R: 0.03, r: 0.014 }, pos: [x + 0.01, y + 0.03, z - 0.035], rot: [70, 0, 0], color: BLANCO, espejo: true, contorno: 0.6 },
  { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.052, 0.04, 0.056] }, pos: [x, y, z], color: BLANCO, espejo: true },
  ...[0.028, 0, -0.028].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [x + dx, y - 0.005, z + 0.03], a: [x + dx * 1.15, y - 0.04, z + 0.06], r: 0.019 }, color: BLANCO, espejo: true, contorno: 0.6 })),
  { en: 'manoI', forma: { tipo: 'capsula', de: [x - 0.045, y + 0.005, z + 0.0], a: [x - 0.06, y - 0.01, z + 0.03], r: 0.017 }, color: BLANCO, espejo: true, contorno: 0.6 },
];

/** Zapatilla negra con suela, puntera y tres tiras blancas, colgada de la rodilla. */
const zapatilla = (x: number, y: number, z: number): Pieza[] => [
  { en: 'piernaI', forma: { tipo: 'cilindro', r: [0.04, 0.042], h: 0.022 }, pos: [x, y + 0.035, z - 0.01], color: BLANCO, espejo: true, contorno: 0.5 },
  { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.056, 0.046, 0.095] }, pos: [x, y, z + 0.03], color: NEGRO, espejo: true },
  { en: 'piernaI', forma: { tipo: 'caja', t: [0.122, 0.026, 0.215], radio: 0.012 }, pos: [x, y - 0.038, z + 0.035], color: BLANCO, espejo: true },
  { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.05, 0.028, 0.04] }, pos: [x, y - 0.02, z + 0.1], color: BLANCO, espejo: true, contorno: 0.5 },
  ...[0, 1, 2].map((k): Pieza => ({ en: 'piernaI', forma: { tipo: 'caja', t: [0.006, 0.05, 0.011], radio: 0 }, pos: [x + 0.056, y + 0.002, z + 0.005 + k * 0.024], rot: [-30, 0, 0], color: BLANCO, espejo: true, contorno: 0 })),
];

export type Tele = { caja: string; sombra: string; ancho: number; alto: number };

/**
 * El cuerpo común de los CRT: el monitor es la cabeza (pantalla adelante, tubo que se angosta atrás), con un
 * tallo negro hasta la cadera, brazos de caño que salen de abajo del monitor, guantes y zapatillas.
 */
export function televisor(t: Tele): { articulaciones: Record<string, Junta>; piezas: Pieza[]; cable: Cadena } {
  const fy = 0.22 + t.alto / 2, x = t.ancho / 2;
  return {
    articulaciones: {
      torso: { padre: null, en: [0, 0, 0] },
      cabeza: { padre: 'torso', en: [0, 0.2, 0.02] },
      brazoI: { padre: 'cabeza', en: [x - 0.07, 0.22, 0.12], espejo: true },
      antebrazoI: { padre: 'brazoI', en: [x - 0.03, 0.13, 0.16], espejo: true },
      manoI: { padre: 'antebrazoI', en: [0.18, 0.085, 0.235], espejo: true },
      piernaI: { padre: null, en: [0.16, 0.05, 0.22], espejo: true },
    },
    cable: { nombre: 'cable', en: 'cabeza', puntos: [[0, 0.34, -0.3], [0, 0.3, -0.34], [0, 0.18, -0.34], [0, 0.05, -0.28]], r: [0.013, 0.013], color: NEGRO, contorno: 0.6, mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 1.6 } },
    piezas: [
      // Cadera y tallo negro que entra por abajo del monitor.
      { en: 'torso', forma: { tipo: 'capsula', de: [0.085, 0.04, 0], a: [-0.085, 0.04, 0], r: 0.045 }, color: NEGRO },
      { en: 'torso', forma: { tipo: 'capsula', de: [0.06, 0.04, 0], a: [0.05, 0.24, 0.02], r: 0.04 }, color: NEGRO, espejo: true },

      // Monitor: marco de adelante, tubo que se angosta hacia atrás y el hueco de la pantalla.
      { en: 'cabeza', forma: { tipo: 'caja', t: [t.ancho, t.alto, 0.19], radio: 0.05 }, pos: [0, fy, 0.165], color: t.caja },
      { en: 'cabeza', forma: { tipo: 'extrusion', contorno: [[-0.09, 0.25], [0.27, 0.32], [0.27, fy + t.alto * 0.1], [-0.09, fy + t.alto / 2 - 0.045]], prof: t.ancho - 0.17, bisel: 0.03 }, rot: [0, 90, 0], color: t.caja },
      { en: 'cabeza', forma: { tipo: 'caja', t: [t.ancho - 0.075, t.alto - 0.1, 0.02], radio: 0.012 }, pos: [0, fy + 0.02, 0.256], color: t.sombra, contorno: 0.5 },

      // Brazos de caño negro con guantes en las rodillas.
      { en: 'brazoI', forma: { tipo: 'capsula', de: [x - 0.07, 0.22, 0.12], a: [x - 0.03, 0.13, 0.16], r: 0.026 }, color: NEGRO, espejo: true },
      { en: 'antebrazoI', forma: { tipo: 'capsula', de: [x - 0.03, 0.13, 0.16], a: [0.18, 0.085, 0.235], r: 0.025 }, color: NEGRO, espejo: true },
      ...guante(0.175, 0.085, 0.255),

      // Piernas: los muslos van en la raíz; la rodilla, la canilla y la zapatilla cuelgan de piernaI.
      { en: 'raiz', forma: { tipo: 'capsula', de: [0.07, 0.04, 0], a: [0.16, 0.05, 0.22], r: 0.042 }, color: NEGRO, espejo: true },
      { en: 'piernaI', forma: { tipo: 'capsula', de: [0.16, 0.05, 0.22], a: [0.16, -0.2, 0.235], r: 0.037 }, color: NEGRO, espejo: true },
      ...zapatilla(0.16, -0.245, 0.24),
    ],
  };
}

const CAJA = '#cbc1aa', SOMBRA = '#ada18a';
const TELE = televisor({ caja: CAJA, sombra: SOMBRA, ancho: 0.58, alto: 0.5 });
const BOCA_Y = 0.405, LABIO_Z = 0.282, CORAZON: V3 = [0, BOCA_Y, 0.25];
const CORAZON_FORMA: [number, number][] = [[0, -0.05], [-0.045, -0.005], [-0.05, 0.025], [-0.035, 0.045], [-0.015, 0.047], [0, 0.032], [0.015, 0.047], [0.035, 0.045], [0.05, 0.025], [0.045, -0.005]].map(([x, y]) => [x * 1.6, y * 1.6]);

/**
 * Pantalla gris pizarra con dos puntitos de ojos. Los labios son 3D; al hablar se pinta la boca oscura detrás.
 * Párpados rectos al escuchar y arcos al dormir o mientras tira un beso (`propio`); el corazón es 3D.
 */
function pantalla(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente', beso = e.propio > 0;
  const fondo = g.createRadialGradient(w / 2, h * 0.45, 6, w / 2, h / 2, w * 0.7);
  fondo.addColorStop(0, dormido ? '#3a4049' : '#5f6875'); fondo.addColorStop(1, dormido ? '#23272e' : '#3f4650');
  g.fillStyle = fondo; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.1)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(w * 0.3, h * 0.2, w * 0.2, h * 0.08, -0.4, 0, Math.PI * 2); g.fill();
  g.lineCap = 'round'; g.strokeStyle = g.fillStyle = TINTA;
  // Alegre: los puntitos en «^ ^» y los cachetes rosas; de sorpresa, los puntitos grandes.
  const alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
  const ox = w * 0.115, oy = h * 0.3, r = w * 0.038 * (1 + 0.35 * sorpresa), mx = e.mirada * r * 0.8;
  if (alegre > 0.05 && !dormido) {
    g.fillStyle = 'rgba(255,120,150,' + (0.55 * alegre).toFixed(2) + ')';
    for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * ox * 1.45, oy + r * 2.2, r * 1.3, r * 0.75, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * ox + mx;
    g.lineWidth = w * 0.03; g.fillStyle = TINTA; g.beginPath();
    if (alegre > 0.45 && !dormido && !beso) { g.arc(cx, oy + r * 0.45, r * 1.05, Math.PI + 0.25, -0.25); g.stroke(); continue; }
    if (dormido || e.parpado * (1 - sorpresa) > 0.85 || beso) { g.arc(cx, oy - r * 0.5, r * 1.1, 0.2, Math.PI - 0.2); g.stroke(); continue; }
    const p = Math.min(0.7, e.parpado) * (1 - sorpresa);
    g.ellipse(cx, oy, r * 0.85, r * 1.05, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + r * 0.3, oy - r * 0.4, r * 0.3, 0, Math.PI * 2); g.fill();
    if (p > 0.15) {
      // Párpado recto, del color de la pantalla, con su línea: la mirada de «ajá» de la hoja.
      const borde = oy - r * 1.05 + 2 * r * 1.05 * p;
      g.fillStyle = '#58616d'; g.fillRect(cx - r * 1.3, oy - r * 1.4, r * 2.6, borde - oy + r * 1.4);
      g.beginPath(); g.moveTo(cx - r * 1.5, borde + l * r * 0.1); g.lineTo(cx + r * 1.5, borde - l * r * 0.1); g.stroke();
    }
  }
  // Boca abierta: el hueco oscuro, los dientes y la lengua entre los labios 3D.
  const by = h * 0.73;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.06 + e.boca * 0.1), ancho = w * 0.15;
    g.fillStyle = '#4a0f1c'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.2, ancho, alto, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff8ee'; g.fillRect(w / 2 - ancho * 0.6, by - alto * 0.75, ancho * 1.2, alto * 0.35);
    g.fillStyle = '#ff8aa0'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.85, ancho * 0.6, alto * 0.4, 0, 0, Math.PI * 2); g.fill();
  }
  if (dormido) {
    g.fillStyle = '#9aa4b0'; g.font = `bold ${Math.round(w * 0.11)}px monospace`;
    const k = e.t % 3;
    g.fillText('z', w * 0.74 + k * 4, h * 0.3 - k * 6);
  }
}

export default {
  familia: 'objeto',
  caracter: {
    giroMax: 0.85, ritmo: 1.3, respira: 0.01, manos: 'mano', apertura: 0.32,
    escucha: { ladeo: 0.05, parpado: 0.5, ceja: 0 },
    reposo: { parpado: 0, ceja: 0 },
    // Tira un beso: se inclina, cierra los ojos, frunce los labios y sale un corazón que sube y crece (`propio`).
    gestoPropio: {
      duracion: 1.8,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.8, 1);
        p.inclina += 0.08 * e; p.cabeceo += 0.12 * e * (u < 0.45 ? 1 : -0.6); p.ladeo += 0.12 * e;
        p.boca = Math.max(p.boca, u > 0.35 && u < 0.5 ? 0.3 : 0);
        if (e > 0.3) p.propio = Math.max(p.propio, 0.02 + 0.98 * Math.min(1, Math.max(0, (u - 0.3) / 0.6)));
        p.brazo[0].adelante += 0.5 * e; p.brazo[0].alza += 0.4 * e;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.495, 0.268], t: [0.47, 0.37], emisiva: true, pintar: pantalla },
  articulaciones: {
    ...TELE.articulaciones, mandibula: { padre: 'cabeza', en: [0, BOCA_Y, 0.08] },
    // El corazón del beso: nace adentro del televisor, a la altura de los labios, y sale subiendo hacia su izquierda.
    corazon: { padre: 'cabeza', en: CORAZON, sigue: { canal: 'propio', de: [0, 0, 0], mueve: [0.12, 0.3, 0.12] } },
  },
  cadenas: [TELE.cable],
  piezas: [
    ...TELE.piezas,
    // Labios rosas que salen de la pantalla: arriba dos lóbulos (en la cabeza), abajo el labio que baja al hablar.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.074, 0.033, 0.034] }, pos: [0.046, BOCA_Y + 0.017, LABIO_Z], rot: [0, 0, -12], color: LABIO, espejo: true, contorno: 0.7 },
    { en: 'corazon', forma: { tipo: 'extrusion', contorno: CORAZON_FORMA, prof: 0.02, bisel: 0.006 }, pos: CORAZON, color: '#ff6f96', contorno: 0.6 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.108, 0.038, 0.04] }, pos: [0, BOCA_Y - 0.03, LABIO_Z + 0.002], color: LABIO, contorno: 0.7 },
    { en: 'mandibula', forma: { tipo: 'elipsoide', r: [0.04, 0.008, 0.01] }, pos: [-0.025, BOCA_Y - 0.018, LABIO_Z + 0.036], color: '#ffc4d0', contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.1, 0.012, 0.024] }, pos: [0, BOCA_Y - 0.004, LABIO_Z - 0.004], color: LABIO_SOMBRA, contorno: 0 },
    // Ranura beige en el marco, abajo a su izquierda.
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.075, 0.018, 0.01], radio: 0.004 }, pos: [0.2, 0.245, 0.259], color: SOMBRA, contorno: 0.5 },
    // Atrás: dos filas de rendijas y la ficha del cable.
    ...[0.5, 0.42].flatMap(y => Array.from({ length: 8 }, (_, i): Pieza => ({ en: 'cabeza', forma: { tipo: 'caja', t: [0.013, 0.055, 0.01], radio: 0 }, pos: [-0.12 + i * 0.034, y - 0.03, -0.304] as V3, color: '#2a2420', contorno: 0 }))),
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.11, 0.055, 0.025], radio: 0.008 }, pos: [0, 0.345, -0.295], color: SOMBRA, contorno: 0.5 },
  ],
} satisfies Descripcion;
