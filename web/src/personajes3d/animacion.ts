// Animación procedural de los personajes 3D: cuatro estados que se mezclan, gestos sueltos encima, el giro de
// cabeza y torso hacia quien habla, las cadenas (colas, tentáculos, orejas, alas) y la cara pintada. Todo sale de
// canales (ángulos y aperturas) que se aplican a los huesos por nombre.
//
// Huesos que entiende: torso, cuerpo (lo crea el armador), cabeza, mandibula, brazoI/D, antebrazoI/D, manoI/D,
// piernaI/D y las cadenas. Los que falten se saltean.
//
// Procedencia (mismo dueño, X:\those-moves, commit cd8697f):
// - `suave` es `smooth` de src/vendor/bf-anim/vec.ts y `envolvente` es `envelope` de src/creator/moves.js.
// - Las curvas de saludar, asentir y mirar alrededor adaptan POSES.wave, POSES.nod y POSES.look de
//   src/creator/moves.js (mismas envolventes y frecuencias); allá mueven un humanoide con IK, acá giran huesos.
// - El giro a saltos del robot (`servo`) sigue la idea de `stepped` del mismo archivo.
import * as THREE from 'three';
import { PIXEL, type Descripcion, type Modelo, type Plantilla } from './armador';
import { pintarCara, type Emocion, type Expresion } from './cara';
import { ACCIONES, type Accion } from './acciones';

export type Estado = Expresion['estado'];
export type Gesto = 'saludar' | 'asentir' | 'mirar' | 'propio';
/** Cómo se traslada cuando se levanta: con pasos, a saltitos, deslizándose (sin piernas) o flotando. */
export type Andar = 'pasos' | 'salta' | 'desliza' | 'flota';
/** Tipo de cuerpo: decide cómo respira, gesticula, duerme, saluda y anda (ver `FAMILIAS`). */
export type Familia = 'bipedo' | 'objeto' | 'blando' | 'bola' | 'vuela' | 'cangrejo' | 'tentaculos';
/** Personalidad encima de la familia: seco (gruñón), tímido (se encoge), lento (dormilón) o vivo (inquieto). */
export type Temple = 'seco' | 'timido' | 'lento' | 'vivo';

const suave = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
export const envolvente = (u: number, a: number, b: number, c: number, d: number) => suave((u - a) / (b - a)) * (1 - suave((u - c) / (d - c)));
const TAU = Math.PI * 2, deg = THREE.MathUtils.degToRad;

type Lado = { alza: number; adelante: number; codo: number; muneca: number };
export type Canales = {
  inclina: number; lado: number; gira: number;
  cabeceo: number; giroCabeza: number; ladeo: number;
  boca: number; parpado: number; ceja: number; mirada: number;
  brazo: [Lado, Lado];                       // 0: izquierdo, 1: derecho
  piernas: number; respira: number; rebote: number;
  saludo: number; agita: number;             // brazo derecho arriba (0 a 1) y vaivén de la mano
  propio: number;                            // 0 a 1: lo escribe el gesto propio (efectos, cara)
  aplasta: number;                           // > 0 se aplasta, < 0 se estira: todo el cuerpo desde el asiento
  sube: number;                              // todo el cuerpo, piernas incluidas, hacia arriba (unidades de la sala)
  aleteo: number;                            // 0 a 1: vuela con las alas (cadenas que aletean)
  piernasLado: number;                       // patas que se abren de costado (el cangrejo)
  /**
   * 0 a 1: cuánto dirige el cuerpo a quien le habla (lo escriben el habla y la charla). El torso gira más hacia él,
   * se inclina un poco y el brazo derecho apunta hacia donde mira la cabeza (`apunta`, rad, + a su izquierda).
   */
  dirige: number; apunta: number;
};
const lado = (): Lado => ({ alza: 0, adelante: 0, codo: 0, muneca: 0 });
const vacios = (): Canales => ({ inclina: 0, lado: 0, gira: 0, cabeceo: 0, giroCabeza: 0, ladeo: 0, boca: 0, parpado: 0, ceja: 0, mirada: 0, brazo: [lado(), lado()], piernas: 0, respira: 0, rebote: 0, saludo: 0, agita: 0, propio: 0, aplasta: 0, sube: 0, aleteo: 0, piernasLado: 0, dirige: 0, apunta: 0 });

function sumar(a: Canales, b: Canales, w: number) {
  for (const k of Object.keys(a) as (keyof Canales)[]) {
    if (k === 'brazo') for (const i of [0, 1] as const) for (const c of Object.keys(a.brazo[i]) as (keyof Lado)[]) a.brazo[i][c] += b.brazo[i][c] * w;
    else (a[k] as number) += (b[k] as number) * w;
  }
}

/** Sílabas: una mezcla de senos que abre y cierra la boca sin repetirse a la vista. */
const silabas = (t: number) => Math.max(0, Math.sin(t * 13.1) * 0.6 + Math.sin(t * 7.3 + 1.3) * 0.5 + Math.sin(t * 3.1) * 0.25);

type Cuerpo = {
  /** Retoca la pose de un estado; en `p` ya está la del bípedo. `s`: sílabas (0 a ~1,3) al hablar. */
  pose?(estado: Estado, t: number, p: Canales, fase: number, s: number): void;
  /** Encima del saludo común: `e` es la envolvente y `w` el vaivén de la mano. */
  saludo?(u: number, e: number, w: number, p: Canales): void;
  /** De pie: `m` cuánto camina, `paso` la fase del paso, `k` levantarse o sentarse (0 sentado y parado), `pie` 0 a 1. */
  andar?(p: Canales, m: number, paso: number, k: number, anda: Andar, pie: number): void;
  /** Adapta lo que una acción (`acciones.ts`, pensada para brazos) hizo con los brazos; `antes`: los brazos sin ella. */
  accion?(p: Canales, antes: Lado[]): void;
};
const servo = (x: number, paso = deg(3)) => Math.round(x / paso) * paso;

/**
 * Familias de cuerpo. El bípedo es la pose de base (la de `pose`); las demás la retocan para contar su cuerpo:
 * - objeto: caja rígida con patas (monitores, tostadora, Clanky). Sin columna ni pulmones: no respira, se inclina
 *   entero desde el asiento a saltos de servo (`aplicar`) y salta en las sílabas fuertes.
 * - blando: masa que se aplasta y se estira entera (limo, babosa, nube). Al dormirse se derrite.
 * - bola: bola o cabeza enorme sobre patitas. Habla rebotando y meciéndose; dormida rueda hacia adelante.
 * - vuela: aletea para hablar, se despega del asiento y vuela de pie (mosca, murciélago).
 * - cangrejo: discute con las pinzas, se balancea de costado y camina de costado.
 * - tentaculos: el cuerpo ondula y los brazos son tentáculos que se enrulan en ola.
 */
