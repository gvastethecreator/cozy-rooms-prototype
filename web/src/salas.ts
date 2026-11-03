// Rooms built from simple geometry. World coordinates: floor at y = 0,
// habitación de 10 × 10 centrada en el origen. Cada pared es un grupo que baja cuando queda del lado de la cámara.
import * as THREE from 'three';
import type { Escena } from './datos';

export type Lugar = { pos: THREE.Vector3; mira: THREE.Vector2; frente: number };
export type Pared = { grupo: THREE.Group; normal: THREE.Vector3; baja: number };
export type Sala = {
  escena: Escena;
  grupo: THREE.Group;
  fondo: string;
  asientos: Lugar[];
  paredes: Pared[];
  animar(t: number, movimiento: boolean): void;
  finalizar(si: boolean): void;
};

const S = 5, ALTO = 3, GROSOR = 0.22;

class Kit {
  readonly grupo = new THREE.Group();
  private mats = new Map<string, THREE.Material>();
  readonly paredes: Pared[] = [];

  mat(color: string, emisivo = 0): THREE.MeshLambertMaterial {
    const k = `${color}|${emisivo}`;
    let m = this.mats.get(k) as THREE.MeshLambertMaterial | undefined;
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, emissive: emisivo ? color : '#000000', emissiveIntensity: emisivo });
      this.mats.set(k, m);
    }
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
  piso(textura: THREE.Texture, borde: string) {
    const losa = this.caja(this.grupo, S * 2 + GROSOR * 2, 0.5, S * 2 + GROSOR * 2, borde, 0, -0.5, 0);
    losa.castShadow = false;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), new THREE.MeshLambertMaterial({ map: textura }));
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
}

