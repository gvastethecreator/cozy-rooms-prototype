// Cámara cinemática: un director que elige planos como en una serie, a partir del estado de la escena (quién
// habla, quién reacciona, las parejas de las rutinas y quién camina). Lo que no sale de un evento sale del reloj
// y de los ids, como las rutinas: dos personas que miran la misma sala ven más o menos los mismos planos.
import * as THREE from 'three';
import type { Personaje3D } from './personajes3d';

export type Sujeto = { id: string; modelo: Personaje3D; habla: boolean };
/** Lo que la escena sabe de las rutinas: la pareja en curso y quienes reaccionaron al último turno. */
export type Contexto = { par: { quienes: [Personaje3D, Personaje3D]; fase: string } | null; reaccionan: Personaje3D[] };

/**
 * `general`: la sala entera desde arriba de una esquina. `habla`: plano medio de quien habla que se acerca solo
 * hasta primer plano. `primer`: primer plano fijo de quien habla. `reaccion`: contraplano de quien escucha
 * cuando alguien termina. `dos`: plano de dos de una pareja. `seguir`: quien anda de pie. `retrato`: plano medio
 * de alguien sentado mientras no pasa nada.
 */
export type TipoPlano = 'general' | 'habla' | 'primer' | 'reaccion' | 'dos' | 'seguir' | 'retrato';
type Pedido = { tipo: TipoPlano; quienes: Personaje3D[]; otro: Personaje3D | null; clave: string; esquina?: number };
type Plano = Pedido & { desde: number; base: THREE.Vector3; mira: THREE.Vector3; fov: number; caraInicio: THREE.Vector3 };

/** Ningún plano dura menos que esto. */
const MINIMO = 4;
/** Planos de reposo: se elige uno nuevo en cada ventana de este largo (s del reloj). */
const VENTANA = 8;
/** Un plano de pareja o de alguien caminando cede a uno general pasado este tiempo. */
const LARGO = 11;
/** Hasta dónde puede ir la cámara (la sala mide 10 × 10). */
const BORDE = 4.6;

const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3() };
const cruz = (a: THREE.Vector2, b: THREE.Vector2) => a.x * b.y - a.y * b.x;
const suave = (x: number) => x * x * (3 - 2 * x);
/** Número de 0 a 1 fijo para (a, b). */
function hash(a: number, b: number) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Alto del personaje: del asiento (o del piso, si está de pie) a la coronilla. Los planos se miden en altos. */
const alto = (m: Personaje3D) => Math.max(0.3, m.cima(V.d).y - (m.sentado ? m.grupo.position.y : 0));
/** Centro de la cara en el mundo (la coronilla menos un cuarto del alto). */
const cara = (m: Personaje3D, v = new THREE.Vector3()) => { const h = alto(m); m.cima(v); v.y -= h * 0.24; return v; };
const enPiso = (m: Personaje3D) => new THREE.Vector2(m.grupo.position.x, m.grupo.position.z);
/** Hacia dónde mira el cuerpo, en el piso. */
const frente = (m: Personaje3D) => new THREE.Vector2(Math.sin(m.grupo.rotation.y), Math.cos(m.grupo.rotation.y));

export class Director {
  plano: Plano | null = null;
  /** Último que habló antes del actual: el eje del plano y contraplano. */
  private previo: Personaje3D | null = null;
  private hablaba: Personaje3D | null = null;
  /** El último que habló, aunque después haya habido silencio. */
  private ultimo: Personaje3D | null = null;
  /** Fin del último turno: el contraplano se muestra una vez. */
  private fin: { quien: Personaje3D; t: number; visto: boolean } | null = null;
  private vista = new THREE.Vector3();
  aspecto = 16 / 9;

  /** Distancia de la cámara a lo que encuadra (para el contorno de un píxel). */
  foco = 6;

  /** Mueve `cam` para este cuadro. `t`: segundos de la escena; el reloj de pared elige los planos de reposo. */
  cuadro(cam: THREE.PerspectiveCamera, sujetos: Sujeto[], ctx: Contexto, t: number, dt: number, mov: boolean) {
    const habla = sujetos.find(s => s.habla)?.modelo ?? null;
    if (habla !== this.hablaba) {
      if (habla && this.ultimo && this.ultimo !== habla) this.previo = this.ultimo;
      if (this.hablaba && !habla) this.fin = { quien: this.hablaba, t, visto: false };
      this.hablaba = habla;
      if (habla) this.ultimo = habla;
    }
    const presentes = new Set(sujetos.map(s => s.modelo));
    if (this.previo && !presentes.has(this.previo)) this.previo = null;
    if (this.ultimo && !presentes.has(this.ultimo)) this.ultimo = null;
    const p = this.plano;
    const perdido = !p || p.quienes.some(m => !presentes.has(m));
    const quiero = this.pedir(sujetos, ctx, habla, t, mov);
    if (perdido || (quiero.clave !== p!.clave && t - p!.desde >= MINIMO)) this.cortar(quiero, t);
    this.mover(cam, t, dt, mov);
  }

