// The speech model, in its own Web Worker so the scene never waits for it: Kitten TTS nano 0.8 (StyleTTS 2, 15 M parameters,
// Apache-2.0, KittenML), run with onnxruntime-web, on WebGPU when there is one (with JSPI) and on WebAssembly when not. Text goes
// to eSpeak-style phonemes with the CMU dictionary (`g2p.ts`, no GPL code), then to the model's symbol ids, as in the reference
// `kittentts/onnx_model.py`.
// The model downloads the first time and stays in Cache Storage (`CACHE`); the runtime's .wasm comes with the site's build.
// Protocol: {type:'load'} → {type:'progress'|'ready'|'error'}; {type:'say', key, text, tone} → {type:'audio'|'fail', key}.
import jspiWasm from 'onnxruntime-web/ort-wasm-simd-threaded.jspi.wasm?url';
import plainWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type * as Ort from 'onnxruntime-web';

/**
 * Pinned revisions on the model project's CDN (Hugging Face, with CORS). fp32 on the graphics card (57 MB): int8 runs badly on
 * WebGPU. int8 on the processor (24 MB): smaller, and faster than fp32 there (see docs/spec.md, «Generated voices»).
 */
const MODELS = {
  webgpu: 'https://huggingface.co/KittenML/kitten-tts-nano-0.8-fp32/resolve/e73cfb095bd949c786ccdcf3b8ab04eb36c47442/',
  wasm: 'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/resolve/84781d74e29ee25217551556398b42f80593a813/',
};
const FILE = 'kitten_tts_nano_v0_8.onnx', VOICES = 'voices.npz';
const CACHE = 'cozy-voices-1';
const RATE = 24000;
/** The model leaves a short click at the end of each clip. */
const TRIM = 5000;
/** Each voice's speed prior (config.json of the model). */
const PRIOR: Record<string, number> = { 'expr-voice-4-m': 0.9 };

/**
 * The room's twelve tones (`TONES` in data.ts, same order) as a model voice, a speed and a pitch. The model has eight voices
 * (four deep, four high, sorted by their measured pitch); the four extra tones reuse one with another speed and a pitch shift
 * (the clip is played at another sample rate, so it is free), as far from their neighbors as the tone names say.
 */
// Median pitch measured on «This is my voice in this room.» (2026-11-08): Bruno 105 Hz, Jasper 147, Hugo 161, Leo 179,
// Luna 194, Bella 205, Rosie 209, Kiki 273.
const TONE: [voice: string, speed: number, pitch: number][] = [
  ['expr-voice-3-m', 0.95, 0.92], // Bass: Bruno, lower
  ['expr-voice-2-m', 1, 1], // Low: Jasper
  ['expr-voice-4-m', 1, 1], // Warm: Hugo
  ['expr-voice-5-m', 1, 1], // Neutral: Leo
  ['expr-voice-3-f', 1, 1], // Bright: Luna
  ['expr-voice-2-f', 1, 1], // High: Bella
  ['expr-voice-4-f', 1, 1.06], // Very high: Rosie, a little higher
  ['expr-voice-5-f', 1.04, 1.1], // Chip: Kiki, higher
  ['expr-voice-2-m', 0.82, 0.85], // Slow deep: Jasper, slower and lower
  ['expr-voice-5-m', 0.82, 0.93], // Slow warm: Leo, slower and lower
  ['expr-voice-3-f', 1.12, 1.06], // Quick bright: Luna, quicker
  ['expr-voice-2-f', 1.12, 1.1], // Quick high: Bella, quicker and higher
];

// The reference's symbol table: pad, punctuation, letters, IPA. One id per code point; the last occurrence wins.
const SYMBOLS = ['$', ...';:,.!?¡¿—…"«»"" ', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  ..."ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ"];
const ID = new Map(SYMBOLS.map((s, i) => [s, i]));

let ort: typeof Ort;
let session: Ort.InferenceSession;
let phonemes: (text: string) => Promise<string>;
const voices = new Map<string, { data: Float32Array; refs: number; dim: number }>();
const post = (m: unknown, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t ?? []);

