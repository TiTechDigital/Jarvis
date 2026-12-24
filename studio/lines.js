'use strict';
// Records the lines he says while waking up, once for every voice, so the intro speaks before anything is downloaded.
//   node lines.js <folder with parts/voice and parts/voice-new> <work folder> [voice ids]
// The same for his other languages, with everything else he says before his voice is downloaded: studio/tongues.js
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const s = require('../app/node_modules/sherpa-onnx-node'), [, , PARTS, WORK, only] = process.argv, OUT = path.join(__dirname, '..', 'app', 'ui', 'voices');
const SAY = { a: 'Bringing everything online.', v1: 'Voice.', v2: 'Hearing.', v3: 'Memory.', v4: 'Mind.', morning: 'Good morning.', afternoon: 'Good afternoon.', evening: 'Good evening.', c: 'I am Jarvis.', d: 'All systems are online.', e: 'Where shall we start?' };
const ids = only ? only.split(',').map(Number) : fs.readdirSync(OUT).map((f) => /^(\d+)-sample/.exec(f)?.[1]).filter(Boolean).map(Number);
const inner = (d) => { const l = fs.readdirSync(d).filter((f) => f[0] !== '.'); return l.length === 1 ? path.join(d, l[0]) : d; }, pick = (d, re) => path.join(d, fs.readdirSync(d).find((f) => re.test(f)));
const open = (id) => { if (id >= 100) { const d = inner(path.join(PARTS, 'voice-new')); return { supertonic: { durationPredictor: pick(d, /^duration.*onnx$/), textEncoder: pick(d, /^text_enc.*onnx$/), vectorEstimator: pick(d, /^vector.*onnx$/), vocoder: pick(d, /^vocoder.*onnx$/), ttsJson: path.join(d, 'tts.json'), unicodeIndexer: path.join(d, 'unicode_indexer.bin'), voiceStyle: path.join(d, 'voice.bin') } }; }
  const d = inner(path.join(PARTS, 'voice')), gb = (id >= 20 && id <= 27) || id === 1 || id === 5, mixed = path.join(d, 'voices-blended.bin'); if ((id === 1 || id === 5) && !fs.existsSync(mixed)) throw new Error('start the app once with voice 1 or 5, it blends them'); return { kokoro: { model: pick(d, /^model.*onnx$/), voices: fs.existsSync(mixed) ? mixed : path.join(d, 'voices.bin'), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data'), lexicon: path.join(d, `lexicon-${gb ? 'gb' : 'us'}-en.txt`) } }; };
const trim = (x, r) => { let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < .008) a++; while (b > a && Math.abs(x[b - 1]) < .008) b--; return x.slice(Math.max(0, a - r * .012), Math.min(x.length, b + r * .1)); };
const table = path.join(OUT, 'awaken.json'), at = fs.existsSync(table) ? JSON.parse(fs.readFileSync(table, 'utf8')) : {}; let tts = null, kind = '';
for (const id of ids) {
  const k = id >= 100 ? 'new' : (id >= 20 && id <= 27) || id === 1 || id === 5 ? 'gb' : 'us'; if (k !== kind) { tts = new s.OfflineTts({ model: { ...open(id), numThreads: 2, provider: 'cpu', debug: false }, maxNumSentences: 1 }); kind = k; }
  const all = []; let n = 0, rate = 0; at[id] = {};
  for (const [name, text] of Object.entries(SAY)) { const g = tts.generate({ text, enableExternalBuffer: false, ...k === 'new' ? { generationConfig: new s.GenerationConfig({ sid: id - 100, speed: 1, numSteps: 12, extra: { lang: 'en' } }) } : { sid: id, speed: 1 } }); rate = g.sampleRate; const x = trim(g.samples, rate); at[id][name] = [+(n / rate).toFixed(3), +(x.length / rate).toFixed(3)]; all.push(x, new Float32Array(Math.round(rate * .2))); n += x.length + Math.round(rate * .2); }
  const o = new Float32Array(n); let p = 0; for (const x of all) { o.set(x, p); p += x.length; } const w = path.join(WORK, `${id}.wav`); s.writeWave(w, { samples: o, sampleRate: rate }); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', w, '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '40k', path.join(OUT, `${id}-awaken.ogg`)]); console.log(id, (n / rate).toFixed(1) + ' s', Object.values(at[id]).map((x) => x[1]).join(' '));
}
fs.writeFileSync(table, '{\n' + Object.entries(at).map(([k, v]) => ` "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
