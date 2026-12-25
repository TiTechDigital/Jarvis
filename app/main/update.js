'use strict';
// Keeps TiJarvis up to date: looks at the release page, asks you, downloads, checks the file, installs it and comes back.
// Nothing is installed without your yes, and only a file from the project's own release page whose fingerprint is right.
const fs = require('fs'), path = require('path'); const { flat } = require('./words');
const API = 'https://api.github.com/repos/TiTechDigital/Jarvis/releases/latest', FROM = 'https://github.com/TiTechDigital/Jarvis/releases/download/', PAGE = 'https://github.com/TiTechDigital/Jarvis/releases/latest';
const HOUR = 3600e3, EVERY = 6 * HOUR;
const nums = (v) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '').trim())?.slice(1).map(Number) || null;
const newer = (a, b) => { const x = nums(a), y = nums(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
/** The headlines of a version, from the notes on the release page. */
const news = (body, v) => { const s = String(body || ''), i = s.indexOf(`New in ${v}`); if (i < 0) return []; return [...s.slice(i).split(/\n## /)[0].matchAll(/^- \*\*(.+?)\*\*/gm)].map((m) => m[1].replace(/[*_`]/g, '').replace(/[,.:]\s*$/, '').slice(0, 90)).slice(0, 8); };
/** The file for this computer, or nothing while the release is still being built. */
function pick(r, win) {
  const n = nums(r?.tag_name); if (!n || r.draft || r.prerelease) return null; const v = n.join('.'), name = win ? new RegExp(`^TiJarvis-Setup-${v.replace(/\./g, '\\.')}\\.exe$`) : new RegExp(`^jarvis-${v.replace(/\./g, '\\.')}-\\d+-x86_64\\.pkg\\.tar\\.zst$`);
  const a = (r.assets || []).find((x) => name.test(x.name)), sha256 = /^sha256:([0-9a-f]{64})$/.exec(a?.digest || '')?.[1]; if (!a || !sha256 || a.state !== 'uploaded' || !(a.size > 1e6) || !String(a.browser_download_url).startsWith(`${FROM}v${v}/`)) return null;
  return { version: v, name: a.name, url: a.browser_download_url, size: a.size, sha256, news: news(r.body, v) };
}
const DO = /^(?:update (?:yourself|jarvis|ti ?jarvis|your (?:self|program|software))|(?:install|get|download|do) (?:the |your |this )?(?:new(?:est)? |latest )*(?:update|version)(?: of (?:yourself|jarvis|ti ?jarvis))?|upgrade (?:yourself|jarvis|ti ?jarvis))(?: now)?$/;
const LOOK = /^(?:(?:check|look|search) for (?:a |an |any |your |new )*(?:updates?|versions?)(?: (?:of|for) (?:you|yourself|jarvis|ti ?jarvis))?|(?:is there|are there|do you have|have you got) (?:a |an |any )?(?:new(?:er)? )?(?:updates?|versions?)(?: (?:of|for) (?:you|yourself|jarvis|ti ?jarvis))?|are you (?:up to date|updated))$/;
const WHICH = /^(?:(?:what|which) version (?:are you(?: on)?|do you have|is this|of (?:you|yourself|jarvis|ti ?jarvis)(?: is this| do i have)?)|what(?:'s| is) your version)$/;

class Update {
  /** get(url) reads JSON, download(item, file, progress) checks the fingerprint, start(file) runs the installer, free() waits until he is not needed. */
  constructor(x) { Object.assign(this, { log: () => {}, ui: () => {}, above: () => false, asked: 0 }, x); this.found = null; this.stage = ''; this.msg = ''; this.at = 0; this.p = 0; }
  view() { const f = this.found; return { version: this.version, stage: this.stage, p: this.p, msg: this.msg, checked: this.at, can: this.can, auto: this.store.get('updates') !== false, found: f && { version: f.version, size: f.size, news: f.news } }; }
  paint(stage = this.stage, msg = '') { this.stage = stage; this.msg = msg; this.ui({ t: 'update', ...this.view() }); }
  async check() { if (this.stage) return this.found; const f = pick(await this.get(API), this.win); this.at = Date.now(); this.found = f && newer(f.version, this.version) ? f : null; this.paint(); return this.found; }
  /** Every minute: is it time to look, and is it a good moment to ask? */
  async tick() {
    if (this.store.get('updates') === false || this.stage || this.asking) return; const now = Date.now();
    if (now - (this.tried || 0) > (this.failed ? HOUR / 2 : EVERY)) { this.tried = now; this.failed = false; await this.check().catch((e) => { this.failed = true; this.log(`update: ${e.message}`); }); }
    const f = this.found, l = this.store.get('updateLater') || {}; if (!f || (l.version === f.version && now < l.until) || !this.calm()) return;
    this.asking = true; try {
      const yes = await this.offer(`There is a new version of me, ${f.version}. Shall I install it? I keep everything I know.`, `Install TiJarvis ${f.version}`);
      if (yes) this.install().catch(() => {}); else this.store.set({ updateLater: { version: f.version, until: now + (yes === false ? 20 : 3) * HOUR } });
    } finally { this.asking = false; }
  }
  async command(text) {
    const t = flat(text).replace(/\b(please|now|thanks)\b/g, ' ').replace(/^(?:can|could|would|will) you\s+/, '').replace(/\s+/g, ' ').trim();
    if (WHICH.test(t)) return { say: `This is version ${this.version}.` }; const go = DO.test(t); if (!go && !LOOK.test(t)) return null;
    if (this.stage) return { say: 'I am already at it.' }; let f; try { f = await this.check(); } catch (e) { this.log(`update: ${e.message}`); return { say: 'I could not look for a new version. Check the internet connection and ask me again.' }; }
    if (!f) return { say: `I am up to date. This is version ${this.version}.` }; const card = f.news.length ? { title: `New in ${f.version}`, text: f.news.join('\n') } : undefined;
    if (!go) return { say: `Yes, version ${f.version} is there. Say “update yourself”, and I install it.`, card };
    this.install().catch(() => {}); return { say: this.can ? `I am getting version ${f.version}. You can go on talking to me.` : `Version ${f.version} is there. I opened the page for you.`, card };
  }
  async install() {
    const f = this.found; if (!f || this.stage) return; if (!this.can) { this.open(PAGE); return; }
    try {
      this.p = 0; this.paint('download'); const home = path.join(this.dir, 'update'), file = path.join(home, f.name); fs.mkdirSync(home, { recursive: true }); for (const n of fs.readdirSync(home)) if (!n.startsWith(f.name)) fs.rmSync(path.join(home, n), { recursive: true, force: true });
      let shown = 0; if (!fs.existsSync(file) || !await this.same(file, f)) { fs.rmSync(file, { force: true }); await this.download({ url: f.url, size: f.size, sha256: f.sha256 }, file, (a, b) => { this.p = a / b; if (Date.now() - shown > 250) { shown = Date.now(); this.paint(); } }); }
      this.p = 1; this.paint('ready'); await this.free(true); this.keep(f.version); this.store.set({ updating: { from: this.version, to: f.version, hidden: this.hidden() } });
      await this.tell(this.win || this.above() ? 'The new version is here. I close for a moment, and come back by myself.' : 'The new version is here. Your computer asks for your password now, and then I come back by myself.'); this.paint('install'); if (!await this.same(file, f)) throw new Error('The downloaded file changed on this computer.'); await this.start(file);
    } catch (e) { this.log(`update: ${e.message}`); this.store.set({ updating: null, updateLater: { version: f.version, until: Date.now() + 20 * HOUR } }); this.p = 0; this.paint('', this.why(e)); this.tell(`The update did not work. ${this.why(e)} Nothing was changed.`); throw e; }
  }
  /** After a start: did the update arrive? Says the sentence for it, or nothing. */
  arrived() {
    const u = this.store.get('updating'); if (!u) return ''; this.store.set({ updating: null }); if (u.to === this.version) { fs.rmSync(path.join(this.dir, 'update'), { recursive: true, force: true }); return `I am back, and up to date. This is version ${this.version}. I still know everything.`; }
    this.store.set({ updateLater: { version: u.to, until: Date.now() + 20 * HOUR } }); return `The update did not finish. I am still on version ${this.version}, and nothing was lost.`;
  }
}
module.exports = { Update, pick, newer, news, PAGE };
