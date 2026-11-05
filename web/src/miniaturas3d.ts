// Miniaturas de la galería hechas con los personajes 3D: un renderizador fuera de pantalla dibuja cada personaje
// una vez, sentado y en 3/4, guarda la imagen y se libera al terminar. Se carga cuando se abre la galería.
import * as THREE from 'three';
import { crearPersonaje3D, fijarContorno, type Personaje3D } from './personajes3d';

/** Píxeles de la imagen: la tarjeta la muestra a 60 px CSS, así que queda nítida hasta 2x. */
const LADO = 128;
const ASIENTO = 0.45;
/** Media altura mínima del encuadre, en unidades de la sala: todos se ven del mismo tamaño salvo los que no entran. */
const MITAD = 0.6;
const AZIMUT = 0.5, ELEVACION = 0.22;

/**
 * Dibuja cada personaje y avisa con su imagen (o `null` si ese no se pudo armar), en el orden en que quedan listos.
 * Rechaza si no hay WebGL: quien llama decide qué mostrar.
 */
export async function miniaturas3D(ids: string[], lista: (id: string, url: string | null) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(LADO, LADO, false);
  renderer.setClearColor(0x000000, 0);
  const escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight('#fff4e0', '#4a3a50', 1.4));
  const sol = new THREE.DirectionalLight('#fff1d6', 2.2);
  sol.position.set(3, 6, 5);
  escena.add(sol);
  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const direccion = new THREE.Vector3(Math.sin(AZIMUT) * Math.cos(ELEVACION), Math.sin(ELEVACION), Math.cos(AZIMUT) * Math.cos(ELEVACION));
  const lugar = { pos: new THREE.Vector3(0, ASIENTO, 0), mira: new THREE.Vector2(0, 1), frente: 0.32 };
  const caja = new THREE.Box3(), esquina = new THREE.Vector3(), centro = new THREE.Vector3();

  const foto = (p: Personaje3D) => {
    p.sentar(lugar);
    escena.add(p.grupo);
    fijarContorno((2 * MITAD) / LADO); // la cara se pinta al animar, con el trazo mínimo de este tamaño
    p.animar('quieto', 0, 0, false, false, null);
    p.grupo.updateMatrixWorld(true);
    caja.setFromObject(p.grupo, true);
    // Encuadre en el espacio de la cámara: centrado en el personaje, con margen.
    caja.getCenter(centro);
    camara.position.copy(centro).addScaledVector(direccion, 10);
    camara.lookAt(centro);
    camara.updateMatrixWorld();
    let mitad = MITAD;
    for (let i = 0; i < 8; i++) {
      esquina.set(i & 1 ? caja.max.x : caja.min.x, i & 2 ? caja.max.y : caja.min.y, i & 4 ? caja.max.z : caja.min.z).applyMatrix4(camara.matrixWorldInverse);
      mitad = Math.max(mitad, Math.abs(esquina.x) * 1.06, Math.abs(esquina.y) * 1.06);
    }
    Object.assign(camara, { left: -mitad, right: mitad, top: mitad, bottom: -mitad }).updateProjectionMatrix();
    fijarContorno((2 * mitad) / LADO);
    renderer.render(escena, camara);
    escena.remove(p.grupo);
    return renderer.domElement.toDataURL('image/png');
  };

  try {
    await Promise.all(ids.map(async id => {
      let p: Personaje3D | null = null;
      try {
        p = await crearPersonaje3D(id, 7);
        lista(id, foto(p));
      } catch (e) {
        console.error(`Could not draw the 3D thumbnail for ${id}`, e);
        lista(id, null);
      } finally { p?.liberar(); }
    }));
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
