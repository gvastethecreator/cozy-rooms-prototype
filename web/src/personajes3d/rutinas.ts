// Rutinas de los personajes 3D cuando no hablan: acciones sentados y, cada tanto, levantarse, caminar a un punto
// de interés de la sala, hacer algo ahí y volver; de a dos, ir a un juego o a charlar; al terminar un turno ajeno,
// reaccionar; al cruzarse, saludarse con la cabeza. A una charla de pie se puede sumar un tercero; uno puede ir a
// sentarse un rato al lado de otro (un lugar libre del sofá) y charlar o mostrarle el celular. Este módulo decide
// quién y cuándo; `Personaje3D` lo ejecuta.
//
// Qué hace cada uno sale de su semilla (el id) y del reloj, en ventanas fijas: dos personas que miran la misma
// sala ven más o menos lo mismo. Con `?rutinas=rapido`, todo pasa mucho más seguido (para revisar).
import * as THREE from 'three';
import type { AccionDePie, Interes, Lugar, Sala } from '../salas';
import { ACCIONES, PINGPONG, POOL, SENTADAS, type Accion, type Objeto, type Reaccion, type Sentada } from './acciones';
import type { Estado, Gesto } from './animacion';
import type { Personaje3D } from './index';

// ---------------------------------------------------------------- grilla del piso

const CELDA = 0.1, N = 100, MIN = -5;
/** Lo que hay entre estas alturas estorba el paso; las alfombras y las lámparas colgantes, no. */
const Y0 = 0.05, Y1 = 1.35;
/** Radio del cuerpo: cuánto se agranda cada obstáculo. */
const RADIO = 0.25;

const idx = (cx: number, cz: number) => (cx < 0 || cz < 0 || cx >= N || cz >= N ? -1 : cz * N + cx);
const centro = (i: number) => new THREE.Vector2(MIN + (i % N + 0.5) * CELDA, MIN + (Math.floor(i / N) + 0.5) * CELDA);
const celda = (x: number, z: number) => idx(Math.floor((x - MIN) / CELDA), Math.floor((z - MIN) / CELDA));

/** Recorta el triángulo a la franja de alturas y devuelve el polígono en el piso (x, z), o vacío. */
function recortar(t: THREE.Vector3[]): number[] {
  let p = t;
  for (const [y, arriba] of [[Y0, true], [Y1, false]] as const) {
    const q: THREE.Vector3[] = [], dentro = (v: THREE.Vector3) => (arriba ? v.y >= y : v.y <= y);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (dentro(a)) q.push(a);
      if (dentro(a) !== dentro(b)) q.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)));
    });
    p = q;
    if (!p.length) return [];
  }
  return p.flatMap(v => [v.x, v.z]);
}

/** Distancia de un punto a un polígono convexo en el piso (0 adentro). */
function distancia(px: number, pz: number, q: number[]) {
  const n = q.length / 2;
  let d = Infinity, signo = 0, dentro = n > 2;
  for (let i = 0; i < n; i++) {
    const ax = q[i * 2], az = q[i * 2 + 1], bx = q[(i + 1) % n * 2], bz = q[(i + 1) % n * 2 + 1];
    const ex = bx - ax, ez = bz - az, l = ex * ex + ez * ez;
    const k = l > 1e-12 ? Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / l)) : 0;
    d = Math.min(d, Math.hypot(px - ax - ex * k, pz - az - ez * k));
    const c = ex * (pz - az) - ez * (px - ax);
    if (Math.abs(c) > 1e-12) { if (!signo) signo = Math.sign(c); else if (Math.sign(c) !== signo) dentro = false; }
  }
  return dentro && signo ? 0 : d;
}

/**
 * Celdas libres del piso. Sale de la geometría de la sala: cada triángulo entre Y0 e Y1 marca las celdas que
 * pisa, cada marca se agranda el radio del cuerpo y queda solo la zona libre más grande (la boca de la chimenea o
 * el hueco detrás de un sofá no cuentan). Las paredes cuentan levantadas aunque estén bajas.
 * Se arma de a poco (`avanzar`), unos milisegundos por cuadro.
 */
export class Grilla {
  readonly libre = new Uint8Array(N * N);
  /** Lo que ocupan los muebles, sin agrandar. */
  private duro = new Uint8Array(N * N);
  /** Dónde quedan las rodillas de cada asiento. */
  private piernas: THREE.Vector2[] = [];
  ms = 0;
  private armado: Generator<void, void> | null;

  constructor(sala: Sala) { this.armado = this.armar(sala); }

  get lista() { return !this.armado; }

  /** Sigue armando hasta `presupuesto` ms; true cuando está lista. */
  avanzar(presupuesto = Infinity) {
    if (!this.armado) return true;
    const t0 = performance.now();
    while (this.armado && performance.now() - t0 < presupuesto) if (this.armado.next().done) this.armado = null;
    this.ms += performance.now() - t0;
    return !this.armado;
  }

