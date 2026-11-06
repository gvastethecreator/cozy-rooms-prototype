// Personajes 3D hechos con código: uno por cada id de assets/personajes/catalogo.json. Cada archivo `<id>.ts`
// exporta por defecto su `Descripcion` y se carga aparte, cuando alguien de la sala lo usa.
import * as THREE from 'three';
export { calentar } from './armador';
import { construir, instanciar, liberarModelo, liberarPlantilla, CONTORNO, CONTORNO_Z, PIXEL, type Descripcion, type Modelo, type Plantilla } from './armador';
import { Animador, type Estado, type Gesto } from './animacion';
import { pintarCara, type Emocion, type Expresion } from './cara';
import { ACCIONES, TRAMO, crearObjeto, hablaEnCharla, ubicar, type Accion, type Objeto, type Sentada } from './acciones';
import type { AccionDePie, Lugar } from '../salas';
import type { Grilla } from './rutinas';

export type { Estado, Gesto, Emocion };
export { Rutinas } from './rutinas';

const ARCHIVOS = import.meta.glob<{ default: Descripcion }>(['./*.ts', '!./index.ts', '!./armador.ts', '!./animacion.ts', '!./cara.ts', '!./prueba.ts', '!./acciones.ts', '!./rutinas.ts']);
const ruta = (id: string) => `./${id}.ts`;
export const conArchivo = () => Object.keys(ARCHIVOS).map(r => r.slice(2, -3));

/**
 * Contorno: un píxel de la imagen final (240 filas en Soft CRT) para que se lea a tamaño de sala, y nunca menos
 * que el trazo de las hojas al acercar o sin CRT. `mundoPorPixel`: unidades de la sala por píxel final. También
 * fija el trazo mínimo de las caras pintadas (3/4 de píxel final), que se aplica al repintarlas.
 * En perspectiva, `porMetro` es el píxel final por metro de distancia: el shader lo multiplica por la de cada
 * vértice, y `mundoPorPixel` es el de la distancia del encuadre (ponytail: las caras usan ese valor para todos).
 */
export const fijarContorno = (mundoPorPixel: number, porMetro = 0) => {
  // En perspectiva, en píxeles: el trazo de las hojas (0,022) medido en píxeles a la distancia del encuadre.
  CONTORNO.value = porMetro ? 0.022 / mundoPorPixel : Math.max(0.022, mundoPorPixel);
  CONTORNO_Z.value = porMetro;
  PIXEL.value = mundoPorPixel;
};

// Armado por partes: a lo sumo ~4 ms por cuadro, para que entrar a una sala con ocho personajes no dé tirones.
const cola: { it: Generator<void, Plantilla>; listo: (p: Plantilla) => void; fallo: (e: unknown) => void }[] = [];
function trabajar() {
  const t0 = performance.now();
  while (cola.length && performance.now() - t0 < 4) {
    const x = cola[0];
    try {
      const r = x.it.next();
      if (r.done) { cola.shift(); x.listo(r.value); }
    } catch (e) { cola.shift(); x.fallo(e); }
  }
  if (cola.length) requestAnimationFrame(trabajar);
}
const armarDeAPoco = (d: Descripcion, id: string) => new Promise<Plantilla>((listo, fallo) => {
  cola.push({ it: construir(d, id), listo, fallo });
  if (cola.length === 1) requestAnimationFrame(trabajar);
});

/** Una plantilla por personaje, compartida por sus copias; se libera con la última. */
const plantillas = new Map<string, { carga: Promise<{ d: Descripcion; pl: Plantilla }>; copias: number }>();
function soltar(id: string) {
  const e = plantillas.get(id);
  if (!e || --e.copias > 0) return;
  plantillas.delete(id);
  void e.carga.then(({ pl }) => liberarPlantilla(pl)).catch(() => {});
}

/** Las copias aparecen de a una por cuadro: su primer dibujo (huesos, cara, subida a la GPU) no se junta. */
let turno = Promise.resolve();
const unoPorCuadro = () => (turno = turno.then(() => new Promise<void>(ok => requestAnimationFrame(() => ok()))));

/** El personaje armado. Quien lo recibe lo libera con `liberar()`. */
export async function crearPersonaje3D(id: string, semilla: number): Promise<Personaje3D> {
  if (!(ruta(id) in ARCHIVOS)) throw new Error(`Missing 3D character: ${id}`);
  let e = plantillas.get(id);
  if (!e) {
    e = { carga: ARCHIVOS[ruta(id)]().then(async m => ({ d: m.default, pl: await armarDeAPoco(m.default, id) })), copias: 0 };
    plantillas.set(id, e);
  }
  e.copias++;
  try {
    const { d, pl } = await e.carga;
    await unoPorCuadro();
    return new Personaje3D(id, d, pl, semilla);
  } catch (error) {
    soltar(id);
    throw error;
  }
}

/** Etapas de una salida: levantarse, ir, hacer la acción, volver, girar hacia el asiento y sentarse. */
type Fase = 'sentado' | 'parar' | 'ir' | 'hacer' | 'charla' | 'volver' | 'girar' | 'sentar';
const LEVANTA = 0.8;      // s para levantarse o sentarse
const VELOCIDAD = 0.8;    // unidades de la sala por segundo
const ZANCADA = { pasos: 0.2, salta: 0.3, desliza: 0.25, flota: 0.5 }; // avance por medio ciclo del paso
const suave = (k: number) => k * k * (3 - 2 * k);
const angulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const M = { a: new THREE.Matrix4(), b: new THREE.Matrix4() };
/** Medio largo de cada objeto de mano (en la sala, con la escala del personaje), medido una vez. */
const RADIOS = new WeakMap<THREE.Object3D, number>();
const radioDe = (g: THREE.Object3D) => {
  if (!RADIOS.has(g)) RADIOS.set(g, new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).length() / 2);
  return RADIOS.get(g)!;
};
const Q = { v3: new THREE.Vector3(), a: new THREE.Quaternion(), b: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector2(), h: new THREE.Vector3(), o: new THREE.Vector3(), d: new THREE.Vector3() };
/**
 * Dónde pinta la boca cada plantilla, en fracciones del lienzo [u, v, medio ancho]: el centro de lo que cambia al
 * abrirla y la mitad de su ancho. Se mide una vez, pintando la cara cerrada y abierta. Null si la cara no pinta boca
 * (un pico 3D, una pantalla sin boca).
 */
