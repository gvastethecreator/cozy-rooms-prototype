// Cámara cinemática: un camarógrafo que elige planos como en una serie, a partir del estado de la escena (quién
// habla, quién reacciona, las parejas y grupos de las rutinas, quién camina y quién usa un objeto). Lo que no sale de
// un evento sale del reloj y de los ids, como las rutinas: dos personas que miran la misma sala ven más o menos los
// mismos planos.
//
// Lenguaje: en una charla de dos, plano y contraplano por encima del hombro sin cruzar el eje (la cámara queda siempre
// del mismo lado de la línea entre los dos); en grupos y juegos, un plano que ve todas las caras y cortes a quien
// reacciona; a quien camina, un travelling que lo acompaña desde adelante; en los planos cercanos, cámara en mano muy
// leve. Corta cuando alguien empieza a hablar, justo antes del momento fuerte de un encuentro (`momento()`), cuando
// alguien reacciona fuerte o cuando termina un movimiento.
//
// Cada plano prueba varias posiciones y se queda con la primera que sirve: le ve la cara a quien encuadra (o el
// perfil, en los planos de grupo) y tiene la vista libre. La vista se prueba con rayos contra las mallas de la sala y
// con un cilindro por personaje, solo al cortar (y cada 0,3 s en el travelling).
import * as THREE from 'three';
import type { Personaje3D } from './personajes3d';
import type { Sala } from './salas';

export type Sujeto = { id: string; modelo: Personaje3D; habla: boolean };
/**
 * Lo que la escena sabe de las rutinas: la pareja en curso, todos los del encuentro (con el tercero, si se sumó) y
 * quienes reaccionaron al último turno.
 */
export type Contexto = { par: { quienes: [Personaje3D, Personaje3D]; fase: string } | null; grupo: Personaje3D[]; reaccionan: Personaje3D[] };

/**
 * `entrada`: la sala entera al empezar, acercándose despacio. `general`: la sala entera desde arriba de una
 * esquina. `habla`: plano medio de quien habla que se acerca solo hasta primer plano. `primer`: primer plano fijo de
 * quien habla. `hombro`: quien habla (o charla) por encima del hombro del otro. `reaccion`: quien escucha o reacciona.
 * `oyentes`: dos que escucharon juntos. `dos`: una pareja (con el juego, si juegan). `grupo`: los tres de una charla.
 * `seguir`: quien anda de pie, desde adelante. `detalle`: el objeto que alguien usa (la tele, la cafetera).
 * `retrato`: plano medio de alguien sentado mientras no pasa nada.
 */
export type TipoPlano = 'entrada' | 'general' | 'habla' | 'primer' | 'hombro' | 'reaccion' | 'oyentes' | 'dos' | 'grupo' | 'seguir' | 'detalle' | 'retrato';
/** Planos de una persona: tienen que verle la cara. */
const DE_UNO: readonly TipoPlano[] = ['habla', 'primer', 'hombro', 'reaccion', 'retrato', 'seguir'];
/** Planos de alguien hablando. */
const DE_HABLA: readonly TipoPlano[] = ['habla', 'primer', 'hombro'];
/** Cámara en mano: cuánto se mueve en cada plano (los más cerrados, más). */
const EN_MANO: Partial<Record<TipoPlano, number>> = { primer: 1, hombro: 1, reaccion: 0.9, habla: 0.7, retrato: 0.6, oyentes: 0.5, dos: 0.5, grupo: 0.4 };
/** Reacciones fuertes: se corta a quien las hace. Las de fin de turno (aplaudir, reír) ya tienen su contraplano. */
const FUERTES = new Set(['festejar', 'lamentarse', 'sorpresa']);
/** Acciones de un juego: la cobertura muestra el juego y corta a cada jugador, en vez de plano y contraplano. */
const JUEGOS = new Set(['dardos', 'pinball', 'mando', 'guitarra', 'golf', 'ajedrez', 'hockey', 'bailar', 'bochas', 'pool', 'metegol', 'pingpong', 'pizarra']);
type Pedido = { tipo: TipoPlano; quienes: Personaje3D[]; otro: Personaje3D | null; clave: string; esquina?: number; objeto?: THREE.Vector2 };
type Toma = { pos: THREE.Vector3; mira: THREE.Vector3; fov: number };
/** `ignora`: personajes que pueden estar cerca de la lente. `tapan`: de esos, los que igual no pueden tapar lo que se ve. */
type Candidata = Toma & Extra & { puntos: number; ve: THREE.Vector3[]; ignora: Personaje3D[]; tapan?: Personaje3D[] };
/**
 * `acerca`: cuánto se acerca la cámara a lo que encuadra durante el plano (0 a 1); `arco`: cuánto gira alrededor
 * (rad). Los dos ya probados con `sirve`. `espalda`, `tapado` y `vacio`: cuánto hace que se ve la espalda de quien
 * encuadra, que alguien quedó pegado a la lente o que no queda ninguna cara de los del plano en el cuadro. `urgente`:
 * entró por un corte urgente.
 */
type Plano = Pedido & Toma & { desde: number; base: THREE.Vector3; caraInicio: THREE.Vector3; espalda: number; tapado: number; vacio: number; acerca: number; arco: number; urgente: boolean };
/**
 * Lo que una candidata pide además de `sirve`: `limpio`, cuánto del cuadro puede tapar otro personaje más cerca que
 * el sujeto, mire adonde mire; `mesa`, cuánto pueden ocupar los muebles más cerca que el sujeto; `dentro`, puntos
 * que tienen que caer en el cuadro; `contra`, personajes cuyas mallas no pueden tapar ningún punto de `ve`.
 */
type Extra = { limpio?: number; mesa?: number; dentro?: THREE.Vector3[]; contra?: Personaje3D[] };
/** Línea entre dos personajes (ordenados por id) y el lado en que quedó la cámara la última vez (0: ninguno aún). */
type Eje = { clave: string; a: THREE.Vector2; b: THREE.Vector2; lado: number };

/** Ningún plano dura menos que esto. */
const MINIMO = 4;
/** Quien empieza a hablar o reacciona fuerte se muestra ya (el plano anterior dura al menos esto). */
const AL_HABLAR = 1.5;
/**
 * Ningún plano dura menos que esto, aunque la toma se arruine (de espaldas, tapada, vacía): hasta acá, la mira la sigue
 * reencuadrando. Solo un plano que se quedó sin nadie corta antes.
 */
const MIN_PLANO = 1.5;
/** Un plano que entró por un corte urgente dura al menos esto, aunque llegue otro urgente: no se encadenan. */
const ENTRE_URGENTES = 2.5;
/** Un plano general dura esto: solo reubica. */
const GENERAL = 4;
/** Sin nada que mostrar, un plano general recién pasado esto desde el anterior. */
const ENTRE_GENERALES = 25;
/** Un seguimiento cede a uno general pasado este tiempo. */
const LARGO = 11;
/** Un corte que no es urgente espera, a lo sumo esto más, a que termine de caminar quien está en el plano. */
const ESPERA = 4;
/**
 * Plano cercano de los planos de cerca: esconde las partículas que pasan pegadas a la lente. Las posiciones se eligen
 * sin nada sólido a menos de `CERCA + 0,15 m` en el borde del cuadro (ver `sirve`), así que no corta muebles.
 */
const CERCA = 0.45;
/** Hasta dónde puede ir la cámara (la sala mide 10 × 10). */
const BORDE = 4.6;
/** Planos de una persona: la cámara, a lo sumo a estos grados del frente. */
const CARA = 60;
/**
 * Planos de grupo: cada uno, a lo sumo de perfil; el más cercano a la cámara, nunca pasado de perfil (de más, de
 * cerca, parece de espaldas).
 */
const PERFIL = THREE.MathUtils.degToRad(105);
const CERCANO = THREE.MathUtils.degToRad(90);
/** Un plano de una persona que la deja de espaldas (pasado este ángulo) más de 0,7 s se rehace o se cambia. */
const ESPALDA = THREE.MathUtils.degToRad(110);

const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), f: new THREE.Vector3(), g: new THREE.Vector3() };
const CERO = new THREE.Vector2();
const ARRIBA = new THREE.Vector3(0, 1, 0);
const cruz = (a: THREE.Vector2, b: THREE.Vector2) => a.x * b.y - a.y * b.x;
const suave = (x: number) => x * x * (3 - 2 * x);
const rad = THREE.MathUtils.degToRad;
const grados = THREE.MathUtils.radToDeg;
const clamp = THREE.MathUtils.clamp;
/** Número de 0 a 1 fijo para (a, b). */
function hash(a: number, b: number) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const hashTexto = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);

/** Una pared baja cuando la cámara está a menos de 1 m de ella o del otro lado (la sala va de -5 a 5). */
export const paredTapa = (normal: THREE.Vector3, c: THREE.Vector3) => normal.x * c.x + normal.z * c.z > 4;

/** Alto del personaje: del asiento (o del piso, si está de pie) a la coronilla. Los planos se miden en altos. */
const alto = (m: Personaje3D) => Math.max(0.3, m.cima(V.d).y - (m.sentado ? m.grupo.position.y : 0));
/** Centro real de la cara en el mundo; sin cara propia, la coronilla menos un cuarto del alto. */
function cara(m: Personaje3D, v = new THREE.Vector3()) {
  m.cara(v);
  if (v.distanceToSquared(m.cima(V.f)) < 1e-6) v.y -= alto(m) * 0.24;
  return v;
}
/** Promedio de las caras de `ms`. */
function centroCaras(ms: Personaje3D[], v = new THREE.Vector3()) {
  v.set(0, 0, 0);
  for (const m of ms) v.add(cara(m, V.g));
  return ms.length ? v.divideScalar(ms.length) : v;
}
/** Dónde cae `v` en el alto del cuadro (-1 abajo, 1 arriba) con la cámara en `pos` mirando a `mira`. */
function alturaEnCuadro(pos: THREE.Vector3, mira: THREE.Vector3, fov: number, v: THREE.Vector3) {
  const f = O.a.subVectors(mira, pos).normalize(), arr = O.b.crossVectors(O.b.crossVectors(f, ARRIBA).normalize(), f);
  const q = V.f.subVectors(v, pos);
  return q.dot(arr) / (Math.max(0.01, q.dot(f)) * Math.tan(rad(fov) / 2));
}
const enPiso = (m: Personaje3D) => new THREE.Vector2(m.grupo.position.x, m.grupo.position.z);
const enPiso3 = (v: THREE.Vector3) => new THREE.Vector2(v.x, v.z);
/** Hacia dónde mira el cuerpo, en el piso. */
const frente = (m: Personaje3D) => new THREE.Vector2(Math.sin(m.grupo.rotation.y), Math.cos(m.grupo.rotation.y));
const cabezas = new WeakMap<Personaje3D, THREE.Object3D>();
/** Hacia dónde mira la cara, en el piso: el hueso `cabeza` (gira hacia quien habla) o, si no hay, el cuerpo. */
function mirada(m: Personaje3D) {
  let c = cabezas.get(m);
  if (!c) cabezas.set(m, c = m.grupo.getObjectByName('cabeza') ?? m.grupo);
  const v = V.e.set(0, 0, 1).transformDirection(c.matrixWorld), r = new THREE.Vector2(v.x, v.z);
  return r.lengthSq() > 0.04 ? r.normalize() : frente(m);
}
/** Ángulo entre `dir` (normalizado) y hacia dónde mira la cara de `m`. */
const anguloCara = (m: Personaje3D, dir: THREE.Vector2) => Math.acos(clamp(dir.dot(mirada(m)), -1, 1));
/** Radio de un personaje para tapar y estorbar: los anchos, como el ogro o la tele, más. */
const radio = (m: Personaje3D) => clamp(alto(m) * 0.3, 0.24, 0.4);
const O = { a: new THREE.Vector3(), b: new THREE.Vector3() };
const cajas = new WeakMap<Personaje3D, { caja: THREE.Box3; sello: number }>();
/** Cambia en cada corte y en cada cuadro: las cajas de los personajes se recalculan una vez por sello. */
let sello = 0;
/** La caja en el mundo de las mallas de `m` (con brazos, sombrero y lo que tenga en la mano). */
function caja(m: Personaje3D) {
  let c = cajas.get(m);
  if (!c) cajas.set(m, c = { caja: new THREE.Box3(), sello: -1 });
  if (c.sello !== sello) { c.caja.setFromObject(m.grupo); c.sello = sello; }
  return c.caja;
}
/**
 * Qué parte del cuadro (0 a 1) tapa `m` visto desde `pos` (su caja proyectada), a qué profundidad está su centro y
 * dónde cae ese centro en el ancho del cuadro (-1 a 1); `borde`: si el borde del cuadro lo corta. `f`, `der` y `arr`:
 * los ejes de la cámara; `tx` y `ty`: tangentes de medio campo.
 */
