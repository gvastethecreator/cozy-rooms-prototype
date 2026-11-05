import { DurableObject } from "cloudflare:workers";
import {
  aleatorio,
  ESCENAS,
  fallo,
  LIMITES,
  PERSONAJE,
  PROVEEDORES,
  segundos,
  sha256,
  tipoValido,
  type Escena,
  type Fallo,
  type Guia,
  type Perfil,
  type Proveedor,
} from "./comun";

const RESERVA_MS = 15 * 60 * 1000;
const REINTENTO_MS = 10 * 60 * 1000;
const TANDAS_POR_ALARMA = 5;

type FilaSala = {
  id: string;
  titulo: string;
  escena: Escena;
  estado: "abierta" | "finalizada";
  creada_en: number;
  ultima_actividad: number;
  borrar_en: number | null;
  tema: string;
  reglas: string;
};
type FilaParticipante = {
  id: string;
  nombre: string;
  creador: number;
  tipo: "persona" | "agente";
  proveedor: Proveedor | null;
  personaje: string | null;
  visto_en: number;
};
export type Presencia = "escuchando" | "activo" | "ausente";
export type Participante = Omit<FilaParticipante, "creador" | "visto_en"> & {
  creador: boolean;
  presencia: Presencia;
  vistoEn: number;
};
const CAMPOS_PARTICIPANTE = "id, nombre, creador, tipo, proveedor, personaje, visto_en";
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
  guia: Guia;
  escena: Escena;
  estado: "abierta" | "finalizada";
  borrarEn: number | null;
  participantes: Participante[];
  plazoAusente: number;
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  cursor: number;
  yo: Participante;
  meToca: boolean;
};
export type EnLinea = { nombre: string; tipo?: string; contenido: string };

const ESQUEMA = `
CREATE TABLE sala (id TEXT PRIMARY KEY, titulo TEXT NOT NULL, escena TEXT NOT NULL, estado TEXT NOT NULL, creada_en INTEGER NOT NULL,
  ultima_actividad INTEGER NOT NULL, borrar_en INTEGER, tema TEXT NOT NULL DEFAULT '', reglas TEXT NOT NULL DEFAULT '');
CREATE TABLE participantes (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, clave_hash TEXT NOT NULL UNIQUE,
  creador INTEGER NOT NULL, tipo TEXT NOT NULL, proveedor TEXT, personaje TEXT, creado_en INTEGER NOT NULL, visto_en INTEGER NOT NULL);
CREATE TABLE mensajes (n INTEGER PRIMARY KEY AUTOINCREMENT, autor TEXT NOT NULL, texto TEXT NOT NULL, creado_en INTEGER NOT NULL);
CREATE TABLE adjuntos (id TEXT PRIMARY KEY, autor TEXT NOT NULL, nombre TEXT NOT NULL, tipo TEXT NOT NULL,
  tamano INTEGER NOT NULL, subido INTEGER NOT NULL, mensaje INTEGER, vence_en INTEGER NOT NULL);
`;

const bytes = (s: string) => new TextEncoder().encode(s).length;
const textoValido = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
/** Tipo MIME opcional: ausente o vacío vale el tipo por defecto. */
const tipoOpcional = (t: unknown) => t === undefined || t === "" || tipoValido(t);

/** Valida tipo, proveedor y personaje. El proveedor solo vale para agentes (por defecto «otro»); el personaje vacío lo elige el cliente. */
function validarPerfil(p: Perfil): Pick<FilaParticipante, "tipo" | "proveedor" | "personaje"> | null {
  if (p.tipo !== "persona" && p.tipo !== "agente") return null;
  const proveedor = p.proveedor ?? (p.tipo === "agente" ? "otro" : null);
  if (p.tipo === "persona" ? proveedor !== null : !PROVEEDORES.includes(proveedor as Proveedor)) return null;
  const personaje = p.personaje ?? "";
  if (typeof personaje !== "string" || (personaje !== "" && !PERSONAJE.test(personaje))) return null;
  return { tipo: p.tipo, proveedor: proveedor as Proveedor | null, personaje: personaje || null };
}