const BOCAS = new WeakMap<Plantilla, [number, number, number] | null>();
function bocaPintada(d: Descripcion, pl: Plantilla) {
  if (BOCAS.has(pl)) return BOCAS.get(pl)!;
  const c = d.cara, l = pl.cara?.lienzo;
  let r: [number, number, number] | null = null;
  if (c && l && (c.pintar || c.estilo)) {
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    [g.canvas.width, g.canvas.height] = l;
    const pinta = (boca: number) => {
      const e: Expresion = { boca, parpado: 0, ceja: 0, mirada: 0, propio: 0, estado: 'quieto', t: 0, emocion: null, fuerza: 0, chico: false };
      g.clearRect(0, 0, l[0], l[1]);
      if (c.pintar) c.pintar(g, l[0], l[1], e); else pintarCara(c.estilo!, g, l[0], l[1], e);
      return g.getImageData(0, 0, l[0], l[1]).data;
    };
    const a = pinta(0), b = pinta(1);
    let n = 0, su = 0, sv = 0, u0 = Infinity, u1 = -Infinity;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) < 60) continue;
      const x = (i / 4) % l[0];
      su += x; sv += Math.floor(i / 4 / l[0]); n++; u0 = Math.min(u0, x); u1 = Math.max(u1, x);
    }
    if (n > 4) r = [su / n / l[0], sv / n / l[1], (u1 - u0) / 2 / l[0]];
  }
  BOCAS.set(pl, r);
  return r;
}
/**
 * Cuánto sobresale la cabeza delante de la ventana de la cara (ojos saltones, bigote, nariz): una grilla de RN × RN
 * sobre la ventana agrandada a 1,5 veces, con la z más adelantada de cada celda menos la de la ventana, en medidas
 * del modelo (−∞ donde no hay nada). Cuentan el hueso de la cara y los que cuelgan de él, salvo los brazos (los de
 * Clanky cuelgan de la caja). Se mide una vez por plantilla, en la pose de reposo.
 */
const RN = 8, RELIEVES = new WeakMap<Plantilla, Float32Array | null>();
function relieve(d: Descripcion, pl: Plantilla) {
  if (RELIEVES.has(pl)) return RELIEVES.get(pl)!;
  const c = d.cara;
  let r: Float32Array | null = null;
  const raiz = c ? pl.huesos.findIndex(h => h.nombre === c.en) : -1;
  if (c && pl.cara && raiz >= 0) {
    const vale = pl.huesos.map((_, i) => {
      for (let k = i; k >= 0; k = pl.huesos[k].padre) { if (/^(brazo|antebrazo|mano)/.test(pl.huesos[k].nombre)) return false; if (k === raiz) return true; }
      return false;
    });
    const k = pl.cara.ancho / c.t[0], x0 = (c.pos[0] - c.t[0] * 0.75) * k, y1 = (c.pos[1] + c.t[1] * 0.75) * k, z0 = c.pos[2] * k;
    const pos = pl.geo.attributes.position, si = pl.geo.attributes.skinIndex;
    r = new Float32Array(RN * RN).fill(-Infinity);
    for (let i = 0; i < pos.count; i++) {
      if (!vale[si.getX(i)]) continue;
      const cu = Math.floor((pos.getX(i) - x0) / (c.t[0] * 1.5 * k) * RN), cv = Math.floor((y1 - pos.getY(i)) / (c.t[1] * 1.5 * k) * RN);
      if (cu >= 0 && cv >= 0 && cu < RN && cv < RN) r[cv * RN + cu] = Math.max(r[cv * RN + cu], pos.getZ(i) - z0);
    }
  }
  RELIEVES.set(pl, r);
  return r;
}
/** Lo más adelantado del relieve (≥ 0) entre [u0, u1] × [v0, v1] de la ventana de la cara (fracciones; pueden salirse). */
function sobresale(r: Float32Array | null, u0: number, u1: number, v0: number, v1: number) {
  if (!r) return 0;
  const g = (x: number) => Math.min(RN - 1, Math.max(0, Math.floor((x + 0.25) / 1.5 * RN)));
  let m = 0;
  for (let cv = g(v0); cv <= g(v1); cv++) for (let cu = g(u0); cu <= g(u1); cu++) m = Math.max(m, r[cv * RN + cu]);
  return m;
}
/**
 * La mano con el objeto, respecto de la boca [arriba, adelante] en medidas de la mano: sostenido abajo y en el sorbo o
 * el mordisco (el vaso se inclina hacia la cara, así que el borde queda detrás de la mano).
 */
const A_LA_BOCA: Partial<Record<Objeto, [[number, number], [number, number]]>> = {
  vaso: [[-0.2, 0.12], [-0.07, 0.11]], taza: [[-0.17, 0.12], [-0.05, 0.1]], galleta: [[-0.15, 0.1], [-0.05, 0.03]],
};

/** Dos que se acercan en un encuentro no quedan a menos de esto (centro a centro). */
const JUNTOS = 0.46;

export class Personaje3D {
  readonly grupo: THREE.Group;
  private modelo: Modelo;
  private animador: Animador;
  private sitio: Lugar | null = null;
  private yaw = 0;
  /** Velocidad del giro del cuerpo (rad/s). */
  private giro = 0;
  private y = 0;
  private asiento = { pos: new THREE.Vector3(), yaw: 0 };

