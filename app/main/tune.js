'use strict';
// He looks at the computer he lives in and sets himself up for it. He reads what it is made of, tries how many threads are
// fastest for his voice and his hearing, and chooses how much he draws. He changes only his own settings, never the computer's.
const os = require('os'), { flat } = require('./words');
const WISH = ['', 'least', 'best'], FULL = 60, CALM = 30, LEAST = 10;

/** The fewest threads that are nearly as fast as the fastest: the others would only cost processor. */
const fewest = (l) => { if (!l?.length) return null; const top = Math.min(...l.map((x) => x.ms)); return [...l].sort((a, b) => a.n - b.n).find((x) => x.ms <= top * 1.15); };
/** How many times faster than you hear it. */
const times = (x) => x ? x.secs * 1000 / Math.max(1, x.ms) : 0;
const counts = (cores) => cores <= 2 ? [1, 2] : cores <= 4 ? [1, 2, 3] : cores <= 8 ? [1, 2, 3, 4] : [1, 2, 4, 6];

/** From what he saw and tried to what he sets. wish: '' what fits, 'least' processor, or the 'best' sound and picture. */
function decide(seen, tried, wish = '') {
  let v = fewest(tried.voice), e = fewest(tried.ears); const one = tried.voice?.find((x) => x.n === 1), oneE = tried.ears?.find((x) => x.n === 1);
  if (wish === 'least') { if (times(one) >= 3) v = one; if (oneE && oneE.ms < 700) e = oneE; }
  const speaks = times(v), reads = times(e), set = { threads: {}, steps: wish === 'best' ? (speaks >= 3 ? 10 : 6) : wish === 'least' || (v && speaks < 4) ? 5 : 6 };
  if (v) set.threads.voice = v.n; if (e) set.threads.ears = e.n; else if (v) set.threads.ears = Math.min(2, v.n);
  set.along = wish === 'best' ? 3 : wish === 'least' ? 10 : !e || reads >= 12 ? 5 : 8;                    // how seldom he reads along while you are still talking
  set.draw = seen.soft ? (wish === 'least' ? 8 : LEAST) : wish === 'least' ? CALM / 2 : wish === 'best' ? FULL : seen.picture > 6 || seen.cores <= 4 || seen.battery?.used ? CALM : FULL;
  return set;
}
/** The name of the processor or the graphics card without the noise around it. */
const plain = (t) => String(t || '').replace(/\((?:R|TM|C)\)/gi, '').replace(/\b(?:CPU|Processor|\d+(?:th|nd|rd|st) Gen|\w+-Core)\b/gi, '').replace(/@.*$/, '').replace(/\s+/g, ' ').trim();
const card = (t) => { t = String(t || ''); if (!t || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(t)) return ''; const m = /^ANGLE \([^,]*, (.*?)(?: \(0x|\s+(?:Direct3D|OpenGL|Vulkan)|, |\)$)/i.exec(t); return plain((m ? m[1] : t).replace(/^Mesa /, '').replace(/\s*\((?!R\)|TM\)).*$/, '')); };

