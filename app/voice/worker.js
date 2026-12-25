'use strict';
// Ears and voice, in their own process so the screen never stutters.
// Everything here runs on this computer; no sound leaves it.
const path = require('path'), fs = require('fs'), os = require('os');
const s = require('sherpa-onnx-node'), { aloud, clause } = require('./aloud'), { Self, Volume } = require('./self'), build = require('./build'), { inner } = build, { once } = require('../lang/near'), { spoken: asSounds } = require('./sq-voice/sounds');
const port0 = process.parentPort, RATE = 16000;
// Listening and speaking come before everything else on the computer. Linux allows that only to administrators.
try { os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {}
// More threads are not faster: from two on they mostly wait for each other, and on a small or busy computer everything takes twice as long.
// How many are best on this one he finds out by trying (tune.js). Until then it is two.
const threads = (what) => cfg.threads?.[what] || ((os.cpus().length || 4) >= 4 ? 2 : 1);

let ui = null, vad = null, ear = null, mouth = null, spot = null, spotS = null, cfg = {}, hearing = true, albanian = false;
const tell = (m) => port0.postMessage(m);

async function loadEar(dir) {
  const d = inner(dir);
  albanian = build.whisper(d); ear = await s.OfflineRecognizer.createAsync(build.ear(d, threads('ears')));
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
// Three engines can speak. 200 is Mike, the quickest one, voices from 100 to 199 belong to Supertonic, and those below to Kokoro.
// While the engine of the chosen voice is not on this computer yet, another one stands in with its best voice.
let kind = '', spoken = '', mouthDir = ''; const FAST = 5, steps = () => Math.max(FAST, cfg.steps || 6);   // more steps: a little cleaner sound, but slower. With five he is understood just as well
const newer = () => (cfg.voice ?? 200) >= 100 && cfg.voice < 200, tongue = () => cfg.lang || 'en', WOMEN = new Set([2, 3, 21, 35, 100, 104]), old = () => tongue() !== 'en' ? (WOMEN.has(cfg.voice) ? 35 : 36) : (cfg.voice ?? 200) >= 100 ? 16 : cfg.voice === 35 ? 3 : cfg.voice === 36 ? 16 : cfg.voice, albanianOne = () => ({ 107: 0, 106: 1, 21: 3, 35: 4 })[cfg.voice] ?? (WOMEN.has(cfg.voice) ? 3 : 0), sid = () => kind === 'mike' ? 0 : kind === 'sq' ? albanianOne() : kind === 'new' ? (newer() ? cfg.voice - 100 : 7) : old();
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
const accent = () => tongue() !== 'en' ? tongue() : (old() >= 20 && old() <= 27) || BLENDS[old()] ? 'gb' : 'us';
async function loadMouth(dir, k) {
  const d = inner(dir), a = accent();
  const made = await s.OfflineTts.createAsync(build.mouth(d, k, threads('voice'), k === 'old' ? { voices: blended(d), accent: a } : null));
  mouth = made; kind = k; spoken = a; mouthDir = dir;
}
// Who is speaking: a sentence becomes 192 numbers that are alike whenever the same person talks. Only loaded when he knows your voice.
let knows = null;
/** Without the quiet at both ends and in between, which would only say something about the room. */
function onlyTalk(x) { const E = []; let top = 0; for (let i = 0; i + 160 <= x.length; i += 160) { const e = size(x.subarray(i, i + 160)); E.push(e); top = Math.max(top, e); } const on = E.map((e) => e > top * 0.06), keep = on.map((_, i) => on.slice(Math.max(0, i - 6), i + 7).some(Boolean)), n = keep.filter(Boolean).length, o = new Float32Array(n * 160); let at = 0; keep.forEach((k, i) => { if (k) { o.set(x.subarray(i * 160, i * 160 + 160), at); at += 160; } }); return { x: o, secs: on.filter(Boolean).length / 100 }; }
function whose(x) { if (!knows) return {}; try { const p = onlyTalk(x); if (p.x.length < RATE * 0.2) return {}; const st = knows.createStream(); st.acceptWaveform({ sampleRate: RATE, samples: p.x }); st.inputFinished(); return { vec: Array.from(knows.compute(st, false)), talk: p.secs }; } catch (e) { tell({ t: 'fault', what: 'who', msg: String(e.message || e) }); return {}; } }
let earLine = Promise.resolve(), readingAt = 0, cost = 250, reads = 0, toldSlow = false;
const hear = (samples) => (earLine = earLine.then(async () => {
  const t = readingAt = Date.now(), got = []; try { for (const p of albanian ? build.pieces(samples) : [samples]) { readingAt = Date.now(); const st = ear.createStream(); st.acceptWaveform({ sampleRate: RATE, samples: p }); const r = await ear.decodeAsync(st); got.push((r?.text ?? ear.getResult(st).text ?? '').trim()); } } finally { readingAt = 0; } cost = cost * 0.6 + (Date.now() - t) * 0.4; if (++reads > 6 && cost > 900 && !toldSlow) { toldSlow = true; tell({ t: 'slow', ms: cost }); }
  const text = got.filter(Boolean).join(' '); return albanian ? once(text) : text;
}, () => ''));
// One sentence that is never finished would keep every later one waiting: then this part is started again.
setInterval(() => { if (readingAt && Date.now() - readingAt > 25000) { readingAt = 0; tell({ t: 'stuck' }); } }, 3000);

// The last 40 seconds stay in memory, so the soft first sound of a sentence is never lost.
const RING = RATE * 40, ring = new Float32Array(RING), whole = new Float32Array(RING); let total = 0, vadBase = 0, pending = new Float32Array(0), pendingWhole = new Float32Array(0);
function keep(x, y) { for (let i = 0; i < x.length; i++) { const p = (total + i) % RING; ring[p] = x[i]; whole[p] = y[i]; } total += x.length; }
// Taking his voice out also swallows your first word when you talk over him, and that word is mostly his name. So the
// beginning comes from the untouched microphone, and the rest, when he has gone quiet, from the cleaned one.
let seam = { from: 0, to: 0 }; const FADE = RATE * 0.08;
function cut(a, b) { a = Math.max(0, total - RING, a); b = Math.min(total, b); const o = new Float32Array(Math.max(0, b - a)); for (let i = 0; i < o.length; i++) { const t = a + i, p = t % RING; if (t < seam.from || t >= seam.to) o[i] = ring[p]; else { const k = Math.min(1, (seam.to - t) / FADE); o[i] = whole[p] * k + ring[p] * (1 - k); } } return o; }
const LEAD = RATE * 0.3, TAIL = RATE * 0.12;
let speechOn = false, heardAny = false, from = 0, peeked = 0, peeking = false, turn = 0, calm = 0;
// A short pause is enough to start reading. If you go on talking, that reading is thrown away.
let top = 0, lastLoud = 0, early = null, earlyAt = 0;
// While he talks himself: is it him or you, and where in the sound do your words begin?
const self = new Self(), volume = new Volume(); let own = false, yoursAt = 0, over = false;   // over: it began while he was still talking
const size = (x) => { let e = 0; for (const v of x) e += v * v; return Math.sqrt(e / Math.max(1, x.length)); };

/** You talk over him: your sentence starts where your voice began, which can be before the cleaned microphone let any of it through. */
function yours() { yoursAt = from = Math.max(0, total - Math.round(RATE * (self.mine ? self.began : 0.5))); if (self.mine) seam = { from, to: total + RATE * 0.35 }; }

function onAudio(chunk, out, plain, untouched) {
  if (!vad || !ear) return; self.push(chunk, out, plain); volume.fit(chunk); const both = untouched ? volume.on(untouched) : null; chunk = volume.on(chunk); if (both && self.mine && self.clear && size(chunk) < size(both) * 0.35) chunk = both;   // you, swallowed together with his echo
  if (!hearing) { if (heardAny) { vad.reset(); heardAny = false; pending = pendingWhole = new Float32Array(0); if (speechOn) { speechOn = false; if (!own) tell({ t: 'speech', on: false }); } vadBase = total; } return; }   // the count of the detector and ours must begin at the same place, or he cuts out the wrong piece from then on
  heardAny = true;
  const all = new Float32Array(pending.length + chunk.length); all.set(pending); all.set(chunk, pending.length);
  const allWhole = new Float32Array(all.length); allWhole.set(pendingWhole); allWhole.set(both || chunk, pendingWhole.length);
  let i = 0; for (; i + 512 <= all.length; i += 512) { const w = all.slice(i, i + 512); keep(w, allWhole.subarray(i, i + 512)); vad.acceptWaveform(w); } pending = all.slice(i); pendingWhole = allWhole.slice(i);
  if (spotS) { spotS.acceptWaveform({ sampleRate: RATE, samples: self.talking && both ? both : chunk }); while (spot.isReady(spotS)) { spot.decode(spotS); if (spot.getResult(spotS).keyword) { spot.reset(spotS); tell({ t: 'name' }); } } }
  const on = vad.isDetected();
  if (on !== speechOn) { speechOn = on; calm = Date.now() + 6000; if (on) { from = total - RATE * 0.3 - LEAD; peeked = total; turn++; top = 0; lastLoud = total; early = null; own = self.his; over = self.talking; yoursAt = 0; if (self.mine) yours(); } if (!own) tell({ t: 'speech', on }); }
  // It began as his own voice, and now you talk too: from here on it is your sentence, without his words in front.
  if (on && own && (self.mine || !self.talking)) { own = false; yours(); peeked = total; turn++; top = 0; lastLoud = total; early = null; tell({ t: 'speech', on: true, over: self.mine }); }
  if (on && !own) {
    const r = size(chunk); top = Math.max(top, r); if (r > top * 0.12) { lastLoud = total; early = null; }
    else if (!early && total - lastLoud > RATE * 0.17 && total - from > RATE * 1.35 && Date.now() - earlyAt > 300) { earlyAt = Date.now(); peeked = total; early = { p: hear(cut(from, total)), to: total }; }
  }
  // Not once you have gone quiet: then the whole sentence is read, and it must not have to wait for this.
  // While you talk he already reads along, for live captions and so you can interrupt him. Every time costs processor, so on a small computer he does it less often.
  if (on && !own && cfg.peek && !peeking && !early && total === lastLoud && total - peeked > Math.max(0.4, cost * (self.talking ? 3 : cfg.along || 5) / 1000) * RATE && total - from > RATE * 0.55 && total - from < RATE * 9) {
    peeking = true; peeked = total; const mine = turn; hear(cut(from, total)).then((text) => { peeking = false; if (mine === turn && speechOn && text) tell({ t: 'partial', text }); });
  }
  while (!vad.isEmpty()) {
    const seg = vad.front(false), n = seg.samples.length, at = vadBase + seg.start; vad.pop(); turn++;
    const his = own, during = over, x = cut(yoursAt || at - LEAD, at + n + TAIL), t0 = Date.now(); let e = 0; for (const v of x) e += v * v; const loud = Math.sqrt(e / Math.max(1, x.length));
    if (his && n > RATE * 3) { early = null; yoursAt = 0; continue; }   // his own long sentence: reading it back would only cost time
    if (!his && !self.talking) { volume.heard(loud / volume.by, n / RATE); ui?.postMessage({ t: 'volume', by: volume.by }); }
    if (loud < 0.0007) { tell({ t: 'heard', text: '', secs: n / RATE, loud, his }); continue; }
    const got = early && vad.isEmpty() && early.to >= at + n ? early.p : null; early = null; yoursAt = 0;   // a soft last word after the early reading must not be lost
    (got ? got.then((text) => text || hear(x)) : hear(x)).then((text) => tell({ t: 'heard', text, ms: Date.now() - t0, secs: n / RATE, loud, his, over: during, ...(his || !text ? {} : whose(x)) })).catch((err) => tell({ t: 'fault', what: 'hearing', msg: String(err.message || err) }));
  }
  if (!on) own = false;
  // Its count of samples has an end, after 37 hours. In a quiet moment every half hour it starts from the beginning.
  if (!on && !speechOn && !pending.length && vad.isEmpty() && total - lastLoud > RATE * 2 && total - vadBase > RATE * (cfg.renew || 1800)) { vad.reset(); vadBase = total; }
}

// Spoken sentences are made one at a time, in order, and thrown away if he is told to stop.
// Short phrases he uses often are kept ready, so they play at once.
let epoch = 0, chain = Promise.resolve(), waiting = 0; const ready = new Map();
const tag = (t) => `${tongue()}|${kind}|${sid()}|${cfg.speed || 1}|${t}`, none = () => ({ samples: new Float32Array(0), rate: 24000 });
async function voice(text, id, n = steps()) {
  const speed = cfg.speed || 1, t0 = performance.now(), a = await mouth.generateAsync({ text: kind === 'sq' ? asSounds(text) : text, enableExternalBuffer: false, ...kind === 'new' ? { generationConfig: new s.GenerationConfig({ sid: id, speed, numSteps: n, extra: { lang: tongue() === 'it' ? 'it' : 'en' } }) } : { sid: id, speed } });
  const secs = a.samples.length / a.sampleRate; if (secs) { const r = (performance.now() - t0) / 1000 / (secs + start()), k = kind === 'new' && n <= FAST ? 'fast' : 'full'; rate[k] = rate[k] * 0.6 + r * 0.4; if (text.length > 24) perChar = perChar * 0.8 + secs * speed / text.length * 0.2; }
  return { samples: trim(new Float32Array(a.samples), a.sampleRate), rate: a.sampleRate };
}
/** The newer engine runs sentences into each other, so each is made on its own and they are joined with a breath between them. */
function join(l) {
  if (l.length === 1) return l[0]; const rate = l[0].rate, gap = Math.round(rate * 0.22), o = new Float32Array(l.reduce((n, x) => n + x.samples.length + gap, -gap)); let at = 0;
  for (const x of l) { o.set(x.samples, at); at += x.samples.length + gap; } return { samples: o, rate };
}
const pieces = (words) => words.split(/(?<=[.!?]["')\]\u201d]?)\s+(?=[\p{Lu}\d])/u).filter((x) => /[\p{L}\p{N}]/u.test(x));
async function make(text, n = steps()) {
  const k = tag(text), had = ready.get(k); if (had) return had;
  const words = aloud(text, tongue()), id = sid(); if (!words) return none();
  const r = kind === 'new' ? join(await pieces(words).reduce(async (l, x) => [...await l, await voice(x, id, n)], [])) : await voice(words, id);
  if (text.length <= 48 && n === steps()) { ready.set(k, r); if (ready.size > 160) ready.delete(ready.keys().next().value); } return r;
}
/** Removes the silence the voice adds at both ends, which otherwise sounds like hesitation. */
function trim(x, rate) { let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < 0.006) a++; while (b > a && Math.abs(x[b - 1]) < 0.006) b--; return x.slice(Math.max(0, a - rate * 0.015), Math.min(x.length, b + rate * 0.09)); }
// He must never run dry in the middle of an answer. So he knows until when the sound already made will last and how
// long the next sentence takes to make. If time is short he makes it with fewer steps, and says a long one in two parts, so
// that you hear the beginning while he makes the rest. Only if even that is too slow, he starts a moment later.
const rate = { full: 0.2, fast: 0.13 }; let perChar = 0.062, until = 0, queue = [], out = Promise.resolve();
/** Every sentence costs a fixed part, however short it is, and then so much for each second of sound. */
const start = () => kind === 'new' ? 3 : 0.5, secsOf = (t) => t.length * perChar / (cfg.speed || 1), takes = (t, k = 'fast') => rate[kind === 'new' ? k : 'full'] * (secsOf(t) + start());
const BREATH = 0.25, UNKNOWN = 'x'.repeat(30);   // so long he may be quiet between two sentences without it sounding like a stop; and what the brain has not written yet
let begun = { id: -1, at: 0, told: true };
function say(id, seq, text, last) {
  const mine = epoch; waiting++; calm = Date.now() + 6000; const job = { id, words: text ? aloud(text, tongue()) : '' }; queue.push(job); if (id !== begun.id) begun = { id, at: Date.now(), told: false };
  chain = chain.then(async () => {
    queue.splice(queue.indexOf(job), 1); if (mine !== epoch) return;
    const post = (r, end, words, wait = 0) => { out = out.then(async () => { if (wait > 0.05) await new Promise((k) => setTimeout(k, wait * 1000)); if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate: r.rate, samples: r.samples, text: words, last: end }); }); };
    if (!job.words || !mouth) return post(none(), last, text);
    const parts = text.length <= 48 || kind === 'old' ? [job.words] : pieces(job.words);
    for (let i = 0; i < parts.length; i++) {
      const had = parts.length === 1 && ready.get(tag(text)), room = Math.max(0, until - Date.now() / 1000), k = kind === 'new' && takes(parts[i], 'full') * 1.2 > room ? 'fast' : 'full', two = !had && takes(parts[i], k) > room + 0.1 && clause(parts[i]);
      if (two && takes(parts[i], k) - takes(two[0], k) > 0.12) parts.splice(i, 1, ...two);
      const r = had || (parts.length === 1 ? await make(text, k === 'fast' ? FAST : steps()) : await voice(parts[i], sid(), k === 'fast' ? FAST : steps())); if (mine !== epoch) return;
      const end = i === parts.length - 1, secs = r.samples.length / r.rate, now = Date.now() / 1000; let wait = 0;
      if (secs && until < now && !(end && last)) { const next = end ? queue.find((q) => q.id === id)?.words : parts[i + 1], need = next === undefined ? 0.15 + takes(UNKNOWN) : next && takes(clause(next)?.[0] || next); wait = Math.max(0, Math.min(0.4, need - secs - BREATH)); }   // no next sentence yet: the brain is still writing it
      if (secs && !begun.told && begun.id === id) { begun.told = true; tell({ t: 'sound', id, ms: Math.round(Date.now() - begun.at + wait * 1000) }); }
      if (secs) until = Math.max(now + wait, until) + secs; post(r, end && last, i ? '' : text, wait);
    }
  }).catch((e) => { tell({ t: 'fault', what: 'voice', msg: String(e.message || e) }); out = out.then(() => { if (mine === epoch) ui?.postMessage({ t: 'pcm', id, seq, rate: 24000, samples: new Float32Array(0), text, last }); }); }).finally(() => { waiting--; });
}
// The phrases he says all the time are made once and kept on the disk. Making them again at every start kept the processor busy for the first half minute.
const crypto = require('crypto'), fsp = require('fs/promises'), slip = (t) => path.join(cfg.phrases, crypto.createHash('sha1').update(tag(t)).digest('hex') + '.pcm');
async function kept(t) {
  const b = await fsp.readFile(slip(t)).catch(() => null); if (!b || b.length < 6 || b.length % 2) return false; const rate = b.readUInt32LE(0), n = (b.length - 4) / 2; if (rate < 8000 || rate > 96000) return false;
  const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(4 + i * 2) / 32767; ready.set(tag(t), { samples: x, rate }); return true;
}
async function store(t) {
  const r = ready.get(tag(t)); if (!r?.samples.length) return; const b = Buffer.alloc(4 + r.samples.length * 2); b.writeUInt32LE(r.rate, 0); for (let i = 0; i < r.samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r.samples[i])) * 32767), 4 + i * 2);
  const f = slip(t); await fsp.mkdir(cfg.phrases, { recursive: true }); await fsp.writeFile(f + '.tmp', b); await fsp.rename(f + '.tmp', f);
  const l = await fsp.readdir(cfg.phrases); if (l.length > 200) { const o = await Promise.all(l.map(async (n) => ({ n, at: (await fsp.stat(path.join(cfg.phrases, n)).catch(() => ({ mtimeMs: 0 }))).mtimeMs }))); for (const x of o.sort((a, b) => a.at - b.at).slice(0, l.length - 120)) await fsp.rm(path.join(cfg.phrases, x.n), { force: true }); }   // other voices you tried
}
let lot = 0;
async function prepare(list) {
  const mine = ++lot, todo = []; for (const t of list) if (!cfg.phrases || !await kept(t).catch(() => false)) todo.push(t);
  for (const t of todo) { do await new Promise((k) => setTimeout(k, 1200)); while (waiting || speechOn || Date.now() < calm); if (!mouth || mine !== lot) return; await (chain = chain.then(() => make(t)).catch(() => {})); if (cfg.phrases) await store(t).catch(() => {}); }   // slowly, so that nobody notices
}

