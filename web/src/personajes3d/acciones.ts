// Acciones de reposo y de pie de los personajes 3D, y los objetos de mano que aparecen con ellas.
// Cada acción suma a los canales del animador, como los gestos: `u` va de 0 a 1 en su duración y `seg` son los
// segundos desde que empezó (para los ciclos que no dependen de cuánto dure). El brazo 1 es el derecho.
import * as THREE from 'three';
import type { AccionDePie } from '../salas';
import type { Canales } from './animacion';

export type Objeto = 'vaso' | 'taza' | 'celular' | 'libro' | 'laptop' | 'pelota' | 'regadera'
  | 'galleta' | 'libreta' | 'cubo' | 'consolita' | 'mando' | 'guitarra' | 'palo';
/** Reacciones al final de un turno ajeno: no se sortean, las pide `Rutinas`. */
export type Reaccion = 'aplaudir' | 'reir' | 'sorpresa';
export type Sentada = 'estirarse' | 'bostezar' | 'rascarse' | 'tamborilear' | 'celular' | 'contemplar' | 'dormitar' | 'beber' | 'leer' | 'teclear' | 'jugar'
  | 'comer' | 'escribir' | 'cubo' | 'consolita' | Reaccion;
/** De pie, en los encuentros de a dos: `responder` es `charlar` a contratiempo (uno habla mientras el otro escucha). */
export type Encuentro = 'responder' | 'chocar' | 'festejar';
export type Accion = Sentada | AccionDePie | Encuentro;

const suave = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const env = (u: number, a: number, b: number, c: number, d: number) => suave((u - a) / (b - a)) * (1 - suave((u - c) / (d - c)));

type Def = {
  dur: number;
  /** Peso al elegirla sentado (0: solo de pie). */
  peso: number;
  /** También mientras escucha: acciones chicas que no le sacan la atención de quien habla. */
  sutil?: boolean;
  /** Objeto en la mano derecha (o en el regazo, la laptop); `bebida` es el de la sala. */
  objeto?: Objeto | 'bebida';
  /** Cuánto cuelgan los brazos [izq, der] estando de pie: 0 deja la pose de sentado, con las manos adelante. */
  cuelga?: [number, number];
  mover: (u: number, p: Canales, seg: number) => void;
};

/** Lleva el vaso a la boca y toma un sorbo cada 2,6 s (uno solo sentado; varios de pie, en la barra). */
const sorbo = (seg: number) => env((seg % 2.6) / 2.6, 0.3, 0.42, 0.62, 0.74);
/** Golpe de golf cada 3,6 s: de -1 (palo atrás) a 1 (después del golpe). */
const golpe = (seg: number) => { const v = (seg % 3.6) / 3.6; return -env(v, 0.05, 0.3, 0.38, 0.4) + env(v, 0.38, 0.44, 0.7, 0.95); };
/** Charla de pie: habla cada otros 2,8 s (`fase` 1, a contratiempo) con la mano derecha; mientras el otro habla, asiente. */
const charla = (p: Canales, e: number, seg: number, fase: number) => {
  const habla = Math.floor(seg / 2.8 + fase) % 2 === 0 ? e : 0, escucha = e - habla;
  p.boca = Math.max(p.boca, habla * Math.max(0, Math.sin(seg * 13.1) * 0.6 + Math.sin(seg * 7.3 + 1.3) * 0.5));
  p.brazo[1].adelante += (0.5 + 0.35 * Math.sin(seg * 2.3)) * habla; p.brazo[1].codo += (1.1 + 0.3 * Math.sin(seg * 3.1)) * habla;
  p.ceja += 0.35 * habla; p.ladeo += 0.08 * Math.sin(seg * 0.9) * e;
  p.cabeceo += 0.12 * Math.max(0, Math.sin(seg * 5)) * escucha;
};
const leer = (p: Canales, e: number, seg: number) => {
  for (const b of p.brazo) { b.adelante += 0.5 * e; b.codo += 0.55 * e; b.alza -= 0.2 * e; }
  p.cabeceo += 0.26 * e; p.mirada += 0.5 * Math.sin(seg * 1.7) * e;
};

