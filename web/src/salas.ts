// Las tres escenas, hechas con cajas y cilindros. Todo en coordenadas del mundo: piso en y = 0,
// habitación de 10 × 10 centrada en el origen. Cada pared es un grupo que baja cuando queda del lado de la cámara.
import * as THREE from 'three';
import type { Escena } from './datos';

export type Lugar = { pos: THREE.Vector3; mira: THREE.Vector2; frente: number };
export type Pared = { grupo: THREE.Group; normal: THREE.Vector3; baja: number };
export type Sala = {
  escena: Escena;
  grupo: THREE.Group;
  paleta: string[];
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
  const pal = ['#170f17', '#2a1c26', '#4a2c23', '#6b3f2c', '#8e5a3a', '#b07a4c', '#7d5444', '#a8826a', '#d6b48e', '#f0d9b5',
    '#5c1f2b', '#8f3340', '#c4584f', '#2f4a3f', '#3f6b55', '#6c9a72', '#c9932f', '#ffd36b', '#ff9a3c', '#e0522c',
    '#273457', '#46608a', '#9fb7d8', '#fff3d6'];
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
  // sur: planta y estante bajo
  const s = m.s;
  k.cil(s, 0.3, 0.24, 0.5, '#b07a4c', -4.2, 0, 4.2);
  for (const [dx, dz, h] of [[0, 0, 1.1], [0.15, 0.1, 0.8], [-0.12, 0.08, 0.9]]) k.caja(s, 0.34, h, 0.34, '#3f6b55', -4.2 + dx, 0.5, 4.2 + dz, dx * 3);
  k.caja(s, 2.2, 0.7, 0.5, maderaOsc, 1.5, 0, 4.6); k.cil(s, 0.12, 0.1, 0.3, '#46608a', 1.0, 0.7, 4.6); k.caja(s, 0.6, 0.4, 0.06, '#c9932f', 1.9, 0.7, 4.66);

  const luces = iluminar(k, '#ffe2c4', '#3a2030', 1.1, { color: '#9fb7d8', i: 0.9, dir: [-4, 9, -6] });
  const fuego = puntual(k, luces, '#ff9a3c', 9, -3.6, 0.9, 0, 9);
  puntual(k, luces, '#ffd36b', 5, 4.1, 1.9, -3.9, 7);
  let fin = false;

  return {
    escena: 'sala-de-estar', grupo: k.grupo, paleta: pal, fondo: '#170f17', paredes: k.paredes,
    asientos: [
      lugar(-2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(0, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43),
      lugar(-3.2, 0.6, 0, new THREE.Vector2(1, 0), 0.4), lugar(3.2, 0.6, 0, new THREE.Vector2(-1, 0), 0.4),
      lugar(-2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(0, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36),
    ],
    animar(t, mov) {
      const f = mov ? 0.75 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.08 : 0.8;
      fuego.intensity = 9 * f * (fin ? 0.35 : 1);
      llamas.forEach((l, i) => { l.scale.y = fin ? 0.3 : mov ? 0.7 + Math.abs(Math.sin(t * 7 + i * 1.7)) * 0.6 : 0.9; l.position.y = 0.14 + l.scale.y * 0.25; });
      humo1(t, mov && !fin);
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.55 : 1); },
  };
}

// ---------------------------------------------------------------- bar

function bar(): Sala {
  const k = new Kit();
  const pal = ['#0f0b16', '#1d1729', '#2e2640', '#46405c', '#6e6788', '#a39cc0', '#3b2420', '#5a3426', '#80492f', '#a8683f',
    '#d9a066', '#5a1e2a', '#8a2c3a', '#c2453f', '#ff4f9a', '#ffa3d0', '#3ee6e0', '#b5fff8', '#2f6b4a', '#58a86a',
    '#e0a040', '#ffd27a', '#fff3cf', '#e9e4f5'];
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
      k.cil(n, 0.06, 0.07, 0.3 + ((i + f) % 3) * 0.06, k.mat(c, 0.25), -2.2 + i * 0.34, 1.56 + f * 0.55, -4.7, 6);
    }
  }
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
  // sur: puerta y percheros
  const s = m.s;
  k.caja(s, 1.3, 2.3, 0.08, maderaOsc, -2.5, 0, 4.86); k.caja(s, 0.1, 0.1, 0.1, '#d9a066', -2.05, 1.1, 4.8);
  k.caja(s, 0.6, 0.35, 0.08, k.mat('#58a86a', 1.2), -2.5, 2.45, 4.84).castShadow = false;
  k.cil(s, 0.36, 0.3, 0.5, '#46405c', 3.6, 0, 4.3); for (const dz of [-0.1, 0.1]) k.caja(s, 0.3, 1.0, 0.3, '#2f6b4a', 3.6 + dz, 0.5, 4.3 + dz, dz * 4);

  const luces = iluminar(k, '#8a74c0', '#2a1a34', 1.5, { color: '#ffd27a', i: 0.5, dir: [5, 10, 4] });
  const rosa = puntual(k, luces, '#ff4f9a', 7, 0.2, 2.4, -3.8, 8);
  puntual(k, luces, '#3ee6e0', 3, 4.0, 1.4, 0.5, 6);
  const calidas = lamparas.map(l => puntual(k, luces, '#ffd27a', 6, l.position.x, 1.9, 0, 6));
  let fin = false;

  return {
    escena: 'bar', grupo: k.grupo, paleta: pal, fondo: '#0f0b16', paredes: k.paredes,
    asientos: banquetas,
    animar(t, mov) {
      const parpadeo = mov && !fin && Math.sin(t * 1.3) > 0.97 && Math.sin(t * 40) > 0;
      neon.emissiveIntensity = fin ? 0.25 : parpadeo ? 0.3 : mov ? 1.5 + Math.sin(t * 2) * 0.15 : 1.5;
      rosa.intensity = (fin ? 0.25 : parpadeo ? 0.2 : 1) * 7;
      tiras.forEach((tira, i) => { (tira.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : mov ? 0.5 + Math.max(0, Math.sin(t * 3 - i * 1.2)) * 1.4 : 1; });
      lamparas.forEach((l, i) => { l.rotation.z = mov ? Math.sin(t * 0.9 + i) * 0.035 : 0; calidas[i].position.x = l.position.x + l.rotation.z * -1.2; });
      vela.scale.y = mov ? 0.8 + Math.abs(Math.sin(t * 11)) * 0.4 : 1;
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.5 : 1); },
  };
}

