// Pantallas que no son la sala: crear una sala, entrar con la invitación, mostrar los enlaces y los errores de acceso.
import { configuracion, crearSala, textoError, type Perfil, type Portada, type SalaApi } from './api';
import { ESCENAS, INFO_ESCENA, type Escena, type Proveedor } from './datos';
import { PROVEEDORES, cargarHojas, catalogo, dibujar, hojasPara, insignia, type Hoja, type PersonajeParticipante } from './personajes';
import { $, avatar, copiar, aviso, FALLO_COPIA, frase, ic, PLAZAS, proveedorDe } from './ui';

const ESCENAS_LISTA = ESCENAS.map(id => [id, INFO_ESCENA[id].nombre, INFO_ESCENA[id].descripcion] as const);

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

/** Muestra de la portada: la escena elegida en vivo, con la conversación de la demo y rutinas rápidas. */
async function portadaViva(caja: HTMLElement, form: HTMLFormElement, hojas: Map<string, Hoja>) {
  const escena = () => new FormData(form).get('escena') as Escena;
  const [{ Escena3D }, { SalaSimulada }] = await Promise.all([import('./escena'), import('./demo')]);
  const sala = new SalaSimulada(escena(), { auto: false, participantes: 6 });
  while (sala.siguiente());
  const { participantes, mensajes } = await sala.cargar();
  if (!caja.isConnected) return;
  let e3d: InstanceType<typeof Escena3D>;
  const zoom = $('#zoom-inicio', caja), vistaNum = $('#vista-inicio', caja);
  try {
    e3d = new Escena3D($('.marco', caja), $<HTMLCanvasElement>('canvas', caja), $('.capa', caja), z => { zoom.textContent = `${Math.round(z * 100)}%`; });
  } catch (e) {
    console.error('WebGL unavailable; no room preview', e);
    caja.replaceChildren(Object.assign(document.createElement('p'), { className: 'sin-vista', textContent: 'The 3D preview could not load in this browser.' }));
    return;
  }
  const girar = (dir: 1 | -1) => { e3d.girar(dir); vistaNum.textContent = `View ${e3d.vista + 1} of 4`; };
  $('#alejar-inicio', caja).addEventListener('click', () => e3d.acercar(1 / 1.2));
  $('#acercar-inicio', caja).addEventListener('click', () => e3d.acercar(1.2));
  $('#restablecer-inicio', caja).addEventListener('click', () => { e3d.restablecerVista(); vistaNum.textContent = 'View 1 of 4'; });
  $('#girar-izq-inicio', caja).addEventListener('click', () => girar(-1));
  $('#girar-der-inicio', caja).addEventListener('click', () => girar(1));
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  e3d.movimiento = () => !reducir.matches;
  e3d.rutinasRapidas = true;
  const asignadas = hojasPara(hojas, participantes);
  let globo: { id: string; texto: string } | null = null;
  const pintar = () => e3d.actualizar({
    escena: escena(), finalizada: false, globo,
    figuras: participantes.map(p => ({ id: p.id, nombre: p.nombre, agente: proveedorDe(p), hoja: asignadas.get(p.id)!, marca: null, estado: globo?.id === p.id ? 'habla' : globo ? 'escucha' : 'quieto', yo: false })),
  });
  let i = 0, callar = 0;
  const hablar = () => {
    const m = mensajes[i++ % mensajes.length];
    globo = { id: m.autor.id, texto: frase(m.texto, 70) };
    pintar();
    callar = window.setTimeout(() => { globo = null; pintar(); }, Math.min(6000, 2600 + globo.texto.length * 30));
  };
  const turnos = window.setInterval(hablar, 8000);
  const cambio = (e: Event) => { if ((e.target as HTMLInputElement).name === 'escena') pintar(); };
  form.addEventListener('change', cambio);
  cerrarPortada = () => {
    clearInterval(turnos); clearTimeout(callar);
    form.removeEventListener('change', cambio);
    e3d.destruir();
    cerrarPortada = () => {};
  };
  pintar();
  window.setTimeout(hablar, 1500);
}

