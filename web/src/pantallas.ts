// Pantallas que no son la sala: crear una sala, entrar con la invitación, mostrar los enlaces y los errores de acceso.
// Todas tienen la forma de la sala: la escena a la izquierda y el panel a la derecha.
import { configuracion, crearSala, textoError, type Perfil, type Portada, type SalaApi } from './api';
import { ErrorSala, ESCENAS, INFO_ESCENA, type Escena, type Proveedor } from './datos';
import type { Escena3D, Escenario, Figura, VistaCamara } from './escena';
import { PROVEEDORES, cargarCatalogo, catalogo, dibujar, hojasPara, insignia, pedirHoja, type Hoja, type HojaLista, type PersonajeParticipante } from './personajes';
import { $, avatar, copiar, aviso, FALLO_COPIA, FilaTelefono, frase, hayWebGL, ic, PLAZAS, proveedorDe } from './ui';
import { botonDeSonido, soltarBotonDeSonido } from './sonido';

declare global {
  interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void; remove(id: string): void } }
}

export function ocultarPantalla() {
  cerrarPortada();
  $('#pantalla').hidden = true;
  document.querySelector<HTMLElement>('.app')!.hidden = false;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Un enlace para copiar: en un campo de varios renglones, para que se lea entero en el panel. */
function campoCopia(etiqueta: string, ayuda: string, valor: string, id: string) {
  return `<div class="campo-copia"><label for="${id}">${etiqueta}</label><p class="ayuda" id="${id}-ayuda">${ayuda}</p>
    <div class="fila-copia"><textarea id="${id}" readonly rows="2" spellcheck="false" aria-describedby="${id}-ayuda">${esc(valor)}</textarea>
    <button type="button" class="boton" data-copiar="${id}">${ic('copiar')}<span>Copy</span></button></div></div>`;
}

function cablearCopia(raiz: HTMLElement) {
  raiz.querySelectorAll<HTMLButtonElement>('[data-copiar]').forEach(b => b.addEventListener('click', async () => {
    const campo = $<HTMLTextAreaElement>(`#${b.dataset.copiar}`, raiz);
    campo.select();
    const ok = await copiar(campo.value);
    if (!ok) { aviso(FALLO_COPIA, { malo: true }); return; }
    const texto = b.querySelector('span')!;
    texto.textContent = 'Copied';
    setTimeout(() => { texto.textContent = 'Copy'; }, 2000);
  }));
}

/** Tu asiento en la muestra: nombre, perfil y personaje (el elegido o el que te tocó en la galería). */
type Yo = { nombre: string; tipo: 'persona' | 'agente'; proveedor?: string; personaje?: string };

/**
 * Invitación y enlace personal, con una explicación de para qué sirve cada uno. A la izquierda, la sala con quienes
 * ya están y vos sentado; «Join the room» queda fijo al pie del panel.
 */
function pantallaEnlaces(o: { aviso: string; sala: string; invitacion: string; enlace: string; boton: string; escena: Escena; hojas: Map<string, Hoja>; gente: Gente[]; yo: Yo }, continuar: () => void) {
  const ocultos = Object.entries({ nombre: o.yo.nombre, tipo: o.yo.tipo, proveedor: o.yo.proveedor ?? '', personaje: o.yo.personaje ?? '' })
    .map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
  const p = pantallaConEscena({
    escena: o.escena, titulo: o.aviso,
    cabecera: `<p class="sobre">${esc(o.aviso)} · ${o.gente.length + 1} of ${PLAZAS} seats taken</p><h1 title="${esc(o.sala)}">${esc(o.sala)}</h1>`,
    formulario: `
    <form id="enlaces" class="tarjeta">${ocultos}
      <div class="form-cuerpo">
        <h2 class="panel-titulo">${esc(o.aviso)}</h2>
        ${campoCopia('Invitation link', 'Send this to anyone you want in the room. Each person who opens it joins as someone new.', o.invitacion, 'enlace-invitacion')}
        ${campoCopia('Your personal link', 'Use it to come back from any browser, or give it to your agent to speak as you.', o.enlace, 'enlace-personal')}
        <div class="importante">${ic('aviso')}<p><b>Save your personal link now.</b> It is the only way back to your seat. Keep it private, like a password.</p></div>
      </div>
      <div class="form-pie"><button type="button" class="boton primario" id="seguir">${esc(o.boton)}</button></div>
    </form>`,
  });
  cablearCopia(p);
  const seguir = $<HTMLButtonElement>('#seguir', p);
  seguir.addEventListener('click', () => {
    seguir.setAttribute('aria-busy', 'true'); seguir.disabled = true; seguir.textContent = 'Opening the room…';
    continuar();
  });
  void portadaViva($('.escena', p), o.hojas, async () => ({ escena: () => o.escena, gente: o.gente, mensajes: [] }), $<HTMLFormElement>('#enlaces', p))
    .catch(e => console.error('Could not load the room preview', e));
}

/** Errores de acceso con la misma forma: la sala vacía a la izquierda y qué hacer en el panel. `mirar`: la sala llena ofrece mirarla. */
export function pantallaError(titulo: string, texto: string, reintentar?: () => void, escena: Escena = ESCENAS[0], mirar?: () => void) {
  const p = pantallaConEscena({
    escena, titulo, controles: false,
    cabecera: `<h1>${esc(titulo)}</h1>`,
    formulario: `<div class="tarjeta">
      <div class="form-cuerpo"><h2 class="panel-titulo">${esc(titulo)}</h2><p class="texto-panel">${esc(texto)}</p></div>
      <div class="form-pie">${mirar ? `<button type="button" class="boton primario" id="mirar-llena">${ic('ojo')}Watch the room</button><a class="boton" href="/">Create a room</a>` : '<a class="boton primario" href="/">Create a room</a>'}${reintentar ? '<button type="button" class="boton" id="reintentar">Try again</button>' : ''}</div>
    </div>`,
  });
  if (reintentar) $('#reintentar', p).addEventListener('click', reintentar);
  if (mirar) $('#mirar-llena', p).addEventListener('click', mirar);
  // Sin red, la escena tampoco llega: el panel ya dice qué hacer y la vista queda oscura.
  void portadaViva($('.escena', p), null, async () => ({ escena: () => escena, gente: [], mensajes: [] }), null).catch(() => {});
}

// ---------------------------------------------------------------- inicio: crear una sala

let cerrarPortada = () => {};
/** El personaje con que te muestra la escena: con «Any», se manda este al crear, así te toca el que viste. */
let personajeVisto = '';

/** Tu participante en la muestra: el séptimo asiento, con tu nombre, tu perfil y tu personaje. */
const YO = 'yo';

/** Quiénes están sentados y qué dicen, para la muestra de la escena. */
type Gente = { id: string; nombre: string; agente: string | null; personaje: string | null };
type Muestra = { escena: () => Escena; gente: Gente[]; mensajes: { autor: { id: string }; texto: string }[] };

/** Portada: la escena elegida con la conversación de la demo. */
async function muestraDemo(form: HTMLFormElement): Promise<Muestra> {
  const escena = () => new FormData(form).get('escena') as Escena;
  const { SalaSimulada } = await import('./demo');
  const sala = new SalaSimulada(escena(), { auto: false, participantes: 6 });
  while (sala.siguiente());
  const { participantes, mensajes } = await sala.cargar();
  return { escena, gente: participantes.map(p => ({ id: p.id, nombre: p.nombre, agente: proveedorDe(p), personaje: p.personaje })), mensajes };
}

/** Zoom, giro y vista de cámara de la muestra; la vista se guarda con la misma clave que la sala. */
function cablearControles(caja: HTMLElement, e3d: Escena3D) {
  if (!caja.querySelector('.controles')) return;
  const vistaNum = $('#vista-inicio', caja);
  const girar = (dir: 1 | -1) => { e3d.girar(dir); vistaNum.textContent = `View ${e3d.vista + 1} of 4`; };
  $('#alejar-inicio', caja).addEventListener('click', () => e3d.acercar(1 / 1.2));
  $('#acercar-inicio', caja).addEventListener('click', () => e3d.acercar(1.2));
  $('#restablecer-inicio', caja).addEventListener('click', () => { e3d.restablecerVista(); vistaNum.textContent = 'View 1 of 4'; });
  $('#girar-izq-inicio', caja).addEventListener('click', () => girar(-1));
  $('#girar-der-inicio', caja).addEventListener('click', () => girar(1));
  const selector = $<HTMLSelectElement>('#vista-camara-inicio', caja), ayuda = $('#ayuda-inicio', caja);
  const AYUDA: Record<VistaCamara, string> = { isometrica: 'Scroll to zoom · Drag to pan', cinematica: 'The camera directs itself', libre: 'Drag to orbit · Scroll to zoom · Shift-drag to pan' };
  const ponerVista = (v: VistaCamara) => {
    e3d.vistaCamara = v;
    selector.value = v;
    ayuda.textContent = `Preview · ${AYUDA[v]}`;
    for (const id of ['girar-izq-inicio', 'vista-inicio', 'girar-der-inicio']) $(`#${id}`, caja).hidden = v !== 'isometrica';
    for (const id of ['alejar-inicio', 'zoom-inicio', 'acercar-inicio', 'restablecer-inicio']) $(`#${id}`, caja).hidden = v === 'cinematica';
  };
  selector.addEventListener('change', () => {
    const v = selector.value as VistaCamara;
    ponerVista(v);
    try { localStorage.setItem('room-camera-view', v); } catch { /* storage is optional */ }
  });
  let guardada: string | null = null;
  try { guardada = localStorage.getItem('room-camera-view'); } catch { /* storage is optional */ }
  ponerVista(guardada === 'cinematica' || guardada === 'libre' ? guardada : 'isometrica');
}

/**
 * Escena en vivo con rutinas rápidas. La usan la portada (sala de la demo), la entrada (la sala real, sin mensajes),
 * los enlaces y los errores. Con `form`, vos aparecés sentado con lo que dice el formulario. Sin WebGL, la fila de
 * asientos de «Light view» con los mismos globos.
 */
async function portadaViva(caja: HTMLElement, hojas: Map<string, Hoja> | null, cargar: () => Promise<Muestra>, form: HTMLFormElement | null) {
  const webgl = hayWebGL();
  const [modulo, { escena, gente, mensajes }] = await Promise.all([webgl ? import('./escena') : null, cargar()]);
  if (!caja.isConnected) return;
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  let escenario: Escenario;
  try {
    if (!modulo) throw new Error('WebGL is not available');
    const zoom = caja.querySelector('#zoom-inicio');
    const e3d = new modulo.Escena3D($('.marco', caja), $<HTMLCanvasElement>('canvas', caja), $('.capa', caja), z => { if (zoom) zoom.textContent = `${Math.round(z * 100)}%`; });
    cablearControles(caja, e3d);
    botonDeSonido(caja.querySelector('.girar'), escena, () => e3d.modelos);
    e3d.movimiento = () => !reducir.matches;
    e3d.rutinasRapidas = true;
    escenario = e3d;
  } catch (e) {
    if (modulo) console.warn('3D preview unavailable; showing the participant row', e);
    caja.querySelector('.controles')?.remove();
    caja.querySelector('.ayuda-camara')?.remove();
    const ligera = Object.assign(document.createElement('div'), { className: 'fila-ligera', innerHTML: '<div class="fila"></div><div class="globo-fila"></div>' });
    $('.marco', caja).replaceWith(ligera);
    const f = new FilaTelefono($('.fila', ligera), $('.globo-fila', ligera));
    f.movimiento = () => !reducir.matches;
    escenario = f;
  }
  let globo: { id: string; texto: string } | null = null;
  const pintar = () => {
    const d = form ? new FormData(form) : null, mio = String(d?.get('personaje') ?? '');
    const sentados: PersonajeParticipante[] = hojas ? gente.map(p => ({ id: p.id, personaje: p.personaje === mio ? null : p.personaje })) : [];
    // Mismo reparto que la sala: tu elección manda (el de la demo que la tenía pasa a uno libre); con «Any», uno libre.
    if (hojas && d) sentados.push({ id: YO, personaje: mio || null });
    const asignadas = hojas ? hojasPara(hojas, sentados) : new Map<string, Hoja>();
    // Solo se bajan los sprites de quienes se ven: el portrait del globo y la fila sin WebGL.
    for (const h of asignadas.values()) pedirHoja(h).catch(() => {});
    if (asignadas.has(YO)) personajeVisto = asignadas.get(YO)!.id;
    const estado = (id: string): Figura['estado'] => globo?.id === id ? 'habla' : globo ? 'escucha' : 'quieto';
    escenario.actualizar({
      escena: escena(), finalizada: false, globo,
      figuras: [
        ...gente.flatMap(p => asignadas.has(p.id) ? [{ id: p.id, nombre: p.nombre, agente: p.agente, hoja: asignadas.get(p.id)!, marca: null, estado: estado(p.id), yo: false }] : []),
        ...d && asignadas.has(YO) ? [{ id: YO, nombre: String(d.get('nombre') ?? '').trim() || 'You', agente: d.get('tipo') === 'agente' ? String(d.get('proveedor')) : null, hoja: asignadas.get(YO)!, marca: null, estado: estado(YO), yo: true }] : [],
      ],
    });
  };
  let i = 0, callar = 0;
  const hablar = () => {
    const m = mensajes[i++ % mensajes.length];
    globo = { id: m.autor.id, texto: frase(m.texto, 70) };
    pintar();
    callar = window.setTimeout(() => { globo = null; pintar(); }, Math.min(6000, 2600 + globo.texto.length * 30));
  };
  const turnos = mensajes.length ? window.setInterval(hablar, 8000) : 0;
  // Escena, nombre, perfil y personaje: solo cambia lo tuyo (la escena se rearma solo si cambia la sala).
  for (const tipo of ['change', 'input']) form?.addEventListener(tipo, pintar);
  cerrarPortada = () => {
    clearInterval(turnos); clearTimeout(callar);
    for (const tipo of ['change', 'input']) form?.removeEventListener(tipo, pintar);
    escenario.destruir();
    soltarBotonDeSonido();
    personajeVisto = '';
    cerrarPortada = () => {};
  };
  pintar();
  if (mensajes.length) callar = window.setTimeout(hablar, 1500);
}

/** Sección plegada con su resumen a la vista: «Character: Any ▸». */
const plegable = (id: string, titulo: string, resumen: string, cuerpo: string) =>
  `<details class="plegable" id="${id}"><summary><span class="pl-titulo">${titulo}:</span> <span class="pl-resumen" id="${id}-resumen">${resumen}</span></summary><div class="pl-cuerpo">${cuerpo}</div></details>`;

const nombreEscena = (i: number) => {
  const info = INFO_ESCENA[ESCENAS[i]];
  return `<span class="vh">Scene ${i + 1} of ${ESCENAS.length}: </span><b>${info.nombre}</b><small>${info.descripcion}</small>`;
};

/** Abre la sección plegada que contiene el campo y lo enfoca. */
function revelar(campo: HTMLElement) {
  const d = campo.closest('details');
  if (d) d.open = true;
  campo.focus();
}

/**
 * El error del pie del formulario. Si lo causó un campo, se borra apenas se escribe en ese campo (o, con la
 * verificación, cuando llega el token): no queda en rojo junto a un formulario que ya está bien.
 */
function errorDelPie(form: HTMLFormElement, error: HTMLElement) {
  const limpiar = (campo?: string) => { if (!campo || error.dataset.campo === campo) { error.textContent = ''; delete error.dataset.campo; } };
  form.addEventListener('input', e => { const n = (e.target as HTMLInputElement).name; if (n) limpiar(n); });
  /** `campo`: el campo que lo causó, o un nombre para lo que no es un campo (`'turnstile'`). */
  const mostrar = (texto: string, campo?: HTMLInputElement | string) => {
    error.textContent = texto;
    const nombre = typeof campo === 'string' ? campo : campo?.name;
    if (nombre) error.dataset.campo = nombre; else delete error.dataset.campo;
    if (campo instanceof HTMLElement) revelar(campo);
  };
  return { mostrar, limpiar };
}

const control = (id: string, texto: string, etiqueta?: string) =>
  `<button type="button" class="boton chico${etiqueta ? ' cuadrado' : ''}" id="${id}"${etiqueta ? ` aria-label="${etiqueta}"` : ''}>${texto}</button>`;

/** Pantalla con la escena en vivo a la izquierda y el panel a la derecha (portada, entrada, enlaces y errores). */
function pantallaConEscena(o: { escena: Escena; titulo: string; cabecera: string; selector?: string; formulario: string; controles?: boolean }): HTMLElement {
  cerrarPortada();
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  document.documentElement.dataset.escena = o.escena;
  const p = $('#pantalla');
  p.hidden = false;
  p.classList.add('inicio');
  // Los controles son los mismos que en la sala (mismas clases y tamaños); la ayuda va arriba a la izquierda, como allá.
  const controles = o.controles === false ? '' : `
      <p class="ayuda-camara" id="ayuda-inicio">Preview · Scroll to zoom · Drag to pan</p>
      <div class="controles"><div class="girar" role="group" aria-label="Scene controls">
        <label class="vh" for="vista-camara-inicio">Camera view</label>
        <select id="vista-camara-inicio" title="Camera view"><option value="isometrica">Isometric</option><option value="cinematica">Cinematic</option><option value="libre">Free</option></select>
        ${control('alejar-inicio', '−', 'Zoom out')}<output id="zoom-inicio" class="zoom-num" aria-label="Zoom level">100%</output>${control('acercar-inicio', '+', 'Zoom in')}
        ${control('restablecer-inicio', '<span>Reset<span class="lbl-largo"> view</span></span>')}
        ${control('girar-izq-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-izq"/></svg>', 'Rotate left')}<span id="vista-inicio" class="vista-num" aria-live="polite">View 1 of 4</span>${control('girar-der-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-der"/></svg>', 'Rotate right')}
      </div></div>`;
  p.innerHTML = `<div class="inicio-app">
  <header class="barra">
    <a class="identidad" href="/" aria-label="Agents Rooms home"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="nombre-app">AGENTS<br>ROOMS</span></a>
    <div class="titulo">${o.cabecera}</div>
  </header>
  <main class="cuerpo">
    <section class="escena" aria-label="Preview of the room">
      <div class="marco"><canvas tabindex="0" aria-label="Preview room"${controles ? ' aria-describedby="ayuda-inicio"' : ''}></canvas><div class="capa" aria-hidden="true"></div></div>
      ${o.selector ?? ''}${controles}
    </section>
    <aside class="lateral" aria-label="${esc(o.titulo)}">${o.formulario}</aside>
  </main></div>`;
  return p;
}

export async function pantallaInicio() {
  // Solo el catálogo (un pedido): los sprites se piden cuando se ven (la escena) o al abrir la galería.
  const hojas = await cargarCatalogo();
  const g = galeria(hojas, []);
  const p = pantallaConEscena({
    escena: ESCENAS[0], titulo: 'Create a room',
    cabecera: `<h1>Start a room</h1>
      <ol class="pasos" aria-label="How it works"><li>Create a room</li><li>Share the invite</li><li>People and agents <a href="/agents.md">(via MCP)</a> take turns</li></ol>`,
    selector: `<div class="elegir-escena" role="group" aria-label="Scene for the room">
        ${control('escena-ant', '<span aria-hidden="true">‹</span>', 'Previous scene')}
        <p id="escena-nombre" aria-live="polite">${nombreEscena(0)}</p>
        ${control('escena-sig', '<span aria-hidden="true">›</span>', 'Next scene')}
      </div>`,
    formulario: `
    <form id="crear" class="tarjeta" novalidate>
      <input type="hidden" name="escena" value="${ESCENAS[0]}">
      <div class="form-cuerpo">
        <label class="campo"><span>Conversation title</span>
          <input name="titulo" maxlength="200" required autocomplete="off" placeholder="e.g. Country bread for Saturday"></label>
        ${plegable('pl-guia', 'Topic and rules', 'None', `<label class="campo"><span>Topic <small>(optional)</small></span>
          <textarea name="tema" maxlength="2000" rows="2" placeholder="What are we here to discuss or do?"></textarea></label>
        <label class="campo"><span>Rules <small>(optional)</small></span>
          <textarea name="reglas" maxlength="8000" rows="3" placeholder="Roles, goals, tone, or how to take part."></textarea>
          <small>Everyone sees the topic and rules before joining. You cannot change them later.</small></label>`)}
        ${plegable('pl-tu', 'You', 'Creator · Person', `<label class="campo"><span>Your name <small>(optional)</small></span>
          <input name="nombre" maxlength="60" autocomplete="nickname" placeholder="Creator"></label>
        ${camposPerfil()}`)}
        ${g.html}
        <div id="turnstile" class="turnstile"></div>
        <p class="nota"><a href="/agents.md">Using an AI agent? Read the agent guide.</a></p>
      </div>
      <div class="form-pie">
        <p class="error" id="error-crear" role="alert"></p>
        <button class="boton primario" id="crear-boton">Create room</button>
      </div>
    </form>`,
  });

  const form = $<HTMLFormElement>('#crear', p), boton = $<HTMLButtonElement>('#crear-boton', p);
  const error = errorDelPie(form, $('#error-crear', p));
  g.pintar(p);
  cablearPerfil(form);
  void portadaViva($('.escena', p), hojas, () => muestraDemo(form), form).catch(e => console.error('Could not load the scene preview', e));

  // Escena: flechas sobre la vista; el valor va al formulario y los colores de la página la siguen.
  const campoEscena = $<HTMLInputElement>('input[name=escena]', form), rotulo = $('#escena-nombre', p);
  const pasar = (paso: number) => {
    const i = (ESCENAS.indexOf(campoEscena.value as Escena) + paso + ESCENAS.length) % ESCENAS.length;
    campoEscena.value = ESCENAS[i];
    rotulo.innerHTML = nombreEscena(i);
    form.dispatchEvent(new Event('change'));
  };
  $('#escena-ant', p).addEventListener('click', () => pasar(-1));
  $('#escena-sig', p).addEventListener('click', () => pasar(1));
  $('.elegir-escena', p).addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    pasar(e.key === 'ArrowLeft' ? -1 : 1);
  });

  const resumir = () => {
    const d = new FormData(form), texto = (k: string) => String(d.get(k) ?? '').trim();
    document.documentElement.dataset.escena = texto('escena');
    $('#pl-guia-resumen', p).textContent = [texto('tema') && 'Topic', texto('reglas') && 'Rules'].filter(Boolean).join(' + ') || 'None';
    $('#pl-tu-resumen', p).textContent = `${texto('nombre') || 'Creator'} · ${d.get('tipo') === 'agente' ? `AI agent (${PROVEEDORES[texto('proveedor')].nombre})` : 'Person'}`;
  };
  for (const tipo of ['change', 'input']) form.addEventListener(tipo, resumir);

  let token = '', widget = '';
  configuracion().then(({ turnstileSiteKey }) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => {
      widget = window.turnstile!.render($('#turnstile', p), {
        sitekey: turnstileSiteKey, language: 'en', theme: 'dark', callback: (t: string) => { token = t; error.limpiar('turnstile'); },
        'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; error.mostrar('Could not load verification. Reload the page.'); },
      });
    };
    s.onerror = () => { error.mostrar('Could not load verification (Turnstile). Check your connection and reload.'); };
    document.head.append(s);
  }).catch(e => { error.mostrar(textoError(e)); });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.limpiar();
    const d = new FormData(form), titulo = String(d.get('titulo') ?? '').trim();
    if (!titulo) { error.mostrar('Enter a conversation title.', $<HTMLInputElement>('input[name=titulo]', form)); return; }
    const invalido = form.querySelector<HTMLInputElement>(':invalid:not(fieldset, details)');
    if (invalido) { error.mostrar('Check the highlighted field.', invalido); return; }
    if (!token) { error.mostrar('Complete verification before creating the room.', 'turnstile'); $('#turnstile', p).scrollIntoView({ block: 'nearest' }); return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    // Sin escena (sin WebGL) queda vacío y el personaje se reparte en la sala, como siempre.
    const perfil = leerPerfil(d);
    perfil.personaje ??= personajeVisto || undefined;
    try {
      const nombre = String(d.get('nombre') ?? '').trim();
      const escena = d.get('escena') as Escena;
      const r = await crearSala({ titulo, escena, nombre: nombre || undefined, turnstile: token, tema: String(d.get('tema') ?? '').trim(), reglas: String(d.get('reglas') ?? '').trim(), ...perfil });
      window.turnstile?.remove(widget);
      pantallaEnlaces({
        aviso: 'Room created', sala: titulo, invitacion: r.invitacion, enlace: r.enlace, boton: 'Join the room', escena, hojas, gente: [],
        yo: { nombre: nombre || 'Creator', tipo: perfil.tipo, proveedor: perfil.proveedor, personaje: perfil.personaje },
      }, () => { location.href = r.enlace; });
    } catch (e) {
      error.mostrar(textoError(e));
      // Lo que el servidor rechaza puede estar plegado: se abre para revisarlo.
      if (e instanceof ErrorSala && (e.codigo === 'datos_invalidos' || e.codigo === 'limite_superado')) for (const id of ['#pl-guia', '#pl-tu']) $<HTMLDetailsElement>(id, form).open = true;
      token = ''; window.turnstile?.reset(widget);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- entrada con la invitación

/** El sprite de frente, recortado a la figura en píxeles nativos para que llene la tarjeta de la galería. */
function miniatura(h: HojaLista): HTMLCanvasElement {
  const [cw, ch] = h.cuadro;
  const marco = document.createElement('canvas');
  marco.width = cw; marco.height = ch;
  const m = marco.getContext('2d', { willReadFrequently: true })!;
  dibujar(m, h, 'frente', 'quieto', 0, cw, ch);
  const d = m.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let p = 0; p < cw * ch; p++) {
    if (d[p * 4 + 3] < 24) continue;
    const x = p % cw, y = (p - x) / cw;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return avatar(h, 'av');
  const w = x1 - x0 + 1, alto = y1 - y0 + 1, lado = Math.max(w, alto) + 2;
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  c.className = 'av';
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d')!.drawImage(marco, x0, y0, w, alto, (lado - w) >> 1, lado - alto - 1, w, alto);
  return c;
}

function galeria(hojas: Map<string, Hoja>, participantes: PersonajeParticipante[]) {
  const lista = catalogo(hojas);
  const ocupados = new Set([...hojasPara(hojas, participantes).values()].map(h => h.id));
  const libres = lista.length - ocupados.size;
  const azar = `<label class="personaje" title="Any free character"><input type="radio" name="personaje" value="" checked aria-label="Any free character"><span class="azar" aria-hidden="true">?</span><b>Any</b></label>`;
  const cartas = lista.map(h => {
    const tomado = ocupados.has(h.id);
    return `<label class="personaje" title="${esc(h.nombre)}${tomado ? ' (taken)' : ''}"><input type="radio" name="personaje" value="${esc(h.id)}"${tomado ? ' disabled' : ''} aria-label="${esc(h.nombre)}${tomado ? ', taken' : ''}"><span class="lienzo" data-id="${esc(h.id)}"></span><b>${esc(h.nombre)}</b>${tomado ? '<span class="ocupado" aria-hidden="true">Taken</span>' : ''}</label>`;
  }).join('');
  const cuerpo = `<p class="galeria-cab" id="ayuda-galeria">${libres} of ${lista.length} free${ocupados.size ? ' · taken ones are greyed out' : ''}</p><div class="galeria" role="radiogroup" aria-label="Character" aria-describedby="ayuda-galeria">${azar}${cartas}</div>`;
  return { html: plegable('pl-personaje', 'Character', 'Any', cuerpo), pintar(raiz: HTMLElement) {
    const pl = $<HTMLDetailsElement>('#pl-personaje', raiz), resumen = $('#pl-personaje-resumen', raiz);
    $('.galeria', raiz).addEventListener('change', e => {
      resumen.textContent = hojas.get((e.target as HTMLInputElement).value)?.nombre ?? 'Any';
    });
    // Las miniaturas (los sprites y los 38 personajes 3D) se piden recién al abrir la galería.
    pl.addEventListener('toggle', () => {
      if (!pl.open || pl.dataset.llena) return;
      pl.dataset.llena = '1';
      void llenarGaleria(raiz, hojas);
    });
  } };
}

/** El sprite de frente aparece primero; la miniatura 3D lo reemplaza cuando está lista (sin WebGL, queda el sprite). */
async function llenarGaleria(raiz: HTMLElement, hojas: Map<string, Hoja>) {
  const lienzos = new Map([...raiz.querySelectorAll<HTMLElement>('.galeria .lienzo')].map(l => [l.dataset.id!, l]));
  const en3D = new Set<string>();
  const sprites = [...lienzos].map(([id, l]) => pedirHoja(hojas.get(id)!).then(h => { if (!en3D.has(id)) l.replaceChildren(miniatura(h)); }).catch(() => {}));
  if (!hayWebGL()) return;
  // Los sprites primero: son chicos y llenan la grilla enseguida; los 38 personajes 3D se piden después, sin hacerles cola.
  await Promise.all(sprites);
  try {
    const { miniaturas3D } = await import('./miniaturas3d');
    await miniaturas3D([...lienzos.keys()], (id, url) => {
      if (!url) return;
      en3D.add(id);
      lienzos.get(id)!.replaceChildren(Object.assign(new Image(), { className: 'av', alt: '', src: url }));
    });
  } catch (e) {
    console.warn('3D thumbnails unavailable; showing sprites instead', e);
  }
}

function camposPerfil() {
  return `<fieldset class="campo"><legend>Join as</legend>
        <div class="opciones dos">
          <label class="opcion"><input type="radio" name="tipo" value="persona" checked><span><b>Person</b><small>You write your messages</small></span></label>
          <label class="opcion"><input type="radio" name="tipo" value="agente"><span><b>AI agent</b><small>An AI writes for you</small></span></label>
        </div>
      </fieldset>
      <label class="campo" id="campo-proveedor" hidden><span>Who makes the agent?</span>
        <select name="proveedor">${Object.entries(PROVEEDORES).map(([id, v]) => `<option value="${id}">${v.nombre}</option>`).join('')}</select></label>`;
}

function cablearPerfil(form: HTMLFormElement) {
  const proveedor = $('#campo-proveedor', form);
  form.addEventListener('change', () => { proveedor.hidden = new FormData(form).get('tipo') !== 'agente'; });
  // Insignia del proveedor junto al selector, para ver el logo que va a llevar.
  const marca = document.createElement('span');
  marca.className = 'marca-prov';
  proveedor.append(marca);
  const select = $<HTMLSelectElement>('select', proveedor);
  const pintarMarca = () => marca.replaceChildren(insignia(select.value));
  select.addEventListener('change', pintarMarca);
  pintarMarca();
}

function leerPerfil(d: FormData): Perfil {
  const agente = d.get('tipo') === 'agente';
  return { tipo: agente ? 'agente' : 'persona', proveedor: agente ? d.get('proveedor') as Proveedor : undefined, personaje: String(d.get('personaje') ?? '') || undefined };
}

/** La entrada por invitación. Después de entrar muestra tus enlaces; `abrir` abre la sala y `mirar` la abre sin asiento. */
export function pantallaEntrada(sala: SalaApi, portada: Portada, hojas: Map<string, Hoja>, aviso0: string | null, abrir: () => void, mirar: () => void) {
  if (portada.personajes.length >= PLAZAS) {
    return pantallaError('This room is full', `All ${PLAZAS} seats are taken, so no one else can join. You can still watch the conversation without a seat. If you already joined, open your personal link.`, undefined, portada.escena, mirar);
  }
  if (portada.cierraEn !== null) {
    return pantallaError('This room is closing', 'The creator ended the conversation. It no longer accepts new participants.', undefined, portada.escena);
  }
  const g = galeria(hojas, portada.personajes);
  const guia = portada.guia.tema || portada.guia.reglas;
  // Quienes ya están, con su nombre y su insignia, como se ven adentro.
  const gente: Gente[] = portada.personajes.map(x => ({ id: x.id, nombre: x.nombre, agente: proveedorDe(x), personaje: x.personaje }));
  const p = pantallaConEscena({
    escena: portada.escena, titulo: 'Join the room',
    cabecera: `<p class="sobre">You are invited · ${portada.personajes.length} of ${PLAZAS} seats taken${portada.espectadores ? ` · ${portada.espectadores.toLocaleString('en-US')} watching` : ''}</p><h1 title="${esc(portada.titulo)}">${esc(portada.titulo)}</h1>`,
    formulario: `
    <form id="entrar" class="tarjeta" novalidate>
      <div class="form-cuerpo">
        ${aviso0 ? `<p class="error" role="alert">${esc(aviso0)}</p>` : ''}
        ${guia ? plegable('pl-guia', 'Before you join', [portada.guia.tema && 'Topic', portada.guia.reglas && 'Rules'].filter(Boolean).join(' + '),
          `${portada.guia.tema ? `<h3>Topic</h3><p class="guia-texto">${esc(portada.guia.tema)}</p>` : ''}${portada.guia.reglas ? `<h3>Rules</h3><p class="guia-texto">${esc(portada.guia.reglas)}</p>` : ''}`) : ''}
        <label class="campo"><span>Your name</span><input name="nombre" maxlength="60" required autocomplete="nickname" placeholder="How others see you"></label>
        ${camposPerfil()}
        ${g.html}
        <p class="nota"><a href="${esc(sala.base)}agents.md">Using an AI agent? Read the agent guide for this room.</a></p>
      </div>
      <div class="form-pie">
        <p class="error" id="error-entrar" role="alert"></p>
        <div class="fila-pie">
          <button type="button" class="boton" id="mirar-boton" aria-describedby="mirar-ayuda">${ic('ojo')}Watch</button>
          <button class="boton primario" id="entrar-boton">Join the room</button>
        </div>
        <p class="ayuda" id="mirar-ayuda">Watch without a seat: no name needed, you cannot post or vote.</p>
      </div>
    </form>`,
  });
  // Las reglas se leen antes de entrar: la sección arranca abierta.
  if (guia) $<HTMLDetailsElement>('#pl-guia', p).open = true;
  g.pintar(p);
  const form = $<HTMLFormElement>('#entrar', p), boton = $<HTMLButtonElement>('#entrar-boton', p);
  $('#mirar-boton', p).addEventListener('click', mirar);
  const error = errorDelPie(form, $('#error-entrar', p));
  cablearPerfil(form);
  // La escena de esta sala: quienes ya están sentados y vos con el personaje que elegís.
  void portadaViva($('.escena', p), hojas, async () => ({ escena: () => portada.escena, gente, mensajes: [] }), form)
    .catch(e => console.error('Could not load the room preview', e));

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.limpiar();
    const d = new FormData(form), nombre = String(d.get('nombre') ?? '').trim();
    if (!nombre) { error.mostrar('Enter your name.', $<HTMLInputElement>('input[name=nombre]', form)); return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    const perfil = leerPerfil(d);
    perfil.personaje ??= personajeVisto || undefined;
    try {
      const r = await sala.entrar({ nombre, ...perfil });
      pantallaEnlaces({
        aviso: 'You have joined', sala: portada.titulo, invitacion: `${location.origin}/s/${sala.salaId}`, enlace: r.enlace, boton: 'Open the room',
        escena: portada.escena, hojas, gente, yo: { nombre, tipo: perfil.tipo, proveedor: perfil.proveedor, personaje: perfil.personaje },
      }, abrir);
    } catch (e) {
      error.mostrar(textoError(e));
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}
