'use strict';
// "Continue where I stopped". While you work he keeps in mind which programs, files and pages you have in front of you, and for how long.
// It is off until you say yes once, stays in one file on this computer, for a week at most, and he never keeps anything from a private window.
const fs = require('fs'), path = require('path'), os = require('os');
const { flat } = require('./words'), { clean, PRIVATE, BROWSER } = require('../mind/jobs');
const MIN = 60000, GAP = 90 * MIN, WEEK = 8 * 864e5, ADDRESS = /address|indirizz|adres|dirección|direcci|endereço|\burl\b/i;
const NEVER = /jarvis|1password|bitwarden|keepass|lastpass|dashlane|nordpass|enpass|protonpass|credential|lockapp|logonui|searchhost|searchapp|startmenu|shellexperience|textinputhost|snippingtool|screensaver/i, DULL = /^(?:explorer|dolphin|nautilus|org\.gnome\.nautilus|nemo|thunar|systemsettings|taskmgr|plasmashell|finder)$/i;
const SIGN = /(?:^|[./-])(?:login|signin|sign-in|log-in|accounts?|auth|sso|checkout|payment|bank|banking|banca|paypal)(?:[./-]|$)/i;
const exe = (a) => String(a || '').replace(/\.exe$/i, ''), bare = (n) => n.replace(/\.[^.]{1,6}$/, '');

/** Which page the browser in front shows, and the names of its tabs. private: a private window, then nothing more is told. */
async function address(hands) {
  const w = (await hands.windows()).find((x) => x.active); if (!w || !BROWSER.test(exe(w.app))) return null; if (PRIVATE.test(w.title || '')) return { private: true };
  const r = await hands.readWindow(undefined, { kinds: ['field', 'button', 'tab'], limit: 900, aside: true }), l = r.items || []; if (PRIVATE.test(r.window || '') || l.some((i) => i.kind === 'button' && PRIVATE.test(i.name || '') && !(w.rect && i.at && i.at[1] > w.rect[1] + 160))) return { private: true };
  const f = l.find((i) => i.kind === 'field' && ADDRESS.test(i.name || '') && i.value && !i.focused) || l.find((i) => i.kind === 'field' && ADDRESS.test(i.name || '') && i.value); return { private: false, url: f ? clean(f.value) || '' : '', title: page(w.title), tabs: l.filter((i) => i.kind === 'tab').map((i) => String(i.name || '')), app: exe(w.app) };
}
/** The name of the page without the name of the browser behind it. */
const page = (t) => String(t || '').replace(/ [-–—] (?:(?:[^-–—]* [-–—] )?Microsoft[\s\u200b]*Edge|Google Chrome|Chromium|(?:Mozilla )?Firefox|Brave|Opera|Vivaldi|Zen Browser|LibreWolf)[^–—]*$/i, '').trim();

/** The files you opened last, as the computer itself remembers them. Newest first: { name, path, at }. */
function recents({ win = process.platform === 'win32', link = () => null, home = os.homedir(), env = process.env } = {}) {
  const known = new Map(); let had = '', list = [];
  return () => {
    try {
      if (win) {
        const d = path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Recent'), l = fs.readdirSync(d).filter((f) => /\.lnk$/i.test(f)).map((f) => { try { return { f, at: fs.statSync(path.join(d, f)).mtimeMs }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, 120), out = [];
        for (const x of l) { const k = `${x.f}|${x.at}`; if (!known.has(k)) { let p = null; try { p = link(path.join(d, x.f)); } catch {} known.set(k, p); } const p = known.get(k); if (p && path.win32.extname(p)) out.push({ name: path.win32.basename(p), path: p, at: x.at }); } if (known.size > 600) known.clear(); return out;
      }
      const f = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'recently-used.xbel'), at = String(fs.statSync(f).mtimeMs); if (at === had) return list; had = at;
      list = [...fs.readFileSync(f, 'utf8').matchAll(/<bookmark\s+href="file:\/\/([^"]+)"([^>]*)>/g)].map((m) => { const p = decodeURIComponent(m[1].replace(/&amp;/g, '&')), t = Math.max(...[...m[2].matchAll(/(?:modified|visited|added)="([^"]+)"/g)].map((x) => +new Date(x[1]) || 0), 0); return { name: path.basename(p), path: p, at: t }; }).sort((a, b) => b.at - a.at).slice(0, 200); return list;
    } catch { return []; }
  };
}
/** The file a window shows: its name stands in the title, with or without the ending. */
const fileIn = (title, list) => { const t = String(title || ''); return list.find((f) => f.name.length > 3 && t.includes(f.name)) || list.find((f) => { const b = bare(f.name); return b.length > 3 && b !== f.name && (t === b || new RegExp(`(^|[\\s*“"(])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s[-–—|(\\[]|[”")*])`).test(t)); }) || null; };

