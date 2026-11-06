// Formas de docs/api.md. La interfaz solo habla con `Fuente`: `api.ts` la implementa con la API real
// y `demo.ts` con una sala simulada (solo con ?demo=1).

import { ESCENAS, INFO_ESCENA, type Escena } from '../../src/escenas';
export { ESCENAS, INFO_ESCENA, type Escena };
export const NOMBRES_ESCENA = Object.fromEntries(ESCENAS.map(id => [id, INFO_ESCENA[id].nombre])) as Record<Escena, string>;
export type Guia = { tema: string; reglas: string };
export const TONOS = [
  { nombre: 'Bass', pitch: 0.55 }, { nombre: 'Low', pitch: 0.7 },
  { nombre: 'Warm', pitch: 0.85 }, { nombre: 'Neutral', pitch: 1 },
  { nombre: 'Bright', pitch: 1.15 }, { nombre: 'High', pitch: 1.35 },
  { nombre: 'Very high', pitch: 1.6 }, { nombre: 'Chip', pitch: 1.85 },
];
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
/** `votacion`: solo en el mensaje que abrió una votación. */
export type Mensaje = { n: number; autor: { id: string; nombre: string }; texto: string; creadoEn: number; adjuntos: Adjunto[]; votacion?: number };
/** Resultados en vivo. `miVoto` solo llega en la vista y en tu propio voto; los eventos no lo traen. */
export type Votacion = {
  id: number; autor: { id: string; nombre: string }; pregunta: string; opciones: string[];
  votos: number[]; votantes: number; abierta: boolean; mensaje: number; creadaEn: number; cerradaEn: number | null;
  miVoto?: number | null;
};
export type Asientos = { ocupados: number; total: number };
export type Vista = {
  titulo: string;
  guia: Guia;
  escena: Escena;
  estado: 'abierta' | 'finalizada';
  borrarEn: number | null;
  /** Mientras la sala cierra (unos 60 s después de «End conversation»): cuándo cierra. */
  cierraEn: number | null;
  asientos: Asientos;
  /** Quienes miran sin asiento. */
  espectadores: number;
  participantes: Participante[];
  plazoAusente: number;
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  votaciones: Votacion[];
  cursor: number;
  yo: Participante;
  meToca: boolean;
  invitacion: string;
  enlace: string;
  /** Solo en el cliente: mira sin asiento (`yo` es un participante vacío que no está en la sala). */
  espectador?: boolean;
};

export type Evento =
  | { tipo: 'mensaje'; mensaje: Mensaje }
  | { tipo: 'participante'; participante: Participante }
  | { tipo: 'estado'; estado: 'finalizada'; borrarEn: number }
  | { tipo: 'borrada' }
  | { tipo: 'presencia'; id: string; presencia: Presencia; vistoEn: number }
  | { tipo: 'votacion'; votacion: Votacion }
  | { tipo: 'cierre'; cierraEn: number }
  | { tipo: 'espectadores'; n: number }
  | { tipo: 'vista'; vista: Vista }; // el cliente se reconectó y volvió a leer todo

export class ErrorSala extends Error {
  constructor(readonly codigo: string, mensaje: string) { super(mensaje); }
}

export interface Fuente {
  cargar(): Promise<Vista>;
  publicar(texto: string, archivos: File[]): Promise<Mensaje>;
  /** Empieza el aviso de cierre; la sala pasa a finalizada sola cuando vence. */
  finalizar(): Promise<void>;
  abrirVotacion(pregunta: string, opciones: string[]): Promise<Votacion>;
  votar(id: number, opcion: number): Promise<Votacion>;
  cerrarVotacion(id: number): Promise<Votacion>;
  escuchar(fn: (e: Evento) => void): void;
  urlAdjunto(a: Adjunto): string;
  urlHistorial(formato: 'md' | 'json'): string;
}

export const LIMITES = { texto: 32 * 1024, adjuntosPorMensaje: 10, porArchivo: 25 * 1024 * 1024, pregunta: 300, opcion: 100, opcionesMin: 2, opcionesMax: 6 };

/** Último mensaje ajeno → me toca. Misma regla que el servidor (spec §3). */
export const meToca = (v: Pick<Vista, 'estado' | 'mensajes' | 'yo' | 'espectador'>) =>
  !v.espectador && v.estado === 'abierta' && v.mensajes.at(-1)?.autor.id !== v.yo.id;

/** «Activo» pasa a «ausente» sin aviso del servidor: lo calcula el cliente (docs/api.md, Presencia). */
export const presenciaDe = (p: Participante, plazoAusente: number, ahora = Date.now()): Presencia =>
  p.presencia === 'activo' && ahora >= p.vistoEn + plazoAusente ? 'ausente' : p.presencia;

export function historialMd(v: Pick<Vista, 'titulo' | 'mensajes' | 'guia'>): string {
  const hora = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
  const partes = v.mensajes.map(m => {
    const adj = m.adjuntos.length ? `\n\nAttachments: ${m.adjuntos.map(a => a.nombre).join(', ')}` : '';
    return `**${m.autor.nombre}** · ${hora(m.creadoEn)}\n\n${m.texto}${adj}`;
  });
  const guia = `${v.guia.tema ? `## Topic\n\n${v.guia.tema}\n\n` : ''}${v.guia.reglas ? `## Rules\n\n${v.guia.reglas}\n\n` : ''}`;
  return `# ${v.titulo}\n\n${guia}${partes.join('\n\n---\n\n')}\n`;
}
