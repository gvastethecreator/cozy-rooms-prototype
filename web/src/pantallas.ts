// Pantallas que no son la sala: crear una sala, entrar con la invitación, mostrar los enlaces y los errores de acceso.
import { configuracion, crearSala, textoError, type Perfil, type Portada, type SalaApi } from './api';
import { ErrorSala, ESCENAS, INFO_ESCENA, type Escena, type Proveedor } from './datos';
import type { Figura, VistaCamara } from './escena';
import { PROVEEDORES, cargarHojas, catalogo, dibujar, hojasPara, insignia, type Hoja, type PersonajeParticipante } from './personajes';
import { $, avatar, copiar, aviso, FALLO_COPIA, frase, ic, PLAZAS, proveedorDe } from './ui';

declare global {
  interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void; remove(id: string): void } }
}

/** Reemplaza el contenido de la pantalla. `escena` cambia los colores de la página. */
function mostrar(html: string, escena?: Escena): HTMLElement {
  cerrarPortada();
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  if (escena) document.documentElement.dataset.escena = escena;
  const p = $('#pantalla');
  p.hidden = false;
  p.classList.remove('inicio');
  p.innerHTML = `<div class="tarjeta"><div class="ventana-cab"><a href="/"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Agents Rooms</a><span class="ventana-estado">Rooms where people and agents take turns</span></div>${html}</div>`;
  return p;
}
export function ocultarPantalla() {
  cerrarPortada();
  $('#pantalla').hidden = true;
  document.querySelector<HTMLElement>('.app')!.hidden = false;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function campoCopia(etiqueta: string, ayuda: string, valor: string, id: string) {
  return `<div class="campo-copia"><label for="${id}">${etiqueta}</label><p class="ayuda" id="${id}-ayuda">${ayuda}</p>
    <div class="fila-copia"><input id="${id}" readonly value="${esc(valor)}" aria-describedby="${id}-ayuda">
    <button type="button" class="boton" data-copiar="${id}">${ic('copiar')}Copy</button></div></div>`;
}

function cablearCopia(raiz: HTMLElement) {
  raiz.querySelectorAll<HTMLButtonElement>('[data-copiar]').forEach(b => b.addEventListener('click', async () => {
    const campo = $<HTMLInputElement>(`#${b.dataset.copiar}`, raiz);
    campo.select();
    const ok = await copiar(campo.value);
    if (!ok) { aviso(FALLO_COPIA, { malo: true }); return; }
    const texto = b.lastChild!;
    texto.textContent = 'Copied';
    setTimeout(() => { texto.textContent = 'Copy'; }, 2000);
  }));
}

/** Invitación y enlace personal, con una explicación de para qué sirve cada uno. */
export function pantallaEnlaces(o: { titulo: string; invitacion: string; enlace: string; boton: string; escena?: Escena }, continuar: () => void) {
  const p = mostrar(`<h1>${esc(o.titulo)}</h1>
    ${campoCopia('Invitation link', 'Send this to anyone you want in the room. Each person who opens it joins as someone new.', o.invitacion, 'enlace-invitacion')}
    ${campoCopia('Your personal link', 'Use it to come back from any browser, or give it to your agent to speak as you.', o.enlace, 'enlace-personal')}
    <div class="importante">${ic('aviso')}<p><b>Save your personal link now.</b> It is the only way back to your seat. Keep it private, like a password.</p></div>
    <div class="fila-botones"><button type="button" class="boton primario" id="seguir">${esc(o.boton)}</button></div>`, o.escena);
  cablearCopia(p);
  const seguir = $<HTMLButtonElement>('#seguir', p);
  seguir.addEventListener('click', () => {
    seguir.setAttribute('aria-busy', 'true'); seguir.disabled = true; seguir.textContent = 'Opening the room…';
    continuar();
  });
}

export function pantallaError(titulo: string, texto: string, reintentar?: () => void) {
  const p = mostrar(`<h1>${esc(titulo)}</h1><p>${esc(texto)}</p>
    <div class="fila-botones"><a class="boton primario" href="/">Create a room</a>${reintentar ? '<button type="button" class="boton" id="reintentar">Try again</button>' : ''}</div>`);
  if (reintentar) $('#reintentar', p).addEventListener('click', reintentar);
}

// ---------------------------------------------------------------- inicio: crear una sala

let cerrarPortada = () => {};
/** El personaje con que te muestra la escena: con «Any», se manda este al crear, así te toca el que viste. */
let personajeVisto = '';

/** Tu participante en la muestra: el séptimo asiento, con tu nombre, tu perfil y tu personaje. */
const YO = 'yo';

/** Quiénes están sentados (`nombre` vacío: se muestra el del personaje) y qué dicen, para la muestra de la escena. */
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

/** Escena en vivo con rutinas rápidas y vos sentado; la usan la portada (sala de la demo) y la entrada (la sala real, sin mensajes). */
async function portadaViva(caja: HTMLElement, form: HTMLFormElement, hojas: Map<string, Hoja>, cargar: () => Promise<Muestra>) {
  const [{ Escena3D }, { escena, gente, mensajes }] = await Promise.all([import('./escena'), cargar()]);
  if (!caja.isConnected) return;
  let e3d: InstanceType<typeof Escena3D>;
  const zoom = $('#zoom-inicio', caja), vistaNum = $('#vista-inicio', caja);
  try {
    e3d = new Escena3D($('.marco', caja), $<HTMLCanvasElement>('canvas', caja), $('.capa', caja), z => { zoom.textContent = `${Math.round(z * 100)}%`; });
  } catch (e) {
    console.error('WebGL unavailable; no room preview', e);
    // El selector de escena queda: la sala se puede elegir igual.
    $('.controles', caja).remove();
    $('.marco', caja).replaceWith(Object.assign(document.createElement('p'), { className: 'sin-vista', textContent: 'The 3D preview could not load in this browser.' }));
    return;
  }
  const girar = (dir: 1 | -1) => { e3d.girar(dir); vistaNum.textContent = `View ${e3d.vista + 1} of 4`; };
  $('#alejar-inicio', caja).addEventListener('click', () => e3d.acercar(1 / 1.2));
  $('#acercar-inicio', caja).addEventListener('click', () => e3d.acercar(1.2));
  $('#restablecer-inicio', caja).addEventListener('click', () => { e3d.restablecerVista(); vistaNum.textContent = 'View 1 of 4'; });
  $('#girar-izq-inicio', caja).addEventListener('click', () => girar(-1));
  $('#girar-der-inicio', caja).addEventListener('click', () => girar(1));
  // Misma vista que la sala (misma clave): la que elijas acá es la que ves al entrar.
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
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  e3d.movimiento = () => !reducir.matches;
  e3d.rutinasRapidas = true;
  let globo: { id: string; texto: string } | null = null;
  const pintar = () => {
    const d = new FormData(form), mio = String(d.get('personaje') ?? '');
    // Mismo reparto que la sala: tu elección manda (el de la demo que la tenía pasa a uno libre); con «Any», uno libre.
    const asignadas = hojasPara(hojas, [...gente.map(p => ({ id: p.id, personaje: p.personaje === mio ? null : p.personaje })), { id: YO, personaje: mio || null }]);
    personajeVisto = asignadas.get(YO)!.id;
    const estado = (id: string): Figura['estado'] => globo?.id === id ? 'habla' : globo ? 'escucha' : 'quieto';
    e3d.actualizar({
      escena: escena(), finalizada: false, globo,
      figuras: [
        ...gente.map(p => ({ id: p.id, nombre: p.nombre || asignadas.get(p.id)!.nombre, agente: p.agente, hoja: asignadas.get(p.id)!, marca: null, estado: estado(p.id), yo: false })),
        { id: YO, nombre: String(d.get('nombre') ?? '').trim() || 'You', agente: d.get('tipo') === 'agente' ? String(d.get('proveedor')) : null, hoja: asignadas.get(YO)!, marca: null, estado: estado(YO), yo: true },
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
  for (const tipo of ['change', 'input']) form.addEventListener(tipo, pintar);
  cerrarPortada = () => {
    clearInterval(turnos); clearTimeout(callar);
    for (const tipo of ['change', 'input']) form.removeEventListener(tipo, pintar);
    e3d.destruir();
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

const control = (id: string, texto: string, etiqueta?: string) =>
  `<button type="button" class="boton chico${etiqueta ? ' cuadrado' : ''}" id="${id}"${etiqueta ? ` aria-label="${etiqueta}"` : ''}>${texto}</button>`;

/** Pantalla con la escena en vivo a la izquierda y el formulario en el panel lateral (la portada y la entrada por invitación). */
function pantallaConEscena(o: { escena: Escena; titulo: string; cabecera: string; selector?: string; formulario: string }): HTMLElement {
  cerrarPortada();
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  document.documentElement.dataset.escena = o.escena;
  const p = $('#pantalla');
  p.hidden = false;
  p.classList.add('inicio');
  p.innerHTML = `<div class="inicio-app">
  <header class="barra">
    <a class="identidad" href="/" aria-label="Agents Rooms home"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="nombre-app">AGENTS<br>ROOMS</span></a>
    <div class="titulo">${o.cabecera}</div>
  </header>
  <main class="cuerpo">
    <section class="escena" aria-label="Preview of the room">
      <div class="marco"><canvas tabindex="0" aria-label="Preview room" aria-describedby="ayuda-inicio"></canvas><div class="capa" aria-hidden="true"></div></div>
      ${o.selector ?? ''}
      <div class="controles"><div class="girar" role="group" aria-label="Scene controls">
        <label class="vh" for="vista-camara-inicio">Camera view</label>
        <select id="vista-camara-inicio" title="Camera view"><option value="isometrica">Isometric</option><option value="cinematica">Cinematic</option><option value="libre">Free</option></select>
        ${control('alejar-inicio', '−', 'Zoom out')}<output id="zoom-inicio" aria-label="Zoom level">100%</output>${control('acercar-inicio', '+', 'Zoom in')}
        ${control('restablecer-inicio', 'Reset<span class="lbl-largo"> view</span>')}
        ${control('girar-izq-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-izq"/></svg>', 'Rotate left')}<span id="vista-inicio" aria-live="polite">View 1 of 4</span>${control('girar-der-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-der"/></svg>', 'Rotate right')}
      </div><p class="ayuda-camara" id="ayuda-inicio">Preview · Scroll to zoom · Drag to pan</p></div>
    </section>
    <aside class="lateral" aria-label="${o.titulo}">${o.formulario}</aside>
  </main></div>`;
  return p;
}

export async function pantallaInicio() {
  const hojas = await cargarHojas();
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
          <input name="titulo" maxlength="200" required autocomplete="off" placeholder="Country bread for Saturday"></label>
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

  const form = $<HTMLFormElement>('#crear', p), error = $('#error-crear', p), boton = $<HTMLButtonElement>('#crear-boton', p);
  g.pintar(p);
  cablearPerfil(form);
  void portadaViva($('.escena', p), form, hojas, () => muestraDemo(form)).catch(e => console.error('Could not load the scene preview', e));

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
        sitekey: turnstileSiteKey, language: 'en', callback: (t: string) => { token = t; },
        'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; error.textContent = 'Could not load verification. Reload the page.'; },
      });
    };
    s.onerror = () => { error.textContent = 'Could not load verification (Turnstile). Check your connection and reload.'; };
    document.head.append(s);
  }).catch(e => { error.textContent = textoError(e); });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    const d = new FormData(form), titulo = String(d.get('titulo') ?? '').trim();
    if (!titulo) { error.textContent = 'Enter a conversation title.'; $('input[name=titulo]', form).focus(); return; }
    const invalido = form.querySelector<HTMLElement>(':invalid:not(fieldset, details)');
    if (invalido) { error.textContent = 'Check the highlighted field.'; revelar(invalido); return; }
    if (!token) { error.textContent = 'Complete verification before creating the room.'; $('#turnstile', p).scrollIntoView({ block: 'nearest' }); return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    // Sin escena (sin WebGL) queda vacío y el personaje se reparte en la sala, como siempre.
    const perfil = leerPerfil(d);
    perfil.personaje ??= personajeVisto || undefined;
    try {
      const nombre = String(d.get('nombre') ?? '').trim();
      const r = await crearSala({ titulo, escena: d.get('escena') as Escena, nombre: nombre || undefined, turnstile: token, tema: String(d.get('tema') ?? '').trim(), reglas: String(d.get('reglas') ?? '').trim(), ...perfil });
      window.turnstile?.remove(widget);
      pantallaEnlaces({ titulo: 'Room created', invitacion: r.invitacion, enlace: r.enlace, boton: 'Join the room', escena: d.get('escena') as Escena }, () => { location.href = r.enlace; });
    } catch (e) {
      error.textContent = textoError(e);
      // Lo que el servidor rechaza puede estar plegado: se abre para revisarlo.
      if (e instanceof ErrorSala && (e.codigo === 'datos_invalidos' || e.codigo === 'limite_superado')) for (const id of ['#pl-guia', '#pl-tu']) $<HTMLDetailsElement>(id, form).open = true;
      token = ''; window.turnstile?.reset(widget);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- entrada con la invitación

/** Sin WebGL: el sprite de frente, recortado a la figura en píxeles nativos para que llene la tarjeta. */
function miniatura(h: Hoja): HTMLCanvasElement {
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
    // Las miniaturas (y los 38 personajes 3D) se piden recién al abrir la galería.
    pl.addEventListener('toggle', () => {
      if (!pl.open || pl.dataset.llena) return;
      pl.dataset.llena = '1';
      void llenarGaleria(raiz, hojas);
    });
  } };
}

async function llenarGaleria(raiz: HTMLElement, hojas: Map<string, Hoja>) {
  const lienzos = new Map([...raiz.querySelectorAll<HTMLElement>('.galeria .lienzo')].map(l => [l.dataset.id!, l]));
  const poner = (id: string, url: string | null) => {
    if (!url) { lienzos.get(id)!.replaceChildren(miniatura(hojas.get(id)!)); return; }
    lienzos.get(id)!.replaceChildren(Object.assign(new Image(), { className: 'av', alt: '', src: url }));
  };
  try {
    const { miniaturas3D } = await import('./miniaturas3d');
    await miniaturas3D([...lienzos.keys()], poner);
  } catch (e) {
    console.warn('3D thumbnails unavailable; showing sprites instead', e);
    for (const [id, l] of lienzos) if (!l.firstChild) poner(id, null);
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

export function pantallaEntrada(sala: SalaApi, portada: Portada, hojas: Map<string, Hoja>, aviso0: string | null, entrado: (enlace: string) => void) {
  if (portada.personajes.length >= PLAZAS) {
    return pantallaError('This room is full', `All ${PLAZAS} seats are taken, so no one else can join. Ask the creator to start another room. If you already joined, open your personal link.`);
  }
  const g = galeria(hojas, portada.personajes);
  const guia = portada.guia.tema || portada.guia.reglas;
  const p = pantallaConEscena({
    escena: portada.escena, titulo: 'Join the room',
    cabecera: `<p class="sobre">You are invited · ${portada.personajes.length} of ${PLAZAS} seats taken</p><h1 title="${esc(portada.titulo)}">${esc(portada.titulo)}</h1>`,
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
        <button class="boton primario" id="entrar-boton">Join the room</button>
      </div>
    </form>`,
  });
  // Las reglas se leen antes de entrar: la sección arranca abierta.
  if (guia) $<HTMLDetailsElement>('#pl-guia', p).open = true;
  g.pintar(p);
  const form = $<HTMLFormElement>('#entrar', p), error = $('#error-entrar', p), boton = $<HTMLButtonElement>('#entrar-boton', p);
  cablearPerfil(form);
  // La escena de esta sala: quienes ya están sentados (sin sus nombres: la portada no los da) y vos con el personaje que elegís.
  void portadaViva($('.escena', p), form, hojas, async () => ({
    escena: () => portada.escena,
    gente: portada.personajes.map(x => ({ id: x.id, nombre: '', agente: null, personaje: x.personaje })),
    mensajes: [],
  })).catch(e => console.error('Could not load the room preview', e));

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    const d = new FormData(form), nombre = String(d.get('nombre') ?? '').trim();
    if (!nombre) { error.textContent = 'Enter your name.'; $('input[name=nombre]', form).focus(); return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    const perfil = leerPerfil(d);
    perfil.personaje ??= personajeVisto || undefined;
    try {
      const r = await sala.entrar({ nombre, ...perfil });
      entrado(r.enlace);
    } catch (e) {
      error.textContent = textoError(e);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}
