'use strict';
// The one question about learning together, and everything you can say about it later. Only a press on one of the two buttons counts as an answer:
// no voice, no full control and no auto accept can say yes here. Saying no works in every way, also by voice.
const { flat, yesNo } = require('./words'), lang = require('../lang');
const DAY = 24 * 3600e3, ASK = 'One question, and only you can decide it. May I share what I learn about using computers, so that every Jarvis gets better? Your name, your files and your voice stay here.';
const STOP = /^(?:(?:stop|do not|don t|dont|quit|end|no more) (?:sharing|share)(?: (?:it|that|this|anything|my (?:lessons|notes)|what you (?:learn|learned|know)|your (?:lessons|notes)|with (?:others|the others|anyone|other computers)))*|delete what you (?:have )?shared|switch off sharing|turn off sharing)$/;
const START = /^(?:(?:you (?:may|can) )?(?:start (?:to )?)?(?:share|sharing) (?:what you (?:learn|learned|know)|your (?:lessons|notes)|with (?:others|the others|every jarvis))|learn together(?: with (?:the )?others)?|switch on sharing|turn on sharing|learn from (?:all|the) other (?:users|computers|jarvises))$/;
const SHOW = /^(?:(?:show me )?what (?:do|did|have) you (?:share|shared|send|sent|sending)(?: (?:with|to) (?:others|the others|anyone|other computers|the server))?|do you (?:share|send) (?:anything|something|my data|data)(?: (?:about me|with others|to anyone))?|are you sharing (?:anything|something|my data)|what did you (?:learn|get) from (?:the )?(?:others|other users|other computers))$/;
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;

class Sharing {
  /** together: his notes. free: resolves when he has nothing to say or do. page: opens the settings there. */
  constructor(o) { Object.assign(this, { store: null, core: null, ui() {}, log() {}, front() {}, page() {}, now: () => Date.now() }, o); this.on = false; }
  view() { const { store, together } = this, v = together.view(); return { ...v, on: this.on, asked: typeof store.get('share') === 'boolean', since: store.get('shareAt') || '' }; }
  tell(m = {}) { this.ui({ t: 'sharing', view: this.view(), ...m }); }
  /** He asks everybody once, right at the start: after he was set up, or after the update that brought it. Closed without an answer, he asks again after a week, and after the third time never by himself. */
  get due() { const a = this.store.get('shareAsked') || {}; return this.together.due && !!this.store.get('setupDone') && !this.on && (a.n || 0) < 3 && this.now() - (a.at || 0) > 7 * DAY; }
  /** The page says it is a good moment, or you asked for it yourself. */
  async open(self) {
    if (!this.together.ask || this.on || (self && !this.due)) return; this.on = true; if (self) { const a = this.store.get('shareAsked') || {}; this.store.set({ shareAsked: { n: (a.n || 0) + 1, at: this.now() } }); } else this.front();
    this.core.stopAll(true); this.core.guide = this.hold = (t, called, marks) => this.heard(t, called, marks); this.tell({ open: true }); await this.core.tell(ASK); if (this.on) this.core.rest();
  }
  heard(text, called, marks) {
    const t = flat(lang.hear(text) ?? text); if (!t || !this.on || (this.core.speaking && flat(ASK).includes(t))) return; if (/^(?:later|not now|ask me later|close(?: it| this)?|skip(?: it| this)?)$/.test(t)) return this.close();
    if (yesNo(text) !== null || START.test(t) || STOP.test(t)) return void this.core.tell('Please press one of the two buttons. I take this answer only from your hand.').then(() => this.on && this.core.rest()); if (called) { this.close(); this.core.take(text, marks ? this.core.from(marks) : {}); }
  }
  close() { if (!this.on) return; this.on = false; if (this.core.guide === this.hold) this.core.guide = null; this.core.hush(); this.core.rest(); this.tell({ open: false }); }
  /** From a button in his own window. */
  async answer(yes) {
    const asked = this.on; this.close(); const done = await this.together.answer(yes === true); this.log(`sharing: ${yes === true ? 'yes' : 'no'}`); this.tell(); if (yes === true) this.together.tick(true);
    if (asked) this.core.tell(yes === true ? 'Thank you. You can see every line I share in the settings, and stop it there at any time.' : 'All right. Everything stays here, and nothing else changes.'); return { ...this.view(), done };
  }
  async stop() { const had = this.store.get('share') === true, n = this.together.view().sent, ok = await this.together.answer(false); this.tell(); if (!had) return 'I share nothing. Everything stays on this computer.'; return !n ? 'I have stopped. Nothing had been shared yet.' : ok ? `I have stopped, and ${many(n, 'note')} of mine ${n === 1 ? 'is' : 'are'} deleted there.` : 'I have stopped. I cannot reach the server right now, so I delete what I shared as soon as I can.'; }
  /** What you can say at any time. */
  async command(text) {
    const t = flat(text).replace(/^(?:please|so|hey|and|can you|could you) /, '').replace(/ (?:please|now|any ?more)$/, ''); if (!this.together.ask) return null; if (STOP.test(t)) return { say: await this.stop() };
    if (START.test(t)) { if (this.together.on) return { say: 'I do already. You see every line in the settings.' }; setTimeout(() => this.open(), 50); return { say: '', quiet: true }; }
    if (SHOW.test(t)) { const v = this.view(); this.page('together'); return { say: v.share !== true ? `I share nothing.${v.got ? ` From the others I have ${many(v.got, 'lesson')}.` : ''}` : `${many(v.sent, 'short note')} about programs and coding, and nothing about you. The list is on the screen.` }; } return null;
  }
}
module.exports = { Sharing, ASK };
