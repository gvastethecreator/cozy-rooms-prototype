import { ESCENAS, historialMd, LIMITES, meToca, NOMBRES_ESCENA, presenciaDe, TONOS, type Escena, type Evento, type Fuente, type Mensaje, type Vista } from './datos';
import type { SalaSimulada } from './demo';
import { SalaApi, textoError } from './api';
import type { Escena3D, Escenario, EstadoEscena, Marca, VistaCamara } from './escena';
import { hojasPara, type Estado, type Hoja } from './personajes';
import { Voz } from './voz';
import { pantallaError } from './pantallas';
import { conectarAgregarAgente } from './agregar-agente';
import { cerrarSonido, ponerSonido, sonidoDeEscena, sonidoEncendido, sonidoGuardado } from './sonido';
import { CONTROLES_CRT, CRT_INICIAL, PRESETS_CRT, guardarCRT, leerCRT, valorCRT, type ClaveCRT } from './ajustes-crt';
import {
  $, archivosHTML, avatar, aviso, copiar, cuenta, esc, FALLO_COPIA, FilaTelefono, fechaBorrado, frase, ic, mensajeEl,
  mismoDia, participantesHTML, PLAZAS, proveedorDe, separadorDia, tamano, type Contexto,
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
  let generacionEscena = 0;
  let cerrada = false;
  let ligera = false;
  const preferenciasCRT = leerCRT();
  const controlesEntrada = new AbortController();
  const panelCRT = $('#panel-crt');
  const presetCRT = $<HTMLSelectElement>('#preset-crt');
  presetCRT.innerHTML = PRESETS_CRT.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('') + '<option value="custom" disabled>Custom</option>';
  const ajusteHTML = ({ clave, nombre, min, max, paso, opciones }: typeof CONTROLES_CRT[number]) => `<label class="crt-ajuste" for="crt-${clave}"><span>${nombre}</span><output id="valor-${clave}" for="crt-${clave}"${opciones ? ' hidden' : ''}></output>${opciones
    ? `<select id="crt-${clave}">${opciones.map(o => `<option value="${o.valor}">${o.nombre}</option>`).join('')}</select>`
    : `<input id="crt-${clave}" type="range" min="${min}" max="${max}" step="${paso}">`}</label>`;
  const principales: ClaveCRT[] = ['resolucion', 'tipoMascara', 'tamanoMascara', 'fuerzaMascara'];
  const colores: ClaveCRT[] = ['paleta', 'dithering', 'patronDither'];
  const grupoHTML = (nombre: string, claves: ClaveCRT[]) => `<details class="crt-avanzado"><summary>${nombre}</summary>${CONTROLES_CRT.filter(c => claves.includes(c.clave)).map(ajusteHTML).join('')}</details>`;
  $('#ajustes-crt').innerHTML = principales.map(clave => ajusteHTML(CONTROLES_CRT.find(c => c.clave === clave)!)).join('')
    + grupoHTML('Pixel colors', colores)
    + ['Picture', 'Beam', 'Glass', 'Motion', 'Phosphor'].map(grupo => grupoHTML(grupo,
      CONTROLES_CRT.filter(c => (c.grupo === grupo || grupo === 'Phosphor' && c.grupo === 'Mask') && !principales.includes(c.clave) && !colores.includes(c.clave)).map(c => c.clave))).join('');

  function pintarCRT() {
    $('#crt').setAttribute('aria-pressed', String(preferenciasCRT.activo));
    for (const { clave } of CONTROLES_CRT) {
      const valor = preferenciasCRT.ajustes[clave];
      $<HTMLInputElement>(`#crt-${clave}`).value = String(valor);
      const texto = valorCRT(clave, preferenciasCRT.ajustes[clave]);
      $(`#valor-${clave}`).textContent = texto;
      if ($(`#crt-${clave}`).tagName === 'INPUT') $(`#crt-${clave}`).setAttribute('aria-valuetext', texto);
    }
    presetCRT.value = PRESETS_CRT.find(p => CONTROLES_CRT.every(({ clave }) => p.ajustes[clave] === preferenciasCRT.ajustes[clave]))?.id ?? 'custom';
    if (escena3d) {
      escena3d.crt = preferenciasCRT.activo;
      escena3d.configurarCRT(preferenciasCRT.ajustes);
    }
  }
  function guardarYPintarCRT() { pintarCRT(); guardarCRT(preferenciasCRT); }
  for (const { clave } of CONTROLES_CRT) $(`#crt-${clave}`).addEventListener('input', e => {
    preferenciasCRT.ajustes[clave] = Number((e.target as HTMLInputElement | HTMLSelectElement).value);
    preferenciasCRT.activo = true;
    guardarYPintarCRT();
  });
  presetCRT.addEventListener('change', () => {
    const preset = PRESETS_CRT.find(p => p.id === presetCRT.value);
    if (!preset) return;
    preferenciasCRT.ajustes = { ...preset.ajustes };
    preferenciasCRT.activo = true;
    guardarYPintarCRT();
  });
  $('#restablecer-crt').addEventListener('click', () => {
    preferenciasCRT.ajustes = { ...CRT_INICIAL };
    preferenciasCRT.activo = true;
    guardarYPintarCRT();
  });
  function ubicarPanelCRT() {
    if (!panelCRT.matches(':popover-open')) return;
    const rect = $('#escena').getBoundingClientRect();
    panelCRT.style.left = `${Math.max(12, Math.min(innerWidth - panelCRT.offsetWidth - 12, rect.right - panelCRT.offsetWidth - 12))}px`;
    panelCRT.style.top = `${Math.max(12, Math.min(innerHeight - panelCRT.offsetHeight - 12, rect.top + 12))}px`;
  }
  panelCRT.addEventListener('toggle', ubicarPanelCRT);
  panelCRT.querySelectorAll('details').forEach(d => d.addEventListener('toggle', ubicarPanelCRT));
  window.addEventListener('resize', ubicarPanelCRT, { signal: controlesEntrada.signal });
  pintarCRT();
  try { ligera = sessionStorage.getItem('room-light-view') === 'true'; } catch { /* storage is optional */ }
  const borrador: File[] = [];
  const tonos = new Map<string, number>();
  const claveTonos = `room-voice-tones:${new URL(vista.invitacion).pathname}`;
  try {
    const guardados: unknown = JSON.parse(sessionStorage.getItem(claveTonos) ?? '[]');
    if (Array.isArray(guardados)) for (const par of guardados) {
      if (Array.isArray(par) && typeof par[0] === 'string' && Number.isInteger(par[1]) && par[1] >= 0 && par[1] < TONOS.length) tonos.set(par[0], par[1]);
    }
  } catch { /* voice preferences are optional */ }
  const tono = (id: string) => tonos.get(id) ?? Math.max(0, vista.participantes.findIndex(p => p.id === id)) % TONOS.length;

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
  const habla = (id: string, n?: number) => hablando?.id === id && (n === undefined || vista.mensajes.at(-1)?.n === n);
  const ctx = (): Contexto => ({ vista, hoja, urlAdjunto: a => fuente.urlAdjunto(a), marca, tono, habla });

  // ---------------------------------------------------------------- escena o fila de asientos

  async function montarEscenario() {
    const generacion = ++generacionEscena;
    escenario?.destruir();
    escenario = null;
    escena3d = null;
    document.documentElement.classList.toggle('vista-ligera', ligera);
    $('#vista-ligera').setAttribute('aria-pressed', String(ligera));
    if (ligera) {
      panelCRT.hidePopover();
      const f = new FilaTelefono($('#fila'), $('#globo-fila'));
      f.movimiento = movimiento;
      escenario = f;
    } else {
      try {
        const { Escena3D } = await import('./escena');
        if (generacion !== generacionEscena || cerrada) return;
        escena3d = new Escena3D($('#marco'), $<HTMLCanvasElement>('#lienzo'), $('#capa'), zoom => {
          $('#zoom-num').textContent = `${Math.round(zoom * 100)}%`;
          if (escena3d) $('#vista-num').textContent = `View ${escena3d.vista + 1} of 4`;
        });
        $('#zoom-num').textContent = '100%';
        $('#vista-num').textContent = `View ${escena3d.vista + 1} of 4`;
        escena3d.movimiento = movimiento;
        ponerVistaCamara(vistaCamara);
        pintarCRT();
        escenario = escena3d;
      } catch (e) {
        if (generacion !== generacionEscena || cerrada) return;
        console.error('WebGL unavailable; using the participant row', e);
        ligera = true;
        document.documentElement.classList.add('vista-ligera');
        $('#vista-ligera').setAttribute('aria-pressed', 'true');
        const f = new FilaTelefono($('#fila'), $('#globo-fila'));
        f.movimiento = movimiento;
        escenario = f;
        aviso('The 3D view could not load. Light view is ready.', { malo: true });
      }
    }
    escenario.actualizar(estadoEscena());
  }
  // Phone only (CSS shows the button there): fold the scene to a strip so there is room to read.
  const plegar = $('#plegar-escena');
  const pintarPlegada = (plegada: boolean) => {
    document.documentElement.classList.toggle('escena-plegada', plegada);
    plegar.setAttribute('aria-expanded', String(!plegada));
    plegar.textContent = plegada ? 'Show scene' : 'Hide scene';
  };
  try { pintarPlegada(localStorage.getItem('room-scene-hidden') === 'true'); } catch { /* storage is optional */ }
  plegar.addEventListener('click', () => {
    const plegada = !document.documentElement.classList.contains('escena-plegada');
    pintarPlegada(plegada);
    try { localStorage.setItem('room-scene-hidden', String(plegada)); } catch { /* storage is optional */ }
  });
  $('#vista-ligera').addEventListener('click', () => {
    ligera = !ligera;
    try { sessionStorage.setItem('room-light-view', String(ligera)); } catch { /* storage is optional */ }
    void montarEscenario();
  });

  const pintarEscena = () => { sonidoDeEscena(vista.escena); escenario?.actualizar(estadoEscena()); };

  // Vista de cámara: isométrica, cinemática o libre. Se recuerda por persona.
  const VISTAS: VistaCamara[] = ['isometrica', 'cinematica', 'libre'];
  const AYUDA: Record<VistaCamara, [string, string]> = {
    isometrica: ['Scroll to zoom · Drag to pan', 'plus and minus to zoom, arrows to pan, Q and E to rotate, Home to reset, V to change the camera view'],
    cinematica: ['The camera directs itself', 'V to change the camera view'],
    libre: ['Drag to orbit · Scroll to zoom · Shift-drag to pan', 'plus and minus to zoom, arrows to orbit, Home to reset, V to change the camera view'],
  };
  let vistaCamara: VistaCamara = 'isometrica';
  try { const v = localStorage.getItem('room-camera-view') as VistaCamara; if (VISTAS.includes(v)) vistaCamara = v; } catch { /* storage is optional */ }
  function ponerVistaCamara(v: VistaCamara) {
    vistaCamara = v;
    if (escena3d) escena3d.vistaCamara = v;
    $<HTMLSelectElement>('#vista-camara').value = v;
    for (const id of ['girar-izq', 'vista-num', 'girar-der']) $(`#${id}`).hidden = v !== 'isometrica';
    for (const id of ['alejar', 'zoom-num', 'acercar', 'restablecer-vista']) $(`#${id}`).hidden = v === 'cinematica';
    $('#ayuda-vista').textContent = AYUDA[v][0];
    $('#ayuda-teclado').textContent = `. Keyboard: ${AYUDA[v][1]}.`;
  }
  function cambiarVistaCamara(v: VistaCamara) {
    ponerVistaCamara(v);
    try { localStorage.setItem('room-camera-view', v); } catch { /* storage is optional */ }
  }
  $<HTMLSelectElement>('#vista-camara').addEventListener('change', e => cambiarVistaCamara((e.target as HTMLSelectElement).value as VistaCamara), { signal: controlesEntrada.signal });
  ponerVistaCamara(vistaCamara);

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
    $('#resumen').textContent = `${vista.participantes.length} of ${PLAZAS} seats taken${creador ? ` · created by ${creador.nombre}` : ''} · ${NOMBRES_ESCENA[vista.escena]}`;
    $('#escena-titulo').textContent = `Scene: ${NOMBRES_ESCENA[vista.escena]}`;
    $('#tema-texto').textContent = vista.guia.tema;
    $('#reglas-texto').textContent = vista.guia.reglas;
    $('#guia-tema').hidden = !vista.guia.tema;
    $('#guia-reglas').hidden = !vista.guia.reglas;
    $('#guia-vacia').hidden = Boolean(vista.guia.tema || vista.guia.reglas);
    $<HTMLAnchorElement>('#guia-agente').href = demo ? '/agents.md' : `${new URL(vista.invitacion).pathname}/agents.md`;
    $<HTMLSelectElement>('#elegir-escena').value = vista.escena;
    $('#finalizar').hidden = !vista.yo.creador || fin;
    document.querySelectorAll<HTMLElement>('[data-solo]').forEach(el => { el.hidden = el.dataset.solo !== vista.estado || (el.id === 'finalizar' && !vista.yo.creador); });
    $('#cartel').hidden = !fin;
    $('#n-part').textContent = vista.participantes.length.toLocaleString('en-US');
    $('#n-arch').textContent = vista.adjuntos.length.toLocaleString('en-US');
    $('#n-msj').textContent = vista.mensajes.length.toLocaleString('en-US');
    $('#voz-auto').hidden = fin;
    participantesHTML($('#lista-part'), ctx());
    pintarVoz();
    archivosHTML($('#lista-arch'), ctx());
  }

  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  let posicionTx: number | null = null; // null: stay at the newest message
  function elegirTab(t: HTMLButtonElement, foco = false) {
    if (!$('#panel-conv').hidden && t.id !== 'tab-conv') posicionTx = cerca() ? null : tx.scrollTop;
    for (const x of tabs) {
      const si = x === t;
      x.setAttribute('aria-selected', String(si));
      x.tabIndex = si ? 0 : -1;
      $(`#${x.getAttribute('aria-controls')}`).hidden = !si;
    }
    if (foco) t.focus();
    if (t.id === 'tab-conv') { if (posicionTx === null) abajo(); else tx.scrollTop = posicionTx; }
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
  const voz = new Voz(pintarVoz, mensaje => aviso(mensaje, { malo: true }), id => TONOS[tono(id)].pitch);
  $('#voz-controles').hidden = !voz.soportada;
  function pintarVoz() {
    $('#voz-auto').setAttribute('aria-pressed', String(voz.automatico));
    $('#voz-parar').hidden = voz.activo === null;
    $('#voz-estado').textContent = voz.activo === null ? 'Reading stopped.' : 'Reading a message.';
    tx.querySelectorAll<HTMLButtonElement>('.hablar').forEach(b => {
      const activo = Number(b.dataset.n) === voz.activo;
      b.setAttribute('aria-pressed', String(activo));
      b.querySelector('use')!.setAttribute('href', activo ? '#i-parar' : '#i-escuchando');
      b.title = activo ? 'Stop reading' : 'Read aloud';
    });
    document.querySelectorAll<HTMLButtonElement>('[data-probar-voz]').forEach(b => {
      const activo = voz.activo === -1 && b.dataset.probarVoz === voz.autorActivo;
      b.setAttribute('aria-pressed', String(activo));
      b.firstChild!.textContent = activo ? 'Stop' : 'Preview';
    });
  }
  $('#voz-auto').addEventListener('click', () => voz.activar(!voz.automatico));
  $('#voz-parar').addEventListener('click', () => voz.parar());
  $('#lista-part').addEventListener('change', e => {
    const select = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-voz]');
    if (!select) return;
    const valor = Number(select.value);
    if (!Number.isInteger(valor) || !TONOS[valor]) return;
    tonos.set(select.dataset.voz!, valor);
    try { sessionStorage.setItem(claveTonos, JSON.stringify([...tonos])); } catch { /* voice preferences are optional */ }
  });
  $('#lista-part').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-probar-voz]');
    const p = vista.participantes.find(p => p.id === b?.dataset.probarVoz);
    if (p) {
      if (voz.activo === -1 && voz.autorActivo === p.id) voz.parar();
      else voz.leer({ n: -1, autor: p, texto: 'Hello. This is my voice in this room.' });
    }
  });
  tx.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.hablar');
    if (!b) return;
    const m = vista.mensajes.find(x => x.n === Number(b.dataset.n));
    if (m) { if (voz.activo === m.n) voz.parar(); else voz.leer(m); }
  });
  const cerca = () => tx.scrollHeight - tx.scrollTop - tx.clientHeight < 140;
  let sinLeer = 0;
  function abajo() { tx.scrollTop = tx.scrollHeight; sinLeer = 0; $('#nuevos').hidden = true; }
  /** Messages with a day label before each new calendar day. */
  function conDias(lista: Mensaje[], anterior?: Mensaje): HTMLElement[] {
    return lista.flatMap((m, i) => {
      const previo = i ? lista[i - 1] : anterior;
      const el = mensajeEl(m, ctx());
      return previo && mismoDia(previo.creadoEn, m.creadoEn) ? [el] : [separadorDia(m.creadoEn), el];
    });
  }

  function pintarTranscripcion() {
    tx.innerHTML = '';
    if (!vista.mensajes.length) tx.innerHTML = vista.estado === 'finalizada'
      ? '<p class="vacio"><b>No messages</b>This conversation ended before anyone wrote.</p>'
      : '<p class="vacio"><b>No messages yet</b>Anyone can write first. Share the invitation to bring others in.</p>';
    else tx.append(...conDias(vista.mensajes));
    pintarVoz();
    requestAnimationFrame(abajo);
  }

  function agregarMensaje(m: Mensaje) {
    const seguir = cerca();
    tx.querySelector('.vacio')?.remove();
    const nuevos = conDias([m], vista.mensajes.at(-2));
    nuevos.at(-1)!.classList.add('llega');
    tx.append(...nuevos);
    pintarVoz();
    if (seguir || m.autor.id === vista.yo.id) abajo();
    else {
      sinLeer++;
      $('#nuevos-texto').textContent = `${sinLeer} new message${sinLeer === 1 ? '' : 's'}`;
      $('#nuevos').hidden = false;
    }
  }
  tx.addEventListener('scroll', () => { if (cerca()) { sinLeer = 0; $('#nuevos').hidden = true; } });
  $('#nuevos').addEventListener('click', abajo);

  const comoMd = (m: Mensaje) => historialMd({ ...vista, guia: { tema: '', reglas: '' }, mensajes: [m] }).replace(/^# .*\n\n/, '');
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
      for (const [id, f] of [['#fin-md', 'md'], ['#fin-json', 'json']] as const) {
        const a = $<HTMLAnchorElement>(id);
        a.href = fuente.urlHistorial(f);
        a.download = `${vista.titulo}.${f}`;
      }
      return;
    }
    const toca = meToca(vista), u = vista.mensajes.at(-1);
    $('#composer').classList.toggle('bloqueado', !toca);
    // Who can answer next: with one other participant it is them; with more, anyone but you; alone, nobody yet.
    const otros = vista.participantes.filter(p => p.id !== vista.yo.id);
    const [titulo, detalle] = toca ? ['Your turn', u ? `${u.autor.nombre} wrote last` : 'Start the conversation']
      : !otros.length ? ['Waiting for someone to join', 'Share the invitation to bring others in']
      : otros.length === 1 ? [`Waiting for ${otros[0].nombre}`, 'You can write a draft meanwhile']
      : ['Waiting for a reply', 'Anyone but you can answer next. You can write a draft meanwhile'];
    // The status text is a live region: it is only rewritten when it changes, so screen readers do not repeat it after every message.
    const html = `${ic(toca ? 'lapiz' : 'reloj')}<span class="quien"><b>${esc(titulo)}</b> <span class="ult">${esc(detalle)}</span></span>`;
    if ($('#turno').dataset.estado !== html) { $('#turno').dataset.estado = html; $('#turno').innerHTML = html; }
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
  conectarAgregarAgente(() => vista, $('#agregar-agente'), controlesEntrada.signal);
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
  $('#acercar').addEventListener('click', () => escena3d?.acercar(1.2));
  $('#alejar').addEventListener('click', () => escena3d?.acercar(1 / 1.2));
  $('#restablecer-vista').addEventListener('click', () => escena3d?.restablecerVista());
  $('#crt').addEventListener('click', () => {
    preferenciasCRT.activo = !preferenciasCRT.activo;
    guardarYPintarCRT();
  });
  // Sonido ambiente: apagado por defecto. Si quedó encendido de otra visita, suena desde el primer gesto en la página.
  const botonSonido = document.createElement('button');
  Object.assign(botonSonido, { type: 'button', className: 'boton chico', id: 'sonido', textContent: 'Sound', title: 'Ambient sound for this room' });
  botonSonido.setAttribute('aria-label', 'Ambient sound');
  const pintarSonido = (si: boolean) => botonSonido.setAttribute('aria-pressed', String(si));
  pintarSonido(false);
  $('#crt').after(botonSonido);
  botonSonido.addEventListener('click', () => { ponerSonido(!sonidoEncendido()); pintarSonido(sonidoEncendido()); }, { signal: controlesEntrada.signal });
  if (sonidoGuardado()) {
    const primerGesto = (e: Event) => { if (e.target !== botonSonido && !sonidoEncendido() && sonidoGuardado()) { ponerSonido(true); pintarSonido(true); } };
    for (const tipo of ['pointerdown', 'keydown']) document.addEventListener(tipo, primerGesto, { once: true, capture: true, signal: controlesEntrada.signal });
  }
  sonidoDeEscena(vista.escena);
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if (e.key === 'q' || e.key === 'Q') girar(-1);
    if (e.key === 'e' || e.key === 'E') girar(1);
    if ((e.key === 'v' || e.key === 'V') && escena3d) cambiarVistaCamara(VISTAS[(VISTAS.indexOf(vistaCamara) + 1) % VISTAS.length]);
  }, { signal: controlesEntrada.signal });

  // Teléfono: las placas muestran solo la inicial; tocar una abre el nombre completo y tocar fuera la cierra.
  document.addEventListener('click', e => {
    const placa = (e.target as Element).closest?.('.placa') ?? null;
    document.querySelectorAll('.placa.abierta').forEach(p => { if (p !== placa) p.classList.remove('abierta'); });
    if (placa && telefono.matches) placa.classList.toggle('abierta');
  }, { signal: controlesEntrada.signal });

  // Solo con ?demo=1: elegir la escena y publicar el próximo mensaje del guion.
  $('.demo').hidden = !demo;
  if (demo) {
    $<HTMLSelectElement>('#elegir-escena').innerHTML = ESCENAS.map(id => `<option value="${id}">${NOMBRES_ESCENA[id]}</option>`).join('');
    $<HTMLSelectElement>('#elegir-escena').value = vista.escena;
    $<HTMLSelectElement>('#elegir-escena').addEventListener('change', e => {
      vista.escena = (e.target as HTMLSelectElement).value as Escena;
      pintarEncabezado();
      pintarEscena();
    });
    $('#simular').addEventListener('click', () => { if (!demo.siguiente()) aviso('The demo script has ended.'); });
  }

  // ---------------------------------------------------------------- eventos de la sala

  function alEvento(e: Evento) {
    if (cerrada) return;
    if (e.tipo === 'mensaje') {
      const m = e.mensaje;
      if (m.n <= vista.cursor) return;
      vista.mensajes.push(m);
      vista.adjuntos.push(...m.adjuntos);
      vista.cursor = m.n;
      voz.nuevo(m, vista.yo.id);
      vista.meToca = meToca(vista);
      // Coreografía: quien habla se anima y aparece el globo; enseguida llega a la transcripción.
      hablando = { id: m.autor.id, texto: frase(m.texto) || (m.adjuntos.length ? `Attached ${m.adjuntos.map(a => a.nombre).join(', ')}` : '…') };
      clearTimeout(hablaTimer);
      hablaTimer = window.setTimeout(() => { hablando = null; pintarEscena(); }, Math.min(7000, 2600 + hablando.texto.length * 35));
      pintarEscena();
      window.setTimeout(() => { if (!cerrada) { agregarMensaje(m); pintarEncabezado(); pintarComposer(); } }, movimiento() ? 320 : 0);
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
      destruir();
      pantallaError('This room was deleted', 'Its messages and files are gone. You can start a new room.');
    }
  }
  fuente.escuchar(alEvento);
  // The socket reconnects and resyncs on its own; this only tells the person why nothing arrives.
  let socketCaido = false;
  const red = () => {
    $('#sin-red-texto').textContent = navigator.onLine ? 'Connection lost. Reconnecting…' : 'You are offline. New messages will appear when you reconnect.';
    $('#sin-red').hidden = navigator.onLine && !socketCaido;
  };
  if (fuente instanceof SalaApi) fuente.alCambiarConexion = conectada => { socketCaido = !conectada; red(); };
  window.addEventListener('online', red, { signal: controlesEntrada.signal });
  window.addEventListener('offline', red, { signal: controlesEntrada.signal });
  red();

  // El paso de «activo» a «ausente» no lo avisa el servidor: se revisa cada 15 s.
  let firmaPresencia = '';
  const presencias = () => vista.participantes.map(p => presenciaDe(p, vista.plazoAusente)).join();
  const presenciaTimer = setInterval(() => {
    const f = presencias();
    if (f !== firmaPresencia) { if (firmaPresencia) { pintarEncabezado(); pintarEscena(); } firmaPresencia = f; }
  }, 15_000);
  firmaPresencia = presencias();

  const cuentaTimer = setInterval(() => {
    if (vista.borrarEn) document.querySelectorAll('.cd').forEach(el => { el.textContent = cuenta(vista.borrarEn!); });
  }, 1000);

  pintarEncabezado();
  pintarTranscripcion();
  pintarComposer();
  void montarEscenario();
  document.querySelectorAll('.cd').forEach(el => { if (vista.borrarEn) el.textContent = cuenta(vista.borrarEn); });

  // Ganchos para capturas y mediciones.
  if (demo) Object.assign(window, { __demo: { siguiente: () => demo.siguiente(), fps: () => escena3d?.fps ?? 0, rendimiento: () => escena3d?.rendimiento, vistaCamara: cambiarVistaCamara, girar, finalizar: () => demo.finalizar() } });
  function destruir() {
    if (cerrada) return;
    cerrada = true;
    controlesEntrada.abort();
    panelCRT.hidePopover();
    generacionEscena++;
    clearTimeout(hablaTimer);
    clearInterval(presenciaTimer);
    clearInterval(cuentaTimer);
    escenario?.destruir();
    voz.destruir();
    cerrarSonido();
  }
  window.addEventListener('pagehide', e => {
    if (e.persisted) voz.activar(false);
    else destruir();
  });
}