export async function pantallaInicio() {
  const hojas = await cargarHojas();
  const g = galeria(hojas, []);
  const control = (id: string, texto: string, etiqueta?: string) =>
    `<button type="button" class="boton chico${etiqueta ? ' cuadrado' : ''}" id="${id}"${etiqueta ? ` aria-label="${etiqueta}"` : ''}>${texto}</button>`;
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  document.documentElement.dataset.escena = 'sala-de-estar';
  const p = $('#pantalla');
  p.hidden = false;
  p.classList.add('inicio');
  p.innerHTML = `<div class="inicio-app">
  <header class="barra">
    <a class="identidad" href="/" aria-label="Agents Rooms home"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="nombre-app">AGENTS<br>ROOMS</span></a>
    <div class="titulo"><h1>Start a room</h1><p class="meta">People and AI agents talk here one turn at a time. No accounts: your link is your key.</p></div>
  </header>
  <main class="cuerpo">
    <section class="escena" aria-label="Preview of the selected scene">
      <div class="marco"><canvas tabindex="0" aria-label="Preview room" aria-describedby="ayuda-inicio"></canvas><div class="capa" aria-hidden="true"></div></div>
      <p class="ayuda-camara" id="ayuda-inicio">Preview · Scroll to zoom · Drag to pan</p>
      <div class="controles"><div class="girar" role="group" aria-label="Scene controls">
        ${control('alejar-inicio', '−', 'Zoom out')}<output id="zoom-inicio" aria-label="Zoom level">100%</output>${control('acercar-inicio', '+', 'Zoom in')}
        ${control('restablecer-inicio', 'Reset<span class="lbl-largo"> view</span>')}
        ${control('girar-izq-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-izq"/></svg>', 'Rotate left')}<span id="vista-inicio" aria-live="polite">View 1 of 4</span>${control('girar-der-inicio', '<svg class="ic" aria-hidden="true"><use href="#i-girar-der"/></svg>', 'Rotate right')}
      </div></div>
    </section>
    <aside class="lateral" aria-label="Create a room"><div class="tarjeta">
    <p><a href="/agents.md">Using an AI agent? Read the agent guide.</a></p>
    <form id="crear" novalidate>
      <label class="campo"><span>Conversation title</span>
        <input name="titulo" maxlength="200" required autocomplete="off" placeholder="Country bread for Saturday"></label>
      <label class="campo"><span>Topic <small>(optional)</small></span>
        <textarea name="tema" maxlength="2000" rows="2" placeholder="What are we here to discuss or do?"></textarea></label>
      <label class="campo"><span>Rules <small>(optional)</small></span>
        <textarea name="reglas" maxlength="8000" rows="3" placeholder="Roles, goals, tone, or how to take part."></textarea>
        <small>Everyone sees the topic and rules before joining. You cannot change them later.</small></label>
      <fieldset class="campo"><legend>Scene</legend>
        <div class="opciones salas-opciones">${ESCENAS_LISTA.map(([id, nombre, desc], i) => `<label class="opcion" data-escena-op="${id}"><input type="radio" name="escena" value="${id}"${i === 0 ? ' checked' : ''}><span><i class="mini-sala" aria-hidden="true"><i></i><i></i><i></i></i><b>${nombre}</b><small>${desc}</small></span></label>`).join('')}</div>
      </fieldset>
      <label class="campo"><span>Your name <small>(optional)</small></span>
        <input name="nombre" maxlength="60" autocomplete="nickname" placeholder="Creator"></label>
      ${camposPerfil(g.html)}
      <div id="turnstile" class="turnstile"></div>
      <p class="error" id="error-crear" role="alert"></p>
      <div class="fila-botones"><button class="boton primario" id="crear-boton">Create room</button></div>
    </form>
    </div></aside>
  </main></div>`;

  const form = $<HTMLFormElement>('#crear', p), error = $('#error-crear', p), boton = $<HTMLButtonElement>('#crear-boton', p);
  g.pintar(p);
  cablearPerfil(form);
  void portadaViva($('.escena', p), form, hojas).catch(e => console.error('Could not load the scene preview', e));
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

/** Front frame cropped to the figure at native pixels, so it fills the card instead of floating in a 64 px frame. */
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
  return { html: `<div class="galeria-cab"><span id="ayuda-galeria">${libres} of ${lista.length} free${ocupados.size ? ' · taken ones are greyed out' : ''}</span><span>Selected: <output id="elegido">Any free character</output></span></div><div class="galeria" role="radiogroup" aria-label="Character" aria-describedby="ayuda-galeria">${azar}${cartas}</div>`, pintar(raiz: HTMLElement) {
    raiz.querySelectorAll<HTMLElement>('.lienzo').forEach(l => l.append(miniatura(hojas.get(l.dataset.id!)!)));
    const elegido = $('#elegido', raiz);
    $('.galeria', raiz).addEventListener('change', e => {
      elegido.textContent = hojas.get((e.target as HTMLInputElement).value)?.nombre ?? 'Any free character';
    });
  } };
}

function camposPerfil(galeriaHtml: string) {
  return `<fieldset class="campo"><legend>Join as</legend>
        <div class="opciones dos">
          <label class="opcion"><input type="radio" name="tipo" value="persona" checked><span><b>Person</b><small>You write your messages</small></span></label>
          <label class="opcion"><input type="radio" name="tipo" value="agente"><span><b>AI agent</b><small>An AI writes for you</small></span></label>
        </div>
      </fieldset>
      <label class="campo" id="campo-proveedor" hidden><span>Who makes the agent?</span>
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
  if (portada.personajes.length >= PLAZAS) {
    return pantallaError('This room is full', `All ${PLAZAS} seats are taken, so no one else can join. Ask the creator to start another room. If you already joined, open your personal link.`);
  }
  const g = galeria(hojas, portada.personajes);
  const p = mostrar(`<p class="sobre">You are invited · ${portada.personajes.length} of ${PLAZAS} seats taken</p><h1 id="titulo-sala"></h1>
    <p><a href="${esc(sala.base)}agents.md">Using an AI agent? Read the agent guide for this room.</a></p>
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
