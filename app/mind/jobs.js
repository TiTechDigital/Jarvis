'use strict';
// "Watch me once". You do a job one time, he takes down the steps, you look over the list, and from then on "do the invoice" is enough.
// He notes the names of what you click and not where it was, so it still works when the window is somewhere else. Every step goes through
// the same tools as everything he does: what sends, buys or deletes is still asked, and "undo that" still works.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { flat, alike } = require('../main/words'), lang = require('../lang');
const sleep = (ms) => new Promise((k) => setTimeout(k, ms));
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|chromium|zen|librewolf|google-chrome|microsoft-edge)/i, FILES = /^(?:explorer|dolphin|nautilus|org\.gnome\.nautilus|nemo|thunar|pcmanfm|caja)/i;
const STARTS = /^(?:startmenuexperiencehost|searchhost|searchapp|searchui|shellexperiencehost|applicationframehost-start|plasmashell|gnome-shell|krunner|rofi|wofi|ulauncher)/i;
const ADDRESS = /address|indirizz|adress|dirección|direcci|endereço|\burl\b|adresa/i, CARD = /\b(?:\d[ -]?){13,19}\b/;
const SECRET = /passw|passwor|parola chiave|passphrase|kennwort|contraseña|mot de passe|fjalëkalim|\bpin\b|\bcvv\b|\bcvc\b|\botp\b|security code|card number|numero (?:della )?carta|kartennummer/i;
/** Marks of a private window, in the languages browsers come in. What happens there he never keeps. */
const PRIVATE = /in-?private|incognito|inkognito|incógnito|private (?:brows|window)|navigazione (?:anonima|in incognito|privata)|finestra (?:anonima|privata)|navigation privée|privates? (?:fenster|modus)|navegación privada|navegação (?:anónima|anônima|privada)|dritare private|prywatn|gizli|anonym/i;
const FIELD = new Set(['field', 'dropdown', 'number field', 'page']), LINE = new Set(['field', 'dropdown', 'number field']);
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], two = (n) => String(n).padStart(2, '0');

