// Sala de estar: la sala de referencia. Chimenea (con el gato, que se deja acariciar) y una tele de tubo con
// consola para dos al oeste, sofá y ventana al norte, galería, lámpara y una guitarra al este, puerta, segunda
// ventana y una cocina chica debajo al sur. En el sofá queda lugar entre los almohadones: alguien puede ir a
// sentarse un rato al lado de otro. Cada pared se arma en su propio marco local (cara interna en
// z = -5, la sala hacia +z), así el mismo código sirve para las cuatro y todo lo alto se baja con su pared.
import * as THREE from 'three';
import {
  ALTO, Kit, Luces, azar, charco, fino, halo, llamas, lugar, mecer, particulas, pecera, reloj, textura, vapor, ventana,
  type Sala,
} from './comun';
import { GIROS, detallesEnAsientos, marcoDe, pantalla } from './piezas';

const MADERA = '#8e5a3a', MADERA_OSC = '#6b3f2c', MADERA_CLARA = '#b07a4c', CREMA = '#f0d9b5', VINO = '#8f3340', MOSTAZA = '#c9932f';
const VERDE = '#3f6b55', VERDE_OSC = '#2f4a3f', VERDE_CLARO = '#6c9a72', AZUL = '#46608a', ROJO = '#c4584f', NOCHE = '#2a1c26';
const LOMOS = [ROJO, AZUL, MOSTAZA, VERDE_CLARO, CREMA, VINO, '#5c754d', '#8a6a9a'];

