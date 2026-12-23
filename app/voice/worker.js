'use strict';
// Ears and voice, in their own process so the screen never stutters.
// Everything here runs on this computer; no sound leaves it.
const path = require('path'), fs = require('fs'), os = require('os');
const s = require('sherpa-onnx-node'), { aloud } = require('./aloud');
const port0 = process.parentPort, RATE = 16000;
const threads = Math.max(2, Math.min(6, Math.floor((os.cpus().length || 4) / 2)));

let ui = null, vad = null, ear = null, mouth = null, spot = null, spotS = null, cfg = {}, hearing = true;
const tell = (m) => port0.postMessage(m);
const pick = (dir, re) => path.join(dir, fs.readdirSync(dir).find((f) => re.test(f)));
const inner = (dir) => { const d = fs.readdirSync(dir).filter((f) => !f.startsWith('.')); const one = path.join(dir, d[0]); return d.length === 1 && fs.statSync(one).isDirectory() ? one : dir; };

async function loadEar(dir) {
  const d = inner(dir);
  ear = await s.OfflineRecognizer.createAsync({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: pick(d, /^encoder.*onnx$/), decoder: pick(d, /^decoder.*onnx$/), joiner: pick(d, /^joiner.*onnx$/) },
      tokens: path.join(d, 'tokens.txt'), numThreads: threads, provider: 'cpu', debug: 0, modelType: 'nemo_transducer',
    },
  });
  await hear(new Float32Array(RATE));  // warm up so the first command is quick
}
function loadVad() {
  vad = new s.Vad({ sileroVad: { model: cfg.vad, threshold: 0.45, minSpeechDuration: 0.16, minSilenceDuration: 0.35, maxSpeechDuration: 20, windowSize: 512 }, sampleRate: RATE, debug: false, numThreads: 1 }, 45);
  vadBase = total;
}
/** A tiny second listener that knows only one word, his name. It reacts while you are still speaking. */
function loadSpot() {
  spot = spotS = null; if (String(cfg.wake || '').trim().toLowerCase() !== 'jarvis' || !cfg.kws) return; const k = (f) => path.join(cfg.kws, f);
  spot = new s.KeywordSpotter({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: k('encoder.onnx'), decoder: k('decoder.onnx'), joiner: k('joiner.onnx') }, tokens: k('tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 }, maxActivePaths: 4, numTrailingBlanks: 1, keywordsScore: 1.5, keywordsThreshold: 0.12, keywordsFile: k('keywords.txt') });
  spotS = spot.createStream();
}
// Two engines can speak. Voices from 100 up belong to the newer one, Supertonic, the others to Kokoro.
// While the engine of the chosen voice is not on this computer yet, the other one stands in with its best voice.
let kind = '', spoken = '', mouthDir = ''; const STEPS = 10;   // more steps: steadier words, but slower
const newer = () => (cfg.voice ?? 107) >= 100, old = () => newer() ? 16 : cfg.voice, sid = () => kind === 'new' ? (newer() ? (cfg.voice ?? 107) - 100 : 7) : old();
/** Our own voices, blended from others. They take the place of two Kokoro voices that are not on offer: 1 is Edward, 5 is Arthur. */
const BLENDS = { 1: { 24: 0.45, 16: 0.35, 26: 0.2 }, 5: { 27: 0.6, 17: 0.4 } };
function blended(d) {
  const from = path.join(d, 'voices.bin'), to = path.join(d, 'voices-blended.bin');
  try {
    const b = fs.readFileSync(from); try { if (fs.statSync(to).size === b.length) return to; } catch {}
    const all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = all.length / 54;
    for (const [id, mix] of Object.entries(BLENDS)) { const row = new Float32Array(n); for (const [i, share] of Object.entries(mix)) for (let k = 0; k < n; k++) row[k] += all[i * n + k] * share; all.set(row, id * n); }
    fs.writeFileSync(to + '.tmp', Buffer.from(all.buffer)); fs.renameSync(to + '.tmp', to); return to;
  } catch { return from; }
}
/** Each Kokoro voice needs the dictionary of its own accent, or it sounds wrong. 20 to 27 and our blends are British. */
const accent = () => (old() >= 20 && old() <= 27) || BLENDS[old()] ? 'gb' : 'us';
async function loadMouth(dir, k) {
  const d = inner(dir), a = accent();
  const made = await s.OfflineTts.createAsync({
    model: { ...k === 'new' ? { supertonic: { durationPredictor: pick(d, /^duration.*onnx$/), textEncoder: pick(d, /^text_enc.*onnx$/), vectorEstimator: pick(d, /^vector.*onnx$/), vocoder: pick(d, /^vocoder.*onnx$/), ttsJson: path.join(d, 'tts.json'), unicodeIndexer: path.join(d, 'unicode_indexer.bin'), voiceStyle: path.join(d, 'voice.bin') } } : { kokoro: { model: pick(d, /^model.*onnx$/), voices: blended(d), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data'), lexicon: path.join(d, `lexicon-${a}-en.txt`) } }, numThreads: threads, provider: 'cpu', debug: false },
    maxNumSentences: 1,
  });
  mouth = made; kind = k; spoken = a; mouthDir = dir;
}
let earLine = Promise.resolve(), cost = 250;
const hear = (samples) => (earLine = earLine.then(async () => {
  const t = Date.now(), st = ear.createStream(); st.acceptWaveform({ sampleRate: RATE, samples }); const r = await ear.decodeAsync(st); cost = cost * 0.6 + (Date.now() - t) * 0.4;
  return (r?.text ?? ear.getResult(st).text ?? '').trim();
}, () => ''));

// The last 40 seconds stay in memory, so the soft first sound of a sentence is never lost.
const RING = RATE * 40, ring = new Float32Array(RING); let total = 0, vadBase = 0, pending = new Float32Array(0);
function keep(x) { const p = total % RING, n = Math.min(x.length, RING - p); ring.set(x.subarray(0, n), p); if (n < x.length) ring.set(x.subarray(n), 0); total += x.length; }
function cut(a, b) { a = Math.max(0, total - RING, a); b = Math.min(total, b); const o = new Float32Array(Math.max(0, b - a)); for (let i = 0; i < o.length; i++) o[i] = ring[(a + i) % RING]; return o; }
const LEAD = RATE * 0.3, TAIL = RATE * 0.12;
let speechOn = false, from = 0, peeked = 0, peeking = false, turn = 0, calm = 0;
// A short pause is enough to start reading. If you go on talking, that reading is thrown away.
let top = 0, lastLoud = 0, early = null, earlyAt = 0;
const size = (x) => { let e = 0; for (const v of x) e += v * v; return Math.sqrt(e / Math.max(1, x.length)); };

function onAudio(chunk) {
  if (!vad || !ear) return;
  if (!hearing) { if (speechOn || pending.length) { vad.reset(); pending = new Float32Array(0); speechOn = false; } vadBase = total; return; }
  const all = new Float32Array(pending.length + chunk.length); all.set(pending); all.set(chunk, pending.length);
  let i = 0; for (; i + 512 <= all.length; i += 512) { const w = all.slice(i, i + 512); keep(w); vad.acceptWaveform(w); } pending = all.slice(i);
  if (spotS) { spotS.acceptWaveform({ sampleRate: RATE, samples: chunk }); while (spot.isReady(spotS)) { spot.decode(spotS); if (spot.getResult(spotS).keyword) { spot.reset(spotS); tell({ t: 'name' }); } } }
  const on = vad.isDetected();
  if (on !== speechOn) { speechOn = on; calm = Date.now() + 6000; if (on) { from = total - RATE * 0.3 - LEAD; peeked = total; turn++; top = 0; lastLoud = total; early = null; } tell({ t: 'speech', on }); }
  if (on) {
    const r = size(chunk); top = Math.max(top, r); if (r > top * 0.12) { lastLoud = total; early = null; }
    else if (!early && total - lastLoud > RATE * 0.17 && total - from > RATE * 1.35 && Date.now() - earlyAt > 300) { earlyAt = Date.now(); peeked = total; early = { p: hear(cut(from, total)), loud: size(cut(from, total)) }; }
  }
  // While you talk he already reads along, for live captions and so you can interrupt him.
  if (on && cfg.peek && !peeking && !early && total - peeked > Math.max(0.4, cost * 2 / 1000) * RATE && total - from > RATE * 0.55 && total - from < RATE * 9) {
    peeking = true; peeked = total; const mine = turn; hear(cut(from, total)).then((text) => { peeking = false; if (mine === turn && speechOn && text) tell({ t: 'partial', text }); });
  }
  while (!vad.isEmpty()) {
    const seg = vad.front(false), n = seg.samples.length, at = vadBase + seg.start; vad.pop(); turn++;
    const x = cut(at - LEAD, at + n + TAIL), t0 = Date.now(); let e = 0; for (const v of x) e += v * v; const loud = Math.sqrt(e / Math.max(1, x.length));
    if (loud < 0.0007) { tell({ t: 'heard', text: '', secs: n / RATE, loud }); continue; }
    const got = early && vad.isEmpty() ? early.p : null; early = null;
    (got ? got.then((text) => text || hear(x)) : hear(x)).then((text) => tell({ t: 'heard', text, ms: Date.now() - t0, secs: n / RATE, loud })).catch((err) => tell({ t: 'fault', what: 'hearing', msg: String(err.message || err) }));
  }
}

// Spoken sentences are made one at a time, in order, and thrown away if he is told to stop.
// Short phrases he uses often are kept ready, so they play at once.
let epoch = 0, chain = Promise.resolve(), waiting = 0; const ready = new Map();
const tag = (t) => `${kind}|${sid()}|${cfg.speed || 1}|${t}`, none = () => ({ samples: new Float32Array(0), rate: 24000 });
async function voice(text, id) {
  const speed = cfg.speed || 1, a = await mouth.generateAsync({ text, enableExternalBuffer: false, ...kind === 'new' ? { generationConfig: new s.GenerationConfig({ sid: id, speed, numSteps: STEPS, extra: { lang: 'en' } }) } : { sid: id, speed } });
  return { samples: trim(new Float32Array(a.samples), a.sampleRate), rate: a.sampleRate };
}
/** The newer engine runs sentences into each other, so each is made on its own and they are joined with a breath between them. */
function join(l) {
  if (l.length === 1) return l[0]; const rate = l[0].rate, gap = Math.round(rate * 0.22), o = new Float32Array(l.reduce((n, x) => n + x.samples.length + gap, -gap)); let at = 0;
  for (const x of l) { o.set(x.samples, at); at += x.samples.length + gap; } return { samples: o, rate };
}
async function make(text) {
  const k = tag(text), had = ready.get(k); if (had) return had;
  const words = aloud(text), id = sid(); if (!words) return none();
  const r = kind === 'new' ? join(await words.split(/(?<=[.!?]["')\]\u201d]?)\s+(?=[\p{Lu}\d])/u).reduce(async (l, x) => [...await l, await voice(x, id)], [])) : await voice(words, id);
  if (text.length <= 48) { ready.set(k, r); if (ready.size > 160) ready.delete(ready.keys().next().value); } return r;
}
/** Removes the silence the voice adds at both ends, which otherwise sounds like hesitation. */
function trim(x, rate) { let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < 0.006) a++; while (b > a && Math.abs(x[b - 1]) < 0.006) b--; return x.slice(Math.max(0, a - rate * 0.015), Math.min(x.length, b + rate * 0.09)); }
function say(id, seq, text, last) {
  const mine = epoch; waiting++; calm = Date.now() + 6000;
  chain = chain.then(async () => {
    if (mine !== epoch) return; let r = none(); if (text && mouth) r = await make(text);
    if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate: r.rate, samples: r.samples, text, last });
  }).catch((e) => { tell({ t: 'fault', what: 'voice', msg: String(e.message || e) }); if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate: 24000, samples: new Float32Array(0), text, last }); }).finally(() => { waiting--; });
}
async function prepare(list) { for (const t of list) { while (waiting || speechOn || Date.now() < calm) await new Promise((k) => setTimeout(k, 400)); if (!mouth) return; await (chain = chain.then(() => make(t)).catch(() => {})); await new Promise((k) => setTimeout(k, 60)); } }

port0.on('message', async (e) => {
  const m = e.data;
  try {
    if (m.t === 'ui') { ui = e.ports[0]; ui.on('message', (x) => { if (x.data.t === 'mic') onAudio(x.data.samples); }); ui.start(); }
    else if (m.t === 'config') { const w = cfg.wake; cfg = { ...cfg, ...m.cfg }; if (ear && w !== cfg.wake) loadSpot(); if (mouth) chain = chain.then(() => kind === 'old' && accent() !== spoken && loadMouth(mouthDir, kind)).catch((err) => tell({ t: 'fault', what: 'voice', msg: String(err.message || err) })); }
    else if (m.t === 'ears') { loadVad(); await loadEar(m.dir); try { loadSpot(); } catch (err) { tell({ t: 'fault', what: 'name', msg: String(err.message || err) }); } tell({ t: 'ready', what: 'ears' }); }
    else if (m.t === 'voice') { const p = chain.then(() => loadMouth(m.dir, m.kind)); chain = p.catch(() => {}); await p; tell({ t: 'ready', what: 'voice' }); }
    else if (m.t === 'say') say(m.id, m.seq, m.text, m.last);
    else if (m.t === 'line') chain = chain.then(async () => { const r = await make(m.text); if (r.samples.length) ui?.postMessage({ t: 'line', key: m.key, ...r }); }).catch((err) => tell({ t: 'fault', what: 'voice', msg: String(err.message || err) }));
    else if (m.t === 'prepare') prepare(m.list);
    else if (m.t === 'hush') epoch++;
    else if (m.t === 'hearing') hearing = m.on;
    else if (m.t === 'test-audio') onAudio(m.samples);
  } catch (err) { tell({ t: 'fault', what: m.t, msg: String(err.message || err) }); }
});
tell({ t: 'up' });
