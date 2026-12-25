'use strict';
// Mike's voice, made by the Piper project. It is loaded just as they publish it. His speech engine hands over "a" and "ɪ" as two
// sounds, and this voice knows them as one: join.bin goes behind the file and joins them. Runs once, right after the download.
// How join.bin is made: studio/mike/adapt.py
const fs = require('fs'), path = require('path'), crypto = require('crypto'), here = (f) => path.join(__dirname, f);
/** from: the voice as it was loaded. to: the folder his voice is loaded from. */
function make(from, to) {
  const map = JSON.parse(fs.readFileSync(here('map.json'), 'utf8')), h = crypto.createHash('sha256'); fs.mkdirSync(to, { recursive: true });
  const src = fs.openSync(from, 'r'), out = fs.openSync(path.join(to, 'model.onnx'), 'w'), b = Buffer.allocUnsafe(1 << 20), put = (x) => { h.update(x); for (let n = 0; n < x.length;) n += fs.writeSync(out, x, n); };
  try {
    for (let at = 0; at < map.size;) {
      const got = fs.readSync(src, b, 0, Math.min(b.length, map.size - at), at); if (!got) throw new Error('A part of his voice is missing.');
      for (const [where, hex] of map.change) Buffer.from(hex, 'hex').forEach((x, i) => { const p = where + i - at; if (p >= 0 && p < got) b[p] = x; });
      put(b.subarray(0, got)); at += got;
    }
    put(fs.readFileSync(here('join.bin')));
  } finally { fs.closeSync(src); fs.closeSync(out); }
  if (h.digest('hex') !== map.whole) throw new Error('His voice did not come out right.'); fs.copyFileSync(here('tokens.txt'), path.join(to, 'tokens.txt'));
}
module.exports = { make };
// In a helper of its own, so that nothing else has to wait meanwhile.
process.parentPort?.once('message', ({ data }) => { let bad = null; try { make(data.from, data.to); } catch (e) { bad = e.message; } process.parentPort.postMessage({ bad }); });