  // Rutinas: las decide `Rutinas` (rutinas.ts); acá se ejecutan.
  /** Lo maneja un director de rutinas: el animador no elige sus propios gestos. */
  dirigido = false;
  /** Este cuadro espera: otro le cierra el paso. */
  pausa = false;
  /** Cuándo salió (prioridad al cruzarse) y a qué objeto va. */
  salio = 0;
  destino: THREE.Vector2 | null = null;
  readonly rumbo = new THREE.Vector2();
  readonly posicion = new THREE.Vector2();
  readonly tieneMano: boolean;
  readonly tienePropio: boolean;
  private fase: Fase = 'sentado';
  private s = 0;
  private pie = new THREE.Vector2();
  private camino: THREE.Vector2[] = [];
  private tramo = 0;
  private historia: THREE.Vector2[] = [];
  private tarea: { accion: Accion; dur: number; inicio: number } | null = null;
  private bebida: Objeto = 'taza';
  private mirarA: { v: THREE.Vector3; hasta: number } | null = null;
  /** Un asiento ajeno (el sofá junto a otro, la hamaca): se sienta ahí mientras dura la tarea. `pie`: dónde se paró. */
  private prestado: { pos: THREE.Vector3; yaw: number; pie: THREE.Vector2; listo: boolean; l: Lugar } | null = null;
  private objetos = new Map<Objeto, THREE.Group>();
  private rodeo = -Infinity;
  private rodeoBien = false;
  private t = 0;
  /**
   * Con quién charla o se encuentra ahora (lo fija `Rutinas` cada cuadro). La cabeza va a quien habla (si habla él,
   * a quien escucha; de a tres, medio tramo a cada uno) y la mano derecha, a la del otro (`Def.alcanza`).
   */
  con: Personaje3D[] = [];
  /** A quién le habla cuando le toca hablar en la ronda (lo fija `Rutinas`). */
  oyente: Personaje3D | null = null;
  /** De pie en un encuentro: dónde se paró al llegar y cuánto se acercó al otro desde ahí, y hacia dónde. */
  private base = new THREE.Vector2();
  private acerca = 0;
  private haciaOtro = new THREE.Vector2();
  private alcancePunto = new THREE.Vector3();
  private bocaPunto = new THREE.Vector3();
  private apartado = new THREE.Vector3();
  private apartarPeso = 0;
  private apartadoSuave = new THREE.Vector3();
  /** Dónde va el objeto de mano desde la muñeca, en el espacio del personaje (lo pone `objetosDeMano`). */
  private puntaLocal = new THREE.Vector3();
  private dtCuadro = 0;

  constructor(readonly id: string, private d: Descripcion, private pl: Plantilla, readonly semilla: number) {
    this.modelo = instanciar(pl, d);
    this.grupo = this.modelo.raiz;
    this.grupo.name = id;
    this.grupo.visible = false;
    this.animador = new Animador(this.modelo, d, pl, semilla);
    this.animador.apartar = mano => this.apartar(mano);
    this.animador.gesto('saludar', performance.now() / 1000 + 0.6); // llega y saluda
    this.tieneMano = !!this.modelo.juntas.manoD;
    this.tienePropio = !!d.caracter.gestoPropio;
  }

  get lugar() { return this.sitio; }
  get sentado() { return this.fase === 'sentado'; }
  get levantado() { return this.fase !== 'sentado'; }
  get etapa() { return this.fase; }
  /** En el tramo entre el asiento y la primera celda libre (fuera de la grilla, a propósito). */
  get enBorde() { return (this.fase === 'ir' && this.tramo <= 1) || (this.fase === 'volver' && this.tramo >= this.camino.length - 1); }
  get caminando() { return this.fase === 'ir' || this.fase === 'volver'; }
  /** La acción en curso (para revisar). */
  get accionActual() { return this.animador.accion?.a ?? null; }
  /** Sentado en un asiento ajeno (fuera de la grilla, a propósito). */
  get enPrestado() { return !!this.prestado && this.fase === 'hacer'; }

  /**
   * Sentado: la cadera sobre el asiento y la rodilla en su borde de adelante. Si el asiento es bajo, las piernas
   * se estiran hacia adelante para que la suela no atraviese el piso. Los que flotan quedan sobre el centro.
   * La escena lo llama en cada cambio de la sala: si anda de pie y el asiento es el mismo, sigue en lo suyo.
   */
  sentar(l: Lugar | null) {
    const otro = l !== this.sitio;
    this.sitio = l;
    this.grupo.visible = !!l;
    if (!l) { this.fase = 'sentado'; return; }
    const r = this.pl.rodilla;
    const avance = !this.d.flota && r ? THREE.MathUtils.clamp(l.frente - r[0], -0.12, 0.2) : 0;
    this.asiento.pos.set(l.pos.x + l.mira.x * avance, l.pos.y, l.pos.z + l.mira.y * avance);
    this.asiento.yaw = Math.atan2(l.mira.x, l.mira.y);
    const libre = r ? l.pos.y + r[1] - 0.025 : 0; // piso en y = 0
    this.animador.piernaBase = r && this.d.estira !== false && this.pl.caida > libre ? -Math.acos(THREE.MathUtils.clamp(libre / this.pl.caida, 0, 1)) : 0;
    if (otro || this.fase === 'sentado') this.alAsiento();
  }

  private alAsiento() {
    this.fase = 'sentado'; this.s = 0; this.destino = null; this.tarea = null; this.prestado = null;
    this.grupo.position.copy(this.asiento.pos);
    this.y = this.asiento.pos.y;
    this.yaw = this.asiento.yaw; this.giro = 0;
    this.grupo.rotation.y = this.yaw;
    this.posicion.set(this.asiento.pos.x, this.asiento.pos.z);
    this.animador.pie = this.animador.marcha = 0;
  }

