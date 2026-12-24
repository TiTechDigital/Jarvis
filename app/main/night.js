'use strict';
// The night shift. You give him a big job in the evening. He asks what he has to know while you are still there, works when you
// have gone, quietly, and in the morning he tells you what is done and what he needs from you. Nobody can say yes at night,
// so whatever needs a yes waits, and he goes on with the rest.
const fs = require('fs'), path = require('path'), { flat } = require('./words');
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], word = (n) => WORD[n] || String(n), nap = (ms) => new Promise((k) => setTimeout(k, ms)), MOST = 6;
const line = (s, n = 200) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }, low = (s) => s.replace(/^(?!I\b)[A-Z](?![A-Z])/, (c) => c.toLowerCase()), and = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
const NOTE = 'This is a job for the night shift. The owner gave it to you before and is asleep now: nobody hears you, sees the screen or can say yes. Do the whole job with what you have. Where something is open, choose what makes most sense and name your choice. Steps that need a yes wait until the morning, so go on with everything that works without them, and do not look for a way around. Play nothing, start no mission, close what you opened. Files you make go into the documents folder. End with a report of at most four sentences: what is done, where it is, and what the owner still has to decide.';
// "Tonight" alone is not enough: "what is on tonight" and "play a film tonight" are for now, and "open Gmail tonight at 8" is a wake-up.
const SURE = "(?:(?:over|during|in|through|by) ?(?:the )?night|overnight|while (?:i am|i'm|im|i) (?:asleep|sleeping|sleep|in bed)|(?:for|in|on|as) (?:the|a|your) night ?shift)", WORK = /^(?:build|create|make|develop|code|program|design|write|work on|go on with|continue|carry on with|research|find out|look into|prepare|sort|tidy|clean up|organi[sz]e|finish|translate|summari[sz]e|compare|collect|go through|check|test|improve|fix|update|draw up|plan|put together|rename|convert|transcribe)\b/;
const NOW = /^(?:what|who|when|where|which|how|why|is|are|will|does|do i|can i|play|remind|wake|call|set)\b/, CLOCK = /\b(?:at|by|before|after) \d|\bat (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|midnight)\b/;

