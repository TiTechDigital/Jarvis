'use strict';
// Night school: he trains on your own words, on this computer, while you are away.
// On top of his network sits one more layer that belongs to you alone. It learns from what you
// said, what turned out to be right, and what you corrected. It is tested on sentences it has
// not practised, and kept only if he got better and forgot nothing of the basics.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path');
const D = 384;
// Training may make him more careful about anything, but never bolder about these.
const HOLD = ['close', 'shutdown', 'restart', 'sleep', 'lock', 'timer_cancel'];
const LOW = Math.log(1e-6), log = (p) => Math.max(LOW, Math.log(p || 1e-9));

/** What the whole of him makes of a sentence: his network, then your layer on top. */
function lean(layer, v, p, K) {
  const z = new Float32Array(K); let m = -Infinity; for (let k = 0; k < K; k++) { let s = log(p[k]) + layer.b[k]; const o = k * D; for (let i = 0; i < D; i++) s += layer.W[o + i] * v[i]; z[k] = s; if (s > m) m = s; }
  let t = 0; for (let k = 0; k < K; k++) t += z[k] = Math.exp(z[k] - m); for (let k = 0; k < K; k++) z[k] /= t; return z;
}
const top = (p) => { let a = 0; for (let k = 1; k < p.length; k++) if (p[k] > p[a]) a = k; return a; };
// He only gets bolder near something you really said. Everywhere else he stays as he was.
// Near means: much the same meaning, or somewhat the same and it starts the way you start such a request ("hand me ...").
const CLOSE = .5, AKIN = .25, start = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').trim().split(/\s+/).slice(0, 2).join(' '), dot = (a, b, o = 0) => { let s = 0; for (let i = 0; i < D; i++) s += a[i] * b[o + i]; return s; };
const beside = (layer, v, said, fits) => { const s = start(said); for (let n = 0; n < layer.ys.length; n++) if (fits(layer.ys[n]) && dot(v, layer.near, n * D) >= (s && layer.starts[n] === s ? AKIN : CLOSE)) return true; return false; };
/** The same result as before, with your layer's opinion worked in, but only near your own sentences. */
function adjust(layer, r, intents, bold = layer?.bold ?? .7) {
  if (!layer || !r?.p) return r; const x = weigh(layer, r, intents); if (x === r) return r; const k = intents.indexOf(x.intent), was = intents.indexOf(r.intent);
  // Less sure than before, or leaving it to the big brain: when you showed him that something like this means something else.
  if (!sure(x)) return sure(r) && beside(layer, r.vec, r.said, (y) => y !== was) ? x : r;
  if (sure(r) && x.intent === r.intent) return x.sure > r.sure ? r : x;
  return x.sure >= bold && beside(layer, r.vec, r.said, (y) => y === k) ? { ...x, mine: true } : r;
}
function weigh(layer, r, intents) {
  const p = lean(layer, r.vec, r.p, intents.length), a = top(p), name = intents[a], was = r.intent; if (name === was) return { ...r, sure: HOLD.includes(name) ? Math.min(r.sure, p[a]) : r.sure ? p[a] : 0, not: HOLD.includes(name) ? Math.max(r.not, p[0]) : p[0] };
  if (HOLD.includes(name) || !r.sure) return r; return { ...r, intent: name, sure: p[a], not: p[0], second: was };
}

// ---- the basics, as numbers ------------------------------------------------------------
const size = (K) => 4 + D + K + 1;
/** One row: how big the numbers are, 384 for the meaning, one per kind of request, and what is right. */
function pack(rows, stamp) {
  const K = rows[0].p.length, b = Buffer.alloc(12 + rows.length * size(K)); b.writeUInt32LE(stamp >>> 0, 0); b.writeUInt32LE(rows.length, 4); b.writeUInt32LE(K, 8);
  rows.forEach((r, n) => { let o = 12 + n * size(K), m = 0; for (const x of r.v) m = Math.max(m, Math.abs(x)); b.writeFloatLE(m / 127, o); o += 4; for (const x of r.v) b.writeInt8(Math.round(x / m * 127), o++); for (const x of r.p) b.writeUInt8(Math.min(255, Math.round(-log(x) * 18)), o++); b.writeUInt8(r.y, o); }); return b;
}
function unpack(b) {
  const n = b.readUInt32LE(4), K = b.readUInt32LE(8), rows = []; for (let i = 0; i < n; i++) { let o = 12 + i * size(K); const s = b.readFloatLE(o), v = new Float32Array(D), p = new Float32Array(K); o += 4; for (let j = 0; j < D; j++) v[j] = b.readInt8(o++) * s; for (let k = 0; k < K; k++) p[k] = Math.exp(-b.readUInt8(o++) / 18); rows.push({ v, p, y: b.readUInt8(o), w: 1 }); } return { stamp: b.readUInt32LE(0), K, rows };
}