  gesto(g: Gesto, t: number) { this.animador.gesto(g, t); }

  /**
   * Una emoción en la cara (y un poco en el cuerpo) durante `s` segundos: 'alegre' (ojos «^ ^», sonrisa y
   * mejillas), 'sorpresa' (ojos grandes, cejas arriba, boca en «o»), 'enojo' (cejas y párpados hacia adentro,
   * boca para abajo) o 'triste'. Las reacciones de las rutinas (reír, aplaudir, festejar, sorprenderse) ya ponen la
   * suya solas; esto es para pedirla aparte. Sirve sentado y de pie.
   */
  expresion(tipo: Emocion, s = 2) { this.animador.expresion(tipo, this.t, s); }

  /** Sin acción en curso. */
  libre(t: number) { return this.animador.libre(t); }

  /**
   * Una acción sentado. `mira`: hacia dónde girar la cabeza (para `contemplar`, o hacia quien vino a sentarse al
   * lado). También las de los encuentros (`charlar`, `mostrar`), con `dur` propia.
   */
  hacer(a: Sentada | Gesto | Accion, t: number, mira: THREE.Vector2 | null, bebida: Objeto, dur?: number) {
    if (!this.sentado) return;
    if (a === 'saludar' || a === 'asentir' || a === 'mirar' || a === 'propio') { this.animador.gesto(a, t); return; }
    this.bebida = bebida;
    this.animador.hacer(a, t, dur);
    this.mirarA = mira ? { v: new THREE.Vector3(mira.x, 1, mira.y), hasta: t + (dur ?? ACCIONES[a].dur) } : null;
  }

  /**
   * Se levanta y recorre `camino` (el primer punto, delante del asiento); hace `accion` `dur` s junto a `objeto`.
   * Con `sentarEn`, al llegar se sienta en ese asiento (el sofá junto a otro) y se levanta antes de volver.
   */
  salir(camino: THREE.Vector2[], objeto: THREE.Vector2, accion: AccionDePie | Accion, dur: number, bebida: Objeto, t: number, sentarEn?: Lugar) {
    if (!this.sentado || !this.sitio) return;
    this.prestado = sentarEn ? { pos: sentarEn.pos, yaw: Math.atan2(sentarEn.mira.x, sentarEn.mira.y), pie: camino[camino.length - 1].clone(), listo: false, l: sentarEn } : null;
    // Sentado al lado de otro, la cabeza va hacia él (si nadie habla).
    this.mirarA = sentarEn ? { v: new THREE.Vector3(objeto.x, 1, objeto.y), hasta: Infinity } : null;
    this.fase = 'parar'; this.salio = t; this.destino = objeto; this.bebida = bebida;
    this.pie.copy(camino[0]);
    this.camino = camino; this.tramo = 1; this.historia = [camino[0].clone()];
    this.tarea = { accion, dur, inicio: 0 };
    this.animador.accion = null;
    if (!sentarEn) this.mirarA = null;
  }

  /** Deja lo que estaba haciendo y vuelve por donde vino. */
  volverYa() {
    if (this.prestado && this.fase === 'hacer') { this.tarea!.dur = 0; return; } // primero se para
    if (this.fase === 'ir' || this.fase === 'hacer') this.darVuelta();
  }

  /** Ya en su lugar de pie, cambia lo que hace (los juegos de a dos: empezar juntos, festejar). `adelanto`: s ya andados del ciclo. */
  hacerYa(a: Accion, dur: number, t: number, adelanto = 0) {
    if (this.fase !== 'hacer' || !this.tarea) return;
    this.tarea = { accion: a, dur, inicio: t };
    this.animador.hacer(a, t - adelanto, dur + adelanto);
  }

  /** Al cruzarse con otro: lo mira y lo saluda con la cabeza. */
  saludarA(otro: THREE.Vector2, t: number) {
    this.mirarA = { v: new THREE.Vector3(otro.x, 1, otro.y), hasta: t + 1.6 };
    this.animador.gesto('asentir', t);
  }

  private darVuelta() {
    this.camino = [this.posicion.clone(), ...[...this.historia].reverse()];
    this.tramo = 1; this.fase = 'volver'; this.animador.accion = null; this.acerca = 0;
  }

  /** Rehace el tramo que le falta esquivando `bloqueo`. Falso si no hay camino. Como mucho una vez por segundo. */
  rodear(g: Grilla, bloqueo?: (c: THREE.Vector2) => boolean) {
    if (this.t - this.rodeo < 1) return this.rodeoBien;
    this.rodeo = this.t;
    this.rodeoBien = false;
    const resto = this.camino.slice(this.tramo);
    let k = resto.length - 1;
    while (k > 0 && !g.libreEn(resto[k])) k--; // el último tramo (al asiento) no está en la grilla
    const desde = g.cercana(this.posicion.x, this.posicion.y, 0.3);
    const nueva = desde && resto.length ? g.camino(desde, resto[k], bloqueo) : null;
    if (!nueva) return false;
    this.camino = [this.posicion.clone(), ...nueva.slice(1), ...resto.slice(k + 1)];
    // Donde dobló queda en la historia: al volver, rehace el mismo quiebre en vez de cortar por encima de un mueble.
    if (this.fase === 'ir') this.historia.push(this.posicion.clone());
    this.tramo = 1;
    return (this.rodeoBien = true);
  }

