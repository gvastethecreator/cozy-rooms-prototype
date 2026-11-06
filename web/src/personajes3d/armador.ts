// Armador de personajes 3D: convierte la descripción de un personaje (articulaciones, piezas, cadenas y cara) en
// una sola malla con huesos. Cada pieza va pegada a un hueso; el contorno negro es un casco invertido dentro de la
// misma geometría, que el shader infla según el tamaño del píxel final. Resultado: una llamada de dibujo para el
// cuerpo y otra para la cara (todas sus ventanas juntas), sin texturas salvo el lienzo de la cara.
//
// Espacio del personaje: origen en el punto del asiento donde apoya la cadera, +y arriba, +z hacia donde mira,
// +x a su izquierda. Las piezas, articulaciones y cadenas con `espejo` se describen del lado izquierdo (sufijo I,
// x > 0) y el armador crea la copia derecha (D). Las medidas son libres: el armador escala todo para que la
// coronilla quede a `ALTO_OBJETIVO * talla` sobre el asiento.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { EstiloCara, Expresion } from './cara';
import type { Andar, Canales, Estado, Familia, Temple } from './animacion';

/** Altura de la coronilla sobre el asiento, en unidades de la sala (las ilustraciones sentadas miden lo mismo). */
export const ALTO_OBJETIVO = 0.72;
/** Ancho del contorno en unidades de la sala; la escena lo ajusta a cada cuadro (ver `fijarContorno`). */
export const CONTORNO = { value: 0.022 };
/**
 * Con cámara en perspectiva: ancho de un píxel final por metro de distancia a la cámara (0 en la isométrica). Ahí
 * `CONTORNO` pasa a ser cuántos píxeles finales mide el contorno, entre 1 y 2 (más grueso de cerca, como al acercar).
 */
export const CONTORNO_Z = { value: 0 };
/** Relleno de noche solo para los personajes (lo fija la escena según la hora): luz plana desde la cámara. */
export const RELLENO = { value: 0 };
/** Unidades de la sala por píxel de la imagen final (0: sin mínimo). Fija el trazo mínimo de la cara. */
export const PIXEL = { value: 0 };

export type V3 = [number, number, number];
export type Forma =
  | { tipo: 'elipsoide'; r: V3; seg?: [number, number]; arriba?: number }
  | { tipo: 'capsula'; de: V3; a: V3; r: number; r2?: number }
  | { tipo: 'torno'; perfil: [number, number][]; seg?: number; plano?: boolean } // plano: normales por cara (facetas)
  | { tipo: 'caja'; t: V3; radio: number }
  | { tipo: 'tubo'; puntos: V3[]; r: number }
  | { tipo: 'toro'; R: number; r: number; arco?: number }
  | { tipo: 'cilindro'; r: [number, number]; h: number; seg?: number }
  /** `afina`: grosor de la cara de atrás abajo y arriba (1: entero); de costado se afina hacia la punta. */
  | { tipo: 'extrusion'; contorno: [number, number][]; prof: number; bisel?: number; afina?: [number, number] }
  | { tipo: 'plano'; t: [number, number] };

export type Pieza = {
  en: string; forma: Forma; color: string;
  pos?: V3; rot?: V3; esc?: V3;   // rot en grados, orden XYZ
  espejo?: boolean;
  contorno?: number;              // factor del contorno (1 por defecto); 0 lo quita
};
/**
 * Lo que mueve un canal (0 a 1) en una junta: la escala va de `de` a `a` ([1,1,1] por defecto) y se traslada
 * `mueve`. Un efecto que se prende va de [0,0,0]; su origen queda adentro del cuerpo, donde se esconde apagado.
 */
