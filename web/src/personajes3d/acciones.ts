// Acciones de reposo y de pie de los personajes 3D, y los objetos de mano que aparecen con ellas.
// Cada acción suma a los canales del animador, como los gestos: `u` va de 0 a 1 en su duración y `seg` son los
// segundos desde que empezó (para los ciclos que no dependen de cuánto dure). El brazo 1 es el derecho.
import * as THREE from 'three';
import type { AccionDePie } from '../salas';
import type { Canales } from './animacion';

export type Objeto = 'vaso' | 'taza' | 'celular' | 'libro' | 'laptop' | 'pelota' | 'regadera'
  | 'galleta' | 'libreta' | 'cubo' | 'consolita' | 'mando' | 'guitarra' | 'palo' | 'taco' | 'paleta' | 'peluche' | 'maceta' | 'marcador';
/** Reacciones al final de un turno ajeno: no se sortean, las pide `Rutinas`. */
export type Reaccion = 'aplaudir' | 'reir' | 'sorpresa';
export type Sentada = 'estirarse' | 'bostezar' | 'rascarse' | 'tamborilear' | 'celular' | 'contemplar' | 'dormitar' | 'beber' | 'leer' | 'teclear' | 'jugar'
  | 'comer' | 'escribir' | 'cubo' | 'consolita' | Reaccion;
/**
 * En los encuentros: `responder` es `charlar` a contratiempo (uno habla mientras el otro escucha); `charla3`, la
 * charla de a tres (cada uno con su adelanto); `mostrar` y `mirarAlgo`, uno le muestra el celular al otro; `servir`
 * y `recibir`, uno le alcanza el vaso al otro; al final de un juego, uno festeja y el otro se lamenta. En `prestar`,
 * uno le da algo al otro (`tomar`), que lo hojea (un libro), lo examina (una planta) o lo abraza (un peluche); en la
 * pizarra, uno explica y el otro atiende; en un juego con público, el tercero alienta.
 */
export type Encuentro = 'responder' | 'chocar' | 'festejar' | 'lamentarse' | 'charla3' | 'mostrar' | 'mirarAlgo' | 'servir' | 'recibir'
  | 'tomar' | 'hojear' | 'examinar' | 'abrazar' | 'atender' | 'alentar';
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
  /** Entre qué avances (`u`) se ve el objeto: sale cuando la mano sube y se va antes de que baje. */
  ve?: [number, number];
  /**
   * La mano derecha va al encuentro del otro (`Personaje3D.con`): `peso` de 0 a 1, `alto` sobre la altura media de
   * los dos hombros y `hueco`, cuánto antes del medio se frena (el ancho del vaso; negativo, pasa del medio). De pie,
   * da un paso hacia el otro lo que le falte al brazo, mientras `cerca` > 0.
   */
  alcanza?: { peso: (u: number, seg: number) => number; cerca: (u: number, seg: number) => number; alto: number; hueco: number };
  /**
   * La mano derecha lleva el objeto a la boca (`Personaje3D.aLaBoca`): [peso de 0 a 1, cuánto toca la boca (0: lo
   * sostiene abajo; 1: el sorbo o el mordisco)].
   */
  boca?: (u: number, seg: number) => [number, number];
  /** Los momentos fuertes, en segundos desde que empieza (`dur`: lo que dura esta vez). Para la cámara. */
  picos?: (dur: number) => number[];
  mover: (u: number, p: Canales, seg: number) => void;
};

/** Lleva el vaso a la boca y toma un sorbo cada 2,6 s (uno solo sentado; varios de pie, en la barra). */
const sorbo = (seg: number) => env((seg % 2.6) / 2.6, 0.3, 0.42, 0.62, 0.74);
/** Momentos fuertes que se repiten: cada `periodo` s, el primero a los `en` s. */
const cada = (periodo: number, en: number) => (d: number) => Array.from({ length: Math.max(0, Math.ceil((d - en) / periodo)) }, (_, k) => en + k * periodo);
/** Golpe de golf cada 3,6 s: de -1 (palo atrás) a 1 (después del golpe). */
const golpe = (seg: number) => { const v = (seg % 3.6) / 3.6; return -env(v, 0.05, 0.3, 0.38, 0.4) + env(v, 0.38, 0.44, 0.7, 0.95); };
/**
 * Pool: un tiro cada 5,6 s, a los 1,4 s del ciclo; la otra mitad espera de pie (así el segundo, que empieza medio ciclo
 * adelantado, arranca parado y tira cuando el otro terminó). `abajoPool`: cuánto está agachado (también lo usa el taco).
 */
export const POOL = { periodo: 5.6, tiro: 1.4 };
const abajoPool = (seg: number) => env((seg % POOL.periodo) / POOL.periodo, 0.03, 0.15, 0.36, 0.48);
/**
 * Ping pong: un golpe propio cada 1,7 s, a los 3/4 del ciclo; el otro, medio ciclo adelantado, devuelve a contratiempo
 * (y saca primero). La mesa lo usa para que la pelota vaya con los golpes.
 */