port0.on('message', async (e) => {
  const m = e.data;
  try {
    if (m.t === 'ui') { ui = e.ports[0]; ui.on('message', (x) => { if (x.data.t === 'mic') onAudio(x.data.samples, x.data.out, x.data.plain, x.data.whole); }); ui.start(); }
    else if (m.t === 'config') { const w = cfg.wake; cfg = { ...cfg, ...m.cfg }; if (ear && w !== cfg.wake) loadSpot(); if (mouth) chain = chain.then(() => kind === 'old' && accent() !== spoken && loadMouth(mouthDir, kind)).catch((err) => tell({ t: 'fault', what: 'voice', msg: String(err.message || err) })); }
    else if (m.t === 'ears') { loadVad(); await loadEar(m.dir); try { loadSpot(); } catch (err) { tell({ t: 'fault', what: 'name', msg: String(err.message || err) }); } tell({ t: 'ready', what: 'ears' }); }
    else if (m.t === 'voice') { const p = chain.then(() => loadMouth(m.dir, m.kind)); chain = p.catch(() => {}); await p; tell({ t: 'ready', what: 'voice' }); }
    else if (m.t === 'say') say(m.id, m.seq, m.text, m.last);
    else if (m.t === 'line') chain = chain.then(async () => { const r = await make(m.text); if (r.samples.length) ui?.postMessage({ t: 'line', key: m.key, ...r }); }).catch((err) => tell({ t: 'fault', what: 'voice', msg: String(err.message || err) }));
    else if (m.t === 'prepare') prepare(m.list);
    else if (m.t === 'hush') { epoch++; until = 0; queue = []; }
    else if (m.t === 'who') { knows = null; knows = m.file ? new s.SpeakerEmbeddingExtractor({ model: m.file, numThreads: 1, debug: false }) : null; if (knows) whose(new Float32Array(RATE).map((_, i) => Math.sin(i / 9) * 0.1)); tell({ t: 'who', on: !!knows }); }
    else if (m.t === 'hearing') hearing = m.on;
    else if (m.t === 'test-audio') onAudio(m.samples, m.out, m.plain);
  } catch (err) { tell({ t: 'fault', what: m.t, msg: String(err.message || err) }); }
});
tell({ t: 'up' });
