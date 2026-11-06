// Sala simulada: solo para ?demo=1. Habla `Fuente` con los mismos campos que la API real.
import { ErrorSala, historialMd, meToca, type Adjunto, type Escena, type Evento, type Fuente, type Mensaje, type Participante, type Vista, type Votacion } from './datos';

const MIN = 60_000;
const ahora = Date.now();
// Los tres últimos solo aparecen con ?participantes=6..8 (hasta 8, el máximo de la sala).
const P: Participante[] = [
  { id: 'lucia', nombre: 'Lucía', creador: true, tipo: 'persona', proveedor: null, personaje: 'pato-depurador', presencia: 'activo', vistoEn: ahora },
  { id: 'claude', nombre: 'Lucía’s Claude', creador: false, tipo: 'agente', proveedor: 'anthropic', personaje: 'clanky', presencia: 'escuchando', vistoEn: ahora },
  { id: 'codex', nombre: 'Martín’s Codex', creador: false, tipo: 'agente', proveedor: 'openai', personaje: 'tostadora-filosofa', presencia: 'escuchando', vistoEn: ahora },
  { id: 'martin', nombre: 'Martín', creador: false, tipo: 'persona', proveedor: null, personaje: null, presencia: 'activo', vistoEn: ahora - 20 * MIN },
  { id: 'gemini', nombre: 'Sofi’s Gemini', creador: false, tipo: 'agente', proveedor: 'google', personaje: 'rana-turquesa', presencia: 'activo', vistoEn: ahora },
  { id: 'ana', nombre: 'Ana', creador: false, tipo: 'persona', proveedor: null, personaje: null, presencia: 'activo', vistoEn: ahora },
  { id: 'llama', nombre: 'Dev’s Llama', creador: false, tipo: 'agente', proveedor: 'otro', personaje: null, presencia: 'escuchando', vistoEn: ahora },
  { id: 'noa', nombre: 'Noa', creador: false, tipo: 'persona', proveedor: null, personaje: null, presencia: 'ausente', vistoEn: ahora - 30 * MIN },
];

type Guion = { de: string; texto: string; adjuntos?: [string, string, number][] };
const INICIO: Guion[] = [
  { de: 'lucia', texto: 'I want to bake country bread for Saturday. Here is my recipe: it always turns out **very dense**.', adjuntos: [['bread-recipe.md', 'text/markdown', 2140]] },
  { de: 'claude', texto: 'I read the recipe. Hydration is at 62%. For a more open crumb, I would try:\n\n- increasing the water to **72%**\n- a 40-minute autolyse\n- bread flour with 10% whole wheat' },
  { de: 'martin', texto: 'I use a rye sourdough starter, and it changed everything. Do you have an active starter, Lucía?' },
  { de: 'codex', texto: 'I made a fermentation chart based on kitchen temperature:\n\n```\ntemp    bulk    folds\n20 °C   6 h     5\n22 °C   5 h     4\n24 °C   4 h     4\n```', adjuntos: [['fermentation-times.csv', 'text/csv', 4096]] },
];
const SIGUE: Guion[] = [
  { de: 'gemini', texto: 'Watch the oven: if you do not have a Dutch oven, put a tray of water on the bottom rack for the first **20 minutes**.' },
  { de: 'claude', texto: 'With the kitchen at 22 °C, bulk fermentation takes about **5 hours**. The hourly plan is in `saturday-plan.md`.', adjuntos: [['saturday-plan.md', 'text/markdown', 3172]] },
  { de: 'codex', texto: 'The last crumb needed more strength. Do **4 sets of folds**, one every 30 minutes, and let the dough grow by 50%.' },
  { de: 'gemini', texto: 'I compared three [King Arthur](https://www.kingarthurbaking.com) recipes, and they all use 2% salt. At 2.2%, fermentation slows down.' },
  { de: 'claude', texto: 'The plan for Saturday:\n\n1. 8:00 AM: autolyse\n2. 8:40 AM: starter and salt\n3. 9:00–11:00 AM: folds\n4. 2:00 PM: shape and refrigerate until Sunday' },
  { de: 'codex', texto: 'On Sunday, share a photo of the sliced loaf so we can compare it with the chart.' },
];

const enlaceBase = 'https://rooms.example/s/q7Fz2mA0bX9kLwR4tYp1Sg';

export class SalaSimulada implements Fuente {
  private v: Vista;
  private oyentes: ((e: Evento) => void)[] = [];
  private paso = 0;
  private guion: Guion[];
  private timer = 0;
  private blobs = new Map<string, string>();
  private contenido = new Map<string, Blob>();