function ocupa(m: Personaje3D, pos: THREE.Vector3, f: THREE.Vector3, der: THREE.Vector3, arr: THREE.Vector3, tx: number, ty: number) {
  const b = caja(m), z = b.getCenter(O.b).sub(pos).dot(f);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, atras = 0;
  for (let i = 0; i < 8; i++) {
    const q = O.a.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(pos);
    let zq = q.dot(f);
    // Una esquina detrás de la cámara se proyecta como si estuviera justo delante: se va lejos de su lado del cuadro
    // (alguien al costado de la cámara, fuera de cuadro, no tapa nada; alguien pegado delante, todo).
    if (zq < 0.05) { atras++; zq = 0.05; }
    const x = q.dot(der) / (zq * tx), y = q.dot(arr) / (zq * ty);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (atras === 8) return { parte: 0, z, cx: 0, borde: false };
  const ox = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), oy = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
  return { parte: (ox * oy) / 4, z, cx: (x0 + x1) / 2, borde: ox * oy > 0 && (atras > 0 || x0 < -1 || x1 > 1 || y0 < -1 || y1 > 1) };
}
/**
 * Lo más alto de la cabeza: la coronilla o, si sus mallas pasan de ella (la tele de Clanky, un sombrero), su caja, a lo
 * sumo un 35 % del alto más arriba (unos brazos en alto no cuentan).
 */
function techo(m: Personaje3D) {
  const c = m.cima(new THREE.Vector3()).y;
  return Math.max(c, Math.min(caja(m).max.y, c + alto(m) * 0.35));
}
/** Cuánto del cuadro puede tapar alguien de espaldas en primer término. */
const ESTORBO = 0.15;
/**
 * Lo más alto de la cabeza, a lo sumo a esta altura del cuadro (-1 abajo, 1 arriba). `AIRE`, en los planos medios y de
 * conjunto: deja lugar para el globo arriba de la cabeza (unos 95 px en un cuadro de 730). `CORONA`, en los primeros
 * planos y por encima del hombro, donde el globo va al costado de la cara.
 */
const AIRE = 0.68;
const CORONA = 0.85;
/** La mesa delante del sujeto: nunca más de la mitad del cuadro (lo normal es un tercio, ver `uno`). */
const MESA_MAX = 0.5;
/** Dirección en el piso de `de` hacia `a`, normalizada. */
const hacia = (de: THREE.Vector2, a: THREE.Vector3) => new THREE.Vector2(a.x - de.x, a.z - de.y).normalize();
/** ¿`m` le da la espalda a una cámara en `pos`? La cara a más de 100° o el cuerpo a más de 115°. */
const deEspaldas = (m: Personaje3D, pos: THREE.Vector3) => {
  const d = hacia(enPiso(m), pos);
  return anguloCara(m, d) > rad(100) || Math.acos(clamp(d.dot(frente(m)), -1, 1)) > rad(115);
};
/** De qué lado de la línea del eje queda `pos` (1 o -1; 0 justo encima). */
const ladoDe = (e: Eje, pos: THREE.Vector3 | THREE.Vector2) => {
  const x = pos instanceof THREE.Vector3 ? pos.z : pos.y;
  return Math.sign((e.b.x - e.a.x) * (x - e.a.y) - (e.b.y - e.a.y) * (pos.x - e.a.x));
};

/**
 * Ventana de reposo en curso: el reloj de pared en bloques de 30 s, cada uno partido en cuatro tramos de largo
 * distinto (entre unos 4 y 15 s). Igual para todos los que miran.
 */
function ventana() {
  const s = Date.now() / 1000, b = Math.floor(s / 30);
  const largos = [0, 1, 2, 3].map(i => 1 + hash(b, 40 + i)), total = largos.reduce((x, y) => x + y);
  let x = (s / 30 - b) * total, i = 0;
  while (i < 3 && x >= largos[i]) x -= largos[i++];
  return b * 4 + i;
}

export class Director {
  plano: Plano | null = null;
  /** Último que habló antes del actual: el otro del plano y contraplano. */
  private previo: Personaje3D | null = null;
  private hablaba: Personaje3D | null = null;
  /** El último que habló, aunque después haya habido silencio. */
  private ultimo: Personaje3D | null = null;
  /** Fin del último turno: el contraplano se muestra una vez. */
  private fin: { quien: Personaje3D; t: number; visto: boolean } | null = null;
  /** Desde cuándo cada uno hace algo junto a un objeto (para el plano detalle). */
  private haciendo = new Map<Personaje3D, number>();
  /** Desde cuándo cada uno hace una reacción fuerte. */
  private fuerte = new Map<Personaje3D, number>();
  /** Pedidos que no encontraron una posición que sirva: no se reintentan hasta el tiempo guardado. */
  private rechazos = new Map<string, number>();
  /** El último plano de alguien hablando: para alternar planos y seguir el plano y contraplano. */
  private ultimaCharla: { tipo: TipoPlano; quien: Personaje3D; otro: Personaje3D | null } | null = null;
  /** De qué lado del eje de cada dupla quedó la cámara (regla de 180°). Se olvida con un plano general. */
  private ejes = new Map<string, number>();
  /** El encuentro en curso (pareja o grupo de las rutinas): desde cuándo y si es un juego. */
  private enc: { clave: string; desde: number; semilla: number; juego: boolean; miembros: Personaje3D[]; abierto: boolean } | null = null;
  /** Travelling del seguimiento en curso: adónde va la cámara y hacia dónde camina, suavizado. */
  private paseo: { meta: THREE.Vector3; prueba: number; rumbo: THREE.Vector2; lado: number } | null = null;
  /** Las dos últimas vistas generales (0 a 7), la última primero: la siguiente no repite ninguna. */
  private ultimosGenerales = [0, 0];
  /** Cuándo terminó el último seguimiento: dos seguidos de gente suelta cansan. */
  private finSeguir = -Infinity;
  /** Cuándo empezó el último plano general (o la entrada). */
  private ultimoGeneral = -Infinity;
  private todos: Personaje3D[] = [];
  private vista = new THREE.Vector3();
  private rayo = new THREE.Raycaster();
  private mallas: { o: THREE.Mesh; pared: Sala['paredes'][number] | null }[] = [];
  /** Las mallas que tapan en el corte en curso, con su esfera en el mundo (ver `prepararCorte`). */
  private piezas: { o: THREE.Mesh; c: THREE.Vector3; r: number; pared: Sala['paredes'][number] | null }[] = [];
  private q = new THREE.Vector3();
  private q2 = new THREE.Vector3();
  private q3 = new THREE.Vector3();
  private q4 = new THREE.Vector3();
  private q5 = new THREE.Vector3();
  private salaMallas: Sala | null = null;
  aspecto = 16 / 9;
  /** La sala: sus mallas tapan la vista. */
  sala: Sala | null = null;
  /** Distancia de la cámara a lo que encuadra (para el contorno de un píxel). */
  foco = 6;
  /** El corte más caro (ms) desde que se armó: probar posiciones con rayos. Para revisar. */
  costo = 0;
  /** Hasta cuándo (`performance.now()`) puede probar tomas el corte en curso: 12 ms entre todos sus intentos. */
  private hasta = Infinity;

  /** Mueve `cam` para este cuadro. `t`: segundos de la escena; el reloj de pared elige los planos de reposo. */
  cuadro(cam: THREE.PerspectiveCamera, sujetos: Sujeto[], ctx: Contexto, t: number, dt: number, mov: boolean) {
    const habla = sujetos.find(s => s.habla)?.modelo ?? null;
    if (habla !== this.hablaba) {
      if (habla && this.ultimo && this.ultimo !== habla) this.previo = this.ultimo;
      if (this.hablaba && !habla) { this.fin = { quien: this.hablaba, t, visto: false }; }
      this.hablaba = habla;
      if (habla) this.ultimo = habla;
    }
    this.todos = sujetos.map(s => s.modelo);
    const presentes = new Set(this.todos);
    if (this.previo && !presentes.has(this.previo)) this.previo = null;
    if (this.ultimo && !presentes.has(this.ultimo)) this.ultimo = null;
    const encuentro = new Set<Personaje3D>([...(ctx.par?.quienes ?? []), ...ctx.grupo]);
    for (const m of this.todos) {
      if (m.etapa === 'hacer' && m.destino && !encuentro.has(m)) { if (!this.haciendo.has(m)) this.haciendo.set(m, t); }
      else this.haciendo.delete(m);
      if (FUERTES.has(m.accionActual ?? '')) { if (!this.fuerte.has(m)) this.fuerte.set(m, t); }
      else this.fuerte.delete(m);
    }
    for (const [clave, hasta] of this.rechazos) if (t > hasta) this.rechazos.delete(clave);

    const p = this.plano, edad = p ? t - p.desde : 0;
    const orden = [...sujetos].sort((a, b) => (a.id < b.id ? -1 : 1)).map(s => s.modelo);
    const perdido = !p || p.quienes.some(m => !presentes.has(m)) || (!!p.otro && !presentes.has(p.otro));
    let quiero = this.pedir(sujetos, ctx, habla, t);
    // Lo pedido no tiene toma: otra cosa del reposo que no sea un general; si tampoco hay, sigue el plano en curso
    // (un general solo si no queda otra). Mientras alguien habla, nunca un plano de otro: el plano en curso si lo
    // incluye y, si no, el general (se ve quién habla y su globo entra arriba).
    if (this.rechazos.has(quiero.clave)) {
      if (habla) quiero = p && !perdido && p.quienes.includes(habla) ? p : this.general(quiero.clave);
      else quiero = this.reposo(orden, t, true) ?? (p && !perdido ? p : this.general(quiero.clave));
    }
    // Cortes motivados: quien empieza a hablar o reacciona fuerte entra enseguida. Los demás esperan lo suyo y,
    // si alguien del plano está a mitad de camino, a que llegue (salvo que el plano sea justo seguirlo).
    const aHablar = !!habla && quiero.quienes[0] === habla && p?.quienes[0] !== habla;
    const urgente = aHablar || /^(fuerte|fuertes|momento)\|/.test(quiero.clave);
    // Si se van todos los del plano, el plano ya no tiene a nadie: no espera.
    const caminando = !!p && p.tipo !== 'seguir' && p.tipo !== 'general' && p.tipo !== 'entrada' && p.quienes.some(m => m.caminando) && !p.quienes.every(m => m.caminando);
    const llego = p?.tipo === 'seguir' && !p.quienes[0].caminando;
    // Dos urgentes seguidos no se pisan: el segundo espera a que el primero dure lo suyo.
    const minimo = p?.tipo !== 'entrada' && urgente ? (p?.urgente ? ENTRE_URGENTES : AL_HABLAR) : llego ? 2 : MINIMO;
    const espera = !urgente && caminando && edad < MINIMO + ESPERA;
    // Un plano de una persona que la dejó de espaldas (se dio vuelta, se fue caminando), con alguien pegado a la lente
    // o sin ninguna cara de los suyos en el cuadro se cambia. Si la escena sigue pidiendo a la misma persona (habla,
    // camina), otra toma; si no, lo que pida.
    const malo = !!p && edad >= MIN_PLANO && (p.espalda > 0.7 || p.tapado > 0.4 || p.vacio > 0.6);
    // Una toma rehecha lleva «@» en la clave: sigue siendo el mismo pedido.
    const actual = p?.clave.split('@')[0], mismo = quiero.clave.split('@')[0] === actual;
    if (malo && mismo && !p.clave.includes('@')) quiero = { ...quiero, clave: `${actual}@${Math.round(t)}` };
    else if (malo) { this.rechazos.set(actual!, t + 6); if (mismo) quiero = this.reposo(orden, t, true) ?? this.general(actual!); }
    if (perdido || malo || (quiero.clave !== actual && quiero.clave !== p.clave && edad >= minimo && !espera)) this.cortar(quiero, t, perdido || malo, urgente);
    this.mover(cam, t, dt, mov);
  }