const FAMILIAS: Record<Familia, Cuerpo> = {
  bipedo: {
    // Para pararse o sentarse se inclina adelante, empuja con las manos en las rodillas y sigue mirando al frente.
    andar(p, _m, _paso, k) { p.inclina += 0.32 * k; p.cabeceo -= 0.2 * k; for (const b of p.brazo) { b.adelante += 0.25 * k; b.codo -= 0.2 * k; } },
  },
  objeto: {
    pose(estado, t, p, fase, s) {
      p.respira = 0;
      if (estado === 'habla') {
        p.sube += 0.018 * Math.min(1, Math.max(0, (s - 0.7) * 2.5)); // saltito en la sílaba fuerte
        p.ladeo += 0.06 * Math.tanh(Math.sin(t * 1.7) * 4);         // se mece entre dos topes, como un robot
      } else if (estado === 'ausente') { p.inclina *= 0.4; p.cabeceo *= 0.25; p.ladeo *= 0.25; p.sube -= 0.008; }
      else if (estado === 'quieto') p.ladeo += deg(3) * Math.max(0, Math.sin(t * 0.7 + fase * 2) - 0.92) * 12; // crujido suelto
    },
    saludo(u, e, _w, p) { p.sube += 0.03 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; },
    andar(p, m, paso, k) {
      const f = Math.sin(paso);
      p.piernas -= 0.2 * f * m;                              // pasos cortos y tiesos
      p.lado += 0.08 * f * m;                                // se bambolea de pata a pata
      p.sube += (0.016 * Math.abs(Math.cos(paso)) * m + 0.04 * k);
      p.brazo[0].adelante -= 0.15 * f * m; p.brazo[1].adelante += 0.15 * f * m;
    },
  },
  blando: {
    pose(estado, t, p, _fase, s) {
      p.aplasta += p.respira * 3; p.respira = 0;             // respira todo, no solo el pecho
      if (estado === 'habla') { p.aplasta += 0.05 - 0.12 * Math.min(1, s); p.ladeo += Math.sin(t * 7.3) * 0.025; p.cabeceo *= 0.5; }
      else if (estado === 'escucha') { p.aplasta += 0.04; p.ladeo *= 1.4; }
      else if (estado === 'ausente') { p.aplasta += 0.13; p.sube -= 0.012; p.cabeceo *= 0.35; p.inclina *= 0.5; }
    },
    saludo(u, e, _w, p) { p.aplasta += -0.1 * e + 0.08 * envolvente(u, 0.8, 0.88, 0.94, 1); },
    andar(p, m, paso, k, anda) {
      p.aplasta += (anda === 'desliza' ? 0.08 * Math.sin(paso) : 0.1 * Math.cos(paso * 2)) * m - 0.12 * k;
      p.ladeo += 0.04 * Math.sin(paso) * m;
    },
  },
  bola: {
    pose(estado, t, p, fase) {
      if (estado === 'habla') { p.sube += 0.012 * Math.abs(Math.sin(t * 5.2)); p.ladeo += Math.sin(t * 2.6) * 0.07; p.lado += Math.sin(t * 2.6 + 0.6) * 0.03; }
      else if (estado === 'escucha') p.ladeo *= 1.5;
      else if (estado === 'ausente') { p.cabeceo += 0.14; p.sube -= 0.01; }
      else p.ladeo += Math.sin(t * 0.5 + fase) * 0.025;
    },
    saludo(u, e, _w, p) { p.sube += 0.025 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; p.lado += 0.06 * Math.sin(TAU * 1.5 * u) * e; },
    andar(p, m, paso, k) {
      const f = Math.sin(paso);
      p.piernas += 0.15 * f * m;                             // patitas cortas y rápidas
      p.lado += 0.08 * f * m; p.sube += 0.02 * Math.abs(Math.cos(paso)) * m;
      p.inclina += 0.18 * k;                                 // rueda hacia adelante para pararse
    },
  },
  vuela: {
    pose(estado, t, p) {
      if (estado === 'habla') { p.aleteo += 0.55 + 0.25 * Math.sin(t * 1.3); p.sube += 0.025 + 0.012 * Math.sin(t * 3.1); }
      else if (estado === 'escucha') p.aleteo += 0.12;
    },
    saludo(_u, e, _w, p) { p.aleteo += e; p.sube += 0.04 * e; },
    andar(p, m, paso, _k, _anda, pie) {
      // De pie no se para: vuela por encima del asiento, aleteando, y sube y baja al avanzar.
      p.aleteo += pie;
      p.sube += 0.16 * pie + 0.035 * Math.sin(paso * 0.5) * m;
      p.piernas += 0.12 * Math.sin(paso * 0.5 + 1) * m;       // las patas cuelgan y se mecen
    },
  },
  cangrejo: {
    pose(estado, t, p, fase) {
      if (estado === 'habla') { p.lado += Math.sin(t * 2.1) * 0.05; p.sube += 0.008 * Math.abs(Math.sin(t * 4.2)); }
      else if (estado === 'escucha') for (const b of p.brazo) b.alza -= 0.1;
      else if (estado === 'ausente') { for (const b of p.brazo) { b.alza -= 0.25; b.codo += 0.15; } p.sube -= 0.012; }
      else p.lado += Math.sin(t * 0.8 + fase) * 0.015;
    },
    saludo(u, e, _w, p) { p.brazo[0].alza += 0.2 * e; p.sube += 0.015 * Math.abs(Math.sin(TAU * 3 * u)) * e; },
    // Las pinzas ya van en alto: lo que en un brazo es «llevar adelante» acá es subir la pinza, y el codo dobla menos.
    accion(p, antes) {
      p.brazo.forEach((b, i) => {
        const a = antes[i], d = b.adelante - a.adelante;
        b.adelante = a.adelante + d * 0.3; b.alza += d * 0.25; b.codo = a.codo + (b.codo - a.codo) * 0.5;
      });
    },
    andar(p, m, paso, k) {
      const f = Math.sin(paso);
      p.inclina += 0.15 * k;
      p.piernas -= 0.5 * f * m;                              // sin el paso de adelante: va de costado
      p.brazo[0].adelante -= 0.35 * f * m; p.brazo[1].adelante += 0.35 * f * m;
      p.piernasLado += 0.4 * f * m; p.lado -= 0.06 * f * m; p.sube += 0.01 * Math.abs(Math.cos(paso)) * m;
      for (const [i, b] of p.brazo.entries()) b.alza += 0.08 * Math.sin(paso + i * Math.PI) * m;
    },
  },
  tentaculos: {
    pose(estado, t, p, fase) {
      const k = estado === 'ausente' ? 0.4 : estado === 'habla' ? 1.6 : 1, w = t * 0.9 * k + fase;
      p.lado += Math.sin(w) * 0.025; p.ladeo += Math.sin(w - 0.8) * 0.03;
      if (estado !== 'habla') return;
      // Los brazos son tentáculos: cada tramo sigue al anterior, como una ola.
      p.brazo.forEach((b, i) => {
        const ola = t * 3 + i * Math.PI;
        Object.assign(b, { alza: 0.35 + 0.25 * Math.sin(ola), adelante: 0.6 + 0.2 * Math.sin(ola * 0.7), codo: 0.6 + 0.5 * Math.sin(ola - 1.2), muneca: 0.4 * Math.sin(ola - 2.4) });
      });
    },
    andar(p, m, paso, k) {
      p.inclina += 0.15 * k;
      p.lado += 0.06 * Math.sin(paso) * m;
      for (const [i, b] of p.brazo.entries()) { const ola = paso + i * Math.PI; b.alza += 0.2 * Math.sin(ola) * m; b.codo += 0.35 * Math.sin(ola - 1.2) * m; }
    },
  },
};

/** Temple: escala de tiempo y amplitud de las poses y cuánto tarda en cambiar de estado o girar. */
const TEMPLES: Record<Temple, { tiempo: number; amplitud: number; prisa: number }> = {
  seco: { tiempo: 1.1, amplitud: 0.75, prisa: 2.2 },
  timido: { tiempo: 1, amplitud: 0.6, prisa: 0.8 },
  lento: { tiempo: 0.75, amplitud: 0.85, prisa: 0.5 },
  vivo: { tiempo: 1.3, amplitud: 1.3, prisa: 1.6 },
};
const SIN_TEMPLE = { tiempo: 1, amplitud: 1, prisa: 1 };
export const familiaDe = (d: Descripcion): Familia => d.familia ?? (d.anda === 'flota' ? 'vuela' : 'bipedo');

