// Cangrejo Cascarrabias: cangrejo rojo con pinzas gigantes en alto que no paran de chasquear, ojos en tallos con
// cejas gruesas y ceño fruncido. Hoja: assets/personajes/cangrejo-cascarrabias/fuente.webp. Cadera en el origen.
//
// Los ojos van en la punta de los tallos, que se bambolean (cadenas que cuelgan): cada ojo es una ventana de la
// cara sobre su bola, en el hueso de su tallo, y la boca otra sobre el caparazón. Las tres salen del mismo lienzo.
import type { Descripcion, Pieza, V3 } from './armador';
import { envolvente } from './animacion';
import { emo, type Expresion } from './cara';

const ROJO = '#e8392b', ROJO_OSCURO = '#bf2a20', PANZA = '#f58a68', BLANCO = '#fbf6ec', CEJA = '#6b2416', TINTA = '#141418';
const OJO: V3 = [0.082, 0.655, 0.07]; // centro del ojo izquierdo
const ARRIBA = 0.77, ALTO = 0.56, ANCHO = 0.36; // ventana de la cara: borde de arriba, alto y ancho

/** Fracciones de la ventana para un punto del personaje. */
const fx = (x: number) => x / ANCHO, fy = (y: number) => (ARRIBA - y) / ALTO;

function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente', r = (0.072 / ANCHO) * w, oy = fy(OJO[1]) * h;
  g.lineCap = g.lineJoin = 'round';
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * fx(OJO[0]) * w;
    // Ojo blanco con pupila; párpado que baja desde arriba; dormido, una curva.
    g.fillStyle = BLANCO; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
    const p = dormido ? 1 : e.parpado;
    if (p < 0.92) {
      g.save(); g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = TINTA; g.beginPath(); g.arc(cx + e.mirada * r * 0.35 - l * r * 0.12, oy + r * 0.1, r * 0.42, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + e.mirada * r * 0.35 - l * r * 0.12 + r * 0.14, oy - r * 0.06, r * 0.13, 0, Math.PI * 2); g.fill();
      if (p > 0.02) {
        const borde = oy - r + 2 * r * p;
        g.fillStyle = '#f0ddd0'; g.fillRect(cx - r, oy - r, 2 * r, borde - oy + r);
        g.strokeStyle = TINTA; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(cx - r, borde); g.lineTo(cx + r, borde); g.stroke();
      }
      g.restore();
    } else {
      g.strokeStyle = TINTA; g.lineWidth = w * 0.035;
      g.beginPath(); g.arc(cx, oy - r * 0.1, r * 0.6, 0.2, Math.PI - 0.2); g.stroke();
    }
    g.strokeStyle = TINTA; g.lineWidth = w * 0.035; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.stroke();
    // Ceja gruesa y marrón montada sobre el ojo (como en la hoja; más arriba quedaba detrás de la bola): baja
    // hacia adentro, salvo al escuchar o alegre.
    const alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa');
    const enojo = e.estado === 'escucha' || alegre > 0.3 ? -0.1 : 0.6 - e.ceja * 0.3 - sorpresa * 0.6, cy = oy - r * (0.62 + 0.45 * sorpresa) - e.ceja * r * 0.25;
    g.strokeStyle = CEJA; g.lineWidth = w * 0.075;
    g.beginPath(); g.moveTo(cx + l * r * 1.0, cy - enojo * r * 0.5); g.quadraticCurveTo(cx, cy - r * 0.25, cx - l * r * 0.9, cy + enojo * r * 0.7); g.stroke();
  }
  // Boca en el cuerpo: trompa enojada, abierta y gritona al hablar, sonrisa al escuchar.
  const by = fy(0.33) * h, m = w * 0.13;
  g.strokeStyle = TINTA; g.lineWidth = w * 0.035; g.beginPath();
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.035 + e.boca * 0.06);
    g.fillStyle = '#5a1018'; g.moveTo(w / 2 - m * 1.1, by - alto * 0.3); g.quadraticCurveTo(w / 2, by - alto * 0.6, w / 2 + m * 1.1, by - alto * 0.3);
    g.quadraticCurveTo(w / 2 + m, by + alto * 1.4, w / 2, by + alto * 1.4); g.quadraticCurveTo(w / 2 - m, by + alto * 1.4, w / 2 - m * 1.1, by - alto * 0.3);
    g.fill(); g.stroke();
    g.fillStyle = '#ff8a9a'; g.beginPath(); g.ellipse(w / 2, by + alto * 1.0, m * 0.55, alto * 0.38, 0, 0, Math.PI * 2); g.fill();
  } else if (e.estado === 'escucha') { g.moveTo(w / 2 - m, by - h * 0.01); g.quadraticCurveTo(w / 2, by + h * 0.04, w / 2 + m, by - h * 0.01); g.stroke(); }
  else { const k = dormido ? 0.5 : 1; g.moveTo(w / 2 - m * k, by + h * 0.012); g.quadraticCurveTo(w / 2, by - h * 0.025, w / 2 + m * k, by + h * 0.012); g.stroke(); }
}