function texturaPiso(w: number, h: number, pintar: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  pintar(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  return t;
}

const mirarAlCentro = (x: number, z: number, cx = 0, cz = 0) => new THREE.Vector2(cx - x, cz - z).normalize();
const lugar = (x: number, y: number, z: number, mira = mirarAlCentro(x, z), frente = 0.32): Lugar => ({ pos: new THREE.Vector3(x, y, z), mira, frente });


type Luz = { luz: THREE.Light; base: number };

function iluminar(k: Kit, cielo: string, suelo: string, hemi: number, sol: { color: string; i: number; dir: [number, number, number] }) {
  const luces: Luz[] = [];
  const h = new THREE.HemisphereLight(cielo, suelo, hemi);
  k.grupo.add(h); luces.push({ luz: h, base: hemi });
  const d = new THREE.DirectionalLight(sol.color, sol.i);
  d.position.set(...sol.dir); d.castShadow = true;
  d.shadow.mapSize.set(1024, 1024);
  Object.assign(d.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
  d.shadow.bias = -0.0015; d.shadow.normalBias = 0.02;
  k.grupo.add(d); luces.push({ luz: d, base: sol.i });
  return luces;
}

function puntual(k: Kit, luces: Luz[], color: string, i: number, x: number, y: number, z: number, alcance = 7) {
  const p = new THREE.PointLight(color, i, alcance, 1.2);
  p.position.set(x, y, z);
  k.grupo.add(p); luces.push({ luz: p, base: i });
  return p;
}

const atenuar = (luces: Luz[], f: number) => luces.forEach(l => { l.luz.intensity = l.base * f; });
const fino = (m: THREE.Mesh) => { m.castShadow = false; return m; };

/** Vapor: cubitos que suben y se reinician. */
function vapor(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, color: string) {
  const cubos = [0, 1, 2].map(() => k.caja(padre, 0.07, 0.07, 0.07, k.mat(color, 0.3), x, y, z));
  cubos.forEach(c => { c.castShadow = false; });
  return (t: number, mov: boolean) => cubos.forEach((c, i) => {
    const f = mov ? (t * 0.5 + i / 3) % 1 : 0.2 + i * 0.25;
    c.position.set(x + Math.sin((f + i) * 6) * 0.05, y + f * 0.6, z);
    c.visible = mov ? f < 0.85 : i < 2;
  });
}

// ---------------------------------------------------------------- sala de estar

function salaDeEstar(): Sala {
  const k = new Kit();
  const madera = '#8e5a3a', maderaOsc = '#6b3f2c', pared = '#a8826a', crema = '#f0d9b5';
  k.piso(texturaPiso(40, 40, g => {
    for (let i = 0; i < 10; i++) {
      g.fillStyle = ['#8e5a3a', '#7e4f33', '#9a6440'][i % 3]; g.fillRect(0, i * 4, 40, 4);
      g.fillStyle = '#6b3f2c'; g.fillRect(0, i * 4 + 3, 40, 1); g.fillRect((i * 13) % 40, i * 4, 1, 3);
    }
  }), '#4a2c23');
  const m = k.muros(pared, maderaOsc);

  // alfombra
  k.caja(k.grupo, 7.0, 0.03, 6.6, '#8f3340', 0, 0, 0.1).castShadow = false;
  k.caja(k.grupo, 6.4, 0.035, 6.0, '#c4584f', 0, 0, 0.1).castShadow = false;
  k.caja(k.grupo, 5.8, 0.04, 5.4, '#8f3340', 0, 0, 0.1).castShadow = false;
  // mesa ratona
  k.caja(k.grupo, 2.1, 0.12, 1.1, madera, 0, 0.36, 0);
  for (const [x, z] of [[-0.9, -0.42], [0.9, -0.42], [-0.9, 0.42], [0.9, 0.42]]) k.caja(k.grupo, 0.12, 0.36, 0.12, maderaOsc, x, 0, z);
  k.cil(k.grupo, 0.09, 0.08, 0.16, crema, -0.45, 0.48, 0.1);
  k.cil(k.grupo, 0.09, 0.08, 0.16, '#3f6b55', 0.55, 0.48, -0.15);
  k.caja(k.grupo, 0.5, 0.06, 0.36, '#46608a', 0.15, 0.48, 0.2, 0.3);
  k.caja(k.grupo, 0.44, 0.06, 0.32, '#c9932f', 0.15, 0.54, 0.2, 0.1);
  const humo1 = vapor(k, k.grupo, -0.45, 0.66, 0.1, '#fff3d6');
  const hojas: { m: THREE.Mesh; ry: number }[] = [];
  // té, galletas y marca en la mesa baja
  fino(k.cil(k.grupo, 0.13, 0.13, 0.02, '#fff3d6', -0.45, 0.48, 0.1, 8));
  fino(k.cil(k.grupo, 0.13, 0.13, 0.02, '#fff3d6', 0.55, 0.48, -0.15, 8));
  fino(k.caja(k.grupo, 0.012, 0.08, 0.012, '#fff3d6', -0.36, 0.54, 0.16));
  fino(k.caja(k.grupo, 0.042, 0.032, 0.012, '#c9932f', -0.36, 0.5, 0.2));
  fino(k.caja(k.grupo, 0.05, 0.02, 0.09, '#c4584f', 0.12, 0.6, 0.38, 0.15));
  fino(k.cil(k.grupo, 0.17, 0.17, 0.025, '#f0d9b5', -0.7, 0.48, -0.18, 10));
  for (const [x, z] of [[-0.78, -0.2], [-0.63, -0.12], [-0.7, -0.26]] as const) {
    fino(k.cil(k.grupo, 0.05, 0.05, 0.028, '#c9932f', x, 0.505, z, 8));
    fino(k.caja(k.grupo, 0.022, 0.012, 0.022, '#6b3f2c', x + 0.012, 0.532, z + 0.008));
  }
  fino(k.caja(k.grupo, 0.11, 0.015, 0.03, '#9fb7d8', -0.48, 0.48, -0.38, 0.4));
  fino(k.cil(k.grupo, 0.1, 0.11, 0.12, '#f0d9b5', 0.78, 0.48, 0.26, 8));
  fino(k.cil(k.grupo, 0.065, 0.072, 0.028, '#fff3d6', 0.78, 0.6, 0.26, 8));
  fino(k.cil(k.grupo, 0.018, 0.018, 0.028, '#c9932f', 0.78, 0.628, 0.26, 6));
  const pico = fino(k.caja(k.grupo, 0.11, 0.035, 0.04, '#f0d9b5', 0.9, 0.54, 0.26));
  pico.rotation.z = -0.55; pico.position.set(0.9, 0.56, 0.26);
  fino(k.caja(k.grupo, 0.035, 0.09, 0.04, '#d6b48e', 0.66, 0.5, 0.26));

  // sofá al norte (3 asientos)
  const tela = '#3f6b55', telaOsc = '#2f4a3f', telaClara = '#6c9a72';
  k.caja(k.grupo, 6.8, 0.4, 1.1, telaOsc, 0, 0.06, -3.33);
  k.caja(k.grupo, 6.8, 0.75, 0.32, tela, 0, 0.3, -3.78);
  k.caja(k.grupo, 0.32, 0.72, 1.1, tela, -3.56, 0.06, -3.33);
  k.caja(k.grupo, 0.32, 0.72, 1.1, tela, 3.56, 0.06, -3.33);
  for (const x of [-2.3, 0, 2.3]) k.caja(k.grupo, 2.2, 0.14, 0.86, telaClara, x, 0.46, -3.2);
  // sillones al este y al oeste
  for (const lado of [-1, 1]) {
    const x = lado * 3.2;
    k.caja(k.grupo, 1.05, 0.42, 1.05, '#8f3340', x, 0.06, 0);
    k.caja(k.grupo, 0.2, 0.78, 1.05, '#5c1f2b', x + lado * 0.45, 0.3, 0);
    k.caja(k.grupo, 1.05, 0.62, 0.22, '#5c1f2b', x, 0.06, -0.55);
    k.caja(k.grupo, 1.05, 0.62, 0.22, '#5c1f2b', x, 0.06, 0.55);
    k.caja(k.grupo, 0.8, 0.12, 0.86, '#c4584f', x, 0.48, 0);
  }
  for (const lado of [-1, 1] as const) {
    fino(k.caja(k.grupo, 0.28, 0.1, 0.36, '#f0d9b5', lado * 3.56, 0.78, -3.2, lado * 0.15));
    fino(k.caja(k.grupo, 0.2, 0.08, 0.2, '#c4584f', lado * 3.5, 0.86, -3.45, -lado * 0.2));
  }
  // pufs al sur
  for (const x of [-2.3, 0, 2.3]) { k.cil(k.grupo, 0.42, 0.44, 0.44, '#c9932f', x, 0, 3.2, 12); k.cil(k.grupo, 0.36, 0.42, 0.04, '#ffd36b', x, 0.44, 3.2, 12); }

  // oeste: chimenea
  const o = m.o;
  k.caja(o, 0.7, ALTO, 1.5, '#7d5444', -4.55, 0, 0);
  k.caja(o, 0.9, 1.5, 2.3, '#b07a4c', -4.5, 0, 0);
  k.caja(o, 1.05, 0.14, 2.5, '#6b3f2c', -4.45, 1.5, 0);
  k.caja(o, 0.5, 0.95, 1.3, '#170f17', -4.25, 0.12, 0);
  k.caja(o, 1.2, 0.12, 2.5, '#6b3f2c', -4.4, 0, 0);
  const llamas = ['#e0522c', '#ff9a3c', '#ffd36b', '#ff9a3c', '#e0522c'].map((c, i) =>
    k.caja(o, 0.16, 0.5, 0.16, k.mat(c, 1.4), -4.12, 0.14, -0.4 + i * 0.2));
  llamas.forEach(l => { l.castShadow = false; });
  const troncoA = fino(k.cil(o, 0.07, 0.07, 0.55, '#4a2c23', -3.98, 0.2, -0.08, 6));
  troncoA.rotation.x = Math.PI / 2; troncoA.position.set(-3.98, 0.2, -0.08);
  const troncoB = fino(k.cil(o, 0.055, 0.06, 0.42, '#6b3f2c', -4.02, 0.28, 0.12, 6));
  troncoB.rotation.x = Math.PI / 2; troncoB.rotation.z = 0.35; troncoB.position.set(-4.02, 0.27, 0.14);
  fino(k.caja(o, 0.04, 0.14, 0.04, '#2a1c26', -4.0, 0.12, -0.3));
  fino(k.caja(o, 0.04, 0.14, 0.04, '#2a1c26', -4.0, 0.12, 0.26));
  fino(k.caja(o, 0.04, 0.04, 0.62, '#2a1c26', -4.0, 0.14, -0.02));
  for (const [z, x] of [[-0.16, 0], [0.06, 0.03], [0.2, -0.02]] as const) fino(k.caja(o, 0.07, 0.035, 0.055, '#2a1c26', -3.98 + x, 0.12, z));
  const brasaA = k.mat('#ff9a3c', 1.65), brasaB = k.mat('#e0522c', 1.5);
  for (const [z, x, caliente] of [[-0.22, 0.02, true], [0.02, -0.04, false], [0.18, 0.05, true], [-0.06, 0.08, false], [0.1, -0.1, true]] as const)
    fino(k.caja(o, 0.06, 0.045, 0.06, caliente ? brasaA : brasaB, -3.96 + x, 0.13, z));
  const chispaMat = k.mat('#ffd36b', 1.85);
  const chispas = [0, 1, 2, 3].map(i => {
    const c = fino(k.caja(o, 0.04, 0.04, 0.04, chispaMat, -3.98, 0.45, 0));
    const u = 0.2 + i * 0.18;
    c.position.set(-3.98 + Math.sin(i * 2.2) * 0.08, 0.38 + u * 0.55, Math.cos(i * 1.5) * 0.14);
    return c;
  });
  const llamaVela = k.mat('#ff9a3c', 1.7);
  const velasChimenea = [-1.05, 1.02].map(z => {
    fino(k.cil(o, 0.055, 0.065, 0.035, '#6b3f2c', -4.42, 1.64, z, 8));
    fino(k.cil(o, 0.02, 0.02, 0.09, '#d6b48e', -4.42, 1.675, z, 6));
    fino(k.cil(o, 0.032, 0.032, 0.07, '#fff3d6', -4.42, 1.765, z, 6));
    return fino(k.caja(o, 0.035, 0.06, 0.035, llamaVela, -4.42, 1.835, z));
  });
  const atizador = fino(k.caja(o, 0.035, 0.7, 0.035, '#2a1c26', -4.15, 0.12, 1.02));
  atizador.rotation.z = 0.22; atizador.position.set(-4.15, 0.48, 0.78);
  fino(k.cil(o, 0.18, 0.16, 0.24, '#6b3f2c', -4.58, 0, -2.4, 8));
  for (const [dx, ry] of [[-0.05, 0.5], [0.04, -0.35], [0.0, 0.15]] as const) {
    const leño = fino(k.cil(o, 0.04, 0.04, 0.26, '#4a2c23', -4.58, 0.22, -2.4, 5));
    leño.rotation.z = ry; leño.position.set(-4.58 + dx, 0.32, -2.4 + dx);
  }
  k.caja(o, 0.1, 0.5, 0.36, '#c9932f', -4.45, 1.64, -0.6);
  k.caja(o, 0.24, 0.3, 0.24, '#46608a', -4.45, 1.64, 0.55);
  k.caja(o, 0.06, 0.8, 0.9, '#273457', -4.86, 1.95, 0); k.caja(o, 0.07, 0.7, 0.8, '#c9932f', -4.86, 2.0, 0);
  // norte: ventana nocturna y biblioteca
  const n = m.n;
  k.caja(n, 2.0, 1.6, 0.08, '#6b3f2c', -2.6, 1.0, -4.86);
  k.caja(n, 1.8, 1.4, 0.09, k.mat('#46608a', 0.5), -2.6, 1.1, -4.86);
  k.caja(n, 0.08, 1.4, 0.1, '#6b3f2c', -2.6, 1.1, -4.85); k.caja(n, 1.8, 0.08, 0.1, '#6b3f2c', -2.6, 1.76, -4.85);
  k.caja(n, 0.24, 0.24, 0.1, k.mat('#fff3d6', 1.2), -3.1, 2.1, -4.82);
  k.caja(n, 0.5, 2.1, 0.2, '#8f3340', -3.75, 0.7, -4.75); k.caja(n, 0.5, 2.1, 0.2, '#8f3340', -1.45, 0.7, -4.75);
  k.caja(n, 1.8, 2.4, 0.5, maderaOsc, 2.8, 0, -4.62);
  for (let f = 0; f < 4; f++) {
    k.caja(n, 1.7, 0.06, 0.45, madera, 2.8, 0.25 + f * 0.55, -4.6);
    let x = 2.05;
    for (let i = 0; i < 9 && x < 3.5; i++) {
      const w = 0.1 + ((i * 7 + f * 3) % 4) * 0.03;
      k.caja(n, w, 0.32 + ((i + f) % 3) * 0.06, 0.32, ['#c4584f', '#46608a', '#c9932f', '#6c9a72', '#f0d9b5'][(i + f) % 5], x, 0.31 + f * 0.55, -4.58);
      x += w + 0.03;
    }
  }
  fino(k.cil(n, 0.1, 0.12, 0.09, '#8f3340', 3.32, 2.4, -4.5, 8));
  for (const [dx, dz, h, ry] of [[0, 0, 0.2, 0.25], [0.07, 0.03, 0.15, -0.45], [-0.06, 0.03, 0.16, 0.85]] as const)
    hojas.push({ m: fino(k.caja(n, 0.11, h, 0.07, '#6c9a72', 3.32 + dx, 2.49, -4.5 + dz, ry)), ry });
  fino(k.caja(n, 0.16, 0.12, 0.02, '#6b3f2c', 2.18, 2.4, -4.48, 0.3));
  fino(k.caja(n, 0.11, 0.08, 0.025, '#46608a', 2.18, 2.43, -4.47, 0.3));
  // lámpara de pie (esquina noreste, en la pared norte)
  k.cil(n, 0.2, 0.25, 0.06, '#2a1c26', 4.3, 0, -4.2); k.cil(n, 0.03, 0.03, 1.8, '#2a1c26', 4.3, 0.06, -4.2);
  const pantalla = k.cil(n, 0.22, 0.34, 0.36, k.mat('#ffd36b', 0.9), 4.3, 1.8, -4.2);
  pantalla.castShadow = false;
  // este: cuadros y planta
  const e = m.e;
  k.caja(e, 0.08, 0.9, 1.2, '#6b3f2c', 4.86, 1.4, -1.2); k.caja(e, 0.09, 0.74, 1.04, '#6c9a72', 4.86, 1.48, -1.2);
  k.caja(e, 0.09, 0.3, 0.5, '#ffd36b', 4.85, 1.6, -1.1);
  k.caja(e, 0.08, 0.6, 0.6, '#6b3f2c', 4.86, 1.6, 1.0); k.caja(e, 0.09, 0.46, 0.46, '#c4584f', 4.86, 1.67, 1.0);
  k.caja(e, 0.6, 0.8, 1.8, madera, 4.55, 0, 2.6); k.caja(e, 0.4, 0.2, 0.4, '#2a1c26', 4.5, 0.8, 2.2);
  k.cil(e, 0.18, 0.18, 0.02, '#170f17', 4.5, 1.0, 2.2);
  for (const [dx, dz, h, ry] of [[0, 0, 0.26, 0.2], [0.09, 0.05, 0.18, -0.4], [-0.08, 0.04, 0.2, 0.7], [0.02, -0.07, 0.14, -0.15]] as const)
    hojas.push({ m: fino(k.caja(e, 0.14, h, 0.08, '#3f6b55', 4.5 + dx, 1.02, 2.2 + dz, ry)), ry });
  fino(k.caja(e, 0.05, 0.05, 0.05, '#c4584f', 4.46, 1.26, 2.16));
  // sur: planta y estante bajo
  const s = m.s;
  k.cil(s, 0.3, 0.24, 0.5, '#b07a4c', -4.2, 0, 4.2);
  for (const [dx, dz, h] of [[0, 0, 1.1], [0.15, 0.1, 0.8], [-0.12, 0.08, 0.9]] as const)
    hojas.push({ m: k.caja(s, 0.34, h, 0.34, '#3f6b55', -4.2 + dx, 0.5, 4.2 + dz, dx * 3), ry: dx * 3 });
  fino(k.caja(s, 0.07, 0.07, 0.07, '#c4584f', -4.02, 1.52, 4.16));
  fino(k.caja(s, 0.05, 0.05, 0.05, '#ffd36b', -4.05, 1.22, 4.32));
  k.caja(s, 2.2, 0.7, 0.5, maderaOsc, 1.5, 0, 4.6); k.cil(s, 0.12, 0.1, 0.3, '#46608a', 1.0, 0.7, 4.6); k.caja(s, 0.6, 0.4, 0.06, '#c9932f', 1.9, 0.7, 4.66);
  fino(k.caja(s, 0.22, 0.05, 0.16, '#8f3340', 2.38, 0.7, 4.58));
  fino(k.cil(s, 0.07, 0.08, 0.09, '#b07a4c', 0.62, 0.7, 4.58, 6));

  const luces = iluminar(k, '#ffe2c4', '#3a2030', 1.1, { color: '#9fb7d8', i: 0.9, dir: [-4, 9, -6] });
  const fuego = puntual(k, luces, '#ff9a3c', 9, -3.6, 0.9, 0, 9);
  puntual(k, luces, '#ffd36b', 5, 4.1, 1.9, -3.9, 7);
  let fin = false;

  return {
    escena: 'sala-de-estar', grupo: k.grupo, fondo: '#170f17', paredes: k.paredes,
    asientos: [
      lugar(-2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(0, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43),
      lugar(-3.2, 0.6, 0, new THREE.Vector2(1, 0), 0.4), lugar(3.2, 0.6, 0, new THREE.Vector2(-1, 0), 0.4),
      lugar(-2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(0, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36),
    ],
    animar(t, mov) {
      const vivo = mov && !fin;
      const f = vivo ? 0.75 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08 : 0.8;
      fuego.intensity = 9 * f * (fin ? 0.35 : 1);
      llamas.forEach((l, i) => { l.scale.y = fin ? 0.3 : mov ? 0.7 + Math.abs(Math.sin(t * 7 + i * 1.7)) * 0.6 : 0.9; l.position.y = 0.14 + l.scale.y * 0.25; });
      humo1(t, vivo);
      const brillo = fin ? 0.2 : vivo ? 0.8 + Math.sin(t * 4.2) * 0.25 : 1;
      brasaA.emissiveIntensity = 1.65 * brillo;
      brasaB.emissiveIntensity = 1.5 * brillo;
      chispaMat.emissiveIntensity = fin ? 0.2 : 1.85;
      chispas.forEach((c, i) => {
        const u = vivo ? (t * 0.26 + i * 0.23) % 1 : 0.2 + i * 0.18;
        c.position.set(-3.98 + Math.sin(i * 2.2) * 0.08, 0.38 + u * 0.55, Math.cos(i * 1.5) * 0.14);
        c.scale.setScalar(fin ? 0.35 : 1 - u * 0.4);
      });
      llamaVela.emissiveIntensity = fin ? 0.15 : 1.7;
      velasChimenea.forEach((v, i) => {
        v.scale.y = fin ? 0.3 : vivo ? 0.75 + Math.abs(Math.sin(t * 5.5 + i * 2)) * 0.4 : 0.9;
        v.position.y = 1.835 + v.scale.y * 0.03;
      });
      hojas.forEach((h, i) => { h.m.rotation.y = h.ry; h.m.rotation.z = vivo ? Math.sin(t * 0.7 + i * 0.8) * 0.1 : 0; });
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.55 : 1); },
  };
}

// ---------------------------------------------------------------- bar

function bar(): Sala {
  const k = new Kit();
  k.piso(texturaPiso(10, 10, g => {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) { g.fillStyle = (x + y) % 2 ? '#2e2640' : '#6e6788'; g.fillRect(x, y, 1, 1); }
  }), '#1d1729');
  const m = k.muros('#5a1e2a', '#3b2420');
  const madera = '#80492f', maderaOsc = '#5a3426';

  // Mesa de bordes redondos: tres banquetas por lado y una por cabecera.
  const tablero = (x: number, z: number, radio: number, h: number, y: number, color: string) => {
    const borde = new THREE.Shape();
    borde.moveTo(-x + radio, -z);
    borde.lineTo(x - radio, -z); borde.quadraticCurveTo(x, -z, x, -z + radio);
    borde.lineTo(x, z - radio); borde.quadraticCurveTo(x, z, x - radio, z);
    borde.lineTo(-x + radio, z); borde.quadraticCurveTo(-x, z, -x, z - radio);
    borde.lineTo(-x, -z + radio); borde.quadraticCurveTo(-x, -z, -x + radio, -z);
    const mesa = new THREE.Mesh(new THREE.ExtrudeGeometry(borde, { depth: h, bevelEnabled: false, curveSegments: 3 }), k.mat(color));
    mesa.rotation.x = -Math.PI / 2; mesa.position.y = y;
    mesa.castShadow = mesa.receiveShadow = true;
    k.grupo.add(mesa);
  };
  tablero(2.85, 2.4, 0.6, 0.1, 0.78, madera);
  tablero(2.75, 2.3, 0.5, 0.04, 0.88, '#a8683f');
  k.cil(k.grupo, 0.12, 0.12, 0.78, '#2e2640', 0, 0, 0);
  k.cil(k.grupo, 0.6, 0.6, 0.06, '#2e2640', 0, 0, 0, 12);
  const banquetas: Lugar[] = [];
  for (const [x, z] of [[-2.3, 3.2], [0, 3.2], [2.3, 3.2], [3.2, 0], [2.3, -3.2], [0, -3.2], [-2.3, -3.2], [-3.2, 0]]) {
    k.cil(k.grupo, 0.32, 0.3, 0.1, '#8a2c3a', x, 0.5, z, 10);
    k.cil(k.grupo, 0.05, 0.05, 0.5, '#46405c', x, 0, z, 6);
    k.cil(k.grupo, 0.24, 0.24, 0.04, '#46405c', x, 0, z, 8);
    banquetas.push(lugar(x, 0.6, z, new THREE.Vector2(z === 0 ? -Math.sign(x) : 0, z === 0 ? 0 : -Math.sign(z))));
  }
  k.cil(k.grupo, 0.07, 0.06, 0.2, k.mat('#e0a040', 0.3), 0.4, 0.92, 0.3, 8);
  k.cil(k.grupo, 0.07, 0.06, 0.2, k.mat('#58a86a', 0.3), -0.5, 0.92, -0.2, 8);
  k.cil(k.grupo, 0.07, 0.06, 0.16, '#fff3cf', 0.1, 0.92, -0.55, 8);
  k.caja(k.grupo, 0.5, 0.04, 0.5, '#2f6b4a', -0.2, 0.92, 0.45, 0.4);
  const vela = k.caja(k.grupo, 0.06, 0.12, 0.06, k.mat('#ffd27a', 1.5), 0.0, 0.96, 0.0);
  for (const [x, z, col] of [[0.4, 0.3, '#c2453f'], [-0.5, -0.2, '#e0a040'], [0.1, -0.55, '#2f6b4a']] as const)
    fino(k.cil(k.grupo, 0.11, 0.11, 0.02, col, x, 0.925, z, 10));
  fino(k.cil(k.grupo, 0.12, 0.12, 0.02, '#5a1e2a', 1.2, 0.925, -0.9, 8));
  fino(k.cil(k.grupo, 0.075, 0.085, 0.2, '#8a2c3a', 1.2, 0.945, -0.9, 8));
  fino(k.cil(k.grupo, 0.028, 0.04, 0.07, '#8a2c3a', 1.2, 1.145, -0.9, 6));
  fino(k.cil(k.grupo, 0.032, 0.032, 0.04, '#ffd27a', 1.2, 1.215, -0.9, 6));
  fino(k.caja(k.grupo, 0.09, 0.08, 0.015, '#fff3cf', 1.2, 1.0, -0.81));

  // lámparas colgantes que se mecen
  const lamparas = [-1, 1].map(lx => {
    const g = new THREE.Group(); g.position.set(lx * 0.8, ALTO + 0.3, 0);
    k.caja(g, 0.03, 0.9, 0.03, '#0f0b16', 0, -0.9, 0);
    k.cil(g, 0.1, 0.36, 0.3, '#2e2640', 0, -1.2, 0, 10);
    k.caja(g, 0.16, 0.08, 0.16, k.mat('#fff3cf', 2), 0, -1.26, 0).castShadow = false;
    k.grupo.add(g);
    return g;
  });

  // norte: barra con estantes, botellas y el neón
  const n = m.n;
  k.caja(n, 6.2, 1.05, 0.8, maderaOsc, 0.4, 0, -4.15);
  k.caja(n, 6.4, 0.1, 0.95, '#a8683f', 0.4, 1.05, -4.15);
  k.caja(n, 6.2, 0.12, 0.05, '#d9a066', 0.4, 0.2, -3.73);
  for (let f = 0; f < 2; f++) {
    k.caja(n, 5.4, 0.06, 0.35, madera, 0.4, 1.5 + f * 0.55, -4.72);
    for (let i = 0; i < 16; i++) {
      const c = ['#2f6b4a', '#e0a040', '#8a2c3a', '#b5fff8', '#58a86a', '#d9a066'][(i * 5 + f) % 6];
      const alto = 0.3 + ((i + f) % 3) * 0.06;
      const x = -2.2 + i * 0.34, y = 1.56 + f * 0.55;
      k.cil(n, 0.06, 0.07, alto, k.mat(c, 0.25), x, y, -4.7, 6);
      if (f === 0) {
        fino(k.cil(n, 0.036, 0.032, 0.04, '#ffd27a', x, y + alto, -4.7, 6));
        const clara = c === '#b5fff8' || c === '#d9a066' || c === '#e0a040';
        fino(k.caja(n, 0.065, 0.09, 0.018, clara ? '#5a1e2a' : '#fff3cf', x, y + alto * 0.32, -4.62));
      }
    }
  }
  const licores = ['#ff4f9a', '#e0a040', '#3ee6e0'];
  [1.55, 2.15, 2.75].forEach((x, i) => {
    const z = -3.98, y = 1.16;
    fino(k.cil(n, 0.075, 0.075, 0.015, ['#c2453f', '#2f6b4a', '#e0a040'][i], x, 1.15, z, 8));
    fino(k.cil(n, 0.055, 0.05, 0.018, k.mat('#e9e4f5', 0.2), x, y, z, 8));
    fino(k.cil(n, 0.012, 0.012, 0.08, k.mat('#e9e4f5', 0.2), x, y + 0.018, z, 5));
    fino(k.cil(n, 0.048, 0.03, 0.085, k.mat('#e9e4f5', 0.25), x, y + 0.098, z, 8));
    fino(k.cil(n, 0.042, 0.042, 0.002, k.mat(licores[i], 0.45), x, y + 0.184, z, 8));
  });
  fino(k.caja(n, 0.012, 0.07, 0.012, '#d9a066', 1.55, 1.28, -3.98));
  fino(k.caja(n, 0.028, 0.028, 0.028, '#2f6b4a', 1.55, 1.35, -3.98));
  const burbujas = [0, 1, 2].map(i => {
    const b = fino(k.caja(n, 0.022, 0.022, 0.022, k.mat('#fff3cf', 0.85), 2.15, 1.28, -3.98));
    b.position.set(2.15 + (i - 1) * 0.012, 1.27 + (0.25 + i * 0.22) * 0.08, -3.98);
    return b;
  });
  const brilloCopa = fino(k.caja(n, 0.012, 0.05, 0.012, k.mat('#fff3cf', 1.6), 2.18, 1.22, -3.94));
  const LETRAS: Record<string, string[]> = { B: ['110', '101', '110', '101', '110'], A: ['010', '101', '111', '101', '101'], R: ['110', '101', '110', '101', '101'] };
  const neon = k.mat('#ff4f9a', 1.6), neonCian = k.mat('#3ee6e0', 1.4);
  [...'BAR'].forEach((l, li) => LETRAS[l].forEach((fila, y) => [...fila].forEach((c, x) => {
    if (c === '1') k.caja(n, 0.16, 0.16, 0.06, neon, -0.65 + li * 0.62 + x * 0.17, 2.85 - y * 0.17, -4.84).castShadow = false;
  })));
  k.caja(n, 2.2, 0.05, 0.05, neonCian, 0.2, 1.95, -4.84).castShadow = false;
  k.caja(n, 2.2, 0.05, 0.05, neonCian, 0.2, 2.98, -4.84).castShadow = false;

  // este: rocola
  const e = m.e;
  k.caja(e, 0.8, 1.7, 1.3, '#3b2420', 4.45, 0, 0.5);
  k.cil(e, 0.65, 0.65, 0.8, '#3b2420', 4.45, 1.7, 0.5, 14).rotation.z = Math.PI / 2;
  const tiras = ['#ff4f9a', '#e0a040', '#3ee6e0', '#58a86a'].map((c, i) => k.caja(e, 0.06, 0.12, 1.0, k.mat(c, 1.2), 4.04, 0.35 + i * 0.32, 0.5));
  k.caja(e, 0.06, 0.4, 0.7, k.mat('#fff3cf', 0.6), 4.04, 1.75, 0.5);
  k.caja(e, 0.06, 1.0, 0.7, '#ffd27a', 4.86, 1.4, -2.8); k.caja(e, 0.07, 0.8, 0.5, '#2e2640', 4.86, 1.5, -2.8);
  // oeste: reservado y tablero de dardos
  const o = m.o;
  k.caja(o, 1.0, 0.5, 2.6, '#8a2c3a', -4.4, 0, 3.4); k.caja(o, 0.3, 1.3, 2.6, '#5a1e2a', -4.75, 0, 3.4);
  k.caja(o, 0.9, 0.08, 1.4, madera, -3.5, 0.72, 3.4); k.cil(o, 0.06, 0.06, 0.72, '#2e2640', -3.5, 0, 3.4);
  k.cil(o, 0.4, 0.4, 0.06, '#0f0b16', -4.86, 1.7, -1.5, 16).rotation.z = Math.PI / 2;
  k.cil(o, 0.28, 0.28, 0.07, '#c2453f', -4.86, 1.7, -1.5, 16).rotation.z = Math.PI / 2;
  k.cil(o, 0.12, 0.12, 0.08, '#e9e4f5', -4.86, 1.7, -1.5, 12).rotation.z = Math.PI / 2;
  // tocadiscos en la esquina noroeste
  k.caja(o, 0.78, 0.58, 0.72, '#2e2640', -4.28, 0, -3.5);
  fino(k.caja(o, 0.7, 0.035, 0.64, '#46405c', -4.28, 0.58, -3.5));
  fino(k.cil(o, 0.28, 0.28, 0.025, '#1d1729', -4.28, 0.615, -3.5, 14));
  const disco = new THREE.Group();
  disco.position.set(-4.28, 0.65, -3.5); disco.rotation.y = 0.2;
  o.add(disco);
  const vinilo = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.012, 16), k.mat('#0f0b16'));
  vinilo.castShadow = false; disco.add(vinilo);
  const sello = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 10), k.mat('#ff4f9a', 0.35));
  sello.position.y = 0.006; sello.castShadow = false; disco.add(sello);
  fino(k.cil(o, 0.018, 0.018, 0.03, '#e9e4f5', -4.28, 0.655, -3.5, 6));
  const brazo = new THREE.Group();
  brazo.position.set(-4.02, 0.69, -3.28); brazo.rotation.y = 0.55;
  o.add(brazo);
  const ejeBrazo = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 6), k.mat('#a39cc0'));
  ejeBrazo.castShadow = false; brazo.add(ejeBrazo);
  const vara = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.28), k.mat('#e9e4f5'));
  vara.position.set(0, 0.02, -0.13); vara.castShadow = false; brazo.add(vara);
  const capsula = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.045), k.mat('#ff4f9a'));
  capsula.position.set(0, 0.012, -0.26); capsula.castShadow = false; brazo.add(capsula);
  // sur: puerta y percheros
  const s = m.s;
  k.caja(s, 1.3, 2.3, 0.08, maderaOsc, -2.5, 0, 4.86); k.caja(s, 0.1, 0.1, 0.1, '#d9a066', -2.05, 1.1, 4.8);
  k.caja(s, 0.6, 0.35, 0.08, k.mat('#58a86a', 1.2), -2.5, 2.45, 4.84).castShadow = false;
  k.cil(s, 0.36, 0.3, 0.5, '#46405c', 3.6, 0, 4.3); for (const dz of [-0.1, 0.1]) k.caja(s, 0.3, 1.0, 0.3, '#2f6b4a', 3.6 + dz, 0.5, 4.3 + dz, dz * 4);
  fino(k.caja(s, 0.7, 0.9, 0.04, '#3b2420', 1.15, 1.35, 4.86));
  fino(k.caja(s, 0.58, 0.76, 0.02, '#5a1e2a', 1.15, 1.4, 4.84));
  fino(k.caja(s, 0.18, 0.26, 0.025, '#ff4f9a', 1.0, 1.55, 4.83));
  fino(k.caja(s, 0.14, 0.18, 0.025, '#3ee6e0', 1.28, 1.42, 4.83));

  const luces = iluminar(k, '#8a74c0', '#2a1a34', 1.5, { color: '#ffd27a', i: 0.5, dir: [5, 10, 4] });
  const rosa = puntual(k, luces, '#ff4f9a', 7, 0.2, 2.4, -3.8, 8);
  puntual(k, luces, '#3ee6e0', 3, 4.0, 1.4, 0.5, 6);
  const calidas = lamparas.map(l => puntual(k, luces, '#ffd27a', 6, l.position.x, 1.9, 0, 6));
  let fin = false;

  return {
    escena: 'bar', grupo: k.grupo, fondo: '#0f0b16', paredes: k.paredes,
    asientos: banquetas,
    animar(t, mov) {
      const vivo = mov && !fin;
      neon.emissiveIntensity = fin ? 0.25 : vivo ? 1.5 + Math.sin(t * 0.8) * 0.2 : 1.5;
      neonCian.emissiveIntensity = fin ? 0.2 : vivo ? 1.4 + Math.sin(t * 0.8 + 1.1) * 0.25 : 1.4;
      rosa.intensity = (fin ? 0.25 : 1) * (vivo ? 6.5 + Math.sin(t * 0.8) * 0.5 : 7);
      tiras.forEach((tira, i) => { (tira.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? 0.45 + Math.max(0, Math.sin(t * 1.35 - i * 0.9)) * 1.15 : 1; });
      lamparas.forEach((l, i) => { l.rotation.z = vivo ? Math.sin(t * 0.9 + i) * 0.035 : 0; calidas[i].position.x = l.position.x + l.rotation.z * -1.2; });
      (vela.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.25 : 1.5;
      vela.scale.y = fin ? 0.4 : vivo ? 0.8 + Math.abs(Math.sin(t * 8)) * 0.35 : 1;
      vela.position.y = 0.96 + vela.scale.y * 0.06;
      disco.rotation.y = vivo ? (t * 0.6) % (Math.PI * 2) : 0.2;
      brazo.rotation.y = vivo ? 0.42 + Math.sin(t * 0.16) * 0.14 : 0.55;
      burbujas.forEach((b, i) => {
        const u = vivo ? (t * 0.32 + i * 0.33) % 1 : 0.25 + i * 0.22;
        b.position.set(2.15 + Math.sin(i * 2.1) * 0.012, 1.27 + u * 0.08, -3.98 + (i - 1) * 0.008);
        b.scale.setScalar(0.65 + (1 - u) * 0.45);
      });
      brilloCopa.position.y = vivo ? 1.22 + Math.sin(t * 1.2) * 0.025 : 1.22;
      (brilloCopa.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.15 : vivo ? 0.7 + Math.sin(t * 1.2) * 0.8 : 1.15;
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.5 : 1); },
  };
}

// ---------------------------------------------------------------- oficina

function oficina(): Sala {
  const k = new Kit();
  k.piso(texturaPiso(20, 20, g => {
    g.fillStyle = '#55667d'; g.fillRect(0, 0, 20, 20);
    g.fillStyle = '#4b5b71';
    for (let y = 0; y < 20; y += 4) for (let x = 0; x < 20; x += 4) if ((x + y) % 8 === 0) g.fillRect(x, y, 4, 4);
    g.fillStyle = '#3a4a5e'; for (let i = 0; i < 20; i += 4) { g.fillRect(i, 0, 1, 20); g.fillRect(0, i, 20, 1); }
  }), '#24303f');
  const m = k.muros('#cfd7df', '#7a8ba2');

  // mesa de reuniones
  k.caja(k.grupo, 5.0, 0.1, 4.8, '#a07a52', 0, 0.72, 0);
  k.caja(k.grupo, 4.9, 0.04, 4.7, '#c9a478', 0, 0.82, 0);
  for (const x of [-2.1, 2.1]) k.caja(k.grupo, 0.14, 0.72, 4.0, '#eef1f3', x, 0, 0);
  // sobre la mesa: notebooks, tazas, papeles, altavoz
  const pantallas: THREE.Mesh[] = [];
  for (const [x, z, giro] of [[-1.2, -0.45, 0], [1.2, 0.45, Math.PI], [0.1, -0.45, 0]] as const) {
    k.caja(k.grupo, 0.5, 0.03, 0.34, '#3a4a5e', x, 0.86, z, giro);
    const p = k.caja(k.grupo, 0.5, 0.32, 0.03, k.mat('#6fd0ff', 0.9), x, 0.88, z + (giro ? 0.16 : -0.16), giro);
    p.rotation.x = giro ? 0.25 : -0.25; p.castShadow = false;
    pantallas.push(p);
  }
  k.cil(k.grupo, 0.07, 0.06, 0.13, '#fbfaf5', -0.4, 0.86, 0.4, 8); k.cil(k.grupo, 0.07, 0.06, 0.13, '#d4682f', 0.7, 0.86, -0.35, 8);
  k.caja(k.grupo, 0.34, 0.02, 0.46, '#fbfaf5', -0.3, 0.86, 0.1, 0.2); k.caja(k.grupo, 0.34, 0.02, 0.46, '#eef1f3', -0.2, 0.88, 0.05, -0.15);
  k.cil(k.grupo, 0.2, 0.22, 0.06, '#24303f', 0.45, 0.86, 0.25, 12);
  const led = k.caja(k.grupo, 0.05, 0.03, 0.05, k.mat('#86c46c', 2), 0.45, 0.92, 0.25);
  const humo1 = vapor(k, k.grupo, -0.4, 1.0, 0.4, '#fbfaf5');
  const hojas: { m: THREE.Mesh; ry: number }[] = [];
  fino(k.cil(k.grupo, 0.1, 0.1, 0.016, '#fbfaf5', -0.4, 0.86, 0.4, 8));
  fino(k.cil(k.grupo, 0.1, 0.1, 0.016, '#fbfaf5', 0.7, 0.86, -0.35, 8));
  fino(k.caja(k.grupo, 0.11, 0.012, 0.02, '#141b26', 0.36, 0.925, 0.25));
  fino(k.caja(k.grupo, 0.11, 0.012, 0.02, '#141b26', 0.54, 0.925, 0.25));
  fino(k.caja(k.grupo, 0.46, 0.022, 0.16, '#24303f', -1.18, 0.89, -0.08));
  for (let row = 0; row < 3; row++) fino(k.caja(k.grupo, 0.4, 0.01, 0.026, '#cfd7df', -1.18, 0.914, -0.125 + row * 0.042));
  fino(k.caja(k.grupo, 0.18, 0.01, 0.028, '#a7b4c4', -1.18, 0.914, -0.01));
  fino(k.caja(k.grupo, 0.07, 0.028, 0.1, '#eef1f3', -0.8, 0.89, -0.02, 0.25));
  fino(k.caja(k.grupo, 0.018, 0.01, 0.028, '#55667d', -0.8, 0.918, -0.035, 0.25));
  for (const [x, z, col, ry] of [[-1.52, 0.95, '#ffd8a8', 0.12], [0.68, -1.05, '#86c46c', -0.18], [1.58, 1.15, '#6fd0ff', 0.22]] as const) {
    fino(k.caja(k.grupo, 0.16, 0.01, 0.15, col, x, 0.89, z, ry));
    fino(k.caja(k.grupo, 0.09, 0.008, 0.012, '#3a4a5e', x, 0.902, z - 0.02, ry));
  }
  fino(k.caja(k.grupo, 0.13, 0.012, 0.018, '#2f5180', -0.95, 0.9, 0.62, 0.7));
  fino(k.caja(k.grupo, 0.14, 0.028, 0.05, '#7a8ba2', 1.72, 0.89, -0.9));
  fino(k.caja(k.grupo, 0.1, 0.016, 0.038, '#24303f', 1.74, 0.918, -0.9));
  fino(k.caja(k.grupo, 0.18, 0.012, 0.16, '#141b26', -1.58, 0.89, -0.52, 0.5));
  fino(k.caja(k.grupo, 0.16, 0.012, 0.16, '#141b26', -1.74, 0.89, -0.68, -0.4));
  fino(k.caja(k.grupo, 0.14, 0.012, 0.16, '#141b26', -1.62, 0.89, -0.84, 0.9));
  fino(k.caja(k.grupo, 0.2, 0.028, 0.28, '#2f5180', -1.72, 0.89, 0.5, -0.12));
  fino(k.caja(k.grupo, 0.16, 0.01, 0.22, '#fbfaf5', -1.72, 0.918, 0.5, -0.12));
  fino(k.cil(k.grupo, 0.05, 0.055, 0.07, '#eef1f3', -1.95, 0.89, 0.12, 6));
  fino(k.caja(k.grupo, 0.014, 0.09, 0.014, '#2f5180', -1.93, 0.94, 0.12, 0.3));
  fino(k.caja(k.grupo, 0.014, 0.08, 0.014, '#d4682f', -1.98, 0.94, 0.15, -0.25));
  const ledsPantalla = [
    fino(k.caja(k.grupo, 0.032, 0.018, 0.016, k.mat('#86c46c', 1.7), -1.2, 0.9, -0.56)),
    fino(k.caja(k.grupo, 0.032, 0.018, 0.016, k.mat('#86c46c', 1.71), 0.1, 0.9, -0.56)),
    fino(k.caja(k.grupo, 0.032, 0.018, 0.016, k.mat('#86c46c', 1.72), 1.2, 0.9, 0.56)),
  ];

  // 8 sillas: 3 por lado largo y 1 en cada cabecera
  const sillas: Lugar[] = [];
  const silla = (x: number, z: number, mira: THREE.Vector2) => {
    const atras = mira.clone().multiplyScalar(-0.3);
    k.cil(k.grupo, 0.26, 0.26, 0.04, '#24303f', x, 0, z, 5);
    k.cil(k.grupo, 0.04, 0.04, 0.36, '#55667d', x, 0.04, z, 6);
    k.caja(k.grupo, 0.6, 0.1, 0.6, '#2f5180', x, 0.4, z);
    const resp = k.caja(k.grupo, 0.6, 0.4, 0.1, '#1f3550', x + atras.x, 0.5, z + atras.y);
    resp.rotation.y = Math.atan2(mira.x, mira.y);
    sillas.push(lugar(x, 0.5, z, mira, 0.3));
  };
  for (const x of [-2.3, 0, 2.3]) { silla(x, -3.2, new THREE.Vector2(0, 1)); silla(x, 3.2, new THREE.Vector2(0, -1)); }
  silla(-3.2, 0, new THREE.Vector2(1, 0)); silla(3.2, 0, new THREE.Vector2(-1, 0));
  const ordenadas = [sillas[0], sillas[2], sillas[4], sillas[6], sillas[7], sillas[1], sillas[3], sillas[5]];

  // norte: pizarra
  const n = m.n;
  k.caja(n, 3.4, 1.6, 0.08, '#a7b4c4', -0.6, 0.95, -4.86); k.caja(n, 3.2, 1.4, 0.09, '#fbfaf5', -0.6, 1.05, -4.85);
  for (const [x, y, w, c] of [[-1.7, 2.1, 0.9, '#2f5180'], [-1.8, 1.85, 0.6, '#2f5180'], [-1.6, 1.6, 1.0, '#e05a5a'], [0.2, 2.0, 0.5, '#4c8a54'], [0.4, 1.7, 0.8, '#4c8a54'], [-0.4, 1.35, 1.6, '#d4682f']] as const)
    k.caja(n, w, 0.05, 0.1, c, x, y, -4.8);
  for (const [x, c] of [[0.8, '#ffd8a8'], [1.05, '#86c46c'], [0.8, '#6fd0ff']] as const) k.caja(n, 0.2, 0.2, 0.1, c, x, 1.25 + (c === '#6fd0ff' ? 0.25 : 0), -4.8);
  k.caja(n, 3.0, 0.06, 0.18, '#7a8ba2', -0.6, 0.95, -4.75);
  k.cil(n, 0.32, 0.26, 0.55, '#eef1f3', 3.9, 0, -4.1);
  for (const d of [-0.12, 0.1, 0]) hojas.push({ m: k.caja(n, 0.3, 1.2 + d, 0.3, '#2f5e3e', 3.9 + d, 0.55, -4.1 - d, d * 5), ry: d * 5 });
  k.caja(n, 0.38, 0.76, 0.34, '#24303f', -4.22, 0, -4.7);
  for (let i = 0; i < 4; i++) fino(k.caja(n, 0.2, 0.022, 0.018, '#141b26', -4.22, 0.16 + i * 0.08, -4.51));
  fino(k.caja(n, 0.05, 0.035, 0.018, '#7a8ba2', -4.22, 0.58, -4.51));
  const ledTorre = fino(k.caja(n, 0.035, 0.035, 0.018, k.mat('#6fd0ff', 1.4), -4.32, 0.58, -4.51));
  fino(k.caja(n, 0.5, 0.26, 0.03, '#7a8ba2', -4.15, 2.42, -4.9));
  for (let i = 0; i < 3; i++) fino(k.caja(n, 0.38, 0.03, 0.018, '#24303f', -4.15, 2.35 + i * 0.07, -4.87));
  // oeste: ventanal con persianas
  const o = m.o;
  k.caja(o, 0.08, 2.0, 4.4, '#a7b4c4', -4.86, 0.6, 0);
  k.caja(o, 0.09, 1.8, 4.2, k.mat('#d4f3ff', 0.8), -4.86, 0.7, 0);
  for (let i = 0; i < 9; i++) k.caja(o, 0.12, 0.05, 4.2, '#eef1f3', -4.82, 0.75 + i * 0.2, 0);
  // este: cocina con cafetera
  const e = m.e;
  k.caja(e, 0.8, 0.95, 3.0, '#eef1f3', 4.5, 0, -1.4); k.caja(e, 0.9, 0.06, 3.1, '#3a4a5e', 4.48, 0.95, -1.4);
  k.caja(e, 0.45, 0.6, 0.4, '#24303f', 4.5, 1.01, -2.2); k.caja(e, 0.06, 0.2, 0.2, '#141b26', 4.26, 1.15, -2.2);
  const ledCafe = k.caja(e, 0.04, 0.05, 0.05, k.mat('#e05a5a', 2), 4.26, 1.45, -2.05);
  const humo2 = vapor(k, e, 4.25, 1.2, -2.2, '#fbfaf5');
  k.cil(e, 0.07, 0.06, 0.13, '#fbfaf5', 4.3, 1.01, -2.2, 8);
  fino(k.cil(e, 0.13, 0.15, 0.04, '#7a8ba2', 4.42, 1.01, -0.15, 10));
  fino(k.cil(e, 0.025, 0.025, 0.14, '#55667d', 4.42, 1.05, -0.15, 6));
  fino(k.caja(e, 0.1, 0.12, 0.05, '#55667d', 4.32, 1.16, -0.15));
  const aro = fino(k.cil(e, 0.17, 0.17, 0.045, '#a7b4c4', 4.26, 1.32, -0.15, 12));
  aro.rotation.z = Math.PI / 2; aro.position.set(4.26, 1.34, -0.15);
  const aspas = new THREE.Group();
  aspas.position.set(4.18, 1.34, -0.15); aspas.rotation.x = 0.4;
  e.add(aspas);
  const geoAspa = new THREE.BoxGeometry(0.025, 0.14, 0.04);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const aspa = new THREE.Mesh(geoAspa, k.mat('#d4f3ff'));
    aspa.castShadow = false; aspa.rotation.x = a;
    aspa.position.set(0, Math.cos(a) * 0.075, Math.sin(a) * 0.075);
    aspas.add(aspa);
  }
  const nucleo = fino(k.cil(e, 0.035, 0.035, 0.06, '#24303f', 4.14, 1.31, -0.15, 8));
  nucleo.rotation.z = Math.PI / 2; nucleo.position.set(4.14, 1.34, -0.15);
  k.caja(e, 0.4, 0.2, 0.06, '#d4682f', 4.5, 1.01, -0.8); k.caja(e, 0.06, 0.6, 0.8, '#7a8ba2', 4.86, 1.7, -1.4);
  k.cil(e, 0.25, 0.25, 1.1, '#a7b4c4', 4.4, 0, 1.4, 10); k.cil(e, 0.18, 0.2, 0.45, k.mat('#6fd0ff', 0.4), 4.4, 1.1, 1.4, 10);
  k.cil(e, 0.3, 0.3, 0.06, '#fbfaf5', 4.86, 2.2, 3.0, 16).rotation.z = Math.PI / 2;
  const MINUTO_QUIETO = -0.95, HORA_QUIETA = -2.05;
  const ponerAguja = (m: THREE.Mesh, ang: number, largo: number, x: number) => {
    m.rotation.x = ang;
    m.position.set(x, 2.23 + Math.cos(ang) * largo, 3.0 + Math.sin(ang) * largo);
  };
  const aguja = fino(k.caja(e, 0.02, 0.22, 0.03, '#141b26', 4.82, 2.2, 3.0));
  const horario = fino(k.caja(e, 0.03, 0.14, 0.03, '#24303f', 4.8, 2.2, 3.0));
  ponerAguja(aguja, MINUTO_QUIETO, 0.11, 4.825);
  ponerAguja(horario, HORA_QUIETA, 0.07, 4.805);
  // sur: estantería y planta
  const s = m.s;
  k.caja(s, 2.4, 1.6, 0.45, '#a07a52', -2.4, 0, 4.6);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 8; i++) k.caja(s, 0.2, 0.38, 0.3, ['#2f5180', '#d4682f', '#4c8a54', '#eef1f3'][(i + f) % 4], -3.3 + i * 0.26, 0.1 + f * 0.5, 4.55);
  k.cil(s, 0.3, 0.26, 0.5, '#d4682f', 2.6, 0, 4.3);
  for (const d of [-0.1, 0.12]) hojas.push({ m: k.caja(s, 0.28, 1.0 + d, 0.28, '#4c8a54', 2.6 + d, 0.5, 4.3, d * 4), ry: d * 4 });

  const luces = iluminar(k, '#eef6ff', '#55667d', 1.6, { color: '#fff3e0', i: 1.6, dir: [-9, 8, 3] });
  puntual(k, luces, '#d4f3ff', 3, -3.6, 1.6, 0, 7);
  let fin = false;

  return {
    escena: 'oficina', grupo: k.grupo, fondo: '#141b26', paredes: k.paredes,
    asientos: ordenadas,
    animar(t, mov) {
      const vivo = mov && !fin;
      pantallas.forEach((p, i) => { (p.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? 0.75 + Math.sin(t * 1.3 + i * 2) * 0.18 : 0.8; });
      (led.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.12 : vivo ? (Math.sin(t * 1.5) > 0 ? 2 : 0.35) : 1.1;
      (ledCafe.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.2 : vivo ? 1.05 + Math.sin(t * 1.4) * 0.45 : 1.5;
      ledsPantalla.forEach((luz, i) => { (luz.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.12 : vivo ? 1 + Math.sin(t * 1.1 + i * 1.5) * 0.75 : 1.35; });
      (ledTorre.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? 0.65 + Math.sin(t * 1.8) * 0.55 : 1.2;
      const minuto = vivo ? -(t / 60) * Math.PI * 2 : MINUTO_QUIETO;
      ponerAguja(aguja, minuto, 0.11, 4.825);
      ponerAguja(horario, vivo ? minuto / 12 + HORA_QUIETA : HORA_QUIETA, 0.07, 4.805);
      aspas.rotation.x = vivo ? (t * 1.6) % (Math.PI * 2) : 0.4;
      hojas.forEach((h, i) => { h.m.rotation.y = h.ry; h.m.rotation.z = vivo ? Math.sin(t * 0.55 + i * 1.2) * 0.08 : 0; });
      humo1(t, vivo); humo2(t, vivo);
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.6 : 1); },
  };
}

// Shared furniture for the three new rooms. Seat positions are the cushion tops.
function circuloDeSillas(k: Kit, madera: string, tela: string) {
  const posiciones = [[-1.25, -2.7], [1.25, -2.7], [2.7, -1.25], [2.7, 1.25], [1.25, 2.7], [-1.25, 2.7], [-2.7, 1.25], [-2.7, -1.25]];
  return posiciones.map(([x, z]) => {
    const mira = mirarAlCentro(x, z), g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(mira.x, mira.y); k.grupo.add(g);
    for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) k.caja(g, 0.09, 0.5, 0.09, madera, a, 0, b);
    k.caja(g, 0.86, 0.12, 0.82, tela, 0, 0.5, 0);
    k.caja(g, 0.86, 0.6, 0.12, madera, 0, 0.48, -0.4);
    k.caja(g, 0.68, 0.3, 0.05, tela, 0, 0.7, -0.32);
    return lugar(x, 0.62, z, mira, 0.4);
  });
}

function libro(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, color: string, giro = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = giro; padre.add(g);
  fino(k.caja(g, 0.4, 0.07, 0.55, color, 0, 0, 0));
  fino(k.caja(g, 0.34, 0.04, 0.51, '#e6d4ac', 0.02, 0.02, 0));
  fino(k.caja(g, 0.18, 0.008, 0.025, '#dfb960', 0, 0.07, 0));
  return g;
}

function biblioteca(): Sala {
  const k = new Kit(), madera = '#604330', oro = '#c49a52';
  k.piso(texturaPiso(80, 80, g => {
    g.fillStyle = '#76563d'; g.fillRect(0, 0, 80, 80);
    g.strokeStyle = '#4b3528'; g.lineWidth = 1;
    for (let i = 0; i < 80; i += 8) { g.beginPath(); g.moveTo(0, i); g.lineTo(80, i); g.stroke(); g.fillStyle = '#916947'; g.fillRect((i * 3) % 80, i + 1, 23, 6); }
  }), '#342a25');
  const m = k.muros('#a48e69', madera);
  const asientos = circuloDeSillas(k, madera, '#426c56');
  k.caja(k.grupo, 6.7, 0.025, 6.7, '#425849', 0, 0, 0);
  k.caja(k.grupo, 6.3, 0.03, 6.3, '#826348', 0, 0, 0);
  k.caja(k.grupo, 6.05, 0.035, 6.05, '#354a3d', 0, 0, 0);
  k.cil(k.grupo, 1.85, 1.85, 0.12, '#986c44', 0, 0.76, 0, 32);
  k.cil(k.grupo, 0.28, 0.45, 0.76, madera, 0, 0, 0, 12);
  for (let i = 0; i < 4; i++) libro(k, k.grupo, Math.sin(i * 2) * 1.1, 0.88 + (i % 2) * 0.07, Math.cos(i * 2) * 0.8, ['#8d4641', '#3a5f69', '#5c754d', '#9a743e'][i], i * 0.45);
  const pagina = fino(k.caja(k.grupo, 0.26, 0.012, 0.4, '#f4e5bf', 0.3, 0.9, 0.4));
  for (const x of [-0.8, 0.8]) {
    fino(k.cil(k.grupo, 0.13, 0.16, 0.035, oro, x, 0.88, 0));
    fino(k.cil(k.grupo, 0.018, 0.018, 0.28, oro, x, 0.915, 0));
    fino(k.caja(k.grupo, 0.4, 0.16, 0.22, k.mat('#447450', 0.35), x, 1.16, 0));
    fino(k.caja(k.grupo, 0.34, 0.025, 0.18, k.mat('#ffe9a2', 1.3), x, 1.14, 0));
  }
  const colores = ['#7c4543', '#426879', '#668050', '#a58045', '#503a57', '#bd9968'];
  for (const [padre, giro] of [[m.n, 0], [m.o, Math.PI / 2]] as const) {
    const estante = new THREE.Group(); estante.rotation.y = giro; padre.add(estante);
    k.caja(estante, 7.4, 2.65, 0.22, '#3d3027', 0, 0.14, -4.83);
    for (let f = 0; f < 4; f++) {
      k.caja(estante, 7.6, 0.09, 0.55, madera, 0, 0.22 + f * 0.62, -4.62);
      for (let i = 0; i < 18; i++) {
        const altura = 0.32 + ((i * 3 + f) % 4) * 0.045;
        const l = fino(k.caja(estante, 0.23 + (i % 2) * 0.04, altura, 0.32, colores[(i + f) % colores.length], -3.35 + i * 0.39, 0.31 + f * 0.62, -4.6));
        l.rotation.z = i % 7 === 0 ? 0.08 : 0;
      }
    }
    for (const x of [-3.8, 0, 3.8]) k.caja(estante, 0.12, 2.9, 0.6, madera, x, 0, -4.62);
  }
  // Reading window, curtains and a pendulum, all attached to their wall.
  k.caja(m.e, 0.07, 1.9, 3.2, '#3d3027', 4.86, 1, -1.4);
  k.caja(m.e, 0.08, 1.7, 2.95, k.mat('#b9d0c9', 0.35), 4.8, 1.1, -1.4);
  for (const z of [-2.95, -1.4, 0.15]) k.caja(m.e, 0.12, 1.9, 0.08, oro, 4.72, 1, z);
  k.caja(m.e, 0.12, 0.08, 3.2, oro, 4.72, 1.9, -1.4);
  for (const z of [-3.2, 0.4]) k.caja(m.e, 0.2, 2.1, 0.4, '#885b54', 4.65, 0.9, z);
  k.caja(m.s, 0.7, 2.2, 0.35, madera, 3.5, 0.2, 4.8);
  k.caja(m.s, 0.54, 1.3, 0.06, '#2d2924', 3.5, 0.6, 4.59);
  const pendulo = new THREE.Group(); pendulo.position.set(3.5, 1.65, 4.5); m.s.add(pendulo);
  fino(k.caja(pendulo, 0.025, 0.75, 0.025, oro, 0, -0.75, 0));
  const pesa = fino(k.cil(pendulo, 0.14, 0.14, 0.035, oro, 0, -0.82, 0, 16)); pesa.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) libro(k, m.s, -3.2 + i * 0.8, 0.06, 4.5, colores[i], i * 0.2);
  const polvo = Array.from({ length: 12 }, (_, i) => fino(k.cil(k.grupo, 0.018, 0.018, 0.028, k.mat('#e6cd8b', 0.4), 2 + Math.sin(i * 1.8), 1 + (i % 5) * 0.3, -1.5 + Math.cos(i), 5)));
  const luces = iluminar(k, '#fff0cf', '#49392e', 1.65, { color: '#ffe1a0', i: 2.5, dir: [6, 8, -3] });
  let fin = false;
  return { escena: 'biblioteca', grupo: k.grupo, fondo: '#151b16', asientos, paredes: k.paredes,
    animar(t, mov) {
      const vivo = mov && !fin;
      pendulo.rotation.z = vivo ? Math.sin(t * 1.7) * 0.22 : 0;
      pagina.rotation.z = vivo ? Math.sin(t * 0.8) * 0.06 : 0;
      polvo.forEach((p, i) => { p.position.y = 0.9 + (i % 5) * 0.3 + (vivo ? Math.sin(t * 0.4 + i) * 0.2 : 0); p.visible = !fin; });
    }, finalizar(si) { fin = si; atenuar(luces, si ? 0.6 : 1); },
  };
}

function invernadero(): Sala {
  const k = new Kit(), madera = '#92734a', marco = '#577268';
  k.piso(texturaPiso(80, 80, g => {
    g.fillStyle = '#9aab92'; g.fillRect(0, 0, 80, 80);
    g.fillStyle = '#738b76'; for (let y = 0; y < 80; y += 10) for (let x = 0; x < 80; x += 10) g.fillRect(x, y, 9, 9);
  }), '#4c6054');
  const m = k.muros('#d1d9b6', marco), asientos = circuloDeSillas(k, madera, '#b9be7c');
  const hojas: { mesh: THREE.Mesh; z: number }[] = [];
  const plantar = (padre: THREE.Object3D, x: number, y: number, z: number, alto: number, color: string) => {
    fino(k.cil(padre, 0.25, 0.17, 0.35, '#b47751', x, y, z));
    fino(k.cil(padre, 0.24, 0.24, 0.04, '#423c2b', x, y + 0.34, z));
    fino(k.cil(padre, 0.025, 0.035, alto, '#526642', x, y + 0.37, z, 6));
    for (let i = 0; i < 5; i++) {
      const ang = i * 2.4, h = y + 0.48 + i * alto / 5;
      const leaf = fino(k.cil(padre, 0.02, 0.16, 0.5, color, x + Math.sin(ang) * 0.15, h, z + Math.cos(ang) * 0.15, 6));
      leaf.rotation.set(Math.cos(ang) * 0.65, ang, Math.sin(ang) * 0.65);
      hojas.push({ mesh: leaf, z: leaf.rotation.z });
    }
  };
  for (const [padre, giro] of [[m.n, 0], [m.e, -Math.PI / 2], [m.o, Math.PI / 2], [m.s, Math.PI]] as const) {
    const g = new THREE.Group(); g.rotation.y = giro; padre.add(g);
    k.caja(g, 8.8, 1.9, 0.06, k.mat('#b1d6cf', 0.22), 0, 0.95, -4.95);
    for (const x of [-4.45, -2.2, 0, 2.2, 4.45]) k.caja(g, 0.1, 2.15, 0.14, marco, x, 0.85, -4.85);
    for (const y of [0.9, 1.95, 2.95]) k.caja(g, 9, 0.09, 0.14, marco, 0, y, -4.85);
    k.caja(g, 8.2, 0.1, 0.6, madera, 0, 0.9, -4.35);
    for (const x of [-3.6, -1.2, 1.2, 3.6]) plantar(g, x, 1, -4.3, x < 0 ? 0.9 : 0.65, x < 0 ? '#4d7953' : '#789757');
  }
  // A shallow reflecting pool and a low potting table leave faces clear.
  k.caja(k.grupo, 2.7, 0.3, 1.65, '#bba37a', 0, 0, 0);
  k.caja(k.grupo, 2.45, 0.025, 1.4, k.mat('#6aabb0', 0.3), 0, 0.3, 0);
  const ondas = [0, 1, 2].map(i => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18 + i * 0.14, 0.012, 4, 24), k.mat('#c5e4cc', 0.35));
    ring.rotation.x = Math.PI / 2; ring.position.set(0.3, 0.34, 0); k.grupo.add(ring); return ring;
  });
  fino(k.cil(k.grupo, 0.17, 0.2, 0.12, '#425e4c', -0.7, 0.32, 0.2, 8));
  fino(k.cil(k.grupo, 0.08, 0.04, 0.12, '#e2b77c', -0.7, 0.42, 0.2, 7));
  k.caja(m.s, 0.8, 0.65, 0.7, '#9e7750', -3.5, 0, 4.1);
  fino(k.cil(m.s, 0.13, 0.12, 0.27, '#6b8d8a', -3.5, 0.65, 4.1));
  const regadera = fino(k.caja(m.s, 0.35, 0.06, 0.06, '#6b8d8a', -3.3, 0.82, 4.1)); regadera.rotation.z = -0.35;
  const mariposa = new THREE.Group(); k.grupo.add(mariposa);
  const alas = [-1, 1].map(lado => { const a = fino(k.caja(mariposa, 0.18, 0.02, 0.22, '#e3b45d', lado * 0.08, 0, 0)); return a; });
  fino(k.caja(mariposa, 0.025, 0.035, 0.2, '#3b513a', 0, 0, 0));
  const lluvia = Array.from({ length: 18 }, (_, i) => fino(k.caja(m.n, 0.012, 0.12, 0.012, k.mat('#e5f4df', 0.5), -4 + (i % 9), 1 + (i % 3) * 0.5, -4.78)));
  const luces = iluminar(k, '#eef8d5', '#627350', 2.1, { color: '#fff4c4', i: 2.1, dir: [-7, 10, -5] });
  let fin = false;
  return { escena: 'invernadero', grupo: k.grupo, fondo: '#172b24', asientos, paredes: k.paredes,
    animar(t, mov) {
      const vivo = mov && !fin;
      hojas.forEach((h, i) => { h.mesh.rotation.z = h.z + (vivo ? Math.sin(t * 1.1 + i * 0.7) * 0.09 : 0); });
      ondas.forEach((o, i) => { o.scale.setScalar(vivo ? 0.65 + ((t * 0.25 + i / 3) % 1) * 0.5 : 1); });
      mariposa.position.set(vivo ? Math.sin(t * 0.33) * 0.7 + 3 : 3, vivo ? 1.6 + Math.sin(t * 0.7) * 0.2 : 1.6, vivo ? Math.cos(t * 0.33) * 0.65 : 0.65);
      alas.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (vivo ? Math.sin(t * 8) * 0.7 : 0.35); });
      lluvia.forEach((gota, i) => { gota.position.y = vivo ? 0.98 + (1 - ((t * 0.32 + i * 0.19) % 1)) * 1.85 : 1.15 + (i % 4) * 0.4; });
    }, finalizar(si) { fin = si; atenuar(luces, si ? 0.65 : 1); },
  };
}