const ASKS = [/^(?:scan|check|look at|look inside|inspect|analy[sz]e|measure|test) (?:my |this |the |your )?(?:pc|computer|laptop|machine|system|hardware)(?: (?:again|inside|out|and .*))?$/, /^(?:tune|optimi[sz]e|speed up|adjust|set up|adapt) (?:yourself|your settings|jarvis)(?: (?:for|to) (?:my |this |the )?(?:pc|computer|laptop|machine))?$/, /^(?:make yourself|be|become|get|run) (?:faster|quicker|lighter)(?: (?:on|for) (?:my |this )?(?:pc|computer|laptop|machine))?$/, /^(?:why are you|you are|you're) (?:so |too |very )?slow$/, /^(?:fit|adapt) (?:yourself )?to (?:my |this |the )?(?:pc|computer|laptop|machine)$/];
const USES = [/^(?:what|how much|why)\b/, /\b(?:uses?|using|needs?|takes?|taking|eats?|eating)\b/, /\b(?:processor|cpu|memory|ram)\b/, /\b(?:you|jarvis|yourself)\b/];

class Tune {
  /** cfg, ui, log. look: what the computer is. probe({what, n}): tries it and gives milliseconds. apply(set): uses it. other: what else is busy. mine: what he uses. free: when he may try it unseen. */
  constructor(x) { Object.assign(this, { cfg: null, ui() {}, log() {}, look: async () => ({}), probe: async () => null, apply() {}, other: async () => [], mine: () => null, open() {}, say: async () => {}, free: () => true }, x); this.on = null; this.step = ''; this.live = {}; this.waits = { brain: [], voice: [], ears: [] }; }
  get kept() { return this.cfg.get('tune') || {}; }
  get set() { return this.kept.set || {}; }
  /** Another computer, or more memory in this one: then what he found before is worth nothing. */
  sign(s) { return [s.cpu, s.cores, Math.round(s.memory), s.graphics].join('|'); }
  get due() { return !this.kept.at || this.kept.host !== `${os.cpus()[0]?.model}|${os.cpus().length}|${Math.round(os.totalmem() / 2 ** 30)}`; }

  /** by: 'you' asked for it, or he does it by himself when nothing else is going on. */
  run(by = 'you') { if (!this.on || by === 'you') this.by = by; return this.on ||= this.go().finally(() => { this.on = null; this.step = ''; this.tell(); }); }
  async go() {
    const stop = () => this.by !== 'you' && !this.free(), k = this.kept, cores = os.cpus().length; this.live = {}; this.step = 'see'; this.tell();
    const seen = await this.look(); this.live.seen = seen; this.tell(); if (stop()) return null;
    const busy = await this.other().catch(() => []); this.live.busy = busy; const tried = { voice: [], ears: [] }; let sound = null;
    for (const what of ['voice', 'ears']) {
      for (const n of counts(cores)) {
        if (stop()) { this.log('tune: later'); return null; } this.step = what; this.live.n = n; this.tell(); const r = await this.probe({ what, n, sound }).catch((e) => ({ err: e.message })); if (!r || r.err) { if (r?.err) this.log(`tune ${what} ${n}: ${r.err}`); break; }
        if (r.sound) sound = r.sound; const l = tried[what]; l.push({ n, ms: r.ms, cpu: r.cpu, secs: +r.secs.toFixed(2) }); this.live.tried = tried; this.tell(); if (l.length > 1 && l.at(-1).ms > l.at(-2).ms * 0.95) break;   // it does not get any faster from here
      }
    }
    const set = decide(seen, tried, k.wish), before = JSON.stringify(k.set || {}); this.cfg.set({ tune: { wish: k.wish || '', at: Date.now(), host: `${os.cpus()[0]?.model}|${cores}|${Math.round(os.totalmem() / 2 ** 30)}`, seen, tried, busy, set } });
    this.log(`tune: ${cores} threads, ${Math.round(seen.memory)} GB, ${seen.graphics || 'no graphics card'}; ${JSON.stringify(tried)} -> ${JSON.stringify(set)}`); this.step = 'done'; this.tell(); await this.apply(set, before !== JSON.stringify(set)); return this.kept;
  }
  /** You chose something else in the settings. What he tried still counts, so nothing has to be tried again. */
  async wish(w) { if (!WISH.includes(w)) return; const k = this.kept; if (!k.at) { this.cfg.set({ tune: { ...k, wish: w } }); return; } const set = decide(k.seen, k.tried, w); this.cfg.set({ tune: { ...k, wish: w, set } }); await this.apply(set, true); this.tell(); }
  /** How long you waited, and for whom. The last twenty answers. */
  waited(what, ms) { const l = this.waits[what]; if (!l || !(ms >= 0) || ms > 120000) return; l.push(ms); if (l.length > 20) l.shift(); }
  mid(what) { const l = [...this.waits[what]].sort((a, b) => a - b); return l.length ? l[l.length >> 1] : null; }

  view() { const k = this.kept, l = this.on ? this.live : {}; return { on: !!this.on, step: this.step, n: this.live.n || 0, at: k.at || 0, wish: k.wish || '', seen: l.seen || (this.on ? null : k.seen) || null, tried: l.tried || (this.on ? {} : k.tried) || {}, busy: l.busy || (this.on ? [] : k.busy) || [], set: this.on ? null : k.set || null, waits: { brain: this.mid('brain'), voice: this.mid('voice'), ears: this.mid('ears') } }; }
  tell() { this.ui({ t: 'tune', view: this.view() }); }
  /** What he found, in a few spoken words. */
  words() {
    const k = this.kept, v = k.tried?.voice?.find((x) => x.n === k.set.threads.voice), e = k.tried?.ears?.find((x) => x.n === k.set.threads.ears), b = k.busy?.[0], l = [`This computer has ${Math.round(k.seen.memory)} gigabytes of memory and ${k.seen.cores} processor cores.`];
    if (v) l.push(times(v) >= 2 ? `I make my voice about ${Math.round(times(v))} times faster than I speak${e ? `, and I read what you say in ${e.ms < 750 ? e.ms < 350 ? 'less than half a second' : 'about half a second' : e.ms < 1500 ? 'about a second' : `about ${Math.round(e.ms / 1000)} seconds`}` : ''}.` : 'It is slow for my voice, so I keep everything else as light as I can.');
    if (b?.cpu >= 25) l.push(`At the moment ${b.name} uses ${Math.round(b.cpu)} percent of the processor. That slows me down.`); l.push('I have set myself up for it.'); return l.join(' ');
  }
  command(text) {
    const t = flat(text).replace(/^(?:please |can you |could you |will you |i want you to )+/, '').replace(/ (?:please|now)$/, '');
    if (USES.every((r) => r.test(t)) && !/\b(?:remember|remind|about me)\b/.test(t) && t.split(' ').length <= 14) { const m = this.mine(); if (!m) return null; this.open(); const [a] = m.parts; return { say: `At the moment I use ${Math.round(m.cpu)} percent of the processor and ${(m.memory / 1000).toFixed(1)} gigabytes of memory.${a?.cpu >= 1 ? ` Most of that is ${a.say}.` : ''}` }; }
    if (!ASKS.some((r) => r.test(t))) return null;
    // When he has just begun by himself, he goes on, but now you hear about it.
    this.open(); this.run('you').then((k) => k && this.say(this.words())).catch((e) => this.log(`tune: ${e.message}`)); return { say: '', quiet: true };
  }
}
module.exports = { Tune, decide, fewest, times, counts, plain, card, FULL, CALM, LEAST };
