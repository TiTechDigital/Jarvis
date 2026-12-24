'use strict';
// The small round Jarvis that stays on the screen when you leave his window. It
// moves with your voice, so you can see that he hears you, and a bubble beside it
// shows the words. Click it to open him, drag it to put it somewhere else.
const path = require('path');
const SIZE = 80, GAP = 12;
/** A window cut to a round shape, row by row. Nothing outside of it can ever be seen, whatever the graphics driver does with see-through windows. */
function round(w, h, r) { const out = []; for (let y = 0; y < h; y++) { const d = y < r ? r - y - .5 : y >= h - r ? y + .5 - (h - r) : 0, cut = d ? Math.round(r - Math.sqrt(Math.max(0, r * r - d * d))) : 0, l = out.at(-1); if (l && l.x === cut) l.height++; else out.push({ x: cut, y, width: w - cut * 2, height: 1 }); } return out; }

class Badge {
  constructor({ BrowserWindow, screen, pref, lock, cfg, win, front, menu, hands, WIN, log = () => {} }) {
    Object.assign(this, { screen, cfg, win, front, menu, his: hands, WIN, log }); this.box = { w: 200, h: 48 }; this.asking = false; this.working = false; this.driving = false; this.away = false; this.said = false; this.held = null; this.off = false; this.full = false;
    const make = (file, width, height, look) => { const w = new BrowserWindow({ width, height, show: false, frame: false, ...look, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, webPreferences: pref }); w.setAlwaysOnTop(true, 'screen-saver'); w.setContentProtection(WIN); lock(w); w.loadFile(path.join(__dirname, '..', 'ui', file)); return w; };
    this.dot = make('badge.html', SIZE, SIZE, { transparent: true }); this.dot.setShape(round(SIZE, SIZE, SIZE / 2));
    // The bubble is a solid window, exactly as big as its words. As a see-through one it stood as a grey box in a corner on some computers.
    this.bubble = make('bubble.html', this.box.w, this.box.h, { backgroundColor: '#101923', roundedCorners: false, thickFrame: false }); this.touch(false);
    for (const e of ['blur', 'focus', 'show', 'hide', 'minimize', 'restore']) win.on(e, () => { clearTimeout(this.soon); this.soon = setTimeout(() => this.see(), 140); });
    for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, () => this.place());
    this.place(); setInterval(() => this.look().catch(() => {}), 4000).unref?.();
  }
  get windows() { return [this.dot, this.bubble]; }
  reload() { for (const w of this.windows) if (w && !w.isDestroyed()) w.webContents.reload(); }
  get gone() { const w = this.win; return w.isDestroyed() || !w.isVisible() || w.isMinimized() || !w.isFocused(); }

  /** Where it sits: where you put it, or the lower right corner. Never outside the screen. */
  place(to) {
    const at = to || this.cfg.get('badgeAt'), d = at ? this.screen.getDisplayNearestPoint({ x: at.x + SIZE / 2, y: at.y + SIZE / 2 }) : this.screen.getPrimaryDisplay(), a = d.workArea;
    const x = Math.round(Math.max(a.x, Math.min(a.x + a.width - SIZE, at ? at.x : a.x + a.width - SIZE - GAP))), y = Math.round(Math.max(a.y, Math.min(a.y + a.height - SIZE, at ? at.y : a.y + a.height - SIZE - GAP)));
    this.at = { x, y }; this.area = a; this.dot.setBounds({ x, y, width: SIZE, height: SIZE }); this.beside();
  }
  /** Puts the bubble right beside the round one, as big as its words. */
  beside() {
    const { w, h } = this.box, a = this.area, left = this.at.x + SIZE / 2 > a.x + a.width / 2, by = Math.max(a.y + 4, Math.min(a.y + a.height - h - 4, this.at.y + SIZE / 2 - h / 2)), b = this.spot = { x: left ? this.at.x - w + 2 : this.at.x + SIZE - 2, y: Math.round(by), width: w, height: h };
    this.bubble.setBounds(b); if (this.cut !== `${w} ${h}`) { this.cut = `${w} ${h}`; this.bubble.setShape(round(w, h, Math.min(24, h >> 1))); }
  }
  /** Windows now and then forgets where a hidden window belongs. So after showing it he looks, and puts it back. */
  settle() { clearTimeout(this.check); this.check = setTimeout(() => { if (this.bubble.isDestroyed() || !this.bubble.isVisible()) return; const b = this.bubble.getBounds(), s = this.spot; if (Math.abs(b.x - s.x) > 8 || Math.abs(b.y - s.y) > 8) { this.log(`bubble stood at ${b.x},${b.y} instead of ${s.x},${s.y}`); this.cut = ''; this.beside(); } }, 90); }
  /** A film or a game on the whole screen: he stays out of the picture until you call him. */
  async look() {
    if (!this.away || !this.cfg.get('badge') || this.dot.isDestroyed()) return; const w = (await this.his.windows()).find((x) => x.active), r = w?.rect; let full = false;
    if (r) { const q = { x: r[0], y: r[1], width: r[2], height: r[3] }, k = this.WIN ? this.screen.screenToDipRect(null, q) : q; full = this.screen.getAllDisplays().some((d) => { const z = this.WIN ? 1 : d.scaleFactor, b = d.bounds; return Math.abs(k.x - b.x * z) < 3 && Math.abs(k.y - b.y * z) < 3 && Math.abs(k.width - b.width * z) < 3 && Math.abs(k.height - b.height * z) < 3; }); }
    if (full !== this.full) { this.full = full; this.see(); }
  }
  send(m) { for (const w of this.windows) if (!w.isDestroyed()) w.webContents.send('ui', m); }

  /** Shows or hides both, after anything changed. */
  see() {
    if (this.dot.isDestroyed()) return; const w = this.win, away = this.gone && !!this.cfg.get('setupDone'), unseen = away && !w.isDestroyed() && (!w.isVisible() || w.isMinimized()); if (away !== this.away || unseen !== this.unseen) { this.away = away; this.unseen = unseen; if (!w.isDestroyed()) w.webContents.send('ui', { t: 'away', on: away, unseen }); }
    const on = away && !this.off && (this.working || this.asking || (this.cfg.get('badge') && (!this.full || this.said))); if (on !== this.dot.isVisible()) on ? this.dot.showInactive() : this.dot.hide();
    const talk = on && this.said && !this.held; if (talk !== this.bubble.isVisible()) { if (talk) { this.beside(); this.bubble.showInactive(); this.bubble.setBounds(this.spot); this.settle(); } else this.bubble.hide(); }
    this.dot.setIgnoreMouseEvents(this.driving);      // his own clicks go to what lies under it
  }
  touch(yes) { this.bubble.setIgnoreMouseEvents(!yes); }
  hands(on, driving) { this.working = on; this.driving = on && driving; this.see(); }
  /** Out of the way while he takes a picture of the screen. */
  async clear(job) { const seen = this.dot.isVisible(); if (!seen) return job(); this.off = true; this.see(); await new Promise((k) => setTimeout(k, 120)); try { return await job(); } finally { this.off = false; this.see(); } }

  ask(what, x) {
    if (what === 'say') { this.said = !!x; if (x?.w > 0 && x.h > 0) { const w = Math.max(140, Math.min(380, Math.ceil(x.w))), h = Math.max(40, Math.min(260, Math.ceil(x.h))); if (w !== this.box.w || h !== this.box.h) { this.box = { w, h }; this.beside(); } } this.see(); } else if (what === 'touch') this.touch(!!x);
    else if (what === 'open') this.front(); else if (what === 'menu') this.menu().popup({ window: this.dot });
    else if (what === 'hold') { const p = this.screen.getCursorScreenPoint(); this.held = { dx: p.x - this.at.x, dy: p.y - this.at.y }; this.see(); }
    else if (what === 'move' && this.held) { const p = this.screen.getCursorScreenPoint(); this.place({ x: p.x - this.held.dx, y: p.y - this.held.dy }); }
    else if (what === 'drop') { if (this.held && x) this.cfg.set({ badgeAt: this.at }); this.held = null; this.see(); }
  }
}
module.exports = { Badge, round };