  private *armar(sala: Sala): Generator<void, void> {
    const duro = this.duro, caja = new THREE.Box3(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // Lo colgado de una pared baja se mide como si la pared estuviera levantada: la escala en y de su matriz
    // actual (la del último dibujo) se deshace. Se calcula en cada malla porque la pared baja mientras se arma.
    const paredes = new Set<THREE.Object3D>(sala.paredes.map(p => p.grupo));
    const matriz = new THREE.Matrix4(), k = new THREE.Matrix4(), col = new THREE.Vector3();
    const levantada = (o: THREE.Object3D) => {
      matriz.copy(o.matrixWorld);
      for (let a: THREE.Object3D | null = o; a; a = a.parent) if (paredes.has(a)) {
        const w = a.matrixWorld, sy = col.setFromMatrixColumn(w, 1).length();
        if (Math.abs(sy - 1) > 1e-4) matriz.premultiply(k.copy(w).multiply(new THREE.Matrix4().makeScale(1, 1 / sy, 1)).multiply(w.clone().invert()));
        break;
      }
      return matriz;
    };
    const marcar = (q: number[]) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
      const cx0 = Math.max(0, Math.floor((x0 - MIN) / CELDA)), cx1 = Math.min(N - 1, Math.floor((x1 - MIN) / CELDA));
      const cz0 = Math.max(0, Math.floor((z0 - MIN) / CELDA)), cz1 = Math.min(N - 1, Math.floor((z1 - MIN) / CELDA));
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const i = cz * N + cx;
        if (duro[i]) continue;
        // Una pieza chica cae entera en sus celdas; una grande, solo donde de verdad está.
        if ((cx1 - cx0 < 2 && cz1 - cz0 < 2) || distancia(MIN + (cx + 0.5) * CELDA, MIN + (cz + 0.5) * CELDA, q) <= CELDA * 0.71) duro[i] = 1;
      }
    };
    const mallas: THREE.Mesh[] = [];
    sala.grupo.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.layers.mask & 1) mallas.push(o); });
    let hechos = 0;
    for (const o of mallas) {
      levantada(o);
      const g = o.geometry as THREE.BufferGeometry;
      if (!g.boundingBox) g.computeBoundingBox();
      caja.copy(g.boundingBox!).applyMatrix4(matriz);
      if (caja.max.y < Y0 || caja.min.y > Y1) continue;
      const pos = g.attributes.position, ind = g.index, n = ind ? ind.count : pos.count;
      for (let k = 0; k < n; k += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, ind ? ind.getX(k + j) : k + j).applyMatrix4(matriz);
        const q = recortar(v);
        if (q.length) marcar(q);
        if (++hechos % 1500 === 0) yield;
      }
    }
    const r = Math.ceil(RADIO / CELDA), vecinos: number[][] = [];
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.hypot(dx, dz) * CELDA <= RADIO) vecinos.push([dx, dz]);
    const libre = new Uint8Array(N * N).fill(1);
    for (let i = 0; i < N * N; i++) if (duro[i]) for (const [dx, dz] of vecinos) { const j = idx(i % N + dx, Math.floor(i / N) + dz); if (j >= 0) libre[j] = 0; }
    // Las piernas de quien está sentado: nadie pasa por delante de un asiento, pegado a las rodillas.
    this.piernas = sala.asientos.map(l => new THREE.Vector2(l.pos.x + l.mira.x * 0.3, l.pos.z + l.mira.y * 0.3));
    for (const p of this.piernas) for (let i = 0; i < N * N; i++) if (centro(i).distanceTo(p) <= 0.25 + RADIO) libre[i] = 0;
    yield;
    // Zonas libres conectadas: se queda la más grande.
    const zona = new Int32Array(N * N).fill(-1), tamanos: number[] = [];
    for (let i = 0; i < N * N; i++) {
      if (!libre[i] || zona[i] >= 0) continue;
      const z = tamanos.length, pila = [i];
      zona[i] = z; tamanos.push(0);
      while (pila.length) {
        const c = pila.pop()!;
        tamanos[z]++;
        for (const j of [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N]) if (j >= 0 && j < N * N && libre[j] && zona[j] < 0) { zona[j] = z; pila.push(j); }
      }
    }
    const mayor = tamanos.indexOf(Math.max(...tamanos));
    for (let i = 0; i < N * N; i++) this.libre[i] = zona[i] === mayor ? 1 : 0;
  }

  /**
   * Por dónde salir del asiento: la celda libre más cercana a `pie` (el borde del asiento) a la que se llega en
   * línea recta sin cruzar muebles y sin pasar por detrás del centro del asiento (ni el respaldo ni el banquito).
   * La silla propia (hasta 0,65 del centro) no cuenta como mueble; las rodillas de los vecinos, sí.
   */
  salida(pie: THREE.Vector2, asiento: THREE.Vector2, mira: THREE.Vector2) {
    const c = new THREE.Vector2(), opciones: [number, THREE.Vector2][] = [];
    const vecinos = this.piernas.filter(p => p.distanceTo(asiento) > 0.5);
    for (let i = 0; i < N * N; i++) if (this.libre[i] && centro(i).distanceTo(pie) <= 1.3) opciones.push([centro(i).distanceTo(pie), centro(i)]);
    opciones.sort((a, b) => a[0] - b[0]);
    return opciones.find(([d, o]) => {
      const n = Math.ceil(d / (CELDA * 0.5));
      for (let k = 1; k <= n; k++) {
        c.lerpVectors(pie, o, k / n);
        const i = celda(c.x, c.y);
        if (i < 0 || c.clone().sub(asiento).dot(mira) < -0.15 || (this.duro[i] && c.distanceTo(asiento) > 0.65) || vecinos.some(p => p.distanceTo(c) < 0.45)) return false;
      }
      return true;
    })?.[1] ?? null;
  }

  /** La celda libre más cercana a (x, z) que cumpla `vale`, hasta `lejos` de distancia. */
  cercana(x: number, z: number, lejos = 2, vale: (c: THREE.Vector2) => boolean = () => true): THREE.Vector2 | null {
    let mejor: THREE.Vector2 | null = null, d = lejos;
    const r = Math.ceil(lejos / CELDA), c0 = Math.floor((x - MIN) / CELDA), z0 = Math.floor((z - MIN) / CELDA);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const i = idx(c0 + dx, z0 + dz);
      if (i < 0 || !this.libre[i]) continue;
      const c = centro(i), e = Math.hypot(c.x - x, c.y - z);
      if (e < d && vale(c)) { d = e; mejor = c; }
    }
    return mejor;
  }

  /** Celdas con muebles, sin agrandar, como texto (para revisar). */
  get muebles() { return Array.from(this.duro).join(''); }

  libreEn(v: THREE.Vector2) { const i = celda(v.x, v.y); return i >= 0 && this.libre[i] === 1; }

  private paso(i: number, bloqueo?: (c: THREE.Vector2) => boolean) { return i >= 0 && this.libre[i] === 1 && !(bloqueo && bloqueo(centro(i))); }

  /** Línea libre entre dos puntos (muestras cada media celda). */
  private vista(a: THREE.Vector2, b: THREE.Vector2, bloqueo?: (c: THREE.Vector2) => boolean) {
    const n = Math.ceil(a.distanceTo(b) / (CELDA * 0.5)), p = new THREE.Vector2();
    for (let k = 1; k < n; k++) if (!this.paso(celda(p.lerpVectors(a, b, k / n).x, p.y), bloqueo)) return false;
    return true;
  }

  /** A* en ocho direcciones y después los tramos rectos más largos posibles. Null si no hay camino. */
  camino(a: THREE.Vector2, b: THREE.Vector2, bloqueo?: (c: THREE.Vector2) => boolean): THREE.Vector2[] | null {
    const ini = celda(a.x, a.y), fin = celda(b.x, b.y);
    if (!this.paso(ini, bloqueo) || !this.paso(fin, bloqueo)) return null;
    const g = new Float32Array(N * N).fill(Infinity), de = new Int32Array(N * N).fill(-1), cerrado = new Uint8Array(N * N);
    const fx = fin % N, fz = Math.floor(fin / N);
    const h = (i: number) => { const dx = Math.abs(i % N - fx), dz = Math.abs(Math.floor(i / N) - fz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const monton: [number, number][] = [[h(ini), ini]];
    const subir = (e: [number, number]) => { monton.push(e); let k = monton.length - 1; while (k) { const p = (k - 1) >> 1; if (monton[p][0] <= monton[k][0]) break; [monton[p], monton[k]] = [monton[k], monton[p]]; k = p; } };
    const sacar = () => {
      const top = monton[0], ult = monton.pop()!;
      if (monton.length) { monton[0] = ult; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < monton.length && monton[l][0] < monton[m][0]) m = l; if (r < monton.length && monton[r][0] < monton[m][0]) m = r; if (m === k) break; [monton[m], monton[k]] = [monton[k], monton[m]]; k = m; } }
      return top;
    };
    g[ini] = 0;
    while (monton.length) {
      const [, i] = sacar();
      if (i === fin) break;
      if (cerrado[i]) continue;
      cerrado[i] = 1;
      const cx = i % N, cz = Math.floor(i / N);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const j = idx(cx + dx, cz + dz);
        // En diagonal, sin cortar esquinas.
        if (!this.paso(j, bloqueo) || (dx && dz && (!this.paso(idx(cx + dx, cz), bloqueo) || !this.paso(idx(cx, cz + dz), bloqueo)))) continue;
        const c = g[i] + (dx && dz ? 1.414 : 1);
        if (c < g[j]) { g[j] = c; de[j] = i; subir([c + h(j), j]); }
      }
    }
    if (de[fin] < 0 && ini !== fin) return null;
    const celdas: THREE.Vector2[] = [];
    for (let i = fin; i >= 0; i = i === ini ? -1 : de[i]) celdas.unshift(centro(i));
    const ruta = [celdas[0]];
    for (let k = 0; k < celdas.length - 1;) {
      let m = celdas.length - 1;
      while (m > k + 1 && !this.vista(celdas[k], celdas[m], bloqueo)) m--;
      ruta.push(celdas[m]);
      k = m;
    }
    return ruta;
  }
}

// ---------------------------------------------------------------- director

const RAPIDO = new URLSearchParams(location.search).get('rutinas') === 'rapido';
/**
 * `aviva`: siempre algo en marcha. A los [0] s sin nadie de pie ni nada que se vea, uno sentado hace algo vistoso; a
 * los [1] s sin que se levante nadie, sale uno (ver `avivar`).
 */
const RITMO = {
  rapido: { sentada: 4, pSentada: 0.9, salida: 6, pSalida: 0.6, espera: 6, quieto: 3, estar: [3, 5], juego: 4, pJuego: 0.95, jugar: [4, 6], visita: 8, pVisita: 0.95, visitar: [6, 8], pTercero: 1, aviva: [2, 5] },
  normal: { sentada: 10, pSentada: 0.5, salida: 50, pSalida: 0.1, espera: 180, quieto: 20, estar: [4, 8], juego: 70, pJuego: 0.4, jugar: [12, 20], visita: 90, pVisita: 0.3, visitar: [10, 16], pTercero: 0.4, aviva: [6, 30] },
};
/**
 * Con menos de cuatro en la sala (el que la creó, esperando a los demás), cada uno hace más cosas: con el ritmo de
 * siempre, uno solo se queda sentado minutos enteros.
 */
