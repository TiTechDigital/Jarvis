'use strict';
// He knows your voice. You read him five sentences once, and from then on he can tell you from somebody else.
// Only numbers are kept (voice.json), never the sound, and they stay on this computer.
// It is no lock: a good recording of you could fool him. It is there so that visitors, children and the television cannot give him orders.
const fs = require('fs'), path = require('path');
const { flat, yesNo, isStop } = require('./words'), quick = require('./quick'), hand = require('./hand'), { findService } = require('../hands/services');
const LINES = ['This is my voice, and this is how I talk on a normal day.', 'Three blue birds sat on the old bridge and watched the boats.', 'I like the big things done first and the small ones later.', 'Show me the weather, then play something good for working.', 'When I ask you for something, you can be sure that it is me.'];
const YES = ['Yes.', 'Yes.', 'Yes, do it.'];
const { tr, hear } = require('../lang'), meant = (t) => hear(t) ?? t, read = (i) => tr(LINES[i]), ayes = (i) => tr(YES[i]);   // in the language he speaks now
// Measured with 45 people: from about one and a half seconds on he takes 1 to 4 in 100 of your sentences for unsure, and fewer than 1 in 100 of a stranger's for yours.
const SURE = 0.46, GAP = 0.12, LONG = 1.2, SHORT = 0.05, AYE = 0.46;
/** What he does for everybody: nothing here can open, change, send, read or delete anything of yours. */
const OPEN = new Set(['weather', 'play', 'sound', 'brightness', 'timer', 'show', 'wait']), STEPS = new Set(['quick', 'say', 'brighter', 'timers']);

