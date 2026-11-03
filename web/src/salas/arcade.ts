// Arcade: seis máquinas con pantallas vivas, neón perimetral, mesa de juego y máquina de snacks.
import * as THREE from 'three';
import { Kit, Luces, charco, circuloDeSillas, fino, halo, particulas, texturaPiso, type Sala } from './comun';

export function arcade(): Sala {
  const k = new Kit(), oscuro = '#29243d';
  k.piso(texturaPiso(80, 80, g => {
    g.fillStyle = '#242439'; g.fillRect(0, 0, 80, 80);
    for (let i = 0; i < 42; i++) { g.fillStyle = ['#725091', '#3f807d', '#966565'][i % 3]; g.fillRect((i * 31) % 79, (i * 19) % 79, 2, 1); }
  }), '#151725', 70);
  const m = k.muros('#3e354c', '#252638'), asientos = circuloDeSillas(k, '#40465c', '#89546f');
  k.caja(k.grupo, 3.7, 0.12, 3.2, '#475b68', 0, 0.65, 0);
  k.caja(k.grupo, 3.55, 0.04, 3.05, '#c0a273', 0, 0.77, 0);
  for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) k.caja(k.grupo, 0.14, 0.65, 0.14, oscuro, x, 0, z);
  // A tabletop game, score counters and snacks.
  k.caja(k.grupo, 1.3, 0.025, 1.2, '#60866d', 0, 0.81, 0);
  for (let i = 0; i < 6; i++) fino(k.cil(k.grupo, 0.055, 0.055, 0.035, i % 2 ? '#e6b75f' : '#df807d', -0.5 + (i % 3) * 0.4, 0.84, -0.3 + Math.floor(i / 3) * 0.6, 8));
  for (const x of [-1.3, 1.3]) { fino(k.caja(k.grupo, 0.3, 0.06, 0.2, '#252638', x, 0.82, 0)); fino(k.caja(k.grupo, 0.24, 0.02, 0.1, '#77cfc4', x, 0.88, 0)); }
  const pantallas: THREE.Mesh[] = [], bolas: THREE.Mesh[] = [];
  const frentes: { pos: THREE.Vector3; color: string; pared: THREE.Group }[] = [];
  for (const [pared, giro] of [[m.n, 0], [m.o, Math.PI / 2]] as const) {
    const g = new THREE.Group(); g.rotation.y = giro; pared.add(g);
    for (let i = 0; i < 3; i++) {
      const cabina = new THREE.Group(); cabina.position.set(-2.8 + i * 2.8, 0, -4.3); g.add(cabina);
      const color = ['#b2618f', '#5b9a9f', '#b59457'][i];
      k.caja(cabina, 1.45, 0.95, 1.05, oscuro, 0, 0, 0);
      k.caja(cabina, 1.45, 1.1, 0.65, color, 0, 0.95, -0.2);
      k.caja(cabina, 1.18, 0.82, 0.05, '#121a2a', 0, 1.14, 0.15);
      pantallas.push(fino(k.caja(cabina, 1, 0.62, 0.06, k.mat('#417d7f', 0.55 + i * 0.1), 0, 1.24, 0.19)));
      const ball = fino(k.caja(cabina, 0.08, 0.08, 0.02, k.mat('#fff0b8', 1.5), 0, 1.5, 0.235)); bolas.push(k.vivo(ball));
      for (const x of [-0.36, 0.36]) fino(k.caja(cabina, 0.035, 0.23, 0.02, k.mat('#a6e4d5', 0.6), x, 1.4, 0.235));
      k.caja(cabina, 1.48, 0.12, 1.15, color, 0, 0.92, 0.15);
      fino(k.cil(cabina, 0.035, 0.035, 0.13, '#262b3a', -0.27, 1.04, 0.4));
      fino(k.cil(cabina, 0.07, 0.07, 0.07, '#df7774', -0.27, 1.17, 0.4, 10));
      for (const x of [0.1, 0.27]) fino(k.cil(cabina, 0.055, 0.055, 0.025, '#e9c97d', x, 1.04, 0.4));
      k.caja(cabina, 1.5, 0.3, 0.85, oscuro, 0, 2.05, -0.12);
      k.caja(cabina, 1.24, 0.17, 0.035, k.mat(color, 0.75), 0, 2.12, 0.325);
      for (let j = 0; j < 4; j++) fino(k.caja(cabina, 0.14, 0.06, 0.012, '#fff0c8', -0.35 + j * 0.24, 2.17, 0.35));
      cabina.updateWorldMatrix(true, false);
      frentes.push({ pos: cabina.localToWorld(new THREE.Vector3(0, 0.05, 1.0)), color: ['#ff6fb0', '#6fe8f0', '#ffd070'][i], pared });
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
  const luz = new Luces(k, { dia: ['#d5d6ec', '#444054', 1.75], noche: ['#a098c8', '#3a3848', 1.9], sol: { dir: [4, 7, 5], i: 1.2, luna: 0.3 } });
  luz.practica('#d48ba5', 3, -3, 2.2, -3, { alcance: 8, deDia: 0.5, parpadeo: 'neon', emisivos: [neon] });
  // Una luz por pared de máquinas; cada pantalla tiñe el piso lustrado frente a ella.
  const brillo = [frentes[1], frentes[4]].map(f => luz.practica('#7fd0e0', 2.4, f.pos.x, 1.4, f.pos.z, { alcance: 5, deDia: 1, parpadeo: 'tubo' }));
  frentes.forEach((f, i) => charco(k, f.pared, f.pos.x, 0.012, f.pos.z, 1.5, 1.5, f.color, 0.28, () => brillo[i < 3 ? 0 : 1].f));
  frentes.forEach(f => halo(k, f.pared, f.pos.x * 0.92, 1.3, f.pos.z * 0.92, 0.55, f.color, 0.12, () => 1));
  // Motas de neón que flotan despacio.
  particulas(k, k.grupo, 14, {
    color: '#bfa1d9', tam: 0.03, vida: 12, brillo: true,
    pos: (r, u, t, out) => out.set((r[0] - 0.5) * 8 + Math.sin(t * 0.3 + r[2] * 6) * 0.3, 0.8 + ((r[1] + u * 0.5) % 1) * 1.8, (r[2] - 0.5) * 8),
  });

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    pantallas.forEach((p, i) => { (p.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.08 : vivo ? 0.6 + Math.sin(t * 0.7 + i) * 0.12 + (Math.sin(t * 11 + i * 3) > 0.96 ? 0.25 : 0) : 0.6; });
    bolas.forEach((b, i) => { b.position.x = vivo ? Math.sin(t * 1.1 + i) * 0.37 : 0; b.position.y = vivo ? 1.53 + Math.sin(t * 1.7 + i) * 0.2 : 1.53; b.visible = !fin; });
  });
  return k.sala('arcade', '#131723', asientos);
}
