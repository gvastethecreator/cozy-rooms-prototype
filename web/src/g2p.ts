// English text to the phonemes Kitten was trained on (eSpeak NG's IPA, en-us), without eSpeak: the CMU Pronouncing Dictionary
// (135,000 words, ISC/BSD) in ARPAbet, written the way eSpeak writes it, and the English rules of `phonemize` (MIT) for words
// the dictionary lacks. Loaded only inside the voice worker (tts-worker.ts). Measured against eSpeak and with Whisper in
// docs/spec.md, «Generated voices · 2026-11-08».
import { dictionary } from 'cmu-pronouncing-dictionary';

/** ARPAbet vowels: stressed (or secondary) and unstressed, as eSpeak writes them for en-us. */
const VOWEL: Record<string, [full: string, weak: string]> = {
  AA: ['ɑː', 'ɑː'], AE: ['æ', 'æ'], AH: ['ʌ', 'ə'], AO: ['ɔː', 'ɔː'], AW: ['aʊ', 'aʊ'], AY: ['aɪ', 'aɪ'], EH: ['ɛ', 'ɛ'],
  ER: ['ɜː', 'ɚ'], EY: ['eɪ', 'eɪ'], IH: ['ɪ', 'ɪ'], IY: ['iː', 'i'], OW: ['oʊ', 'oʊ'], OY: ['ɔɪ', 'ɔɪ'], UH: ['ʊ', 'ʊ'], UW: ['uː', 'uː'],
};
const CONSONANT: Record<string, string> = {
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ',
  S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
};
/** Words eSpeak says without stress in a sentence, and the weak forms it uses for some of them. */
const WEAK = new Set('a an the to of and or nor in on at for is am are was were be been it its as by i you he she we they me us him her them my your our his their this that these those do does did not no with from so but if than then there what who which when where how can could would should will shall may might must has have had'.split(' '));
const WEAK_FORM: Record<string, string> = { a: 'ɐ', an: 'ɐn', the: 'ðə', to: 'tə', for: 'fɚ', of: 'ʌv', and: 'ænd', or: 'ɔːɹ', from: 'fɹʌm', at: 'æt' };
/** Letter names, for initialisms the dictionary lacks («MCP», «API»). */
const LETTER = 'eɪ biː siː diː iː ɛf dʒiː eɪtʃ aɪ dʒeɪ keɪ ɛl ɛm ɛn oʊ piː kjuː ɑːɹ ɛs tiː juː viː dʌbəljuː ɛks waɪ ziː'.split(' ');

/** ARPAbet to eSpeak-style IPA, with eSpeak's flap (water), reduced vowel (restarted) and initial schwa (about). */
export function arpabet(arpa: string, word = '') {
  const ph = arpa.split(' ').map(p => { const m = /^([A-Z]+)(\d)?$/.exec(p)!; return { base: m[1], stress: m[2] }; });
  const vowel = (i: number) => !!ph[i] && ph[i].base in VOWEL;
  const weak = WEAK.has(word);
  return ph.map(({ base, stress }, i) => {
    if (!(base in VOWEL)) {
      // A t or d between a vowel (or r) and an unstressed vowel is a flap, as in American English.
      const flap = (base === 'T' || base === 'D') && i > 0 && (vowel(i - 1) || ph[i - 1].base === 'R') && vowel(i + 1) && ph[i + 1].stress === '0';
      return flap ? 'ɾ' : CONSONANT[base];
    }
    if (stress === '0') {
      if (i === 0 && base === 'AH') return ph[1]?.base === 'R' ? 'ɚ' : 'ɐ'; // about, around
      // re- and the -ed or -es of a word: eSpeak's reduced ᵻ.
      if (base === 'IH' || base === 'IY') {
        if (i === 1 && ph[0].base === 'R' && ph.length > 3) return 'ᵻ';
        if (i === ph.length - 2 && (ph[i + 1].base === 'D' || ph[i + 1].base === 'Z')) return 'ᵻ';
      }
      return VOWEL[base][1];
    }
    return (weak ? '' : stress === '1' ? 'ˈ' : 'ˌ') + VOWEL[base][0];
  }).join('');
}

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** 0 to 999,999,999,999 in words; longer numbers digit by digit. */
export function number(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${number(n % 100)}` : ''}`;
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const) {
    if (n >= size) return `${number(Math.floor(n / size))} ${name}${n % size ? ` ${number(n % size)}` : ''}`;
  }
  return '';
}
const ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const digits = (s: string) => [...s].map(d => ONES[Number(d)]).join(' ');
const MONEY: Record<string, string> = { $: 'dollars', '€': 'euros', '£': 'pounds' };
/** Capitals said letter by letter even when the dictionary has the word («AM» is not «am»). */
const SPELL = new Set('AM PM AI API UI UX ID URL PR CI SQL CSS HTML JS TS PDF CPU GPU TV FAQ'.split(' '));

