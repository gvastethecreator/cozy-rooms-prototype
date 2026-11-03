// Biblioteca: mesa redonda de lectura, estanterías en dos paredes, ventanal al jardín y reloj de péndulo.
import * as THREE from 'three';
import { Kit, Luces, charco, circuloDeSillas, fino, halo, particulas, texturaPiso, ventana, type Sala } from './comun';

function libro(k: Kit, padre: THREE.Object3D, x: number, y: number, z: number, color: string, giro = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = giro; padre.add(g);
  fino(k.caja(g, 0.4, 0.07, 0.55, color, 0, 0, 0));
  fino(k.caja(g, 0.34, 0.04, 0.51, '#e6d4ac', 0.02, 0.02, 0));
  fino(k.caja(g, 0.18, 0.008, 0.025, '#dfb960', 0, 0.07, 0));
  return g;
}

export function biblioteca(): Sala {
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
  k.cil(k.grupo, 1.85, 1.85, 0.12, k.pulido('#986c44', 45), 0, 0.76, 0, 32);
  k.cil(k.grupo, 0.28, 0.45, 0.76, madera, 0, 0, 0, 12);
  for (let i = 0; i < 4; i++) libro(k, k.grupo, Math.sin(i * 2) * 1.1, 0.88 + (i % 2) * 0.07, Math.cos(i * 2) * 0.8, ['#8d4641', '#3a5f69', '#5c754d', '#9a743e'][i], i * 0.45);
  const pagina = k.vivo(fino(k.caja(k.grupo, 0.26, 0.012, 0.4, '#f4e5bf', 0.3, 0.9, 0.4)));
  const pantallasLampara: THREE.MeshLambertMaterial[] = [];
  for (const x of [-0.8, 0.8]) {
    fino(k.cil(k.grupo, 0.13, 0.16, 0.035, oro, x, 0.88, 0));
    fino(k.cil(k.grupo, 0.018, 0.018, 0.28, oro, x, 0.915, 0));
    fino(k.caja(k.grupo, 0.4, 0.16, 0.22, k.mat('#447450', 0.35), x, 1.16, 0));
    const foco = k.mat(x < 0 ? '#ffe9a2' : '#ffe9a3', 1.3);
    pantallasLampara.push(foco);
    fino(k.caja(k.grupo, 0.34, 0.025, 0.18, foco, x, 1.14, 0));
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
  // Ventanal de lectura al jardín, con cortinas pesadas.
  ventana(k, m.e, { x: 4.99, z: -1.4, giro: -Math.PI / 2, base: 1.05, ancho: 2.95, alto: 1.75, marco: oro, paisaje: 'jardin', haz: 1.1, hojas: [3, 2], cortinas: '#885b54' });
  k.caja(m.s, 0.7, 2.2, 0.35, madera, 3.5, 0.2, 4.8);
  k.caja(m.s, 0.54, 1.3, 0.06, '#2d2924', 3.5, 0.6, 4.59);
  const pendulo = new THREE.Group(); pendulo.position.set(3.5, 1.65, 4.5); m.s.add(k.vivo(pendulo));
  fino(k.caja(pendulo, 0.025, 0.75, 0.025, oro, 0, -0.75, 0));
  const pesa = fino(k.cil(pendulo, 0.14, 0.14, 0.035, oro, 0, -0.82, 0, 16)); pesa.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) libro(k, m.s, -3.2 + i * 0.8, 0.06, 4.5, colores[i], i * 0.2);
  const luz = new Luces(k, { dia: ['#fff0cf', '#49392e', 1.45], noche: ['#b8a8c8', '#5a4838', 2.0], sol: { dir: [8, 7, -2], i: 2.3 } });
  const lamparas = [-0.8, 0.8].map((x, i) => luz.practica('#ffd98a', 3.6, x, 1.05, 0, { alcance: 4.5, deDia: 0.25, emisivos: [pantallasLampara[i]] }));
  lamparas.forEach(l => charco(k, k.grupo, l.luz.position.x, 0.89, 0, 1.6, 1.6, '#ffd98a', 0.3, () => l.f));
  lamparas.forEach(l => halo(k, k.grupo, l.luz.position.x, 1.12, 0, 0.3, '#ffe9a2', 0.3, () => l.f));
  // Polvo que flota en toda la sala, más visible con el sol.
  particulas(k, k.grupo, 26, {
    color: '#e6cd8b', tam: 0.028, vida: 16, brillo: true,
    densidad: h => 0.35 + h.dia * 0.65,
    pos: (r, u, t, out) => out.set((r[0] - 0.5) * 7 + Math.sin(t * 0.21 + r[2] * 7) * 0.25, 0.6 + ((r[1] + u * 0.4) % 1) * 2, (r[2] - 0.5) * 7 + Math.cos(t * 0.17 + r[0] * 6) * 0.25),
  });

  k.cada(({ t, mov, fin }) => {
    const vivo = mov && !fin;
    pendulo.rotation.z = vivo ? Math.sin(t * 1.7) * 0.22 : 0;
    pagina.rotation.z = vivo ? Math.sin(t * 0.8) * 0.06 : 0;
  });
  return k.sala('biblioteca', '#151b16', asientos);
}
