'use strict';
// His own brain: a small neural network that runs on this computer, in a thread of its own.
// It reads a sentence and answers what it asks for, which words are names or numbers, and what it means.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path'), fs = require('fs');

if (!isMainThread && workerData?.mind) {
  const { Pieces } = require('./words'), ort = require('onnxruntime-web'), dir = workerData.mind, about = JSON.parse(fs.readFileSync(path.join(dir, 'brain.json'), 'utf8')), pieces = new Pieces(path.join(dir, 'vocab.txt'));
  ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  const soft = (l) => { const m = Math.max(...l), e = l.map((x) => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); };
  const up = ort.InferenceSession.create(new Uint8Array(fs.readFileSync(path.join(dir, 'brain.onnx'))), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  async function read(text) {
    const s = await up, { words, ids, of, long } = pieces.encode(text), n = ids.length, i64 = (a) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, n]);
    const r = await s.run({ input_ids: i64(ids), attention_mask: i64(ids.map(() => 1)), token_type_ids: i64(ids.map(() => 0)) });
    const p = soft([...r.intent.data]), o = p.map((x, i) => i).sort((a, b) => p[b] - p[a]), T = about.tags.length, tags = r.tags.data, slots = {}; let open = null;
    // The first piece of a word decides for the whole word.
    words.forEach((w, i) => { const k = of.indexOf(i); if (k < 0) return; let best = 0; for (let j = 1; j < T; j++) if (tags[k * T + j] > tags[k * T + best]) best = j; const [, bi, name] = /^(.)-(.+)$/.exec(about.tags[best]) || []; if (!name) { open = null; return; } if (open?.name === name) open.to = w.to; else if (!slots[name]) { open = slots[name] = { name, from: w.from, to: w.to }; } else open = null; });
    const v = r.vec.data; let len = 0; for (const x of v) len += x * x; len = Math.sqrt(len) || 1;
    return { intent: about.intents[o[0]], sure: long ? 0 : p[o[0]], not: p[0], second: about.intents[o[1]], p: Float32Array.from(p), slots: Object.fromEntries(Object.entries(slots).map(([k, x]) => [k, text.slice(x.from, x.to)])), vec: Float32Array.from(v, (x) => x / len) };
  }
  up.then(() => parentPort.postMessage({ ready: true }), (e) => parentPort.postMessage({ dead: String(e.message || e) }));
  let line = Promise.resolve(); parentPort.on('message', ({ id, text }) => { line = line.then(() => read(text)).then((r) => parentPort.postMessage({ id, r }), (e) => parentPort.postMessage({ id, e: String(e.message || e) })); });
}

class Net {
  constructor(dir, log = () => {}) { this.dir = dir; this.log = log; this.n = 0; this.wait = new Map(); this.kept = new Map(); this.ready = false; }
  start() {
    if (this.w) return this.up;
    this.w = new Worker(__filename, { workerData: { mind: this.dir } }); this.w.unref();
    this.up = new Promise((ok) => { const end = (why) => { this.log('brain: ' + why); this.ready = false; this.w = null; for (const w of this.wait.values()) w(null); this.wait.clear(); ok(false); };
      this.w.on('message', (m) => { if (m.ready) { this.ready = true; return ok(true); } if (m.dead) return end(m.dead); const w = this.wait.get(m.id); this.wait.delete(m.id); if (m.e) this.log('brain: ' + m.e); w?.(m.r || null); }); this.w.on('error', (e) => end(e.message)); });
    return this.up;
  }
  /** What a sentence means, or null while the network is not there. Never throws, never keeps you waiting. */
  async read(text) {
    if (!this.ready) return null; if (this.kept.has(text)) return this.kept.get(text);
    const id = ++this.n, r = await new Promise((ok) => { const t = setTimeout(() => { this.wait.delete(id); ok(null); }, 1500); this.wait.set(id, (v) => { clearTimeout(t); ok(v); }); this.w.postMessage({ id, text }); });
    if (r) { r.said = text; this.kept.set(text, r); if (this.kept.size > 300) this.kept.delete(this.kept.keys().next().value); } return r;
  }
  stop() { this.w?.terminate(); this.w = null; this.ready = false; }
}
module.exports = { Net };