const POCOS: Partial<typeof RITMO.normal> = { sentada: 6, pSentada: 0.8, salida: 20, pSalida: 0.5, espera: 25, quieto: 6, juego: 30, pJuego: 0.6, visita: 40, pVisita: 0.5, aviva: [5, 20] };
/** Lo que se ve desde lejos: para que la sala no quede quieta (ver `avivar`). */
const VISTOSAS: Sentada[] = ['estirarse', 'celular', 'beber', 'comer', 'leer', 'jugar', 'consolita', 'cubo', 'bostezar'];
/** Largo de un camino. */
const largo = (c: THREE.Vector2[]) => c.reduce((s, v, i) => s + (i ? v.distanceTo(c[i - 1]) : 0), 0);
/**
 * Una pareja no sale si entre los dos tienen que andar más que esto (en el bar, desde algunas banquetas hay que
 * rodear toda la mesa). El que llega primero espera lo que tarda el otro (a 0,7 m/s, con margen); si no llega, se vuelve.
 */
const LARGO_PAR = 16;
/** El segundo de una pareja sale este tiempo después del primero. */
const DESFASE_PAR = 1.5;
const esperaPar = (ca: THREE.Vector2[], cb: THREE.Vector2[]) => Math.max(largo(ca), largo(cb)) / 0.7 + DESFASE_PAR + 4;

