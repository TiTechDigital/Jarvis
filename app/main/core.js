'use strict';
// Decides what happens with every sentence: his name, waiting for you to finish,
// permission, quick commands, the brain, and speaking the answer.
const { EventEmitter } = require('events');
const { findWake, dropName, couldBeName, fixWords, asWish, yesNo, autoAccept, fullControl, isStop, unfinished, dangling, speakable, Sentences, flat } = require('./words');
const lang = require('../lang'), meant = (t) => lang.hear(t) ?? t;   // meant: your words as the English command they are, or as you said them
const quick = require('./quick'), hand = require('./hand'), computer = require('../mind/computer'), { findService } = require('../hands/services'), { aloud } = require('../voice/aloud');
// A thumb is easily misread. It may only allow what can be undone: putting files in the bin, or one look through the camera.
const THUMB = new Set(['move_files', 'look_through_camera']);
// What "auto accept" is about: Claude's questions while coding, commands and PowerShell, your projects and the scripts for them. Never the rest.
const { WRECK, PRIVATE, WILD } = require('../hands/tools').risks, CODING = new Set(['run_command', 'project', 'wake_up']), home = require('os').homedir();
// His own settings, where it is written what he may do. Free hand is not enough to change those.
const MINE = /[\\/]jarvis[\\/]+(settings|door[\w-]*)\.json/i, HANDY = { run_command: 1, write_file: 1, move_files: 1 };
/** You take back what you just said. */
const turns = (t) => (lang.now()?.talk.turn || /^(no|wait|actually|not that|not this|instead|i meant?|sorry)\b/).test(t), filler = (w) => FILLER.has(w) || !!lang.now()?.talk.filler.includes(w);
const START = /(^|[\\/])(\.(bash|zsh)?(rc|_profile|profile|env|login)|\.git[\\/]hooks|autostart|Startup|[\w.]*profile\.ps1|systemd|\.jarvis|\.claude)([\\/]|$)/i;
/** Nothing in it can delete, publish, reach your keys, or start by itself later. */
function harmless(name, i) {
  if (typeof i.command === 'string') return !WRECK.test(i.command) && !PRIVATE.test(i.command) && !WILD.test(i.command) && !START.test(i.command);
  const f = i.file_path || i.notebook_path; if (f) { const p = require('path').resolve(String(f)); return p.startsWith(home + require('path').sep) && !PRIVATE.test(p) && !START.test(p); } return /^(WebFetch|WebSearch|Read|Glob|Grep|TodoWrite|BashOutput|KillShell|TaskOutput|TaskStop)$/.test(name);
}

// Short sounds that mean "go on", not "stop".
const FILLER = new Set('mm mhm hm hmm uh um ah oh yeah yes yep ok okay right sure cool nice wow haha aha great good'.split(' '));
// He does not say "let me see" any more: the round one shows that he heard you and what he is doing. Only when nothing at all
// has happened for a long time he says once that he is still there.
const FILL = ['Still on it.'], LONG = 12000;

class Core extends EventEmitter {
  constructor(x) { super(); Object.assign(this, x); this.state = 'off'; this.did = []; this.recent = []; this.utter = 0; this.speaking = false; this.awake = 0; this.pieces = []; this.named = 0; this.quietCount = 0; this.aside = []; this.trace = []; this.stay = 9000; this.still = 35000; this.using = 0; }
  set(state, extra = {}) { this.state = state; this.ui({ t: 'state', state, ...extra }); this.emit('state', state); }
  rest() { this.set(this.busy ? 'thinking' : Date.now() < this.awake ? 'listening' : 'idle'); clearTimeout(this.nap); if (!this.busy && this.awake > Date.now()) this.nap = setTimeout(() => this.doze(), this.awake - Date.now() + 40); }
  /** Your time is over: from now on it needs his name again. Not while you are talking, and never without showing it. */
  doze() { if (this.busy) return; if (this.speaking || this.pieces.length || this.talking) { (this.nap = setTimeout(() => this.doze(), 400)).unref?.(); return; } if (Date.now() < this.awake) return this.rest(); this.awake = 0; this.set('idle'); }
  /** So long you can go on without his name. When he knows your voice, nobody else can use that time, so it is longer. */
  open() { return Date.now() + this.stay * (this.who?.on ? 2.5 : 1); }
  listen(ms = this.stay) { this.awake = Date.now() + ms; this.pieces = []; if (this.speaking) this.hush(); this.rest(); this.ui({ t: 'chime', kind: 'wake' }); }

