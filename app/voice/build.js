'use strict';
// How his two engines are put together: the one that reads what you say, and the one that speaks.
const path = require('path'), fs = require('fs');
const pick = (dir, re) => path.join(dir, fs.readdirSync(dir).find((f) => re.test(f)));
const inner = (dir) => { const d = fs.readdirSync(dir).filter((f) => !f.startsWith('.')); const one = path.join(dir, d[0]); return d.length === 1 && fs.statSync(one).isDirectory() ? one : dir; };

/** His hearing. Parakeet (three pieces) for English and Italian; for Albanian a Whisper that was taught Albanian (two pieces, see sq/make.js). */
const whisper = (d) => !fs.readdirSync(d).some((f) => /^joiner/.test(f)) && fs.readdirSync(d).some((f) => /^encoder/.test(f));
const ear = (d, threads) => whisper(d) ? { featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { whisper: { encoder: pick(d, /^encoder.*onnx$/), decoder: pick(d, /^decoder.*onnx$/), language: 'sq', task: 'transcribe', tailPaddings: 50 }, tokens: path.join(d, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0 } } : ({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: { transducer: { encoder: pick(d, /^encoder.*onnx$/), decoder: pick(d, /^decoder.*onnx$/), joiner: pick(d, /^joiner.*onnx$/) }, tokens: path.join(d, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0, modelType: 'nemo_transducer' },
});
/** kind: 'new' is Supertonic, 'old' is Kokoro, which needs its voices and the dictionary of the accent, or the language when it is not English, 'sq' is the Albanian voice, a Kokoro that was taught Albanian (see sq-voice/make.js), and 'mike' is Mike, a voice of the Piper project (see mike/make.js). */
/** Such a Whisper reads one sentence at a time: after a pause it likes to stop, and what you said next is gone. So it gets your
 *  words cut at every short pause, and something long where you were quietest. It also writes only as many letters as the sound
 *  is long, which is too few for somebody quick: that is why as much silence again goes behind each piece. */
const STEP = 0.05, REST = 4, LEAST = 1.2, MOST = 8, WHOLE = 4;   // a command, up to four seconds, stays in one piece
function pieces(x, rate = 16000) {
  const n = Math.round(rate * STEP), F = Math.floor(x.length / n), loud = Array.from({ length: F }, (_, f) => { let e = 0; for (let i = f * n; i < f * n + n; i++) e += x[i] * x[i]; return Math.sqrt(e / n); }), still = ([...loud].sort((a, b) => a - b)[Math.floor(F * 0.9)] || 0) * 0.12, cuts = [0], sec = (f) => f * STEP;
  for (let f = 0, run = 0; f <= F; f++) {
    if (f < F && loud[f] < still) { run++; continue; } const mid = f - Math.ceil(run / 2); if (run >= REST && sec(F) > WHOLE && sec(mid - cuts.at(-1)) >= LEAST && sec(F - mid) >= LEAST) cuts.push(mid); run = 0;
    if (sec(f - cuts.at(-1)) > MOST) { const a = cuts.at(-1) + MOST / 2 / STEP, part = loud.slice(a, f - 10); cuts.push(a + part.indexOf(Math.min(...part))); }
  }
  return cuts.map((c, i) => { const p = x.subarray(c * n, i + 1 < cuts.length ? cuts[i + 1] * n : x.length), o = new Float32Array(p.length * 2 + rate); o.set(p); return o; });
}

/** How words are read, for Mike and Kokoro, comes with the program and lies next to this file. The path starts at the folder he works in: on Windows the reader finds no folder with letters like ë in its name, and then his whole voice ends. */
const sounds = () => path.relative('', path.join(__dirname, 'mike', 'sounds'));
const mouth = (d, kind, threads, old) => ({
  model: { ...kind === 'mike' ? { vits: { model: pick(d, /\.onnx$/), tokens: path.join(d, 'tokens.txt'), dataDir: sounds(), noiseScale: 0.5, noiseScaleW: 0.333, lengthScale: 1 } } : kind === 'sq' ? { vits: { model: pick(d, /\.onnx$/), tokens: path.join(d, 'tokens.txt') } } : kind === 'new' ? { supertonic: { durationPredictor: pick(d, /^duration.*onnx$/), textEncoder: pick(d, /^text_enc.*onnx$/), vectorEstimator: pick(d, /^vector.*onnx$/), vocoder: pick(d, /^vocoder.*onnx$/), ttsJson: path.join(d, 'tts.json'), unicodeIndexer: path.join(d, 'unicode_indexer.bin'), voiceStyle: path.join(d, 'voice.bin') } }
    : { kokoro: { model: pick(d, /^model.*onnx$/), voices: old?.voices || path.join(d, 'voices.bin'), tokens: path.join(d, 'tokens.txt'), dataDir: sounds(), ...(/^(?:it|sq)$/.test(old?.accent) ? { lang: old.accent, lexicon: '' } : { lexicon: path.join(d, `lexicon-${old?.accent || 'gb'}-en.txt`) }) } }, numThreads: threads, provider: 'cpu', debug: false },
  maxNumSentences: 1,
});
module.exports = { whisper, pieces, inner, ear, mouth };
