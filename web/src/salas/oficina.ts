// Oficina: mesa de reuniones con notebooks, pizarra, ventanal con la ciudad, cocina y reloj.
import * as THREE from 'three';
import { Kit, Luces, charco, fino, halo, lugar, mecer, reloj, texturaPiso, vapor, ventana, type Lugar, type Sala } from './comun';

export function oficina(): Sala {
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
  k.caja(k.grupo, 4.9, 0.04, 4.7, k.pulido('#c9a478', 60), 0, 0.82, 0);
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
  vapor(k, k.grupo, -0.4, 1.0, 0.4);
  const hojas: THREE.Mesh[] = [];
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
  for (const d of [-0.12, 0.1, 0]) hojas.push(k.caja(n, 0.3, 1.2 + d, 0.3, '#2f5e3e', 3.9 + d, 0.55, -4.1 - d, d * 5));
  k.caja(n, 0.38, 0.76, 0.34, '#24303f', -4.22, 0, -4.7);
  for (let i = 0; i < 4; i++) fino(k.caja(n, 0.2, 0.022, 0.018, '#141b26', -4.22, 0.16 + i * 0.08, -4.51));
  fino(k.caja(n, 0.05, 0.035, 0.018, '#7a8ba2', -4.22, 0.58, -4.51));
  const ledTorre = fino(k.caja(n, 0.035, 0.035, 0.018, k.mat('#6fd0ff', 1.4), -4.32, 0.58, -4.51));
  fino(k.caja(n, 0.5, 0.26, 0.03, '#7a8ba2', -4.15, 2.42, -4.9));
  for (let i = 0; i < 3; i++) fino(k.caja(n, 0.38, 0.03, 0.018, '#24303f', -4.15, 2.35 + i * 0.07, -4.87));
  // oeste: ventanal con persianas
  const o = m.o;
  ventana(k, o, { x: -4.99, z: 0, giro: Math.PI / 2, base: 0.7, ancho: 4.2, alto: 1.8, marco: '#a7b4c4', paisaje: 'ciudad', haz: 0.9, hojas: [4, 1] });
  // Persiana a medio subir.
  for (let i = 0; i < 4; i++) fino(k.caja(o, 0.12, 0.05, 4.2, '#eef1f3', -4.84, 2.2 + i * 0.075, 0));
  // este: cocina con cafetera
  const e = m.e;
  k.caja(e, 0.8, 0.95, 3.0, '#eef1f3', 4.5, 0, -1.4); k.caja(e, 0.9, 0.06, 3.1, '#3a4a5e', 4.48, 0.95, -1.4);
  k.caja(e, 0.45, 0.6, 0.4, '#24303f', 4.5, 1.01, -2.2); k.caja(e, 0.06, 0.2, 0.2, '#141b26', 4.26, 1.15, -2.2);
  const ledCafe = k.caja(e, 0.04, 0.05, 0.05, k.mat('#e05a5a', 2), 4.26, 1.45, -2.05);
  vapor(k, e, 4.25, 1.2, -2.2);
  k.cil(e, 0.07, 0.06, 0.13, '#fbfaf5', 4.3, 1.01, -2.2, 8);
  fino(k.cil(e, 0.13, 0.15, 0.04, '#7a8ba2', 4.42, 1.01, -0.15, 10));
  fino(k.cil(e, 0.025, 0.025, 0.14, '#55667d', 4.42, 1.05, -0.15, 6));
  fino(k.caja(e, 0.1, 0.12, 0.05, '#55667d', 4.32, 1.16, -0.15));
  const aro = fino(k.cil(e, 0.17, 0.17, 0.045, '#a7b4c4', 4.26, 1.32, -0.15, 12));
  aro.rotation.z = Math.PI / 2; aro.position.set(4.26, 1.34, -0.15);
  const aspas = new THREE.Group();
  aspas.position.set(4.18, 1.34, -0.15); aspas.rotation.x = 0.4;
  e.add(k.vivo(aspas));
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
  reloj(k, e, 4.99, 2.2, 3.0, -Math.PI / 2, 0.3, '#fbfaf5', '#24303f');
  // sur: estantería y planta
  const s = m.s;
  k.caja(s, 2.4, 1.6, 0.45, '#a07a52', -2.4, 0, 4.6);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 8; i++) k.caja(s, 0.2, 0.38, 0.3, ['#2f5180', '#d4682f', '#4c8a54', '#eef1f3'][(i + f) % 4], -3.3 + i * 0.26, 0.1 + f * 0.5, 4.55);
  k.cil(s, 0.3, 0.26, 0.5, '#d4682f', 2.6, 0, 4.3);
  for (const d of [-0.1, 0.12]) hojas.push(k.caja(s, 0.28, 1.0 + d, 0.28, '#4c8a54', 2.6 + d, 0.5, 4.3, d * 4));

  const luz = new Luces(k, { dia: ['#eef6ff', '#55667d', 1.5], noche: ['#a8b4e0', '#4a5464', 1.8], sol: { dir: [-9, 8, 3], i: 1.6 } });
  const techo = luz.practica('#f4f8ff', 3.5, 0, 2.7, 0, { alcance: 8, deDia: 0.35, parpadeo: 'tubo' });
  luz.practica('#d4f3ff', 2, -3.6, 1.6, 0, { alcance: 7, deDia: 0.15 });
  const monitores = pantallas.map((p, i) => luz.practica('#6fd0ff', 0.9, p.position.x, 1.15, p.position.z + (i === 1 ? 0.15 : -0.15), { alcance: 1.8, deDia: 1, parpadeo: 'tubo', emisivos: [p.material as THREE.MeshLambertMaterial], falsa: true }));
  charco(k, k.grupo, 0, 0.87, 0, 4.6, 4.4, '#e8f0ff', 0.12, () => techo.f);
  monitores.forEach((mo, i) => charco(k, k.grupo, mo.luz.position.x, 0.87, mo.luz.position.z + (i === 1 ? -0.25 : 0.25), 0.9, 0.7, '#6fd0ff', 0.25, () => mo.f));
  halo(k, e, 4.26, 1.45, -2.05, 0.12, '#e05a5a', 0.4, () => 1);
  mecer(k, hojas, 0.08, 0.55);

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    (led.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.12 : vivo ? (Math.sin(t * 1.5) > 0 ? 2 : 0.35) : 1.1;
    (ledCafe.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.2 : vivo ? 1.05 + Math.sin(t * 1.4) * 0.45 : 1.5;
    ledsPantalla.forEach((l, i) => { (l.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.12 : vivo ? 1 + Math.sin(t * 1.1 + i * 1.5) * 0.75 : 1.35; });
    (ledTorre.material as THREE.MeshLambertMaterial).emissiveIntensity = fin ? 0.1 : vivo ? 0.65 + Math.sin(t * 1.8) * 0.55 : 1.2;
    aspas.rotation.x = vivo ? (t * 1.6) % (Math.PI * 2) : 0.4;
  });
  return k.sala('oficina', '#141b26', ordenadas);
}
