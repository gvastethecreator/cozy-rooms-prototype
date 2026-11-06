// Sonido procedural con WebAudio: ambiente distinto por sala, golpes cortos atados a lo que hacen los personajes 3D
// (el tiro, los vasos, los cinco) y un aviso suave cuando te toca. Apagado por defecto y a volumen bajo.
// El AudioContext se crea recién con un gesto del usuario. La elección queda en localStorage y vale igual en la
// portada, la entrada y la sala.
import type { Escena } from './datos';
import { esDeDia } from './salas/hora';

const CLAVE = 'room-ambient-sound';
const VOLUMEN = 0.09;

/** Lo que el sonido mira de un personaje 3D (`Personaje3D.momento`). */
export type ConMomento = { momento(): { accion: string; falta: number } | null };

type Capa = { parar(): void };
let ctx: AudioContext | null = null;
let maestro: GainNode | null = null;
/** Golpes y avisos: van aparte de la capa de ambiente, así no se cortan al cambiar de sala. */
let efectos: GainNode | null = null;
let ruido: AudioBuffer | null = null;
let capa: Capa | null = null;
let escena: Escena | null = null;
let encendido = false;
/** Los personajes cuyos momentos suenan, y en la portada, la sala elegida en el formulario. */
let personajes: (() => Iterable<ConMomento>) | null = null;
let escenaViva: (() => Escena) | null = null;
let oido = 0;

export function sonidoGuardado() {
  try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; }
}

export const sonidoEncendido = () => encendido;

/** Enciende o apaga y guarda la elección. Llamar desde un gesto del usuario. */
export function ponerSonido(si: boolean) {
  try { localStorage.setItem(CLAVE, si ? '1' : '0'); } catch { /* el almacenamiento es opcional */ }
  encendido = si;
  if (si) arrancar(); else silenciar();
}

/** Cambia el ambiente a la sala dada (si el sonido está encendido, cruza al nuevo). */
export function sonidoDeEscena(e: Escena) {
  if (e === escena && (capa || !encendido || !ctx)) return;
  escena = e;
  if (encendido && ctx) { capa?.parar(); capa = crear(e); }
}

/** De dónde salen los personajes 3D cuyos momentos fuertes suenan. */
export function sonidoDePersonajes(f: () => Iterable<ConMomento>) { personajes = f; }

/** Corta el sonido sin cambiar la preferencia guardada (al salir de la sala). */
export function cerrarSonido() {
  clearInterval(oido); oido = 0;
  capa?.parar(); capa = null;
  void ctx?.close();
  ctx = null; maestro = null; efectos = null; ruido = null;
  encendido = false; turno = null; personajes = null; escenaViva = null;
}

let soltar = () => {};

/**
 * Botón «Sound» de la portada y la entrada (al final de `donde`; sin `donde`, nada), con la misma preferencia que la
 * sala: sigue la sala elegida y los momentos de sus personajes. Si quedó encendido de otra visita, arranca con el
 * primer gesto en la página (el navegador no deja sonar antes). Hay uno solo a la vez: `soltarBotonDeSonido` lo suelta.
 */
export function botonDeSonido(donde: Element | null, escenaDe: () => Escena, de: () => Iterable<ConMomento>) {
  soltar();
  if (!donde) return;
  const corte = new AbortController(), { signal } = corte;
  const boton = document.createElement('button');
  Object.assign(boton, { type: 'button', className: 'boton chico', textContent: 'Sound', title: 'Ambient sound for this room' });
  boton.setAttribute('aria-label', 'Ambient sound');
  const pintar = () => boton.setAttribute('aria-pressed', String(encendido));
  const prender = (si: boolean) => { escenaViva = escenaDe; personajes = de; sonidoDeEscena(escenaDe()); ponerSonido(si); pintar(); };
  boton.addEventListener('click', () => prender(!encendido), { signal });
  if (encendido) prender(true);
  else if (sonidoGuardado()) {
    const primerGesto = (e: Event) => { if (e.target !== boton && !encendido && sonidoGuardado()) prender(true); };
    for (const tipo of ['pointerdown', 'keydown']) document.addEventListener(tipo, primerGesto, { once: true, capture: true, signal });
  }
  pintar();
  donde.append(boton);
  soltar = () => {
    soltar = () => {};
    corte.abort();
    if (escenaViva === escenaDe) { escenaViva = null; personajes = null; capa?.parar(); capa = null; }
  };
}

