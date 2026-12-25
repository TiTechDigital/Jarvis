'use strict';
// You use this computer, and him, from your phone. The phone opens a web page, and picture, sound and touches go
// directly between the two, encrypted from end to end. The meeting point only passes on the first sealed letters.
// Nothing is open unless you switched it on, scanned the code at this computer, and know the PIN.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { promisify } = require('util'), scrypt = promisify(crypto.scrypt), lang = require('../lang'), { flat } = require('../lang/flat');

const CODE = 5 * 60000, TRIES = 5, AGAIN = 5 * 60000, QUIET = 60000;   // how long a code is good, wrong PINs, coming back without the PIN, silence of the meeting point
const HIS = { state: ['what', 'by'], step: ['label'], card: ['title', 'text'], 'not-you': ['text'], trouble: ['text'], bye: ['why'] }, own = (m) => { const o = { ...m }; for (const k of HIS[m.t] || []) if (typeof o[k] === 'string') o[k] = lang.tr(o[k]); if (o.asking) o.asking = own({ ...o.asking, t: 'state' }); return o; };
const nap = (ms) => new Promise((k) => setTimeout(k, ms)), random = (n = 32) => crypto.randomBytes(n).toString('base64url');
const boxOf = (token) => crypto.createHash('sha256').update(token).digest('base64url').slice(0, 22);
/** A letter only somebody with the key can read or write. to: who it is for, so that it cannot be sent back to its writer. */
function seal(key, to, what) { const n = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), n); c.setAAD(Buffer.from(to)); return { n: n.toString('base64url'), c: Buffer.concat([c.update(JSON.stringify(what), 'utf8'), c.final(), c.getAuthTag()]).toString('base64url') }; }
function unseal(key, to, l) { try { const b = Buffer.from(l.c, 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), Buffer.from(l.n, 'base64url')); d.setAAD(Buffer.from(to)); d.setAuthTag(b.subarray(-16)); return JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString('utf8')); } catch { return null; } }

