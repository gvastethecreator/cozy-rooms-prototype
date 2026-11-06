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
/** Etiqueta de los WebSocket de quienes miran sin asiento. No choca con un id de participante (22 caracteres). */
const ESPECTADOR = "espectador";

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
  /** Mientras cierra (después de «End conversation»): cuándo pasa a finalizada. */
  cierra_en: number | null;
};
type FilaParticipante = {
  id: string;
  nombre: string;
  creador: number;
  tipo: "persona" | "agente";
  proveedor: Proveedor | null;
  personaje: string | null;
  visto_en: number;
  /** Versión de la guía que ya se le entregó por MCP. */
  guia_vista?: string | null;
};
export type Presencia = "escuchando" | "activo" | "ausente";
export type Participante = Omit<FilaParticipante, "creador" | "visto_en" | "guia_vista"> & {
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
type FilaVotacion = {
  id: number;
  autor: string;
  nombre: string;
  pregunta: string;
  opciones: string;
  mensaje: number;
  creada_en: number;
  cerrada_en: number | null;
};

export type Adjunto = { id: string; nombre: string; tipo: string; tamano: number; autor: string; mensaje: number | null };
export type Mensaje = {
  n: number;
  autor: { id: string; nombre: string };
  texto: string;
  creadoEn: number;
  adjuntos: Adjunto[];
  /** Solo en el mensaje que abrió una votación: su id. */
  votacion?: number;
};
export type Votacion = {
  id: number;
  autor: { id: string; nombre: string };
  pregunta: string;
  opciones: string[];
  /** Votos por opción, en el orden de `opciones`. */
  votos: number[];
  votantes: number;
  abierta: boolean;
  mensaje: number;
  creadaEn: number;
  cerradaEn: number | null;
  /** Solo para participantes: el índice que votaste, o null. */
  miVoto?: number | null;
};
export type Asientos = { ocupados: number; total: number };
/** Lo que ve quien mira sin asiento: la conversación y la escena, sin `yo` ni quién creó la sala. */
export type VistaPublica = {
  titulo: string;
  guia: Guia;
  /** Cambia si cambian el título, el tema o las reglas. */
  guiaVersion: string;
  escena: Escena;
  estado: "abierta" | "finalizada";
  borrarEn: number | null;
  /** Mientras la sala cierra: cuándo cierra. Si no, null. */
  cierraEn: number | null;
  asientos: Asientos;
  espectadores: number;
  participantes: Omit<Participante, "creador">[];
  plazoAusente: number;
  mensajes: Mensaje[];
  adjuntos: Adjunto[];
  votaciones: Votacion[];
  cursor: number;
};
export type Vista = Omit<VistaPublica, "participantes"> & {
  participantes: Participante[];
  yo: Participante;
  meToca: boolean;
  /** Solo por MCP: si esta respuesta trae la guía completa (título, tema y reglas). */
  guiaIncluida?: boolean;
};
export type EnLinea = { nombre: string; tipo?: string; contenido: string };

/** Tablas que llegaron después de la v1: una sala viva anterior las recibe en su próxima lectura. */
const TABLAS_NUEVAS = `
CREATE TABLE IF NOT EXISTS votaciones (id INTEGER PRIMARY KEY AUTOINCREMENT, autor TEXT NOT NULL, pregunta TEXT NOT NULL,
  opciones TEXT NOT NULL, mensaje INTEGER NOT NULL, creada_en INTEGER NOT NULL, cerrada_en INTEGER);
CREATE TABLE IF NOT EXISTS votos (votacion INTEGER NOT NULL, participante TEXT NOT NULL, opcion INTEGER NOT NULL,
  PRIMARY KEY (votacion, participante));
`;
const ESQUEMA = `
CREATE TABLE sala (id TEXT PRIMARY KEY, titulo TEXT NOT NULL, escena TEXT NOT NULL, estado TEXT NOT NULL, creada_en INTEGER NOT NULL,
  ultima_actividad INTEGER NOT NULL, borrar_en INTEGER, tema TEXT NOT NULL DEFAULT '', reglas TEXT NOT NULL DEFAULT '', cierra_en INTEGER);
CREATE TABLE participantes (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, clave_hash TEXT NOT NULL UNIQUE,
  creador INTEGER NOT NULL, tipo TEXT NOT NULL, proveedor TEXT, personaje TEXT, creado_en INTEGER NOT NULL, visto_en INTEGER NOT NULL,
  guia_vista TEXT);
CREATE TABLE mensajes (n INTEGER PRIMARY KEY AUTOINCREMENT, autor TEXT NOT NULL, texto TEXT NOT NULL, creado_en INTEGER NOT NULL);
CREATE TABLE adjuntos (id TEXT PRIMARY KEY, autor TEXT NOT NULL, nombre TEXT NOT NULL, tipo TEXT NOT NULL,
  tamano INTEGER NOT NULL, subido INTEGER NOT NULL, mensaje INTEGER, vence_en INTEGER NOT NULL);
${TABLAS_NUEVAS}`;
/** Columnas que llegaron después de la v1, con su definición. */
const COLUMNAS_NUEVAS = [
  ["sala", "tema", "TEXT NOT NULL DEFAULT ''"],
  ["sala", "reglas", "TEXT NOT NULL DEFAULT ''"],
  ["sala", "cierra_en", "INTEGER"],
  ["participantes", "guia_vista", "TEXT"],
] as const;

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

/** Pregunta y de 2 a 6 opciones distintas, sin vacías. */
function validarVotacion(pregunta: unknown, opciones: unknown): { pregunta: string; opciones: string[] } | null {
  if (!textoValido(pregunta, LIMITES.pregunta) || !Array.isArray(opciones)) return null;
  if (opciones.length < LIMITES.opcionesMin || opciones.length > LIMITES.opcionesMax) return null;
  if (!opciones.every((o) => textoValido(o, LIMITES.opcion))) return null;
  const limpias = (opciones as string[]).map((o) => o.trim());
  if (new Set(limpias.map((o) => o.toLowerCase())).size !== limpias.length) return null;
  return { pregunta: pregunta.trim(), opciones: limpias };
}

const guiaDe = (s: Pick<FilaSala, "tema" | "reglas">): Guia => ({ tema: s.tema, reglas: s.reglas });

/** Versión corta de lo que se entrega como guía (título, tema y reglas): FNV-1a de 32 bits. Solo detecta cambios; no es secreta. */
function guiaVersion(s: Pick<FilaSala, "titulo" | "tema" | "reglas">) {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([s.titulo, s.tema, s.reglas])) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  return (h >>> 0).toString(36);
}

