// Kit compartido de las salas: geometría simple, materiales, luz de día y noche y los sistemas de vida.
// Mundo: piso en y = 0, habitación de 10 × 10 centrada en el origen. Cada pared es un grupo que baja
// cuando queda del lado de la cámara; sus hijos a partir del tercero se ocultan mientras está baja.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Escena } from '../datos';
import { horaLocal } from './hora';
import type { Objeto, Sentada } from '../personajes3d/acciones';

export { horaLocal };

/**
 * Asiento. `balanceo`: en un asiento que se hamaca (la hamaca del invernadero), el ángulo de ahora, hacia adelante y
 * atrás; lo escribe la sala en cada cuadro junto con `pos`, y quien está sentado se inclina igual.
 */
export type Lugar = { pos: THREE.Vector3; mira: THREE.Vector2; frente: number; balanceo?: number };
/** Qué hace de pie un personaje 3D junto a un objeto de la sala (ver `personajes3d/acciones.ts`). */
export type AccionDePie = 'mirar' | 'manos' | 'alcanzar' | 'beber' | 'regar' | 'oler' | 'calentarse' | 'dardos'
  | 'pinball' | 'mando' | 'guitarra' | 'acariciar' | 'golf' | 'ajedrez' | 'hockey' | 'bailar' | 'bochas' | 'brindar' | 'charlar' | 'servir'
  | 'pool' | 'metegol' | 'pingpong' | 'pizarra' | 'prestar' | 'sentarse' | 'gramofono';
/**
 * Punto de interés: el objeto en el mundo (x, z), desde dónde buscar lugar para pararse (`pie`) y lo que se hace
 * ahí. La celda libre exacta la elige la grilla del piso. `uso`: cuántos lo están usando ahora (lo escriben las
 * rutinas; el objeto reacciona). `par`: el otro puesto de un juego o un encuentro de a dos.
 */
export type Interes = {
  objeto: THREE.Vector2; pie: THREE.Vector2; accion: AccionDePie; uso: number; par?: Interes;
  /** En `prestar`, lo que el primero le da al segundo (un libro, una planta, un peluche). */
  lleva?: Objeto;
  /**
   * Para sentarse un rato (la hamaca, el sillón, el banco): llega a `pie`, se sienta en `asiento` y hace una de `hace`
   * (solo) o lo del encuentro (de a dos). El asiento está en el mundo.
   */
  asiento?: Lugar; hace?: Sentada[];
  /** Juego con público: un tercero puede venir a mirar y alentar. */
  publico?: boolean;
  /** Cuándo empezó la jugada (reloj de la escena), para que la pelota vaya con los golpes. Lo escriben las rutinas. */
  desde?: number;
};
export type Pared = { grupo: THREE.Group; normal: THREE.Vector3; baja: number };
export type Sala = {
  escena: Escena;
  grupo: THREE.Group;
  fondo: string;
  asientos: Lugar[];
  /** Lugares libres del sofá o de un banco: alguien va a sentarse un rato al lado de otro (no son plazas). */
  extras?: Lugar[];
  paredes: Pared[];
  interes: Interes[];
  /** Lo que se toma sentado en esta sala. */
  bebida: 'vaso' | 'taza';
  /** Asientos con alguien (asignados, aunque ande de pie): lo llenan las rutinas en cada cuadro. */
  ocupados: Set<Lugar>;
  /** `poco`: calidad baja automática, la mitad de las partículas. */
  animar(t: number, movimiento: boolean, poco: boolean): void;
  finalizar(si: boolean): void;
};

export const S = 5, ALTO = 3, GROSOR = 0.22;
/** Capa solo del pase de color: haces, charcos de luz y partículas no entran al pase de bordes. */
export const CAPA_EFECTOS = 2;

// ---------------------------------------------------------------- hora local

export type Hora = { h: number; dia: number; dorado: number; noche: number };

