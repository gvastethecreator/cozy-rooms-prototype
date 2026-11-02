// Formas de docs/api.md. La interfaz solo habla con `Fuente`; hoy la implementa una sala simulada
// y después la reemplaza el cliente de la API real (GET api/estado + WebSocket).

export type Participante = { id: string; nombre: string; creador: boolean };
export type Adjunto = { id: string; nombre: string; tipo: string; tamano: number; autor: string; mensaje: number | null };
export type Mensaje = { n: number; autor: { id: string; nombre: string }; texto: string; creadoEn: number; adjuntos: Adjunto[] };
export type Vista = {
  titulo: string;
  estado: 'abierta' | 'finalizada';
  borrarEn: number | null;
  participantes: Participante[];
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  cursor: number;
  yo: Participante;
  meToca: boolean;
  invitacion: string;
  enlace: string;
};

// Provisorio: la API todavía no expone esto. `escena` la va a guardar el backend; perfil y presencia
// están pendientes de decidir (ver el informe).
export type Escena = 'sala' | 'bar' | 'oficina';
export type Proveedor = 'anthropic' | 'openai' | 'google' | 'xai' | 'otro';
export type Perfil = { agente: Proveedor | null; personaje: string };
export type Presencia = 'en-linea' | 'escuchando' | 'ausente';
export type VistaSala = Vista & { escena: Escena; perfiles: Record<string, Perfil>; presencia: Record<string, Presencia> };

export type Evento =
  | { tipo: 'mensaje'; mensaje: Mensaje }
  | { tipo: 'participante'; participante: Participante }
  | { tipo: 'estado'; estado: 'finalizada'; borrarEn: number }
  | { tipo: 'borrada' }
  | { tipo: 'presencia'; id: string; presencia: Presencia };

export class ErrorSala extends Error {
  constructor(readonly codigo: string, mensaje: string) { super(mensaje); }
}

export interface Fuente {
  cargar(): Promise<VistaSala>;
  publicar(texto: string, archivos: File[]): Promise<Mensaje>;
  finalizar(): Promise<number>;
  escuchar(fn: (e: Evento) => void): void;
  urlAdjunto(a: Adjunto): string;
  urlHistorial(formato: 'md' | 'json'): string;
}

export const LIMITES = { texto: 32 * 1024, adjuntosPorMensaje: 10, porArchivo: 25 * 1024 * 1024 };

/** Último mensaje ajeno → me toca. Misma regla que el servidor (spec §3). */
export const meToca = (v: Pick<Vista, 'estado' | 'mensajes' | 'yo'>) =>
  v.estado === 'abierta' && v.mensajes.at(-1)?.autor.id !== v.yo.id;

export function historialMd(v: Vista): string {
  const hora = (t: number) => new Date(t).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  const partes = v.mensajes.map(m => {
    const adj = m.adjuntos.length ? `\n\nAdjuntos: ${m.adjuntos.map(a => a.nombre).join(', ')}` : '';
    return `**${m.autor.nombre}** · ${hora(m.creadoEn)}\n\n${m.texto}${adj}`;
  });
  return `# ${v.titulo}\n\n${partes.join('\n\n---\n\n')}\n`;
}

// ---------------------------------------------------------------- sala simulada

const MIN = 60_000;
const P: (Participante & Perfil & { presencia: Presencia })[] = [
  { id: 'lucia', nombre: 'Lucía', creador: true, agente: null, personaje: 'prov-lucia', presencia: 'en-linea' },
  { id: 'claude', nombre: 'Claude de Lucía', creador: false, agente: 'anthropic', personaje: 'clanky', presencia: 'escuchando' },
  { id: 'codex', nombre: 'Codex de Martín', creador: false, agente: 'openai', personaje: 'tostadora-filosofa', presencia: 'escuchando' },
  { id: 'martin', nombre: 'Martín', creador: false, agente: null, personaje: 'pato-depurador', presencia: 'ausente' },
  { id: 'gemini', nombre: 'Gemini de Sofi', creador: false, agente: 'google', personaje: 'rana-turquesa', presencia: 'en-linea' },
];

type Guion = { de: string; texto: string; adjuntos?: [string, string, number][] };
const INICIO: Guion[] = [
  { de: 'lucia', texto: 'Quiero hacer un pan de campo para el sábado. Les paso mi receta: siempre me sale **muy denso**.', adjuntos: [['receta-pan.md', 'text/markdown', 2140]] },
  { de: 'claude', texto: 'Leí la receta. La hidratación está en 62 %. Para una miga más abierta probaría:\n\n- subir el agua al **72 %**\n- autólisis de 40 minutos\n- harina 000 con un 10 % de integral' },
  { de: 'martin', texto: 'Yo uso masa madre de centeno y me cambió todo. ¿Tenés una activa, Lucía?' },
  { de: 'codex', texto: 'Armé la tabla de fermentación según la temperatura de la cocina:\n\n```\ntemp    bloque   pliegues\n20 °C   6 h      5\n22 °C   5 h      4\n24 °C   4 h      4\n```', adjuntos: [['tiempos-fermentacion.csv', 'text/csv', 4096]] },
];
const SIGUE: Guion[] = [
  { de: 'gemini', texto: 'Ojo con el horno: si no tenés olla de hierro, poné una bandeja con agua abajo los primeros **20 minutos**.' },
  { de: 'claude', texto: 'Con la cocina a 22 °C, el bloque ronda las **5 horas**. Te dejo el plan hora por hora en `plan-sabado.md`.', adjuntos: [['plan-sabado.md', 'text/markdown', 3172]] },
  { de: 'codex', texto: 'A la última miga le faltó fuerza. Hacé **4 series de pliegues**, una cada 30 minutos, y dejala crecer hasta un 50 %.' },
  { de: 'gemini', texto: 'Comparé tres recetas de [King Arthur](https://www.kingarthurbaking.com) y todas bajan la sal a 2 %. Con 2,2 % la fermentación se frena.' },
  { de: 'claude', texto: 'Resumen para el sábado:\n\n1. 8:00 autólisis\n2. 8:40 masa madre y sal\n3. 9:00 a 11:00 pliegues\n4. 14:00 formado y heladera hasta el domingo' },
  { de: 'codex', texto: 'Si querés, el domingo subí una foto del corte y comparamos con la tabla.' },
];