/** Numbers, symbols and units as words: «62%» «sixty two percent», «22 °C» «twenty two degrees», «3rd» «third». */
export function words(text: string) {
  return text
    .replace(/[À-ɏ]/g, c => c.normalize('NFD').replace(/[̀-ͯ]/g, '')) // Lucía → Lucia
    .replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/([$€£])(\d+)\.(\d\d)\b/g, (_, c: string, a: string, b: string) => `${a} ${MONEY[c]} ${Number(b)}`) // $4.50: four dollars fifty
    .replace(/([$€£])(\d+(?:\.\d+)?)/g, (_, c: string, a: string) => `${a} ${MONEY[c]}`)
    .replace(/(\d)\s*%/g, '$1 percent').replace(/\s*°\s*[CF]\b/g, ' degrees').replace(/°/g, ' degrees')
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_, n: string) => { const w = number(Number(n)).split(' '), last = w.pop()!; return [...w, ORDINAL[last] ?? `${last.replace(/y$/, 'ie')}th`].join(' '); })
    .replace(/\b(\d+)\.(\d+)\b/g, (_, a: string, b: string) => `${a.length > 12 ? digits(a) : number(Number(a))} point ${digits(b)}`)
    .replace(/\b\d+\b/g, n => (n.length > 12 ? digits(n) : number(Number(n))))
    .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/@/g, ' at ');
}

type Rules = { predict(word: string): string | null };
let rules: Promise<Rules | null> | null = null;
/** phonemize's English rules (with their own lexicon, about 1.7 MB): only the first time a word is not in the dictionary. */
const fallback = () => (rules ??= import(
  // @ts-expect-error the package publishes this entry without types; its class is `EnglishG2P` with `predict(word)`.
  'phonemize/en-g2p'
).then((m: { EnglishG2P: new () => Rules }) => new m.EnglishG2P(), () => null));

/** phonemize writes IPA its own way: as eSpeak (l, ɜː, long vowels, and the stress mark right before the vowel). */
function espeakStyle(ipa: string) {
  let s = ipa.replace(/ɫ/g, 'l').replace(/ɝ/g, 'ɜː').replace(/ɑ(?!ː)/g, 'ɑː').replace(/i(?!ː)(?=.)/g, 'iː').replace(/u(?!ː)/g, 'uː');
  // Move each stress mark past the consonants that follow it, to the vowel.
  s = s.replace(/([ˈˌ])([^aeiouæɐɑɒɔəɚɛɜɪʊʌᵻ]*)/g, '$2$1');
  return s;
}

/** Letter by letter, with the stress on the last letter, as eSpeak says «MCP». */
function spell(w: string) {
  const names = [...w].filter(c => c >= 'a' && c <= 'z').map(c => LETTER[c.charCodeAt(0) - 97]);
  const last = names.pop() ?? '';
  return names.join('') + last.replace(/^([^aeiouæɑɛɪʌ]*)/, '$1ˈ');
}

async function word(w: string): Promise<string> {
  const lower = w.toLowerCase();
  if (SPELL.has(w)) return spell(lower);
  if (WEAK_FORM[lower]) return WEAK_FORM[lower];
  const arpa = dictionary[lower];
  if (arpa) return arpabet(arpa, lower);
  // Possessive or contraction of a known word: «Lucia's», «kitchen's».
  const base = /^(.+)'s$/.exec(lower)?.[1];
  if (base && dictionary[base]) { const b = arpabet(dictionary[base], base); return b + (/[szʃʒ]$|tʃ$|dʒ$/.test(b) ? 'ᵻz' : /[ptkfθ]$/.test(b) ? 's' : 'z'); }
  // Hyphenated or joined by an apostrophe: each part.
  if (/[-']/.test(lower)) return (await Promise.all(lower.split(/[-']/).filter(Boolean).map(word))).join('');
  // An initialism the dictionary lacks, or a single letter.
  if ((/^[A-Z]{2,5}$/.test(w) || lower.length === 1) && /^[a-z]+$/.test(lower)) return spell(lower);
  const r = await fallback();
  const ipa = r?.predict(lower);
  return ipa ? espeakStyle(ipa) : spell(lower);
}

/** A sentence in IPA, eSpeak's way: words with stress marks, the punctuation kept («həlˈoʊ, ðˈɛɹ.»). */
export async function phonemes(text: string) {
  const parts = words(text).match(/[A-Za-z]+(?:['’-][A-Za-z]+)*|[;:,.!?¡¿—…"()]/g) ?? [];
  let out = '';
  for (const p of parts) out += /^[A-Za-z]/.test(p) ? `${out && !out.endsWith(' ') ? ' ' : ''}${await word(p)}` : p;
  return out.trim();
}