export const PINGPONG = { periodo: 1.7, golpe: 1.275 };
/** Cada frase de una charla de pie o en el sofá dura un tramo. */
export const TRAMO = 2.8;
const CHARLAS: Partial<Record<Accion, [number, number]>> = { charlar: [2, 0], responder: [2, 1], charla3: [3, 0] };
/** En una charla, si le toca hablar `seg` segundos después de empezar; null si la acción no es una charla. */
export function hablaEnCharla(a: Accion, seg: number) {
  const c = CHARLAS[a];
  return c ? Math.floor(seg / TRAMO + c[1]) % c[0] === 0 : null;
}
/**
 * Charla: habla uno de cada `n` tramos (`fase` 1, a contratiempo). De a tres, cada uno entra con su adelanto (0, 2,8
 * y 5,6 s) y hablan por turno. Quien habla se dirige al otro (`dirige`): abre la mano, lo señala o se inclina hacia
 * él, un gesto por frase. Quien escucha dice «ajá» a mitad de la frase y asiente cuando el otro la termina; el que
 * sigue toma aire antes de hablar.
 */
const charla = (p: Canales, e: number, seg: number, fase: number, n = 2) => {
  const x = seg / TRAMO + fase, k = Math.floor(x), u = x - k, mio = k % n === 0, sigo = (k + 1) % n === 0;
  const habla = mio ? env(u, 0, 0.1, 0.88, 1) * e : 0, escucha = mio ? 0 : e;
  p.boca = Math.max(p.boca, habla * Math.max(0, Math.sin(seg * 13.1) * 0.6 + Math.sin(seg * 7.3 + 1.3) * 0.5));
  p.dirige = Math.max(p.dirige, habla);
  const b = p.brazo[1], g = (k + Math.round(fase * 2)) % 3;
  if (g === 0) { b.adelante += (0.9 + 0.2 * Math.sin(seg * 2.3)) * habla; b.codo += (0.85 + 0.2 * Math.sin(seg * 3.1)) * habla; b.alza += 0.3 * habla; b.muneca += 0.45 * habla; }
  else if (g === 1) { b.adelante += (1.25 + 0.1 * Math.sin(seg * 1.7)) * habla; b.codo += (0.35 + 0.25 * Math.max(0, Math.sin(seg * 6))) * habla; b.alza += 0.15 * habla; }
  else {
    p.inclina += 0.12 * habla;
    p.brazo.forEach((c, i) => { c.adelante += 0.7 * habla; c.codo += 0.9 * habla; c.muneca += 0.3 * Math.sin(seg * 2 + i * 2) * habla; });
  }
  p.ceja += 0.35 * habla + 0.25 * Math.max(0, Math.sin(seg * 4.4)) * habla; p.ladeo += 0.08 * Math.sin(seg * 0.9) * e;
  // Escucha: «ajá» a mitad de la frase y un cabeceo claro cuando el otro termina; si sigue, toma aire.
  const aja = env(u, 0.45, 0.52, 0.6, 0.7), fin = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.84) / 0.16)));
  p.cabeceo += (0.08 * aja + 0.17 * fin) * escucha; p.ceja += (0.3 * aja + 0.2 * fin) * escucha;
  if (sigo) { const aire = env(u, 0.8, 0.92, 1, 1.01) * escucha; p.boca = Math.max(p.boca, 0.18 * aire); p.inclina += 0.04 * aire; p.ceja += 0.2 * aire; }
};const leer = (p: Canales, e: number, seg: number) => {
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
  beber: { dur: 3.4, peso: 3, sutil: true, objeto: 'bebida', cuelga: [1, 0], boca: (u, s) => [env(u, 0, 0.18, 0.82, 1), sorbo(s)], mover: (u, p, s) => {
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
  comer: { dur: 4.4, peso: 2, objeto: 'galleta', boca: (u, s) => [env(u, 0, 0.12, 0.88, 1), env((s % 1.8) / 1.8, 0.1, 0.3, 0.45, 0.6)], mover: (u, p, s) => {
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
  aplaudir: { dur: 2.2, peso: 0, cuelga: [0, 0], picos: d => [0.3 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.12, 0.8, 1), golpe = Math.abs(Math.sin(s * 11)) * e;
    p.brazo.forEach(b => { b.adelante += 0.95 * e; b.codo += (0.9 + 0.35 * golpe) * e; b.alza -= 0.25 * golpe; });
    p.boca = Math.max(p.boca, 0.45 * e); p.parpado = Math.max(p.parpado, 0.35 * e); p.ceja += 0.3 * e; p.rebote += 0.008 * golpe;
  } },
  reir: { dur: 2.4, peso: 0, picos: d => [0.25 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.75, 1), ja = Math.abs(Math.sin(s * 9));
    p.cabeceo -= 0.22 * e; p.inclina -= 0.06 * e; p.respira += 0.03 * ja * e; p.rebote += 0.012 * ja * e;
    p.boca = Math.max(p.boca, (0.45 + 0.5 * ja) * e); p.parpado = Math.max(p.parpado, 0.75 * e); p.ceja += 0.35 * e;
    p.brazo[1].adelante += 0.5 * e; p.brazo[1].codo += 1.0 * e; // una mano a la panza
  } },
  sorpresa: { dur: 1.9, peso: 0, picos: d => [0.1 * d], mover: (u, p) => {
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
  // Gramófono: las manos como en `manos` (le da cuerda, acomoda el brazo); cada vez que la púa cae en el disco, un
  // momento fuerte, y ahí suena (`sonido.ts`).
  gramofono: { dur: 5, peso: 0, cuelga: [0, 0], picos: cada(2.4, 0.7), mover: (u, p, s) => ACCIONES.manos.mover(u, p, s) },
  alcanzar: { dur: 6, peso: 0, objeto: 'libro', cuelga: [1, 0], ve: [0.4, 0.92], mover: (u, p, s) => {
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
  // Tira un dardo cada 2,2 s: apunta con el brazo atrás y arriba, se echa hacia adelante al soltarlo (a los 0,88 s)
  // y reacciona a donde cayó: uno bueno (cejas y un saltito) o uno malo (ladea la cabeza).
  dardos: { dur: 5, peso: 0, cuelga: [1, 0], picos: cada(2.2, 0.88), mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 2.2) / 2.2, b = p.brazo[1], suelta = env(v, 0.36, 0.42, 0.5, 0.62);
    const cae = env(v, 0.55, 0.62, 0.8, 0.92) * e, bueno = Math.sin(Math.floor(s / 2.2) * 2.3 + 0.5) > 0;
    b.adelante += (0.7 + 1.3 * env(v, 0.05, 0.3, 0.4, 0.52)) * e; b.codo += 1.3 * env(v, 0.05, 0.3, 0.36, 0.46) * e;
    p.cabeceo -= 0.06 * e; p.inclina += (0.1 * suelta - 0.04 * env(v, 0.1, 0.3, 0.36, 0.4)) * e; p.ceja -= 0.25 * env(v, 0.1, 0.25, 0.36, 0.42) * e;
    if (bueno) { p.ceja += 0.5 * cae; p.boca = Math.max(p.boca, 0.35 * cae); p.rebote += 0.015 * cae; }
    else { p.ladeo += 0.12 * cae; p.ceja -= 0.2 * cae; }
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
  golf: { dur: 5, peso: 0, objeto: 'palo', cuelga: [0.6, 0.6], picos: cada(3.6, 1.44), mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.9, 1), v = golpe(s);
    p.brazo.forEach(b => { b.adelante += 0.35 * e; b.codo += 0.15 * e; });
    p.gira += v * 0.3 * e; p.inclina += 0.22 * e; p.cabeceo += 0.32 * e;
    p.giroCabeza += 0.5 * env((s % 3.6) / 3.6, 0.45, 0.55, 0.85, 0.95) * e;
  } },
  // Ajedrez: piensa con la mano en el mentón y cada tanto se inclina a mover una pieza.
  ajedrez: { dur: 5, peso: 0, cuelga: [1, 0], picos: cada(4.6, 3.13), mover: (u, p, s) => {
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
  bochas: { dur: 5, peso: 0, cuelga: [1, 1], picos: cada(3.2, 1.54), mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.2) / 3.2, atras = env(v, 0.05, 0.3, 0.34, 0.42), tira = env(v, 0.38, 0.48, 0.6, 0.85);
    p.brazo[1].adelante += (1.3 * tira - 0.7 * atras) * e; p.brazo[1].codo += 0.2 * e;
    p.inclina += (0.12 + 0.18 * (atras + tira)) * e; p.rebote -= 0.03 * (atras + tira) * e; p.cabeceo -= 0.1 * tira;
  } },
  // Brindis: da un paso, levanta el vaso hacia el otro, los vasos se tocan (a los 1,15 s) y toma.
  brindar: {
    dur: 5, peso: 0, objeto: 'bebida', cuelga: [1, 0],
    alcanza: { peso: (_u, s) => env(s / 2.4, 0.12, 0.4, 0.58, 0.78), cerca: (_u, s) => env(s / 2.4, 0, 0.3, 0.7, 0.95), alto: 0.08, hueco: 0.075 },
    picos: () => [1.25],
    boca: (u, s) => [env(u, 0, 0.08, 0.92, 1) * env(s / 2.4, 0.78, 0.95, 9, 10), s > 2.2 ? sorbo(s) : 0],
    mover: (u, p, s) => {
      const e = env(u, 0, 0.08, 0.92, 1), arriba = env(s / 2.4, 0.1, 0.35, 0.6, 0.8), b = p.brazo[1], k = s > 2.2 ? sorbo(s) * e : 0;
      const clin = env(s, 1.1, 1.15, 1.2, 1.35);
      b.adelante += (0.75 + 0.9 * arriba) * e; b.codo += (1.0 - 0.7 * arriba) * e;
      p.cabeceo -= 0.22 * k; p.parpado = Math.max(p.parpado, 0.6 * k + 0.3 * arriba * (1 - clin)); p.boca = Math.max(p.boca, 0.4 * arriba + 0.3 * clin); p.ceja += 0.4 * arriba + 0.3 * clin;
      p.rebote += 0.012 * clin; p.dirige = Math.max(p.dirige, arriba * 0.6);
    },
  },
  charlar: { dur: 5, peso: 0, cuelga: [1, 0.6], mover: (u, p, s) => charla(p, env(u, 0, 0.06, 0.94, 1), s, 0) },

  // Encuentros de a dos (las pide `Rutinas` por encima de la acción del punto).
  responder: { dur: 5, peso: 0, cuelga: [1, 0.6], mover: (u, p, s) => charla(p, env(u, 0, 0.06, 0.94, 1), s, 1) },
  // Chocan los cinco: un paso, el brazo derecho sube, las manos se encuentran arriba en el medio y un saltito.
  chocar: {
    dur: 1.5, peso: 0, cuelga: [1, 0],
    alcanza: { peso: u => env(u, 0.1, 0.38, 0.55, 0.85), cerca: u => env(u, 0, 0.3, 0.65, 1), alto: 0.18, hueco: 0.015 },
    picos: d => [0.46 * d],
    mover: (u, p) => {
      const e = env(u, 0.05, 0.38, 0.62, 0.95), golpe = env(u, 0.4, 0.46, 0.5, 0.6);
      p.brazo[1].adelante += 2.1 * e; p.brazo[1].alza -= 0.2 * e; p.brazo[1].muneca -= 0.5 * golpe;
      p.inclina += 0.1 * e; p.rebote += 0.03 * golpe; p.boca = Math.max(p.boca, 0.5 * e); p.ceja += 0.5 * e;
    },
  },
  // Ganó: los dos puños arriba por turnos, saltitos y la cabeza hacia atrás; al final mira al otro (ver `Personaje3D`).
  festejar: { dur: 2, peso: 0, cuelga: [0, 0], picos: d => [0.3 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.1, 0.8, 1), salto = Math.abs(Math.sin(s * 7));
    p.brazo.forEach((b, i) => { const puno = Math.max(0, Math.sin(s * 7 + i * Math.PI)); b.adelante += (2.3 + 0.35 * puno) * e; b.alza += 0.3 * e; b.codo += 0.5 * (1 - puno) * e; });
    p.rebote += 0.05 * salto * e; p.cabeceo -= 0.2 * e; p.inclina -= 0.06 * e; p.boca = Math.max(p.boca, 0.75 * e); p.parpado = Math.max(p.parpado, 0.5 * e);
  } },
  // Perdió: las manos a la cabeza, la cabeza que niega y después los hombros y la mirada que caen.
  lamentarse: { dur: 2.4, peso: 0, cuelga: [0, 0], picos: d => [0.25 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.15, 0.75, 1), cae = env(u, 0.45, 0.65, 0.85, 1);
    p.brazo.forEach(b => { b.adelante += 2.1 * e * (1 - cae * 0.6); b.alza += 0.45 * e; b.codo += 1.7 * e; });
    p.giroCabeza += 0.28 * Math.sin(s * 8) * e * (1 - cae); p.cabeceo += (0.12 + 0.25 * cae) * e; p.inclina += (0.1 + 0.08 * cae) * e;
    p.ceja -= 0.5 * e; p.boca = Math.max(p.boca, 0.3 * e * (1 - cae)); p.parpado = Math.max(p.parpado, 0.35 * e + 0.25 * cae); p.rebote -= 0.025 * cae;
  } },
  charla3: { dur: 5, peso: 0, cuelga: [1, 0.6], mover: (u, p, s) => charla(p, env(u, 0, 0.06, 0.94, 1), s, 0, 3) },
  // Le muestra el celular al otro: da un paso y estira el brazo con la pantalla hacia él, comentando.
  mostrar: {
    dur: 5, peso: 0, objeto: 'celular', cuelga: [1, 0],
    alcanza: { peso: u => 0.85 * env(u, 0.05, 0.2, 0.85, 0.97), cerca: u => env(u, 0, 0.15, 0.85, 1), alto: 0.1, hueco: -0.05 },
    picos: d => [0.53 * d],
    mover: (u, p, s) => {
      const e = env(u, 0, 0.12, 0.88, 1), b = p.brazo[1];
      b.adelante += 1.35 * e; b.codo += 0.35 * e; b.muneca += 0.05 * Math.sin(s * 3) * e;
      p.inclina += 0.06 * e; p.ceja += 0.3 * e; p.ladeo += 0.1 * e;
      p.boca = Math.max(p.boca, 0.45 * Math.max(0, Math.sin(s * 11)) * env((s % 2.4) / 2.4, 0.1, 0.2, 0.5, 0.6) * e);
    },
  },
  // Se acerca a mirar lo que le muestran (un paso y se inclina sobre el celular), se sorprende y se ríe.
  mirarAlgo: {
    dur: 5, peso: 0, cuelga: [1, 1],
    alcanza: { peso: () => 0, cerca: u => env(u, 0.05, 0.2, 0.85, 1), alto: 0.1, hueco: 0.12 },
    picos: d => [0.53 * d],
    mover: (u, p, s) => {
      const e = env(u, 0, 0.15, 0.85, 1), wow = env(u, 0.5, 0.56, 0.7, 0.78), ja = env(u, 0.72, 0.78, 0.9, 0.98) * Math.abs(Math.sin(s * 9));
      p.inclina += 0.26 * e - 0.12 * wow; p.cabeceo += 0.26 * e * (1 - wow) - 0.1 * wow; p.ceja += 0.9 * wow + 0.3 * ja;
      p.boca = Math.max(p.boca, 0.75 * wow + 0.6 * ja); p.parpado = Math.max(p.parpado, 0.6 * ja); p.rebote += 0.012 * ja;
    },
  },
  // Le alcanza el vaso al otro: da un paso, lo levanta y estira el brazo; la mano llega a la del otro a la mitad.
  servir: {
    dur: 3, peso: 0, objeto: 'bebida', cuelga: [1, 0], ve: [0.08, 0.48],
    alcanza: { peso: u => env(u, 0.15, 0.38, 0.5, 0.68), cerca: u => env(u, 0.02, 0.25, 0.62, 0.9), alto: -0.04, hueco: 0.035 },
    picos: d => [0.47 * d],
    mover: (u, p) => {
      const e = env(u, 0, 0.12, 0.85, 1), da = env(u, 0.15, 0.38, 0.5, 0.68), b = p.brazo[1];
      b.adelante += (0.7 + 0.8 * da) * e; b.codo += (1.0 - 0.75 * da) * e;
      p.inclina += 0.1 * da; p.ceja += 0.3 * da; p.boca = Math.max(p.boca, 0.35 * da); p.dirige = Math.max(p.dirige, da * 0.5);
    },
  },
  // Lo recibe a la mitad (la mano va al vaso) y toma un sorbo.
  recibir: {
    dur: 3, peso: 0, objeto: 'bebida', cuelga: [1, 0], ve: [0.48, 0.92],
    boca: u => [env(u, 0.68, 0.76, 0.86, 0.98), env(u, 0.7, 0.76, 0.84, 0.9)], // empieza cuando la mano suelta el encuentro
    alcanza: { peso: u => env(u, 0.25, 0.42, 0.52, 0.68), cerca: u => env(u, 0.02, 0.25, 0.62, 0.9), alto: -0.04, hueco: 0.035 },
    picos: d => [0.47 * d],
    mover: (u, p) => {
      const toma = env(u, 0.25, 0.42, 0.52, 0.68), lleva = env(u, 0.55, 0.68, 0.85, 0.98), b = p.brazo[1], k = lleva * env(u, 0.7, 0.76, 0.84, 0.9);
      b.adelante += 1.5 * toma + 0.75 * lleva; b.codo += 0.25 * toma + 1.0 * lleva;
      p.inclina += 0.08 * toma; p.cabeceo -= 0.22 * k; p.parpado = Math.max(p.parpado, 0.6 * k); p.ceja += 0.3 * toma;
    },
  },

  // Pool: se agacha sobre la mesa, apoya la mano izquierda (el puente), amaga dos veces, tira (a los 1,4 s de cada
  // ciclo) y sigue la bola con la cabeza; después espera de pie con el taco parado y le pone tiza.
  pool: { dur: 5, peso: 0, objeto: 'taco', cuelga: [0.5, 0.4], picos: cada(POOL.periodo, POOL.tiro), mover: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), v = (s % POOL.periodo) / POOL.periodo, abajo = abajoPool(s) * e;
    const amague = Math.sin(THREE.MathUtils.clamp((v - 0.15) / 0.085, 0, 1) * Math.PI * 4) * env(v, 0.15, 0.16, 0.225, 0.235) * e;
    const tiro = env(v, 0.235, 0.25, 0.27, 0.32) * e, tiza = env(v, 0.6, 0.64, 0.7, 0.74) * e, mira = env(v, 0.25, 0.28, 0.4, 0.46) * e;
    const [bi, bd] = p.brazo;
    bi.adelante += 1.25 * abajo + 1.2 * tiza; bi.codo += 0.25 * abajo + 1.0 * tiza; bi.muneca += 0.4 * Math.sin(s * 16) * tiza;
    bd.adelante += (0.5 + 0.3 * abajo + 0.35 * tiro) * e; bd.codo += (0.9 + 0.35 * abajo - 0.9 * tiro + 0.25 * amague) * e;
    p.inclina += 0.42 * abajo; p.cabeceo -= 0.3 * abajo - 0.12 * mira; p.rebote -= 0.03 * abajo; p.ceja += 0.4 * mira - 0.3 * abajo * (1 - mira);
    p.giroCabeza += 0.35 * Math.sin(s * 3) * mira;
  } },
  // Metegol: las dos manos en las barras, las muñecas que giran a toda velocidad y el cuerpo que va de un lado al otro;
  // cada 3,7 s, un tiro con un latigazo de muñecas y un saltito (el otro ataca a contratiempo).
  metegol: { dur: 5, peso: 0, cuelga: [0, 0], picos: cada(3.7, 2.2), mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.7) / 3.7, tiro = env(v, 0.56, 0.6, 0.64, 0.72) * e;
    p.brazo.forEach((b, i) => {
      b.adelante += 0.7 * e; b.codo += 0.55 * e;
      b.muneca += (0.35 * Math.sin(s * 13 + i * 1.7) + 0.4 * Math.sin(s * 5.1 + i)) * e + 1.1 * tiro * (i ? 1 : -1);
    });
    p.inclina += 0.18 * e; p.cabeceo += 0.3 * e; p.lado += 0.07 * Math.sin(s * 2.6) * e; p.gira += 0.06 * Math.sin(s * 2.6) * e;
    p.ceja += 0.5 * tiro - 0.3 * e * (1 - tiro); p.boca = Math.max(p.boca, 0.45 * tiro); p.rebote += 0.025 * tiro;
  } },
  // Ping pong: de pie, listo, con la paleta; lleva el brazo atrás, golpea (a los 3/4 de cada ciclo de 1,7 s) y
  // acompaña el golpe; mientras el otro devuelve, sigue la pelota.
  pingpong: { dur: 5, peso: 0, objeto: 'paleta', cuelga: [0.6, 0], picos: cada(PINGPONG.periodo, PINGPONG.golpe), mover: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), v = (s % PINGPONG.periodo) / PINGPONG.periodo, bd = p.brazo[1];
    const atras = env(v, 0.45, 0.66, 0.7, 0.76) * e, golpe = env(v, 0.7, 0.76, 0.84, 0.97) * e;
    bd.adelante += (0.55 - 0.35 * atras + 0.75 * golpe) * e; bd.codo += (0.9 - 0.4 * golpe) * e; bd.alza += 0.25 * atras;
    p.brazo[0].adelante += 0.45 * e; p.brazo[0].codo += 0.5 * e;
    p.gira += 0.22 * golpe - 0.2 * atras; p.inclina += 0.14 * e; p.rebote -= 0.025 * e + 0.01 * Math.abs(Math.sin(s * 3.7)) * e;
    p.lado += 0.05 * Math.sin(s * Math.PI * 2 / PINGPONG.periodo) * e; p.ceja -= 0.25 * e; p.boca = Math.max(p.boca, 0.25 * golpe);
  } },
  // Pizarra: por tramos, escribe (el brazo arriba, garabatea) y se da vuelta a explicarle a quien está a su derecha,
  // señalando lo que escribió; al final de cada explicación, golpea la pizarra con el marcador.
  pizarra: { dur: 5, peso: 0, objeto: 'marcador', cuelga: [0.7, 0], picos: cada(TRAMO * 2, TRAMO * 1.88), mover: (u, p, s) => {
    const e = env(u, 0, 0.06, 0.94, 1), x = s / TRAMO, f = x - Math.floor(x), explica = Math.floor(x) % 2 === 1;
    const escribe = explica ? 0 : env(f, 0, 0.12, 0.85, 1) * e, habla = explica ? env(f, 0, 0.1, 0.88, 1) * e : 0, toc = explica ? env(f, 0.84, 0.88, 0.92, 0.98) * e : 0;
    const bd = p.brazo[1];
    bd.adelante += (1.75 + 0.12 * Math.sin(s * 9)) * escribe + 1.35 * habla + 0.3 * toc; bd.codo += (0.35 + 0.15 * Math.sin(s * 7.3)) * escribe + 0.25 * habla;
    bd.muneca += 0.25 * Math.sin(s * 15) * escribe; bd.alza += 0.2 * escribe;
    p.cabeceo -= 0.12 * escribe; p.giroCabeza -= 0.65 * habla * (1 - toc); p.gira -= 0.2 * habla;
    p.boca = Math.max(p.boca, habla * (1 - toc) * Math.max(0, Math.sin(s * 13.1) * 0.6 + Math.sin(s * 7.3 + 1.3) * 0.5));
    p.dirige = Math.max(p.dirige, 0.5 * habla); p.ceja += 0.35 * habla;
  } },
  // Le da algo al otro (un libro, una planta, un peluche: `Interes.lleva`): lo muestra, estira el brazo y la mano llega a
  // la del otro a la mitad.
  prestar: {
    dur: 3, peso: 0, objeto: 'bebida', cuelga: [1, 0], ve: [0.05, 0.48],
    alcanza: { peso: u => env(u, 0.15, 0.38, 0.5, 0.68), cerca: u => env(u, 0.02, 0.25, 0.62, 0.9), alto: -0.02, hueco: 0.04 },
    picos: d => [0.47 * d],
    mover: (u, p) => {
      const e = env(u, 0, 0.12, 0.85, 1), da = env(u, 0.15, 0.38, 0.5, 0.68), b = p.brazo[1];
      b.adelante += (0.8 + 0.7 * da) * e; b.codo += (0.9 - 0.65 * da) * e;
      p.inclina += 0.1 * da; p.ceja += 0.4 * da; p.boca = Math.max(p.boca, 0.4 * da); p.dirige = Math.max(p.dirige, da * 0.5);
    },
  },
  // Sentarse un rato (la hamaca, el sillón): sentado ahí hace una acción de reposo (`Interes.hace`); esta casi no se ve.
  sentarse: { dur: 5, peso: 0, mover: (u, p) => { p.cabeceo -= 0.05 * env(u, 0, 0.15, 0.85, 1); } },
  // Lo recibe a la mitad (la mano va al objeto) y se lo acerca para mirarlo.
  tomar: {
    dur: 3, peso: 0, objeto: 'bebida', cuelga: [1, 0], ve: [0.48, 1.01],
    alcanza: { peso: u => env(u, 0.25, 0.42, 0.52, 0.68), cerca: u => env(u, 0.02, 0.25, 0.62, 0.9), alto: -0.02, hueco: 0.04 },
    picos: d => [0.47 * d],
    mover: (u, p) => {
      const toma = env(u, 0.25, 0.42, 0.52, 0.68), lleva = env(u, 0.55, 0.7, 1, 1.01), b = p.brazo[1];
      b.adelante += 1.5 * toma + 0.85 * lleva; b.codo += 0.25 * toma + 0.95 * lleva;
      p.inclina += 0.08 * toma; p.cabeceo += 0.2 * lleva; p.ceja += 0.3 * toma + 0.3 * lleva; p.boca = Math.max(p.boca, 0.3 * lleva);
    },
  },
  // Hojea el libro que le dieron (de pie), da vuelta las páginas y alza las cejas.
  hojear: { dur: 5, peso: 0, objeto: 'libro', cuelga: [0, 0], ve: [0, 0.92], mover: (u, p, s) => {
    leer(p, env(u, 0, 0.05, 0.9, 1), s);
    const k = (s % 3) / 3;
    p.brazo[0].muneca += 0.6 * env(k, 0.45, 0.5, 0.55, 0.6); p.ceja += 0.25 * env(k, 0.5, 0.55, 0.7, 0.8);
  } },
  // Examina la planta que le dieron: la mira de cerca, la huele con los ojos cerrados y sonríe.
  examinar: { dur: 5, peso: 0, objeto: 'bebida', cuelga: [1, 0], ve: [0, 0.92], picos: d => [0.45 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.05, 0.9, 1), huele = env(u, 0.3, 0.42, 0.55, 0.65), feliz = env(u, 0.6, 0.66, 0.85, 0.92), b = p.brazo[1];
    b.adelante += (0.85 + 0.3 * huele) * e; b.codo += (0.95 + 0.5 * huele) * e; b.muneca += 0.15 * Math.sin(s * 1.5) * e * (1 - huele);
    p.cabeceo += 0.22 * e * (1 - huele); p.inclina += 0.12 * huele; p.parpado = Math.max(p.parpado, 0.9 * huele);
    p.ceja += 0.5 * feliz + 0.3 * huele; p.boca = Math.max(p.boca, 0.45 * feliz);
  } },
  // Abraza el peluche que le regalaron y se mece de contento.
  abrazar: { dur: 5, peso: 0, objeto: 'bebida', cuelga: [0, 0], ve: [0, 0.92], picos: d => [0.2 * d], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.9, 1);
    p.brazo.forEach(b => { b.adelante += 0.95 * e; b.codo += 1.45 * e; b.alza -= 0.15 * e; });
    p.lado += 0.06 * Math.sin(s * 2.4) * e; p.ladeo += 0.12 * Math.sin(s * 2.4) * e; p.parpado = Math.max(p.parpado, 0.7 * e);
    p.boca = Math.max(p.boca, 0.45 * e); p.ceja += 0.3 * e; p.cabeceo += 0.1 * e;
  } },
  // Atiende la pizarra: la mano en el mentón; cuando el otro explica (a su izquierda), lo mira y asiente.
  atender: { dur: 5, peso: 0, cuelga: [1, 0], mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), x = s / TRAMO, f = x - Math.floor(x), oye = Math.floor(x) % 2 === 1 ? env(f, 0.05, 0.2, 0.85, 1) * e : 0;
    const b = p.brazo[1];
    b.adelante += 1.3 * e * (1 - 0.4 * oye); b.codo += 1.7 * e * (1 - 0.4 * oye);
    p.giroCabeza += 0.55 * oye; p.cabeceo += 0.12 * e * (1 - oye) + 0.15 * env(f, 0.55, 0.62, 0.68, 0.76) * oye;
    p.ceja += 0.35 * env(f, 0.4, 0.48, 0.56, 0.66) * oye - 0.2 * e * (1 - oye);
  } },
  // Mira jugar a otros y alienta: aplaude al ritmo, salta y levanta los puños en las buenas.
  alentar: { dur: 5, peso: 0, cuelga: [0, 0], picos: cada(3.2, 1.5), mover: (u, p, s) => {
    const e = env(u, 0, 0.08, 0.92, 1), v = (s % 3.2) / 3.2, punos = env(v, 0.4, 0.47, 0.6, 0.72) * e, palma = Math.abs(Math.sin(s * 6)) * e * (1 - punos);
    p.brazo.forEach(b => { b.adelante += 0.9 * e * (1 - punos) + 2.3 * punos; b.codo += (0.9 + 0.3 * palma) * e * (1 - punos) + 0.4 * punos; b.alza -= 0.2 * palma; });
    p.rebote += 0.012 * palma + 0.045 * punos; p.boca = Math.max(p.boca, 0.35 * e + 0.45 * punos); p.ceja += 0.3 * e + 0.3 * punos; p.cabeceo -= 0.1 * e;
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
    // Funda roja: de espaldas se ve la funda, no la pantalla.
    case 'celular': p = [pieza(new THREE.BoxGeometry(0.055, 0.1, 0.012), '#e8483a', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.05, 0.094, 0.002), '#18181e', [0, 0, 0.006]), pieza(new THREE.PlaneGeometry(0.044, 0.084), '#b8f4ff', [0, 0, 0.0075], [0, 0, 0], true)]; break;
    case 'libro': p = [pieza(new THREE.BoxGeometry(0.14, 0.17, 0.03), '#e04a3c', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.13, 0.16, 0.032), '#fff8e8', [0, 0, 0.002]), pieza(new THREE.BoxGeometry(0.03, 0.172, 0.034), '#ffd36b', [-0.06, 0, 0])]; break;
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
    case 'taco': p = [pieza(new THREE.CylinderGeometry(0.008, 0.013, 1.1, 6), '#e0b070', [0, 0.3, 0]), pieza(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 6), '#3a2418', [0, -0.12, 0]), pieza(new THREE.CylinderGeometry(0.01, 0.01, 0.03, 6), '#41a6f6', [0, 0.86, 0])]; break;
    case 'paleta': p = [pieza(new THREE.BoxGeometry(0.03, 0.1, 0.025), '#c49a52', [0, 0, 0]), pieza(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 12), '#e8483a', [0, 0.12, 0.004], [Math.PI / 2, 0, 0]), pieza(new THREE.CylinderGeometry(0.075, 0.075, 0.004, 12), '#1a1a22', [0, 0.12, -0.006], [Math.PI / 2, 0, 0])]; break;
    case 'peluche': p = [pieza(new THREE.BoxGeometry(0.12, 0.12, 0.1), '#ff8ab0', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.11, 0.1, 0.1), '#ff8ab0', [0, 0.1, 0]), pieza(new THREE.BoxGeometry(0.035, 0.04, 0.03), '#ff8ab0', [-0.035, 0.16, 0]), pieza(new THREE.BoxGeometry(0.035, 0.04, 0.03), '#ff8ab0', [0.035, 0.16, 0]), pieza(new THREE.BoxGeometry(0.06, 0.03, 0.012), '#fff0f4', [0, 0.085, 0.052]), pieza(new THREE.BoxGeometry(0.06, 0.012, 0.012), '#1a1418', [0, 0.115, 0.052])]; break;
    case 'maceta': p = [pieza(new THREE.CylinderGeometry(0.05, 0.038, 0.07, 8), '#c4683e', [0, 0, 0]), pieza(new THREE.BoxGeometry(0.03, 0.1, 0.012), '#3f8a4a', [-0.02, 0.08, 0], [0, 0, 0.4]), pieza(new THREE.BoxGeometry(0.03, 0.11, 0.012), '#56a85c', [0.02, 0.085, 0], [0, 0, -0.35]), pieza(new THREE.BoxGeometry(0.045, 0.04, 0.04), '#ff7aa8', [0, 0.14, 0])]; break;
    case 'marcador': p = [pieza(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), '#f4f4f4', [0, 0, 0]), pieza(new THREE.CylinderGeometry(0.013, 0.013, 0.035, 6), '#3b5dc9', [0, 0.06, 0])]; break;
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
  g.scale.setScalar(ESCALA[o] ?? 1.4);
  return g;
}
/** Los objetos de mano, más grandes que en la vida real: a 240p, desde lejos o de espaldas, uno chico no se lee. */
const ESCALA: Partial<Record<Objeto, number>> = { laptop: 1.1, guitarra: 1, palo: 1, mando: 1.25, regadera: 1.3, taco: 1, paleta: 1.3 };