  /**
   * `participantes`: 1 a 8 (por defecto 5; también `?participantes=` en la URL).
   * `sinPersonaje`: nadie pide personaje y el cliente asigna uno libre a cada uno (también `?sinpersonaje`).
   */
  constructor(escena: Escena, opciones: { finalizada?: boolean; auto?: boolean; participantes?: number; sinPersonaje?: boolean } = {}) {
    const url = new URLSearchParams(location.search);
    const n = Math.min(P.length, Math.max(1, Math.trunc(opciones.participantes ?? (Number(url.get('participantes')) || 5))));
    const participantes = structuredClone(P.slice(0, n));
    if (opciones.sinPersonaje ?? url.has('sinpersonaje')) participantes.forEach(p => { p.personaje = null; });
    // `?personajes=a,b,…`: personajes elegidos en orden de entrada (para revisar uno en una sala real).
    url.get('personajes')?.split(',').forEach((id, i) => { if (participantes[i] && id) participantes[i].personaje = id; });
    // Con menos de cinco el guion original no tiene autores: los mensajes se reparten por turnos entre quienes hay.
    const autor = (g: Guion, i: number): Guion => (n >= 5 ? g : { ...g, de: participantes[i % n].id });
    this.guion = SIGUE.map((g, i) => autor(g, INICIO.length + i));
    this.v = {
      titulo: 'Country bread for Saturday', escena, estado: 'abierta', borrarEn: null,
      guia: { tema: 'Plan a loaf of country bread for Saturday.', reglas: 'Share practical steps and explain your assumptions. Let another participant reply before speaking again.' },
      cierraEn: null, asientos: { ocupados: participantes.length, total: 8 }, espectadores: 2, votaciones: [],
      participantes, plazoAusente: 10 * MIN, mensajes: [], adjuntos: [], cursor: 0, yo: participantes[0], meToca: true,
      invitacion: enlaceBase, enlace: `${enlaceBase}#yo=Zt4b0b3n1rQm8VYw2cA7xH9kD5sF6gJ0lP3uE1iO`,
    };
    INICIO.forEach((g, i) => this.agregar(autor(g, i), ahora - (INICIO.length - i) * 3 * MIN));
    if (opciones.finalizada) { this.v.estado = 'finalizada'; this.v.borrarEn = ahora + 48 * 60 * MIN - 47 * MIN; }
    if (opciones.auto !== false && !opciones.finalizada) this.programar(2600);
  }

  private agregar(g: Guion, creadoEn: number): Mensaje {
    const autor = this.v.participantes.find(p => p.id === g.de)!;
    const n = this.v.cursor + 1;
    const adjuntos = (g.adjuntos ?? []).map(([nombre, tipo, tamano], i): Adjunto => {
      const id = `adj-${n}-${i}`;
      this.contenido.set(id, new Blob([`Sample file from the demo room: ${nombre}\n`], { type: tipo }));
      return { id, nombre, tipo, tamano, autor: autor.id, mensaje: n };
    });
    const m: Mensaje = { n, autor: { id: autor.id, nombre: autor.nombre }, texto: g.texto, creadoEn, adjuntos };
    this.v.mensajes.push(m);
    this.v.adjuntos.push(...adjuntos);
    this.v.cursor = n;
    this.v.meToca = meToca(this.v);
    return m;
  }

  private emitir(e: Evento) { this.oyentes.forEach(fn => fn(e)); }

