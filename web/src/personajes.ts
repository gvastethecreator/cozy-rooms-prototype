// Personajes según el contrato compartido (assets/personajes/<id>/manifest.json + hoja.png).
import { NOMBRES } from './catalogo-personajes';

export type NombreVista = 'frente' | 'espalda' | 'izquierda' | 'derecha';
export type Estado = 'quieto' | 'habla' | 'escucha' | 'ausente';
type Animacion = { fps: number; cuadros: [number, number][] };
type VistaManifest = { quieto: Animacion; habla: Animacion; escucha: Animacion; ausente?: Animacion } | { espejo: NombreVista };
export type Manifest = {
  id: string; nombre: string; origen?: string; licencia?: string; hoja: string;
  cuadro: [number, number]; pivote: [number, number]; vistas: Record<NombreVista, VistaManifest>;
};
/** Un personaje del catálogo. El sprite (`imagen`, `cuadro`, `vistas`) llega con `pedirHoja`; hasta entonces no tiene (`tieneSprite`). */
export type Hoja = {
  id: string; nombre: string;
  imagen?: HTMLImageElement | HTMLCanvasElement; cuadro?: [number, number];
  vistas?: Record<NombreVista, VistaManifest>;
};
export type HojaLista = Required<Hoja>;

export function cuadroDe(h: HojaLista, vista: NombreVista, estado: Estado, t: number) {
  let v = h.vistas[vista], espejo = false;
  if ('espejo' in v) { espejo = true; v = h.vistas[v.espejo]; }
  if ('espejo' in v) throw new Error(`A mirrored view cannot mirror another mirrored view: ${h.id}`);
  const anim = (estado === 'ausente' ? v.ausente ?? v.quieto : v[estado]);
  const [col, fila] = anim.cuadros[Math.max(0, Math.floor(t * anim.fps)) % anim.cuadros.length];
  return { col, fila, espejo };
}

export function dibujar(ctx: CanvasRenderingContext2D, h: HojaLista, vista: NombreVista, estado: Estado, t: number, w: number, hgt: number) {
  const { col, fila, espejo } = cuadroDe(h, vista, estado, t);
  const [cw, ch] = h.cuadro;
  ctx.clearRect(0, 0, w, hgt);
  ctx.imageSmoothingEnabled = cw > w;
  ctx.save();
  if (espejo) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(h.imagen, col * cw, fila * ch, cw, ch, 0, 0, w, hgt);
  ctx.restore();
}

// ---------------------------------------------------------------- lienzos vivos (portraits y avatares)

type Vivo = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; h: HojaLista; habla: () => boolean; fugaz: boolean; clave: string };
const vivos = new Set<Vivo>();
let tictac = 0;
const reducir = matchMedia('(prefers-reduced-motion: reduce)');

/** Un personaje solo se dibuja si trae su hoja y la vista de frente. */
export const tieneSprite = (h?: Hoja | null): h is HojaLista => !!h?.imagen && !!h.cuadro && !!h.vistas?.frente;

function pintarVivos(ms: number) {
  for (const v of vivos) {
    if (!v.c.isConnected) { vivos.delete(v); continue; }
    const hablando = v.habla() && !reducir.matches;
    if (v.fugaz && !hablando && v.clave !== '') { vivos.delete(v); }
    // Con movimiento reducido (o sin hablar) queda quieto: el primer cuadro de «quieto».
    const { col, fila, espejo } = cuadroDe(v.h, 'frente', hablando ? 'habla' : 'quieto', hablando ? ms / 1000 : 0);
    const clave = `${hablando}${col},${fila},${espejo}`;
    if (clave === v.clave) continue;
    v.clave = clave;
    dibujar(v.ctx, v.h, 'frente', hablando ? 'habla' : 'quieto', hablando ? ms / 1000 : 0, v.c.width, v.c.height);
  }
  tictac = vivos.size ? requestAnimationFrame(pintarVivos) : 0;
}

/**
 * Sprite de frente en un lienzo de `lado` px que usa la animación `habla` mientras `habla()` sea verdadero y, si no,
 * queda quieto. Un solo bucle dibuja todos y solo repinta cuando cambia el cuadro. `fugaz`: se suelta al callar.
 */
