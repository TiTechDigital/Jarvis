'use strict';
// What is new. The first time you open him after an update he shows what he can do now, one thing after the other, and
// starts it with you when you want to try it. Whoever jumps over versions sees the best of all of them. A new computer sees nothing.
const { flat, isStop, yesNo } = require('./words'), lang = require('../lang'), { newer } = require('./update');
const MOST = 8;
/** The big things, best first. v: since which version. say: what he says. brief: one line, for when there is no room for a page. ask: the sentence that does it, which also starts it here. only: the one language it is for. */
const THINGS = [
  { k: 'tongues', v: '2.0.0', name: 'Languages', title: 'I speak Italian and Albanian', ask: 'speak Italian', text: 'I hear, answer and show everything in Italian or Albanian too. Just say “speak Italian”. In Albanian, long sentences are still hard for me.', say: 'I learned two languages, Italian and Albanian. I hear them, I speak them, and everything on the screen is in them too.' },
  { k: 'phone', v: '2.0.1', name: 'Your phone', title: 'I come with you on your phone', ask: 'connect my phone', text: 'See this computer on your phone, touch it, and talk to me as if you sat here. No app and no account. Scan a code once, and enter your PIN.', say: 'You can take me with you. Your phone shows this screen, you touch it from anywhere, and you talk to me there.' },
  { k: 'mike', only: 'en', v: '2.0.2', name: 'Mike', title: 'Mike, my quickest voice', brief: 'I have a new voice, Mike. He answers sooner than all the others.', ask: 'use the voice Mike', text: 'Mike begins to speak much sooner than my other voices. He is a small download of 63 MB, once. All the other voices stay in Settings.', say: 'There is a new voice for me, and his name is Mike. He is the quickest one I have. Try him, and I change over right away.' },
  { k: 'mails', v: '2.0.0', name: 'Your mails', title: 'I read and answer your mails', ask: 'read me my mails', text: 'I tell you who wrote and what they want, and write your answer. I send it only after your yes. In your own browser, with Gmail or Outlook.', say: 'I read your mails to you now. Tell me the answer in your own words, and I write it. Nothing leaves before your yes.' },
  { k: 'night', v: '2.0.0', name: 'Night shift', title: 'I work while you sleep', ask: 'what do you do tonight?', text: 'Say “tonight, sort my downloads folder”. I work without a sound and tell you in the morning. What needs a yes waits for you.', say: 'Give me a job in the evening. I work while you sleep, and in the morning I tell you how it went.' },
  { k: 'meetings', v: '2.0.0', name: 'Meeting notes', title: 'I write the notes of a meeting', ask: 'take notes of this meeting', text: 'I ask everybody for their yes, write down who said what, and make a summary with the decisions and who does what. The sound is never saved.', say: 'In a meeting I can write for you. First I ask everybody if they agree. In the end you get the decisions, and who does what.' },
  { k: 'home', v: '2.0.0', name: 'Your home', title: 'Lights, heating and the TV', ask: 'turn on the lights in the kitchen', text: 'I talk to Philips Hue, Home Assistant, and LG and Samsung televisions in your own network. Doors, locks and alarms always wait for your yes.', say: 'I reach your home now. Tell me to turn on the lights, make it warmer, or turn the TV down.' },
  { k: 'together', v: '1.9.0', name: 'Learning together', title: 'We learn together', ask: 'share what you learn', text: 'What works on one computer can help every Jarvis: a shortcut, a way to open something, the cure for an error. Only if you say yes, and never anything about you.', say: 'From now on we can learn together. What works for one Jarvis helps all the others. But only if you say yes, and never anything about you.' },
  { k: 'jobs', v: '1.9.0', name: 'Watch me', title: 'Show me once, and I do it', ask: 'watch me', text: 'Do a job one time while I watch, for example saving an invoice and putting it in its folder. I write down the steps, you look over them, and next time you say “do the invoice”.', say: 'Show me a job one time. I watch, I write down the steps, and from then on its name is enough.' },
  { k: 'first', v: '1.9.0', name: 'Speaking first', title: 'I tell you in time', brief: 'I tell you when rain is coming, a meeting begins or a download is finished.', ask: 'what do you tell me by yourself?', text: 'Rain is on its way, your meeting begins in ten minutes, a long download is finished. During games, films on the whole screen and calls I stay quiet. You choose what I may say.', say: 'Some things you want to know in time. Rain on its way, a meeting that begins, a download that is finished. I tell you by myself now, and during films, games and calls I stay quiet.' },
  { k: 'again', v: '1.9.0', name: 'Continue', title: 'I open where you stopped', brief: 'Say “continue where I stopped”, and I open what you had open last time.', ask: 'continue where I stopped', text: 'I open the programs, files and pages you had last time, and tell you what you were working on. I remember that only after your yes, and only on this computer.', say: 'If you like, I remember what you have open, only on this computer. The day after, one sentence is enough, and I open all of it for you.' },
  { k: 'sky', v: '1.9.0', name: 'The sky', title: 'I follow the sky outside', brief: 'My colours follow the sun and the weather over your city.', ask: 'why these colours?', text: 'My colours change with the sun over your city, with clouds, rain and snow, and with how warm it is. All day, by themselves.', say: 'My colours follow the sky outside now. The sun over your city, the clouds, the rain, and how warm it is.' },
  { k: 'voice', v: '1.7.0', name: 'Your voice', title: 'I know your voice', ask: 'learn my voice', text: 'Read me five sentences. From then on only you can tell me what to do. Guests still get music, a timer and answers to questions.', say: 'I can learn your voice. Read me five sentences, and from then on, only you can tell me what to do.' },
  { k: 'missions', v: '1.7.0', name: 'Missions', title: 'Say something big, once', ask: 'build a website for my pizza shop', text: 'I make a plan and ask what I have to know. Claude builds it step by step, and I open the result and check it after every step.', say: 'Give me something big. A website for your shop, for example. I make the plan, Claude builds it, and I check every step.' },
  { k: 'use', v: '1.8.0', name: 'Using the PC', title: 'I can use the whole computer', ask: 'what do you know about using the computer?', text: 'I see every button, menu and word on your screen, and I get everywhere with the mouse. I also know where each setting is and how the usual jobs are done.', say: 'I had lessons in using a computer. I see everything on your screen now, I reach it with the mouse, and I know where the settings are.' },
  { k: 'morning', v: '1.5.0', name: 'Your morning', title: 'I tell you your day', ask: 'how does my day look?', text: 'The first time you use the computer in the morning: the time, the weather, your meetings and your unread mails. You choose which.', say: 'In the morning I tell you your day. The weather, your meetings, and your unread mails.' },
  { k: 'wakes', v: '1.6.0', name: 'Waking up', title: 'I get up when you say so', ask: 'wake me up at seven', text: 'I bring the computer out of sleep and do what you asked, or I ring until you answer. Every day, if you like.', say: 'I can wake up by myself, even in the middle of the night. I do what you asked, or I ring until you answer.' },
  { k: 'undo', v: '1.7.0', name: 'Undo', title: 'I can take it back', ask: 'undo that', text: 'Files I moved or replaced, the sound, timers, what I remembered, and what Claude changed in a project. It works for seven days.', say: 'When something was wrong, tell me to undo it. Then everything is the way it was before.' },
  { k: 'computer', v: '1.8.0', name: 'Your computer', title: 'I fit your computer', ask: 'look at this computer', text: 'I look at what is inside, try what is fastest on it, and set myself up for it. You choose if less processor or the best sound matters more.', say: 'I can look at your computer from the inside. I try what is fastest on it, and set myself up for that.' },
  { k: 'skills', v: '1.7.0', name: 'Skills', title: 'Others can teach me', ask: 'add a skill', text: 'A skill is a guide that shows me and Claude how to do something well. I look through it first, show you what looks suspicious, and use it only after your click.', say: 'I can learn from guides that other people wrote. I look through every one first, and you decide if I use it.' },
  { k: 'lessons', v: '1.4.0', name: 'Lessons', title: 'I ask until I know it', brief: 'What I do not know yet, I ask Claude or ChatGPT and write down.', ask: 'learn from Claude how to use Excel', text: 'I ask Claude or ChatGPT how something is done, and write it into my notebook. The next time I can do it by myself.', say: 'When I do not know how something works, I ask Claude or ChatGPT, and I write it down for later.' },
];
/** The rest: a line to read is enough. */
const SMALL = [
  { v: '2.0.3', text: 'On Arch Linux I can have administrator rights too. You type your password once, and I never see it.' },
  { v: '2.0.1', text: 'My best voices of all languages stand in Settings now, so you can hear Agon and Dardan before you switch to Albanian.' },
  { v: '1.8.0', text: 'I keep hearing you, and I answer sooner, without long stops.' },
  { v: '1.8.0', text: 'Say “you have full control”, and I ask nothing any more.' },
  { v: '1.8.0', text: 'Claude and ChatGPT now know when it is you talking.' },
  { v: '1.6.0', text: 'Say “auto accept”, and I answer Claude for you.' },
  { v: '1.5.0', text: 'I update myself after your yes, and copy my memory every day.' },
];
/** What to show to somebody who saw the new things of version `seen` last. Nothing seen means: everything he ever got. used: what you already do. */
function fresh(seen, version, used = () => false, things = THINGS, small = SMALL) {
  const isNew = (x) => (!seen || newer(x.v, seen)) && !newer(x.v, version), big = things.filter((x) => isNew(x) && !used(x.k));
  return { list: big.slice(0, MOST), small: [...big.slice(MOST).map((x) => x.brief || `${x.title}. ${x.text}`), ...small.filter(isNew).map((x) => x.text)] };
}