  /** El plano que pide el estado de la escena ahora. */
  private pedir(sujetos: Sujeto[], ctx: Contexto, habla: Personaje3D | null, t: number, mov: boolean): Pedido {
    const p = this.plano, edad = p ? t - p.desde : 0;
    const orden = [...sujetos].sort((a, b) => (a.id < b.id ? -1 : 1));
    if (habla) {
      const otro = this.previo;
      const clave = `${habla.id}|${otro?.id ?? ''}`;
      if (p && (p.tipo === 'habla' || p.tipo === 'primer') && p.quienes[0] === habla) {
        // Con movimiento, el plano medio se acerca solo; sin movimiento, corta al primer plano.
        return !mov && p.tipo === 'habla' && edad >= 5 ? { tipo: 'primer', quienes: [habla], otro, clave: `primer|${clave}` } : p;
      }
      // Uno de cada tres turnos (por el id de quien habla y quien habló antes) empieza ya en primer plano.
      const tipo = hash(habla.semilla, otro?.semilla ?? 1) < 0.33 ? 'primer' : 'habla';
      return { tipo, quienes: [habla], otro, clave: `${tipo}|${clave}` };
    }
    const fin = this.fin;
    if (fin && !fin.visto && t - fin.t < 7) {
      // Contraplano: quien reaccionó al turno o, si nadie, quien estaba más cerca de quien habló.
      const oyentes = orden.map(s => s.modelo).filter(m => m !== fin.quien && m.sentado);
      const l = ctx.reaccionan.find(m => oyentes.includes(m))
        ?? oyentes.sort((a, b) => a.posicion.distanceTo(fin.quien.posicion) - b.posicion.distanceTo(fin.quien.posicion))[0];
      if (l) return { tipo: 'reaccion', quienes: [l], otro: fin.quien, clave: `reaccion|${l.id}|${fin.t}` };
    }
    const ventana = Math.floor(Date.now() / 1000 / VENTANA);
    const general = (k: number): Pedido => { const esquina = Math.floor(hash(k, 7) * 4); return { tipo: 'general', quienes: [], otro: null, clave: `general|${esquina}`, esquina }; };
    // Planos largos de pareja o de caminata se cortan con uno general cada tanto.
    const cansado = p && (p.tipo === 'dos' || p.tipo === 'seguir') && edad > LARGO;
    const recien = p && p.tipo === 'general' && edad < 6;
    const par = ctx.par;
    if (par && !cansado && !recien) {
      const [a, b] = par.quienes;
      if (par.fase === 'ir') { if (a.levantado) return { tipo: 'seguir', quienes: [a], otro: null, clave: `seguir|${a.id}` }; }
      else return { tipo: 'dos', quienes: [a, b], otro: null, clave: `dos|${a.id}|${b.id}` };
    }
    const anda = orden.find(s => s.modelo.levantado && s.modelo.etapa !== 'sentar' && (!par || !par.quienes.includes(s.modelo)))?.modelo;
    if (anda && !cansado && !recien) return { tipo: 'seguir', quienes: [anda], otro: null, clave: `seguir|${anda.id}` };
    if (cansado || recien) return p!.tipo === 'general' ? p! : general(ventana);
    // En reposo: una ventana sí, otra no, la sala entera; en las otras, el retrato de alguien.
    const sentados = orden.filter(s => s.modelo.sentado);
    if (hash(ventana, 3) < 0.45 || !sentados.length) return general(ventana);
    const m = sentados[Math.floor(hash(ventana, 5) * sentados.length)].modelo;
    return { tipo: 'retrato', quienes: [m], otro: null, clave: `retrato|${m.id}` };
  }

