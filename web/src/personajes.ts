// Personajes según el contrato compartido (assets/personajes/<id>/manifest.json + hoja.png).
// Mientras el otro hilo no los entregue, se generan personajes provisorios en código con la misma forma.

export type NombreVista = 'frente' | 'espalda' | 'izquierda' | 'derecha';
export type Estado = 'quieto' | 'habla' | 'escucha' | 'ausente';
type Animacion = { fps: number; cuadros: [number, number][] };
type VistaManifest = { quieto: Animacion; habla: Animacion; escucha: Animacion; ausente?: Animacion } | { espejo: NombreVista };
export type Manifest = {
  id: string; nombre: string; origen?: string; licencia?: string; hoja: string;
  cuadro: [number, number]; pivote: [number, number]; vistas: Record<NombreVista, VistaManifest>;
};
export type Hoja = {
  id: string; nombre: string; provisorio: boolean;
  imagen: HTMLImageElement | HTMLCanvasElement; cuadro: [number, number]; pivote: [number, number];
  vistas: Record<NombreVista, VistaManifest>;
};

export function cuadroDe(h: Hoja, vista: NombreVista, estado: Estado, t: number) {
  let v = h.vistas[vista], espejo = false;
  if ('espejo' in v) { espejo = true; v = h.vistas[v.espejo]; }
  if ('espejo' in v) throw new Error(`Vista en espejo de otra en espejo: ${h.id}`);
  const anim = (estado === 'ausente' ? v.ausente ?? v.quieto : v[estado]);
  const [col, fila] = anim.cuadros[Math.max(0, Math.floor(t * anim.fps)) % anim.cuadros.length];
  return { col, fila, espejo };
}

export function dibujar(ctx: CanvasRenderingContext2D, h: Hoja, vista: NombreVista, estado: Estado, t: number, w: number, hgt: number) {
  const { col, fila, espejo } = cuadroDe(h, vista, estado, t);
  const [cw, ch] = h.cuadro;
  ctx.clearRect(0, 0, w, hgt);
  ctx.imageSmoothingEnabled = cw > w;
  ctx.save();
  if (espejo) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(h.imagen, col * cw, fila * ch, cw, ch, 0, 0, w, hgt);
  ctx.restore();
}

// ---------------------------------------------------------------- carga

const cargarImagen = (src: string) => new Promise<HTMLImageElement>((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error(src));
  img.src = src;
});

// La versión de revisión (un solo HTML) lleva los assets incrustados en `window.__ASSETS__` y no pide nada afuera.
type Incrustados = { catalogo: string[]; manifests: Record<string, Manifest>; hojas: Record<string, string>; logos: Record<string, string> };
const INCRUSTADOS = (window as unknown as { __ASSETS__?: Incrustados }).__ASSETS__;

export async function cargarHojas(): Promise<Map<string, Hoja>> {
  const hojas = new Map<string, Hoja>(PROVISORIOS.map(d => [d.id, provisorio(d)]));
  if (INCRUSTADOS) {
    await Promise.all(INCRUSTADOS.catalogo.map(async id => {
      const m = INCRUSTADOS.manifests[id];
      hojas.set(id, { id, nombre: m.nombre, provisorio: false, imagen: await cargarImagen(INCRUSTADOS.hojas[id]), cuadro: m.cuadro, pivote: m.pivote, vistas: m.vistas });
    }));
    return hojas;
  }
  try {
    const r = await fetch('/assets/personajes/catalogo.json');
    if (!r.ok) return hojas;
    const ids: string[] = await r.json();
    await Promise.all(ids.map(async id => {
      try {
        const m: Manifest = await (await fetch(`/assets/personajes/${id}/manifest.json`)).json();
        const imagen = await cargarImagen(`/assets/personajes/${id}/${m.hoja}`);
        hojas.set(id, { id, nombre: m.nombre, provisorio: false, imagen, cuadro: m.cuadro, pivote: m.pivote, vistas: m.vistas });
      } catch (e) { console.warn('Personaje sin cargar', id, e); }
    }));
  } catch { /* sin assets: quedan los provisorios */ }
  return hojas;
}

