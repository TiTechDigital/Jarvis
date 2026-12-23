'use strict';
// Tells his own voice, coming back from the speakers into the microphone, from yours.
// The window knows exactly what it is playing, so with every bit of microphone sound it sends how
// loud he was at that moment, in four tones from deep to high. Two signs must agree before it is you:
// - the untouched microphone is louder, in some tone, than his echo can be. How strongly and how late
//   he comes back in your room is learned while he talks;
// - the cleaned microphone, where his voice is taken out, still has a good part of that sound left.
// At first the cleaned one can swallow you completely. So far louder than he has ever come back is enough on its own.
const HOP = 320, LAGS = 30;    // steps of 20 ms; sound may need up to 0.6 s from the speaker to the ear, for example with Bluetooth
const BOTH = { above: 1.5, need: 5, look: 12, share: 0.25 };   // found on recordings of the real app in three rooms: no false alarm in 55 s, you noticed after 0.3 s
const ONE = { above: 2, need: 7, look: 20 };                   // when there is no untouched microphone
const len = (v) => Math.hypot(v[0], v[1], v[2], v[3]), tones = (v) => typeof v === 'number' ? [v, 0, 0, 0] : v || [0, 0, 0, 0];

class Self {
  constructor() {
    this.ref = []; this.mine = false; this.quiet = 1; this.high = []; this.past = []; this.known = 0; this.long = 0; this.lag = -1; this.clear = false;   // clear: you are much louder than his echo right now
   
    this.noise = [5e-4, 5e-4, 5e-4, 5e-4]; this.back = [0.6, 0.6, 0.6, 0.6]; this.tail = [0, 0, 0, 0];
    this.mm = 0; this.m2 = 0; this.rm = 0; this.r2 = 0; this.cross = new Float64Array(LAGS);
  }
  /** samples: 80 ms of cleaned microphone. out: how loud he was in the same time, or nothing when he is silent. plain: how loud the untouched microphone was. Both in steps of 20 ms, four tones each. */
  push(samples, out, plain) {
    for (let i = 0, k = 0; i + HOP <= samples.length; i += HOP, k++) { let e = 0; for (let j = i; j < i + HOP; j++) e += samples[j] * samples[j]; e = Math.sqrt(e / HOP); const o = tones(out?.[k]); if (plain) this.step(tones(plain[k]), o, e); else this.step([e, 0, 0, 0], [len(o), 0, 0, 0]); }
  }
  /** The delay is the one at which the loudness of both rises and falls together. */
  time(m, r) {
    const k = 0.006, n = this.ref.length - 1; this.mm += k * (m - this.mm); this.rm += k * (r - this.rm); this.m2 += k * ((m - this.mm) ** 2 - this.m2); this.r2 += k * ((r - this.rm) ** 2 - this.r2);
    let top = 0, at = -1; for (let d = 0; d < LAGS; d++) { this.cross[d] += k * ((m - this.mm) * ((this.ref[n - d]?.[4] || 0) - this.rm) - this.cross[d]); if (this.cross[d] > top) { top = this.cross[d]; at = d; } }
    this.lag = top / (Math.sqrt(this.m2 * this.r2) + 1e-12) > 0.6 ? at : -1; this.known++;
  }
  step(m, r, clean) {
    m = tones(m); r = tones(r); const loud = len(m), his = len(r), o = clean === undefined ? ONE : BOTH;
    this.ref.push([...r, his]); if (this.ref.length > LAGS + 4) this.ref.shift(); const n = this.ref.length - 1, win = this.ref.slice(-LAGS), top = win.reduce((a, v) => Math.max(a, v[4]), 0);
    this.quiet = top > 0.004 ? 0 : this.quiet + 1; if (this.quiet) { this.high.length = this.past.length = 0; this.mine = false; this.tail.fill(0); return; }
    if (!this.mine) this.time(loud, his);
    const left = clean === undefined || (clean > 0.003 && clean > (loud + 0.001) * o.share); let above = false, far = false;
    for (let b = 0; b < 4; b++) {
      this.noise[b] = m[b] < this.noise[b] ? m[b] * 0.3 + this.noise[b] * 0.7 : this.noise[b] * 1.004;
      const most = win.reduce((a, v) => Math.max(a, v[b]), 0); let near = 0; if (this.lag >= 0) for (let d = Math.max(0, this.lag - 2); d <= this.lag + 2; d++) near = Math.max(near, this.ref[n - d]?.[b] || 0); else near = most * (clean === undefined ? 1.2 : 0.6);
      this.tail[b] = Math.max(near, this.tail[b] * 0.86);   // a room rings on
      const over = m[b] > Math.max(0.002, this.noise[b] * 2) + this.tail[b] * this.back[b] * o.above; const wide = clean !== undefined && this.known > 100 && m[b] > 0.01 + this.tail[b] * this.back[b] * 4; if (over) above = true; if (wide) far = true;
      // Learn how much of him comes back, tone by tone: up quickly, down slowly, and never from you.
      // Turned up speakers look the same as you at first. You stop after a sentence, they do not: after 2.5 s it is learned.
      if ((!this.mine || (!left && this.long > 125)) && this.tail[b] > (clean === undefined ? 0.004 : 0.012) && !(clean === undefined ? over : left)) { const x = Math.min(m[b] / this.tail[b], 3); this.back[b] += (x > this.back[b] ? this.mine ? 0.03 : wide ? 0.015 : 0.06 : this.known < 150 ? 0.03 : 0.01) * (x - this.back[b]); }
    }
    this.clear = Math.hypot(...this.tail.map((t, b) => t * this.back[b])) < loud * 0.35;
    const you = (left && above) || far; this.past.push(you); if (this.past.length > 200) this.past.shift(); this.high.push(you ? 1 : 0); while (this.high.length > o.look) this.high.shift();
    const c = this.high.reduce((a, b) => a + b, 0); this.mine = this.mine ? c >= 2 : c >= o.need; this.long = this.mine ? this.long + 1 : 0;
  }
  /** He is talking, or his last words are still in the room. */
  get talking() { return !this.quiet; }
  /** How many seconds ago you began. He is sure of you only after a while, and your first words must not be lost. */
  get began() { let i = this.past.length - 1, first = i, gap = 0; for (; i >= 0 && gap < 35; i--) if (this.past[i]) { first = i; gap = 0; } else gap++; return (this.past.length - first) * 0.02 + 0.35; }
  /** What is heard now is only himself. */
  get his() { return this.talking && !this.mine; }
}
/** Brings your voice to a good loudness. It learns only from your own sentences, so his echo is never made louder. */
class Volume {
  constructor() { this.by = 2.5; }
  heard(loud, secs) { if (loud < 3e-4 || secs < 0.4) return; const want = Math.min(12, Math.max(1, 0.05 / loud)); this.by += (want < this.by ? 0.6 : 0.35) * (want - this.by); }
  /** Down at once when it would be too loud, so nothing is ever distorted; up only with your next sentences. */
  fit(x) { let top = 0; for (const v of x) if (Math.abs(v) > top) top = Math.abs(v); if (top * this.by > 0.8) this.by = Math.max(1, 0.8 / top); }
  on(x) { if (this.by <= 1.01) return x; const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-1, Math.min(1, x[i] * this.by)); return o; }
}
module.exports = { Self, Volume };