const suave = (a: number, b: number, x: number) => { const u = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

export function momento(h: number): Hora {
  const dia = suave(5.5, 8, h) * (1 - suave(17.5, 20, h));
  const dorado = Math.max(Math.exp(-((h - 7) ** 2) / 1.1), Math.exp(-((h - 18.8) ** 2) / 1.1));
  return { h, dia, dorado, noche: 1 - dia };
}

const C = (c: string) => new THREE.Color(c);
const mezcla = (a: THREE.Color, b: THREE.Color, f: number, out = new THREE.Color()) => out.copy(a).lerp(b, THREE.MathUtils.clamp(f, 0, 1));

/** Colores del exterior según la hora: cielo arriba, horizonte, tierra lejana y cercana. */
export function exterior(h: Hora) {
  // Amanecer y atardecer: cielo de arriba lila, horizonte naranja y colinas en contraluz, frías.
  const cielo = mezcla(C('#0e1430'), C('#6fb4ea'), h.dia).lerp(C('#7a74c0'), h.dorado * 0.7);
  const horizonte = mezcla(C('#1d2552'), C('#cfe8f4'), h.dia).lerp(C('#ffb060'), h.dorado * 0.9);
  const lejos = mezcla(C('#161d3a'), C('#7fa6a0'), h.dia).lerp(C('#6a5a8a'), h.dorado * 0.6);
  const cerca = mezcla(C('#0f1428'), C('#4f7c4a'), h.dia).lerp(C('#3a3050'), h.dorado * 0.55);
  return { cielo, horizonte, lejos, cerca };
}

// ---------------------------------------------------------------- kit

export type Cuadro = { t: number; dt: number; mov: boolean; fin: boolean; poco: boolean; hora: Hora };
type Animador = (c: Cuadro) => void;

export class Kit {
  readonly grupo = new THREE.Group();
  readonly paredes: Pared[] = [];
  private mats = new Map<string, THREE.Material>();
  private animadores: Animador[] = [];
  private previo = 0;
  private interes: Interes[] = [];
  bebida: 'vaso' | 'taza' = 'taza';
  /** Lugares libres para sentarse un rato al lado de otro (ver `Sala.extras`). */
  extras: Lugar[] = [];
  /** Ver `Sala.ocupados`. */
  readonly ocupados = new Set<Lugar>();
  fin = false;
  hora = momento(horaLocal());

  mat(color: string, emisivo = 0): THREE.MeshLambertMaterial {
    return this.cache(`l|${color}|${emisivo}`, () => new THREE.MeshLambertMaterial({ color, emissive: emisivo ? color : '#000000', emissiveIntensity: emisivo }));
  }
  /** Superficie lustrada: el brillo especular de las luces cercanas hace de reflejo barato. */
  pulido(color: string, brillo = 40, especular = '#5a5048'): THREE.MeshPhongMaterial {
    return this.cache(`p|${color}|${brillo}|${especular}`, () => new THREE.MeshPhongMaterial({ color, shininess: brillo, specular: especular }));
  }
  /** Material sin luz propia del ambiente (cielo, brasas, pantallas): se ve igual de día y de noche. */
  plano(color: string): THREE.MeshBasicMaterial {
    return this.cache(`b|${color}`, () => new THREE.MeshBasicMaterial({ color }));
  }
  private cache<T extends THREE.Material>(clave: string, hacer: () => T): T {
    let m = this.mats.get(clave) as T | undefined;
    if (!m) { m = hacer(); this.mats.set(clave, m); }
    return m;
  }
  /** Caja con la base en `y`. */
  caja(p: THREE.Object3D, w: number, h: number, d: number, color: string | THREE.Material, x: number, y: number, z: number, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? this.mat(color) : color);
    m.position.set(x, y + h / 2, z); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  cil(p: THREE.Object3D, r1: number, r2: number, h: number, color: string | THREE.Material, x: number, y: number, z: number, lados = 10) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, lados), typeof color === 'string' ? this.mat(color) : color);
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  piso(textura: THREE.Texture, borde: string, lustre = 0) {
    const losa = this.caja(this.grupo, S * 2 + GROSOR * 2, 0.5, S * 2 + GROSOR * 2, borde, 0, -0.5, 0);
    losa.castShadow = false;
    const mat = lustre
      ? new THREE.MeshPhongMaterial({ map: textura, shininess: lustre, specular: '#4a4038' })
      : new THREE.MeshLambertMaterial({ map: textura });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.receiveShadow = true;
    this.grupo.add(m);
  }
  /** Las cuatro paredes. Devuelve los grupos por lado para colgarles cosas. */
  muros(color: string, zocalo: string) {
    const lados = { n: new THREE.Vector3(0, 0, -1), s: new THREE.Vector3(0, 0, 1), o: new THREE.Vector3(-1, 0, 0), e: new THREE.Vector3(1, 0, 0) };
    const g = {} as Record<keyof typeof lados, THREE.Group>;
    for (const [lado, normal] of Object.entries(lados) as [keyof typeof lados, THREE.Vector3][]) {
      const grupo = new THREE.Group();
      const largo = S * 2 + GROSOR * 2, x = normal.x * (S + GROSOR / 2), z = normal.z * (S + GROSOR / 2);
      const [w, d] = normal.x ? [GROSOR, largo] : [largo, GROSOR];
      this.caja(grupo, w, ALTO, d, color, x, 0, z);
      this.caja(grupo, normal.x ? GROSOR + 0.04 : largo, 0.22, normal.x ? largo : GROSOR + 0.04, zocalo, x - normal.x * 0.02, 0, z - normal.z * 0.02);
      this.grupo.add(grupo);
      this.paredes.push({ grupo, normal, baja: 1 });
      g[lado] = grupo;
    }
    return g;
  }
  /** Marca un objeto como efecto: solo pase de color, sin sombras. */
  efecto<T extends THREE.Object3D>(o: T): T {
    o.traverse(c => { c.layers.set(CAPA_EFECTOS); c.castShadow = false; c.receiveShadow = false; });
    return o;
  }
  cada(fn: Animador) { this.animadores.push(fn); }
  animar(t: number, mov: boolean, poco = false) {
    const dt = Math.min(0.1, Math.max(0, t - (this.previo || t)));
    this.previo = t;
    this.hora = momento(horaLocal());
    const c: Cuadro = { t, dt, mov, fin: this.fin, poco, hora: this.hora };
    for (const fn of this.animadores) fn(c);
  }
  /**
   * Punto de interés en el marco `padre` (una pared, un grupo girado o la sala), con las mismas medidas del objeto.
   * `frente`: a cuánto pararse, hacia +z del marco (hacia la sala en las paredes); 0 es lo más cerca posible.
   */
  punto(padre: THREE.Object3D, x: number, z: number, accion: AccionDePie, frente = 0): Interes {
    padre.updateWorldMatrix(true, false);
    const v = padre.localToWorld(new THREE.Vector3(x, 0, z)), w = padre.localToWorld(new THREE.Vector3(x, 0, z + frente));
    const p: Interes = { objeto: new THREE.Vector2(v.x, v.z), pie: new THREE.Vector2(w.x, w.z), accion, uso: 0 };
    this.interes.push(p);
    return p;
  }
  /**
   * Juego o encuentro de a dos: dos puestos (x, z) donde pararse, en el marco `padre`. Cada uno mira a `mira`
   * (el centro de la mesa) o, sin `mira`, al otro puesto. Cada puesto lleva su propio `uso`.
   */
  pareja(padre: THREE.Object3D, accion: AccionDePie, a: [number, number], b: [number, number], mira?: [number, number]): [Interes, Interes] {
    padre.updateWorldMatrix(true, false);
    const w = (x: number, z: number) => { const v = padre.localToWorld(new THREE.Vector3(x, 0, z)); return new THREE.Vector2(v.x, v.z); };
    const pa = w(...a), pb = w(...b), m = mira && w(...mira);
    const p: Interes = { objeto: m ?? pb, pie: pa, accion, uso: 0 }, q: Interes = { objeto: m?.clone() ?? pa.clone(), pie: pb, accion, uso: 0, par: p };
    p.par = q;
    this.interes.push(p, q);
    return [p, q];
  }
  /** Asiento en el marco `padre` (posición y hacia dónde mira, en el marco), pasado al mundo. */
  asiento(padre: THREE.Object3D, x: number, y: number, z: number, mx: number, mz: number, frente = 0.4): Lugar {
    padre.updateWorldMatrix(true, false);
    const p = padre.localToWorld(new THREE.Vector3(x, y, z)), d = padre.localToWorld(new THREE.Vector3(x + mx, y, z + mz)).sub(p);
    return { pos: p, mira: new THREE.Vector2(d.x, d.z).normalize(), frente };
  }
  /** Lugar para sentarse un rato solo (la hamaca, el sillón): va, se sienta en `l` y hace una de `hace`. */
  sentarse(l: Lugar, hace: Sentada[]): Interes {
    const p: Interes = { objeto: new THREE.Vector2(l.pos.x, l.pos.z), pie: new THREE.Vector2(l.pos.x + l.mira.x * 0.55, l.pos.z + l.mira.y * 0.55), accion: 'sentarse', uso: 0, asiento: l, hace };
    this.interes.push(p);
    return p;
  }
  /** Marca objetos que se mueven o cambian de visibilidad: no se funden con lo estático. */
  vivo<T extends THREE.Object3D>(...objetos: T[]) { objetos.forEach(o => { o.userData.vivo = true; }); return objetos[0]; }

  /**
   * Funde las mallas estáticas que comparten material en una sola por contenedor: cientos de cajas
   * pasan a decenas de draw calls. Cada pared se funde aparte (y conserva su muro y zócalo primero),
   * así lo colgado de una pared sigue bajando y ocultándose con ella.
   */
  fundir(contenedor: THREE.Object3D, fijos = 0) {
    contenedor.updateMatrixWorld(true);
    const inversa = contenedor.matrixWorld.clone().invert();
    const paredes = new Set<THREE.Object3D>(this.paredes.map(p => p.grupo));
    const lotes = new Map<string, { mat: THREE.Material; sombra: boolean; recibe: boolean; geos: THREE.BufferGeometry[]; mallas: THREE.Mesh[] }>();
    const visitar = (o: THREE.Object3D) => o.children.forEach((c, i) => {
      if ((o === contenedor && i < fijos) || paredes.has(c) || c.userData.vivo) return;
      if (c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh) && !Array.isArray(c.material) && !c.children.length && c.layers.mask === 1) {
        const clave = `${c.material.uuid}|${c.castShadow}|${c.receiveShadow}|${c.geometry.index ? 1 : 0}`;
        let lote = lotes.get(clave);
        if (!lote) lotes.set(clave, lote = { mat: c.material, sombra: c.castShadow, recibe: c.receiveShadow, geos: [], mallas: [] });
        lote.geos.push(c.geometry.clone().applyMatrix4(inversa.clone().multiply(c.matrixWorld)));
        lote.mallas.push(c);
      } else visitar(c);
    });
    visitar(contenedor);
    for (const { mat, sombra, recibe, geos, mallas } of lotes.values()) {
      if (mallas.length < 2) { geos[0].dispose(); continue; }
      const unida = new THREE.Mesh(mergeGeometries(geos), mat);
      unida.castShadow = sombra; unida.receiveShadow = recibe;
      contenedor.add(unida);
      geos.forEach(g => g.dispose());
      for (const m of mallas) { m.removeFromParent(); m.geometry.dispose(); }
    }
  }

  sala(escena: Escena, fondo: string, asientos: Lugar[]): Sala {
    for (const p of this.paredes) this.fundir(p.grupo, 2);
    this.fundir(this.grupo, 0);
    return {
      escena, grupo: this.grupo, fondo, asientos, extras: this.extras, paredes: this.paredes, interes: this.interes, bebida: this.bebida, ocupados: this.ocupados,
      animar: (t, mov, poco) => this.animar(t, mov, poco),
      finalizar: si => { this.fin = si; },
    };
  }
}