const NEXT = /^(?:(?:the )?next(?: one| thing| page)?|go on|continue|carry on|skip(?: (?:it|this|that|this one|that one))?|no|no thanks|no thank you|not now|not this one|later|okay|ok|good|got it|i know(?: that| this)?)$/, BACK = /^(?:back|go back|(?:the )?(?:last|previous)(?: one)?|one back|the one before)$/;
const AGAIN = /^(?:again|repeat(?: (?:it|that|this))?|say (?:it|that|this) again|once more|one more time|what|pardon)$/, TRY = /^(?:yes|yes please|yeah|sure|(?:yes |okay |ok )?(?:let me |let us |lets |let's |i want to |i would like to )?(?:try|start|do|see)(?: (?:it|this|that|this one|that one))?(?: now| out)?|show me(?: that| this| how)?|i want (?:it|that|this))$/;
const OUT = /^(?:stop|skip (?:all|everything|the rest|them all|all of (?:it|them))|(?:that is |that's |thats )?enough|close(?: (?:it|this|that))?|quit|leave|cancel|exit|done|finish|finished)$/;
const ASKS = /^(?:(?:show|tell) me )?(?:what(?:'s| is|s) new(?: (?:in|with|since|after) (?:you|this version|the (?:new|last|latest) (?:version|update)|the update|(?:ti ?)?jarvis))?(?: jarvis)?|(?:what (?:are|is) )?(?:the |your )?(?:new|latest) (?:features?|things|functions)(?: again)?|what(?: new things)? can you do now|what (?:has|have) (?:you learned|changed)(?: (?:in|since|with) (?:this version|the (?:last |new )?(?:update|version)))?|what did (?:the|this|your) (?:last )?update (?:change|bring|add))$/;

class News {
  /** used(k): you already do that. has(k): it can be done here at all. start(k): begins it, and gives back whether it ends by itself. free: resolves when he has nothing to say or do. after: when it is over. */
  constructor(o) { Object.assign(this, { store: null, version: '0', core: null, ui() {}, log() {}, used: () => false, has: () => true, start() {}, front() {}, after() {}, wait: 6500 }, o); this.run = 0; this.on = false; this.away = false; this.at = 0; this.list = []; this.small = []; }
  /** Something you have not seen yet. On a new computer that is never the case: what was new before you came is nothing new to you. */
  get due() { if (!this.store.get('setupDone') || this.store.get('seen') === this.version) return false; const f = fresh(this.store.get('seen'), this.version, this.used, this.things); if (f.list.length) return true; this.saw(); return false; }
  get things() { return THINGS.filter((x) => (!x.only || x.only === lang.code) && this.has(x.k)); }
  saw() { this.store.set({ seen: this.version }); }
  get pages() { return this.list.length + (this.small.length ? 1 : 0); }
  view() { return { on: this.on, away: this.away, at: this.at, list: this.list.map(({ k, name, title, text, ask }) => ({ k, name, title, text, ask })), small: this.small }; }
  tell(m = {}) { this.ui({ t: 'whatsnew', view: this.view(), ...m }); }

  /** self: he comes by himself, after an update. Otherwise you asked, and then you see all of it. */
  show(self) {
    if (this.on) return; if (this.coming) return this.tell({ open: true }); const f = fresh(self ? this.store.get('seen') : '', this.version, self ? this.used : undefined, this.things); if (!f.list.length) return; Object.assign(this, f); this.self = !!self; this.at = 0; this.away = false; this.coming = true; this.first = true; if (!self) this.front(); this.tell({ open: true });
  }
  /** His window is ready for it. Until now nothing has changed, so whatever you wanted from him in between went first. */
  async up() {
    if (!this.coming) return; await this.free(); if (!this.coming) return; this.coming = false; this.on = true; this.away = false; this.still = false; this.saw(); this.core.stopAll(true); this.core.guide = this.hold = (t, called, marks) => this.heard(t, called, marks); this.tell({ go: true }); return this.page(this.at);
  }
  async page(i) {
    const run = ++this.run, live = () => run === this.run && this.on; clearTimeout(this.t); this.at = Math.max(0, Math.min(this.pages - 1, i)); this.tell(); const x = this.list[this.at], n = this.store.get('userName'), hello = this.first ? `${this.self ? `Hello${n ? ', ' + n : ''}. I am up to date, and I have learned a few new things. ` : 'This is what I have learned. '}` : ''; this.first = false;
    this.core.hush(); const done = await this.core.tell(hello + (x ? x.say : 'And these are the smaller things. You can see all of it again. Just ask me what is new.')); if (!live()) return; if (!done) this.still = true; this.core.rest(); if (this.still) return;
    this.tell({ rest: this.wait }); this.t = setTimeout(() => live() && !this.still && this.next(true), x ? this.wait : this.wait * 3);
  }
  next(self) { return this.at + 1 < this.pages ? this.page(this.at + 1) : this.leave(self ? 'over' : 'done'); }
  /** You touched something: from now on nothing moves by itself. */
  stay() { this.still = true; clearTimeout(this.t); this.tell(); }
  heard(text, called, marks) {
    const yes = lang.now() ? yesNo(text) : null, t = lang.now() && isStop(text) ? 'stop' : flat(lang.hear(text) ?? (yes === null ? text : yes ? 'yes' : 'no')), x = this.list[this.at]; if (!t || !this.on) return; if (this.core.speaking && t.split(' ').length < 4 && flat(this.core.lastSaid || '').includes(t)) return;   // his own words, out of the speakers
    if (OUT.test(t)) return this.leave('skip'); if (NEXT.test(t)) return this.next(); if (BACK.test(t)) return this.page(this.at - 1); if (AGAIN.test(t)) return this.page(this.at); if (x && TRY.test(t)) return this.try();
    const its = this.list.findIndex((y) => t === flat(y.ask)), named = this.list.findIndex((y) => new RegExp(`^(?:(?:show me|go to|what about|tell me about) )?(?:the |your )?${flat(y.name)}$`).test(t)); if (its >= 0) return this.try(its); if (named >= 0) return this.page(named);
    if (ASKS.test(t)) return this.page(0); if (called) { this.leave('gone'); this.core.take(text, marks ? this.core.from(marks) : {}); }   // you want something else from him, and that comes first
  }
  /** Starts this thing. What is left waits, and comes back when you are through with it. */
  async try(i = this.at) {
    const x = this.list[i]; if (!x) return; this.at = i; this.leave('try'); const run = this.run; try { if (await this.start(x.k) && run === this.run) await this.back(); } catch (e) { this.log(`news: ${e.message}`); }
  }
  /** The rest of it, after you tried something. */
  async back() { if (!this.away) return; if (this.at + 1 >= this.pages) return this.drop(); await new Promise((k) => setTimeout(k, 700)); if (!this.away) return; this.at++; this.away = false; this.coming = true; this.tell({ open: true }); }
  drop() { this.away = false; this.tell(); this.after(); }
  /** try and gone: the rest waits. skip: you had enough. done and over: that was all of it. */
  leave(how) {
    if (!this.on && !this.coming) return this.away ? this.drop() : undefined; const was = this.on; this.on = this.coming = false; this.run++; clearTimeout(this.t); if (this.core.guide === this.hold) this.core.guide = null; if (was) { this.core.hush(); this.core.rest(); }
    this.away = (how === 'try' || how === 'gone') && this.at + 1 < this.pages; this.tell({ open: false }); if (how === 'try' || how === 'gone') return; if (how === 'skip' && was && this.at + 1 < this.pages) { this.core.tell('As you like. Ask me what is new, and I show it to you again.').then(() => this.after()); return; } this.after();
  }
  /** What you can say at any time. */
  command(text) { const t = flat(text).replace(/^(?:can|could|would|will) you (?:please )?/, '').replace(/^(?:please|so|hey|and) /, '').replace(/ (?:please|now)$/, (m) => /can you do now$/.test(flat(text)) ? m : ''); if (!ASKS.test(t)) return null; setTimeout(() => this.show(), 50); return { say: '', quiet: true }; }
}
module.exports = { News, fresh, THINGS, SMALL, MOST };