/** Punto sobre el caparazón: `a` grados desde arriba, `b` alrededor (180 = espalda). */
const casco = (a: number, b: number): V3 => {
  const t = (a * Math.PI) / 180, f = (b * Math.PI) / 180;
  return [0.235 * Math.sin(t) * Math.sin(f), 0.24 + 0.215 * Math.cos(t), 0.2 * Math.sin(t) * Math.cos(f)];
};
const verruga = (a: number, b: number, r: number, espejo = true): Pieza => ({ en: 'cabeza', forma: { tipo: 'elipsoide', r: [r, r * 0.8, r], seg: [8, 6] }, pos: casco(a, b), color: ROJO_OSCURO, espejo, contorno: 0.5 });

// Pinza izquierda: centro, y cuánto gira hacia afuera para que también se vea de costado.
const C: V3 = [0.4, 0.53, 0.13], GIRO = 35;
/** Un punto de la pinza dado en su plano (x hacia afuera, y arriba), ya girado hacia afuera. */
const enPinza = (x: number, y: number): V3 => {
  const g = (GIRO * Math.PI) / 180;
  return [C[0] + x * Math.cos(g), C[1] + y, C[2] - x * Math.sin(g)];
};
const dedo = (en: string, desde: number, arco: number, r: number): Pieza => ({
  en, forma: { tipo: 'toro', R: 0.125, r, arco: (arco * Math.PI) / 180 }, pos: C, rot: [0, GIRO, desde], esc: [1, 1, 0.85], color: ROJO, espejo: true,
});