export type Sigue = { canal: 'boca' | 'parpado' | 'propio' | Estado; de?: V3; a?: V3; mueve?: V3 };
export type Junta = { padre: string | null; en: V3; espejo?: boolean; sigue?: Sigue };
export type Mueve = { tipo: 'ondula' | 'aletea' | 'cuelga'; amplitud: number; ritmo: number };
/** Cadena de huesos `<nombre>.0`, `<nombre>.1`… a lo largo de `puntos`, con un tubo afinado opcional (`r`). */
export type Cadena = { nombre: string; en: string; puntos: V3[]; huesos?: number; r?: [number, number]; color?: string; espejo?: boolean; contorno?: number; mueve: Mueve };
/** Elipsoide sobre el que se curva una ventana: adentro la toma de frente y pasado el borde sigue la curva. */
export type Sobre = { centro: V3; r: V3 };
/**
 * Una parte del lienzo puesta en otro hueso o sobre otra superficie (un ojo en su tallo, un cubo que se inclina).
 * Toma lo que el pintor dibujó en el rectángulo `pos`, `t` de la ventana principal, visto de frente.
 */
export type Ventana = { en: string; pos: V3; t: [number, number]; sobre?: Sobre; espejo?: boolean };
/**
 * Cara pintada en un lienzo sobre la cabeza. `pos` es el centro de la ventana y `t` su ancho y alto. Con `sobre`,
 * la ventana se curva sobre ese elipsoide (normalmente el de la cabeza); sin él, es plana. Con `ventanas`, la
 * principal solo da el marco del lienzo y se dibujan esas partes, cada una en su hueso (misma llamada de dibujo).
 */
export type Cara = {
  en: string; pos: V3; t: [number, number]; rot?: V3;
  sobre?: Sobre;
  ventanas?: Ventana[];
  emisiva?: boolean;              // pantalla que brilla sola
  estilo?: EstiloCara;            // pintor común
  pintar?: (g: CanvasRenderingContext2D, w: number, h: number, e: Expresion) => void; // pintor propio
};
export type Caracter = {
  ritmo: number; respira: number;          // respiración: rad/s y amplitud de escala
  manos: 'alas' | 'mano' | 'ninguna';      // al hablar: aletea con las dos, gesticula con una o nada
  servo?: boolean;                         // giros de cabeza a saltos, como un motor paso a paso
  /** Dormido: cuánto se inclina el torso y cae la cabeza (0,16 y 0,32 por defecto). */
  ausente?: { inclina: number; cabeceo: number };
  giroMax: number;                         // rad: hasta dónde gira hacia quien habla
  apertura?: number;                       // rad que abre la `mandibula`, si tiene
  escucha: { ladeo: number; parpado: number; ceja: number };
  reposo: { parpado: number; ceja: number };
  /** Gesto propio de reposo: `u` va de 0 a 1 en `duracion` segundos y suma a los canales (`propio` es suyo). */
  gestoPropio?: { duracion: number; mover: (u: number, p: Canales) => void };
  /** Manos al hablar, en lugar de las de `manos` (que suponen las manos en las rodillas). */
  gestoHabla?: (t: number, p: Canales) => void;
  /**
   * Dónde lleva los objetos de mano, desde la muñeca derecha y en su hueso (por defecto, en la mano). Para una mano
   * grande que los taparía: la pinza del cangrejo los sostiene con la punta.
   */
  agarre?: V3;
};
export type Descripcion = {
  talla?: number;                          // 1 = ALTO_OBJETIVO
  articulaciones: Record<string, Junta>;
  piezas: Pieza[];
  cadenas?: Cadena[];
  cara?: Cara;
  caracter: Caracter;
  /** No se sienta: flota sobre su asiento, subiendo y bajando. */
  flota?: { amplitud: number; ritmo: number };
  /**
   * Cómo anda cuando se levanta. Sin dato: `flota` si flota, `pasos` si tiene `piernaI` y si no, `salta`. Con
   * `pasos`, el hueso `raiz` (los muslos) gira 90° hacia abajo: en la raíz van solo los muslos.
   */
  anda?: Andar;
  /** Cómo se mueve su cuerpo (ver `FAMILIAS` en animacion.ts). Sin dato: `vuela` si anda volando, `bipedo` si no. */
  familia?: Familia;
  /** Ajuste de personalidad sobre la familia: seco (gruñón), tímido, lento (dormilón) o vivo (inquieto). */
  temple?: Temple;
  /** false: las piernas cuelgan del asiento aunque sea bajo (piernas cortas). */
  estira?: boolean;
};