  /** Avanza por el camino a su velocidad (más lento si todavía está girando); true al llegar al final. */
  private seguir(dt: number, apurado: boolean) {
    const objetivo = this.camino[this.tramo];
    if (!objetivo) return true;
    const dir = Q.v.subVectors(objetivo, this.posicion);
    if (dir.lengthSq() > 1e-8) this.rumbo.copy(dir).normalize();
    const giro = angulo(Math.atan2(this.rumbo.x, this.rumbo.y) - this.yaw);
    let resto = (this.pausa ? 0 : VELOCIDAD * (apurado ? 1.6 : 1)) * Math.max(0, Math.cos(giro)) * dt, andado = 0;
    while (resto > 0 && this.tramo < this.camino.length) {
      const p = this.camino[this.tramo], d = this.posicion.distanceTo(p);
      if (d <= resto) {
        this.posicion.copy(p); resto -= d; andado += d; this.tramo++;
        if (this.fase === 'ir') this.historia.push(p.clone());
      } else {
        this.posicion.lerp(p, resto / d); andado += resto; resto = 0;
      }
    }
    this.animador.paso += andado / ZANCADA[this.animador.anda] * Math.PI;
    return this.tramo >= this.camino.length;
  }

  /** La salida, cuadro a cuadro. Quien habla no camina: se queda donde está, mirando a la ronda. */
  private andar(estado: Estado, t: number, dt: number, mov: boolean, fin: boolean) {
    if (this.fase === 'sentado' || !this.sitio) return;
    if (!mov) { this.alAsiento(); return; } // movimiento reducido: de vuelta en su lugar
    const habla = estado === 'habla', apurado = fin || estado === 'ausente';
    const sx = this.asiento.pos.x, sz = this.asiento.pos.z;
    let meta: number | null = null, moviendo = false;
    switch (this.fase) {
      case 'parar':
        if (habla || apurado) { this.fase = 'sentar'; break; } // a medio levantarse: se vuelve a sentar
        this.s = Math.min(1, this.s + dt / LEVANTA);
        this.posicion.set(sx, sz).lerp(this.pie, suave(this.s));
        if (this.s >= 1) this.fase = 'ir';
        break;
      case 'ir': case 'volver':
        // Junto al asiento (recién parado o a punto de sentarse): vuelve a sentarse y habla sentado.
        if (habla && this.enBorde) { if (this.fase === 'ir') { this.darVuelta(); break; } }
        else if (habla) { if (this.fase === 'ir') this.darVuelta(); this.fase = 'charla'; break; }
        if (apurado && this.fase === 'ir') this.darVuelta();
        moviendo = !this.pausa;
        if (this.seguir(dt, apurado)) {
          if (this.fase === 'ir' && this.tarea) {
            this.fase = 'hacer'; this.tarea.inicio = t;
            this.animador.hacer(this.tarea.accion, t, this.tarea.dur);
            this.base.copy(this.posicion); this.acerca = 0;
          } else this.fase = 'girar';
        }
        meta = Math.atan2(this.rumbo.x, this.rumbo.y);
        break;
      case 'hacer': {
        const o = this.destino!, tarea = this.tarea!, p = this.prestado;
        if (p) {
          // En un asiento ajeno: se sienta de espaldas al asiento, hace lo suyo y se para antes de volver. Si le toca
          // hablar, habla sentado ahí (la tarea espera).
          meta = p.yaw;
          if (habla) tarea.inicio += dt;
          const irse = apurado || t - tarea.inicio >= tarea.dur;
          this.s = irse ? Math.min(1, this.s + dt / LEVANTA) : Math.abs(angulo(p.yaw - this.yaw)) < 0.3 || p.listo ? Math.max(0, this.s - dt / LEVANTA) : this.s;
          if (this.s <= 0) p.listo = true;
          this.posicion.set(p.pos.x, p.pos.z).lerp(p.pie, suave(this.s));
          if (irse && this.s >= 1) { this.prestado = null; this.mirarA = null; this.darVuelta(); }
          break;
        }
        if (this.acercarse(t, dt)) moviendo = true;
        meta = Math.atan2(o.x - this.posicion.x, o.y - this.posicion.y);
        if (habla) { this.darVuelta(); this.fase = 'charla'; }
        else if (apurado || t - tarea.inicio >= tarea.dur) this.darVuelta();
        break;
      }
      case 'charla': // habla donde está, mirando al centro de la sala, donde está la ronda
        meta = Math.atan2(-this.posicion.x, -this.posicion.y);
        if (!habla) this.fase = 'volver';
        break;
      case 'girar':
        meta = this.asiento.yaw;
        if (Math.abs(angulo(meta - this.yaw)) < 0.08) this.fase = 'sentar';
        break;
      case 'sentar':
        meta = this.asiento.yaw;
        this.s = Math.max(0, this.s - dt / LEVANTA);
        this.posicion.set(sx, sz).lerp(this.pie, suave(this.s));
        if (this.s <= 0) { this.alAsiento(); return; }
        break;
    }
    // Gira con su resorte, nunca a más de 6 rad/s y acelerando de a poco (en 0,2 s llega a lo máximo): dar media
    // vuelta de golpe (le toca hablar, se va de un juego) no es un salto, tampoco de la mano de un brazo largo.
    const quiere = meta === null ? 0 : THREE.MathUtils.clamp(angulo(meta - this.yaw) * 7, -6, 6);
    this.giro += THREE.MathUtils.clamp(quiere - this.giro, -30 * dt, 30 * dt);
    if (meta !== null && dt > 0 && Math.abs(angulo(meta - this.yaw)) < Math.abs(this.giro * dt)) { this.yaw = meta; this.giro = 0; }
    else this.yaw += this.giro * dt;
    const a = this.animador;
    a.marcha += ((moviendo ? 1 : 0) - a.marcha) * Math.min(1, dt * 6);
    a.pie = suave(this.s);
    this.y = THREE.MathUtils.lerp(this.prestado && this.fase === 'hacer' ? this.prestado.pos.y : this.asiento.pos.y, this.altoDePie, a.pie);
    if (a.anda === 'salta') this.y += 0.07 * Math.abs(Math.sin(a.paso)) * a.marcha;
    this.grupo.position.set(this.posicion.x, this.y, this.posicion.y);
  }

