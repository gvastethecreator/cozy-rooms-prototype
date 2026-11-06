// Gallery thumbnails made from the 3D characters: an offscreen renderer draws each character
// once, seated and in 3/4 view, keeps the image and is released at the end. Loaded when the gallery opens.
import * as THREE from 'three';
import { createCharacter3D, pinOutline, type Character3D } from './characters3d';

/** Image pixels: the card shows it at 60 CSS px, so it stays sharp up to 2x. */
const SIDE = 128;
const SEAT = 0.45;
/** Minimum half-height of the framing, in room units: everyone looks the same size except those that do not fit. */
const HALF = 0.6;
const AZIMUTH = 0.5, ELEVATION = 0.22;

/**
 * Draws each character and reports its image (or `null` if it could not be built), in the order they finish.
 * Rejects when there is no WebGL: the caller decides what to show.
 */
export async function thumbnails3D(ids: string[], list: (id: string, url: string | null) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIDE, SIDE, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff4e0', '#4a3a50', 1.4));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
  sun.position.set(3, 6, 5);
  scene.add(sun);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const direction = new THREE.Vector3(Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION));
  const place = { pos: new THREE.Vector3(0, SEAT, 0), look: new THREE.Vector2(0, 1), front: 0.32 };
  const box = new THREE.Box3(), corner = new THREE.Vector3(), center = new THREE.Vector3();

  const photo = (p: Character3D) => {
    p.sit(place);
    scene.add(p.group);
    pinOutline((2 * HALF) / SIDE); // the face is painted while animating, with the minimum stroke for this size
    p.animate('idle', 0, 0, false, false, null);
    p.group.updateMatrixWorld(true);
    box.setFromObject(p.group, true);
    // Framing in camera space: centered on the character, with a margin.
    box.getCenter(center);
    camera.position.copy(center).addScaledVector(direction, 10);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    let half = HALF;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
      half = Math.max(half, Math.abs(corner.x) * 1.06, Math.abs(corner.y) * 1.06);
    }
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half }).updateProjectionMatrix();
    pinOutline((2 * half) / SIDE);
    renderer.render(scene, camera);
    scene.remove(p.group);
    return renderer.domElement.toDataURL('image/png');
  };

  try {
    await Promise.all(ids.map(async id => {
      let p: Character3D | null = null;
      try {
        p = await createCharacter3D(id, 7);
        list(id, photo(p));
      } catch (e) {
        console.error(`Could not draw the 3D thumbnail for ${id}`, e);
        list(id, null);
      } finally { p?.release(); }
    }));
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
