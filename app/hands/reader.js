'use strict';
// Reads the words in a picture of the screen, on this computer and without any AI. Many programs tell nothing about themselves:
// games, remote desktops, drawing programs, old programs. For him their text was not there. Now he reads it as you do, with its place.
// Two small networks from PaddleOCR (Apache 2.0): one finds the lines, the other one reads a line. Both run in a thread of their own.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), path = require('path'), fs = require('fs'), os = require('os');

/** Where the network sees text: patches that hang together, as upright boxes, made a little bigger because it marks only the core of a line. */
function boxes(map, w, h, { on = 0.3, sure = 0.5, grow = 1.6 } = {}) {
  const seen = new Uint8Array(w * h), out = [], todo = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || map[s] < on) continue; let n = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0; todo[n++] = s; seen[s] = 1;
    while (k < n) { const p = todo[k++], x = p % w, y = (p - x) / w; sum += map[p]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !seen[q] && map[q] >= on) { seen[q] = 1; todo[n++] = q; } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (n < 12 || bh < 3 || bw < 3 || sum / n < sure) continue; const d = bw * bh * grow / (2 * (bw + bh)); out.push([Math.max(0, x0 - d), Math.max(0, y0 - d), Math.min(w, x1 + 1 + d), Math.min(h, y1 + 1 + d)]);
  }
  return out;
}
/** Top to bottom, and in one line from left to right, as you would read it. */
function order(l) { const o = [...l].sort((a, b) => a.box[1] + a.box[3] / 2 - (b.box[1] + b.box[3] / 2)), rows = []; for (const x of o) { const m = x.box[1] + x.box[3] / 2, r = rows.at(-1); if (r && Math.abs(r.m - m) < Math.min(r.h, x.box[3]) * 0.5) r.l.push(x); else rows.push({ m, h: x.box[3], l: [x] }); } return rows.flatMap((r) => r.l.sort((a, b) => a.box[0] - b.box[0])); }

