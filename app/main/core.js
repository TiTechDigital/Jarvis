'use strict';
// Decides what happens with every sentence: his name, waiting for you to finish,
// permission, quick commands, the brain, and speaking the answer.
const { EventEmitter } = require('events');
const { findWake, yesNo, isStop, unfinished, dangling, speakable, Sentences, flat } = require('./words');
const quick = require('./quick');

class Core extends EventEmitter {
  constructor(x) { super(); Object.assign(this, x); this.state = 'off'; this.did = []; this.recent = []; this.utter = 0; this.speaking = false; this.awake = 0; this.pieces = []; }
  set(state, extra = {}) { this.state = state; this.ui({ t: 'state', state, ...extra }); this.emit('state', state); }
  rest() { this.set(this.busy ? 'thinking' : Date.now() < this.awake ? 'listening' : 'idle'); clearTimeout(this.nap); if (!this.busy && this.awake > Date.now()) this.nap = setTimeout(() => { if (!this.busy && !this.speaking && !this.pieces.length && !this.talking) { this.awake = 0; this.set('idle'); } }, this.awake - Date.now() + 40); }
  listen(ms = 9000) { this.awake = Date.now() + ms; this.pieces = []; if (this.speaking) this.hush(); this.rest(); this.ui({ t: 'chime', kind: 'wake' }); }

  // ---- hearing --------------------------------------------------------------
  onSpeech(on) { this.talking = on; if (on) { clearTimeout(this.settle); if (this.awake) this.awake = Math.max(this.awake, Date.now() + 9000); } else if (this.pieces.length) this.wait(); }
  onHeard(text) {
    if (!text || !/[\p{L}\p{N}]/u.test(text)) return;
    const name = this.cfg.get('wake'), called = findWake(text, name);
    if (this.asking) { const a = yesNo(called ? called.said || text : text); if (a !== null) this.answer(a); return; }
    if (this.speaking) { if (this.echo(text)) return; if (isStop(called ? called.said : text)) return this.stopAll(); if (!called) return; this.hush(); }
    if (this.busy) { const s = called ? called.said : text; if (isStop(s)) return this.stopAll(); if (!called) return; this.stopAll(true); }
    if (called) { this.ui({ t: 'heard', text }); if (!called.said) return this.listen(); this.awake = Date.now() + 9000; this.pieces = [called.said]; return this.wait(); }
    if (Date.now() > this.awake && !this.pieces.length) return;            // not talking to him
    if (/^(uh+|um+|hmm+|mm+|ah+|oh)[.,!?\s]*$/i.test(text)) return;
    this.pieces.push(text); this.wait();
  }
  /** Gives you time: a full sentence goes quickly, a half one waits for the rest. */
  wait() {
    clearTimeout(this.settle); if (this.talking) return; const so = this.pieces.join(' '), k = this.cfg.get('patience') || 1;
    this.ui({ t: 'heard', text: so }); if (this.state !== 'listening') this.set('listening');
    this.settle = setTimeout(() => { const s = this.pieces.join(' ').trim(); this.pieces = []; if (s) this.take(s); }, (dangling(so) ? 3600 : unfinished(so) ? 1800 : 550) * k);
  }
  /** His own voice coming back through the speakers. */
  echo(text) { const a = flat(text).split(' ').filter((w) => w.length > 2), b = new Set(flat(this.lastSaid || '').split(' ')); return a.length > 0 && a.filter((w) => b.has(w)).length / a.length > 0.6 && !isStop(text); }

  // ---- doing ----------------------------------------------------------------
  async take(text) {
    if (isStop(text)) return this.stopAll(); if (this.busy) this.stopAll(true);
    const run = this.run = { id: Date.now() }; this.busy = true; this.awake = 0; this.did = []; this.ui({ t: 'you', text }); this.set('thinking'); let reply = '';
    try {
      let q = null; try { q = await quick(text, this.quickCtx); } catch (e) { q = String(e.message || e); }
      if (run !== this.run) return;
      if (q !== null) { const o = typeof q === 'string' ? { say: q } : q; if (o.number) this.ui({ t: 'show-number', ...o.number }); reply = o.say; if (o.say) this.say(o.say); }
      else {
        const brain = await this.brains.current(); if (run !== this.run) return;
        if (!brain) { reply = 'I can do simple things on my own, but for that I need a brain. Open settings and connect Claude.'; this.say(reply); this.ui({ t: 'open', page: 'settings' }); }
        else {
          this.brains.freshen(brain); const u = ++this.utter; this.begin(u); const cut = new Sentences((s) => run === this.run && this.speak(u, s));
          reply = await brain.ask(text, { onDelta: (d) => { if (run !== this.run) return; this.ui({ t: 'reply', id: u, delta: d }); cut.push(d); }, onTool: (l) => run === this.run && this.step(l, 'done') });
          if (run !== this.run) return; cut.end(); this.finish(u); this.brains.used(brain);
        }
      }
    } catch (e) { if (run !== this.run) return; reply = String(e.message || e); this.log(`brain: ${reply}`); this.say(reply); }
    if (run !== this.run) return; this.busy = false; this.notes.log(text, reply, this.did); this.recent.push(`Owner: ${text.slice(0, 240)}\nYou: ${(reply || this.did.join('; ')).slice(0, 320)}`); this.recent = this.recent.slice(-3);
    this.ui({ t: 'idle-steps' }); if (!this.speaking) { if (this.cfg.get('followUp')) this.awake = Date.now() + 7000; this.rest(); }
  }
  step(label, state, id) { label = label.charAt(0).toUpperCase() + label.slice(1); if (state !== 'fail') { if (state === 'done' && !this.did.includes(label)) this.did.push(label); } this.ui({ t: 'step', id: id || label, label, state }); }