export function salaDeEstar(): Sala {
  const k = new Kit();
  const r = azar(1907);

  // ---------------------------------------------------------------- piso, paredes y alfombra

  // Tablas lustradas de largo y tono variable, con vetas y algún nudo.
  k.piso(textura(128, 128, g => {
    const rr = azar(41);
    for (let f = 0; f < 32; f++) {
      let x = -Math.floor(rr() * 30);
      while (x < 128) {
        const largo = 22 + Math.floor(rr() * 30);
        g.fillStyle = ['#8e5a3a', '#7e4f33', '#9a6440', '#86553a', '#a06a44'][Math.floor(rr() * 5)];
        g.fillRect(x, f * 4, largo, 4);
        g.fillStyle = 'rgba(70,36,22,0.35)'; g.fillRect(x + 2, f * 4 + 1 + Math.floor(rr() * 2), largo - 4, 1);
        if (rr() < 0.18) { g.fillStyle = '#5e3a28'; g.fillRect(x + 5 + Math.floor(rr() * (largo - 10)), f * 4 + 1, 2, 2); }
        g.fillStyle = '#4e2e20'; g.fillRect(x, f * 4, 1, 4);
        x += largo;
      }
      g.fillStyle = '#4e2e20'; g.fillRect(0, f * 4 + 3, 128, 1);
    }
  }), '#3a2219', 24);
  const m = k.muros('#5e3d2c', '#3e2620');
  const paredes = { n: marcoDe(m.n, GIROS.n), e: marcoDe(m.e, GIROS.e), s: marcoDe(m.s, GIROS.s), o: marcoDe(m.o, GIROS.o) };

  // Empapelado a rayas sobre un friso de madera con molduras, en las cuatro paredes.
  const papel = new THREE.MeshLambertMaterial({ map: textura(16, 16, g => {
    g.fillStyle = '#b4876a'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#a77a5e'; g.fillRect(0, 0, 3, 16); g.fillRect(8, 0, 1, 16);
    g.fillStyle = '#c89a78'; for (let y = 2; y < 16; y += 7) g.fillRect(12, y, 2, 2);
  }, [20, 4]) });
  for (const lado of Object.values(paredes)) {
    const p = fino(k.caja(lado, 10, ALTO - 1.08, 0.02, papel, 0, 1.08, -4.99));
    p.receiveShadow = true;
    k.caja(lado, 10, 0.06, 0.06, MADERA_OSC, 0, 1.0, -4.97);
    for (let x = -4.6; x < 4.7; x += 0.92) fino(k.caja(lado, 0.6, 0.62, 0.025, '#664232', x + 0.46, 0.28, -4.98));
  }

  // Alfombra con guarda, medallón y flecos.
  const alfombra = new THREE.MeshLambertMaterial({ map: textura(66, 60, g => {
    g.fillStyle = '#8f3340'; g.fillRect(0, 0, 66, 60);
    g.fillStyle = '#c4584f'; g.fillRect(3, 3, 60, 54);
    g.fillStyle = '#8f3340'; g.fillRect(6, 6, 54, 48);
    g.fillStyle = '#e0b070'; for (let i = 4; i < 62; i += 4) { g.fillRect(i, 4, 2, 1); g.fillRect(i, 55, 2, 1); }
    for (let i = 4; i < 56; i += 4) { g.fillRect(4, i, 1, 2); g.fillRect(61, i, 1, 2); }
    g.fillStyle = '#5c1f2b'; g.beginPath(); g.ellipse(33, 30, 14, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e0b070'; g.beginPath(); g.ellipse(33, 30, 8, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#46608a'; g.beginPath(); g.ellipse(33, 30, 4, 3, 0, 0, Math.PI * 2); g.fill();
    for (const [x, y] of [[13, 12], [53, 12], [13, 48], [53, 48]]) { g.fillStyle = '#e0b070'; g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 1, y - 3, 2, 6); }
  }) });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.03, 6.0), [k.mat('#5c1f2b'), k.mat('#5c1f2b'), alfombra, k.mat('#5c1f2b'), k.mat('#5c1f2b'), k.mat('#5c1f2b')]);
  rug.position.set(0, 0.015, 0.1); rug.receiveShadow = true; k.grupo.add(rug);
  for (let x = -3.2; x <= 3.2; x += 0.16) for (const z of [-2.93, 3.13]) fino(k.caja(k.grupo, 0.05, 0.012, 0.12, CREMA, x, 0, z));

  // ---------------------------------------------------------------- muebles del centro

  // Mesa ratona lustrada con estante bajo.
  k.caja(k.grupo, 2.1, 0.08, 1.1, k.pulido('#7a4a30', 55), 0, 0.4, 0);
  k.caja(k.grupo, 2.18, 0.04, 1.18, MADERA_OSC, 0, 0.36, 0);
  for (const [x, z] of [[-0.95, -0.47], [0.95, -0.47], [-0.95, 0.47], [0.95, 0.47]]) k.caja(k.grupo, 0.09, 0.36, 0.09, MADERA_OSC, x, 0, z);
  k.caja(k.grupo, 1.9, 0.03, 0.95, MADERA, 0, 0.1, 0);
  for (const [x, c, ry] of [[-0.55, AZUL, 0.1], [-0.52, MOSTAZA, -0.15], [0.5, ROJO, 0.2]] as const) fino(k.caja(k.grupo, 0.42, 0.04, 0.3, c, x, 0.13 + (x < 0 && c === MOSTAZA ? 0.04 : 0), 0.05, ry));
  fino(k.cil(k.grupo, 0.17, 0.12, 0.12, '#b07a4c', 0.15, 0.13, -0.1, 10));
  // Tetera con vapor, dos tazas, galletas, vela en frasco, libros y una suculenta.
  const y0 = 0.48;
  const tetera = new THREE.Group(); tetera.position.set(-0.45, y0, 0.12); k.grupo.add(tetera);
  k.cil(tetera, 0.14, 0.12, 0.17, '#fff3d6', 0, 0, 0, 12);
  fino(k.cil(tetera, 0.08, 0.1, 0.04, '#fff3d6', 0, 0.17, 0, 10));
  fino(k.cil(tetera, 0.025, 0.025, 0.04, ROJO, 0, 0.21, 0, 6));
  const pico = fino(k.caja(tetera, 0.14, 0.04, 0.045, '#fff3d6', 0.16, 0.09, 0)); pico.rotation.z = 0.6;
  const asa = fino(k.caja(tetera, 0.04, 0.13, 0.03, '#fff3d6', -0.16, 0.04, 0));
  asa.rotation.z = 0.15;
  fino(k.cil(tetera, 0.141, 0.121, 0.035, ROJO, 0, 0.07, 0, 12));
  vapor(k, k.grupo, -0.25, 0.62, 0.12, 5);
  for (const [x, z, c] of [[0.1, 0.3, AZUL], [-0.15, -0.3, VERDE_CLARO]] as const) {
    fino(k.cil(k.grupo, 0.1, 0.1, 0.015, '#fff3d6', x, y0, z, 10));
    fino(k.cil(k.grupo, 0.055, 0.045, 0.09, c, x, y0 + 0.015, z, 10));
    fino(k.cil(k.grupo, 0.048, 0.048, 0.006, '#7a4a28', x, y0 + 0.1, z, 10));
    fino(k.caja(k.grupo, 0.025, 0.05, 0.018, c, x + 0.065, y0 + 0.04, z));
    vapor(k, k.grupo, x, y0 + 0.12, z, 3);
  }
  fino(k.cil(k.grupo, 0.17, 0.17, 0.02, CREMA, 0.68, y0, 0.22, 12));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    fino(k.cil(k.grupo, 0.045, 0.045, 0.02, i % 2 ? '#c9932f' : '#a06a3a', 0.68 + Math.sin(a) * 0.08, y0 + 0.02 + (i === 4 ? 0.02 : 0), 0.22 + Math.cos(a) * 0.07, 8));
  }
  fino(k.cil(k.grupo, 0.07, 0.07, 0.11, k.mat('#e6c48a', 0.15), 0.55, y0, -0.25, 10));
  const llamaMesa = k.mat('#ffb050', 1.8);
  const llamaFrasco = fino(k.caja(k.grupo, 0.03, 0.06, 0.03, llamaMesa, 0.55, y0 + 0.1, -0.25));
  llamas(k, [llamaFrasco], 0.06, 11);
  for (const [i, c] of [AZUL, MOSTAZA, VINO].entries()) fino(k.caja(k.grupo, 0.32 - i * 0.03, 0.045, 0.22, c, -0.75, y0 + i * 0.045, -0.22, 0.15 - i * 0.2));
  fino(k.cil(k.grupo, 0.06, 0.05, 0.07, '#d6b48e', 0.88, y0, -0.3, 8));
  const suculenta = [0, 1, 2, 3].map(i => fino(k.caja(k.grupo, 0.035, 0.07, 0.035, VERDE_CLARO, 0.88 + Math.sin(i * 1.6) * 0.025, y0 + 0.06, -0.3 + Math.cos(i * 1.6) * 0.025, i)));
  mecer(k, suculenta, 0.05, 0.9);

  // Sofá al norte: base, respaldo de tres almohadones, brazos, cojines y una manta sobre el brazo.
  k.caja(k.grupo, 6.8, 0.36, 1.1, VERDE_OSC, 0, 0.1, -3.33);
  for (const x of [-3.3, 3.3]) for (const z of [-3.8, -2.86]) k.caja(k.grupo, 0.1, 0.1, 0.1, NOCHE, x, 0, z);
  k.caja(k.grupo, 6.8, 0.68, 0.3, VERDE, 0, 0.42, -3.78);
  for (const x of [-2.3, 0, 2.3]) {
    k.caja(k.grupo, 2.18, 0.12, 0.88, VERDE_CLARO, x, 0.46, -3.2);
    k.caja(k.grupo, 2.1, 0.5, 0.16, VERDE_CLARO, x, 0.58, -3.6, 0).rotation.x = -0.12;
  }
  for (const lado of [-1, 1]) k.caja(k.grupo, 0.34, 0.74, 1.12, VERDE, lado * 3.57, 0.1, -3.33);
  // Entre los almohadones, lugar para sentarse un rato al lado de otro (no son plazas).
  for (const x of [-1.15, 1.15]) k.extras.push(lugar(x, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43));
  for (const lado of [-1, 1] as const) {
    fino(k.caja(k.grupo, 0.36, 0.34, 0.12, lado < 0 ? MOSTAZA : ROJO, lado * 3.15, 0.6, -3.48, lado * 0.25)).rotation.x = -0.25;
    fino(k.caja(k.grupo, 0.28, 0.28, 0.1, CREMA, lado * 2.95, 0.58, -3.42, -lado * 0.3)).rotation.x = -0.2;
  }
  const manta = new THREE.MeshLambertMaterial({ map: textura(8, 8, g => { g.fillStyle = '#d8c09a'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#8f3340'; g.fillRect(0, 2, 8, 1); g.fillRect(0, 5, 8, 1); g.fillRect(2, 0, 1, 8); g.fillRect(5, 0, 1, 8); }) });
  k.caja(k.grupo, 0.4, 0.05, 1.0, manta, 3.57, 0.84, -3.3);
  k.caja(k.grupo, 0.05, 0.5, 0.9, manta, 3.76, 0.36, -3.3);

  // Sillones al este y al oeste con cojín y almohadón. Respaldo y brazos bajos y redondeados (un rollo arriba): desde
  // la vista de atrás, uno alto tapaba a quien estaba sentado y solo se le veía la cabeza.
  const rollo = (largo: number, radio: number, x: number, y: number, z: number, eje: 'x' | 'z') => {
    const c = k.cil(k.grupo, radio, radio, largo, '#5c1f2b', 0, 0, 0, 10);
    c.rotation[eje === 'x' ? 'z' : 'x'] = Math.PI / 2; c.position.set(x, y, z);
  };
  for (const lado of [-1, 1]) {
    const x = lado * 3.2;
    k.caja(k.grupo, 1.05, 0.38, 1.05, VINO, x, 0.1, 0);
    k.caja(k.grupo, 0.2, 0.52, 1.05, '#5c1f2b', x + lado * 0.45, 0.28, 0);
    rollo(1.05, 0.1, x + lado * 0.45, 0.8, 0, 'z');
    for (const z of [-0.55, 0.55]) {
      k.caja(k.grupo, 1.05, 0.48, 0.22, '#5c1f2b', x, 0.1, z);
      rollo(1.05, 0.11, x, 0.58, z, 'x');
    }
    for (const z of [-0.45, 0.45]) for (const dx of [-0.42, 0.42]) k.caja(k.grupo, 0.08, 0.1, 0.08, NOCHE, x + dx, 0, z);
    k.caja(k.grupo, 0.8, 0.12, 0.86, ROJO, x, 0.48, 0);
    fino(k.caja(k.grupo, 0.12, 0.3, 0.32, lado < 0 ? MOSTAZA : CREMA, x + lado * 0.3, 0.6, lado * 0.26, 0.2)).rotation.z = lado * 0.25;
  }
  // Pufs al sur, capitoneados: cuerpo de tela con trama, cordón en los dos bordes, tapa abombada y botones hundidos
  // (lisos parecían tachos).
  const tela = (base: string, hilo: string) => new THREE.MeshLambertMaterial({ map: textura(8, 8, g => {
    g.fillStyle = base; g.fillRect(0, 0, 8, 8);
    g.fillStyle = hilo; for (let i = 0; i < 8; i += 2) g.fillRect(i, 0, 1, 8);
    g.fillStyle = 'rgba(60,30,10,0.06)'; for (let j = 1; j < 8; j += 4) g.fillRect(0, j, 8, 1);
  }, [8, 3]) });
  const telaPuf = tela(MOSTAZA, '#cf9a38'), tapaPuf = tela('#e0aa40', '#e6b44e');
  const cordon = k.mat('#9a6a22'), boton = k.mat('#7a4e18');
  const domo = new THREE.SphereGeometry(0.4, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const x of [-2.3, 0, 2.3]) {
    k.cil(k.grupo, 0.4, 0.42, 0.37, telaPuf, x, 0.02, 3.2, 16);
    for (const [r, y] of [[0.42, 0.05], [0.402, 0.39]] as const) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 5, 20), cordon);
      c.rotation.x = Math.PI / 2; c.position.set(x, y, 3.2); k.grupo.add(fino(c));
    }
    const tapa = new THREE.Mesh(domo, tapaPuf); tapa.scale.y = 0.22; tapa.position.set(x, 0.39, 3.2); tapa.receiveShadow = true; k.grupo.add(tapa);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI / 2 + 0.4, d = i < 4 ? 0.21 : 0;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), boton);
      b.scale.y = 0.6; b.position.set(x + Math.sin(a) * d, 0.39 + 0.088 * Math.sqrt(1 - (d / 0.4) ** 2) - 0.004, 3.2 + Math.cos(a) * d); k.grupo.add(fino(b));
    }
  }
  // Mesas auxiliares a los lados del sofá: lámpara al oeste, libros y taza al este.
  for (const lado of [-1, 1]) {
    k.cil(k.grupo, 0.3, 0.3, 0.04, k.pulido(MADERA, 45), lado * 4.3, 0.52, -3.5, 14);
    k.cil(k.grupo, 0.04, 0.06, 0.52, MADERA_OSC, lado * 4.3, 0, -3.5, 6);
    k.cil(k.grupo, 0.2, 0.22, 0.03, MADERA_OSC, lado * 4.3, 0, -3.5, 10);
  }
  k.cil(k.grupo, 0.1, 0.12, 0.2, '#46608a', -4.3, 0.56, -3.5, 10);
  k.cil(k.grupo, 0.015, 0.015, 0.25, '#c9932f', -4.3, 0.76, -3.5, 6);
  const pantallaMesa = k.mat('#ffd9a0', 1.1);
  fino(k.cil(k.grupo, 0.13, 0.2, 0.22, pantallaMesa, -4.3, 0.95, -3.5, 12));
  for (const [i, c] of [ROJO, CREMA].entries()) fino(k.caja(k.grupo, 0.3, 0.06, 0.22, c, 4.28, 0.56 + i * 0.06, -3.52, 0.3 - i * 0.5));
  fino(k.cil(k.grupo, 0.05, 0.045, 0.09, MOSTAZA, 4.4, 0.68, -3.42, 8));

  // Gato dormido en un almohadón junto a la chimenea: respira y mueve la cola.
  k.cil(k.grupo, 0.42, 0.44, 0.1, VERDE, -3.75, 0, 1.75, 14);
  const gato = k.vivo(new THREE.Group()); gato.position.set(-3.75, 0.1, 1.75); gato.rotation.y = 0.6; k.grupo.add(gato);
  const cuerpo = k.cil(gato, 0.2, 0.22, 0.17, '#e0823c', 0, 0, 0, 12);
  cuerpo.scale.z = 0.8;
  const cabeza = new THREE.Group(); cabeza.position.set(0.17, 0.1, 0.08); gato.add(cabeza);
  k.caja(cabeza, 0.15, 0.12, 0.14, '#e0823c', 0, -0.06, 0);
  for (const dz of [-0.04, 0.04]) fino(k.caja(cabeza, 0.03, 0.05, 0.03, '#c86a2c', 0.01, 0.06, dz));
  fino(k.caja(cabeza, 0.02, 0.012, 0.09, NOCHE, 0.075, -0.01, 0));
  for (let i = 0; i < 3; i++) fino(k.caja(gato, 0.05, 0.172, 0.02, '#c86a2c', -0.1 + i * 0.07, 0, 0.17 - i * 0.02));
  const cola = new THREE.Group(); cola.position.set(-0.16, 0.03, 0.08); gato.add(cola);
  fino(k.caja(cola, 0.06, 0.05, 0.28, '#e0823c', 0, 0, 0.12)).rotation.y = -0.3;
  fino(k.caja(cola, 0.06, 0.05, 0.08, '#fff3d6', 0.05, 0, 0.27));
  // Se lo puede acariciar: levanta la cabeza, ronronea (el cuerpo vibra), la cola se arquea y suben corazoncitos.
  const mimos = k.punto(k.grupo, -3.75, 1.75, 'acariciar');
  const corazones = particulas(k, k.grupo, 5, {
    color: '#ff8ab0', tam: 0.045, vida: 1.6, brillo: true,
    pos: (q, u, t, out) => out.set(-3.62 + (q[0] - 0.5) * 0.2 + Math.sin(t * 2 + q[1] * 6) * 0.04, 0.42 + u * 0.5, 1.82 + (q[2] - 0.5) * 0.2),
  });
  let mimado = 0;
  k.cada(({ t, dt, mov, fin }) => {
    const vivo = mov && !fin;
    mimado += ((vivo && mimos.uso ? 1 : 0) - mimado) * Math.min(1, dt * 3);
    const resp = vivo ? Math.sin(t * 1.5) : 0, ron = vivo ? Math.sin(t * 40) * 0.012 * mimado : 0;
    cuerpo.scale.y = 1 + resp * 0.06 + ron;
    cabeza.position.y = 0.1 + resp * 0.006 + 0.04 * mimado;
    cola.rotation.y = vivo ? Math.sin(t * (0.7 + mimado * 2.3)) * (0.25 + mimado * 0.2) + Math.sin(t * 1.9) * 0.08 : 0;
    cabeza.rotation.z = mimado > 0.1 ? 0.3 * mimado : vivo && Math.sin(t * 0.23) > 0.92 ? 0.15 : 0; // levanta la cabeza un momento
    corazones.visible = mimado > 0.5;
  });

  // ---------------------------------------------------------------- oeste: chimenea

  const o = paredes.o;
  const ladrillo = new THREE.MeshLambertMaterial({ map: textura(16, 32, g => {
    g.fillStyle = '#6a3a30'; g.fillRect(0, 0, 16, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 16; x += 8) {
      g.fillStyle = ['#8a4a3a', '#7d4434', '#94553f'][(x + y) % 3 === 0 ? 0 : (x + y) % 3]; g.fillRect(x + 1, y + 1, 7, 3);
    }
  }, [2, 6]) });
  k.caja(o, 1.7, ALTO, 0.6, ladrillo, 0, 0, -4.7);
  k.caja(o, 2.5, 1.42, 0.8, '#b8957a', 0, 0, -4.6);
  k.caja(o, 2.75, 0.12, 1.0, MADERA_OSC, 0, 1.42, -4.55);
  k.caja(o, 2.6, 0.04, 0.9, MADERA, 0, 1.54, -4.55);
  // Boca: hueco oscuro con laterales, para que el fuego se vea adentro.
  const hollin = '#170f17';
  k.caja(o, 1.3, 0.96, 0.05, hollin, 0, 0.12, -4.2);
  k.punto(o, 0, -4.2, 'calentarse');
  for (const x of [-0.68, 0.68]) k.caja(o, 0.08, 0.96, 0.42, '#2a1a1a', x, 0.12, -4.0);
  k.caja(o, 1.44, 0.14, 0.44, '#8a6e5a', 0, 1.06, -3.99);
  k.caja(o, 2.7, 0.12, 0.7, '#8a6e5a', 0, 0, -3.95);
  // Leños, morillos, brasas y llamas.
  for (const [x, z, rz, c] of [[-0.05, -4.0, 0.15, '#4a2c23'], [0.1, -3.92, -0.25, MADERA_OSC]] as const) {
    const t = fino(k.cil(o, 0.07, 0.065, 0.62, c, x, 0.2, z, 7)); t.rotation.z = Math.PI / 2 + rz; t.position.y = 0.24;
  }
  for (const x of [-0.32, 0.32]) fino(k.caja(o, 0.04, 0.16, 0.3, NOCHE, x, 0.12, -3.95));
  const brasaA = k.mat('#ff9a3c', 1.65), brasaB = k.mat('#e0522c', 1.5);
  for (let i = 0; i < 9; i++) fino(k.caja(o, 0.07, 0.04, 0.06, i % 2 ? brasaA : brasaB, -0.4 + i * 0.1, 0.12, -3.95 + Math.sin(i * 2.3) * 0.08));
  const fuegos = ['#e0522c', '#ff9a3c', '#ffd36b', '#ff9a3c', '#e0522c'].map((c, i) =>
    fino(k.caja(o, 0.13, 0.45, 0.1, k.mat(c, 1.5), -0.36 + i * 0.18, 0.24, -4.02 + (i % 2) * 0.05)));
  llamas(k, fuegos, 0.45, 7);
  // Chispas que suben y humo que se pierde en el tiro.
  particulas(k, o, 10, {
    color: '#ffb050', tam: 0.03, vida: 1.6, brillo: true,
    pos: (q, u, t, out) => out.set((q[0] - 0.5) * 0.7 + Math.sin(t * 3 + q[2] * 9) * 0.04, 0.3 + u * 0.75, -4.0 + (q[1] - 0.5) * 0.12),
  });
  // Repisa: reloj, velas, jarrón con flores, fotos y un espejo arriba.
  reloj(k, o, 0, 1.75, -4.62, 0, 0.16, CREMA, MADERA_OSC);
  const llamaVela = k.mat('#ff9a3c', 1.7);
  const velas = [-1.05, -0.8, 0.95].map((x, i) => {
    const alto = [0.22, 0.14, 0.18][i];
    fino(k.cil(o, 0.05, 0.06, 0.03, '#c9932f', x, 1.58, -4.5, 8));
    fino(k.cil(o, 0.032, 0.032, alto, '#fff3d6', x, 1.61, -4.5, 8));
    return fino(k.caja(o, 0.03, 0.06, 0.03, llamaVela, x, 1.61 + alto + 0.01, -4.5));
  });
  llamas(k, velas, 0.06, 9);
  fino(k.cil(o, 0.07, 0.05, 0.2, AZUL, 0.55, 1.58, -4.55, 8));
  const flores = [0, 1, 2, 3, 4].map(i => {
    const tallo = new THREE.Group(); tallo.position.set(0.55 + Math.sin(i * 1.3) * 0.04, 1.78, -4.55 + Math.cos(i * 1.3) * 0.04); tallo.rotation.z = (i - 2) * 0.18; o.add(tallo);
    fino(k.caja(tallo, 0.015, 0.22, 0.015, '#5c754d', 0, 0, 0));
    fino(k.caja(tallo, 0.06, 0.05, 0.06, [ROJO, '#ffd36b', CREMA, ROJO, '#e8a0c0'][i], 0, 0.22, 0));
    return tallo;
  });
  mecer(k, flores, 0.04, 0.6);
  fino(k.caja(o, 0.2, 0.26, 0.03, MADERA_CLARA, 0.25, 1.58, -4.72, 0)).rotation.x = -0.12;
  fino(k.caja(o, 0.15, 0.2, 0.031, '#9fb7d8', 0.25, 1.61, -4.71, 0)).rotation.x = -0.12;
  // Espejo redondo sobre la repisa: refleja un poco de la luz de la sala.
  const marcoEspejo = k.cil(o, 0.42, 0.42, 0.05, '#c9932f', 0, 0, 0, 20); marcoEspejo.rotation.x = Math.PI / 2; marcoEspejo.position.set(0, 2.25, -4.38);
  const espejo = fino(k.cil(o, 0.36, 0.36, 0.055, new THREE.MeshPhongMaterial({ color: '#8a9ab0', shininess: 120, specular: '#ffffff' }), 0, 0, 0, 20)); espejo.rotation.x = Math.PI / 2; espejo.position.set(0, 2.25, -4.37);
  // Leñero, atizadores y la luz del fuego en el piso.
  k.cil(o, 0.22, 0.2, 0.3, '#7a5a3a', 1.75, 0, -4.55, 10);
  for (const [dx, rz] of [[-0.06, 0.5], [0.05, -0.35], [0.0, 0.15], [0.08, 0.6]] as const) {
    const leno = fino(k.cil(o, 0.045, 0.045, 0.3, '#5a3426', 1.75 + dx, 0.3, -4.55 + dx, 6)); leno.rotation.z = rz; leno.position.y = 0.38;
  }
  for (const [i, dx] of [-0.08, 0, 0.08].entries()) {
    const hierro = fino(k.caja(o, 0.025, 0.75, 0.025, NOCHE, -1.6 + dx, 0.12, -4.45)); hierro.rotation.z = (i - 1) * 0.1;
  }
  fino(k.caja(o, 0.24, 0.1, 0.1, NOCHE, -1.6, 0.06, -4.45));

  // Tele de tubo con consola en la esquina suroeste, para dos: mueble bajo con cajones, la consola con su luz, dos
  // joysticks con cable (desaparecen del mueble cuando alguien los agarra) y la pantalla: portada que titila sola
  // y, con dos jugando, un partido de paletas.
  const TX = -3.0, TZ = -4.62;
  const consola = k.pareja(o, 'mando', [TX + 0.42, -3.72], [TX - 0.42, -3.72], [TX, TZ]);
  const tele = new THREE.Group(); o.add(tele);
  k.caja(tele, 0.95, 0.48, 0.42, MADERA_OSC, TX, 0, TZ);
  k.caja(tele, 1.0, 0.04, 0.46, k.pulido(MADERA, 50), TX, 0.48, TZ);
  for (const dx of [-0.23, 0.23]) { fino(k.caja(tele, 0.4, 0.3, 0.02, MADERA, TX + dx, 0.1, TZ + 0.21)); fino(k.caja(tele, 0.08, 0.025, 0.03, '#c9932f', TX + dx, 0.3, TZ + 0.225)); }
  k.caja(tele, 0.7, 0.56, 0.42, MADERA, TX, 0.52, TZ - 0.02);
  k.caja(tele, 0.7, 0.56, 0.03, CREMA, TX, 0.52, TZ + 0.2);
  for (const sx of [-1, 1]) fino(k.caja(tele, 0.012, 0.3, 0.012, '#c8c8d0', TX + sx * 0.08, 1.08, TZ - 0.05)).rotation.z = -sx * 0.45;
  for (const y of [0.88, 0.8]) fino(k.cil(tele, 0.022, 0.022, 0.02, '#c8c8d0', TX + 0.29, y, TZ + 0.215, 8)).rotation.x = Math.PI / 2;
  const lienzoTele = document.createElement('canvas'); lienzoTele.width = 32; lienzoTele.height = 24;
  const texTele = new THREE.CanvasTexture(lienzoTele);
  texTele.magFilter = texTele.minFilter = THREE.NearestFilter; texTele.colorSpace = THREE.SRGBColorSpace; texTele.generateMipmaps = false;
  const imagen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), pantalla(texTele));
  imagen.position.set(TX - 0.05, 0.8, TZ + 0.217); tele.add(imagen);
  const pintarTele = (t: number, jugando: boolean) => {
    const g = lienzoTele.getContext('2d')!;
    g.fillStyle = '#10142c'; g.fillRect(0, 0, 32, 24);
    if (jugando) {
      const tri = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
      const bx = 3 + tri(t * 0.7) * 25, by = 2 + tri(t * 1.1) * 19;
      g.fillStyle = '#566c86'; for (let y = 1; y < 24; y += 3) g.fillRect(16, y, 1, 2);
      g.fillStyle = '#ff5aa0'; g.fillRect(1, Math.round(THREE.MathUtils.clamp(by - 3, 0, 18)), 2, 6);
      g.fillStyle = '#73eff7'; g.fillRect(29, Math.round(THREE.MathUtils.clamp(by - 3 + Math.sin(t * 2.3) * 3, 0, 18)), 2, 6);
      g.fillStyle = '#f4f4f4'; g.fillRect(Math.round(bx), Math.round(by), 2, 2);
      g.fillStyle = '#ffcd75'; g.fillRect(10, 1, 2, 3); g.fillRect(20, 1, 2, 3);
    } else {
      g.fillStyle = '#ff5aa0'; g.fillRect(6, 5, 20, 4); g.fillStyle = '#73eff7'; g.fillRect(9, 10, 14, 3);
      if (Math.floor(t * 1.5) % 2) { g.fillStyle = '#f4f4f4'; g.fillRect(10, 17, 12, 2); }
    }
    texTele.needsUpdate = true;
  };
  k.caja(tele, 0.28, 0.06, 0.2, '#c8c8d0', TX + 0.05, 0.38, TZ + 0.02);
  const ledConsola = k.mat('#ff4a4a', 1.0);
  fino(k.caja(tele, 0.03, 0.015, 0.01, ledConsola, TX - 0.05, 0.4, TZ + 0.125));
  const joysticks = k.vivo(new THREE.Group()); tele.add(joysticks);
  for (const [dx, c] of [[0.36, '#ff5aa0'], [-0.36, '#5ee8f0']] as const) {
    fino(k.caja(joysticks, 0.14, 0.035, 0.07, '#2c2c3a', TX + dx, 0.52, TZ + 0.1, dx));
    fino(k.caja(joysticks, 0.03, 0.012, 0.025, c, TX + dx + 0.03, 0.555, TZ + 0.1, dx));
  }
  k.fundir(joysticks);
  halo(k, tele, TX - 0.05, 0.8, TZ + 0.4, 0.5, '#a0c8ff', 0.4, () => (consola[0].uso ? 1 : 0.55));
  charco(k, tele, TX, 0.012, TZ + 0.9, 1.4, 1.1, '#a0c8ff', 0.22, () => (consola[0].uso ? 1 : 0.5));
  let pasoTele = -1;
  k.cada(({ t, mov, fin }) => {
    const jugando = mov && !fin && consola[0].uso + consola[1].uso > 0, paso = mov && !fin ? Math.floor(t * 10) : 0;
    joysticks.visible = !jugando;
    ledConsola.emissiveIntensity = jugando ? 1.2 : 0.3;
    if (paso !== pasoTele) { pasoTele = paso; pintarTele(paso / 10, jugando); }
  });

  // ---------------------------------------------------------------- norte: ventana, estantería y reloj

  const n = paredes.n;
  ventana(k, n, { x: -1.3, z: -4.99, giro: 0, base: 1.2, ancho: 2.4, alto: 1.45, marco: '#e8dcc4', paisaje: 'colinas', haz: 1.55, cortinas: VINO, hojas: [3, 2] });
  for (const [x, c] of [[-2.15, ROJO], [-0.5, '#e8a0c0']] as const) {
    fino(k.cil(n, 0.07, 0.055, 0.1, MADERA_CLARA, x, 1.2, -4.85, 8));
    const hojasMaceta = [0, 1, 2].map(i => fino(k.caja(n, 0.05, 0.12, 0.03, VERDE_CLARO, x + (i - 1) * 0.04, 1.3, -4.85, i)));
    fino(k.caja(n, 0.05, 0.05, 0.05, c, x, 1.42, -4.85));
    mecer(k, hojasMaceta, 0.06, 0.8);
  }
  // Estantería alta con libros, objetos y una planta colgante.
  k.caja(n, 1.9, 2.5, 0.45, MADERA_OSC, 2.9, 0, -4.72);
  k.caja(n, 1.74, 2.36, 0.02, '#4a2c23', 2.9, 0.07, -4.48);
  for (let f = 0; f < 5; f++) {
    k.caja(n, 1.76, 0.05, 0.42, MADERA, 2.9, 0.12 + f * 0.5, -4.7);
    if (f === 4) continue;
    let x = 2.08;
    while (x < 3.62) {
      const w = 0.07 + r() * 0.07, h = 0.26 + r() * 0.14;
      if (r() < 0.12 && x < 3.4) { // hueco con un objeto
        const c = [MOSTAZA, AZUL, '#fff3d6'][Math.floor(r() * 3)];
        fino(k.cil(n, 0.07, 0.06, 0.16, c, x + 0.1, 0.17 + f * 0.5, -4.6, 8));
        x += 0.24; continue;
      }
      const libro = fino(k.caja(n, w, h, 0.3, LOMOS[Math.floor(r() * LOMOS.length)], x + w / 2, 0.17 + f * 0.5, -4.62));
      if (r() < 0.08) { libro.rotation.z = 0.22; libro.position.x += 0.04; }
      x += w + 0.012;
    }
  }
  k.cil(n, 0.12, 0.1, 0.16, '#b07a4c', 3.4, 2.5, -4.62, 8);
  const lianas = [0, 1, 2, 3].map(i => {
    const p = new THREE.Group(); p.position.set(3.32 + i * 0.06, 2.6, -4.55 + (i % 2) * 0.06); n.add(p);
    for (let j = 0; j < 3 + i; j++) fino(k.caja(p, 0.07, 0.07, 0.03, j % 2 ? VERDE_CLARO : VERDE, Math.sin(j) * 0.03, -0.1 - j * 0.1, 0));
    return p;
  });
  mecer(k, lianas, 0.06, 0.5, 'x');
  fino(k.caja(n, 0.5, 0.36, 0.05, MADERA_CLARA, 2.4, 2.55, -4.6, 0));
  reloj(k, n, 0.75, 2.3, -4.99, 0, 0.26, CREMA, MADERA_OSC);
  fino(k.caja(n, 0.36, 0.46, 0.04, MADERA_OSC, -3.5, 1.8, -4.97));
  fino(k.caja(n, 0.28, 0.38, 0.045, '#9fb7d8', -3.5, 1.84, -4.96));
  fino(k.caja(n, 0.28, 0.22, 0.04, MOSTAZA, -3.9, 2.35, -4.97));
  fino(k.caja(n, 0.22, 0.16, 0.045, '#6c9a72', -3.9, 2.38, -4.96));

  // ---------------------------------------------------------------- este: galería, apliques, lámpara y pecera

  const e = paredes.e;
  const pintura = (w: number, h: number, dibujo: (g: CanvasRenderingContext2D) => void) => new THREE.MeshLambertMaterial({ map: textura(w, h, dibujo) });
  const cuadros: [number, number, number, number, THREE.Material][] = [
    [0, 1.95, 0.9, 0.7, pintura(18, 14, g => { g.fillStyle = '#9fc8e8'; g.fillRect(0, 0, 18, 14); g.fillStyle = '#ffd36b'; g.fillRect(12, 2, 3, 3); g.fillStyle = '#6c9a72'; g.fillRect(0, 8, 18, 6); g.fillStyle = '#3f6b55'; g.fillRect(0, 10, 9, 4); g.fillStyle = '#f0d9b5'; g.fillRect(4, 7, 3, 3); })],
    [-0.75, 2.3, 0.4, 0.5, pintura(8, 10, g => { g.fillStyle = '#e8d8b8'; g.fillRect(0, 0, 8, 10); g.fillStyle = '#c4584f'; g.beginPath(); g.arc(4, 4, 2.4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#46608a'; g.fillRect(1, 7, 6, 3); })],
    [-0.75, 1.6, 0.4, 0.4, pintura(8, 8, g => { g.fillStyle = '#2a1c26'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#ffd36b'; g.fillRect(2, 2, 4, 4); })],
    [0.75, 2.25, 0.45, 0.4, pintura(9, 8, g => { g.fillStyle = '#c9932f'; g.fillRect(0, 0, 9, 8); g.fillStyle = '#8f3340'; g.fillRect(0, 5, 9, 3); g.fillStyle = '#fff3d6'; g.fillRect(3, 2, 2, 3); })],
    [0.78, 1.62, 0.36, 0.46, pintura(7, 9, g => { g.fillStyle = '#3f6b55'; g.fillRect(0, 0, 7, 9); g.fillStyle = '#e8a0c0'; g.fillRect(2, 2, 3, 3); g.fillStyle = '#6c9a72'; g.fillRect(3, 5, 1, 4); })],
  ];
  for (const [x, y, w, h, mat] of cuadros) {
    k.caja(e, w + 0.08, h + 0.08, 0.05, MADERA_OSC, x, y - h / 2 - 0.04, -4.97);
    fino(k.caja(e, w, h, 0.055, mat, x, y - h / 2, -4.965));
  }
  // Apliques: dos pantallas cálidas que bañan la pared de luz.
  const apliques: THREE.MeshLambertMaterial[] = [];
  for (const x of [-1.55, 1.55]) {
    fino(k.caja(e, 0.08, 0.16, 0.04, '#c9932f', x, 1.72, -4.98));
    fino(k.caja(e, 0.03, 0.03, 0.18, '#c9932f', x, 1.8, -4.88));
    const pan = k.mat(x < 0 ? '#ffd9a0' : '#ffd9a1', 1.2);
    apliques.push(pan);
    fino(k.cil(e, 0.09, 0.13, 0.18, pan, x, 1.8, -4.8, 10));
  }
  // Lámpara de pie entre el sofá y el sillón.
  k.cil(e, 0.18, 0.22, 0.05, NOCHE, -2.2, 0, -4.5, 10);
  k.cil(e, 0.025, 0.025, 1.75, '#c9932f', -2.2, 0.05, -4.5, 6);
  const pantallaPie = k.mat('#ffd36b', 1.0);
  fino(k.cil(e, 0.2, 0.3, 0.34, pantallaPie, -2.2, 1.72, -4.5, 12));
  // Guitarra criolla apoyada en su soporte, entre la lámpara y los cuadros. Quien la toca se para delante, mirando
  // a la ronda; mientras tanto el soporte queda vacío y suben notas.
  // Todo en un grupo propio: la escena oculta los hijos directos de la pared cuando baja; acá adentro se alternan
  // la guitarra del soporte y las notas.
  const GZ = -1.3;
  const guitarra = k.punto(e, GZ, -3.0, 'guitarra', -1.0);
  const rincon = new THREE.Group(); e.add(rincon);
  for (const dx of [-0.12, 0.12]) fino(k.caja(rincon, 0.025, 0.42, 0.025, NOCHE, GZ + dx, 0, -4.62)).rotation.x = 0.25;
  fino(k.caja(rincon, 0.3, 0.03, 0.12, NOCHE, GZ, 0.2, -4.55));
  const enSoporte = k.vivo(new THREE.Group()); enSoporte.position.set(GZ, 0.02, -4.66); enSoporte.rotation.x = -0.22; rincon.add(enSoporte);
  const madera = k.mat('#d07a34');
  k.cil(enSoporte, 0.17, 0.17, 0.08, madera, 0, 0.2, 0, 14).rotation.x = Math.PI / 2;
  k.cil(enSoporte, 0.13, 0.13, 0.08, madera, 0, 0.42, 0, 14).rotation.x = Math.PI / 2;
  fino(k.cil(enSoporte, 0.05, 0.05, 0.082, '#2a1a14', 0, 0.36, 0, 10)).rotation.x = Math.PI / 2;
  fino(k.caja(enSoporte, 0.05, 0.42, 0.03, MADERA_OSC, 0, 0.55, 0.02));
  fino(k.caja(enSoporte, 0.08, 0.1, 0.03, NOCHE, 0, 0.97, 0.02));
  k.fundir(enSoporte);
  const notas = particulas(k, rincon, 4, {
    color: '#fff0b0', tam: 0.05, vida: 1.8, brillo: true,
    pos: (q, u, t, out) => out.set(GZ + (q[0] - 0.5) * 0.5 + Math.sin(t * 3 + q[1] * 6) * 0.06, 1.0 + u * 0.7, -3.6 + (q[2] - 0.5) * 0.3),
  });
  k.cada(({ mov, fin }) => { const toca = mov && !fin && guitarra.uso > 0; enSoporte.visible = !toca; notas.visible = toca; });

  // Aparador al sureste con pecera, planta y discos.
  k.caja(e, 1.9, 0.78, 0.55, MADERA, 2.6, 0, -4.68);
  k.punto(e, 2.6, -4.68, 'mirar'); // la pecera
  k.caja(e, 1.96, 0.05, 0.6, k.pulido(MADERA_OSC, 50), 2.6, 0.78, -4.68);
  for (const x of [2.15, 3.05]) { fino(k.caja(e, 0.85, 0.62, 0.02, MADERA_CLARA, x, 0.08, -4.39)); fino(k.caja(e, 0.05, 0.05, 0.03, '#c9932f', x + 0.3, 0.4, -4.37)); }
  pecera(k, e, 2.95, 0.83, -4.72, 0.8, 0.5, 0.36);
  k.cil(e, 0.13, 0.11, 0.2, ROJO, 1.95, 0.83, -4.66, 8);
  const hojasAparador = [0, 1, 2, 3, 4].map(i => fino(k.caja(e, 0.12, 0.22 + (i % 2) * 0.08, 0.05, VERDE, 1.95 + Math.sin(i * 1.3) * 0.06, 1.03, -4.66 + Math.cos(i * 1.3) * 0.05, i * 1.2)));
  mecer(k, hojasAparador, 0.07, 0.6);

  // ---------------------------------------------------------------- sur: puerta, consola, ventana y planta

  const s = paredes.s;
  // Puerta con picaporte, felpudo y un perchero con abrigo y bufanda.
  k.caja(s, 1.2, 2.3, 0.08, '#e8dcc4', -3.5, 0, -4.97);
  k.caja(s, 1.0, 2.15, 0.06, MADERA, -3.5, 0, -4.92);
  for (const y of [0.25, 1.25]) fino(k.caja(s, 0.8, 0.8, 0.03, MADERA_CLARA, -3.5, y, -4.88));
  fino(k.cil(s, 0.04, 0.04, 0.06, '#c9932f', -3.1, 1.05, -4.86, 8)).rotation.x = Math.PI / 2;
  k.caja(s, 1.0, 0.03, 0.55, '#7a5a3a', -3.5, 0, -4.4);
  fino(k.caja(s, 0.6, 0.06, 0.04, MADERA_OSC, -2.4, 1.75, -4.96));
  for (const dx of [-0.2, 0, 0.2]) fino(k.caja(s, 0.03, 0.03, 0.08, '#c9932f', -2.4 + dx, 1.73, -4.9));
  k.caja(s, 0.34, 0.7, 0.14, AZUL, -2.6, 1.05, -4.86);
  const bufanda = new THREE.Group(); bufanda.position.set(-2.2, 1.74, -4.88); s.add(bufanda);
  fino(k.caja(bufanda, 0.1, 0.6, 0.04, ROJO, 0, -0.6, 0));
  fino(k.caja(bufanda, 0.1, 0.03, 0.045, '#fff3d6', 0, -0.4, 0));
  mecer(k, [bufanda], 0.05, 0.5, 'x');
  // Consola baja con tocadiscos, discos y un póster.
  k.caja(s, 2.2, 0.68, 0.5, MADERA_OSC, 0.5, 0, -4.72);
  k.punto(s, 0.5, -4.72, 'manos'); // el tocadiscos
  k.caja(s, 2.26, 0.05, 0.54, k.pulido(MADERA, 50), 0.5, 0.68, -4.72);
  for (let i = 0; i < 12; i++) fino(k.caja(s, 0.03, 0.5, 0.42, [NOCHE, ROJO, MOSTAZA, AZUL][i % 4], -0.4 + i * 0.045, 0.1, -4.72));
  k.caja(s, 0.62, 0.12, 0.44, '#d6b48e', 0.95, 0.73, -4.72);
  const disco = k.vivo(new THREE.Group()); disco.position.set(0.9, 0.86, -4.72); s.add(disco);
  disco.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 16), k.mat(NOCHE)), { castShadow: false }));
  const sello = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 10), k.mat(ROJO)); sello.position.set(0, 0.002, 0.08); disco.add(sello);
  const brazo = fino(k.caja(s, 0.02, 0.02, 0.26, '#d8d0c0', 1.15, 0.87, -4.7)); brazo.rotation.y = 0.35;
  k.cada(({ t, mov, fin }) => { disco.rotation.y = mov && !fin ? t * 3.4 : 0; });
  k.caja(s, 0.8, 1.0, 0.04, MADERA_OSC, 0.5, 1.25, -4.97);
  fino(k.caja(s, 0.7, 0.9, 0.045, pintura(14, 18, g => {
    g.fillStyle = '#1a1c2c'; g.fillRect(0, 0, 14, 18);
    g.fillStyle = '#ffcd75'; g.beginPath(); g.arc(7, 7, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b13e53'; g.fillRect(0, 12, 14, 2); g.fillStyle = '#ef7d57'; g.fillRect(0, 14, 14, 4);
  }), 0.5, 1.3, -4.96));
  ventana(k, s, { x: 2.8, z: -4.99, giro: 0, base: 1.25, ancho: 1.4, alto: 1.3, marco: '#e8dcc4', paisaje: 'jardin', cortinas: '#c9932f', hojas: [2, 2] });
  // Cocina chica bajo la ventana: mueble con puertas, mesada con bacha y canilla, anafe de dos hornallas con la pava,
  // tazas y un frasco de galletitas. Para dos: uno prepara el té y se lo alcanza al otro, y después brindan con las
  // tazas; mientras, la hornalla se prende y la pava humea. Es de la pared: baja con ella y no tapa a nadie.
  const KX = 2.75, KZ = -4.72, KY = 0.89, METAL = '#b8bcc4';
  const cocina = k.pareja(s, 'servir', [KX + 0.42, -3.92], [KX - 0.42, -3.92]);
  k.caja(s, 1.7, 0.84, 0.5, CREMA, KX, 0, KZ);
  for (const [dx, mx] of [[-0.42, 0.3], [0.42, -0.3]] as const) {
    fino(k.caja(s, 0.78, 0.66, 0.02, '#e2cfa8', KX + dx, 0.09, KZ + 0.26));
    fino(k.caja(s, 0.04, 0.12, 0.03, MADERA_OSC, KX + dx + mx, 0.48, KZ + 0.28));
  }
  k.caja(s, 1.76, 0.05, 0.56, k.pulido('#d8d0c4', 60), KX, 0.84, KZ);
  fino(k.caja(s, 0.46, 0.012, 0.34, '#7a8088', KX - 0.45, KY, KZ));
  fino(k.cil(s, 0.016, 0.016, 0.24, METAL, KX - 0.45, KY, KZ - 0.21, 6));
  fino(k.caja(s, 0.03, 0.03, 0.16, METAL, KX - 0.45, KY + 0.22, KZ - 0.14));
  k.caja(s, 0.58, 0.04, 0.38, NOCHE, KX + 0.42, KY, KZ);
  const hornalla = k.mat('#ff6a3a', 0.15);
  for (const dx of [-0.14, 0.14]) fino(k.cil(s, 0.09, 0.09, 0.014, hornalla, KX + 0.42 + dx, KY + 0.04, KZ, 10));
  // La pava, roja con manija negra, sobre la hornalla de la derecha.
  const PX = KX + 0.56;
  k.cil(s, 0.11, 0.12, 0.17, ROJO, PX, KY + 0.055, KZ, 12);
  fino(k.cil(s, 0.06, 0.09, 0.04, ROJO, PX, KY + 0.225, KZ, 10));
  fino(k.caja(s, 0.03, 0.12, 0.03, NOCHE, PX - 0.06, KY + 0.28, KZ)).rotation.z = 0.5;
  fino(k.caja(s, 0.03, 0.12, 0.03, NOCHE, PX + 0.06, KY + 0.28, KZ)).rotation.z = -0.5;
  fino(k.caja(s, 0.13, 0.04, 0.04, ROJO, PX - 0.14, KY + 0.15, KZ)).rotation.z = 0.5;
  const vaporPava = vapor(k, s, PX - 0.2, KY + 0.22, KZ, 6);
  // Tazas, frasco de galletitas y un repasador colgado del frente.
  for (const [dx, c] of [[-0.1, AZUL], [0.05, MOSTAZA]] as const) fino(k.cil(s, 0.045, 0.04, 0.09, c, KX + dx, KY, KZ + 0.12, 10));
  fino(k.cil(s, 0.08, 0.08, 0.18, k.mat('#e8f0f0', 0.1), KX + 0.05, KY, KZ - 0.12, 10));
  fino(k.cil(s, 0.07, 0.07, 0.07, '#c98a44', KX + 0.05, KY + 0.02, KZ - 0.12, 10));
  fino(k.cil(s, 0.085, 0.085, 0.03, MADERA, KX + 0.05, KY + 0.18, KZ - 0.12, 10));
  fino(k.caja(s, 0.2, 0.3, 0.015, k.mat('#fff3d6'), KX - 0.2, 0.5, KZ + 0.28));
  fino(k.caja(s, 0.2, 0.04, 0.017, ROJO, KX - 0.2, 0.62, KZ + 0.28));
  halo(k, s, KX + 0.42, KY + 0.08, KZ + 0.1, 0.3, '#ff8a4a', 0.5, () => (cocina[0].uso ? 1 : 0));
  k.cada(({ mov, fin }) => {
    const prende = mov && !fin && cocina[0].uso + cocina[1].uso > 0;
    hornalla.emissiveIntensity = prende ? 1.4 : 0.15;
    vaporPava.visible = prende;
  });
  // Planta alta en la esquina suroeste (en este marco: x = 4.2).
  k.cil(s, 0.3, 0.24, 0.5, '#b07a4c', 4.25, 0, -4.25, 10);
  fino(k.cil(s, 0.28, 0.28, 0.03, '#3a2a20', 4.25, 0.49, -4.25, 10));
  const hojasGrandes = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const a = i * 0.9, alto = 0.7 + (i % 3) * 0.25;
    const p = new THREE.Group(); p.position.set(4.25 + Math.sin(a) * 0.08, 0.5, -4.25 + Math.cos(a) * 0.08); p.rotation.set(Math.cos(a) * 0.35, a, Math.sin(a) * 0.35); s.add(p);
    k.caja(p, 0.04, alto, 0.04, '#4a6a3a', 0, 0, 0);
    k.caja(p, 0.26, 0.3, 0.04, i % 2 ? VERDE : '#4c8a54', 0, alto - 0.1, 0.03);
    return p;
  });
  mecer(k, hojasGrandes, 0.04, 0.45);

  // Dos que se juntan a charlar junto a la puerta.
  k.pareja(k.grupo, 'charlar', [3.35, 3.95], [4.1, 3.95]);

  // ---------------------------------------------------------------- luz

  const luz = new Luces(k, { dia: ['#ffe6c8', '#5a3a30', 1.15], noche: ['#7d88b8', '#3a2a30', 0.9], sol: { dir: [-3, 9, -8], i: 1.35, luna: 0.45 } });
  const fuego = luz.practica('#ff8a3c', 8, -3.55, 0.65, 0, { alcance: 8.5, deDia: 0.55, parpadeo: 'fuego', emisivos: [brasaA, brasaB, ...fuegos.map(f => f.material as THREE.MeshLambertMaterial)] });
  const pie = luz.practica('#ffcf80', 4.5, 4.5, 1.85, -2.2, { alcance: 6, deDia: 0.12, emisivos: [pantallaPie] });
  const mesa = luz.practica('#ffcf80', 2.4, -4.3, 1.05, -3.3, { alcance: 3.5, deDia: 0.1, emisivos: [pantallaMesa], falsa: true });
  const pared = luz.practica('#ffc890', 2.2, 4.6, 1.9, 0, { alcance: 4, deDia: 0.08, emisivos: apliques });
  const vela = luz.practica('#ffb050', 1.3, 0.55, 0.75, -0.25, { alcance: 2.4, deDia: 1, parpadeo: 'vela', emisivos: [llamaMesa, llamaVela], falsa: true });
  // Charcos y halos: lo que más se lee después del CRT.
  const plano = (mesh: THREE.Mesh, rx: number, ry: number) => { mesh.rotation.set(rx, ry, 0); return mesh; };
  charco(k, o, 0, 0.05, -3.1, 2.8, 2.2, '#ff9a50', 0.34, () => fuego.f);
  halo(k, o, 0, 0.45, -3.95, 0.55, '#ff9a3c', 0.5, () => fuego.f);
  charco(k, e, -2.2, 0.05, -4.0, 2.0, 1.9, '#ffcf80', 0.3, () => pie.f);
  halo(k, e, -2.2, 1.85, -4.5, 0.5, '#ffd36b', 0.45, () => pie.f);
  charco(k, k.grupo, -4.3, 0.555, -3.5, 0.8, 0.8, '#ffcf80', 0.45, () => mesa.f);
  halo(k, k.grupo, -4.3, 1.05, -3.5, 0.32, '#ffd9a0', 0.45, () => mesa.f);
  for (const x of [-1.55, 1.55]) {
    plano(charco(k, e, x, 2.05, -4.97, 0.7, 1.0, '#ffc890', 0.35, () => pared.f), 0, 0);
    halo(k, e, x, 1.88, -4.8, 0.22, '#ffd9a0', 0.5, () => pared.f);
  }
  charco(k, k.grupo, 0.4, 0.485, -0.1, 1.3, 1.0, '#ffb050', 0.4, () => vela.f);
  halo(k, k.grupo, 0.55, 0.62, -0.25, 0.14, '#ffb050', 0.6, () => vela.f);
  for (const [x, z] of [[-1.05, -4.5], [-0.8, -4.5], [0.95, -4.5]] as const) halo(k, o, x, 1.86, z, 0.1, '#ffb050', 0.5, () => vela.f);

  const asientos = [
    lugar(-2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(0, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43), lugar(2.3, 0.6, -3.2, new THREE.Vector2(0, 1), 0.43),
    lugar(-3.2, 0.6, 0, new THREE.Vector2(1, 0), 0.4), lugar(3.2, 0.6, 0, new THREE.Vector2(-1, 0), 0.4),
    lugar(-2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(0, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36), lugar(2.3, 0.48, 3.2, new THREE.Vector2(0, -1), 0.36),
  ];
  // Asientos vacíos con un detalle (un libro, un abrigo, una taza): se esconde cuando alguien tiene ese asiento.
  // En el sofá y los pufs, sobre el asiento; en los sillones, también colgado del respaldo.
  detallesEnAsientos(k, 'sala-de-estar', asientos.map((l, i) => ({ l, respaldo: i === 3 || i === 4 ? [0.45, 0.3] as [number, number] : undefined })));
  return k.sala('sala-de-estar', '#170f17', asientos);
}