// ---- training --------------------------------------------------------------------------
/** Trains a fresh layer. Yours pull towards what was right, the basics pull towards staying as he is. */
function fit(yours, basics, K, { rounds = 60, rate = .12, calm = 2e-4, weight = 2 } = {}) {
  const N = K * D, W = new Float32Array(N), b = new Float32Array(K), g = new Float32Array(N), gb = new Float32Array(K), m1 = new Float32Array(N), m2 = new Float32Array(N), n1 = new Float32Array(K), n2 = new Float32Array(K), all = [...yours.map((x) => ({ ...x, own: true })), ...basics], z = new Float32Array(K);
  const base = all.map((x) => Float32Array.from(x.p, log)), sum = yours.reduce((a, x) => a + x.w, 0) || 1, each = weight * Math.min(1.5, .1 + sum / 60) / sum, rest = 2 / basics.length, mine = yours.length;
  for (let t = 1; t <= rounds; t++) {
    g.fill(0); gb.fill(0);
    for (let n = 0; n < all.length; n++) {
      if (n >= mine && (n + t) % 2) continue;   // half of the basics each round, in turn
      const x = all[n], v = x.v, B = base[n]; let m = -Infinity; for (let k = 0; k < K; k++) { let s = B[k] + b[k]; const o = k * D; for (let i = 0; i < D; i++) s += W[o + i] * v[i]; z[k] = s; if (s > m) m = s; }
      let s = 0; for (let k = 0; k < K; k++) s += z[k] = Math.exp(z[k] - m); const c = x.own ? x.w * each : rest;
      for (let k = 0; k < K; k++) { const d = c * (z[k] / s - (x.own ? (k === x.y ? 1 : 0) : x.p[k])); if (d > -1e-7 && d < 1e-7) continue; gb[k] += d; const o = k * D; for (let i = 0; i < D; i++) g[o + i] += d * v[i]; }
    }
    const step = rate * Math.sqrt(1 - .999 ** t) / (1 - .9 ** t) * (t < rounds * .7 ? 1 : .3), move = (w, d, a, q) => { for (let i = 0; i < w.length; i++) { const e = d[i] + calm * w[i]; a[i] = .9 * a[i] + .1 * e; q[i] = .999 * q[i] + .001 * e * e; w[i] -= step * a[i] / (Math.sqrt(q[i]) + 1e-6); } }; move(W, g, m1, m2); move(b, gb, n1, n2);
  }
  const near = yours, store = new Float32Array(near.length * D); near.forEach((x, n) => store.set(x.v, n * D)); return { W, b, near: store, ys: near.map((x) => x.y), starts: near.map((x) => start(x.said)) };
}

