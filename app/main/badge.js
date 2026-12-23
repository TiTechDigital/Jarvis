'use strict';
// The small round Jarvis that stays on the screen when you leave his window. It
// moves with your voice, so you can see that he hears you, and a bubble beside it
// shows the words. Click it to open him, drag it to put it somewhere else.
const path = require('path');
const SIZE = 80, WIDE = 380, HIGH = 132, GAP = 12;

class Badge {
  constructor({ BrowserWindow, screen, pref, lock, cfg, win, front, menu, hands, WIN }) {
    Object.assign(this, { screen, cfg, win, front, menu, his: hands, WIN }); this.working = false; this.driving = false; this.away = false; this.said = false; this.held = null; this.off = false; this.full = false;
    const make = (file, width, height) => { const w = new BrowserWindow({ width, height, show: false, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, webPreferences: pref }); w.setAlwaysOnTop(true, 'screen-saver'); w.setContentProtection(WIN); lock(w); w.loadFile(path.join(__dirname, '..', 'ui', file)); return w; };
    this.dot = make('badge.html', SIZE, SIZE); this.bubble = make('bubble.html', WIDE, HIGH); this.touch(false);
    for (const e of ['blur', 'focus', 'show', 'hide', 'minimize', 'restore']) win.on(e, () => { clearTimeout(this.soon); this.soon = setTimeout(() => this.see(), 140); });
    for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, () => this.place());
    this.place(); setInterval(() => this.look().catch(() => {}), 4000).unref?.();
  }
  get windows() { return [this.dot, this.bubble]; }
  get gone() { const w = this.win; return w.isDestroyed() || !w.isVisible() || w.isMinimized() || !w.isFocused(); }

  /** Where it sits: where you put it, or the lower right corner. Never outside the screen. */
  place(to) {
    const at = to || this.cfg.get('badgeAt'), d = at ? this.screen.getDisplayNearestPoint({ x: at.x + SIZE / 2, y: at.y + SIZE / 2 }) : this.screen.getPrimaryDisplay(), a = d.workArea;
    const x = Math.round(Math.max(a.x, Math.min(a.x + a.width - SIZE, at ? at.x : a.x + a.width - SIZE - GAP))), y = Math.round(Math.max(a.y, Math.min(a.y + a.height - SIZE, at ? at.y : a.y + a.height - SIZE - GAP)));
    const left = x + SIZE / 2 > a.x + a.width / 2, by = Math.max(a.y, Math.min(a.y + a.height - HIGH, y + SIZE / 2 - HIGH / 2)); this.at = { x, y };
    this.dot.setBounds({ x, y, width: SIZE, height: SIZE }); this.bubble.setBounds({ x: left ? x - WIDE + 4 : x + SIZE - 4, y: Math.round(by), width: WIDE, height: HIGH });
    this.send({ t: 'side', left, mid: Math.round(y + SIZE / 2 - by) });
  }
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
    const on = away && !this.off && (this.working || (this.cfg.get('badge') && (!this.full || this.said))); if (on !== this.dot.isVisible()) on ? this.dot.showInactive() : this.dot.hide();
    const talk = on && this.said && !this.held; if (talk !== this.bubble.isVisible()) talk ? this.bubble.showInactive() : this.bubble.hide();
    this.dot.setIgnoreMouseEvents(this.driving);      // his own clicks go to what lies under it
  }
  touch(yes) { this.bubble.setIgnoreMouseEvents(!yes); }
  hands(on, driving) { this.working = on; this.driving = on && driving; this.see(); }
  /** Out of the way while he takes a picture of the screen. */
  async clear(job) { const seen = this.dot.isVisible(); if (!seen) return job(); this.off = true; this.see(); await new Promise((k) => setTimeout(k, 120)); try { return await job(); } finally { this.off = false; this.see(); } }

  ask(what, x) {
    if (what === 'say') { this.said = !!x; this.see(); } else if (what === 'touch') this.touch(!!x);
    else if (what === 'open') this.front(); else if (what === 'menu') this.menu().popup({ window: this.dot });
    else if (what === 'hold') { const p = this.screen.getCursorScreenPoint(); this.held = { dx: p.x - this.at.x, dy: p.y - this.at.y }; this.see(); }
    else if (what === 'move' && this.held) { const p = this.screen.getCursorScreenPoint(); this.place({ x: p.x - this.held.dx, y: p.y - this.held.dy }); }
    else if (what === 'drop') { if (this.held && x) this.cfg.set({ badgeAt: this.at }); this.held = null; this.see(); }
  }
}
module.exports = { Badge };
