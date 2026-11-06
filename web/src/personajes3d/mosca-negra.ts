// Mosca Negra: bola negra y peluda (muchos bultitos) con alas grises arriba, cara de cansancio con párpados
// pesados y ojeras, dos bracitos sobre las rodillas y cuatro patas finas de araña. Cuando se levanta, vuela.
// Hoja: assets/personajes/mosca-negra/fuente.webp. La bola es cabeza y cuerpo a la vez; cadera en el origen.
import type { Descripcion, Pieza, V3 } from './armador';
import { emo, type Expresion } from './cara';
import { envolvente } from './animacion';

const NEGRO = '#2a2a30', PELO = '#393941', PATA = '#2b2b31', PIEL = '#33333a', PARPADO = '#4a4a54', ALA = '#d3d9de', TINTA = '#0b0b0e';
/**
 * Sentada, la bola va ALZA más arriba del asiento, sobre sus patas: si no, la cara queda debajo del borde de la mesa
 * del bar y el primer plano no la ve. La talla compensa la altura extra (0,777 era la coronilla sin alzar: la punta
 * de las alas), así el tamaño no cambia.
 */
const ALZA = 0.16, TALLA = 1 + ALZA / 0.777;
const CENTRO: V3 = [0, 0.33 + ALZA, 0], R: V3 = [0.35, 0.31, 0.32];

/** Bultitos del pelo repartidos sobre la bola (espiral de Fibonacci), menos donde va la cara. */
const PELUSA: Pieza[] = Array.from({ length: 96 }, (_, i): Pieza | null => {
  const y = 1 - (2 * (i + 0.5)) / 96, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
  const d = new Array(3) as V3;
  d[0] = Math.cos(a) * rr; d[1] = y; d[2] = Math.sin(a) * rr;
  if (d[2] > 0.42 && d[1] < 0.6 && d[1] > -0.7 && Math.abs(d[0]) < 0.8) return null; // la cara queda lisa
  const t = 0.055 + ((i * 37) % 7) * 0.004;
  return { en: 'cabeza', forma: { tipo: 'elipsoide', r: [t, t * 0.9, t], seg: [8, 6] }, pos: [CENTRO[0] + d[0] * R[0] * 0.97, CENTRO[1] + d[1] * R[1] * 0.97, CENTRO[2] + d[2] * R[2] * 0.97], color: i % 3 ? PELO : NEGRO, contorno: 0.8 };
}).filter((p): p is Pieza => p !== null);