export type CadenaArmada = { huesos: string[]; mueve: Mueve; a1: THREE.Vector3; a2: THREE.Vector3; lado: number };
/** Lo que comparten todas las copias de un personaje. Medidas en unidades de la sala. */
export type Plantilla = {
  geo: THREE.BufferGeometry;
  huesos: { nombre: string; padre: number; pos: THREE.Vector3 }[];
  cadenas: CadenaArmada[];
  cara: { geo: THREE.BufferGeometry; lienzo: [number, number]; ancho: number } | null; // ancho de la ventana en la sala
  sigue: { hueso: string; s: Sigue }[];    // `mueve` ya en unidades de la sala
  alto: number;                            // coronilla sobre el asiento
  rodilla: [number, number] | null;        // rodilla: avance desde la cadera y altura sobre el asiento
  caida: number;                           // de la rodilla a la suela
};
export type Modelo = {
  raiz: THREE.Group;
  juntas: Record<string, THREE.Bone>;
  malla: THREE.SkinnedMesh;
  /** `minimo`: grosor mínimo del trazo en píxeles del lienzo (un píxel de la imagen final). */
  cara: { malla: THREE.SkinnedMesh; textura: THREE.CanvasTexture; g: CanvasRenderingContext2D; clave: string; minimo: number } | null;
};

const espejar = (n: string) => n.replace(/([ID])(\.\d+)?$/, (_, l: string, k = '') => (l === 'I' ? 'D' : 'I') + k);
const v = (p: V3) => new THREE.Vector3(...p);
const TINTA = new THREE.Color(0x0b0b10);

function geometria(f: Forma): THREE.BufferGeometry {
  switch (f.tipo) {
    case 'elipsoide': {
      const [w, h] = f.seg ?? [18, 12];
      return new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI * (f.arriba ?? 1)).scale(...f.r);
    }
    case 'capsula': {
      const a = v(f.de), b = v(f.a), d = b.clone().sub(a), largo = d.length();
      const g = f.r2 === undefined
        ? new THREE.CapsuleGeometry(f.r, Math.max(0.001, largo), 4, 10)
        : new THREE.CylinderGeometry(f.r2, f.r, largo, 10, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      return g.translate(...a.add(b).multiplyScalar(0.5).toArray());
    }
    case 'torno': {
      const g = new THREE.LatheGeometry(f.perfil.map(([r, y]) => new THREE.Vector2(r, y)), f.seg ?? 18);
      if (!f.plano) return g;
      const plana = g.toNonIndexed(); g.dispose(); plana.computeVertexNormals();
      return plana;
    }
    case 'caja': return f.radio > 0 ? new RoundedBoxGeometry(...f.t, 3, f.radio) : new THREE.BoxGeometry(...f.t);
    case 'tubo': return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(f.puntos.map(v)), f.puntos.length * 6, f.r, 8, false);
    case 'toro': return new THREE.TorusGeometry(f.R, f.r, 6, 20, f.arco ?? Math.PI * 2);
    case 'cilindro': return new THREE.CylinderGeometry(f.r[0], f.r[1], f.h, f.seg ?? 16);
    case 'extrusion': {
      const forma = new THREE.Shape(f.contorno.map(([x, y]) => new THREE.Vector2(x, y)));
      const b = f.bisel ?? 0;
      const g = new THREE.ExtrudeGeometry(forma, { depth: f.prof, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 });
      g.translate(0, 0, -f.prof / 2);
      if (f.afina) afinar(g, f.afina);
      return g;
    }
    case 'plano': return new THREE.PlaneGeometry(...f.t);
  }
}
/**
 * La mitad de atrás (z < 0) se aplana de abajo hacia arriba, de `a` a `b` veces su grosor: el frente queda plano. Las
 * normales siguen la deformación (la inversa transpuesta de su jacobiano).
 */
function afinar(g: THREE.BufferGeometry, [a, b]: [number, number]) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  const df = (b - a) / (max.y - min.y);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (z >= 0) continue;
    const f = a + df * (y - min.y);
    p.setZ(i, z * f);
    v.set(n.getX(i), n.getY(i) - (z * df / f) * n.getZ(i), n.getZ(i) / f).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}