  // ---- hearing --------------------------------------------------------------
  /** ours: you began while he was listening. Then the sentence is his, however long it gets and however long it takes to read. */
  onSpeech(on) {
    this.talking = on; if (on) { clearTimeout(this.settle); this.ours = Date.now() < this.awake + 700 && this.awake > 0 || this.pieces.length > 0; if (this.ours) this.awake = Math.max(this.awake, this.open()); if (this.speaking && this.cfg.get('interrupt')) this.ui({ t: 'duck', on: true }); }
    else { if (this.ours && !this.busy && this.awake) { this.awake = Math.max(this.awake, this.open()); this.rest(); } if (this.pieces.length) this.wait(); clearTimeout(this.lift); this.lift = setTimeout(() => this.ui({ t: 'duck', on: false }), 900); }
  }
  /** The name detector: reacts while you are still speaking, before the sentence is even over. It is quick but often wrong, so it only makes him
   *  listen, or quieter while he talks. What he says or does is given up only when the words are really for him. */
  onName() {
    if (this.speaking && flat(this.lastSaid || '').includes(flat(this.cfg.get('wake')))) return; this.named = Date.now(); if (this.asking || this.teaching || this.guide || this.meeting?.on) return;
    if (this.speaking) { this.ui({ t: 'duck', on: true }); clearTimeout(this.lift); this.lift = setTimeout(() => this.ui({ t: 'duck', on: false }), 2500); return; } if (this.busy) return;
    this.awake = Math.max(this.awake, this.open()); if (this.state !== 'listening') this.set('listening');
  }
  /** What he has understood so far, while you are still talking. */
  onPartial(text) {
    if (this.who?.teaching) return this.who.partial(text);
    if (this.asking || this.teaching || this.guide || this.meeting?.on) return;
    if (this.speaking) { if (this.stopOver(text)) return this.stopAll(); if (this.cfg.get('interrupt') && this.meantForHim(text)) this.interrupt(); return; }
    if (!this.awake && !this.pieces.length) return;
    this.ui({ t: 'heard', text: [...this.pieces, text].join(' '), live: true });
  }
  /** "Jarvis, stop" said over his own voice often comes out as "Joke is stop" or "The jar is stopped". Stopping is what you want then. */
  stopOver(text) { const w = flat(text).split(' '), L = lang.now()?.talk; if (L && w.length <= 4 && L.stopEnd.test(w.at(-1)) && !L.notStop.test(w.join(' ')) && !flat(this.lastSaid || '').split(' ').includes(w.at(-1))) return true; return w.length <= 4 && /^stop(ped|s)?$/.test(w.at(-1)) && !/\b(don't|dont|not|never|bus|full|non)\b/.test(w.join(' ')) && !/\bstop/.test(flat(this.lastSaid || '')); }
  /** Talking over him counts when it is not his own voice coming back and not just "mm-hm". */
  meantForHim(text) { if (isStop(text) || findWake(text, this.cfg.get('wake'), this.cfg.get('taught'))) return true; if (this.echo(text)) return false; if (/\?\s*$/.test(this.lastSaid || '') && yesNo(text) !== null) return true; const w = flat(text).split(' ').filter((x) => x && !filler(x)); return w.length >= 2 && w.join('').length >= 5; }
  interrupt() { this.log('interrupted'); this.stopAll(true); this.awake = this.open(); this.set('listening'); }
  /** Albanian: "po" alone is so short that it may arrive as anything. He does not guess a yes, he asks once for a longer one. */
  unsure(text) { const q = this.asking; if (lang.code !== 'sq' || q.unsure || this.speaking || flat(text).length > 8) return; q.unsure = true; this.say('I did not catch that. Say “yes, do it” or “no, leave it”.', true); }
  /** Albanian: a sentence he knows, put right when only the spelling came out wrong. His name in front of it stays. */
  plainly(text, strict) { if (lang.code !== 'sq') return text; const w = findWake(text, this.cfg.get('wake'), this.cfg.get('taught')), rest = w ? w.said : text, r = lang.heard(rest, strict); return r === rest ? text : w ? `${this.cfg.get('wake')}, ${r}` : r; }
  /** his: the ears are sure this was only his own voice. Then nothing counts but stop and his name, and only if he did not just say them. */
  onHeard(text, loud, his, over, x) {
    if (his && !(this.speaking && !flat(this.lastSaid || '').includes(flat(text)) && (isStop(text) || findWake(text, this.cfg.get('wake'), this.cfg.get('taught'))))) return;
    if (loud !== undefined && text) { this.quietCount = loud < 0.008 ? this.quietCount + 1 : 0; if (this.quietCount === 6) this.ui({ t: 'mic-low' }); }
    if (!text || !/[\p{L}\p{N}]/u.test(text)) return;
    if (over && this.stopOver(text)) return this.stopAll();
    if (this.meeting?.on && !this.asking && this.meeting.heard(this.plainly(this.yours(text), true), { ...x, over }, Date.now() - this.named < 7000)) { this.named = 0; return; }
    // It began while he was talking and is only a "yeah" or half a word: a leftover of his own voice, not a request.
    if (over && !this.speaking && !this.asking && !this.guide && !this.teaching && !this.meantForHim(text)) return;
    text = this.yours(text); if (this.who?.teaching) return this.who.said(text, x, over); if (this.teaching) return this.learnName(text); if (!this.asking) text = this.plainly(text);
    const mark = { ...x, text, over }, who = this.who?.on ? this.who.look([mark]) : 'you'; if (this.who?.on && process.env.JARVIS_DEBUG) this.log(`voice ${who} ${(this.who.score ?? 0).toFixed(2)} ${(x?.talk || 0).toFixed(1)}s`);
    if (this.guide && !this.asking) { if (who === 'guest' && !isStop(text)) return this.ui({ t: 'overheard', text }); const w = findWake(text, this.cfg.get('wake'), this.cfg.get('taught'))?.said; return this.guide(w || text, !!w, [mark]); }   // he is asking you something of his own, like whether to switch on his eyes
    const name = this.cfg.get('wake'), taught = this.cfg.get('taught'), byEar = Date.now() - this.named < 7000 && who !== 'guest'; let called = findWake(text, name, taught); if (!called && byEar) { if (couldBeName(text)) called = { said: lang.heard(dropName(text)) }; else if (!this.busy && !this.speaking && !this.pieces.length && !this.ours) { this.awake = 0; this.rest(); return this.ui({ t: 'overheard', text }); } } this.named = 0;
    if (this.asking && (!this.who?.on || this.who.aye(mark)) && this.always(called ? called.said || text : text)) return;
    if (this.asking) { const reply = called ? called.said || text : text, a = yesNo(reply) ?? lang.tiny(reply); if (a === true && this.who?.on && !(this.asking.loose ? who !== 'guest' : this.who.aye(mark))) return this.notYou(who); if (a !== null && !(this.asking.loose && called?.said && flat(called.said).split(' ').length > 4)) return this.answer(a); if (!this.asking.loose || !called?.said) return this.unsure(reply); this.answer(null); }   // something he only offered makes room for what you really want
    // Somebody else, or the television: without his name it is not for him, and nobody but you interrupts what he does for you.
    if (who === 'guest' && !isStop(called ? called.said : text) && (called ? this.busy && !this.run?.guest : !(Date.now() - this.who.guestAt < 20000 && this.awake))) { if (this.speaking) this.ui({ t: 'duck', on: false }); return this.ui({ t: 'overheard', text, voice: true }); }
    if (this.speaking) { if (!called && (!this.cfg.get('interrupt') || !this.meantForHim(text))) return this.ui({ t: 'duck', on: false }); if (isStop(called ? called.said : text)) return this.stopAll(); const run = this.run; this.interrupt(); if (!called) { const on = this.sameBreath(run, text); this.pieces = on ? [run.text, text] : [text]; this.marks = on ? [...run.marks || [], mark] : [mark]; return this.wait(); } }
    if (this.busy) {
      const so = called ? called.said : text; if (isStop(so)) return this.stopAll();
      // You went on talking right after a pause: it belongs to the same request.
      if (!called && this.sameBreath(this.run, text) && !this.echo(text)) { const first = this.run.text, m = this.run.marks || []; this.stopAll(true); this.pieces = [first, text]; this.marks = [...m, mark]; this.awake = this.open(); return this.wait(); }
      if (!called) { if (who !== 'you' || !(this.who?.on || (this.run?.by === 'voice' && Date.now() - this.run.id < 60000)) || flat(text).split(' ').filter((x) => x && !filler(x)).length < 2 || this.echo(text)) return this.ui({ t: 'overheard', text });
        // "No, the other one" stops him. Everything else waits until he is done, and is not lost.
        if (turns(flat(text))) { this.stopAll(true); this.awake = this.open(); this.pieces = [text]; this.marks = [mark]; return this.wait(); }
        const a = this.after; this.after = { text: a ? `${a.text} ${text}` : text, marks: [...a?.marks || [], mark], at: Date.now() }; return this.ui({ t: 'after', text: this.after.text }); }
      this.stopAll(true);
    }
    if (called) { this.ui({ t: 'heard', text }); if (!called.said) return this.listen(); this.awake = this.open(); this.pieces = [called.said]; this.marks = [mark]; return this.wait(); }
    if (Date.now() > this.awake && !this.pieces.length && !(this.ours && this.talking)) return this.ui({ t: 'overheard', text });     // not talking to him
    if (/^(uh+|um+|hmm+|mm+|ah+|oh)[.,!?\s]*$/i.test(text) || lang.now()?.talk.um.test(text) || this.echo(text)) return;
    this.marks = this.pieces.length ? [...this.marks || [], mark] : [mark]; this.pieces.push(text); this.wait();
  }
  /** Somebody else said yes, or he is not sure that it was you. */
  notYou(who) { const n = this.cfg.get('userName'); this.log('a yes that was not surely yours'); this.ui({ t: 'not-you', text: who === 'guest' ? 'Somebody else said yes. It has to be you.' : 'He is not sure that was you. Say it again, or press the button.' }); this.say(who === 'guest' ? `I need that yes from ${n || 'my owner'}.` : `I am not sure that was you${n ? ', ' + n : ''}. Say: yes, do it. Or press the button.`, true); }
  /** You paused, he answered too early, and you finished the sentence. */
  sameBreath(run, text) { return !!run && !this.did.length && !this.toolRuns && Date.now() - run.id < 6000 && !/^(no|wait|actually|stop|sorry|forget|instead|never)\b/.test(flat(text)) && !lang.now()?.talk.turn.test(flat(text)); }
  /** Learns how his name sounds when you say it. */
  teach() { this.stopAll(true); this.teaching = { list: [] }; this.ui({ t: 'teach', left: 3 }); clearTimeout(this.teachEnd); this.teachEnd = setTimeout(() => this.endTeach(), 25000); }
  learnName(text) { const w = flat(text).replace(/^(hey|hay|ok|okay) /, ''); if (w && w.split(' ').length <= 3) this.teaching.list.push(w); const left = 3 - this.teaching.list.length; this.ui({ t: 'teach', left, text }); if (left <= 0) this.endTeach(); }
  endTeach() { clearTimeout(this.teachEnd); const l = this.teaching?.list || []; this.teaching = null; const common = new Set(['yes', 'no', 'ok', 'okay', 'the', 'stop', 'service', 'thank you', 'thanks', 'hello']); const fresh = [...new Set(l)].filter((w) => w.length > 3 && !common.has(w)); if (fresh.length) this.cfg.set({ taught: [...new Set([...this.cfg.get('taught'), ...fresh])].slice(-20) }); this.ui({ t: 'teach', left: 0, done: true, ok: l.length > 0 }); this.say(l.length ? 'Thank you. I will know when you call me.' : 'I did not hear anything. Check the microphone, then try again.'); }
  /** Gives you time: a full sentence goes quickly, a half one waits for the rest. */
  wait() {
    clearTimeout(this.settle); if (this.talking) { this.settle = setTimeout(() => { if (this.talking && this.pieces.length) { this.talking = false; this.wait(); } }, 12000); return; } const so = this.pieces.join(' '), k = this.cfg.get('patience') || 1;
    this.ui({ t: 'heard', text: so }); if (this.state !== 'listening') this.set('listening');
    const go = () => { clearTimeout(this.settle); const s = this.pieces.join(' ').trim(), m = this.marks || []; this.pieces = []; this.marks = []; if (s) this.take(fixWords(asWish(s), this.vocab()), this.from(m)); }; this.settle = setTimeout(go, (dangling(so) ? 2800 : unfinished(so) ? 1000 : 180) * k);
    // When his own brain already knows what to do, there is nothing to wait for.
    if (this.mind && !dangling(so) && k <= 1) { const mine = this.settle; this.mind.peek(meant(fixWords(asWish(so), this.vocab()))).then((sure) => { if (sure && mine === this.settle && !this.talking && this.pieces.join(' ') === so) go(); }).catch(() => {}); }
  }
  vocab() { return String(this.cfg.get('words') || '').split(/[\n,]+/).map((x) => x.trim()).filter((x) => x.length > 2); }
  /** You began while he was still talking: his words stand in front of yours. Whole sentences of his own are dropped, never yours. */
  yours(text) {
    if (!(this.speaking || Date.now() - (this.saidAt || 0) < 4000)) return text; const l = text.match(/[^.!?]+[.!?]*\s*/g) || []; if (l.length < 2) return text;
    let i = 0; while (i < l.length - 1 && flat(l[i]).split(' ').length > 1 && this.echo(l[i])) i++; return l.slice(i).join('').trim() || text;
  }
  /** His own voice coming back through the speakers. */
  echo(text) { if (isStop(text) || Date.now() - (this.saidAt || 0) > 4000) return false; const a = flat(text).split(' ').filter((w) => w.length > 2), said = flat(`${this.lastSaid || ''} ${aloud(this.lastSaid || '')}`), b = new Set(said.split(' ')); if (!a.length) return said.includes(flat(text)); return a.filter((w) => b.has(w) || (w.length > 4 && [...b].some((x) => Math.abs(x.length - w.length) < 2 && x.slice(0, 3) === w.slice(0, 3)))).length / a.length >= 0.6; }

  // ---- doing ----------------------------------------------------------------
  /** Spoken: who was it? The answer goes along with the words. */
  from(marks) { const who = this.who?.on ? this.who.judge(marks) : 'you'; return { marks, who, by: this.who ? this.who.by() : 'voice' }; }
  /** who: 'you' for everything typed or clicked, and for your voice. Somebody else gets only what is open to visitors. by: how it came in, for the brain. */
  async take(text, { who = 'you', marks, by = 'typed', night = '' } = {}) {
    const heard = Date.now(); if (isStop(text)) return this.stopAll(); if (who !== 'you') return this.visit(text, who, marks); if (this.asking?.loose) this.answer(null); if (this.busy) this.stopAll(true);
    this.failed = false; if (!night) { this.usedAt = Date.now(); this.mind?.notebook?.heard(text); } const run = this.run = { id: Date.now(), text, marks, by, ...(night ? { night: true } : {}) }; this.toolRuns = 0; this.trace = []; this.busy = true; this.awake = 0; this.did = []; this.tried = null; this.ui({ t: 'you', text, by }); this.set('thinking'); let reply = '';
    try {
      const t0 = performance.now(), q = night ? null : await this.own(text, run);   // a job for the night always goes to the big brain
      if (run !== this.run) return;
      if (q !== null && !q.ask) { const o = q; this.ui({ t: 'mind', ms: Math.max(1, Math.round(performance.now() - t0)), how: o.how || '' }); if (o.card) this.ui({ t: 'card', ...o.card }); if (o.open) this.ui({ t: 'open', page: o.open }); if (o.mission) this.ui({ t: 'mission-open' }); this.aside = [...this.aside, `"${text.slice(0, 160)}" (${this.did.join('; ') || o.say || 'done'})`].slice(-4); if (o.number) this.ui({ t: 'show-number', ...o.number }); reply = o.say; if (o.say) this.say(o.say); }
      else {
        const brain = await this.brains.current(); if (run !== this.run) return;
        if (!brain) { reply = this.tried ? this.tried.err : 'I can do simple things on my own, but for that I need a brain. Open settings and connect Claude.'; this.say(reply); if (!this.tried) this.ui({ t: 'open', page: 'settings' }); }
        else {
          const u = ++this.utter; this.begin(u); clearTimeout(this.filler); this.filler = setTimeout(() => { if (run === this.run && this.cur?.u === u && !this.cur.any && !this.asking && !this.toolRuns) this.speak(u, lang.tr(FILL[0])); }, LONG); const cut = new Sentences((s) => run === this.run && this.speak(u, s));
          const d = new Date(), aside = [night, this.aside.length ? `Already done by your quick side since your last answer: ${this.aside.join(', ')}.` : '', this.did.length ? `Already done for this request: ${this.did.join('; ')}.` : '', this.tried ? `Your quick side tried "${this.tried.what}" and it did not work: ${this.tried.err} Find another way, look at the screen if you need to.` : '', q?.note || '', await this.mind?.notebook?.forTask(text).catch(() => ''), computer.forTask(text, this.quickCtx?.hands), this.mind?.together?.forTask(text, this.mind.together.ways ? await this.inFront() : null)].filter(Boolean).join(' '); if (run !== this.run) return; this.aside = []; this.trace = []; let sent = Date.now();   // until his first word: how long the brain took
          reply = await this.askBrain(brain, run, `[${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} ${d.toTimeString().slice(0, 5)}${this.who ? '; ' + this.who.note(by) : ''}] ${aside ? `[${aside.replace(/[[\]]/g, '')}] ` : ''}${text}`, { onDelta: (d) => { if (run !== this.run) return; if (sent) { this.tune?.waited('brain', Date.now() - sent); sent = 0; } clearTimeout(this.filler); this.ui({ t: 'reply', id: u, delta: d }); cut.push(d); }, onTool: (l) => { sent = 0; if (run === this.run) this.step(l, 'done'); } });
          if (run !== this.run) return; clearTimeout(this.filler); cut.end(); { const bad = this.trace.findLast((x) => !['wait', 'read_window', 'read_screen', 'list_windows', 'look_at_screen', 'move_mouse'].includes(x.name)); if (bad && !bad.ok && !/said no|pressed stop/i.test(bad.err || '')) this.mind?.study?.missed(text, `"${bad.label}" failed: ${bad.err}`); } this.finish(u); this.brains.used(brain); if (await this.mind?.notebook?.task(text, this.trace, reply, brain.name).catch((e) => { this.log(`notebook: ${e.message}`); })) this.ui({ t: 'noted', title: text }); if (run !== this.run) return; if (this.mind && !night && !q?.note?.length && await this.mind.watch(text, this.trace, reply)) this.ui({ t: 'learned', said: text }); else if (q?.note) this.mind?.settleFix(this.trace.filter((x) => x.ok).map((x) => [x.name, x.args]));
          if (run !== this.run) return;
        }
      }
    } catch (e) { if (run !== this.run) return; clearTimeout(this.filler); reply = String(e.message || e); this.failed = true; this.log(`brain: ${reply}`); this.say(reply); }
    if (run !== this.run) return; this.mind?.together?.did(this.trace); this.busy = false; this.log(`request: ${this.toolRuns} step(s), first word after ${this.firstAt > heard ? ((this.firstAt - heard) / 1000).toFixed(1) + ' s' : '-'}, done after ${((Date.now() - heard) / 1000).toFixed(1)} s`); this.notes.log(text, reply, this.did); this.recent.push(`Owner: ${text.slice(0, 240)}\nYou: ${(reply || this.did.join('; ')).slice(0, 320)}`); this.recent = this.recent.slice(-3);
    this.ui({ t: 'idle-steps' }); if (!this.speaking) { if (this.cfg.get('followUp') && !night) this.awake = this.open(); this.rest(); this.goOn(); } return reply;
  }
  /** What you said while he was busy comes next. */
  goOn() { const n = this.after; if (!n || this.busy || this.speaking || this.asking || this.guide || this.pieces.length) return; this.after = null; if (Date.now() - n.at < 180000) this.take(fixWords(asWish(n.text), this.vocab()), this.from(n.marks)); }
  /** A visitor: he helps with small things, remembers nothing of it, and touches nothing of yours. */
  async visit(text, who, marks) {
    if (this.asking?.loose) this.answer(null); if (this.busy) this.stopAll(true); const run = this.run = { id: Date.now(), text, marks, guest: true }; this.toolRuns = 0; this.trace = []; this.did = []; this.busy = true; this.awake = 0; this.ui({ t: 'you', text, guest: who }); this.set('thinking'); let r;
    try { r = await this.who.serve(text, who, () => run === this.run); } catch (e) { r = { say: String(e.message || e) }; } if (run !== this.run || !r) return; this.busy = false; if (who === 'guest') this.who.guestAt = Date.now(); this.log(`${who === 'guest' ? 'a guest' : 'not sure who'}: ${r.refused ? 'refused' : 'served'}`);
    if (r.card) this.ui({ t: 'card', ...r.card }); if (r.number) this.ui({ t: 'show-number', ...r.number }); if (r.say) this.say(r.say); if (who === 'guest') this.notes.log(`A guest said: ${text}`, r.say || '', this.did); this.trace = []; this.ui({ t: 'idle-steps' }); if (!this.speaking) { if (this.cfg.get('followUp')) this.awake = this.open(); this.rest(); }
  }
  /** Asks, and does not wait for ever. After a long silence the line is dead, mostly after sleep or a change of the network: then he starts the AI afresh and asks once more. */
  async askBrain(brain, run, text, h) {
    const most = this.still * (this.cfg.get('pace') === 'smart' ? 2.5 : 1); for (let again = false; ; again = true) {
      let any = false; const r = await new Promise((ok, no) => {
        let last = Date.now(); const end = (f, v) => { clearInterval(w); f(v); }, w = setInterval(() => { if (run !== this.run) return end(ok, ''); if (this.asking || this.using > 0) last = Math.max(last, Date.now()); else if (Date.now() - last > most) end(ok, null); }, Math.min(1000, most / 4)); w.unref?.();
        brain.ask(text, { onDelta: (d) => { any = true; last = Date.now(); h.onDelta(d); }, onTool: (l) => { last = Date.now() + most; h.onTool(l); }, onLife: () => { last = Math.max(last, Date.now()); } }).then((v) => end(ok, v), (e) => end(no, e));
      });
      if (r !== null) return r; this.log(`${brain.name} was silent for ${Math.round(most / 1000)} s`); (brain.restart || brain.reset)?.call(brain); if (any) throw new Error(`${brain.name || 'The AI'} stopped in the middle. Ask me once more.`); if (again) throw new Error(`${brain.name || 'The AI'} does not answer. Check the internet connection, then ask me again.`);
    }
  }
  /** What he can do himself: taught phrases, simple commands, then his own network. Null means: ask the big brain. */
  async own(said, run) {
    const L = lang.wish(said); if (L) return { how: 'simple', ...await this.speaks(L) };
    // In another language: a simple wish becomes the English command he knows, everything else is for the big brain, as you said it.
    const text = meant(said), plain = !lang.now() || text !== said, M = this.mind, alive = () => run === this.run, ctx = this.quickCtx, act = (p) => M.act(p, { call: (n, a) => ctx.call(n, a, 'quick'), ctx, alive }), done = (p, r, how) => { M.done(said, p); return { ...r, how }; };
    const e = this.eyes?.command(text); if (e) return { how: 'simple', ...e };
    const f = fullControl(text); if (f !== null && !(f === false && !this.full && autoAccept(text) === false)) return { how: 'simple', ...await this.whole(f) };
    if (this.full && autoAccept(text)) return { how: 'simple', say: 'You have given me full control, so I accept everything already.' };
    if (this.always(text)) return { how: 'simple', say: this.cfg.get('autoAccept') ? 'Good. From now on I accept what Claude needs for coding, PowerShell too. I still ask when something could be deleted or published.' : 'Good. From now on I ask you again.' };
    if (M?.memory.exact(said)?.from !== 'you') { for (const k of ['who', 'jobs', 'undo', 'meeting', 'night', 'missions', 'mails', 'morning', 'wakes', 'skills', 'news', 'tune', 'sharing', 'sky', 'first', 'home', 'again', 'phone', 'voices']) { const x = await (k === 'who' ? this.who?.command(text, run?.by) : this[k]?.command(text)); if (x) return { how: 'simple', ...x }; } const x = computer.command(text, ctx.hands) || await this.update?.command(text); if (x) return { how: 'simple', ...x }; }
    if (M) { const c = await M.command(text, act); if (c || !alive()) return c && { how: 'simple', ...c }; }
    // Work on the screen in plain words comes before what he picked up by watching: only a phrase you taught him yourself counts more.
    if (M?.memory.exact(said)?.from !== 'you' && !M?.memory.isWrong(said)) { const p = hand(text, (n) => findService(this.cfg.get('services') || [], n), ctx.hands); if (p && M) { const r = await act(p); if (r || !alive()) return r && done(p, p.quiet && !/leave it/.test(r.say || '') ? { say: '', quiet: true } : r, 'simple'); const x = this.trace.findLast((y) => !y.ok); if (x) this.tried = { what: x.label, err: x.err }; return null; } }
    if (M) { const p = await M.recall(said); if (p) { const r = await act(p); if (r || !alive()) return r && done(p, r, 'learned'); } }
    if (!M?.memory.isWrong(said)) { let q; try { q = await quick(text, ctx); } catch (e) { q = String(e.message || e); } if (q !== null) { const r = typeof q === 'string' ? { say: q } : q; return M && this.trace.length ? done({ steps: this.trace.map((x) => [x.name, x.args]), opens: this.trace[0].name === 'open_app' && !this.trace[0].args.query }, r, 'simple') : { ...r, how: 'simple' }; } }
    if (M && plain) { const p = await M.understand(text).catch((e) => { this.log(`own brain: ${e.message}`); return null; }); if (p && alive()) { const r = await act(p); if (r) return done(p, r, 'understood'); } }
    return null;
  }
  /** Another language: from the next word on he hears, speaks and shows it. */
  async speaks(code) { if (code === lang.code) return { say: { en: 'I speak English already.', it: 'I speak Italian already.', sq: 'I speak Albanian already.' }[code] }; const r = await this.language?.(code); return { say: r?.say || '' }; }
  step(label, state, id) { label = label.charAt(0).toUpperCase() + label.slice(1); if (state !== 'fail') { if (state === 'done' && !this.did.includes(label)) this.did.push(label); } this.ui({ t: 'step', id: id || label, label, state }); }

  /** Every tool call comes through here, whoever asked for it. */
  async useTool(name, args, scope, gone) {
    if (name === 'ask_owner') { const n = String(args.tool_name || '').replace(/^mcp__/, '').replace(/__/g, ': '), i = args.input || {}, what = scope === 'code' ? (i.description ? `${i.description} (command: ${String(i.command || '').slice(0, 200)})` : i.command ? `Run the command ${String(i.command).slice(0, 200)}` : `Use ${n}`) : `Use ${n}${Object.keys(i).length ? ': ' + JSON.stringify(i).slice(0, 220) : ''}`; const mild = scope === 'code' && harmless(String(args.tool_name || ''), i), asked = {}, yes = (mild && this.accepts(what, true)) || await this.permission(what, scope === 'code' ? 'Claude, while coding' : '', gone, false, mild, asked); return JSON.stringify(yes ? { behavior: 'allow', updatedInput: i } : { behavior: 'deny', message: asked.late ? 'The owner is not here right now, so this was not allowed. Do everything that works without it, and say at the end what is still open.' : 'The owner said no.' }); }
    const tool = this.tools.get(name); if (!tool) throw new Error(`There is no tool called ${name}`);
    for (const k of tool.schema.required || []) if (args[k] === undefined) throw new Error(`Missing "${k}"`);
    if (this.halted && scope !== 'quick') throw new Error('The owner pressed stop. Do nothing more.');
    const label = tool.say(args), risk = MINE.test(JSON.stringify(args).replace(/\\\\/g, '/')) && name in HANDY ? 2 : await tool.risk(args);
    if (risk && this.full) this.log(`without asking: ${label.slice(0, 300)}`); else if (risk === 2 || (risk === 1 && this.cfg.get('control') !== 'free')) { const mild = risk === 1 && CODING.has(name) && (name !== 'run_command' || harmless(name, args)); const how = {}; if (!(mild && this.accepts(label)) && !await this.permission(label, scope === 'code' ? 'Claude, while coding' : '', gone, risk === 1 && THUMB.has(name), mild, how)) throw new Error(how.night ? 'The owner is asleep, so this waits for their yes in the morning. Do not try another way. Go on with everything that works without it.' : 'The owner said no to this. Do not try another way.'); }
    this.toolRuns = (this.toolRuns || 0) + 1; this.using++; const id = ++this.toolN || (this.toolN = 1); this.step(label, 'run', id); if (!this.speaking) this.set('working'); this.emit('hands', true);
    const seen = { name, args, label, ok: false }, both = scope !== 'code' && this.mind?.together; if (scope !== 'code' && this.busy) this.trace.push(seen); const where = both && both.cares(name, args, this.trace.at(-2)) ? this.inFront() : null;
    try { const r = await tool.run(args, scope); seen.ok = true; seen.in = await where; if (name === 'open_app') seen.out = String(r).slice(0, 200); if (scope !== 'code') this.undo?.did(name, label, args); if (name === 'sound' || name === 'brightness') seen.got = r; if (name === 'open_app' && !args.query) this.mind?.memory.open(args.name); this.step(label, 'done', id); return r; }
    catch (e) { seen.err = String(e.message || e); this.step(label, 'fail', id); this.log(`tool ${name}: ${e.message}`); const k = both && both.way({ ...await where, want: args.what || args.field }); throw k ? new Error(`${seen.err} ${k.others ? 'On other computers' : 'Before'}, ${k.say} got there in this program. Try that with press_keys.`) : e; }
    finally { this.using--; this.emit('hands', false); if (this.busy && !this.speaking) this.set('thinking'); else if (this.state === 'working') this.rest(); }
  }
  /** The window you work in, quickly or not at all. */
  async inFront() { let t; try { return await Promise.race([Promise.resolve(this.quickCtx?.hands?.windows?.()).then((l) => (l || []).find((w) => w.active) || null), new Promise((ok) => { t = setTimeout(ok, 400, null); })]); } catch { return null; } finally { clearTimeout(t); } }
  /** You gave him full control: nothing asks any more. A guest never has it, and it rests while he works with words of strangers, like your mails: nobody may steer him through those. */
  get full() { return this.cfg.get('control') === 'all' && !this.run?.guest && !(this.busy && this.run?.strange); }
  /** Switches it on or off by voice or by text. On needs a clear yes of its own, every time. */
  async whole(on) {
    if (!on) { if (this.cfg.get('control') === 'ask') return { say: 'I already ask you before anything risky.' }; this.give(false); return { say: 'Good. From now on I ask you again.' }; }
    if (this.full) return { say: 'You have given me that already. Say, ask me again, and it is over.' };
    if (!await this.permission('Do everything without asking you: also send, delete, buy, install and shut down, and accept whatever Claude needs', '', null, false, false, { say: 'Then I do everything without asking you. I also send, delete, buy, install and shut down. Do you really want that?' })) return { say: 'Good. I go on asking you.' };
    this.give(true); return { say: `I have full control now. Say, ask me again, and it is over.${this.who && !this.who.print ? ' You should teach me your voice, so that nobody else can use it.' : ''}` };
  }
  give(on) { this.cfg.set({ control: on ? 'all' : 'ask', ...(on ? {} : { autoAccept: false }) }); this.log(`full control ${on ? 'on' : 'off'}`); this.emit('control'); if (on && this.asking && !this.asking.loose && !this.asking.sure) this.answer(true); }
  /** Something that leaves the house, like a mail: this one always asks, also with full control, because he may have heard you wrongly. */
  sure(say, what) { return this.permission(what, '', null, false, false, { say, sure: true }); }
  /** light: something that can be undone, so a thumb up may allow it. */
  permission(what, by, gone, light = false, auto = false, how = {}) {
    if (this.full && !how.sure) { this.accepted(what); return Promise.resolve(!this.halted); }
    if (this.night?.alone()) { how.late = how.night = true; return Promise.resolve(this.night.need(what)); }
    const next = () => new Promise((ok) => {
      const q = { what, by, ok, light, auto, sure: !!how.sure }; this.asking = q; this.set('asking', { what, by, auto }); this.say(how.say || `${by ? 'A question from ' + by + '. ' : ''}Shall I? ${what.replace(/\(command: .*\)$/, '').slice(0, 180)}.`, true);
      q.timer = setTimeout(() => { if (this.asking === q) { how.late = true; if (this.night?.silent()) { how.night = true; this.night.need(what); } this.answer(false); } }, 120000); gone?.addEventListener('abort', () => this.asking === q && this.answer(false));
    });
    return (this.line = (this.line || Promise.resolve()).then(next, next));
  }
  /** You told him to accept what Claude needs for coding. You still see each one. */
  /** A command he needs himself to check what Claude built. Harmless ones go by when you said so, others are asked, dangerous ones never run. */
  async allows(c, why) { if (WRECK.test(c) || PRIVATE.test(c)) return false; const mild = harmless('', { command: c }), what = `${why} (command: ${c.slice(0, 200)})`; return (mild && this.accepts(what, true)) || await this.permission(what, '', null, false, mild); }
  accepts(what, coding) { if (this.cfg.get('autoAccept') !== true && !(coding && this.missions?.accepting)) return false; return this.accepted(what); }
  accepted(what) { this.log(`accepted for you: ${what.slice(0, 300)}`); this.ui({ t: 'step', id: `auto${this.okd = (this.okd || 0) + 1}`, label: `Accepted: ${what.slice(0, 200)}`, state: 'done' }); return true; }
  /** "Auto accept", said or clicked while a question is open: yes to this one, if it is about coding, and to the next ones. Only you can say it, no AI has a tool for it. */
  always(text) {
    if (this.asking && !this.asking.loose && fullControl(text)) { if (!this.asking.sure) this.answer(true); this.whole(true).then((r) => this.say(r.say)); return true; }   // yes to this one, and then the question whether you mean all of it
    const a = autoAccept(text); if (a === null) return false; if (!a && this.cfg.get('control') === 'all') this.give(false); this.cfg.set({ autoAccept: a }); this.ui({ t: 'auto', on: a }); const q = this.asking; if (!q) return true;
    if (a && q.auto) { this.answer(true); if (!this.busy) this.say('Accepted, and the next ones too.'); } return true;
  }
  /** Something he offers by himself, like your music or a new version. Yes is true, no is false, and null when you did not answer or wanted something else. */
  offer(text, what, ms = 30000) {
    if (this.night?.alone()) return Promise.resolve(this.night.offered(text, what));
    const next = () => new Promise((ok) => { const q = { what, by: '', ok, light: true, loose: true }; this.asking = q; this.set('asking', { what, by: '' }); this.say(text, true); q.timer = setTimeout(() => this.asking === q && this.answer(null), ms + text.length * 60); });
    return (this.line = (this.line || Promise.resolve()).then(next, next));
  }
  /** The same, for things that only wait for your yes. With full control he tells you what it is and goes on. What is a matter of taste stays an offer. */
  async agree(text, what, ms) { if (!this.full) return this.offer(text, what, ms); this.accepted(what); const s = text.replace(/\s*(?:Shall I|Do you want)[^?]*\?/g, '').trim(); if (s) await this.tell(s); return this.full && !this.halted ? true : null; }
  /** A question you answer in your own words, spoken or typed. Null when you do not, or leave it to him. */
  async query(text, ms = 45000) {
    if (this.night?.alone()) return null;
    await this.free(); const got = []; return new Promise((ok) => {
      let t, over = false; const end = (v) => { if (over) return; over = true; clearTimeout(t); clearInterval(w); if (this.guide === f) this.guide = null; this.queried = null; if (this.speaking) this.hush(); this.rest(); ok(v); }, f = (s) => { s = String(s || '').trim(); if (!s) return; if (isStop(s)) return end(null); this.ui({ t: 'heard', text: [...got, s].join(' ') }); got.push(s); clearTimeout(t); t = setTimeout(done, 1500); };
      const done = () => { if (this.talking) { t = setTimeout(done, 700); return; } const s = got.join(' ').trim(); end(!s || /^(?:(?:i )?(?:don't|do not|dont) (?:know|care|mind)|(?:you )?(?:choose|decide|pick)(?: (?:it|one|for me|yourself))?|whatever(?: you (?:like|want|think))?|up to you|it's up to you|anything|no idea|skip(?: it)?|as you like|surprise me|non (?:lo )?so|scegli tu|fai tu|decidi tu|quello che vuoi|come vuoi|salta|nuk e di|zgjidh ti|si te duash|vendos ti|kaloje)$/.test(flat(s)) ? null : s); }, w = setInterval(() => { if (this.guide !== f) end(null); }, 300);
      this.guide = f; this.queried = f; this.tell(text).then(() => { if (over) return; this.ui({ t: 'chime', kind: 'wake' }); this.set('listening'); if (!got.length) t = setTimeout(done, ms); });
    });
  }
  /** Says something and tells whether he could finish. */
  tell(text) { const u = this.say(text); return new Promise((ok) => { const end = (y) => { clearInterval(t); clearTimeout(z); this.off('spoken', f); ok(y); }, f = (x) => x === u && end(true), t = setInterval(() => this.cur?.u !== u && end(false), 200), z = setTimeout(() => end(true), 60000); this.on('spoken', f); }); }
  /** Waits until he is not talking, listening or working. */
  async free(ms = 90000) { const end = Date.now() + ms; while (Date.now() < end && (this.guide || this.busy || this.speaking || this.asking || this.talking || this.pieces.length)) await new Promise((k) => setTimeout(k, 150)); }
  answer(yes) { const q = this.asking; if (!q) return; clearTimeout(q.timer); this.asking = null; this.hush(); this.set(this.busy ? 'thinking' : 'idle'); this.ui({ t: 'answered', yes: !!yes }); q.ok(yes); }

  stopAll(quietly) {
    if (!quietly) { this.wakes?.ringing?.('up'); this.jobs?.halt(); }
    this.run = null; this.busy = false; this.after = null; clearTimeout(this.filler); this.halted = true; clearTimeout(this.halt); this.halt = setTimeout(() => { this.halted = false; }, quietly ? 50 : 1500); this.pieces = []; clearTimeout(this.settle); this.awake = 0; if (this.asking) this.answer(false); this.hush(); this.brains.stop(); if (!quietly) { this.set('stopped'); setTimeout(() => this.state === 'stopped' && this.rest(), 1100); }
  }

  // ---- speaking -------------------------------------------------------------
  begin(u) { this.cur = { u, seq: 0, any: false }; this.lastSaid = ''; }
  speak(u, text) { const c = this.cur; if (!c || c.u !== u) return; const s = speakable(text); if (!s) return; if (this.night?.silent()) { c.any = c.mute = true; return; } if (!c.any) this.firstAt = Date.now(); c.any = true; this.lastSaid += ' ' + s; this.saidAt = Infinity; this.speaking = true; this.set(this.asking ? 'asking' : 'speaking', this.asking ? { what: this.asking.what, by: this.asking.by, auto: !!this.asking.auto } : {}); this.voice({ t: 'say', id: u, seq: c.seq++, text: s, last: false }); }
  finish(u) { const c = this.cur; if (!c || c.u !== u) return; if (c.mute && !this.speaking || this.night?.silent()) return this.emit('spoken', u); this.voice({ t: 'say', id: u, seq: c.seq++, text: '', last: true }); if (!c.any) this.onSpoken(u); }
  say(text, keep) { if (this.night?.silent()) { const n = ++this.utter; this.night.heard(text); this.cur = { u: n, seq: 0, any: true, mute: true }; setImmediate(() => this.emit('spoken', n)); return n; } text = lang.tr(text); const u = ++this.utter; this.begin(u); if (!keep) this.ui({ t: 'reply', id: u, delta: text, whole: true }); const cut = new Sentences((s) => this.speak(u, s)); cut.push(text); cut.end(); this.finish(u); return u; }
  hush() { if (this.speaking) this.saidAt = Date.now(); this.speaking = false; this.cur = null; this.voice({ t: 'hush' }); this.ui({ t: 'hush' }); }
  onSpoken(u) { if (this.cur && this.cur.u !== u) return; this.speaking = false; this.saidAt = Date.now(); this.emit('spoken', u); if (this.asking) return; if (!this.busy && this.cfg.get('followUp') && this.did !== null) this.awake = this.open() + (/\?\s*$/.test(this.lastSaid || '') ? 6000 : 0); this.rest(); this.goOn(); }
}
module.exports = { Core, FILL, harmless };
