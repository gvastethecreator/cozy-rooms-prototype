// Cara pintada en un lienzo: ojos, cejas y boca que cambian con el estado, más el parpadeo. Cada personaje la
// configura con datos (`EstiloCara`); el lienzo solo se repinta cuando cambia la expresión.
//
// Medidas en fracciones de la ventana de la cara: `x` desde el centro (cada ojo va a ±x), `y` desde arriba,
// radios y largos en fracciones del ancho. A tamaño de sala, ningún trazo baja de un píxel de la imagen final (lo
// asegura el armador para todos los pintores).

export type Expresion = {
  boca: number;      // 0 cerrada, 1 abierta del todo
  parpado: number;   // 0 abierto, 1 cerrado
  ceja: number;      // + levantada (atento), − bajada (enojo, concentración)
  mirada: number;    // −1 a 1: pupilas a su derecha / izquierda
  propio: number;    // 0 a 1: el gesto propio en curso (lo escribe el gesto; sirve para pintar un efecto)
  estado: 'quieto' | 'habla' | 'escucha' | 'ausente';
  t: number;         // tiempo en pasos, para pintores que animan algo propio (la «z» de Clanky)
};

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
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = lw;
  g.strokeStyle = tinta;

  if (s.mejillas) {
    g.fillStyle = s.mejillas.color;
    for (const l of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + l * s.mejillas.x * w, s.mejillas.y * h, s.mejillas.r * w, s.mejillas.r * w * 0.6, 0, 0, Math.PI * 2); g.fill(); }
  }

  const par = s.ojos && (Array.isArray(s.ojos) ? s.ojos : [s.ojos, s.ojos]);
  if (par) for (const l of [-1, 1]) {
    const o = par[l > 0 ? 0 : 1], cx = w / 2 + l * o.x * w, cy = o.y * h, rx = o.r[0] * w, ry = o.r[1] * w;
    const parpado = Math.max(e.parpado, o.parpado ?? 0);
    if (dormido || parpado > 0.92) {
      // Cerrado: una curva hacia abajo, como en la hoja «dormido».
      g.beginPath(); g.ellipse(cx, cy + ry * 0.1, rx * 0.8, ry * 0.35, 0, 0.15, Math.PI - 0.15); g.stroke();
      continue;
    }
    g.fillStyle = o.blanco ?? '#fbfbf3';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    const pr = (o.pupila ?? 0.42) * Math.min(rx, ry), px = cx + e.mirada * rx * 0.35;
    g.fillStyle = o.iris ?? tinta;
    const py = cy + ry * (0.05 + (o.pupilaY ?? 0));
    g.beginPath(); g.ellipse(px, py, pr, pr * 1.15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(px + pr * 0.35, py - ry * 0.05 - pr * 0.35, Math.max(1, pr * 0.3), 0, Math.PI * 2); g.fill();
    if (parpado > 0.02) {
      // Párpado que baja desde arriba, con su borde marcado.
      const borde = cy - ry + 2 * ry * parpado;
      g.fillStyle = s.piel;
      g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, borde - (cy - ry) + 2);
      g.beginPath(); g.moveTo(cx - rx, borde); g.lineTo(cx + rx, borde); g.stroke();
    }
    g.restore();
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  }

  const c = s.cejas;
  if (c && par) for (const l of [-1, 1]) {
    // `angulo` > 0: la punta de adentro baja (enojo). La ceja levantada sube y se endereza.
    const cx = w / 2 + l * par[l > 0 ? 0 : 1].x * w, y = c.y * h - e.ceja * 0.06 * h, mitad = c.largo * w / 2;
    const a = (c.angulo ?? 0) - e.ceja * 0.25;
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
    if (e.boca > 0.05 && !dormido) {
      // Abierta: óvalo oscuro con la lengua abajo; se abre con la sílaba.
      const alto = mitad * (0.25 + e.boca * 0.9), ancho = mitad * (0.75 + e.boca * 0.15);
      g.fillStyle = b.interior ?? '#6a1622';
      g.beginPath(); g.ellipse(cx, cy + alto * 0.4, ancho, alto, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.clip();
      g.fillStyle = b.lengua ?? '#ff7d95';
      g.beginPath(); g.ellipse(cx, cy + alto * 1.2, ancho * 0.7, alto * 0.6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      g.beginPath(); g.ellipse(cx, cy + alto * 0.4, ancho, alto, 0, 0, Math.PI * 2); g.stroke();
    } else {
      // Cerrada: curva según el humor. Escuchar suma una sonrisa; dormido, una boquita chica.
      const sonrisa = dormido ? 0 : (b.sonrisa ?? 0) + (e.estado === 'escucha' ? 0.5 : 0);
      const m = dormido ? mitad * 0.45 : mitad;
      g.beginPath(); g.moveTo(cx - m, cy); g.quadraticCurveTo(cx, cy + sonrisa * m * 0.8, cx + m, cy); g.stroke();
    }
  }
}