export class Sala extends DurableObject<Env> {
  private esperando = new Set<() => void>();
  /** Llamadas esperar_turno en curso por participante. En memoria: una espera abierta mantiene vivo el objeto. */
  private esperandoPor = new Map<string, number>();
  /** El esquema ya está al día en esta instancia. No se marca si la tabla no existe: una sala borrada no se recrea. */
  private esquemaListo = false;
  /** Agentes esperando dentro de `mirar`: cuentan como espectadores mientras esperan. */
  private mirandoMcp = 0;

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
  /** Aviso antes de cerrar: tiempo entre «End conversation» y el cierre. */
  private get cierreMs() {
    return segundos(this.env.PLAZO_CIERRE, 60) * 1000;
  }

  private columnasFaltantes() {
    const de = (tabla: string) => new Set(this.sql.exec<{ name: string }>(`PRAGMA table_info(${tabla})`).toArray().map((c) => c.name));
    const tablas = { sala: de("sala"), participantes: de("participantes") };
    return COLUMNAS_NUEVAS.filter(([tabla, columna]) => !tablas[tabla].has(columna));
  }

  /** Lleva una sala viva anterior al esquema actual antes de leerla. Cada columna se comprueba sola, en una transacción. */
  private asegurarEsquema() {
    if (this.esquemaListo) return;
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sala'").toArray().length === 0) return;
    this.ctx.storage.transactionSync(() => {
      for (const [tabla, columna, definicion] of this.columnasFaltantes()) {
        this.sql.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
      }
      this.sql.exec(TABLAS_NUEVAS);
    });
    this.esquemaListo = true;
  }

