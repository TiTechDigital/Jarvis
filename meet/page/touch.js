// What fingers and a mouse mean on the picture of the computer.
//   tap: click    hold: right click    hold, then move: drag    one finger: scroll    two fingers: zoom and move the picture
const FAR = 10, HOLD = 430, TWICE = 340, STEP = 26;

export class Touch {
  /** spot: a place on the glass as 0..1 of the computer's screen, or null outside. pinch: two fingers moved. */
  constructor({ glass, spot, send, pinch, buzz = () => {} }) {
    Object.assign(this, { spot, send, pinch, buzz, fingers: new Map(), mode: '', last: null });
    glass.addEventListener('pointerdown', (e) => { e.preventDefault(); try { glass.setPointerCapture(e.pointerId); } catch {} this.down(e); }); glass.addEventListener('pointermove', (e) => this.move(e)); for (const n of ['pointerup', 'pointercancel']) glass.addEventListener(n, (e) => this.up(e, n === 'pointercancel'));
    glass.addEventListener('contextmenu', (e) => e.preventDefault()); glass.addEventListener('wheel', (e) => { e.preventDefault(); this.roll(e.deltaY); }, { passive: false });
  }
  at(e) { return this.spot(e.clientX, e.clientY); }
  down(e) {
    const p = this.at(e); if (e.pointerType === 'mouse') { if (p) { this.send({ t: 'm', ...p }); this.send({ t: 'b', b: e.button === 2 ? 'right' : 'left', d: true }); this.mouse = e.button === 2 ? 'right' : 'left'; } return; }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); clearTimeout(this.wait);
    if (this.fingers.size === 2) { if (this.mode === 'drag') this.send({ t: 'b', b: 'left', d: false }); this.mode = 'pinch'; this.two = this.pair(); return; } if (this.fingers.size > 2 || !p) { this.mode = 'none'; return; }
    this.mode = 'tap'; this.from = { x: e.clientX, y: e.clientY, p }; this.wait = setTimeout(() => { if (this.mode === 'tap') { this.mode = 'hold'; this.buzz(); } }, HOLD);
  }
  move(e) {
    if (e.pointerType === 'mouse') { const p = this.at(e); if (p) this.send({ t: 'm', ...p }); return; }
    const f = this.fingers.get(e.pointerId); if (!f) return; const was = { ...f }; f.x = e.clientX; f.y = e.clientY;
    if (this.mode === 'pinch' && this.fingers.size === 2) { const n = this.pair(), o = this.two; this.two = n; return this.pinch(n.d / (o.d || 1), n.x, n.y, n.x - o.x, n.y - o.y); }
    const far = this.from && Math.hypot(f.x - this.from.x, f.y - this.from.y) > FAR;
    if (this.mode === 'tap' && far) { clearTimeout(this.wait); this.mode = 'scroll'; this.send({ t: 'm', ...this.from.p }); this.rest = f.y - this.from.y; return this.roll(0); }
    if (this.mode === 'scroll') return this.roll(0, f.y - was.y);
    if (this.mode === 'hold' && far) { this.mode = 'drag'; this.send({ t: 'm', ...this.from.p }); this.send({ t: 'b', b: 'left', d: true }); }
    if (this.mode === 'drag') { const p = this.at(e); if (p) this.send({ t: 'm', ...p }); }
  }
  up(e, broken) {
    if (e.pointerType === 'mouse') { if (this.mouse) this.send({ t: 'b', b: this.mouse, d: false }); this.mouse = ''; return; }
    if (!this.fingers.delete(e.pointerId)) return; clearTimeout(this.wait); const m = this.mode; if (this.fingers.size) { if (m === 'pinch') this.mode = 'none'; return; } this.mode = '';
    if (m === 'drag') return this.send({ t: 'b', b: 'left', d: false }); if (broken) return; if (m === 'hold') return this.send({ t: 'c', b: 'right', ...this.from.p });
    if (m !== 'tap') return; const now = performance.now(), l = this.last, again = l && now - l.at < TWICE && Math.hypot(l.x - this.from.x, l.y - this.from.y) < 30, p = again ? l.p : this.from.p;   // the second tap of two lands exactly on the first, or the computer sees two single clicks
    this.send({ t: 'c', b: 'left', ...p }); this.last = again ? null : { at: now, x: this.from.x, y: this.from.y, p };
  }
  /** Content follows the finger: up with the finger is further down the page. */
  roll(wheel, finger = 0) { this.rest = (this.rest || 0) + finger - wheel * .26; const n = Math.trunc(-this.rest / STEP); if (n) { this.rest += n * STEP; this.send({ t: 'w', n }); } }
  pair() { const [a, b] = [...this.fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
}

/** What changed in the hidden field while you typed: so many letters back, then this text. Works with every phone keyboard, also with those that correct whole words. */
export function changes(was, now) { const a = [...was], b = [...now]; let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return { back: a.length - i, add: b.slice(i).join('') }; }
