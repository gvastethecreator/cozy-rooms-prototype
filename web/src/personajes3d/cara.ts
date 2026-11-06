// Cara pintada en un lienzo: ojos, cejas y boca que cambian con el estado, más el parpadeo. Cada personaje la
// configura con datos (`EstiloCara`); el lienzo solo se repinta cuando cambia la expresión.
//
// Medidas en fracciones de la ventana de la cara: `x` desde el centro (cada ojo va a ±x), `y` desde arriba,
// radios y largos en fracciones del ancho. A tamaño de sala, ningún trazo baja de un píxel de la imagen final (lo
// asegura el armador para todos los pintores).

/** Emociones que la cara sabe pintar encima del estado (ver `Animador.expresion`). */
export type Emocion = 'alegre' | 'sorpresa' | 'enojo' | 'triste';

export type Expresion = {
  boca: number;      // 0 cerrada, 1 abierta del todo
  parpado: number;   // 0 abierto, 1 cerrado
  ceja: number;      // + levantada (atento), − bajada (enojo, concentración)
  mirada: number;    // −1 a 1: pupilas a su derecha / izquierda
  propio: number;    // 0 a 1: el gesto propio en curso (lo escribe el gesto; sirve para pintar un efecto)
  estado: 'quieto' | 'habla' | 'escucha' | 'ausente';
  t: number;         // tiempo en pasos, para pintores que animan algo propio (la «z» de Clanky)
  emocion: Emocion | null; // la emoción del momento (una reacción) y cuánta (0 a 1)
  fuerza: number;
  /**
   * La cara mide pocos píxeles finales (la sala isométrica a 240p): el trazo mínimo se come los ojos. Los ojos van
   * sin contorno ni brillo, un poco más grandes, y sin cejas; así queda blanco con pupila y no una mancha.
   */
  chico: boolean;
};

/** Cuánto de cada emoción hay en la expresión (0 a 1). */
export const emo = (e: Expresion, x: Emocion) => (e.emocion === x ? e.fuerza : 0);

export type EstiloCara = {
  piel: string;                 // color de los párpados
  tinta?: string;               // trazo
  trazo?: number;               // grosor del trazo, fracción del ancho (0.035 por defecto)
  /** Un par igual, o `[izquierdo, derecho]` (el izquierdo es su izquierda: la derecha del lienzo). */
  ojos?: Ojo | [Ojo, Ojo];
  cejas?: { y: number; largo: number; grosor?: number; angulo?: number; color?: string };
  boca?: { y: number; ancho: number; sonrisa?: number; interior?: string; lengua?: string };
  mejillas?: { x: number; y: number; r: number; color: string };
};

/** `parpado`: lo que tapa siempre el párpado (0 a 1), como un ojo caído. `pupilaY`: la pupila sube (−) o baja (+). */
export type Ojo = { x: number; y: number; r: [number, number]; blanco?: string; iris?: string; pupila?: number; parpado?: number; pupilaY?: number };

