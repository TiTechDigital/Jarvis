'use strict';
// How his two engines are put together: the one that reads what you say, and the one that speaks.
const path = require('path'), fs = require('fs');
const pick = (dir, re) => path.join(dir, fs.readdirSync(dir).find((f) => re.test(f)));
const inner = (dir) => { const d = fs.readdirSync(dir).filter((f) => !f.startsWith('.')); const one = path.join(dir, d[0]); return d.length === 1 && fs.statSync(one).isDirectory() ? one : dir; };

const ear = (d, threads) => ({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: { transducer: { encoder: pick(d, /^encoder.*onnx$/), decoder: pick(d, /^decoder.*onnx$/), joiner: pick(d, /^joiner.*onnx$/) }, tokens: path.join(d, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0, modelType: 'nemo_transducer' },
});
/** kind: 'new' is Supertonic, 'old' is Kokoro, which needs its voices and the dictionary of the accent, or the language when it is not English, and 'sq' is Edon, the Albanian voice. */
const mouth = (d, kind, threads, old) => ({
  model: { ...kind === 'sq' ? { vits: { model: pick(d, /\.onnx$/), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data') } } : kind === 'new' ? { supertonic: { durationPredictor: pick(d, /^duration.*onnx$/), textEncoder: pick(d, /^text_enc.*onnx$/), vectorEstimator: pick(d, /^vector.*onnx$/), vocoder: pick(d, /^vocoder.*onnx$/), ttsJson: path.join(d, 'tts.json'), unicodeIndexer: path.join(d, 'unicode_indexer.bin'), voiceStyle: path.join(d, 'voice.bin') } }
    : { kokoro: { model: pick(d, /^model.*onnx$/), voices: old?.voices || path.join(d, 'voices.bin'), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data'), ...(/^(?:it|sq)$/.test(old?.accent) ? { lang: old.accent, lexicon: '' } : { lexicon: path.join(d, `lexicon-${old?.accent || 'gb'}-en.txt`) }) } }, numThreads: threads, provider: 'cpu', debug: false },
  maxNumSentences: 1,
});
module.exports = { inner, ear, mouth };
