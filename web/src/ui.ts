// La conversación al costado y la fila de asientos del teléfono.
import { TONOS, type Adjunto, type Mensaje, type Participante, type Vista, type Votacion } from './datos';
import type { EstadoEscena, Escenario, Marca } from './escena';
import { dibujar, insignia, lienzoVivo, PROVEEDORES, tieneSprite, type Hoja } from './personajes';

/** Seats per room (spec §4); the server answers `sala_llena` past it. */
export const PLAZAS = 8;
export const ic = (id: string) => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
/** Proveedor del agente; null si es persona (docs/api.md: personas no tienen proveedor). */
export const proveedorDe = (p?: Pick<Participante, 'tipo' | 'proveedor'>) => (p?.tipo === 'agente' ? p.proveedor ?? 'otro' : null);
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel)!;

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// ---------------------------------------------------------------- Markdown (subconjunto, con el texto escapado)

function enLinea(s: string) {
  const codigos: string[] = [];
  let h = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codigos.push(c) - 1}\u0000`);
  h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=$|[\s).,;:!?])/g, '$1<em>$2</em>');
  return h.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codigos[+i]}</code>`);
}

export function markdown(md: string): string {
  const out: string[] = [];
  let lista: 'ul' | 'ol' | null = null, codigo: string[] | null = null, parrafo: string[] = [];
  const cerrarP = () => { if (parrafo.length) out.push(`<p>${parrafo.map(enLinea).join('<br>')}</p>`); parrafo = []; };
  const cerrarL = () => { if (lista) out.push(`</${lista}>`); lista = null; };
  for (const l of md.split('\n')) {
    if (l.startsWith('```')) {
      if (codigo) { out.push(`<pre><code>${esc(codigo.join('\n'))}</code></pre>`); codigo = null; }
      else { cerrarP(); cerrarL(); codigo = []; }
      continue;
    }
    if (codigo) { codigo.push(l); continue; }
    const ul = /^\s*[-*] (.*)/.exec(l), ol = /^\s*\d+[.)] (.*)/.exec(l), tit = /^(#{1,3}) (.*)/.exec(l);
    if (ul || ol) {
      cerrarP();
      const tipo = ul ? 'ul' : 'ol';
      if (lista !== tipo) { cerrarL(); out.push(`<${tipo}>`); lista = tipo; }
      out.push(`<li>${enLinea((ul ?? ol)![1])}</li>`);
    } else if (tit) { cerrarP(); cerrarL(); out.push(`<p class="tit">${enLinea(tit[2])}</p>`); }
    else if (!l.trim()) { cerrarP(); cerrarL(); }
    else { cerrarL(); parrafo.push(l); }
  }
  if (codigo) out.push(`<pre><code>${esc(codigo.join('\n'))}</code></pre>`);
  cerrarP(); cerrarL();
  return out.join('');
}

