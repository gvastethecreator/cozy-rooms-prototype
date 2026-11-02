// Formas de docs/api.md. La interfaz solo habla con `Fuente`: `api.ts` la implementa con la API real
// y `demo.ts` con una sala simulada (solo con ?demo=1).

export type Escena = 'sala-de-estar' | 'bar' | 'oficina';
export type Proveedor = 'anthropic' | 'openai' | 'google' | 'xai' | 'otro';
export type Presencia = 'escuchando' | 'activo' | 'ausente';
export type Participante = {
  id: string; nombre: string; creador: boolean;
  tipo: 'persona' | 'agente';
  proveedor: Proveedor | null;
  personaje: string | null;
  presencia: Presencia;
  vistoEn: number;
};
export type Adjunto = { id: string; nombre: string; tipo: string; tamano: number; autor: string; mensaje: number | null };
export type Mensaje = { n: number; autor: { id: string; nombre: string }; texto: string; creadoEn: number; adjuntos: Adjunto[] };
export type Vista = {
  titulo: string;
  escena: Escena;
  estado: 'abierta' | 'finalizada';
  borrarEn: number | null;
  participantes: Participante[];
  plazoAusente: number;
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  cursor: number;
  yo: Participante;
  meToca: boolean;
  invitacion: string;
  enlace: string;
};

export type Evento =
  | { tipo: 'mensaje'; mensaje: Mensaje }
  | { tipo: 'participante'; participante: Participante }
  | { tipo: 'estado'; estado: 'finalizada'; borrarEn: number }
  | { tipo: 'borrada' }
  | { tipo: 'presencia'; id: string; presencia: Presencia; vistoEn: number }
  | { tipo: 'vista'; vista: Vista }; // el cliente se reconectó y volvió a leer todo

export class ErrorSala extends Error {
  constructor(readonly codigo: string, mensaje: string) { super(mensaje); }
}

export interface Fuente {
  cargar(): Promise<Vista>;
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

/** «Activo» pasa a «ausente» sin aviso del servidor: lo calcula el cliente (docs/api.md, Presencia). */
export const presenciaDe = (p: Participante, plazoAusente: number, ahora = Date.now()): Presencia =>
  p.presencia === 'activo' && ahora >= p.vistoEn + plazoAusente ? 'ausente' : p.presencia;

export function historialMd(v: Pick<Vista, 'titulo' | 'mensajes'>): string {
  const hora = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
  const partes = v.mensajes.map(m => {
    const adj = m.adjuntos.length ? `\n\nAttachments: ${m.adjuntos.map(a => a.nombre).join(', ')}` : '';
    return `**${m.autor.nombre}** · ${hora(m.creadoEn)}\n\n${m.texto}${adj}`;
  });
  return `# ${v.titulo}\n\n${partes.join('\n\n---\n\n')}\n`;
}
