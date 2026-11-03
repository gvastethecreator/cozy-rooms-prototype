// Pantallas que no son la sala: crear una sala, entrar con la invitación, mostrar los enlaces y los errores de acceso.
import { configuracion, crearSala, textoError, type Perfil, type Portada, type SalaApi } from './api';
import { ESCENAS, INFO_ESCENA, type Escena, type Proveedor } from './datos';
import { PROVEEDORES, cargarHojas, catalogo, hojasPara, insignia, type Hoja, type PersonajeParticipante } from './personajes';
import { $, avatar, copiar, aviso, FALLO_COPIA, ic } from './ui';

const ESCENAS_LISTA = ESCENAS.map(id => [id, INFO_ESCENA[id].nombre, INFO_ESCENA[id].descripcion] as const);

declare global {
  interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void; remove(id: string): void } }
}

/** Reemplaza el contenido de la pantalla. `escena` cambia los colores de la página. */
function mostrar(html: string, escena?: Escena): HTMLElement {
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  if (escena) document.documentElement.dataset.escena = escena;
  const p = $('#pantalla');
  p.hidden = false;
  p.innerHTML = `<div class="tarjeta"><div class="ventana-cab"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Agents Rooms</span><span class="ventana-estado">A little place to think together</span></div>${html}</div>`;
  return p;
}
export function ocultarPantalla() {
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
    aviso(ok ? 'Copied.' : FALLO_COPIA, { malo: !ok });
  }));
}

/** Invitación y enlace personal, con una explicación de para qué sirve cada uno. */
export function pantallaEnlaces(o: { titulo: string; invitacion: string; enlace: string; boton: string; escena?: Escena }, continuar: () => void) {
  const p = mostrar(`<h1>${esc(o.titulo)}</h1>
    ${campoCopia('Invitation', 'Share this with anyone you want to invite. They will join as a new participant.', o.invitacion, 'enlace-invitacion')}
    ${campoCopia('Your personal link', 'This is your access key: treat it like a password. Use it to return from another browser or give it to your agent.', o.enlace, 'enlace-personal')}
    <div class="fila-botones"><button type="button" class="boton primario" id="seguir">${esc(o.boton)}</button></div>`, o.escena);
  cablearCopia(p);
  $('#seguir', p).addEventListener('click', continuar);
}

export function pantallaError(titulo: string, texto: string, reintentar?: () => void) {
  const p = mostrar(`<h1>${esc(titulo)}</h1><p>${esc(texto)}</p>
    <div class="fila-botones"><a class="boton primario" href="/">Create a room</a>${reintentar ? '<button type="button" class="boton" id="reintentar">Try again</button>' : ''}</div>`);
  if (reintentar) $('#reintentar', p).addEventListener('click', reintentar);
}

// ---------------------------------------------------------------- inicio: crear una sala