// What the phone may press. Everything else in a message is ignored.
const KEYS = new Set(['esc', 'enter', 'tab', 'space', 'backspace', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown', 'left', 'up', 'right', 'down', 'ctrl', 'alt', 'shift', 'win', ...'abcdefghijklmnopqrstuvwxyz0123456789', ...";=,-./`[\\]'", ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`)]);
// What he shows on his own screen and the phone needs too. Settings, notes and keys are not in it.
const SHOWN = new Set(['state', 'heard', 'overheard', 'you', 'reply', 'step', 'card', 'not-you', 'timers', 'idle-steps', 'mic-low', 'auto', 'show-number']);

/** Your finger on the phone. One thing after the other, and of many small moves only the last one. */
class Hand {
  constructor({ hands, place, log = () => {} }) { Object.assign(this, { hands, place, log }); this.q = []; this.down = new Set(); this.sore = ''; }
  push(x) {
    const l = this.q.at(-1); if (x.t === 'm' && l?.t === 'm') return void Object.assign(l, x); if (x.t === 's' && l?.t === 's' && l.s.length + x.s.length < 400) return void (l.s += x.s); if (x.t === 'w' && l?.t === 'w') return void (l.n += x.n);
    if (this.q.length < 300) this.q.push(x); this.run();
  }
  async run() { if (this.going) return; this.going = true; try { while (this.q.length) { try { await this.one(this.q.shift()); this.sore = ''; } catch (e) { if (this.sore !== e.message) { this.sore = e.message; this.log(`phone hand: ${e.message}`); this.trouble?.(e.message); } } } } finally { this.going = false; } }
  async one(x) {
    const H = this.hands;
    if (x.t === 'm') return H.point(this.place(x.x, x.y));
    if (x.t === 'c') { await H.point(this.place(x.x, x.y)); await H.press(x.b, true); await nap(25); return H.press(x.b, false); }   // at once, without the way his own hand takes to a place
    if (x.t === 'b') { x.d ? this.down.add(x.b) : this.down.delete(x.b); return H.press(x.b, x.d); }
    if (x.t === 'w') { const n = Math.max(-40, Math.min(40, x.n)); return n && H.mouse('scroll', { steps: n }); }
    if (x.t === 's') return H.type(x.s);
    if (x.t === 'k') for (let i = 0; i < x.n; i++) await H.keys([...x.k]);
  }
  /** The phone is gone: no button may stay down. */
  free() { this.q = []; for (const b of [...this.down]) this.push({ t: 'b', b, d: false }); }
}
/** Takes a touch from outside apart and builds a clean one, or nothing. */
function clean(m) {
  const at = (v) => Math.max(0, Math.min(1, Number(v))), b = m.b === 'right' ? 'right' : 'left';
  if (m.t === 'm' || m.t === 'c') { const x = at(m.x), y = at(m.y); return Number.isFinite(x) && Number.isFinite(y) ? { t: m.t, x, y, b } : null; }
  if (m.t === 'b') return { t: 'b', b, d: !!m.d }; if (m.t === 'w') { const n = Math.round(Number(m.n)); return Number.isFinite(n) && n ? { t: 'w', n } : null; }
  if (m.t === 's') { const s = String(m.s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b]/g, '').slice(0, 2000); return s ? { t: 's', s } : null; }
  if (m.t === 'k') { const k = Array.isArray(m.k) ? m.k.map(String) : []; return k.length && k.length <= 4 && k.every((x) => KEYS.has(x)) ? { t: 'k', k, n: Math.max(1, Math.min(50, Math.round(Number(m.n)) || 1)) } : null; }
  return null;
}

class Phone {
  /** act: what the phone can ask of him. screens: the screens of this computer. sign: the sign on the screen while a phone is connected. */
  constructor(x) {
    Object.assign(this, { log() {}, fetch: (...a) => fetch(...a), now: null, pair: null, state: 'off', msg: '', calls: new Map(), n: 0, seen: [], back: null }, x); this.read();
    this.hand = new Hand({ hands: this.hands, place: (a, b) => this.screens.place(this.screen, a, b), log: this.log }); this.hand.trouble = (text) => this.tell({ t: 'trouble', text });
  }
  read() { let d = {}; try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {} this.d = { v: 1, on: false, server: '', pin: null, phones: [], ...d, token: /^[\w-]{43}$/.test(d.token) ? d.token : random() }; }
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.d), { mode: 0o600 }); fs.renameSync(t, this.file); }
  get server() { return this.d.server || this.home || ''; }
  get wanted() { return !!(this.d.on && this.server && this.d.pin && (this.d.phones.length || this.pair)); }
  view() {
    if (this.pair && Date.now() > this.pair.until) this.pair = null;
    return { on: this.d.on, server: this.server, box: boxOf(this.d.token), pin: !!this.d.pin, state: this.state, msg: this.msg, now: this.now ? this.now.name : '', code: this.pair ? { rows: this.pair.rows, link: this.pair.link, until: this.pair.until } : null, phones: this.d.phones.map((p) => ({ id: p.id, name: p.name, at: p.at, seen: p.seen || 0, here: this.now?.id === p.id })) };
  }
  paint() { this.ui({ t: 'phone', do: 'view', view: this.view() }); }

  // ---- the settings --------------------------------------------------------------------
  async ask(what, x) {
    this.msg = '';
    try {
      if (what === 'on') { this.d.on = !!x; if (!x) { this.pair = null; this.end('Your computer no longer lets phones in.'); } this.save(); this.tune(); }
      else if (what === 'server') { const s = address(x) || this.home || '', other = s !== this.server; this.d.server = s === this.home ? '' : s; this.save(); if (other) { this.pair = null; this.end(); this.tune(true); } }   // left empty: the one that comes with him
      else if (what === 'pin') { const p = String(x || ''); if (!/^\d{6,12}$/.test(p)) throw new Error('A PIN has 6 to 12 digits.'); if (/^(\d)\1+$/.test(p) || '01234567890123'.includes(p) || '98765432109876'.includes(p)) throw new Error('That PIN is easy to guess. Take another one.'); const salt = random(16); this.d.pin = { salt, hash: (await scrypt(p, salt, 32)).toString('base64url') }; this.back = null; this.save(); this.tune(); }
      else if (what === 'code') this.code(); else if (what === 'uncode') { this.pair = null; this.tune(); }
      else if (what === 'drop') { this.d.phones = this.d.phones.filter((p) => p.id !== x); if (this.back?.id === x) this.back = null; this.save(); for (const c of [...this.calls.values()]) if (c.id === x) this.bye(c, 'This phone was removed.'); this.tune(); }
      else if (what === 'end') this.end('Ended at the computer.');
    } catch (e) { this.msg = String(e.message || e); } return this.view();
  }
  /** "Connect my phone". The code itself he shows only after a click: whoever scans it sees this computer. */
  command(text) {
    const t = flat(text).replace(/^(?:please|can you|could you|i want to) /, '').replace(/ please$/, ''); if (!/^(?:(?:connect|pair|link|add) (?:my|a|this|the|another) (?:phone|iphone|mobile)|(?:show|make)(?: me)? the code for (?:my|the) phone|(?:use|see|control) (?:you|this computer|my computer|the computer) (?:from|on|with) my (?:phone|iphone|mobile))$/.test(t)) return null;
    this.page?.(); return { say: !this.server ? 'For that you need a meeting point, a small server where your phone and this computer find each other. Enter its address on this page.' : !this.d.pin ? 'Choose a PIN on this page first. Then I show you the code for your phone.' : 'Press “Show the code” on this page, and scan it with your phone.' };
  }
  /** A code for one phone and five minutes. The key stands behind the #, and that part of a link is never sent to a server. */
  code() {
    if (!this.server) throw new Error('First enter the address of the meeting point.'); if (!this.d.pin) throw new Error('First choose a PIN.'); if (!this.d.on) { this.d.on = true; this.save(); }
    const key = random(), link = `${this.server}/#p=${boxOf(this.d.token)}.${key}`, q = require('qrcode-generator')(0, 'M'); q.addData(link); q.make();
    this.pair = { key, link, until: Date.now() + CODE, rows: Array.from({ length: q.getModuleCount() }, (_, r) => Array.from({ length: q.getModuleCount() }, (_, c) => q.isDark(r, c) ? 1 : 0).join('')) };
    clearTimeout(this.old); this.old = setTimeout(() => { this.pair = null; this.tune(); this.paint(); }, CODE); this.old.unref?.(); this.tune();
  }

  // ---- the meeting point ---------------------------------------------------------------
  /** Listens there only while there is somebody to wait for. */
  tune(anew) { if (anew || !this.wanted) { this.ear?.abort(); this.ear = null; this.state = 'off'; } if (this.wanted && !this.ear) this.listen(); }
  /** After sleep, or with another network, the old line is dead without anybody noticing. */
  wake() { if (this.wanted) this.tune(true); }
  async listen() {
    const me = this.ear = new AbortController(), box = boxOf(this.d.token); let nap = 1000; this.state = 'reaching';
    while (!me.signal.aborted) {
      const line = new AbortController(), stop = () => line.abort(); me.signal.addEventListener('abort', stop); let still = setTimeout(stop, QUIET);
      try {
        const r = await this.fetch(`${this.server}/box/${box}`, { headers: { Authorization: `Bearer ${this.d.token}` }, signal: line.signal, credentials: 'omit' }); if (!r.ok) throw new Error(`it answered ${r.status}`); const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { done, value } = await rd.read(); if (done) break; clearTimeout(still); still = setTimeout(stop, QUIET); buf += dec.decode(value, { stream: true }); if (buf.length > 200000) throw new Error('it talks too much');
          for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l || me.signal.aborted) continue; let m; try { m = JSON.parse(l); } catch { continue; } if (m.up) { nap = 1000; if (this.state !== 'ready') { this.state = 'ready'; this.log('phone: at the meeting point'); this.paint(); } } else this.letter(m).catch((e) => this.log('phone: ' + e.message)); }
        }
      } catch (e) { if (!me.signal.aborted && this.state !== 'away') this.log(`phone: the meeting point is away, ${e.message}`); } finally { clearTimeout(still); me.signal.removeEventListener('abort', stop); line.abort(); }
      if (me.signal.aborted) return; if (this.state !== 'away') { this.state = 'away'; this.paint(); }
      await new Promise((k) => { const t = setTimeout(k, nap * (0.7 + Math.random() * 0.6)); me.signal.addEventListener('abort', () => { clearTimeout(t); k(); }, { once: true }); }); nap = Math.min(nap * 2, 60000);
    }
  }
  async letter(l) {
    if (typeof l.to !== 'string' || !/^[\w-]{22}$/.test(l.to) || typeof l.id !== 'string' || this.seen.includes(l.n)) return; const fresh = l.id === 'new', p = this.d.phones.find((x) => x.id === l.id), key = fresh ? this.pair && Date.now() < this.pair.until && this.pair.key : p?.key;
    if (!key) return; const m = unseal(key, `pc ${l.id} ${l.to}`, l); if (!m || m.t !== 'offer' || typeof m.sdp !== 'string') return; this.seen = [...this.seen.slice(-300), l.n];
    const waiting = [...this.calls.values()].filter((c) => c.stage !== 'open'); if (waiting.length >= 4) this.drop(waiting[0]);
    const c = { n: ++this.n, id: fresh ? '' : p.id, name: fresh ? String(m.name || 'Phone').replace(/[^\p{L}\p{N} .,'()-]/gu, '').trim().slice(0, 40) || 'Phone' : p.name, key, to: l.to, fresh, stage: 'calling' }; this.calls.set(c.n, c); c.late = setTimeout(() => c.stage !== 'open' && this.drop(c), 120000); c.late.unref?.();
    this.ui({ t: 'phone', do: 'offer', n: c.n, sdp: m.sdp, ice: await this.ice() });
  }
  async ice() { try { const r = await this.fetch(`${this.server}/ice?box=${boxOf(this.d.token)}`, { signal: AbortSignal.timeout(5000), credentials: 'omit' }); const l = await r.json(); return Array.isArray(l) ? l : []; } catch { return []; } }
  async answer(c, sdp) { const r = await this.fetch(`${this.server}/box/${c.to}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(seal(c.key, `phone ${c.to}`, { t: 'answer', sdp })), signal: AbortSignal.timeout(10000), credentials: 'omit' }); if (!r.ok) throw new Error(`the answer did not arrive, ${r.status}`); }

  // ---- one phone -----------------------------------------------------------------------
  /** His window holds the line and tells what comes over it. Who may do what is decided here. */
  async line(what, n, x) {
    const c = this.calls.get(n); if (!c) return;
    if (what === 'answer') return this.answer(c, String(x)).catch((e) => { this.log('phone: ' + e.message); this.drop(c); });
    if (what === 'up') return this.up(c); if (what === 'down') return this.gone(c); if (what === 'got' && x && typeof x === 'object') return this.got(c, x);
  }
  /** His own words go out in his language. What you said and what the AI answers stay as they are. */
  send(c, m) { this.ui({ t: 'phone', do: 'send', n: c.n, m: lang.now() ? own(m) : m }); }
  tell(m) { if (this.now) this.send(this.now, m); }
  up(c) {
    if (c.stage !== 'calling') return;
    if (c.fresh) {
      if (this.pair?.key !== c.key) return this.bye(c, 'That code was already used. Make a new one at the computer.'); this.pair = null; clearTimeout(this.old);
      const p = { id: random(12), key: random(), name: c.name, at: Date.now(), seen: Date.now(), wrong: 0 }; this.d.phones.push(p); this.save(); c.id = p.id; this.log(`phone: paired ${p.name}`); this.send(c, { t: 'paired', id: p.id, key: p.key, name: this.name() }); return this.open(c);
    }
    if (this.now?.id === c.id || (this.back?.id === c.id && Date.now() < this.back.until)) return this.open(c); c.stage = 'pin'; this.send(c, { t: 'pin', lang: lang.code });
  }
  async pin(c, given) {
    const p = this.d.phones.find((x) => x.id === c.id); if (!p || c.checking) return; c.checking = true; const s = String(given || '').slice(0, 12);
    // Counted before it is checked, so that pulling the plug does not give another try.
    const out = () => { if (!this.d.phones.includes(p)) return this.bye(c, 'Too many wrong PINs. Pair this phone again at the computer.'); this.d.phones = this.d.phones.filter((x) => x !== p); this.save(); this.note?.('A phone was locked out', `${p.name} entered a wrong PIN ${TRIES} times. To use it again, pair it again at this computer.`); this.bye(c, 'Too many wrong PINs. Pair this phone again at the computer.'); this.tune(); this.paint(); };
    p.wrong = (p.wrong || 0) + 1; this.save(); if (p.wrong > TRIES) return out(); const h = await scrypt(s, this.d.pin.salt, 32), ok = crypto.timingSafeEqual(h, Buffer.from(this.d.pin.hash, 'base64url')); c.checking = false; if (!this.calls.has(c.n)) return; if (!this.d.phones.includes(p)) return out();
    if (ok) { p.wrong = 0; this.save(); return this.open(c); } this.log(`phone: wrong PIN from ${p.name}, ${p.wrong}`);
    p.wrong < TRIES ? this.send(c, { t: 'pin', lang: lang.code, left: TRIES - p.wrong }) : out();
  }
  async open(c) {
    if (this.now && this.now !== c) this.now.id === c.id ? this.gone(this.now, true) : this.bye(this.now, 'Another phone took over.'); this.now = c;   // the same phone again: its old line broke and nobody had noticed yet
    c.stage = 'open'; clearTimeout(c.late); this.back = null; const p = this.d.phones.find((x) => x.id === c.id); if (p) { p.seen = Date.now(); this.save(); }
    this.log(`phone: ${c.name} is connected`); this.sign?.(c.name); const l = this.screens.list(); this.screen = l.some((s) => s.id === this.screen) ? this.screen : l[0]?.id;
    this.send(c, { t: 'open', lang: lang.code, name: this.name(), ...this.hello(), screens: l, screen: this.screen }); this.paint(); await this.show(c, true);
  }
  /** Which screen the phone sees. */
  async show(c, first) { let source = ''; try { source = await this.screens.source(this.screen); } catch (e) { this.log('phone: ' + e.message); } if (this.now !== c) return; if (!source) this.send(c, { t: 'trouble', text: 'The computer does not let me show its screen.' }); this.ui({ t: 'phone', do: first ? 'open' : 'show', n: c.n, source, sound: !!this.screens.sound }); }
  got(c, m) {
    if (c.stage === 'pin') return m.t === 'pin' ? this.pin(c, m.pin) : undefined; if (c.stage !== 'open' || this.now !== c) return;
    const h = clean(m); if (h) return this.hand.push(h);
    if (m.t === 'text') this.act.text(String(m.s || '').slice(0, 8000)); else if (m.t === 'stop') this.act.stop(); else if (m.t === 'listen') this.act.listen(); else if (m.t === 'answer') this.act.answer(m.y === 'always' ? 'always' : m.y === true);
    else if (m.t === 'mic') { this.ui({ t: 'phone', do: 'mic', n: c.n, on: !!m.on }); if (m.on) this.act.listen(); } else if (m.t === 'screen' && this.screens.list().some((s) => s.id === m.id)) { this.screen = m.id; this.tell({ t: 'screen', id: m.id }); this.show(c); } else if (m.t === 'bye' || m.t === 'gone') this.gone(c, m.t === 'bye');   // gone: the page was put away, and may come back
  }
  /** What he shows on his own screen. */
  hear(m) { if (this.now && m.t === 'ready') this.tell({ t: 'ears', on: !!m.ready?.ears }); if (this.now && SHOWN.has(m.t)) this.tell(m); }
  drop(c) { clearTimeout(c.late); this.calls.delete(c.n); this.ui({ t: 'phone', do: 'shut', n: c.n }); }
  bye(c, why) { this.send(c, { t: 'bye', why }); this.gone(c, true); }
  /** meant: somebody ended it. Otherwise the network broke, and the phone may come back without the PIN for a few minutes. */
  gone(c, meant) {
    if (!this.calls.has(c.n)) return; this.drop(c); if (this.now !== c) return; this.now = null; this.back = meant ? null : { id: c.id, until: Date.now() + AGAIN }; this.hand.free(); this.log(`phone: ${c.name} is gone${meant ? '' : ', the line broke'}`); this.sign?.(''); this.paint();
  }
  end(why = 'Ended at the computer.') { for (const c of [...this.calls.values()]) this.bye(c, why); this.back = null; }
  quit() { this.end('Jarvis was closed.'); this.ear?.abort(); clearTimeout(this.old); }
}
/** https only: without it no phone gives a page its microphone. */
function address(x) { let u; const s = String(x || '').trim(); if (!s) return ''; try { u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`); } catch { throw new Error('That is not a web address.'); } if (u.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) throw new Error('The address has to start with https://'); return u.origin; }
module.exports = { Phone, Hand, clean, seal, unseal, boxOf, address, KEYS };