/**
 * Dónde va cada objeto respecto de la mano, en el espacio del personaje (+z adelante), y cómo se orienta.
 * `u`/`seg`: avance de la acción, para la pelota que sube y la regadera que se inclina.
 */
export function ubicar(o: Objeto, u: number, seg: number, pos: THREE.Vector3, rot: THREE.Euler, a?: Accion) {
  rot.set(0, 0, 0); pos.set(0, 0, 0.03);
  if (o === 'vaso' || o === 'taza') {
    // Al servir y al recibir va derecho; quien recibe toma un sorbo al final.
    pos.set(0, -0.01, 0.035); rot.set(a === 'servir' ? 0 : a === 'recibir' ? -1.1 * env(u, 0.7, 0.76, 0.84, 0.9) : -1.1 * sorbo(seg), 0, 0);
  } else if (o === 'celular' && a === 'mostrar') { pos.set(0.01, 0.06, 0.07); rot.set(-0.15, Math.PI, 0); } // la pantalla hacia el otro
  else if (o === 'celular') { pos.set(0.01, 0.045, 0.05); rot.set(-0.7, 0.3, 0); }
  else if (o === 'libro') { pos.set(0.07, 0.04, 0.09); rot.set(-0.5, 0, 0); }
  else if (o === 'pelota') pos.set(0, 0.05 + 0.2 * Math.sin(Math.PI * ((seg * 1.5) % 1)), 0.04);
  else if (o === 'regadera') { pos.set(0, -0.02, 0.05); rot.set(0.6 * env(u, 0.2, 0.3, 0.75, 0.85), 0, 0); }
  else if (o === 'galleta') pos.set(0, 0.02, 0.04);
  else if (o === 'libreta') { pos.set(0.01, 0.0, 0.07); rot.set(-1.0, 0, 0); }
  else if (o === 'cubo') { pos.set(0.05, 0.03, 0.06); rot.set(0.4 * Math.sin(seg * 3), 0.6 * Math.sin(seg * 2.1), 0); }
  else if (o === 'consolita' || o === 'mando') { pos.set(0.07, 0.02, 0.06); rot.set(-0.8, 0, 0); }
  else if (o === 'guitarra') { pos.set(0.03, -0.03, 0.08); rot.set(0, 0, 0.5); }
  else if (o === 'palo') { pos.set(0.06, 0, 0.05); rot.set(0.25, 0, golpe(seg) * 0.45); }
  else if (o === 'taco') { pos.set(0, 0, 0.03); rot.set(0.15 + (Math.PI / 2 - 0.27) * abajoPool(seg), 0, 0); } // parado al esperar; acostado al tirar
  else if (o === 'paleta') { pos.set(0, 0.02, 0.04); rot.set(0.35, 0, -0.3); }
  else if (o === 'peluche') { pos.set(0, 0.02, 0.09); rot.set(-0.2, 0, 0); }
  else if (o === 'maceta') pos.set(0, -0.02, 0.07);
  else if (o === 'marcador') { pos.set(0, 0.02, 0.04); rot.set(1.3, 0, 0); }
}