export default {
  familia: 'cangrejo', temple: 'seco',
  caracter: {
    giroMax: 0.8, ritmo: 1.5, respira: 0.015, manos: 'ninguna',
    // El vaso o la galleta, en la punta de la pinza, adelante: en la mano quedaban adentro de la pinza.
    agarre: [0.02, 0.12, 0.16],
    escucha: { ladeo: 0.06, parpado: 0.45, ceja: 0.2 },
    reposo: { parpado: 0.18, ceja: -0.3 },
    // Al hablar, las pinzas en alto suben y bajan a destiempo, como quien discute (no tiene manos en las rodillas).
    gestoHabla(t, p) {
      for (const i of [0, 1] as const) { const f = Math.sin(t * 4.2 + i * 2.4); p.brazo[i].alza += 0.18 + 0.16 * f; p.brazo[i].codo -= 0.12 * f; }
    },
    // Berrinche: levanta las pinzas, las sacude y frunce todavía más.
    gestoPropio: {
      duracion: 1.4,
      mover(u, p) {
        const e = envolvente(u, 0, 0.2, 0.8, 1), s = Math.sin(u * 30) * e;
        for (const b of p.brazo) { b.alza += 0.35 * e + 0.12 * s; b.codo -= 0.2 * e; }
        p.ceja -= 0.6 * e; p.rebote += 0.01 * Math.abs(s);
      },
    },
  },
  cara: {
    en: 'cabeza', pos: [0, ARRIBA - ALTO / 2, 0.2], t: [ANCHO, ALTO], pintar: cara,
    ventanas: [
      { en: 'talloI.0', pos: [OJO[0], OJO[1] + 0.03, 0.14], t: [0.2, 0.24], sobre: { centro: OJO, r: [0.077, 0.079, 0.072] }, espejo: true }, // apenas más grande que la bola: si no, la tapa
      { en: 'cabeza', pos: [0, 0.33, 0.2], t: [0.2, 0.1], sobre: { centro: [0, 0.24, 0], r: [0.235, 0.215, 0.2] } },
    ],
  },
  articulaciones: {
    torso: { padre: null, en: [0, 0.02, 0] },
    cabeza: { padre: 'torso', en: [0, 0.05, 0] },
    brazoI: { padre: 'cabeza', en: [0.21, 0.22, 0.04], espejo: true },
    antebrazoI: { padre: 'brazoI', en: [0.33, 0.17, 0.1], espejo: true },
    manoI: { padre: 'antebrazoI', en: [0.43, 0.38, 0.11], espejo: true },
    piernaI: { padre: null, en: [0.15, 0.05, 0.24], espejo: true },
  },
  cadenas: [
    // Tallos de los ojos: se quedan atrás cuando se mueve la cabeza y vuelven rebotando.
    { nombre: 'tallo', en: 'cabeza', espejo: true, puntos: [[0.05, 0.38, 0.06], OJO], huesos: 1, r: [0.019, 0.019], color: ROJO, mueve: { tipo: 'cuelga', amplitud: 0.12, ritmo: 2.2 } },
    // El dedo de abajo de cada pinza: chasquea solo, más rápido cuando habla.
    { nombre: 'pinza', en: 'manoI', espejo: true, puntos: [enPinza(0.07, -0.05), enPinza(-0.1, -0.05)], huesos: 1, mueve: { tipo: 'aletea', amplitud: 0.22, ritmo: 4.5 } },
  ],
  piezas: [
    // Caparazón de huevo, más ancho abajo, con panza clara de anillos y verrugas oscuras atrás.
    { en: 'cabeza', forma: { tipo: 'torno', perfil: [[0, 0.02], [0.17, 0.03], [0.235, 0.11], [0.24, 0.23], [0.2, 0.35], [0.12, 0.43], [0, 0.455]], seg: 24 }, color: ROJO },
    { en: 'cabeza', forma: { tipo: 'elipsoide', r: [0.17, 0.12, 0.07] }, pos: [0, 0.15, 0.17], color: PANZA, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [-0.11, 0.17, 0.225], a: [0.11, 0.17, 0.225], r: 0.006 }, color: ROJO_OSCURO, contorno: 0 },
    { en: 'cabeza', forma: { tipo: 'capsula', de: [-0.12, 0.12, 0.228], a: [0.12, 0.12, 0.228], r: 0.006 }, color: ROJO_OSCURO, contorno: 0 },
    verruga(20, 180, 0.04, false), verruga(45, 150, 0.035), verruga(55, 180, 0.03, false), verruga(80, 160, 0.04),
    verruga(85, 125, 0.03), verruga(110, 175, 0.035), verruga(40, 110, 0.025), verruga(60, 60, 0.02),

    // Tallos y ojos: bolita roja con la parte de adelante blanca, donde se pintan pupila y párpado.
    { en: 'talloI.0', forma: { tipo: 'elipsoide', r: [0.075, 0.077, 0.07] }, pos: OJO, color: ROJO, espejo: true },
    { en: 'talloI.0', forma: { tipo: 'elipsoide', r: [0.07, 0.072, 0.05] }, pos: [OJO[0], OJO[1], OJO[2] + 0.02], color: BLANCO, espejo: true, contorno: 0 },

    // Brazos en alto con pinzas enormes en forma de C, abiertas hacia la cara.
    { en: 'brazoI', forma: { tipo: 'capsula', de: [0.21, 0.22, 0.04], a: [0.33, 0.17, 0.1], r: 0.04 }, color: ROJO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'capsula', de: [0.33, 0.17, 0.1], a: [0.43, 0.42, 0.11], r: 0.038 }, color: ROJO, espejo: true },
    { en: 'antebrazoI', forma: { tipo: 'elipsoide', r: [0.04, 0.04, 0.04], seg: [10, 8] }, pos: [0.33, 0.17, 0.1], color: ROJO, espejo: true, contorno: 0.7 },
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.1, 0.1, 0.075] }, pos: enPinza(0.08, -0.06), rot: [0, GIRO, 0], color: ROJO, espejo: true },
    dedo('manoI', -15, 150, 0.068),
    dedo('pinzaI.0', 215, 110, 0.06),
    // Muescas oscuras del filo de adentro.
    { en: 'manoI', forma: { tipo: 'elipsoide', r: [0.05, 0.03, 0.02], seg: [8, 6] }, pos: enPinza(-0.03, 0.06), rot: [0, GIRO, 30], color: ROJO_OSCURO, espejo: true, contorno: 0 },

    // Patas dobladas en segmentos, con pies de dos dedos.
    { en: 'raiz', forma: { tipo: 'capsula', de: [0.11, 0.06, 0.08], a: [0.15, 0.05, 0.24], r: 0.042 }, color: ROJO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.048, 0.048, 0.048], seg: [10, 8] }, pos: [0.15, 0.05, 0.24], color: ROJO, espejo: true, contorno: 0.8 },
    { en: 'piernaI', forma: { tipo: 'capsula', de: [0.15, 0.05, 0.24], a: [0.16, -0.21, 0.26], r: 0.036 }, color: ROJO, espejo: true },
    { en: 'piernaI', forma: { tipo: 'elipsoide', r: [0.042, 0.03, 0.042], seg: [10, 8] }, pos: [0.16, -0.1, 0.255], color: ROJO, espejo: true, contorno: 0.6 },
    ...[0.022, -0.022].map((dx): Pieza => ({ en: 'piernaI', forma: { tipo: 'capsula', de: [0.16 + dx, -0.22, 0.26], a: [0.16 + dx * 1.4, -0.25, 0.3], r: 0.022 }, color: ROJO, espejo: true, contorno: 0.8 })),
  ],
} satisfies Descripcion;