function pose(estado: Estado, tReal: number, d: Descripcion, semilla: number, estilo: number): Canales {
  const tp = d.temple ? TEMPLES[d.temple] : SIN_TEMPLE, t = tReal * tp.tiempo;
  const p = base(estado, t, d, semilla, estilo), fase = semilla % 7;
  FAMILIAS[familiaDe(d)].pose?.(estado, t, p, fase, estado === 'habla' ? silabas(t) : 0);
  if (!d.temple) return p;
  // El temple: primero achica o agranda el movimiento del cuerpo (no la cara), después suma su postura.
  const a = tp.amplitud;
  for (const k of ['inclina', 'lado', 'cabeceo', 'ladeo', 'rebote', 'sube', 'aplasta'] as const) p[k] *= a;
  for (const b of p.brazo) for (const k of Object.keys(b) as (keyof Lado)[]) b[k] *= a;
  if (d.temple === 'seco') { if (estado === 'habla') p.cabeceo += 0.05 * Math.tanh(Math.sin(t * 2.4) * 6); } // remata cada frase, cortante
  else if (d.temple === 'timido') { p.inclina += 0.05; p.cabeceo += estado === 'ausente' ? 0 : 0.09; if (estado === 'escucha') p.mirada -= 0.35; }
  else if (d.temple === 'lento') { if (estado !== 'habla') p.parpado = Math.max(p.parpado, 0.35); }
  else if (estado === 'habla') p.sube += 0.006 * Math.abs(Math.sin(t * 7)); // vivo: no se queda quieto
  return p;
}

/** La pose del bípedo: la de base para todas las familias. */
function base(estado: Estado, t: number, d: Descripcion, semilla: number, estilo: number): Canales {
  const p = vacios(), fase = semilla % 7, c = d.caracter;
  const ritmo = estado === 'ausente' ? c.ritmo * 0.55 : estado === 'habla' ? c.ritmo * 1.8 : c.ritmo;
  p.respira = Math.sin(t * ritmo + fase) * c.respira * (estado === 'ausente' ? 2 : 1);
  if (estado === 'quieto') {
    p.parpado = c.reposo.parpado; p.ceja = c.reposo.ceja;
    p.lado = Math.sin(t * 0.31 + fase) * 0.02;
    p.cabeceo = Math.sin(t * 0.23 + fase) * 0.03;
    p.piernas = Math.sin(t * 0.9 + fase) * 0.05;
  } else if (estado === 'habla') {
    const s = silabas(t), acento = Math.min(1, Math.max(0, s - 0.85) * 3); // las sílabas fuertes
    // Las cejas acompañan la frase: suben en los acentos y bajan un poco entre frases.
    p.ceja = 0.2 + 0.45 * acento + 0.15 * Math.sin(t * 0.8 + fase); p.parpado = c.reposo.parpado * 0.5;
    p.boca = c.servo ? Math.round(s * 3) / 3 : Math.min(1, s);
    p.inclina = 0.07 + Math.sin(t * 1.3) * 0.03;
    p.cabeceo = Math.sin(t * 5.2) * 0.05 * (0.4 + s);
    p.ladeo = Math.sin(t * 0.9) * 0.06;
    p.rebote = Math.abs(Math.sin(t * 5.2)) * 0.008;
    p.dirige = 1;
    // Cada turno con su manera de hablar (`estilo`, ver `Animador`): dos que hablan seguido no repiten el gesto.
    if (estilo === 1) { p.cabeceo += 0.07 * acento; p.ladeo *= 0.4; }                      // remarca con la cabeza
    else if (estilo === 2) { p.inclina += 0.06; p.lado += Math.sin(t * 1.1) * 0.03; }     // se inclina, insiste
    else if (estilo === 3) { p.inclina -= 0.04; p.ladeo += Math.sin(t * 0.6) * 0.06; p.ceja += 0.15; } // se echa atrás, cuenta
    if (c.gestoHabla) c.gestoHabla(t, p);
    else if (c.manos === 'alas') {
      // Las dos alas suben y bajan a destiempo, con golpes cortos en las sílabas fuertes; o juntas, o una sola.
      for (const i of [0, 1] as const) {
        const f = estilo === 1 ? Math.sin(t * 2.6) * 0.6 + acento * 0.6 : Math.sin(t * 3.4 + i * 2.1);
        const sola = estilo === 2 && i === 0 ? 0.25 : 1;
        p.brazo[i] = { alza: (0.55 + 0.35 * f) * sola, adelante: (0.5 + 0.2 * Math.sin(t * 2.2 + i)) * sola, codo: (0.5 + 0.3 * Math.max(0, f)) * sola, muneca: 0.25 * Math.sin(t * 6.8 + i) * sola };
      }
    } else if (c.manos === 'mano') {
      if (estilo === 1) {
        // Marca el ritmo: la mano baja corta en cada acento, como quien golpea la mesa.
        p.brazo[1] = { alza: 0.55, adelante: 0.85 + 0.1 * Math.sin(t * 1.3), codo: 1.25 + 0.35 * acento, muneca: -0.25 * acento };
      } else if (estilo === 2) {
        // Las dos manos abiertas hacia adelante, que se abren y se juntan.
        for (const i of [0, 1] as const) p.brazo[i] = { alza: 0.45 + 0.2 * Math.sin(t * 1.6 + i * Math.PI), adelante: 0.75 + 0.12 * Math.sin(t * 2.1), codo: 1.1 + 0.2 * Math.sin(t * 2.7 + i), muneca: 0.25 * Math.sin(t * 1.6 + i * Math.PI) };
      } else if (estilo === 3) {
        // Cuenta algo: la mano alta, que va y viene despacio.
        p.brazo[1] = { alza: 0.95 + 0.1 * Math.sin(t * 0.9), adelante: 1.0 + 0.15 * Math.sin(t * 0.7), codo: 1.75 + 0.2 * Math.sin(t * 1.4), muneca: 0.35 * Math.sin(t * 1.2) };
        p.brazo[0].adelante = 0.05 * Math.sin(t * 1.3);
      } else if (estilo === 4) {
        // Señala a quien le habla (el brazo apunta adonde mira, ver `apunta`) y remarca los acentos con la mano.
        p.brazo[1] = { alza: 0.3 + 0.05 * Math.sin(t * 1.2), adelante: 1.3 + 0.08 * Math.sin(t * 0.8) - 0.12 * acento, codo: 0.4 + 0.3 * acento, muneca: -0.15 };
        p.inclina += 0.04;
      } else {
        // Una mano abierta que acompaña la frase, como en la hoja; la otra queda en la rodilla.
        p.brazo[1] = { alza: 0.8 + 0.15 * Math.sin(t * 1.7), adelante: 0.7 + 0.2 * Math.sin(t * 1.1), codo: 1.5 + 0.25 * Math.sin(t * 2.3), muneca: 0.3 * Math.sin(t * 3.1) };
        p.brazo[0].adelante = 0.08 * Math.sin(t * 1.9);
      }
      // Con los brazos colgados de la cabeza, la cara queda a la altura de las manos (Clanky, la tostadora, el cubo):
      // el gesto se abre hacia el costado en vez de ir por delante, que la tapa.
      if (d.articulaciones.brazoI?.padre === 'cabeza') for (const b of p.brazo) if (b.alza > 0.1) { b.adelante = Math.min(b.adelante, 0.15) - 0.1; b.alza = 0.95 + b.alza * 0.35; b.codo = Math.min(b.codo * 0.5, 0.8); }
    }
  } else if (estado === 'escucha') {
    p.parpado = c.escucha.parpado; p.ceja = c.escucha.ceja;
    p.inclina = 0.06;
    p.ladeo = c.escucha.ladeo + Math.sin(t * 0.5 + fase) * 0.03;
    // Asiente de vez en cuando (cada uno a su ritmo, de 3,4 a 5 s), unas veces más que otras, y alza las cejas
    // con el «ajá».
    const ciclo = 3.4 + (semilla % 5) * 0.4, n = Math.floor((t + fase) / ciclo), u = ((t + fase) % ciclo) / 1.0;
    const fuerza = 0.6 + 0.4 * Math.abs(Math.sin(n * 2.3 + semilla)), ev = u < 1 ? envolvente(u, 0, 0.1, 0.85, 1) : 0;
    if (u < 1) p.cabeceo += (deg(10) * Math.sin(TAU * 2 * u) + deg(3)) * ev * fuerza;
    p.ceja += 0.25 * ev * fuerza;
    p.piernas = Math.sin(t * 0.7 + fase) * 0.03;
  } else {
    p.parpado = 1; p.ceja = -0.2;
    p.inclina = c.ausente?.inclina ?? 0.16; p.cabeceo = (c.ausente?.cabeceo ?? 0.32) + Math.sin(t * ritmo + fase) * 0.04; p.ladeo = 0.14;
    p.brazo[0].alza = p.brazo[1].alza = -0.05;
  }
  return p;
}