class Night {
  /** core, missions(), store, idle() seconds, plugged(), working() while Claude codes, wake(at or null) so that the computer is up in time, stay(on) keeps it awake, reach() the phone is connected, front() shows his window. */
  constructor(x) {
    Object.assign(this, { now: () => Date.now(), log() {}, ui() {}, stay() {}, wake: async () => {}, plugged: async () => true, working: () => false, reach: () => false, idle: () => 0, calm: () => true, morning: () => false, front() {}, step: 15000 }, x);
    this.file = path.join(this.dir, 'night.json'); this.on = null; this.cur = null; this.d = { jobs: [], last: null }; try { const d = JSON.parse(fs.readFileSync(this.file, 'utf8')); if (Array.isArray(d.jobs)) this.d = d; } catch {}
    // Closed or without power in the middle of the night: what was begun is told, and stays open.
    if (this.d.last && !this.d.last.to) { this.d.last.to = this.d.last.seen || this.now(); for (const j of this.d.last.jobs) if (j.state === 'run') Object.assign(j, { state: 'open', why: 'The computer or I was closed in the middle of it.' }); }
  }
  save() { try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d, null, 1)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { this.log(`night: ${e.message}`); } this.ui({ t: 'night', ...this.view() }); }
  view() { const { jobs, last } = this.d; return { on: !!this.on, from: this.at('nightFrom', '23:00'), to: this.at('nightTo', '07:00'), jobs: jobs.map((j) => ({ ...j })), last }; }
  at(k, other) { const t = String(this.store.get(k) || ''); return /^\d\d:\d\d$/.test(t) ? t : other; }
  /** Is it night, and when does this one end? */
  hours(t = this.now()) {
    const d = new Date(t), min = (s) => +s.slice(0, 2) * 60 + +s.slice(3), a = min(this.at('nightFrom', '23:00')), b = min(this.at('nightTo', '07:00')), n = d.getHours() * 60 + d.getMinutes(), night = a < b ? n >= a && n < b : n >= a || n < b;
    const end = new Date(t); end.setHours(Math.floor(b / 60), b % 60, 0, 0); if (+end <= t) end.setDate(end.getDate() + 1); const from = new Date(t); from.setHours(Math.floor(a / 60), a % 60, 0, 0); if (+from <= t) from.setDate(from.getDate() + 1); return { night, end: +end, from: +from };
  }
  /** You are here: you touched the computer or spoke to him a moment ago. */
  near() { return this.idle() < 120 || this.now() - (this.core.usedAt || 0) < 150000; }
  /** At night he says nothing aloud, unless you are here. */
  silent() { return !!this.on && (!!this.core.run?.night && this.core.busy || !this.near()); }
  /** Nobody can answer, not even on the phone. */
  alone() { return this.silent() && !this.reach(); }

  // ---- in the evening --------------------------------------------------------------------------
  /** A job for tonight. Something big gets its plan and its question now, while you are here. */
  async add(wish) {
    wish = String(wish || '').trim().replace(/[.!\s]+$/, '').slice(0, 4000); if (wish.length < 6) return { say: 'What shall I do tonight? Tell me in one or two sentences.' }; const M = this.missions(), { jobs } = this.d; if (jobs.length >= MOST) return { say: `I have ${word(MOST)} jobs for tonight already. That is enough for one night.` };
    if (!this.core.brains?.pick?.() && !M.can()) return { say: 'For that I need a brain. Connect Claude in settings, then tell me again.', open: 'settings' };
    const go = /^(?:go on|carry on|continue|work|finish)(?: with| on| working on)? (?:the |my |our )?(?:mission|plan|it)$/.test(flat(wish)), big = !go && M.isWish(wish), had = M.on; if (go && !had) return { say: 'There is no mission to go on with.' };
    const j = { id: this.now().toString(36) + Math.random().toString(36).slice(2, 5), wish, title: go ? had.title : line(wish.replace(/^./, (c) => c.toUpperCase()), 70), kind: go || big ? 'mission' : 'task', state: 'waiting', at: this.now(), ...(go ? { mission: had.id } : {}) }; jobs.push(j);
    let r; if (big && !had) { r = M.start(wish, { night: true }); j.mission = M.on?.id; if (!j.mission) { jobs.pop(); return r; } } this.save(); this.wake(this.hours().night ? null : this.hours().from).catch((e) => this.log(`night: ${e.message}`)); const bat = await this.plugged().catch(() => true);
    return r ? { say: 'I am making the plan now, so that I can ask you what I have to know.', mission: true } : { say: `Good. I do that tonight, ${jobs.length > 1 ? `with the other ${jobs.length === 2 ? 'job' : 'jobs'}, ` : ''}as soon as you are away.${this.hint(bat)}` };
  }
  hint(plugged) { return `${plugged ? '' : ' Put the computer on its charger.'}${this.store.get('nightTold') ? '' : (this.store.set({ nightTold: true }), ' Leave the computer switched on, and a laptop open.')}`; }
  /** The plan of a mission is ready and you said yes or no to doing it tonight. */
  planned(m, yes) { const j = this.d.jobs.find((x) => x.mission === m.id); if (!j) return ''; if (!yes) this.d.jobs = this.d.jobs.filter((x) => x !== j); else { j.title = m.title; j.ready = true; this.d.accept = m.accept === true; } this.save(); return yes ? `Good. I do that tonight, as soon as you are away.${this.hint(true)}` : 'Very well, I leave it.'; }
  drop(id) { const j = this.d.jobs.find((x) => x.id === id); if (!j) return false; this.d.jobs = this.d.jobs.filter((x) => x !== j); if (!this.d.jobs.length && !this.on) this.wake(null).catch(() => {}); this.save(); return true; }

  // ---- at night --------------------------------------------------------------------------------
  /** Every half minute. */
  tick() {
    const { last, jobs } = this.d; if (this.on) { if (last) last.seen = this.now(); return; } if (jobs.some((j) => j.state === 'waiting') && this.hours().night) return void this.begin();
    if (last?.to && !last.told && !this.hours().night && this.near() && this.calm() && !this.morning() && !this.telling) this.tell();
  }
  async begin(asked) {
    if (this.on) return; const jobs = () => this.d.jobs.filter((j) => j.state === 'waiting'), h = this.hours(), on = this.on = { from: this.now(), asked: !!asked, end: h.night || h.end - this.now() > 8 * 3600e3 ? h.end : this.now() + 10 * 3600e3 }; let begun = false, late = '';
    try {
      while (this.on === on && jobs().length) {
        if (this.now() >= on.end) { late = 'The night was over before I got to it.'; break; }
        if (this.core.busy || this.core.asking || this.core.speaking || this.core.guide || this.near() || (!on.asked && this.idle() < 600 && !begun)) { await nap(this.step); continue; }
        if (!await this.plugged().catch(() => true)) { late = 'The computer was not on its charger.'; if (this.now() - on.from > 3600e3) break; await nap(this.step * 4); continue; } late = '';
        if (!begun) { begun = true; const old = this.d.last; this.d.last = { from: this.now(), to: 0, told: false, jobs: [], before: old && !old.told ? old.jobs.flatMap((j) => j.needs || []).length : 0 }; this.stay(true); }
        const j = jobs()[0]; j.why = ''; j.state = 'run'; j.from = this.now(); j.needs = []; j.said = []; this.cur = j; this.d.last.jobs.push(j); this.save();
        try { await (j.kind === 'mission' ? this.mission(j, on) : this.task(j, on)); } catch (e) { this.log(`night: ${e.message}`); j.state = 'open'; j.why = line(e.message); }
        j.to = this.now(); this.cur = null; if (j.state === 'waiting') { this.d.last.jobs.pop(); if ((j.tries = (j.tries || 0) + 1) < 4) { this.save(); await nap(this.step); continue; } j.state = 'open'; j.why = 'Something else came in between every time.'; this.d.last.jobs.push(j); } this.d.jobs = this.d.jobs.filter((x) => x !== j); this.save();
      }
    } finally {
      if (this.on === on) this.on = null; this.stay(false); if (late) { for (const j of jobs()) j.why = late; if (!begun && (!this.d.last || this.d.last.told)) this.d.last = { from: on.from, to: this.now(), told: false, jobs: [] }; } if (this.d.last && !this.d.last.to) this.d.last.to = this.now(); this.save(); this.log(`night shift over: ${this.d.last?.jobs.length || 0} job(s)`);
    }
  }
  async task(j, on) {
    const t0 = this.now(), text = await this.core.take(j.wish, { by: 'night', night: NOTE }); if (this.on !== on) { j.state = 'open'; j.why = 'You stopped me.'; return; } if (text === undefined) { j.state = 'waiting'; return; }   // you came in between
    // Something for Claude to build goes on by itself after the answer.
    while (this.on === on && this.working() && this.now() - t0 < 3 * 3600e3) await nap(this.step); j.text = line([text, ...j.said].filter(Boolean).join(' '), 1500); j.state = this.core.failed ? 'open' : 'done'; if (this.core.failed) j.why = line(text);
  }
  async mission(j, on) {
    const M = this.missions(); let m = M.list.find((x) => x.id === j.mission); if (!m) { if (M.on) { j.state = 'open'; j.why = `${M.on.title} was still open, and I can only do one mission at a time.`; return; } M.start(j.wish, { night: true }); m = M.on; if (!m) throw new Error('For a mission I need Claude. Connect it in settings.'); j.mission = m.id; await M.work; }
    if (['ready', 'paused'].includes(m.state)) M.go(m); const wait = () => ['run', 'planning'].includes(m.state) || (m.state === 'paused' && m.resumeAt && m.resumeAt < on.end);   // Claude's limit is over at some time, and then he goes on
    while (this.on === on && wait()) await nap(this.step); j.title = m.title; j.steps = [m.steps.filter((s) => s.state === 'done').length, m.steps.length]; for (const s of m.steps) if (s.note) j.needs.push({ what: `${s.title}: ${s.note}`, look: true }); if (this.on !== on && m.state === 'run') M.pause('You stopped the night shift.');
    if (m.state === 'done') { j.state = 'done'; j.text = m.steps.length > 1 ? `All ${word(m.steps.length)} steps are done, and I looked at the result.` : 'It is finished, and I looked at the result.'; j.minutes = Math.round((m.spent || 0) / 60000); } else { j.state = 'open'; j.why = line(m.why || 'It is not finished.'); }
  }
  /** A question that would need you. It waits for the morning. */
  need(what) { const j = this.cur; what = line(what, 260); if (j && !j.needs.some((n) => n.what === what)) { j.needs.push({ what }); this.save(); } this.log(`night: waits for the morning: ${what}`); return false; }
  /** What he would only offer. A job you gave him for the night may begin, and one open problem does not stop the rest. */
  offered(text, what) { if (/^Start the mission/.test(what)) return true; if (/, although: /.test(what)) return true; if (/^Accept harmless commands/.test(what)) return this.d.accept === true; if (/^Go on with /.test(what)) this.need(what); return null; }
  heard(text) { const j = this.cur; if (j && text && j.said.length < 12) j.said.push(line(text, 400)); }
  stop() { const on = !!this.on; this.on = null; if (on) { if (this.cur?.kind === 'mission') this.missions().pause('You stopped the night shift.'); else if (this.core.run?.night) this.core.stopAll(); } return on; }

  // ---- in the morning --------------------------------------------------------------------------
  words(n = this.d.last) {
    if (!n || (!n.jobs.length && !this.d.jobs.some((j) => j.why))) return ''; const done = n.jobs.filter((j) => j.state === 'done'), open = n.jobs.filter((j) => j.state !== 'done'), needs = n.jobs.flatMap((j) => j.needs || []).length, late = this.d.jobs.filter((j) => j.why), out = [];
    if (done.length) out.push(`While you slept I finished ${done.length === 1 ? `one job: ${line(done[0].title, 60)}` : `${word(done.length)} jobs: ${and(done.map((j) => line(j.title, 60)))}`}.`); if (open.length) out.push(`${open.length === 1 ? `${line(open[0].title, 60)} is not finished` : `${word(open.length).replace(/^./, (c) => c.toUpperCase())} jobs are not finished`}. ${open.length === 1 ? open[0].why || '' : ''}`.trim());
    if (late.length) out.push(`I did not get to ${late.length === 1 ? line(low(late[0].title), 60) : `${word(late.length)} jobs`}. ${late[0].why}`); if (needs) out.push(needs === 1 ? 'One thing needs you.' : `${word(needs).replace(/^./, (c) => c.toUpperCase())} things need you.`); return out.join(' ');
  }
  /** Once, when you are back. */
  async tell() {
    const n = this.d.last, s = this.words(n); if (!n?.to || n.told || this.telling) return false; this.telling = true; try { if (!s) { n.told = true; this.save(); return false; } await this.core.free(); const yes = await this.core.offer(`${s} Shall I show you?`, 'Show what happened in the night'); n.told = true; this.save(); if (yes) { this.front(); this.ui({ t: 'open', page: 'night' }); } return true; } finally { this.telling = false; }
  }
  /** What waited for you, and your answer. */
  async decide(id, i, yes) {
    const j = this.d.last?.jobs.find((x) => x.id === id), n = j?.needs?.[i]; if (!n) return false; j.needs.splice(i, 1); this.save(); if (!yes) return true; const M = this.missions(), m = M.list.find((x) => x.id === j.mission);
    if (m && m.state === 'paused' && M.on === m) { M.act('continue'); return true; } this.core.take(`Last night you worked on this: "${j.wish}". This was left for me: ${n.what} I say yes to it now. ${n.look ? 'Repair it.' : 'Do it, and finish what was open because of it.'}`); return true;
  }
  async show(id) { const j = this.d.last?.jobs.find((x) => x.id === id); if (!j) return; const m = this.missions().list.find((x) => x.id === j.mission); if (m) return void await this.missions().open(m, m.steps.some((s) => s.do === 'code' && s.state === 'done')); }

  tool() {
    return { name: 'night', hint: 'jobs for tonight, while the owner sleeps', description: 'The list of jobs you do at night while the owner sleeps. add: only when they ask you to do something tonight, overnight or while they sleep, with the whole job in "job", in their words and with every detail they gave. list: what is planned and what happened last night. cancel: take a job off the list, or all of them when "job" is empty.', schema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'cancel'] }, job: { type: 'string' } }, required: ['action'] },
      risk: () => 0, say: (a) => ({ add: 'Plan a job for tonight', list: 'Look at the night shift', cancel: 'Take a job off the list for tonight' })[a.action] || 'Look at the night shift',
      run: async (a) => {
        const { jobs } = this.d; if (a.action === 'add') { if (this.core.run?.night) throw new Error('This is a job for the night already. Do it now.'); return (await this.add(a.job)).say; }
        if (a.action === 'cancel') { const w = flat(a.job || ''), l = jobs.filter((j) => j.state === 'waiting' && (!w || flat(j.title).includes(w) || flat(j.wish).includes(w))); if (!l.length) return 'No such job is planned.'; l.forEach((j) => this.drop(j.id)); return `Taken off the list: ${l.map((j) => j.title).join(', ')}.`; }
        return [jobs.length ? `Planned for tonight: ${jobs.map((j) => j.title).join(', ')}.` : 'Nothing is planned for tonight.', this.words() && `Last night: ${this.words()}`, ...(this.d.last?.jobs || []).map((j) => `${j.title}: ${j.text || j.why || j.state}${j.needs?.length ? ` Waits for a yes: ${j.needs.map((n) => n.what).join('; ')}` : ''}`)].filter(Boolean).join('\n'); } };
  }
  command(text) {
    const said = String(text).trim().replace(/^\s*(?:(?:hey|ok|okay)[, ]+)?(?:ti ?)?jarvis[, ]+/i, '').replace(/[?.!\s]+$/, ''), t = flat(said).replace(/^(?:please|can you|could you|ok|okay|and|so) /, '').replace(/ please$/, '').trim(); let m; const { jobs, last } = this.d;
    if (/^(?:good night|goodnight|night|sleep well|i am going to (?:bed|sleep)|i'm going to (?:bed|sleep)|im going to (?:bed|sleep))$/.test(t)) { if (!jobs.length || this.on) return null; this.begin(true); return { say: `Good night. I begin now: ${jobs.length === 1 ? line(low(jobs[0].title), 80) : `${word(jobs.length)} jobs`}. In the morning I tell you how it went.` }; }
    if (/^(?:start|begin)(?: with)? (?:the |your )?night ?shift(?: now)?$/.test(t)) { if (!jobs.length) return this.core.run?.by === 'clock' ? { say: '', quiet: true } : { say: 'There is nothing to do tonight. Tell me, for example: tonight, build a website for my shop.' }; if (this.core.run?.by === 'clock') { this.begin(); return { say: '', quiet: true }; } this.begin(true); return { say: 'Good. I begin as soon as you leave the computer alone.' }; }
    if (/^(?:stop|end|cancel|abort)(?: the| your)? night ?shift$/.test(t)) { const was = this.stop(); if (/^cancel/.test(t) || !was) { const n = jobs.length; this.d.jobs = []; this.wake(null).catch(() => {}); this.save(); return { say: n || was ? 'The night shift is cancelled.' : 'Nothing is planned for tonight.' }; } return { say: 'The night shift is over. What is done stays.' }; }
    if (/^(?:what (?:did you do|have you done|happened|was) (?:last|over|during|in|through)(?: the)? ?night|what happened while i (?:slept|was asleep|was sleeping)|how was (?:the|your|last) night(?: ?shift)?|(?:show|open)(?: me)?(?: the| your)? night(?: ?shift| report)?|night report)$/.test(t)) { if (last) last.told = true; const s = this.words(); return { say: s || 'I had nothing to do last night.', ...(s || jobs.length ? { open: 'night' } : {}) }; }
    if (/^(?:what (?:do you do|will you do|are you doing|is planned|have you got|have you planned|are your jobs) (?:tonight|for tonight|for the night|over ?night)|(?:which|what) jobs (?:do you have|are there) (?:for )?tonight)$/.test(t)) return { say: jobs.length ? `Tonight I have ${jobs.length === 1 ? 'one job' : `${word(jobs.length)} jobs`}: ${and(jobs.map((j) => line(low(j.title), 60)))}.` : 'Nothing is planned for tonight.', ...(jobs.length ? { open: 'night' } : {}) };
    if ((m = new RegExp(`^night ?shift\\s*[:,.-]?\\s+(.{6,})$|^${SURE}[,:]?\\s+(.{6,})$|^(.{6,}?),?\\s+${SURE}$`, 'is').exec(said)) && !NOW.test(flat(m[1] || m[2] || m[3]))) return this.add(m[1] || m[2] || m[3]);
    if ((m = /^(?:tonight|this night)[,:]?\s+(?:please\s+|you\s+|can you\s+|i want you to\s+)?(.{6,})$|^(?:please\s+|can you\s+|i want you to\s+)?(.{6,}?),?\s+(?:tonight|this night)$/is.exec(said))) { const w = m[1] || m[2], f = flat(w); if (!CLOCK.test(f) && !NOW.test(f) && WORK.test(f)) return this.add(w); }
    return null;
  }
}
module.exports = { Night, NOTE };