/** Cara de cansancio: ojos medio tapados por párpados grises, ojeras, la nariz en dos puntos y la boca chiquita. */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente', escucha = e.estado === 'escucha';
  g.fillStyle = PIEL; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.49, h * 0.49, 0, 0, Math.PI * 2); g.fill();
  g.lineCap = g.lineJoin = 'round';
  const sorpresa = emo(e, 'sorpresa'), alegre = emo(e, 'alegre');
  // A tamaño de sala, ojos más grandes y abiertos, sin ojeras ni contornos: blanco con pupila sobre el negro.
  const k = (e.chico ? 1.2 : 1) * (1 + 0.2 * sorpresa), rx = w * 0.19 * k, ry = w * 0.12 * k * (e.chico ? 1.15 : 1), oy = h * 0.4;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.225;
    // Ojera.
    g.strokeStyle = '#18181c'; g.lineWidth = w * 0.02;
    if (!e.chico) { g.beginPath(); g.ellipse(cx, oy + ry * 0.35, rx * 1.05, ry * 1.15, 0, 0.35, Math.PI - 0.35); g.stroke(); }
    const p = dormido ? 1 : Math.min(1, Math.max(e.parpado, (e.chico ? 0.25 : 0.45) * (1 - sorpresa)));
    g.save(); g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#f2efe6'; g.fillRect(cx - rx, oy - ry, rx * 2, ry * 2);
    const px = cx + (e.mirada * 0.4 + (escucha ? 0.35 : -l * 0.05)) * rx, pr = ry * 0.5;
    g.fillStyle = TINTA; g.beginPath(); g.arc(px, oy + ry * 0.25, pr, 0, Math.PI * 2); g.fill();
    if (!e.chico) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.4, oy, pr * 0.3, 0, Math.PI * 2); g.fill(); }
    // Párpado pesado, redondo, con un brillo.
    const borde = oy - ry + 2 * ry * p;
    g.fillStyle = PARPADO; g.beginPath(); g.moveTo(cx - rx - 2, oy - ry - 2); g.lineTo(cx + rx + 2, oy - ry - 2);
    g.lineTo(cx + rx + 2, borde - ry * 0.2); g.quadraticCurveTo(cx, borde + ry * 0.25, cx - rx - 2, borde - ry * 0.2); g.fill();
    if (e.chico) { g.restore(); continue; }
    g.strokeStyle = TINTA; g.lineWidth = w * 0.022; g.beginPath(); g.moveTo(cx - rx, borde - ry * 0.2); g.quadraticCurveTo(cx, borde + ry * 0.25, cx + rx, borde - ry * 0.2); g.stroke();
    g.restore();
    g.strokeStyle = TINTA; g.lineWidth = w * 0.022; g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#6a6a76'; g.lineWidth = w * 0.012; g.beginPath(); g.ellipse(cx, oy - ry * 0.3, rx * 0.8, ry * 0.5, 0, Math.PI + 0.5, -0.5); g.stroke();
  }
  g.fillStyle = TINTA;
  for (const l of [-1, 1]) { g.beginPath(); g.arc(w / 2 + l * w * 0.035, h * 0.6, w * 0.012, 0, Math.PI * 2); g.fill(); }
  const by = h * 0.78, m = w * 0.07;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.022; g.beginPath();
  const boca = Math.max(e.boca, 0.5 * sorpresa);
  if (boca > 0.05 && !dormido) {
    const alto = h * (0.05 + boca * 0.13), ancho = m * (1.1 + boca * 0.3);
    g.fillStyle = '#5a1a24'; g.ellipse(w / 2, by + alto * 0.3, ancho, alto, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#c86a78'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.9, ancho * 0.6, alto * 0.4, 0, 0, Math.PI * 2); g.fill();
  } else if (escucha || alegre > 0.3) { g.moveTo(w / 2 - m, by); g.quadraticCurveTo(w / 2, by + h * 0.05, w / 2 + m, by - h * 0.01); g.stroke(); }
  else { const k = dormido ? 0.6 : 1; g.moveTo(w / 2 - m * k, by + h * 0.01); g.quadraticCurveTo(w / 2, by - h * 0.025, w / 2 + m * k, by + h * 0.01); g.stroke(); }
}

/** Ala: una hoja gris con nervaduras, que sale de la espalda hacia arriba, afuera y atrás. */
const RAIZ_ALA: V3 = [0.05, 0.5 + ALZA, -0.25], GIRO_ALA: V3 = [0, 20, 40];
const ALA_D: V3 = [0.27, 0.24, -0.1];

/** Pata fina en dos tramos. */
const pata = (en: string, de: V3, rodilla: V3, a: V3): Pieza[] => [
  { en, forma: { tipo: 'capsula', de, a: rodilla, r: 0.022 }, color: PATA, espejo: true },
  { en, forma: { tipo: 'capsula', de: rodilla, a, r: 0.019 }, color: PATA, espejo: true },
];