  /**
   * De pie en un encuentro: da un paso hacia el otro lo que le faltó al brazo para llegar (`Animador.falta`) mientras
   * la acción lo pida (`Def.alcanza.cerca`), sin quedar a menos de JUNTOS, y después vuelve a su lugar. Lo que anduvo.
   */
  private acercarse(t: number, dt: number) {
    const ac = this.animador.accion, al = ac && ACCIONES[ac.a].alcanza, otro = this.con[0];
    let meta = 0;
    if (al && ac && otro) {
      this.haciaOtro.subVectors(otro.posicion, this.base);
      const d = this.haciaOtro.length(), seg = t - ac.inicio;
      if (d > 1e-3) this.haciaOtro.divideScalar(d);
      meta = THREE.MathUtils.clamp(this.acerca + this.animador.falta, 0, Math.min(0.3, Math.max(0, (d + otro.acerca - JUNTOS) / 2))) * al.cerca(seg / ac.dur, seg);
    }
    if (!this.acerca && !meta) return 0;
    const antes = this.acerca;
    this.acerca = Math.max(0, this.acerca + THREE.MathUtils.clamp(meta - this.acerca, -0.5 * dt, 0.5 * dt));
    this.posicion.copy(this.base).addScaledVector(this.haciaOtro, this.acerca);
    const paso = Math.abs(this.acerca - antes);
    this.animador.paso += paso / ZANCADA[this.animador.anda] * Math.PI;
    return paso > 0.05 * dt ? paso : 0;
  }

  /** En un encuentro: a quién mirar (ver `con`), o null. */
  private interlocutor(t: number) {
    const ac = this.animador.accion;
    if (!this.con.length || !ac) return null;
    const seg = t - ac.inicio;
    if (hablaEnCharla(ac.a, seg)) return this.con[Math.floor(seg / TRAMO * 2) % this.con.length].grupo.position;
    return (this.con.find(m => m.hablando(t)) ?? this.con[0]).grupo.position;
  }

  /** En una charla de pie o en el sofá, si ahora es su frase. */
  hablando(t = this.t) {
    const ac = this.animador.accion;
    return !!ac && !!hablaEnCharla(ac.a, t - ac.inicio);
  }

  /** Hombro derecho en el mundo (sin brazos, un poco debajo de la coronilla). */
  hombro(v: THREE.Vector3) {
    const b = this.modelo.juntas.brazoD;
    if (b) return b.getWorldPosition(v);
    this.cima(v);
    return v.setY(v.y - 0.25);
  }

  /**
   * El momento fuerte que viene en lo que hace (los vasos que se tocan, el vaso que pasa de mano, los cinco, el tiro,
   * el festejo, la sorpresa al ver el celular), para que la cámara corte a tiempo: `falta` en segundos, negativo si
   * ya pasó (hasta medio segundo). Null si lo que hace no tiene uno.
   */
  momento(t = this.t): { accion: Accion; falta: number } | null {
    const ac = this.animador.accion, picos = ac && t - ac.inicio < ac.dur ? ACCIONES[ac.a].picos?.(ac.dur) : null;
    if (!ac || !picos) return null;
    const seg = t - ac.inicio, p = picos.find(x => x - seg > -0.5);
    return p === undefined ? null : { accion: ac.a, falta: p - seg };
  }

  /** Altura de la cadera parado: con piernas, muslo más canilla; sin piernas, en el piso; flotando, la del asiento. */
  get altoDePie() {
    const r = this.pl.rodilla, a = this.animador.anda;
    return a === 'pasos' && r ? r[0] + this.pl.caida + 0.01 : a === 'salta' || a === 'desliza' ? 0.02 : this.asiento.pos.y;
  }

  animar(estado: Estado, t: number, dt: number, mov: boolean, fin: boolean, haciaQuien: THREE.Vector3 | null) {
    this.t = t;
    this.dtCuadro = mov ? dt : 0;
    this.animador.propios = !this.dirigido;
    this.andar(estado, t, dt, mov, fin);
    // Hacia quién gira la cabeza: quien habla o, mientras contempla, el punto de interés. Haciendo algo de pie, a lo suyo.
    const mira = this.mirarA && t < this.mirarA.hasta && (this.animador.accion || this.caminando) ? this.mirarA.v : null;
    // En un encuentro, a quien habla en él. Haciendo algo de pie, a quien habla en la ronda si alguien habla; si no, a lo
    // suyo. Si le toca hablar en la ronda, a quien le habla (`oyente`).
    const oye = estado === 'habla' ? this.oyente?.grupo.position ?? null : null;
    const hacia = this.interlocutor(t) ?? (this.fase === 'charla' ? oye : this.fase === 'hacer' && !this.prestado ? haciaQuien : this.caminando && mira ? mira : haciaQuien ?? mira ?? oye);
    let objetivo: number | null = null;
    if (hacia && this.sitio) {
      // Ángulo local: positivo a su izquierda (+x local).
      const dx = hacia.x - this.grupo.position.x, dz = hacia.z - this.grupo.position.z;
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      objetivo = Math.atan2(dx * c + dz * s, -dx * s + dz * c);
    }
    const f = this.d.flota;
    if (f) {
      const k = mov && !fin ? 1 : 0, ritmo = f.ritmo * (estado === 'ausente' ? 0.5 : 1);
      this.grupo.position.y = this.y + f.amplitud * (1 + Math.sin(t * ritmo) * k) * (estado === 'ausente' ? 0.4 : 1);
      this.grupo.rotation.set(Math.sin(t * ritmo * 0.5 + 1) * 0.04 * k, this.yaw + this.animador.deLado, Math.sin(t * ritmo * 0.7) * 0.05 * k);
    } else {
      // El cangrejo camina de costado. En un asiento que se hamaca, se inclina con él (de pie, nada).
      const ladea = this.prestado && this.fase === 'hacer' ? (this.prestado.l.balanceo ?? 0) * (1 - this.animador.pie) : 0;
      this.grupo.rotation.set(ladea, this.yaw + this.animador.deLado, 0, 'YXZ');
    }
    // La mano al encuentro de la del otro: al medio entre los dos hombros, frenada `hueco` antes.
    const ac = this.animador.accion, al = ac && mov && this.con.length ? ACCIONES[ac.a].alcanza : undefined;
    if (al && ac) {
      const yo = this.hombro(Q.h), el = this.con[0].hombro(Q.o), dir = Q.d.subVectors(yo, el).setY(0).normalize(), seg = t - ac.inicio;
      this.alcancePunto.addVectors(yo, el).multiplyScalar(0.5).addScaledVector(dir, al.hueco).y += al.alto;
      this.animador.alcance = { punto: this.alcancePunto, peso: al.peso(seg / ac.dur, seg) };
    } else this.animador.alcance = null;
    // Beber o comer: la mano lleva el objeto a la boca (si no está yendo al encuentro del otro).
    if (ac && mov && !(this.animador.alcance && this.animador.alcance.peso > 0.001)) this.animador.alcance = this.aLaBoca(ac, t) ?? this.animador.alcance;
    this.animador.animar(estado, t, dt, mov, fin, objetivo);
    this.objetosDeMano(t, mov);
  }

