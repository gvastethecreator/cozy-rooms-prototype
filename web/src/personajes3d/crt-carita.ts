// CRT Carita: el mismo monitor con piernas que CRT Besito, pero en la pantalla hay una cara humana medio incómoda:
// ojos saltones, nariz y labios carnosos. Hoja: assets/personajes/crt-carita/fuente.webp. Cadera en el origen.
import type { Descripcion, Pieza } from './armador';
import { emo, type Expresion } from './cara';
import { envolvente } from './animacion';
import { televisor } from './crt-besito';

const CAJA = '#cdc6b2', SOMBRA = '#aea690', PIEL = '#f0b496', PIEL_SOMBRA = '#d98e70', LABIO = '#d27a6e', TINTA = '#2a1a16';
const TELE = televisor({ caja: CAJA, sombra: SOMBRA, ancho: 0.56, alto: 0.52 });

/**
 * La cara ocupa toda la pantalla. Quieto: sonrisa forzada y mirada perdida. Habla: boca grande con dientes.
 * Escucha: párpados caídos y mirada de costado, como en la hoja. Dormido: ojos cerrados y boca floja.
 */
function cara(g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const dormido = e.estado === 'ausente', escucha = e.estado === 'escucha';
  const fondo = g.createRadialGradient(w / 2, h * 0.45, w * 0.15, w / 2, h / 2, w * 0.62);
  fondo.addColorStop(0, dormido ? '#b98a74' : PIEL); fondo.addColorStop(1, dormido ? '#9a6c58' : PIEL_SOMBRA);
  g.fillStyle = fondo; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = TINTA;

  // Ojos saltones: blancos grandes con pupila chica; el izquierdo mira un poco para otro lado.
  const oy = h * 0.33, r = w * 0.17;
  for (const l of [-1, 1]) {
    const cx = w / 2 + l * w * 0.215;
    g.lineWidth = w * 0.025;
    if (dormido || e.parpado > 0.9) {
      g.fillStyle = PIEL_SOMBRA; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(cx, oy, r * 0.8, 0.25, Math.PI - 0.25); g.stroke();
      continue;
    }
    g.fillStyle = '#fbf8f0'; g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.fill();
    const desvio = escucha ? 0.45 : l > 0 ? 0.12 : -0.05;
    const px = cx + (e.mirada * 0.4 + desvio) * r, py = oy + (escucha ? r * 0.15 : 0), pr = r * 0.36;
    g.fillStyle = '#17110e'; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * 0.35, py - pr * 0.35, pr * 0.3, 0, Math.PI * 2); g.fill();
    const p = Math.max(e.parpado, escucha ? 0.45 : 0.12);
    if (p > 0.02) {
      // Párpado de piel con su borde, que baja desde arriba.
      const borde = oy - r + 2 * r * p;
      g.save(); g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = PIEL; g.fillRect(cx - r, oy - r, r * 2, borde - oy + r);
      g.beginPath(); g.moveTo(cx - r, borde); g.quadraticCurveTo(cx, borde + r * 0.12, cx + r, borde); g.stroke();
      g.restore();
    }
    g.beginPath(); g.arc(cx, oy, r, 0, Math.PI * 2); g.stroke();
    // Ojeras.
    g.lineWidth = w * 0.012; g.beginPath(); g.arc(cx, oy + r * 0.2, r * 1.05, 0.6, Math.PI - 0.6); g.stroke();
  }

  // Nariz: el puente y los dos agujeros.
  g.lineWidth = w * 0.014;
  g.beginPath(); g.moveTo(w * 0.49, h * 0.44); g.quadraticCurveTo(w * 0.47, h * 0.55, w * 0.5, h * 0.58); g.stroke();
  g.fillStyle = TINTA;
  for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * w * 0.035, h * 0.585, w * 0.012, w * 0.007, 0, 0, Math.PI * 2); g.fill(); }

  // Labios carnosos.
  const by = h * 0.76, m = w * 0.24;
  g.lineWidth = w * 0.018;
  if (e.boca > 0.05 && !dormido) {
    const alto = h * (0.07 + e.boca * 0.12);
    g.fillStyle = LABIO; g.beginPath(); g.ellipse(w / 2, by + alto * 0.25, m * 1.05, alto + h * 0.045, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#5a1a1e'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.25, m * 0.85, alto * 0.8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbf6ec'; g.fillRect(w / 2 - m * 0.6, by + alto * 0.25 - alto * 0.8, m * 1.2, alto * 0.42);
    g.fillStyle = '#ef8a92'; g.beginPath(); g.ellipse(w / 2, by + alto * 0.85, m * 0.5, alto * 0.3, 0, 0, Math.PI * 2); g.fill();
    return;
  }
  const s = dormido ? 0.1 : (escucha ? 0.55 : 0.35) + 0.5 * emo(e, 'alegre') - 0.5 * (emo(e, 'enojo') + emo(e, 'triste')), k = dormido ? 0.7 : 1;
  // Labio de arriba con su «arco» y el de abajo más gordo; la sonrisa sube más de un lado (incómoda).
  g.fillStyle = LABIO; g.beginPath();
  g.moveTo(w / 2 - m * k, by - s * h * 0.05);
  g.quadraticCurveTo(w / 2 - m * 0.5, by - h * 0.07, w / 2, by - h * 0.04);
  g.quadraticCurveTo(w / 2 + m * 0.5, by - h * 0.07, w / 2 + m * k, by - s * h * 0.09);
  g.quadraticCurveTo(w / 2 + m * 0.4, by + h * 0.09, w / 2, by + h * 0.08);
  g.quadraticCurveTo(w / 2 - m * 0.4, by + h * 0.09, w / 2 - m * k, by - s * h * 0.05);
  g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - m * k * 0.95, by - s * h * 0.05); g.quadraticCurveTo(w / 2, by + h * 0.02 + s * h * 0.03, w / 2 + m * k * 0.95, by - s * h * 0.09); g.stroke();
  if (dormido) {
    g.fillStyle = '#5a4a40'; g.font = `bold ${Math.round(w * 0.11)}px monospace`;
    const z = e.t % 3;
    g.fillText('z', w * 0.8 + z * 4, h * 0.2 - z * 5);
  }
}

