'use strict';
// Missions. You say what you want, one time. He makes a plan, asks the one thing he has to know, and then lets Claude build it
// step by step. After each step he looks at it himself: does the page open, are there errors, do the tests pass? None of that
// costs tokens. What is wrong goes back to Claude. He only comes to you for what really is your decision.
// A plan that worked is kept as a recipe, so the next job like it needs no planning.
const fs = require('fs'), path = require('path');
const { flat } = require('./words'), lang = require('../lang'), { line } = require('../mind/notebook');
const TRIES = 2, OPEN = ['planning', 'ready', 'run', 'paused'];
const SITE = 'website|web ?site|site|home ?page|landing ?page|web ?page|online ?(?:shop|store)|web ?shop|web ?store|portfolio|blog', THING = `${SITE}|web ?app|mobile app|app|application|game|dashboard|tool|program|browser extension|extension|plugin|bot|chat ?bot|crm|booking system|presentation|calculator|platform|software`;
const FEATURES = /\b(book(?:ing|ings)?|reserv\w*|pay(?:ment|ments)?|checkout|cart|log ?in|accounts?|sign ?up|gallery|blog|news(?:letter)?|menu|contact|forms?|maps?|chat\w*|search|admin|dashboard|languages?|multilingual|translat\w*|levels?|score|multiplayer|online|database|calendar|reviews?|video|3d|animation\w*|dark mode|products?|orders?|invoices?|upload|download|api|notifications?|statistics|charts?)\b/gi;
const type = (s) => { const t = flat(s), m = new RegExp(`\\b(${THING})s?\\b`).exec(t); return !m ? /\b(report|summary|comparison|research|article|essay)\b/.test(t) ? 'text' : '' : new RegExp(`^(?:${SITE})$`).test(m[1]) ? /shop|store/.test(m[1]) ? 'shop' : 'site' : /app|application|platform|software|crm|system/.test(m[1]) ? 'app' : m[1].replace(/^(?:browser )?extension|plugin$/, 'extension').replace(/^chat ?bot$/, 'bot'); };
const features = (s) => [...new Set((String(s).match(FEATURES) || []).map((x) => flat(x).replace(/ings?$|s$/, '')))];
const words = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} million` : n >= 1000 ? `${Math.round(n / 1000)} thousand` : String(n), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, and = (l) => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '';
/** When the plan's limit is over: "resets 3pm", "resets Dec 26 at 9:30 am". */
function resetAt(text, now = new Date()) {
  const m = /resets?\s+(?:on\s+|at\s+)?(?:([a-z]{3})[a-z]*\s+(\d{1,2})(?:,|\s+at)?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(String(text)); if (!m) return 0; let h = +m[3]; if (m[5]) h = h % 12 + (/pm/i.test(m[5]) ? 12 : 0); if (h > 23) return 0; const d = new Date(now); d.setHours(h, +(m[4] || 0), 0, 0);
  if (m[1]) { const k = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[1].toLowerCase()); if (k < 0) return 0; d.setMonth(k, +m[2]); if (d < now) d.setFullYear(d.getFullYear() + 1); } else if (d <= now) d.setDate(d.getDate() + 1); return +d + 60000;
}

/** What the planner is told. It only thinks, it has no hands. */
const planner = ({ name = 'Jarvis', system = '' }) => `You plan work for ${name}, an assistant on its owner's computer${system ? ` (${system})` : ''}. The owner says a wish, usually by voice. ${name} hands your steps one after the other to Claude Code, which builds them in one project folder, and checks after each one that it really works. You only plan or write text; you cannot touch the computer.
When you are asked for a plan, answer with one JSON object and nothing else. When you are asked to find something out or to write a text, answer with that text only, in plain Markdown, and say where facts come from. Never invent facts, prices, addresses or reviews.${lang.want('write "title", "question", "assume", the titles of the steps and every text the owner reads').replace(/^(?=.)/, '\n')}`;
const ASK = ({ wish, known, projects, example, today }) => `Make the plan for this wish: "${wish}"
${today ? `Today is ${today}.\n` : ''}${known.length ? `Known about the owner:\n${known.map((x) => `- ${x}`).join('\n')}\n` : ''}${projects.length ? `Projects that already exist: ${projects.join(', ')}. Use one of these names only if the wish is clearly about it.\n` : ''}${example ? `A plan that worked for something similar, as an example:\n${example}\n` : ''}
Answer with exactly this JSON:
{"title": "two to five words, no quotes in it", "project": "short-folder-name", "question": "the one short question whose answer would change the result most, or empty", "assume": "what you take if nobody answers", "brief": {"goal": "", "for": "", "look": "", "must": [""], "leave": [""], "done": ["things anybody can check by looking"]}, "steps": [{"title": "two to four words, sentence case", "do": "code or research or write", "task": "what exactly to do in this step"}]}
Rules:
- Two to six steps. As few as the wish needs. Each step ends with something that works and can be looked at. The first one already shows something.
- "code" is anything that makes or changes files. "research" finds facts on the web, only if they are needed. "write" makes a text the owner reads.
- Names, addresses, colours and other facts of this one wish belong only in "brief". Write each "task" so that it would also fit the next owner with a similar wish.
- Ask only if a wrong guess would spoil the result, and never about something that is said above. Most wishes need no question.
- Keep the language simple. No step for planning, for publishing or for asking the owner.`;
/** The first whole JSON object in an answer. */
function json(t) { t = String(t); for (let i = t.indexOf('{'); i >= 0; i = t.indexOf('{', i + 1)) { let deep = 0, str = false; for (let k = i; k < t.length; k++) { const c = t[k]; if (str) { if (c === '\\') k++; else if (c === '"') str = false; } else if (c === '"') str = true; else if (c === '{') deep++; else if (c === '}' && !--deep) { try { return JSON.parse(t.slice(i, k + 1)); } catch { break; } } } } return null; }
const list = (l, n = 10) => (Array.isArray(l) ? l : l ? [l] : []).map((x) => line(x, 300)).filter(Boolean).slice(0, n);
function readPlan(t) {
  const p = json(t); if (!p || !Array.isArray(p.steps)) return null; const b = p.brief || {}, steps = p.steps.filter((s) => s?.task && s.title).slice(0, 8).map((s) => ({ title: line(s.title, 60).replace(/[.]+$/, ''), do: ['research', 'write'].includes(s.do) ? s.do : 'code', task: String(s.task).slice(0, 2500) })); if (!steps.length || !p.title) return null;
  return { title: line(p.title, 60).replace(/["“”.]/g, ''), project: line(p.project || p.title, 60), question: line(p.question || '', 200), assume: line(p.assume || '', 200), brief: { goal: line(b.goal || '', 400), for: line(b.for || '', 200), look: line(b.look || '', 400), must: list(b.must), leave: list(b.leave), done: list(b.done) }, steps };
}

class Missions {
  /** think: a talk without hands. code: one coding job, answers when it is over. look: opens a page unseen. The rest comes from the main program. */
  constructor(x) {
    Object.assign(this, { now: () => Date.now(), log() {}, ui() {}, offer: async () => null, query: async () => null, say: async () => {}, stay() {}, done() {}, limit: () => 0, may: async () => false, accept: async () => false, projects: () => [], can: () => true, fresh: (n) => n, online: () => true, front() {}, note() {}, planned: () => '', open: async () => {} }, x);
    this.file = path.join(this.dir, 'missions.json'); this.list = []; try { this.list = (JSON.parse(fs.readFileSync(this.file, 'utf8')).list || []).filter((m) => m?.id && Array.isArray(m.steps)); } catch {}
    for (const m of this.list) { if (m.state === 'planning') m.state = 'stopped'; if (m.state === 'run') Object.assign(m, { state: 'paused', why: 'I was closed in the middle of it.', closed: true }); for (const s of m.steps) if (!['done', 'skip'].includes(s.state)) s.state = 'todo'; } this.shot = null;
  }
  save() { this.list = this.list.slice(-20); try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ list: this.list }, null, 1)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { this.log(`mission: ${e.message}`); } }
  /** The one he is on, or that waits for you. */
  get on() { return this.list.findLast((m) => OPEN.includes(m.state)) || null; }
  get busy() { return this.list.some((m) => ['planning', 'run'].includes(m.state)); }
  get last() { return this.on || this.list.at(-1) || null; }
  show(open) { this.save(); this.ui({ t: 'mission', ...this.view(), ...(open ? { open: true } : {}) }); }
  view() { const m = this.last; return { m: m && { id: m.id, title: m.title, wish: m.wish, state: m.state, why: m.why || '', from: m.from || '', at: m.at, tokens: m.tokens, minutes: this.minutes(m), limit: this.limit(), more: m.more || 1, order: m.order || '', brief: m.brief, question: m.question || '', now: m.now || '', dir: m.dir || '', resumeAt: m.resumeAt || 0, steps: m.steps.map((s) => ({ title: s.title, do: s.do, state: s.state, tries: s.tries || 0, note: s.note || '', problems: s.problems || [] })) } }; }
  minutes(m) { return Math.round(((m.spent || 0) + (m.state === 'run' && m.from0 ? this.now() - m.from0 : 0)) / 6000) / 10; }

  // ---- the plan ------------------------------------------------------------------------------
  /** Starts on a wish. Answers at once; the plan comes a moment later. */
  start(wish, { fresh = false, night = false } = {}) {
    wish = String(wish || '').trim().slice(0, 4000); if (!this.can()) return { say: 'For a mission I need Claude. Connect it in settings, then say it again.', open: 'settings' }; if (wish.length < 4) return { say: 'What shall I build? Tell me in one or two sentences.' }; const on = this.on;
    if (on && on.state !== 'ready') return { say: `I am still on ${on.title}. Say stop the mission first, or say add to the mission, and what.`, mission: true }; if (on) on.state = 'stopped';
    const m = { id: this.now().toString(36) + Math.random().toString(36).slice(2, 5), wish, title: 'Making the plan', state: 'planning', at: this.now(), tokens: 0, spent: 0, steps: [], brief: {}, ...(night ? { night } : {}) }; this.list.push(m); this.shot = null; this.show(true); this.work = this.prepare(m, fresh).catch((e) => { this.log(`mission: ${e.message}`); if (m.state !== 'planning') return; m.state = 'stopped'; m.why = e.message; this.show(); return this.say(`I could not make a plan. ${e.message}`); }); return { say: 'I am making the plan.', mission: true };
  }
  async prepare(m, fresh) {
    const near = fresh ? null : await this.recipe(m.wish), gone = () => m.state !== 'planning'; let p;
    if (near?.use) { const r = near.n, bare = (w) => { const n = this.name(w).replace(/ (?:website|shop|app|game)$/, ''); return (/(?:(?:^|\s)\p{Lu}[\p{L}\p{N}'&-]*)+$/u.exec(n) || [n])[0].trim(); }, old = bare(r.ask), now = bare(m.wish), swap = (t) => old && now ? String(t || '').split(old).join(now) : String(t || ''); p = { title: this.name(m.wish) || r.title, project: this.name(m.wish) || r.title, question: swap(r.plan.question), assume: swap(r.plan.assume), brief: { goal: m.wish, for: '', look: '', must: [], leave: [], done: list(r.plan.done) }, steps: r.plan.steps.map((s) => ({ ...s, title: swap(s.title), task: swap(s.task) })) }; m.from = r.title; m.recipe = r.id; }
    else {
      const ask = ASK({ wish: m.wish, known: this.briefs.about().concat(Object.entries(this.briefs.known).map(([k, v]) => `${k}: ${v}`)), projects: this.projects().slice(-30), today: new Date(this.now()).toDateString(), example: near ? JSON.stringify({ wish: near.n.ask, steps: near.n.plan.steps, ...(near.n.words?.some((w) => !w.good) ? { theOwnerDidNotLike: near.n.words.filter((w) => !w.good).map((w) => w.text) } : {}) }).slice(0, 5000) : '' });
      let r = await this.think(ask); m.tokens += r.tokens || 0; if (gone()) return; p = readPlan(r.text); if (!p) { r = await this.think('That was not the JSON I asked for. Answer again with only the JSON object.', true); m.tokens += r.tokens || 0; if (gone()) return; p = readPlan(r.text); } if (!p) throw new Error('The answer was no plan. Say it again in other words.');
    }
    m.title = p.title.replace(/^./, (c) => c.toUpperCase()); m.brief = p.brief; m.asks = { question: p.question, assume: p.assume }; m.steps = p.steps.map((s) => ({ ...s, state: 'todo' })); const known = this.projects().find((x) => flat(x.replace(/-/g, ' ')) === flat(p.project.replace(/-/g, ' '))); m.dir = this.folder(known || p.project, !!known); m.old = !!known; this.show();
    // The one thing to ask: what went wrong before when it was guessed comes first.
    const gap = this.briefs.gap(m.wish, m.brief), q = gap?.ask || p.question; if (q) { m.question = q; this.show(); const a = await this.query(q); if (gone()) return; m.question = ''; if (a) { m.brief.answer = `${q} ${a}`; if (gap) this.briefs.answer(gap.kind, a); } else if (!gap && p.assume) m.brief.answer = `Nobody answered "${q}", so take this: ${p.assume}`; }
    m.state = 'ready'; m.order = this.order(m, m.steps.find((s) => s.do === 'code') || m.steps[0]); this.show(); const n = m.steps.length; let yes = await this.offer(`${near?.use ? `I have done something like this before, so I use the plan of ${near.n.title}. ` : ''}${n === 1 ? 'That is one step' : `That makes ${n} steps`}: ${and(m.steps.map((s) => s.title.replace(/^./, (c) => c.toLowerCase())))}. ${m.night ? 'Shall I do that tonight?' : 'Shall I start?'}`, `Start the mission: ${m.title}`); if (m.state !== 'ready') return;
    if (m.night) { yes = yes !== false; if (yes && m.accept === undefined && m.steps.some((s) => s.do === 'code')) m.accept = await this.accept(); if (gone() && m.state !== 'ready') return; if (!yes) m.state = 'stopped'; this.show(); return void this.tell(this.planned(m, yes)); }
    if (yes) return void this.go(m); if (yes === false) { m.state = 'stopped'; this.show(); await this.say('Very well, I leave it.'); }
  }
  /** "a website for Bella Napoli" gives its name, if it has one. */
  name(w) { const m = /\b(?:called|named)\s+["“]?([\p{L}\p{N}][\p{L}\p{N}'&. -]{1,40}?)["”]?(?:[,.;!?]|\s+(?:with|and|for|that|which|in|where)\b|$)/iu.exec(w) || /\bfor\s+(?:(?:my|our|the|a|an)\s+)?([\p{L}\p{N}'&-]+(?:\s+(?!with\b|and\b|that\b|which\b|in\b|where\b|so\b|to\b)[\p{L}\p{N}'&-]+){0,3})/iu.exec(w); return m ? `${m[1].trim()} ${{ site: 'website', shop: 'shop', app: 'app', game: 'game' }[type(w)] || ''}`.trim() : ''; }
  /** A plan that worked for something of the same kind. use: good enough to take it as it is. */
  async recipe(wish) {
    const l = this.recipes(), t = type(wish); if (!l.length || !t) return null; const f = features(wish), same = l.filter((n) => n.plan?.steps?.length && type(n.ask) === t); if (!same.length) return null; const has = (n) => { const g = features(`${n.ask} ${n.plan.steps.map((s) => `${s.title} ${s.task}`).join(' ')}`); return f.every((x) => g.includes(x)); }, liked = (n) => (n.words || []).reduce((k, w) => k + (w.good ? 1 : -2), 0);
    if (t === 'site' || t === 'shop') { const good = same.filter((n) => has(n) && liked(n) >= 0 && flat(wish).split(' ').length <= 45).sort((a, b) => liked(b) - liked(a) || b.id.localeCompare(a.id))[0]; return good ? { n: good, use: true } : { n: same.at(-1), use: false }; }
    const near = (await this.find(wish)).filter((n) => same.some((x) => x.id === n.id))[0]; return near ? { n: same.find((x) => x.id === near.id), use: near.score >= .62 && has(near) && liked(near) >= 0 } : null;
  }

  // ---- doing it --------------------------------------------------------------------------------
  order(m, s) { const i = m.steps.indexOf(s); return this.briefs.write({ wish: m.wish, brief: m.brief, step: { n: i + 1, title: s.title, task: s.task, next: m.steps.slice(i + 1).filter((x) => x.state !== 'skip').map((x) => x.title.toLowerCase()) }, of: m.steps.length, done: m.steps.slice(0, i).filter((x) => x.state === 'done' && x.do === 'code').map((x) => `${x.title}: ${x.text || ''}`), found: m.steps.slice(0, i).filter((x) => x.state === 'done' && x.do !== 'code' && x.text).map((x) => `${x.title}\n${x.text}`), recipe: !!m.recipe }); }
  async go(m = this.on) {
    if (!m || m.state === 'run' || m.state === 'planning') return false; if (!this.can()) { await this.say('Claude is not connected any more. Connect it in settings, then I go on.'); return false; } const went = m.steps.some((s) => s.state === 'done'); Object.assign(m, { state: 'run', why: '', resumeAt: 0, closed: false, from0: this.now() }); const turn = m.turn = (m.turn || 0) + 1; this.stay(true); this.show(!went);
    try {
      if (m.accept === undefined && m.steps.some((s) => s.do === 'code')) { m.accept = await this.accept(); if (m.state !== 'run') return false; }
      for (;;) {
        const s = m.steps.find((x) => !['done', 'skip'].includes(x.state)); if (m.state !== 'run' || m.turn !== turn) return false; if (!s) break; const top = this.limit() * (m.more || 1);
        if (top && m.tokens >= top) { const yes = await this.offer(`${m.title} has used about ${words(m.tokens)} tokens, and that is your limit. Shall I go on?`, `Go on with ${m.title}`); if (m.state !== 'run') return false; if (!yes) { this.pause('Your token limit is reached.'); return false; } m.more = (m.more || 1) + 1; }
        await this.step(m, s, turn);
      }
      await this.finish(m); return true;
    } catch (e) { this.log(`mission: ${e.message}`); if (m.state === 'run' && m.turn === turn) { this.pause(String(e.message)); await this.say(`The mission is paused. ${e.message}`); } return false; }
    finally { if (m.turn === turn) { if (m.state !== 'done') m.spent = (m.spent || 0) + this.now() - m.from0; m.from0 = 0; this.stay(false); this.show(); } }
  }
  async step(m, s, turn) {
    const i = m.steps.indexOf(s), off = () => m.state !== 'run' || m.turn !== turn || s.state === 'skip', last = !m.steps.slice(i + 1).some((x) => x.do === 'code' && x.state !== 'skip'); s.state = 'run'; s.tries = 0; s.problems = []; m.now = ''; this.show();
    if (s.do !== 'code') { const r = await this.think(`${s.do === 'research' ? 'Find this out on the web' : 'Write this'}: ${s.task}\n\nIt is for this wish of the owner: "${m.wish}"${Object.values(m.brief).some((x) => x?.length) ? `\nWhat is known: ${JSON.stringify(m.brief)}` : ''}${m.steps.slice(0, i).filter((x) => x.text).map((x) => `\n\n${x.title}:\n${String(x.text).slice(0, 6000)}`).join('')}`, false, s.do === 'research'); m.tokens += r.tokens || 0; if (off()) return this.undone(s); if (!String(r.text || '').trim()) throw new Error('There was no answer.'); s.text = String(r.text).trim().slice(0, 30000); s.state = 'done'; if (s.do === 'write' || !m.steps.some((x) => x.do === 'code')) { m.page = path.join(m.dir, `${s.title.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.md`); fs.mkdirSync(m.dir, { recursive: true }); fs.writeFileSync(m.page, s.text + '\n'); } return this.show(); }
    let task = this.order(m, s); m.order = task; if (s.stopped) task = `You were stopped in the middle of this step. See what is there already and finish it.\n\n${task}`; s.stopped = false;
    for (;;) {
      const r = await this.code({ project: m.dir, task, wish: m.wish, mission: m.id, title: m.title, step: s.title }); m.tokens += r.tokens || 0; if (off()) return this.undone(s, true); if (r.stopped) { this.undone(s, true); this.pause('You stopped Claude.'); return; }
      if (!r.ok && /\blimit\b/i.test(r.text)) { const at = resetAt(r.text, new Date(this.now())); this.undone(s, true); this.pause(r.text); m.resumeAt = at; this.show(); const t = at && new Date(at); await this.say(at ? `${r.text} I go on by myself${t.toDateString() === new Date(this.now()).toDateString() ? '' : ` on ${t.toLocaleDateString('en-GB', { weekday: 'long' })}`} at ${t.toTimeString().slice(0, 5).replace(/^0/, '')}.` : `${r.text} Say go on with the mission when it is over.`); return; }
      if (!r.ok && /sign(?:ed)? in|reach Claude|internet/i.test(r.text)) { this.undone(s, true); this.pause(r.text); this.show(); await this.say(`The mission is paused. ${r.text}`); return; }
      if (r.ok) { s.text = line(r.text, 500); s.state = 'check'; m.now = 'Checking it'; this.show(); } const bad = r.ok ? await this.check(m, s, last).catch((e) => { this.log(`mission check: ${e.message}`); return []; }) : [r.text]; if (off()) return this.undone(s, true); s.problems = bad;
      if (!bad.length) { s.state = 'done'; m.now = ''; this.show(); break; } this.log(`mission: step ${i + 1} has ${bad.length} problem(s): ${bad.map((x) => x.slice(0, 160)).join(' | ')}`); m.found = [...(m.found || []), ...bad.map((x) => line(x, 200))].slice(-12);
      if (s.tries >= TRIES) { const yes = await this.offer(`${s.title} still has a problem after ${TRIES + 1} tries: ${line(bad[0], 140).replace(/([^.!?…])$/, '$1.')} Shall I go on anyway?`, `Go on with ${m.title}, although: ${line(bad[0], 160)}`); if (off()) return this.undone(s, true); if (!yes) { this.undone(s); this.pause(`${s.title} has a problem: ${line(bad[0], 200)}`); this.show(); return; } s.state = 'done'; s.note = line(bad[0], 200); this.show(); break; }
      s.tries++; s.state = 'fix'; m.now = `Fixing: ${line(bad[0], 90)}`; this.show(); task = r.ok ? `What you just made was opened and checked. This is wrong with it:\n${bad.map((x) => `- ${x}`).join('\n')}\n\nFind the cause of each, fix it, and check yourself that it is gone. Do nothing else.` : `The last try ended with this problem: ${bad[0]}\nSee what is there already and finish the step.\n\n${this.order(m, s)}`;
    }
    const next = m.steps.slice(i + 1).find((x) => x.state !== 'skip'); if (next) this.tell(`${s.title} is ready. Next: ${next.title.replace(/^./, (c) => c.toLowerCase())}.`);
  }
  undone(s, stopped) { if (s.state !== 'skip') { s.state = 'todo'; if (stopped) s.stopped = true; } this.show(); }
  /** His own look at what Claude made. Returns what is wrong, in words Claude can use. */
  async check(m, s, last) {
    const out = [], h = this.how(m.dir), run = async (c, why) => await this.may(m, c, why); if (h.first && (h.test || h.start) && await run(h.first, 'Install what the project needs')) { const r = await this.run(h.first, m.dir); if (r.code) out.push(`The command "${h.first}" fails:\n${r.text.slice(-1200)}`); }
    if (h.test && !out.length && await run(h.test, 'Run the tests of the project')) { const r = await this.run(h.test, m.dir); if (r.code) out.push(`The tests fail ("${h.test}"):\n${r.text.slice(-1800)}`); }
    let at = h.page ? { file: path.join(m.dir, h.page) } : null, stop = null; if (!at && h.start && !out.length && /^(?:npm|yarn|pnpm|bun|npx|node)\b/.test(h.start) && await run(h.start, 'Start the project to look at it')) { const r = await this.serve(m.dir, h.start); stop = r.stop; if (r.url) at = { url: r.url }; else if (r.error) out.push(`It does not start ("${h.start}"):\n${r.error.slice(-1500)}`); }
    try { if (at) { const r = await this.look({ ...at, last }); if (r.jpeg) { this.shot = { id: m.id, jpeg: r.jpeg }; this.ui({ t: 'mission-shot', ...this.shot }); } out.push(...r.problems.filter((x) => this.online() || !/https?:\/\/(?!localhost|127)/.test(x))); } } finally { stop?.(); }
    m.checked = !!(at || h.test); return out.slice(0, 8);
  }
  async finish(m) {
    m.state = 'done'; m.ended = this.now(); m.spent = (m.spent || 0) + this.now() - m.from0; m.from0 = this.now(); m.now = ''; const min = Math.max(1, Math.round(m.spent / 60000)), open = m.steps.filter((s) => s.note); this.show(); await Promise.resolve(this.done(m)).catch((e) => this.log(`mission: ${e.message}`)); this.note(`${m.title} is finished`, `${count(m.steps.filter((s) => s.state === 'done').length, 'step')}, ${count(min, 'minute')}`);
    const code = m.steps.some((s) => s.do === 'code' && s.state === 'done'), yes = await this.offer(`${m.title} is finished, in ${count(min, 'minute')}.${open.length ? ` One thing is still open: ${open[0].note}` : ''} Shall I open it?`, `Open ${m.title}`); if (yes) await this.open(m, code).catch((e) => this.say(e.message)); else if (yes === false) await this.say('Very well. Say show me the mission if you want to see it later.');
  }
  /** What a good mission leaves behind for the next one. */
  leaves(m) { const s = m.steps.filter((x) => x.state === 'done'); return !s.length ? null : { title: m.title, wish: m.wish, how: s.map((x) => `${x.title}: ${line(x.task, 200)}`), learned: [...new Set(m.found || [])].slice(0, 6), minutes: Math.round(m.spent / 60000), tokens: m.tokens, folder: m.dir, plan: { steps: s.map((x) => ({ title: x.title, do: x.do, task: x.task })), done: m.brief.done || [], ...(m.asks?.question ? m.asks : {}) } }; }

  // ---- steering --------------------------------------------------------------------------------
  tell(text) { Promise.resolve(this.say(text)).catch(() => {}); }
  pause(why = '') { const m = this.on; if (!m || m.state !== 'run') return false; m.state = 'paused'; m.why = why; m.now = ''; this.halt(m); this.show(); return true; }
  skip() { const m = this.on; if (!m || !['run', 'paused'].includes(m.state)) return null; const s = m.steps.find((x) => !['done', 'skip'].includes(x.state)); if (!s) return null; s.state = 'skip'; if (m.state === 'run') this.halt(m); this.show(); return s; }
  stop() { const m = this.on; if (!m) return null; const was = m.state; m.state = 'stopped'; m.why = ''; m.resumeAt = 0; if (was === 'run' || was === 'planning') this.halt(m); this.show(); return m; }
  /** Something you want on top, while it is running or before. */
  add(text) { const m = this.on; text = String(text).trim(); if (!m || m.state === 'planning' || !text) return null; m.steps.push({ title: line(text, 60).split(' ').slice(0, 5).join(' ').replace(/^./, (c) => c.toUpperCase()), do: 'code', task: text, state: 'todo', yours: true }); (m.brief.must ||= []).push(line(text, 300)); this.show(); return m; }
  /** Every half minute: Claude's limit is over, or he was closed in the middle of one. */
  tick(calm) {
    const m = this.on; if (!m || m.state !== 'paused') return; if (m.resumeAt && this.now() >= m.resumeAt) { m.resumeAt = 0; this.tell(`Claude is available again, so I go on with ${m.title}.`); return void this.go(m); }
    if (m.closed && calm) { m.closed = false; this.save(); const i = m.steps.findIndex((s) => !['done', 'skip'].includes(s.state)); Promise.resolve(this.offer(`We were in the middle of ${m.title}, at step ${i + 1} of ${m.steps.length}. Shall I go on?`, `Go on with ${m.title}`)).then((yes) => { if (yes) this.go(m); }); }
  }
  status() {
    const m = this.last; if (!m) return 'There is no mission yet. Tell me, for example: build a website for my shop.'; const i = m.steps.findIndex((s) => !['done', 'skip'].includes(s.state)), s = m.steps[i], t = m.tokens ? ` About ${words(m.tokens)} tokens so far.` : '';
    if (m.state === 'planning') return m.question ? `I am waiting for your answer: ${m.question}` : 'I am still making the plan.'; if (m.state === 'ready') return `${m.title} is planned, with ${count(m.steps.length, 'step')}. Say start the mission, and I begin.`; if (m.state === 'done') return `${m.title} is finished.`; if (m.state === 'stopped') return `${m.title} was stopped.`; if (!s) return `${m.title} is almost finished.`;
    return `${m.title}, step ${i + 1} of ${m.steps.length}: ${s.title.replace(/^./, (c) => c.toLowerCase())}.${m.state === 'paused' ? ` It is paused. ${m.why || ''}`.trimEnd() : m.now ? ` ${m.now}.` : ''}${t}`;
  }
  /** For the big brain. */
  tool() {
    return { name: 'mission', description: 'A mission: something bigger the owner wants built or worked out in several steps, such as a whole website, an app, a game or a researched report. You hand over the wish; a plan is made, the owner says yes, Claude builds it step by step and each step is checked. For one small change to existing code use code_project instead. Also for how it is going, and to pause, continue, skip a step, stop, or add something.', schema: { type: 'object', additionalProperties: false, required: ['action'], properties: { action: { type: 'string', enum: ['start', 'status', 'pause', 'continue', 'skip', 'stop', 'add'] }, what: { type: 'string', description: 'For start: the whole wish with everything the owner said about it. For add: what else is wanted' } } }, risk: () => 0, say: (a) => ({ start: 'Plan a mission', status: 'Look at the mission', pause: 'Pause the mission', continue: 'Go on with the mission', skip: 'Skip this step', stop: 'Stop the mission', add: 'Add to the mission' })[a.action],
      run: async (a) => { const r = this.act(a.action, a.what); return typeof r === 'string' ? r : `${r.say}${a.action === 'start' ? ' The owner is asked before it starts. Say nothing more about it now.' : ''}`; } };
  }
  act(what, text) {
    const m = this.on; switch (what) {
      case 'start': return this.start(text); case 'status': return { say: this.status(), mission: true };
      case 'pause': return { say: this.pause('You paused it.') ? 'Paused. Say go on with the mission when you want.' : 'No mission is running.' };
      case 'continue': { if (!m || !['ready', 'paused'].includes(m.state)) return { say: m ? 'I am on it already.' : 'There is no mission to go on with.' }; const first = m.state === 'ready'; this.go(m); return { say: first ? 'Starting.' : 'Going on.', mission: true }; }
      case 'skip': { const s = this.skip(); if (s && m.state === 'paused') this.go(m); return { say: s ? `Skipped: ${s.title.replace(/^./, (c) => c.toLowerCase())}.` : 'There is no step to skip.' }; }
      case 'stop': { const x = this.stop(); return { say: x ? `${x.title} is stopped. What is done stays. Say undo the mission if you want everything back as it was.` : 'No mission is running.' }; }
      case 'add': return { say: this.add(text) ? 'Good, I put that at the end of the plan.' : 'There is no mission I could add that to.' };
    } return { say: 'I do not know that one.' };
  }
  command(text) {
    const said = String(text).trim().replace(/^\s*(?:(?:hey|ok|okay)[, ]+)?(?:ti ?)?jarvis[, ]+/i, '').replace(/^\s*(?:(?:so|now|please|okay|ok|well|and)[, ]+)*(?:(?:can|could|would|will) you (?:please )?|i want you to |i need you to |i want |i need |i would like |i'd like |let's |please )?/i, ''), t = flat(said); let m; const on = this.on, M = '(?:the |this |my |our |your )?(?:mission|plan)';
    if ((m = /^(?:start |begin |make |new |let us start )*(?:a |an )?(?:new )?mission\s*[:,.-]?\s*(?:to |for |about |where |and )?(.*)$/is.exec(said)) && m[1].trim().length > 3 && !/^(?:status|screen|please|now|again|going|now please)$/i.test(m[1].trim())) return this.start(m[1]);
    if (new RegExp(`^(?:start|begin|run|do) ${M}(?: now)?$`).test(t)) return on?.state === 'ready' ? this.act('continue') : on ? { say: this.status(), mission: true } : { say: 'What shall I build? Tell me in one or two sentences.' };
    if (new RegExp(`^(?:show|open)(?: me)? ${M}(?: screen)?$|^(?:mission|plan) screen$`).test(t)) return this.last ? { say: '', quiet: true, mission: true } : { say: this.status() };
    if (new RegExp(`^(?:how(?:'s| is| are| far is| far are| far along is)|what(?:'s| is))\\b.*\\bmission\\b|^mission status$|^status of ${M}$|^where are we with ${M}$`).test(t) || (on && /^(?:how far (?:are you|is it|is claude)|where are we|how is (?:it|claude) (?:going|doing)|how(?:'s| is) (?:it|the (?:website|site|app|game|building|coding|work)) going|what are you building)$/.test(t))) return { say: this.status(), mission: true };
    if (new RegExp(`^(?:pause|hold|interrupt) ${M}(?: please)?$|^take a break from ${M}$`).test(t)) return this.act('pause'); if (new RegExp(`^(?:continue|resume|go on|carry on|keep going|unpause)(?: with| on)? ${M}$`).test(t) || (on?.state === 'paused' && /^(?:continue|go on|carry on|keep going)$/.test(t))) return this.act('continue');
    if (on && /^skip (?:this|the|that)(?: current| next)? step$/.test(t)) return this.act('skip'); if (new RegExp(`^(?:stop|cancel|abort|end|quit|drop|forget) ${M}$`).test(t)) return this.act('stop'); if ((m = new RegExp(`^add (?:this |that )?(?:to|into) ${M}\\s*[:,.-]?\\s*(.+)$`, 'i').exec(said)) || (m = new RegExp(`^add (.+?) (?:to|into) ${M}[.!]?$`, 'i').exec(said))) return this.act('add', m[1]);
    if (on?.state === 'ready' && /^(?:make|do) (?:a |me a )?(?:new|another|different) plan$/.test(t)) { const w = on.wish; on.state = 'stopped'; return this.start(w, { fresh: true }); }
    const wants = /^\W*(?:(?:so|now|please|okay|ok|well|and|jarvis)\W+)*(?:i want|i need|i would like|i'd like)(?: to have)? an? /i.test(text) && new RegExp(`^(?:to have )?an? (?:[\\p{L}'-]+ ){0,3}(?:${SITE}|web ?app|mobile app|app|game)s? (?:for|that|with|to|where|which|about)\\b`, 'u').test(t);
    return this.isWish(wants ? `build ${said}` : said) ? this.start(said) : null;
  }
  /** "Build me a website for my pizza shop": a whole thing to be made, not a change to something that is there. */
  isWish(said) {
    if (!this.can()) return false; const t = flat(said), big = lang.big(said), re = new RegExp(`^(?:build|create|make|develop|code|program|design|write)(?: me| us)? (?:a|an|my|our|some|the|another)(?: (?!${THING}|folder|file|directory|shortcut|list|note|reminder|playlist|document|called|named)[\\p{L}\\p{N}'-]+){0,5}? (?:${THING})s?(?: |$)`, 'u'); if (/^(?:research|find out everything about) .{12,}/.test(t) || /^write (?:me )?(?:a|an) (?:[\p{L}-]+ ){0,3}(?:report|comparison) (?:about|on|of|for) .{4,}/u.test(t)) return true; if (!big && !re.test(t)) return false;
    const what = new RegExp(`(?:${THING})s?(.*)$`).exec(t)?.[1] || ''; if (/^\s*(?:bigger|smaller|darker|lighter|brighter|faster|better|more|less|look|open|work|blue|red|green|black|white|full|quiet|loud)/.test(what) || /^(?:make|write) (?:the|my) /.test(t) && !/\bfor\b/.test(t)) return false; if (t.split(' ').length < 4) return false;
    return !this.projects().some((p) => { const w = flat(p.replace(/-/g, ' ')).split(' ').filter((x) => x.length > 2 && !new RegExp(`^(?:${THING})s?$|^(?:the|and|for)$`).test(x)); return w.length > 0 && w.every((x) => t.split(' ').includes(x)); });
  }
}
module.exports = { Missions, json, planner, readPlan, resetAt, type, features };