export const ACCIONES: Record<Accion, Def> = {
  estirarse: { dur: 2.8, peso: 2, mover: (u, p) => {
    const e = env(u, 0, 0.3, 0.7, 1);
    for (const b of p.brazo) { b.adelante += 2.5 * e; b.alza += 0.35 * e; }
    p.inclina -= 0.16 * e; p.cabeceo -= 0.28 * e; p.parpado = Math.max(p.parpado, 0.8 * e); p.boca = Math.max(p.boca, 0.35 * e); p.respira += 0.03 * e;
  } },
  bostezar: { dur: 2.4, peso: 2, mover: (u, p) => {
    const e = env(u, 0, 0.2, 0.75, 1), b = env(u, 0.1, 0.3, 0.65, 0.85);
    p.boca = Math.max(p.boca, b); p.parpado = Math.max(p.parpado, 0.85 * b); p.ceja += 0.3 * b; p.cabeceo -= 0.3 * e;
    p.brazo[1].adelante += 1.25 * e; p.brazo[1].codo += 1.3 * e;
  } },
  rascarse: { dur: 2.2, peso: 2, sutil: true, mover: (u, p, s) => {
    const e = env(u, 0, 0.25, 0.75, 1), b = p.brazo[1];
    b.adelante += 1.9 * e; b.alza += 0.5 * e; b.codo += 1.1 * e; b.muneca += 0.4 * Math.sin(s * 18) * e;
    p.ladeo += 0.18 * e; p.parpado = Math.max(p.parpado, 0.4 * e); p.ceja -= 0.2 * e;
  } },
  tamborilear: { dur: 3.4, peso: 2, sutil: true, mover: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.brazo[1].muneca += 0.35 * Math.max(0, Math.sin(s * 16)) * e; p.brazo[1].adelante += 0.15 * e;
    p.giroCabeza += 0.3 * e; p.ceja -= 0.25 * e; p.parpado = Math.max(p.parpado, 0.35 * e);
    p.piernas += 0.12 * Math.sin(s * 9) * e;
  } },
  celular: { dur: 6, peso: 3, objeto: 'celular', mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), b = p.brazo[1];
    b.adelante += 0.55 * e; b.codo += 0.7 * e; b.muneca += 0.06 * Math.sin(s * 20) * e;
    p.cabeceo += 0.32 * e; p.parpado = Math.max(p.parpado, 0.3 * e);
  } },
  // Mira hacia un punto de interés de la sala (la ventana, la rocola): el giro lo pone `Personaje3D`.
  contemplar: { dur: 5, peso: 2, sutil: true, mover: (u, p) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.cabeceo -= 0.06 * e; p.ladeo += 0.06 * e; p.parpado = Math.max(p.parpado, 0.2 * e);
  } },
  // Cabecea: la cabeza cae despacio, se despierta de golpe y vuelve a caer.
  dormitar: { dur: 7, peso: 1, mover: (u, p) => {
    const e = env(u, 0, 0.12, 0.9, 1), caida = u < 0.6 ? suave(u / 0.6) : 0.25 + 0.75 * suave((u - 0.68) / 0.3);
    p.parpado = Math.max(p.parpado, e * (u > 0.6 && u < 0.68 ? 0.3 : 1)); p.cabeceo += 0.38 * caida * e; p.ceja -= 0.2 * e; p.respira *= 1 + e;
  } },
  beber: { dur: 3.4, peso: 3, sutil: true, objeto: 'bebida', cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.18, 0.82, 1), b = p.brazo[1], k = sorbo(s) * e;
    b.adelante += 0.75 * e; b.codo += 1.0 * e;
    p.cabeceo -= 0.22 * k; p.parpado = Math.max(p.parpado, 0.6 * k);
  } },
  leer: { dur: 7, peso: 2, objeto: 'libro', cuelga: [0, 0], mover: (u, p, s) => {
    leer(p, env(u, 0, 0.1, 0.9, 1), s);
    p.brazo[0].muneca += 0.6 * env(u, 0.45, 0.5, 0.55, 0.6); // da vuelta la página
  } },
  teclear: { dur: 6, peso: 2, objeto: 'laptop', mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.brazo.forEach((b, i) => { b.adelante += 0.25 * e; b.muneca += 0.2 * Math.sin(s * 24 + i * 1.3) * e; });
    p.cabeceo += 0.3 * e;
  } },
  jugar: { dur: 4.5, peso: 2, objeto: 'pelota', mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.brazo[1].adelante += 0.7 * e; p.brazo[1].codo += 0.6 * e;
    p.cabeceo -= 0.14 * Math.sin(Math.PI * ((s * 1.5) % 1)) * e;
  } },
  // Muerde una galleta cada 1,8 s y mastica con la boca.
  comer: { dur: 4.4, peso: 2, objeto: 'galleta', mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1), b = p.brazo[1], k = env((s % 1.8) / 1.8, 0.1, 0.3, 0.45, 0.6) * e;
    b.adelante += (0.6 + 0.35 * k) * e; b.codo += (0.9 + 0.5 * k) * e;
    p.boca = Math.max(p.boca, k * 0.7 + 0.3 * Math.max(0, Math.sin(s * 11)) * e * (1 - k)); p.cabeceo -= 0.08 * k;
  } },
  // Libreta en la mano izquierda, la derecha escribe; de vez en cuando levanta la vista a pensar.
  escribir: { dur: 6, peso: 2, objeto: 'libreta', mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), piensa = env((s % 3.4) / 3.4, 0.7, 0.78, 0.92, 1);
    p.brazo[0].adelante += 0.55 * e; p.brazo[0].codo += 0.7 * e;
    p.brazo[1].adelante += 0.5 * e; p.brazo[1].codo += 0.75 * e; p.brazo[1].muneca += 0.18 * Math.sin(s * 22) * e * (1 - piensa);
    p.cabeceo += (0.3 - 0.45 * piensa) * e; p.ladeo += 0.12 * piensa * e; p.ceja += 0.3 * piensa * e;
  } },
  // Cubo de colores: gira las caras con las dos manos y al final lo levanta, resuelto.
  cubo: { dur: 5.5, peso: 2, objeto: 'cubo', mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.92, 1), listo = env(u, 0.78, 0.84, 0.94, 1);
    p.brazo.forEach((b, i) => { b.adelante += (0.55 + 0.9 * listo) * e; b.codo += 0.7 * e; b.muneca += 0.35 * Math.sin(s * 9 + i * Math.PI) * e * (1 - listo); });
    p.cabeceo += (0.3 - 0.45 * listo) * e; p.ceja += 0.6 * listo; p.boca = Math.max(p.boca, 0.5 * listo);
  } },
  // Consolita: pulgares a toda velocidad y el cuerpo que acompaña las curvas del juego.
  consolita: { dur: 6, peso: 2, objeto: 'consolita', mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.brazo.forEach((b, i) => { b.adelante += 0.55 * e; b.codo += 0.75 * e; b.muneca += 0.12 * Math.sin(s * 26 + i * 2) * e; });
    p.cabeceo += 0.32 * e; p.lado += 0.07 * Math.sin(s * 1.6) * e; p.gira += 0.05 * Math.sin(s * 1.6) * e; p.ceja -= 0.25 * e;
  } },

  // Reacciones al final de un turno ajeno.
  aplaudir: { dur: 2.2, peso: 0, cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.8, 1), golpe = Math.abs(Math.sin(s * 11)) * e;
    p.brazo.forEach(b => { b.adelante += 0.95 * e; b.codo += (0.9 + 0.35 * golpe) * e; b.alza -= 0.25 * golpe; });
    p.boca = Math.max(p.boca, 0.45 * e); p.parpado = Math.max(p.parpado, 0.35 * e); p.ceja += 0.3 * e; p.rebote += 0.008 * golpe;
  } },
  reir: { dur: 2.4, peso: 0, mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.75, 1), ja = Math.abs(Math.sin(s * 9));
    p.cabeceo -= 0.22 * e; p.inclina -= 0.06 * e; p.respira += 0.03 * ja * e; p.rebote += 0.012 * ja * e;
    p.boca = Math.max(p.boca, (0.45 + 0.5 * ja) * e); p.parpado = Math.max(p.parpado, 0.75 * e); p.ceja += 0.35 * e;
    p.brazo[1].adelante += 0.5 * e; p.brazo[1].codo += 1.0 * e; // una mano a la panza
  } },
  sorpresa: { dur: 1.9, peso: 0, mover: (u, p) => {
    const e = env(u, 0, 0.08, 0.7, 1);
    p.inclina -= 0.14 * e; p.cabeceo -= 0.12 * e; p.ceja += 0.9 * e; p.boca = Math.max(p.boca, 0.75 * e); p.parpado *= 1 - e;
    p.brazo.forEach(b => { b.adelante += 0.5 * e; b.codo += 0.6 * e; b.alza += 0.25 * e; });
  } },

  // De pie, junto a un punto de interés. Duran lo que diga quien las pide.
  mirar: { dur: 5, peso: 0, mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.cabeceo -= 0.08 * e; p.ladeo += 0.08 * Math.sin(s * 0.6) * e;
    for (const b of p.brazo) b.adelante -= 0.25 * e;
  } },
  manos: { dur: 5, peso: 0, cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1);
    p.brazo.forEach((b, i) => { b.adelante += 0.35 * e; b.muneca += 0.25 * Math.sin(s * 9 + i * 2) * e; b.codo += 0.15 * Math.max(0, Math.sin(s * 4.5 + i * 3)) * e; });
    p.cabeceo += 0.1 * e; p.rebote += 0.006 * Math.abs(Math.sin(s * 4.5)) * e;
  } },
  alcanzar: { dur: 6, peso: 0, objeto: 'libro', cuelga: [1, 0], mover: (u, p, s) => {
    const r = env(u, 0, 0.12, 0.32, 0.42); // estira el brazo al estante
    p.brazo[1].adelante += 2.6 * r; p.cabeceo -= 0.3 * r; p.rebote += 0.03 * r;
    leer(p, env(u, 0.38, 0.48, 0.92, 1), s); // y hojea lo que encontró
  } },
  regar: { dur: 5, peso: 0, objeto: 'regadera', mover: (u, p) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.brazo[1].adelante += 0.9 * e; p.brazo[1].codo -= 0.15 * e; // desde el brazo colgado, hacia adelante
    p.cabeceo += 0.25 * e; p.inclina += 0.06 * e;
  } },
  oler: { dur: 5, peso: 0, mover: (u, p, s) => {
    const e = env(u, 0, 0.2, 0.8, 1);
    p.inclina += 0.35 * e; p.cabeceo += 0.25 * e; p.parpado = Math.max(p.parpado, 0.9 * e); p.ceja += 0.4 * e; p.respira += 0.04 * Math.sin(s * 2.4) * e;
  } },
  calentarse: { dur: 5, peso: 0, cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.88, 1);
    p.brazo.forEach((b, i) => { b.adelante += 0.6 * e; b.muneca += 0.3 * Math.sin(s * 5 + i * Math.PI) * e; });
    p.parpado = Math.max(p.parpado, 0.45 * e);
  } },
  // Tira un dardo cada 2,2 s: lleva el brazo atrás y arriba y lo suelta de golpe.
  dardos: { dur: 5, peso: 0, cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 2.2) / 2.2, b = p.brazo[1];
    b.adelante += (0.7 + 1.3 * env(v, 0.05, 0.3, 0.4, 0.52)) * e; b.codo += 1.3 * env(v, 0.05, 0.3, 0.36, 0.46) * e;
    p.cabeceo -= 0.06 * e;
  } },
  // Pinball: las dos manos en los botones de los costados, golpes cortos y algún empujón de cadera a la máquina.
  pinball: { dur: 5, peso: 0, cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), empujon = env((s % 3.1) / 3.1, 0.6, 0.65, 0.7, 0.8);
    p.brazo.forEach((b, i) => { b.adelante += 0.4 * e; b.codo += 0.3 * e; b.muneca += 0.4 * Math.max(0, Math.sin(s * 13 + i * 2.3)) * e; });
    p.inclina += (0.16 + 0.1 * empujon) * e; p.cabeceo += 0.22 * e; p.lado += 0.08 * empujon; p.ceja -= 0.3 * e;
    p.rebote += 0.01 * Math.abs(Math.sin(s * 6.5)) * e;
  } },
  // Joystick con las dos manos, el cuerpo dobla con el juego y la cabeza arriba, a la tele.
  mando: { dur: 5, peso: 0, objeto: 'mando', cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), curva = Math.sin(s * 1.3) * e;
    p.brazo.forEach((b, i) => { b.adelante += 0.55 * e; b.codo += 0.8 * e; b.muneca += 0.12 * Math.sin(s * 24 + i * 1.7) * e; });
    p.lado += 0.1 * curva; p.gira += 0.08 * curva; p.inclina += 0.08 * e; p.cabeceo -= 0.05 * e; p.ceja -= 0.2 * e;
    p.boca = Math.max(p.boca, 0.3 * Math.max(0, Math.sin(s * 0.9 - 1)) * e);
  } },
  // Guitarra: la izquierda en el mástil, la derecha rasguea; cabeceo al ritmo y canta a ratos.
  guitarra: { dur: 5, peso: 0, objeto: 'guitarra', cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), golpe = Math.sin(s * 9);
    p.brazo[0].adelante += 0.75 * e; p.brazo[0].alza += 0.3 * e; p.brazo[0].codo += 0.9 * e;
    p.brazo[1].adelante += 0.35 * e; p.brazo[1].codo += (0.6 + 0.35 * golpe) * e;
    p.cabeceo += 0.1 * Math.sin(s * 4.5) * e; p.ladeo += 0.08 * Math.sin(s * 2.25) * e; p.piernas += 0.15 * Math.max(0, Math.sin(s * 4.5)) * e;
    p.boca = Math.max(p.boca, 0.55 * Math.max(0, Math.sin(s * 7)) * env((s % 4) / 4, 0.4, 0.5, 0.85, 0.95) * e); p.parpado = Math.max(p.parpado, 0.4 * e);
  } },
  // Se agacha y le pasa la mano al gato, despacio.
  acariciar: { dur: 5, peso: 0, cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.85, 1);
    p.inclina += 0.42 * e; p.cabeceo += 0.3 * e; p.rebote -= 0.04 * e;
    p.brazo[1].adelante += (1.0 + 0.25 * Math.sin(s * 3)) * e; p.brazo[1].codo += (0.2 + 0.2 * Math.sin(s * 3 + 1)) * e;
    p.parpado = Math.max(p.parpado, 0.5 * e); p.boca = Math.max(p.boca, 0.2 * e);
  } },
  // Golf: mira la pelota, lleva el palo atrás y golpea cada 3,6 s; después sigue la pelota con la cabeza.
  golf: { dur: 5, peso: 0, objeto: 'palo', cuelga: [0.6, 0.6], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), v = golpe(s);
    p.brazo.forEach(b => { b.adelante += 0.35 * e; b.codo += 0.15 * e; });
    p.gira += v * 0.3 * e; p.inclina += 0.22 * e; p.cabeceo += 0.32 * e;
    p.giroCabeza += 0.5 * env((s % 3.6) / 3.6, 0.45, 0.55, 0.85, 0.95) * e;
  } },
  // Ajedrez: piensa con la mano en el mentón y cada tanto se inclina a mover una pieza.
  ajedrez: { dur: 5, peso: 0, cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), mueve = env((s % 4.6) / 4.6, 0.55, 0.68, 0.8, 0.92), piensa = e * (1 - mueve);
    p.brazo[1].adelante += (1.3 * piensa + 0.9 * mueve) * e; p.brazo[1].codo += (1.7 * piensa + 0.2 * mueve) * e;
    p.inclina += (0.12 + 0.22 * mueve) * e; p.cabeceo += (0.32 + 0.1 * mueve) * e; p.ceja -= 0.3 * piensa;
  } },
  // Hockey de aire: la mano sobre el mazo, de un lado al otro a toda velocidad.
  hockey: { dur: 5, peso: 0, cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), va = Math.sin(s * 4.2) + 0.4 * Math.sin(s * 9.1);
    p.brazo[1].adelante += 0.65 * e; p.brazo[1].codo += 0.4 * e;
    p.gira += 0.22 * va * e; p.lado += 0.06 * va * e; p.inclina += 0.22 * e; p.cabeceo += 0.25 * e; p.ceja -= 0.3 * e;
  } },
  // Máquina de baile: pasos alternados, rebote y brazos que van y vienen.
  bailar: { dur: 5, peso: 0, cuelga: [0.5, 0.5], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), f = Math.sin(s * 5.6);
    p.piernas += 0.55 * f * e; p.rebote += 0.035 * Math.abs(f) * e; p.lado += 0.07 * f * e;
    p.brazo[0].adelante += (0.4 + 0.7 * f) * e; p.brazo[1].adelante += (0.4 - 0.7 * f) * e;
    p.cabeceo += 0.08 * Math.sin(s * 11.2) * e; p.boca = Math.max(p.boca, 0.35 * e);
  } },
  // Bochas: lleva el brazo atrás y suelta la bocha por abajo, agachado, cada 3,2 s.
  bochas: { dur: 5, peso: 0, cuelga: [1, 1], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.2) / 3.2, atras = env(v, 0.05, 0.3, 0.34, 0.42), tira = env(v, 0.38, 0.48, 0.6, 0.85);
    p.brazo[1].adelante += (1.3 * tira - 0.7 * atras) * e; p.brazo[1].codo += 0.2 * e;
    p.inclina += (0.12 + 0.18 * (atras + tira)) * e; p.rebote -= 0.03 * (atras + tira) * e; p.cabeceo -= 0.1 * tira;
  } },
  // Brindis: levanta el vaso hacia el otro, choca y toma.
  brindar: { dur: 5, peso: 0, objeto: 'bebida', cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), arriba = env(s / 2.4, 0.1, 0.35, 0.6, 0.8), b = p.brazo[1], k = s > 2.2 ? sorbo(s) * e : 0;
    b.adelante += (0.75 + 0.9 * arriba) * e; b.codo += (1.0 - 0.7 * arriba) * e;
    p.cabeceo -= 0.22 * k; p.parpado = Math.max(p.parpado, 0.6 * k + 0.3 * arriba); p.boca = Math.max(p.boca, 0.4 * arriba); p.ceja += 0.4 * arriba;
  } },
  charlar: { dur: 5, peso: 0, cuelga: [1, 0.6], mover: (u, p, s) => charla(p, env(u, 0, 0.06, 0.94, 1), s, 0) },

  // Encuentros de a dos (las pide `Rutinas` por encima de la acción del punto).
  responder: { dur: 5, peso: 0, cuelga: [1, 0.6], mover: (u, p, s) => charla(p, env(u, 0, 0.06, 0.94, 1), s, 1) },
  // Chocan los cinco: el brazo derecho sube, palmada y un saltito.
  chocar: { dur: 1.5, peso: 0, cuelga: [1, 0], mover: (u, p) => {
    const e = env(u, 0.05, 0.38, 0.62, 0.95), golpe = env(u, 0.4, 0.46, 0.5, 0.6);
    p.brazo[1].adelante += 2.1 * e; p.brazo[1].alza -= 0.2 * e; p.brazo[1].muneca -= 0.5 * golpe;
    p.inclina += 0.1 * e; p.rebote += 0.03 * golpe; p.boca = Math.max(p.boca, 0.5 * e); p.ceja += 0.5 * e;
  } },
  festejar: { dur: 2, peso: 0, cuelga: [0, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.8, 1), salto = Math.abs(Math.sin(s * 7));
    p.brazo.forEach((b, i) => { b.adelante += (2.4 + 0.2 * Math.sin(s * 14 + i * Math.PI)) * e; b.alza += 0.3 * e; });
    p.rebote += 0.045 * salto * e; p.cabeceo -= 0.15 * e; p.boca = Math.max(p.boca, 0.7 * e); p.parpado = Math.max(p.parpado, 0.5 * e);
  } },
};