const SUAVES = new Set(['elipsoide', 'torno', 'tubo', 'toro']);

/** Solo posición y normal, sin índice: así todas las piezas se funden con los mismos atributos. */
function limpiar(g: THREE.BufferGeometry) {
  const plana = g.index ? g.toNonIndexed() : g;
  if (plana !== g) g.dispose();
  for (const n of Object.keys(plana.attributes)) if (n !== 'position' && n !== 'normal') plana.deleteAttribute(n);
  return plana;
}

function invertirOrden(g: THREE.BufferGeometry) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
    const t = a.getComponent(i + 1, k);
    a.setComponent(i + 1, k, a.getComponent(i + 2, k));
    a.setComponent(i + 2, k, t);
  }
}

/** Color, hueso (o mezcla de dos) y ancho de contorno por vértice. */
function marcar(g: THREE.BufferGeometry, color: THREE.Color, contorno: number, hueso: (i: number) => [number, number, number]) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    c.set([color.r, color.g, color.b], i * 3);
    const [a, b, f] = hueso(i);
    si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - f; sw[i * 4 + 1] = f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('contorno', new THREE.BufferAttribute(new Float32Array(n).fill(contorno), 1));
  return g;
}

/**
 * Casco invertido: la misma pieza con las caras al revés y en negro; el shader la infla por sus normales. Las
 * formas suaves ya traen normales continuas; las de aristas se suavizan antes para no abrir grietas.
 */
function casco(g: THREE.BufferGeometry, suave: boolean) {
  let c: THREE.BufferGeometry;
  if (suave) c = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()).setAttribute('normal', g.attributes.normal.clone());
  else {
    const solo = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone());
    const unida = mergeVertices(solo, 1e-4);
    unida.computeVertexNormals();
    c = unida.toNonIndexed();
    solo.dispose(); unida.dispose();
  }
  invertirOrden(c);
  const n = c.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return c;
}