// ---------------------------------------------------------------- oficina

function oficina(): Sala {
  const k = new Kit();
  const pal = ['#141b26', '#24303f', '#3a4a5e', '#55667d', '#7a8ba2', '#a7b4c4', '#cfd7df', '#eef1f3', '#7a5a3e', '#a07a52',
    '#c9a478', '#1f3550', '#2f5180', '#4f7cc0', '#2f5e3e', '#4c8a54', '#86c46c', '#d4682f', '#f2a25c', '#ffd8a8',
    '#6fd0ff', '#d4f3ff', '#fbfaf5', '#e05a5a'];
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
  k.cil(n, 0.32, 0.26, 0.55, '#eef1f3', 3.9, 0, -4.1); for (const d of [-0.12, 0.1, 0]) k.caja(n, 0.3, 1.2 + d, 0.3, '#2f5e3e', 3.9 + d, 0.55, -4.1 - d, d * 5);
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
  k.caja(e, 0.4, 0.2, 0.06, '#d4682f', 4.5, 1.01, -0.8); k.caja(e, 0.06, 0.6, 0.8, '#7a8ba2', 4.86, 1.7, -1.4);
  k.cil(e, 0.25, 0.25, 1.1, '#a7b4c4', 4.4, 0, 1.4, 10); k.cil(e, 0.18, 0.2, 0.45, k.mat('#6fd0ff', 0.4), 4.4, 1.1, 1.4, 10);
  k.cil(e, 0.3, 0.3, 0.06, '#fbfaf5', 4.86, 2.2, 3.0, 16).rotation.z = Math.PI / 2;
  const aguja = k.caja(e, 0.02, 0.22, 0.03, '#141b26', 4.82, 2.2, 3.0);
  // sur: estantería y planta
  const s = m.s;
  k.caja(s, 2.4, 1.6, 0.45, '#a07a52', -2.4, 0, 4.6);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 8; i++) k.caja(s, 0.2, 0.38, 0.3, ['#2f5180', '#d4682f', '#4c8a54', '#eef1f3'][(i + f) % 4], -3.3 + i * 0.26, 0.1 + f * 0.5, 4.55);
  k.cil(s, 0.3, 0.26, 0.5, '#d4682f', 2.6, 0, 4.3); for (const d of [-0.1, 0.12]) k.caja(s, 0.28, 1.0 + d, 0.28, '#4c8a54', 2.6 + d, 0.5, 4.3, d * 4);

  const luces = iluminar(k, '#eef6ff', '#55667d', 1.6, { color: '#fff3e0', i: 1.6, dir: [-9, 8, 3] });
  puntual(k, luces, '#d4f3ff', 3, -3.6, 1.6, 0, 7);
  let fin = false;

  return {
    escena: 'oficina', grupo: k.grupo, paleta: pal, fondo: '#141b26', paredes: k.paredes,
    asientos: ordenadas,
    animar(t, mov) {
      pantallas.forEach((p, i) => { (p.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : mov ? 0.75 + Math.sin(t * 2 + i * 2) * 0.2 : 0.8; });
      (led.material as THREE.MeshLambertMaterial).emissiveIntensity = mov && Math.sin(t * 4) > 0 ? 2 : 0.4;
      (ledCafe.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.2 : mov ? 1 + Math.sin(t * 3) : 1.5;
      aguja.rotation.x = -(t / 60) * Math.PI * 2;
      aguja.position.set(4.82, 2.2 + Math.cos(aguja.rotation.x) * 0.11 - 0.11, 3.0 - Math.sin(aguja.rotation.x) * 0.11);
      humo1(t, mov && !fin); humo2(t, mov && !fin);
    },
    finalizar(si) { fin = si; atenuar(luces, si ? 0.6 : 1); },
  };
}

export const ESCENAS: Record<Escena, { nombre: string; crear: () => Sala }> = {
  'sala-de-estar': { nombre: 'Living room', crear: salaDeEstar },
  bar: { nombre: 'Bar', crear: bar },
  oficina: { nombre: 'Office', crear: oficina },
};
