// The one question about learning together. His thread comes in from the left, the threads of all the others from the right, and they meet in one
// place. The small lights on them are lessons: some go there, more come back.
const TAU = Math.PI * 2, OTHERS = 17, SAMPLES = ['Spotify on Windows: Ctrl+K for “search”', 'Netflix on Windows: opens in the browser', 'npm, “port busy”: solved by ending the program that used the port'];
const bez = (p, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p[0] + b * p[2] + c * p[4] + d * p[6], a * p[1] + b * p[3] + c * p[5] + d * p[7]]; }, ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

export class Together {
  /** ready: now is a good moment. opened, closed: the page makes room, and goes back to how it was. */
  constructor(o) {
    Object.assign(this, o); const { $, box } = this; this.on = false; this.cv = $('canvas', box); this.g = this.cv.getContext('2d');
    $('.share', box).onclick = () => this.ask('sharing', 'answer', true); $('.keep', box).onclick = () => this.ask('sharing', 'answer', false); $('.exact', box).onclick = () => this.turn(); $('.later', box).onclick = () => this.ask('sharing', 'later');
    addEventListener('keydown', (e) => { if (this.on && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); this.more ? this.turn() : this.ask('sharing', 'later'); } }, true);
  }
  got(m) { if (m.open === false) return this.close(); if (m.open) this.open(m.view); }
  /** Between the short version and every detail. */
  turn(on = !this.more) { const { $, box } = this; this.more = on; box.classList.toggle('exactly', on); box.scrollTop = 0; $('.what', box).hidden = on; $('.details', box).hidden = !on; $('.exact', box).textContent = on ? 'Back to the short version' : 'Read exactly what happens'; $('.exact', box).setAttribute('aria-expanded', on); }
  open(v) {
    if (this.on) return; const { $, el, box } = this, own = v.own.filter((x) => x.good).slice(0, 3).map((x) => x.text); this.on = true; this.opened(); this.turn(false); box.hidden = false;
    $('.mine', box).replaceChildren(...(own.length ? own : SAMPLES).map((t) => el('li', { textContent: t }))); $('.which', box).textContent = own.length ? 'What I would send now' : 'What I would send, for example';
    const r = (n) => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x); }; this.lines = Array.from({ length: OTHERS }, (_, i) => ({ y: (i / (OTHERS - 1) - 0.5) * 2, bend: r(i + 1), at: r(i + 40), speed: 0.05 + r(i + 80) * 0.05, out: r(i + 7) > 0.4 })); this.t0 = this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame((t) => this.frame(t)); $('h1', box).focus({ preventScroll: true });
  }
  close() { if (!this.on) return; this.on = false; cancelAnimationFrame(this.raf); this.box.hidden = true; this.closed(); }
  frame(t) { if (!this.on) return; this.raf = requestAnimationFrame((x) => this.frame(x)); const early = t - this.t0 < 2600; if (this.still() ? !early && t - this.last < 1000 : t - this.last < (early ? 14 : this.soft ? 90 : 32)) return; this.last = t; this.draw((t - this.t0) / 1000); }
  draw(T) {
    const cv = this.cv, d = this.soft ? 0.7 : Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = this.g, css = getComputedStyle(document.body), glow = css.getPropertyValue('--glow').trim(), light = css.getPropertyValue('--light').trim(), still = this.still(), S = still ? 0 : T, x0 = W * 0.42, y0 = H * 0.52; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const curve = (p, upto) => { g.beginPath(); for (let i = 0; i <= 60 * upto; i++) { const [x, y] = bez(p, i / 60); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }, dot = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#fff'); q.addColorStop(0.25, light); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.globalAlpha = a; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const inn = still ? 1 : ease(T / 1.5), mine = [-10, H * 0.72 + Math.sin(S * 0.3) * 5, W * 0.16, H * 0.72, W * 0.26, y0, x0, y0], fan = this.lines.map((l) => { const s = Math.sin(S * 0.25 + l.bend * TAU) * 7; return [W + 10, y0 + l.y * H * 0.47 + s, W * (0.86 - l.bend * 0.1), y0 + l.y * H * 0.39 + s, W * (0.6 + l.bend * 0.08), y0, x0, y0]; });
    fan.forEach((p, i) => { g.strokeStyle = glow; g.globalAlpha = 0.34 + this.lines[i].bend * 0.3; g.lineWidth = 1; curve(p, still ? 1 : ease((T - 0.5 - i * 0.045) / 1.4)); });
    g.strokeStyle = light; for (const [w, a] of [[20, 0.04], [9, 0.09], [2, 0.95]]) { g.lineWidth = w; g.globalAlpha = a; curve(mine, inn); }
    if (T > 2 || still) { const a = still ? 1 : Math.min(1, (T - 2) / 0.8); dot(x0, y0, 34 + 3 * Math.sin(S * 1.1), 0.9 * a); fan.forEach((p, i) => { const l = this.lines[i], u = (l.at + S * l.speed) % 1, [x, y] = bez(p, l.out ? 1 - u : u); dot(x, y, 7, a * 0.9 * Math.sin(u * Math.PI)); }); for (const [o, back] of [[0, 0], [0.34, 1], [0.67, 1]]) { const u = (o + S * 0.09) % 1, [x, y] = bez(mine, back ? 1 - u : u); dot(x, y, 9, a * Math.sin(u * Math.PI)); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