export const SENTADAS = (Object.keys(ACCIONES) as Accion[]).filter((a): a is Sentada => ACCIONES[a].peso > 0);

// ---------------------------------------------------------------- objetos de mano

/** Geometrías y materiales compartidos por todas las copias: piezas chicas que viven mientras dura la página. */
const cache = new Map<string, THREE.Mesh[]>();
const MATS = new Map<string, THREE.Material>();
const mat = (color: string, brilla = false) => {
  const k = `${color}|${brilla}`;
  let m = MATS.get(k);
  if (!m) MATS.set(k, m = brilla ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }));
  return m;
};
const pieza = (g: THREE.BufferGeometry, color: string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], brilla = false) => {
  const m = new THREE.Mesh(g, mat(color, brilla));
  m.position.set(...pos); m.rotation.set(...rot);
  return m;
};
function piezas(o: Objeto): THREE.Mesh[] {
  let p = cache.get(o);
  if (p) return p;
  switch (o) {
    case 'vaso': p = [pieza(new THREE.CylinderGeometry(0.034, 0.027, 0.09, 10), '#e0a03a', [0, 0.045, 0]), pieza(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 10), '#fff6e0', [0, 0.095, 0])]; break;
    case 'taza': p = [pieza(new THREE.CylinderGeometry(0.036, 0.032, 0.065, 10), '#f2eee6', [0, 0.032, 0]), pieza(new THREE.TorusGeometry(0.02, 0.007, 4, 8), '#f2eee6', [0.04, 0.035, 0], [0, 0, 0]), pieza(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 10), '#5a3420', [0, 0.064, 0])]; break;
    case 'celular': p = [pieza(new THREE.BoxGeometry(0.055, 0.1, 0.012), '#25252e', [0, 0, 0]), pieza(new THREE.PlaneGeometry(0.046, 0.086), '#8fe8ff', [0, 0, 0.0065], [0, 0, 0], true)]; break;
    case 'libro': p = [pieza(new THREE.BoxGeometry(0.14, 0.17, 0.03), '#b0383a', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.13, 0.16, 0.032), '#f4ecd8', [0, 0, 0.002])]; break;
    case 'laptop': p = [pieza(new THREE.BoxGeometry(0.24, 0.014, 0.16), '#9aa0aa', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.24, 0.15, 0.01), '#5a606a', [0, 0.075, -0.085], [-0.25, 0, 0]), pieza(new THREE.PlaneGeometry(0.21, 0.125), '#9fd8ff', [0, 0.075, -0.078], [-0.25, 0, 0], true)]; break;
    case 'pelota': p = [pieza(new THREE.SphereGeometry(0.036, 10, 8), '#e8483a', [0, 0, 0])]; break;
    case 'regadera': p = [pieza(new THREE.CylinderGeometry(0.05, 0.055, 0.09, 10), '#4a9a6a', [0, 0.045, 0]), pieza(new THREE.CylinderGeometry(0.008, 0.014, 0.11, 6), '#4a9a6a', [0, 0.07, 0.08], [1.0, 0, 0]), pieza(new THREE.TorusGeometry(0.03, 0.007, 4, 8, Math.PI), '#4a9a6a', [0, 0.09, -0.01], [0, Math.PI / 2, 0])]; break;
    case 'galleta': p = [pieza(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 10), '#c98a44', [0, 0, 0], [Math.PI / 2, 0, 0]), pieza(new THREE.BoxGeometry(0.05, 0.016, 0.006), '#4a2a1a', [0.008, 0.01, 0.008], [0, 0, 0.6])]; break;
    case 'libreta': p = [pieza(new THREE.BoxGeometry(0.13, 0.16, 0.014), '#3b5dc9', [0.09, 0, 0]), pieza(new THREE.BoxGeometry(0.115, 0.145, 0.016), '#f6f0de', [0.095, 0, 0.002]), pieza(new THREE.BoxGeometry(0.012, 0.012, 0.11), '#f2c240', [0, 0.01, 0.02], [0.5, 0, 0])]; break;
    case 'cubo': p = [pieza(new THREE.BoxGeometry(0.07, 0.07, 0.07), '#202028', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.06, 0.06, 0.004), '#e8483a', [0, 0, 0.035]), pieza(new THREE.BoxGeometry(0.06, 0.004, 0.06), '#f2d040', [0, 0.035, 0]), pieza(new THREE.BoxGeometry(0.004, 0.06, 0.06), '#3a7ae8', [-0.035, 0, 0])]; break;
    case 'consolita': p = [pieza(new THREE.BoxGeometry(0.15, 0.075, 0.022), '#9aa0b4', [0, 0, 0]), pieza(new THREE.PlaneGeometry(0.065, 0.048), '#9be26a', [0, 0.004, 0.012], [0, 0, 0], true), pieza(new THREE.BoxGeometry(0.02, 0.02, 0.008), '#e8483a', [0.052, 0, 0.012]), pieza(new THREE.BoxGeometry(0.022, 0.008, 0.008), '#2a2a36', [-0.052, 0, 0.012])]; break;
    case 'mando': p = [pieza(new THREE.BoxGeometry(0.12, 0.035, 0.06), '#2c2c3a', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.04, 0.04, 0.07), '#2c2c3a', [0.065, -0.006, -0.012]), pieza(new THREE.BoxGeometry(0.04, 0.04, 0.07), '#2c2c3a', [-0.065, -0.006, -0.012]), pieza(new THREE.BoxGeometry(0.03, 0.012, 0.025), '#e8483a', [0.03, 0.02, 0.008])]; break;
    case 'guitarra': p = [
      pieza(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12), '#d07a34', [0, 0, 0], [Math.PI / 2, 0, 0]),
      pieza(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), '#d07a34', [0.13, 0, 0], [Math.PI / 2, 0, 0]),
      pieza(new THREE.CylinderGeometry(0.035, 0.035, 0.062, 10), '#2a1a14', [0.07, 0, 0], [Math.PI / 2, 0, 0]),
      pieza(new THREE.BoxGeometry(0.3, 0.035, 0.025), '#5a3420', [0.34, 0, 0.01]),
      pieza(new THREE.BoxGeometry(0.07, 0.05, 0.025), '#2a1a14', [0.52, 0, 0.01]),
    ]; break;
    case 'palo': p = [pieza(new THREE.CylinderGeometry(0.009, 0.009, 0.52, 6), '#c4c8d0', [0, -0.26, 0]), pieza(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), '#24242c', [0, -0.03, 0]), pieza(new THREE.BoxGeometry(0.11, 0.03, 0.035), '#3a3a44', [0.04, -0.52, 0])]; break;
  }
  cache.set(o, p);
  return p;
}