export function pintarCara(s: EstiloCara, g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) {
  const tinta = s.tinta ?? '#141418', lw = Math.max(2, w * (s.trazo ?? 0.035));
  const dormido = e.estado === 'ausente';
  const alegre = emo(e, 'alegre'), sorpresa = emo(e, 'sorpresa'), enojo = emo(e, 'enojo'), triste = emo(e, 'triste');
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = lw;
  g.strokeStyle = tinta;

  const par = s.ojos && (Array.isArray(s.ojos) ? s.ojos : [s.ojos, s.ojos]);
  if (s.mejillas || (par && alegre > 0.2 && !dormido)) {
    // Alegre: se le suben los colores (con o sin mejillas propias).
    const m = s.mejillas ?? { x: par![0].x + par![0].r[0] * 0.6, y: par![0].y + par![0].r[1] * w / h * 1.9, r: par![0].r[0] * 0.8, color: '#ff8fa3' };
    g.fillStyle = m.color; g.globalAlpha = s.mejillas ? 1 : alegre * 0.7;
    const r = m.r * (1 + 0.25 * alegre);
    for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * m.x * w, m.y * h, r * w, r * w * 0.6, 0, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  }

  if (par) for (const l of [-1, 1]) {
    const o = par[l > 0 ? 0 : 1], cx = w / 2 + l * o.x * w, cy = o.y * h;
    // Sorprendido, los ojos se agrandan; chico, también un poco, para que el blanco no se pierda.
    const k = (1 + 0.22 * sorpresa) * (e.chico ? 1.18 : 1), rx = o.r[0] * w * k, ry = o.r[1] * w * k;
    const parpado = Math.max(e.parpado, o.parpado ?? 0) * (1 - sorpresa);
    if (dormido || parpado > 0.92) {
      // Cerrado: una curva hacia abajo, como en la hoja «dormido».
      g.beginPath(); g.ellipse(cx, cy + ry * 0.1, rx * 0.8, ry * 0.35, 0, 0.15, Math.PI - 0.15); g.stroke();
      continue;
    }
    if (alegre > 0.55) {
      // Feliz: los ojos se cierran en un arco hacia arriba («^ ^»).
      g.beginPath(); g.ellipse(cx, cy + ry * 0.45, rx * 0.85, ry * 0.75, 0, Math.PI + 0.25, -0.25); g.stroke();
      continue;
    }
    g.fillStyle = o.blanco ?? '#fbfbf3';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    const pr = (e.chico ? Math.max(0.55, o.pupila ?? 0.42) : (o.pupila ?? 0.42) * (1 - 0.35 * sorpresa)) * Math.min(rx, ry), px = cx + e.mirada * rx * 0.35;
    g.fillStyle = o.iris ?? tinta;
    const py = cy + ry * (0.05 + (o.pupilaY ?? 0) + 0.2 * triste);
    g.beginPath(); g.ellipse(px, py, pr, pr * 1.15, 0, 0, Math.PI * 2); g.fill();
    if (!e.chico) {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(px + pr * 0.35, py - ry * 0.05 - pr * 0.35, Math.max(1, pr * 0.3), 0, Math.PI * 2); g.fill();
    }
    // Párpado que baja desde arriba, con su borde marcado. Enojado se inclina hacia adentro; triste, hacia afuera.
    const tilt = (enojo * 0.7 - triste * 0.5) * ry, base = parpado + 0.25 * enojo + 0.15 * triste;
    if (base > 0.02) {
      const borde = cy - ry + 2 * ry * Math.min(1, base), adentro = borde + tilt, afuera = borde - tilt;
      const xa = cx - l * rx * 1.2, xf = cx + l * rx * 1.2; // adentro (hacia la nariz) y afuera
      g.fillStyle = s.piel;
      g.beginPath(); g.moveTo(xa, cy - ry - 2); g.lineTo(xf, cy - ry - 2); g.lineTo(xf, afuera); g.lineTo(xa, adentro); g.closePath(); g.fill();
      if (!e.chico) { g.beginPath(); g.moveTo(xa, adentro); g.lineTo(xf, afuera); g.stroke(); }
    }
    g.restore();
    if (!e.chico) { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke(); }
  }

  const c = s.cejas;
  if (c && par && !e.chico) for (const l of [-1, 1]) {
    // `angulo` > 0: la punta de adentro baja (enojo). La ceja levantada sube y se endereza.
    const cx = w / 2 + l * par[l > 0 ? 0 : 1].x * w, y = c.y * h - e.ceja * 0.06 * h, mitad = c.largo * w / 2;
    const a = (c.angulo ?? 0) - e.ceja * 0.25 + 0.6 * enojo - 0.5 * triste;
    g.strokeStyle = c.color ?? tinta; g.lineWidth = Math.max(2, (c.grosor ?? 0.05) * w);
    g.beginPath();
    g.moveTo(cx - l * mitad, y + Math.sin(a) * mitad);
    g.quadraticCurveTo(cx, y - mitad * 0.15, cx + l * mitad, y - Math.sin(a) * mitad);
    g.stroke();
    g.strokeStyle = tinta; g.lineWidth = lw;
  }

  const b = s.boca;
  if (b) {
    const cx = w / 2, cy = b.y * h, mitad = b.ancho * w / 2;
    const abierta = dormido ? 0 : Math.max(e.boca, 0.35 * sorpresa);
    if (abierta > 0.05) {
      // Abierta: óvalo oscuro con la lengua abajo; se abre con la sílaba. Alegre, en «D» (arriba recta);
      // sorprendida, redonda.
      const alto = mitad * (0.25 + abierta * 0.9), ancho = mitad * (0.75 + abierta * 0.15) * (1 - 0.4 * sorpresa) * (1 + 0.15 * alegre);
      const contorno = () => {
        g.beginPath();
        if (alegre > 0.3) { g.moveTo(cx - ancho, cy); g.ellipse(cx, cy, ancho, alto * 1.3, 0, 0, Math.PI); g.closePath(); }
        else g.ellipse(cx, cy + alto * 0.4, ancho, alto, 0, 0, Math.PI * 2);
      };
      g.fillStyle = b.interior ?? '#6a1622';
      contorno(); g.fill();
      g.save(); g.clip();
      g.fillStyle = b.lengua ?? '#ff7d95';
      g.beginPath(); g.ellipse(cx, cy + alto * 1.2, ancho * 0.7, alto * 0.6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      contorno(); g.stroke();
    } else {
      // Cerrada: curva según el humor. Escuchar suma una sonrisa; dormido, una boquita chica.
      const sonrisa = dormido ? 0 : (b.sonrisa ?? 0) + (e.estado === 'escucha' ? 0.5 : 0) + 0.9 * alegre - 0.8 * enojo - 0.9 * triste;
      const m = dormido ? mitad * 0.45 : mitad * (1 - 0.2 * enojo);
      g.beginPath(); g.moveTo(cx - m, cy); g.quadraticCurveTo(cx, cy + sonrisa * m * 0.8, cx + m, cy); g.stroke();
    }
  }
}