/** Sin sombra propia: piezas finas que solo ensucian el mapa de sombras. */
export const fino = (m: THREE.Mesh) => { m.castShadow = false; return m; };

/** Textura de píxeles pintada a mano; `repetir` la vuelve un mosaico. */
export function textura(w: number, h: number, pintar: (g: CanvasRenderingContext2D) => void, repetir?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  pintar(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repetir); }
  return t;
}

export const mirarAlCentro = (x: number, z: number, cx = 0, cz = 0) => new THREE.Vector2(cx - x, cz - z).normalize();
export const lugar = (x: number, y: number, z: number, mira = mirarAlCentro(x, z), frente = 0.32): Lugar => ({ pos: new THREE.Vector3(x, y, z), mira, frente });

// Shared furniture for the three new rooms. Seat positions are the cushion tops.
export function circuloDeSillas(k: Kit, madera: string, tela: string) {
  const posiciones = [[-1.25, -2.7], [1.25, -2.7], [2.7, -1.25], [2.7, 1.25], [1.25, 2.7], [-1.25, 2.7], [-2.7, 1.25], [-2.7, -1.25]];
  return posiciones.map(([x, z]) => {
    const mira = mirarAlCentro(x, z), g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(mira.x, mira.y); k.grupo.add(g);
    for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) k.caja(g, 0.09, 0.5, 0.09, madera, a, 0, b);
    k.caja(g, 0.86, 0.12, 0.82, tela, 0, 0.5, 0);
    // Respaldo bajo: a quien está de espaldas a la cámara se le ve medio cuerpo.
    k.caja(g, 0.86, 0.4, 0.12, madera, 0, 0.48, -0.4);
    k.caja(g, 0.68, 0.18, 0.05, tela, 0, 0.64, -0.32);
    return lugar(x, 0.62, z, mira, 0.4);
  });
}