function arcade(): Sala {
  const k = new Kit(), oscuro = '#29243d';
  k.piso(texturaPiso(80, 80, g => {
    g.fillStyle = '#242439'; g.fillRect(0, 0, 80, 80);
    for (let i = 0; i < 42; i++) { g.fillStyle = ['#725091', '#3f807d', '#966565'][i % 3]; g.fillRect((i * 31) % 79, (i * 19) % 79, 2, 1); }
  }), '#151725');
  const m = k.muros('#3e354c', '#252638'), asientos = circuloDeSillas(k, '#40465c', '#89546f');
  k.caja(k.grupo, 3.7, 0.12, 3.2, '#475b68', 0, 0.65, 0);
  k.caja(k.grupo, 3.55, 0.04, 3.05, '#c0a273', 0, 0.77, 0);
  for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) k.caja(k.grupo, 0.14, 0.65, 0.14, oscuro, x, 0, z);
  // A tabletop game, score counters and snacks.
  k.caja(k.grupo, 1.3, 0.025, 1.2, '#60866d', 0, 0.81, 0);
  for (let i = 0; i < 6; i++) fino(k.cil(k.grupo, 0.055, 0.055, 0.035, i % 2 ? '#e6b75f' : '#df807d', -0.5 + (i % 3) * 0.4, 0.84, -0.3 + Math.floor(i / 3) * 0.6, 8));
  for (const x of [-1.3, 1.3]) { fino(k.caja(k.grupo, 0.3, 0.06, 0.2, '#252638', x, 0.82, 0)); fino(k.caja(k.grupo, 0.24, 0.02, 0.1, '#77cfc4', x, 0.88, 0)); }
  const pantallas: THREE.Mesh[] = [], bolas: THREE.Mesh[] = [];
  for (const [pared, giro] of [[m.n, 0], [m.o, Math.PI / 2]] as const) {
    const g = new THREE.Group(); g.rotation.y = giro; pared.add(g);
    for (let i = 0; i < 3; i++) {
      const cabina = new THREE.Group(); cabina.position.set(-2.8 + i * 2.8, 0, -4.3); g.add(cabina);
      const color = ['#b2618f', '#5b9a9f', '#b59457'][i];
      k.caja(cabina, 1.45, 0.95, 1.05, oscuro, 0, 0, 0);
      k.caja(cabina, 1.45, 1.1, 0.65, color, 0, 0.95, -0.2);
      k.caja(cabina, 1.18, 0.82, 0.05, '#121a2a', 0, 1.14, 0.15);
      pantallas.push(fino(k.caja(cabina, 1, 0.62, 0.06, k.mat('#417d7f', 0.55 + i * 0.1), 0, 1.24, 0.19)));
      const ball = fino(k.caja(cabina, 0.08, 0.08, 0.02, k.mat('#fff0b8', 1.5), 0, 1.5, 0.235)); bolas.push(ball);
      for (const x of [-0.36, 0.36]) fino(k.caja(cabina, 0.035, 0.23, 0.02, k.mat('#a6e4d5', 0.6), x, 1.4, 0.235));
      k.caja(cabina, 1.48, 0.12, 1.15, color, 0, 0.92, 0.15);
      fino(k.cil(cabina, 0.035, 0.035, 0.13, '#262b3a', -0.27, 1.04, 0.4));
      fino(k.cil(cabina, 0.07, 0.07, 0.07, '#df7774', -0.27, 1.17, 0.4, 10));
      for (const x of [0.1, 0.27]) fino(k.cil(cabina, 0.055, 0.055, 0.025, '#e9c97d', x, 1.04, 0.4));
      k.caja(cabina, 1.5, 0.3, 0.85, oscuro, 0, 2.05, -0.12);
      k.caja(cabina, 1.24, 0.17, 0.035, k.mat(color, 0.75), 0, 2.12, 0.325);
      for (let j = 0; j < 4; j++) fino(k.caja(cabina, 0.14, 0.06, 0.012, '#fff0c8', -0.35 + j * 0.24, 2.17, 0.35));
    }
  }
  const neon = k.mat('#bfa1d9', 0.8);
  for (const pared of [m.n, m.s]) k.caja(pared, 9.5, 0.035, 0.04, neon, 0, 2.85, pared === m.n ? -4.8 : 4.8);
  for (const pared of [m.e, m.o]) k.caja(pared, 0.04, 0.035, 9.5, neon, pared === m.e ? 4.8 : -4.8, 2.85, 0);
  k.caja(m.e, 0.7, 1.8, 1.35, '#855c7c', 4.5, 0, -2.8);
  k.caja(m.e, 0.05, 1.2, 0.95, k.mat('#70989b', 0.35), 4.13, 0.4, -2.8);
  for (let i = 0; i < 6; i++) fino(k.caja(m.e, 0.065, 0.23, 0.25, ['#d6a264', '#8cb0b4', '#bb7e87'][i % 3], 4.08, 0.5 + Math.floor(i / 3) * 0.45, -3.1 + (i % 3) * 0.3));
  k.caja(m.s, 3.1, 1.3, 0.07, '#171d2d', -1.5, 1.1, 4.85);
  for (let i = 0; i < 4; i++) { fino(k.caja(m.s, 1.9 - i * 0.2, 0.08, 0.03, '#b3d5c7', -1.65, 1.35 + i * 0.22, 4.79)); fino(k.caja(m.s, 0.12, 0.12, 0.03, '#dcb772', -2.65, 1.33 + i * 0.22, 4.79)); }
  const luces = iluminar(k, '#d5d6ec', '#343044', 1.75, { color: '#e3d4ed', i: 1.8, dir: [4, 7, 5] });
  puntual(k, luces, '#d48ba5', 3, -3, 2.2, -3, 8);
  let fin = false;
  return { escena: 'arcade', grupo: k.grupo, fondo: '#131723', asientos, paredes: k.paredes,
    animar(t, mov) {
      const vivo = mov && !fin;
      pantallas.forEach((p, i) => { (p.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.08 : vivo ? 0.6 + Math.sin(t * 0.7 + i) * 0.12 : 0.6; });
      bolas.forEach((b, i) => { b.position.x = vivo ? Math.sin(t * 1.1 + i) * 0.37 : 0; b.position.y = vivo ? 1.53 + Math.sin(t * 1.7 + i) * 0.2 : 1.53; b.visible = !fin; });
      neon.emissiveIntensity = fin ? 0.1 : vivo ? 0.7 + Math.sin(t * 0.6) * 0.15 : 0.7;
    }, finalizar(si) { fin = si; atenuar(luces, si ? 0.55 : 1); },
  };
}

export const ESCENAS: Record<Escena, { crear: () => Sala }> = {
  'sala-de-estar': { crear: salaDeEstar },
  bar: { crear: bar },
  oficina: { crear: oficina },
  biblioteca: { crear: biblioteca },
  invernadero: { crear: invernadero },
  arcade: { crear: arcade },
};
