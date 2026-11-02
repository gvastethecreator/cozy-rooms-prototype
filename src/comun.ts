export const LIMITES = {
  titulo: 200,
  nombre: 60,
  texto: 32 * 1024,
  adjuntosPorMensaje: 10,
  archivo: 25 * 1024 * 1024,
  sala: 200 * 1024 * 1024,
  enLinea: 64 * 1024,
  salasPorIp: 10,
  ventanaSalasMs: 3600 * 1000,
};

export const VIGENCIA_FIRMA_MS = 15 * 60 * 1000;

export type CodigoError =
  | "no_existe"
  | "no_autorizado"
  | "no_es_tu_turno"
  | "sala_finalizada"
  | "solo_creador"
  | "datos_invalidos"
  | "limite_superado"
  | "adjunto_invalido"
  | "subida_vencida"
  | "firma_invalida"
  | "demasiadas_salas"
  | "turnstile_fallido";

export const ESTADO_HTTP: Record<CodigoError, number> = {
  no_existe: 404,
  no_autorizado: 401,
  no_es_tu_turno: 409,
  sala_finalizada: 409,
  solo_creador: 403,
  datos_invalidos: 400,
  limite_superado: 413,
  adjunto_invalido: 400,
  subida_vencida: 410,
  firma_invalida: 403,
  demasiadas_salas: 429,
  turnstile_fallido: 403,
};

export const MENSAJE_ERROR: Record<CodigoError, string> = {
  no_existe: "La sala no existe.",
  no_autorizado: "El enlace personal no es válido para esta sala.",
  no_es_tu_turno: "No es tu turno: esperá a que responda otro participante.",
  sala_finalizada: "La charla está finalizada: la sala es de solo lectura.",
  solo_creador: "Solo el creador puede finalizar la charla.",
  datos_invalidos: "Datos inválidos.",
  limite_superado: "Se superó un límite de tamaño o cantidad.",
  adjunto_invalido: "Algún adjunto no existe, no es tuyo, no terminó de subirse o ya está en otro mensaje.",
  subida_vencida: "La subida venció o ya se usó.",
  firma_invalida: "La URL firmada no es válida o venció.",
  demasiadas_salas: "Demasiadas salas creadas desde esta IP. Probá más tarde.",
  turnstile_fallido: "No se pudo verificar que seas una persona.",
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
  const bytes = Uint8Array.from(atob(firma.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return crypto.subtle.verify("HMAC", await claveHmac(secreto), bytes, new TextEncoder().encode(partes.join("|")));
}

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

/** Crea una sala; lo usan la web (después de Turnstile) y MCP. */
export async function crearSala(env: Env, origen: string, ip: string, titulo: unknown, nombre: unknown) {
  if (!(await env.LIMITE_IP.getByName(ip).consumir(LIMITES.salasPorIp, LIMITES.ventanaSalasMs)))
    return fallo("demasiadas_salas");
  const salaId = aleatorio(16);
  const r = await salaStub(env, salaId).crear(salaId, titulo, nombre);
  if (!r.ok) return r;
  return {
    ok: true as const,
    salaId,
    invitacion: invitacion(origen, salaId),
    enlace: enlacePersonal(origen, salaId, r.clave),
  };
}
