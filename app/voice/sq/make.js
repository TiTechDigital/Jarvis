'use strict';
// His Albanian hearing. The model comes straight from its author, in the format of another program (whisper.cpp).
// Here its numbers are put into the two files his own hearing reads. Those files lie next to this one without any numbers
// in them, and map.json says which number belongs where. Runs once, right after the download.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const HALF = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const s = i & 0x8000 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; HALF[i] = s * (e === 0 ? m * 2 ** -24 : e === 31 ? (m ? NaN : Infinity) : (1 + m / 1024) * 2 ** (e - 15)); }

/** Where each tensor lies in the author's file. */
function index(b) {
  let p = 0; const int = () => { const v = b.readInt32LE(p); p += 4; return v; }; if (int() !== 0x67676d6c) throw new Error('This is not the file it should be.'); p += 44; const mel = 4 * int() * int(); p += mel; for (let n = int(); n-- > 0;) { const l = int(); p += l; }
  const T = {}; while (p < b.length) { const dims = int(), len = int(), type = int(), d = []; for (let i = 0; i < dims; i++) d.push(int()); const name = b.toString('utf8', p, p + len), n = d.reduce((x, y) => x * y, 1); p += len; const size = type === 0 ? n * 4 : type === 1 ? n * 2 : type === 8 ? n / 32 * 34 : 0; if (!size || p + size > b.length) throw new Error(`Part ${name} cannot be read.`); T[name] = { type, n, wide: d[0], at: p }; p += size; }
  return T;
}
function floats(b, t) {
  const o = new Float32Array(t.n); if (t.type === 0) for (let i = 0; i < t.n; i++) o[i] = b.readFloatLE(t.at + i * 4); else if (t.type === 1) for (let i = 0; i < t.n; i++) o[i] = HALF[b.readUInt16LE(t.at + i * 2)];
  else for (let i = 0, p = t.at; i < t.n; p += 34) { const s = HALF[b.readUInt16LE(p)]; for (let k = 0; k < 32; k++, i++) o[i] = s * b.readInt8(p + 2 + k); } return o;
}
const turned = (a, wide) => { const o = new Float32Array(a.length), high = a.length / wide; for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) o[x * high + y] = a[y * wide + x]; return o; };
const even = (x) => { const f = Math.floor(x), r = x - f; return r > 0.5 || (r === 0.5 && f % 2 !== 0) ? f + 1 : f; };
/** One byte for each number: the largest one becomes 127. */
function small(a) { let top = 0; for (const v of a) { const x = Math.abs(v); if (x > top) top = x; } const s = Math.fround(Math.fround(2 * top) / 254) || 1, o = Buffer.allocUnsafe(a.length); for (let i = 0; i < a.length; i++) o.writeInt8(Math.max(-127, Math.min(127, even(Math.fround(a[i] / s)))), i); return o; }

/** The list of words is packed from its smallest to its largest number instead. */
function list(a) { let lo = 0, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const s = Math.fround(Math.fround(hi - lo) / 255) || 1, zero = even(Math.fround(-lo / s)), o = Buffer.allocUnsafe(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, even(Math.fround(a[i] / s)) + zero)); return o; }

/** from: the author's file. to: the folder his hearing is loaded from. */
function make(from, to) {
  const b = fs.readFileSync(from), T = index(b), map = JSON.parse(fs.readFileSync(path.join(__dirname, 'map.json'), 'utf8')), open = (f) => zlib.gunzipSync(fs.readFileSync(path.join(__dirname, f))); fs.mkdirSync(to, { recursive: true });
  for (const part of ['encoder', 'decoder']) {
    const o = open(part + '.onnx.gz');
    for (const [at, size, name, turn, tiny] of map[part]) { const t = T[name]; if (!t) throw new Error(`Part ${name} is missing.`); let a = floats(b, t); if (turn) a = turned(a, t.wide); (tiny ? (tiny === 2 ? list : small)(a) : Buffer.from(a.buffer, 0, size)).copy(o, at); }
    if (crypto.createHash('sha256').update(o).digest('hex') !== map.whole[part]) throw new Error('The Albanian hearing did not come out right.'); fs.writeFileSync(path.join(to, part + '.int8.onnx'), o);
  }
  fs.writeFileSync(path.join(to, 'tokens.txt'), open('tokens.txt.gz'));
}
module.exports = { make };
if (require.main === module && process.argv[3]) make(process.argv[2], process.argv[3]);
// In a helper of its own, so that nothing else has to wait meanwhile.
process.parentPort?.once('message', ({ data }) => { let bad = null; try { make(data.from, data.to); } catch (e) { bad = e.message; } process.parentPort.postMessage({ bad }); });