export default {
  familia: 'vuela', temple: 'lento', talla: TALLA,
  anda: 'flota',
  caracter: {
    giroMax: 0.6, ritmo: 0.9, respira: 0.02, manos: 'mano',
    escucha: { ladeo: 0.08, parpado: 0.55, ceja: 0 },
    reposo: { parpado: 0.5, ceja: 0 },
    // Bosteza: abre la boca de a poco, echa la cabeza atrás, cierra los ojos y estira los brazos.
    gestoPropio: {
      duracion: 2.6,
      mover(u, p) {
        const e = envolvente(u, 0, 0.35, 0.7, 1);
        p.boca = Math.max(p.boca, e); p.parpado = Math.max(p.parpado, 0.95 * e);
        p.cabeceo -= 0.14 * e; p.inclina -= 0.05 * e; p.respira += 0.03 * e;
        for (const b of p.brazo) { b.alza += 0.6 * e; b.codo -= 0.4 * e; }
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.31 + ALZA, 0.3], t: [0.54, 0.34], sobre: { centro: CENTRO, r: R }, pintar: cara },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02 + ALZA, 0] },
    cabeza: { padre: 'torso', en: [0, 0.05 + ALZA, 0] },
    brazoI: { padre: 'cabeza', en: [0.28, 0.14 + ALZA, 0.12], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.34, 0.06 + ALZA * 0.5, 0.22], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.16, 0.04, 0.31], espejo: true },
    piernaI: { padre: null, en: [0.14, 0.02, 0.3], espejo: true },
  },
  cadenas: [
    { nombre: 'ala', en: 'cabeza', espejo: true, puntos: [RAIZ_ALA, [RAIZ_ALA[0] + ALA_D[0] / 2, RAIZ_ALA[1] + ALA_D[1] / 2, RAIZ_ALA[2] + ALA_D[2] / 2], [RAIZ_ALA[0] + ALA_D[0], RAIZ_ALA[1] + ALA_D[1], RAIZ_ALA[2] + ALA_D[2]]], mueve: { tipo: 'aletea', amplitud: 0.06, ritmo: 7 } },
  ],
  piezas: [
    // La bola peluda: un núcleo y los bultitos.
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: R, seg: [22, 14] }, pos: CENTRO, color: NEGRO },
    ...PELUSA,

    // Alas grises con nervaduras.
    { en: 'alaI.0', forma: { tipo: 'extrusion', contorno: [[0, 0], [0.07, -0.075], [0.21, -0.105], [0.34, -0.075], [0.4, 0], [0.36, 0.055], [0.21, 0.07], [0.07, 0.04]], prof: 0.008, bisel: 0.003 }, pos: RAIZ_ALA, rot: GIRO_ALA, color: ALA, espejo: true, contorno: 0.6 },
    ...[[0.39, 0], [0.3, -0.08], [0.28, 0.055], [0.16, -0.09]].map(([x, y]): Pieza => ({ en: 'alaI.0', forma: { tipo: 'capsula', de: [0.02, 0, 0.007], a: [x * 0.95, y * 0.85, 0.007], r: 0.004 }, pos: RAIZ_ALA, rot: GIRO_ALA, color: '#8d959c', espejo: true, contorno: 0 })),

    // Bracitos finos con manos de tres dedos sobre las rodillas de las patas de adelante.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.28, 0.14 + ALZA, 0.12], a: [0.34, 0.06 + ALZA * 0.5, 0.22], r: 0.022 }, color: PATA, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.34, 0.06 + ALZA * 0.5, 0.22], a: [0.16, 0.04, 0.31], r: 0.02 }, color: PATA, espejo: true },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.035, 0.022, 0.035] }, pos: [0.15, 0.035, 0.32], color: PATA, espejo: true },
    ...[0.022, 0, -0.022].map((dx): Pieza => ({ en: 'manoI', forma: { tipo: 'capsula', de: [0.15 + dx, 0.03, 0.335], a: [0.15 + dx * 1.2, 0.0, 0.355], r: 0.011 }, color: PATA, espejo: true, contorno: 0.5 })),

    // Patas de adelante (muslo en la raíz, canilla en la rodilla) y las de atrás, fijas.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.1, 0.04 + ALZA, 0.12], a: [0.14, 0.02, 0.3], r: 0.024 }, color: PATA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.14, 0.02, 0.3], a: [0.15, -0.26, 0.31], r: 0.02 }, color: PATA, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.026, 0.018, 0.034] }, pos: [0.15, -0.27, 0.325], color: PATA, espejo: true },
    ...pata('raiz', [0.2, 0.06 + ALZA, -0.02], [0.32, 0.05 + ALZA * 0.6, 0.06], [0.33, -0.26, 0.07]),
    { en: 'raiz', forma: { tipo: 'elipsoide', r: [0.026, 0.018, 0.034] }, pos: [0.33, -0.27, 0.085], color: PATA, espejo: true },
  ],
} satisfies Descripcion;