  /** La mano derecha a la boca con lo que bebe o come (`Def.boca`), o null. */
  private aLaBoca(ac: { a: Accion; inicio: number; dur: number }, t: number) {
    const def = ACCIONES[ac.a], mano = this.modelo.juntas.manoD, seg = t - ac.inicio;
    const o = def.objeto === 'bebida' ? this.bebida : def.objeto, lugar = o && A_LA_BOCA[o];
    if (!def.boca || !mano || !lugar) return null;
    const [peso, toca] = def.boca(seg / ac.dur, seg);
    if (peso <= 0.001) return null;
    // La boca con la pose del cuadro anterior, pero con el grupo ya donde está ahora (anduvo o se paró).
    this.grupo.updateMatrixWorld(true);
    if (!this.boca(this.bocaPunto)) return null;
    const s = mano.getWorldScale(Q.o).x, [lejos, cerca] = lugar;
    // Lo que sobresale alrededor de la boca (un bigote, una nariz) corre el objeto adelante: no lo atraviesa.
    const [bu, bv, bm] = bocaPintada(this.d, this.pl) ?? [0.5, 0.75, 0.15], frente = sobresale(relieve(this.d, this.pl), bu - 0.2, bu + 0.2, bv - 0.25, bv + 0.1);
    const adelante = Q.d.set(0, 0, 1).applyQuaternion(this.grupo.quaternion).setY(0).normalize();
    this.bocaPunto.addScaledVector(adelante, (THREE.MathUtils.lerp(lejos[1], cerca[1], toca) + frente) * s).y += THREE.MathUtils.lerp(lejos[0], cerca[0], toca) * s;
    // Brazo corto (Pacman): si no llega al medio de la boca, va hacia la comisura de su lado, lo justo para llegar.
    const j = this.modelo.juntas, hombro = j.brazoD?.getWorldPosition(Q.h), largo = ((j.antebrazoD?.position.length() ?? 0) + mano.position.length()) * s * 0.95;
    if (hombro && this.bocaPunto.distanceTo(hombro) > largo) {
      const lado = Q.o.set(-1, 0, 0).applyQuaternion(this.grupo.quaternion), max = bm * this.pl.cara!.ancho * s;
      for (let k = 1; k <= 4 && this.bocaPunto.distanceTo(hombro) > largo; k++) this.bocaPunto.addScaledVector(lado, max / 4);
    }
    return { punto: this.bocaPunto, peso };
  }

  /**
   * La boca en el mundo (ver `bocaPintada`); sin boca pintada (un pico o una boca 3D), abajo en la ventana de la cara,
   * que está sobre la superficie: la mandíbula queda adentro de la cabeza. Null sin cara.
   */
  private boca(v: THREE.Vector3) {
    const c = this.d.cara, pc = this.pl.cara;
    if (!c || !pc) return null;
    const [bu, bv] = bocaPintada(this.d, this.pl) ?? [0.5, 0.75], sk = this.modelo.malla.skeleton;
    const i = sk.bones.indexOf(this.modelo.juntas[c.en] ?? this.modelo.juntas.cuerpo);
    return v.set(c.pos[0] + (bu - 0.5) * c.t[0], c.pos[1] + (0.5 - bv) * c.t[1], c.pos[2]).multiplyScalar(pc.ancho / c.t[0])
      .applyMatrix4(sk.boneInverses[i]).applyMatrix4(sk.bones[i].matrixWorld);
  }

  /**
   * La mano no atraviesa la cara: si, con la pose de la acción, lo que tiene en la mano (o la mano) queda dentro de la
   * cabeza o pegado a ella delante de la ventana de la cara, la corre hacia adelante hasta su superficie (`relieve`:
   * los ojos saltones de la rana, el bigote de la tostadora). Lo pide `Animador.alcanzar` cuando no hay otro alcance,
   * con la mano en la pose de la acción, antes de moverla. Null si no hace falta.
   */
  private apartar(mano: THREE.Bone) {
    const meta = this.metaApartar(mano), dt = this.dtCuadro;
    // El peso sube y baja de a poco (en ~0,2 s): la pose del brazo y la del alcance no son iguales, y de golpe salta.
    this.apartarPeso = dt > 0 ? this.apartarPeso + THREE.MathUtils.clamp(meta - this.apartarPeso, -5 * dt, 5 * dt) : meta;
    if (meta <= 0) mano.getWorldPosition(this.apartado); // saliendo: hacia donde ya está la mano
    // El punto también se suaviza: el relieve va por celdas y, al pasar de una a otra, el límite cambia de golpe.
    if (this.apartarPeso <= 0.001 || dt <= 0) this.apartadoSuave.copy(this.apartado);
    else this.apartadoSuave.lerp(this.apartado, Math.min(1, dt * 10));
    return this.apartarPeso > 0.001 ? { punto: this.apartadoSuave, peso: this.apartarPeso } : null;
  }

