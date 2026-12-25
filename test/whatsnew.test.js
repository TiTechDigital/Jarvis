'use strict';
// After an update he shows what is new: the right things, once, and he makes room as soon as you want something else.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { News, fresh, THINGS, SMALL, MOST } = require('../app/main/news'), { flat } = require('../app/main/words'), { newer } = require('../app/main/update'), root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), VERSION = require('../app/package.json').version;
const EIGHT = THINGS.filter((x) => !newer(x.v, '1.8.0'));   // most tests here are about the show of 1.8.0
const pause = (ms) => new Promise((k) => setTimeout(k, ms));
function make(saved = {}, o = {}) {
  const store = { d: { setupDone: true, userName: 'Tina', seen: '', ...saved }, get(k) { return this.d[k]; }, set(p) { Object.assign(this.d, p); } }, said = [], took = [], out = [], started = []; let cut = false;
  const core = { guide: null, lastSaid: '', speaking: false, stopAll() {}, hush() { this.end?.(false); }, rest() {}, take: (t) => took.push(t), tell(t) { said.push(t); this.lastSaid = t; if (!o.slow) return Promise.resolve(!cut); this.speaking = true; return new Promise((k) => { this.end = (v) => { this.speaking = false; this.end = null; k(v); }; }); } };
  const n = new News({ store, core, version: '1.8.0', ui: (m) => { out.push(m); if (m.open && !o.busy) setTimeout(() => n.up(), 0); }, free: async () => {}, wait: 40, start: async (k) => { started.push(k); return !!o.ends; }, ...o }); return { n, core, store, said, took, out, started, cut: () => { cut = true; } };
}

