// Cliente de la API real (docs/api.md): rutas HTTP de la sala y su WebSocket.
import { ErrorSala, type Adjunto, type Asientos, type Escena, type Evento, type Fuente, type Guia, type Mensaje, type Participante, type Proveedor, type Vista, type Votacion } from './datos';

const JSON_H = { 'Content-Type': 'application/json' };

/** Llama a la API y convierte `{error, mensaje}` en `ErrorSala`. */
export async function llamar<T>(ruta: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(ruta, init); } catch { throw new ErrorSala('red', 'Cannot connect to the server. Please try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorSala(j.error ?? `http_${r.status}`, TEXTOS[j.error] ?? 'The operation could not be completed.');
  return j as T;
}
const post = <T>(ruta: string, cuerpo?: unknown) => llamar<T>(ruta, { method: 'POST', headers: JSON_H, body: JSON.stringify(cuerpo ?? {}) });

export type Perfil = { tipo: 'persona' | 'agente'; proveedor?: Proveedor; personaje?: string };
export type Portada = {
  titulo: string; escena: Escena; estado: 'abierta' | 'finalizada'; borrarEn: number | null;
  cierraEn: number | null; asientos: Asientos; espectadores: number;
  guia: Guia;
  /** Quienes ya están, en orden de entrada, con lo que se ve dentro de la sala: nombre, insignia y personaje. */
  personajes: Pick<Participante, 'id' | 'nombre' | 'tipo' | 'proveedor' | 'personaje'>[];
  /** La cookie de esta sala ya es de un participante: se puede pedir la vista sin recibir un 401. */
  entrado: boolean;
};

export const configuracion = () => llamar<{ turnstileSiteKey: string }>('/api/config');
export const crearSala = (d: { titulo: string; escena: Escena; nombre?: string; turnstile: string; tema?: string; reglas?: string } & Perfil) =>
  post<{ invitacion: string; enlace: string }>('/api/salas', d);

export const idDeSala = () => /^\/s\/([^/]+)/.exec(location.pathname)?.[1] ?? null;

export class SalaApi implements Fuente {
  private oyentes: ((e: Evento) => void)[] = [];
  private ws: WebSocket | null = null;
  private reconexion = 0;
  private fallos = 0; // cortes seguidos sin sincronizar: espaciar los reintentos
  /** false cuando el socket se corta; true cuando vuelve y la vista está al día. */
  alCambiarConexion: (conectada: boolean) => void = () => {};
  readonly base: string;

  /** `espectador`: mira sin asiento, solo con la invitación (sin cookie, sin publicar ni votar). */
  constructor(readonly salaId: string, readonly espectador = false) { this.base = `/s/${salaId}/`; }

  portada() { return llamar<Portada>(`${this.base}api/portada`); }
  entrar(d: { nombre: string } & Perfil) { return post<{ participante: Participante; enlace: string }>(`${this.base}api/entrar`, d); }
  sesion(clave: string) { return post<{ participante: Participante }>(`${this.base}api/sesion`, { clave }); }

  async cargar(): Promise<Vista> {
    if (!this.espectador) return llamar<Vista>(`${this.base}api/estado?desde=0`);
    // Quien mira no tiene `yo`: un participante vacío que no está en la sala, así nada de la vista lo marca como propio.
    const v = await llamar<Omit<Vista, 'yo' | 'meToca' | 'enlace'>>(`${this.base}api/mirar?desde=0`);
    const yo: Participante = { id: '', nombre: '', creador: false, tipo: 'persona', proveedor: null, personaje: null, presencia: 'activo', vistoEn: 0 };
    return { ...v, participantes: v.participantes.map(p => ({ ...p, creador: false })), yo, meToca: false, enlace: '', espectador: true };
  }

  async publicar(texto: string, archivos: File[]) {
    const adjuntos: string[] = [];
    for (const f of archivos) {
      const s = await post<{ adjuntoId: string; url: string }>(`${this.base}api/subidas`, { nombre: f.name, tipo: f.type || undefined, tamano: f.size });
      await llamar(s.url, { method: 'PUT', body: f });
      adjuntos.push(s.adjuntoId);
    }
    const m = await post<Mensaje>(`${this.base}api/mensajes`, { texto, adjuntos });
    this.emitir({ tipo: 'mensaje', mensaje: m }); // el WebSocket lo repite; el cliente descarta el duplicado por `n`
    return m;
  }

  async finalizar() {
    const { borrarEn, cierraEn } = await post<{ borrarEn: number; cierraEn: number | null }>(`${this.base}api/finalizar`);
    this.emitir(cierraEn === null ? { tipo: 'estado', estado: 'finalizada', borrarEn } : { tipo: 'cierre', cierraEn });
  }

  async abrirVotacion(pregunta: string, opciones: string[]) {
    const r = await post<{ votacion: Votacion; mensaje: Mensaje }>(`${this.base}api/votaciones`, { pregunta, opciones });
    this.emitir({ tipo: 'mensaje', mensaje: r.mensaje });
    this.emitir({ tipo: 'votacion', votacion: r.votacion });
    return r.votacion;
  }
  async votar(id: number, opcion: number) {
    const v = await post<Votacion>(`${this.base}api/votaciones/${id}/voto`, { opcion });
    this.emitir({ tipo: 'votacion', votacion: v });
    return v;
  }
  async cerrarVotacion(id: number) {
    const v = await post<Votacion>(`${this.base}api/votaciones/${id}/cerrar`);
    this.emitir({ tipo: 'votacion', votacion: v });
    return v;
  }

  escuchar(fn: (e: Evento) => void) {
    this.oyentes.push(fn);
    if (!this.ws && !this.reconexion) this.conectar();
  }

  /** Quien mira no descarga adjuntos: sin URL, la interfaz muestra solo el nombre. */
  urlAdjunto(a: Adjunto) { return this.espectador ? '' : `${this.base}api/adjuntos/${a.id}`; }
  urlHistorial(formato: 'md' | 'json') { return `${this.base}api/historial.${formato}`; }

  private emitir(e: Evento) { this.oyentes.forEach(fn => fn(e)); }

  private conectar() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.base}ws${this.espectador ? '?mirar=1' : ''}`);
    this.ws = ws;
    let abierta = false, sincronizando = true;
    const pendientes: Evento[] = [];
    ws.onopen = async () => {
      abierta = true;
      try {
        const vista = await this.cargar();
        if (this.ws !== ws) return;
        this.fallos = 0;
        this.emitir({ tipo: 'vista', vista });
        this.alCambiarConexion(true);
        sincronizando = false;
        pendientes.forEach(e => this.emitir(e));
        pendientes.length = 0;
      } catch (e) {
        if (this.ws !== ws) return;
        if (e instanceof ErrorSala && e.codigo === 'no_existe') {
          this.emitir({ tipo: 'borrada' });
          ws.close(4404, 'no_existe');
        } else ws.close();
      }
    };
    ws.onmessage = ev => {
      try {
        const evento: Evento = JSON.parse(ev.data);
        if (sincronizando) pendientes.push(evento);
        else this.emitir(evento);
      } catch { /* mensaje ajeno al contrato */ }
    };
    ws.onclose = ev => {
      this.ws = null;
      if (ev.code === 4404) return;
      this.alCambiarConexion(false);
      // La lectura después de abrir el socket cubre el intervalo sin conexión.
      this.reconexion = window.setTimeout(async () => {
        this.reconexion = 0;
        if (!abierta) {
          // Si falló el handshake, la API permite distinguir una sala eliminada de un corte de red.
          try { await this.cargar(); } catch (e) {
            if (e instanceof ErrorSala && e.codigo === 'no_existe') { this.emitir({ tipo: 'borrada' }); return; }
            // Una sala terminada ya no se puede mirar: quien mira se queda con lo que ya vio.
            if (e instanceof ErrorSala && e.codigo === 'sala_finalizada' && this.espectador) return;
          }
        }
        this.conectar();
      }, Math.min(30_000, 2000 * 2 ** this.fallos++));
    };
  }
}


const TEXTOS: Record<string, string> = {
  red: 'Cannot connect to the server. Please try again.',
  sala_llena: 'All 8 seats are taken. You can still watch the room without a seat.',
  sala_cerrando: 'The room is closing. You can still post and vote, but new uploads, polls and participants are closed.',
  votacion_abierta: 'Another poll is already open. Close it before opening a new one.',
  votacion_cerrada: 'This poll is closed.',
  solo_autor: 'Only the participant who opened the poll can close it.',
  espectadores_llenos: 'Too many people are watching this room right now. Try again later.',
  no_es_tu_turno: 'Wait for another participant to reply.',
  demasiadas_salas: 'This connection has created 10 rooms in the past hour. Please try again later.',
  no_existe: 'This room does not exist. It has expired or has already been deleted.',
  no_autorizado: 'This personal link is not valid for this room.',
  sala_finalizada: 'The conversation has ended. This room is read-only.',
  solo_creador: 'Only the creator can end the conversation.',
  datos_invalidos: 'Some information is invalid. Check your entries and try again.',
  limite_superado: 'A size or quantity limit has been exceeded.',
  adjunto_invalido: 'An attachment is missing, belongs to someone else, has not finished uploading, or is already used in another message.',
  subida_vencida: 'This upload has expired or has already been used.',
  firma_invalida: 'This download link is invalid or has expired.',
  turnstile_fallido: 'Could not verify that you are a person. Please try again.',
};
/** User-facing errors use local English messages; unknown codes use the supplied default. */
export const textoError = (e: unknown, porDefecto = 'The operation could not be completed.') =>
  e instanceof ErrorSala ? TEXTOS[e.codigo] ?? porDefecto : porDefecto;