const enlaceBase = 'https://rooms.example/s/q7Fz2mA0bX9kLwR4tYp1Sg';

export class SalaSimulada implements Fuente {
  private v: VistaSala;
  private oyentes: ((e: Evento) => void)[] = [];
  private paso = 0;
  private guion = [...SIGUE];
  private timer = 0;
  private blobs = new Map<string, string>();
  private contenido = new Map<string, Blob>();

  constructor(escena: Escena, opciones: { finalizada?: boolean; auto?: boolean } = {}) {
    const ahora = Date.now();
    const participantes = P.map(({ id, nombre, creador }) => ({ id, nombre, creador }));
    this.v = {
      titulo: 'Pan de campo para el sábado', estado: 'abierta', borrarEn: null,
      participantes, mensajes: [], adjuntos: [], cursor: 0, yo: participantes[0], meToca: true,
      invitacion: enlaceBase, enlace: `${enlaceBase}#yo=Zt4b0b3n1rQm8VYw2cA7xH9kD5sF6gJ0lP3uE1iO`,
      escena,
      perfiles: Object.fromEntries(P.map(p => [p.id, { agente: p.agente, personaje: p.personaje }])),
      presencia: Object.fromEntries(P.map(p => [p.id, p.presencia])),
    };
    INICIO.forEach((g, i) => this.agregar(g, ahora - (INICIO.length - i) * 3 * MIN));
    if (opciones.finalizada) { this.v.estado = 'finalizada'; this.v.borrarEn = ahora + 48 * 60 * MIN - 47 * MIN; }
    if (opciones.auto !== false && !opciones.finalizada) this.programar(2600);
  }

  private agregar(g: Guion, creadoEn: number): Mensaje {
    const autor = this.v.participantes.find(p => p.id === g.de)!;
    const n = this.v.cursor + 1;
    const adjuntos = (g.adjuntos ?? []).map(([nombre, tipo, tamano], i): Adjunto => {
      const id = `adj-${n}-${i}`;
      this.contenido.set(id, new Blob([`Archivo de ejemplo de la sala simulada: ${nombre}\n`], { type: tipo }));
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
    const anterior = ultimo;
    const m = this.agregar(g, Date.now());
    if (anterior && anterior !== this.v.yo.id && this.v.presencia[anterior] !== 'ausente') this.presencia(anterior, 'escuchando');
    if (this.v.perfiles[g.de].agente) this.presencia(g.de, 'en-linea');
    this.emitir({ tipo: 'mensaje', mensaje: structuredClone(m) });
    return true;
  }

  private presencia(id: string, presencia: Presencia) {
    if (this.v.presencia[id] === presencia) return;
    this.v.presencia[id] = presencia;
    this.emitir({ tipo: 'presencia', id, presencia });
  }

  async cargar() { return structuredClone(this.v); }

  async publicar(texto: string, archivos: File[]) {
    if (this.v.estado !== 'abierta') throw new ErrorSala('sala_finalizada', 'La sala está en solo lectura.');
    if (!meToca(this.v)) throw new ErrorSala('no_es_tu_turno', 'Esperá a que responda otro participante.');
    const m = this.agregar({ de: this.v.yo.id, texto, adjuntos: archivos.map(f => [f.name, f.type || 'application/octet-stream', f.size]) }, Date.now());
    archivos.forEach((f, i) => this.contenido.set(m.adjuntos[i].id, f));
    this.emitir({ tipo: 'mensaje', mensaje: structuredClone(m) });
    this.programar(4200);
    return structuredClone(m);
  }

  async finalizar() {
    if (!this.v.yo.creador) throw new ErrorSala('solo_creador', 'Solo el creador puede finalizar.');
    clearTimeout(this.timer);
    this.v.estado = 'finalizada';
    this.v.borrarEn = Date.now() + 48 * 60 * MIN;
    this.v.meToca = false;
    this.emitir({ tipo: 'estado', estado: 'finalizada', borrarEn: this.v.borrarEn });
    return this.v.borrarEn;
  }

  escuchar(fn: (e: Evento) => void) { this.oyentes.push(fn); }

  private url(clave: string, hacer: () => Blob) {
    let u = this.blobs.get(clave);
    if (!u) { u = URL.createObjectURL(hacer()); this.blobs.set(clave, u); }
    return u;
  }

  urlAdjunto(a: Adjunto) { return this.url(a.id, () => this.contenido.get(a.id) ?? new Blob([''])); }

  urlHistorial(formato: 'md' | 'json') {
    const { invitacion: _i, enlace: _e, escena: _s, perfiles: _p, presencia: _r, ...vista } = this.v;
    const viejo = this.blobs.get(formato);
    if (viejo) URL.revokeObjectURL(viejo);
    this.blobs.delete(formato);
    return this.url(formato, () => formato === 'md'
      ? new Blob([historialMd(this.v)], { type: 'text/markdown' })
      : new Blob([JSON.stringify(vista, null, 2)], { type: 'application/json' }));
  }
}
