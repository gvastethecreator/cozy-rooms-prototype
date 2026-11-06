// Piezas que comparten varias salas: marcos de pared, letreros de neón, pantallas y piezas orgánicas.
import * as THREE from 'three';
import { azar, fino, type Kit, type Lugar } from './comun';

/** Marco local de una pared: x a lo largo de la pared, cara interna en z = -5, la sala hacia +z. */
export const GIROS = { n: 0, e: -Math.PI / 2, s: Math.PI, o: Math.PI / 2 } as const;
export type Lado = keyof typeof GIROS;
export function marcoDe(pared: THREE.Object3D, giro: number) {
  const g = new THREE.Group(); g.rotation.y = giro; pared.add(g);
  return g;
}

// Letras de neón de 3 × 5 píxeles.
const PIXELES: Record<string, string[]> = {
  A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'], C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'], I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'], N: ['101', '111', '111', '111', '101'], O: ['111', '101', '101', '101', '111'],
  P: ['110', '101', '110', '100', '100'], R: ['110', '101', '110', '101', '101'], S: ['011', '100', '010', '001', '110'],
  Y: ['101', '101', '010', '010', '010'], Z: ['111', '001', '010', '100', '111'],
};
/** Letrero de neón en letras de píxeles sobre una placa oscura que lo sostiene contra la pared. `y` es el borde de arriba. */
export function letrero(k: Kit, padre: THREE.Object3D, texto: string, x: number, y: number, z: number, celda: number, mat: THREE.Material, placa: string) {
  const ancho = (texto.length * 4 - 1) * celda, x0 = x - ancho / 2 + celda / 2;
  k.caja(padre, ancho + celda * 2, celda * 7, 0.03, placa, x, y - celda * 7, z - 0.03);
  [...texto].forEach((l, li) => PIXELES[l].forEach((fila, f) => [...fila].forEach((c, col) => {
    if (c === '1') fino(k.caja(padre, celda * 0.86, celda * 0.86, 0.04, mat, x0 + (li * 4 + col) * celda, y - (f + 2) * celda + celda * 0.07, z));
  })));
}

/**
 * Pantalla encendida: la textura se ve por emisión, igual de día y de noche, y la atenúa su luz.
 * Para que "corra" sin redibujar, se mueve `map.offset` de una textura con RepeatWrapping.
 */
export const pantalla = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1 });

const material = (k: Kit, c: string | THREE.Material) => typeof c === 'string' ? k.mat(c) : c;

/** Hoja con forma de lente desde su base; `inclina` > 0 apunta arriba, `gira` la orienta. Devuelve la punta. */
export function hoja(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, largo: number, ancho: number, color: string, inclina: number, gira: number, sombra = false) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 3), k.mat(color));
  m.scale.set(ancho, Math.max(0.015, ancho * 0.18), largo);
  m.rotation.set(-inclina, gira, 0, 'YXZ');
  const d = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
  m.position.set(x + d.x * largo / 2, y + d.y * largo / 2, z + d.z * largo / 2);
  m.castShadow = sombra; m.receiveShadow = true;
  p.add(m);
  return new THREE.Vector3(x + d.x * largo, y + d.y * largo, z + d.z * largo);
}

/** Esfera apoyada en `y` (achatada o estirada con `sy`). */
export function bola(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, rad: number, color: string | THREE.Material, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 8, 6), material(k, color));
  m.scale.y = sy; m.position.set(x, y + rad * sy, z);
  m.castShadow = m.receiveShadow = true;
  p.add(m);
  return m;
}

/** Barra entre dos puntos: caños, cables, mangos y tallos. */
export function segmento(k: Kit, p: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, grosor: number, color: string | THREE.Material) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.BoxGeometry(grosor, grosor, d.length()), material(k, color));
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  m.receiveShadow = true;
  p.add(m);
  return m;
}

/** Maceta con borde y tierra; devuelve la altura de la tierra. */
export function maceta(k: Kit, p: THREE.Object3D, x: number, y: number, z: number, rad: number, alto: number, color: string, tierra = '#4a3226') {
  k.cil(p, rad, rad * 0.72, alto, color, x, y, z, 10);
  fino(k.cil(p, rad * 1.1, rad * 1.1, Math.min(0.06, alto * 0.22), color, x, y + alto * 0.8, z, 10));
  fino(k.cil(p, rad * 0.92, rad * 0.92, 0.02, tierra, x, y + alto - 0.02, z, 8));
  return y + alto;
}

/**
 * Dorso de un mueble contra la pared, para cuando la pared baja y se lo ve de atrás (si no, es una caja lisa): zócalo
 * y paneles con marco en la cara de atrás, en `z0` del marco de la pared (mirando a -z), de x0 a x1 y de 0 a `alto`.
 * Piezas finas que se funden con el resto de la sala por material.
 */
