import type { Mensaje } from './datos';
import { markdown } from './ui';

/** One room owns speech. Reading never starts from history or reconnect snapshots. */
export class Voz {
  readonly soportada = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  automatico = false;
  activo: number | null = null;
  autorActivo: string | null = null;
  private version = 0;
  private voz: SpeechSynthesisVoice | null = null;
  private cerrada = false;
  private utterance: SpeechSynthesisUtterance | null = null;

  constructor(private cambio: () => void, private error: (mensaje: string) => void, private tono: (autor: string) => number) {
    if (this.soportada) {
      this.elegirVoz();
      speechSynthesis.addEventListener('voiceschanged', this.elegirVoz);
    }
  }

  private elegirVoz = () => {
    const voces = speechSynthesis.getVoices();
    this.voz = voces.find(v => v.lang.startsWith('en') && v.localService)
      ?? voces.find(v => v.lang.startsWith('en')) ?? null;
  };

  activar(si: boolean) {
    this.automatico = si && this.soportada && !this.cerrada;
    if (!si) this.parar();
    this.cambio();
  }

  nuevo(m: Mensaje, yo: string) {
    if (this.automatico && m.autor.id !== yo && m.texto.trim()) this.leer(m);
  }

  leer(m: Pick<Mensaje, 'n' | 'autor' | 'texto'>) {
    if (!this.soportada || this.cerrada) return;
    this.parar();
    const el = document.createElement('div');
    el.innerHTML = markdown(m.texto);
    // Read visible text, without link destinations, markup, or attachment contents.
    el.querySelectorAll('p, li, pre, h1, h2, h3, h4, blockquote, br').forEach(n => n.append('\n'));
    let restante = `${m.autor.nombre}. ${el.textContent ?? ''}`.trim();
    if (!m.texto.trim()) return;
    const version = this.version;
    this.activo = m.n;
    this.autorActivo = m.autor.id;
    this.cambio();
    const siguiente = () => {
      if (this.cerrada || version !== this.version) return;
      if (!restante) { this.activo = null; this.autorActivo = null; this.utterance = null; this.cambio(); return; }
      // Short utterances also avoid the long-message limits of browser voice engines.
      const espacio = restante.lastIndexOf(' ', 400);
      const corte = restante.length <= 400 ? restante.length : espacio > 0 ? espacio : 400;
      const u = new SpeechSynthesisUtterance(restante.slice(0, corte));
      restante = restante.slice(corte).trimStart();
      u.lang = this.voz?.lang ?? 'en-US';
      u.voice = this.voz;
      u.pitch = this.tono(m.autor.id);
      u.rate = 0.94;
      u.onend = siguiente;
      u.onerror = e => {
        if (this.cerrada || version !== this.version) return;
        if (e.error === 'canceled' || e.error === 'interrupted') {
          this.version++;
          this.activo = null;
          this.autorActivo = null;
          this.utterance = null;
          this.cambio();
          return;
        }
        this.automatico = false;
        this.parar();
        this.error(e.error === 'not-allowed' ? 'Your browser blocked speech. Press Speak on a message to start reading.' : 'Speech could not play. Check your browser voice settings and try Speak again.');
      };
      this.utterance = u;
      try { speechSynthesis.speak(u); } catch {
        this.automatico = false;
        this.parar();
        this.error('Speech is not available right now. Check your browser voice settings.');
      }
    };
    siguiente();
  }

  parar() {
    this.version++;
    this.activo = null;
    this.autorActivo = null;
    if (this.utterance) { this.utterance.onend = null; this.utterance.onerror = null; }
    this.utterance = null;
    if (this.soportada) speechSynthesis.cancel();
    this.cambio();
  }

  destruir() {
    this.cerrada = true;
    this.automatico = false;
    this.parar();
    if (this.soportada) speechSynthesis.removeEventListener('voiceschanged', this.elegirVoz);
  }
}
