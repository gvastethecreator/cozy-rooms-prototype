// Bar: mesa larga con banquetas, barra con botellas, neón, rocola y tocadiscos.
import * as THREE from 'three';
import { ALTO, Kit, Luces, charco, fino, halo, lugar, particulas, texturaPiso, type Lugar, type Sala } from './comun';

export function bar(): Sala {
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
    const mesa = new THREE.Mesh(new THREE.ExtrudeGeometry(borde, { depth: h, bevelEnabled: false, curveSegments: 3 }), k.pulido(color, 50));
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
  const vela = k.vivo(k.caja(k.grupo, 0.06, 0.12, 0.06, k.mat('#ffd27a', 1.5), 0.0, 0.96, 0.0));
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
    return k.vivo(g);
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
    return k.vivo(b);
  });
  const brilloCopa = k.vivo(fino(k.caja(n, 0.012, 0.05, 0.012, k.mat('#fff3cf', 1.6), 2.18, 1.22, -3.94)));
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
  o.add(k.vivo(disco));
  const vinilo = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.012, 16), k.mat('#0f0b16'));
  vinilo.castShadow = false; disco.add(vinilo);
  const sello = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 10), k.mat('#ff4f9a', 0.35));
  sello.position.y = 0.006; sello.castShadow = false; disco.add(sello);
  fino(k.cil(o, 0.018, 0.018, 0.03, '#e9e4f5', -4.28, 0.655, -3.5, 6));
  const brazo = new THREE.Group();
  brazo.position.set(-4.02, 0.69, -3.28); brazo.rotation.y = 0.55;
  o.add(k.vivo(brazo));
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

  const luz = new Luces(k, { dia: ['#a894d4', '#3a2a44', 1.7], noche: ['#a898d8', '#4a3054', 1.9], sol: { dir: [5, 10, 4], i: 0.5, luna: 0.25 } });
  const rosa = luz.practica('#ff4f9a', 7, 0.2, 2.4, -3.8, { alcance: 8, deDia: 1, parpadeo: 'neon', emisivos: [neon] });
  luz.practica('#3ee6e0', 3, 4.0, 1.4, 0.5, { alcance: 6, deDia: 1, emisivos: [neonCian] });
  const calidas = lamparas.map((l, i) => luz.practica('#ffd27a', 6, l.position.x, 1.9, 0, { alcance: 6, deDia: 0.6, parpadeo: i ? 'vela' : undefined }));
  const velaLuz = luz.practica('#ffb050', 1.6, 0, 1.15, 0, { alcance: 2.5, deDia: 1, parpadeo: 'vela', falsa: true });
  // Charcos de luz sobre la mesa lustrada y halos de las pantallas.
  calidas.forEach(c => charco(k, k.grupo, c.luz.position.x, 0.93, 0, 1.5, 1.5, '#ffcf80', 0.22, () => c.f));
  charco(k, k.grupo, 0, 0.935, 0, 0.7, 0.7, '#ffb050', 0.3, () => velaLuz.f);
  charco(k, k.grupo, 0.2, 0.04, -3.1, 4.5, 1.6, '#ff4f9a', 0.14, () => rosa.f);
  lamparas.forEach((l, i) => halo(k, l, 0, -1.3, 0, 0.45, '#ffd27a', 0.35, () => calidas[i].f));
  // Humo tenue que sube bajo las lámparas.
  particulas(k, k.grupo, 14, {
    color: '#c8b8e8', tam: 0.06, vida: 14, brillo: true,
    densidad: h => 0.4 + h.noche * 0.6,
    pos: (r, u, t, out) => out.set((r[0] - 0.5) * 4.5 + Math.sin(t * 0.2 + r[2] * 6) * 0.3, 1.2 + u * 1.6, (r[1] - 0.5) * 3.5 + Math.cos(t * 0.17 + r[0] * 5) * 0.3),
  });

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    tiras.forEach((tira, i) => { (tira.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? 0.45 + Math.max(0, Math.sin(t * 1.35 - i * 0.9)) * 1.15 : 1; });
    lamparas.forEach((l, i) => { l.rotation.z = vivo ? Math.sin(t * 0.9 + i) * 0.035 : 0; calidas[i].luz.position.x = l.position.x + l.rotation.z * -1.2; });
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
  });
  return k.sala('bar', '#0f0b16', banquetas);
}