/** Número de 0 a 1 fijo para cada (semilla, ventana, uso). */
function azar(a: number, b: number, c: number) {
  let h = (a ^ Math.imul(b | 0, 0x9e3779b1) ^ Math.imul(c, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function porPeso<T extends string>(opciones: T[], peso: (o: T) => number, x: number): T {
  let total = 0;
  for (const o of opciones) total += peso(o);
  for (const o of opciones) { x -= peso(o) / total; if (x < 0) return o; }
  return opciones[opciones.length - 1];
}

export type Actor = { modelo: Personaje3D; estado: Estado };
/** Caras del hilo de personajes: `modelo.expresion(nombre, segundos)`. Mientras no exista, no hace nada. */
type Cara = 'alegre' | 'sorpresa' | 'triste';
const expresar = (m: Personaje3D, e: Cara, s: number) => (m as Personaje3D & { expresion?: (e: Cara, s: number) => void }).expresion?.(e, s);
const CARA: Partial<Record<Reaccion | 'asentir', Cara>> = { aplaudir: 'alegre', reir: 'alegre', sorpresa: 'sorpresa' };
/** Los gestos cortos de siempre también entran al sorteo, con su peso y si valen mientras escucha. */
const GESTOS: Partial<Record<Gesto, { peso: number; sutil: boolean }>> = { mirar: { peso: 2, sutil: false }, asentir: { peso: 2, sutil: true }, propio: { peso: 3, sutil: true } };
type Reposo = Sentada | Gesto;
const es = (a: Reposo) => GESTOS[a as Gesto] ?? ACCIONES[a as Sentada];
type Agenda = { ventana: number; sentada: { a: Reposo; inicio: number } | null; ventanaSalida: number; salida: number | null; ultima: number };
/** Al terminar un turno, cómo reaccionan los que escuchan (con su peso). */
const REACCIONES: [Reaccion | 'asentir', number][] = [['asentir', 35], ['aplaudir', 25], ['reir', 25], ['sorpresa', 15]];
/** Un juego o encuentro de a dos en curso: van, (se saludan), juegan o charlan y vuelven. */
type Pareja = {
  puestos: [Interes, Interes]; quienes: [Personaje3D, Personaje3D]; fase: 'ir' | 'saludo' | 'jugar' | 'cierre'; hasta: number; estar: number; ventana: number;
  /** El segundo sale un poco después: así no caminan pegados si vienen de asientos vecinos. */
  sale: { camino: THREE.Vector2[]; en: number; espera: number } | null;
  /** En la charla, uno le muestra el celular al otro; en el brindis, uno le alcanza el vaso al otro antes. */
  variante: 'mostrar' | 'servir' | null;
  /** El que se suma a una charla o un brindis (grupo de tres); `listo` cuando ya charlan los tres. */
  tercero: { m: Personaje3D; p: Interes; listo: boolean } | null;
  /** Al final de un juego, el que ganó (mira al otro mientras festeja). */
  gana?: Personaje3D;
};
/** Ir a sentarse un rato al lado de otro, en un lugar libre del sofá o de un banco (`Sala.extras`). */
type Visita = { quien: Personaje3D; anfitrion: Personaje3D; lugar: Lugar; estar: number; mostrar: boolean; charla: boolean };
/** Encuentros a los que se puede sumar un tercero a charlar. */
const GRUPO: AccionDePie[] = ['charlar', 'brindar', 'servir'];
/** Encuentros (no juegos): sin festejo al final; se miran entre ellos (salvo en la pizarra, que miran la pizarra). */
const SIN_CIERRE: AccionDePie[] = [...GRUPO, 'prestar', 'pizarra'];
/** Juegos por turnos: el segundo empieza el ciclo de la acción adelantado (tira cuando el otro terminó). */
const TURNO: Partial<Record<AccionDePie, number>> = { dardos: 1.1, golf: 1.8, ajedrez: 2.3, bochas: 1.6, pool: POOL.periodo / 2, metegol: 1.85, pingpong: PINGPONG.periodo / 2 };
/** Después de recibir algo en `prestar`, qué hace con eso. */
const DESPUES: Partial<Record<Objeto, Accion>> = { libro: 'hojear', peluche: 'abrazar' };
/** En un juego con público, cuánto más dura el partido: lo que tarda el tercero en llegar y alentar un rato. */
const CON_PUBLICO = 10;

export class Rutinas {
  private grilla: Grilla | null = null;
  private agendas = new Map<Personaje3D, Agenda>();
  private desde = Date.now() / 1000;
  private libres = new Map<Interes, THREE.Vector2 | null>(); // dónde pararse frente a cada punto de interés
  /** Adónde fue cada uno que anda de pie (para el uso del objeto). */
  private en = new Map<Personaje3D, Interes>();
  private pareja: Pareja | null = null;
  private ventanaJuego = -1;
  /** Esta ventana quiere un juego de a dos: nadie más sale solo hasta que empiece (o se pase la ventana). */
  private quiere = false;
  private hablaba: Personaje3D | null = null;
  /** Desde cuándo habla quien tiene el turno (reloj). */
  private turnoDesde = 0;
  /** A quién le habla quien tiene el turno: el mismo durante toda la frase (la cámara toma por encima de su hombro). */
  private oyenteTurno: { de: Personaje3D; desde: number; a: Personaje3D } | null = null;
  private reacciones: { m: Personaje3D; a: Reaccion | 'asentir'; en: number }[] = [];
  private saludos = new Map<string, number>();
  /** Desde cuándo espera cada uno que anda frenado (para destrabar a dos que se esperan en un pasillo). */
  private frenado = new Map<Personaje3D, number>();
  /** Con rutinas rápidas: cuántas parejas salieron (para turnar los juegos), quiénes jugaron recién y visitas por punto. */
  private parejas = 0;
  private jugaron = new Set<Personaje3D>();
  private visitas = new Map<Interes, number>();
  private visita: Visita | null = null;
  private ventanaVisita = -1;
  private nVisitas = 0;
  /** El tercer lugar de cada charla o brindis (frente a los dos, del lado de la sala). */
  private terceros = new Map<Interes, Interes | null>();
  /** Caras que esperan su momento (la sorpresa de quien mira el celular). */
  private caras: { m: Personaje3D; e: Cara; en: number; s: number }[] = [];

  private actores: Actor[] = [];
  /** Quienes reaccionaron al último fin de turno (la cámara cinemática los encuadra). */
  reaccionan: Personaje3D[] = [];

  /**
   * El juego o encuentro de a dos en curso, o la visita al sofá (para la cámara): el primero es el que camina. En un
   * grupo de tres, los dos primeros (el tercero está en `grupo`).
   */
  get par(): { quienes: [Personaje3D, Personaje3D]; fase: string } | null {
    if (this.pareja) return { quienes: this.pareja.quienes, fase: this.pareja.fase };
    const v = this.visita;
    return v && { quienes: [v.quien, v.anfitrion], fase: v.quien.enPrestado ? 'jugar' : 'ir' };
  }

  /** Todos los del encuentro en curso, con el tercero si se sumó. */
  get grupo(): Personaje3D[] { return this.pareja ? [...this.pareja.quienes, ...(this.pareja.tercero ? [this.pareja.tercero.m] : [])] : []; }

  /** Alguien anda de pie (la escena rehace la sombra más seguido). */
  get dePie() { return this.actores.some(a => a.modelo.levantado); }

  private T: typeof RITMO.normal;
  /** El ritmo con muchos y con pocos (ver `POCOS`; con rutinas rápidas, el mismo). */
  private ritmos: [typeof RITMO.normal, typeof RITMO.normal];
  /** Desde cuándo nadie anda de pie y desde cuándo nadie hace nada que se vea (reloj; ver `avivar`). */
  private quietos = { pie: Date.now() / 1000, vistoso: Date.now() / 1000 };

  /** `rapido`: todo pasa mucho más seguido (la portada; también `?rutinas=rapido`). */
  constructor(private sala: Sala, private rapido = RAPIDO) {
    const base = RITMO[rapido ? 'rapido' : 'normal'];
    this.ritmos = [base, rapido ? base : { ...base, ...POCOS }];
    this.T = base;
    // Para revisar desde afuera (scripts del banco): la grilla, los puntos y dónde está cada uno.
    if (RAPIDO) (globalThis as { __rutinas?: Rutinas }).__rutinas = this;
  }

  /** Estado legible para revisar: celdas libres (fila por fila, z hacia abajo), puntos de interés y personajes. */
  foto() {
    const g = this.grilla ??= new Grilla(this.sala);
    g.avanzar();
    return {
      n: N, celda: CELDA, ms: g.ms, libre: Array.from(g.libre).join(''), duro: g.muebles,
      puntos: this.sala.interes.map(p => ({ accion: p.accion, objeto: p.objeto.toArray(), junto: this.junto(p)?.toArray() ?? null, uso: p.uso, par: !!p.par })),
      salidas: this.sala.asientos.map(l => {
        const pie = new THREE.Vector2(l.pos.x + l.mira.x * 0.4, l.pos.z + l.mira.y * 0.4);
        return [pie.toArray(), g.salida(pie, new THREE.Vector2(l.pos.x, l.pos.z), l.mira)?.toArray() ?? null];
      }),
      pareja: this.pareja && { accion: this.pareja.puestos[0].accion, fase: this.pareja.fase, quienes: this.pareja.quienes.map(m => m.id) },
      visita: this.visita && { quien: this.visita.quien.id, anfitrion: this.visita.anfitrion.id, mostrar: this.visita.mostrar },
      tercero: this.pareja?.tercero?.m.id ?? null, variante: this.pareja?.variante ?? null,
      actores: this.actores.map(({ modelo: m, estado }) => ({ id: m.id, estado, etapa: m.etapa, borde: m.enBorde, prestado: m.enPrestado, x: m.posicion.x, z: m.posicion.y, y: m.grupo.position.y, accion: m.accionActual })),
    };
  }

  /** Cada cuadro, antes de animar a los personajes. `poco`: calidad baja automática. */
  cuadro(actores: Actor[], t: number, mov: boolean, poco: boolean, fin: boolean) {
    const reloj = Date.now() / 1000;
    this.actores = actores;
    // Los asientos con dueño (aunque ande de pie): la sala esconde el detalle que deja en los vacíos.
    this.sala.ocupados.clear();
    for (const { modelo } of actores) if (modelo.lugar) this.sala.ocupados.add(modelo.lugar);
    this.T = this.ritmos[actores.length < 4 ? 1 : 0];
    for (const m of this.agendas.keys()) if (!actores.some(a => a.modelo === m)) this.agendas.delete(m);
    for (const { modelo: m } of actores) if (!this.agendas.has(m)) this.agendas.set(m, { ventana: -1, sentada: null, ventanaSalida: -1, salida: null, ultima: -Infinity });
    for (const { modelo } of actores) { modelo.dirigido = true; modelo.pausa = false; modelo.con = []; modelo.oyente = null; }
    if (!mov) { this.soltar(); return; } // movimiento reducido: nadie camina y no hay acciones (cada Personaje3D vuelve a su asiento)
    if (poco && this.pareja) { // calidad baja: sin parejas; la que estaba, se vuelve
      for (const m of this.grupo) m.volverYa();
      for (const p of this.pareja.puestos) p.uso = 0;
      this.pareja = null;
    }
    if (poco && this.visita) { this.visita.quien.volverYa(); this.visita = null; }
    const fuera = actores.filter(a => a.modelo.levantado);
    this.convivir(fuera.map(a => a.modelo), t);
    this.reaccionar(actores, reloj, t, poco, fin);
    // Pocos de pie: uno o dos sueltos; un juego de a dos solo con buena calidad y a lo sumo un suelto más (tres).
    const max = poco || actores.length < 4 ? 1 : 2;
    const g = this.grilla ??= new Grilla(this.sala), lista = g.avanzar(3);
    this.seguirPareja(actores, t);
    this.seguirVisita(actores, t);
    this.miradas(actores);
    this.caras = this.caras.filter(c => { if (t < c.en) return true; expresar(c.m, c.e, c.s); return false; });
    for (const m of this.en.keys()) if (m.sentado) this.en.delete(m);
    for (const p of this.sala.interes) if (!p.par) p.uso = 0;
    for (const [m, p] of this.en) if (!p.par && m.etapa === 'hacer') p.uso++;
    if (lista && !fin && !poco && actores.length >= 2) this.juntar(actores, fuera.length, reloj, t);
    // La pareja cuenta entera como de pie desde que sale el primero (el segundo sale un poco después).
    if (this.pareja) for (const m of this.pareja.quienes) if (!fuera.some(x => x.modelo === m)) fuera.push({ modelo: m, estado: 'quieto' });
    // Quien está sentado en el sofá al lado de otro no cuenta como de pie.
    if (lista && !fin && !poco && actores.length >= 3) this.sumarTercero(actores, fuera.filter(a => !a.modelo.enPrestado).length, reloj, t);
    // Un juego con público que todavía no tiene su tercero le guarda el lugar: nadie más sale solo ni de visita.
    const par = this.pareja, guarda = !!par && !!par.puestos[0].publico && !par.tercero && par.fase !== 'cierre';
    if (lista && !fin && !poco && actores.length >= 2 && fuera.length < (this.pareja ? 3 : max) && !guarda) {
      const v = this.visitar(actores, fuera.map(a => a.modelo), reloj, t);
      if (v) fuera.push({ modelo: v, estado: 'quieto' });
    }

    for (const { modelo: m, estado } of actores) {
      const ag = this.agendas.get(m)!;
      if (fin || !m.sentado || estado === 'habla' || estado === 'ausente') { ag.sentada = null; continue; }

      // Sentado: una acción por ventana, la mitad de las veces, sin repetir la de la ventana anterior.
      const v = Math.floor(reloj / this.T.sentada);
      if (ag.ventana !== v) {
        ag.ventana = v;
        const opciones = [...SENTADAS, ...(Object.keys(GESTOS) as Gesto[])].filter((a: Reposo) => {
          const d = es(a);
          return (estado === 'quieto' || d.sutil) && (!('objeto' in d && d.objeto) || m.tieneMano) && (a !== 'propio' || m.tienePropio);
        });
        const elegir = (n: number, k: number) => porPeso<Reposo>(opciones, a => es(a).peso, azar(m.semilla, n, k));
        let a = elegir(v, 3);
        if (a === elegir(v - 1, 3)) a = elegir(v, 4);
        ag.sentada = azar(m.semilla, v, 1) < this.T.pSentada ? { a, inicio: v * this.T.sentada + azar(m.semilla, v, 2) * this.T.sentada * 0.5 } : null;
      }
      if (ag.sentada && reloj >= ag.sentada.inicio && m.libre(t)) {
        const a = ag.sentada.a;
        m.hacer(a, t, a === 'contemplar' ? this.algoQueMirar(m.semilla, v) : null, this.sala.bebida);
        ag.sentada = null;
      }

      // Salir a caminar: rara vez, de a pocos y con una pausa larga entre salidas de cada uno.
      const w = Math.floor(reloj / this.T.salida);
      if (ag.ventanaSalida !== w) {
        ag.ventanaSalida = w;
        ag.salida = azar(m.semilla, w, 5) < this.T.pSalida * (poco ? 0.5 : 1) ? w * this.T.salida + azar(m.semilla, w, 6) * this.T.salida * 0.6 : null;
      }
      if (ag.salida !== null && reloj >= ag.salida) {
        ag.salida = null;
        if (lista && this.puede(m, reloj) && fuera.length < (this.pareja ? 3 : max) && !this.quiere && !guarda && this.visita?.anfitrion !== m && this.salir(m, w, fuera.map(a => a.modelo), t)) {
          ag.ultima = reloj;
          fuera.push({ modelo: m, estado });
        }
      }
    }
    if (!fin) this.avivar(actores, fuera.length > 0, reloj, t, lista && !guarda);
  }

  /**
   * Siempre algo en marcha (ver `RITMO.aviva`): si nadie anda de pie y nadie hace nada que se vea (hablar cuenta), uno
   * de los sentados hace algo vistoso; si sigue sin levantarse nadie, sale el que lleva más tiempo sentado.
   */
  private avivar(actores: Actor[], alguienDePie: boolean, reloj: number, t: number, puedeSalir: boolean) {
    const q = this.quietos;
    if (alguienDePie || this.pareja || this.visita) { q.pie = q.vistoso = reloj; return; }
    if (actores.some(a => a.estado === 'habla' || VISTOSAS.includes(a.modelo.accionActual as Sentada))) q.vistoso = reloj;
    const sentados = actores.filter(({ modelo: m, estado }) => m.sentado && estado !== 'habla' && estado !== 'ausente' && m.libre(t)).map(a => a.modelo)
      .sort((a, b) => (this.agendas.get(a)?.ultima ?? -Infinity) - (this.agendas.get(b)?.ultima ?? -Infinity) || a.semilla - b.semilla);
    if (!sentados.length) return;
    if (puedeSalir && reloj - q.pie >= this.T.aviva[1] && reloj - this.desde >= this.T.quieto) {
      const w = Math.floor(reloj / this.T.salida);
      for (const m of sentados.slice(0, 3)) if (this.salir(m, w, [], t)) { this.agendas.get(m)!.ultima = reloj; q.pie = q.vistoso = reloj; return; }
    }
    if (reloj - q.vistoso < this.T.aviva[0]) return;
    const m = sentados[Math.floor(azar(Math.floor(reloj), 7, 61) * sentados.length)];
    const hay = VISTOSAS.filter(a => !ACCIONES[a].objeto || m.tieneMano);
    const a = hay[Math.floor(azar(m.semilla, Math.floor(reloj), 62) * hay.length)];
    m.hacer(a, t, null, this.sala.bebida);
    q.vistoso = reloj;
  }

  /** Descansó lo suficiente desde su última salida y la sala ya se asentó. */
  private puede(m: Personaje3D, reloj: number) {
    return reloj - (this.agendas.get(m)?.ultima ?? -Infinity) >= this.T.espera && reloj - this.desde >= this.T.quieto;
  }

  /** Movimiento reducido o fin: se olvidan las parejas, los usos y las reacciones pendientes. */
  private soltar() {
    this.pareja = null; this.visita = null; this.en.clear(); this.reacciones = []; this.caras = [];
    for (const p of this.sala.interes) p.uso = 0;
  }

  /** Un punto de interés para mirar desde el asiento (la ventana, la rocola). Los encuentros no cuentan. */
  private algoQueMirar(semilla: number, v: number) {
    const lista = this.sala.interes.filter(p => !SIN_CIERRE.includes(p.accion));
    return lista.length ? lista[Math.floor(azar(semilla, v, 9) * lista.length)].objeto : null;
  }

  private junto(p: Interes) {
    if (!this.libres.has(p)) this.libres.set(p, this.grilla!.cercana(p.pie.x, p.pie.y, 1.6));
    return this.libres.get(p) ?? null;
  }

  /** Camino del asiento de `m` hasta su lugar junto a `p` (el primer punto, delante del asiento), o null. */
  private ruta(m: Personaje3D, p: Interes, otros: Personaje3D[]) { return this.rutaA(m, this.junto(p), otros); }

  private rutaA(m: Personaje3D, junto: THREE.Vector2 | null, otros: Personaje3D[]) {
    const l = m.lugar;
    if (!l) return null;
    const g = this.grilla!;
    // Se para en el borde del asiento y sale por donde no haya muebles en el medio.
    const pie = new THREE.Vector2(l.pos.x + l.mira.x * 0.4, l.pos.z + l.mira.y * 0.4);
    const salida = g.salida(pie, new THREE.Vector2(l.pos.x, l.pos.z), l.mira);
    // Lejos de quien ya anda de pie: dos vecinos no se levantan juntos.
    if (!salida || otros.some(o => o.posicion.distanceTo(pie) < 1.5 || o.posicion.distanceTo(salida) < 1.5)) return null;
    const ruta = junto && g.camino(salida, junto, this.cerca(otros));
    return ruta ? [pie, ...ruta] : null;
  }

  private salir(m: Personaje3D, w: number, otros: Personaje3D[], t: number) {
    const lista = this.sala.interes.filter(p => !p.par);
    if (!lista.length) return false;
    // Con rutinas rápidas, primero los menos visitados (y, entre ellos, los últimos de la sala): se ven todos enseguida.
    const orden = this.rapido ? [...lista].reverse().sort((a, b) => (this.visitas.get(a) ?? 0) - (this.visitas.get(b) ?? 0)) : null;
    // De tres opciones, va a la que le queda más cerca.
    let mejor: { p: Interes; camino: THREE.Vector2[] } | null = null;
    for (let k = 0; k < 3; k++) {
      const p = orden ? orden[k] : lista[Math.floor(azar(m.semilla, w, 7 + k) * lista.length)];
      if (!p) break;
      // Ya hay alguien ahí, o es al lado de donde está la pareja en curso (el café de la oficina comparte la máquina).
      if (otros.some(o => o.destino && o.destino.distanceTo(p.objeto) < 1) || [...this.en.values()].includes(p)
        || this.pareja?.puestos.some(x => x.pie.distanceTo(p.pie) < 1.2)) continue;
      const camino = this.ruta(m, p, otros);
      if (camino && (!mejor || largo(camino) < largo(mejor.camino))) mejor = { p, camino };
    }
    if (!mejor) return false;
    const estar = this.T.estar[0] + azar(m.semilla, w, 8) * (this.T.estar[1] - this.T.estar[0]);
    const l = mejor.p.asiento;
    if (l) {
      // Se sienta un rato (la hamaca, el sillón) y hace una acción de reposo, mirando hacia adelante.
      const hace = (mejor.p.hace ?? ['contemplar']).filter(a => !ACCIONES[a].objeto || m.tieneMano);
      const a = hace.length ? hace[Math.floor(azar(m.semilla, w, 10) * hace.length)] : 'contemplar';
      m.salir(mejor.camino, new THREE.Vector2(l.pos.x + l.mira.x * 2, l.pos.z + l.mira.y * 2), a, estar * 1.6, this.sala.bebida, t, l);
    } else m.salir(mejor.camino, mejor.p.objeto, mejor.p.accion, estar, this.sala.bebida, t);
    this.en.set(m, mejor.p);
    this.visitas.set(mejor.p, (this.visitas.get(mejor.p) ?? 0) + 1);
    return true;
  }

  /**
   * Juegos y encuentros de a dos: en cada ventana, de los primeros cuatro del sorteo que estén sentados y libres, van
   * los dos con los caminos más cortos a un juego de la sala (o a charlar o brindar), si no les queda demasiado lejos.
   * Una pareja por vez, con nadie más de pie o con un único suelto.
   */
  private juntar(actores: Actor[], dePie: number, reloj: number, t: number) {
    const w = Math.floor(reloj / this.T.juego);
    this.quiere = false;
    if (this.pareja || this.ventanaJuego === w) return;
    const juegos = this.sala.interes.filter(p => p.par && this.sala.interes.indexOf(p) < this.sala.interes.indexOf(p.par));
    if (!juegos.length) return;
    // Quiénes: los sentados libres, en el orden del sorteo de esta ventana; el momento, un poco después de que empieza.
    const libres = actores.filter(({ modelo: m, estado }) => m.sentado && estado !== 'habla' && estado !== 'ausente' && this.puede(m, reloj) && this.visita?.anfitrion !== m).map(a => a.modelo);
    if (libres.length < 2 || reloj < (w + 0.3 * azar(w, 1, 20)) * this.T.juego) return;
    libres.sort((a, b) => azar(a.semilla, w, 21) - azar(b.semilla, w, 21));
    // Los que acaban de jugar dejan lugar a otros, si hay.
    const nuevos = libres.filter(m => !this.jugaron.has(m));
    if (nuevos.length >= 2) libres.splice(0, libres.length, ...nuevos);
    if (azar(libres[0].semilla, w, 22) >= this.T.pJuego) { this.ventanaJuego = w; return; }
    this.quiere = true;
    if (dePie > 1) return; // espera a que vuelvan los que andan sueltos
    this.ventanaJuego = w;
    const otros = actores.filter(x => x.modelo.levantado).map(x => x.modelo);
    // Con rutinas rápidas, los juegos de la sala se turnan (para verlos todos enseguida).
    const p = juegos[this.rapido ? this.parejas % juegos.length : Math.floor(azar(libres[0].semilla, w, 23) * juegos.length)], q = p.par!;
    // Si alguien suelto anda por ese juego, esta ventana no se juega.
    if (otros.some(o => [p, q].some(x => (o.destino && o.destino.distanceTo(x.objeto) < 1) || o.posicion.distanceTo(x.pie) < 1))) return;
    // Para darse algo hacen falta manos.
    const cand = libres.filter(m => p.accion !== 'prestar' || m.tieneMano).slice(0, 4).map(m => ({ m, a: this.ruta(m, p, otros), b: this.ruta(m, q, otros) }));
    let mejor: { a: Personaje3D; b: Personaje3D; ca: THREE.Vector2[]; cb: THREE.Vector2[]; total: number } | null = null;
    for (const x of cand) for (const y of cand) {
      if (x === y || !x.a || !y.b) continue;
      const total = largo(x.a) + largo(y.b);
      if (!mejor || total < mejor.total) mejor = { a: x.m, b: y.m, ca: x.a, cb: y.b, total };
    }
    // Charlar o brindar es casual: solo entre los que están cerca (a un juego, al banco, a la pizarra o a darse algo vale cruzar la sala).
    if (!mejor || mejor.total > ((p.accion === 'charlar' && !p.asiento) || p.accion === 'brindar' ? LARGO_PAR * 0.6 : LARGO_PAR)) {
      if (this.rapido) this.parejas++; // la ronda pasa al juego siguiente
      return;
    }
    const { a, b, ca, cb } = mejor;
    const estar = this.T.jugar[0] + azar(a.semilla, w, 24) * (this.T.jugar[1] - this.T.jugar[0]);
    // Mientras espera al otro, mira el juego (o se sienta en el banco); si el otro no llega, se vuelve solo.
    a.salir(ca, p.objeto, 'mirar', esperaPar(ca, cb), p.lleva ?? this.sala.bebida, t, p.asiento);
    for (const m of [a, b]) this.agendas.get(m)!.ultima = reloj;
    // Variantes: en la charla, uno le muestra el celular al otro; en el brindis, uno le alcanza el vaso antes. Con
    // rutinas rápidas se turnan: el primer brindis sirve y la primera charla va sin variante (se suma un tercero); la
    // segunda vez, al revés.
    const ciclo = Math.floor(this.parejas / juegos.length) % 2, x = azar(a.semilla, w, 26) < 0.45;
    const variante = !a.tieneMano ? null
      : p.accion === 'charlar' && (this.rapido ? ciclo === 1 : x) ? 'mostrar'
      : p.accion === 'brindar' && b.tieneMano && (this.rapido ? ciclo === 0 : x) ? 'servir' : null;
    this.pareja = { puestos: [p, q], quienes: [a, b], fase: 'ir', hasta: 0, estar, ventana: w, sale: { camino: cb, en: t + DESFASE_PAR, espera: esperaPar(ca, cb) }, variante, tercero: null };
    this.quiere = false;
    this.parejas++;
    this.jugaron = new Set([a, b]);
  }

  /** Lleva la pareja de fase en fase; si uno se vuelve (le toca hablar, se apuró), el otro también. */
  private seguirPareja(actores: Actor[], t: number) {
    const par = this.pareja;
    if (!par) return;
    const [a, b] = par.quienes, [pa, pb] = par.puestos, accion = pa.accion;
    pa.uso = pb.uso = par.fase === 'jugar' || par.fase === 'saludo' ? 1 : 0;
    const presentes = par.quienes.every(m => actores.some(x => x.modelo === m));
    // El segundo, todavía sentado: si le toca hablar, no sale; si no, sale a su hora por el camino de nuevo.
    if (par.sale && presentes) {
      if (actores.find(x => x.modelo === b)!.estado === 'habla' || !b.sentado) { a.volverYa(); this.pareja = null; return; }
      if (t >= par.sale.en) {
        const otros = actores.filter(x => x.modelo.levantado).map(x => x.modelo);
        b.salir(this.ruta(b, pb, otros) ?? par.sale.camino, pb.objeto, 'mirar', par.sale.espera, pa.lleva ?? this.sala.bebida, t, pb.asiento);
        par.sale = null;
      }
    }
    const enPuesto = par.quienes.every(m => m.etapa === 'hacer');
    const enCamino = par.quienes.every(m => m.etapa === 'parar' || m.etapa === 'ir' || m.etapa === 'hacer' || (m === b && !!par.sale));
    // El tercero: si dejó de venir (le tocó hablar), queda afuera; los dos siguen.
    const ter = par.tercero;
    if (ter && !['parar', 'ir', 'hacer'].includes(ter.m.etapa)) { ter.p.uso = 0; par.tercero = null; }
    if (!presentes || (par.fase === 'ir' ? !enCamino : !enPuesto)) {
      // Terminó (los dos ya se van) o uno abandonó: el que quede, también se vuelve.
      for (const m of this.grupo) m.volverYa();
      pa.uso = pb.uso = 0;
      if (par.tercero) par.tercero.p.uso = 0;
      this.pareja = null;
      return;
    }
    // La jugada: después de servir, brindan; después de prestar algo, uno cuenta y el otro lo mira.
    const jugada: Accion = accion === 'servir' ? 'brindar' : accion === 'prestar' ? 'charlar' : accion;
    const juego = !SIN_CIERRE.includes(accion);
    const empezar = () => {
      // Con público, el partido dura más: le da tiempo al tercero de llegar y alentar.
      const estar = par.estar + (juego && pa.publico ? CON_PUBLICO : 0), dur = estar + (juego ? 1 : 0);
      if (par.variante === 'mostrar') {
        a.hacerYa('mostrar', dur, t); b.hacerYa('mirarAlgo', dur, t);
        this.caras.push({ m: b, e: 'sorpresa', en: t + dur * 0.5, s: 1.6 });
      } else if (accion === 'pizarra') {
        a.hacerYa('pizarra', dur, t); b.hacerYa('atender', dur, t);
      } else {
        a.hacerYa(jugada, dur, t);
        // El segundo, a contratiempo: en la charla escucha mientras el otro habla; en los juegos por turnos, juega cuando
        // el otro terminó. Después de recibir algo, lo hojea, lo examina o lo abraza.
        b.hacerYa(accion === 'prestar' ? DESPUES[pa.lleva!] ?? 'examinar' : jugada === 'charlar' ? 'responder' : jugada, dur, t, TURNO[accion] ?? 0);
      }
      pa.desde = pb.desde = t;
      par.fase = 'jugar'; par.hasta = t + estar;
    };
    if (par.fase === 'ir' && enPuesto) {
      if (accion === 'charlar' && !pa.asiento) { // se encuentran: chocan los cinco y charlan (sentados en el banco, charlan nomás)
        a.hacerYa('chocar', 1.5, t); b.hacerYa('chocar', 1.5, t);
        par.fase = 'saludo'; par.hasta = t + 1.5;
      } else if (accion === 'servir' || accion === 'prestar' || par.variante === 'servir') {
        // Uno le alcanza el vaso (o el libro, la planta, el peluche) al otro; después brindan o lo mira.
        a.hacerYa(accion === 'prestar' ? 'prestar' : 'servir', 3, t); b.hacerYa(accion === 'prestar' ? 'tomar' : 'recibir', 3, t);
        this.caras.push({ m: b, e: 'alegre', en: t + 1.6, s: 1.5 });
        par.fase = 'saludo'; par.hasta = t + 3;
      } else empezar();
    } else if (par.fase === 'saludo' && t >= par.hasta) empezar();
    else if (par.fase === 'jugar' && ter && !ter.listo && ter.m.etapa === 'hacer' && juego) {
      // Llegó a mirar el partido: alienta hasta el final (y aplaude al que gana).
      ter.listo = true;
      ter.m.hacerYa('alentar', Math.max(par.hasta - t, 1) + 0.5, t);
      this.caras.push({ m: ter.m, e: 'alegre', en: t + 0.4, s: 1.4 });
    } else if (par.fase === 'jugar' && ter && !ter.listo && ter.m.etapa === 'hacer') {
      // Llegó el tercero: charlan los tres, cada uno con su turno, mirando al medio del grupo.
      ter.listo = true;
      const medio = new THREE.Vector2();
      for (const m of [a, b, ter.m]) medio.add(m.posicion);
      medio.multiplyScalar(1 / 3);
      const dur = Math.max(par.hasta - t, 0) + this.T.estar[1];
      [a, b, ter.m].forEach((m, k) => { m.destino = medio.clone(); m.hacerYa('charla3', dur, t, k * 2.8); });
      ter.m.gesto('saludar', t); // llega y saluda
      par.hasta = t + dur;
      this.caras.push({ m: a, e: 'alegre', en: t + 0.3, s: 1.2 });
    } else if (par.fase === 'jugar' && t >= par.hasta && !SIN_CIERRE.includes(accion)) {
      // Fin del partido: uno festeja y el otro se lamenta.
      const gana = azar(a.semilla, par.ventana, 25) < 0.5 ? a : b, pierde = gana === a ? b : a;
      gana.hacerYa('festejar', 2.4, t); pierde.hacerYa('lamentarse', 2.4, t); par.gana = gana;
      expresar(gana, 'alegre', 2.4); expresar(pierde, 'triste', 2.4);
      if (ter?.listo) ter.m.hacerYa('aplaudir', 2.4, t);
      par.fase = 'cierre'; par.hasta = t + 2.4;
    }
  }

  /**
   * El tercer lugar de una charla o un brindis: delante de los dos, del lado del centro de la sala (si no, del otro).
   * Tiene que quedar libre, lejos de la línea entre los dos y de los demás puntos de la sala; si no hay, sin tercero.
   */
  private tercerPuesto(pa: Interes, pb: Interes) {
    if (this.terceros.has(pa)) return this.terceros.get(pa)!;
    const medio = pa.pie.clone().add(pb.pie).multiplyScalar(0.5), d = pb.pie.clone().sub(pa.pie), n = new THREE.Vector2(-d.y, d.x).normalize();
    if (n.dot(medio) > 0) n.negate();
    const otros = this.sala.interes.filter(x => x !== pa && x !== pb).map(x => this.junto(x)).filter((x): x is THREE.Vector2 => !!x);
    let p: Interes | null = null;
    for (const lado of [1, -1]) for (const lejos of [0.8, 1.1, 1.4]) {
      const pie = medio.clone().addScaledVector(n, lado * lejos), j = this.grilla!.cercana(pie.x, pie.y, 0.3);
      if (p || !j || j.distanceTo(pa.pie) < 0.6 || j.distanceTo(pb.pie) < 0.6 || j.clone().sub(medio).dot(n) * lado < 0.5 || otros.some(o => o.distanceTo(j) < 0.8)) continue;
      // En un juego mira la mesa; en una charla, al medio de los dos.
      p = { objeto: SIN_CIERRE.includes(pa.accion) ? medio : pa.objeto.clone(), pie: j, accion: 'charlar', uso: 0 };
    }
    this.terceros.set(pa, p);
    return p;
  }

  /**
   * Quién mira a quién: los de un encuentro, entre ellos (`Personaje3D.con`); en un juego, solo el que ganó, al otro,
   * mientras festeja. Quien habla en la ronda le habla a uno de los que escuchan (`oyente`): al que tiene más de frente
   * al empezar la frase, y a ese mismo hasta que termina (salvo que se vaya).
   */
  private miradas(actores: Actor[]) {
    const par = this.pareja;
    if (par && par.fase !== 'ir') {
      if (SIN_CIERRE.includes(par.puestos[0].accion) && par.puestos[0].accion !== 'pizarra') {
        const g = this.grupo.filter(m => m.etapa === 'hacer');
        for (const m of g) m.con = g.filter(x => x !== m);
      } else if (par.fase === 'cierre' && par.gana) par.gana.con = par.quienes.filter(m => m !== par.gana);
    }
    const v = this.visita;
    if (v?.charla && v.quien.enPrestado) { v.quien.con = [v.anfitrion]; v.anfitrion.con = [v.quien]; }
    const h = actores.find(a => a.estado === 'habla')?.modelo;
    if (!h) return;
    const yaw = h.grupo.rotation.y, frente = (m: Personaje3D) => {
      const dx = m.grupo.position.x - h.grupo.position.x, dz = m.grupo.position.z - h.grupo.position.z;
      return Math.abs(Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)));
    };
    const oyen = actores.filter(a => a.modelo !== h && a.estado !== 'ausente').map(a => a.modelo).sort((a, b) => frente(a) - frente(b));
    const vista = oyen.filter(m => frente(m) < 1.1);
    const lista = vista.length ? vista : oyen.slice(0, 1);
    const t = this.oyenteTurno;
    if (!t || t.de !== h || t.desde !== this.turnoDesde || !oyen.includes(t.a)) this.oyenteTurno = lista.length ? { de: h, desde: this.turnoDesde, a: lista[0] } : null;
    h.oyente = this.oyenteTurno?.a ?? null;
  }

  /**
   * Grupo de tres: a una charla o un brindis ya empezado (sin variante, de pie) se suma uno de los que están sentados,
   * si no hay nadie más de pie. Se para frente a los dos y charlan los tres por turnos. A un juego con público
   * (`Interes.publico`), el tercero viene a mirar y alentar.
   */
  private sumarTercero(actores: Actor[], dePie: number, reloj: number, t: number) {
    const par = this.pareja;
    if (!par || par.tercero || par.fase !== 'jugar' || dePie > 2) return;
    const [pa] = par.puestos, juego = !SIN_CIERRE.includes(pa.accion) && !!pa.publico;
    if (!juego && (par.variante || !GRUPO.includes(pa.accion) || pa.asiento)) return;
    if (par.hasta - t < 3 || azar(par.ventana, 2, 28) >= this.T.pTercero) return;
    // En un brindis, el tercero espera a que los vasos se toquen (la charla de a tres reemplaza al brindis).
    if (!juego && pa.accion !== 'charlar' && t < par.hasta - par.estar + 2) return;
    const p = this.tercerPuesto(...par.puestos);
    if (!p) return;
    const otros = actores.filter(x => x.modelo.levantado).map(x => x.modelo);
    const libres = actores.filter(({ modelo: m, estado }) => m.sentado && estado !== 'habla' && estado !== 'ausente' && this.puede(m, reloj) && this.visita?.anfitrion !== m)
      .map(x => x.modelo).sort((x, y) => azar(x.semilla, par.ventana, 27) - azar(y.semilla, par.ventana, 27));
    for (const m of libres.slice(0, 4)) {
      const camino = this.ruta(m, p, otros);
      if (!camino || largo(camino) > LARGO_PAR / 2) continue;
      // Al partido llega si le da el tiempo: quiere alentar al menos un par de segundos.
      if (juego && largo(camino) / 0.7 + 2 > par.hasta - t) continue;
      m.salir(camino, p.objeto, 'mirar', largo(camino) / 0.7 + 10, this.sala.bebida, t);
      this.agendas.get(m)!.ultima = reloj;
      par.tercero = { m, p, listo: false };
      if (juego) return; // los dos siguen jugando
      // Mientras se acerca, los dos siguen charlando (si no, terminan antes de que llegue).
      const dur = largo(camino) / 0.7 + 3 + this.T.estar[1];
      par.quienes.forEach((x, k) => x.hacerYa('charla3', dur, t, k * 2.8));
      par.hasta = t + dur;
      return;
    }
  }

  /**
   * Visita: uno se levanta y va a sentarse un rato al lado de otro, en un lugar libre del sofá o de un banco
   * (`Sala.extras`). Charlan sentados o le muestra el celular. Una por vez; cuenta como uno de pie.
   */
  private visitar(actores: Actor[], otros: Personaje3D[], reloj: number, t: number) {
    const extras = this.sala.extras ?? [];
    const w = Math.floor(reloj / this.T.visita);
    // Una charla o un brindis en curso puede sumar un tercero: la visita espera.
    if (!extras.length || this.visita || this.ventanaVisita === w || (this.pareja && GRUPO.includes(this.pareja.puestos[0].accion))) return null;
    if (reloj < (w + 0.4 * azar(w, 3, 40)) * this.T.visita) return null;
    this.ventanaVisita = w;
    if (azar(w, 4, 41) >= this.T.pVisita) return null;
    const sentados = actores.filter(({ modelo: m, estado }) => m.sentado && m.lugar && estado !== 'habla' && estado !== 'ausente');
    const orden = [...extras].sort((x, y) => azar(w, extras.indexOf(x), 42) - azar(w, extras.indexOf(y), 42));
    for (const l of orden) {
      // El anfitrión: el sentado más cerca del lugar libre (a su lado en el sofá).
      const xz = new THREE.Vector2(l.pos.x, l.pos.z);
      const anf = sentados.map(a => a.modelo).filter(m => m.posicion.distanceTo(xz) < 1.6).sort((x, y) => x.posicion.distanceTo(xz) - y.posicion.distanceTo(xz))[0];
      if (!anf) continue;
      const frente = this.grilla!.cercana(l.pos.x + l.mira.x * 0.45, l.pos.z + l.mira.y * 0.45, 0.6);
      if (!frente) continue;
      const quienes = sentados.map(a => a.modelo).filter(m => m !== anf && this.puede(m, reloj)).sort((x, y) => azar(x.semilla, w, 43) - azar(y.semilla, w, 43));
      for (const m of quienes.slice(0, 4)) {
        const camino = this.rutaA(m, frente, otros);
        if (!camino || largo(camino) > LARGO_PAR / 2) continue;
        const estar = this.T.visitar[0] + azar(m.semilla, w, 44) * (this.T.visitar[1] - this.T.visitar[0]);
        // Con rutinas rápidas, una visita sí y otra no le muestra el celular.
        const mostrar = m.tieneMano && (this.rapido ? this.nVisitas % 2 === 0 : azar(m.semilla, w, 45) < 0.4);
        m.salir(camino, anf.posicion.clone(), mostrar ? 'mostrar' : 'responder', estar, this.sala.bebida, t, l);
        this.agendas.get(m)!.ultima = reloj;
        this.visita = { quien: m, anfitrion: anf, lugar: l, estar, mostrar, charla: false };
        this.nVisitas++;
        return m;
      }
    }
    return null;
  }

  /** La visita, cuadro a cuadro: cuando se sentó, el anfitrión se da vuelta a charlar (o a mirar el celular). */
  private seguirVisita(actores: Actor[], t: number) {
    const v = this.visita;
    if (!v) return;
    const { quien: m, anfitrion: anf } = v;
    if (!actores.some(x => x.modelo === m) || m.sentado) { this.visita = null; return; }
    const estadoAnf = actores.find(x => x.modelo === anf)?.estado;
    if (!v.charla && m.enPrestado && anf.sentado && estadoAnf !== 'habla' && estadoAnf !== 'ausente') {
      v.charla = true;
      // Los dos empiezan juntos: así las frases van por turno (uno habla mientras el otro escucha).
      m.hacerYa(v.mostrar ? 'mostrar' : 'responder', v.estar, t);
      anf.hacer(v.mostrar ? 'mirarAlgo' : 'charlar', t, m.posicion, this.sala.bebida, v.estar);
      if (v.mostrar) this.caras.push({ m: anf, e: 'sorpresa', en: t + v.estar * 0.5, s: 1.6 });
    }
  }

  /**
   * Cuando alguien termina de hablar, uno o dos de los que escuchan reaccionan (asienten, aplauden, se ríen o se
   * sorprenden), cada uno con su demora. Con calidad baja, uno solo.
   */
  private reaccionar(actores: Actor[], reloj: number, t: number, poco: boolean, fin: boolean) {
    const habla = actores.find(a => a.estado === 'habla')?.modelo ?? null;
    if (this.hablaba && this.hablaba !== habla && !fin) {
      const turno = Math.floor(reloj);
      const quienes = actores.filter(({ modelo: m, estado }) => m !== this.hablaba && m.sentado && estado !== 'habla' && estado !== 'ausente')
        .map(a => a.modelo).filter(m => azar(m.semilla, turno, 30) < 0.5)
        .sort((x, y) => azar(x.semilla, turno, 30) - azar(y.semilla, turno, 30)).slice(0, poco ? 1 : 2);
      this.reaccionan = quienes;
      for (const m of quienes) {
        const a = porPeso(REACCIONES.map(r => r[0]), r => REACCIONES.find(x => x[0] === r)![1], azar(m.semilla, turno, 31));
        this.reacciones.push({ m, a, en: reloj + 0.3 + azar(m.semilla, turno, 32) * 0.9 });
      }
    }
    if (habla !== this.hablaba) this.turnoDesde = reloj;
    this.hablaba = habla;
    this.reacciones = this.reacciones.filter(r => {
      if (reloj < r.en) return true;
      const actor = actores.find(x => x.modelo === r.m);
      if (actor && actor.estado !== 'habla' && r.m.sentado && this.visita?.anfitrion !== r.m) {
        r.m.hacer(r.a, t, null, this.sala.bebida);
        const cara = CARA[r.a];
        if (cara) expresar(r.m, cara, ACCIONES[r.a as Reaccion]?.dur ?? 2);
      }
      return false;
    });
  }

  /** Bloqueo alrededor de quienes andan de pie, para no pasarles por encima. */
  private cerca(otros: Personaje3D[]) {
    const pos = otros.map(o => o.posicion.clone());
    return pos.length ? (c: THREE.Vector2) => pos.some(p => p.distanceTo(c) < 0.5) : undefined;
  }

  /**
   * Quien camina y tiene adelante a otro quieto de pie lo rodea. Detrás de otro que camina, espera. De frente, espera
   * el que salió después y el otro lo rodea; si no puede, el que esperaba se vuelve. Dos que se cruzan caminando se
   * saludan con la cabeza (una vez por encuentro).
   */
  private convivir(fuera: Personaje3D[], t: number) {
    fuera.forEach((a, i) => fuera.slice(i + 1).forEach(b => {
      if (!a.caminando || !b.caminando || a.posicion.distanceTo(b.posicion) > 1.5 || a.rumbo.dot(b.rumbo) >= 0) return;
      const clave = `${a.semilla}|${b.semilla}`;
      if (t - (this.saludos.get(clave) ?? -Infinity) < 20) return;
      this.saludos.set(clave, t);
      a.saludarA(b.posicion, t); b.saludarA(a.posicion, t);
    }));
    for (const a of fuera) for (const b of fuera) {
      if (a === b || !a.caminando) continue;
      // A uno quieto de pie se le pasa cerca: los caminos lo esquivan a 0,5 (`cerca`), y frenar antes deja al tercero
      // de una charla trabado al lado del primero, sin rodeo posible.
      const d = a.posicion.distanceTo(b.posicion);
      if (d > (b.caminando ? 0.7 : 0.42)) continue;
      if (a.rumbo.dot(b.posicion.clone().sub(a.posicion)) <= 0) continue; // el otro no está adelante
      const deFrente = b.caminando && b.rumbo.dot(a.posicion.clone().sub(b.posicion)) > 0;
      // Va detrás de otro que camina para el mismo lado, o vienen de frente y el otro salió antes: espera.
      if (b.caminando && (!deFrente || b.salio < a.salio)) { a.pausa = true; continue; }
      if (!this.grilla?.lista || !a.rodear(this.grilla, this.cerca([b]))) { a.pausa = true; if (deFrente) b.volverYa(); }
    }
    // Dos que se esperan en un pasillo angosto no se quedan así: a los 4 s, el que iba se vuelve y el que volvía pasa.
    for (const a of fuera) {
      if (!a.pausa) { this.frenado.delete(a); continue; }
      const desde = this.frenado.get(a) ?? t;
      this.frenado.set(a, desde);
      if (t - desde < 4) continue;
      if (a.etapa === 'ir') a.volverYa(); else a.pausa = false;
    }
  }
}