/** An address worth keeping: without what only counts for this one visit, like a key or a session. Null when it is none. */
function clean(u) {
  let s = String(u || '').trim(); if (!s || /\s/.test(s)) return null; if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[\w.-]+:\d+(?:\/|$)/.test(s)) { if (!/^(?:[\w-]+\.)+[a-z]{2,}(?:[:/?#]|$)|^localhost\b/i.test(s)) return null; s = 'https://' + s; }
  let p; try { p = new URL(s); } catch { return null; } if (!/^https?:$/.test(p.protocol)) return null; p.username = p.password = '';
  for (const [k, v] of [...p.searchParams]) if (/token|secret|session|\bsid\b|auth|password|signature|\bsig\b|\bkey\b|api_?key|\bcode\b|\bstate\b|ticket|jwt/i.test(k) || v.length > 90) p.searchParams.delete(k); if (/token|session|password|secret|=[^&]{60}/i.test(p.hash)) p.hash = ''; return p.href;
}
/** "The 3 of December" in what you typed becomes "the day it is then". Gives back a text with marks in it, or the same text. */
const FORMS = [['{Y-M-D}', (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`], ['{D.M.Y}', (d) => `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`], ['{D/M/Y}', (d) => `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`], ['{D-M-Y}', (d) => `${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()}`], ['{Y_M_D}', (d) => `${d.getFullYear()}_${two(d.getMonth() + 1)}_${two(d.getDate())}`], ['{Month Y}', (d) => `${MONTHS[d.getMonth()][0].toUpperCase()}${MONTHS[d.getMonth()].slice(1)} ${d.getFullYear()}`], ['{month Y}', (d) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`], ['{Y-M}', (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}`]];
const dated = (t, now = new Date()) => { let s = String(t); for (const [k, f] of FORMS) { const v = f(now), i = s.indexOf(v); if (i >= 0 && !/\d/.test(s[i - 1] || '') && !/\d/.test(s[i + v.length] || '')) s = s.slice(0, i) + k + s.slice(i + v.length); } return s; };
const today = (t, now = new Date()) => FORMS.reduce((s, [k, f]) => s.split(k).join(f(now)), String(t));

const appOf = (e) => String(e.app || '').replace(/\.exe$/i, '').toLowerCase(), same = (a, b) => flat(a).replace(/ /g, '') === flat(b).replace(/ /g, '');
const title = (e) => { const t = String(e.title || '').split(/ [-–—|] /).at(-1).trim(); return t.length > 40 ? '' : t; };
/** What a person calls this program. */
const called = (e) => { const p = String(e.prog || '').trim(); if (/^applicationframehost$/i.test(appOf(e)) || !p || /\.(?:exe|py)$/i.test(p) || p.length > 40) return title(e) || String(e.app || '').replace(/\.exe$/i, ''); return FILES.test(appOf(e)) ? 'the folder window' : p; };

/** From everything he saw to the few steps that matter. files: what moved between folders meanwhile. recent(name, at): the path of a file you opened. */
function build(events, { files = [], recent = () => null, now = new Date() } = {}) {
  const l = [...events].filter((e) => e && e.k).sort((a, b) => a.at - b.at), out = []; let here = '', start = [], page = null, pageKept = '', lost = false;
  const push = (s, e) => { out.push({ ...s, app: appOf(e), at: e.at }); return out.at(-1); }, last = () => out.at(-1);
  /** Work in another program begins: he goes there by its name, however you got there. */
  const go = (e) => {
    const a = appOf(e); if (e.place && e.place !== 'open menu' && e.place !== 'pop-up') return; if (a === here) { if (start.length) { for (const s of start) push(s.s, s.e); start = []; } } else if (a) { start = []; here = a; if (BROWSER.test(a) && page?.url && page.app === a) { push({ do: 'page', url: page.url, title: page.title }, e); pageKept = page.url; } else push({ do: 'app', name: called(e), exe: a }, e); }
  };
  for (let i = 0; i < l.length; i++) {
    const e = l[i], a = appOf(e);
    if (e.k === 'front' || e.k === 'title') { if (PRIVATE.test(e.title || '')) lost = true; continue; } if (e.k === 'page') { page = { url: e.private ? '' : clean(e.url), title: String(e.title || ''), app: a }; continue; }
    if (e.k === 'click') {
      const q = last(); if (q?.do === 'click' && q.button === e.button && e.at - q.at < 550 && Math.abs((e.x || 0) - q.x) < 7 && Math.abs((e.y || 0) - q.y) < 7) { q.double = true; continue; }
      const step = { do: 'click', what: e.name || '', kind: e.kind || '', button: e.button, x: e.x, y: e.y, ...(e.name ? {} : { spot: [e.ww ? (e.x - e.wx) / e.ww : 0, e.wh ? (e.y - e.wy) / e.wh : 0], size: [e.ww || 0, e.wh || 0] }) };
      if (e.place === 'open menu' && start.length) { start.push({ s: { ...step, in: e.place }, e }); continue; }
      if (e.place === 'taskbar' || e.place === 'desktop' || e.place === 'icons near the clock' || STARTS.test(a)) { start.push({ s: { ...step, in: e.place || 'start' }, e }); const n = start.length; if (STARTS.test(a)) here = ''; if (n > 1 && start[n - 2].s.what === step.what && e.at - start[n - 2].e.at < 550) { start[n - 2].s.double = true; start.pop(); } continue; }
      go(e); push(step, e); continue;
    }
    if (e.k === 'drop') { const q = last(), from = q?.do === 'click' && !q.double ? q : null; if (!from) continue; if (from.what && e.name && from.what !== e.name && !FIELD.has(from.kind)) { out.pop(); push({ do: 'drag', from: from.what, to: e.name }, e); } continue; }
    if (STARTS.test(a) || e.place === 'taskbar') continue;   // what you typed into Start only led to the program
    if (e.k === 'secret') { go(e); if (last()?.do === 'click' && last().kind === 'password field') out.pop(); if (last()?.do !== 'you') push({ do: 'you', what: 'password' }, e); continue; }
    if (e.k === 'text') {
      const v = String(e.value || ''), was = String(e.was || ''); if (!v.trim()) continue; go(e); if (SECRET.test(e.name || '') || CARD.test(v)) { if (last()?.do !== 'you') push({ do: 'you', what: CARD.test(v) ? 'card' : 'password' }, e); continue; }
      const q = last(); if (q?.do === 'click' && q.what === (e.name || '') && FIELD.has(q.kind) && !q.double) out.pop(); else if (q?.do === 'click' && q.double && FIELD.has(q.kind)) out.pop();   // writing goes to the field by itself
      if (BROWSER.test(a) && ADDRESS.test(e.name || '')) { const u = clean(v); if (u) { if (last()?.do === 'page' && last().url === pageKept) out.pop(); pageKept = u; push({ do: 'page', url: u, title: '' }, e); } else push({ do: 'write', field: e.name, kind: e.kind, text: v, whole: true, enter: true }, e); continue; }
      let text = v, whole = LINE.has(e.kind); if (was && v.startsWith(was)) { text = v.slice(was.length); whole = false; } else if (!whole && was) { let s = 0, t = 0; while (s < was.length && s < v.length && was[s] === v[s]) s++; while (t < was.length - s && t < v.length - s && was[was.length - 1 - t] === v[v.length - 1 - t]) t++; text = v.slice(s, v.length - t); }
      if (!text.trim()) continue; text = text.slice(0, 4000); const d = dated(text, now); push({ do: 'write', field: e.name || '', kind: e.kind, text: d, whole, ...(d !== text ? { dated: true } : {}) }, e); continue;
    }
    if (e.k === 'keys') {
      const k = (Array.isArray(e.keys) ? e.keys : [e.keys]).filter(Boolean), q = last(); if (!k.length) continue; if (k.join('+') === 'enter' && q && ['write', 'page'].includes(q.do) && q.app === a && e.at - q.at < 1500) { if (q.do === 'write') q.enter = true; continue; }
      go(e); push({ do: 'keys', keys: k.join('+') }, e); continue;
    }
  }
  if (start.some((s) => s.s.double && s.e.place === 'desktop')) for (const s of start) if (s.s.double) push(s.s, s.e);
  return settle(out, { files, recent, lost, now });
}
/** What you did in the folder window becomes what came of it: "the newest PDF goes from Downloads to Invoices". */
function settle(steps, { files, recent, lost, now }) {
  const out = []; for (let i = 0; i < steps.length;) {
    if (!FILES.test(steps[i].app)) { out.push(steps[i++]); continue; } let j = i; while (j < steps.length && FILES.test(steps[j].app)) j++; const block = steps.slice(i, j), from = block[0].at - 1500, to = (steps[j]?.at ?? Infinity) + 2500, moved = files.filter((f) => f.at >= from && f.at <= to && !f.used); for (const f of moved) f.used = true;
    const opened = block.filter((s) => s.do === 'click' && s.double && s.what).map((s) => ({ s, p: recent(s.what, s.at) })).filter((x) => x.p); i = j;
    if (moved.length) { const sets = new Map(); for (const f of moved) { const k = [f.act, f.from, f.to, path.extname(f.name).toLowerCase(), f.as || ''].join('|'); sets.set(k, [...(sets.get(k) || []), f]); } for (const s of sets.values()) out.push({ do: 'file', act: s[0].act, name: s[0].name, ...(s.length > 1 ? { count: s.length, names: s.map((x) => x.name) } : {}), ...(s[0].as && s.length < 2 ? { as: dated(s[0].as, now) } : {}), from: s[0].from, to: s[0].to, newest: s.every((x) => x.newest !== false), app: block[0].app, at: block[0].at }); }
    if (opened.length) out.push(...opened.map(({ s, p }) => ({ do: 'open', path: p.path, newest: !!p.newest, app: s.app, at: s.at }))); if (!moved.length && !opened.length) out.push(...block);
  }
  const done = out.map((s) => { const x = { ...s }; delete x.at; delete x.x; delete x.y; if (x.do === 'click' && x.button === 'left') delete x.button; if (x.do !== 'click' && x.do !== 'write' && x.do !== 'keys' && x.do !== 'drag') delete x.app; return x; });
  // What only leads nowhere: going to a program and doing nothing there, or two programs in a row that nothing was done in.
  const l = done.filter((s, i) => !(s.do === 'app' && done[i + 1]?.do === 'app') && !(s.do === 'app' && ['file', 'open'].includes(done[i + 1]?.do) && s.name === 'the folder window') && !(s.do === 'app' && s.name === 'the folder window' && !done[i + 1])); return Object.assign(l.slice(0, 60), { lost });
}

const short = (t, n = 60) => { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; }, q = (t) => `“${short(t)}”`, KEYS = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', enter: 'Enter', esc: 'Esc', delete: 'Delete' };
const ending = (n) => ({ '.pdf': 'PDF', '.docx': 'Word file', '.doc': 'Word file', '.xlsx': 'Excel file', '.xls': 'Excel file', '.csv': 'CSV file', '.jpg': 'picture', '.jpeg': 'picture', '.png': 'picture', '.zip': 'ZIP file', '.txt': 'text file' })[path.extname(n).toLowerCase()] || (path.extname(n) ? path.extname(n).slice(1).toUpperCase() + ' file' : 'file');
const place = (u) => { try { const p = new URL(u); return short((p.host.replace(/^www\./, '') + p.pathname).replace(/\/$/, ''), 54); } catch { return short(u); } };
/** One step in plain words, for the list and for his voice. */
function tell(s, nice = (p) => path.basename(p)) {
  const shown = today(s.text ?? ''); switch (s.do) {
    case 'app': return `Go to ${s.name}`; case 'page': return `Open the page ${place(s.url)}`; case 'open': return s.newest ? `Open the newest ${ending(s.path)} in ${nice(path.dirname(s.path))}` : `Open ${path.basename(s.path)}`;
    case 'file': { const w = s.act === 'copy' ? 'Copy' : s.act === 'rename' ? 'Rename' : 'Move', n = s.newest ? s.count ? `the ${s.count} newest ${ending(s.name)}s` : `the newest ${ending(s.name)}` : s.count ? `${s.count} files` : s.name; return s.act === 'rename' ? `Rename ${n} in ${nice(s.from)} to ${today(s.as)}` : `${w} ${n} from ${nice(s.from)} to ${nice(s.to)}${s.as ? ` as ${today(s.as)}` : ''}`; }
    case 'click': return s.what ? `${s.button === 'right' ? 'Right click' : s.button === 'middle' ? 'Middle click' : s.double ? 'Double click' : 'Click'} ${q(s.what)}` : 'Click the same place in the window. It has no name'; case 'drag': return `Drag ${q(s.from)} to ${q(s.to)}`;
    case 'write': { const f = s.field ? ` in ${q(s.field)}` : ''; return `${s.ask ? `Ask you what to write${f}` : `Write ${q(shown)}${f}`}${s.enter ? ', then press Enter' : ''}`; } case 'keys': return `Press ${s.keys.split('+').map((k) => KEYS[k] || k.toUpperCase()).join('+')}`; case 'you': return s.what === 'card' ? 'You type the card number yourself' : 'You type the password yourself';
  } return '';
}

/** What is in your folders: every file with its size and its time. */
async function look(dirs, { most = 40000, ms = 4000 } = {}) {
  const got = new Map(), end = Date.now() + ms, todo = dirs.map((d) => [d, 0]), done = new Set(); while (todo.length && got.size < most && Date.now() < end) {
    const [d, deep] = todo.shift(); if (done.has(d)) continue; done.add(d); let es; try { es = await fs.promises.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of es) { if (e.name.startsWith('.') || e.name.startsWith('~$') || e.name === 'node_modules' || /\.(?:tmp|crdownload|part|partial|download|opdownload)$/i.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) { if (deep < 6) todo.push([p, deep + 1]); } else if (e.isFile()) try { const s = await fs.promises.stat(p); got.set(p, { size: s.size, m: Math.round(s.mtimeMs / 1000), c: s.ctimeMs, b: s.birthtimeMs }); } catch {} }
  } return got;
}
/** Which files went from one folder to another, were copied or got another name. */
function moved(before, after) {
  const key = (v) => `${v.size}|${v.m}`, gone = new Map(), out = []; for (const [p, v] of before) if (!after.has(p)) gone.set(key(v), [...(gone.get(key(v)) || []), p]); const old = new Map(); for (const [p, v] of before) if (after.has(p)) old.set(key(v), p);
  const newest = (p) => { const d = path.dirname(p), x = path.extname(p).toLowerCase(), v = before.get(p); for (const [q, w] of before) if (q !== p && path.dirname(q) === d && path.extname(q).toLowerCase() === x && Math.max(w.m * 1000, w.b || 0) > Math.max(v.m * 1000, v.b || 0)) return false; return true; };
  for (const [p, v] of after) { if (before.has(p)) continue; const from = gone.get(key(v))?.shift(), like = from || (v.size ? old.get(key(v)) : null); if (!like) { continue; } const a = path.dirname(like), b = path.dirname(p), n = path.basename(like), as = path.basename(p); if (!from && a === b) continue; out.push({ act: !from ? 'copy' : a === b ? 'rename' : 'move', name: n, from: a, to: b, ...(as !== n ? { as } : {}), at: v.c, newest: newest(like) }); }
  return out.sort((a, b) => a.at - b.at);
}
/** The files a step means today: named like the one you showed him, the newest first. */
async function newest(dir, name, n = 1) {
  const x = path.extname(name).toLowerCase(), like = new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d+/g, '\\d+') + '$', 'i'); let l = []; for (const f of await fs.promises.readdir(dir)) { if (path.extname(f).toLowerCase() !== x || f.startsWith('.') || f.startsWith('~$')) continue; const p = path.join(dir, f), s = await fs.promises.stat(p).catch(() => null); if (s?.isFile()) l.push({ p, f, at: Math.max(s.mtimeMs, s.birthtimeMs || 0) }); }
  l.sort((a, b) => b.at - a.at); const named = /\d/.test(name) ? l.filter((o) => like.test(o.f)) : []; if (named.length >= n) l = named; return l.slice(0, n).map((o) => o.p);
}

const WATCH = /^(?:(?:please |now |so |hey )?(?:watch me|watch (?:what|how) i (?:do|am doing)(?: it| this)?|(?:learn|remember) (?:this|it) from me|let me show you|i(?: will|'ll|ll)? show you|i want to show you)(?: something| this)?)(?: (?:just )?(?:once|one time|now))?(?: (?:how (?:to|i|you) )?(.+?))?(?: (?:once|one time|now))?$/;
const END = /^(?:(?:ok|okay|so|and|yes) )?(?:(?:i am|i'm|im|we are|that is|that's|thats|it is|it's) )?(?:done|finished|ready|it|all|the end|over)$|^(?:that was (?:it|all|everything)|stop watching(?: me)?|you can stop(?: watching)?|got it|did you (?:get|see) (?:it|that)|end|enough)$/, THROW = /^(?:cancel(?: it| that)?|forget (?:it|that|this)|never ?mind|throw (?:it|that|this) away|do not (?:keep|save) (?:it|that|this)|don't (?:keep|save) (?:it|that|this)|start (?:over|again))$/, KEEP = /^(?:keep|save|remember) (?:it|this|that|the (?:job|list|steps))$/;
const DO = /^(?:do|run|start|make|repeat|handle|take care of|go through) (?:my |the |our |a )?(?:job |task )?(.+?)(?: job| task)?(?: again| now| for me| like i showed you)*$/, LIST = /^(?:(?:what|which) jobs (?:do you know|have you learned|did i (?:show|teach) you|can you do)|show (?:me )?(?:my|the|your) jobs|list (?:my|the) jobs|what did i show you)$/, DROP = /^(?:forget|delete|remove) (?:the |my )?(?:job |task )?(.+?)(?: job| task)?$/;
const name = (t) => flat(t).replace(lang.now()?.article || /^$/, '').replace(/^(?:how to |how i |how you |while i |doing |do |the |my |a |our |job |task )+/, '').replace(/ (?:job|task|once|one time)$/, '').trim();

// "Do the invoice", but "save the photos".
const VERB = /^(?:save|send|make|open|write|print|export|import|check|clean|update|put|copy|move|upload|download|create|fill|book|pay|file|back up|start|close|prepare|sort|scan|convert|add|set|post|order|log|sign|search|find|get|rename|delete|empty|turn|build|answer|archive) /, order = (n) => lang.now()?.order(String(n).trim().replace(/^./, (c) => c.toLowerCase())) || (VERB.test(name(n)) ? name(n) : `do the ${name(n)}`);

class Jobs {
  /** core, hands, ui, log. file: where they are kept. dirs(): your folders. recent(name, at): a file you opened. page(): the address in the browser. show(): opens the list. front(): his window. aside(): his window makes room. nice(p): a folder in short words. */
  constructor(x) { Object.assign(this, { ui() {}, log() {}, dirs: () => [], recent: () => null, address: async () => null, show() {}, front() {}, aside() {}, saved() {}, nice: (p) => path.basename(p), now: () => new Date(), every: 300, patience: 8000 }, x); this.watching = null; this.draft = null; this.playing = null; let l = []; try { l = JSON.parse(fs.readFileSync(this.file, 'utf8')).jobs; } catch (e) { if (e.code !== 'ENOENT') this.log(`jobs: ${e.message}`); } this.list = Array.isArray(l) ? l.filter((j) => j?.id && j.name && Array.isArray(j.steps)) : []; }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify({ jobs: this.list }, null, 1)); fs.renameSync(t, this.file); this.saved(); }
  get busy() { return !!(this.watching || this.playing); }
  paint(j) { return { id: j.id || '', name: j.name || '', used: j.used || 0, last: j.last || null, steps: j.steps.map((s) => ({ text: tell(s, this.nice), do: s.do, choice: s.do === 'write' ? (s.ask ? 'ask' : 'same') : ['file', 'open'].includes(s.do) ? (s.newest ? 'newest' : 'this') : '', weak: s.do === 'click' && !s.what })) }; }
  view() { return { watching: this.watching ? { name: this.watching.name, n: this.watching.n } : null, playing: this.playing ? { id: this.playing.job.id, at: this.playing.at } : null, draft: this.draft ? { ...this.paint(this.draft), lost: !!this.draft.lost } : null, list: this.list.map((j) => this.paint(j)) }; }
  tell(m = {}) { this.ui({ t: 'shown', view: this.view(), ...m }); }

  // ---- watching -------------------------------------------------------------------------
  async watch(called = '') {
    if (this.watching) return { say: 'I am watching already. Say done when you are finished.' }; if (this.playing) return { say: 'One moment, I am still doing a job.' }; const me = this.watching = { name: called, seen: [], n: 0, at: Date.now() }; this.draft = null;
    try { me.before = look(this.dirs()); await this.hands.watch(true); } catch (e) { this.watching = null; this.tell(); return { say: String(e.message || e) }; }
    me.t = setInterval(() => this.see(me), this.every); me.end = setTimeout(() => this.watching === me && this.finish(true), 15 * 60000); this.tell(); this.log('jobs: watching'); setTimeout(() => this.watching === me && this.aside(), 2500); return { say: `I am watching${called ? '' : ' now'}. Do it one time, and say done at the end.` };
  }
  /** Fetches what happened, and asks a browser which page it shows. */
  async see(me) {
    if (me.busy) return; me.busy = true; try {
      const l = await this.hands.watched(); me.seen.push(...l); for (const e of l) if ((e.k === 'front' || e.k === 'title') && BROWSER.test(appOf(e))) me.ask = e;
      me.n = me.seen.filter((e) => ['click', 'text', 'keys'].includes(e.k)).length; if (l.length) this.tell(); if (me.ask && !(Date.now() < me.askAt)) { const e = me.ask; me.ask = null; me.askAt = Date.now() + 1200; const p = await this.address().catch(() => null); if (p) me.seen.push({ k: 'page', at: e.at, app: e.app, url: p.url, private: p.private, title: p.title }); }
    } catch (e) { if (!me.err) this.log(`jobs: ${e.message}`); me.err = e.message; } finally { me.busy = false; }
  }
  /** You are done: he puts the list together and shows it. Nothing is kept until you say so. */
  async finish(late) {
    const me = this.watching; if (!me) return null; this.watching = null; clearInterval(me.t); clearTimeout(me.end); this.tell(); while (me.busy) await sleep(30); await this.hands.watch(false).catch((e) => this.log(`jobs: ${e.message}`)); me.busy = false; await this.see(me); const before = await me.before.catch(() => new Map()), after = before.size ? await look(this.dirs()) : new Map();
    const steps = build(me.seen, { files: moved(before, after).filter((f) => f.at >= me.at - 1000), recent: (n, at) => this.recent(n, at), now: this.now() }); this.log(`jobs: saw ${me.seen.length} things, ${steps.length} steps`); if (!steps.length) return { say: 'I saw nothing that I could do again. Some programs do not tell me what is in them.' };
    this.draft = { name: me.name, steps, lost: steps.lost }; this.front(); this.show(); this.tell(); const n = steps.length; if (!this.draft.name) setTimeout(() => this.baptize(this.draft).catch((e) => this.log(`jobs: ${e.message}`)), 0);
    return { say: `${late ? 'I stopped watching after fifteen minutes. ' : ''}I saw ${n === 1 ? 'one step' : `${n} steps`}.${this.draft.name ? ' Look over the list, and press keep it.' : ''}`, quiet: false };
  }
  async baptize(d) { const n = await this.core.query('What should I call it?'); if (this.draft !== d || d.name) return; if (n) { d.name = name(n).slice(0, 60) || String(n).slice(0, 60); this.tell(); } await this.core.tell(d.name ? `Good, ${d.name}. Look over the list, and press keep it.` : 'Look over the list, give it a name, and press keep it.'); }
  async cancel() { const me = this.watching; if (me) { this.watching = null; clearInterval(me.t); clearTimeout(me.end); await this.hands.watch(false).catch(() => {}); await this.hands.watched().catch(() => {}); } this.draft = null; this.tell(); }
  /** What you change in the list before you keep it, or later. */
  edit(id, i, what, x) {
    const j = id ? this.list.find((o) => o.id === id) : this.draft; if (!j) return; if (what === 'name') j.name = String(x || '').trim().slice(0, 60) || j.name; else { const s = j.steps[i]; if (!s) return; if (what === 'drop') { j.steps.splice(i, 1); if (!j.steps.length && id) this.list = this.list.filter((o) => o !== j); } else if (what === 'choice') { if (s.do === 'write') s.ask = x === 'ask'; else if (s.do === 'file' || s.do === 'open') s.newest = x === 'newest'; } }
    if (id) this.save(); this.tell();
  }
  keep(called) { const d = this.draft; if (!d) return { say: 'There is nothing to keep.' }; if (called) d.name = String(called).trim().slice(0, 60); if (!d.name) return { say: 'Give it a name first.' }; const old = this.list.find((j) => same(name(j.name), name(d.name))); this.list = this.list.filter((j) => j !== old); this.list.unshift({ id: old?.id || crypto.randomBytes(6).toString('hex'), name: d.name, steps: [...d.steps], on: this.now().toISOString().slice(0, 10), used: 0 }); if (this.list.length > 60) this.list.pop(); this.draft = null; this.save(); this.tell(); return { say: `Good. From now on just say: ${order(d.name)}.` }; }
  drop(id) { const j = this.list.find((o) => o.id === id); if (!j) return false; if (this.playing?.job === j) this.halt(); this.list = this.list.filter((o) => o !== j); this.save(); this.tell(); return true; }
  find(t) { const k = name(t); if (!k) return null; return this.list.find((j) => name(j.name) === k) || this.list.find((j) => { const n = name(j.name); return k.length > 4 && alike(n, k) >= .86; }) || null; }

  // ---- doing it again -------------------------------------------------------------------
  halt() { if (this.watching) return void this.finish().then((r) => r?.say && this.core.say(r.say)); if (this.playing) this.playing.off = true; }
  /** Waits for the program of this step, and brings it forward when it is somewhere behind. */
  async reach(app, live) {
    const end = Date.now() + this.patience, fits = (w) => { const a = String(w.app).replace(/\.exe$/i, ''); return same(a, app) || (BROWSER.test(app) && BROWSER.test(a)); }; let tried = 0; while (true) { live(); const l = await this.hands.windows().catch(() => []), at = l.find((w) => w.active); if (at && fits(at)) return at; const w = l.find(fits); if (w && Date.now() > end - this.patience * .9 && tried < 2) { tried++; await this.hands.windowDo(w, 'focus').catch(() => {}); } if (Date.now() > end) throw new Error(at ? `I see ${short(at.title || at.app, 40)} and not the program that belongs here.` : 'The program that belongs here is not open.'); await sleep(250); }
  }
  async step(s, live) {
    const use = (n, a) => this.core.useTool(n, a, 'quick'), until = async (f, again) => { const end = Date.now() + this.patience; while (true) { live(); try { return await f(); } catch (e) { if (Date.now() > end || !again.test(e.message)) throw e; } await sleep(450); } }, words = tell(s, this.nice);
    if (s.do === 'app') { const l = await this.hands.windows().catch(() => []), n = s.name === 'the folder window' ? '' : flat(s.name), w = l.find((x) => n && (flat(x.app) === n || flat(x.title).endsWith(n) || flat(x.app).replace(/ /g, '') === n.replace(/ /g, ''))) || (s.exe && !/^applicationframehost$/i.test(s.exe) && l.find((x) => same(String(x.app).replace(/\.exe$/i, ''), s.exe))); if (w) return w.active ? null : use('window', { action: 'focus', name: String(w.id) }); if (!n) return use('open_file', { path: 'downloads' }); return use('open_app', { name: s.name.replace(/^(?:Microsoft|Mozilla|Adobe) (?=\w)/, '') }).catch((e) => { if (!/install|find|know/i.test(e.message)) throw e; return use('open_app', { name: s.name }); }); }
    if (s.do === 'page') return use('open_website', { url: s.url });
    if (s.do === 'open') { let p = s.path; if (s.newest) { [p] = await newest(path.dirname(s.path), path.basename(s.path)); if (!p) throw new Error(`There is no ${ending(s.path)} in ${this.nice(path.dirname(s.path))}.`); } return use('open_file', { path: p }); }
    if (s.do === 'file') { let l = (s.names || [s.name]).map((n) => path.join(s.from, n)); if (s.newest) { l = await newest(s.from, s.name, s.count || 1); if (!l.length) throw new Error(`There is no ${ending(s.name)} in ${this.nice(s.from)}.`); } return use('move_files', { action: s.act === 'copy' ? 'copy' : 'move', paths: l, to: s.as ? path.join(s.act === 'rename' ? s.from : s.to, today(s.as, this.now())) : s.to }); }
    if (s.do === 'you') { const r = await this.core.query(s.what === 'card' ? 'Now it is your turn. Type the card number yourself, and say go on when you are done.' : 'Now it is your turn. Type the password yourself, and say go on when you are done.', 180000); if (!r) throw new Error('You did not say go on.'); return null; }
    const w = s.app ? await this.reach(s.app, live) : null;
    if (s.do === 'click') {
      if (s.what) return until(() => use('click_on', { what: s.what, ...(s.button ? { button: s.button } : {}), ...(s.double ? { double: true } : {}) }), /nothing called|not on the screen any more|not in the last reading/i);
      const r = w?.rect; if (!r || !s.size?.[0] || Math.abs(r[2] - s.size[0]) > s.size[0] * .06 || Math.abs(r[3] - s.size[1]) > s.size[1] * .06) throw new Error('This thing has no name, and the window has another size than when you showed me.'); await this.hands.mouse('click', { px: [r[0] + r[2] * s.spot[0], r[1] + r[3] * s.spot[1]], button: s.button || 'left', count: s.double ? 2 : 1 }); return sleep(300);
    }
    if (s.do === 'drag') return until(() => use('drag', { from: s.from, to: s.to, what: words }), /nothing called/i); if (s.do === 'keys') { await sleep(150); return use('press_keys', { keys: s.keys, what: words }); }
    if (s.do === 'write') { let t = today(s.text, this.now()); if (s.ask) { t = await this.core.query(`What should I write${s.field ? ` in ${short(s.field, 40)}` : ''}?`); if (!t) throw new Error('You did not tell me what to write.'); await this.reach(s.app, live); } return until(() => use('write_in', { text: t, ...(s.field ? { field: s.field } : {}), ...(s.whole ? { replace: true } : {}), enter: !!s.enter, what: words }), /no field called/i); }
  }
  /** Does the whole job. Every step has to work before the next one begins. */
  async play(j) {
    if (this.busy) return { ok: false, say: this.watching ? 'I am watching you at the moment.' : 'I am still doing a job.' }; const me = this.playing = { job: j, at: 0, off: false }, live = () => { if (me.off) throw new Error('off'); }; this.tell(); let ok = false, say = '';
    try { for (const s of j.steps) { live(); await this.step(s, live); live(); me.at++; this.tell(); await sleep(this.pause ?? 180); } ok = true; say = VERB.test(name(j.name)) ? 'That is done.' : `The ${name(j.name)} is done.`; }
    catch (e) { const s = j.steps[me.at]; this.log(`jobs: ${j.name}, step ${me.at + 1}: ${e.message}`); say = me.off ? '' : `I stopped at step ${me.at + 1} of ${j.steps.length}: ${tell(s, this.nice).replace(/[“”]/g, '')}. ${String(e.message || e).replace(/ Do not try another way\.$/, '')}`; }
    this.playing = null; j.used = (j.used || 0) + 1; j.last = { ok, at: Date.now(), step: ok ? 0 : me.at + 1 }; this.save(); this.tell(); return { ok, say };
  }
  start(j) { setTimeout(async () => { const r = await this.play(j).catch((e) => ({ say: String(e.message || e) })); if (r.say) this.core.say(r.say); }, 0); return { say: '', quiet: true }; }

  /** What you can say. */
  async command(text) {
    const t = flat(text).replace(/^(?:please|jarvis|hey|can you|could you|will you|would you) /, '').replace(/ please$/, '');
    if (this.watching) { if (END.test(t) || KEEP.test(t)) return this.finish(); if (THROW.test(t)) { await this.cancel(); return { say: 'All right, I have forgotten it.' }; } }
    if (this.draft) { if (KEEP.test(t) || /^(?:yes )?(?:it is|that is|that's|it's|looks) (?:right|good|fine|correct)$/.test(t)) return this.keep(); if (THROW.test(t)) { this.draft = null; this.tell(); return { say: 'All right, I have forgotten it.' }; } const n = /^(?:call it|name it|the name is) (.+)$/.exec(t); if (n) return this.keep(name(n[1])); }
    const w = WATCH.exec(t); if (w && !/^(?:on|with|through|from|at|in) /.test(w[1] || '')) return this.watch(name(w[1] || ''));
    if (LIST.test(t)) { this.show(); const n = this.list.length; return { say: n ? `I know ${n === 1 ? 'one job' : `${n} jobs`}: ${this.list.slice(0, 5).map((j) => name(j.name)).join(', ')}${n > 5 ? ', and more' : ''}.` : 'None yet. Say watch me, and do it one time.' }; }
    if (!this.list.length) return null; const d = DO.exec(t) || lang.now()?.job.exec(t), j = (d && this.find(d[1])) || (t.split(' ').length > 1 && this.list.find((x) => name(x.name) === name(t))) || null; if (j && !/^(?:forget|delete|remove|stop|cancel|do not|don't) /.test(t)) return this.start(j);
    const x = DROP.exec(t), o = x && this.list.find((y) => name(y.name) === name(x[1])); if (o) { this.drop(o.id); return { say: `I have forgotten how to ${order(o.name)}.` }; } return null;
  }
  /** For the big brain, so that you can ask for a job in any words, or let it happen at a set time. */
  tool() {
    return { name: 'do_job', description: 'Do a job the owner has shown you once ("watch me"), step by step, exactly as shown. action list gives the names. Use it when the owner asks for one of these jobs in other words.', schema: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'do'], description: 'What to do' }, name: { type: 'string', description: 'Name of the job, from the list' } }, required: ['action'], additionalProperties: false }, risk: () => 0, say: (a) => a.action === 'list' ? 'Look at the jobs he knows' : `Do the job ${a.name || ''}`,
      run: async (a) => { if (a.action !== 'do') return this.list.map((j) => ({ name: j.name, steps: j.steps.map((s) => tell(s, this.nice)) })); const j = this.find(a.name || ''); if (!j) throw new Error(`There is no job called "${a.name}". I know: ${this.list.map((x) => x.name).join(', ') || 'none'}`); if (j.steps.some((s) => s.ask || s.do === 'you')) { this.core.free().then(() => this.start(j)); return 'It starts as soon as you have stopped talking, because the owner has to answer something in between. Say nothing more.'; } const r = await this.play(j); if (!r.ok) throw new Error(r.say || 'The owner stopped it.'); return r.say; } };
  }
}
module.exports = { Jobs, build, settle, tell, clean, dated, today, moved, look, newest, name, PRIVATE, BROWSER, ADDRESS };
