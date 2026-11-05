// Personajes 3D hechos con código: uno por cada id de assets/personajes/catalogo.json. Cada archivo `<id>.ts`
// exporta por defecto su `Descripcion` y se carga aparte, cuando alguien de la sala lo usa.
import * as THREE from 'three';
export { calentar } from './armador';
import { construir, instanciar, liberarModelo, liberarPlantilla, CONTORNO, CONTORNO_Z, PIXEL, type Descripcion, type Modelo, type Plantilla } from './armador';
import { Animador, type Estado, type Gesto } from './animacion';
import { ACCIONES, crearObjeto, ubicar, type Accion, type Objeto, type Sentada } from './acciones';
import type { AccionDePie, Lugar } from '../salas';
import type { Grilla } from './rutinas';

export type { Estado, Gesto };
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
const Q = { a: new THREE.Quaternion(), b: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector2() };

export class Personaje3D {
  readonly grupo: THREE.Group;
  private modelo: Modelo;
  private animador: Animador;
  private sitio: Lugar | null = null;
  private yaw = 0;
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
  private bebida: 'vaso' | 'taza' = 'taza';
  private mirarA: { v: THREE.Vector3; hasta: number } | null = null;
  private objetos = new Map<Objeto, THREE.Group>();
  private rodeo = -Infinity;
  private rodeoBien = false;
  private t = 0;

  constructor(readonly id: string, private d: Descripcion, private pl: Plantilla, readonly semilla: number) {
    this.modelo = instanciar(pl, d);
    this.grupo = this.modelo.raiz;
    this.grupo.name = id;
    this.grupo.visible = false;
    this.animador = new Animador(this.modelo, d, pl, semilla);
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
    this.fase = 'sentado'; this.s = 0; this.destino = null; this.tarea = null;
    this.grupo.position.copy(this.asiento.pos);
    this.y = this.asiento.pos.y;
    this.yaw = this.asiento.yaw;
    this.grupo.rotation.y = this.yaw;
    this.posicion.set(this.asiento.pos.x, this.asiento.pos.z);
    this.animador.pie = this.animador.marcha = 0;
  }

  gesto(g: Gesto, t: number) { this.animador.gesto(g, t); }

  /** Sin acción en curso. */
  libre(t: number) { return this.animador.libre(t); }

  /** Una acción sentado. `mira`: hacia dónde girar la cabeza (para `contemplar`). */
  hacer(a: Sentada | Gesto, t: number, mira: THREE.Vector2 | null, bebida: 'vaso' | 'taza') {
    if (!this.sentado) return;
    if (a === 'saludar' || a === 'asentir' || a === 'mirar' || a === 'propio') { this.animador.gesto(a, t); return; }
    this.bebida = bebida;
    this.animador.hacer(a, t);
    this.mirarA = mira ? { v: new THREE.Vector3(mira.x, 1, mira.y), hasta: t + ACCIONES[a].dur } : null;
  }

  /** Se levanta y recorre `camino` (el primer punto, delante del asiento); hace `accion` `dur` s junto a `objeto`. */
  salir(camino: THREE.Vector2[], objeto: THREE.Vector2, accion: AccionDePie, dur: number, bebida: 'vaso' | 'taza', t: number) {
    if (!this.sentado || !this.sitio) return;
    this.fase = 'parar'; this.salio = t; this.destino = objeto; this.bebida = bebida;
    this.pie.copy(camino[0]);
    this.camino = camino; this.tramo = 1; this.historia = [camino[0].clone()];
    this.tarea = { accion, dur, inicio: 0 };
    this.animador.accion = null; this.mirarA = null;
  }

  /** Deja lo que estaba haciendo y vuelve por donde vino. */
  volverYa() { if (this.fase === 'ir' || this.fase === 'hacer') this.darVuelta(); }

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
    this.tramo = 1; this.fase = 'volver'; this.animador.accion = null;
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
          } else this.fase = 'girar';
        }
        meta = Math.atan2(this.rumbo.x, this.rumbo.y);
        break;
      case 'hacer': {
        const o = this.destino!, tarea = this.tarea!;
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
    if (meta !== null) this.yaw += angulo(meta - this.yaw) * Math.min(1, dt * 7);
    const a = this.animador;
    a.marcha += ((moviendo ? 1 : 0) - a.marcha) * Math.min(1, dt * 6);
    a.pie = suave(this.s);
    this.y = THREE.MathUtils.lerp(this.asiento.pos.y, this.altoDePie, a.pie);
    if (a.anda === 'salta') this.y += 0.07 * Math.abs(Math.sin(a.paso)) * a.marcha;
    this.grupo.position.set(this.posicion.x, this.y, this.posicion.y);
  }

  /** Altura de la cadera parado: con piernas, muslo más canilla; sin piernas, en el piso; flotando, la del asiento. */
  get altoDePie() {
    const r = this.pl.rodilla, a = this.animador.anda;
    return a === 'pasos' && r ? r[0] + this.pl.caida + 0.01 : a === 'salta' || a === 'desliza' ? 0.02 : this.asiento.pos.y;
  }

  animar(estado: Estado, t: number, dt: number, mov: boolean, fin: boolean, haciaQuien: THREE.Vector3 | null) {
    this.t = t;
    this.animador.propios = !this.dirigido;
    this.andar(estado, t, dt, mov, fin);
    // Hacia quién gira la cabeza: quien habla o, mientras contempla, el punto de interés. Haciendo algo de pie, a lo suyo.
    const mira = this.mirarA && t < this.mirarA.hasta && (this.animador.accion || this.caminando) ? this.mirarA.v : null;
    const hacia = this.fase === 'hacer' || this.fase === 'charla' ? null : this.caminando && mira ? mira : haciaQuien ?? mira;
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
    } else this.grupo.rotation.y = this.yaw + this.animador.deLado; // el cangrejo camina de costado
    this.animador.animar(estado, t, dt, mov, fin, objetivo);
    this.objetosDeMano(t, mov);
  }

  /** El objeto de la acción en curso: aparece cuando la mano sube y se va antes de que baje. */
  private objetosDeMano(t: number, mov: boolean) {
    const ac = this.animador.accion, def = ac ? ACCIONES[ac.a] : null;
    const u = ac ? (t - ac.inicio) / ac.dur : 0, seg = ac ? t - ac.inicio : 0;
    let o: Objeto | null = def?.objeto === 'bebida' ? this.bebida : def?.objeto ?? null;
    if (!mov || !this.tieneMano || u < (ac?.a === 'alcanzar' ? 0.4 : 0.08) || u > 0.92) o = null;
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
    ubicar(o, u, seg, g.position, Q.e);
    g.position.applyQuaternion(inv);
    g.quaternion.copy(inv).multiply(Q.b.setFromEuler(Q.e));
  }

  /** Coronilla en el mundo, para la placa del nombre. */
  cima(v: THREE.Vector3) {
    return v.set(0, this.pl.alto + (this.d.flota?.amplitud ?? 0) + this.animador.sube, 0).applyMatrix4(this.grupo.matrixWorld);
  }

  liberar() {
    liberarModelo(this.modelo);
    soltar(this.id);
  }
}
