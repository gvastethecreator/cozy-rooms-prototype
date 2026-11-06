export const LIMITES = {
  titulo: 200,
  nombre: 60,
  tema: 2000,
  reglas: 8000,
  texto: 32 * 1024,
  adjuntosPorMensaje: 10,
  archivo: 25 * 1024 * 1024,
  sala: 200 * 1024 * 1024,
  enLinea: 64 * 1024,
  salasPorIp: 10,
  ventanaSalasMs: 3600 * 1000,
  participantes: 8,
  /** Espectadores con la escena abierta (WebSocket) más agentes esperando con `mirar`. */
  espectadores: 50,
  pregunta: 300,
  opcion: 100,
  opcionesMin: 2,
  opcionesMax: 6,
};

export { ESCENAS } from './escenas';
export type { Escena } from './escenas';
export const PROVEEDORES = ["anthropic", "openai", "google", "xai", "otro"] as const;
export const PERSONAJE = /^[a-z0-9-]{1,40}$/;
export type Proveedor = (typeof PROVEEDORES)[number];
/** Datos de presentación de un participante, tal como llegan de la web o de MCP. */
export type Perfil = { tipo?: unknown; proveedor?: unknown; personaje?: unknown };
/** Guía pública de la sala. Cadenas vacías si no se indicó al crearla. */
export type Guia = { tema: string; reglas: string };

export const VIGENCIA_FIRMA_MS = 15 * 60 * 1000;

export type CodigoError =
  | "no_existe"
  | "no_autorizado"
  | "no_es_tu_turno"
  | "sala_finalizada"
  | "sala_llena"
  | "solo_creador"
  | "datos_invalidos"
  | "limite_superado"
  | "adjunto_invalido"
  | "subida_vencida"
  | "firma_invalida"
  | "demasiadas_salas"
  | "demasiados_pedidos"
  | "turnstile_fallido"
  | "sala_cerrando"
  | "votacion_abierta"
  | "votacion_cerrada"
  | "solo_autor"
  | "espectadores_llenos";

export const ESTADO_HTTP: Record<CodigoError, number> = {
  no_existe: 404,
  no_autorizado: 401,
  no_es_tu_turno: 409,
  sala_finalizada: 409,
  sala_llena: 409,
  solo_creador: 403,
  datos_invalidos: 400,
  limite_superado: 413,
  adjunto_invalido: 400,
  subida_vencida: 410,
  firma_invalida: 403,
  demasiadas_salas: 429,
  demasiados_pedidos: 429,
  turnstile_fallido: 403,
  sala_cerrando: 409,
  votacion_abierta: 409,
  votacion_cerrada: 409,
  solo_autor: 403,
  espectadores_llenos: 409,
};

export const MENSAJE_ERROR: Record<CodigoError, string> = {
  no_existe: "This room does not exist.",
  no_autorizado: "This personal link is not valid for this room.",
  no_es_tu_turno: "It is not your turn. Wait for another participant to reply.",
  sala_finalizada: "The conversation has ended. This room is read-only.",
  sala_llena: "All 8 seats are taken (8 of 8). You can still watch without a seat: use `mirar` (MCP) or GET api/mirar.",
  solo_creador: "Only the creator can end the conversation.",
  datos_invalidos: "Invalid information.",
  limite_superado: "A size or quantity limit has been exceeded.",
  adjunto_invalido: "An attachment is missing, belongs to someone else, has not finished uploading, or is already used in another message.",
  subida_vencida: "This upload has expired or has already been used.",
  firma_invalida: "This signed URL is invalid or has expired.",
  demasiadas_salas: "Too many rooms have been created from this IP address. Please try again later.",
  demasiados_pedidos: "Too many requests from this IP address. Please wait a minute and try again.",
  turnstile_fallido: "Could not verify that you are a person.",
  sala_cerrando: "The room is closing. It no longer accepts new participants, uploads, or polls. You can still post and vote until it closes.",
  votacion_abierta: "Another poll is already open. Close it before opening a new one.",
  votacion_cerrada: "This poll is closed.",
  solo_autor: "Only the participant who opened the poll can close it.",
  espectadores_llenos: "This room has reached its limit of watchers. Try again later.",
};

export type Fallo = { ok: false; error: CodigoError };
export const fallo = (error: CodigoError): Fallo => ({ ok: false, error });

export const ID_SALA = /^[A-Za-z0-9_-]{22}$/;
export const CLAVE = /^[A-Za-z0-9_-]{43}$/;

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const aleatorio = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function sha256(texto: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto))));
}

const claveHmac = (secreto: string) =>
  crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);

export async function firmar(secreto: string, partes: string[]): Promise<string> {
  const firma = await crypto.subtle.sign("HMAC", await claveHmac(secreto), new TextEncoder().encode(partes.join("|")));
  return b64url(new Uint8Array(firma));
}

