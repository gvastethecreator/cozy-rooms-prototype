import type { Message } from './data';
import { markdown } from './ui';

/** One room owns speech. Reading never starts from history or reconnect snapshots. */
export class Voice {
  readonly supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  automatic = false;
  active: number | null = null;
  activeAuthor: string | null = null;
  private version = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private closed = false;
  private utterance: SpeechSynthesisUtterance | null = null;

  constructor(private change: () => void, private error: (message: string) => void, private tone: (author: string) => { pitch: number; rate?: number }) {
    if (this.supported) {
      this.pickVoice();
      speechSynthesis.addEventListener('voiceschanged', this.pickVoice);
    }
  }

  private pickVoice = () => {
    const voices = speechSynthesis.getVoices();
    this.voice = voices.find(v => v.lang.startsWith('en') && v.localService)
      ?? voices.find(v => v.lang.startsWith('en')) ?? null;
  };

  activate(si: boolean) {
    this.automatic = si && this.supported && !this.closed;
    if (!si) this.stop();
    this.change();
  }

  new(m: Message, me: string) {
    if (this.automatic && m.author.id !== me && m.text.trim()) this.read(m);
  }

  read(m: Pick<Message, 'n' | 'author' | 'text'>) {
    if (!this.supported || this.closed) return;
    this.stop();
    const el = document.createElement('div');
    el.innerHTML = markdown(m.text);
    // Read visible text, without link destinations, markup, or attachment contents.
    el.querySelectorAll('p, li, pre, h1, h2, h3, h4, blockquote, br').forEach(n => n.append('\n'));
    let remaining = `${m.author.name}. ${el.textContent ?? ''}`.trim();
    if (!m.text.trim()) return;
    const version = this.version;
    this.active = m.n;
    this.activeAuthor = m.author.id;
    this.change();
    const next = () => {
      if (this.closed || version !== this.version) return;
      if (!remaining) { this.active = null; this.activeAuthor = null; this.utterance = null; this.change(); return; }
      // Short utterances also avoid the long-message limits of browser voice engines.
      const space = remaining.lastIndexOf(' ', 400);
      const cut = remaining.length <= 400 ? remaining.length : space > 0 ? space : 400;
      const u = new SpeechSynthesisUtterance(remaining.slice(0, cut));
      remaining = remaining.slice(cut).trimStart();
      u.lang = this.voice?.lang ?? 'en-US';
      u.voice = this.voice;
      const tone = this.tone(m.author.id);
      u.pitch = tone.pitch;
      u.rate = tone.rate ?? 0.94;
      u.onend = next;
      u.onerror = e => {
        if (this.closed || version !== this.version) return;
        if (e.error === 'canceled' || e.error === 'interrupted') {
          this.version++;
          this.active = null;
          this.activeAuthor = null;
          this.utterance = null;
          this.change();
          return;
        }
        this.automatic = false;
        this.stop();
        this.error(e.error === 'not-allowed' ? 'Your browser blocked speech. Press Speak on a message to start reading.' : 'Speech could not play. Check your browser voice settings and try Speak again.');
      };
      this.utterance = u;
      try { speechSynthesis.speak(u); } catch {
        this.automatic = false;
        this.stop();
        this.error('Speech is not available right now. Check your browser voice settings.');
      }
    };
    next();
  }

  stop() {
    this.version++;
    this.active = null;
    this.activeAuthor = null;
    if (this.utterance) { this.utterance.onend = null; this.utterance.onerror = null; }
    this.utterance = null;
    if (this.supported) speechSynthesis.cancel();
    this.change();
  }

  destroy() {
    this.closed = true;
    this.automatic = false;
    this.stop();
    if (this.supported) speechSynthesis.removeEventListener('voiceschanged', this.pickVoice);
  }
}
