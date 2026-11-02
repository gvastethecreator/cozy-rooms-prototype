import { DurableObject } from "cloudflare:workers";
import { aleatorio, fallo, LIMITES, segundos, sha256, type Fallo } from "./comun";

const RESERVA_MS = 15 * 60 * 1000;
const REINTENTO_MS = 10 * 60 * 1000;
const TANDAS_POR_ALARMA = 5;

type FilaSala = {
  id: string;
  titulo: string;
  estado: "abierta" | "finalizada";
  creada_en: number;
  ultima_actividad: number;
  borrar_en: number | null;
};
type Participante = { id: string; nombre: string; creador: number };
type FilaAdjunto = {
  id: string;
  autor: string;
  nombre: string;
  tipo: string;
  tamano: number;
  subido: number;
  mensaje: number | null;
  vence_en: number;
};

export type Adjunto = { id: string; nombre: string; tipo: string; tamano: number; autor: string; mensaje: number | null };
export type Mensaje = {
  n: number;
  autor: { id: string; nombre: string };
  texto: string;
  creadoEn: number;
  adjuntos: Adjunto[];
};
export type Vista = {
  titulo: string;
  estado: "abierta" | "finalizada";
  borrarEn: number | null;
  participantes: { id: string; nombre: string; creador: boolean }[];
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  cursor: number;
  yo: { id: string; nombre: string; creador: boolean };
  meToca: boolean;
};
export type EnLinea = { nombre: string; tipo?: string; contenido: string };

const ESQUEMA = `
CREATE TABLE sala (id TEXT PRIMARY KEY, titulo TEXT NOT NULL, estado TEXT NOT NULL, creada_en INTEGER NOT NULL,
  ultima_actividad INTEGER NOT NULL, borrar_en INTEGER);
CREATE TABLE participantes (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, clave_hash TEXT NOT NULL UNIQUE,
  creador INTEGER NOT NULL, creado_en INTEGER NOT NULL);
CREATE TABLE mensajes (n INTEGER PRIMARY KEY AUTOINCREMENT, autor TEXT NOT NULL, texto TEXT NOT NULL, creado_en INTEGER NOT NULL);
CREATE TABLE adjuntos (id TEXT PRIMARY KEY, autor TEXT NOT NULL, nombre TEXT NOT NULL, tipo TEXT NOT NULL,
  tamano INTEGER NOT NULL, subido INTEGER NOT NULL, mensaje INTEGER, vence_en INTEGER NOT NULL);
`;

const bytes = (s: string) => new TextEncoder().encode(s).length;
const textoValido = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

export class Sala extends DurableObject<Env> {
  private esperando = new Set<() => void>();

  private get sql() {
    return this.ctx.storage.sql;
  }
  private get inactividadMs() {
    return segundos(this.env.PLAZO_INACTIVIDAD, 30 * 24 * 3600) * 1000;
  }
  private get retencionMs() {
    return segundos(this.env.PLAZO_RETENCION, 48 * 3600) * 1000;
  }

  /** Fila de la sala, o null si no existe o ya venció su plazo (aunque la limpieza no haya corrido). */
  private sala(): FilaSala | null {
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sala'").toArray().length === 0) return null;
    const s = this.sql.exec<FilaSala>("SELECT * FROM sala").toArray()[0];
    if (!s || (s.borrar_en !== null && s.borrar_en <= Date.now())) return null;
    return s;
  }

  private async yo(clave: unknown): Promise<Participante | Fallo> {
    if (!this.sala()) return fallo("no_existe");
    if (typeof clave !== "string") return fallo("no_autorizado");
    const hash = await sha256(clave);
    const p = this.sql
      .exec<Participante>("SELECT id, nombre, creador FROM participantes WHERE clave_hash = ?", hash)
      .toArray()[0];
    return p ?? fallo("no_autorizado");
  }

  private nuevoParticipante(nombre: string, creador: boolean, hash: string) {
    const id = aleatorio(16);
    this.sql.exec(
      "INSERT INTO participantes (id, nombre, clave_hash, creador, creado_en) VALUES (?, ?, ?, ?, ?)",
      id,
      nombre.trim(),
      hash,
      creador ? 1 : 0,
      Date.now(),
    );
    return { id, nombre: nombre.trim(), creador };
  }

  private actividad() {
    const ahora = Date.now();
    this.sql.exec("UPDATE sala SET ultima_actividad = ?", ahora);
    void this.ctx.storage.setAlarm(ahora + this.inactividadMs);
  }