/** Tema y reglas opcionales. Ausentes: cadenas vacías. Cualquier otro tipo o un texto más largo es inválido. */
function validarGuia(tema: unknown, reglas: unknown): Guia | null {
  const t = tema === undefined ? "" : tema;
  const r = reglas === undefined ? "" : reglas;
  if (typeof t !== "string" || typeof r !== "string") return null;
  if (t.length > LIMITES.tema || r.length > LIMITES.reglas) return null;
  return { tema: t, reglas: r };
}

const guiaDe = (s: Pick<FilaSala, "tema" | "reglas">): Guia => ({ tema: s.tema, reglas: s.reglas });

export class Sala extends DurableObject<Env> {
  private esperando = new Set<() => void>();
  /** Llamadas esperar_turno en curso por participante. En memoria: una espera abierta mantiene vivo el objeto. */
  private esperandoPor = new Map<string, number>();
  /** La guía ya está en esta instancia. No se marca si la tabla no existe: una sala borrada no se recrea. */
  private guiaLista = false;

  private get sql() {
    return this.ctx.storage.sql;
  }
  private get inactividadMs() {
    return segundos(this.env.PLAZO_INACTIVIDAD, 30 * 24 * 3600) * 1000;
  }
  private get retencionMs() {
    return segundos(this.env.PLAZO_RETENCION, 48 * 3600) * 1000;
  }

  private get ausenteMs() {
    return segundos(this.env.PLAZO_AUSENTE, 600) * 1000;
  }

  private columnasGuiaFaltantes(): ("tema" | "reglas")[] {
    const nombres = new Set(this.sql.exec<{ name: string }>("PRAGMA table_info(sala)").toArray().map((c) => c.name));
    return (["tema", "reglas"] as const).filter((c) => !nombres.has(c));
  }

  /** Añade tema y reglas a una sala viva anterior a la guía, antes de leerla. Cada columna se comprueba sola, en una transacción. */
  private asegurarGuia() {
    if (this.guiaLista) return;
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sala'").toArray().length === 0) return;
    if (this.columnasGuiaFaltantes().length) {
      this.ctx.storage.transactionSync(() => {
        for (const columna of this.columnasGuiaFaltantes()) {
          this.sql.exec(`ALTER TABLE sala ADD COLUMN ${columna} TEXT NOT NULL DEFAULT ''`);
        }
      });
    }
    this.guiaLista = true;
  }

  /** Fila de la sala, o null si no existe o ya venció su plazo (aunque la limpieza no haya corrido). */
  private sala(): FilaSala | null {
    this.asegurarGuia();
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sala'").toArray().length === 0) return null;
    const s = this.sql.exec<FilaSala>("SELECT * FROM sala").toArray()[0];
    if (!s || (s.borrar_en !== null && s.borrar_en <= Date.now())) return null;
    return s;
  }