/** Tubo con radio de `r0` a `r1` y tapas redondas; `u` de cada vértice (0 a 1 a lo largo) para repartir huesos. */
function tuboAfinado(curva: THREE.Curve<THREE.Vector3>, r0: number, r1: number) {
  const S = 24, R = 8, marcos = curva.computeFrenetFrames(S, false), pos: number[] = [], nor: number[] = [], us: number[] = [];
  const anillo = (i: number) => Array.from({ length: R + 1 }, (_, k) => {
    const a = (k / R) * Math.PI * 2, n = marcos.normals[i].clone().multiplyScalar(-Math.cos(a)).add(marcos.binormals[i].clone().multiplyScalar(Math.sin(a))).normalize();
    return { p: curva.getPointAt(i / S).add(n.clone().multiplyScalar(r0 + (r1 - r0) * (i / S))), n };
  });
  let previo = anillo(0);
  for (let i = 1; i <= S; i++) {
    const actual = anillo(i);
    for (let k = 0; k < R; k++) for (const [q, u] of [[previo[k], i - 1], [actual[k], i], [previo[k + 1], i - 1], [previo[k + 1], i - 1], [actual[k], i], [actual[k + 1], i]] as const) {
      pos.push(...q.p.toArray()); nor.push(...q.n.toArray()); us.push(u / S);
    }
    previo = actual;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const tapas = [[0, r0], [1, r1]].map(([u, r]) => {
    const t = limpiar(new THREE.SphereGeometry(r, 8, 6)).translate(...curva.getPointAt(u).toArray());
    t.setAttribute('u', new THREE.Float32BufferAttribute(new Array(t.attributes.position.count).fill(u), 1));
    return t;
  });
  g.setAttribute('u', new THREE.Float32BufferAttribute(us, 1));
  const todo = mergeGeometries([g, ...tapas])!;
  [g, ...tapas].forEach(x => x.dispose());
  return todo;
}

/** Más allá de este radio (en fracciones del elipsoide) la ventana deja la toma de frente y sigue la curva. */
const BORDE = 0.85, ARCO_MAX = 2.1;
/**
 * Ventana de la cara: un plano subdividido que, con `sobre`, toma la curva del elipsoide. Adentro, cada punto va
 * delante del suyo (la cara se ve igual que en el lienzo); cerca del borde sigue la curva hacia los costados, así
 * no hay trazos cortados ni hojas que floten, y lo que pasa el borde queda pintado en el costado. `marco`: la
 * ventana principal, de la que se toma el lienzo (sin ella, el lienzo entero).
 */
function ventana(c: { pos: V3; t: [number, number]; rot?: V3; sobre?: Sobre }, marco?: Cara) {
  const g = new THREE.PlaneGeometry(c.t[0], c.t[1], 16, 16), p = g.attributes.position as THREE.BufferAttribute;
  if (marco) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (c.pos[0] + p.getX(i) - marco.pos[0]) / marco.t[0] + 0.5, (c.pos[1] + p.getY(i) - marco.pos[1]) / marco.t[1] + 0.5);
  }
  if (c.sobre) {
    const { centro: [cx, cy, cz], r: [rx, ry, rz] } = c.sobre, lejos: boolean[] = [];
    for (let i = 0; i < p.count; i++) {
      const u = (c.pos[0] + p.getX(i) - cx) / rx, w = (c.pos[1] + p.getY(i) - cy) / ry, ro = Math.hypot(u, w);
      // Ángulo desde el frente: asin(ro) de frente y, pasado BORDE, crece con la misma pendiente.
      const a = ro < BORDE ? Math.asin(ro) : Math.asin(BORDE) + (ro - BORDE) / Math.sqrt(1 - BORDE * BORDE);
      const k = ro > 1e-6 ? Math.sin(Math.min(a, ARCO_MAX)) / ro : 1;
      lejos.push(a > ARCO_MAX);
      p.setXYZ(i, cx + 1.02 * rx * u * k, cy + 1.02 * ry * w * k, cz + 1.02 * rz * Math.cos(Math.min(a, ARCO_MAX))); // apenas por fuera
    }
    // Lo que daría la vuelta hasta la nuca no se dibuja.
    const idx = g.index!.array, quedan: number[] = [];
    for (let i = 0; i < idx.length; i += 3) if (!(lejos[idx[i]] && lejos[idx[i + 1]] && lejos[idx[i + 2]])) quedan.push(idx[i], idx[i + 1], idx[i + 2]);
    g.setIndex(quedan);
    g.computeVertexNormals();
  } else {
    if (c.rot) g.rotateX(THREE.MathUtils.degToRad(c.rot[0])).rotateY(THREE.MathUtils.degToRad(c.rot[1])).rotateZ(THREE.MathUtils.degToRad(c.rot[2]));
    g.translate(...c.pos);
  }
  return g;
}

/**
 * Arma la plantilla de un personaje de a poco: cede después de cada pieza, para que quien la llama reparta el
 * trabajo entre cuadros (ver `index.ts`).
 */