  /** Corte seco: los movimientos de cámara van dentro de cada plano (ver `mover`). */
  private cortar(q: Pedido, t: number) {
    const { pos, mira, fov } = this.componer(q);
    this.plano = { ...q, desde: t, base: pos, mira, fov, caraInicio: q.quienes[0] ? cara(q.quienes[0]) : new THREE.Vector3() };
    if (this.fin && q.tipo === 'reaccion') this.fin.visto = true;
    if (q.tipo === 'habla' || q.tipo === 'primer') this.fin = null; // el plano de quien sigue ya es el contraplano
    this.vista.copy(mira);
  }

  /** Posición, punto de mira y campo de cada plano, desde donde están los personajes ahora. */
  private componer(q: Pedido): { pos: THREE.Vector3; mira: THREE.Vector3; fov: number } {
    const [a, b] = q.quienes;
    // Un personaje recién armado todavía no se dibujó: su coronilla saldría del origen.
    for (const m of q.quienes) m.grupo.updateMatrixWorld();
    switch (q.tipo) {
      case 'general': {
        const az = Math.PI / 4 + (q.esquina ?? 0) * (Math.PI / 2);
        return { pos: new THREE.Vector3(Math.sin(az) * 7.6, 3.9, Math.cos(az) * 7.6), mira: new THREE.Vector3(0, 0.45, 0), fov: 46 };
      }
      // El número es cuántos altos del personaje entran en el cuadro, de arriba abajo.
      case 'habla': return this.uno(a, q.otro, 2.1, 32);
      case 'primer': return this.uno(a, q.otro, 1.25, 30);
      case 'reaccion': return this.uno(a, q.otro, 1.6, 32);
      case 'retrato': return this.uno(a, null, 2.2, 32);
      case 'dos': return this.dos(a, b);
      case 'seguir': {
        const f = cara(a), p = enPiso(a), haciaCentro = p.length() > 0.6 ? p.clone().negate().normalize() : frente(a);
        const c = p.clone().addScaledVector(haciaCentro, 2.6);
        return { pos: new THREE.Vector3(c.x, 1.55, c.y), mira: f, fov: 42 };
      }
    }
  }