if (!isMainThread && workerData?.reader) {
  const ort = require('onnxruntime-web'), D = workerData.reader; ort.env.wasm.numThreads = workerData.threads || 1; ort.env.logLevel = 'error';
  const open = (f) => ort.InferenceSession.create(new Uint8Array(fs.readFileSync(path.join(D, f))), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const letters = ['', ...fs.readFileSync(path.join(D, 'letters.txt'), 'utf8').replace(/\r/g, '').split('\n').filter((x) => x !== ''), ' '], up = Promise.all([open('find.onnx'), open('read.onnx')]);
  const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], TALL = 48; let kept = new Map();   // kept: lines he has read before. Between two looks most of the screen is the same
  /** Part of the picture (blue, green, red, nothing) at another size, smoothly. put gets every new pixel. */
  function scale(px, W, x0, y0, sw, sh, tw, th, put) {
    const fx = sw / tw, fy = sh / th, H = px.length / 4 / W; for (let y = 0; y < th; y++) { const v = Math.max(0, Math.min(H - 1.001, y0 + (y + 0.5) * fy - 0.5)), a = v | 0, dy = v - a; for (let x = 0; x < tw; x++) { const u = Math.max(0, Math.min(W - 1.001, x0 + (x + 0.5) * fx - 0.5)), b = u | 0, dx = u - b, p = (a * W + b) * 4, q = p + W * 4, k = (c) => (px[p + c] * (1 - dx) + px[p + 4 + c] * dx) * (1 - dy) + (px[q + c] * (1 - dx) + px[q + 4 + c] * dx) * dy; put(y * tw + x, k(0), k(1), k(2)); } }
  }
  async function read({ px, w, h, most = 1920 }) {
    const [find, rd] = await up, k = Math.min(1, most / Math.max(w, h)), tw = Math.max(32, Math.round(w * k / 32) * 32), th = Math.max(32, Math.round(h * k / 32) * 32), n = tw * th, x = new Float32Array(3 * n); px = new Uint8Array(px.buffer || px, px.byteOffset || 0, w * h * 4);
    scale(px, w, 0, 0, w, h, tw, th, (i, b, g, r) => { x[i] = (b / 255 - MEAN[0]) / STD[0]; x[n + i] = (g / 255 - MEAN[1]) / STD[1]; x[2 * n + i] = (r / 255 - MEAN[2]) / STD[2]; });
    const map = Object.values(await find.run({ [find.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, th, tw]) }))[0].data, fresh = new Map(), todo = [], out = [];
    for (const [a, b, c, d] of boxes(map, tw, th)) {
      const bx = Math.round(a * w / tw), by = Math.round(b * h / th), bw = Math.min(w - bx, Math.round((c - a) * w / tw)), bh = Math.min(h - by, Math.round((d - b) * h / th)); if (bw < 4 || bh < 6) continue;
      let hash = 2166136261; for (let y = by; y < by + bh; y++) for (let q = (y * w + bx) * 4, e = q + bw * 4; q < e; q += 4) hash = Math.imul(hash ^ (px[q] | px[q + 1] << 8 | px[q + 2] << 16), 16777619); const key = `${bw}x${bh}:${hash >>> 0}`, l = { box: [bx, by, bw, bh], key, wide: Math.max(16, Math.min(1600, Math.round(bw / bh * TALL))) }; const had = kept.get(key) || fresh.get(key); if (had) { fresh.set(key, had); out.push({ ...had, box: l.box }); } else todo.push(l);
    }
    // Lines of about the same length are read together.
    todo.sort((a, b) => a.wide - b.wide); for (let i = 0; i < todo.length;) {
      const l = [todo[i]]; let j = i + 1; while (j < todo.length && l.length < 8 && todo[j].wide <= l[0].wide * 1.25 + 24) l.push(todo[j++]); i = j; const W = Math.ceil(l.at(-1).wide / 8) * 8, m = W * TALL, t = new Float32Array(l.length * 3 * m);
      l.forEach((z, q) => { const o = q * 3 * m, [bx, by, bw, bh] = z.box; scale(px, w, bx, by, bw, bh, z.wide, TALL, (p, b, g, r) => { const at = o + ((p / z.wide) | 0) * W + p % z.wide; t[at] = b / 127.5 - 1; t[at + m] = g / 127.5 - 1; t[at + 2 * m] = r / 127.5 - 1; }); });
      const r = Object.values(await rd.run({ [rd.inputNames[0]]: new ort.Tensor('float32', t, [l.length, 3, TALL, W]) }))[0], [, T, C] = r.dims, v = r.data;
      l.forEach((z, q) => { let s = '', last = 0, sum = 0, c = 0; for (let y = 0; y < T; y++) { const o = (q * T + y) * C; let best = 0; for (let k = 1; k < C; k++) if (v[o + k] > v[o + best]) best = k; if (best && best !== last) { s += letters[best] ?? ''; sum += v[o + best]; c++; } last = best; } const g = { text: s.trim(), sure: c ? sum / c : 0 }; fresh.set(z.key, g); out.push({ ...g, box: z.box }); });
    }
    kept = fresh; return order(out.filter((l) => l.sure >= 0.6 && /[\p{L}\p{N}]/u.test(l.text)));
  }
  up.then(() => parentPort.postMessage({ ready: true }), (e) => parentPort.postMessage({ dead: String(e.message || e) }));
  let line = Promise.resolve(); parentPort.on('message', ({ id, ...a }) => { line = line.then(() => read(a)).then((r) => parentPort.postMessage({ id, r }), (e) => parentPort.postMessage({ id, e: String(e.message || e) })); });
}

/** Started with the first look and closed again after some minutes, so that it costs nothing while nobody needs it. */
class Reader {
  constructor(dir, { log = () => {}, rest = 240000, threads = Math.max(1, Math.min(4, (os.cpus().length || 2) >> 1)) } = {}) { Object.assign(this, { dir, log, rest, threads, n: 0, wait: new Map() }); }
  start() {
    if (this.w) return; const w = this.w = new Worker(__filename, { workerData: { reader: this.dir, threads: this.threads } }); w.unref(); const end = (why) => { if (this.w !== w) return; this.w = null; if (why) this.log('reader: ' + why); for (const x of this.wait.values()) x.no(new Error('I could not read the screen.')); this.wait.clear(); };
    w.on('message', (m) => { if (m.dead) { end(m.dead); return void w.terminate(); } const x = this.wait.get(m.id); if (!x) return; this.wait.delete(m.id); m.e ? x.no(new Error(m.e)) : x.ok(m.r); }); w.on('error', (e) => end(e.message)); w.on('exit', () => end(''));
  }
  /** px: the picture, four bytes for each point (blue, green, red, nothing). Gives lines with their text and [x, y, width, height]. */
  read(px, w, h, o = {}) { this.start(); clearTimeout(this.t); this.t = setTimeout(() => this.stop(), this.rest); this.t.unref?.(); return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no }); this.w.postMessage({ id, px, w, h, ...o }); }); }
  stop() { const w = this.w; this.w = null; clearTimeout(this.t); w?.terminate(); for (const x of this.wait.values()) x.no(new Error('Stopped')); this.wait.clear(); }
}
module.exports = { Reader, boxes, order };
