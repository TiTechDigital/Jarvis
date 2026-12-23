'use strict';
// His own brain, with the real network. Only the computer around it is pretended.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Mind } = require('../app/mind/mind'), { Memory, key } = require('../app/mind/memory'), { Core } = require('../app/main/core'), { number, minutes, clock } = require('../app/mind/plan');
const makeTools = require('../app/hands/tools'), { DEFAULT_SERVICES } = require('../app/hands/services');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-mind-')); let n = 0; const all = []; test.after(() => all.forEach((m) => m.stop()));
const APPS = ['Spotify', 'Firefox', 'Google Chrome', 'Discord', 'Calculator', 'Obsidian', 'Visual Studio Code', 'Steam'].map((name) => ({ name, words: '' }));

/** A whole Jarvis without a screen: every tool only writes down what it would do. */
async function him({ brain = async () => 'Very well.', file = path.join(dir, `${++n}.json`), learn = true, open = [] } = {}) {
  const did = [], said = [], asked = [], shown = [], values = { wake: 'Jarvis', userName: '', services: DEFAULT_SERVICES, control: 'ask', followUp: false, patience: 1, words: '', taught: [], city: 'Milan', learn };
  const cfg = { get: (k) => values[k], set: (p) => Object.assign(values, p) }, hands = { name: 'test', shell: 'bash', listApps: async () => APPS, windows: async () => [{ id: '1', app: 'Spotify', title: 'Jazz', active: true }, { id: '2', app: 'Firefox', title: 'News' }, ...open], battery: async () => null };
  const real = makeTools({ hands, cfg, notes: { recall: () => [] }, shell: {}, folder: (k) => '/home/x/' + k }), wrong = new Set();
  const list = real.list.map((t) => ({ ...t, run: async (a) => { if (wrong.has(t.name)) throw new Error('did not work'); if (t.name === 'open_app' && !real.matchApp(APPS, a.name) && !DEFAULT_SERVICES.some((s) => s.name.toLowerCase() === a.name.toLowerCase())) throw new Error('I could not find it'); did.push([t.name, t.name === 'open_app' ? { ...a, name: a.name.replace(/(^| )[a-z]/g, (c) => c.toUpperCase()) } : a]); return 'ok'; } })), tools = { list, get: (x) => list.find((t) => t.name === x) };
  const mind = new Mind({ dir: path.join(__dirname, '..', 'app', 'assets', 'brain'), file, hands, tools, services: () => DEFAULT_SERVICES, on: () => values.learn }); assert.ok(await mind.start(), 'the network must start');
  const core = new Core({ cfg, tools, mind, log: () => {}, notes: { log: () => {} }, ui: (m) => shown.push(m), voice: (m) => { if (m.t === 'say' && m.last) setImmediate(() => core.onSpoken(m.id)); }, brains: { stop: () => {}, used: () => {}, current: async () => ({ ask: async (t, o) => { asked.push(t); const r = await brain(t, (name, a) => core.useTool(name, a, 'brain')); o.onDelta(r); return r; } }) }, quickCtx: null });
  core.quickCtx = { call: (name, a, s) => core.useTool(name, a, s), tools, cfg, hands, notes: {}, timers: {}, setBrain: () => '', renew: () => {} };
  const say = async (t) => { did.length = asked.length = 0; const from = shown.length; await core.take(t); said.length = 0; said.push(...shown.slice(from).filter((m) => m.t === 'reply').map((m) => m.delta)); return { did: [...did], asked: [...asked], said: said.join(' ') }; };
  all.push(mind); return { say, mind, core, wrong, values, file, shown };
}

test('numbers, lengths and times, said or written', () => {
  for (const [s, w] of [['30', 30], ['thirty five', 35], ['35%', 35], ['max', 100], ['a hundred', 100], ['banana', null]]) assert.equal(number(s), w, s);
  for (const [s, w] of [['ten minutes', 10], ['an hour and a half', 90], ['1.5 hours', 90], ['half an hour', 30], ['1 hour and 20 minutes', 80], ['30 seconds', .5], ['tea', null]]) assert.equal(minutes(s), w, s);
  const now = new Date(2026, 11, 23, 14, 0); for (const [s, o, w] of [['7', { morning: true }, '07:00'], ['7:30 pm', {}, '19:30'], ['half past six', {}, '18:30'], ['quarter to 8', {}, '19:45'], ['noon', {}, '12:00'], ['12 am', {}, '00:00'], ['3 p.m.', {}, '15:00'], ['1', {}, '01:00'], ['banana', {}, null]]) assert.equal(clock(s, { ...o, now }), w, s);
});

test('leaves his own window alone, under the old name and the new one', async () => {
  for (const app of ['Jarvis', 'TiJarvis', 'tijarvis']) { const j = await him({ open: [{ id: '3', app, title: app }] }); for (const t of ['minimize TiJarvis', 'put TiJarvis on the left side']) assert.deepEqual((await j.say(t)).did, [], `${t} (${app})`); assert.deepEqual((await j.say('minimize Spotify')).did, [['window', { action: 'minimize', name: 'Spotify' }]]); }
});

