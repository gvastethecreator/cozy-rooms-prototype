// Invernadero: paredes de vidrio con plantas, estanque con ondas, mariposa, polen de día y luciérnagas de noche.
import * as THREE from 'three';
import { Kit, Luces, charco, circuloDeSillas, exterior, fino, halo, particulas, texturaPiso, type Sala } from './comun';

export function invernadero(): Sala {
  const k = new Kit(), madera = '#92734a', marco = '#577268';
  k.piso(texturaPiso(80, 80, g => {
    g.fillStyle = '#9aab92'; g.fillRect(0, 0, 80, 80);
    g.fillStyle = '#738b76'; for (let y = 0; y < 80; y += 10) for (let x = 0; x < 80; x += 10) g.fillRect(x, y, 9, 9);
  }), '#4c6054');
  const m = k.muros('#d1d9b6', marco), asientos = circuloDeSillas(k, madera, '#b9be7c');
  const hojas: { mesh: THREE.Mesh; z: number }[] = [];
  // El vidrio toma el color del cielo de afuera según la hora.
  const vidrio = new THREE.MeshLambertMaterial({ color: '#b1d6cf', emissive: '#b1d6cf', emissiveIntensity: 0.22 });
  const plantar = (padre: THREE.Object3D, x: number, y: number, z: number, alto: number, color: string) => {
    fino(k.cil(padre, 0.25, 0.17, 0.35, '#b47751', x, y, z));
    fino(k.cil(padre, 0.24, 0.24, 0.04, '#423c2b', x, y + 0.34, z));
    fino(k.cil(padre, 0.025, 0.035, alto, '#526642', x, y + 0.37, z, 6));
    for (let i = 0; i < 5; i++) {
      const ang = i * 2.4, h = y + 0.48 + i * alto / 5;
      const leaf = fino(k.cil(padre, 0.02, 0.16, 0.5, color, x + Math.sin(ang) * 0.15, h, z + Math.cos(ang) * 0.15, 6));
      leaf.rotation.set(Math.cos(ang) * 0.65, ang, Math.sin(ang) * 0.65);
      hojas.push({ mesh: k.vivo(leaf), z: leaf.rotation.z });
    }
  };
  for (const [padre, giro] of [[m.n, 0], [m.e, -Math.PI / 2], [m.o, Math.PI / 2], [m.s, Math.PI]] as const) {
    const g = new THREE.Group(); g.rotation.y = giro; padre.add(g);
    k.caja(g, 8.8, 1.9, 0.06, vidrio, 0, 0.95, -4.95);
    for (const x of [-4.45, -2.2, 0, 2.2, 4.45]) k.caja(g, 0.1, 2.15, 0.14, marco, x, 0.85, -4.85);
    for (const y of [0.9, 1.95, 2.95]) k.caja(g, 9, 0.09, 0.14, marco, 0, y, -4.85);
    k.caja(g, 8.2, 0.1, 0.6, madera, 0, 0.9, -4.35);
    for (const x of [-3.6, -1.2, 1.2, 3.6]) plantar(g, x, 1, -4.3, x < 0 ? 0.9 : 0.65, x < 0 ? '#4d7953' : '#789757');
  }
  // A shallow reflecting pool and a low potting table leave faces clear.
  k.caja(k.grupo, 2.7, 0.3, 1.65, '#bba37a', 0, 0, 0);
  k.caja(k.grupo, 2.45, 0.025, 1.4, new THREE.MeshPhongMaterial({ color: '#6aabb0', emissive: '#6aabb0', emissiveIntensity: 0.25, shininess: 90, specular: '#ffffff' }), 0, 0.3, 0);
  const ondas = [0, 1, 2].map(i => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18 + i * 0.14, 0.012, 4, 24), k.mat('#c5e4cc', 0.35));
    ring.rotation.x = Math.PI / 2; ring.position.set(0.3, 0.34, 0); k.grupo.add(ring); return k.vivo(ring);
  });
  fino(k.cil(k.grupo, 0.17, 0.2, 0.12, '#425e4c', -0.7, 0.32, 0.2, 8));
  fino(k.cil(k.grupo, 0.08, 0.04, 0.12, '#e2b77c', -0.7, 0.42, 0.2, 7));
  k.caja(m.s, 0.8, 0.65, 0.7, '#9e7750', -3.5, 0, 4.1);
  fino(k.cil(m.s, 0.13, 0.12, 0.27, '#6b8d8a', -3.5, 0.65, 4.1));
  const regadera = fino(k.caja(m.s, 0.35, 0.06, 0.06, '#6b8d8a', -3.3, 0.82, 4.1)); regadera.rotation.z = -0.35;
  const mariposa = k.vivo(new THREE.Group()); k.grupo.add(mariposa);
  const alas = [-1, 1].map(lado => { const a = fino(k.caja(mariposa, 0.18, 0.02, 0.22, '#e3b45d', lado * 0.08, 0, 0)); return a; });
  fino(k.caja(mariposa, 0.025, 0.035, 0.2, '#3b513a', 0, 0, 0));
  const lluvia = Array.from({ length: 18 }, (_, i) => k.vivo(fino(k.caja(m.n, 0.012, 0.12, 0.012, k.mat('#e5f4df', 0.5), -4 + (i % 9), 1 + (i % 3) * 0.5, -4.78))));
  const luz = new Luces(k, { dia: ['#eef8d5', '#627350', 1.9], noche: ['#98a8d8', '#3a5a4a', 2.0], sol: { dir: [-7, 10, -5], i: 2.1, luna: 0.45 } });
  // Guirnalda de focos cálidos cruzando el techo: se encienden al atardecer.
  const focos: THREE.MeshLambertMaterial[] = [];
  const guirnalda: { x: number; z: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -3.2 + i * 0.8, z = Math.sin(i * 0.9) * 0.4, y = 2.55 - Math.sin((i / 8) * Math.PI) * 0.35;
    const foco = k.mat('#ffd27a', 1.4);
    focos.push(foco);
    fino(k.cil(k.grupo, 0.05, 0.05, 0.09, foco, x, y, z, 6));
    guirnalda.push({ x, z });
  }
  const guirnaldaLuz = [-2, 0, 2].map(x => luz.practica('#ffcf80', 3.2, x, 2.3, 0, { alcance: 5, deDia: 0, parpadeo: 'vela', emisivos: focos }));
  guirnalda.forEach(({ x, z }) => halo(k, k.grupo, x, 2.45, z, 0.18, '#ffd27a', 0.5, () => guirnaldaLuz[1].f));
  charco(k, k.grupo, 0, 0.32, 0, 2.6, 1.6, '#ffcf80', 0.2, () => guirnaldaLuz[1].f);
  // Polen dorado de día y luciérnagas verdes de noche.
  particulas(k, k.grupo, 24, {
    color: '#ffe9a0', tam: 0.026, vida: 18, brillo: true,
    densidad: h => h.dia,
    pos: (r, u, t, out) => out.set((r[0] - 0.5) * 7.5 + Math.sin(t * 0.3 + r[2] * 8) * 0.3, 0.5 + r[1] * 1.8 + Math.sin(t * 0.5 + r[0] * 9) * 0.15, (r[2] - 0.5) * 7.5 + u * 0.6),
  });
  particulas(k, k.grupo, 16, {
    color: '#a7f070', tam: 0.045, vida: 7, brillo: true,
    densidad: h => h.noche,
    pos: (r, u, t, out) => out.set((r[0] - 0.5) * 8 + Math.sin(t * 0.4 + r[2] * 8) * 0.5, 0.4 + r[1] * 1.6 + Math.sin(t * 0.9 + r[0] * 9) * 0.2, (r[2] - 0.5) * 8 + Math.cos(t * 0.35 + r[1] * 7) * 0.5 + u * 0.2),
  });

  k.cada(({ t, mov, fin, hora }) => {
    const vivo = mov && !fin;
    const fuera = exterior(hora);
    vidrio.color.copy(fuera.horizonte).lerp(fuera.cielo, 0.5);
    vidrio.emissive.copy(vidrio.color);
    vidrio.emissiveIntensity = 0.12 + hora.dia * 0.15;
    hojas.forEach((h, i) => { h.mesh.rotation.z = h.z + (vivo ? Math.sin(t * 1.1 + i * 0.7) * 0.09 : 0); });
    ondas.forEach((o, i) => { o.scale.setScalar(vivo ? 0.65 + ((t * 0.25 + i / 3) % 1) * 0.5 : 1); });
    mariposa.visible = hora.dia > 0.3;
    mariposa.position.set(vivo ? Math.sin(t * 0.33) * 0.7 + 3 : 3, vivo ? 1.6 + Math.sin(t * 0.7) * 0.2 : 1.6, vivo ? Math.cos(t * 0.33) * 0.65 : 0.65);
    alas.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (vivo ? Math.sin(t * 8) * 0.7 : 0.35); });
    lluvia.forEach((gota, i) => { gota.position.y = vivo ? 0.98 + (1 - ((t * 0.32 + i * 0.19) % 1)) * 1.85 : 1.15 + (i % 4) * 0.4; });
  });
  return k.sala('invernadero', '#172b24', asientos);
}
