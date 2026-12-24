// The voice scene. Your voice becomes the year rings of a tree: every sentence you read adds three rings, and their shape
// comes from the numbers he keeps of you. Another person's rings have another shape.
const TAU = Math.PI * 2, N = 220, PER = 3, HARM = 11, mb = (n) => Math.round(n / 1e6);
/** 192 numbers of a voice become one closed line: how far it bulges in and out on the way round. */
export function outline(vec) {
  const c = new Array(HARM * 2).fill(0), k = Math.sqrt(vec.length) / Math.sqrt(vec.length / c.length); vec.forEach((v, i) => { c[i % c.length] += v * k * (i % 4 < 2 ? 1 : -1); });
  return Array.from({ length: N + 1 }, (_, i) => { let r = 0; for (let h = 0; h < HARM; h++) r += (c[h * 2] * Math.cos((h + 2) * TAU * i / N) + c[h * 2 + 1] * Math.sin((h + 2) * TAU * i / N)) / Math.pow(h + 2, 0.85); return r; });
}
/** Draws the rings from the outside to the middle. part: how much of the newest three is there already. live: the ring that trembles while you talk. */
export function rings(cv, strands, { part = 1, live = null, seed = [], total = 5, size = 0.435, colour, now, turn = 0, line = 1.6, soft = false } = {}) {
  const d = soft ? 0.7 : Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const g = cv.getContext('2d'), R = Math.min(w, h) * size, count = total * PER, step = 0.8 / count, at = (j) => R * (1 - j * step); g.setTransform(d, 0, 0, d, w * d / 2, h * d / 2); g.clearRect(-w, -h, w * 2, h * 2); g.lineJoin = g.lineCap = 'round';
  const trace = (f, r, amp, upto) => { g.beginPath(); for (let i = 0; i <= N * upto; i++) { const a = TAU * i / N - Math.PI / 2 + turn, q = r + f[i] * amp; i ? g.lineTo(Math.cos(a) * q, Math.sin(a) * q) : g.moveTo(Math.cos(a) * q, Math.sin(a) * q); } if (upto >= 1) g.closePath(); g.stroke(); };
  strands.forEach((f, s) => { for (let k = 0; k < PER; k++) { const j = s * PER + k, p = s === strands.length - 1 ? Math.max(0, Math.min(1, part * 1.5 - k * 0.25)) : 1; if (!p) continue; g.strokeStyle = colour; g.globalAlpha = 0.95 - 0.5 * (j / count); g.lineWidth = line * (k ? 0.7 : 1.25); trace(f, at(j), R * 0.075 * (1 - 0.55 * j / count), p); } });
  seed.forEach((f, i) => { g.strokeStyle = colour; g.globalAlpha = 0.95; g.lineWidth = line * 1.1; trace(f, R * (0.15 - 0.05 * i), R * 0.012, 1); });   // your yes, in the middle
  if (live && strands.length < total) { g.strokeStyle = now; g.globalAlpha = 1; g.lineWidth = line * 1.5; trace(live, at(strands.length * PER), R * 0.075, live.upto ?? 1); } g.globalAlpha = 1;
}