/** Un objeto para una copia: grupo propio con mallas que comparten geometría y material. */
export function crearObjeto(o: Objeto) {
  const g = new THREE.Group();
  for (const m of piezas(o)) { const c = m.clone(); c.castShadow = false; g.add(c); }
  g.name = o;
  return g;
}

/**
 * Dónde va cada objeto respecto de la mano, en el espacio del personaje (+z adelante), y cómo se orienta.
 * `u`/`seg`: avance de la acción, para la pelota que sube y la regadera que se inclina.
 */
export function ubicar(o: Objeto, u: number, seg: number, pos: THREE.Vector3, rot: THREE.Euler) {
  rot.set(0, 0, 0); pos.set(0, 0, 0.03);
  if (o === 'vaso' || o === 'taza') {
    pos.set(0, -0.01, 0.035); rot.set(-1.1 * sorbo(seg), 0, 0);
  } else if (o === 'celular') { pos.set(0.01, 0.045, 0.05); rot.set(-0.7, 0.3, 0); }
  else if (o === 'libro') { pos.set(0.07, 0.04, 0.09); rot.set(-0.5, 0, 0); }
  else if (o === 'pelota') pos.set(0, 0.05 + 0.2 * Math.sin(Math.PI * ((seg * 1.5) % 1)), 0.04);
  else if (o === 'regadera') { pos.set(0, -0.02, 0.05); rot.set(0.6 * env(u, 0.2, 0.3, 0.75, 0.85), 0, 0); }
  else if (o === 'galleta') pos.set(0, 0.02, 0.04);
  else if (o === 'libreta') { pos.set(0.01, 0.0, 0.07); rot.set(-1.0, 0, 0); }
  else if (o === 'cubo') { pos.set(0.05, 0.03, 0.06); rot.set(0.4 * Math.sin(seg * 3), 0.6 * Math.sin(seg * 2.1), 0); }
  else if (o === 'consolita' || o === 'mando') { pos.set(0.07, 0.02, 0.06); rot.set(-0.8, 0, 0); }
  else if (o === 'guitarra') { pos.set(0.03, -0.03, 0.08); rot.set(0, 0, 0.5); }
  else if (o === 'palo') { pos.set(0.06, 0, 0.05); rot.set(0.25, 0, golpe(seg) * 0.45); }
}