  /** El plano que pide el estado de la escena ahora. */
  private pedir(sujetos: Sujeto[], ctx: Contexto, habla: Personaje3D | null, t: number): Pedido {
    const p = this.plano, edad = p ? t - p.desde : 0;
    // Al entrar: la sala entera, acercándose.
    if (!p) return { tipo: 'entrada', quienes: [], otro: null, clave: 'entrada', esquina: Math.floor(hash(ventana(), 9) * 4) * 2 };
    const orden = [...sujetos].sort((a, b) => (a.id < b.id ? -1 : 1)).map(s => s.modelo);
    if (habla) {
      // Mientras habla no se corta: la frase dura a lo sumo 7 s.
      if (DE_HABLA.includes(p.tipo) && p.quienes[0] === habla) return p;
      // El otro de la charla: a quien le habla (`oyente`, lo fijan las rutinas: es adonde gira la cabeza, así que por
      // encima de su hombro se le ve la cara) o, si no hay, quien habló antes.
      const cand = this.aQuienMira(habla) ?? habla.oyente ?? this.previo, otro = cand && cand !== habla && cand.posicion.distanceTo(habla.posicion) < 6.5 ? cand : null;
      // Con alguien a quien responde: casi siempre por encima de su hombro, y si el plano anterior de la charla
      // era el contraplano de esta misma dupla, sigue del otro lado. Si no, plano medio o primer plano (por el id y
      // el reloj; el primer plano no se repite).
      const r = hash(habla.semilla, Math.floor(Date.now() / 10000)), u = this.ultimaCharla;
      const contra = !!otro && u?.tipo === 'hombro' && u.quien === otro && u.otro === habla;
      const tipo: TipoPlano = otro && r < (contra ? 0.85 : 0.55) ? 'hombro' : u?.tipo === 'primer' || r < 0.8 ? 'habla' : 'primer';
      return { tipo, quienes: [habla], otro, clave: `${tipo}|${habla.id}|${otro?.id ?? ''}` };
    }
    // Un encuentro llega a su momento fuerte (los vasos que se tocan, el tiro, los cinco, el celular): si la cámara
    // está en otra cosa, corta al encuentro justo antes (falta menos de 1,8 s). Nunca en medio de una frase: esto va
    // después de quien habla en la ronda.
    const enc = this.encuentro(ctx, t);
    if (enc && !p.quienes.some(m => enc.miembros.includes(m))) {
      const pico = enc.miembros.map(m => m.momento()).find(x => x && x.falta > 0 && x.falta < 1.8);
      if (pico) {
        const tipo: TipoPlano = enc.miembros.length > 2 ? 'grupo' : 'dos';
        return { tipo, quienes: enc.miembros, otro: null, clave: `momento|${tipo}|${enc.clave}`, objeto: this.objetoDe(enc.miembros, enc.juego) };
      }
    }
    // Alguien reacciona fuerte (festeja, se lamenta, se sorprende): se le corta, salvo que ya esté en su plano.
    let fuerte: Personaje3D | null = null, desde = -Infinity;
    for (const [m, d] of this.fuerte) if (t - d < 1.5 && d > desde) { fuerte = m; desde = d; }
    if (fuerte && !(DE_UNO.includes(p.tipo) && p.quienes[0] === fuerte) && !(p.clave.startsWith('fuertes|') && p.quienes.includes(fuerte))) {
      // Dos reacciones fuertes seguidas (el plano de la primera todavía está): los dos juntos, en vez de otro corte.
      const ya = p.clave.startsWith('fuerte|') ? p.quienes[0] : null;
      if (ya && ya !== fuerte && ya.posicion.distanceTo(fuerte.posicion) < 3) {
        const [x, y] = ya.id < fuerte.id ? [ya, fuerte] : [fuerte, ya];
        return { tipo: 'oyentes', quienes: [x, y], otro: null, clave: `fuertes|${x.id}|${y.id}|${desde}` };
      }
      const otro = ctx.grupo.find(m => m !== fuerte) ?? ctx.par?.quienes.find(m => m !== fuerte) ?? null;
      return { tipo: 'reaccion', quienes: [fuerte], otro, clave: `fuerte|${fuerte.id}|${desde}` };
    }
    const fin = this.fin;
    if (fin && !fin.visto && t - fin.t < 6) {
      // Contraplano: quien reaccionó al turno o, si nadie, quien estaba más cerca de quien habló. Si tiene a otro
      // que escucha al lado, a veces los dos juntos.
      const oyentes = orden.filter(m => m !== fin.quien && m.sentado);
      const cerca = (a: Personaje3D) => (x: Personaje3D, y: Personaje3D) => x.posicion.distanceTo(a.posicion) - y.posicion.distanceTo(a.posicion);
      const l = ctx.reaccionan.find(m => oyentes.includes(m)) ?? [...oyentes].sort(cerca(fin.quien))[0];
      if (l) {
        const l2 = oyentes.filter(m => m !== l && m.posicion.distanceTo(l.posicion) < 1.7).sort(cerca(l))[0];
        if (l2 && hash(Math.floor(fin.t * 10), l.semilla) < 0.5) return { tipo: 'oyentes', quienes: [l, l2], otro: fin.quien, clave: `oyentes|${l.id}|${l2.id}|${fin.t}` };
        return { tipo: 'reaccion', quienes: [l], otro: fin.quien, clave: `reaccion|${l.id}|${fin.t}` };
      }
    }
    // Alguien empieza a usar un objeto: plano detalle del objeto.
    for (const [m, desde] of this.haciendo) {
      if (t - desde < 3.5 && m.destino) return { tipo: 'detalle', quienes: [m], otro: null, clave: `detalle|${m.id}|${desde}`, objeto: m.destino.clone() };
    }
    const cansado = p.tipo === 'seguir' && edad > LARGO;
    const recien = (p.tipo === 'general' || p.tipo === 'entrada') && edad < GENERAL;
    const par = ctx.par;
    if (par && !recien) {
      const [a] = par.quienes;
      if (par.fase === 'ir') { if (a.caminando && !cansado) return this.siguiendo(a); }
      else if (enc) return this.cobertura(enc, t);
    }
    const anda = orden.find(m => m.caminando && (!par || !par.quienes.includes(m)));
    // Seguimientos de gente suelta: el en curso sigue; otro, recién 8 s después del anterior (encadenados cansan).
    if (anda && !cansado && !recien && (p.tipo === 'seguir' ? p.quienes[0] === anda : t - this.finSeguir > 8)) return this.siguiendo(anda);
    if (recien) return p;
    return this.reposo(orden, t)!;
  }

  /**
   * El encuentro en curso (pareja o grupo de las rutinas, ya en su juego o charla), o null. Quien todavía camina para
   * sumarse no entra; cuando llega, el encuentro cambia y la cobertura vuelve a empezar con un plano de todos.
   */
  private encuentro(ctx: Contexto, t: number) {
    const par = ctx.par;
    if (!par || par.fase === 'ir') return null;
    const miembros = (ctx.grupo.length > 2 ? ctx.grupo : par.quienes).filter(m => !m.caminando);
    if (miembros.length < 2) return null;
    const clave = miembros.map(m => m.id).join('|');
    if (this.enc?.clave !== clave) this.enc = { clave, desde: t, semilla: hashTexto(clave), juego: false, miembros, abierto: false };
    this.enc.miembros = miembros;
    if (miembros.some(m => JUEGOS.has(m.accionActual ?? ''))) this.enc.juego = true;
    return this.enc;
  }

  /** El objeto del juego (adonde mira el primero que está jugando), si es un juego. */
  private objetoDe(ms: Personaje3D[], juego: boolean) {
    return juego ? ms.find(m => m.etapa === 'hacer' && m.destino)?.destino?.clone() : undefined;
  }

  /**
   * Cobertura de un encuentro, en tramos de 4 a 6,5 s (por el encuentro y el número de tramo): cada tres tramos, un
   * plano de todos (con el juego, si juegan); entre medio, en una charla, por encima del hombro de quien dice su
   * frase (`hablando`) hacia su interlocutor, así que plano y contraplano siguen la charla; en un juego, cada jugador
   * de frente.
   */
  private cobertura(enc: NonNullable<Director['enc']>, t: number): Pedido {
    const ms = enc.miembros;
    let i = 0, x = t - enc.desde;
    for (let l = 4 + 2.5 * hash(enc.semilla, 0); x >= l; l = 4 + 2.5 * hash(enc.semilla, ++i)) x -= l;
    const ids = enc.clave;
    // El plano de todos va primero aunque su tramo ya haya pasado (la cámara estaba en otra cosa).
    if (i % 3 === 0 || !enc.abierto) {
      const tipo: TipoPlano = ms.length > 2 ? 'grupo' : 'dos';
      return { tipo, quienes: ms, otro: null, clave: `${tipo}|${ids}|${i}`, objeto: this.objetoDe(ms, enc.juego) };
    }
    const j = Math.floor(i / 3) * 2 + (i % 3) - 1;
    const dice = enc.juego ? undefined : ms.find(m => m.hablando());
    const a = dice ?? ms[j % ms.length], b = (dice && dice.con.find(m => ms.includes(m))) ?? ms[(ms.indexOf(a) + 1) % ms.length];
    const tipo: TipoPlano = enc.juego ? 'reaccion' : 'hombro';
    return { tipo, quienes: [a], otro: b, clave: `${tipo}|${a.id}|${b.id}|${ids}|${i}` };
  }

  /** A quién mira `m` ahora: el más cercano a su mirada, a menos de 30° y de 6,5 m. */
  private aQuienMira(m: Personaje3D) {
    const mi = mirada(m).clone(), p = enPiso(m);
    let mejor: Personaje3D | null = null, ang = rad(30);
    for (const o of this.todos) {
      if (o === m || o.posicion.distanceTo(m.posicion) > 6.5) continue;
      const a = Math.acos(clamp(mi.dot(hacia(p, o.grupo.position)), -1, 1));
      if (a < ang) { ang = a; mejor = o; }
    }
    return mejor;
  }

  /** Seguir a `m`: el plano en curso si ya lo sigue (aunque se haya rehecho desde otro lado). */
  private siguiendo(m: Personaje3D): Pedido {
    const p = this.plano;
    return p?.tipo === 'seguir' && p.quienes[0] === m ? p : { tipo: 'seguir', quienes: [m], otro: null, clave: `seguir|${m.id}` };
  }

