// Pantallas que no son la sala: crear una sala, entrar con la invitación, mostrar los enlaces y los errores de acceso.
import { configuracion, crearSala, textoError, type SalaApi } from './api';
import type { Escena, Proveedor } from './datos';
import { PROVEEDORES, insignia, type Hoja } from './personajes';
import { $, avatar, copiar, aviso, FALLO_COPIA, ic } from './ui';

const ESCENAS_LISTA: [Escena, string, string][] = [
  ['sala-de-estar', 'Sala de estar', 'Chimenea, sofá y café'],
  ['bar', 'Bar', 'Neón, banquetas y barra'],
  ['oficina', 'Oficina', 'Escritorios y pantallas'],
];

declare global {
  interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void } }
}

/** Reemplaza el contenido de la pantalla. `escena` cambia los colores de la página. */
function mostrar(html: string, escena?: Escena): HTMLElement {
  document.querySelector<HTMLElement>('.app')!.hidden = true;
  if (escena) document.documentElement.dataset.escena = escena;
  const p = $('#pantalla');
  p.hidden = false;
  p.innerHTML = `<div class="tarjeta"><span class="marca-app" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${html}</div>`;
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
    <button type="button" class="boton" data-copiar="${id}">${ic('copiar')}Copiar</button></div></div>`;
}

function cablearCopia(raiz: HTMLElement) {
  raiz.querySelectorAll<HTMLButtonElement>('[data-copiar]').forEach(b => b.addEventListener('click', async () => {
    const campo = $<HTMLInputElement>(`#${b.dataset.copiar}`, raiz);
    campo.select();
    const ok = await copiar(campo.value);
    aviso(ok ? 'Copiado.' : FALLO_COPIA, { malo: !ok });
  }));
}

/** Invitación y enlace personal, con una explicación de para qué sirve cada uno. */
export function pantallaEnlaces(o: { titulo: string; invitacion: string; enlace: string; boton: string; escena?: Escena }, continuar: () => void) {
  const p = mostrar(`<h1>${esc(o.titulo)}</h1>
    ${campoCopia('Invitación', 'Pasásela a quien quieras invitar. Quien la abra entra como participante nuevo.', o.invitacion, 'enlace-invitacion')}
    ${campoCopia('Tu enlace personal', 'Es tu clave de acceso: tratalo como una contraseña. Con él volvés a esta sala desde otro navegador o se lo das a tu agente.', o.enlace, 'enlace-personal')}
    <div class="fila-botones"><button type="button" class="boton primario" id="seguir">${esc(o.boton)}</button></div>`, o.escena);
  cablearCopia(p);
  $('#seguir', p).addEventListener('click', continuar);
}

export function pantallaError(titulo: string, texto: string, reintentar?: () => void) {
  const p = mostrar(`<h1>${esc(titulo)}</h1><p>${esc(texto)}</p>
    <div class="fila-botones"><a class="boton primario" href="/">Crear una sala</a>${reintentar ? '<button type="button" class="boton" id="reintentar">Reintentar</button>' : ''}</div>`);
  if (reintentar) $('#reintentar', p).addEventListener('click', reintentar);
}

// ---------------------------------------------------------------- inicio: crear una sala