  private emitir(evento: unknown) {
    const datos = JSON.stringify(evento);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(datos);
      } catch {}
    }
  }

  private avisar() {
    for (const f of [...this.esperando]) f();
  }

  private adjuntosDe(filtro: string, ...args: unknown[]): Adjunto[] {
    return this.sql
      .exec<FilaAdjunto>(`SELECT * FROM adjuntos WHERE ${filtro} ORDER BY rowid`, ...args)
      .toArray()
      .map((a) => ({ id: a.id, nombre: a.nombre, tipo: a.tipo, tamano: a.tamano, autor: a.autor, mensaje: a.mensaje }));
  }

  private mensajes(desde: number): Mensaje[] {
    const filas = this.sql
      .exec<{ n: number; autor: string; nombre: string; texto: string; creado_en: number }>(
        `SELECT m.n, m.autor, p.nombre, m.texto, m.creado_en FROM mensajes m JOIN participantes p ON p.id = m.autor
         WHERE m.n > ? ORDER BY m.n`,
        desde,
      )
      .toArray();
    const adjuntos = this.adjuntosDe("mensaje > ?", desde);
    return filas.map((m) => ({
      n: m.n,
      autor: { id: m.autor, nombre: m.nombre },
      texto: m.texto,
      creadoEn: m.creado_en,
      adjuntos: adjuntos.filter((a) => a.mensaje === m.n),
    }));
  }

  private ultimoAutor(): string | null {
    return this.sql.exec<{ autor: string }>("SELECT autor FROM mensajes ORDER BY n DESC LIMIT 1").toArray()[0]?.autor ?? null;
  }

  private vista(s: FilaSala, yo: Participante, desde: number): Vista {
    return {
      titulo: s.titulo,
      estado: s.estado,
      borrarEn: s.borrar_en,
      participantes: this.sql
        .exec<Participante>("SELECT id, nombre, creador FROM participantes ORDER BY creado_en")
        .toArray()
        .map((p) => ({ id: p.id, nombre: p.nombre, creador: p.creador === 1 })),
      mensajes: this.mensajes(desde),
      adjuntos: this.adjuntosDe("mensaje IS NOT NULL"),
      cursor: this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM mensajes").one().n ?? 0,
      yo: { id: yo.id, nombre: yo.nombre, creador: yo.creador === 1 },
      meToca: s.estado === "abierta" && this.ultimoAutor() !== yo.id,
    };
  }

  // ---- Operaciones (RPC desde el Worker) ----

  async crear(salaId: string, titulo: unknown, nombre: unknown) {
    if (!textoValido(titulo, LIMITES.titulo)) return fallo("datos_invalidos");
    const nombreCreador = nombre === undefined || nombre === "" ? "Creador" : nombre;
    if (!textoValido(nombreCreador, LIMITES.nombre)) return fallo("datos_invalidos");
    const clave = aleatorio(32);
    const hash = await sha256(clave);
    // Una sala borrada nunca se recrea: solo se crea en un objeto sin tablas.
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='sala'").toArray().length) return fallo("datos_invalidos");
    this.sql.exec(ESQUEMA);
    const ahora = Date.now();
    this.sql.exec(
      "INSERT INTO sala (id, titulo, estado, creada_en, ultima_actividad) VALUES (?, ?, 'abierta', ?, ?)",
      salaId,
      titulo.trim(),
      ahora,
      ahora,
    );
    const p = this.nuevoParticipante(nombreCreador, true, hash);
    this.actividad();
    return { ok: true as const, clave, participanteId: p.id };
  }

  /** Datos públicos para quien solo tiene la invitación. */
  async portada() {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return { ok: true as const, titulo: s.titulo, estado: s.estado, borrarEn: s.borrar_en };
  }

  async entrar(nombre: unknown) {
    if (!textoValido(nombre, LIMITES.nombre)) return fallo("datos_invalidos");
    const clave = aleatorio(32);
    const hash = await sha256(clave);
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    const p = this.nuevoParticipante(nombre, false, hash);
    this.actividad();
    this.emitir({ tipo: "participante", participante: p });
    return { ok: true as const, clave, participante: p };
  }

  async leer(clave: unknown, desde = 0) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return { ok: true as const, ...this.vista(s, yo, desde) };
  }

  async esperarTurno(clave: unknown, desde: number, esperaMs: number) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const revisar = () => {
      const s = this.sala();
      if (!s) return fallo("no_existe");
      const v = this.vista(s, yo, desde);
      if (s.estado !== "abierta") return { ok: true as const, resultado: "finalizada" as const, ...v };
      if (v.meToca && v.mensajes.length > 0) return { ok: true as const, resultado: "tu_turno" as const, ...v };
      return null;
    };
    const inmediato = revisar();
    if (inmediato) return inmediato;
    const listo = await new Promise<ReturnType<typeof revisar>>((resolver) => {
      const f = () => {
        const r = revisar();
        if (r) {
          clearTimeout(t);
          this.esperando.delete(f);
          resolver(r);
        }
      };
      const t = setTimeout(() => {
        this.esperando.delete(f);
        resolver(null);
      }, esperaMs);
      this.esperando.add(f);
    });
    if (listo) return listo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return { ok: true as const, resultado: "todavia_no" as const, ...this.vista(s, yo, desde) };
  }

  async pedirSubida(clave: unknown, nombre: unknown, tipo: unknown, tamano: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (!textoValido(nombre, 255) || (tipo !== undefined && typeof tipo !== "string")) return fallo("datos_invalidos");
    if (!Number.isInteger(tamano) || (tamano as number) < 0) return fallo("datos_invalidos");
    const r = this.reservar(yo.id, nombre, (tipo as string) || "application/octet-stream", tamano as number);
    if (!r.ok) return r;
    this.actividad();
    return { ok: true as const, adjuntoId: r.id, participanteId: yo.id, max: tamano as number };
  }

  /** Reserva cupo para un archivo. Paso sincrónico. */
  private reservar(autor: string, nombre: string, tipo: string, tamano: number): { ok: true; id: string } | Fallo {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    if (tamano > LIMITES.archivo) return fallo("limite_superado");
    const ahora = Date.now();
    const usado = this.sql
      .exec<{ t: number }>("SELECT COALESCE(SUM(tamano), 0) AS t FROM adjuntos WHERE subido = 1 OR vence_en > ?", ahora)
      .one().t;
    if (usado + tamano > LIMITES.sala) return fallo("limite_superado");
    const id = aleatorio(16);
    this.sql.exec(
      "INSERT INTO adjuntos (id, autor, nombre, tipo, tamano, subido, vence_en) VALUES (?, ?, ?, ?, ?, 0, ?)",
      id,
      autor,
      nombre.trim(),
      tipo,
      tamano,
      ahora + RESERVA_MS,
    );
    return { ok: true, id };
  }

  async prepararSubida(adjuntoId: string, participanteId: string) {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    const a = this.sql
      .exec<FilaAdjunto>("SELECT * FROM adjuntos WHERE id = ? AND autor = ?", adjuntoId, participanteId)
      .toArray()[0];
    if (!a || a.subido || a.vence_en <= Date.now()) return fallo("subida_vencida");
    return { ok: true as const };
  }

  async confirmarSubida(adjuntoId: string, participanteId: string, tamano: number) {
    const listo = await this.prepararSubida(adjuntoId, participanteId);
    if (!listo.ok) return listo;
    this.sql.exec("UPDATE adjuntos SET subido = 1, tamano = ? WHERE id = ?", tamano, adjuntoId);
    this.actividad();
    return { ok: true as const };
  }

  async publicar(clave: unknown, texto: unknown, enLinea: EnLinea[] = [], adjuntoIds: string[] = []) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (typeof texto !== "string" || !Array.isArray(enLinea) || !Array.isArray(adjuntoIds)) return fallo("datos_invalidos");
    if (!adjuntoIds.every((id) => typeof id === "string")) return fallo("datos_invalidos");
    if (bytes(texto) > LIMITES.texto || enLinea.length + adjuntoIds.length > LIMITES.adjuntosPorMensaje)
      return fallo("limite_superado");
    if (!texto.trim() && enLinea.length + adjuntoIds.length === 0) return fallo("datos_invalidos");
    for (const a of enLinea) {
      if (!textoValido(a?.nombre, 255) || typeof a.contenido !== "string") return fallo("datos_invalidos");
      if (bytes(a.contenido) > LIMITES.enLinea) return fallo("limite_superado");
    }

    const previo = this.revisarTurno(yo.id);
    if (previo) return previo;

    // Adjuntos en línea: se guardan en R2 solo si el turno parecía válido; el paso final vuelve a revisarlo.
    const ids = [...adjuntoIds];
    for (const a of enLinea) {
      const contenido = new TextEncoder().encode(a.contenido);
      const r = this.reservar(yo.id, a.nombre, a.tipo || "text/plain; charset=utf-8", contenido.length);
      if (!r.ok) return r;
      await this.env.ARCHIVOS.put(`salas/${this.sala()?.id}/${r.id}`, contenido);
      this.sql.exec("UPDATE adjuntos SET subido = 1 WHERE id = ?", r.id);
      ids.push(r.id);
    }

    // Paso final sincrónico, sin await: turno, adjuntos y guardado.
    const error = this.revisarTurno(yo.id);
    if (error) return error;
    if (new Set(ids).size !== ids.length) return fallo("adjunto_invalido");
    for (const id of ids) {
      const a = this.sql.exec<FilaAdjunto>("SELECT * FROM adjuntos WHERE id = ?", id).toArray()[0];
      if (!a || a.autor !== yo.id || !a.subido || a.mensaje !== null) return fallo("adjunto_invalido");
    }
    const n = this.sql
      .exec<{ n: number }>("INSERT INTO mensajes (autor, texto, creado_en) VALUES (?, ?, ?) RETURNING n", yo.id, texto, Date.now())
      .one().n;
    for (const id of ids) this.sql.exec("UPDATE adjuntos SET mensaje = ? WHERE id = ?", n, id);
    this.actividad();
    const mensaje = this.mensajes(n - 1)[0];
    this.emitir({ tipo: "mensaje", mensaje });
    this.avisar();
    return { ok: true as const, mensaje };
  }

  private revisarTurno(yoId: string): Fallo | null {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    if (this.ultimoAutor() === yoId) return fallo("no_es_tu_turno");
    return null;
  }

  /** Metadatos de un adjunto subido. Sin clave: la URL firmada ya autorizó el pedido. */
  async adjunto(clave: unknown, adjuntoId: string, conFirma = false) {
    if (!conFirma) {
      const yo = await this.yo(clave);
      if ("ok" in yo) return yo;
    }
    const s = this.sala();
    if (!s) return fallo("no_existe");
    const a = this.adjuntosDe("id = ? AND subido = 1", adjuntoId)[0];
    return a ? { ok: true as const, salaId: s.id, ...a } : fallo("adjunto_invalido");
  }

  async finalizar(clave: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (!yo.creador) return fallo("solo_creador");
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return { ok: true as const, borrarEn: s.borrar_en as number };
    return { ok: true as const, borrarEn: this.finalizarAhora() };
  }

  private finalizarAhora() {
    const borrarEn = Date.now() + this.retencionMs;
    this.sql.exec("UPDATE sala SET estado = 'finalizada', borrar_en = ?", borrarEn);
    void this.ctx.storage.setAlarm(borrarEn);
    this.emitir({ tipo: "estado", estado: "finalizada", borrarEn });
    this.avisar();
    return borrarEn;
  }

  // ---- Tiempo real ----

  async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    const clave = /(?:^|;\s*)yo=([^;]+)/.exec(request.headers.get("Cookie") ?? "")?.[1];
    const yo = await this.yo(clave);
    if ("ok" in yo) return Response.json(yo, { status: yo.error === "no_existe" ? 404 : 401 });
    const { 0: cliente, 1: servidor } = new WebSocketPair();
    this.ctx.acceptWebSocket(servidor);
    return new Response(null, { status: 101, webSocket: cliente });
  }

  async webSocketMessage() {}

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close();
    } catch {}
  }

  // ---- Vencimiento y limpieza ----

  async alarm() {
    try {
      if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='sala'").toArray().length === 0) return;
      const s = this.sql.exec<FilaSala>("SELECT * FROM sala").one();
      const ahora = Date.now();
      if (s.estado === "abierta") {
        const vence = s.ultima_actividad + this.inactividadMs;
        if (ahora >= vence) this.finalizarAhora();
        else await this.ctx.storage.setAlarm(vence);
        return;
      }
      if (ahora < (s.borrar_en as number)) {
        await this.ctx.storage.setAlarm(s.borrar_en as number);
        return;
      }
      if (!(await this.vaciarR2(s.id))) {
        await this.ctx.storage.setAlarm(Date.now());
        return;
      }
      this.emitir({ tipo: "borrada" });
      for (const ws of this.ctx.getWebSockets()) ws.close(4404, "no_existe");
      await this.ctx.storage.deleteAll();
      this.avisar();
    } catch (e) {
      console.error("alarma", e);
      await this.ctx.storage.setAlarm(Date.now() + REINTENTO_MS);
    }
  }

  /** Borra el prefijo de la sala en R2 en tandas. Devuelve true si quedó vacío. */
  private async vaciarR2(salaId: string) {
    for (let i = 0; i < TANDAS_POR_ALARMA; i++) {
      const lista = await this.env.ARCHIVOS.list({ prefix: `salas/${salaId}/`, limit: 1000 });
      if (lista.objects.length) await this.env.ARCHIVOS.delete(lista.objects.map((o) => o.key));
      if (!lista.truncated) return true;
    }
    return false;
  }
}