/** Generador estable: el mismo desorden en cada carga. */
export function azar(semilla: number) {
  let s = semilla >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const frac = (x: number) => x - Math.floor(x);

// ---------------------------------------------------------------- luz

export type ConfigLuz = {
  /** Luz de relleno [cielo, suelo, intensidad] de día y de noche. */
  dia: [string, string, number];
  noche: [string, string, number];
  /** Sol que entra por las ventanas; de noche es luna fría y tenue. */
  sol: { dir: [number, number, number]; i: number; luna?: number };
};
export type Parpadeo = 'fuego' | 'vela' | 'tubo' | 'neon';
export type Practica = { luz: THREE.PointLight; f: number };

/** Hemisferio, sol/luna con sombras suaves y luces prácticas que se encienden al atardecer. */
export class Luces {
  private hemi: THREE.HemisphereLight;
  private sol: THREE.DirectionalLight;
  private practicas: { p: Practica; i: number; deDia: number; parpadeo?: Parpadeo; semilla: number; emisivos: [THREE.MeshLambertMaterial | THREE.MeshBasicMaterial, number][] }[] = [];

  constructor(private k: Kit, private cfg: ConfigLuz) {
    this.hemi = new THREE.HemisphereLight();
    this.sol = new THREE.DirectionalLight();
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sol.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
    this.sol.shadow.bias = -0.0015; this.sol.shadow.normalBias = 0.02; this.sol.shadow.radius = 3;
    k.grupo.add(this.hemi, this.sol);
    k.cada(c => this.actualizar(c));
  }

  /** Luz de una lámpara, vela o pantalla. `deDia`: fracción encendida a pleno día (0 apagada, 1 siempre). */
  practica(color: string, i: number, x: number, y: number, z: number, o: { alcance?: number; deDia?: number; parpadeo?: Parpadeo; emisivos?: (THREE.MeshLambertMaterial | THREE.MeshBasicMaterial)[]; falsa?: boolean } = {}): Practica {
    const luz = new THREE.PointLight(color, i, o.alcance ?? 7, 1.2);
    luz.position.set(x, y, z);
    // Falsa: solo encendido, parpadeo y emisivos; su luz la pintan un charco y un halo. Cada luz real cuesta en cada píxel.
    if (!o.falsa) this.k.grupo.add(luz);
    const p = { luz, f: 1 };
    this.practicas.push({
      p, i, deDia: o.deDia ?? 0.2, parpadeo: o.parpadeo, semilla: this.practicas.length * 1.7,
      emisivos: (o.emisivos ?? []).map(m => [m, 'emissiveIntensity' in m ? m.emissiveIntensity : 1]),
    });
    return p;
  }

  private actualizar({ t, mov, fin, hora }: Cuadro) {
    const apagar = fin ? 0.55 : 1;
    const { dia, noche } = this.cfg;
    const d = hora.dia;
    // Al amanecer y al atardecer el dorado va en el sol, el haz y el rebote del piso; la luz del cielo se enfría hacia
    // el lila, así lo que mira arriba contrasta con lo que toca el sol y la sala no queda de un solo tono.
    this.hemi.color.copy(mezcla(C(noche[0]), C(dia[0]), d)).lerp(C('#9aa4e0'), hora.dorado * 0.35);
    this.hemi.groundColor.copy(mezcla(C(noche[1]), C(dia[1]), d)).lerp(C('#a0603a'), hora.dorado * 0.3);
    this.hemi.intensity = THREE.MathUtils.lerp(noche[2], dia[2], d) * (1 - hora.dorado * 0.15) * apagar;
    // Sol más bajo, dorado y casi tan fuerte como al mediodía al amanecer y al atardecer; luna azul de noche.
    const [x, y, z] = this.cfg.sol.dir;
    this.sol.position.set(x, y * (1 - hora.dorado * 0.45), z);
    mezcla(C('#8ea4d8'), C('#fff0d8'), d, this.sol.color).lerp(C('#ffa050'), hora.dorado * 0.85);
    const s = Math.max(d, hora.dorado * 0.85);
    this.sol.intensity = (this.cfg.sol.i * s + (this.cfg.sol.luna ?? 0.35) * (1 - s)) * apagar;
    const encendido = Math.max(hora.noche, hora.dorado * 0.7);
    for (const q of this.practicas) {
      let f = q.deDia + (1 - q.deDia) * encendido;
      if (mov && !fin && q.parpadeo) f *= parpadeo(q.parpadeo, t, q.semilla);
      if (fin) f *= q.parpadeo === 'fuego' || q.parpadeo === 'vela' ? 0.3 : 0.5;
      q.p.f = f;
      q.p.luz.intensity = q.i * f;
      for (const [m, base] of q.emisivos) if ('emissiveIntensity' in m) m.emissiveIntensity = base * Math.max(0.15, f);
    }
  }
}

function parpadeo(tipo: Parpadeo, t: number, s: number) {
  if (tipo === 'fuego') return 0.82 + Math.sin(t * 9 + s) * 0.1 + Math.sin(t * 23 + s * 3) * 0.07 + Math.sin(t * 3.1 + s) * 0.05;
  if (tipo === 'vela') return 0.9 + Math.sin(t * 13 + s) * Math.sin(t * 7.3 + s) * 0.1;
  if (tipo === 'neon') return frac(t * 0.13 + s) > 0.985 ? 0.35 : 0.96 + Math.sin(t * 50) * 0.02;
  return frac(t * 0.07 + s) > 0.992 ? 0.6 : 1; // tubo fluorescente: casi fijo, con algún tirón
}

// ---------------------------------------------------------------- efectos de luz

let gradiente: THREE.CanvasTexture | null = null;
/** Mancha radial suave, compartida por todos los charcos y halos. */
function texturaGradiente() {
  if (gradiente) return gradiente;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return gradiente = new THREE.CanvasTexture(c);
}

const aditivo = (color: string | THREE.Color, opacidad: number, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({
  color, map, transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});

/** Charco de luz cálida en el piso o una mesa; sigue a la luz que lo produce. */
export function charco(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, ancho: number, largo: number, color: string, opacidad: number, fuente: () => number) {
  const mat = aditivo(color, opacidad, texturaGradiente());
  const m = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(ancho, largo), mat));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  padre.add(m);
  // Sin tocar `visible`: la escena lo usa para ocultar lo colgado de una pared baja.
  k.cada(() => { mat.opacity = opacidad * fuente(); });
  return m;
}