export function* construir(d: Descripcion, id: string): Generator<void, Plantilla> {
  // Articulaciones con sus espejos. `cuerpo` es la malla del torso: respira sin arrastrar a sus hijos.
  const juntas = new Map<string, Junta>([['raiz', { padre: null, en: [0, 0, 0] }]]);
  const agregar = (n: string, j: Junta) => {
    juntas.set(n, j);
    if (j.espejo) juntas.set(espejar(n), {
      padre: j.padre && espejar(j.padre), en: [-j.en[0], j.en[1], j.en[2]],
      sigue: j.sigue && { ...j.sigue, mueve: j.sigue.mueve && [-j.sigue.mueve[0], j.sigue.mueve[1], j.sigue.mueve[2]] },
    });
  };
  for (const [n, j] of Object.entries(d.articulaciones)) agregar(n, j);
  if (juntas.has('torso')) juntas.set('cuerpo', { padre: 'torso', en: juntas.get('torso')!.en });

  // Cadenas: sus huesos se reparten a lo largo de la curva.
  const cadenas: CadenaArmada[] = [], tubos: { geo: THREE.BufferGeometry; huesos: string[]; c: Cadena }[] = [];
  for (const c of d.cadenas ?? []) for (const lado of c.espejo ? [1, -1] : [1]) {
    const nombre = c.espejo ? c.nombre + (lado > 0 ? 'I' : 'D') : c.nombre;
    const curva = new THREE.CatmullRomCurve3(c.puntos.map(p => new THREE.Vector3(p[0] * lado, p[1], p[2])));
    const n = c.huesos ?? c.puntos.length - 1, huesos: string[] = [];
    for (let k = 0; k < n; k++) {
      huesos.push(`${nombre}.${k}`);
      juntas.set(huesos[k], { padre: k ? huesos[k - 1] : lado > 0 ? c.en : espejar(c.en), en: curva.getPointAt(k / n).toArray() });
    }
    // Ejes de flexión: a1 sube y baja (aleteo, cola arriba y abajo), a2 va de costado.
    const dir = curva.getTangentAt(0);
    const a1 = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1).cross(dir).normalize() : new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    cadenas.push({ huesos, mueve: c.mueve, a1, a2: dir.clone().cross(a1).normalize(), lado });
    if (c.r) tubos.push({ geo: tuboAfinado(curva, c.r[0], c.r[1]), huesos, c });
  }

  const nombres = [...juntas.keys()], indice = new Map(nombres.map((n, i) => [n, i]));
  for (const [n, j] of juntas) if (j.padre !== null && !indice.has(j.padre)) throw new Error(`${id}: «${n}» cuelga de «${j.padre}», que no existe`);
  const huesoDe = (n: string) => {
    const i = indice.get(n === 'torso' && juntas.has('cuerpo') ? 'cuerpo' : n);
    if (i === undefined) throw new Error(`${id}: pieza en «${n}», que no existe`);
    return i;
  };
  // Las piernas: todo lo que cuelga de piernaI, para medir la caída hasta la suela.
  const deLaPierna = (n: string): boolean => n === 'piernaI' || (juntas.get(n)?.padre ? deLaPierna(juntas.get(n)!.padre!) : false);

  const partes: THREE.BufferGeometry[] = [];
  let alto = 0, suela = Infinity;
  const medir = (g: THREE.BufferGeometry, pierna: boolean) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { alto = Math.max(alto, p.getY(i)); if (pierna) suela = Math.min(suela, p.getY(i)); }
  };
  const piezas = d.piezas.flatMap(p => (p.espejo ? [p, { ...p, en: espejar(p.en), reflejo: true }] : [p])) as (Pieza & { reflejo?: boolean })[];
  for (const p of piezas) {
    const g = limpiar(geometria(p.forma));
    g.applyMatrix4(new THREE.Matrix4().compose(
      v(p.pos ?? [0, 0, 0]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]).map(THREE.MathUtils.degToRad) as V3)),
      v(p.esc ?? [1, 1, 1]),
    ));
    if (p.reflejo) { g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); invertirOrden(g); }
    const hueso = huesoDe(p.en), ancho = p.contorno ?? 1;
    medir(g, deLaPierna(p.en));
    partes.push(marcar(g, new THREE.Color(p.color), 0, () => [hueso, 0, 0]));
    const suave = (SUAVES.has(p.forma.tipo) && !(p.forma.tipo === 'torno' && p.forma.plano)) || (p.forma.tipo === 'capsula' && p.forma.r2 === undefined);
    if (ancho > 0) partes.push(marcar(casco(g, suave), TINTA, ancho, () => [hueso, 0, 0]));
    yield;
  }
  for (const { geo, huesos, c } of tubos) {
    const u = geo.attributes.u as THREE.BufferAttribute, n = huesos.length, idx = huesos.map(huesoDe);
    const reparto = (i: number): [number, number, number] => {
      const s = u.getX(i) * n, k = Math.min(n - 1, Math.floor(s));
      return k + 1 < n ? [idx[k], idx[k + 1], s - k] : [idx[k], 0, 0];
    };
    geo.deleteAttribute('u');
    medir(geo, false);
    partes.push(marcar(geo, new THREE.Color(c.color ?? '#888888'), 0, reparto));
    if ((c.contorno ?? 1) > 0) partes.push(marcar(casco(geo, true), TINTA, c.contorno ?? 1, reparto));
    yield;
  }

  const geo = mergeGeometries(partes);
  partes.forEach(g => g.dispose());
  if (!geo) throw new Error(`${id}: sin piezas`);
  yield;

  // Escala común: la coronilla a la misma altura para todos, salvo la talla propia.
  const s = (ALTO_OBJETIVO * (d.talla ?? 1)) / alto;
  geo.scale(s, s, s);
  const huesos = nombres.map(n => {
    const j = juntas.get(n)!, base = j.padre ? juntas.get(j.padre)!.en : [0, 0, 0];
    return { nombre: n, padre: j.padre ? indice.get(j.padre)! : -1, pos: new THREE.Vector3(j.en[0] - base[0], j.en[1] - base[1], j.en[2] - base[2]).multiplyScalar(s) };
  });
  // La cara: sus ventanas en una sola geometría, cada una pegada a su hueso (se dibuja con el esqueleto del cuerpo).
  let cara: Plantilla['cara'] = null;
  if (d.cara) {
    const c = d.cara, vs = c.ventanas?.flatMap(v => v.espejo ? [v, {
      ...v, en: espejar(v.en), pos: [-v.pos[0], v.pos[1], v.pos[2]] as V3,
      sobre: v.sobre && { centro: [-v.sobre.centro[0], v.sobre.centro[1], v.sobre.centro[2]] as V3, r: v.sobre.r },
    }] : [v]);
    const partes = (vs ?? [c]).map(v => {
      const g = ventana(v, vs && c), n = g.attributes.position.count, h = huesoDe(v.en);
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 ? 0 : h)), 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 ? 0 : 1)), 4));
      return g;
    });
    const g = partes.length > 1 ? mergeGeometries(partes)! : partes[0];
    if (partes.length > 1) partes.forEach(x => x.dispose());
    cara = { geo: g.scale(s, s, s), lienzo: [128, Math.round(128 * c.t[1] / c.t[0])], ancho: c.t[0] * s };
  }
  const sigue = nombres.flatMap(n => {
    const x = juntas.get(n)!.sigue;
    return x ? [{ hueso: n, s: { ...x, mueve: x.mueve && x.mueve.map(k => k * s) as V3 } }] : [];
  });
  const k = juntas.get('piernaI')?.en;
  return {
    geo, huesos, cadenas, cara, sigue, alto: alto * s,
    rodilla: k ? [k[2] * s, k[1] * s] : null,
    caida: k && suela < Infinity ? (k[1] - suela) * s : 0,
  };
}

