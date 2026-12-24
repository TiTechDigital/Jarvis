'use strict';
// Learning together. When something worked he notes it in his small language (tongue.js), for himself. If you said yes, once, these notes also go
// to the lessons all Jarvises share, and he gets back what worked for several others. Without your yes nothing leaves this computer.
//   - Only what the small language can say goes out. You see every line of it in the settings.
//   - Every note carries a number of its own, made from a secret that stays here. So nobody can tell which notes come from the same computer.
//   - Saying no later deletes there what came from here. When the server cannot be reached, he tries again until it is done.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const T = require('./tongue'), { flat } = require('../main/words');
const HOUR = 3600e3, DAY = 24 * HOUR, FRESH = 30 * DAY, MOST = 150, MAX = 20, KEEP = 1500;
const num = (n) => Math.max(0, Math.min(MAX, Math.round(+n) || 0)), today = (t) => new Date(t).toISOString().slice(0, 10);
const CLICK = new Set(['click_on', 'click_item']), mix = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };

class Together {
  /** store: the settings (share: null not asked, true, false; useShared). ask(method, path, body, tag) talks to the server, null when there is none yet. learning(): may he keep notes at all? */
  constructor({ file, store, ask = null, learning = () => true, win = false, log = () => {}, changed = () => {}, now = () => Date.now() }) {
    Object.assign(this, { file, store, ask, learning, win, log, changed, now }); let d = {}; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') try { fs.renameSync(file, file + '.broken'); } catch {} }
    this.secret = /^[\w-]{43}$/.test(d.secret) ? d.secret : ''; this.own = Object.fromEntries(Object.entries(d.own || {}).filter(([t, x]) => T.valid(t) && x)); this.owed = Array.isArray(d.owed) ? d.owed.filter((x) => Array.isArray(x) && T.valid(x[0])) : []; this.took(d.got?.list); this.got.at = +d.got?.at || 0; this.got.tag = String(d.got?.tag || ''); this.last = ''; this.tried = 0;
  }
  save() { try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ secret: this.secret, own: this.own, owed: this.owed, got: this.got }, null, 1)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { this.log(`together: ${e.message}`); } this.changed(); }
  get on() { return !!this.ask && this.store.get('share') === true; }
  get uses() { return !!this.ask && this.store.get('useShared') !== false; }
  /** Whether you still have to be asked. Never while there is no server. */
  get due() { return !!this.ask && typeof this.store.get('share') !== 'boolean'; }

  /** Is this step worth a look at the window it happens in? */
  cares(name, args = {}, before) { if (!this.learning() && !this.uses) return false; if (name === 'press_keys') return !!T.keysOf(args.keys) && !!(T.wanted(args.what) || (before && !before.ok && T.wanted(before.args?.what))); return (CLICK.has(name) || name === 'write_in') && this.ways && !!T.wanted(args.what || args.field); }
  get ways() { return Object.keys(this.own).some((t) => t.startsWith('way/')) || (this.uses && this.got.list.some((x) => x[0].startsWith('way/'))); }

  // ---- noticing --------------------------------------------------------------------------------
  saw(t, good = true) {
    if (!t || !T.valid(t) || !this.learning()) return false; const x = this.own[t] ||= { good: 0, bad: 0 }; if (good) x.good = Math.min(MAX, x.good + 1); else x.bad = Math.min(MAX, x.bad + 1); x.at = this.now(); const l = Object.keys(this.own);
    if (l.length > KEEP) { const old = l.filter((k) => !this.own[k].sent).sort((a, b) => this.own[a].at - this.own[b].at)[0]; if (old) delete this.own[old]; } this.save(); return true;
  }
  /** One request is over. steps: what he did for it, in order, each with the window it was done in. */
  did(steps) {
    const out = []; steps.forEach((x, i) => {
      if (x.name === 'press_keys' && x.ok && x.in) {
        const before = steps[i - 1], missed = before && CLICK.has(before.name) && !before.ok ? before.args.what : '', here = { win: this.win, app: x.in.app, title: x.in.title, keys: x.args.keys }, t = T.way({ ...here, want: x.args.what }) || (missed && T.way({ ...here, want: missed })); if (!t) return;
        // He looked for the same thing again right after it: then the keys did not do it.
        const want = t.split('/')[3], again = steps.slice(i + 1, i + 5).some((y) => (CLICK.has(y.name) && T.wanted(y.args.what) === want) || (y.name === 'press_keys' && T.wanted(y.args.what) === want && T.keysOf(y.args.keys) !== t.split('/')[4])); out.push([t, !again]);
      } else if (x.name === 'open_app' && x.ok && !x.args.admin) { const web = / is open in (?:the|your) browser$/.test(x.out || ''), t = T.opens({ win: this.win, name: x.args.name, web }); if (t && (web || / is open(?:ing)?$/.test(x.out || ''))) out.push([t, true]); }
    });
    for (const [t, good] of out) this.saw(t, good); this.ran = { at: this.now(), l: out.filter((x) => x[1]).map((x) => x[0]) }; return out;
  }
  /** Claude coded. What failed first and worked later, and which kind of change was in between. */
  coded(trail = []) {
    const out = new Set(), runs = trail.map((x, i) => [x, i]).filter(([x]) => x.cmd), word = (c) => String(c).replace(/^cd \S+ && /, '').split(/\s+/).slice(0, 2).join(' ');
    for (const [x, i] of runs) {
      if (x.ok !== false) continue; const tool = T.toolOf(x.cmd), what = T.problem(x.out); if (!tool || !what) continue; const next = runs.find(([y, k]) => k > i && y.ok && word(y.cmd) === word(x.cmd)); if (!next) continue;
      const mid = trail.slice(i + 1, next[1]).filter((y) => y.ok !== false), how = mid.map((y) => (y.cmd ? T.cure({ cmd: y.cmd }) : '')).find(Boolean) || mid.map((y) => (y.file ? T.cure({ file: y.file }) : '')).find(Boolean) || (next[0].cmd !== x.cmd ? 'another-command' : ''); if (how) out.add(`fix/${tool}/${what}/${how}`);
    }
    for (const t of out) this.saw(t); return [...out];
  }
  /** You were not happy with something Claude had to guess. */
  guessed(task, kinds = []) { const j = T.jobs(task), l = j ? kinds.map((k) => `ask/${j}/${k}`).filter(T.valid) : []; for (const t of l) this.saw(t); return l; }
  /** You said it was not right, just after it. */
  complained() { const r = this.ran; if (!r || this.now() - r.at > 90000) return; this.ran = null; for (const t of r.l) if (t.startsWith('way/')) this.saw(t, false); }

  // ---- using -----------------------------------------------------------------------------------
  took(list) { const l = (Array.isArray(list) ? list : []).filter((x) => Array.isArray(x) && T.valid(x[0]) && x[1] >= 1 && x[2] >= 0 && x[2] <= 100).slice(0, 5000); this.got = { ...(this.got || { at: 0, tag: '' }), list: l.map((x) => [x[0], Math.round(x[1]), Math.round(x[2])]) }; this.book = new Map(this.got.list.map((x) => [x[0], x])); }
  /** What he knows about a lesson: his own experience counts more than what others say. */
  trust(t) { const o = this.own[t], g = this.uses ? this.book.get(t) : null; if (o && o.bad > o.good) return 0; return (o ? o.good * 3 : 0) + (g ? Math.min(30, g[1]) * g[2] / 100 : 0); }
  all(start) { return [...new Set([...Object.keys(this.own), ...(this.uses ? this.book.keys() : [])])].filter((t) => t.startsWith(start)).map((t) => [t, this.trust(t)]).filter((x) => x[1] >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map((x) => x[0]); }
  /** The keys that reach something in this program when there is no button for it, or null. */
  way({ app, title, want } = {}) { const p = T.program(app, title), w = T.wanted(want); if (!p || !w) return null; const t = this.all(`way/${this.win ? 'windows' : 'linux'}/${p}/${w}/`)[0]; if (!t) return null; const k = t.split('/')[4]; return { text: t, keys: T.press(k), say: T.keysNice(k), others: !this.own[t] }; }
  /** For the brain, with your request: shortcuts in the program it is about. */
  forTask(text, front) {
    const t = ` ${flat(text)} `, sys = this.win ? 'windows' : 'linux', named = T.NAMES.filter((n) => n.length > 2 && t.includes(` ${n.replace(/-/g, ' ')} `)), here = front && T.program(front.app, front.title), l = [...new Set([...named, here].filter(Boolean))].slice(0, 2).flatMap((p) => [...this.all(`way/${sys}/${p}/`).slice(0, 6), ...(named.includes(p) ? this.all(`open/${sys}/${p}/`).slice(0, 1) : [])]);
    return l.length ? `Worked before, here or on other computers: ${l.map(T.tell).join('; ')}.` : '';
  }
  /** For Claude, before it codes. */
  forCoder(task) {
    const j = T.jobs(task), ask = j ? this.all(`ask/${j}/`).slice(0, 3).map((t) => t.split('/')[2]) : [], fix = this.all('fix/').slice(0, 5).map(T.tell), out = [];
    if (ask.length) out.push(`Guesses about this were often wrong in jobs like this one, so take special care: ${ask.join(', ')}.`); if (fix.length) out.push(`What solved common errors, here or on other computers: ${fix.join('; ')}.`); return out.join('\n');
  }
  /** What to ask you first in a job of this kind, because others had to correct it. */
  asks(task) { const j = T.jobs(task); return j ? this.all(`ask/${j}/`).map((t) => t.split('/')[2]) : []; }

  // ---- giving and getting ------------------------------------------------------------------------
  number(t) { return crypto.createHmac('sha256', Buffer.from(this.secret, 'base64url')).update(t).digest().subarray(0, 16).toString('base64url'); }
  /** Which notes are new for the others, or so old that the server is about to forget them. */
  waiting() { const n = this.now(); return Object.entries(this.own).filter(([, x]) => !x.sent || num(x.good) !== x.sent.good || num(x.bad) !== x.sent.bad || n - x.sent.at > FRESH).map(([t]) => t); }
  /** Your answer. Yes counts from now on; no takes back what is there. */
  async answer(yes) {
    this.store.set({ share: !!yes, shareAt: new Date(this.now()).toISOString() }); if (yes) { if (!this.secret) this.secret = crypto.randomBytes(32).toString('base64url'); this.save(); return true; }
    if (this.secret) for (const [t, x] of Object.entries(this.own)) if (x.sent) { this.owed.push([t, this.number(t)]); delete x.sent; } this.secret = ''; this.save(); return this.owed.length ? this.forget() : true;
  }
  /** Deletes on the server what came from here. */
  async forget() { while (this.owed.length) { const l = this.owed.slice(0, MOST); try { await this.ask('POST', '/forget', { lessons: l }); } catch (e) { this.log(`together: could not delete yet, ${e.message}`); return false; } this.owed = this.owed.slice(l.length); this.save(); } return true; }
  async give() {
    if (!this.on || !this.learning()) return 0; if (!this.secret) { this.secret = crypto.randomBytes(32).toString('base64url'); this.save(); } const l = mix(this.waiting()).slice(0, MOST); if (!l.length) return 0; const rows = l.map((t) => [t, this.number(t), num(this.own[t].good), num(this.own[t].bad)]), secret = this.secret, fresh = l.filter((t) => !this.own[t].sent);
    // From here on it may be there, even if the answer gets lost on the way back. So a later no deletes these too.
    for (const t of fresh) this.own[t].sent = { good: -1, bad: -1, at: 0 }; this.save();
    const r = await this.ask('POST', '/lessons', { lessons: rows }), later = new Set(Array.isArray(r?.later) ? r.later : []);   // some it wants another day
    // You may have said no while it was on its way. Then it has to go again.
    if (!this.on || this.secret !== secret) { this.owed.push(...rows.map((r) => [r[0], r[1]])); this.save(); await this.forget(); return 0; }
    for (const t of fresh) if (later.has(t) && this.own[t]) delete this.own[t].sent;
    for (const [t, , good, bad] of rows) if (this.own[t] && !later.has(t)) this.own[t].sent = { good, bad, at: this.now() }; this.save(); return rows.length - later.size;
  }
  async get() { if (!this.uses || !this.learning()) return false; const r = await this.ask('GET', '/lessons', null, this.got.tag); this.got.at = this.now(); if (r && Array.isArray(r.lessons)) { this.took(r.lessons); this.got.tag = String(r.tag || '').slice(0, 80); } this.save(); return true; }
  /** Now and then, in the background: first what has to be deleted, then giving, then getting. */
  async tick(now) {
    if (!this.ask || this.busy || !now && this.now() - this.tried < (this.failed ? 2 * HOUR : HOUR / 2)) return; this.busy = true; this.tried = this.now(); this.failed = false;
    try { if (this.owed.length && !await this.forget()) this.failed = true; if (this.on && today(this.now()) !== this.last) { const n = await this.give(); this.last = today(this.now()); if (n) this.log(`together: gave ${n} lesson(s)`); } if (this.uses && this.now() - this.got.at > DAY) await this.get(); } catch (e) { this.failed = true; this.log(`together: ${e.message}`); } finally { this.busy = false; }
  }

  // ---- for the settings page, and by voice -------------------------------------------------------
  view() { const l = Object.entries(this.own).sort((a, b) => b[1].at - a[1].at).map(([t, x]) => ({ id: t, text: T.tell(t), good: x.good, bad: x.bad, sent: x.sent?.good >= 0 })); return { can: !!this.ask, share: this.store.get('share') ?? null, use: this.uses, own: l, sent: l.filter((x) => x.sent).length, got: this.got.list.length, others: this.got.list.slice(0, 60).map((x) => ({ text: T.tell(x[0]), people: x[1] })), owed: this.owed.length }; }
  /** You do not want one of them to be there. */
  async drop(t) { const x = this.own[t]; if (!x) return; if (x.sent && this.secret) this.owed.push([t, this.number(t)]); delete this.own[t]; this.save(); if (this.owed.length) await this.forget(); }
  async clear() { if (this.secret) for (const [t, x] of Object.entries(this.own)) if (x.sent) this.owed.push([t, this.number(t)]); this.own = {}; this.save(); if (this.owed.length) await this.forget(); }
}
module.exports = { Together };
