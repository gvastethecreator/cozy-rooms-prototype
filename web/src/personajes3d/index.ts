// Personajes 3D hechos con código. Solo con ?personajes3d=1 (lo decide escena.ts); un personaje sin archivo
// `<id>.ts` en esta carpeta sigue con su ilustración. Cada archivo exporta por defecto su `Descripcion` y se carga
// aparte, cuando alguien de la sala lo usa.
import * as THREE from 'three';
export { calentar } from './armador';
import { construir, instanciar, liberarModelo, liberarPlantilla, CONTORNO, type Descripcion, type Modelo, type Plantilla } from './armador';
import { Animador, type Estado, type Gesto } from './animacion';
import type { Lugar } from '../salas';

export type { Estado, Gesto };

const ARCHIVOS = import.meta.glob<{ default: Descripcion }>(['./*.ts', '!./index.ts', '!./armador.ts', '!./animacion.ts', '!./cara.ts', '!./prueba.ts']);
const ruta = (id: string) => `./${id}.ts`;
export const tiene3D = (id: string) => ruta(id) in ARCHIVOS;
export const conArchivo = () => Object.keys(ARCHIVOS).map(r => r.slice(2, -3));

/**
 * Contorno: un píxel de la imagen final (240 filas en Soft CRT) para que se lea a tamaño de sala, y nunca menos
 * que el trazo de las hojas al acercar o sin CRT. `mundoPorPixel`: unidades de la sala por píxel final.
 */
export const fijarContorno = (mundoPorPixel: number) => { CONTORNO.value = Math.max(0.022, mundoPorPixel); };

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

/** El personaje armado, o null si no tiene archivo 3D. Quien lo recibe lo libera con `liberar()`. */
export async function crearPersonaje3D(id: string, semilla: number): Promise<Personaje3D | null> {
  if (!tiene3D(id)) return null;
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

export class Personaje3D {
  readonly grupo: THREE.Group;
  private modelo: Modelo;
  private animador: Animador;
  private lugar: Lugar | null = null;
  private yaw = 0;
  private y = 0;

  constructor(readonly id: string, private d: Descripcion, private pl: Plantilla, semilla: number) {
    this.modelo = instanciar(pl, d);
    this.grupo = this.modelo.raiz;
    this.grupo.name = id;
    this.grupo.visible = false;
    this.animador = new Animador(this.modelo, d, pl, semilla);
    this.animador.gesto('saludar', performance.now() / 1000 + 0.6); // llega y saluda
  }

  /**
   * Sentado: la cadera sobre el asiento y la rodilla en su borde de adelante. Si el asiento es bajo, las piernas
   * se estiran hacia adelante para que la suela no atraviese el piso. Los que flotan quedan sobre el centro.
   */
  sentar(l: Lugar | null) {
    this.lugar = l;
    this.grupo.visible = !!l;
    if (!l) return;
    const r = this.pl.rodilla;
    const avance = !this.d.flota && r ? THREE.MathUtils.clamp(l.frente - r[0], -0.12, 0.2) : 0;
    this.grupo.position.set(l.pos.x + l.mira.x * avance, l.pos.y, l.pos.z + l.mira.y * avance);
    this.y = l.pos.y;
    this.yaw = Math.atan2(l.mira.x, l.mira.y);
    this.grupo.rotation.y = this.yaw;
    const libre = r ? l.pos.y + r[1] - 0.025 : 0; // piso en y = 0
    this.animador.piernaBase = r && this.pl.caida > libre ? -Math.acos(THREE.MathUtils.clamp(libre / this.pl.caida, 0, 1)) : 0;
  }

  gesto(g: Gesto, t: number) { this.animador.gesto(g, t); }

  animar(estado: Estado, t: number, dt: number, mov: boolean, fin: boolean, haciaQuien: THREE.Vector3 | null) {
    let objetivo: number | null = null;
    if (haciaQuien && this.lugar) {
      // Ángulo local hacia quien habla: positivo a su izquierda (+x local).
      const dx = haciaQuien.x - this.grupo.position.x, dz = haciaQuien.z - this.grupo.position.z;
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      objetivo = Math.atan2(dx * c + dz * s, -dx * s + dz * c);
    }
    const f = this.d.flota;
    if (f) {
      const k = mov && !fin ? 1 : 0, ritmo = f.ritmo * (estado === 'ausente' ? 0.5 : 1);
      this.grupo.position.y = this.y + f.amplitud * (1 + Math.sin(t * ritmo) * k) * (estado === 'ausente' ? 0.4 : 1);
      this.grupo.rotation.set(Math.sin(t * ritmo * 0.5 + 1) * 0.04 * k, this.yaw, Math.sin(t * ritmo * 0.7) * 0.05 * k);
    }
    this.animador.animar(estado, t, dt, mov, fin, objetivo);
  }

  /** Coronilla en el mundo, para la placa del nombre. */
  cima(v: THREE.Vector3) {
    return v.set(0, this.pl.alto + (this.d.flota?.amplitud ?? 0), 0).applyMatrix4(this.grupo.matrixWorld);
  }

  liberar() {
    liberarModelo(this.modelo);
    soltar(this.id);
  }
}