export default {
  familia: 'objeto', temple: 'timido',
  talla: 1.02,
  caracter: {
    giroMax: 0.8, ritmo: 1.2, respira: 0.01, manos: 'mano',
    escucha: { ladeo: 0.07, parpado: 0.45, ceja: 0 },
    reposo: { parpado: 0.1, ceja: 0 },
    // Se pone incómodo: mira a un lado y al otro, se acomoda el monitor con las dos manos y vuelve a sonreír.
    gestoPropio: {
      duracion: 2,
      mover(u, p) {
        const e = envolvente(u, 0, 0.15, 0.85, 1), mira = u < 0.5 ? -1 : 1;
        p.mirada += mira * 0.9 * e; p.giroCabeza += mira * 0.12 * e;
        const manos = envolvente(u, 0.3, 0.45, 0.6, 0.75);
        for (const b of p.brazo) { b.adelante += 0.6 * manos; b.alza += 0.5 * manos; b.codo += 0.4 * manos; }
        p.cabeceo -= 0.06 * manos; p.rebote += 0.01 * manos;
      },
    },
  },
  cara: { en: 'cabeza', pos: [0, 0.505, 0.268], t: [0.46, 0.4], emisiva: true, pintar: cara },
  articulaciones: TELE.articulaciones,
  cadenas: [TELE.cable],
  piezas: [
    ...TELE.piezas,
    // Luz verde de encendido, abajo a su izquierda.
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.06, 0.02, 0.012], radio: 0.005 }, pos: [0.19, 0.245, 0.259], color: '#8fd88a', contorno: 0.5 },
    // Atrás: cuatro rendijas horizontales, cuatro tornillos y la ficha del cable.
    ...[0.49, 0.465, 0.44, 0.415].map((y): Pieza => ({ en: 'cabeza', forma: { tipo: 'caja', t: [0.22, 0.01, 0.01], radio: 0 }, pos: [0, y, -0.303], color: '#2a2420', contorno: 0 })),
    ...[0.37, 0.505].map((y): Pieza => ({ en: 'cabeza', forma: { tipo: 'cilindro', r: [0.01, 0.01], h: 0.01 }, pos: [0.15, y, -0.302], rot: [90, 0, 0], color: '#6a604f', espejo: true, contorno: 0 })),
    { en: 'cabeza', forma: { tipo: 'caja', t: [0.07, 0.05, 0.025], radio: 0.008 }, pos: [0, 0.345, -0.295], color: SOMBRA, contorno: 0.5 },
  ],
} satisfies Descripcion;
