import { plain, SUBTITLE, type Take } from '../../src/replay';
import type { Message } from './data';
import { markdown } from './ui';
import { voiceBus } from './sound';

type Tts = typeof import('./tts');
/** Seconds of speech made ahead of what is playing, at most: a long message is generated as it is heard. */
const AHEAD = 8;

/**
 * One room owns speech. Reading never starts from history or reconnect snapshots. It speaks with the generated voices
 * (`tts.ts`) when the model is ready and this device makes speech faster than it plays; otherwise, and while the model loads
 * the first time, with the browser's voice, as before.
 */
export class Voice {
  readonly browser = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  readonly supported = this.browser || (typeof Worker !== 'undefined' && 'AudioContext' in window);
  automatic = false;
  active: number | null = null;
  activeAuthor: string | null = null;
  /** The generated voices, once something asked for them. */
  tts: Tts | null = null;
  private loading: Promise<Tts | null> | null = null;
  private version = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private closed = false;
  private utterance: SpeechSynthesisUtterance | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private jobs: { cancel(): void }[] = [];

  constructor(private change: () => void, private error: (message: string) => void, private tone: (author: string) => { index: number; pitch: number; rate?: number }) {
    if (this.browser) {
      this.pickVoice();
      speechSynthesis.addEventListener('voiceschanged', this.pickVoice);
    }
  }

  private pickVoice = () => {
    const voices = speechSynthesis.getVoices();
    this.voice = voices.find(v => v.lang.startsWith('en') && v.localService)
      ?? voices.find(v => v.lang.startsWith('en')) ?? null;
  };

  /** Loads the generated voices (the model downloads the first time). From a gesture: it also unlocks the audio. */
  prepare(): Promise<Tts | null> {
    voiceBus();
    this.loading ??= import('./tts').then(async t => { this.tts = t; t.onTts(this.change); await t.loadTts(); return t; }, () => null);
    return this.loading;
  }

  /** Generated voices speak now (live): loaded, and fast enough here. */
  get generated() { return this.tts?.ttsStatus() === 'ready'; }

  activate(si: boolean) {
    this.automatic = si && this.supported && !this.closed;
    if (this.automatic) void this.prepare();
    if (!si) this.stop();
    this.change();
  }

  new(m: Message, me: string) {
    if (this.automatic && m.author.id !== me && m.text.trim()) this.read(m);
  }

  read(m: Pick<Message, 'n' | 'author' | 'text'>) {
    if (!this.supported || this.closed) return;
    this.stop();
    if (!m.text.trim()) return;
    const el = document.createElement('div');
    el.innerHTML = markdown(m.text);
    // Read visible text, without link destinations, markup, or attachment contents.
    el.querySelectorAll('p, li, pre, h1, h2, h3, h4, blockquote, br').forEach(n => n.append('\n'));
    const text = `${m.author.name}. ${el.textContent ?? ''}`.trim();
    this.active = m.n;
    this.activeAuthor = m.author.id;
    this.change();
    void this.prepare();
    if (this.generated || !this.browser) void this.readGenerated(text, m.author.id);
    else this.readBrowser(text, m.author.id);
  }