/** Trazo mínimo de la cara, en píxeles de la imagen final: con uno entero, ojos y cejas se juntan en una mancha. */
const TRAZO_MIN = 0.75;
/** Con la ventana de la cara más angosta que esto (píxeles finales), se pinta en modo chico (ver `Expresion.chico`). */
const CARA_CHICA = 18;

/** Maneras de hablar (ver `base`). La última usada en la sala: quien habla después elige otra. */
const ESTILOS = 5;
let ultimoEstilo = -1;

/** Lo que cada emoción le hace al cuerpo, encima de la pose (`f`: 0 a 1). La cara la pinta `pintarCara`. */
function emocionar(tipo: Emocion, f: number, p: Canales, t: number) {
  if (tipo === 'alegre') { p.rebote += 0.01 * Math.abs(Math.sin(t * 8)) * f; p.ceja += 0.3 * f; p.ladeo += 0.06 * f; p.inclina -= 0.03 * f; }
  else if (tipo === 'sorpresa') { p.inclina -= 0.1 * f; p.cabeceo -= 0.1 * f; p.ceja += 0.9 * f; p.sube += 0.012 * f; p.boca = Math.max(p.boca, 0.4 * f); }
  else if (tipo === 'enojo') { p.inclina += 0.06 * f; p.cabeceo += 0.08 * f; p.ceja -= 0.5 * f; }
  else { p.cabeceo += 0.15 * f; p.inclina += 0.06 * f; p.ceja += 0.2 * f; }
}
/** Las reacciones de las rutinas ya mueven el cuerpo; acá solo ponen su cara. */
const CARA_DE: Partial<Record<Accion, [Emocion, number, number]>> = { reir: ['alegre', 0.1, 0.78], aplaudir: ['alegre', 0.12, 0.8], festejar: ['alegre', 0.1, 0.85], chocar: ['alegre', 0.2, 0.8], sorpresa: ['sorpresa', 0.06, 0.7] };

/** Lo que tarda en desvanecerse una acción cortada a mitad (ver `Animador.saliente`). */
const SALE = 0.4;

const DURACION: Record<Exclude<Gesto, 'propio'>, number> = { saludar: 1.8, asentir: 1.0, mirar: 2.2 };

function gesto(g: Gesto, u: number, p: Canales, d: Descripcion) {
  if (g === 'saludar') {
    // POSES.wave: sube el brazo derecho y agita tres veces. Sin brazos, salta y ladea la cabeza.
    const e = envolvente(u, 0, 0.18, 0.82, 1), w = Math.sin(TAU * 3 * u) * e;
    p.saludo = Math.max(p.saludo, e); p.agita += w;
    if (d.caracter.manos === 'ninguna') { p.rebote += 0.03 * Math.abs(Math.sin(TAU * 1.5 * u)) * e; p.ladeo += deg(10) * w; }
    p.ladeo += deg(8) * e; p.cabeceo -= deg(4) * e; p.ceja += 0.4 * e; p.boca = Math.max(p.boca, 0.25 * e);
    FAMILIAS[familiaDe(d)].saludo?.(u, e, w, p);
  } else if (g === 'asentir') {
    // POSES.nod.
    const e = envolvente(u, 0, 0.1, 0.85, 1);
    p.cabeceo += deg(14) * Math.sin(TAU * 2 * u) * e + deg(4) * e;
  } else if (g === 'mirar') {
    // POSES.look, sin la visera: gira la cabeza a un lado y al otro y el torso acompaña.
    const e = envolvente(u, 0, 0.15, 0.85, 1), giro = Math.sin(TAU * Math.min(1, Math.max(0, (u - 0.1) / 0.8)));
    p.giroCabeza += deg(45) * giro * e; p.gira += deg(14) * giro * e; p.cabeceo -= deg(4) * e; p.mirada += giro * e;
  } else d.caracter.gestoPropio?.mover(u, p);
}

/** El brazo colgado sale de la plantilla: se calcula una vez por personaje. */
const COLGAR = new WeakMap<Plantilla, { brazo: number; alza: number; codo: number; muneca: number }[]>();

const T = {
  q: new THREE.Quaternion(), qi: new THREE.Quaternion(), r: new THREE.Vector3(), dir: new THREE.Vector3(), e: new THREE.Quaternion(),
  s: new THREE.Vector3(), p: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(), e1: new THREE.Vector3(),
};