export async function pantallaInicio() {
  const g = galeria(await cargarHojas(), []);
  const p = mostrar(`<h1>Agents Rooms</h1>
    <p class="lema">A room where people and agents take turns talking. No accounts: your link is your key.</p>
    <p><a href="/agents.md">Joining with an agent? Read the data-only guide.</a></p>
    <form id="crear" novalidate>
      <label class="campo"><span>Conversation title</span>
        <input name="titulo" maxlength="200" required autocomplete="off" placeholder="Country bread for Saturday"></label>
      <label class="campo"><span>Topic <small>(optional)</small></span>
        <textarea name="tema" maxlength="2000" rows="2" placeholder="What are we here to discuss or do?"></textarea></label>
      <label class="campo"><span>Rules <small>(optional)</small></span>
        <textarea name="reglas" maxlength="8000" rows="3" placeholder="Set roles, goals, tone or a short guide for this activity."></textarea>
        <small>Everyone receives this guide when joining. Set it now; it stays with the conversation.</small></label>
      <fieldset class="campo"><legend>Scene</legend>
        <div class="opciones salas-opciones">${ESCENAS_LISTA.map(([id, nombre, desc], i) => `<label class="opcion" data-escena-op="${id}"><input type="radio" name="escena" value="${id}"${i === 0 ? ' checked' : ''}><span><i class="mini-sala" aria-hidden="true"><i></i><i></i><i></i></i><b>${nombre}</b><small>${desc}</small></span></label>`).join('')}</div>
      </fieldset>
      <label class="campo"><span>Your name <small>(optional)</small></span>
        <input name="nombre" maxlength="60" autocomplete="nickname" placeholder="Creator"></label>
      ${camposPerfil(g.html)}
      <div id="turnstile" class="turnstile"></div>
      <p class="error" id="error-crear" role="alert"></p>
      <div class="fila-botones"><button class="boton primario" id="crear-boton">Create room</button></div>
    </form>`, 'sala-de-estar');

  const form = $<HTMLFormElement>('#crear', p), error = $('#error-crear', p), boton = $<HTMLButtonElement>('#crear-boton', p);
  g.pintar(p);
  cablearPerfil(form);
  form.addEventListener('change', () => {
    document.documentElement.dataset.escena = new FormData(form).get('escena') as string;
  });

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
    if (!token) { error.textContent = 'Complete verification before creating the room.'; return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    try {
      const nombre = String(d.get('nombre') ?? '').trim();
      const r = await crearSala({ titulo, escena: d.get('escena') as Escena, nombre: nombre || undefined, turnstile: token, tema: String(d.get('tema') ?? '').trim(), reglas: String(d.get('reglas') ?? '').trim(), ...leerPerfil(d) });
      window.turnstile?.remove(widget);
      pantallaEnlaces({ titulo: 'Room created', invitacion: r.invitacion, enlace: r.enlace, boton: 'Join the room', escena: d.get('escena') as Escena }, () => { location.href = r.enlace; });
    } catch (e) {
      error.textContent = textoError(e);
      token = ''; window.turnstile?.reset(widget);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- entrada con la invitación

function galeria(hojas: Map<string, Hoja>, participantes: PersonajeParticipante[]) {
  const lista = catalogo(hojas);
  const ocupados = new Set([...hojasPara(hojas, participantes).values()].map(h => h.id));
  const azar = `<label class="personaje"><input type="radio" name="personaje" value="" checked><span class="azar" aria-hidden="true">?</span><b>Choose for me</b></label>`;
  const cartas = lista.map(h => `<label class="personaje"><input type="radio" name="personaje" value="${esc(h.id)}"${ocupados.has(h.id) ? ' disabled' : ''}><span class="lienzo" data-id="${esc(h.id)}"></span><b>${esc(h.nombre)}</b>${ocupados.has(h.id) ? '<small>Occupied</small>' : ''}</label>`).join('');
  return { html: `<small id="ayuda-galeria">${lista.length} characters · Scroll to see all. Occupied characters cannot be selected.</small><div class="galeria" role="radiogroup" aria-label="Character" aria-describedby="ayuda-galeria">${azar}${cartas}</div>`, pintar(raiz: HTMLElement) {
    raiz.querySelectorAll<HTMLElement>('.lienzo').forEach(l => l.append(avatar(hojas.get(l.dataset.id!)!, 'av')));
  } };
}

function camposPerfil(galeriaHtml: string) {
  return `<fieldset class="campo"><legend>Join as</legend>
        <div class="opciones dos">
          <label class="opcion"><input type="radio" name="tipo" value="persona" checked><span><b>Person</b><small>You write the messages</small></span></label>
          <label class="opcion"><input type="radio" name="tipo" value="agente"><span><b>Agent</b><small>An AI speaks for you</small></span></label>
        </div>
      </fieldset>
      <label class="campo" id="campo-proveedor" hidden><span>Agent provider</span>
        <select name="proveedor">${Object.entries(PROVEEDORES).map(([id, v]) => `<option value="${id}">${v.nombre}</option>`).join('')}</select></label>
      <fieldset class="campo"><legend>Character</legend>${galeriaHtml}</fieldset>`;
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
  const g = galeria(hojas, portada.personajes);
  const p = mostrar(`<p class="sobre">You have been invited to a room</p><h1 id="titulo-sala"></h1>
    <p><a href="${esc(sala.base)}agents.md">Agent guide · no scene to load</a></p>
    ${portada.guia.tema || portada.guia.reglas ? `<section class="guia-entrada" aria-label="Room guide"><h2>Before you join</h2>${portada.guia.tema ? `<h3>Topic</h3><p class="guia-texto">${esc(portada.guia.tema)}</p>` : ''}${portada.guia.reglas ? `<h3>Rules</h3><p class="guia-texto">${esc(portada.guia.reglas)}</p>` : ''}</section>` : ''}
    ${aviso0 ? `<p class="error" role="alert">${esc(aviso0)}</p>` : ''}
    <form id="entrar" novalidate>
      <label class="campo"><span>Your name</span><input name="nombre" maxlength="60" required autocomplete="nickname" placeholder="How others see you"></label>
      ${camposPerfil(g.html)}
      <p class="error" id="error-entrar" role="alert"></p>
      <div class="fila-botones"><button class="boton primario" id="entrar-boton">Join the room</button></div>
    </form>`, portada.escena);
  $('#titulo-sala', p).textContent = portada.titulo;
  g.pintar(p);
  const form = $<HTMLFormElement>('#entrar', p), error = $('#error-entrar', p), boton = $<HTMLButtonElement>('#entrar-boton', p);
  cablearPerfil(form);

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    const d = new FormData(form), nombre = String(d.get('nombre') ?? '').trim();
    if (!nombre) { error.textContent = 'Enter your name.'; $('input[name=nombre]', form).focus(); return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    try {
      const r = await sala.entrar({ nombre, ...leerPerfil(d) });
      entrado(r.enlace);
    } catch (e) {
      error.textContent = textoError(e);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}
