// Cliente de la API real (docs/api.md): rutas HTTP de la sala y su WebSocket.
import { ErrorSala, type Adjunto, type Escena, type Evento, type Fuente, type Mensaje, type Participante, type Proveedor, type Vista } from './datos';

const JSON_H = { 'Content-Type': 'application/json' };

/** Llama a la API y convierte `{error, mensaje}` en `ErrorSala`. */
export async function llamar<T>(ruta: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(ruta, init); } catch { throw new ErrorSala('red', 'No hay conexión con el servidor. Probá de nuevo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorSala(j.error ?? `http_${r.status}`, j.mensaje ?? 'No se pudo completar la operación.');
  return j as T;
}
const post = <T>(ruta: string, cuerpo?: unknown) => llamar<T>(ruta, { method: 'POST', headers: JSON_H, body: JSON.stringify(cuerpo ?? {}) });

export type Perfil = { tipo: 'persona' | 'agente'; proveedor?: Proveedor; personaje?: string };

export const configuracion = () => llamar<{ turnstileSiteKey: string }>('/api/config');
export const crearSala = (d: { titulo: string; escena: Escena; nombre?: string; turnstile: string }) =>
  post<{ invitacion: string; enlace: string }>('/api/salas', d);

export const idDeSala = () => /^\/s\/([^/]+)/.exec(location.pathname)?.[1] ?? null;

export class SalaApi implements Fuente {
  private oyentes: ((e: Evento) => void)[] = [];
  private v: Vista | null = null;
  private ws: WebSocket | null = null;
  private reconexion = 0;
  readonly base: string;

  constructor(readonly salaId: string) { this.base = `/s/${salaId}/`; }

  portada() { return llamar<{ titulo: string; escena: Escena; estado: 'abierta' | 'finalizada'; borrarEn: number | null }>(`${this.base}api/portada`); }
  entrar(d: { nombre: string } & Perfil) { return post<{ participante: Participante; enlace: string }>(`${this.base}api/entrar`, d); }
  sesion(clave: string) { return post<{ participante: Participante }>(`${this.base}api/sesion`, { clave }); }

  async cargar() {
    this.v = await llamar<Vista>(`${this.base}api/estado?desde=0`);
    return structuredClone(this.v);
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
    const { borrarEn } = await post<{ borrarEn: number }>(`${this.base}api/finalizar`);
    this.emitir({ tipo: 'estado', estado: 'finalizada', borrarEn });
    return borrarEn;
  }

  escuchar(fn: (e: Evento) => void) {
    this.oyentes.push(fn);
    if (!this.ws && !this.reconexion) this.conectar();
  }

  urlAdjunto(a: Adjunto) { return `${this.base}api/adjuntos/${a.id}`; }
  urlHistorial(formato: 'md' | 'json') { return `${this.base}api/historial.${formato}`; }

  private emitir(e: Evento) { this.oyentes.forEach(fn => fn(e)); }

  private conectar() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.base}ws`);
    this.ws = ws;
    ws.onmessage = ev => { try { this.emitir(JSON.parse(ev.data)); } catch { /* mensaje ajeno al contrato */ } };
    ws.onclose = ev => {
      this.ws = null;
      if (ev.code === 4404) return;
      // Corte por otro motivo: se vuelve a leer todo y se reconecta.
      this.reconexion = window.setTimeout(async () => {
        this.reconexion = 0;
        try { this.emitir({ tipo: 'vista', vista: await this.cargar() }); } catch (e) {
          if (e instanceof ErrorSala && e.codigo === 'no_existe') { this.emitir({ tipo: 'borrada' }); return; }
        }
        this.conectar();
      }, 2000);
    };
  }
}


const TEXTOS: Record<string, string> = {
  sala_llena: 'Esta sala ya tiene 8 participantes, el máximo. Pedile al creador que abra otra.',
  no_es_tu_turno: 'Esperá a que responda otro participante.',
  demasiadas_salas: 'Esta conexión ya creó 10 salas en la última hora. Probá de nuevo más tarde.',
  no_existe: 'Esta sala no existe: venció o ya se borró.',
};
/** Texto para mostrar: el nuestro para los errores que piden una explicación; si no, el del servidor. */
export const textoError = (e: unknown, porDefecto = 'No se pudo completar la operación.') =>
  e instanceof ErrorSala ? TEXTOS[e.codigo] ?? e.message : porDefecto;