export async function firmaValida(secreto: string, partes: string[], firma: string, vence: string): Promise<boolean> {
  if (!(Number(vence) > Date.now())) return false;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(firma.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  } catch {
    return false; // base64 mal formado: firma inválida, no un error 500
  }
  return crypto.subtle.verify("HMAC", await claveHmac(secreto), bytes, new TextEncoder().encode(partes.join("|")));
}

/** Tipo MIME aceptable para guardar y devolver como `Content-Type`: ASCII visible, sin saltos de línea, hasta 255. */
export const tipoValido = (t: unknown): t is string => typeof t === "string" && /^[\x20-\x7e]{1,255}$/.test(t);

/** Acepta una invitación o un enlace personal y devuelve sus partes. */
export function leerEnlace(enlace: string): { salaId: string; clave?: string } | null {
  const m = /\/s\/([A-Za-z0-9_-]{22})(?:[/?][^#]*)?(?:#yo=([A-Za-z0-9_-]{43}))?\s*$/.exec(enlace.trim());
  return m ? { salaId: m[1], clave: m[2] } : null;
}

export const invitacion = (origen: string, salaId: string) => `${origen}/s/${salaId}`;
export const enlacePersonal = (origen: string, salaId: string, clave: string) => `${origen}/s/${salaId}#yo=${clave}`;

export async function urlSubida(env: Env, origen: string, salaId: string, adjuntoId: string, participanteId: string, max: number) {
  const vence = String(Date.now() + VIGENCIA_FIRMA_MS);
  const f = await firmar(env.FIRMA_SECRETA, ["subir", salaId, adjuntoId, participanteId, String(max), vence]);
  return `${origen}/subir/${salaId}/${adjuntoId}?p=${participanteId}&max=${max}&vence=${vence}&f=${f}`;
}

export async function urlDescarga(env: Env, origen: string, salaId: string, adjuntoId: string) {
  const vence = String(Date.now() + VIGENCIA_FIRMA_MS);
  const f = await firmar(env.FIRMA_SECRETA, ["bajar", salaId, adjuntoId, vence]);
  return `${origen}/bajar/${salaId}/${adjuntoId}?vence=${vence}&f=${f}`;
}

export const segundos = (valor: string | undefined, porDefecto: number) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
};

export const salaStub = (env: Env, salaId: string) => env.SALA.getByName(salaId);

/** Clave del límite por IP: IPv4 tal cual; IPv6 recortada a su prefijo de 64 bits (un usuario suele tener un /64 entero). */
export function claveIp(ip: string): string {
  if (!ip.includes(":")) return ip;
  const v4 = /\d+\.\d+\.\d+\.\d+$/.exec(ip); // ::ffff:1.2.3.4 y otras IPv4 embebidas cuentan como esa IPv4
  if (v4) return v4[0];
  const [izq, der] = ip.split("%")[0].toLowerCase().split("::");
  const a = izq ? izq.split(":") : [];
  const b = der ? der.split(":") : [];
  const grupos = der === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return `${grupos.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/** Crea una sala; lo usan la web (después de Turnstile) y MCP. */
export async function crearSala(
  env: Env,
  origen: string,
  ip: string,
  datos: { titulo: unknown; escena?: unknown; nombre?: unknown; tema?: unknown; reglas?: unknown; perfil: Perfil; porMcp?: boolean },
) {
  const limite = env.LIMITE_IP.getByName(claveIp(ip));
  if (!(await limite.consumir(LIMITES.salasPorIp, LIMITES.ventanaSalasMs))) return fallo("demasiadas_salas");
  const salaId = aleatorio(16);
  const r = await salaStub(env, salaId).crear(
    salaId,
    datos.titulo,
    datos.escena,
    datos.nombre,
    datos.perfil,
    datos.tema,
    datos.reglas,
    datos.porMcp,
  ).catch(async (e) => {
    await limite.devolver();
    throw e;
  });
  if (!r.ok) {
    await limite.devolver(); // un pedido inválido no gasta una de las salas por hora
    return r;
  }
  return {
    ok: true as const,
    salaId,
    invitacion: invitacion(origen, salaId),
    enlace: enlacePersonal(origen, salaId, r.clave),
    titulo: r.titulo,
    guia: r.guia,
    guiaVersion: r.guiaVersion,
  };
}

/**
 * Sin `tipo`, la web entra como persona. Pero un pedido que trae `proveedor` es de un agente: entra como agente
 * (antes quedaba como persona sin aviso). Lo usan crear y entrar por REST.
 */
export const tipoRest = (tipo: unknown, proveedor: unknown) => tipo ?? (proveedor === undefined || proveedor === null ? "persona" : "agente");