/** The file from Cache Storage, or from the network the first time (reporting progress), then kept. */
async function file(url: string, report: (n: number, total: number) => void) {
  const cache = await caches.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url.split('/').pop()}: ${r.status}`);
  const parts: Uint8Array[] = [], total = Number(r.headers.get('content-length')) || 0;
  let n = 0;
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); n += value.length; report(n, total);
  }
  const bytes = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { bytes.set(p, o); o += p.length; }
  await cache?.put(url, new Response(bytes)).catch(() => {}); // full storage: it downloads again next time
  return bytes;
}

/** voices.npz: a stored zip of float32 .npy arrays (refs × dim), read through its central directory. */
function npz(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end > 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  let q = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const size = v.getUint32(q + 20, true), nameLength = v.getUint16(q + 28, true), local = v.getUint32(q + 42, true);
    if (v.getUint16(q + 10, true) !== 0) throw new Error('voices.npz is compressed');
    const name = new TextDecoder().decode(b.subarray(q + 46, q + 46 + nameLength)).replace(/\.npy$/, '');
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const header = v.getUint16(start + 8, true), shape = new TextDecoder().decode(b.subarray(start + 10, start + 10 + header)).match(/\((\d+),\s*(\d+)\)/)!;
    const raw = b.slice(start + 10 + header, start + size);
    voices.set(name, { data: new Float32Array(raw.buffer, 0, raw.byteLength / 4), refs: Number(shape[1]), dim: Number(shape[2]) });
    q += 46 + nameLength + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
  }
}

async function load() {
  // WebGPU needs JSPI in this build of the runtime (Chrome, Edge); elsewhere the processor.
  const jspi = 'Suspending' in WebAssembly;
  const adapter = jspi && 'gpu' in navigator ? await Promise.race([(navigator as Navigator & { gpu: GPU }).gpu.requestAdapter().catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 3000))]) : null;
  const device = adapter ? 'webgpu' : 'wasm';
  ort = device === 'webgpu' ? await import('onnxruntime-web/jspi') : await import('onnxruntime-web/wasm');
  ort.env.wasm.wasmPaths = { wasm: new URL(device === 'webgpu' ? jspiWasm : plainWasm, self.location.href).href };
  ort.env.wasm.numThreads = 1; // the page is not cross-origin isolated: one thread
  ort.env.logLevel = 'error'; // not the note that a few nodes run on the processor (expected on WebGPU)
  const base = MODELS[device];
  // Progress of the model file, the big one (at most every 2 MB).
  let said = 0;
  const report = (n: number, total: number) => { if (n - said >= 2_097_152 || n === total) { said = n; post({ type: 'progress', loaded: n, total }); } };
  const [model, voiceFile, g2p] = await Promise.all([file(base + FILE, report), file(base + VOICES, () => {}), import('./g2p')]);
  phonemes = g2p.phonemes;
  npz(voiceFile);
  session = await ort.InferenceSession.create(model, { executionProviders: [device] });
  post({ type: 'ready', device });
}

async function say(text: string, tone: number) {
  const [name, speed, pitch] = TONE[tone] ?? TONE[3];
  const voice = voices.get(name)!;
  let t = text.trim();
  if (!/[.!?,;:]$/.test(t)) t += ',';
  // The reference tokenizes the IPA into words and punctuation, joined by spaces, then one id per symbol.
  const ipa = ((await phonemes(t)).match(/[\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]/gu) ?? []).join(' ');
  const ids = [0, ...[...ipa].map(c => ID.get(c)).filter((i): i is number => i !== undefined), 10, 0];
  const ref = Math.min(t.length, voice.refs - 1);
  // Pitch: the clip is played at RATE × pitch, which also speeds it up; the model speaks slower to make up for it.
  const r = await session.run({
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new ort.Tensor('float32', voice.data.slice(ref * voice.dim, (ref + 1) * voice.dim), [1, voice.dim]),
    speed: new ort.Tensor('float32', new Float32Array([(speed / pitch) * (PRIOR[name] ?? 0.8)]), [1]),
  });
  const audio = r[session.outputNames[0]].data as Float32Array;
  return { samples: trim(audio.subarray(0, Math.max(0, audio.length - TRIM))), rate: Math.round(RATE * pitch) };
}

/** Without the silence the model leaves around speech (about 0.8 s before and 0.45 s after), keeping 50 ms and 120 ms. */
function trim(a: Float32Array) {
  const loud = (i: number) => Math.abs(a[i]) > 0.01;
  let start = 0, end = a.length - 1;
  while (start < end && !loud(start)) start++;
  while (end > start && !loud(end)) end--;
  return a.slice(Math.max(0, start - RATE * 0.05), Math.min(a.length, end + RATE * 0.12));
}

// One request at a time: tts.ts queues them and sends the next when this one answers.
self.onmessage = async ({ data }: MessageEvent<{ type: 'load' } | { type: 'say'; key: string; text: string; tone: number }>) => {
  if (data.type === 'load') {
    try { await load(); } catch (e) { post({ type: 'error', message: String((e as Error)?.message ?? e) }); }
    return;
  }
  const started = performance.now();
  try {
    const { samples, rate } = await say(data.text, data.tone);
    post({ type: 'audio', key: data.key, samples, rate, ms: performance.now() - started }, [samples.buffer]);
  } catch (e) { post({ type: 'fail', key: data.key, message: String((e as Error)?.message ?? e) }); }
};