test('understands the same wish in many words, and does it himself', async () => {
  const j = await him();
  for (const t of ['Open Spotify', 'Could you fire up Spotify for me?', 'I want Spotify open', 'bring up spotify please']) { const r = await j.say(t); assert.deepEqual(r.did, [['open_app', { name: 'Spotify' }]], t); assert.equal(r.asked.length, 0, t); }
  let r = await j.say('put the sound at forty percent'); assert.deepEqual(r.did, [['sound', { volume: 40 }]]);
  r = await j.say('open Spotify and set the volume to 30'); assert.deepEqual(r.did, [['open_app', { name: 'Spotify' }], ['sound', { volume: 30 }]]);
  r = await j.say('open my browser and Discord'); assert.equal(r.did.length, 2); assert.equal(r.did[1][1].name, 'Discord');
  r = await j.say('remind me in twenty minutes to call Anna'); assert.equal(r.did[0][0], 'timer'); assert.equal(r.did[0][1].minutes, 20); assert.match(r.did[0][1].label, /call anna/i);
  j.mind.stop();
});

test('what needs thinking goes to the big brain', async () => {
  const j = await him(); for (const t of ['Write an email to Anna about Friday', 'Why is the sky blue?', 'Open the file I downloaded yesterday', 'Do not open Spotify', 'What should I cook tonight?', 'Close the deal with the bank and tell me how', 'Open Blender']) { const r = await j.say(t); assert.equal(r.asked.length, 1, t); assert.equal(r.did.length, 0, t); } j.mind.stop();
});

test('shutting down still asks first', async () => {
  const j = await him(), p = j.say('please power down the computer now'); for (let i = 0; i < 100 && !j.core.asking; i++) await new Promise((ok) => setTimeout(ok, 10)); assert.ok(j.core.asking, 'he must ask'); j.core.answer(false); const r = await p; assert.equal(r.did.length, 0); assert.equal(r.asked.length, 0); j.mind.stop();
});

test('you can teach him a phrase, and make him forget it', async () => {
  const j = await him(); let r = await j.say('When I say movie night, open Netflix and set the volume to 40'); assert.equal(r.did.length, 0); assert.match(r.said, /learned/i);
  for (const t of ['Movie night', "Jarvis, it's movie night!", 'movie night please']) { r = await j.say(t); assert.deepEqual(r.did, [['open_app', { name: 'Netflix' }], ['sound', { volume: 40 }]], t); assert.equal(r.asked.length, 0); }
  j.mind.memory.write(); const again = await him({ file: j.file }); assert.equal((await again.say('movie night')).did.length, 2, 'he still knows it after a restart'); again.mind.stop();
  r = await j.say('forget movie night'); assert.match(r.said, /forgotten/i); r = await j.say('movie night'); assert.equal(r.asked.length, 1);
  await j.say('when I say deep work, open Blender and mute the sound'); assert.equal(j.mind.memory.learned.length, 0, 'half a routine is never learned'); await j.say('whenever I say lights out mute the sound and lock the computer'); assert.deepEqual(j.mind.memory.learned.map((x) => [x.said, x.do.length]), [['lights out', 2]]);
  await j.say('when I say my shop I mean titech.al'); r = await j.say('open my shop'); assert.deepEqual(r.did, [['open_website', { url: 'titech.al' }]]); j.mind.stop();
});

test('he learns simple things by watching the big brain, and only those', async () => {
  const j = await him({ brain: async (t, use) => { if (/focus/.test(t)) { await use('open_app', { name: 'Obsidian' }); await use('sound', { media: 'pause' }); return 'Ready for work.'; } if (/yesterday/.test(t)) { await use('open_file', { path: '/home/x/a.pdf' }); return 'There it is.'; } if (/tidy/.test(t)) { await use('open_app', { name: 'Discord' }); return 'Is that what you meant?'; } return 'Hm.'; } });
  let r = await j.say('Get me into focus mode'); assert.equal(r.asked.length, 1); assert.equal(r.did.length, 2); r = await j.say('get me into focus mode, please'); assert.equal(r.asked.length, 0); assert.equal(r.did.length, 2);
  for (const t of ['open what I read yesterday', 'tidy my chat']) { await j.say(t); r = await j.say(t); assert.equal(r.asked.length, 1, t + ' must not be learned'); }
  j.wrong.add('open_app'); r = await j.say('get me into focus mode'); assert.equal(r.asked.length, 1, 'when it stops working the big brain takes over'); j.mind.stop();
  const off = await him({ learn: false, brain: async (t, use) => { await use('open_app', { name: 'Obsidian' }); return 'Done.'; } }); await off.say('focus mode'); assert.equal((await off.say('focus mode')).asked.length, 1, 'learning is switched off'); off.mind.stop();
});

test('"no, I meant" puts it right for good', async () => {
  const j = await him(); let r = await j.say('open my browser'); assert.equal(r.asked.length, 0); r = await j.say('No, I meant Google Chrome'); assert.deepEqual(r.did, [['open_app', { name: 'Google Chrome' }]]); r = await j.say('open my browser'); assert.deepEqual(r.did, [['open_app', { name: 'Google Chrome' }]]); j.mind.stop();
});

test('the memory file survives damage and never matches the opposite', () => {
  const f = path.join(dir, 'broken.json'); fs.writeFileSync(f, '{oops'); const m = new Memory(f); assert.equal(m.learned.length, 0); assert.ok(fs.existsSync(f + '.broken'));
  const v = Float32Array.from([1, 0]); m.add({ said: 'start my music setup', steps: [['open_app', { name: 'Spotify' }]], from: 'you' }); m.vecs.set('start my music setup', v); assert.ok(m.near('launch my music setup', v)); assert.equal(m.near("don't start my music setup", v), null); assert.equal(m.near('start my video setup', v), null); assert.equal(key('Hey Jarvis, please open it now'), 'open it'); m.write();
});