export class Animador {
  private pesos: Record<Estado, number> = { quieto: 1, habla: 0, escucha: 0, ausente: 0 };
  private gestos: { g: Gesto; inicio: number }[] = [];
  private proximoGesto = 0;
  private parpadeo = { proximo: 1.5, inicio: -1 };
  private mira = { cabeza: 0, torso: 0, vel: 0 };
  private azar: () => number;
  private reposo: { torso: number; cabeza: number };
  /** Resortes de las cadenas que cuelgan (orejas, antenas): ángulo y velocidad en dos ejes. */
  private resortes: { x: number; vx: number; z: number; vz: number }[];
  private previo = { cabeceo: 0, ladeo: 0 };
  /** Ángulo base de las piernas: las estira hacia adelante si el asiento es bajo (lo fija `Personaje3D.sentar`). */
  piernaBase = 0;
  /** Elige sus propios gestos de reposo. `Personaje3D` lo apaga cuando las rutinas de la sala eligen por él. */
  propios = true;
  /** De 0 (sentado) a 1 (de pie), cuánto camina (0 a 1) y la fase del paso, en radianes. Los fija `Personaje3D`. */
  pie = 0;
  marcha = 0;
  paso = 0;
  readonly anda: Andar;
  readonly familia: Familia;
  /** Giro del cuerpo respecto del rumbo (rad): el cangrejo camina de costado. `Personaje3D` lo suma a su giro. */
  deLado = 0;
  /** Cuánto sube el cuerpo entero en este cuadro (el que vuela de pie): la placa del nombre lo acompaña. */
  sube = 0;
  private prisa: number;
  /** Emoción pedida con `expresion` y la que se ve este cuadro (también la de una reacción en curso). */
  private emo: { tipo: Emocion; inicio: number; dur: number } | null = null;
  private emocion: { tipo: Emocion; f: number } | null = null;
  /** Manera de hablar de este turno (0 a ESTILOS − 1): se elige al empezar a hablar. */
  private estilo = 0;
  private hablaba = false;
  private metaPrevia = 0;
  /** Hasta cuándo la cabeza gira rápido (empezó a hablar o cambió de golpe a quién mira). */
  private giroRapido = -1;
  /**
   * Adónde llevar la mano derecha (un punto del mundo) y con qué peso, o null: el vaso que se pasa, el brindis, los
   * cinco. Lo fija `Personaje3D` cada cuadro. Después de animar, `falta` dice cuánto le faltó al brazo estirado para
   * llegar (unidades de la sala; negativo si sobra): quien lo pidió se acerca eso.
   */
  alcance: { punto: THREE.Vector3; peso: number } | null = null;
  falta = 0;
  /**
   * Sin otro alcance: con la mano derecha en la pose del cuadro (antes de moverla), adónde correrla para que no
   * atraviese la cara, o null. Lo pone `Personaje3D`, que conoce la cara.
   */
  apartar: ((mano: THREE.Bone) => { punto: THREE.Vector3; peso: number } | null) | null = null;
  /** El alcance aplicado, con el peso suavizado: si se corta de golpe (vuelve, se para), la mano baja sin saltar. */
  private alcanceHecho = { punto: new THREE.Vector3(), peso: 0 };
  /** Brazos de este cuadro, suavizados: una acción que empieza o se corta (de pie, colgar o no) no salta. */
  private brazos: [Lado, Lado] = [lado(), lado()];
  /** Posición de reposo de los huesos sueltos (sin padre), para subir el cuerpo entero (`sube`). */
  private sueltos: { b: THREE.Bone; y: number }[];
  /** La acción en curso (una a la vez), con su duración. */
  accion: { a: Accion; inicio: number; dur: number } | null = null;
  /**
   * La acción del cuadro anterior y la que se fue (terminó, se cortó a mitad, la reemplazó otra): se sigue moviendo y
   * se desvanece en `SALE` s. Sin esto la pose cambia de golpe y el brazo arranca a toda velocidad: en Clanky, de brazos
   * largos, la mano saltaba al levantarse o al irse de un juego.
   */
  private aplicada: { a: Accion; inicio: number; dur: number } | null = null;
  private saliente: { a: Accion; inicio: number; dur: number; corte: number } | null = null;
  private saleW = 0;
  /** Desde cuándo está la acción de ahora y cuánto entró (0 a 1, en `SALE` s). */
  private entra = 0;
  private entraW = 1;
  /** De pie: el giro que deja los brazos colgando (hombro y codo) y la rodilla de reposo de cada pierna. */
  private colgar: { brazo: number; alza: number; codo: number; muneca: number }[];
  private rodillas: THREE.Vector3[];
  /** Posición de reposo de las juntas que siguen un canal. */
  private sigueBase: THREE.Vector3[];