  /** The model, a sentence or two ahead of what plays, the clips one after the other in WebAudio. */
  private async readGenerated(text: string, author: string) {
    const version = this.version, tts = await this.prepare();
    const bus = voiceBus();
    if (version !== this.version) return;
    if (!tts || !bus || tts.ttsStatus() === 'failed') {
      if (this.browser) this.readBrowser(text, author);
      else { this.done(version); this.error('The voices could not load. Check your connection and try again.'); }
      return;
    }
    const tone = this.tone(author).index, parts = sentences(speakable(text));
    const ask = (j: number) => { if (j < parts.length && !this.jobs[j]) this.jobs[j] = tts.say(parts[j], tone, true); return this.jobs[j] as ReturnType<Tts['say']> | undefined; };
    let when = 0;
    for (let j = 0; j < parts.length; j++) {
      // Only what will be heard soon: stop for the reading to catch up.
      while (when - bus.c.currentTime > AHEAD) { await new Promise(r => setTimeout(r, 500)); if (version !== this.version) return; }
      const job = ask(j);
      ask(j + 1);
      const clip = await job?.clip;
      if (version !== this.version) return;
      if (!clip) continue;
      const buffer = bus.c.createBuffer(1, clip.samples.length, clip.rate);
      buffer.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0);
      const src = bus.c.createBufferSource();
      src.buffer = buffer;
      src.connect(bus.out);
      when = Math.max(bus.c.currentTime + 0.03, when);
      src.start(when);
      when += clip.seconds + 0.12;
      this.sources.push(src);
    }
    const last = this.sources.at(-1);
    if (!last) { this.done(version); return; }
    last.onended = () => this.done(version);
  }

  private done(version: number) {
    if (this.closed || version !== this.version) return;
    this.active = null; this.activeAuthor = null; this.utterance = null;
    this.sources = []; this.jobs = [];
    this.change();
  }

  private readBrowser(text: string, author: string) {
    let remaining = text;
    const version = this.version;
    const next = () => {
      if (this.closed || version !== this.version) return;
      if (!remaining) { this.done(version); return; }
      // Short utterances also avoid the long-message limits of browser voice engines.
      const space = remaining.lastIndexOf(' ', 400);
      const cut = remaining.length <= 400 ? remaining.length : space > 0 ? space : 400;
      const u = new SpeechSynthesisUtterance(remaining.slice(0, cut));
      remaining = remaining.slice(cut).trimStart();
      u.lang = this.voice?.lang ?? 'en-US';
      u.voice = this.voice;
      const tone = this.tone(author);
      u.pitch = tone.pitch;
      u.rate = tone.rate ?? 0.94;
      u.onend = next;
      u.onerror = e => {
        if (this.closed || version !== this.version) return;
        if (e.error === 'canceled' || e.error === 'interrupted') { this.version++; this.done(this.version); return; }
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
    if (this.browser) speechSynthesis.cancel();
    for (const s of this.sources) { s.onended = null; try { s.stop(); } catch { /* not started */ } }
    for (const j of this.jobs) j?.cancel();
    this.sources = [];
    this.jobs = [];
    this.change();
  }

  destroy() {
    this.closed = true;
    this.automatic = false;
    this.stop();
    if (this.browser) speechSynthesis.removeEventListener('voiceschanged', this.pickVoice);
  }
}

/** A message on one line, for the movie's subtitles and the voices: without code, marks or list markers; lines end in «. ». */
export const lineText = (md: string) => plain(md.replace(/^[ \t]*(?:\d+[.)]|[-*+])[ \t]+/gm, '').replace(/\n+/g, '. '))
  .replace(/([.!?:;,])\.(\s|$)/g, '$1$2');

/** Text a voice can say: `lineText` without links or emoji; «9:00–11:00 AM» as «9 to 11 AM» (eSpeak reads «:00» as letters). */
export const speakable = (text: string) => lineText(text)
  .replace(/https?:\/\/\S+/g, 'a link').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
  .replace(/\b(\d{1,2}):00\b/g, '$1').replace(/\b(\d{1,2}):(\d{2})\b/g, '$1 $2').replace(/(\d)\s*[–—-]\s*(\d)/g, '$1 to $2')
  .replace(/\s+/g, ' ').trim();

/**
 * Pieces of at most about `max` characters, cut at sentences (and at commas or spaces in a very long one): the model says each
 * one apart, so the first starts soon. Short sentences go together, because on a processor each piece costs about the same
 * whatever its length (measured: about 4 s a piece on the bench's CPU).
 */
export function sentences(text: string, max = 260) {
  const out: string[] = [];
  for (const s of text.match(/[^.!?…]+[.!?…]*["')\]]*\s*/g) ?? []) {
    let rest = s.trim();
    while (rest.length > max) {
      const cut = Math.max(rest.lastIndexOf(', ', max), rest.lastIndexOf(' ', max));
      const at = cut > max / 3 ? cut + 1 : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (!rest) continue;
    if (out.length && out.at(-1)!.length + rest.length + 1 <= max) out[out.length - 1] += ` ${rest}`;
    else out.push(rest);
  }
  return out;
}

/**
 * What a take says in the timeline and the movie: the start of the message, as much as its subtitle shows, ending at a sentence
 * or a word. Polls say their question; rolls and system lines are silent.
 */
export function takeLine(take: Take, m: Message | undefined, pollQuestion?: string) {
  if (!m || !take.who || take.kind === 'roll' || take.kind === 'line') return '';
  const text = speakable(take.kind === 'poll' && pollQuestion ? `Poll. ${pollQuestion}` : m.text);
  if (text.length <= SUBTITLE) return text;
  const head = text.slice(0, SUBTITLE), end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
  return end > SUBTITLE / 3 ? head.slice(0, end + 1) : `${head.slice(0, head.lastIndexOf(' '))}…`;
}
