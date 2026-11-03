// Sonido ambiente procedural con WebAudio, distinto por sala. Apagado por defecto y a volumen bajo.
// El AudioContext se crea recién con un gesto del usuario. La elección queda en localStorage.
import type { Escena } from './datos';
import { esDeDia } from './salas/hora';

const CLAVE = 'room-ambient-sound';
const VOLUMEN = 0.09;

type Capa = { parar(): void };
let ctx: AudioContext | null = null;
let maestro: GainNode | null = null;
let ruido: AudioBuffer | null = null;
let capa: Capa | null = null;
let escena: Escena | null = null;
let encendido = false;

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
  if (e === escena) return;
  escena = e;
  if (encendido && ctx) { capa?.parar(); capa = crear(e); }
}

/** Corta el sonido sin cambiar la preferencia guardada (al salir de la sala). */
export function cerrarSonido() {
  capa?.parar(); capa = null;
  void ctx?.close();
  ctx = null; maestro = null; ruido = null;
}

function arrancar() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    maestro = ctx.createGain();
    maestro.gain.value = 0;
    maestro.connect(ctx.destination);
    ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
  if (!capa && escena) capa = crear(escena);
  maestro!.gain.setTargetAtTime(VOLUMEN, ctx.currentTime, 0.6);
}

function silenciar() {
  if (!ctx || !maestro) return;
  maestro.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  const c = ctx;
  window.setTimeout(() => { if (!encendido && c === ctx) { capa?.parar(); capa = null; void c.suspend(); } }, 900);
}

// ---------------------------------------------------------------- piezas

type Kit = {
  c: AudioContext; salida: AudioNode;
  ruido(tipo: BiquadFilterType, f: number, q: number, g: number): { gain: GainNode; filtro: BiquadFilterNode };
  tono(tipo: OscillatorType, f: number, g: number): { gain: GainNode; osc: OscillatorNode };
  golpe(t: number, o: { f: number; q?: number; tipo?: BiquadFilterType; g: number; dur: number }): void;
  nota(t: number, o: { f: number; f2?: number; tipo?: OscillatorType; g: number; dur: number }): void;
  cada(min: number, max: number, fn: () => void): void;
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
    golpe(t, o) {
      const s = c.createBufferSource(); s.buffer = ruido;
      const filtro = c.createBiquadFilter(); filtro.type = o.tipo ?? 'bandpass'; filtro.frequency.value = o.f; filtro.Q.value = o.q ?? 1;
      const gain = c.createGain();
      gain.gain.setValueAtTime(o.g, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      s.connect(filtro).connect(gain).connect(salida);
      s.start(t, Math.random() * 1.5, o.dur + 0.05);
    },
    nota(t, o) {
      const osc = c.createOscillator(); osc.type = o.tipo ?? 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur * 0.8);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(o.g, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      osc.connect(gain).connect(salida); osc.start(t); osc.stop(t + o.dur + 0.05);
    },
    cada(min, max, fn) {
      const vuelta = () => { if (!vivo) return; fn(); timers.push(window.setTimeout(vuelta, (min + Math.random() * (max - min)) * 1000)); };
      timers.push(window.setTimeout(vuelta, Math.random() * max * 1000));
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
  // Oficina: zumbido de tubos, ventilación y rachas de teclado.
  oficina: k => {
    k.tono('sine', 100, 0.04); k.tono('sine', 200, 0.015);
    k.ruido('lowpass', 420, 0.5, 0.35);
    k.cada(4, 13, () => {
      const t = k.c.currentTime + 0.01, n = 4 + Math.floor(Math.random() * 12);
      for (let i = 0; i < n; i++) k.golpe(t + i * (0.09 + Math.random() * 0.08), { f: 2600 + Math.random() * 900, q: 2, g: 0.12, dur: 0.03 });
    });
  },
  // Biblioteca: tono de sala, el tic-tac del péndulo y alguna página.
  biblioteca: k => {
    k.ruido('lowpass', 260, 0.5, 0.55);
    let par = false;
    k.cada(1, 1, () => { par = !par; k.golpe(k.c.currentTime + 0.01, { f: par ? 3200 : 2700, q: 6, g: 0.22, dur: 0.035 }); });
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
