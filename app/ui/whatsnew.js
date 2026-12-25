// What is new. One thread of his light runs through the window, and it draws every new thing in a single line. Going on means
// following the thread to the next one. While he talks, the thread trembles with his voice.
const TAU = Math.PI * 2, STRANDS = 5, LEFT = -130;
/** Lines that begin at -130,0 and end at 130,0 without lifting the pen. Up is minus. */
const PEAK = 'M-130 0L-92 0L-40-66L-24-50L8-88L8-138C24-150 36-128 56-140L56-110C38-98 24-120 8-108L8-88L42-42L56-54L96 0L130 0';
const sun = () => { let p = 'M-130 0L-54 0'; const at = (r, a) => `${(Math.cos(a) * r).toFixed(1)} ${(-Math.sin(a) * r).toFixed(1)}`; for (let i = 0; i < 7; i++) { const a = Math.PI * (1 - (i + 0.5) / 7), z = Math.PI * (1 - (i + 1) / 7); p += `A54 54 0 0 1 ${at(54, a)}L${at(i % 2 ? 92 : 118, a)}L${at(54, a)}A54 54 0 0 1 ${at(54, z)}`; } return p + 'L130 0'; };
/** A coil: the line winds in to the middle, turns there and winds out again, with the small ripple of a voice in it. */
const rings = () => { const p = [], R = 80, A = Math.PI * 4, B = Math.PI * 4.5, C = -R * A / B, a0 = Math.PI / 2 - A, put = (th, a) => { const r = R * th / B * (1 + 0.028 * Math.sin(a * 9 + th * 0.8) * Math.min(1, th / 5) * Math.min(1, (B - th) / 1.5)); p.push(`L${(Math.cos(a) * r).toFixed(1)} ${(C + Math.sin(a) * r).toFixed(1)}`); }; for (let i = 119; i >= 0; i--) put(A * i / 120, a0 + A * i / 120); for (let i = 1; i <= 135; i++) put(B * i / 135, a0 + Math.PI + B * i / 135); return 'M-130 0L0 0' + p.join('') + `C${R} -30 94 0 130 0`; };
export const LINES = {
  tongues: 'M-130 0L0 0A64 64 0 0 1-64-64L64-64L-64-64A64 64 0 0 1 0-128A64 64 0 0 1 64-64A64 64 0 0 1 0 0A28 64 0 0 1 0-128A28 64 0 0 1 0 0L130 0',
  phone: 'M-130 0L-26 0A12 12 0 0 1-38-12L-38-126A12 12 0 0 1-26-138L26-138A12 12 0 0 1 38-126L38-12A12 12 0 0 1 26 0L-26 0L0 0L0-14L-14-14L14-14L0-14L0 0L130 0',
  mike: 'M-130 0L-88 0L-88-66L-72-66L-72-88L-72-44L-72-66L-54-66L-54-112L-54-20L-54-66L-36-66L-36-92L-36-40L-36-66L-18-66L-18-134L-18 2L-18-66L0-66L0-104L0-28L0-66L18-66L18-140L18 8L18-66L36-66L36-96L36-36L36-66L54-66L54-116L54-16L54-66L72-66L72-84L72-48L72-66L88-66L88 0L130 0',
  mails: 'M-130 0L-78 0L-78-104L0-44L78-104L-78-104L78-104L78 0L-78 0L130 0',
  night: 'M-130 0L0 0A64 64 0 1 1 8-127A52 52 0 0 0 60-42A64 64 0 0 1 0 0L130 0',
  meetings: 'M-130 0L-52 0L-52-44L-6-44L-52-44L-52-74L30-74L-52-74L-52-104L30-104L-52-104L-52-138L52-138L52 0L-52 0L130 0',
  home: 'M-130 0L-58 0L-58-70L-84-70L0-140L84-70L58-70L58 0L18 0L18-46L-18-46L-18 0L-58 0L130 0',
  voice: rings(), missions: PEAK, morning: sun(),
  wakes: 'M-130 0L-46 0L-32-29A54 54 0 0 1-42-108A20 20 0 1 1-9-127A54 54 0 0 1 0-128L0-74L26-58L0-74L0-128A54 54 0 0 1 9-127A20 20 0 1 1 42-108A54 54 0 0 1 32-29A54 54 0 0 1-32-29A54 54 0 0 0 32-29L46 0L130 0',
  undo: 'M-130 0L34 0C104 0 104-96 34-96L-62-96L-30-126L-62-96L-30-66L-62-96L34-96C104-96 104 0 34 0L130 0',
  use: 'M-130 0L-46 0L-46-138L56-44L10-44L32 0L6 0L-15-35L-46-4L-15-35L6 0L130 0',
  computer: 'M-130 0L-100 0L-74-26L-74-72L-36-72L-20-102L8-44L24-72L74-72L74-120L-74-120L-74-26L74-26L74-72L74-26L100 0L-100 0L100 0L130 0',
  skills: 'M-130 0L52 0L52-36C52-46 60-44 66-44C82-44 82-72 66-72C60-72 52-70 52-80L52-112L16-112C6-112 8-120 8-126C8-142-20-142-20-126C-20-120-18-112-28-112L-60-112L-60-80C-60-70-52-72-46-72C-30-72-30-44-46-44C-52-44-60-46-60-36L-60 0L52 0L130 0',
  lessons: 'M-130 0L-84 0L-84-98C-54-116-20-112 0-90L0 10C-20-10-54-14-84 0C-54-14-20-10 0 10C20-10 54-14 84 0L84-98C54-116 20-112 0-90L0 10C20-10 54-14 84 0L130 0',
  together: 'M-130 0L-60 0A52 52 0 0 0 -60-104A52 52 0 0 0 -60 0L0 0A52 52 0 0 0 0-104A52 52 0 0 0 0 0L60 0A52 52 0 0 0 60-104A52 52 0 0 0 60 0L130 0',
  jobs: 'M-130 0C-112 0-104-40-90-62C-60-12 60-12 90-62C66-102 30-102 0-102L0-84A22 22 0 0 1 0-40A22 22 0 0 1 0-84L0-102C-30-102-66-102-90-62C-60-12 60-12 90-62C104-40 112 0 130 0',
  first: 'M-130 0L-54 0L-30-34L58-34A20 20 0 0 0 78-54L78-110A20 20 0 0 0 58-130L-58-130A20 20 0 0 0-78-110L-78-54A20 20 0 0 0-58-34L-48-34L-54 0L130 0',
  again: 'M-130 0L-44 0L-44-132L44-132L44 0L0-38L-44 0L0-38L44 0L130 0',
  sky: 'M-130 0L-58 0A30 30 0 0 1 -58.0 -60.0A42 42 0 0 1 8.3 -96.3A30 30 0 0 1 12.3 -107.4L-15.2 -123.8L12.3 -107.4A30 30 0 0 1 20.2 -116.2A30 30 0 0 1 30.9 -121.2L25.7 -142.5L30.9 -121.2A30 30 0 0 1 42.7 -121.6A30 30 0 0 1 53.8 -117.5L70.7 -144.7L53.8 -117.5A30 30 0 0 1 62.4 -109.4A30 30 0 0 1 67.3 -98.6L88.7 -103.4L67.3 -98.6A30 30 0 0 1 67.5 -86.8A30 30 0 0 1 63.2 -75.8L90.1 -58.4L63.2 -75.8A30 30 0 0 1 55.0 -67.3A34 34 0 0 0 25.9 -59.9A42 42 0 0 0 5.2 -98.3A42 42 0 0 1 25.9 -59.9A34 34 0 0 1 48 0L-63 0L130 0',
  rest: 'M-130 0C-70 0-6 0 0-22L0-92C-4-112-16-128-36-134C-16-128-4-112 0-92C-108-170-124-44 0-60C-92-52-70 14 0-24C70 14 92-52 0-60C124-44 108-170 0-92C4-112 16-128 36-134C16-128 4-112 0-92L0-22C6 0 70 0 130 0',
};
/** A line as points, the same distance apart, with corners as round as a thread has them. f: 1 inside the drawing, 0 where the thread runs free. */
const cache = new Map(); function points(k) {
  if (cache.has(k)) return cache.get(k); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', LINES[k] || LINES.rest); const L = p.getTotalLength(), n = Math.round(L / 2.2), raw = Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength(L * i / n); return [q.x, q.y]; });
  const soft = raw.map((_, i) => { let x = 0, y = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = raw[Math.max(0, Math.min(n, i + j))], g = 3 - Math.abs(j); x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; });
  const out = soft.map(([x, y], i) => { const a = soft[Math.max(0, i - 3)], b = soft[Math.min(n, i + 3)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); return { x, y, nx: d > 2 ? -dy / d : 0, ny: d > 2 ? dx / d : 0 }; }); cache.set(k, out); return out;
}
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class WhatsNew {
  /** ready: he can be shown now. opened, closed: the page makes room, and goes back to how it was. voice: how loud he is, in 32 pitches. still: less movement. soft: this computer has no graphics card, so the processor draws, in a lighter way. */
  constructor(o) {
    Object.assign(this, o); const { $, box } = this; this.on = false; this.v = null; this.cv = $('canvas', box); this.g = this.cv.getContext('2d', this.soft ? { willReadFrequently: true } : {}); this.pos = 0; this.drawn = []; this.spec = new Float32Array(33);
    addEventListener('keydown', (e) => { if (!this.on || e.ctrlKey || e.altKey || e.metaKey) return; if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); this.ask('whatsnew', 'leave', 'skip'); } else if (e.key === 'ArrowRight') this.go(this.v.at + 1); else if (e.key === 'ArrowLeft') this.go(this.v.at - 1); }, true);
    box.addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible')) this.stay(); }); box.addEventListener('pointerover', (e) => { if (e.target.closest('button')) this.stay(); });
  }
  get pages() { return this.v ? [...this.v.list, ...(this.v.small.length ? [{ k: 'rest', name: 'Smaller things' }] : [])] : []; }
  go(i) { if (i >= 0 && i < this.pages.length) this.ask('whatsnew', 'page', i); }
  stay() { if (this.on && !this.stays) { this.stays = true; this.until = 0; this.ask('whatsnew', 'stay'); } }
  got(m) {
    this.v = m.view; this.changed?.(m.view); if (m.open === false) { clearTimeout(this.t); return this.close(); }
    if (m.open) { clearTimeout(this.t); const look = () => { if (this.ready()) return this.ask('whatsnew', 'up'); this.t = setTimeout(look, 300); }; return look(); }
    if (m.go) { if (!this.ready()) return this.ask('whatsnew', 'leave', 'gone'); return this.open(); } if (!this.on) return; if (m.rest && !this.stays) { this.until = performance.now() + m.rest; this.rest = m.rest; } if (m.view.at !== this.at) this.paint();
  }
  open() { if (this.on) return; this.until = 0; this.opened(); this.on = true; this.stays = false; this.at = -1; this.drawn = []; this.pos = this.from = this.v.at; this.box.hidden = false; this.last = performance.now(); this.paint(); this.raf = requestAnimationFrame((t) => this.frame(t)); }
  close() { if (!this.on) return; this.on = false; cancelAnimationFrame(this.raf); this.box.hidden = true; this.closed(); }
  paint() {
    const { $, el, box, v } = this, at = this.at = v.at, l = this.pages, x = l[at], last = at === l.length - 1, small = x.k === 'rest', B = (t, c, f) => { const b = el('button', { className: c, textContent: t }); b.onclick = f; return b; }; this.until = 0;
    this.from = this.pos; this.since = performance.now(); this.drawn[at] ??= this.still() ? 1 : 0;
    const row = $('.row', box), had = row.contains(document.activeElement); $('h1', box).textContent = small ? 'And the smaller things' : x.title; $('.how', box).textContent = small ? '' : x.text; $('.small', box).replaceChildren(...(small ? v.small.map((t) => el('li', { textContent: t })) : [])); $('.say', box).replaceChildren(...(small ? ['To see this again, say', el('q', { textContent: 'What’s new?' })] : ['Or say', el('q', { textContent: x.ask[0].toUpperCase() + x.ask.slice(1) })]));
    row.replaceChildren(...(small ? [] : [B('Try it', 'yes', () => this.ask('whatsnew', 'try'))]), B(last ? 'Done' : 'Next', last ? 'yes' : 'no', () => last ? this.ask('whatsnew', 'leave', 'done') : this.ask('whatsnew', 'next'))); if (had || document.activeElement === document.body) row.lastChild.focus({ preventScroll: true, focusVisible: false });
    const nav = $('nav', box); if (nav.dataset.n !== String(l.length)) { nav.dataset.n = l.length; $('ol', nav).replaceChildren(...l.map((y, i) => el('li', {}, B(y.name, '', () => this.go(i))))); $('.quiet', nav).onclick = () => this.ask('whatsnew', 'leave', 'skip'); } [...$('ol', nav).children].forEach((li, i) => { const b = li.firstChild; b.classList.toggle('seen', i < at); i === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }); $('.quiet', nav).hidden = last;
    if (!this.still()) for (const e of box.querySelectorAll('h1, .tell, .say')) e.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 650 });
  }
  frame(t) {
    if (!this.on) return; this.raf = requestAnimationFrame((x) => this.frame(x)); const dt = Math.min(0.1, (t - this.last) / 1000), s = this.voice(), loud = s.reduce((m, v) => Math.max(m, v), 0), moving = this.pos !== this.at || this.drawn[this.at] < 1; if (!moving && t - this.last < (loud >= 0.02 ? this.soft ? 80 : 30 : this.still() ? 1000 : this.soft ? 250 : 48)) return; if (moving && this.soft && t - this.last < 40) return; this.last = t; const w = this.until ? Math.max(0, (this.until - t) / this.rest) : 1; if (w !== this.bar) this.box.style.setProperty('--left', this.bar = +w.toFixed(3));   // at rest it only breathes, and the line under the name says when he goes on
    s.forEach((v, i) => { this.spec[i] += (v - this.spec[i]) * (v > this.spec[i] ? 0.6 : 0.25); }); const p = this.still() ? 1 : Math.min(1, (t - this.since) / 1200); this.pos = p === 1 ? this.at : this.from + (this.at - this.from) * ease(p); if (this.drawn[this.at] < 1 && t - this.since > 250) this.drawn[this.at] = Math.min(1, this.drawn[this.at] + dt / 2.1); this.draw(t / 1000);
  }
  draw(T) {
    const cv = this.cv, d = this.soft ? 0.7 : Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } const g = this.g, c = getComputedStyle(document.body), glow = c.getPropertyValue('--glow').trim(), light = c.getPropertyValue('--light').trim();
    const say = this.$('.say', this.box), base = this.$('.tell', this.box).offsetTop, cx = say.offsetWidth ? say.offsetLeft + say.offsetWidth / 2 : W * 0.72, k = Math.min(base * 0.86 / 150, W * 0.52 / 210), quiet = this.still(); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    const paint = g.createLinearGradient(0, 0, W, 0); paint.addColorStop(0, glow); paint.addColorStop(0.5, light); paint.addColorStop(0.8, light); paint.addColorStop(1, glow);
    for (let i = Math.max(0, Math.floor(this.pos)); i <= Math.min(this.pages.length - 1, Math.ceil(this.pos)); i++) {
      const X = (i - this.pos) * W, fig = points(this.pages[i].k), a = cx + LEFT * k, b = cx - LEFT * k, free = (from, to) => { const n = Math.max(2, Math.round((to - from) / 9)); return Array.from({ length: n }, (_, j) => ({ x: from + (to - from) * j / n, y: 0, nx: 0, ny: 1, f: 0 })); };
      const line = [...free(0, a), ...fig.map((q) => ({ x: cx + q.x * k, y: q.y * k, nx: q.nx, ny: q.ny, f: step(-128, -98, q.x) * step(128, 98, q.x) })), ...free(b, W + 12)], upto = this.drawn[i] === undefined ? 0 : this.drawn[i] >= 1 ? line.length : Math.round(line.length * ease(this.drawn[i])); if (!upto) continue;
      for (let s = 0; s < STRANDS; s++) {
        const v = s / (STRANDS - 1) * 2 - 1, path = new Path2D(); for (let j = 0; j < upto; j++) { const q = line[j], u = q.x / W * 2 - 1, wx = q.x + i * W, loud = this.spec[Math.min(31, Math.round(Math.abs(u) * 31))], open = 1 - q.f, tide = quiet ? 0 : T; const off = v * (q.f * (2.6 + 1.7 * Math.sin(j / 46 + v * 2 + tide * 0.5)) + open * (3 + 8 * Math.sin(wx / 210 + tide * 0.35 + v))) + loud * (open * 30 + q.f * 4) * Math.sin(j * (0.34 + 0.05 * s) - T * 13 + s * 1.7), lift = open * Math.sin(wx / 260 - tide * 0.3) * 5; const x = X + q.x + q.nx * off, y = base + q.y + q.ny * off + lift; j ? path.lineTo(x, y) : path.moveTo(x, y); }
        g.strokeStyle = paint; if (s === 2) for (const [w, a] of this.soft ? [[9, 0.11]] : [[7, 0.08], [14, 0.045], [24, 0.025]]) { g.globalAlpha = a; g.lineWidth = w; g.stroke(path); } g.globalAlpha = s === 2 ? 0.95 : 0.5; g.lineWidth = s === 2 ? 1.7 : 1; g.stroke(path);
      }
      if (upto < line.length) { const q = line[upto - 1], x = X + q.x, y = base + q.y, r = g.createRadialGradient(x, y, 0, x, y, 26); r.addColorStop(0, '#fff'); r.addColorStop(0.2, light); r.addColorStop(1, 'transparent'); g.fillStyle = r; g.globalAlpha = 0.9; g.fillRect(x - 26, y - 26, 52, 52); }   // where the pen is
    } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
