import { historialMd, LIMITES, meToca, presenciaDe, type Escena, type Evento, type Fuente, type Mensaje, type Vista } from './datos';
import type { SalaSimulada } from './demo';
import { textoError } from './api';
import { Escena3D, type Escenario, type EstadoEscena, type Marca } from './escena';
import { hojasPara, type Estado, type Hoja } from './personajes';
import { ESCENAS } from './salas';
import {
  $, archivosHTML, avatar, aviso, copiar, cuenta, FALLO_COPIA, FilaTelefono, fechaBorrado, frase, ic, mensajeEl,
  participantesHTML, proveedorDe, separadorDia, tamano, type Contexto,
} from './ui';

/** La sala: escena, conversación y composer. Recibe la fuente ya elegida (API real o demo) y la vista ya cargada. */
export async function montarSala(fuente: Fuente, inicial: Vista, hojas: Map<string, Hoja>, demo: SalaSimulada | null) {

  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  const telefono = matchMedia('(max-width: 700px)');
  const movimiento = () => !reducir.matches;

  let vista: Vista = inicial;
  let hablando: { id: string; texto: string } | null = null;
  let hablaTimer = 0;
  let escenario: Escenario | null = null;
  let escena3d: Escena3D | null = null;
  const borrador: File[] = [];

  let asignadas = hojasPara(hojas, vista.participantes);
  const hoja = (id: string) => asignadas.get(id)!;
  const ultimo = () => vista.mensajes.at(-1)?.autor.id;

  function marca(id: string): Marca {
    const p = vista.participantes.find(x => x.id === id);
    const presencia = p ? presenciaDe(p, vista.plazoAusente) : 'activo';
    if (presencia === 'ausente') return 'ausente';
    if (ultimo() === id) return 'ultimo';
    return presencia === 'escuchando' ? 'escuchando' : null;
  }
  function animacion(id: string): Estado {
    if (hablando?.id === id) return 'habla';
    const m = marca(id);
    return m === 'ausente' ? 'ausente' : m ? 'escucha' : 'quieto';
  }
  const estadoEscena = (): EstadoEscena => ({
    escena: vista.escena,
    finalizada: vista.estado === 'finalizada',
    globo: hablando,
    figuras: vista.participantes.map(p => ({
      id: p.id, nombre: p.nombre, agente: proveedorDe(p), hoja: hoja(p.id),
      marca: marca(p.id), estado: animacion(p.id), yo: p.id === vista.yo.id,
    })),
  });
  const ctx = (): Contexto => ({ vista, hoja, urlAdjunto: a => fuente.urlAdjunto(a), marca });

  // ---------------------------------------------------------------- escena o fila de asientos

  function montarEscenario() {
    escenario?.destruir();
    escena3d = null;
    if (telefono.matches) {
      const f = new FilaTelefono($('#fila'), $('#globo-fila'));
      f.movimiento = movimiento;
      escenario = f;
    } else {
      try {
        escena3d = new Escena3D($('#marco'), $<HTMLCanvasElement>('#lienzo'), $('#capa'));
        escena3d.movimiento = movimiento;
        escena3d.crt = $('#crt').getAttribute('aria-pressed') === 'true';
        escenario = escena3d;
      } catch (e) {
        console.error('WebGL unavailable; using the participant row', e);
        document.documentElement.classList.add('sin-webgl');
        escenario = new FilaTelefono($('#fila'), $('#globo-fila'));
      }
    }
    escenario.actualizar(estadoEscena());
  }
  telefono.addEventListener('change', montarEscenario);

  const pintarEscena = () => escenario?.actualizar(estadoEscena());

  function girar(dir: 1 | -1) {
    if (!escena3d) return;
    escena3d.girar(dir);
    $('#vista-num').textContent = `View ${escena3d.vista + 1} of 4`;
  }

  // ---------------------------------------------------------------- encabezado, pestañas y listas

  function pintarEncabezado() {
    const fin = vista.estado === 'finalizada';
    document.documentElement.dataset.escena = vista.escena;
    document.documentElement.dataset.estado = vista.estado;
    document.title = `${vista.titulo} · Agents Rooms`;
    $('#titulo').textContent = vista.titulo;
    const creador = vista.participantes.find(p => p.creador);
    $('#estado').innerHTML = fin ? `Ended · deleted in <span class="cd">${cuenta(vista.borrarEn!)}</span>` : 'Open';
    $('#estado').className = `pill ${fin ? 'fin' : 'abierta'}`;
    $('#resumen').textContent = `${vista.participantes.length} participant${vista.participantes.length === 1 ? '' : 's'}${creador ? ` · created by ${creador.nombre}` : ''} · ${ESCENAS[vista.escena].nombre}`;
    $('#escena-titulo').textContent = `Scene: ${ESCENAS[vista.escena].nombre}`;
    $<HTMLSelectElement>('#elegir-escena').value = vista.escena;
    $('#finalizar').hidden = !vista.yo.creador || fin;
    document.querySelectorAll<HTMLElement>('[data-solo]').forEach(el => { el.hidden = el.dataset.solo !== vista.estado || (el.id === 'finalizar' && !vista.yo.creador); });
    $('#cartel').hidden = !fin;
    $('#n-part').textContent = vista.participantes.length.toLocaleString('en-US');
    $('#n-arch').textContent = vista.adjuntos.length.toLocaleString('en-US');
    $('#n-msj').textContent = vista.mensajes.length.toLocaleString('en-US');
    const n = vista.mensajes.length, a = vista.adjuntos.length;
    $('#conteo').textContent = `${n.toLocaleString('en-US')} message${n === 1 ? '' : 's'} · ${a.toLocaleString('en-US')} attachment${a === 1 ? '' : 's'}`;
    participantesHTML($('#lista-part'), ctx());
    archivosHTML($('#lista-arch'), ctx());
  }

  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  function elegirTab(t: HTMLButtonElement, foco = false) {
    for (const x of tabs) {
      const si = x === t;
      x.setAttribute('aria-selected', String(si));
      x.tabIndex = si ? 0 : -1;
      $(`#${x.getAttribute('aria-controls')}`).hidden = !si;
    }
    if (foco) t.focus();
    if (t.id === 'tab-conv') abajo();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => elegirTab(t));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home') elegirTab(tabs[0], true);
      else if (e.key === 'End') elegirTab(tabs.at(-1)!, true);
      else if (d) elegirTab(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });

  // ---------------------------------------------------------------- transcripción

  const tx = $('#transcripcion');
  const cerca = () => tx.scrollHeight - tx.scrollTop - tx.clientHeight < 140;
  function abajo() { tx.scrollTop = tx.scrollHeight; $('#nuevos').hidden = true; }

  function pintarTranscripcion() {
    tx.innerHTML = '';
    if (!vista.mensajes.length) tx.innerHTML = '<p class="vacio">No messages yet. Anyone can start.</p>';
    else tx.append(separadorDia(vista.mensajes[0].creadoEn), ...vista.mensajes.map(m => mensajeEl(m, ctx())));
    requestAnimationFrame(abajo);
  }

  function agregarMensaje(m: Mensaje) {
    const seguir = cerca();
    tx.querySelector('.vacio')?.remove();
    if (!tx.querySelector('.dia')) tx.append(separadorDia(m.creadoEn));
    const el = mensajeEl(m, ctx());
    el.classList.add('llega');
    tx.append(el);
    if (seguir || m.autor.id === vista.yo.id) abajo(); else $('#nuevos').hidden = false;
  }
  tx.addEventListener('scroll', () => { if (cerca()) $('#nuevos').hidden = true; });
  $('#nuevos').addEventListener('click', abajo);

  const comoMd = (m: Mensaje) => historialMd({ ...vista, mensajes: [m] }).replace(/^# .*\n\n/, '');
  tx.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.copiar');
    if (!b) return;
    const m = vista.mensajes.find(x => x.n === Number(b.dataset.n));
    if (!m) return;
    const ok = await copiar(comoMd(m));
    aviso(ok ? 'Message copied as Markdown.' : FALLO_COPIA, { malo: !ok });
  });
  $('#copiar-todo').addEventListener('click', async () => {
    const ok = await copiar(historialMd(vista));
    aviso(ok ? 'Conversation copied as Markdown.' : FALLO_COPIA, { malo: !ok });
  });

  // ---------------------------------------------------------------- campo para escribir

  const texto = $<HTMLTextAreaElement>('#texto');
  const enviar = $<HTMLButtonElement>('#enviar');

  function pintarComposer() {
    const fin = vista.estado === 'finalizada';
    $('#composer').hidden = fin;
    $('#solo-lectura').hidden = !fin;
    if (fin) {
      $('#fin-texto').textContent = `Read-only until ${fechaBorrado(vista.borrarEn!)}. Messages and files will then be deleted.`;
      for (const [id, f] of [['#fin-md', 'md'], ['#fin-json', 'json'], ['#bajar-md', 'md'], ['#bajar-json', 'json']] as const) {
        const a = $<HTMLAnchorElement>(id);
        a.href = fuente.urlHistorial(f);
        a.download = `${vista.titulo}.${f}`;
      }
      return;
    }
    const toca = meToca(vista), u = vista.mensajes.at(-1);
    $('#composer').classList.toggle('bloqueado', !toca);
    $('#turno').innerHTML = toca
      ? `${ic('lapiz')}<b>Your turn:</b> you can reply${u ? `<span class="ult">Last: ${u.autor.nombre.replace(/[<&]/g, '')}</span>` : ''}`
      : `${ic('reloj')}<b>Wait for another participant to reply.</b><span class="ult">You can draft your reply.</span>`;
    enviar.setAttribute('aria-disabled', String(!toca));
  }

  function pintarBorrador() {
    const ul = $('#borrador');
    ul.innerHTML = '';
    borrador.forEach((f, i) => {
      const li = document.createElement('li');
      li.innerHTML = `${ic('archivo')}<span class="fn"></span><small>${tamano(f.size)}</small><button type="button" class="quitar" data-i="${i}">${ic('x')}<span class="vh">Remove </span></button>`;
      li.querySelector('.fn')!.textContent = f.name;
      li.querySelector('.vh')!.append(f.name);
      ul.append(li);
    });
  }
  $('#adjuntar').addEventListener('click', () => $<HTMLInputElement>('#archivos').click());
  $<HTMLInputElement>('#archivos').addEventListener('change', e => {
    const input = e.target as HTMLInputElement;
    const error = $('#error');
    error.textContent = '';
    for (const f of input.files ?? []) {
      if (borrador.length >= LIMITES.adjuntosPorMensaje) { error.textContent = `Up to ${LIMITES.adjuntosPorMensaje} files per message.`; break; }
      if (f.size > LIMITES.porArchivo) { error.textContent = `“${f.name}” is ${tamano(f.size)}; the limit is 25 MB.`; continue; }
      borrador.push(f);
    }
    input.value = '';
    pintarBorrador();
  });
  $('#borrador').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.quitar');
    if (!b) return;
    borrador.splice(Number(b.dataset.i), 1);
    pintarBorrador();
    texto.focus();
  });
  texto.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $<HTMLFormElement>('#composer').requestSubmit(); } });
  $('#composer').addEventListener('submit', async e => {
    e.preventDefault();
    const error = $('#error');
    error.textContent = '';
    const t = texto.value.trim();
    if (!meToca(vista)) { error.textContent = 'Wait for another participant to reply.'; return; }
    if (!t && !borrador.length) { error.textContent = 'Write a message or attach a file.'; texto.focus(); return; }
    if (new TextEncoder().encode(t).length > LIMITES.texto) { error.textContent = 'The message exceeds 32 KB.'; return; }
    enviar.setAttribute('aria-busy', 'true');
    try {
      await fuente.publicar(t, [...borrador]);
      texto.value = '';
      borrador.length = 0;
      pintarBorrador();
    } catch (err) {
      error.textContent = textoError(err, 'Could not send. Check your connection and try again.');
    } finally {
      enviar.removeAttribute('aria-busy');
    }
  });

  // ---------------------------------------------------------------- acciones

  $('#invitar').addEventListener('click', async () => {
    if (navigator.share && telefono.matches) {
      try { await navigator.share({ title: vista.titulo, url: vista.invitacion }); return; } catch { /* sigue con copiar */ }
    }
    const ok = await copiar(vista.invitacion);
    aviso(ok ? 'Invitation copied. Anyone who opens it will join as a new participant.' : FALLO_COPIA, ok ? {} : { malo: true, manual: vista.invitacion });
  });
  $('#mi-enlace').addEventListener('click', async () => {
    const ok = await copiar(vista.enlace);
    aviso(ok ? 'Your personal link has been copied. Treat it like a password.' : FALLO_COPIA, ok ? {} : { malo: true, manual: vista.enlace });
  });
  const dialogo = $<HTMLDialogElement>('#confirmar');
  $('#finalizar').addEventListener('click', () => dialogo.showModal());
  dialogo.addEventListener('close', async () => {
    if (dialogo.returnValue !== 'si') return;
    try { await fuente.finalizar(); } catch (err) { aviso(textoError(err, 'Could not end the conversation.'), { malo: true }); }
  });

  $('#girar-izq').addEventListener('click', () => girar(-1));
  $('#girar-der').addEventListener('click', () => girar(1));
  $('#crt').addEventListener('click', () => {
    const enabled = $('#crt').getAttribute('aria-pressed') !== 'true';
    $('#crt').setAttribute('aria-pressed', String(enabled));
    if (escena3d) escena3d.crt = enabled;
  });
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]') || dialogo.open) return;
    if (e.key === 'q' || e.key === 'Q') girar(-1);
    if (e.key === 'e' || e.key === 'E') girar(1);
  });

  // Solo con ?demo=1: elegir la escena y publicar el próximo mensaje del guion.
  $('.demo').hidden = !demo;
  if (demo) {
    $<HTMLSelectElement>('#elegir-escena').addEventListener('change', e => {
      vista.escena = (e.target as HTMLSelectElement).value as Escena;
      pintarEncabezado();
      pintarEscena();
    });
    $('#simular').addEventListener('click', () => { if (!demo.siguiente()) aviso('The demo script has ended.'); });
  }

  // ---------------------------------------------------------------- eventos de la sala

  function alEvento(e: Evento) {
    if (e.tipo === 'mensaje') {
      const m = e.mensaje;
      if (m.n <= vista.cursor) return;
      vista.mensajes.push(m);
      vista.adjuntos.push(...m.adjuntos);
      vista.cursor = m.n;
      vista.meToca = meToca(vista);
      // Coreografía: quien habla se anima y aparece el globo; enseguida llega a la transcripción.
      hablando = { id: m.autor.id, texto: frase(m.texto) || (m.adjuntos.length ? `Attached ${m.adjuntos.map(a => a.nombre).join(', ')}` : '…') };
      clearTimeout(hablaTimer);
      hablaTimer = window.setTimeout(() => { hablando = null; pintarEscena(); }, Math.min(7000, 2600 + hablando.texto.length * 35));
      pintarEscena();
      window.setTimeout(() => { agregarMensaje(m); pintarEncabezado(); pintarComposer(); }, movimiento() ? 320 : 0);
    } else if (e.tipo === 'participante') {
      if (!vista.participantes.some(p => p.id === e.participante.id)) vista.participantes.push(e.participante);
      const anteriores = asignadas;
      asignadas = hojasPara(hojas, vista.participantes);
      for (const m of vista.mensajes) {
        if (anteriores.get(m.autor.id) !== hoja(m.autor.id)) {
          tx.querySelector(`.msg[data-n="${m.n}"] .av`)?.replaceWith(avatar(hoja(m.autor.id)));
        }
      }
      pintarEncabezado(); pintarEscena();
    } else if (e.tipo === 'presencia') {
      const p = vista.participantes.find(x => x.id === e.id);
      if (p) { p.presencia = e.presencia; p.vistoEn = e.vistoEn; }
      pintarEncabezado(); pintarEscena();
    } else if (e.tipo === 'vista') {
      vista = e.vista;
      asignadas = hojasPara(hojas, vista.participantes);
      hablando = null;
      pintarEncabezado(); pintarTranscripcion(); pintarComposer(); pintarEscena();
    } else if (e.tipo === 'estado') {
      vista.estado = 'finalizada';
      vista.borrarEn = e.borrarEn;
      vista.meToca = false;
      hablando = null;
      pintarEncabezado(); pintarComposer(); pintarEscena();
    } else if (e.tipo === 'borrada') {
      document.body.innerHTML = '<p class="borrada">This room no longer exists.</p>';
    }
  }
  fuente.escuchar(alEvento);

  // El paso de «activo» a «ausente» no lo avisa el servidor: se revisa cada 15 s.
  let firmaPresencia = '';
  const presencias = () => vista.participantes.map(p => presenciaDe(p, vista.plazoAusente)).join();
  setInterval(() => {
    const f = presencias();
    if (f !== firmaPresencia) { if (firmaPresencia) { pintarEncabezado(); pintarEscena(); } firmaPresencia = f; }
  }, 15_000);
  firmaPresencia = presencias();

  setInterval(() => {
    if (vista.borrarEn) document.querySelectorAll('.cd').forEach(el => { el.textContent = cuenta(vista.borrarEn!); });
  }, 1000);

  pintarEncabezado();
  pintarTranscripcion();
  pintarComposer();
  montarEscenario();
  document.querySelectorAll('.cd').forEach(el => { if (vista.borrarEn) el.textContent = cuenta(vista.borrarEn); });

  // Ganchos para capturas y mediciones.
  if (demo) Object.assign(window, { __demo: { siguiente: () => demo.siguiente(), fps: () => escena3d?.fps ?? 0, girar, finalizar: () => demo.finalizar() } });
}