/** Al dejar la portada o la entrada: corta el ambiente pero no apaga, así al pasar a la sala sigue sin pedir otro gesto. */
export function soltarBotonDeSonido() { soltar(); }

function arrancar() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    maestro = ctx.createGain();
    maestro.gain.value = 0;
    maestro.connect(ctx.destination);
    efectos = ctx.createGain();
    efectos.connect(maestro);
    ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
  if (!capa && escena) capa = crear(escena);
  if (!oido) oido = window.setInterval(escuchar, 100);
  maestro!.gain.setTargetAtTime(VOLUMEN, ctx.currentTime, 0.6);
}

function silenciar() {
  if (!ctx || !maestro) return;
  maestro.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  const c = ctx;
  window.setTimeout(() => {
    if (encendido || c !== ctx) return;
    capa?.parar(); capa = null;
    clearInterval(oido); oido = 0;
    void c.suspend();
  }, 900);
}

// ---------------------------------------------------------------- piezas

type Golpe = { f: number; q?: number; tipo?: BiquadFilterType; g: number; dur: number };
type Nota = { f: number; f2?: number; tipo?: OscillatorType; g: number; dur: number };

/** Ruido filtrado muy corto: chasquidos, palmadas, el taco, la pelota. */
function golpeEn(salida: AudioNode, t: number, o: Golpe) {
  const c = ctx!, s = c.createBufferSource(); s.buffer = ruido;
  const filtro = c.createBiquadFilter(); filtro.type = o.tipo ?? 'bandpass'; filtro.frequency.value = o.f; filtro.Q.value = o.q ?? 1;
  const gain = c.createGain();
  gain.gain.setValueAtTime(o.g, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  s.connect(filtro).connect(gain).connect(salida);
  s.start(t, Math.random() * 1.5, o.dur + 0.05);
}

/** Tono con ataque rápido y caída: vidrio, campana, bips. */
function notaEn(salida: AudioNode, t: number, o: Nota) {
  const c = ctx!, osc = c.createOscillator(); osc.type = o.tipo ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur * 0.8);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(o.g, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(gain).connect(salida); osc.start(t); osc.stop(t + o.dur + 0.05);
}

/** Azar con semilla (el mismo xorshift que `azar` de salas/comun.ts, que trae Three y acá no hace falta). */
function azar(semilla: number) {
  let s = semilla >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- aviso de turno

let turno: { toca: boolean; n: number } | null = null;

/**
 * Aviso suave, solo con el sonido encendido: dos notas que suben cuando pasa a ser tu turno, y una sola, más baja,
 * si llega otro mensaje cuando ya te tocaba y la pestaña está de fondo (a la vista, el mensaje ya se ve y los agentes
 * escriben seguido). Se llama cada vez que se pinta el campo de escribir; la primera vez solo toma nota del estado
 * (al entrar no suena).
 */
export function sonidoDeTurno(toca: boolean, mensajes: number) {
  const antes = turno;
  turno = { toca, n: mensajes };
  if (!antes || !encendido || !ctx || !efectos) return;
  const t = ctx.currentTime + 0.03;
  if (toca && !antes.toca) { campana(t, 659, 0.22); campana(t + 0.16, 988, 0.18); }
  else if (toca && mensajes > antes.n && document.hidden) campana(t, 784, 0.1);
}

const campana = (t: number, f: number, g: number) => {
  notaEn(efectos!, t, { f, g, dur: 1.1 });
  notaEn(efectos!, t, { f: f * 2.01, g: g * 0.22, dur: 0.45 });
  notaEn(efectos!, t, { f: f * 3, g: g * 0.06, dur: 0.2 });
};

// ---------------------------------------------------------------- momentos de los personajes

/**
 * Lo que suena en el momento fuerte de cada acción (`Personaje3D.momento`), a la hora del pico `t`. `antes`: segundos
 * que empieza antes del pico (la cafetera sirve antes de pasar la taza). `clave`: los dos de un encuentro tienen el
 * mismo pico; con la misma clave suena una sola vez.
 */
type Sonido = { sonar(t: number, sala: Escena | null): void; antes?: number; clave?: string };
const vaso = (sala: Escena | null) => sala === 'bar' || sala === 'arcade';
const r = Math.random;

const palmada = (t: number, g: number) => {
  golpeEn(efectos!, t, { f: 1300 + r() * 700, q: 0.9, g, dur: 0.06 + r() * 0.03 });
  golpeEn(efectos!, t, { f: 450, q: 1.2, g: g * 0.5, dur: 0.05 });
};
const aplausos = (t: number, n: number, g: number) => { let u = t; for (let i = 0; i < n; i++, u += 0.11 + r() * 0.06) palmada(u, g * (0.7 + r() * 0.3)); };
/** Vasos que se tocan (vidrio, agudo y largo) o tazas (loza, más grave y seca). */
const brindis = (t: number, sala: Escena | null) => {
  if (vaso(sala)) {
    const f = 2500 + r() * 300;
    notaEn(efectos!, t, { f, g: 0.14, dur: 0.8 }); notaEn(efectos!, t, { f: f * 1.59, g: 0.07, dur: 0.5 }); notaEn(efectos!, t, { f: f * 2.4, g: 0.025, dur: 0.25 });
  } else {
    notaEn(efectos!, t, { f: 1400 + r() * 150, g: 0.12, dur: 0.22 }); notaEn(efectos!, t, { f: 2350, g: 0.05, dur: 0.14 });
    golpeEn(efectos!, t, { f: 2200, q: 2, g: 0.18, dur: 0.02 });
  }
};
/**
 * Lo que se pasa de mano: un toque chico de vidrio o loza. Antes, mientras uno lo prepara: en la oficina la cafetera
 * larga su chorro de vapor; en la cocina de la sala de estar, la pava, más grave y suave.
 */
const pasar = (t: number, sala: Escena | null) => {
  const chorro = sala === 'oficina' ? { f: 2800, q: 0.6, g: 0.16 } : sala === 'sala-de-estar' ? { f: 900, q: 0.8, g: 0.12 } : null;
  if (chorro) {
    const c = ctx!, s = c.createBufferSource(); s.buffer = ruido; s.loop = true;
    const filtro = c.createBiquadFilter(); filtro.type = 'bandpass'; filtro.frequency.value = chorro.f; filtro.Q.value = chorro.q;
    const gain = c.createGain(), t0 = Math.max(c.currentTime, t - 1.3);
    gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(chorro.g, t0 + 0.25); gain.gain.setTargetAtTime(0.0001, t - 0.25, 0.12);
    s.connect(filtro).connect(gain).connect(efectos!);
    s.start(t0, r() * 1.5); s.stop(t + 0.6);
  }
  notaEn(efectos!, t, { f: vaso(sala) ? 2900 : 1500, g: 0.05, dur: 0.12 });
};

const SONIDOS: Record<string, Sonido> = {
  brindar: { sonar: brindis, clave: 'vasos' },
  servir: { sonar: pasar, antes: 1.3, clave: 'pasar' },
  recibir: { sonar: pasar, antes: 1.3, clave: 'pasar' },
  chocar: { sonar: t => palmada(t, 0.6), clave: 'cinco' },
  aplaudir: { sonar: t => aplausos(t, 5 + Math.floor(r() * 3), 0.3) },
  alentar: { sonar: t => aplausos(t, 3, 0.25) },
  // Pool: el taco y, enseguida, las bolas que chocan.
  pool: { sonar: t => {
    golpeEn(efectos!, t, { f: 2300, q: 3, g: 0.25, dur: 0.02 });
    golpeEn(efectos!, t + 0.09, { f: 3400, q: 5, g: 0.35, dur: 0.03 }); notaEn(efectos!, t + 0.09, { f: 2900, g: 0.08, dur: 0.05 });
    golpeEn(efectos!, t + 0.3 + r() * 0.15, { f: 3600, q: 5, g: 0.18, dur: 0.03 });
  } },
  // Ping pong: la paleta y el pique en la mesa del otro lado.
  pingpong: { sonar: t => {
    notaEn(efectos!, t, { f: 1250, f2: 900, g: 0.12, dur: 0.06 }); golpeEn(efectos!, t, { f: 2400, q: 2, g: 0.2, dur: 0.02 });
    notaEn(efectos!, t + 0.42, { f: 1500, g: 0.06, dur: 0.04 });
  } },
  // Metegol: la pelota contra el muñeco de plástico y el traqueteo de la barra.
  metegol: { sonar: t => {
    golpeEn(efectos!, t, { f: 1700, q: 4, g: 0.4, dur: 0.035 }); notaEn(efectos!, t, { f: 800, tipo: 'triangle', g: 0.05, dur: 0.05 });
    golpeEn(efectos!, t + 0.06, { f: 900, q: 2, g: 0.15, dur: 0.05 });
  } },
  dardos: { sonar: t => { notaEn(efectos!, t, { f: 220, f2: 110, g: 0.14, dur: 0.09 }); golpeEn(efectos!, t, { f: 700, tipo: 'lowpass', g: 0.3, dur: 0.05 }); } },
  golf: { sonar: t => { golpeEn(efectos!, t, { f: 3000, q: 6, g: 0.25, dur: 0.02 }); notaEn(efectos!, t, { f: 2400, g: 0.03, dur: 0.05 }); } },
  bochas: { sonar: t => { notaEn(efectos!, t, { f: 1100, g: 0.1, dur: 0.08 }); golpeEn(efectos!, t, { f: 1500, q: 5, g: 0.4, dur: 0.05 }); } },
  // Gramófono (biblioteca): la púa que cae, un chasquido de disco y dos notas de vals viejo, apagadas y un poco
  // desafinadas (triángulo con la altura que baja apenas, como un disco que arrastra).
  gramofono: { sonar: t => {
    golpeEn(efectos!, t, { f: 3200, q: 4, g: 0.06, dur: 0.02 });
    golpeEn(efectos!, t + 0.18, { f: 5000, q: 6, g: 0.03, dur: 0.015 });
    const [a, b] = [[392, 523], [440, 587], [349, 466]][Math.floor(r() * 3)];
    notaEn(efectos!, t + 0.05, { f: a, f2: a * 0.99, tipo: 'triangle', g: 0.045, dur: 0.75 });
    notaEn(efectos!, t + 0.05, { f: a / 2, tipo: 'sine', g: 0.025, dur: 0.6 });
    notaEn(efectos!, t + 0.65, { f: b, f2: b * 0.99, tipo: 'triangle', g: 0.04, dur: 0.9 });
  } },
  ajedrez: { sonar: t => { golpeEn(efectos!, t, { f: 1200, q: 5, g: 0.25, dur: 0.03 }); notaEn(efectos!, t, { f: 600, g: 0.03, dur: 0.04 }); } },
};

const visto = new WeakMap<ConMomento, { falta: number; t: number }>();
const sonado = new Map<string, number>();

/** Cada 100 ms: la sala elegida (en la portada) y los picos que vienen en el próximo cuarto de segundo. */
function escuchar() {
  if (escenaViva) sonidoDeEscena(escenaViva());
  if (!ctx || !efectos || !personajes || !encendido) return;
  const ahora = ctx.currentTime;
  for (const p of personajes()) {
    const m = p.momento(), s = m && SONIDOS[m.accion];
    if (!m || !s || m.falta < -0.05 || m.falta > (s.antes ?? 0) + 0.25) continue;
    // Con la escena quieta (pestaña de fondo) `falta` no cambia: no es un pico nuevo.
    const antes = visto.get(p), t = ahora + Math.max(0, m.falta);
    if (antes && (antes.falta === m.falta || t - antes.t < 0.3)) continue;
    visto.set(p, { falta: m.falta, t });
    const clave = s.clave ?? '';
    if (clave && Math.abs(t - (sonado.get(clave) ?? -9)) < 0.25) continue;
    if (clave) sonado.set(clave, t);
    s.sonar(t, escena);
  }
}

// ---------------------------------------------------------------- ambiente por sala

type Kit = {
  c: AudioContext; salida: AudioNode;
  ruido(tipo: BiquadFilterType, f: number, q: number, g: number): { gain: GainNode; filtro: BiquadFilterNode };
  tono(tipo: OscillatorType, f: number, g: number): { gain: GainNode; osc: OscillatorNode };
  golpe(t: number, o: Golpe): void;
  nota(t: number, o: Nota): void;
  /** Llama a `fn` cada `min`-`max` segundos (al azar con `dado`, que puede tener semilla). */
  cada(min: number, max: number, fn: () => void, dado?: () => number): void;
};

function crear(e: Escena): Capa {
  const c = ctx!, fuentes: AudioScheduledSourceNode[] = [], timers: number[] = [];
  let vivo = true;
  const salida = c.createGain();
  salida.gain.value = 0;
  salida.gain.setTargetAtTime(1, c.currentTime, 0.8);
  salida.connect(maestro!);
  const k: Kit = {
    c, salida,
    ruido(tipo, f, q, g) {
      const s = c.createBufferSource(); s.buffer = ruido; s.loop = true;
      const filtro = c.createBiquadFilter(); filtro.type = tipo; filtro.frequency.value = f; filtro.Q.value = q;
      const gain = c.createGain(); gain.gain.value = g;
      s.connect(filtro).connect(gain).connect(salida);
      s.start(0, Math.random() * 1.9); fuentes.push(s); // fases distintas: las capas no suenan iguales
      return { gain, filtro };
    },
    tono(tipo, f, g) {
      const osc = c.createOscillator(); osc.type = tipo; osc.frequency.value = f;
      const gain = c.createGain(); gain.gain.value = g;
      osc.connect(gain).connect(salida); osc.start(); fuentes.push(osc);
      return { gain, osc };
    },
    golpe: (t, o) => golpeEn(salida, t, o),
    nota: (t, o) => notaEn(salida, t, o),
    cada(min, max, fn, dado = Math.random) {
      const vuelta = () => { if (!vivo) return; fn(); timers.push(window.setTimeout(vuelta, (min + dado() * (max - min)) * 1000)); };
      timers.push(window.setTimeout(vuelta, dado() * max * 1000));
    },
  };
  AMBIENTES[e](k);
  return {
    parar() {
      vivo = false;
      timers.forEach(clearTimeout);
      salida.gain.setTargetAtTime(0, c.currentTime, 0.25);
      window.setTimeout(() => { fuentes.forEach(f => { try { f.stop(); } catch { /* ya parada */ } }); salida.disconnect(); }, 1200);
    },
  };
}

/** Murmullo: bandas de voz con volumen que cambia como sílabas de muchas personas. */
function murmullo(k: Kit, g: number) {
  for (const f of [320, 620, 1100]) {
    const { gain } = k.ruido('bandpass', f, 1.4, 0);
    k.cada(0.12, 0.45, () => gain.gain.setTargetAtTime(g * (0.25 + Math.random()), k.c.currentTime, 0.06));
  }
}

const AMBIENTES: Record<Escena, (k: Kit) => void> = {
  // Chimenea: rumor grave del fuego y chasquidos de leña.
  'sala-de-estar': k => {
    const { gain } = k.ruido('lowpass', 380, 0.7, 0.55);
    k.cada(0.3, 0.9, () => gain.gain.setTargetAtTime(0.4 + Math.random() * 0.3, k.c.currentTime, 0.2));
    k.cada(0.06, 0.5, () => {
      const t = k.c.currentTime + 0.01, n = Math.random() < 0.25 ? 3 : 1;
      for (let i = 0; i < n; i++) k.golpe(t + i * 0.035, { f: 1800 + Math.random() * 3000, q: 0.8, tipo: 'highpass', g: 0.15 + Math.random() * 0.35, dur: 0.02 + Math.random() * 0.05 });
    });
  },
  // Bar: murmullo, vasos que chocan y un bajo lejano.
  bar: k => {
    murmullo(k, 0.7);
    k.tono('sine', 55, 0.05);
    k.cada(3.5, 11, () => {
      const t = k.c.currentTime + 0.01;
      k.nota(t, { f: 2350 + Math.random() * 300, g: 0.05, dur: 0.5 });
      k.nota(t, { f: 3720 + Math.random() * 400, g: 0.03, dur: 0.35 });
    });
  },
  // Oficina: zumbido de tubos, ventilación, rachas de teclado y la videollamada de la tele, apagada detrás del vidrio.
  oficina: k => {
    k.tono('sine', 100, 0.04); k.tono('sine', 200, 0.015);
    k.ruido('lowpass', 420, 0.5, 0.35);
    k.cada(4, 13, () => {
      const t = k.c.currentTime + 0.01, n = 4 + Math.floor(Math.random() * 12);
      for (let i = 0; i < n; i++) k.golpe(t + i * (0.09 + Math.random() * 0.08), { f: 2600 + Math.random() * 900, q: 2, g: 0.12, dur: 0.03 });
    });
    // La tele cambia de quien habla cada 3,2 s: otra voz (otra altura) con sus sílabas y alguna pausa.
    const voz = k.ruido('bandpass', 500, 2.2, 0);
    let habla = 0;
    k.cada(3.2, 3.2, () => { habla = Math.random() < 0.8 ? [380, 520, 680, 450][Math.floor(Math.random() * 4)] : 0; voz.filtro.frequency.setTargetAtTime(habla || 500, k.c.currentTime, 0.05); });
    k.cada(0.1, 0.3, () => voz.gain.gain.setTargetAtTime(habla ? 0.05 + Math.random() * 0.12 : 0, k.c.currentTime, 0.04));
  },
  // Biblioteca: tono de sala, el tic-tac del péndulo y alguna página.
  biblioteca: k => {
    k.ruido('lowpass', 260, 0.5, 0.55);
    // El péndulo de la sala va y viene cada 2,4 s: un tic por medio vaivén. Con azar con semilla en el ritmo, la
    // altura y la fuerza, suena a reloj viejo de madera y no a metrónomo.
    const azarTic = azar(0x7e57ac), medio = Math.PI / 2.6;
    let par = false;
    k.cada(medio * 0.93, medio * 1.07, () => {
      par = !par;
      k.golpe(k.c.currentTime + 0.01, { f: (par ? 3100 : 2550) * (0.95 + azarTic() * 0.1), q: 4 + azarTic() * 3, g: 0.09 + azarTic() * 0.09, dur: 0.028 + azarTic() * 0.014 });
    }, azarTic);
    k.cada(9, 24, () => {
      const t = k.c.currentTime + 0.01;
      for (let i = 0; i < 3; i++) k.golpe(t + i * 0.09, { f: 2500 + i * 800, q: 0.6, g: 0.05, dur: 0.25 });
    });
  },
  // Invernadero: lluvia en el vidrio; pájaros de día, grillos de noche.
  invernadero: k => {
    k.ruido('highpass', 1200, 0.4, 0.22);
    k.ruido('lowpass', 900, 0.4, 0.12);
    k.cada(0.03, 0.2, () => k.golpe(k.c.currentTime + 0.01, { f: 3500 + Math.random() * 3000, q: 3, g: 0.04 + Math.random() * 0.05, dur: 0.02 }));
    k.cada(2.5, 8, () => {
      const t = k.c.currentTime + 0.01;
      if (esDeDia()) {
        const base = 2400 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) k.nota(t + i * 0.13, { f: base, f2: base * (1.2 + Math.random() * 0.4), g: 0.05, dur: 0.09 });
      } else {
        for (let i = 0; i < 6; i++) k.nota(t + i * 0.045, { f: 4400, g: 0.025, dur: 0.03 });
      }
    });
  },
  // Arcade: zumbido de las máquinas y bips de juegos en notas pentatónicas.
  arcade: k => {
    k.tono('sawtooth', 60, 0.02);
    k.ruido('lowpass', 300, 0.5, 0.35);
    const escala = [523, 587, 659, 784, 880, 1047];
    k.cada(1.2, 4.5, () => {
      const t = k.c.currentTime + 0.01, n = 2 + Math.floor(Math.random() * 5), sube = Math.random() < 0.5;
      for (let i = 0; i < n; i++) k.nota(t + i * 0.08, { f: escala[sube ? i % escala.length : (escala.length - 1 - i % escala.length)] * (Math.random() < 0.3 ? 0.5 : 1), tipo: 'square', g: 0.04, dur: 0.07 });
    });
  },
};