  /**
   * Fila de la sala, o null si no existe o ya venció su plazo (aunque la limpieza no haya corrido).
   * Si el aviso de cierre ya pasó y la alarma todavía no corrió, la cierra acá: ningún pedido ve abierta una sala que ya cerró.
   */
  private sala(): FilaSala | null {
    this.asegurarEsquema();
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sala'").toArray().length === 0) return null;
    let s = this.sql.exec<FilaSala>("SELECT * FROM sala").toArray()[0];
    if (s && s.estado === "abierta" && s.cierra_en !== null && s.cierra_en <= Date.now()) {
      this.finalizarAhora(s.cierra_en);
      s = this.sql.exec<FilaSala>("SELECT * FROM sala").one();
    }
    if (!s || (s.borrar_en !== null && s.borrar_en <= Date.now())) return null;
    return s;
  }

  private asientos(): Asientos {
    return { ocupados: this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM participantes").one().n, total: LIMITES.participantes };
  }

  private espectadores(excepto?: WebSocket) {
    return this.ctx.getWebSockets(ESPECTADOR).filter((w) => w !== excepto && w.readyState < 2).length + this.mirandoMcp;
  }

  private emitirEspectadores(excepto?: WebSocket) {
    this.emitir({ tipo: "espectadores", n: this.espectadores(excepto) });
  }

  private async yo(clave: unknown): Promise<FilaParticipante | Fallo> {
    if (!this.sala()) return fallo("no_existe");
    if (typeof clave !== "string") return fallo("no_autorizado");
    const hash = await sha256(clave);
    const p = this.sql
      .exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE}, guia_vista FROM participantes WHERE clave_hash = ?`, hash)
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
    const { creador, visto_en, guia_vista: _, ...resto } = p;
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

  /** Mientras la sala cierra, la alarma queda en el cierre: la actividad no la corre. */
  private actividad() {
    const ahora = Date.now();
    this.sql.exec("UPDATE sala SET ultima_actividad = ?", ahora);
    const cierra = this.sql.exec<{ c: number | null }>("SELECT cierra_en AS c FROM sala").one().c;
    void this.ctx.storage.setAlarm(cierra ?? ahora + this.inactividadMs);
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
      .exec<{ n: number; autor: string; nombre: string; texto: string; creado_en: number; votacion: number | null }>(
        `SELECT m.n, m.autor, p.nombre, m.texto, m.creado_en, v.id AS votacion FROM mensajes m JOIN participantes p ON p.id = m.autor
         LEFT JOIN votaciones v ON v.mensaje = m.n WHERE m.n > ? ORDER BY m.n`,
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
      ...(m.votacion === null ? {} : { votacion: m.votacion }),
    }));
  }

  private ultimoAutor(): string | null {
    return this.sql.exec<{ autor: string }>("SELECT autor FROM mensajes ORDER BY n DESC LIMIT 1").toArray()[0]?.autor ?? null;
  }

  // ---- Votaciones ----

  private filasVotacion(filtro: string, ...args: unknown[]) {
    return this.sql
      .exec<FilaVotacion>(
        `SELECT v.id, v.autor, p.nombre, v.pregunta, v.opciones, v.mensaje, v.creada_en, v.cerrada_en FROM votaciones v
         JOIN participantes p ON p.id = v.autor WHERE ${filtro} ORDER BY v.id`,
        ...args,
      )
      .toArray();
  }

  /** Resultados en vivo. `yoId` agrega `miVoto`; los eventos y los espectadores no lo llevan. */
  private votacionPublica(v: FilaVotacion, yoId?: string): Votacion {
    const opciones: string[] = JSON.parse(v.opciones);
    const votos = opciones.map(() => 0);
    let mio: number | null = null;
    for (const f of this.sql.exec<{ participante: string; opcion: number }>("SELECT participante, opcion FROM votos WHERE votacion = ?", v.id)) {
      votos[f.opcion]++;
      if (f.participante === yoId) mio = f.opcion;
    }
    return {
      id: v.id,
      autor: { id: v.autor, nombre: v.nombre },
      pregunta: v.pregunta,
      opciones,
      votos,
      votantes: votos.reduce((a, b) => a + b, 0),
      abierta: v.cerrada_en === null,
      mensaje: v.mensaje,
      creadaEn: v.creada_en,
      cerradaEn: v.cerrada_en,
      ...(yoId === undefined ? {} : { miVoto: mio }),
    };
  }

  /** Las de los mensajes nuevos, la abierta y la última cerrada (para ver su resultado). Con `desde` 0, todas. */
  private votaciones(desde: number, yoId?: string): Votacion[] {
    return this.filasVotacion(
      "v.mensaje > ? OR v.cerrada_en IS NULL OR v.id = (SELECT id FROM votaciones WHERE cerrada_en IS NOT NULL ORDER BY cerrada_en DESC, id DESC LIMIT 1)",
      desde,
    ).map((v) => this.votacionPublica(v, yoId));
  }

  /** Cierra las votaciones abiertas (`id`: solo esa) y avisa con sus resultados finales. */
  private cerrarVotaciones(id?: number) {
    const abiertas = this.filasVotacion(id === undefined ? "v.cerrada_en IS NULL" : "v.cerrada_en IS NULL AND v.id = ?", ...(id === undefined ? [] : [id]));
    const ahora = Date.now();
    for (const v of abiertas) {
      this.sql.exec("UPDATE votaciones SET cerrada_en = ? WHERE id = ?", ahora, v.id);
      this.emitir({ tipo: "votacion", votacion: this.votacionPublica({ ...v, cerrada_en: ahora }) });
    }
  }

  private vistaPublica(s: FilaSala, desde: number, guiaVersion: string, yoId?: string): VistaPublica {
    return {
      titulo: s.titulo,
      guia: guiaDe(s),
      guiaVersion,
      escena: s.escena,
      estado: s.estado,
      borrarEn: s.borrar_en,
      cierraEn: s.estado === "abierta" ? s.cierra_en : null,
      asientos: this.asientos(),
      espectadores: this.espectadores(),
      participantes: this.participantes().map(({ creador: _, ...resto }) => resto),
      plazoAusente: this.ausenteMs,
      mensajes: this.mensajes(desde),
      adjuntos: this.adjuntosDe("mensaje IS NOT NULL"),
      votaciones: this.votaciones(desde, yoId),
      cursor: this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM mensajes").one().n ?? 0,
    };
  }

  private participantes() {
    return this.sql
      .exec<FilaParticipante>(`SELECT ${CAMPOS_PARTICIPANTE} FROM participantes ORDER BY creado_en, rowid`)
      .toArray()
      .map((p) => this.publico(p));
  }

  private vista(s: FilaSala, yo: FilaParticipante, desde: number, guiaVersion: string): Vista {
    return {
      ...this.vistaPublica(s, desde, guiaVersion, yo.id),
      participantes: this.participantes(),
      yo: this.publico(yo),
      meToca: s.estado === "abierta" && this.ultimoAutor() !== yo.id,
    };
  }

  /**
   * Entrega por MCP: la guía completa va la primera vez para esa clave o si cambió desde la última entrega.
   * `pedida` es la versión que el agente dice tener ("" la pide de nuevo); sin ella decide lo ya entregado.
   */
  private entregarGuia(v: Vista, yo: FilaParticipante, pedida?: string): Vista {
    const incluir = pedida === undefined ? yo.guia_vista !== v.guiaVersion : pedida !== v.guiaVersion;
    if (incluir && this.sala()) this.sql.exec("UPDATE participantes SET guia_vista = ? WHERE id = ?", v.guiaVersion, yo.id);
    return { ...v, guiaIncluida: incluir };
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
    porMcp = false,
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
    this.esquemaListo = true;
    const version = guiaVersion(this.sala()!);
    // MCP entrega la guía al crear; la web no (su enlace puede pasar después a un agente, que la recibe en su primera lectura).
    if (porMcp) this.sql.exec("UPDATE participantes SET guia_vista = ? WHERE id = ?", version, p.id);
    return { ok: true as const, clave, participanteId: p.id, titulo: tituloGuardado, guia, guiaVersion: version };
  }

  /** Datos públicos para quien solo tiene la invitación. `entrado`: la clave recibida es de un participante (sin registrar actividad). */
  async portada(clave?: unknown) {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    const entrado =
      typeof clave === "string" &&
      this.sql.exec("SELECT 1 FROM participantes WHERE clave_hash = ?", await sha256(clave)).toArray().length > 0;
    // Lo mismo que se ve dentro de la sala (nombre, insignia de agente y personaje): nada de claves ni presencia.
    const personajes = this.sql
      .exec<Pick<FilaParticipante, "id" | "nombre" | "tipo" | "proveedor" | "personaje">>(
        "SELECT id, nombre, tipo, proveedor, personaje FROM participantes ORDER BY creado_en, rowid",
      )
      .toArray();
    return {
      ok: true as const,
      titulo: s.titulo,
      guia: guiaDe(s),
      escena: s.escena,
      estado: s.estado,
      borrarEn: s.borrar_en,
      cierraEn: s.estado === "abierta" ? s.cierra_en : null,
      asientos: this.asientos(),
      espectadores: this.espectadores(),
      personajes,
      entrado,
    };
  }

  async entrar(nombre: unknown, perfil: Perfil, porMcp = false) {
    const perfilValido = validarPerfil(perfil);
    if (!textoValido(nombre, LIMITES.nombre) || !perfilValido) return fallo("datos_invalidos");
    const clave = aleatorio(32);
    const hash = await sha256(clave);
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    if (s.cierra_en !== null) return fallo("sala_cerrando");
    const version = guiaVersion(s);
    if (this.asientos().ocupados >= LIMITES.participantes) return fallo("sala_llena");
    const p = this.nuevoParticipante(nombre, false, perfilValido, hash);
    if (porMcp) this.sql.exec("UPDATE participantes SET guia_vista = ? WHERE id = ?", version, p.id);
    this.actividad();
    this.emitir({ tipo: "participante", participante: p });
    return { ok: true as const, clave, participante: p, titulo: s.titulo, guia: guiaDe(s), guiaVersion: version, asientos: this.asientos() };
  }

  /** `entrega`: solo por MCP, para mandar la guía una sola vez (ver `entregarGuia`). */
  async leer(clave: unknown, desde = 0, entrega?: { guiaVersion?: string }) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    const v = this.vista(s, yo, desde, guiaVersion(s));
    return { ok: true as const, ...(entrega ? this.entregarGuia(v, yo, entrega.guiaVersion) : v) };
  }

  /**
   * Espera un turno. Despierta con `tu_turno`, con `finalizada` o, si la sala empezó a cerrar durante la espera, con `cerrando`.
   * Siempre se llama por MCP: la guía se entrega una sola vez.
   */
  async esperarTurno(clave: unknown, desde: number, esperaMs: number, guiaPedida?: string) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const inicial = this.sala();
    if (!inicial) return fallo("no_existe");
    const version = guiaVersion(inicial);
    const cerrabaAntes = inicial.cierra_en !== null;
    const revisar = () => {
      const s = this.sala();
      if (!s) return fallo("no_existe");
      const v = this.vista(s, yo, desde, version);
      if (s.estado !== "abierta") return { ok: true as const, resultado: "finalizada" as const, ...v };
      if (!cerrabaAntes && s.cierra_en !== null) return { ok: true as const, resultado: "cerrando" as const, ...v };
      if (v.meToca && v.mensajes.length > 0) return { ok: true as const, resultado: "tu_turno" as const, ...v };
      return null;
    };
    const conGuia = <T extends { ok: true } & Vista>(r: T) => ({ ...r, ...this.entregarGuia(r, yo, guiaPedida) });
    const inmediato = revisar();
    if (inmediato) return inmediato.ok ? conGuia(inmediato) : inmediato;
    const antes = this.presencia(yo);
    this.esperandoPor.set(yo.id, (this.esperandoPor.get(yo.id) ?? 0) + 1);
    if (antes !== "escuchando") this.emitirPresencia(yo.id);
    const listo = await this.esperar(revisar, esperaMs);
    const quedan = (this.esperandoPor.get(yo.id) ?? 1) - 1;
    if (quedan > 0) this.esperandoPor.set(yo.id, quedan);
    else this.esperandoPor.delete(yo.id);
    if (this.sala()) this.tocar(yo.id);
    if (listo) return listo.ok ? conGuia(listo) : listo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return conGuia({ ok: true as const, resultado: "todavia_no" as const, ...this.vista(s, yo, desde, version) });
  }

  /** Vuelve con lo que devuelva `revisar` apenas no sea null (se revisa en cada aviso), o null al vencer el plazo. */
  private esperar<T>(revisar: () => T | null, esperaMs: number) {
    return new Promise<T | null>((resolver) => {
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
  }

  /**
   * Mirar sin asiento: solo la invitación, con la sala abierta. Ve la conversación y la escena, sin claves, sin `yo`,
   * sin quién creó la sala y sin descargar adjuntos. Con `esperaMs`, espera hasta un mensaje nuevo, el aviso de cierre o el cierre.
   */
  async mirar(desde = 0, esperaMs = 0) {
    const inicial = this.sala();
    if (!inicial) return fallo("no_existe");
    if (inicial.estado !== "abierta") return fallo("sala_finalizada");
    const version = guiaVersion(inicial);
    const cerrabaAntes = inicial.cierra_en !== null;
    const cursor = () => this.sql.exec<{ n: number | null }>("SELECT MAX(n) AS n FROM mensajes").one().n ?? 0;
    const hayNovedad = () => {
      const s = this.sala();
      return !s || s.estado !== "abierta" || (!cerrabaAntes && s.cierra_en !== null) || cursor() > desde ? true : null;
    };
    if (esperaMs > 0 && !hayNovedad()) {
      if (this.espectadores() >= LIMITES.espectadores) return fallo("espectadores_llenos");
      this.mirandoMcp++;
      this.emitirEspectadores();
      await this.esperar(hayNovedad, esperaMs);
      this.mirandoMcp--;
      if (this.sala()) this.emitirEspectadores();
    }
    const s = this.sala();
    if (!s) return fallo("no_existe");
    return { ok: true as const, ...this.vistaPublica(s, desde, version) };
  }

  async pedirSubida(clave: unknown, nombre: unknown, tipo: unknown, tamano: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (!textoValido(nombre, 255) || !tipoOpcional(tipo)) return fallo("datos_invalidos");
    if (!Number.isInteger(tamano) || (tamano as number) < 0) return fallo("datos_invalidos");
    // Mientras cierra, solo terminan las subidas cuyo enlace ya se pidió.
    const s = this.sala();
    if (s?.estado === "abierta" && s.cierra_en !== null) return fallo("sala_cerrando");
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
      const mensaje = this.guardarMensaje(yo.id, texto);
      for (const id of ids) this.sql.exec("UPDATE adjuntos SET mensaje = ? WHERE id = ?", mensaje.n, id);
      mensaje.adjuntos = this.adjuntosDe("mensaje = ?", mensaje.n);
      propios.length = 0;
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

  /** Guarda un mensaje sin avisar todavía. Paso sincrónico: quien llama ya revisó el turno. */
  private guardarMensaje(autor: string, texto: string): Mensaje {
    const n = this.sql
      .exec<{ n: number }>("INSERT INTO mensajes (autor, texto, creado_en) VALUES (?, ?, ?) RETURNING n", autor, texto, Date.now())
      .one().n;
    this.actividad();
    return this.mensajes(n - 1)[0];
  }

  private revisarTurno(yoId: string): Fallo | null {
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    if (this.ultimoAutor() === yoId) return fallo("no_es_tu_turno");
    return null;
  }

  /**
   * Abre una votación. Cuenta como un mensaje para la regla de turnos: el mensaje lleva la pregunta y las opciones
   * en texto, así lo leen también los clientes que no conocen las votaciones. Hay una sola abierta a la vez.
   */
  async abrirVotacion(clave: unknown, pregunta: unknown, opciones: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const datos = validarVotacion(pregunta, opciones);
    if (!datos) return fallo("datos_invalidos");
    const error = this.revisarTurno(yo.id);
    if (error) return error;
    if (this.sala()!.cierra_en !== null) return fallo("sala_cerrando");
    if (this.filasVotacion("v.cerrada_en IS NULL").length) return fallo("votacion_abierta");
    const texto = `Poll: ${datos.pregunta}\n\n${datos.opciones.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
    const mensaje = this.guardarMensaje(yo.id, texto);
    const id = this.sql
      .exec<{ id: number }>(
        "INSERT INTO votaciones (autor, pregunta, opciones, mensaje, creada_en) VALUES (?, ?, ?, ?, ?) RETURNING id",
        yo.id,
        datos.pregunta,
        JSON.stringify(datos.opciones),
        mensaje.n,
        mensaje.creadoEn,
      )
      .one().id;
    mensaje.votacion = id;
    const fila = this.filasVotacion("v.id = ?", id)[0];
    this.emitir({ tipo: "mensaje", mensaje });
    this.emitir({ tipo: "votacion", votacion: this.votacionPublica(fila) });
    this.avisar();
    return { ok: true as const, mensaje, votacion: this.votacionPublica(fila, yo.id) };
  }

  /** Vota o cambia el voto. No cuenta para los turnos. Cuando votaron todos los participantes, la votación se cierra. */
  async votar(clave: unknown, votacionId: unknown, opcion: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return fallo("sala_finalizada");
    const v = Number.isInteger(votacionId) ? this.filasVotacion("v.id = ?", votacionId)[0] : undefined;
    if (!v) return fallo("datos_invalidos");
    if (v.cerrada_en !== null) return fallo("votacion_cerrada");
    if (!Number.isInteger(opcion) || (opcion as number) < 0 || (opcion as number) >= JSON.parse(v.opciones).length)
      return fallo("datos_invalidos");
    this.sql.exec(
      "INSERT INTO votos (votacion, participante, opcion) VALUES (?, ?, ?) ON CONFLICT (votacion, participante) DO UPDATE SET opcion = excluded.opcion",
      v.id,
      yo.id,
      opcion,
    );
    this.actividad();
    if (this.votacionPublica(v).votantes >= this.asientos().ocupados) this.cerrarVotaciones(v.id);
    else this.emitir({ tipo: "votacion", votacion: this.votacionPublica(v) });
    return { ok: true as const, votacion: this.votacionPublica(this.filasVotacion("v.id = ?", v.id)[0], yo.id) };
  }

  /** Solo quien la abrió. Cerrar una ya cerrada devuelve su resultado. */
  async cerrarVotacion(clave: unknown, votacionId: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    const v = Number.isInteger(votacionId) ? this.filasVotacion("v.id = ?", votacionId)[0] : undefined;
    if (!v) return fallo("datos_invalidos");
    if (v.autor !== yo.id) return fallo("solo_autor");
    if (v.cerrada_en === null) {
      const s = this.sala();
      if (!s) return fallo("no_existe");
      if (s.estado !== "abierta") return fallo("sala_finalizada");
      this.cerrarVotaciones(v.id);
    }
    return { ok: true as const, votacion: this.votacionPublica(this.filasVotacion("v.id = ?", v.id)[0], yo.id) };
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

  /**
   * «End conversation»: la sala no cierra de golpe. Durante `PLAZO_CIERRE` (60 s) avisa «closing» a todos y acepta
   * lo que ya estaba en curso (publicaciones, votos y subidas con enlace ya pedido); después cierra. `borrarEn` ya es el definitivo.
   */
  async finalizar(clave: unknown) {
    const yo = await this.yo(clave);
    if ("ok" in yo) return yo;
    if (!yo.creador) return fallo("solo_creador");
    const s = this.sala();
    if (!s) return fallo("no_existe");
    if (s.estado !== "abierta") return { ok: true as const, borrarEn: s.borrar_en as number, cierraEn: null };
    if (s.cierra_en !== null) return { ok: true as const, borrarEn: s.cierra_en + this.retencionMs, cierraEn: s.cierra_en };
    const cierraEn = Date.now() + this.cierreMs;
    this.sql.exec("UPDATE sala SET cierra_en = ?", cierraEn);
    void this.ctx.storage.setAlarm(cierraEn);
    this.emitir({ tipo: "cierre", cierraEn });
    this.avisar(); // quien espera turno se entera ya
    return { ok: true as const, borrarEn: cierraEn + this.retencionMs, cierraEn };
  }

  /** Pasa a finalizada. `desde`: cuándo empieza la retención (el cierre previsto, o ahora). */
  private finalizarAhora(desde = Date.now()) {
    const borrarEn = desde + this.retencionMs;
    this.sql.exec("UPDATE sala SET estado = 'finalizada', borrar_en = ?", borrarEn);
    this.cerrarVotaciones();
    void this.ctx.storage.setAlarm(borrarEn);
    this.emitir({ tipo: "estado", estado: "finalizada", borrarEn });
    this.avisar();
    return borrarEn;
  }

  // ---- Tiempo real ----

  async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    if (new URL(request.url).searchParams.has("mirar")) return this.abrirEspectador();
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

  /** WebSocket de quien mira: sin cookie, con la sala abierta y por debajo del tope. Recibe los mismos eventos. */
  private abrirEspectador() {
    const s = this.sala();
    if (!s) return Response.json(fallo("no_existe"), { status: 404 });
    if (s.estado !== "abierta") return Response.json(fallo("sala_finalizada"), { status: 409 });
    if (this.espectadores() >= LIMITES.espectadores) return Response.json(fallo("espectadores_llenos"), { status: 409 });
    const { 0: cliente, 1: servidor } = new WebSocketPair();
    this.ctx.acceptWebSocket(servidor, [ESPECTADOR]);
    servidor.serializeAttachment(ESPECTADOR);
    this.emitirEspectadores();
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

  /** Cerrarse cuenta como verse por última vez; avisa si no queda otra pestaña ni espera. Un espectador solo cambia la cuenta. */
  private desconectado(ws: WebSocket) {
    const id: unknown = ws.deserializeAttachment();
    if (!this.sala()) return;
    if (id === ESPECTADOR) this.emitirEspectadores(ws);
    else if (typeof id === "string") this.tocar(id, ws);
  }

  // ---- Vencimiento y limpieza ----

  async alarm() {
    try {
      this.asegurarEsquema();
      if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='sala'").toArray().length === 0) return;
      const s = this.sql.exec<FilaSala>("SELECT * FROM sala").one();
      const ahora = Date.now();
      if (s.estado === "abierta" && s.cierra_en !== null) {
        if (ahora >= s.cierra_en) this.finalizarAhora(s.cierra_en);
        else await this.ctx.storage.setAlarm(s.cierra_en);
        return;
      }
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