  constructor(private m: Modelo, private d: Descripcion, private pl: Plantilla, private semilla: number) {
    const j = m.juntas;
    this.reposo = { torso: j.torso?.position.y ?? 0, cabeza: j.cabeza?.position.y ?? 0 };
    let s = semilla || 1;
    this.azar = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.proximoGesto = 3 + this.azar() * 5;
    this.resortes = pl.cadenas.map(() => ({ x: 0, vx: 0, z: 0, vz: 0 }));
    // Sin dato propio: flota si flota, camina si tiene rodilla y si no, salta.
    this.anda = d.anda ?? (d.flota ? 'flota' : pl.rodilla ? 'pasos' : 'salta');
    this.familia = familiaDe(d);
    this.prisa = d.temple ? TEMPLES[d.temple].prisa : 1;
    this.sueltos = pl.huesos.filter(h => h.padre < 0 && !/^(torso|pierna[ID])$/.test(h.nombre)).map(h => ({ b: j[h.nombre], y: h.pos.y }));
    this.rodillas = [j.piernaI, j.piernaD].map(b => b?.position.clone() ?? new THREE.Vector3());
    this.sigueBase = pl.sigue.map(x => j[x.hueso].position.clone());
    // El brazo de reposo va hacia las rodillas. De pie cuelga: se buscan los giros del hombro (adelante y al costado)
    // que dejan el codo debajo, un poco afuera, y los del codo (doblar y de costado) que dejan la mano abajo.
    this.colgar = COLGAR.get(pl) ?? COLGAR.set(pl, (['I', 'D'] as const).map((l, i) => {
      const codo = j['antebrazo' + l]?.position, mano = j['mano' + l]?.position;
      if (!codo) return { brazo: 0, alza: 0, codo: 0, muneca: 0 };
      const s = i ? -1 : 1, abajo = new THREE.Vector3(0.18 * s, -1, 0).normalize(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3();
      let mejor = { rx: 0, rz: 0, d: Infinity };
      for (let rx = -2; rx <= 2; rx += 0.05) for (let rz = -2; rz <= 2; rz += 0.05) {
        const d = v.copy(codo).normalize().applyEuler(e.set(rx, 0, rz)).angleTo(abajo);
        if (d < mejor.d) mejor = { rx, rz, d };
      }
      let c = { x: 0, z: 0, d: Infinity };
      if (mano) for (let x = -2.5; x <= 2.5; x += 0.05) for (let z = -1.5; z <= 1.5; z += 0.05) {
        // Lo de costado cuesta un poco más: se usa solo si hace falta (brazos que nacen arriba, como los de Clanky).
        const d = v.copy(mano).normalize().applyEuler(e.set(x, 0, z)).applyEuler(e.set(mejor.rx, 0, mejor.rz)).angleTo(abajo) + Math.abs(z) * 0.05;
        if (d < c.d) c = { x, z, d };
      }
      return { brazo: -mejor.rx, alza: mejor.rz * s, codo: -c.x, muneca: c.z * s };
    })).get(pl)!;
  }

  /** Empieza una acción de la lista (`acciones.ts`). `dur` cambia la de la tabla (las de pie duran lo que se quede). */
  hacer(a: Accion, t: number, dur = ACCIONES[a].dur) { this.accion = { a, inicio: t, dur }; }

  /** Sin acción ni gesto en curso (saludar no cuenta: es corto). */
  libre(t: number) { return (!this.accion || t - this.accion.inicio >= this.accion.dur) && !this.gestos.some(x => x.g !== 'saludar'); }

  private duracion(g: Gesto) { return g === 'propio' ? this.d.caracter.gestoPropio?.duracion ?? 0 : DURACION[g]; }

  gesto(g: Gesto, t: number) { if (this.duracion(g) > 0) this.gestos.push({ g, inicio: t }); }

  /** Pone una emoción en la cara (y un poco en el cuerpo) durante `dur` s, con entrada y salida suaves. */
  expresion(tipo: Emocion, t: number, dur = 2) { this.emo = { tipo, inicio: t, dur: Math.max(0.6, dur) }; }

  /**
   * `objetivo`: hacia dónde girar, en ángulo local (rad, positivo a su izquierda), o null.
   * `mov`: sin movimiento reducido. `fin`: la charla terminó y la sala se aquieta.
   */
  animar(estado: Estado, t: number, dt: number, mov: boolean, fin: boolean, objetivo: number | null) {
    const c = this.d.caracter, tt = mov ? t : 0;
    for (const e of Object.keys(this.pesos) as Estado[]) {
      const meta = e === estado ? 1 : 0;
      this.pesos[e] = mov ? this.pesos[e] + (meta - this.pesos[e]) * Math.min(1, dt * 5 * this.prisa) : meta;
    }
    // Al empezar un turno elige su manera de hablar, distinta de la de quien habló antes.
    if (estado === 'habla' && !this.hablaba) {
      let e = Math.floor(this.azar() * ESTILOS);
      if (e === ultimoEstilo) e = (e + 1) % ESTILOS;
      this.estilo = ultimoEstilo = e;
      this.giroRapido = t + 0.5; // deja de mirar al que hablaba antes y se vuelve enseguida a quien le habla
    }
    this.hablaba = estado === 'habla';
    const p = vacios();
    for (const e of Object.keys(this.pesos) as Estado[]) if (this.pesos[e] > 0.001) sumar(p, pose(e, tt, this.d, this.semilla, this.estilo), this.pesos[e]);

    // Gestos de reposo propios, con tiempos que no coinciden entre personajes.
    if (this.propios && mov && !fin && t > this.proximoGesto) {
      const propio: Gesto[] = c.gestoPropio ? ['propio', 'propio'] : [];
      const opciones: Gesto[] = estado === 'quieto' ? ['mirar', 'mirar', ...propio, 'asentir'] : estado === 'escucha' ? ['asentir', ...propio.slice(1)] : [];
      if (opciones.length) this.gesto(opciones[Math.floor(this.azar() * opciones.length)], t);
      this.proximoGesto = t + 5 + this.azar() * 8;
    }
    this.gestos = this.gestos.filter(x => t - x.inicio < this.duracion(x.g));
    if (mov) for (const x of this.gestos) gesto(x.g, (t - x.inicio) / this.duracion(x.g), p, this.d);
    const ac = this.accion, previa = this.aplicada;
    if (previa !== ac) {
      if (previa && t >= previa.inicio) this.saliente = { ...previa, corte: t };
      this.entra = t;
    }
    const adapta = FAMILIAS[this.familia].accion;
    const mover = (x: { a: Accion; inicio: number; dur: number }, q: Canales) => {
      const antes = adapta && q.brazo.map(b => ({ ...b }));
      ACCIONES[x.a].mover(Math.min(1, (t - x.inicio) / x.dur), q, t - x.inicio);
      if (antes) adapta(q, antes);
    };
    this.entraW = 1;
    if (ac && t - ac.inicio >= ac.dur) this.accion = null;
    else if (ac && mov && t >= ac.inicio) {
      // La que empieza también entra de a poco (algunas no tienen su propia entrada suave).
      this.entraW = suave((t - this.entra) / SALE);
      if (this.entraW >= 1) mover(ac, p);
      else { const q = vacios(); sumar(q, p, 1); mover(ac, q); sumar(q, p, -1); sumar(p, q, this.entraW); }
    }
    this.aplicada = this.accion;
    const sal = this.saliente;
    this.saleW = sal && mov && t - sal.corte < SALE ? 1 - suave((t - sal.corte) / SALE) : 0;
    if (sal && this.saleW > 0) {
      // p + (con la que sale − p) · peso
      const q = vacios();
      sumar(q, p, 1); mover(sal, q); sumar(q, p, -1); sumar(p, q, this.saleW);
    } else this.saliente = null;
    // La emoción: la pedida con `expresion` o la cara de la reacción en curso.
    this.emocion = null;
    const em = this.emo, u = em ? (t - em.inicio) / em.dur : 2;
    if (em && u >= 0 && u < 1) {
      const f = envolvente(u, 0, Math.min(0.3, 0.25 / em.dur), 1 - Math.min(0.4, 0.45 / em.dur), 1);
      this.emocion = { tipo: em.tipo, f };
      if (mov) emocionar(em.tipo, f, p, t);
    } else {
      if (em && u >= 1) this.emo = null;
      const r = this.accion && CARA_DE[this.accion.a];
      if (r && this.accion) this.emocion = { tipo: r[0], f: envolvente((t - this.accion.inicio) / this.accion.dur, 0, r[1], r[2], 1) };
    }
    if (mov) this.deEstar(p);
    // El cangrejo se pone de costado para caminar y vuelve de frente al parar.
    const costado = this.familia === 'cangrejo' && mov ? this.marcha * Math.PI / 2 : 0;
    this.deLado += (costado - this.deLado) * (mov ? Math.min(1, dt * 4) : 1);

    // Parpadeo: cada 2 a 5 s, a veces doble.
    if (mov && estado !== 'ausente') {
      const b = this.parpadeo;
      if (t > b.proximo) { b.inicio = t; b.proximo = t + 2 + this.azar() * 3 + (this.azar() < 0.2 ? -1.75 : 0); }
      const u = (t - b.inicio) / 0.16;
      if (u >= 0 && u <= 1) p.parpado = Math.max(p.parpado, Math.sin(Math.PI * u));
    }

    // Girar hacia quien habla: la cabeza hace casi todo, el torso acompaña un poco.
    const giroMax = c.giroMax * (this.d.temple === 'timido' ? 0.6 : 1); // el tímido no se da vuelta del todo
    const meta = objetivo === null || fin ? 0 : THREE.MathUtils.clamp(objetivo, -giroMax, giroMax);
    // Al cambiar la vista de golpe (habla otro), parpadea: así lo hacemos al girar la cabeza.
    // La cabeza va rápido al principio (un tercio de segundo, como cuando giramos a ver a alguien) y después se asienta.
    if (Math.abs(meta - this.metaPrevia) > 0.35) {
      if (mov && estado !== 'ausente' && t - this.parpadeo.inicio > 0.4) this.parpadeo.proximo = t;
      this.giroRapido = t + 0.4;
    }
    this.metaPrevia = meta;
    const k = mov ? Math.min(1, dt * 3.2 * this.prisa) : 1;
    if (c.servo) {
      // Motor paso a paso: el objetivo salta de a 15° y la cabeza llega rápido.
      const paso = deg(15), salto = Math.round(meta * 0.7 / paso) * paso;
      this.mira.cabeza += (salto - this.mira.cabeza) * (mov ? Math.min(1, dt * 10) : 1);
    } else if (!mov) { this.mira.cabeza = meta * 0.7; this.mira.vel = 0; }
    else {
      // Resorte con amortiguación crítica: la cabeza arranca sin salto, va rápido al principio y se asienta sin pasarse.
      const w = (t < this.giroRapido ? 13 : 6) * Math.sqrt(this.prisa), m = this.mira;
      for (let resto = Math.min(dt, 0.1); resto > 1e-6; resto -= 1 / 120) {
        const h = Math.min(resto, 1 / 120);
        m.vel += (w * w * (meta * 0.7 - m.cabeza) - 2 * w * m.vel) * h; m.cabeza += m.vel * h;
      }
    }
    // Quien le habla a alguien se le dirige: el torso gira más, se inclina hacia él y la mano derecha apunta adonde mira.
    const dirige = THREE.MathUtils.clamp(p.dirige, 0, 1);
    this.mira.torso += (meta * (0.25 + 0.2 * dirige) - this.mira.torso) * k * 0.6;
    p.giroCabeza += this.mira.cabeza;
    p.gira += this.mira.torso;
    p.mirada += THREE.MathUtils.clamp(meta * 0.6, -1, 1);
    if (c.manos !== 'alas') p.apunta += THREE.MathUtils.clamp(this.mira.cabeza - this.mira.torso, -0.7, 0.7) * dirige; // las alas no señalan
    p.inclina += 0.04 * dirige * Math.max(0, Math.cos(meta));
    this.aplicar(p, estado, tt, mov ? Math.max(dt, 1e-3) : 0);
  }

  /** De pie: los brazos cuelgan (salvo lo que pida la acción) y, caminando, piernas y brazos van a destiempo. */
  private deEstar(p: Canales) {
    const s = this.pie, m = this.marcha, f = Math.sin(this.paso);
    if (s > 0) {
      // Las pinzas del cangrejo no cuelgan: van en alto también de pie.
      const cuelga = (x: { a: Accion } | null) => (x ? ACCIONES[x.a].cuelga ?? [1, 1] : [1, 1]);
      const ahora = cuelga(this.accion).map(x => 1 + (x - 1) * this.entraW), sale = cuelga(this.saliente);
      const c = this.familia === 'cangrejo' ? [0, 0] : ahora.map((x, i) => x + (sale[i] - x) * this.saleW);
      p.brazo.forEach((b, i) => { const k = this.colgar[i], w = s * c[i]; b.adelante += k.brazo * w; b.alza += k.alza * w; b.codo += k.codo * w; b.muneca += k.muneca * w; });
    }
    // Su forma de andar, y de levantarse y sentarse (k: 0 sentado y parado, 1 a mitad de camino).
    FAMILIAS[this.familia].andar?.(p, m, this.paso, Math.sin(Math.PI * s), this.anda, s);
    if (m <= 0) return;
    if (this.anda === 'pasos') {
      p.piernas += 0.5 * f * m;
      p.brazo[0].adelante += 0.35 * f * m; p.brazo[1].adelante -= 0.35 * f * m;
      p.lado += 0.04 * f * m; p.rebote += 0.012 * Math.abs(Math.cos(this.paso)) * m;
    } else if (this.anda === 'salta') {
      p.respira -= 0.05 * Math.max(0, -Math.sin(this.paso * 2)) * m; // se aplasta al caer
      p.inclina += 0.06 * m;
    } else if (this.anda === 'desliza') {
      // Como una babosa: se estira y se encoge al avanzar, y se mece un poco.
      p.respira += 0.03 * Math.sin(this.paso) * m; p.lado += 0.03 * Math.sin(this.paso * 0.5) * m; p.inclina += 0.04 * m;
    } else p.inclina += 0.12 * m;
  }

  private aplicar(p: Canales, estado: Estado, t: number, dt: number) {
    const j = this.m.juntas, c = this.d.caracter;
    if (this.familia === 'objeto') {
      // Rígido: sin cuello ni columna, todo se inclina desde el asiento y a saltos de servo.
      p.inclina = servo(p.inclina + p.cabeceo * 0.7); p.cabeceo = servo(p.cabeceo * 0.3);
      p.lado = servo(p.lado + p.ladeo * 0.8); p.ladeo = servo(p.ladeo * 0.2);
    }
    j.torso?.rotation.set(p.inclina, p.gira, p.lado);
    if (j.torso) j.torso.position.y = this.reposo.torso + p.rebote + p.sube;
    j.torso?.scale.set(1 + p.aplasta * 0.5, 1 - p.aplasta, 1 + p.aplasta * 0.5);
    for (const { b, y } of this.sueltos) b.position.y = y + p.sube;
    this.sube = p.sube;
    j.cuerpo?.scale.set(1 + p.respira * 0.6, 1 + p.respira, 1 + p.respira * 0.6);
    j.cabeza?.rotation.set(p.cabeceo, p.giroCabeza, p.ladeo, 'YXZ');
    if (j.cabeza) j.cabeza.position.y = this.reposo.cabeza + p.respira * 0.25 * this.pl.alto;
    j.mandibula?.rotation.set(p.boca * (c.apertura ?? 0.4), 0, 0);
    // Los brazos siguen la pose con un resorte rápido (~55 ms): sin saltos al empezar o cortar una acción.
    const kb = dt > 0 ? 1 - Math.exp(-dt * 18) : 1;
    this.brazos.forEach((b, i) => { for (const c of Object.keys(b) as (keyof Lado)[]) b[c] += (p.brazo[i][c] - b[c]) * kb; });
    p.brazo = this.brazos;
    // Brazos colgados de la cabeza (la caja de Clanky): se contragiran para que las manos sigan en las rodillas.
    // Al señalar, esa mano abierta al costado apenas gira: de lleno pasaría por delante de la cara.
    const enCabeza = this.d.articulaciones.brazoI?.padre === 'cabeza', contra = enCabeza ? p.giroCabeza * 0.85 : 0;
    ([['brazoI', 'antebrazoI', 1, 0], ['brazoD', 'antebrazoD', -1, 1]] as const).forEach(([b, a, s, i]) => {
      const l = p.brazo[i];
      j[b]?.rotation.set(-l.adelante, -contra + (i ? p.apunta * (enCabeza ? 0.3 : 1) : 0), s * l.alza, 'YXZ');
      j[a]?.rotation.set(-l.codo, 0, s * l.muneca, 'YXZ');
    });
    if (p.saludo > 0.001) this.saludar(p.saludo, p.agita);
    this.alcanzar(dt);
    // Juntas que siguen un canal: efectos que se prenden, labios que se fruncen, una mandíbula que se desliza.
    this.pl.sigue.forEach(({ hueso, s }, i) => {
      const b = j[hueso], k = s.canal === 'boca' ? p.boca : s.canal === 'parpado' ? p.parpado : s.canal === 'propio' ? p.propio : this.pesos[s.canal];
      const de = s.de ?? [1, 1, 1], a = s.a ?? [1, 1, 1];
      // Apagado del todo se encoge a casi nada (en cero, las normales del contorno se rompen).
      b.scale.set(...de.map((x, n) => Math.max(1e-4, x + (a[n] - x) * k)) as [number, number, number]);
      b.position.copy(this.sigueBase[i]);
      if (s.mueve) b.position.add(T.r.set(...s.mueve).multiplyScalar(k));
    });
    // De pie (con pasos): los muslos, que van en la raíz, giran hacia abajo y cada rodilla baja con ellos.
    const de = this.anda === 'pasos' ? this.pie * Math.PI / 2 : 0, base = this.piernaBase * (1 - this.pie);
    j.raiz?.rotation.set(de, 0, 0);
    ([j.piernaI, j.piernaD] as const).forEach((b, i) => {
      if (!b) return;
      const r = this.rodillas[i];
      b.position.set(r.x, r.y * Math.cos(de) - r.z * Math.sin(de) + p.sube, r.y * Math.sin(de) + r.z * Math.cos(de));
      // De costado, cada pata se abre hacia su lado por turnos (izquierda con la fase positiva).
      b.rotation.set(base + (i ? -p.piernas : p.piernas), 0, i ? -Math.max(0, -p.piernasLado) : Math.max(0, p.piernasLado));
    });
    this.cadenas(p, estado, t, dt);
    this.cara(p, estado, t);
  }

  /**
   * Saludo: el brazo derecho sale hacia arriba y afuera y el antebrazo apunta al cielo, sea cual sea la pose de
   * reposo. Las direcciones de reposo salen de los huesos (codo y mano); el giro se mezcla con la pose actual.
   */
  private saludar(e: number, agita: number) {
    const j = this.m.juntas, b = j.brazoD, a = j.antebrazoD, m = j.manoD;
    if (!b || !a || !m) return;
    T.dir.set(-0.8, 0.5, 0.3).normalize();
    b.quaternion.slerp(T.q.setFromUnitVectors(T.r.copy(a.position).normalize(), T.dir), e);
    const giro = agita * 0.45; // vaivén de la mano alrededor del eje de adelante
    T.dir.set(-0.15 - Math.sin(giro), Math.cos(giro), 0.15).normalize().applyQuaternion(T.qi.copy(b.quaternion).invert());
    a.quaternion.slerp(T.q.setFromUnitVectors(T.r.copy(m.position).normalize(), T.dir), e);
  }

  /**
   * La mano derecha a `alcance.punto` con dos huesos (hombro y codo), el codo hacia abajo y afuera, mezclado con la
   * pose según el peso. Como `saludar`, toma las direcciones de reposo de los huesos. El peso sube como lo pide quien
   * lo fija, pero baja suave: si la acción se corta (vuelve, se para, la reemplaza otra), la mano no salta.
   */
  private alcanzar(dt: number) {
    const j = this.m.juntas, b = j.brazoD, a = j.antebrazoD, m = j.manoD, h = this.alcanceHecho;
    let x = this.alcance;
    this.falta = 0;
    // Sin otro alcance, la mano no pasa por la cara (ver `apartar`): se mira con la pose ya puesta.
    if ((!x || x.peso <= 0.001) && this.apartar && m && b?.parent) { b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, true); x = this.apartar(m) ?? x; }
    const pide = x ? x.peso : 0;
    if (x) h.punto.copy(x.punto);
    h.peso = pide >= h.peso || dt <= 0 ? pide : h.peso + (pide - h.peso) * Math.min(1, dt * 12); // dt 0: movimiento reducido
    if (!b || !a || !m || !b.parent || (!x && h.peso <= 0.001)) return;
    b.parent.updateWorldMatrix(true, false);
    const meta = b.parent.worldToLocal(T.r.copy(h.punto)), l1 = a.position.length(), l2 = m.position.length();
    const D = T.dir.subVectors(meta, b.position), d = D.length();
    if (x && x === this.alcance) this.falta = (d - (l1 + l2) * 0.96) * b.parent.getWorldScale(T.s).x;
    if (h.peso <= 0.001 || d < 1e-5) return;
    D.divideScalar(d);
    const dd = THREE.MathUtils.clamp(d, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.999);
    const cos = THREE.MathUtils.clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1);
    const polo = T.p.set(-0.45, -1, -0.2); // el codo, abajo y afuera (su derecha es −x)
    polo.addScaledVector(D, -polo.dot(D)).normalize();
    const brazo = T.u.copy(D).multiplyScalar(cos).addScaledVector(polo, Math.sqrt(1 - cos * cos));
    const antebrazo = T.f.copy(b.position).addScaledVector(brazo, l1).sub(meta).negate().normalize();
    b.quaternion.slerp(T.q.setFromUnitVectors(T.e1.copy(a.position).normalize(), brazo), h.peso);
    antebrazo.applyQuaternion(T.qi.copy(b.quaternion).invert());
    a.quaternion.slerp(T.q.setFromUnitVectors(T.e1.copy(m.position).normalize(), antebrazo), h.peso);
  }

  /** Movimiento secundario: cada hueso de la cadena se dobla un poco más que el anterior. */
  private cadenas(p: Canales, estado: Estado, t: number, dt: number) {
    const habla = estado === 'habla' ? 1.6 : estado === 'ausente' ? 0.4 : 1;
    const empuje = dt > 0 ? { x: (p.cabeceo + p.inclina - this.previo.cabeceo) / dt, z: (p.ladeo + p.giroCabeza + p.gira - this.previo.ladeo) / dt } : { x: 0, z: 0 };
    this.previo = { cabeceo: p.cabeceo + p.inclina, ladeo: p.ladeo + p.giroCabeza + p.gira };
    this.pl.cadenas.forEach((c, i) => {
      const { amplitud: A, ritmo: w, tipo } = c.mueve, n = c.huesos.length, fase = (this.semilla % 13) * 0.5 + (c.lado < 0 && tipo !== 'aletea' ? 1.7 : 0);
      const r = this.resortes[i];
      if (tipo === 'cuelga' && dt > 0) {
        // Resorte amortiguado: la punta se queda atrás cuando la cabeza se mueve y vuelve rebotando.
        // Subpasos de 1/60 s: con un paso largo (cuadro trabado, banco con `&t=`) el resorte explota.
        for (let resto = Math.min(dt, 0.25); resto > 1e-6; resto -= 1 / 60) {
          const h = Math.min(resto, 1 / 60);
          r.vx += (-90 * r.x - 9 * r.vx - empuje.x * 2.5) * h; r.x = THREE.MathUtils.clamp(r.x + r.vx * h, -1, 1);
          r.vz += (-90 * r.z - 9 * r.vz - empuje.z * 2.5 * c.lado) * h; r.z = THREE.MathUtils.clamp(r.z + r.vz * h, -1, 1);
        }
      }
      c.huesos.forEach((nombre, k) => {
        const f = (k + 1) / n;
        let a1 = 0, a2 = 0;
        if (tipo === 'ondula') {
          a1 = A * f * Math.sin(w * habla * t - k * 0.9 + fase);
          a2 = A * 0.7 * f * Math.sin(w * 0.8 * habla * t - k * 0.9 + fase + 2);
        } else if (tipo === 'aletea') {
          // Volando (`aleteo`) se funde con un aleteo amplio y rápido: dos osciladores, sin saltos de fase.
          const v = THREE.MathUtils.clamp(p.aleteo, 0, 1), vuelo = Math.max(A * 2, 0.5) * Math.sin(Math.max(w * 2, 17) * t - k * 0.7 + fase);
          a1 = (k ? 0.45 : 1) * (A * (1 - v) * Math.sin(w * habla * t - k * 0.7 + fase) + v * vuelo);
        } else {
          a1 = r.x * f + A * 0.3 * Math.sin(w * t + fase + k);
          a2 = r.z * f + A * 0.2 * Math.sin(w * 0.7 * t + fase);
        }
        this.m.juntas[nombre]?.quaternion.setFromAxisAngle(c.a1, a1).multiply(T.e.setFromAxisAngle(c.a2, a2));
      });
    });
  }

  private cara(p: Canales, estado: Estado, t: number) {
    const cara = this.m.cara, def = this.d.cara;
    if (!cara || !def) return;
    const q = (x: number) => Math.round(x * 4) / 4;
    const em = this.emocion && this.emocion.f > 0.05 ? this.emocion : null;
    const chico = PIXEL.value > 0 && this.pl.cara!.ancho / PIXEL.value < CARA_CHICA;
    const e: Expresion = { boca: q(p.boca), parpado: q(p.parpado), ceja: q(p.ceja), mirada: q(p.mirada), propio: Math.round(p.propio * 16) / 16, estado, t: estado === 'ausente' ? Math.floor(t * 1.5) : 0, emocion: em?.tipo ?? null, fuerza: em ? q(em.f) : 0, chico };
    // Trazo mínimo: TRAZO_MIN píxeles de la imagen final, en píxeles del lienzo (entero: no repinta a cada paso del zoom).
    const minimo = PIXEL.value > 0 ? Math.round(TRAZO_MIN * cara.g.canvas.width * PIXEL.value / this.pl.cara!.ancho) : 0;
    const clave = `${e.boca}|${e.parpado}|${e.ceja}|${e.mirada}|${e.propio}|${e.estado}|${e.t}|${minimo}|${e.emocion}|${e.fuerza}|${chico}`;
    if (clave === cara.clave) return;
    cara.clave = clave;
    cara.minimo = minimo;
    const { width: w, height: h } = cara.g.canvas;
    cara.g.clearRect(0, 0, w, h);
    if (def.pintar) def.pintar(cara.g, w, h, e);
    else if (def.estilo) pintarCara(def.estilo, cara.g, w, h, e);
    cara.textura.needsUpdate = true;
  }
}