  /**
   * Sin nada que mostrar: por ventanas del reloj, la sala entera, el retrato de alguien sentado o dos que están
   * sentados al lado. Dos ventanas seguidas no repiten la misma opción, y un general sale recién `ENTRE_GENERALES`
   * después del anterior. Salta lo rechazado; con `sinGeneral`, null si no queda nada.
   */
  private reposo(orden: Personaje3D[], t: number, sinGeneral = false): Pedido | null {
    const w = ventana(), sentados = orden.filter(m => m.sentado);
    if (!sinGeneral && (!sentados.length || (hash(w, 3) < 0.2 && t - this.ultimoGeneral > ENTRE_GENERALES))) return this.general(String(w));
    if (!sentados.length) return null;
    const opciones: Pedido[] = sentados.map(m => ({ tipo: 'retrato', quienes: [m], otro: null, clave: `retrato|${m.id}` }));
    sentados.forEach((a, i) => {
      const b = sentados.slice(i + 1).find(x => x.posicion.distanceTo(a.posicion) < 1.7);
      if (b) opciones.push({ tipo: 'oyentes', quienes: [a, b], otro: null, clave: `oyentes|${a.id}|${b.id}` });
    });
    // Si no hay retrato ni dos sentados que sirvan, por encima del hombro de a quien mira cada uno (antes que un general).
    const n = opciones.length;
    for (const a of sentados) {
      const b = this.aQuienMira(a);
      if (b) opciones.push({ tipo: 'hombro', quienes: [a], otro: b, clave: `hombro|${a.id}|${b.id}|reposo` });
    }
    const elegir = (k: number) => Math.floor(hash(k, 5) * n);
    let i = elegir(w);
    if (i === elegir(w - 1)) i = (i + 1) % n;
    for (let k = 0; k < opciones.length; k++) { const o = opciones[k < n ? (i + k) % n : k]; if (!this.rechazos.has(o.clave)) return o; }
    return sinGeneral ? null : this.general(String(w));
  }

  /**
   * El plano general en curso o uno nuevo que no repite los dos anteriores: va rotando por ocho vistas (cuatro
   * esquinas, alta y lejos o baja y más cerca, ver `componer`) y salta una o cuatro según el pedido.
   */
  private general(semilla: string): Pedido {
    if (this.plano?.tipo === 'general') return this.plano;
    let esquina = (this.ultimosGenerales[0] + 1 + Math.floor(hash(hashTexto(semilla), 7) * 2) * 3) % 8;
    while (this.ultimosGenerales.includes(esquina)) esquina = (esquina + 1) % 8; // ni la última ni la anterior
    return { tipo: 'general', quienes: [], otro: null, clave: `general|${esquina}`, esquina };
  }

  /** La dupla de un plano, si tiene eje: quien se encuadra y el otro de la charla, o la pareja del plano de dos. */
  private dupla(q: Pedido): [Personaje3D, Personaje3D] | null {
    if (q.otro && (DE_HABLA.includes(q.tipo) || q.tipo === 'reaccion')) return [q.quienes[0], q.otro];
    return (q.tipo === 'dos' || q.tipo === 'oyentes') && q.quienes.length === 2 ? [q.quienes[0], q.quienes[1]] : null;
  }

  /** El eje entre `x` e `y` y el lado de la cámara en los planos anteriores de la dupla. */
  private eje(x: Personaje3D, y: Personaje3D): Eje {
    const [a, b] = x.id < y.id ? [x, y] : [y, x], clave = `${a.id}|${b.id}`;
    return { clave, a: enPiso(a), b: enPiso(b), lado: this.ejes.get(clave) ?? 0 };
  }

  /**
   * Corte seco: los movimientos de cámara van dentro de cada plano (ver `mover`). Si no hay toma que sirva, sigue el
   * plano en curso; si hay que cortar sí o sí (`forzado`: el plano se quedó sin nadie, de espaldas o tapado), general.
   */
  private cortar(q: Pedido, t: number, forzado: boolean, urgente: boolean) {
    const t0 = performance.now();
    this.hasta = t0 + 12;
    this.prepararCorte();
    if (this.plano?.tipo === 'seguir') this.finSeguir = t;
    let toma = this.componer(q);
    // Sin toma: por encima del hombro cede a un plano de una persona; plano medio y primer plano se turnan; el plano
    // de todos de un encuentro, a cada uno de los dos primeros, de frente.
    const habla = !!this.hablaba && q.quienes[0] === this.hablaba;
    const [a, b] = q.quienes;
    // En un encuentro, si nada de eso sirve, el plano de todos.
    const enc = this.enc && this.enc.miembros.includes(a) ? this.enc : null;
    const todos: Pedido[] = enc && !habla && (q.tipo === 'hombro' || q.tipo === 'reaccion') ? [{ ...q, tipo: enc.miembros.length > 2 ? 'grupo' : 'dos', quienes: enc.miembros, otro: null, objeto: this.objetoDe(enc.miembros, enc.juego) }] : [];
    // El plano de todos (o de dos) sin toma: por encima del hombro de cada uno hacia el otro, y si no, cada uno solo.
    // Quien habla siempre en cuadro: si ninguna toma suya sirve, con quien le habla en un plano de dos, si están cerca
    // (más lejos, los dos salen chicos: mejor el general).
    const deDos: Pedido[] = habla && q.otro && a.posicion.distanceTo(q.otro.posicion) < 2.5 ? [{ ...q, tipo: 'dos', quienes: [a, q.otro], otro: null }] : [];
    const otras: Pedido[] = q.tipo === 'hombro' ? [...(habla ? ['habla', 'primer'] : ['reaccion']).map(tipo => ({ ...q, tipo: tipo as TipoPlano })), ...todos, ...deDos]
      : q.tipo === 'reaccion' && todos.length ? todos
      : q.tipo === 'habla' ? [{ ...q, tipo: 'primer' }, ...deDos] : q.tipo === 'primer' ? [{ ...q, tipo: 'habla' }, ...deDos]
      : (q.tipo === 'dos' || q.tipo === 'grupo' || q.tipo === 'oyentes') && b ? [{ ...q, tipo: 'hombro', quienes: [a], otro: b }, { ...q, tipo: 'hombro', quienes: [b], otro: a }, { ...q, tipo: 'reaccion', quienes: [a], otro: b }, { ...q, tipo: 'reaccion', quienes: [b], otro: a }] : [];
    for (const otra of otras) {
      if (toma) break;
      toma = this.componer(otra);
      if (toma) q = otra;
    }
    if (!toma) {
      // Quien habla se mueve (gira la cabeza, cambia a quien le habla): su plano se vuelve a probar enseguida.
      this.rechazos.set(q.clave, t + (habla ? 2 : 6));
      if (!forzado) return;
      // Hay que cortar: algo del reposo (un retrato, dos sentados) y, si nada sirve, el general.
      const r = this.reposo([...this.todos].sort((x, y) => (x.id < y.id ? -1 : 1)), t, true);
      toma = r && r.clave !== q.clave ? this.componer(r) : null;
      if (toma) q = r!;
      else q = this.general(q.clave);
    }
    if (!toma) {
      if (q === this.plano) return; // ya está en el general: sigue igual
      toma = this.componer(q)!;
    }
    // El acercamiento y el arco dentro del plano también tienen que tener la vista libre al final; si no, nada.
    const acerca = q.tipo === 'habla' ? 0.38 : q.tipo === 'retrato' || q.tipo === 'reaccion' || q.tipo === 'oyentes' || q.tipo === 'detalle' ? 0.08 : 0;
    const ve = q.quienes.map(m => cara(m));
    const libre = !acerca || this.sirve(toma.pos.clone().lerp(toma.mira, acerca), toma.mira, toma.fov, ve.slice(0, 1), q.quienes);
    let arco = 0;
    if (q.tipo === 'dos' || q.tipo === 'grupo' || q.tipo === 'oyentes') {
      arco = rad(hash(hashTexto(q.clave), 11) < 0.5 ? 5 : -5);
      const fin = toma.pos.clone().sub(toma.mira).applyAxisAngle(ARRIBA, arco).add(toma.mira);
      if (!this.sirve(fin, toma.mira, toma.fov, ve, q.quienes)) arco = 0;
    }
    this.costo = Math.max(this.costo, performance.now() - t0);
    this.plano = { ...q, ...toma, desde: t, base: toma.pos, caraInicio: centroCaras(q.quienes), espalda: 0, tapado: 0, vacio: 0, acerca: libre ? this.sinCortarCabeza(q, toma, acerca) : 0, arco, urgente: urgente && q.tipo !== 'general' };
    this.paseo = null;
    // Regla de 180°: la dupla queda de este lado del eje hasta el próximo plano general.
    const d = this.dupla(q);
    if (d) { const e = this.eje(d[0], d[1]); this.ejes.set(e.clave, ladoDe(e, toma.pos) || 1); }
    if (q.tipo === 'general' || q.tipo === 'entrada') { this.ejes.clear(); this.ultimosGenerales = [q.esquina ?? 0, this.ultimosGenerales[0]]; this.ultimoGeneral = t; }
    if ((q.tipo === 'dos' || q.tipo === 'grupo') && this.enc && q.quienes.length === this.enc.miembros.length) this.enc.abierto = true;
    if (this.fin && (q.tipo === 'reaccion' || q.tipo === 'oyentes')) this.fin.visto = true;
    if (habla && DE_HABLA.includes(q.tipo)) { this.fin = null; this.ultimaCharla = { tipo: q.tipo, quien: q.quienes[0], otro: q.otro }; } // el plano de quien sigue ya es el contraplano
    this.vista.copy(toma.mira);
  }

  /**
   * Cuánto puede acercarse la cámara (de 0 a `acerca`) sin que lo más alto de la cabeza de quien encuadra pase de
   * `AIRE` (en el plano medio que se acerca hablando, el globo sigue entrando arriba): la cámara avanza por la línea
   * hacia la mira, así que solo cambia la profundidad.
   */
  private sinCortarCabeza(q: Pedido, toma: Toma, acerca: number) {
    if (!acerca || !DE_UNO.includes(q.tipo)) return acerca;
    const m = q.quienes[0], f = cara(m), arriba = V.a.set(f.x, techo(m), f.z).sub(toma.pos);
    const fw = V.b.subVectors(toma.mira, toma.pos), D = fw.length();
    fw.divideScalar(D);
    const arr = V.c.crossVectors(V.d.crossVectors(fw, ARRIBA).normalize(), fw), ty = Math.tan(rad(toma.fov) / 2);
    return clamp((arriba.dot(fw) - arriba.dot(arr) / (AIRE * ty)) / D, 0, acerca);
  }

  /** Posición, punto de mira y campo de cada plano, desde donde están los personajes ahora; null si ninguna sirve. */
  private componer(q: Pedido): Toma | null {
    const [a] = q.quienes;
    // Un personaje recién armado todavía no se dibujó: su coronilla saldría del origen.
    for (const m of q.quienes) m.grupo.updateMatrixWorld();
    q.otro?.grupo.updateMatrixWorld();
    switch (q.tipo) {
      case 'entrada':
      case 'general': {
        // Vistas pares: desde una esquina, alta y lejos. Impares: baja y más cerca, corrida del rincón (a la altura de
        // la gente); si desde ahí algo tapa el borde del cuadro o alguien de espaldas tapa más del 15 %, la alta.
        const k = q.esquina ?? 0, az = Math.PI / 4 + Math.floor(k / 2) * (Math.PI / 2);
        const alta = { pos: new THREE.Vector3(Math.sin(az) * 7.6, 3.9, Math.cos(az) * 7.6), mira: new THREE.Vector3(0, 0.45, 0), fov: 46 };
        if (k % 2 === 0 || q.tipo === 'entrada') return alta;
        const b = az + 0.25, baja = { pos: new THREE.Vector3(Math.sin(b) * 5.2, 2.1, Math.cos(b) * 5.2), mira: new THREE.Vector3(0, 0.7, 0), fov: 52 };
        return this.sirve(baja.pos, baja.mira, baja.fov, [new THREE.Vector3(0, 1.4, 0)], []) && !this.cortaAlguien(baja) ? baja : alta;
      }
      // El número es cuántos altos del personaje entran en el cuadro, de arriba abajo.
      case 'habla': return this.uno(a, q.otro, 2.1, 32, true);
      case 'primer': return this.uno(a, q.otro, 1.45, 30, true);
      case 'hombro': return q.otro ? this.hombro(a, q.otro) : null;
      case 'reaccion': return this.uno(a, q.otro, 1.6, 32);
      case 'retrato': return this.uno(a, null, 2.2, 32);
      case 'dos': case 'oyentes': case 'grupo': return this.conjunto(q.quienes, q.objeto);
      case 'seguir': return this.seguir(a);
      case 'detalle': return this.detalle(a, q.objeto!);
    }
  }

