'use strict';
// Ears and voice, in their own process so the screen never stutters.
// Everything here runs on this computer; no sound leaves it.
const path = require('path'), fs = require('fs');
const s = require('sherpa-onnx-node');
const port0 = process.parentPort;
const os = require('os');
const threads = Math.max(2, Math.min(6, Math.floor((os.cpus().length || 4) / 2)));

let ui = null, vad = null, ear = null, mouth = null, cfg = {}, epoch = 0, hearing = true, speechOn = false;
const tell = (m) => port0.postMessage(m);
const pick = (dir, re) => path.join(dir, fs.readdirSync(dir).find((f) => re.test(f)));
const inner = (dir) => { const d = fs.readdirSync(dir).filter((f) => !f.startsWith('.')); const one = path.join(dir, d[0]); return d.length === 1 && fs.statSync(one).isDirectory() ? one : dir; };

async function loadEar(dir) {
  const d = inner(dir);
  ear = await s.OfflineRecognizer.createAsync({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: pick(d, /^encoder.*onnx$/), decoder: pick(d, /^decoder.*onnx$/), joiner: pick(d, /^joiner.*onnx$/) },
      tokens: path.join(d, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0, modelType: 'nemo_transducer',
    },
  });
  await hear(new Float32Array(8000));  // warm up so the first command is quick
}
function loadVad() {
  vad = new s.Vad({ sileroVad: { model: cfg.vad, threshold: 0.5, minSpeechDuration: 0.2, minSilenceDuration: 0.45, maxSpeechDuration: 18, windowSize: 512 }, sampleRate: 16000, debug: false, numThreads: 1 }, 40);
}
async function loadMouth(dir) {
  const d = inner(dir);
  mouth = await s.OfflineTts.createAsync({
    model: { kokoro: { model: pick(d, /^model.*onnx$/), voices: path.join(d, 'voices.bin'), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data'), lexicon: path.join(d, 'lexicon-gb-en.txt') }, numThreads: threads, provider: 'cpu', debug: false },
    maxNumSentences: 1,
  });
}
async function hear(samples) {
  const st = ear.createStream(); st.acceptWaveform({ sampleRate: 16000, samples });
  const r = await ear.decodeAsync(st); return (r?.text ?? ear.getResult(st).text ?? '').trim();
}

let pending = new Float32Array(0);
function onAudio(chunk) {
  if (!vad || !ear || !hearing) { pending = new Float32Array(0); return; }
  const all = new Float32Array(pending.length + chunk.length); all.set(pending); all.set(chunk, pending.length);
  let i = 0;
  for (; i + 512 <= all.length; i += 512) vad.acceptWaveform(all.slice(i, i + 512));
  pending = all.slice(i);
  const on = vad.isDetected();
  if (on !== speechOn) { speechOn = on; tell({ t: 'speech', on }); }
  while (!vad.isEmpty()) {
    const seg = vad.front(false); vad.pop();
    const x = new Float32Array(seg.samples), t0 = Date.now();
    let e = 0; for (const v of x) e += v * v;
    if (Math.sqrt(e / x.length) < 0.0025) continue;    // room tone, not a person
    hear(x).then((text) => tell({ t: 'heard', text, ms: Date.now() - t0, secs: x.length / 16000 })).catch((err) => tell({ t: 'fault', what: 'hearing', msg: String(err.message || err) }));
  }
}

// Spoken sentences are made one at a time, in order, and thrown away if he is told to stop.
let chain = Promise.resolve();
function say(id, seq, text, last) {
  const mine = epoch;
  chain = chain.then(async () => {
    if (mine !== epoch) return;
    let samples = new Float32Array(0), rate = 24000;
    if (text && mouth) {
      const a = await mouth.generateAsync({ text, sid: cfg.voice ?? 26, speed: cfg.speed || 1, enableExternalBuffer: false });
      samples = new Float32Array(a.samples); rate = a.sampleRate;
    }
    if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate, samples, text, last });
  }).catch((e) => { tell({ t: 'fault', what: 'voice', msg: String(e.message || e) }); if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate: 24000, samples: new Float32Array(0), text, last }); });
}

port0.on('message', async (e) => {
  const m = e.data;
  try {
    if (m.t === 'ui') { ui = e.ports[0]; ui.on('message', (x) => { if (x.data.t === 'mic') onAudio(x.data.samples); }); ui.start(); }
    else if (m.t === 'config') cfg = { ...cfg, ...m.cfg };
    else if (m.t === 'ears') { loadVad(); await loadEar(m.dir); tell({ t: 'ready', what: 'ears' }); }
    else if (m.t === 'voice') { await loadMouth(m.dir); tell({ t: 'ready', what: 'voice' }); }
    else if (m.t === 'say') say(m.id, m.seq, m.text, m.last);
    else if (m.t === 'hush') epoch++;
    else if (m.t === 'hearing') { hearing = m.on; if (!m.on) { vad?.reset(); speechOn = false; } }
    else if (m.t === 'test-audio') onAudio(m.samples);
  } catch (err) { tell({ t: 'fault', what: m.t, msg: String(err.message || err) }); }
});
tell({ t: 'up' });