  /**
   * Plano de una persona. Con `otro`, la cámara queda del lado de la sala de la línea entre los dos (el eje):
   * así plano y contraplano no lo cruzan. La mira se corre hacia el otro para dejarle aire a la mirada.
   */
  private uno(m: Personaje3D, otro: Personaje3D | null, cuadro: number, fov: number) {
    const h = alto(m), f = cara(m), p = enPiso(m), fr = frente(m);
    const dist = cuadro * h / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    let dir = fr.clone();
    const o = otro ? enPiso(otro).sub(p) : null;
    if (o && o.lengthSq() > 0.01 && o.normalize().dot(fr) > -0.2) {
      dir.multiplyScalar(0.6).addScaledVector(o, 0.4).normalize();
      let lado = cruz(o, p.clone().negate());
      if (Math.abs(lado) < 0.05) lado = m.semilla % 2 ? 1 : -1;
      if (Math.sign(cruz(o, dir)) !== Math.sign(lado)) dir = o.clone().multiplyScalar(2 * dir.dot(o)).sub(dir); // espejo sobre el eje
    } else dir.rotateAround(new THREE.Vector2(), (m.semilla % 2 ? 1 : -1) * 0.35);
    // Dentro de la sala. Si no entra (alguien sentado de cara a la barra o a una pared), prueba girando de a 20°,
    // sin cruzar el eje; si ninguno entra entero, el que más se aleja.
    const lado = o ? Math.sign(cruz(o, dir)) : 0, cabe = (v: THREE.Vector2) => {
      let d = dist;
      while (d > 0.5 && (Math.abs(p.x + v.x * d) > BORDE || Math.abs(p.y + v.y * d) > BORDE)) d -= 0.1;
      return d;
    };
    let d = cabe(dir), mejor = dir;
    for (let k = 1; k <= 8 && d < dist * 0.9; k++) {
      const v = dir.clone().rotateAround(new THREE.Vector2(), (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35);
      if (o && Math.sign(cruz(o, v)) !== lado) continue;
      const e = cabe(v);
      if (e > d) { d = e; mejor = v; }
    }
    dir = mejor;
    // A la altura de los ojos; en los planos abiertos, un poco más arriba y mirando al pecho.
    const abierto = cuadro > 1.2;
    const pos = new THREE.Vector3(p.x + dir.x * d, f.y + (abierto ? h * 0.12 : 0), p.y + dir.y * d);
    const mira = f.clone();
    mira.y -= abierto ? h * 0.22 : 0;
    // Aire hacia donde mira: el sujeto se corre al otro lado del cuadro.
    if (o) { mira.x += o.x * 0.12 * cuadro * h; mira.z += o.y * 0.12 * cuadro * h; }
    return { pos, mira, fov };
  }

  /** Plano de dos: de costado a la línea entre los dos, del lado al que miran (o del centro de la sala). */
  private dos(a: Personaje3D, b: Personaje3D) {
    const fa = cara(a), fb = cara(b), pa = enPiso(a), pb = enPiso(b);
    const ab = pb.clone().sub(pa), sep = Math.max(0.4, ab.length());
    const perp = new THREE.Vector2(-ab.y, ab.x).divideScalar(sep);
    const miran = frente(a).add(frente(b));
    const medio = pa.clone().add(pb).multiplyScalar(0.5);
    if ((miran.length() > 0.5 ? perp.dot(miran) : -perp.dot(medio)) < 0) perp.negate();
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) * this.aspecto);
    const d = Math.max(1.7, (sep / 2 + 0.7) / Math.tan(hfov / 2));
    const y = (fa.y + fb.y) / 2, h = (alto(a) + alto(b)) / 2;
    return { pos: new THREE.Vector3(medio.x + perp.x * d, y + h * 0.5, medio.y + perp.y * d), mira: new THREE.Vector3(medio.x, y - h * 0.25, medio.y), fov: 40 };
  }

  /** Dónde va la cámara este cuadro: el paneo que sigue a quien se encuadra y el dolly lento de cada plano. */
  private mover(cam: THREE.PerspectiveCamera, t: number, dt: number, mov: boolean) {
    const p = this.plano!, edad = t - p.desde, [a, b] = p.quienes;
    // Lo que se encuadra se sigue con la mira (paneo); la cámara se queda donde está.
    const mira = V.a;
    if (p.tipo === 'general') mira.copy(p.mira);
    else if (p.tipo === 'dos') { mira.copy(cara(a, V.b)).add(cara(b, V.c)).multiplyScalar(0.5); mira.y -= (alto(a) + alto(b)) * 0.125; }
    else mira.copy(p.mira).add(cara(a, V.b)).sub(p.caraInicio);
    if (p.tipo === 'seguir') {
      // Paneo y, si se aleja o se acerca demasiado, un dolly suave para mantener la distancia.
      const w = enPiso(a), c = new THREE.Vector2(p.base.x - w.x, p.base.z - w.y), d = c.length();
      if (d > 3.3 || d < 1.6) {
        c.multiplyScalar(THREE.MathUtils.clamp(d, 1.6, 3.3) / Math.max(d, 1e-3));
        const k = mov ? 1 - Math.exp(-dt * 0.8) : 1;
        p.base.x += (w.x + c.x - p.base.x) * k; p.base.z += (w.y + c.y - p.base.z) * k;
      }
      mira.copy(cara(a, V.b)).y -= alto(a) * 0.2;
    }
    const pos = V.c.copy(p.base);
    if (mov && p.tipo === 'general') {
      // Deriva lenta alrededor de la sala.
      const az = Math.atan2(p.base.x, p.base.z) + edad * 0.012, r = Math.hypot(p.base.x, p.base.z);
      pos.set(Math.sin(az) * r, p.base.y, Math.cos(az) * r);
    } else if (mov && p.tipo === 'habla') {
      // De plano medio a primer plano, despacio, mientras habla.
      pos.lerp(mira, suave(THREE.MathUtils.clamp((edad - 2.2) / 4, 0, 1)) * 0.38);
    } else if (mov && (p.tipo === 'retrato' || p.tipo === 'reaccion')) pos.lerp(mira, Math.min(edad * 0.008, 0.06));
    // La mira acompaña con un poco de retardo; con movimiento reducido, salta.
    if (mov) this.vista.lerp(mira, 1 - Math.exp(-dt * 3));
    else this.vista.copy(mira);
    cam.position.copy(pos);
    cam.lookAt(this.vista);
    cam.fov = p.fov;
    cam.aspect = this.aspecto;
    this.foco = pos.distanceTo(this.vista);
    // Lo que queda entre la cámara y quien se encuadra no lo tapa: el plano cercano lo corta.
    cam.near = p.tipo === 'general' ? 0.1 : Math.max(0.05, this.foco - (p.tipo === 'dos' ? 0.9 : 0.6));
    cam.far = 40;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