  /**
   * Prueba las tomas de menor a mayor puntaje y devuelve la primera que sirve. Si ninguna deja la mesa en su límite,
   * otra vuelta con la mesa hasta la mitad del cuadro (detrás de un escritorio con monitor, si no, no hay retrato).
   * Deja de probar pasado `hasta`: el corte no puede pasar el cuadro (sin toma, el corte cae en otro plano o en el
   * general).
   */
  private primera(tomas: Candidata[]) {
    tomas.sort((x, y) => x.puntos - y.puntos);
    for (const estricta of [true, false]) for (const x of tomas) {
      if (!estricta && x.mesa === undefined) continue;
      if (this.adentro(x) && this.sirve(x.pos, x.mira, x.fov, x.ve, x.ignora, x.tapan, x.limpio) && this.despejada(x, estricta ? x.mesa : MESA_MAX) && this.sinTapar(x)) return { pos: x.pos, mira: x.mira, fov: x.fov };
      if (performance.now() > this.hasta) return null;
    }
    return null;
  }

  /** ¿Ningún punto de `ve` lo tapan las mallas de los de `contra`? */
  private sinTapar(x: Candidata) {
    if (!x.contra?.length) return true;
    const r = this.rayo, dir = this.q2;
    return x.ve.every(v => {
      const d = x.pos.distanceTo(v) - 0.05;
      r.set(x.pos, dir.subVectors(v, x.pos).normalize()); r.near = 0; r.far = d;
      return !x.contra!.some(m => r.intersectObject(m.grupo, true).length);
    });
  }

  /** ¿Caen en el cuadro (con un 10 % de margen) los puntos de `dentro` de la candidata? */
  private adentro(x: Candidata) {
    if (!x.dentro) return true;
    const f = V.a.subVectors(x.mira, x.pos).normalize(), der = V.b.crossVectors(f, ARRIBA).normalize(), arr = V.c.crossVectors(der, f);
    const ty = Math.tan(rad(x.fov) / 2), tx = ty * this.aspecto;
    return x.dentro.every(v => {
      const q = V.d.subVectors(v, x.pos), z = q.dot(f);
      return z > 0.3 && Math.abs(q.dot(der)) < 0.9 * z * tx && Math.abs(q.dot(arr)) < 0.9 * z * ty;
    });
  }