/** El personaje pedido si existe; si no, uno estable para ese participante (primero los reales, después los provisorios). */
export function hojaPara(hojas: Map<string, Hoja>, personaje: string, id: string): Hoja {
  const h = hojas.get(personaje);
  if (h) return h;
  let x = 0;
  for (const c of id) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  const lista = [...hojas.values()];
  const reales = lista.filter(o => !o.provisorio);
  const de = reales.length ? reales : lista;
  return de[x % de.length];
}

// ---------------------------------------------------------------- provisorios (32×32, pivote al pie)

type Diseno = { id: string; nombre: string; tipo: 'humano' | 'robot' | 'rana'; a: string; b: string; c: string; d: string; largo?: boolean; redondo?: boolean };
// a: piel o cuerpo · b: pelo o detalle · c: ropa · d: ojos o pantalla
const PROVISORIOS: Diseno[] = [
  { id: 'prov-lucia', nombre: 'Lucía (provisorio)', tipo: 'humano', a: '#f2c29b', b: '#6b2e22', c: '#e0675a', d: '#2a1d1a', largo: true },
  { id: 'prov-martin', nombre: 'Martín (provisorio)', tipo: 'humano', a: '#c98f6b', b: '#231c1a', c: '#3f8a6e', d: '#1a1412' },
  { id: 'prov-claude', nombre: 'Claude (provisorio)', tipo: 'robot', a: '#e08a5c', b: '#b8603a', c: '#f6c9a4', d: '#3a1c12', redondo: true },
  { id: 'prov-codex', nombre: 'Codex (provisorio)', tipo: 'robot', a: '#8fa0f5', b: '#5563c9', c: '#c9d1ff', d: '#151a3a' },
  { id: 'prov-gemini', nombre: 'Gemini (provisorio)', tipo: 'rana', a: '#5fc9a8', b: '#2f8f7a', c: '#a98ef0', d: '#14202a' },
];

const C = 32;
const ESTADOS: { estado: Estado; dy: number; boca: 0 | 1 | 2; ojos: 'abiertos' | 'parpado' | 'cerrados' }[] = [
  { estado: 'quieto', dy: 0, boca: 0, ojos: 'abiertos' },
  { estado: 'quieto', dy: 0, boca: 0, ojos: 'abiertos' },
  { estado: 'quieto', dy: 0, boca: 0, ojos: 'abiertos' },
  { estado: 'quieto', dy: 0, boca: 0, ojos: 'parpado' },
  { estado: 'habla', dy: -1, boca: 2, ojos: 'abiertos' },
  { estado: 'habla', dy: 0, boca: 1, ojos: 'abiertos' },
  { estado: 'escucha', dy: 0, boca: 0, ojos: 'abiertos' },
  { estado: 'escucha', dy: 1, boca: 0, ojos: 'abiertos' },
  { estado: 'ausente', dy: 1, boca: 0, ojos: 'cerrados' },
];
const FILAS: NombreVista[] = ['frente', 'espalda', 'izquierda'];