/** Halo alrededor de una fuente de luz: pantalla de lámpara, vela, neón. Mira siempre de frente a la cámara. */
export function halo(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, radio: number, color: string, opacidad: number, fuente: () => number) {
  const mat = new THREE.SpriteMaterial({ color, map: texturaGradiente(), transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = k.efecto(new THREE.Sprite(mat));
  s.scale.setScalar(radio * 2); s.position.set(x, y, z);
  padre.add(s);
  k.cada(() => { mat.opacity = opacidad * fuente(); });
  return s;
}

// ---------------------------------------------------------------- partículas

export type ConfigParticulas = {
  color: string; tam: number; vida: number;
  /** Posición de la partícula `r` (tres azares fijos) en la fase `u` de su ciclo. */
  pos: (r: readonly [number, number, number], u: number, t: number, out: THREE.Vector3) => void;
  /** Fracción visible según la hora (polvo de día, luciérnagas de noche). */
  densidad?: (h: Hora) => number;
  brillo?: boolean;
};

/** Polvo, vapor, humo, polen, chispas o luciérnagas: un solo draw call por sistema. */
export function particulas(k: Kit, padre: THREE.Object3D, n: number, o: ConfigParticulas) {
  const mat = o.brillo ? aditivo(o.color, 1) : new THREE.MeshBasicMaterial({ color: o.color });
  const m = k.efecto(new THREE.InstancedMesh(new THREE.BoxGeometry(o.tam, o.tam, o.tam), mat, n));
  m.frustumCulled = false;
  padre.add(m);
  const rnd = azar(n * 7919 + o.tam * 1e4);
  const azares = Array.from({ length: n }, () => [rnd(), rnd(), rnd()] as const);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), mtx = new THREE.Matrix4();
  k.cada(({ t, mov, fin, poco, hora }) => {
    // Movimiento reducido: un tercio de las partículas, a un tercio de velocidad. Calidad baja: la mitad.
    const base = (mov ? n : Math.ceil(n / 3)) * (poco ? 0.5 : 1);
    const cuantas = Math.round(base * (o.densidad ? o.densidad(hora) : 1) * (fin ? 0.3 : 1));
    const tt = mov ? t : t * 0.33;
    for (let i = 0; i < cuantas; i++) {
      const r = azares[i];
      const u = frac(r[0] + tt / (o.vida * (0.75 + r[1] * 0.5)));
      o.pos(r, u, tt, p);
      e.setScalar(Math.max(0.001, Math.sin(Math.PI * u)));
      mtx.compose(p, q, e);
      m.setMatrixAt(i, mtx);
    }
    m.count = cuantas;
    m.instanceMatrix.needsUpdate = true;
  });
  return m;
}

/** Vapor de una taza o tetera: motas chicas y tenues (aditivas, se ve a través); de 4,5 cm y blancas, de cerca parecían cubos. */
export const vapor = (k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, n = 6) => particulas(k, padre, n, {
  color: '#948f86', tam: 0.02, vida: 2.4, brillo: true,
  pos: (r, u, t, out) => out.set(x + Math.sin(u * 5 + r[2] * 6 + t * 0.8) * 0.04 * u, y + u * 0.45, z + Math.cos(u * 4 + r[1] * 6) * 0.03 * u),
});

// ---------------------------------------------------------------- ventana con vista

export type Paisaje = 'colinas' | 'ciudad' | 'jardin';
export type OpcionesVentana = {
  /** Centro de la ventana sobre la cara interna de la pared, en el marco del padre. */
  x: number; z: number; giro: number;
  base: number; ancho: number; alto: number;
  marco: string; paisaje?: Paisaje;
  /** Haz de sol hacia adentro: pendiente horizontal por unidad de altura. 0 = sin haz. */
  haz?: number;
  cortinas?: string;
  hojas?: [number, number]; // divisiones verticales y horizontales del vidrio
};

/**
 * Ventana con vista al exterior según la hora: cielo, sol o luna, estrellas, colinas, árboles y
 * casas con luz de noche; haz de sol con polvo y mancha en el piso de día; cortinas que se mecen.
 * El grupo local mira hacia la sala por +z.
 */
export function ventana(k: Kit, padre: THREE.Object3D, o: OpcionesVentana) {
  const g = new THREE.Group();
  g.position.set(o.x, 0, o.z); g.rotation.y = o.giro;
  padre.add(g);
  const { ancho: w, alto: h, base: y0 } = o, y1 = y0 + h, cy = y0 + h / 2;
  const rnd = azar(Math.round((o.x * 31 + o.z * 17 + w * 7) * 100));

  // Vista: capas planas sin luz propia, pegadas a la pared y recortadas por el marco.
  const capa = (ancho: number, alto: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat);
    m.position.set(x, y, z); g.add(m);
    return m;
  };
  const cielo = new THREE.MeshBasicMaterial(), horizonte = new THREE.MeshBasicMaterial();
  const lejos = new THREE.MeshBasicMaterial(), cerca = new THREE.MeshBasicMaterial();
  capa(w, h, 0, cy, 0.004, cielo);
  capa(w, h * 0.35, 0, y0 + h * 0.3, 0.006, horizonte);
  // Astro: sol de día, luna de noche, cruzando según la hora.
  const astro = new THREE.MeshBasicMaterial({ color: '#fff4c8' });
  const disco = k.vivo(capa(h * 0.13, h * 0.13, 0, cy, 0.008, astro));
  // Estrellas: una sola malla de instancias; titilan escondiendo la suya.
  const estrellas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.035), new THREE.MeshBasicMaterial({ color: '#fff8e0' }), 9);
  const posEstrellas = Array.from({ length: 9 }, () => new THREE.Vector3((rnd() - 0.5) * w * 0.9, y0 + h * (0.55 + rnd() * 0.4), 0.007));
  estrellas.frustumCulled = false; g.add(estrellas);
  const paisaje = o.paisaje ?? 'colinas';
  // Ventanitas encendidas: se juntan en una sola malla al final.
  const luces: THREE.BufferGeometry[] = [];
  const luz = (ancho: number, alto: number, x: number, y: number, z: number) => luces.push(new THREE.PlaneGeometry(ancho, alto).translate(x, y, z));
  if (paisaje === 'ciudad') {
    for (let x = -w / 2; x < w / 2;) {
      const bw = 0.12 + rnd() * 0.18, bh = h * (0.18 + rnd() * 0.32);
      const bx = Math.min(x + bw / 2, w / 2 - bw / 2);
      capa(bw, bh, bx, y0 + bh / 2, 0.01, lejos);
      for (let j = 0; j < 3; j++) if (rnd() < 0.55) luz(0.03, 0.035, bx + (rnd() - 0.5) * bw * 0.6, y0 + bh * (0.25 + rnd() * 0.6), 0.012);
      x += bw + 0.02;
    }
  } else {
    // Colinas en escalones y una línea de árboles cercanos.
    for (let i = 0; i < 5; i++) {
      const cw = w * (0.35 + rnd() * 0.35), ch = h * (0.14 + rnd() * 0.12);
      capa(cw, ch, (rnd() - 0.5) * (w - cw), y0 + ch / 2, 0.01, lejos);
    }
    const casas = paisaje === 'colinas' ? 2 : 0;
    for (let i = 0; i < casas; i++) {
      const hx = (rnd() - 0.5) * w * 0.7, hy = y0 + h * 0.2;
      capa(0.13, 0.09, hx, hy, 0.011, cerca);
      luz(0.035, 0.035, hx + 0.02, hy, 0.013);
    }
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.1 + rnd() * 0.16) {
      const th = h * (0.1 + rnd() * (paisaje === 'jardin' ? 0.3 : 0.16)), tw = 0.1 + rnd() * 0.08;
      if (paisaje !== 'jardin') { capa(tw, th, x, y0 + th / 2, 0.014, cerca); continue; }
      // Jardín: copa redonda u ovalada sobre un tronco fino, para que no parezca ciudad.
      const rx = tw * 0.85, ry = Math.min(th * 0.5, rx * 1.8), cy = y0 + th - ry;
      capa(0.025, cy - y0, x, (y0 + cy) / 2, 0.013, cerca);
      const copa = new THREE.Mesh(new THREE.CircleGeometry(1, 8), cerca);
      copa.scale.set(rx, ry, 1); copa.position.set(x, cy, 0.014); g.add(copa);
    }
  }
  const ventanitas = luces.length ? k.vivo(new THREE.Mesh(mergeGeometries(luces), new THREE.MeshBasicMaterial({ color: paisaje === 'ciudad' ? '#ffd27a' : '#ffcf70' }))) : null;
  if (ventanitas) g.add(ventanitas);
  luces.forEach(l => l.dispose());

  // Vidrio: reflejo diagonal tenue que delata el cristal.
  const brilloVidrio = aditivo('#ffffff', 0.08);
  const reflejo = capa(w * 0.1, h * 0.9, w * 0.18, cy, 0.03, brilloVidrio);
  reflejo.rotation.z = -0.5;
  k.efecto(reflejo);

  // Marco, cruces y alféizar (con sombra: dibujan las barras del sol en el piso).
  const m = o.marco, f = 0.07;
  k.caja(g, w + f * 2, f, 0.1, m, 0, y1, 0.04);
  k.caja(g, w + f * 2 + 0.1, 0.06, 0.24, m, 0, y0 - 0.06, 0.1);
  k.caja(g, f, h, 0.1, m, -w / 2 - f / 2, y0, 0.04);
  k.caja(g, f, h, 0.1, m, w / 2 + f / 2, y0, 0.04);
  const [cols, filas] = o.hojas ?? [2, 2];
  for (let i = 1; i < cols; i++) fino(k.caja(g, 0.04, h, 0.05, m, -w / 2 + (w * i) / cols, y0, 0.035));
  for (let i = 1; i < filas; i++) fino(k.caja(g, w, 0.04, 0.05, m, 0, y0 + (h * i) / filas - 0.02, 0.035));

  // Cortinas que cuelgan de una barra y se mecen con la corriente.
  const cortinas: THREE.Group[] = [];
  if (o.cortinas) {
    const barra = k.cil(g, 0.025, 0.025, w + 0.9, '#2a1c26', 0, 0, 0.14, 6);
    barra.rotation.z = Math.PI / 2; barra.position.y = y1 + 0.16;
    for (const lado of [-1, 1]) {
      const pivote = new THREE.Group(); pivote.position.set(lado * (w / 2 + 0.18), y1 + 0.15, 0.14); g.add(pivote);
      const largo = h + 0.75;
      for (let i = 0; i < 3; i++) k.caja(pivote, 0.11, largo, 0.07, i % 2 ? o.cortinas : C(o.cortinas).multiplyScalar(0.8).getStyle(), (i - 1) * 0.1, -largo, (i % 2) * 0.04);
      cortinas.push(k.vivo(pivote));
    }
  }

  // Haz de sol: volumen abierto y mancha en el piso, con polvo flotando adentro.
  const hazMats: THREE.MeshBasicMaterial[] = [];
  let polvoGrupo: THREE.Group | null = null;
  if (o.haz) {
    const s = o.haz;
    const hz = k.vivo(new THREE.Group()); g.add(hz);
    const x0 = -w / 2, x1 = w / 2;
    // Rayos: de cada borde del vidrio al piso, z = altura · pendiente. Sin caras laterales ni aristas: dos láminas
    // (la de arriba y la de abajo del haz) que se apagan hacia los costados y hacia el piso, para que no parezca
    // un prisma de plástico ni aclare a quien está sentado adentro.
    const pos: number[] = [], alfa: number[] = [];
    for (const yv of [y1, y0]) {
      const borde = (x: number, arriba: boolean) => [x, arriba ? yv : 0.02, arriba ? 0 : yv * s];
      const fuerza = (x: number, arriba: boolean) => (x !== x0 && x !== x1 && arriba ? 1 : 0);
      const xs = [x0, x0 + w * 0.3, x1 - w * 0.3, x1];
      for (const [xa, xb] of [[xs[0], xs[1]], [xs[1], xs[2]], [xs[2], xs[3]]]) {
        const q: [number, boolean][] = [[xa, true], [xb, true], [xb, false], [xa, false]];
        for (const i of [0, 1, 2, 0, 2, 3]) { const [x, arriba] = q[i], a = fuerza(x, arriba); pos.push(...borde(x, arriba)); alfa.push(a, a, a); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(alfa, 3));
    const volumen = new THREE.MeshBasicMaterial({ color: '#ffe2a8', vertexColors: true, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    hz.add(k.efecto(new THREE.Mesh(geo, volumen)));
    // Mancha en el piso con la sombra de las cruces.
    const lienzo = document.createElement('canvas'); lienzo.width = 64; lienzo.height = 64;
    const cg = lienzo.getContext('2d')!;
    cg.fillStyle = '#fff'; cg.fillRect(0, 0, 64, 64);
    cg.fillStyle = '#000';
    for (let i = 1; i < cols; i++) cg.fillRect((64 * i) / cols - 2, 0, 4, 64);
    for (let i = 1; i < filas; i++) cg.fillRect(0, (64 * i) / filas - 2, 64, 4);
    const mancha = aditivo('#ffd890', 0.32, new THREE.CanvasTexture(lienzo));
    const piso = k.efecto(new THREE.Mesh(new THREE.PlaneGeometry(w, h * s), mancha));
    piso.rotation.x = -Math.PI / 2; piso.position.set(0, 0.045, (y0 + y1) / 2 * s);
    hz.add(piso);
    hazMats.push(volumen, mancha);
    polvoGrupo = hz;
    particulas(k, hz, 22, {
      color: '#fff1c4', tam: 0.03, vida: 9, brillo: true,
      densidad: hr => hr.dia,
      pos: (r, u, t, out) => {
        const yy = y0 + r[1] * h * 0.9, prof = 0.15 + ((r[2] + u * 0.3) % 1) * 0.8;
        out.set(x0 + 0.1 + r[0] * (w - 0.2) + Math.sin(t * 0.3 + r[2] * 9) * 0.06, yy * (1 - prof) + 0.05 + Math.sin(t * 0.4 + r[0] * 7) * 0.05, yy * prof * s);
      },
    });
  }

  const cAstro = new THREE.Color();
  k.vivo(estrellas);
  const mEstrella = new THREE.Matrix4(), cero = new THREE.Matrix4().makeScale(0, 0, 0);
  k.cada(({ t, mov, fin, hora }) => {
    const col = exterior(hora);
    cielo.color.copy(col.cielo); horizonte.color.copy(col.horizonte);
    lejos.color.copy(col.lejos); cerca.color.copy(col.cerca);
    // Sol: arco de 6 a 20 h; luna: de 19 a 7 h.
    const deDia = hora.h >= 6 && hora.h < 19.5;
    const u = deDia ? (hora.h - 6) / 13.5 : ((hora.h + 24 - 19.5) % 24) / 11.5;
    disco.position.set((u - 0.5) * w * 0.8, y0 + h * (0.35 + Math.sin(u * Math.PI) * 0.5), 0.008);
    astro.color.copy(deDia ? mezcla(C('#ffb060'), C('#fff6d8'), 1 - hora.dorado, cAstro) : cAstro.set('#e8ecff'));
    disco.visible = disco.position.y < y1 - h * 0.07 && disco.position.y > y0 + h * 0.2;
    estrellas.visible = hora.noche > 0.6;
    if (estrellas.visible) {
      posEstrellas.forEach((p, i) => estrellas.setMatrixAt(i, !mov || Math.sin(t * 1.3 + i * 2.1) > -0.7 ? mEstrella.makeTranslation(p) : cero));
      estrellas.instanceMatrix.needsUpdate = true;
    }
    if (ventanitas) ventanitas.visible = hora.noche > 0.4 || hora.dorado > 0.6;
    // Al amanecer y al atardecer el sol entra casi tan fuerte como al mediodía (ver `Luces`), y más dorado.
    const sol = Math.max(hora.dia, hora.dorado * 0.85);
    for (const mat of hazMats) mat.visible = sol > 0.02;
    hazMats.forEach((mat, i) => {
      mat.opacity = (i ? 0.32 + hora.dorado * 0.1 : 0.08 + hora.dorado * 0.06) * sol * (fin ? 0.5 : 1);
      mat.color.set('#ffe2a8').lerp(C('#ff9a50'), hora.dorado * 0.8);
    });
    if (polvoGrupo) polvoGrupo.scale.z = 1 + hora.dorado * 0.6; // sol bajo: haz más largo
    brilloVidrio.opacity = 0.025 + hora.dia * 0.035;
    cortinas.forEach((c, i) => { c.rotation.x = mov && !fin ? Math.sin(t * 0.55 + i * 1.9) * 0.035 + Math.sin(t * 1.3 + i) * 0.012 + 0.03 : 0.03; });
  });
  return g;
}

// ---------------------------------------------------------------- objetos animados

/** Reloj de pared con la hora local de quien mira. El grupo local mira hacia la sala por +z. */
export function reloj(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, giro: number, radio: number, cara: string, borde: string) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = giro; padre.add(g);
  const aro = k.cil(g, radio + 0.035, radio + 0.035, 0.06, borde, 0, 0, 0, 16); aro.rotation.x = Math.PI / 2; aro.position.set(0, 0, 0.03);
  const fondo = fino(k.cil(g, radio, radio, 0.02, cara, 0, 0, 0, 16)); fondo.rotation.x = Math.PI / 2; fondo.position.set(0, 0, 0.065);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, l = i % 3 ? 0.03 : 0.06;
    fino(k.caja(g, 0.022, l, 0.01, borde, Math.sin(a) * radio * 0.8, Math.cos(a) * radio * 0.8 - l / 2, 0.08)).rotation.z = -a;
  }
  const aguja = (largo: number, ancho: number, color: string, zz: number) => {
    const p = new THREE.Group(); p.position.z = zz; g.add(p);
    fino(k.caja(p, ancho, largo, 0.012, color, 0, 0, 0));
    return p;
  };
  const hor = aguja(radio * 0.5, 0.035, '#1a1418', 0.085), min = aguja(radio * 0.78, 0.024, '#1a1418', 0.095), seg = aguja(radio * 0.82, 0.01, '#c4584f', 0.105);
  k.vivo(hor, min, seg);
  k.cada(({ mov }) => {
    const h = horaLocal();
    hor.rotation.z = -((h % 12) / 12) * Math.PI * 2;
    min.rotation.z = -frac(h) * Math.PI * 2;
    seg.rotation.z = -Math.floor(frac(h * 60) * 60) / 60 * Math.PI * 2;
    seg.visible = mov;
  });
  return g;
}

/** Mece objetos (hojas, flecos, cortinas) alrededor de su giro de reposo, sin sincronizarse. */
export function mecer(k: Kit, objetos: THREE.Object3D[], amplitud = 0.08, velocidad = 0.7, eje: 'x' | 'z' = 'z') {
  k.vivo(...objetos);
  objetos.forEach(o => { if (!(o instanceof THREE.Mesh)) k.fundir(o); }); // se mecen enteros
  const base = objetos.map(o => o.rotation[eje]);
  k.cada(({ t, mov, fin }) => objetos.forEach((o, i) => {
    o.rotation[eje] = base[i] + (mov && !fin ? (Math.sin(t * velocidad + i * 1.7) + Math.sin(t * velocidad * 2.3 + i) * 0.35) * amplitud : 0);
  }));
}

/** Llama de vela o chimenea: escala vertical temblorosa con la base fija. */
export function llamas(k: Kit, mallas: THREE.Mesh[], alto: number, rapidez = 7) {
  k.vivo(...mallas);
  const bases = mallas.map(m => m.position.y - alto / 2);
  k.cada(({ t, mov, fin }) => mallas.forEach((m, i) => {
    const s = fin ? 0.3 : mov ? 0.72 + Math.abs(Math.sin(t * rapidez + i * 1.7)) * 0.45 + Math.sin(t * 17 + i) * 0.06 : 0.9;
    m.scale.y = s; m.position.y = bases[i] + (alto * s) / 2;
  }));
}

/** Pecera con peces que nadan, burbujas y luz azul. */
export function pecera(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, ancho: number, alto: number, fondo: number) {
  const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g);
  k.caja(g, ancho + 0.06, 0.05, fondo + 0.06, '#2a1c26', 0, 0, 0);
  const agua = k.efecto(new THREE.Mesh(new THREE.BoxGeometry(ancho, alto * 0.85, fondo), new THREE.MeshBasicMaterial({ color: '#2a7fa0', transparent: true, opacity: 0.55, depthWrite: false })));
  agua.position.y = 0.05 + alto * 0.425; g.add(agua);
  k.caja(g, ancho * 0.9, 0.05, fondo * 0.8, '#d6b48e', 0, 0.05, 0);
  const algas = [-0.3, 0.1, 0.32].map((f, i) => fino(k.caja(g, 0.03, alto * (0.4 + i * 0.12), 0.03, '#38b764', f * ancho, 0.08, (i - 1) * fondo * 0.2)));
  mecer(k, algas, 0.15, 1.1);
  k.caja(g, ancho + 0.06, 0.04, fondo + 0.06, '#2a1c26', 0, 0.05 + alto, 0);
  const peces = ['#ef7d57', '#ffcd75', '#ef7d57'].map(c => k.vivo(fino(k.caja(g, 0.07, 0.04, 0.025, k.plano(c), 0, 0, 0))));
  particulas(k, g, 6, {
    color: '#d8f4ff', tam: 0.022, vida: 2.6, brillo: true,
    pos: (r, u, _t, out) => out.set((r[0] - 0.5) * ancho * 0.7, 0.08 + u * alto * 0.78, (r[2] - 0.5) * fondo * 0.6),
  });
  k.cada(({ t, mov }) => peces.forEach((p, i) => {
    const tt = mov ? t * (0.35 + i * 0.12) + i * 2 : i * 2;
    p.position.set(Math.sin(tt) * ancho * 0.36, 0.05 + alto * (0.3 + i * 0.17) + Math.sin(tt * 2.3) * 0.02, Math.cos(tt * 0.7 + i) * fondo * 0.25);
    p.rotation.y = Math.cos(tt) > 0 ? 0 : Math.PI;
  }));
  return g;
}