export function dorso(k: Kit, padre: THREE.Object3D, x0: number, x1: number, alto: number, z0: number, marco: string, panel: string) {
  const ancho = x1 - x0, n = Math.max(1, Math.round(ancho / 0.6)), w = ancho / n;
  fino(k.caja(padre, ancho, 0.09, 0.016, marco, (x0 + x1) / 2, 0, z0 - 0.008));
  fino(k.caja(padre, ancho, 0.035, 0.016, marco, (x0 + x1) / 2, alto - 0.035, z0 - 0.008));
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5);
    fino(k.caja(padre, w - 0.12, alto - 0.24, 0.012, panel, cx, 0.15, z0 - 0.006));
    if (i) fino(k.caja(padre, 0.04, alto - 0.12, 0.016, marco, x0 + w * i, 0.09, z0 - 0.008));
  }
}

/** Dónde se puede dejar algo en un asiento: el respaldo [cuánto atrás, cuánto arriba del asiento] y la mesa de enfrente [a qué distancia, a qué altura]. */
export type AsientoConLugar = { l: Lugar; respaldo?: [number, number]; mesa?: [number, number] };

/**
 * Asientos vacíos con un detalle chico: un libro en el asiento, un abrigo en el respaldo (o doblado, si no tiene) o una
 * taza en la mesa de enfrente. Cuáles y qué sale del nombre de la sala y del número de asiento: no cambia entre cargas.
 * Se esconde mientras el asiento tiene dueño (`Sala.ocupados`, lo llenan las rutinas). Cada detalle se funde en una
 * malla por material, sin sombra.
 */
export function detallesEnAsientos(k: Kit, sala: string, asientos: AsientoConLugar[], parte = 0.45) {
  let semilla = 2166136261;
  for (const c of sala) semilla = Math.imul(semilla ^ c.charCodeAt(0), 16777619);
  const TAPAS = ['#8f3340', '#46608a', '#3f6b55', '#c9932f'], ABRIGOS = ['#5a3a2a', '#46608a', '#7a5a3a', '#3f6b55', '#8f3340'], TAZAS = ['#f0e6cc', '#c4584f', '#46608a', '#e8c070'];
  asientos.forEach(({ l, respaldo, mesa }, i) => {
    const r = azar((semilla ^ (i + 1) * 0x9e3779b1) >>> 0);
    r(); r();
    if (r() > parte) return;
    const tipos = ['libro', 'abrigo', ...(mesa ? ['taza', 'taza'] : [])];
    const tipo = tipos[Math.floor(r() * tipos.length)], color = (c: string[]) => c[Math.floor(r() * c.length)];
    const g = k.vivo(new THREE.Group()); g.name = `detalle-${tipo}`; g.position.copy(l.pos); g.rotation.y = Math.atan2(l.mira.x, l.mira.y); k.grupo.add(g);
    if (tipo === 'libro') {
      const giro = (r() - 0.5) * 1.2, c = color(TAPAS);
      fino(k.caja(g, 0.17, 0.035, 0.24, c, 0.05, 0.004, 0, giro));
      fino(k.caja(g, 0.15, 0.024, 0.225, '#efe4c6', 0.058, 0.009, 0, giro));
    } else if (tipo === 'abrigo') {
      const c = color(ABRIGOS);
      if (respaldo) {
        // Colgado del respaldo: por arriba y caído hacia el asiento, con una manga.
        const [atras, alto] = respaldo;
        fino(k.caja(g, 0.44, 0.05, 0.17, c, 0, alto - 0.01, -atras));
        fino(k.caja(g, 0.42, 0.2, 0.03, c, 0, alto - 0.2, -atras + 0.085));
        fino(k.caja(g, 0.08, 0.24, 0.035, c, 0.19, alto - 0.25, -atras + 0.1)).rotation.z = 0.12;
      } else {
        // Doblado sobre el asiento, con una manga que cuelga del borde.
        fino(k.caja(g, 0.3, 0.06, 0.24, c, 0, 0.004, 0, 0.3));
        fino(k.caja(g, 0.07, 0.2, 0.06, c, 0.18, -0.16, 0.12, 0.3));
      }
    } else {
      const [d, y] = mesa!, c = color(TAZAS), x = 0.2, yy = y - l.pos.y;
      fino(k.cil(g, 0.07, 0.07, 0.008, '#f0e6cc', x, yy, d, 10));
      fino(k.cil(g, 0.045, 0.04, 0.09, c, x, yy + 0.008, d, 10));
      fino(k.cil(g, 0.04, 0.04, 0.004, '#4a2a1a', x, yy + 0.092, d, 10));
      fino(k.caja(g, 0.018, 0.05, 0.016, c, x + 0.055, yy + 0.028, d));
    }
    k.fundir(g);
    k.cada(() => { g.visible = !k.ocupados.has(l); });
  });
}