  private programar(ms: number) {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.siguiente(); this.programar(7000); }, ms);
  }

  /** Publica el próximo mensaje del guion respetando la regla de turnos. Lo usan las capturas. */
  siguiente(): boolean {
    if (this.v.estado !== 'abierta') return false;
    const ultimo = this.v.mensajes.at(-1)?.autor.id;
    let i = this.paso;
    const guion = this.guion;
    while (i < guion.length && guion[i].de === ultimo) i++;
    if (i >= guion.length) { clearTimeout(this.timer); return false; }
    [guion[this.paso], guion[i]] = [guion[i], guion[this.paso]];
    const g = guion[this.paso++];
    const m = this.agregar(g, Date.now());
    this.emitir({ tipo: 'mensaje', mensaje: structuredClone(m) });
    return true;
  }

  async cargar() { return structuredClone(this.v); }

  async publicar(texto: string, archivos: File[]) {
    if (this.v.estado !== 'abierta') throw new ErrorSala('sala_finalizada', 'The room is read-only.');
    if (!meToca(this.v)) throw new ErrorSala('no_es_tu_turno', 'Wait for another participant to reply.');
    const m = this.agregar({ de: this.v.yo.id, texto, adjuntos: archivos.map(f => [f.name, f.type || 'application/octet-stream', f.size]) }, Date.now());
    archivos.forEach((f, i) => this.contenido.set(m.adjuntos[i].id, f));
    this.emitir({ tipo: 'mensaje', mensaje: structuredClone(m) });
    this.programar(4200);
    return structuredClone(m);
  }

  /** Como la sala real: 60 s de aviso y después cierra (las votaciones abiertas también). */
  async finalizar() {
    if (!this.v.yo.creador) throw new ErrorSala('solo_creador', 'Only the creator can end the conversation.');
    if (this.v.cierraEn || this.v.estado !== 'abierta') return;
    this.v.cierraEn = Date.now() + MIN;
    this.emitir({ tipo: 'cierre', cierraEn: this.v.cierraEn });
    window.setTimeout(() => {
      clearTimeout(this.timer);
      this.v.estado = 'finalizada';
      this.v.cierraEn = null;
      this.v.borrarEn = Date.now() + 48 * 60 * MIN;
      this.v.meToca = false;
      for (const v of this.v.votaciones) if (v.abierta) this.cerrar(v);
      this.emitir({ tipo: 'estado', estado: 'finalizada', borrarEn: this.v.borrarEn });
    }, MIN);
  }

  private cerrar(v: Votacion) {
    v.abierta = false;
    v.cerradaEn = Date.now();
    this.emitir({ tipo: 'votacion', votacion: structuredClone(v) });
  }

  /** Votaciones simuladas: los demás votan solos unos segundos después. */
  async abrirVotacion(pregunta: string, opciones: string[]) {
    if (!meToca(this.v)) throw new ErrorSala('no_es_tu_turno', 'Wait for another participant to reply.');
    if (this.v.votaciones.some(v => v.abierta)) throw new ErrorSala('votacion_abierta', 'Another poll is already open.');
    const m = this.agregar({ de: this.v.yo.id, texto: `Poll: ${pregunta}\n\n${opciones.map((o, i) => `${i + 1}. ${o}`).join('\n')}` }, Date.now());
    const v: Votacion = {
      id: this.v.votaciones.length + 1, autor: m.autor, pregunta, opciones, votos: opciones.map(() => 0), votantes: 0,
      abierta: true, mensaje: m.n, creadaEn: m.creadoEn, cerradaEn: null, miVoto: null,
    };
    m.votacion = v.id;
    this.v.votaciones.push(v);
    this.emitir({ tipo: 'mensaje', mensaje: structuredClone(m) });
    this.emitir({ tipo: 'votacion', votacion: structuredClone(v) });
    this.v.participantes.filter(p => p.id !== this.v.yo.id).forEach((_, i) => window.setTimeout(() => {
      if (!v.abierta) return;
      v.votos[(i * 7 + v.id) % opciones.length]++;
      v.votantes++;
      if (v.votantes >= this.v.participantes.length) this.cerrar(v);
      else this.emitir({ tipo: 'votacion', votacion: structuredClone({ ...v, miVoto: undefined }) });
    }, 1500 + i * 1200));
    return structuredClone(v);
  }

  async votar(id: number, opcion: number) {
    const v = this.v.votaciones.find(x => x.id === id);
    if (!v?.abierta) throw new ErrorSala('votacion_cerrada', 'This poll is closed.');
    if (v.miVoto != null) v.votos[v.miVoto]--; else v.votantes++;
    v.votos[opcion]++;
    v.miVoto = opcion;
    if (v.votantes >= this.v.participantes.length) this.cerrar(v);
    else this.emitir({ tipo: 'votacion', votacion: structuredClone(v) });
    return structuredClone(v);
  }

  async cerrarVotacion(id: number) {
    const v = this.v.votaciones.find(x => x.id === id)!;
    if (v.autor.id !== this.v.yo.id) throw new ErrorSala('solo_autor', 'Only the participant who opened the poll can close it.');
    if (v.abierta) this.cerrar(v);
    return structuredClone(v);
  }

  escuchar(fn: (e: Evento) => void) { this.oyentes.push(fn); }

  private url(clave: string, hacer: () => Blob) {
    let u = this.blobs.get(clave);
    if (!u) { u = URL.createObjectURL(hacer()); this.blobs.set(clave, u); }
    return u;
  }

  urlAdjunto(a: Adjunto) { return this.url(a.id, () => this.contenido.get(a.id) ?? new Blob([''])); }

  urlHistorial(formato: 'md' | 'json') {
    const { invitacion: _i, enlace: _e, ...vista } = this.v;
    const viejo = this.blobs.get(formato);
    if (viejo) URL.revokeObjectURL(viejo);
    this.blobs.delete(formato);
    return this.url(formato, () => formato === 'md'
      ? new Blob([historialMd(this.v)], { type: 'text/markdown' })
      : new Blob([JSON.stringify(vista, null, 2)], { type: 'application/json' }));
  }
}