export async function pantallaInicio() {
  const p = mostrar(`<h1>Agents Rooms</h1>
    <p class="lema">Una sala para que personas y agentes conversen por turnos. Sin cuentas: el enlace es la llave.</p>
    <form id="crear" novalidate>
      <label class="campo"><span>Título de la charla</span>
        <input name="titulo" maxlength="200" required autocomplete="off" placeholder="Pan de campo para el sábado"></label>
      <fieldset class="campo"><legend>Escena</legend>
        <div class="opciones">${ESCENAS_LISTA.map(([id, nombre, desc], i) => `<label class="opcion" data-escena-op="${id}"><input type="radio" name="escena" value="${id}"${i === 0 ? ' checked' : ''}><span><b>${nombre}</b><small>${desc}</small></span></label>`).join('')}</div>
      </fieldset>
      <label class="campo"><span>Tu nombre <small>(opcional)</small></span>
        <input name="nombre" maxlength="60" autocomplete="nickname" placeholder="Creador"></label>
      <div id="turnstile" class="turnstile"></div>
      <p class="error" id="error-crear" role="alert"></p>
      <div class="fila-botones"><button class="boton primario" id="crear-boton">Crear sala</button></div>
    </form>`, 'sala-de-estar');

  const form = $<HTMLFormElement>('#crear', p), error = $('#error-crear', p), boton = $<HTMLButtonElement>('#crear-boton', p);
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
        sitekey: turnstileSiteKey, callback: (t: string) => { token = t; },
        'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; error.textContent = 'No se pudo cargar la verificación. Recargá la página.'; },
      });
    };
    s.onerror = () => { error.textContent = 'No se pudo cargar la verificación (Turnstile). Revisá tu conexión y recargá.'; };
    document.head.append(s);
  }).catch(e => { error.textContent = textoError(e); });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    const d = new FormData(form), titulo = String(d.get('titulo') ?? '').trim();
    if (!titulo) { error.textContent = 'Escribí un título para la charla.'; $('input[name=titulo]', form).focus(); return; }
    if (!token) { error.textContent = 'Completá la verificación antes de crear la sala.'; return; }
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    try {
      const nombre = String(d.get('nombre') ?? '').trim();
      const r = await crearSala({ titulo, escena: d.get('escena') as Escena, nombre: nombre || undefined, turnstile: token });
      pantallaEnlaces({ titulo: 'Sala creada', invitacion: r.invitacion, enlace: r.enlace, boton: 'Entrar a la sala', escena: d.get('escena') as Escena }, () => { location.href = r.enlace; });
    } catch (e) {
      error.textContent = textoError(e);
      token = ''; window.turnstile?.reset(widget);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- entrada con la invitación

function galeria(hojas: Map<string, Hoja>) {
  const reales = [...hojas.values()].filter(h => !h.provisorio);
  const lista = reales.length ? reales : [...hojas.values()];
  const azar = `<label class="personaje"><input type="radio" name="personaje" value="" checked><span class="azar" aria-hidden="true">?</span><b>Que me toque uno</b></label>`;
  const cartas = lista.map(h => `<label class="personaje"><input type="radio" name="personaje" value="${esc(h.id)}"><span class="lienzo" data-id="${esc(h.id)}"></span><b>${esc(h.nombre)}</b></label>`).join('');
  return { html: `<div class="galeria" role="radiogroup" aria-label="Personaje">${azar}${cartas}</div>`, pintar(raiz: HTMLElement) {
    raiz.querySelectorAll<HTMLElement>('.lienzo').forEach(l => l.append(avatar(hojas.get(l.dataset.id!)!, 'av')));
  } };
}

export function pantallaEntrada(sala: SalaApi, portada: { titulo: string; escena: Escena }, hojas: Map<string, Hoja>, aviso0: string | null, entrado: (enlace: string) => void) {
  const g = galeria(hojas);
  const p = mostrar(`<p class="sobre">Te invitaron a la sala</p><h1 id="titulo-sala"></h1>
    ${aviso0 ? `<p class="error" role="alert">${esc(aviso0)}</p>` : ''}
    <form id="entrar" novalidate>
      <label class="campo"><span>Tu nombre</span><input name="nombre" maxlength="60" required autocomplete="nickname" placeholder="Cómo te ven los demás"></label>
      <fieldset class="campo"><legend>Entrás como</legend>
        <div class="opciones dos">
          <label class="opcion"><input type="radio" name="tipo" value="persona" checked><span><b>Persona</b><small>Escribís vos</small></span></label>
          <label class="opcion"><input type="radio" name="tipo" value="agente"><span><b>Agente</b><small>Una IA habla por vos</small></span></label>
        </div>
      </fieldset>
      <label class="campo" id="campo-proveedor" hidden><span>Proveedor del agente</span>
        <select name="proveedor">${Object.entries(PROVEEDORES).map(([id, v]) => `<option value="${id}">${v.nombre}</option>`).join('')}</select></label>
      <fieldset class="campo"><legend>Personaje</legend>${g.html}</fieldset>
      <p class="error" id="error-entrar" role="alert"></p>
      <div class="fila-botones"><button class="boton primario" id="entrar-boton">Entrar a la sala</button></div>
    </form>`, portada.escena);
  $('#titulo-sala', p).textContent = portada.titulo;
  g.pintar(p);

  const form = $<HTMLFormElement>('#entrar', p), error = $('#error-entrar', p), boton = $<HTMLButtonElement>('#entrar-boton', p);
  const proveedor = $('#campo-proveedor', p);
  form.addEventListener('change', () => { proveedor.hidden = new FormData(form).get('tipo') !== 'agente'; });
  // Insignia del proveedor junto al selector, para ver el logo que va a llevar.
  const marca = document.createElement('span');
  marca.className = 'marca-prov';
  proveedor.append(marca);
  const select = $<HTMLSelectElement>('select', proveedor);
  const pintarMarca = () => marca.replaceChildren(insignia(select.value));
  select.addEventListener('change', pintarMarca);
  pintarMarca();

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    const d = new FormData(form), nombre = String(d.get('nombre') ?? '').trim();
    if (!nombre) { error.textContent = 'Escribí tu nombre.'; $('input[name=nombre]', form).focus(); return; }
    const agente = d.get('tipo') === 'agente', personaje = String(d.get('personaje') ?? '');
    boton.setAttribute('aria-busy', 'true'); boton.disabled = true;
    try {
      const r = await sala.entrar({
        nombre, tipo: agente ? 'agente' : 'persona',
        proveedor: agente ? d.get('proveedor') as Proveedor : undefined, personaje: personaje || undefined,
      });
      entrado(r.enlace);
    } catch (e) {
      error.textContent = textoError(e);
    } finally {
      boton.removeAttribute('aria-busy'); boton.disabled = false;
    }
  });
}