  /** Cuánto hace falta apartar (0 a 1) y adónde (`apartado`, la muñeca corrida). */
  private metaApartar(mano: THREE.Bone) {
    const c = this.d.cara, r = relieve(this.d, this.pl), sk = this.modelo.malla.skeleton;
    const i = c ? sk.bones.indexOf(this.modelo.juntas[c.en] ?? this.modelo.juntas.cuerpo) : -1;
    if (!c || !r || i < 0) return 0;
    sk.bones[i].updateWorldMatrix(true, false);
    // La punta: el objeto donde lo pone `objetosDeMano` (en el espacio del personaje desde la muñeca), o la mano.
    const k = this.pl.cara!.ancho / c.t[0], obj = [...this.objetos.values()].find(g => g.visible), muneca = mano.getWorldPosition(Q.h);
    const punta = Q.d.copy(this.puntaLocal).multiplyScalar(obj ? 1 : 0).applyQuaternion(this.grupo.getWorldQuaternion(Q.b)).multiplyScalar(this.grupo.getWorldScale(Q.o).x).add(muneca);
    const ag = this.d.caracter.agarre;
    if (obj && ag) punta.add(Q.o.set(...ag).applyQuaternion(mano.getWorldQuaternion(Q.b)).multiplyScalar(mano.getWorldScale(Q.v3).x));
    const m = M.a.multiplyMatrices(sk.bones[i].matrixWorld, sk.boneInverses[i]), p = Q.o.copy(punta).applyMatrix4(M.b.copy(m).invert());
    const u = (p.x / k - c.pos[0]) / c.t[0] + 0.5, v = 0.5 - (p.y / k - c.pos[1]) / c.t[1];
    if (u < -0.25 || u > 1.25 || v < -0.25 || v > 1.25) return 0;
    // Lo que tiene en la mano, como una bola de su tamaño alrededor del centro.
    const radio = obj ? radioDe(obj) / mano.getWorldScale(Q.v3).x : 0.03;
    const du = radio / k / c.t[0], dv = radio / k / c.t[1], z0 = c.pos[2] * k;
    const limite = z0 + sobresale(r, u - du, u + du, v - dv, v + dv) + radio + 0.01;
    if (p.z >= limite || p.z < z0 - c.t[1] * k) return 0; // delante de la cara, o muy atrás (rascándose la nuca)
    const corre = Q.v3.set(p.x, p.y, limite).applyMatrix4(m).sub(punta);
    this.apartado.copy(muneca).add(corre);
    return Math.min(1, (limite - p.z) / 0.04);
  }

  /** El objeto de la acción en curso: aparece cuando la mano sube y se va antes de que baje. */
  private objetosDeMano(t: number, mov: boolean) {
    const ac = this.animador.accion, def = ac ? ACCIONES[ac.a] : null;
    const u = ac ? (t - ac.inicio) / ac.dur : 0, seg = ac ? t - ac.inicio : 0;
    let o: Objeto | null = def?.objeto === 'bebida' ? this.bebida : def?.objeto ?? null;
    const [u0, u1] = def?.ve ?? [0.08, 0.92];
    if (!mov || !this.tieneMano || u < u0 || u > u1) o = null;
    for (const [k, g] of this.objetos) g.visible = k === o;
    if (!o) return;
    const j = this.modelo.juntas;
    let g = this.objetos.get(o);
    if (!g) {
      g = crearObjeto(o);
      (o === 'laptop' ? j.raiz : j.manoD).add(g);
      this.objetos.set(o, g);
    }
    // La laptop, en el regazo (los muslos van en la raíz).
    if (o === 'laptop') { g.position.set(0, 0.11, (this.pl.rodilla?.[0] ?? 0.2) * 0.75); return; }
    // En la mano, pero orientado en el espacio del personaje: se deshace el giro acumulado del brazo.
    const inv = Q.a.identity();
    for (let b: THREE.Object3D | null = j.manoD; b && b !== this.grupo; b = b.parent) inv.premultiply(b.quaternion);
    inv.invert();
    ubicar(o, u, seg, g.position, Q.e, ac!.a);
    this.puntaLocal.copy(g.position);
    g.position.applyQuaternion(inv);
    const ag = this.d.caracter.agarre;
    if (ag) g.position.add(Q.h.set(...ag));
    g.quaternion.copy(inv).multiply(Q.b.setFromEuler(Q.e));
  }

  /** Coronilla en el mundo, para la placa del nombre. */
  cima(v: THREE.Vector3) {
    return v.set(0, this.pl.alto + (this.d.flota?.amplitud ?? 0) + this.animador.sube, 0).applyMatrix4(this.grupo.matrixWorld);
  }

  /** Centro real de la cara en el mundo (el de su ventana, siguiendo a su hueso), para encuadrar. Sin cara, la coronilla. */
  cara(v: THREE.Vector3) {
    const c = this.d.cara, pc = this.pl.cara, sk = this.modelo.malla.skeleton;
    if (!c || !pc) return this.cima(v);
    const i = sk.bones.indexOf(this.modelo.juntas[c.en] ?? this.modelo.juntas.cuerpo); // `torso` es `cuerpo` si lo hay
    return v.fromArray(c.pos).multiplyScalar(pc.ancho / c.t[0]).applyMatrix4(sk.boneInverses[i]).applyMatrix4(sk.bones[i].matrixWorld);
  }

  liberar() {
    liberarModelo(this.modelo);
    soltar(this.id);
  }
}
