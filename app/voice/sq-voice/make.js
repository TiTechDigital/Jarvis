'use strict';
// His Albanian voice. It comes straight from its author in two files. Here they become the one file his speech engine reads:
// frame.gz is that file without its numbers, and map.json says which number lies where. Runs once, right after the download.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
/** from: the two files of the author. to: the folder his voice is loaded from. */
function make(from, to) {
  const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'map.json'), 'utf8')), frame = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'frame.gz'))), h = crypto.createHash('sha256'); fs.mkdirSync(to, { recursive: true });
  const src = from.map((f) => fs.openSync(f, 'r')), out = fs.openSync(path.join(to, 'model.onnx'), 'w'), b = Buffer.allocUnsafe(1 << 20), put = (x) => { h.update(x); for (let n = 0; n < x.length;) n += fs.writeSync(out, x, n); };
  try { for (const [w, at, size] of map.parts) { if (!w) { put(frame.subarray(at, at + size)); continue; } for (let n = 0; n < size;) { const got = fs.readSync(src[w - 1], b, 0, Math.min(b.length, size - n), at + n); if (!got) throw new Error('A part of the Albanian voice is missing.'); put(b.subarray(0, got)); n += got; } } } finally { for (const f of [...src, out]) fs.closeSync(f); }
  if (h.digest('hex') !== map.whole) throw new Error('The Albanian voice did not come out right.'); fs.copyFileSync(path.join(__dirname, 'tokens.txt'), path.join(to, 'tokens.txt'));
}
module.exports = { make };
if (require.main === module && process.argv[4]) make(process.argv.slice(2, 4), process.argv[4]);
// In a helper of its own, so that nothing else has to wait meanwhile.
process.parentPort?.once('message', ({ data }) => { let bad = null; try { make(data.from, data.to); } catch (e) { bad = e.message; } process.parentPort.postMessage({ bad }); });