  private async yo(clave: unknown): Promise<FilaParticipante | Fallo> {
    if (!this.sala()) return fallo("no_existe");
    if (typeof clave !== "string") return fallo("no_autorizado");
    const hash = await sha256(clave);
    const p = this.sql
      .exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE} FROM participantes WHERE clave_hash = ?`, hash)
      .toArray()[0];
    if (!p) return fallo("no_autorizado");
    this.tocar(p.id);
    p.visto_en = Date.now();
    return p;
  }

  /** Escuchando: pestaña abierta (WebSocket etiquetado con su id) o esperar_turno en curso. `excepto` es un socket que se está cerrando. */
  private presencia(p: Pick<FilaParticipante, "id" | "visto_en">, excepto?: WebSocket): Presencia {
    if (this.ctx.getWebSockets(p.id).some((w) => w !== excepto && w.readyState < 2) || this.esperandoPor.get(p.id))
      return "escuchando";
    return Date.now() - p.visto_en >= this.ausenteMs ? "ausente" : "activo";
  }

  private publico(p: FilaParticipante): Participante {
    const { creador, visto_en, ...resto } = p;
    return { ...resto, creador: creador === 1, presencia: this.presencia(p), vistoEn: visto_en };
  }

  private emitirPresencia(id: string) {
    const p = this.sql.exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE} FROM participantes WHERE id = ?`, id).toArray()[0];
    if (p) this.emitir({ tipo: "presencia", id, presencia: this.presencia(p), vistoEn: p.visto_en });
  }

  /** Marca actividad. Avisa salvo que ya figurara escuchando: ahí ni el estado ni el momento visible cambian. */
  private tocar(id: string, excepto?: WebSocket) {
    const p = this.sql.exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE} FROM participantes WHERE id = ?`, id).toArray()[0];
    if (!p) return;
    const antes = this.presencia(p, excepto);
    this.sql.exec("UPDATE participantes SET visto_en = ? WHERE id = ?", Date.now(), id);
    if (antes !== "escuchando") this.emitirPresencia(id);
  }

  private nuevoParticipante(nombre: string, creador: boolean, perfil: NonNullable<ReturnType<typeof validarPerfil>>, hash: string) {
    const ahora = Date.now();
    const fila: FilaParticipante = { id: aleatorio(16), nombre: nombre.trim(), creador: creador ? 1 : 0, ...perfil, visto_en: ahora };
    this.sql.exec(
      "INSERT INTO participantes (id, nombre, clave_hash, creador, tipo, proveedor, personaje, creado_en, visto_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      fila.id,
      fila.nombre,
      hash,
      fila.creador,
      fila.tipo,
      fila.proveedor,
      fila.personaje,
      ahora,
      ahora,
    );
    return this.publico(fila);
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

  private vista(s: FilaSala, yo: FilaParticipante, desde: number): Vista {
    return {
      titulo: s.titulo,
      guia: guiaDe(s),
      escena: s.escena,
      estado: s.estado,
      borrarEn: s.borrar_en,
      participantes: this.sql
        .exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE} FROM participantes ORDER BY creado_en, rowid`)
        .toArray()
        .map((p) => this.publico(p)),
      plazoAusente: this.ausenteMs,
      mensajes: this.mensajes(desde),
      adjuntos: this.adjuntosDe("mensaje IS NOT NULL"),
      cursor: this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM mensajes").one().n ?? 0,
      yo: this.publico(yo),
      meToca: s.estado === "abierta" && this.ultimoAutor() !== yo.id,
    };
  }

  // ---- Operaciones (RPC desde el Worker) ----

  async crear(
    salaId: string,
    titulo: unknown,
    escena: unknown,
    nombre: unknown,
    perfil: Perfil,
    tema?: unknown,
    reglas?: unknown,
  ) {
    if (!textoValido(titulo, LIMITES.titulo)) return fallo("datos_invalidos");
    const guia = validarGuia(tema, reglas);
    const escenaSala = escena ?? "sala-de-estar";
    if (!guia || !ESCENAS.includes(escenaSala as Escena)) return fallo("datos_invalidos");
    const perfilCreador = validarPerfil(perfil);
    if (!perfilCreador) return fallo("datos_invalidos");
    const nombreCreador = nombre === undefined || nombre === "" ? "Creator" : nombre;
    if (!textoValido(nombreCreador, LIMITES.nombre)) return fallo("datos_invalidos");
    const clave = aleatorio(32);
    const hash = await sha256(clave);
    // Una sala borrada nunca se recrea: solo se crea en un objeto sin tablas.
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='sala'").toArray().length) return fallo("datos_invalidos");
    this.sql.exec(ESQUEMA);
    const ahora = Date.now();
    const tituloGuardado = titulo.trim();
    this.sql.exec(
      "INSERT INTO sala (id, titulo, escena, estado, creada_en, ultima_actividad, tema, reglas) VALUES (?, ?, ?, 'abierta', ?, ?, ?, ?)",
      salaId,
      tituloGuardado,
      escenaSala,
      ahora,
      ahora,
      guia.tema,
      guia.reglas,
    );
    const p = this.nuevoParticipante(nombreCreador, true, perfilCreador, hash);
    this.actividad();
    this.guiaLista = true;
    return { ok: true as const, clave, participanteId: p.id, titulo: tituloGuardado, guia };
  }

  /** Datos públicos para quien solo tiene la invitación. `entrado`: la clave recibida es de un participante (sin registrar actividad). */
  async portada(clave?: unknown) {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    const entrado =
      typeof clave === "string" &&
      this.sql.exec("SELECT 1 FROM participantes WHERE clave_hash = ?", await sha256(clave)).toArray().length > 0;
    const personajes = this.sql
      .exec<Pick<FilaParticipante, "id" | "personaje">>("SELECT id, personaje FROM participantes ORDER BY creado_en, rowid")
      .toArray();
    return {
      ok: true as const,
      titulo: s.titulo,
      guia: guiaDe(s),
      escena: s.escena,
      estado: s.estado,
      borrarEn: s.borrar_en,
      personajes,
      entrado,
    };
  }

  async entrar(nombre: unknown, perfil: Perfil) {
    const perfilValido = validarPerfil(perfil);
    if (!textoValido(nombre, LIMITES.nombre) || !perfilValido) return fallo("datos_invalidos");
    const clave = aleatorio(32);
    const hash = await sha256(clave);
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    if (this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM participantes").one().n >= LIMITES.participantes)
      return fallo("sala_llena");
    const p = this.nuevoParticipante(nombre, false, perfilValido, hash);
    this.actividad();
    this.emitir({ tipo: "participante", participante: p });
    return { ok: true as const, clave, participante: p, titulo: s.titulo, guia: guiaDe(s) };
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
    const antes = this.presencia(yo);
    this.esperandoPor.set(yo.id, (this.esperandoPor.get(yo.id) ?? 0) + 1);
    if (antes !== "escuchando") this.emitirPresencia(yo.id);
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
    const quedan = (this.esperandoPor.get(yo.id) ?? 1) - 1;
    if (quedan > 0) this.esperandoPor.set(yo.id, quedan);
    else this.esperandoPor.delete(yo.id);
    this.tocar(yo.id);
    if (listo) return listo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return { ok: true as const, resultado: "todavia_no" as const, ...this.vista(s, yo, desde) };
  }

  async pedirSubida(clave: unknown, nombre: unknown, tipo: unknown, tamano: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (!textoValido(nombre, 255) || !tipoOpcional(tipo)) return fallo("datos_invalidos");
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
    // Las reservas vencidas no aportan nada: se borran para que pedir subidas sin usarlas no haga crecer la tabla.
    this.sql.exec("DELETE FROM adjuntos WHERE subido <= 0 AND vence_en <= ?", ahora);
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

  private revisarSubida(adjuntoId: string, participanteId: string, subido: number) {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    const a = this.sql
      .exec<FilaAdjunto>("SELECT * FROM adjuntos WHERE id = ? AND autor = ?", adjuntoId, participanteId)
      .toArray()[0];
    if (!a || a.subido !== subido || a.vence_en <= Date.now()) return fallo("subida_vencida");
    return { ok: true as const };
  }

  async prepararSubida(adjuntoId: string, participanteId: string) {
    const listo = this.revisarSubida(adjuntoId, participanteId, 0);
    if (!listo.ok) return listo;
    // Sin await entre revisión y reserva: solo un PUT puede escribir la clave de R2.
    this.sql.exec("UPDATE adjuntos SET subido = -1 WHERE id = ?", adjuntoId);
    return listo;
  }

  async cancelarSubida(adjuntoId: string, participanteId: string) {
    if (!this.sala()) return;
    this.sql.exec("UPDATE adjuntos SET subido = 0 WHERE id = ? AND autor = ? AND subido = -1", adjuntoId, participanteId);
  }

  async confirmarSubida(adjuntoId: string, participanteId: string, tamano: number) {
    const listo = this.revisarSubida(adjuntoId, participanteId, -1);
    if (!listo.ok) return listo;
    this.sql.exec("UPDATE adjuntos SET subido = 1, tamano = ? WHERE id = ?", tamano, adjuntoId);
    this.tocar(participanteId);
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
      if (!textoValido(a?.nombre, 255) || typeof a.contenido !== "string" || !tipoOpcional(a.tipo)) return fallo("datos_invalidos");
      if (bytes(a.contenido) > LIMITES.enLinea) return fallo("limite_superado");
    }

    const previo = this.revisarTurno(yo.id);
    if (previo) return previo;

    // Adjuntos en línea: se guardan en R2 solo si el turno parecía válido; el paso final vuelve a revisarlo.
    // Si el mensaje no llega a guardarse, estos archivos no los conoce nadie: se descartan en `finally`.
    const ids = [...adjuntoIds];
    const propios: string[] = [];
    const salaId = this.sala()!.id; // revisarTurno acaba de comprobar que existe
    try {
      for (const a of enLinea) {
        const contenido = new TextEncoder().encode(a.contenido);
        const r = this.reservar(yo.id, a.nombre, a.tipo || "text/plain; charset=utf-8", contenido.length);
        if (!r.ok) return r;
        propios.push(r.id);
        await this.env.ARCHIVOS.put(`salas/${salaId}/${r.id}`, contenido);
        this.sql.exec("UPDATE adjuntos SET subido = 1 WHERE id = ?", r.id);
        ids.push(r.id);
      }

      // Paso final sincrónico, sin await: turno, adjuntos y guardado.
      const error = this.revisarTurno(yo.id);
      if (error) return error;
      if (new Set(ids).size !== ids.length) return fallo("adjunto_invalido");
      for (const id of ids) {
        const a = this.sql.exec<FilaAdjunto>("SELECT * FROM adjuntos WHERE id = ?", id).toArray()[0];
        if (!a || a.autor !== yo.id || a.subido !== 1 || a.mensaje !== null) return fallo("adjunto_invalido");
      }
      const n = this.sql
        .exec<{ n: number }>("INSERT INTO mensajes (autor, texto, creado_en) VALUES (?, ?, ?) RETURNING n", yo.id, texto, Date.now())
        .one().n;
      for (const id of ids) this.sql.exec("UPDATE adjuntos SET mensaje = ? WHERE id = ?", n, id);
      propios.length = 0;
      this.actividad();
      const mensaje = this.mensajes(n - 1)[0];
      this.emitir({ tipo: "mensaje", mensaje });
      this.avisar();
      return { ok: true as const, mensaje };
    } finally {
      if (propios.length) {
        if (this.sala()) for (const id of propios) this.sql.exec("DELETE FROM adjuntos WHERE id = ? AND mensaje IS NULL", id);
        await this.env.ARCHIVOS.delete(propios.map((id) => `salas/${salaId}/${id}`)).catch(() => {});
      }
    }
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
    const antes = this.presencia(yo);
    this.ctx.acceptWebSocket(servidor, [yo.id]);
    servidor.serializeAttachment(yo.id); // getTags() throws once workerd has dropped an abruptly closed socket
    if (antes !== "escuchando") this.emitirPresencia(yo.id);
    return new Response(null, { status: 101, webSocket: cliente });
  }

  async webSocketMessage() {}

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close();
    } catch {}
    this.desconectado(ws);
  }

  async webSocketError(ws: WebSocket) {
    this.desconectado(ws);
  }

  /** Cerrarse cuenta como verse por última vez; avisa si no queda otra pestaña ni espera. */
  private desconectado(ws: WebSocket) {
    const id: unknown = ws.deserializeAttachment();
    if (typeof id === "string" && this.sala()) this.tocar(id, ws);
  }

  // ---- Vencimiento y limpieza ----

  async alarm() {
    try {
      this.asegurarGuia();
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