let rampa: THREE.DataTexture | null = null;
let material: THREE.MeshToonMaterial | null = null;
/** Tres tonos, como la hoja dibujada: sombra, medio tono y luz. */
function rampaToon() {
  if (!rampa) {
    rampa = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
    rampa.minFilter = rampa.magFilter = THREE.NearestFilter;
    rampa.needsUpdate = true;
  }
  return rampa;
}
/**
 * Un poco de color propio: la luz de la sala tiñe, pero el amarillo del pato sigue siendo amarillo de noche y
 * bajo el sol cálido, como las ilustraciones (que no reciben luz). El contorno negro sigue negro.
 */
const colorPropio = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.uniforms.uRelleno = RELLENO;
  s.fragmentShader = 'uniform float uRelleno;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.4 + uRelleno * (0.35 + 0.65 * max(normal.z, 0.0)));');
};
function materialCuerpo() {
  material ??= Object.assign(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampaToon() }), {
    onBeforeCompile: (s: THREE.WebGLProgramParametersWithUniforms) => {
      colorPropio(s);
      s.uniforms.uContorno = CONTORNO;
      s.uniforms.uContornoZ = CONTORNO_Z;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float contorno;\nuniform float uContorno, uContornoZ;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed -= normalize(objectNormal) * contorno * (uContornoZ > 0.0 ? clamp(uContorno, 1.0, 2.0) * uContornoZ * -(modelViewMatrix * vec4(transformed, 1.0)).z : uContorno);');
    },
  });
  return material;
}

const materialCara = (map: THREE.Texture, emisiva: boolean) => emisiva
  ? new THREE.MeshBasicMaterial({ map })
  : Object.assign(new THREE.MeshToonMaterial({ map, alphaTest: 0.5, gradientMap: rampaToon() }), { onBeforeCompile: colorPropio });