function provisorio(d: Diseno): Hoja {
  const lienzo = document.createElement('canvas');
  lienzo.width = C * ESTADOS.length; lienzo.height = C * FILAS.length;
  const ctx = lienzo.getContext('2d')!;
  FILAS.forEach((vista, fila) => ESTADOS.forEach((e, col) => {
    const cuadro = document.createElement('canvas');
    cuadro.width = cuadro.height = C;
    const g = cuadro.getContext('2d')!;
    const r = (x: number, y: number, w: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    figura(d, vista, e, r);
    contorno(g, oscurecer(d.b, 0.45));
    ctx.drawImage(cuadro, col * C, fila * C);
  }));
  const anim = (fila: number) => {
    const de = (estado: Estado, fps: number) => ({ fps, cuadros: ESTADOS.flatMap((e, col) => e.estado === estado ? [[col, fila] as [number, number]] : []) });
    return { quieto: de('quieto', 3), habla: de('habla', 6), escucha: de('escucha', 1.6), ausente: de('ausente', 1) };
  };
  return {
    id: d.id, nombre: d.nombre, provisorio: true, imagen: lienzo, cuadro: [C, C], pivote: [0.5, 0.94],
    vistas: { frente: anim(0), espalda: anim(1), izquierda: anim(2), derecha: { espejo: 'izquierda' } },
  };
}

type Rect = (x: number, y: number, w: number, h: number, color: string) => void;

function figura(d: Diseno, vista: NombreVista, e: (typeof ESTADOS)[number], r: Rect) {
  const y = e.dy, perfil = vista === 'izquierda', espalda = vista === 'espalda';
  const sombra = oscurecer(d.c, 0.75), boca = oscurecer(d.a, 0.55);
  const ojos = (x1: number, x2: number | null, yo: number, h = 3, color = d.d) => {
    const alto = e.ojos === 'abiertos' ? h : 1, dy = e.ojos === 'abiertos' ? 0 : h - 1;
    r(x1, yo + dy, 2, alto, color);
    if (x2 !== null) r(x2, yo + dy, 2, alto, color);
  };
  const hablar = (x: number, yb: number, w: number) => {
    if (e.boca === 0) r(x, yb, w, 1, boca);
    else r(x, yb - (e.boca === 2 ? 1 : 0), w, e.boca === 2 ? 2 : 1, '#7a2a2a');
  };

  if (d.tipo === 'humano') {
    r(12, 27, 3, 3, '#3a3550'); r(17, 27, 3, 3, '#3a3550');               // piernas
    r(10, 19 + y, 12, 8 - y, d.c);                                         // torso
    if (!perfil) { r(8, 20 + y, 2, 5, sombra); r(22, 20 + y, 2, 5, sombra); r(8, 25 + y, 2, 2, d.a); r(22, 25 + y, 2, 2, d.a); }
    else { r(14, 20 + y, 3, 5, sombra); r(14, 25 + y, 3, 2, d.a); }
    r(9, 4 + y, 14, 15, d.a); r(8, 6 + y, 16, 11, d.a);                    // cabeza
    if (espalda) { r(8, 3 + y, 16, 15, d.b); r(9, 18 + y, 14, 1, d.b); if (d.largo) r(9, 18 + y, 14, 4, d.b); return; }
    if (perfil) {
      r(13, 3 + y, 11, 13, d.b); r(9, 3 + y, 6, 4, d.b); if (d.largo) r(17, 14 + y, 7, 8, d.b);
      r(7, 12 + y, 1, 2, d.a);                                             // nariz
      ojos(10, null, 10 + y); hablar(9, 16 + y, 3); r(12, 14 + y, 2, 1, '#f08a8a');
      return;
    }
    r(8, 3 + y, 16, 5, d.b); r(8, 8 + y, 2, d.largo ? 14 : 4, d.b); r(22, 8 + y, 2, d.largo ? 14 : 4, d.b); r(10, 8 + y, 4, 1, d.b);
    ojos(12, 18, 10 + y); hablar(14, 16 + y, 4);
    r(10, 14 + y, 2, 1, '#f08a8a'); r(20, 14 + y, 2, 1, '#f08a8a');
    return;
  }

  if (d.tipo === 'robot') {
    r(12, 27, 3, 3, d.b); r(17, 27, 3, 3, d.b);
    r(10, 19 + y, 12, 8 - y, d.a); r(13, 21 + y, 6, 3, d.c);
    if (!perfil) { r(7, 20 + y, 3, 4, d.b); r(22, 20 + y, 3, 4, d.b); } else r(14, 20 + y, 3, 5, d.b);
    r(15, 1 + y, 2, 4, d.b); r(14, 0 + y, 4, 2, e.estado === 'habla' ? '#fff3b0' : d.c);  // antena
    if (d.redondo) { r(8, 5 + y, 16, 14, d.a); r(7, 7 + y, 18, 10, d.a); } else r(7, 5 + y, 18, 14, d.a);
    if (espalda) { r(10, 8 + y, 12, 1, d.b); r(10, 11 + y, 12, 1, d.b); r(10, 14 + y, 12, 1, d.b); return; }
    const x0 = perfil ? 7 : 9, w = perfil ? 9 : 14;
    r(x0, 7 + y, w, 10, d.d);
    const brillo = d.c;
    if (perfil) { ojos(9, null, 9 + y, 4, brillo); if (e.boca) r(9, 15 + y, 3, 1, brillo); }
    else { ojos(12, 18, 9 + y, 4, brillo); r(14, 15 + y, 4, e.boca === 2 ? 1 : 0, brillo); if (e.boca === 1) r(15, 15 + y, 2, 1, brillo); }
    return;
  }

  // rana
  r(10, 27, 4, 3, d.b); r(18, 27, 4, 3, d.b);
  r(9, 20 + y, 14, 8 - y, d.a); r(12, 21 + y, 8, 5, oscurecer(d.a, 1.25));
  r(6, 9 + y, 20, 12, d.a); r(7, 8 + y, 18, 1, d.a);
  if (espalda) { r(8, 5 + y, 5, 4, d.a); r(19, 5 + y, 5, 4, d.a); r(10, 12 + y, 3, 2, d.b); r(18, 14 + y, 3, 2, d.b); r(8, 3 + y, 16, 2, d.c); return; }
  r(8, 3 + y, 16, 2, d.c); r(10, 2 + y, 12, 1, d.c);                    // gorro
  if (perfil) { r(6, 5 + y, 6, 5, d.a); r(7, 6 + y, 4, 3, '#ffffff'); ojos(7, null, 6 + y, 2); hablar(6, 16 + y, 6); return; }
  r(7, 5 + y, 6, 5, d.a); r(19, 5 + y, 6, 5, d.a);
  r(8, 6 + y, 4, 3, '#ffffff'); r(20, 6 + y, 4, 3, '#ffffff');
  ojos(9, 21, 6 + y, 2); hablar(11, 16 + y, 10);
  r(8, 14 + y, 2, 1, '#f08a8a'); r(22, 14 + y, 2, 1, '#f08a8a');
}

function contorno(g: CanvasRenderingContext2D, color: string) {
  const img = g.getImageData(0, 0, C, C), p = img.data;
  const [cr, cg, cb] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const lleno = (x: number, y: number) => x >= 0 && y >= 0 && x < C && y < C && p[(y * C + x) * 4 + 3] > 0;
  const borde: number[] = [];
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++)
    if (!lleno(x, y) && (lleno(x - 1, y) || lleno(x + 1, y) || lleno(x, y - 1) || lleno(x, y + 1))) borde.push((y * C + x) * 4);
  for (const i of borde) { p[i] = cr; p[i + 1] = cg; p[i + 2] = cb; p[i + 3] = 255; }
  g.putImageData(img, 0, 0);
}