  /** Every tool call comes through here, whoever asked for it. */
  async useTool(name, args, scope, gone) {
    if (name === 'ask_owner') { const n = String(args.tool_name || '').replace(/^mcp__/, '').replace(/__/g, ': '), i = args.input || {}, what = scope === 'code' ? (i.description ? `${i.description} (command: ${String(i.command || '').slice(0, 200)})` : i.command ? `Run the command ${String(i.command).slice(0, 200)}` : `Use ${n}`) : `Use ${n}${Object.keys(i).length ? ': ' + JSON.stringify(i).slice(0, 220) : ''}`; const yes = await this.permission(what, scope === 'code' ? 'Claude, while coding' : '', gone); return JSON.stringify(yes ? { behavior: 'allow', updatedInput: i } : { behavior: 'deny', message: 'The owner said no.' }); }
    const tool = this.tools.get(name); if (!tool) throw new Error(`There is no tool called ${name}`);
    for (const k of tool.schema.required || []) if (args[k] === undefined) throw new Error(`Missing "${k}"`);
    if (this.halted && scope !== 'quick') throw new Error('The owner pressed stop. Do nothing more.');
    const label = tool.say(args), risk = await tool.risk(args);
    if (risk === 2 || (risk === 1 && this.cfg.get('control') !== 'free')) { if (!await this.permission(label, '', gone)) throw new Error('The owner said no to this. Do not try another way.'); }
    const id = ++this.toolN || (this.toolN = 1); this.step(label, 'run', id); if (!this.speaking) this.set('working'); this.emit('hands', true);
    try { const r = await tool.run(args); this.step(label, 'done', id); return r; }
    catch (e) { this.step(label, 'fail', id); this.log(`tool ${name}: ${e.message}`); throw e; }
    finally { this.emit('hands', false); if (this.busy && !this.speaking) this.set('thinking'); }
  }
  permission(what, by, gone) {
    const next = () => new Promise((ok) => {
      const q = { what, by, ok }; this.asking = q; this.set('asking', { what, by }); this.say(`${by ? 'A question from ' + by + '. ' : ''}Shall I? ${what.replace(/\(command: .*\)$/, '').slice(0, 180)}.`, true);
      q.timer = setTimeout(() => this.asking === q && this.answer(false), 120000); gone?.addEventListener('abort', () => this.asking === q && this.answer(false));
    });
    return (this.line = (this.line || Promise.resolve()).then(next, next));
  }
  answer(yes) { const q = this.asking; if (!q) return; clearTimeout(q.timer); this.asking = null; this.hush(); this.set(this.busy ? 'thinking' : 'idle'); this.ui({ t: 'answered', yes }); q.ok(yes); }

  stopAll(quietly) {
    this.run = null; this.busy = false; this.halted = true; clearTimeout(this.halt); this.halt = setTimeout(() => { this.halted = false; }, quietly ? 50 : 1500); this.pieces = []; clearTimeout(this.settle); this.awake = 0; if (this.asking) this.answer(false); this.hush(); this.brains.stop(); if (!quietly) { this.set('stopped'); setTimeout(() => this.state === 'stopped' && this.rest(), 1100); }
  }

  // ---- speaking -------------------------------------------------------------
  begin(u) { this.cur = { u, seq: 0, any: false }; this.lastSaid = ''; }
  speak(u, text) { const c = this.cur; if (!c || c.u !== u) return; const s = speakable(text); if (!s) return; c.any = true; this.lastSaid += ' ' + s; this.speaking = true; this.set(this.asking ? 'asking' : 'speaking', this.asking ? { what: this.asking.what, by: this.asking.by } : {}); this.voice({ t: 'say', id: u, seq: c.seq++, text: s, last: false }); }
  finish(u) { const c = this.cur; if (!c || c.u !== u) return; this.voice({ t: 'say', id: u, seq: c.seq++, text: '', last: true }); if (!c.any) this.onSpoken(u); }
  say(text, keep) { const u = ++this.utter; this.begin(u); if (!keep) this.ui({ t: 'reply', id: u, delta: text, whole: true }); const cut = new Sentences((s) => this.speak(u, s)); cut.push(text); cut.end(); this.finish(u); }
  hush() { this.speaking = false; this.cur = null; this.voice({ t: 'hush' }); this.ui({ t: 'hush' }); }
  onSpoken(u) { if (this.cur && this.cur.u !== u) return; this.speaking = false; if (this.asking) return; if (!this.busy && this.cfg.get('followUp') && this.did !== null) this.awake = Date.now() + 7000; this.rest(); }
}
module.exports = { Core };
