'use strict';
// His own brain. In order: what you taught him, what he learned by watching, what the
// network understands. Only when none of these is sure does the big brain get asked.
const path = require('path');
const { flat, isStop, yesNo } = require('../main/words'), lang = require('../lang');
const { Net } = require('./net'), { Memory, key } = require('./memory'), { School, sure, HOLD } = require('./school'), { clean } = require('./notebook'), plans = require('./plan');
const quick = require('../main/quick'), hand = require('../main/hand'), { findService } = require('../hands/services');
// What he may keep and repeat by himself. Nothing here sends, deletes, installs, types or clicks.
const SAFE = new Set(['open_app', 'open_website', 'open_file', 'window', 'sound', 'brightness', 'quick', 'brighter', 'open_settings']), KEEP_QUICK = new Set(['play', 'pause', 'next', 'previous', 'mute', 'unmute', 'show desktop', 'lock']);
const LOOK = new Set(['find_files', 'list_windows', 'wait', 'recall', 'timer']);   // harmless steps on the way there
// Sentences that mean something else each time are never learned by watching.
const FLEETING = /\b(it|this|that|these|those|them|here|there|yesterday|today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|latest|last|newest|recent|recently|first|second|third|previous|other|same|else|instead|another|random|some|any|current)\b/, ASKS = /^(what|who|whose|when|where|why|how|which|is|are|was|were|do|does|did|should|tell|explain|say|read|describe|summari[sz]e|write|find|look|check)\b/;
const TEACH = /^(?:(?:from now on|okay|ok|so|and|please|learn this|remember this|remember|listen)[,:]?\s+)*(?:that\s+)?(?:when(?:ever)?|if|every time|each time|any ?time)\s+i\s+(?:say|tell you|ask(?: you)? for)\s*[,:]?\s*(.+)$/i;
const VERBS = /\s+(?=(?:then |please |you |i mean |it means |that means |do |open|start|launch|close|quit|set|turn|put|play|pause|mute|unmute|search|show|lock|bring|go to|switch|minimi[sz]e|maximi[sz]e|dim|resume)\b)/gi;
const WRONG = /^(?:(?:no|nope|sorry|wait|hey)[, ]+)*(?:that(?:'s| is| was)? (?:not (?:what|it|right|the)|wrong)|that's not|not that(?: one)?|wrong(?: one)?|not what i|i (?:meant|said)|you got (?:it|that) wrong|this is (?:wrong|not))/i;
const ORDER = /^(?:then |also |please |now )*(open|close|start|play|find|look|search|write|send|read|tell|make|create|build|reply|answer|show|delete|move|copy|rename|type|click|press|add|put|set|turn|book|call|check|save|download|install|remind|go|scroll|take|translate|summari[sz]e|explain|change|fix|do)\b/i;
// Only a reason for the order, nothing to do: "Fire up Steam, it's game night".
const CHAT = /^(it's|it is|i'm|i am|we're|we are|because|'?cause|since|that's|there's|thanks|before|my \w+ (is|are)) /i, WISH = /\b(looking for|need|want|trying|going to|have to)\b/i;
// "Discord, start it": the name first, then what to do with it.
const NAME_FIRST = /^(.{2,40}?),\s+(open|start|launch|run|fire|bring|pull|boot|close|shut|quit|kill|minimi[sz]e|maximi[sz]e)\s+(?:it|that|this|her|him)\b(.*)$/i;
// Steps that only look, and change nothing.
const GLANCE = new Set(['list_windows', 'wait', 'recall', 'read_window', 'read_screen', 'look_at_screen', 'move_mouse', 'system_status', 'find_files', 'read_file']);
const SPLIT = /\s*,?\s+(?:and then|then|and also|and)\s+|\s*,\s+/i;

class Mind {
  constructor({ dir, file, hands, tools, services, log = () => {}, on = () => true, setLearn = () => {} }) { this.setLearn = setLearn; this.hands = hands; this.services = services; this.net = new Net(dir, log); this.memory = new Memory(file); this.on = on; this.log = log; this.plan = plans.make({ hands, tools, services, memory: this.memory, project: (n) => this.notebook?.project(n) }); this.tools = tools; this.last = null; this.school = new School({ brain: dir, dir: path.dirname(file), net: this.net, log }); }
  async start() { const ok = await this.net.start(); if (ok) for (const x of this.memory.learned) await this.keepVec(x.said); return ok; }
  async keepVec(said) { const r = await this.net.read(said); if (r) this.memory.vecs.set(said, r.vec); }
  stop() { this.memory.write(); this.school.stop(); this.net.stop(); }
  /** His network, with what training on your own words added to it. */
  async read(text) { return this.school.adjust(await this.net.read(text)); }

  // ---- understanding ------------------------------------------------------------------
  async understand(text) {
    if (this.memory.isWrong(text)) return null; const job = await this.notebook?.order(text); if (job) return job; const first = NAME_FIRST.exec(text.trim()); if (first && this.words(first[1]) <= 3 && await this.plan.find(first[1])) text = `${first[2]} ${first[1]}${first[3]}`;
    const r = await this.read(text); if (!r) return null; const parts = text.replace(/[.!?\s]+$/, '').replace(/^((please|okay|ok|hey|hi|hello|yo|oh|man|so|well|now|no|yes|yeah|alright|right|sorry|wait|actually)\s*,\s*)+/i, '').split(SPLIT).filter((x) => /[\p{L}\p{N}]/u.test(x));
    const whole = async () => sure(r) && this.words(text) <= 16 ? this.plan.one(text, r).then((p) => p && { ...p, intent: r.intent }) : null;
    if (parts.length > 1 && parts.length <= 5) {
      const out = [], kinds = new Set(); let before = null, all = true;
      for (const p of parts) {
        if (out.length && CHAT.test(p) && !WISH.test(p) && this.words(p) <= 8) continue;
        if (/^(please|thanks|thank you|okay|now|jarvis|sir|man|bro|quickly|will you|would you)$/i.test(p.trim())) continue;
        const job = await this.notebook?.order(p); if (job) { out.push(job); kinds.add('project'); before = null; continue; } let x = await this.read(p), did = null;
        // "Open Spotify and Chrome": the second part takes the verb of the first.
        if (before && ['open', 'close', 'focus', 'minimize'].includes(before.intent) && this.words(p) <= 4 && await this.plan.find(p)) x = { ...x, intent: before.intent, sure: 1, not: 0, slots: { target: p } };
        // "I am done with Photoshop, shut it": the same thing said twice is done once.
        if (before && x?.intent === before.intent && sure(x) && (!Object.keys(x.slots).length || /^(it|this|that|them)$/.test(flat(x.slots.target || '')))) continue;
        kinds.add((x && sure(x)) || (r.intent === 'close' && /^(close|shut|quit|kill|end) (it|this|that)\b/i.test(p)) ? (x && sure(x) ? x.intent : 'close') : CHAT.test(p) && !WISH.test(p) ? 'talk' : ORDER.test(p) ? 'unclear' : 'more'); if (x && sure(x, true) && !['thanks', 'greet'].includes(x.intent)) did = await this.plan.one(p, x); if (!did) { all = false; continue; } did.intent = x.intent; out.push(did); before = x;
      }
      if (all && out.length) return out.length === 1 ? out[0] : { steps: out.flatMap((x) => [...x.steps, ...(x.steps.length ? [] : [['say', x.say]])]), several: true };
      // "Start a timer, fifteen minutes" is one wish. Two different ones, of which one is unclear, are for the big brain.
      const whom = ['open', 'close', 'focus', 'minimize', 'maximize'].includes(r.intent), one = r.sure >= .85 && parts.filter((p) => ORDER.test(p)).length < 2;
      return r.intent === 'search' || (!/\b(and|then)\b/i.test(text) && [...kinds].every((k) => k === r.intent || k === 'talk' || (!whom && (k === 'more' || (k === 'unclear' && one))))) ? whole() : null;
    }
    return whole();
  }
  words(t) { return flat(t).split(' ').length; }
  async recall(text) { const x = this.memory.exact(text) || (this.memory.isWrong(text) ? null : this.memory.near(text, (await this.net.read(text))?.vec)); return x ? { steps: x.do, learned: x } : null; }
  /** Is this whole, and would he know at once what to do? Then there is no need to wait for more. */
  async peek(text) { if (hand(text, (n) => findService(this.services() || [], n), this.hands) && !/^(type|write|dictate|play)\b/i.test(text.trim())) return true; if (!this.net.ready) return false; if (this.memory.exact(text)) return true; return !!await this.understand(text).catch(() => null); }

  // ---- doing --------------------------------------------------------------------------
  /** Does the steps. Returns what to say, or null when it did not work and the big brain should try. */
  async act(p, { call, ctx, alive = () => true }) {
    let out = null; const says = [];
    try {
      for (const [name, a] of p.steps) {
        if (!alive()) return null;
        if (name === 'quick') { const r = await quick(a, ctx); if (r === null) throw new Error('unknown'); out = typeof r === 'string' ? { say: r } : r; if (p.several && out.say && /^(It is|\d|Processor|This computer)/.test(out.say)) says.push(out.say); }
        else if (name === 'say') says.push(a); else if (name === 'brighter') { const now = +(/\d+/.exec(String(await call('brightness', {}))) || [50])[0]; await call('brightness', { level: Math.max(1, Math.min(100, now + a)) }); }
        else if (name === 'timers') { const l = await call('timer', { action: 'list' }), m = (x) => x < 1 ? 'less than a minute' : `${Math.round(x)} minute${Math.round(x) === 1 ? '' : 's'}`; says.push(l.length ? l.map((x) => `${m(x.minutes_left)} left${x.label !== 'timer' ? ` for ${x.label}` : ''}`).join(', and ').replace(/^./, (c) => c.toUpperCase()) + '.' : 'No timer is running.'); }
        else { const r = await call(name, a); if ((name === 'project' || name === 'play') && r?.say) says.push(r.say); }
      }
    } catch (e) {
      if (/owner said no/i.test(e.message)) return { say: 'Very well, I will leave it.' }; if (/pressed stop/i.test(e.message)) return null;
      this.log(`own brain: ${e.message}`); if (p.learned && p.learned.from !== 'you') this.memory.drop(p.learned.said); return null;
    }
    if (p.learned) this.memory.used(p.learned); if (says.length) return { say: says.join(' ') }; if (p.say) return { say: p.say };
    if (out && p.steps.length === 1) return out; return { say: p.opens ? ['Opening it.', 'Right away.', 'There you go.'][Math.floor(Math.random() * 3)] : ['Done.', 'Right away.', 'Very good.'][Math.floor(Math.random() * 3)] };
  }

  // ---- learning -----------------------------------------------------------------------
  keep(steps, from) { return steps.length && steps.length <= 6 && steps.every(([n, a]) => (n === 'project' && from === 'you' && a.action === 'start') || SAFE.has(n) && (n !== 'quick' || KEEP_QUICK.has(a)) && (n !== 'window' || a.action !== 'close' || a.name)); }
  tell(steps) { return steps.map(([n, a]) => n === 'quick' ? { play: 'play the music', pause: 'pause the music', next: 'skip the song', previous: 'go back a song', mute: 'mute the sound', unmute: 'turn the sound on', 'show desktop': 'show the desktop', lock: 'lock the computer' }[a] || a : n === 'brighter' ? (a > 0 ? 'make the screen brighter' : 'dim the screen') : n === 'sound' && a.volume !== undefined ? `set the volume to ${a.volume}` : n === 'brightness' ? `set the brightness to ${a.level}` : (n === 'project' ? `start the project ${String(a.name).replace(/-/g, ' ')}` : this.tools.get(n)?.say(a) || n).replace(/^./, (c) => c.toLowerCase())).join(', ').replace(/, ([^,]*)$/, ' and $1'); }
  async learn(said, steps, from) { said = said.trim().replace(/^["'\u201c\u2018]+|["'\u201d\u2019.,!?;:]+$/g, '').trim(); if (key(said).length < 3 || said.length > 90 || isStop(said) || yesNo(said) !== null && this.words(said) === 1 || !this.keep(steps, from)) return false; this.memory.add({ said, steps, from }); await this.keepVec(this.memory.learned.at(-1).said); return true; }
  /** "When I say movie night, open Netflix and set the volume to 40." */
  async taught(text) {
    const L = lang.now(), m = TEACH.exec(text.trim()); if (L && !m) return this.taughtIn(L, text.trim()); if (!m) return null; const rest = m[1], cuts = []; const quoted = /^["\u201c'\u2018](.+?)["\u201d'\u2019][,.]?\s+(.+)$/.exec(rest); if (quoted) cuts.push([quoted[1], quoted[2]]);
    for (const c of rest.matchAll(/,\s+/g)) cuts.push([rest.slice(0, c.index), rest.slice(c.index + c[0].length)]); for (const c of rest.matchAll(VERBS)) cuts.push([rest.slice(0, c.index), rest.slice(c.index + c[0].length)]);
    for (let [phrase, what] of cuts) {
      phrase = phrase.replace(/[,\s]+$/, ''); if (!phrase) continue; what = what.replace(/^(?:(?:then|please|you should|you must|you have to|you|i want you to|do this)[,:]?\s+)+/i, ''); const mean = /^(?:i mean|it means|that means|it is|it's)\s+(.+)$/i.exec(what);
      if (mean) { const f = await this.plan.find(mean[1].replace(/[.!?]+$/, '')); if (f) { this.memory.names[flat(phrase)] = f.name; await this.learn(phrase, [f.step], 'you'); this.memory.save(); return { say: `Learned. ${phrase.replace(/^./, (c) => c.toUpperCase())} means ${f.name}.` }; } continue; }
      if (!/^(open|start|launch|close|quit|set|turn|put|play|pause|mute|unmute|search|show|lock|bring|go to|switch|minimi[sz]e|maximi[sz]e|dim|resume|do|make|run|raise|lower|skip|stop|look)\b/i.test(what)) continue;
      // This is where the order starts. If he cannot do all of it, the big brain gets the whole sentence.
      const p = await this.understand(what); if (p && await this.learn(phrase, p.steps, 'you')) return { say: `Learned. When you say ${phrase}, I ${this.tell(p.steps)}.`, fresh: true }; return null;
    }
    return null;
  }
  /** "Quando dico serata film, apri Netflix e metti il volume a 40": each part of the order in English, and then the same. */
  async taughtIn(L, text) {
    const m = L.taught[0].exec(text); if (!m) return null;
    for (const c of m[1].matchAll(L.taught[1])) {
      const phrase = m[1].slice(0, c.index).replace(/^["'\u201c\u2018]+|["'\u201d\u2019,\s]+$/g, ''), rest = m[1].slice(c.index + c[0].length).replace(/[.!?\s]+$/, ''); if (!phrase || !rest) continue;
      const one = lang.hear(rest), bits = one ? [one] : rest.split(/\s*,\s*|\s+(?:e|poi|e poi|dhe|pastaj|dhe pastaj)\s+/).map((x) => lang.hear(x)); if (bits.some((x) => !x)) continue;
      const p = await this.understand(bits.join(' and ')); if (p && await this.learn(phrase, p.steps, 'you')) return { say: `Learned. When you say ${phrase}, I ${this.tell(p.steps)}.`, fresh: true };
    }
    return null;
  }
  /** Things you say about the learning itself. */
  async command(text, act) {
    const t = flat(text); let m; const l = await this.taught(text); if (l) return l;
    if ((m = /^(?:turn |switch )?(?:the )?learning mode (on|off)$|^(?:turn|switch) (on|off) (?:the )?learning(?: mode)?$|^(start|stop) learning$/.exec(t))) { const yes = /^(on|start)$/.test(m[1] || m[2] || m[3]); const too = this.setLearn(yes); return { say: yes ? `Learning mode is on. I take notes and train on what you say.${too ? ' It needs the history, so I switched that on as well.' : ''}` : 'Learning mode is off. I keep what I know, and write nothing new down.' }; }
    if (/^(train( yourself)?( now)?|(start|do) (your |the )?training( now)?|go to (night )?school)$/.test(t)) { const s = this.school.view(); if (s.busy) return { say: 'I am already at it.' }; if (s.need) return { say: `I need about ${s.need} more simple request${s.need === 1 ? '' : 's'} from you first. They come by themselves when we talk.` }; this.school.train(); return { say: 'Training now. It takes about a minute, and you can go on talking to me.' }; }
    const st = this.memory.exact(text) ? null : this.study?.command(text); if (st) return this.lessonWith(st);
    const b = this.memory.exact(text) ? null : await this.notebook?.command(text); if (b?.steps) { const r = await act(b); if (r) return { how: 'notes', ...r }; } else if (b) return { how: 'notes', ...b };
    if (/^what (have|did) you (learn|learned|learnt)( so far| from me| about me| already)*$/.test(t)) { const n = this.memory.learned.length; return n ? { say: `${n} thing${n === 1 ? '' : 's'} so far. The list is on the screen.`, card: { title: 'What I learned from you', text: this.memory.learned.map((x) => `${x.said}: ${this.tell(x.do)}`).join('\n') } } : { say: 'Nothing yet. Tell me, for example: when I say movie night, open Netflix.' }; }
    if ((m = /^(?:forget|unlearn|delete|remove) (?:the |my )?(?:phrase |command |shortcut |routine |word )?(.+)$/.exec(t)) && this.memory.drop(m[1])) return { say: 'Forgotten.' };
    if (WRONG.test(text)) this.together?.complained(); const was = this.last; if (was && Date.now() - was.at < 25000 && (WRONG.test(text) || (/^(no|nope|wrong)$/.test(t) && was.did && Date.now() - was.at < 12000))) {
      this.last = null; this.memory.mark(was.text); this.lesson(was.text, 'other', 'fixed'); this.fix = { text: was.text, at: Date.now() }; const meant = /\bi (?:meant|said)\s+(.+?)[.!?]*$/i.exec(text)?.[1] || /^(?:no|nope)[, ]+not that(?: one)?[, ]+(.+?)[.!?]*$/i.exec(text)?.[1];
      if (!meant) return { say: 'Sorry. What did you mean?' }; const f = was.opens ? await this.plan.find(meant) : null, p = f ? { steps: [f.step], opens: f.name } : await this.understand(meant); if (!p) return { ask: true, note: `"${was.text}" was understood wrongly just before. The owner now explains what was meant.` };
      const r = await act(p); if (r) { await this.learn(was.text, p.steps, 'you'); if (p.intent || f) this.lesson(was.text, p.intent || 'open', 'fixed'); this.fix = null; } return r || { ask: true };
    }
    return null;
  }
  /** "Learn from Claude how to ...": starts the lesson and opens the talk on the screen. */
  lessonWith({ stop, topic, who }) {
    const S = this.study; if (stop) return { say: S.stop() ? 'I stopped the lesson.' : 'I am not studying right now.' }; if (!this.on()) return { say: 'Learning mode is off. Switch it on first, then I can keep what I learn.' }; if (S.busy) return { say: `I am still talking with ${S.talk.who}.`, open: 'study' };
    const next = topic ? { topic } : S.pick(), id = S.who(/./.test(topic || '') ? undefined : next?.area, who); if (!next) return { say: 'I have been through my whole list. Tell me what you want me to learn.' }; if (!id) return { say: `For that I need ${who === 'claude' ? 'Claude' : who === 'chatgpt' ? 'ChatGPT' : 'Claude or ChatGPT'}. Connect it in settings.` };
    S.start({ topic, who, said: !!topic }).catch((e) => this.log(`study: ${e.message}`)); return { say: `I am asking ${S.talk?.who || 'them'} now. You can watch us talk.`, open: 'study' };
  }
  /** After a turn of his own: remembered for a moment, in case you say it was wrong. */
  done(text, p) { this.last = { text, at: Date.now(), opens: p.opens, did: p.steps.length > 0 }; if (p.intent && !p.several && !p.learned) this.lesson(text, p.intent, 'did'); this.settleFix(p.steps); }
  settleFix(steps) { const f = this.fix; this.fix = null; if (f && Date.now() - f.at < 90000 && this.keep(steps)) { this.learn(f.text, steps, 'you'); this.meant(f.text, steps.map(([name, args]) => ({ name, args, ok: true }))).then((k) => k && k !== 'other' && this.lesson(f.text, k, 'fixed')).catch(() => {}); } }
  /** Keeps a sentence to train with later. Nothing that looks like a password or a key. */
  lesson(text, intent, how) { return this.on() && clean(text) === text && this.school.note(text, intent, how); }
  /** Which of his own kinds of request this was, judged by what was done for it. "other" is work for the big brain, null means it teaches nothing. */
  async meant(text, trace) {
    if (trace.some((x) => !x.ok)) return null; const looks = (x) => GLANCE.has(x.name) || (['sound', 'brightness'].includes(x.name) && !Object.keys(x.args || {}).length), acts = trace.filter((x) => !looks(x)), before = trace.find((x) => x.got && looks(x))?.got;
    if (!acts.length) return 'other'; if (acts.length > 1) return acts.every((x) => SAFE.has(x.name)) ? null : 'other'; const { name, args: a } = acts[0], way = (n, was, up, down, set) => new RegExp(`\\b${n}\\b`).test(text) ? set : was === undefined || was === n ? null : n > was ? up : down;
    const kind = { open_app: () => a.query ? 'search' : 'open', open_website: () => 'open', open_file: () => 'open', window: () => ({ focus: 'focus', minimize: 'minimize', maximize: 'maximize', left: 'snap_left', right: 'snap_right', show_desktop: 'show_desktop' })[a.action] || null, timer: () => ({ set: 'timer_set', list: 'timer_list' })[a.action] || null, weather: () => 'weather', power: () => null, project: () => null, quick: () => ({ play: 'media_play', pause: 'media_pause', next: 'media_next', previous: 'media_prev', mute: 'mute', unmute: 'unmute', 'show desktop': 'show_desktop' })[a] || null,
      sound: () => a.media ? ({ play: 'media_play', pause: 'media_pause', stop: 'media_pause', next: 'media_next', previous: 'media_prev' })[a.media] || null : a.mute !== undefined ? (a.mute ? 'mute' : 'unmute') : a.volume !== undefined ? way(a.volume, before?.level, 'volume_up', 'volume_down', 'volume_set') : a.change ? (a.change > 0 ? 'volume_up' : 'volume_down') : null, brightness: () => way(a.level, +(/\d+/.exec(String(before)) || [])[0] || undefined, 'bright_up', 'bright_down', 'bright_set') }[name]; if (!kind) return 'other'; const k = kind(); if (!k || HOLD.includes(k)) return null;
    // It only counts when he would have done the very same thing himself.
    const r = await this.net.read(text), p = r && await this.plan.one(text, { ...r, intent: k, sure: 1, not: 0, mine: true }), [n, b] = p?.steps[0] || []; if (!p) return null;
    if (k === 'open') { if (n === name && flat(b.name || b.url || b.path || '') === flat(a.name || a.url || a.path || '')) return k; const f = name === 'open_app' ? await this.plan.find(a.name) : null, host = name === 'open_website' ? flat(a.url).replace(/ /g, '') : ''; return (f && f.name === p.opens) || (host && host.includes(flat(p.opens).replace(/ /g, ''))) ? k : null; }
    if (k === 'search') { const x = flat(a.query), y = flat(b.query || ''); return x === y || (y.length > 3 && x.includes(y)) ? k : null; } if (k === 'timer_set') return b.minutes === a.minutes && b.at === a.at ? k : null; return k;
  }
  /** Watches how the big brain solved something simple, so next time he does it himself. */
  async watch(text, trace, reply) {
    if (!this.on()) return false; this.meant(text, trace).then(async (k) => { if (k && (k !== 'other' || !sure(await this.net.read(text) || { intent: 'other' }))) this.lesson(text, k, 'brain'); }).catch((e) => this.log(`lesson: ${e.message}`)); const steps = trace.filter((x) => !LOOK.has(x.name)).map((x) => [x.name, x.args]); if (trace.some((x) => !x.ok) || !steps.every(([n]) => SAFE.has(n)) || !steps.length || steps.length > 4 || steps.some(([n, a]) => (n === 'sound' && (a.change !== undefined || !Object.keys(a).length)) || (n === 'brightness' && a.level === undefined) || (n === 'open_app' && a.query && !flat(text).includes(flat(a.query))))) { this.fix = null; return false; }
    this.settleFix(steps); const t = flat(text); if (this.words(text) > 12 || FLEETING.test(key(text)) || ASKS.test(key(text)) || /\?/.test(reply || '') || (reply || '').length > 160) return false; return this.learn(text, steps, 'watching');
  }
}
module.exports = { Mind, SAFE, sure };