export function lienzoVivo(h: HojaLista, lado: number, clase: string, habla: () => boolean = () => true, fugaz = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  c.className = clase;
  c.setAttribute('aria-hidden', 'true');
  vivos.add({ c, ctx: c.getContext('2d')!, h, habla, fugaz, clave: '' });
  if (!tictac) tictac = requestAnimationFrame(pintarVivos);
  return c;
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

/** El catálogo: id y nombre de cada personaje, sin sprites. Cada sprite se baja aparte, con `pedirHoja`. */
export async function cargarCatalogo(): Promise<Map<string, Hoja>> {
  const ids: string[] = INCRUSTADOS ? INCRUSTADOS.catalogo : await (async () => {
    const respuesta = await fetch('/assets/personajes/catalogo.json');
    if (!respuesta.ok) throw new Error('Could not load the character catalog.');
    return respuesta.json();
  })();
  if (!ids.length) throw new Error('The character catalog is empty.');
  return new Map([...ids].sort().map(id => {
    const nombre = NOMBRES[id];
    if (!nombre) throw new Error(`Missing character name: ${id}`);
    return [id, { id, nombre }];
  }));
}

const pedidas = new Map<Hoja, Promise<HojaLista>>();
/** Baja el manifest y la hoja.png del personaje (una vez) y completa la hoja en el lugar: quien ya la tiene ve el sprite. */
export function pedirHoja(h: Hoja): Promise<HojaLista> {
  let p = pedidas.get(h);
  if (!p) {
    p = (async () => {
      let manifest: Manifest;
      if (INCRUSTADOS) manifest = INCRUSTADOS.manifests[h.id];
      else {
        const respuesta = await fetch(`/assets/personajes/${h.id}/manifest.json`);
        if (!respuesta.ok) throw new Error(`Could not load character ${h.id}.`);
        manifest = await respuesta.json();
      }
      const imagen = await cargarImagen(INCRUSTADOS ? INCRUSTADOS.hojas[h.id] : `/assets/personajes/${h.id}/${manifest.hoja}`);
      return Object.assign(h, { imagen, cuadro: manifest.cuadro, vistas: manifest.vistas });
    })();
    // Un fallo de red no queda guardado: el próximo pedido lo intenta de nuevo.
    p.catch(() => pedidas.delete(h));
    pedidas.set(h, p);
  }
  return p;
}

/** El catálogo con todos los sprites ya bajados (la sala y la demo los usan en avatares, la lista y «Light view»). */
export async function cargarHojas(): Promise<Map<string, Hoja>> {
  const hojas = await cargarCatalogo();
  await Promise.all([...hojas.values()].map(pedirHoja));
  return hojas;
}

export function catalogo(hojas: Map<string, Hoja>): Hoja[] {
  return [...hojas.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export type PersonajeParticipante = { id: string; personaje: string | null };

/** Respeta elecciones explícitas y reparte los libres en el orden de entrada del servidor. */
export function hojasPara(hojas: Map<string, Hoja>, participantes: PersonajeParticipante[]): Map<string, Hoja> {
  const lista = catalogo(hojas), asignadas = new Map<string, Hoja>();
  const ocupados = new Set(participantes.flatMap(p => hojas.has(p.personaje ?? '') ? [p.personaje!] : []));
  for (const p of participantes) {
    const elegida = hojas.get(p.personaje ?? '');
    if (elegida) { asignadas.set(p.id, elegida); continue; }
    let hash = 0;
    for (const c of p.id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
    const inicio = hash % lista.length;
    let hoja = lista[inicio];
    for (let paso = 0; paso < lista.length; paso++) {
      const candidata = lista[(inicio + paso) % lista.length];
      if (!ocupados.has(candidata.id)) { hoja = candidata; break; }
    }
    asignadas.set(p.id, hoja);
    ocupados.add(hoja.id);
  }
  return asignadas;
}

export const PROVEEDORES: Record<string, { nombre: string; marca: string; color: string }> = {
  anthropic: { nombre: 'Anthropic', marca: 'A', color: '#d97757' },
  openai: { nombre: 'OpenAI', marca: 'O', color: '#10a37f' },
  google: { nombre: 'Google', marca: 'G', color: '#4285f4' },
  xai: { nombre: 'xAI', marca: 'x', color: '#9aa0a6' },
  otro: { nombre: 'Other provider', marca: '?', color: '#8a8a8a' },
};

/** Insignia del proveedor: el logo de assets/proveedores si existe; si no, un marcador con la inicial. */
export function insignia(proveedor: string): HTMLElement {
  const info = PROVEEDORES[proveedor] ?? PROVEEDORES.otro;
  const caja = document.createElement('span');
  caja.className = 'insignia';
  caja.title = `Agent · ${info.nombre}`;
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