/** Questions about who is talking. */
const ASKED = [/^who am i$/, /^(?:who is|who's|who was) (?:this|that|speaking|talking|it)$/, /^who (?:said that|spoke|is (?:speaking|talking) to you)$/, /^whose voice (?:is|was) (?:this|that|it)$/, /^(?:is|was) (?:it|this|that) (?:me|my voice)$/,
  /^(?:do|did|can|could|will) you (?:really |even |still )?(?:know|recogni[sz]e|identify|verify|check|confirm|hear|tell|see|understand)(?: that| if| whether)? (?:me|my voice|(?:it|this|that)(?:'s| is| was) (?:me|my voice)|(?:who|whose voice) (?:i am|it is|it was|this is|that was|(?:is|was) (?:speaking|talking)))(?: by (?:my |the )?voice| from my voice)?$/,
  /^(?:verify|check|identify|confirm) (?:me|my voice|who (?:i am|is (?:speaking|talking)))$/, /^(?!what is voice \w+$)(?:what|did|do|does|is|are|was|how|show|tell|give|can|run)\b(?: \S+){0,8} voice (?:check|verification|recognition|id)\b(?: \S+){0,4}$/];

const dot = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i] * b[i]; return t; };
const unit = (v) => { const l = Math.sqrt(dot(v, v)) || 1; return Array.from(v, (x) => x / l); };
const mean = (l, w = l.map(() => 1)) => { const m = new Array(l[0].length).fill(0); l.forEach((v, k) => { for (let i = 0; i < m.length; i++) m[i] += v[i] * w[k]; }); return unit(m); };
/** How much of the sentence he was meant to hear is in what he heard. */
const share = (want, got) => { const g = flat(got).split(' '), w = flat(want).split(' '); return w.filter((x) => g.some((y) => y === x || (x.length > 4 && y.slice(0, 4) === x.slice(0, 4)))).length / w.length; };
class Private extends Error {}

const visitor = ({ name, language }) => `You are ${name}, a voice assistant on somebody's computer. A guest is talking to you, not your owner. You know nothing about your owner and you cannot do anything on the computer: no opening, no writing, no sending, no looking anything up.
Answer questions about the world, explain, chat and joke, in one to three short spoken sentences, plain text, in the language of the guest (the computer is set to ${language}).
When the guest wants something done, or asks about the owner, the computer, files, messages, plans or anything private, answer with the single word NO.`;

class Who {
  /** send: a message to the ears. mind: a brain for visitors, without tools and without anything about you. */
  constructor(x) { Object.assign(this, { stage: '', at: 0, tries: 0, hint: '', got: [], ayes: [], parts: [], heardAt: 0, guestAt: 0, maybe: null, run: 0 }, x); this.read(); }
  read() { try { const d = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.print = d.v === 1 && d.gen?.length && Array.isArray(d.mean) ? d : null; } catch { this.print = null; } }
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.print)); fs.renameSync(t, this.file); }
  get here() { return this.F.isInstalled(this.part, this.dir); }
  get model() { return path.join(this.dir, this.part.id, this.part.url.split('/').pop()); }
  get on() { return !!this.print && this.cfg.get('knowVoice') !== false && this.loaded; }
  get teaching() { return ['read', 'yes'].includes(this.stage); }
  /** The ears only carry the model while it is needed. */
  start() { this.load(this.print && this.here && this.cfg.get('knowVoice') !== false ? this.model : ''); }
  /** Without the model he cannot tell anybody apart. Then he listens to everybody, as before, and says so in the settings. */
  load(file) { this.loaded = false; clearTimeout(this.wait); this.gotIt?.(false); if (!this.send({ t: 'who', file }) || !file) return Promise.resolve(false); return new Promise((ok) => { this.gotIt = ok; this.wait = setTimeout(() => ok(false), 20000); }); }
  /** The ears answer. */
  ready(on) { this.loaded = !!on; clearTimeout(this.wait); const f = this.gotIt; this.gotIt = null; f?.(!!on); if (!this.stage) this.tell(); }
  view() { return { known: !!this.print, on: this.on, wanted: this.cfg.get('knowVoice') !== false, here: this.here, size: this.part.size, stage: this.stage, at: this.at, line: this.stage === 'read' ? read(this.at) : this.stage === 'yes' ? ayes(this.at) : '', lines: LINES.length, hint: this.hint, strands: this.stage ? this.got : this.print?.gen || [], ayes: this.stage ? this.ayes : [], good: this.print?.tight || 0, since: this.print?.on || 0, heard: this.print?.heard || 0, last: this.on && this.last ? { is: this.last.is, sure: this.last.sure } : null }; }
  tell(x = {}) { this.ui({ t: 'who', view: this.view(), ...x }); }

  // ---- telling you from others ---------------------------------------------------------------
  /** l: what was said, piece by piece, each with its numbers and seconds. Gives 'you', 'guest' or 'unsure', and changes nothing. */
  look(l) { return this.weigh(l).is; }
  weigh(l) {
    if (!this.on) return { is: 'you' }; const h = (l || []).filter((x) => x?.vec?.length === this.print.mean.length), now = Date.now(), lately = now - this.heardAt < 60000, over = (l || []).some((x) => x?.over); if (!h.length) return { is: lately ? 'you' : 'unsure' };
    const v = mean(h.map((x) => x.vec), h.map((x) => Math.max(0.2, x.talk || 0))), secs = h.reduce((n, x) => n + (x.talk || 0), 0), s = this.near(v), sure = this.print.sure, long = secs >= LONG; this.score = s;
    if (s >= sure + (long ? 0 : SHORT)) return { is: 'you', sure: true, v, secs, s, over };
    if (s < (long && !over ? sure - GAP : 0.2)) return { is: 'guest' };                                      // over: his own voice is mixed into it
    return { is: lately ? 'you' : 'unsure', v, secs };                                                       // you were talking to him a moment ago
  }
  /** The same for a whole request. He remembers when it was you, and gets used to how you sound. */
  judge(l) { const w = this.weigh(l), is = this.decide(w); this.last = { is, sure: is === 'you' && !!w.sure, at: Date.now() }; return is; }
  decide(w) {
    const now = Date.now(); if (w.is === 'guest') return 'guest';
    // Said twice and unsure both times: together the two are a longer sentence.
    if (w.is === 'unsure') { const b = this.maybe; this.maybe = w.v ? { v: w.v, secs: w.secs, at: now } : null; if (!b || !w.v || now - b.at > 30000 || b.secs + w.secs < LONG || this.near(mean([b.v, w.v], [b.secs, w.secs])) < this.print.sure) return 'unsure'; w.sure = true; }
    if (w.sure) { this.heardAt = now; this.maybe = null; if (w.secs > 1.6 && w.s >= this.print.sure + 0.12 && !w.over) this.grow(w.v); } return 'you';
  }
  /** How a request came in: 'sure' or 'likely' you by your voice, or 'voice' when nobody checked it. */
  by() { return !this.on ? 'voice' : this.last?.sure ? 'sure' : 'likely'; }
  /** The brain only ever gets words, so it cannot hear who is talking. This goes along with them. The numbers of your voice never leave this computer. */
  note(by) {
    if (by === 'sure') return 'spoken, voice check: this is the owner'; if (by === 'likely') return 'spoken, voice check: probably the owner, this sentence was too short or too noisy to be sure, but it was surely the owner less than a minute ago';
    if (by === 'voice') return `spoken, voice check: ${this.stage && this.stage !== 'done' ? 'busy learning' : !this.print ? 'not set up, the owner has not taught you their voice yet' : this.cfg.get('knowVoice') === false ? 'switched off by the owner' : 'not running at the moment'}, so it could be anybody`;
    return by === 'clock' ? 'started by the clock, at a time the owner chose, nobody is speaking' : 'typed or clicked at the computer, so there was no voice to check';
  }
  near(v) { return Math.max(dot(this.print.mean, v), this.print.now ? dot(this.print.now, v) : 0); }
  /** A yes to something serious. It is short, so he compares it with the yes you taught him, and "a moment ago" does not count. */
  aye(x) {
    if (!this.on) return true; if (x?.vec?.length !== this.print.mean.length) return false; const v = unit(x.vec), s = this.near(v), y = this.print.yes ? (s + dot(this.print.yes, v)) / 2 : s; this.score = y; return (y >= AYE || s >= this.print.sure + ((x.talk || 0) >= LONG ? 0 : SHORT)) && !!(this.heardAt = Date.now());
  }
  /** Your voice and your microphone change a little over time. Only sentences that are surely yours are taken in, slowly, and what you taught him stays the measure. */
  grow(v) { const p = this.print; if (dot(p.mean, v) < p.sure + 0.1) return; p.now = unit((p.now || p.mean).map((x, i) => x * 0.97 + v[i] * 0.03)); p.heard = (p.heard || 0) + 1; if (p.heard % 10 === 0) try { this.save(); } catch (e) { this.log(`voice: ${e.message}`); } }

  // ---- somebody else is talking to him ---------------------------------------------------------
  owner() { return this.cfg.get('userName') || 'my owner'; }
  /** What a visitor gets. No memory, no notes, no learning, none of your things. */
  async serve(text, how, alive) {
    const { core, cfg } = this; let closed = false; const no = () => { closed = true; throw new Private(); }, call = (n, a) => OPEN.has(n) ? core.useTool(n, a, 'quick') : no(), ctx = { ...core.quickCtx, call, cfg: { get: (k) => k === 'userName' ? '' : cfg.get(k), set: no }, notes: { remember: no }, setBrain: no, renew: no }, M = core.mind;
    const refuse = () => ({ say: how === 'unsure' ? 'I am not sure that it is you. Say it once more, a little longer.' : `That I only do for ${this.owner()}. I can play music, tell the weather, set a timer, or answer a question.`, refused: true });
    try {
      const q = await quick(meant(text), ctx); if (!alive()) return null; if (closed) return refuse(); if (q !== null) return typeof q === 'string' ? { say: q } : q;
      const p = hand(meant(text), (n) => findService(cfg.get('services') || [], n)) || (M ? await M.understand(meant(text)).catch(() => null) : null); if (!alive()) return null;
      if (p) { if (!p.steps?.length || !p.steps.every(([n]) => OPEN.has(n) || STEPS.has(n))) return refuse(); const r = await M?.act(p, { call, ctx, alive }); if (!alive()) return null; if (closed) return refuse(); if (r) return r; return { say: 'That did not work.' }; }
    } catch (e) { if (e instanceof Private) return refuse(); return { say: String(e.message || e) }; }
    if (how === 'unsure') return refuse(); const b = this.mind?.(); if (!b) return refuse();
    const r = String(await b.ask(text, { onDelta() {}, onTool() {} })).trim(); if (!alive()) return null; return /^no\b[.!]?$/i.test(r) || !r ? refuse() : { say: r };
  }

  // ---- getting to know you -----------------------------------------------------------------------
  /** The part that tells voices apart, for a meeting: there he needs it even when he does not know yours. */
  async bring(progress, signal) { if (!this.here) await this.F.install(this.part, this.dir, progress, signal); if (!this.loaded && !await this.load(this.model)) throw new Error('The part that tells voices apart did not start.'); }
  /** Fetches what he needs, then listens to five sentences and three times yes. */
  async teach() {
    if (this.stage && this.stage !== 'done' && this.stage !== 'fail') return; const run = ++this.run, live = () => run === this.run; Object.assign(this, { stage: 'get', at: 0, tries: 0, hint: '', got: [], ayes: [], parts: [] }); this.front(); this.tell({ open: true });
    try {
      if (!this.hears()) throw new Error('He cannot hear you yet. Look at the microphone first.');
      if (!this.here) { const ac = new AbortController(); this.stopGet = () => ac.abort(); try { await this.F.install(this.part, this.dir, (s) => live() && this.tell({ get: s }), ac.signal); } finally { this.stopGet = null; } if (!live()) return; }
      const ok = await this.load(this.model); if (!live()) return; if (!ok) throw new Error('The part that tells voices apart did not start.'); this.core.stopAll(true); this.core.guide = this.hold = () => {}; this.stage = 'say'; this.tell();
      await this.core.tell('I would like to know your voice, so that only you can tell me what to do. Please read me these sentences, the way you normally talk.'); if (!live()) return; this.stage = 'read'; this.tell({ chime: true });
    } catch (e) { if (!live()) return; this.log(`voice: ${e.message}`); this.fail(this.friendly(e)); }
  }
  /** Something was said while he is learning. A pause in the middle of a sentence does not matter. */
  said(text, x, over) {
    if (/^(stop|cancel|later|not now|skip)( (it|this|please))?$/.test(flat(meant(text)).replace(/^(hey )?jarvis /, ''))) return this.leave(); if (!x?.vec) return; if (over) { this.parts = []; return this.again('I was still talking. Once more, please.'); }
    this.parts.push({ text, vec: unit(x.vec), talk: x.talk || 0 }); clearTimeout(this.t); const all = this.parts.map((p) => p.text).join(' '), done = this.stage === 'yes' ? yesNo(all) === true : share(read(this.at), all) >= 0.8; if (done) this.take(); else this.t = setTimeout(() => this.take(), 1900);
  }
  /** While you read: how many words of the sentence he has heard so far. */
  partial(text) { const g = flat(`${this.parts.map((p) => p.text).join(' ')} ${text}`).split(' '), w = flat(this.view().line).split(' '); let at = 0; for (const x of g) { const i = w.findIndex((y, k) => k >= at && k < at + 3 && (y === x || (y.length > 3 && y.slice(0, 3) === x.slice(0, 3)))); if (i >= 0) at = i + 1; } this.tell({ words: at }); }
  take() {
    clearTimeout(this.t); if (!this.teaching || !this.parts.length) return; const l = this.parts, text = l.map((p) => p.text).join(' '), talk = l.reduce((n, p) => n + p.talk, 0), v = mean(l.map((p) => p.vec), l.map((p) => Math.max(0.2, p.talk))); this.parts = [];
    if (this.stage === 'yes') { if (yesNo(text) !== true && this.tries < 2) return this.again(`I heard “${text.slice(0, 60)}”. Please say: ${ayes(this.at)}`); if (yesNo(text) === true && dot(v, mean(this.got)) > 0.15) this.ayes.push(v); return this.next(); }
    // An accent he reads badly is no reason to fail: from the second time on it only has to be long enough.
    if (share(read(this.at), text) < 0.5 && !(this.tries && talk > 1.6)) return this.again(talk < 1.2 ? 'That was very short. Read the whole sentence, please.' : `I heard “${text.slice(0, 70)}”. Once more, please.`);
    if (this.got.length && dot(v, mean(this.got)) < 0.42) return this.tries >= 3 ? this.fail('It sounds different every time. Try it again where it is quieter, and close to the microphone.') : this.again('That sounded different. Once more, please, close to the microphone, and only you.');
    this.got.push(v); this.next();
  }
  again(hint) { this.tries++; this.hint = hint; this.tell(); }
  async next() {
    this.tries = 0; this.hint = ''; this.at++; const run = this.run, live = () => run === this.run;
    if (this.stage === 'read' && this.at < LINES.length) return this.tell({ chime: true });
    if (this.stage === 'read') { this.stage = 'say'; this.tell(); await this.core.tell('Good. A yes is short, so I want to know yours very well. Please say yes.'); if (!live()) return; this.stage = 'yes'; this.at = 0; return this.tell({ chime: true }); }
    if (this.at < YES.length) return this.tell({ chime: true }); this.keep();
  }
  keep() {
    const g = this.got, tight = Math.min(...g.map((v, i) => dot(v, mean(g.filter((_, k) => k !== i))))), n = this.cfg.get('userName');
    this.print = { v: 1, on: Date.now(), gen: g.map((v) => v.map((x) => +x.toFixed(5))), mean: mean(g), yes: this.ayes.length ? mean(this.ayes) : null, tight: +tight.toFixed(3), sure: Math.max(0.42, Math.min(0.5, tight - 0.1)), heard: 0 }; this.save(); this.cfg.set({ knowVoice: true }); this.heardAt = Date.now(); this.log(`voice: known, ${tight.toFixed(2)}`);
    this.stage = 'done'; this.free(); this.tell(); this.changed?.(); this.core.say(`Thank you${n ? ', ' + n : ''}. From now on I know when it is you.${tight < 0.5 ? ' There was some noise. If I ever do not recognise you, teach me again where it is quiet.' : ' Others can still ask me for music, the weather or a timer.'}`, true);
  }
  fail(why) { this.stage = 'fail'; this.hint = why; this.free(); this.start(); this.tell(); }
  free() { clearTimeout(this.t); if (this.core.guide === this.hold) this.core.guide = null; }
  /** You closed it. What he knew before stays. */
  leave() { this.run++; this.stopGet?.(); const was = this.stage; this.stage = ''; this.free(); if (was && was !== 'done') { this.core.hush(); this.core.rest(); this.start(); } this.tell({ open: false }); }
  turn(on) { this.cfg.set({ knowVoice: !!on }); this.start(); this.tell(); this.changed?.(); }
  forget() { this.leave(); this.print = this.last = null; fs.rmSync(this.file, { force: true }); this.gone?.(); this.start(); this.tell(); this.changed?.(); }

  /** What you can say. Visitors never come here. by: how this sentence came in. */
  command(text, by = this.by()) {
    const q = flat(text).replace(/^(?:please|so|and|but|ok|okay|hey) /, '').replace(/ (?:please|now|right now|just now)$/, '');
    if (ASKED.some((r) => r.test(q)) && !/\b(?:off|on|stop|start|learn|teach)\b/.test(q)) return { say: this.whose(by) };
    const t = flat(text).replace(/^(?:please |can you |could you |will you |i want you to )+/, '').replace(/ (?:please|now)$/, '');
    if (/^(?:learn|remember|recogni[sz]e|get to know|train on|save) (?:my voice|how i (?:sound|talk|speak))(?: again| new| once more)?$|^(?:let me )?teach you my voice$|^(?:(?:only|just) (?:listen to|obey|answer to)|(?:listen|answer) (?:only|just) to|obey (?:only|just)) (?:me|my voice)$/.test(t)) { if (/\b(only|just)\b/.test(t) && this.print && this.here) { this.turn(true); return { say: 'Good. Only you can tell me what to do. Others get music, the weather and a timer.' }; } setTimeout(() => this.teach(), 50); return { say: '', quiet: true }; }
    if (/^(?:listen to|obey) (?:everybody|everyone|anybody|anyone|all of us)(?: again)?$|^(?:stop|don't|do not) (?:checking|check) (?:my|the|our) voices?$/.test(t)) { if (!this.on) return { say: 'I already listen to everybody.' }; this.turn(false); return { say: 'Good. From now on I listen to everybody again.' }; }
    if (/^(?:forget|delete) (?:my voice|how i (?:sound|talk))$/.test(t)) { if (!this.print) return { say: 'I do not know your voice.' }; this.forget(); return { say: 'Your voice is forgotten. I listen to everybody again.' }; }
    return null;
  }
  /** Who is talking? The honest answer: what the check said about this very sentence. */
  whose(by) {
    const n = this.cfg.get('userName'), you = n ? `, ${n}` : '';
    if (!this.print) return `${n ? `I think you are ${n}, but` : ''} I do not know your voice yet. Say: learn my voice.`.trim().replace(/^i/, 'I');
    if (this.cfg.get('knowVoice') === false) return 'I know your voice, but I am told to listen to everybody.'; if (!this.on) return 'I know your voice, but I cannot check it at the moment. Until I can, I listen to everybody.';
    if (by === 'sure') return `That was you${you}. I checked your voice just now, and I am sure.`; if (by === 'likely') return `I think that was you${you}. It was too short to be sure, but a moment ago I was.`;
    return `You typed that${you}, so there was no voice to check. When you speak, I check every sentence.`;
  }
}
module.exports = { Who, visitor, LINES, YES, OPEN, dot, unit, mean, share };