const GO = /^(?:(?:continue|go on|carry on|pick up|start)(?: (?:with )?(?:my )?work)?(?: from)? where (?:i|we) (?:stopped|left(?: it)? off|left|was|were|ended|finished)|(?:open|reopen|bring back|restore) (?:again )?(?:everything|all|what|the things|the programs|my (?:things|work|windows|programs))(?: (?:that )?(?:i|we) (?:had|have) open)?|continue my work)(?: (?:yesterday|last time|the last time|before|again))*$/;
const WHAT = /^(?:what (?:was|were) (?:i|we) (?:working on|doing)|where (?:did|have) (?:i|we) (?:stop|stopped|leave off|left off)|what did (?:i|we) (?:work on|do))(?: (?:yesterday|last time|before|the last time))?$/;
const OFF = /^(?:(?:stop|do not|don't|dont) (?:remembering|remember|keeping|keep) (?:in mind )?(?:what|which programs|which pages) i (?:have|had|am) (?:open|doing|working on)|(?:forget|delete) (?:what i (?:was working on|had open|did yesterday)))$/;
const ASK = 'I do not remember that yet. From now on I can keep in mind which programs, files and pages you have open. It stays on this computer, for a week at most, and nothing from private windows. Shall I?';

class Again {
  /** file, store, hands, core, log. files(): the files opened last. idle(): seconds without you. address(): the page in front. may(): a good moment to offer it. */
  constructor(x) { Object.assign(this, { log() {}, ui() {}, now: () => Date.now(), idle: () => 0, files: () => [], address: async () => null, may: () => false, gap: GAP, exists: (p) => fs.existsSync(p), clear() {} }, x); this.list = []; try { const l = JSON.parse(fs.readFileSync(this.file, 'utf8')).work; if (Array.isArray(l)) this.list = l.filter((s) => s?.from && s.to && Array.isArray(s.items)); } catch (e) { if (e.code !== 'ENOENT') this.log(`again: ${e.message}`); } }
  get on() { return this.store.get('again') === true; }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify({ work: this.list })); fs.renameSync(t, this.file); }
  forget() { this.list = []; try { fs.rmSync(this.file, { force: true }); fs.rmSync(this.file + '.tmp', { force: true }); } catch {} this.clear(); }
  turn(on) { this.store.set({ again: !!on }); if (!on) this.forget(); this.ui({ t: 'again', view: this.view() }); }

  /** Once a minute: what is in front of you now. A pause of an hour and a half begins a new piece of work. */
  async tick() {
    if (!this.on || this.busy) return; const now = this.now(); if (this.idle() > 240) return; this.busy = true;
    try {
      const l = (await this.hands.windows()).filter((w) => w.title && !NEVER.test(exe(w.app))), w = l.find((x) => x.active); if (!w) return; this.list = this.list.filter((s) => now - s.to < WEEK); let s = this.list.at(-1); const fresh = !s || now - s.to > this.gap; if (fresh) { this.list.push(s = { from: now, to: now, items: [] }); this.list = this.list.slice(-4); }
      const files = this.files(), put = (k, o, front) => { let i = s.items.find((x) => x.k === k); if (!i) s.items.push(i = { k, ...o, secs: 0 }); Object.assign(i, o, { at: now }); if (front) i.secs += 60; return i; };
      for (const x of l) { const a = exe(x.app), front = x === w; if (BROWSER.test(a) || DULL.test(a) || PRIVATE.test(x.title)) continue; const f = fileIn(x.title, files); if (f) put('f:' + f.path, { kind: 'file', name: f.name, path: f.path, app: a }, front); else put('a:' + a.toLowerCase(), { kind: 'app', name: a, title: String(x.title).slice(0, 80) }, front); }
      if (BROWSER.test(exe(w.app))) { const p = this.page?.of === w.title ? this.page.p : await this.address().catch(() => null); this.page = p && { of: w.title, p };   // the same page again does not need another look
        if (p?.url && !p.private && !SIGN.test(p.url.replace(/^https?:\/\/(?:www\.)?/, '').slice(0, 120))) put('p:' + p.url, { kind: 'page', name: p.title.slice(0, 90) || p.url, url: p.url }, true); if (p?.tabs?.length && !p.private) for (const i of s.items) if (i.kind === 'page' && i.name.length > 3 && p.tabs.some((t) => t.includes(i.name))) i.at = now; }
      s.to = now; if (s.items.length > 80) s.items = s.items.sort((a, b) => b.at - a.at).slice(0, 60); this.save(); if (now - s.from < 25 * MIN) this.greet(s).catch((e) => this.log(`again: ${e.message}`));
    } catch (e) { if (this.err !== e.message) this.log(`again: ${this.err = e.message}`); } finally { this.busy = false; }
  }
  /** The piece of work before this one. */
  get last() { const now = this.now(), l = this.list.filter((s) => s.items.length); const cur = l.at(-1); return cur && now - cur.to < 20 * MIN ? l.at(-2) || null : cur || null; }
  /** What was open at the end of it: only what you still had in the last three quarters of an hour. */
  things(s = this.last) { if (!s) return []; const l = s.items.filter((i) => s.to - i.at < 45 * MIN && (i.kind !== 'file' || this.exists(i.path))).sort((a, b) => b.secs - a.secs), of = (k, n) => l.filter((i) => i.kind === k).slice(0, n); return [...of('file', 4), ...of('page', 6), ...of('app', 3)]; }
  when(s) { const d = new Date(s.to), n = new Date(this.now()), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5), t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; return `${days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'On ' + d.toLocaleDateString('en-GB', { weekday: 'long' })}, until ${t},`; }
  /** "Offer Rossi, and the page Supabase docs". What you had in front of you longest comes first. */
  words(l) { const say = (i) => i.kind === 'file' ? bare(i.name).replace(/[_-]+/g, ' ') : i.kind === 'page' ? `the page ${i.name.split(/ [|·–—-] /)[0].slice(0, 50)}` : i.name, m = [...l].sort((a, b) => b.secs - a.secs).slice(0, 2).map(say); return m.join(', and '); }
  view() { const s = this.on ? this.last : null; return { on: this.on, when: s ? this.when(s).replace(/,$/, '') : '', things: this.things(s).map((i) => ({ kind: i.kind, name: i.name })) }; }

  async open(l) {
    const w = await this.hands.windows().catch(() => []), has = (i) => i.kind === 'page' ? w.some((x) => i.name.length > 3 && x.title.includes(i.name)) : i.kind === 'file' ? w.some((x) => x.title.includes(i.name) || x.title.includes(bare(i.name))) : w.some((x) => flat(exe(x.app)) === flat(i.name)); let n = 0; const bad = [];
    for (const i of l) { if (this.core.halted) break; if (has(i)) { n++; continue; } try { await this.core.useTool(i.kind === 'page' ? 'open_website' : i.kind === 'file' ? 'open_file' : 'open_app', i.kind === 'page' ? { url: i.url } : i.kind === 'file' ? { path: i.path } : { name: i.name }, 'quick'); n++; await new Promise((k) => setTimeout(k, this.pause ?? 700)); } catch (e) { this.log(`again: ${i.name}: ${e.message}`); bad.push(i.kind === 'file' ? bare(i.name) : i.name); } }
    return { n, bad };
  }
  async go(ask) {
    const s = this.last, l = this.things(s); if (!s || !l.length) return this.core.tell(this.list.length ? 'I have nothing from before this. Next time I will.' : 'I have only just begun to remember. Next time I can open everything again.');
    const what = `${this.when(s)} you were working on ${this.words(l)}.`; if (ask) { if (await this.core.offer(`${what} Shall I open it again?`, `Open ${l.length === 1 ? 'it' : `these ${l.length} things`} again`) !== true) return; } else await this.core.tell(`${what} I am opening it.`);
    const r = await this.open(l); if (r.bad.length) await this.core.tell(`I could not open ${r.bad.slice(0, 3).join(', and ')}.`); else if (ask) await this.core.tell('Everything is open again.');
  }
  /** Once, at the beginning of a new piece of work, when there was a longer pause before. */
  async greet(s) { if (s.asked || !this.may()) return; const p = this.last; if (!p || s.from - p.to < 3 * 3600e3) { if (p) s.asked = true; return; } const l = this.things(p), w = await this.hands.windows().catch(() => []); s.asked = true; this.save(); if (!l.length || l.every((i) => w.some((x) => x.title.includes(i.name)))) return; await this.core.free(); await this.go(true); }
  async start() { if (this.on) return this.go(false); if (await this.core.offer(ASK, 'Remember what you have open, only on this computer') === true) { this.turn(true); this.tick(); await this.core.tell('Good. Next time just say: continue where I stopped.'); } }
  command(text) {
    const t = flat(text).replace(/^(?:please|can you|could you|hey|so|and|ok|okay) /, '').replace(/ please$/, ''); if (OFF.test(t)) { const had = this.on; if (/^(?:forget|delete)/.test(t)) this.forget(); else this.turn(false); return { say: had ? /^(?:forget|delete)/.test(t) ? 'It is forgotten.' : 'Good. I have deleted it, and I keep nothing more of it.' : 'I do not keep that.' }; }
    if (WHAT.test(t) && this.on) { const s = this.last, l = this.things(s); return { say: l.length ? `${this.when(s)} you were working on ${this.words(l)}. Say continue where I stopped, and I open it.` : 'I have nothing from before this.' }; }
    if (!GO.test(t)) return null; setTimeout(() => this.start().catch((e) => this.log(`again: ${e.message}`)), 0); return { say: '', quiet: true };
  }
}
module.exports = { Again, address, page, recents, fileIn, ASK };