export class Voice {
  /** opened, closed: the page makes room, and goes back to how it was. level: how loud you are at this moment. */
  constructor({ box, $, el, ask, opened, closed, level, chime, name, soft = false }) {
    Object.assign(this, { box, $, el, ask, opened, closed, level, chime, name, soft }); this.on = false; this.v = null; this.lines = []; this.part = 1; this.loud = 0; this.cv = $('canvas', box); if (soft) this.cv.getContext('2d', { willReadFrequently: true }); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.on) { e.stopImmediatePropagation(); e.preventDefault(); this.ask('who', 'leave'); } }, true);
  }
  got(m) {
    const was = this.v; this.v = m.view; this.changed?.(m.view); if (m.words !== undefined) return this.light(m.words); if (m.open === false) return this.close(); if (m.open && !this.on) { if (this.opened() === false) return this.ask('who', 'leave'); this.on = true; this.box.hidden = false; this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); this.lines = []; }
    if (!this.on) return; this.done = m.get?.stage === 'download' ? m.get.done / (m.get.total || 1) : m.get ? 1 : 0; this.seed = m.view.ayes.map(outline); const n = m.view.strands.length; if (n > this.lines.length) { this.lines = m.view.strands.map(outline); this.part = this.calm ? 1 : 0; } else if (n < this.lines.length) this.lines = m.view.strands.map(outline); if (m.chime) this.chime('wake'); this.paint(m, was);
  }
  close() { if (!this.on) return; this.on = false; cancelAnimationFrame(this.raf); this.box.hidden = true; this.closed(); }
  paint(m) {
    const { $, el, box, v } = this, s = v.stage, n = this.name(), B = (t, what, c) => { const b = el('button', { className: c, textContent: t }); b.onclick = () => this.ask('who', what); return b; };
    const big = { get: 'One moment, I am getting ready', say: v.strands.length ? 'Now your yes' : 'I would like to know your voice', done: `Now I know you${n ? ', ' + n : ''}`, fail: 'That did not work' }[s] || v.line, h = $('h1', box), key = `${s}${v.at}`;
    if (key !== this.key) { this.key = key; h.replaceChildren(...(['read', 'yes'].includes(s) ? big.split(' ').flatMap((w, i) => [i ? ' ' : '', el('span', { textContent: w })]) : [big])); h.classList.toggle('read', ['read', 'yes'].includes(s)); if (!this.calm) h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 }); }
    const get = m.get ? m.get.stage === 'download' ? `Downloading, ${mb(m.get.done)} of ${mb(m.get.total)} MB. This is only needed once.` : 'Checking it' : '';
    $('.how', box).textContent = { get: get || (v.here ? '' : `I need one more part, a download of ${mb(v.size)} MB.`), say: v.strands.length ? 'It is a short word, so I listen to it three times.' : 'I keep only numbers, never the sound, and they stay on this computer.', read: `Read this out loud, the way you normally talk. Sentence ${v.at + 1} of ${v.lines}.`, yes: v.at === 1 ? 'Say it once more.' : v.at === 2 ? 'And the last one.' : 'Say it out loud.', done: 'Only you can tell me what to do. Others get music, the weather, a timer and answers to questions. A good recording of you could still fool me.', fail: v.hint }[s] || '';
    $('.hint', box).textContent = s === 'fail' ? '' : v.hint; const row = $('.row', box), rk = `${s === 'done' ? 1 : s === 'fail' ? 2 : 0}`; if (row.dataset.k !== rk) { row.dataset.k = rk; row.replaceChildren(...(s === 'done' ? [B('Good', 'leave', 'yes')] : s === 'fail' ? [B('Try again', 'teach', 'yes'), B('Not now', 'leave', 'no')] : [B('Not now', 'leave', 'quiet')])); row.querySelector('.yes')?.focus({ preventScroll: true, focusVisible: false }); }
    box.dataset.at = s;
  }
  /** The words he has already heard light up while you read. */
  light(n) { this.box.querySelectorAll('h1 span').forEach((e, i) => e.classList.toggle('on', i < n)); }
  /** soft: without a graphics card his strength belongs to listening, so he draws less often. */
  frame(t) {
    if (!this.on) return; this.raf = requestAnimationFrame((x) => this.frame(x)); if (this.soft && t - this.last < 80) return; const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t; if (this.part < 1) this.part = Math.min(1, this.part + dt / 1.3); const l = ['read', 'yes'].includes(this.v?.stage) ? this.level() : 0; this.loud += (Math.min(1, l * 7) - this.loud) * (l * 7 > this.loud ? 0.5 : 0.12);
    const c = getComputedStyle(document.body), s = this.v?.stage, idle = ['get', 'say', 'fail'].includes(s) && !this.lines.length, live = (s === 'read' && this.part >= 0.6) || idle ? Array.from({ length: N + 1 }, (_, i) => { const a = TAU * (i % N) / N; return this.calm ? 0 : this.loud * (Math.sin(a * 9 + t / 170) * 0.8 + Math.sin(a * 14 - t / 120) * 0.6 + Math.sin(a * 5 + t / 260) * 0.7); }) : null;
    if (idle) live.upto = s === 'get' ? Math.max(0.004, this.v.here ? 1 : this.done) : 1; const sig = `${this.part}${s}${this.lines.length}${this.seed?.length}${live?.upto}${this.cv.clientWidth}${this.cv.clientHeight}`; if ((!live || idle) && sig === this.sig) return; this.sig = sig; rings(this.cv, this.lines, { soft: this.soft, part: this.part, live, seed: this.seed, colour: c.getPropertyValue('--light').trim(), now: c.getPropertyValue(idle ? '--soft' : '--green').trim() || '#fff' });
  }
}