// ---- the test --------------------------------------------------------------------------
/** How sure he must be before he acts. A little less for what is harmless and easy to put right. */
const GRAVE = new Set(['close', 'shutdown', 'restart', 'sleep', 'lock', 'timer_cancel', 'search', 'open', 'minimize', 'maximize']), sure = (r, short) => r.intent !== 'other' && r.sure >= (GRAVE.has(r.intent) ? .55 : .5) + (short ? .1 : 0) && r.not < .22;
const plain = (x, intents) => { const a = top(x.p); return { intent: intents[a], sure: x.p[a], not: x.p[0], p: x.p, vec: x.v, said: x.said }; };
const BOLD = [.95, .9, .8, .7, .6];
function mark(layer, rows, intents, bold) {
  let right = 0, wrong = 0; for (const x of rows) { const r = adjust(layer, plain(x, intents), intents, bold), did = sure(r) ? r.intent : 'other', want = intents[x.y]; if (did === want || ['open', 'focus'].includes(did) && ['open', 'focus'].includes(want)) right++; else if (did !== 'other') wrong++; } return { right, wrong, of: rows.length };
}
/** Trains, then decides honestly. Every sentence of yours is judged by a version of him that never practised it. */
function lesson(yours, basics, intents, tell = () => {}) {
  const K = intents.length, real = yours.filter((x) => !x.self), folds = Math.min(4, real.length), before = mark(null, real, intents), base = mark(null, basics, intents), rounds = [];
  for (let f = 0; f < folds; f++) { const out = new Set(real.filter((_, i) => i % folds === f)); rounds.push([fit(yours.filter((x) => !out.has(x)), basics, K), [...out]]); tell((f + 1) / (folds + 1)); }
  // How sure must he be before he acts on what he learned? As little as possible without a single extra mistake.
  let after = null, bold = 0; for (const b of BOLD) { const m = { right: 0, wrong: 0, of: real.length }; for (const [l, out] of rounds) { const x = mark(l, out, intents, b); m.right += x.right; m.wrong += x.wrong; } if (m.wrong <= before.wrong && (!after || m.right > after.right)) { after = m; bold = b; } }
  if (!after) return { layer: null, keep: false, report: { before, after: before, practised: before, basics: { before: base, after: base } } };
  const layer = { ...fit(yours, basics, K), bold }, known = mark(layer, real, intents), still = mark(layer, basics, intents); tell(1);
  // Better on your sentences, no extra mistakes, and the basics intact. Otherwise everything stays as it was.
  const keep = after.right >= before.right && known.wrong <= before.wrong && known.right + after.right > 2 * before.right && still.wrong <= base.wrong + 1 && still.right >= base.right - basics.length * .003;
  return { layer, keep, report: { before, after, practised: known, basics: { before: base, after: still }, bold } };
}

if (!isMainThread && workerData?.school) {
  try { const { yours, intents, file } = workerData.school, { rows } = unpack(fs.readFileSync(file)); parentPort.postMessage({ done: lesson(yours, rows, intents, (part) => parentPort.postMessage({ part })) }); } catch (e) { parentPort.postMessage({ dead: String(e.message || e) }); }
}

const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), f32 = (s) => { const b = Buffer.from(s, 'base64'), a = new Float32Array(b.length >> 2); for (let i = 0; i < a.length; i++) a[i] = b.readFloatLE(i * 4); return a; };
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const put = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(x, null, 1)); fs.renameSync(f + '.tmp', f); };
const tidy = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
// The first training needs some sentences, and among them some he could have done himself. After that, a few new ones.
const ENOUGH = 8, USEFUL = 4, FRESH = 4;

