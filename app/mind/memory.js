'use strict';
// What he learned from you: phrases and what to do for them, names you use, and what you open most.
// One readable file on this computer. He asks it first, before any thinking.
const fs = require('fs'), path = require('path');
const { flat, alike } = require('../main/words');
const POLITE = /\b(please|thanks|thank you|for me|right now|now|quickly|real quick|jarvis|sir|man|bro|okay|ok|hey|um|uh|just|again)\b/g;
const LEAD = /^(can|could|would|will) you |^(i want|i need|i would like|i'd like) (you )?to |^(let's|lets|let us|go ahead and|it's|its|it is|and|so|then|time for|time to) /;
const key = (t) => { let k = flat(t).replace(POLITE, ' ').replace(/\s+/g, ' ').trim(); for (let i = 0; i < 3; i++) k = k.replace(LEAD, '').trim(); return k || flat(t); };
// Words that carry no meaning of their own here, so "show me the shop page" and "open the shop page" count as the same.
const LIGHT = new Set('the a an my our your me i we you to of in on at for with up it is and do go get give show open start launch run bring pull put take see have want need would like lets let us page site website app folder window thing one time'.split(' '));
const heavy = (t) => key(t).split(' ').filter((w) => w && !LIGHT.has(w));
const NOT = /\b(not|don't|dont|never|no|without|except|stop|close|quit|cancel|delete|remove)\b/;
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

class Memory {
  constructor(file) { this.file = file; this.vecs = new Map(); let d = {}; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') try { fs.renameSync(file, file + '.broken'); } catch {} } this.learned = Array.isArray(d.learned) ? d.learned.filter((x) => x?.said && Array.isArray(x.do)) : []; this.wrong = d.wrong || [];
    // Up to 1.3 he heard "open Spotify on the web player" or "play a song", watched the program being opened, and kept doing that. These go; what you taught him stays.
    this.learned = this.learned.filter((x) => x.from === 'you' || !/\b(web|browser|play|listen)\b/i.test(x.said) || x.do.some(([n, a]) => n !== 'open_app' || a?.web)); this.names = d.names || {}; this.opened = d.opened || {}; }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.write(), 400); this.t.unref?.(); }
  write() { clearTimeout(this.t); fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify({ learned: this.learned, names: this.names, wrong: this.wrong.slice(-200), opened: this.opened }, null, 1)); fs.renameSync(t, this.file); }
  /** from: "you" when you taught it, "watching" when he saw the big brain do it. */
  add({ said, steps, from }) { const k = key(said); if (from === 'you') this.past?.(said, this.exact(said)); this.learned = this.learned.filter((x) => key(x.said) !== k); this.wrong = this.wrong.filter((x) => x !== k); this.learned.push({ said: said.trim().replace(/[.!?,\s]+$/, ''), do: steps, from, used: 0, on: new Date().toISOString().slice(0, 10) }); if (this.learned.length > 500) this.learned.splice(this.learned.findIndex((x) => x.from !== 'you'), 1); this.save(); }
  exact(text) { const k = key(text); return this.learned.find((x) => key(x.said) === k) || null; }
  /** The same thing in other words. Strict on purpose: a wrong guess is worse than asking the big brain. */
  near(text, vec) {
    if (!vec) return null; const mine = heavy(text), no = NOT.test(flat(text)); let best = null, top = 0; if (!mine.length) return null;
    for (const x of this.learned) {
      const v = this.vecs.get(x.said), theirs = heavy(x.said); if (!v || !theirs.length || NOT.test(flat(x.said)) !== no) continue; const c = cos(vec, v), has = (l, w) => l.some((o) => o === w || (w.length > 4 && !/\d/.test(w) && alike(o, w) >= .8));
      const all = theirs.every((w) => has(mine, w)), extra = mine.filter((w) => !has(theirs, w)).length;
      if (all && extra === 0 && c >= .6 && c > top) { top = c; best = x; }
    }
    return best;
  }
  /** Puts one back exactly as it was. Null takes it out. */
  put(said, was) { const k = key(said), now = this.exact(said); this.learned = this.learned.filter((x) => key(x.said) !== k); if (was) this.learned.push(was); this.save(); return now; }
  isWrong(text) { return this.wrong.includes(key(text)); }
  mark(text) { const k = key(text); this.learned = this.learned.filter((x) => key(x.said) !== k); if (!this.wrong.includes(k)) this.wrong.push(k); this.save(); }
  drop(said, undoing) { const was = this.learned.find((x) => x.said === said) || this.exact(said); if (was?.from === 'you' && !undoing) this.past?.(was.said, was, true); const n = this.learned.length + Object.keys(this.names).length, k = key(said); this.learned = this.learned.filter((x) => x.said !== said && key(x.said) !== k); for (const a of Object.keys(this.names)) if (a === said || key(a) === k) delete this.names[a]; this.save(); return n !== this.learned.length + Object.keys(this.names).length; }
  clear() { this.learned = []; this.names = {}; this.wrong = []; this.opened = {}; this.vecs.clear(); this.write(); }
  used(x) { x.used = (x.used || 0) + 1; this.save(); }
  open(name) { const k = flat(name); this.opened[k] = (this.opened[k] || 0) + 1; this.save(); }
}
module.exports = { Memory, key, heavy, cos };