test('whoever jumps over versions sees the best of all of them', () => {
  const now = fresh('1.9.0', '2.0.1'); assert.deepEqual(now.list.map((x) => x.k), ['tongues', 'phone', 'mails', 'night', 'meetings', 'home']); assert.equal(fresh('1.9.0', '2.0.1', (k) => k === 'phone').list.length, 5); const small = fresh('2.0.0', '2.0.1'); assert.deepEqual([small.list.map((x) => x.k), small.small.length], [['phone'], 1], 'in 2.0.0 the phone needed a server of your own');
  const all = fresh('', '1.8.0'); assert.deepEqual(all.list.map((x) => x.k), EIGHT.slice(0, MOST).map((x) => x.k)); assert.equal(all.small.length, SMALL.filter((x) => !newer(x.v, '1.8.0')).length + EIGHT.length - MOST);
  assert.deepEqual(fresh('1.6.0', '1.8.0').list.map((x) => x.k), ['voice', 'missions', 'use', 'undo', 'computer', 'skills']); assert.deepEqual(fresh('1.6.0', '1.7.0').small, []); assert.deepEqual(fresh('1.7.0', '1.8.0').list.map((x) => x.k), ['use', 'computer']); assert.deepEqual(fresh('', '1.5.0').list.map((x) => x.k), ['morning', 'lessons']); assert.equal(fresh('1.8.0', '1.8.0').list.length, 0);
  assert.ok(!fresh('', '1.8.0', (k) => k === 'voice').list.some((x) => x.k === 'voice'), 'what you already use is nothing new');
  const many = Array.from({ length: 10 }, (_, i) => ({ k: `t${i}`, v: '1.8.0', name: `N${i}`, title: `T${i}`, text: 'x' })), f = fresh('1.7.0', '1.8.0', undefined, many, []); assert.equal(f.list.length, MOST); assert.equal(f.small.length, 10 - MOST);
  assert.deepEqual(fresh('1.8.0', '1.9.0').list.map((x) => x.k), ['together', 'jobs', 'first', 'again', 'sky']);
});
test('a new computer sees nothing, and everybody else sees it once', async () => {
  assert.equal(make({ setupDone: false }).n.due, false); assert.equal(make({ seen: '1.8.0' }).n.due, false); assert.equal(make().n.due, true);
  const k = make({}, { used: () => true }); assert.equal(k.n.due, false); assert.equal(k.store.d.seen, '1.8.0');
  const a = make(); a.n.show(true); assert.equal(a.store.d.seen, '', 'only announced, not seen yet'); await pause(5); assert.equal(a.store.d.seen, '1.8.0'); assert.equal(a.n.due, false); a.n.leave('done');
});
test('learning together is only shown where it is possible', () => {
  const list = (o) => { const a = make({ seen: '1.8.0' }, { version: '1.9.0', used: (k) => k !== 'together', ...o }); return [a.n.due, a.n.things.some((x) => x.k === 'together')]; }; assert.deepEqual(list({}), [true, true]); assert.deepEqual(list({ has: (k) => k !== 'together' }), [false, false]); assert.deepEqual(list({ used: () => true }), [false, true], 'you have answered already');
});
test('he goes through all of it by himself, and ends', async () => {
  let after = 0; const a = make({}, { wait: 4, after: () => after++ }); a.n.show(true); await pause(160); assert.equal(a.said.length, MOST + 1); assert.match(a.said[0], /^Hello, Tina\. I am up to date/); assert.ok(a.said[0].endsWith(EIGHT[0].say)); assert.match(a.said.at(-1), /smaller things/); assert.equal(a.n.on, false); assert.equal(a.n.away, false); assert.equal(a.core.guide, null); assert.equal(after, 1);
});
test('nothing moves by itself after you touched it, or stopped him', async () => {
  const a = make(); a.n.show(true); await pause(5); a.n.stay(); await pause(70); assert.equal(a.n.at, 0); assert.ok(a.n.on); a.n.next(); await pause(70); assert.equal(a.n.at, 1); a.n.leave('done');
  const b = make(); b.cut(); b.n.show(true); await pause(70); assert.equal(b.n.at, 0); assert.ok(b.n.on); b.n.leave('done');
});
test('what you can say while he shows it', async () => {
  const a = make(); a.n.show(true); await pause(5); a.n.stay(); const say = async (t, c) => { a.core.guide?.(t, c); await pause(2); return a.n.at; };
  assert.equal(await say('Next.'), 1); assert.equal(await say('skip this one'), 2); assert.equal(await say('go back'), 1); assert.equal(await say('show me skills'), 7); assert.equal(await say('waking up'), 4); assert.equal(await say('the weather will be fine tomorrow'), 4, 'somebody else is talking'); assert.ok(a.n.on);
  const n = a.said.length; await say('again'); assert.equal(a.said.length, n + 1); assert.equal(a.said.at(-1), EIGHT[4].say); await say('skip all'); assert.equal(a.n.on, false); assert.equal(a.n.away, false); assert.match(a.said.at(-1), /what is new/); assert.equal(a.core.guide, null);
  const b = make(); b.n.show(true); await pause(5); b.core.guide('open Spotify', true); assert.deepEqual(b.took, ['open Spotify']); assert.equal(b.n.on, false); assert.equal(b.n.away, true, 'the rest waits'); assert.equal(b.core.guide, null);
});
test('his own words from the speakers do not turn the page', async () => { const a = make({}, { slow: true }); a.n.show(true); await pause(5); assert.ok(a.core.speaking); a.core.guide('learn your voice'); a.core.guide('sentences'); assert.equal(a.n.at, 0); assert.ok(a.core.speaking); a.core.guide('next'); await pause(2); assert.equal(a.n.at, 1); a.n.leave('done'); });
test('trying something: he starts it, and goes on afterwards', async () => {
  const a = make(); a.n.show(true); await pause(5); a.core.guide('Learn my voice.'); await pause(5); assert.deepEqual(a.started, ['voice']); assert.equal(a.n.on, false); assert.equal(a.n.away, true); assert.equal(a.out.at(-1).open, false); await a.n.back(); await pause(5); assert.ok(a.n.on); assert.equal(a.n.at, 1); assert.equal(a.said.at(-1), EIGHT[1].say); a.n.leave('gone'); a.n.leave(); assert.equal(a.n.away, false, 'not now');
  const b = make({}, { ends: true, wait: 900 }); b.n.show(true); await pause(5); b.core.guide('try it'); await pause(760); assert.ok(b.n.on); assert.equal(b.n.at, 1); b.n.leave('done'); await b.n.back(); assert.equal(b.n.on, false);
  const c = make({}, { ends: true, list: [] }); c.n.show(true); await pause(5); c.n.page(c.n.list.length - 1); c.n.small = []; await pause(5); await c.n.try(); await pause(5); assert.equal(c.n.on, false); assert.equal(c.n.away, false, 'nothing is left');
});
test('something you ask before his window is ready goes first', async () => { const a = make({}, { busy: true }); a.n.show(true); assert.equal(a.core.guide, null); assert.equal(a.n.on, false); a.n.leave('gone'); await a.n.up(); assert.equal(a.n.on, false); assert.equal(a.said.length, 0); });
test('asking for it', async () => {
  for (const t of ["What's new?", 'what is new', 'Whats new', "What's new in this version", 'Show me what is new', 'show me the new features', 'What can you do now?', 'Can you show me the new things', 'what did the update change', "Jarvis what's new".replace('Jarvis ', '')]) { const a = make({ seen: '1.8.0' }); assert.ok(a.n.command(t), t); await pause(70); assert.equal(a.n.at, 0, t); assert.equal(a.n.list.length, MOST); assert.match(a.said[0], /^This is what I have learned/); a.n.leave('done'); }
  const a = make(); for (const t of ["what's new in the world", 'what is the news', 'any news about Tesla', "what's new on Netflix", 'new features of Windows', 'open the news', 'what can you do']) assert.equal(a.n.command(t), null, t);
});
test('every new thing is complete, and its sentence works', async () => {
  const drawn = read('app/ui/whatsnew.js'), notes = read('packaging/release-notes.md'), start = /const start = \{([\s\S]*?)\n  whatsnew = /.exec(read('app/main/main.js'))[1];
  for (const x of THINGS) { for (const f of ['name', 'title', 'ask', 'text', 'say']) assert.ok(x[f], `${x.k} ${f}`); assert.ok(!newer(x.v, VERSION)); assert.ok(notes.includes(`## New in ${x.v}`), x.v); assert.ok(new RegExp(`\\b${x.k}: `).test(drawn), `${x.k} has a drawing`); assert.ok(new RegExp(`\\b${x.k}: `).test(start), `${x.k} can be tried`); assert.ok(!/\b(next|skip|stop|back|again)\b/i.test(x.say), `${x.k}: he does not say your words`); }
  assert.ok(!/undo|that/i.test(/core\.tell\('([^']*)'\)/.exec(start)[1]), 'he would take your words for his echo');
  for (const x of SMALL) assert.ok(!newer(x.v, VERSION)); const ask = Object.fromEntries(THINGS.map((x) => [x.k, x.ask])), bare = (C, o) => Object.assign(Object.create(C.prototype), o), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-'));
  const { Who } = require('../app/main/who'), { Missions } = require('../app/main/mission'), { Undo } = require('../app/hands/undo'), { Skills } = require('../app/mind/skills'), { Morning } = require('../app/main/morning'), { Wakes } = require('../app/main/wake'), did = [];
  assert.ok(bare(Who, { teach: () => did.push('voice') }).command(ask.voice)); const m = new Missions({ dir, briefs: {} }); m.start = () => { did.push('mission'); return { say: '' }; }; assert.ok(m.command(ask.missions)); assert.ok(await bare(Undo, { jobs: new Map(), that: async () => ({ say: '' }) }).command(ask.undo)); assert.ok(new Skills({ dir, clip: () => '' }).command(ask.skills)); const { Sharing } = require('../app/main/sharing'); assert.deepEqual(await bare(Sharing, { together: { ask() {}, on: false }, open() {} }).command(ask.together), { say: '', quiet: true }); assert.ok(require('../app/mind/computer').command(ask.use, { os: 'windows' })); assert.ok(bare(Morning, { talk: () => did.push('morning') }).command(ask.morning)); assert.ok(notes.toLowerCase().includes(ask.lessons.toLowerCase())); assert.match(new (require('../app/main/sky').Sky)({ store: { get: () => '' } }).command(ask.sky).say, /colours follow/); const { First } = require('../app/main/first'), { Again } = require('../app/main/again'), { Jobs } = require('../app/mind/jobs'), none = { get: () => null, set() {} };
  assert.match(new First({ store: none }).command(ask.first).say, /rain, meetings/); const again = new Again({ file: path.join(dir, 'w.json'), store: none }); again.start = async () => did.push('again'); assert.equal(again.command(ask.again).quiet, true); const jobs = new Jobs({ file: path.join(dir, 'j.json'), core: {}, hands: { watch: async () => {}, watched: async () => [], windows: async () => [] } }); assert.match((await jobs.command(ask.jobs)).say, /I am watching/); await jobs.cancel();
  const l = require('../app/lang'); assert.equal(l.wish(ask.tongues), 'it'); let open = 0; const { Phone } = require('../app/main/phone'), ph = bare(Phone, { d: {}, page: () => open++ }); assert.match(ph.command(ask.phone).say, /meeting point/); ph.home = 'https://x'; assert.match(ph.command(ask.phone).say, /PIN/); ph.d.pin = {}; assert.match(ph.command(ask.phone).say, /Show the code/); assert.equal(open, 3); assert.equal(ph.command('call my phone'), null);
  const { Voices } = require('../app/main/voices'); assert.equal(new Voices({ use: async () => {} }).command(ask.mike).quiet, true);
  const { Night } = require('../app/main/night'); assert.match(bare(Night, { d: { jobs: [] }, core: {} }).command(ask.night).say, /tonight/i);
  const W = new Wakes({ dir, folder: dir, name: () => '', log() {}, ui() {}, os: { plan: async () => '' }, call: async (n, a) => `at seven ${a.at || ''}` }); assert.match((await W.command(ask.wakes)).say, /seven|7/); await pause(80); assert.deepEqual(did.sort(), ['again', 'mission', 'morning', 'voice']);
});