export function oscurecer(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

export const PROVEEDORES: Record<string, { nombre: string; marca: string; color: string }> = {
  anthropic: { nombre: 'Anthropic', marca: 'A', color: '#d97757' },
  openai: { nombre: 'OpenAI', marca: 'O', color: '#10a37f' },
  google: { nombre: 'Google', marca: 'G', color: '#4285f4' },
  xai: { nombre: 'xAI', marca: 'x', color: '#9aa0a6' },
  otro: { nombre: 'Otro proveedor', marca: '?', color: '#8a8a8a' },
};

/** Insignia del proveedor: el logo de assets/proveedores si existe; si no, un marcador con la inicial. */
export function insignia(proveedor: string): HTMLElement {
  const info = PROVEEDORES[proveedor] ?? PROVEEDORES.otro;
  const caja = document.createElement('span');
  caja.className = 'insignia';
  caja.title = `Agente · ${info.nombre}`;
  caja.style.setProperty('--prov', info.color);
  const marcador = () => { caja.textContent = info.marca; caja.classList.add('marcador'); };
  if (logosFaltan.has(proveedor) || (INCRUSTADOS && !INCRUSTADOS.logos[proveedor])) { marcador(); return caja; }
  const img = document.createElement('img');
  img.alt = '';
  img.src = INCRUSTADOS ? INCRUSTADOS.logos[proveedor] : `/assets/proveedores/${proveedor}.svg`;
  img.onerror = () => { logosFaltan.add(proveedor); img.remove(); marcador(); };
  caja.append(img);
  return caja;
}
const logosFaltan = new Set<string>();