/**
 * Calienta los shaders de los personajes 3D con un triángulo escondido en el primer cuadro de la sala (que ya
 * tarda en armarse). Sin esto, el primer personaje congela ~300 ms al aparecer: con ANGLE sobre D3D11 el shader
 * se termina de compilar al primer dibujo, así que compileAsync no alcanza. Quedan escondidos para que sus
 * programas no se liberen; `liberar` al cerrar la escena suelta también el material y la rampa compartidos.
 */
export function calentar(mundo: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  const n = (k: number, v = 0) => new THREE.Float32BufferAttribute(new Array(3 * k).fill(v), k);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3)).setAttribute('normal', n(3)).setAttribute('color', n(3))
    .setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)).setAttribute('skinWeight', n(4, 0.25)).setAttribute('contorno', n(1));
  const grupo = new THREE.Group(), hueso = new THREE.Bone(), cuerpo = new THREE.SkinnedMesh(g, materialCuerpo());
  const textura = new THREE.CanvasTexture(document.createElement('canvas'));
  const caras = [true, false].map(e => new THREE.SkinnedMesh(g, materialCara(textura, e)));
  grupo.add(hueso, cuerpo, ...caras);
  grupo.position.y = -5; // bajo el piso
  cuerpo.bind(new THREE.Skeleton([hueso]));
  for (const c of caras) c.bind(cuerpo.skeleton);
  cuerpo.castShadow = true;
  for (const o of [cuerpo, ...caras]) o.frustumCulled = false;
  mundo.add(grupo);
  return {
    esconder() { grupo.visible = false; },
    liberar() { grupo.removeFromParent(); g.dispose(); textura.dispose(); cuerpo.skeleton.dispose(); caras.forEach(c => (c.material as THREE.Material).dispose()); material?.dispose(); rampa?.dispose(); },
  };
}

/** Una copia del personaje: huesos propios sobre la geometría compartida. */
export function instanciar(pl: Plantilla, d: Descripcion): Modelo {
  const raiz = new THREE.Group();
  const huesos = pl.huesos.map(h => Object.assign(new THREE.Bone(), { name: h.nombre }));
  pl.huesos.forEach((h, i) => { huesos[i].position.copy(h.pos); (h.padre < 0 ? raiz : huesos[h.padre]).add(huesos[i]); });
  raiz.updateMatrixWorld(true);
  const malla = new THREE.SkinnedMesh(pl.geo, materialCuerpo());
  malla.castShadow = true;
  malla.frustumCulled = false; // la esfera de la pose de reposo no sigue a los huesos
  raiz.add(malla);
  malla.bind(new THREE.Skeleton(huesos));
  const juntas = Object.fromEntries(huesos.map(b => [b.name, b]));
  let cara: Modelo['cara'] = null;
  if (pl.cara && d.cara) {
    const c = document.createElement('canvas');
    [c.width, c.height] = pl.cara.lienzo;
    const textura = new THREE.CanvasTexture(c);
    textura.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SkinnedMesh(pl.cara.geo, materialCara(textura, !!d.cara.emisiva));
    m.frustumCulled = false;
    raiz.add(m);
    m.bind(malla.skeleton, malla.bindMatrix);
    const g = c.getContext('2d')!, trazo = g.stroke.bind(g), k = { malla: m, textura, g, clave: '', minimo: 0 };
    // Trazo mínimo (ver `Animador.cara`), para todos los pintores: a tamaño de sala los trazos finos se pierden.
    g.stroke = (camino?: Path2D) => { if (g.lineWidth < k.minimo) g.lineWidth = k.minimo; if (camino) trazo(camino); else trazo(); };
    cara = k;
  }
  return { raiz, juntas, malla, cara };
}

export function liberarModelo(m: Modelo) {
  m.malla.skeleton.dispose();
  if (m.cara) { m.cara.textura.dispose(); (m.cara.malla.material as THREE.Material).dispose(); }
  m.raiz.removeFromParent();
}
export function liberarPlantilla(pl: Plantilla) { pl.geo.dispose(); pl.cara?.geo.dispose(); }