class School {
  /** brain: folder of the network. dir: where his own files go. net: reads sentences. */
  constructor({ brain, dir, net, log = () => {}, changed = () => {} }) {
    this.brain = brain; this.net = net; this.log = log; this.changed = changed; this.book = path.join(dir, 'lessons.json'); this.file = path.join(dir, 'training.json'); this.intents = json(path.join(brain, 'brain.json'))?.intents || []; this.lessons = (json(this.book)?.lessons || []).filter((x) => x?.said && this.intents.includes(x.intent)); this.load();
  }
  get stamp() { try { return fs.statSync(path.join(this.brain, 'brain.onnx')).size; } catch { return 0; } }
  /** A layer belongs to one version of his network. After an update he trains again from the same sentences. */
  load() { const t = json(this.file); this.report = t?.report || null; this.layer = t?.layer && t.stamp === this.stamp && t.kinds === this.intents.length ? { W: f32(t.layer.W), b: f32(t.layer.b), near: f32(t.layer.near), ys: t.layer.ys, starts: t.layer.starts || [], bold: t.layer.bold } : null; if (t?.layer && !this.layer) this.lessons.forEach((x) => { x.fresh = true; }); }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.write(), 500); this.t.unref?.(); }
  write() { clearTimeout(this.t); this.t = null; put(this.book, { about: 'Sentences Jarvis trains with. They stay on this computer. Delete what you like while he is closed.', lessons: this.lessons }); }
  /** how: "did" he did it himself and you did not object, "brain" the big brain showed it, "fixed" you put him right. */
  note(said, intent, how) {
    said = String(said).trim().slice(0, 200); const k = tidy(said); if (!k || !this.intents.includes(intent) || k.split(' ').length > 24) return false; const old = this.lessons.find((x) => tidy(x.said) === k);
    if (old) { if (old.how === 'fixed' && how === 'did') return false; old.n = (old.n || 1) + 1; if (old.intent === intent && (old.how === how || how === 'did')) { this.save(); return false; } Object.assign(old, { intent, how, fresh: true }); } else this.lessons.push({ said, intent, how, n: 1, on: new Date().toISOString().slice(0, 10), fresh: true });
    while (this.lessons.length > 2000) { const i = this.lessons.findIndex((x) => x.how === 'did'); this.lessons.splice(i < 0 ? 0 : i, 1); } this.save(); this.changed(); return true;
  }
  get real() { return this.lessons.filter((x) => x.how !== 'did'); }
  get useful() { return this.real.filter((x) => x.intent !== 'other' || x.how === 'fixed'); }
  get need() { return Math.max(0, ENOUGH - this.real.length, USEFUL - this.useful.length); }
  /** Is there enough new to make training worth it? */
  due() { return !this.busy && this.net.ready && !this.need && this.useful.filter((x) => x.fresh).length >= (this.report ? FRESH : 1); }
  adjust(r) { return adjust(this.layer, r, this.intents); }
  async train() {
    if (this.busy) return this.busy; if (!this.net.ready || this.need) return null;
    this.busy = this.run().catch((e) => { this.log(`training: ${e.message}`); return null; }).finally(() => { this.busy = null; this.part = 0; this.changed(); }); this.part = .02; this.changed(); return this.busy;
  }
  async run() {
    const some = (f, n) => this.lessons.filter(f).slice(-n), list = [...some((x) => x.how !== 'did' && x.intent !== 'other', 800), ...some((x) => x.how !== 'did' && x.intent === 'other', 400), ...some((x) => x.how === 'did', 400)], yours = []; for (const x of list) { const r = await this.net.read(x.said); if (r) yours.push({ said: x.said, v: r.vec, p: r.p, y: this.intents.indexOf(x.intent), w: x.how === 'fixed' ? 2 : x.how === 'did' ? .4 : 1, self: x.how === 'did' }); }
    const t0 = Date.now(), r = await new Promise((ok, no) => { const w = this.w = new Worker(__filename, { workerData: { school: { yours, intents: this.intents, file: path.join(this.brain, 'basics.bin') } } }); w.unref(); w.on('message', (m) => { if (m.part) { this.part = m.part; this.changed(); } else if (m.done) ok(m.done); else no(new Error(m.dead)); }); w.on('error', no); w.on('exit', () => no(new Error('stopped'))); }).finally(() => { this.w?.terminate(); this.w = null; });
    if (this.gone) { this.gone = false; return null; }   // you deleted sentences while he was training
    for (const x of list) delete x.fresh; const { layer, keep, report } = r; this.report = { ...report, keep, at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), sentences: list.length };
    if (keep) this.layer = layer; put(this.file, { stamp: this.stamp, kinds: this.intents.length, report: this.report, layer: this.layer && { W: b64(this.layer.W), b: b64(this.layer.b), near: b64(this.layer.near), ys: this.layer.ys, starts: this.layer.starts, bold: this.layer.bold } }); this.write(); this.log(`training: ${keep ? 'kept' : 'not kept'}, new sentences ${report.before.right}->${report.after.right} of ${report.after.of}, ${this.report.seconds}s`); return this.report;
  }
  /** Forgetting a sentence also forgets what training made of it. The rest is learned again next time. */
  drop(said) { const k = tidy(said), n = this.lessons.length; this.lessons = this.lessons.filter((x) => tidy(x.said) !== k); if (n === this.lessons.length) return false; this.reset(); return true; }
  clear() { this.lessons = []; this.reset(); }
  reset() { if (this.busy) { this.gone = true; this.w?.terminate(); } this.layer = null; this.report = null; this.lessons.forEach((x) => { x.fresh = true; }); fs.rmSync(this.file, { force: true }); this.write(); this.changed(); }
  view() { return { lessons: this.lessons.map(({ said, intent, how }) => ({ said, intent, how })).reverse(), count: this.real.length, need: this.need, fresh: this.real.filter((x) => x.fresh).length, trained: !!this.layer, report: this.report, busy: !!this.busy, part: this.part || 0 }; }
  stop() { if (this.t) this.write(); this.w?.terminate(); }
}
module.exports = { School, D, HOLD, lean, adjust, pack, unpack, fit, top, sure, lesson, mark };