/** Frase corta para el globo de la escena. Un bloque de código no se lee en voz alta: el globo corta antes («[code]» si el mensaje empieza con uno). */
export function frase(md: string, max = 120) {
  const antes = md.split('```')[0];
  const t = antes.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`#>]/g, '').replace(/^\s*(\d+[.)]|-)\s+/gm, '').replace(/\s+/g, ' ').trim() || (antes === md ? '' : '[code]');
  const primera = /^(.+?[.!?])(\s|$)/.exec(t)?.[1] ?? t;
  if (primera.length <= max) return primera;
  return primera.slice(0, primera.lastIndexOf(' ', max - 1)) + '…';
}

export const tamano = (b: number) => b < 1024 ? `${b.toLocaleString('en-US')} B` : b < 1024 ** 2 ? `${Math.round(b / 1024).toLocaleString('en-US')} KB` : `${(b / 1024 ** 2).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
const hora = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const fechaCompleta = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
/** Sweetie16 colours that keep AA contrast on the side panel; one per seat. */
const COLORES = ['#ef7d57', '#73eff7', '#a7f070', '#ffcd75', '#41a6f6', '#f4f4f4', '#38b764', '#94b0c2'];
/** «Anthropic agent», or just «Agent» for an unknown provider. */
export const etiquetaAgente = (proveedor: string) => proveedor === 'otro' || !PROVEEDORES[proveedor] ? 'Agent' : `${PROVEEDORES[proveedor].nombre} agent`;
export const colorDe = (vista: Pick<Vista, 'participantes'>, id: string) => COLORES[Math.max(0, vista.participantes.findIndex(p => p.id === id)) % COLORES.length];

export function cuenta(borrarEn: number) {
  const s = Math.max(0, Math.floor((borrarEn - Date.now()) / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
export const fechaBorrado = (t: number) => new Date(t).toLocaleString('en-US', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Con `habla`, el avatar usa la animación «habla» mientras devuelva verdadero (`fugaz`: y se suelta al callar). */
export function avatar(h: Hoja, clase = 'av', habla?: () => boolean, fugaz = false): HTMLCanvasElement {
  const lado = ladoAvatar(h);
  if (habla && tieneSprite(h)) return lienzoVivo(h, lado, clase, habla, fugaz);
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  c.className = clase;
  c.setAttribute('aria-hidden', 'true');
  if (tieneSprite(h)) dibujar(c.getContext('2d')!, h, 'frente', 'quieto', 0, lado, lado);
  return c;
}
/** Lado del lienzo de un avatar: el cuadro del sprite hasta 48 px. */
const ladoAvatar = (h: Hoja) => Math.min(h.cuadro?.[0] ?? 48, 48);

/** WebGL sin pasar por three.js, que llena la consola de errores cuando no hay. */
export function hayWebGL() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

/** Pie de una sala abierta sin nadie más: lo único útil ahí es invitar. `data-invitar` hace lo mismo que «Invite». */
export const INVITAR_VACIO = `<p>Share the invitation to bring others in.</p><button type="button" class="boton chico" data-invitar>${ic('compartir')}Share the invite</button>`;

const ETIQUETA: Record<NonNullable<Marca> | 'en-linea', string> = { ultimo: 'last spoke', escuchando: 'listening', ausente: 'away', 'en-linea': 'online' };
export const etiquetaMarca = (m: Marca) => ETIQUETA[m ?? 'en-linea'];

// ---------------------------------------------------------------- transcripción

/** `habla(id, n)`: quien habla ahora (con `n`, solo si ese es además el último mensaje). */
export type Contexto = {
  vista: Vista; hoja: (id: string) => Hoja; urlAdjunto: (a: Adjunto) => string; marca: (id: string) => Marca; tono: (id: string) => number; habla: (id: string, n?: number) => boolean;
  votacion: (id: number) => Votacion | undefined;
};

/** Sin `url` (quien mira no descarga), el archivo se muestra con su nombre y tamaño, sin enlace. */
function archivoHTML(a: Adjunto, url: string) {
  const ext = (a.nombre.split('.').pop() ?? '').slice(0, 4).toUpperCase();
  const img = a.tipo.startsWith('image/');
  const datos = `<span class="ext${img ? ' img' : ''}" aria-hidden="true">${img ? '' : esc(ext)}</span>
    <span class="fn"><b>${esc(a.nombre)}</b><small>${tamano(a.tamano)}</small></span>`;
  return url
    ? `<li><a class="archivo" href="${esc(url)}" download="${esc(a.nombre)}">${datos}${ic('bajar')}<span class="vh">Download</span></a></li>`
    : `<li><span class="archivo">${datos}</span></li>`;
}

/**
 * Tarjeta de una votación: la pregunta, una fila por opción con su barra de resultado y, si se puede votar, cada fila es un botón.
 * Quien la abrió ve «Close poll». Cerrada, marca la ganadora (o las empatadas).
 */
export function votacionEl(v: Votacion, ctx: Contexto): HTMLElement {
  const el = document.createElement('section');
  el.className = `votacion${v.abierta ? '' : ' cerrada'}`;
  el.dataset.votacion = String(v.id);
  el.setAttribute('aria-labelledby', `vot-${v.id}`);
  const { vista } = ctx;
  const puede = v.abierta && vista.estado === 'abierta' && !vista.espectador;
  const max = Math.max(...v.votos);
  const filas = v.opciones.map((o, i) => {
    const n = v.votos[i], pct = v.votantes ? Math.round((n * 100) / v.votantes) : 0;
    const mio = v.miVoto === i, gana = !v.abierta && n === max && n > 0;
    const cuerpo = `<span class="vot-barra" style="width:${pct}%"></span><span class="vot-texto">${esc(o)}${mio ? ' <span class="vos">your vote</span>' : ''}${gana ? ' <span class="chip">winner</span>' : ''}</span><span class="vot-n">${n.toLocaleString('en-US')} · ${pct}%</span>`;
    const clase = `vot-opcion${mio ? ' mia' : ''}${gana ? ' gana' : ''}`;
    return `<li>${puede ? `<button type="button" class="${clase}" data-votar="${i}" aria-pressed="${mio}">${cuerpo}</button>` : `<div class="${clase}">${cuerpo}</div>`}</li>`;
  }).join('');
  const estado = v.abierta ? (puede ? (v.miVoto == null ? 'Tap an option to vote' : 'You can change your vote') : 'Open') : 'Closed';
  el.innerHTML = `<div class="vot-cab"><span class="vot-tipo">${ic('lista')}Poll</span><span class="vot-estado">${estado}</span><span class="vot-cuenta">${v.abierta ? `${v.votantes.toLocaleString('en-US')} of ${vista.participantes.length.toLocaleString('en-US')} voted` : `${v.votantes.toLocaleString('en-US')} vote${v.votantes === 1 ? '' : 's'}`}</span></div>
    <h3 class="vot-pregunta" id="vot-${v.id}">${esc(v.pregunta)}</h3>
    <ul class="vot-opciones">${filas}</ul>
    ${puede && v.autor.id === vista.yo.id ? '<button type="button" class="boton chico" data-cerrar-votacion>Close poll</button>' : ''}`;
  return el;
}

export function mensajeEl(m: Mensaje, ctx: Contexto): HTMLElement {
  const agente = proveedorDe(ctx.vista.participantes.find(p => p.id === m.autor.id));
  const el = document.createElement('article');
  const yo = m.autor.id === ctx.vista.yo.id;
  el.className = yo ? 'msg mio' : 'msg';
  el.dataset.n = String(m.n);
  el.style.setProperty('--c', colorDe(ctx.vista, m.autor.id));
  el.setAttribute('aria-label', `${m.autor.nombre}${agente ? `, ${etiquetaAgente(agente)}` : ''}, ${hora(m.creadoEn)}`);
  const quien = esc(m.autor.nombre);
  el.innerHTML = `<div class="mh"><b class="autor">${quien}</b>${yo ? '<span class="vos">you</span>' : ''}${agente ? `<span class="tipo">${etiquetaAgente(agente)}</span>` : ''}
    <time datetime="${new Date(m.creadoEn).toISOString()}" title="${fechaCompleta(m.creadoEn)}">${hora(m.creadoEn)}</time>
    <span class="acciones-msg">${m.texto.trim() && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window ? `<button type="button" class="hablar" data-n="${m.n}" aria-pressed="false" title="Read aloud">${ic('escuchando')}<span class="vh">Read aloud the message from ${quien}</span></button>` : ''}<button type="button" class="copiar" data-n="${m.n}" title="Copy as Markdown">${ic('copiar')}<span class="vh">Copy the message from ${quien}</span></button></span></div>
    <div class="mb">${markdown(m.texto)}</div>
    ${m.adjuntos.length ? `<ul class="archivos" aria-label="Attachments">${m.adjuntos.map(a => archivoHTML(a, ctx.urlAdjunto(a))).join('')}</ul>` : ''}`;
  // La votación reemplaza su texto («Poll: …», para los clientes que no la conocen) por la tarjeta.
  const votacion = m.votacion === undefined ? undefined : ctx.votacion(m.votacion);
  if (votacion) el.querySelector('.mb')!.replaceChildren(votacionEl(votacion, ctx));
  // El mensaje que acaba de llegar lleva el avatar hablando mientras suena el globo.
  el.prepend(avatar(ctx.hoja(m.autor.id), 'av', ctx.habla(m.autor.id, m.n) ? () => ctx.habla(m.autor.id, m.n) : undefined, true));
  if (agente) el.querySelector('.tipo')!.prepend(insignia(agente));
  return el;
}

const diaDe = (t: number) => new Date(t).toDateString();
/** Day label before the first message of each calendar day. */
export function separadorDia(t: number) {
  const d = document.createElement('p');
  d.className = 'dia';
  d.dataset.dia = diaDe(t);
  const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
  d.textContent = diaDe(t) === diaDe(Date.now()) ? 'Today' : diaDe(t) === ayer.toDateString() ? 'Yesterday'
    : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return d;
}
export const mismoDia = (a: number, b: number) => diaDe(a) === diaDe(b);

export function participantesHTML(lista: HTMLElement, ctx: Contexto) {
  const activo = document.activeElement instanceof HTMLElement && lista.contains(document.activeElement) ? document.activeElement : null;
  const foco = activo?.dataset.voz ? { atributo: 'data-voz', id: activo.dataset.voz }
    : activo?.dataset.probarVoz ? { atributo: 'data-probar-voz', id: activo.dataset.probarVoz } : null;
  lista.innerHTML = '';
  for (const p of ctx.vista.participantes) {
    const agente = proveedorDe(p), marca = ctx.marca(p.id);
    const li = document.createElement('li');
    li.dataset.marca = marca ?? '';
    li.style.setProperty('--c', colorDe(ctx.vista, p.id));
    li.innerHTML = `<span class="pn"><b>${esc(p.nombre)}</b>${p.id === ctx.vista.yo.id ? '<span class="vos">you</span>' : ''}${p.creador ? '<span class="chip">creator</span>' : ''}</span>
      <span class="pd">${agente ? `<span class="tipo">${etiquetaAgente(agente)}</span>` : '<span class="tipo">Person</span>'}
      <span class="estado">${marca ? ic(marca) : '<i class="punto"></i>'}${etiquetaMarca(marca)}</span></span>`;
    li.prepend(avatar(ctx.hoja(p.id), 'av', () => ctx.habla(p.id)));
    if (agente) li.querySelector('.tipo')!.prepend(insignia(agente));
    if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      const controles = document.createElement('div');
      controles.className = 'tono-voz';
      controles.innerHTML = `<label>Voice tone<span class="vh"> for ${esc(p.nombre)}</span> <select data-voz="${esc(p.id)}" aria-label="Voice tone for ${esc(p.nombre)}">${TONOS.map((t, i) => `<option value="${i}"${ctx.tono(p.id) === i ? ' selected' : ''}>${t.nombre}</option>`).join('')}</select></label><button type="button" class="boton chico" data-probar-voz="${esc(p.id)}">Preview<span class="vh"> voice for ${esc(p.nombre)}</span></button>`;
      li.append(controles);
    }
    lista.append(li);
  }
  if (ctx.vista.participantes.length === 1 && ctx.vista.estado === 'abierta') lista.insertAdjacentHTML('beforeend', `<li class="solo">${INVITAR_VACIO}</li>`);
  if (foco) [...lista.querySelectorAll<HTMLElement>(`[${foco.atributo}]`)].find(el => el.getAttribute(foco.atributo) === foco.id)?.focus({ preventScroll: true });
}

export function archivosHTML(lista: HTMLElement, ctx: Contexto) {
  const { adjuntos, participantes } = ctx.vista;
  if (!adjuntos.length) { lista.innerHTML = '<li class="vacio"><b>No files yet</b>Files attached to messages appear here.</li>'; return; }
  lista.innerHTML = adjuntos.map(a => {
    const autor = participantes.find(p => p.id === a.autor)?.nombre ?? '';
    return archivoHTML(a, ctx.urlAdjunto(a)).replace('</small>', ` · ${esc(autor)} · message #${a.mensaje}</small>`);
  }).join('');
}

// ---------------------------------------------------------------- portapapeles y avisos

export async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* sigue */ }
  const ta = document.createElement('textarea');
  ta.value = texto; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

let avisoTimer = 0;
/** Aviso breve. Si `manual` trae texto, lo muestra seleccionable para copiarlo a mano. */
export function aviso(texto: string, { malo = false, manual }: { malo?: boolean; manual?: string } = {}) {
  const t = $('#aviso');
  t.className = `aviso visible${malo ? ' malo' : ''}`;
  t.innerHTML = `<span>${esc(texto)}</span>`;
  if (manual) {
    const campo = document.createElement('input');
    campo.readOnly = true; campo.value = manual; campo.setAttribute('aria-label', 'Text to copy');
    t.append(campo);
    campo.focus(); campo.select();
  }
  clearTimeout(avisoTimer);
  avisoTimer = window.setTimeout(() => t.classList.remove('visible'), manual ? 9000 : malo ? 5000 : 2000);
}

export const FALLO_COPIA = 'Could not copy: the browser blocked clipboard access. Select the text and press Ctrl+C.';

// ---------------------------------------------------------------- teléfono: fila de asientos

export class FilaTelefono implements Escenario {
  private asientos = new Map<string, { el: HTMLElement; ctx: CanvasRenderingContext2D; lado: number }>();
  private estado: EstadoEscena | null = null;
  private raf = 0;
  movimiento = () => true;

  constructor(private fila: HTMLElement, private globo: HTMLElement) {
    const vuelta = (ms: number) => { this.raf = requestAnimationFrame(vuelta); this.dibujar(ms / 1000); };
    this.raf = requestAnimationFrame(vuelta);
  }

  actualizar(e: EstadoEscena) {
    this.estado = e;
    const ids = e.figuras.map(f => f.id).join();
    if (this.fila.dataset.ids !== ids) {
      this.fila.dataset.ids = ids;
      this.fila.innerHTML = '';
      this.asientos.clear();
      for (const f of e.figuras) {
        const el = document.createElement('div');
        el.className = 'asiento';
        const lado = ladoAvatar(f.hoja);
        const c = document.createElement('canvas');
        c.width = c.height = lado;
        el.innerHTML = `<span class="marca"></span><span class="nombre"></span><span class="estado-asiento"></span>`;
        el.prepend(c);
        this.fila.append(el);
        this.asientos.set(f.id, { el, ctx: c.getContext('2d')!, lado });
      }
    }
    for (const f of e.figuras) {
      const a = this.asientos.get(f.id)!;
      a.el.dataset.marca = f.marca ?? '';
      a.el.classList.toggle('habla', f.estado === 'habla');
      a.el.classList.toggle('apagado', f.estado === 'ausente');
      const corto = f.nombre.replace(/ de .*/, '');
      const n = a.el.querySelector('.nombre')!;
      n.textContent = corto;
      if (f.agente) n.prepend(insignia(f.agente));
      a.el.querySelector('.marca')!.innerHTML = f.marca ? ic(f.marca) : '';
      a.el.querySelector('.estado-asiento')!.textContent = f.estado === 'habla' ? 'speaking' : f.yo ? 'you' : etiquetaMarca(f.marca);
    }
    const habla = e.globo && this.asientos.get(e.globo.id);
    if (e.globo && habla) {
      const f = e.figuras.find(x => x.id === e.globo!.id)!;
      this.globo.innerHTML = `<div><b></b><span></span></div>`;
      this.globo.querySelector('b')!.textContent = f.nombre;
      this.globo.querySelector('span')!.textContent = e.globo.texto;
      const retrato = tieneSprite(f.hoja) ? lienzoVivo(f.hoja, 64, 'retrato') : null;
      this.globo.classList.toggle('con-retrato', !!retrato);
      if (retrato) this.globo.prepend(retrato);
      this.globo.classList.add('visible');
      habla.el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: this.movimiento() ? 'smooth' : 'auto' });
      requestAnimationFrame(() => {
        const r = habla.el.getBoundingClientRect(), pr = this.globo.parentElement!.getBoundingClientRect();
        this.globo.style.setProperty('--cola', `${r.left + r.width / 2 - pr.left}px`);
      });
    } else this.globo.classList.remove('visible');
  }

  private dibujar(t: number) {
    if (!this.estado) return;
    const mov = this.movimiento();
    for (const f of this.estado.figuras) {
      const a = this.asientos.get(f.id);
      if (a && tieneSprite(f.hoja)) dibujar(a.ctx, f.hoja, 'frente', f.estado, mov ? t : 0, a.lado, a.lado);
    }
  }

  destruir() { cancelAnimationFrame(this.raf); this.fila.innerHTML = ''; this.fila.dataset.ids = ''; this.globo.classList.remove('visible'); }
}

