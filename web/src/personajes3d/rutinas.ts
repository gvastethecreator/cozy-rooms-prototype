// Rutinas de los personajes 3D cuando no hablan: acciones sentados y, cada tanto, levantarse, caminar a un punto
// de interés de la sala, hacer algo ahí y volver; de a dos, ir a un juego o a charlar; al terminar un turno ajeno,
// reaccionar; al cruzarse, saludarse con la cabeza. Este módulo decide quién y cuándo; `Personaje3D` lo ejecuta.
//
// Qué hace cada uno sale de su semilla (el id) y del reloj, en ventanas fijas: dos personas que miran la misma
// sala ven más o menos lo mismo. Con `?rutinas=rapido`, todo pasa mucho más seguido (para revisar).
import * as THREE from 'three';
import type { AccionDePie, Interes, Sala } from '../salas';
import { ACCIONES, SENTADAS, type Reaccion, type Sentada } from './acciones';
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
const RITMO = {
  rapido: { sentada: 4, pSentada: 0.9, salida: 6, pSalida: 0.6, espera: 6, quieto: 3, estar: [3, 5], juego: 6, pJuego: 0.95, jugar: [5, 7] },
  normal: { sentada: 10, pSentada: 0.5, salida: 50, pSalida: 0.1, espera: 180, quieto: 20, estar: [4, 8], juego: 70, pJuego: 0.4, jugar: [12, 20] },
};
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
};
const SIN_CIERRE: AccionDePie[] = ['charlar', 'brindar'];
/** Juegos por turnos: el segundo empieza el ciclo de la acción adelantado (tira cuando el otro terminó). */
const TURNO: Partial<Record<AccionDePie, number>> = { dardos: 1.1, golf: 1.8, ajedrez: 2.3, bochas: 1.6 };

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
  private reacciones: { m: Personaje3D; a: Reaccion | 'asentir'; en: number }[] = [];
  private saludos = new Map<string, number>();
  /** Con rutinas rápidas: cuántas parejas salieron (para turnar los juegos), quiénes jugaron recién y visitas por punto. */
  private parejas = 0;
  private jugaron = new Set<Personaje3D>();
  private visitas = new Map<Interes, number>();

  private actores: Actor[] = [];
  /** Quienes reaccionaron al último fin de turno (la cámara cinemática los encuadra). */
  reaccionan: Personaje3D[] = [];

  /** El juego o encuentro de a dos en curso (para la cámara). */
  get par() { return this.pareja && { quienes: this.pareja.quienes, fase: this.pareja.fase }; }

  /** Alguien anda de pie (la escena rehace la sombra más seguido). */
  get dePie() { return this.actores.some(a => a.modelo.levantado); }

  private T: typeof RITMO.normal;

  /** `rapido`: todo pasa mucho más seguido (la portada; también `?rutinas=rapido`). */
  constructor(private sala: Sala, private rapido = RAPIDO) {
    this.T = RITMO[rapido ? 'rapido' : 'normal'];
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
      actores: this.actores.map(({ modelo: m, estado }) => ({ id: m.id, estado, etapa: m.etapa, borde: m.enBorde, x: m.posicion.x, z: m.posicion.y, y: m.grupo.position.y, accion: m.accionActual })),
    };
  }

  /** Cada cuadro, antes de animar a los personajes. `poco`: calidad baja automática. */
  cuadro(actores: Actor[], t: number, mov: boolean, poco: boolean, fin: boolean) {
    const reloj = Date.now() / 1000;
    this.actores = actores;
    for (const m of this.agendas.keys()) if (!actores.some(a => a.modelo === m)) this.agendas.delete(m);
    for (const { modelo: m } of actores) if (!this.agendas.has(m)) this.agendas.set(m, { ventana: -1, sentada: null, ventanaSalida: -1, salida: null, ultima: -Infinity });
    for (const { modelo } of actores) { modelo.dirigido = true; modelo.pausa = false; }
    if (!mov) { this.soltar(); return; } // movimiento reducido: nadie camina y no hay acciones (cada Personaje3D vuelve a su asiento)
    if (poco && this.pareja) { // calidad baja: sin parejas; la que estaba, se vuelve
      for (const m of this.pareja.quienes) m.volverYa();
      for (const p of this.pareja.puestos) p.uso = 0;
      this.pareja = null;
    }
    const fuera = actores.filter(a => a.modelo.levantado);
    this.convivir(fuera.map(a => a.modelo), t);
    this.reaccionar(actores, reloj, t, poco, fin);
    // Pocos de pie: uno o dos sueltos; un juego de a dos solo con buena calidad y a lo sumo un suelto más (tres).
    const max = poco || actores.length < 4 ? 1 : 2;
    const g = this.grilla ??= new Grilla(this.sala), lista = g.avanzar(3);
    this.seguirPareja(actores, t);
    for (const m of this.en.keys()) if (m.sentado) this.en.delete(m);
    for (const p of this.sala.interes) if (!p.par) p.uso = 0;
    for (const [m, p] of this.en) if (!p.par && m.etapa === 'hacer') p.uso++;
    if (lista && !fin && !poco && actores.length >= 4) this.juntar(actores, fuera.length, reloj, t);
    // La pareja cuenta entera como de pie desde que sale el primero (el segundo sale un poco después).
    if (this.pareja) for (const m of this.pareja.quienes) if (!fuera.some(x => x.modelo === m)) fuera.push({ modelo: m, estado: 'quieto' });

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
        if (lista && this.puede(m, reloj) && fuera.length < (this.pareja ? 3 : max) && !this.quiere && this.salir(m, w, fuera.map(a => a.modelo), t)) {
          ag.ultima = reloj;
          fuera.push({ modelo: m, estado });
        }
      }
    }
  }

  /** Descansó lo suficiente desde su última salida y la sala ya se asentó. */
  private puede(m: Personaje3D, reloj: number) {
    return reloj - (this.agendas.get(m)?.ultima ?? -Infinity) >= this.T.espera && reloj - this.desde >= this.T.quieto;
  }

  /** Movimiento reducido o fin: se olvidan las parejas, los usos y las reacciones pendientes. */
  private soltar() {
    this.pareja = null; this.en.clear(); this.reacciones = [];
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
  private ruta(m: Personaje3D, p: Interes, otros: Personaje3D[]) {
    const l = m.lugar;
    if (!l) return null;
    const g = this.grilla!;
    // Se para en el borde del asiento y sale por donde no haya muebles en el medio.
    const pie = new THREE.Vector2(l.pos.x + l.mira.x * 0.4, l.pos.z + l.mira.y * 0.4);
    const salida = g.salida(pie, new THREE.Vector2(l.pos.x, l.pos.z), l.mira);
    // Lejos de quien ya anda de pie: dos vecinos no se levantan juntos.
    if (!salida || otros.some(o => o.posicion.distanceTo(pie) < 1.5 || o.posicion.distanceTo(salida) < 1.5)) return null;
    const junto = this.junto(p), ruta = junto && g.camino(salida, junto, this.cerca(otros));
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
      if (otros.some(o => o.destino && o.destino.distanceTo(p.objeto) < 1)) continue; // ya hay alguien ahí
      const camino = this.ruta(m, p, otros);
      if (camino && (!mejor || largo(camino) < largo(mejor.camino))) mejor = { p, camino };
    }
    if (!mejor) return false;
    const estar = this.T.estar[0] + azar(m.semilla, w, 8) * (this.T.estar[1] - this.T.estar[0]);
    m.salir(mejor.camino, mejor.p.objeto, mejor.p.accion, estar, this.sala.bebida, t);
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
    const libres = actores.filter(({ modelo: m, estado }) => m.sentado && estado !== 'habla' && estado !== 'ausente' && this.puede(m, reloj)).map(a => a.modelo);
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
    const cand = libres.slice(0, 4).map(m => ({ m, a: this.ruta(m, p, otros), b: this.ruta(m, q, otros) }));
    let mejor: { a: Personaje3D; b: Personaje3D; ca: THREE.Vector2[]; cb: THREE.Vector2[]; total: number } | null = null;
    for (const x of cand) for (const y of cand) {
      if (x === y || !x.a || !y.b) continue;
      const total = largo(x.a) + largo(y.b);
      if (!mejor || total < mejor.total) mejor = { a: x.m, b: y.m, ca: x.a, cb: y.b, total };
    }
    if (!mejor || mejor.total > LARGO_PAR) return;
    const { a, b, ca, cb } = mejor;
    const estar = this.T.jugar[0] + azar(a.semilla, w, 24) * (this.T.jugar[1] - this.T.jugar[0]);
    // Mientras espera al otro, mira el juego; si el otro no llega, se vuelve solo.
    a.salir(ca, p.objeto, 'mirar', esperaPar(ca, cb), this.sala.bebida, t);
    for (const m of [a, b]) this.agendas.get(m)!.ultima = reloj;
    this.pareja = { puestos: [p, q], quienes: [a, b], fase: 'ir', hasta: 0, estar, ventana: w, sale: { camino: cb, en: t + DESFASE_PAR, espera: esperaPar(ca, cb) } };
    this.quiere = false;
    this.parejas++;
    this.jugaron = new Set([a, b]);
  }

  /** Lleva la pareja de fase en fase; si uno se vuelve (le toca hablar, se apuró), el otro también. */
  private seguirPareja(actores: Actor[], t: number) {
    const par = this.pareja;
    if (!par) return;
    const [a, b] = par.quienes, [pa, pb] = par.puestos, accion = pa.accion;
    pa.uso = pb.uso = par.fase === 'jugar' ? 1 : 0;
    const presentes = par.quienes.every(m => actores.some(x => x.modelo === m));
    // El segundo, todavía sentado: si le toca hablar, no sale; si no, sale a su hora por el camino de nuevo.
    if (par.sale && presentes) {
      if (actores.find(x => x.modelo === b)!.estado === 'habla' || !b.sentado) { a.volverYa(); this.pareja = null; return; }
      if (t >= par.sale.en) {
        const otros = actores.filter(x => x.modelo.levantado).map(x => x.modelo);
        b.salir(this.ruta(b, pb, otros) ?? par.sale.camino, pb.objeto, 'mirar', par.sale.espera, this.sala.bebida, t);
        par.sale = null;
      }
    }
    const enPuesto = par.quienes.every(m => m.etapa === 'hacer');
    const enCamino = par.quienes.every(m => m.etapa === 'parar' || m.etapa === 'ir' || m.etapa === 'hacer' || (m === b && !!par.sale));
    if (!presentes || (par.fase === 'ir' ? !enCamino : !enPuesto)) {
      // Terminó (los dos ya se van) o uno abandonó: el que quede, también se vuelve.
      for (const m of par.quienes) m.volverYa();
      pa.uso = pb.uso = 0;
      this.pareja = null;
      return;
    }
    const empezar = () => {
      a.hacerYa(accion, par.estar + (SIN_CIERRE.includes(accion) ? 0 : 1), t);
      // El segundo, a contratiempo: en la charla escucha mientras el otro habla; en los juegos por turnos, juega cuando el otro terminó.
      b.hacerYa(accion === 'charlar' ? 'responder' : accion, par.estar + (SIN_CIERRE.includes(accion) ? 0 : 1), t, TURNO[accion] ?? 0);
      par.fase = 'jugar'; par.hasta = t + par.estar;
    };
    if (par.fase === 'ir' && enPuesto) {
      if (accion === 'charlar') { // se encuentran: chocan los cinco y charlan
        a.hacerYa('chocar', 1.5, t); b.hacerYa('chocar', 1.5, t);
        par.fase = 'saludo'; par.hasta = t + 1.5;
      } else empezar();
    } else if (par.fase === 'saludo' && t >= par.hasta) empezar();
    else if (par.fase === 'jugar' && t >= par.hasta && !SIN_CIERRE.includes(accion)) {
      // Fin del partido: uno festeja y el otro lo aplaude.
      const gana = azar(a.semilla, par.ventana, 25) < 0.5 ? a : b;
      gana.hacerYa('festejar', 2, t);
      (gana === a ? b : a).hacerYa('aplaudir', 2, t);
      par.fase = 'cierre'; par.hasta = t + 2;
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
    this.hablaba = habla;
    this.reacciones = this.reacciones.filter(r => {
      if (reloj < r.en) return true;
      const actor = actores.find(x => x.modelo === r.m);
      if (actor && actor.estado !== 'habla' && r.m.sentado) r.m.hacer(r.a, t, null, this.sala.bebida);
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
      const d = a.posicion.distanceTo(b.posicion);
      if (d > 0.7) continue;
      if (a.rumbo.dot(b.posicion.clone().sub(a.posicion)) <= 0) continue; // el otro no está adelante
      const deFrente = b.caminando && b.rumbo.dot(a.posicion.clone().sub(b.posicion)) > 0;
      // Va detrás de otro que camina para el mismo lado, o vienen de frente y el otro salió antes: espera.
      if (b.caminando && (!deFrente || b.salio < a.salio)) { a.pausa = true; continue; }
      if (!this.grilla?.lista || !a.rodear(this.grilla, this.cerca([b]))) { a.pausa = true; if (deFrente) b.volverYa(); }
    }
  }
}
