// Piezas que comparten varias salas: marcos de pared, letreros de neón, pantallas y piezas orgánicas.
import * as THREE from 'three';
import { fino, type Kit } from './comun';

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