  /**
   * ¿Lo que hay entre la cámara y el sujeto (la mesa, el respaldo) ocupa a lo sumo `mesa` del cuadro? Una grilla de
   * 5 × 4 rayos hasta 30 cm antes de la cara (`ve[0]`); el piso no cuenta.
   */
  private despejada(x: Candidata, mesa = x.mesa) {
    if (mesa === undefined) return true;
    const f = V.e.subVectors(x.mira, x.pos).normalize(), der = V.f.crossVectors(f, ARRIBA).normalize(), arr = V.g.crossVectors(der, f);
    const ty = Math.tan(rad(x.fov) / 2), tx = ty * this.aspecto, zs = O.a.subVectors(x.ve[0], x.pos).dot(f) - 0.3, r = this.rayo, dir = this.q2;
    if (zs <= CERCA) return true;
    let n = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      dir.copy(f).addScaledVector(der, (-0.9 + i * 0.45) * tx).addScaledVector(arr, (-0.9 + j * 0.6) * ty).normalize();
      const largo = zs / dir.dot(f);
      r.set(x.pos, dir); r.near = 0; r.far = largo;
      if (r.intersectObjects(this.solidos(x.pos, dir, largo), false).some(h => h.point.y > 0.08)) n++;
      if (n > mesa * 20) return false;
    }
    return true;
  }

  /**
   * Plano de una persona, desde adelante: la cámara va como mucho a 60° de entre el frente de su cuerpo y adonde mira
   * su cabeza, y a lo sumo a 70° de la cara (quien habla de pie lejos de su asiento se gira hacia el centro). Con `otro`, la
   * cámara queda del lado del eje de los planos anteriores de la dupla (o, la primera vez, del lado del centro de la
   * sala), y la cara va en el tercio del lado contrario al otro: le deja aire hacia donde mira.
   */
  private uno(m: Personaje3D, otro: Personaje3D | null, cuadro: number, fov: number, habla = false): Toma | null {
    const h = alto(m), f = cara(m), p = enPiso(m), top = techo(m);
    // Hacia dónde se toma: entre el frente del cuerpo y adonde mira la cabeza (quien escucha gira la cabeza hacia quien
    // habla; tomado solo de frente al cuerpo, se le ve la nuca).
    const cuerpo = habla && m.levantado && p.length() > 0.5 ? p.clone().negate().normalize() : frente(m), cab = mirada(m);
    const fr = Math.acos(clamp(cab.dot(cuerpo), -1, 1)) < rad(100) ? cuerpo.clone().add(cab).normalize() : cuerpo;
    const tan = Math.tan(rad(fov) / 2);
    // El cuadro mide al menos lo que hace entrar la cabeza entera con aire arriba (una cabeza grande, como la tele de
    // Clanky, pide un primer plano más abierto; en los planos medios, con lugar para el globo), con la cara a lo sumo en
    // el centro.
    const lim = cuadro >= 1.6 ? AIRE : CORONA, cMin = (2 * (top - f.y)) / (lim * 0.85 * h);
    const e = otro ? this.eje(m, otro) : null, centro = e && !e.lado ? ladoDe(e, CERO) : 0;
    const o = otro ? enPiso(otro).sub(p) : null;
    const aire = o && o.lengthSq() > 0.01 ? o.normalize() : fr;
    // Con otro, la cámara se corre hacia él (hasta 40°): ahí va a mirar al hablarle. Si no, de turno en turno, la
    // misma persona se toma de frente o desde un lado o el otro (por su id y el reloj).
    // Quien habla, de frente a adonde mira su cara (en la ronda sentada gira la cabeza hacia quien le habla: un tres
    // cuartos del cuerpo es la cara de frente). Si no, hacia el otro.
    const sesgo = habla ? clamp(grados(Math.atan2(cruz(fr, cab), fr.dot(cab))), -CARA, CARA) : o && o.lengthSq() > 0.01 ? clamp(grados(Math.atan2(cruz(fr, aire), fr.dot(aire))), -40, 40) : [0, 25, -25][Math.floor(hash(m.semilla, Math.floor(Date.now() / 10000)) * 3)];
    const tomas: Candidata[] = [];
    // Más cerca solo en los planos abiertos: un primer plano a media distancia corta la cabeza.
    // La cámara, a la altura de los ojos o un poco más arriba (por encima de la mesa, mirando apenas hacia abajo).
    const ks = [...new Set((cuadro > 1.5 ? [1, 0.8, 0.62, 0.5] : [1, 0.87]).map(k => Math.max(k, cMin / cuadro)))];
    for (const g of [0, 20, -20, 40, -40, CARA, -CARA]) for (const k of ks) for (const alza of [0, 0.3, 0.6]) {
      // El cuadro mide `cuadro × k` altos: la cara, en el tercio de arriba y del lado contrario al otro (aire hacia
      // donde mira).
      // Verticalmente, la cara en el tercio de arriba, salvo que así se salga la coronilla: entonces baja hasta que
      // entre, sin que la cara pase de la mitad del cuadro.
      const c = cuadro * k, medio = c * h / 2, mira = f.clone().add(new THREE.Vector3(aire.x, 0, aire.y).multiplyScalar(0.18 * c * h));
      mira.y = Math.min(Math.max(f.y - medio * 0.33, top - lim * 0.95 * medio), f.y);
      const dir = fr.clone().rotateAround(CERO, rad(g)), dist = medio / tan;
      if (anguloCara(m, dir) > rad(CARA + 10)) continue; // de frente a la cara, a lo sumo 70°
      const pos = new THREE.Vector3(p.x + dir.x * dist, f.y + c * h * 0.06 + alza * h, p.y + dir.y * dist);
      const lado = e ? ladoDe(e, pos) : 0;
      if (e?.lado && lado !== e.lado) continue; // no cruza el eje
      // Lo más alto de la cabeza, en el cuadro con aire (medido con esta toma: desde arriba, la inclinación cuenta).
      if (alturaEnCuadro(pos, mira, fov, V.a.set(f.x, top, f.z)) > lim) continue;
      // La cara entera: centro y la boca de un lado y del otro (un vaso en la mesa tapa justo la boca).
      const boca = f.clone().setY(f.y - h * 0.07), lat = new THREE.Vector3(-dir.y, 0, dir.x).multiplyScalar(h * 0.15);
      // Nadie más entre la cámara y la cara tapando más de un 6 % (ni de costado: una nuca de perfil también tapa), y la
      // mesa o lo que haya delante, a lo sumo un tercio del cuadro.
      tomas.push({ pos, mira, fov, puntos: Math.abs(g - sesgo) + (1 - k) * 60 + alza * 50 + (centro && lado !== centro ? 100 : 0), ve: [f, boca.clone().add(lat), boca.sub(lat)], ignora: [m], limpio: 0.06, mesa: 0.34 });
    }
    return this.primera(tomas);
  }

  /**
   * Por encima del hombro: `a` de frente, desde atrás de `b`, corrida a un costado. El hombro de `b` entra por un
   * borde del cuadro (a lo sumo un 15 %) sin tapar la cara de `a`, que va en el tercio contrario y con aire hacia `b`.
   * Si así no entra (dos muy juntos), un tres cuartos de `a` desde el lado de `b`, con `b` fuera de cuadro. Respeta el
   * eje.
   */
  private hombro(a: Personaje3D, b: Personaje3D, cuadro = 1.5): Toma | null {
    const fa = cara(a), fb = cara(b), pa = enPiso(a), pb = enPiso(b), h = alto(a), hb = alto(b), techoA = techo(a);
    const u = pa.clone().sub(pb), D = u.length();
    if (D < 0.4 || D > 6.5) return null;
    u.divideScalar(D);
    const n = new THREE.Vector2(-u.y, u.x), e = this.eje(a, b), centro = e.lado ? 0 : ladoDe(e, CERO);
    // Cuanto más lejos está `a`, más atrás de `b` va la cámara: el hombro no se come el cuadro con el teleobjetivo.
    const atras = clamp(D * 0.4, 0.8, 1.9);
    const tomas: Candidata[] = [];
    // Más corrida a un costado, más de tres cuartos: `b` queda apenas al borde. Más atrás, `b` tapa menos (de cerca,
    // dos que charlan de pie a 0,7 m no entran de otra forma).
    for (const s of [1, -1]) for (const kb of [1, 1.5, 2, 2.6, 0.75]) for (const kl of [1, 1.25, 1.6, 2, 2.6, 0.8]) {
      const fondo = atras * kb, fov = clamp(grados(2 * Math.atan(cuadro * h / 2 / (D + fondo))), 16, 42);
      const ty = Math.tan(rad(fov) / 2), tx = ty * this.aspecto;
      const c = pb.clone().addScaledVector(u, -fondo).addScaledVector(n, s * fondo * tx * 1.25 * kl);
      const pos = new THREE.Vector3(c.x, Math.max(fb.y, fa.y - 0.15) + 0.06, c.y);
      const lado = ladoDe(e, pos);
      // `a`, de frente con la cara; de pie, también con el cuerpo (la cabeza va y viene). Sentado en la ronda, el cuerpo
      // mira a la mesa pero la cabeza va a quien le habla (`oyente`).
      const haciaA = hacia(pa, pos);
      if ((e.lado && lado !== e.lado) || anguloCara(a, haciaA) > rad(CARA + 10) || (a.levantado && Math.acos(clamp(haciaA.dot(frente(a)), -1, 1)) > rad(80))) continue;
      // La cara de `a` en el tercio del lado contrario a `b` y un poco arriba del centro.
      const f = V.a.subVectors(fa, pos), dist = f.length();
      f.divideScalar(dist);
      const der = V.b.crossVectors(f, ARRIBA).normalize(), sb = Math.sign(V.c.subVectors(fb, pos).dot(der)) || s;
      // Verticalmente, la cara un poco arriba del centro, salvo que así la coronilla no deje aire: entonces baja.
      const mira = fa.clone().addScaledVector(der, sb * dist * tx / 3);
      mira.y = Math.min(fa.y, Math.max(fa.y - dist * ty * 0.25, techoA - CORONA * 0.9 * dist * ty));
      // Lo más alto de la cabeza de `a`, en el cuadro con aire.
      if (alturaEnCuadro(pos, mira, fov, V.g.set(fa.x, techoA, fa.z)) > CORONA) continue;
      // Dónde caen en el cuadro: `b` asoma por su borde (su lado de adentro, en el cuadro) sin llegar a la cara de `a`.
      const fw = V.a.subVectors(mira, pos).normalize(), r = V.b.crossVectors(fw, ARRIBA).normalize();
      const x = (v: THREE.Vector3) => { const q = V.c.subVectors(v, pos); return q.dot(r) / (Math.max(0.01, q.dot(fw)) * tx); };
      const zb = V.d.subVectors(fb, pos).dot(fw);
      if (zb < 0.75) continue;
      // Medio ancho de `b` a la altura de la cara: la cabeza y el hombro (de pie, el alto no lo hace más ancho).
      const adentro = x(fb) * sb - clamp(0.32 * hb, 0.18, 0.25) / (zb * tx);
      // Si `b` no asoma, queda un tres cuartos de `a` desde el lado de `b` (vale, pero se prefiere que asome). Si asoma,
      // su hombro entra a lo sumo un cuarto del ancho (su borde de adentro, a la mitad del medio cuadro): se ve un
      // hombro, no una nuca.
      const asoma = adentro <= 0.95;
      if (adentro < x(fa) * sb + 0.15 || adentro < 0.5) continue;
      // La cara y la boca de un lado y del otro, sin nada delante: ni un mueble, ni el brazo o lo que tenga en la mano
      // quien da el hombro (`contra`: con sus mallas, no con un cilindro). Más de frente, mejor.
      const boca = fa.clone().setY(fa.y - h * 0.07), lat = new THREE.Vector3(-haciaA.y, 0, haciaA.x).multiplyScalar(h * 0.15);
      tomas.push({ pos, mira, fov, puntos: Math.abs(kb - 1) * 15 + Math.abs(kl - 1) * 25 + (asoma ? 0 : 30) + (centro && lado !== centro ? 25 : 0) + grados(anguloCara(a, haciaA)) * 0.6, ve: [fa, boca.clone().add(lat), boca.sub(lat)], ignora: [a, b], mesa: 0.34, limpio: 0.1, contra: [b] });
    }
    return this.primera(tomas);
  }

  /**
   * Plano de dos o de tres (con el objeto del juego, si juegan): la cámara rodea el grupo desde hacia donde miran y
   * se queda con el ángulo que mejor les ve las caras. Nadie de espaldas: cada uno a lo sumo de perfil y el más
   * cercano a la cámara, bastante de frente (en un juego, de perfil: frente a una máquina, de frente no hay lugar).
   * La distancia es la que hace entrar a todos. En pareja, respeta el eje.
   */
  private conjunto(ms: Personaje3D[], objeto?: THREE.Vector2): Toma | null {
    const caras = ms.map(m => cara(m)), pisos = ms.map(enPiso);
    const h = ms.reduce((s, m) => s + alto(m), 0) / ms.length, yCaras = caras.reduce((s, c) => s + c.y, 0) / caras.length;
    const puntos = caras.slice();
    // El objeto del juego, a lo sumo un poco más alto que las caras (contra una pared, el rayo pega arriba de todo).
    if (objeto) puntos.push(new THREE.Vector3(objeto.x, clamp(this.altura(objeto) - 0.12, 0.35, yCaras + 0.3), objeto.y));
    // La mira, entre las caras y (con la mitad del peso) el objeto: el juego entra sin alejar la cámara de la gente.
    const mira = caras.reduce((s, c) => s.add(c), new THREE.Vector3());
    if (objeto) mira.addScaledVector(puntos[puntos.length - 1], 0.5);
    mira.divideScalar(caras.length + (objeto ? 0.5 : 0));
    mira.y = Math.min(mira.y, yCaras) - h * 0.1;
    // Lo más alto de cada cabeza: con aire para el globo arriba (ver `AIRE`).
    const coronas = ms.map((m, i) => new THREE.Vector3(caras[i].x, techo(m), caras[i].z));
    // Desde hacia donde miran; en pareja, de costado a la línea entre los dos (del lado al que miran o, si se miran
    // entre ellos, del lado del centro de la sala).
    const miran = ms.reduce((s, m) => s.add(mirada(m)), new THREE.Vector2());
    let base = miran.length() > 0.4 * ms.length ? miran.clone().normalize() : enPiso3(mira).negate().normalize();
    if (ms.length === 2) {
      const ab = pisos[1].clone().sub(pisos[0]), perp = new THREE.Vector2(-ab.y, ab.x).normalize();
      if (perp.dot(miran.length() > 0.4 * ms.length ? miran : enPiso3(mira).negate()) < 0) perp.negate();
      if (perp.lengthSq() > 0.5) base = perp;
    }
    if (base.lengthSq() < 0.5) base.set(0, 1);
    const e = ms.length === 2 ? this.eje(ms[0], ms[1]) : null, centro = e && !e.lado ? ladoDe(e, CERO) : 0;
    const tomas: Candidata[] = [];
    const angulos = (pos: THREE.Vector3) => pisos.map((p, i) => {
      // Lo que cuenta es lo peor entre la cara y el cuerpo (el cuerpo, con 15° de tolerancia): una cara que se gira
      // hacia la cámara no salva una espalda.
      const d = hacia(p, pos);
      return Math.max(anguloCara(ms[i], d), Math.acos(clamp(d.dot(frente(ms[i])), -1, 1)) - rad(15));
    });
    const distancias = (pos: THREE.Vector3) => pisos.map(p => Math.hypot(pos.x - p.x, pos.z - p.y));
    // En un juego contra una pared (los dardos), también un poco por detrás de la línea de los jugadores; de a tres,
    // la vuelta entera (ver abajo).
    const giros = [0, 20, -20, 40, -40, 60, -60, 85, -85, ...(objeto ? [100, -100] : []), ...(ms.length > 2 ? [110, -110, 135, -135, 160, -160, 180] : [])];
    for (const g of giros) for (const fov of [40, 50]) {
      const dir = base.clone().rotateAround(CERO, rad(g));
      const ty = Math.tan(rad(fov) / 2), tx = ty * this.aspecto;
      // La distancia mínima que hace entrar a `pts` en el cuadro, con la cámara mirando a `m` desde `dir`.
      const colocar = (pts: THREE.Vector3[], m: THREE.Vector3, cor: THREE.Vector3[]) => {
        const fw = V.a.set(-dir.x, 0, -dir.y), der = V.b.set(dir.y, 0, -dir.x);
        let d = 1.7;
        for (const c of pts) {
          const q = V.c.subVectors(c, m), z = q.dot(fw);
          d = Math.max(d, (Math.abs(q.dot(der)) + h * 0.3) / (0.75 * tx) - z, (Math.abs(q.y) + h * 0.35) / (0.7 * ty) - z);
        }
        for (const c of cor) { const q = V.c.subVectors(c, m); d = Math.max(d, q.y / (AIRE * 0.9 * ty) - q.dot(fw)); }
        return new THREE.Vector3(m.x + dir.x * d, yCaras + h * 0.35, m.z + dir.y * d);
      };
      let pos = colocar(puntos, mira, coronas), cor = coronas, ang = angulos(pos), mi = mira, ve = caras, extra = 0, espaldas: Personaje3D | null = null;
      // De a tres, alguien siempre queda de costado: el más lejano (al fondo, no en primer término) puede quedar de
      // tres cuartos de espaldas.
      let dist = distancias(pos), cerca = dist.indexOf(Math.min(...dist));
      const lejos = dist.indexOf(Math.max(...dist)), tope = (i: number) => (ms.length > 2 && i === lejos ? rad(140) : objeto ? rad(115) : PERFIL);
      let vale = ang[cerca] <= (objeto ? rad(100) : CERCANO) && ang.every((x, i) => x <= tope(i));
      if (!vale && ms.length > 2) {
        // De a tres, mirándose en ronda, uno siempre queda de espaldas y es el más cercano: los otros dos de frente y él
        // apenas a un costado (no en el medio), como por encima del hombro (a lo sumo un 15 % del cuadro).
        const x = ang.indexOf(Math.max(...ang)), resto = [0, 1, 2].filter(i => i !== x);
        mi = resto.reduce((v, i) => v.add(caras[i]), new THREE.Vector3()).divideScalar(2);
        mi.y -= h * 0.2;
        // Más lejos o más alta (mirando por encima de su cabeza), el de espaldas tapa menos y no se cruza delante de las
        // caras: prueba hasta 2,4 veces la distancia justa y hasta 1,6 altos más arriba. A un costado puede tapar hasta un
        // 15 %; en el medio, casi nada (un 4 %).
        cor = resto.map(i => coronas[i]);
        const justa = colocar([...resto.map(i => caras[i]), ...(objeto ? [puntos[3]] : [])], mi, cor);
        busca: for (const alza of [0, 0.9, 1.6]) for (const k of [1, 1.4, 1.8, 2.4]) {
          pos = new THREE.Vector3(mi.x + (justa.x - mi.x) * k, justa.y + alza * h, mi.z + (justa.z - mi.z) * k);
          ang = angulos(pos);
          dist = distancias(pos);
          cerca = resto.reduce((a, i) => (dist[i] < dist[a] ? i : a));
          const f = new THREE.Vector3().subVectors(mi, pos).normalize(), der = new THREE.Vector3().crossVectors(f, ARRIBA).normalize();
          const o = ocupa(ms[x], pos, f, der, new THREE.Vector3().crossVectors(der, f), tx, ty);
          vale = ang[cerca] <= CERCANO && resto.every(i => ang[i] <= PERFIL) && (o.parte <= 0.04 || (o.parte <= ESTORBO && Math.abs(o.cx) >= 0.5));
          extra = 20 + alza * 15 + (k - 1) * 10;
          if (vale) break busca;
        }
        ve = resto.map(i => caras[i]);
        espaldas = ms[x]; // el de espaldas puede estar en el cuadro, pero no tapar las caras de los otros dos
        ang = resto.map(i => ang[i]);
      }
      if (!vale || cor.some(c => alturaEnCuadro(pos, mi, fov, c) > AIRE + 0.04)) continue;
      // Nadie chico: cada uno ocupa al menos un 28 % del alto del cuadro.
      if (ms.some((m, i) => m !== espaldas && alto(m) / (2 * ty * Math.max(0.5, pos.distanceTo(caras[i]))) < 0.28)) continue;
      const lado = e ? ladoDe(e, pos) : 0;
      if (e?.lado && lado !== e.lado) continue;
      const prom = grados(ang.reduce((s, x) => s + x, 0) / ang.length);
      // Lo que hay delante (una mesa, una fuente) hasta la cara del más lejano, a lo sumo un tercio del cuadro: nadie
      // queda detrás de algo grande (`despejada` mide hasta `ve[0]`, el más lejano).
      const lejano = [...ve].sort((x, y) => y.distanceToSquared(pos) - x.distanceToSquared(pos));
      tomas.push({ pos, mira: mi, fov, puntos: prom + Math.abs(g) * 0.25 + (fov - 40) * 0.6 + extra + (centro && lado !== centro ? 15 : 0), ve: lejano, ignora: ms, tapan: espaldas ? [espaldas] : [], mesa: 0.34 });
    }
    return this.primera(tomas);
  }

  /**
   * Quien camina, desde adelante: la cámara empieza junto a adonde va (el objeto o, de vuelta, su asiento), corrida a
   * un costado, y lo ve venir. Después lo acompaña (ver `acompanar`).
   */
  private seguir(m: Personaje3D): Toma | null {
    const w = enPiso(m), f = cara(m);
    const destino = m.etapa === 'volver' && m.lugar ? new THREE.Vector2(m.lugar.pos.x, m.lugar.pos.z) : m.destino?.clone() ?? w.clone().addScaledVector(m.rumbo, 2);
    const u = w.clone().sub(destino);
    if (u.length() < 0.8) u.copy(m.rumbo);
    u.normalize();
    const tomas: Candidata[] = [];
    for (const g of [35, -35, 55, -55, 75, -75]) for (const d of [2.5, 1.9, 3.1]) {
      const c = destino.clone().addScaledVector(u.clone().rotateAround(CERO, rad(g)), d);
      const pos = new THREE.Vector3(c.x, 1.45, c.y);
      const h = c.clone().sub(w).normalize();
      // Lo ve venir: la cámara, a lo sumo a 70° de hacia donde camina.
      if (m.rumbo.lengthSq() > 0.1 && h.angleTo(m.rumbo) > rad(70)) continue;
      tomas.push({ pos, mira: f.clone(), fov: this.zoom(m, pos), puntos: Math.abs(g) + Math.abs(d - 2.5) * 30, ve: [f], ignora: [m], limpio: 0.15, mesa: 0.34 });
    }
    // También adelante, hacia donde camina ahora (el camino rodea muebles: no siempre va derecho al destino).
    if (m.rumbo.lengthSq() > 0.1) for (const g of [20, -20, 40, -40]) for (const d of [2.6, 3.4]) {
      const c = w.clone().addScaledVector(m.rumbo.clone().rotateAround(CERO, rad(g)), d), pos = new THREE.Vector3(c.x, 1.45, c.y);
      tomas.push({ pos, mira: f.clone(), fov: this.zoom(m, pos), puntos: 40 + Math.abs(g) + Math.abs(d - 2.6) * 20, ve: [f], ignora: [m], limpio: 0.15, mesa: 0.34 });
    }
    return this.primera(tomas);
  }

  /**
   * Travelling: la cámara se queda quieta mientras quien camina viene de lejos; cuando se acerca a menos de 2,1 m,
   * retrocede, y cuando dobla, la rodea hasta volver a unos 40° de su frente (a lo sumo 1,5 m/s). Cada 0,3 s prueba
   * con `sirve` adónde quiere ir; si no puede, se queda y solo panea.
   */
  private acompanar(p: Plano, m: Personaje3D, t: number, dt: number) {
    const w = enPiso(m), r0 = new THREE.Vector2(p.base.x - w.x, p.base.z - w.y);
    if (!this.paseo) {
      const rumbo = (m.rumbo.lengthSq() > 0.1 ? m.rumbo : frente(m)).clone();
      this.paseo = { meta: p.base.clone(), prueba: t, rumbo, lado: Math.sign(cruz(rumbo, r0)) || 1 };
    }
    const s = this.paseo;
    if (m.rumbo.lengthSq() > 0.1) s.rumbo.lerp(m.rumbo, 1 - Math.exp(-dt * 1.2)).normalize();
    if (t >= s.prueba) {
      s.prueba = t + 0.3;
      const r = Math.max(2.1, r0.length()), actual = Math.atan2(r0.x, r0.y);
      const ideal = Math.atan2(s.rumbo.x, s.rumbo.y) - s.lado * rad(40);
      const dif = Math.atan2(Math.sin(ideal - actual), Math.cos(ideal - actual)), paso = Math.min(rad(12), 0.45 / r);
      const b = actual + clamp(dif, -paso, paso), f = cara(m);
      const c = new THREE.Vector3(w.x + Math.sin(b) * r, p.base.y, w.y + Math.cos(b) * r);
      this.prepararCorte();
      // Con la misma regla que al cortar: nadie grande delante y la mesa a lo sumo un tercio.
      if (this.sirve(c, f, p.fov, [f], [m], [], 0.15) && this.despejada({ pos: c, mira: f, fov: p.fov, ve: [f], ignora: [m], puntos: 0, mesa: 0.34 })) s.meta.copy(c);
    }
    p.base.lerp(s.meta, 1 - Math.exp(-dt * 1.6));
  }

  /** Campo del seguimiento: quien camina ocupa más o menos la mitad del alto del cuadro. */
  private zoom(m: Personaje3D, pos: THREE.Vector3) {
    const d = Math.max(0.8, pos.distanceTo(cara(m, V.b)));
    return clamp(grados(2 * Math.atan(2.4 * alto(m) / 2 / d)), 20, 46);
  }

  /** Alto de la tapa de lo que haya en (x, z): un rayo hacia abajo desde arriba de la sala. */
  private altura(objeto: THREE.Vector2) {
    this.rayo.set(V.a.set(objeto.x, 3.2, objeto.y), V.b.set(0, -1, 0));
    this.rayo.near = 0; this.rayo.far = 3.2;
    return this.rayo.intersectObjects(this.solidos(V.a, V.b, 3.2), false)[0]?.point.y ?? 1;
  }

  /**
   * Plano detalle: el objeto que alguien usa y sus manos, de cerca y bastante de costado. La mira, entre la tapa del
   * objeto y el pecho de quien lo usa. Quien lo usa entra en el cuadro, pero ni pegado a la lente ni tapando el objeto.
   */
  private detalle(m: Personaje3D, objeto: THREE.Vector2): Toma | null {
    // La tapa, a lo sumo un poco más alta que su cara (colgado de una pared, el rayo pega arriba de todo).
    const f = cara(m), tope = Math.min(this.altura(objeto), f.y + 0.35), pecho = f.clone().lerp(m.grupo.position, 0.45);
    const blanco = new THREE.Vector3(objeto.x, Math.max(0.35, tope - 0.12), objeto.y).lerp(pecho, 0.35);
    // Lo que se prueba con el rayo: justo encima de su tapa (el centro queda dentro del objeto).
    const encima = new THREE.Vector3(objeto.x, tope + 0.05, objeto.y);
    const u = enPiso(m).sub(objeto);
    if (u.lengthSq() < 0.01) u.copy(frente(m)).negate();
    u.normalize();
    const tomas: Candidata[] = [];
    for (const g of [60, -60, 45, -45, 75, -75, 30, -30]) for (const d of [1.3, 1.6, 1]) {
      const c = objeto.clone().addScaledVector(u.clone().rotateAround(CERO, rad(g)), d);
      const pos = new THREE.Vector3(c.x, blanco.y + 0.3, c.y);
      // Sin bajar paredes: lo colgado de una pared baja se esconde con ella.
      if (this.sala?.paredes.some(p => paredTapa(p.normal, pos))) continue;
      // Quien lo usa, con la cara en el cuadro, lejos de la lente (ver `pegado`) y sin tapar el objeto (si no, el plano queda
      // en un estante o una pared sin nadie).
      if (Math.hypot(pos.x - m.grupo.position.x, pos.z - m.grupo.position.z) < 0.9 + radio(m)) continue;
      tomas.push({ pos, mira: blanco, fov: 40, puntos: Math.abs(Math.abs(g) - 60) + Math.abs(d - 1.3) * 40, ve: [encima], ignora: [m], tapan: [m], dentro: [f] });
    }
    return this.primera(tomas);
  }

  /** Las mallas sólidas de la sala, con la pared de la que cuelgan (las que bajan no tapan). */
  private prepararMallas() {
    if (this.salaMallas === this.sala) return;
    this.salaMallas = this.sala;
    this.mallas = [];
    if (!this.sala) return;
    const paredes = new Map(this.sala.paredes.map(p => [p.grupo as THREE.Object3D, p]));
    const visitar = (o: THREE.Object3D, pared: Sala['paredes'][number] | null) => {
      const pa = paredes.get(o) ?? pared;
      // Solo la capa 0 (lo que tiene volumen) y nada transparente (vidrios, conos de luz).
      if (o instanceof THREE.Mesh && o.layers.mask === 1 && ![o.material].flat().some((x: THREE.Material) => x.transparent && x.opacity < 0.6)) {
        // Las esferas y cajas de cada malla, ya (el rayo las calcula la primera vez, en medio de un corte).
        o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere();
        o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
        this.mallas.push({ o, pared: pa });
      }
      for (const c of o.children) visitar(c, pa);
    };
    visitar(this.sala.grupo, null);
  }

  /**
   * Arma `piezas`, una vez por corte: las mallas visibles con su esfera en el mundo, y las de todas las paredes
   * (que tapan o no según desde dónde se mire). Así cada prueba de `sirve` no recorre la sala entera.
   */
  private prepararCorte() {
    sello++;
    this.prepararMallas();
    const visible = (o: THREE.Object3D | null): boolean => !o || (o.visible && visible(o.parent));
    this.piezas = this.mallas.filter(x => x.pared || visible(x.o)).map(({ o, pared }) => {
      const s = o.geometry.boundingSphere!;
      return { o, pared, c: s.center.clone().applyMatrix4(o.matrixWorld), r: s.radius * o.matrixWorld.getMaxScaleOnAxis() };
    });
  }

  /**
   * Lo que puede tapar el tramo de `pos` hacia `dir` (normalizada) de largo `largo`: las mallas cuya esfera toca el
   * tramo y las de las paredes que no bajan con la cámara en `pos`.
   */
  private solidos(pos: THREE.Vector3, dir: THREE.Vector3, largo: number) {
    const lista: THREE.Mesh[] = [], q = this.q;
    for (const x of this.piezas) {
      if (x.pared) { if (!paredTapa(x.pared.normal, pos)) lista.push(x.o); continue; }
      q.subVectors(x.c, pos);
      const k = clamp(q.dot(dir), 0, largo);
      if (q.addScaledVector(dir, -k).lengthSq() < x.r * x.r) lista.push(x.o);
    }
    return lista;
  }

  /**
   * ¿Sirve la cámara en `pos` mirando a `mira`? Dentro de la sala, sin personajes pegados a la lente (salvo `ignora`),
   * sin nada sólido cerca en el borde del cuadro (lo cortaría el plano cercano) y viendo cada punto de `ve` (salvo
   * los últimos 15 cm, dentro de la cabeza) sin que lo tape un mueble ni otro personaje (ni los de `tapan`).
   */
  private sirve(pos: THREE.Vector3, mira: THREE.Vector3, fov: number, ve: THREE.Vector3[], ignora: Personaje3D[], tapan: Personaje3D[] = [], limpio = Infinity) {
    if (Math.abs(pos.x) > BORDE || Math.abs(pos.z) > BORDE || pos.y < 0.35) return false;
    const f = V.a.subVectors(mira, pos).normalize(), der = V.b.crossVectors(f, ARRIBA).normalize(), arr = V.c.crossVectors(der, f);
    const ty = Math.tan(rad(fov) / 2), tx = ty * this.aspecto;
    // Ningún otro personaje a menos de 1,5 m (más su radio) dentro del cuadro: taparía media pantalla, borroso de tan
    // cerca. Los anchos, como el ogro o la tele, cuentan con su tamaño.
    const otros = this.todos.filter(m => !ignora.includes(m));
    for (const m of otros) {
      const rm = radio(m);
      for (const k of [0, 0.5, 1]) {
        const q = V.d.copy(m.grupo.position).lerp(m.cima(V.e), k).sub(pos), z = q.dot(f);
        if (z > -0.3 && z < 1.5 + rm && Math.abs(q.dot(der)) < (Math.max(z, 0) * tx + rm + 0.1) && Math.abs(q.dot(arr)) < (Math.max(z, 0) * ty + 0.3)) return false;
      }
    }
    // Nadie de espaldas en primer término (más cerca que lo que se encuadra) tapando más del 15 % del cuadro, ni nadie
    // (mire adonde mire) más de `limpio`.
    const zs = ve.length ? Math.min(...ve.map(v => O.a.subVectors(v, pos).dot(f))) : Infinity;
    for (const m of otros) {
      const o = ocupa(m, pos, f, der, arr, tx, ty);
      if (o.z < zs && (o.parte > limpio || (o.parte > ESTORBO && deEspaldas(m, pos)))) return false;
    }
    // El borde del cuadro (esquinas y medios de cada lado), hasta un poco más allá del plano cercano: las mallas
    // cuya esfera llega a esa distancia de la cámara.
    const r = this.rayo, cerca: THREE.Mesh[] = [];
    r.near = 0; r.far = CERCA + 0.15;
    for (const x of this.piezas) if (x.pared ? !paredTapa(x.pared.normal, pos) : x.c.distanceToSquared(pos) < (r.far + x.r) ** 2) cerca.push(x.o);
    if (cerca.length) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      r.set(pos, V.d.copy(f).addScaledVector(der, sx * tx * 0.95).addScaledVector(arr, sy * ty * 0.95).normalize());
      if (r.intersectObjects(cerca, false).length) return false;
    }
    // Los demás personajes, como cilindros de su alto y un radio según su tamaño (los anchos, como la tele, tapan más).
    const cilindros = [...otros, ...tapan].map(m => ({ x: m.grupo.position.x - pos.x, z: m.grupo.position.z - pos.z, y0: m.grupo.position.y - 0.1, y1: m.cima(V.e).y + 0.08, r: radio(m) }));
    for (const v of ve) {
      const d = pos.distanceTo(v) - 0.15;
      if (d <= 0.05) continue;
      r.set(pos, V.d.subVectors(v, pos).normalize());
      r.far = d;
      if (r.intersectObjects(this.solidos(pos, V.d, d), false).length) return false;
      for (const c of cilindros) {
        const k = clamp((c.x * V.d.x + c.z * V.d.z) / Math.max(1e-6, V.d.x * V.d.x + V.d.z * V.d.z), 0, d);
        const y = pos.y + V.d.y * k;
        if (Math.hypot(c.x - V.d.x * k, c.z - V.d.z * k) < c.r && y > c.y0 && y < c.y1) return false;
      }
    }
    return true;
  }

  /** ¿Algún personaje en la mitad cercana del plano queda cortado por el borde del cuadro? (Plano general bajo.) */
  private cortaAlguien(x: Toma) {
    const f = V.a.subVectors(x.mira, x.pos), d = f.length();
    f.divideScalar(d);
    const der = V.b.crossVectors(f, ARRIBA).normalize(), arr = V.c.crossVectors(der, f), ty = Math.tan(rad(x.fov) / 2);
    return this.todos.some(m => { const o = ocupa(m, x.pos, f, der, arr, ty * this.aspecto, ty); return o.borde && o.z < d * 0.6; });
  }

  /**
   * ¿Quedó alguien pegado a la lente o estorbando? Otro personaje a menos de 1,1 m dentro del cuadro, quien se encuadra
   * a menos de 0,7 m (se levantó, caminó hacia la cámara), o alguien de espaldas más cerca que lo que se encuadra
   * tapando más del 15 % del cuadro (quien da el hombro, solo si se levanta): 1. En un plano de una persona,
   * alguien que se cruza delante tapando más del 20 %, mire adonde mire: 0,5 (quien pasa de largo no merece un corte
   * enseguida). Nada: 0.
   */
  private pegado(cam: THREE.PerspectiveCamera, p: Plano) {
    if (p.tipo === 'general' || p.tipo === 'entrada') return 0;
    let cruza = false;
    const f = cam.getWorldDirection(this.q2), der = this.q3.crossVectors(f, ARRIBA).normalize(), arr = this.q4.crossVectors(der, f);
    const ty = Math.tan(rad(cam.fov) / 2), tx = ty * cam.aspect;
    const zs = p.quienes.length ? centroCaras(p.quienes, this.q5).sub(cam.position).dot(f) : Infinity;
    const pegado = this.todos.some(m => {
      const del = p.quienes.includes(m);
      // Quien da el hombro está ahí a propósito (al cortar se mide su borde, ver `hombro`): solo estorba si se levanta.
      if (p.tipo === 'hombro' && m === p.otro) return m.caminando;
      if (!del && p.tipo !== 'detalle') {
        const o = ocupa(m, cam.position, f, der, arr, tx, ty);
        if (o.z < zs && o.parte > ESTORBO && deEspaldas(m, cam.position)) return true;
        if (DE_UNO.includes(p.tipo) && o.z < zs && o.parte > 0.2) cruza = true;
      }
      const limite = del ? 0.7 : 1.1, r = radio(m);
      return [0.2, 0.6, 1].some(k => {
        const q = V.f.copy(m.grupo.position).lerp(m.cima(V.g), k).sub(cam.position), z = q.dot(f);
        return z > 0 && z < limite + r && Math.abs(q.dot(der)) < z * tx + r && Math.abs(q.y) < z * ty + 0.3;
      });
    });
    return pegado ? 1 : cruza ? 0.5 : 0;
  }

  /**
   * Dónde va la cámara este cuadro: el paneo que sigue a quien se encuadra, el dolly lento de cada plano, el arco de
   * los planos de grupo, el travelling del seguimiento y la cámara en mano. Con movimiento reducido, nada de eso:
   * la cámara queda donde cortó y la mira salta.
   */
  private mover(cam: THREE.PerspectiveCamera, t: number, dt: number, mov: boolean) {
    const p = this.plano!, edad = t - p.desde, a = p.quienes[0];
    sello++; // los personajes se movieron: cajas nuevas para las pruebas de este cuadro
    // Lo que se encuadra se sigue con la mira (paneo); la cámara se queda donde está, salvo en el travelling.
    const mira = V.a;
    if (p.tipo === 'general' || p.tipo === 'entrada' || p.tipo === 'detalle') mira.copy(p.mira);
    else if (p.tipo === 'seguir') {
      mira.copy(cara(a, V.b)).y -= alto(a) * 0.2;
      const fov = this.zoom(a, p.base);
      p.fov = mov ? p.fov + (fov - p.fov) * (1 - Math.exp(-dt * 2)) : fov;
      if (mov) this.acompanar(p, a, t, dt);
    } else mira.copy(p.mira).add(centroCaras(p.quienes, V.b)).sub(p.caraInicio);
    // Planos de una persona: cuánto hace que la cámara le ve la espalda (o que quien camina pasa pegado a ella, o que
    // quien estaba quieto se puso a caminar: se va del plano).
    if (DE_UNO.includes(p.tipo)) {
      const dir = new THREE.Vector2(p.base.x - a.grupo.position.x, p.base.z - a.grupo.position.z), d = dir.length();
      const sale = p.tipo === 'seguir' ? d < 1.1 : a.caminando;
      // A quien camina se lo sigue por delante: de espaldas también si el cuerpo (no solo la cara) se aleja de la cámara.
      dir.normalize();
      const atras = anguloCara(a, dir) > ESPALDA || (p.tipo === 'seguir' && Math.acos(clamp(dir.dot(frente(a)), -1, 1)) > rad(120));
      p.espalda = atras || sale ? p.espalda + dt : 0;
    } else if (p.tipo === 'dos' || p.tipo === 'grupo' || p.tipo === 'oyentes') {
      // Planos de todos: el más cercano a la cámara se dio vuelta (de espaldas en primer término, más del 20 % del
      // cuadro; de a tres, el que queda de espaldas al borde está bien).
      const cerca = p.quienes.reduce((x, y) => (x.grupo.position.distanceToSquared(p.base) <= y.grupo.position.distanceToSquared(p.base) ? x : y));
      const f = cam.getWorldDirection(this.q3), der = this.q4.crossVectors(f, ARRIBA).normalize(), ty = Math.tan(rad(cam.fov) / 2);
      const o = ocupa(cerca, cam.position, f, der, this.q5.crossVectors(der, f), ty * cam.aspect, ty);
      const estorba = deEspaldas(cerca, p.base) && (o.parte > 0.2 || (o.parte > 0.06 && Math.abs(o.cx) < 0.4));
      p.espalda = estorba ? p.espalda + dt : 0;
    }
    // Recién cortado, la cámara todavía tiene la toma anterior: lo que se ve se mide desde el cuadro siguiente.
    const pega = edad > 0 ? this.pegado(cam, p) : 0;
    p.tapado = pega ? p.tapado + dt * pega : 0;
    // Ninguna cara de los del plano en el cuadro (se fueron, el objeto quedó solo): el plano está vacío.
    if (edad > 0 && p.tipo !== 'general' && p.tipo !== 'entrada') p.vacio = p.quienes.some(m => { const n = cara(m, this.q3).project(cam); return n.z < 1 && Math.abs(n.x) < 1 && Math.abs(n.y) < 1; }) ? 0 : p.vacio + dt;
    const pos = V.c.copy(p.base);
    if (mov && p.tipo === 'general') {
      // Deriva lenta alrededor de la sala.
      const az = Math.atan2(p.base.x, p.base.z) + edad * 0.012, r = Math.hypot(p.base.x, p.base.z);
      pos.set(Math.sin(az) * r, p.base.y, Math.cos(az) * r);
    } else if (mov && p.tipo === 'entrada') {
      // Desde más lejos y más alto, se acerca en 8 s girando un poco.
      const u = 1 - suave(Math.min(1, edad / 8)), az = Math.atan2(p.base.x, p.base.z) - u * 0.25, r = Math.hypot(p.base.x, p.base.z) * (1 + u * 0.35);
      pos.set(Math.sin(az) * r, p.base.y + u * 1.6, Math.cos(az) * r);
    } else if (mov && p.tipo === 'habla') {
      // De plano medio a primer plano, despacio, mientras habla.
      pos.lerp(mira, suave(clamp((edad - 2.2) / 4, 0, 1)) * p.acerca);
    } else if (mov) pos.lerp(mira, Math.min(edad * 0.01, p.acerca));
    // Arco lento alrededor del grupo.
    if (mov && p.arco) pos.sub(p.mira).applyAxisAngle(ARRIBA, p.arco * suave(Math.min(1, edad / 10))).add(p.mira);
    // La mira acompaña con retardo (reencuadre lento; al que camina, un poco más rápido); con movimiento reducido, salta.
    if (mov) this.vista.lerp(mira, 1 - Math.exp(-dt * (p.tipo === 'seguir' ? 3 : 1.8)));
    else this.vista.copy(mira);
    // Cámara en mano: un vaivén lento de unos milímetros y décimas de grado, de frecuencias que no se repiten.
    const k = mov ? EN_MANO[p.tipo] ?? 0 : 0;
    if (k) {
      pos.x += k * 0.009 * (Math.sin(t * 0.83 + 1.3) + 0.5 * Math.sin(t * 2.11 + 0.4));
      pos.y += k * 0.006 * (Math.sin(t * 1.07 + 2.2) + 0.4 * Math.sin(t * 2.63));
      pos.z += k * 0.009 * (Math.sin(t * 0.71 + 4.1) + 0.5 * Math.sin(t * 1.93 + 1.7));
    }
    cam.position.copy(pos);
    cam.lookAt(this.vista);
    if (k) cam.rotateZ(k * 0.004 * Math.sin(t * 0.61 + 0.8));
    cam.fov = p.fov;
    cam.aspect = this.aspecto;
    this.foco = pos.distanceTo(this.vista);
    // La posición ya tiene la vista libre (ver `sirve`): el plano cercano no corta nada.
    cam.near = p.tipo === 'general' || p.tipo === 'entrada' ? 0.1 : CERCA;
    cam.far = 40;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
