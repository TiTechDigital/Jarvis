'use strict';
// He knows your voice: you, a visitor, and what each of them gets. The numbers of a voice are made up here; how well real voices
// are told apart is measured with the model itself.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const { Who, LINES, YES, share, unit } = require('../app/main/who'), { Core } = require('../app/main/core');
let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 * 2 - 1; }, one = () => unit(Array.from({ length: 192 }, rnd));
/** Somebody talks: like the person, as much as said. */
const like = (p, s) => { const n = one(); let d = 0; for (let i = 0; i < 192; i++) d += n[i] * p[i]; const o = unit(n.map((x, i) => x - d * p[i])); return p.map((x, i) => x * s + o[i] * Math.sqrt(1 - s * s)); };
const wait = (ms) => new Promise((k) => setTimeout(k, ms));
function make({ taught = true, brain = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'who-')), set = { wake: 'Jarvis', userName: 'Ada', interrupt: true, followUp: true, patience: 1, city: 'Milan', history: true, services: [], taught: [] }, cfg = { data: set, get: (k) => set[k], set: (p) => Object.assign(set, p) };
  const ran = [], ui = [], logs = [], tool = (name, risk = 0) => ({ name, schema: {}, risk: async () => risk, run: async (a) => { ran.push([name, a]); return name === 'weather' ? { spoken: 'It is sunny.', city: 'Milan' } : 'ok'; }, say: () => name }), list = ['weather', 'sound', 'timer', 'play', 'brightness', 'open_app', 'open_file', 'power', 'system_status', 'window'].map((n) => tool(n)); list.push(tool('move_files', 1));
  const core = new Core({ cfg, notes: { log: (...a) => logs.push(a), remember: (x) => ran.push(['remember', x]) }, tools: { get: (n) => list.find((t) => t.name === n) }, ui: (m) => ui.push(m), log: () => {}, brains: { current: async () => ({ name: 'Claude', ask: async (t) => { ran.push(['brain', t]); return 'The owner gets this.'; } }), stop() {}, used() {} }, voice: () => {} });
  core.voice = (m) => { if (m.t === 'say' && m.last) setTimeout(() => core.onSpoken(m.id), 5); }; core.quickCtx = { call: (n, a) => core.useTool(n, a, 'quick'), tools: null, cfg, hands: { battery: async () => null }, notes: core.notes, setBrain: () => { ran.push(['setBrain']); return 'ok'; }, renew() {} };
  const me = one(), sent = [], who = core.who = new Who({ core, cfg, ui: (m) => ui.push(m), log: () => {}, front() {}, friendly: (e) => e.message, hears: () => true, F: { isInstalled: () => true }, part: { id: 'who', url: 'https://x/who.onnx', size: 4e7 }, dir, file: path.join(dir, 'voice.json'), send: (m) => { sent.push(m); setTimeout(() => who.ready(!!m.file), 1); return true; }, mind: () => brain });
  if (taught) { fs.writeFileSync(who.file, JSON.stringify({ v: 1, on: 1, gen: [me], mean: me, yes: me, tight: 0.7, sure: 0.46, heard: 0 })); who.read(); who.loaded = true; }
  return { core, who, me, cfg, ran, ui, logs, sent, dir };
}
const hear = (o, text, s, talk = 2, x = {}) => o.core.onHeard(text, 0.1, false, !!x.over, { vec: like(o.me, s), talk }), done = async (o) => { await wait(230); for (let i = 0; i < 100 && (o.core.busy || o.core.speaking || o.core.pieces.length); i++) await wait(10); };

test('tells you, somebody else and "not sure" apart', () => {
  const o = make(), w = o.who, at = (s, talk = 2) => w.look([{ vec: like(o.me, s), talk }]);
  assert.equal(at(0.7), 'you'); assert.equal(at(0.2), 'guest'); assert.equal(at(0.4), 'unsure'); assert.equal(at(0.48, 0.5), 'unsure', 'a short word has to be more alike'); assert.equal(w.look([]), 'unsure', 'no numbers, no trust');
  assert.equal(w.judge([{ vec: like(o.me, 0.7), talk: 2 }]), 'you'); assert.equal(at(0.4), 'you', 'you were talking a moment ago'); assert.equal(at(0.2), 'guest', 'a clear stranger never profits from that');
  w.loaded = false; assert.equal(at(0.1), 'you', 'without the model he listens to everybody, as before');
});
test('said twice and unsure both times counts as one longer sentence', () => {
  const o = make(), v = like(o.me, 0.44); assert.equal(o.who.judge([{ vec: v, talk: 1.3 }]), 'unsure'); const n = like(o.me, 0.44); assert.equal(o.who.judge([{ vec: n, talk: 1.3 }]), 'you');
});
test('a yes to something serious: only yours, and "a moment ago" does not count', async () => {
  const o = make(); o.who.heardAt = Date.now(); let got; o.core.permission('Delete the folder').then((v) => { got = v; }); await wait(30);
  hear(o, 'Yes, do it.', 0.15, 0.8); await wait(10); assert.equal(got, undefined); assert.match(o.core.lastSaid, /I need that yes from Ada/);
  hear(o, 'Yes.', 0.36, 0.4); await wait(10); assert.equal(got, undefined); assert.match(o.core.lastSaid, /not sure that was you/); assert.ok(o.ui.some((m) => m.t === 'not-you'));
  hear(o, 'Auto accept.', 0.15, 0.8); assert.notEqual(o.cfg.get('autoAccept'), true, 'nobody else switches that on');
  hear(o, 'Yes.', 0.6, 0.4); await wait(10); assert.equal(got, true);
});
test('anybody may say no', async () => { const o = make(); let got; o.core.permission('Delete the folder').then((v) => { got = v; }); await wait(30); hear(o, 'No!', 0.1, 0.4); await wait(10); assert.equal(got, false); });
test('a visitor gets the harmless things and nothing else', async () => {
  const o = make({ brain: { ask: async (t) => /Everest/.test(t) ? 'About 8849 metres.' : 'NO' } }), say = async (t) => { hear(o, t, 0.1); await done(o); return o.core.lastSaid.trim(); };
  assert.equal(await say('Jarvis, set the volume to 40.'), 'Volume 40.'); assert.deepEqual(o.ran, [['sound', { volume: 40 }]]); assert.match(await say('Jarvis, what is the weather?'), /sunny/); o.ran.length = 0;
  for (const t of ['Jarvis, open the documents folder.', 'Jarvis, open Spotify.', 'Jarvis, shut down the computer.', 'Jarvis, remember that the key is under the mat.', 'Jarvis, switch to ChatGPT.', 'Jarvis, go smarter.', 'Jarvis, what did I ask you yesterday?', 'Jarvis, system status.']) assert.match(await say(t), /That I only do for Ada/, t);
  assert.deepEqual(o.ran, [], 'nothing was done'); assert.equal(o.cfg.get('pace'), undefined); assert.equal(await say('Jarvis, how high is Mount Everest?'), 'About 8849 metres.'); assert.ok(o.logs.some((l) => /^A guest said/.test(l[0])));
});
test('what belongs to you is not in what a visitor\'s brain is told', () => { const t = require('../app/main/who').visitor({ name: 'Jarvis', language: 'it' }); assert.ok(!/Ada|Milan/.test(t)); assert.match(t, /cannot do anything on the computer/); });
test('not sure who it was: he asks to say it again, and does nothing', async () => { const o = make(); hear(o, 'Jarvis, open the documents folder.', 0.4); await done(o); assert.match(o.core.lastSaid, /not sure that it is you/); assert.deepEqual(o.ran, []); hear(o, 'Jarvis, open the documents folder.', 0.8); await done(o); assert.equal(o.ran[0][0], 'open_file'); });
test('the television does not interrupt, and is not answered', async () => {
  const o = make(); o.core.awake = Date.now() + 9000; hear(o, 'And now the news of the day.', 0.1); await done(o); assert.deepEqual(o.ran, []); assert.ok(o.ui.some((m) => m.t === 'overheard'));
  o.core.speaking = true; o.core.lastSaid = 'This is a long answer'; o.core.cur = { u: 1 }; hear(o, 'I think we should leave tomorrow morning.', 0.1); assert.equal(o.core.speaking, true); hear(o, 'Stop.', 0.1, 0.4); assert.equal(o.core.speaking, false, 'but anybody can stop him');
});
test('a visitor cannot break off what he does for you', async () => { const o = make(); o.core.busy = true; const run = o.core.run = { id: 1, text: 'work' }; hear(o, 'Jarvis, play some music.', 0.1); assert.equal(o.core.run, run); });
test('typed text is always you', async () => { const o = make(); await o.core.take('open the documents folder'); assert.equal(o.ran[0][0], 'open_file'); });
test('he learns a voice from five sentences and three times yes, and keeps only numbers', async () => {
  const o = make({ taught: false }), w = o.who, talk = (t, s = 0.8, secs = 3) => o.core.onHeard(t, 0.1, false, false, { vec: like(o.me, s), talk: secs }); assert.equal(w.on, false); assert.equal(w.look([]), 'you'); w.teach(); for (let i = 0; i < 200 && w.stage !== 'read'; i++) await wait(10); assert.equal(w.stage, 'read'); assert.ok(o.core.guide, 'nothing else talks in between');
  talk('the cat is on the roof', 0.8, 0.9); await wait(2000); assert.equal(w.at, 0); assert.match(w.hint, /very short/);
  talk('This is my voice, and this is'); await wait(100); talk('how I talk on a normal day.'); assert.equal(w.at, 1, 'a pause in the middle does not matter'); w.partial('three blue bird sat'); assert.equal(o.ui.at(-1).words, 4);
  talk(LINES[1], 0.05); assert.equal(w.at, 1, 'somebody else read it'); assert.match(w.hint, /different/); for (const l of LINES.slice(1)) talk(l); for (let i = 0; i < 300 && w.stage !== 'yes'; i++) await wait(10); assert.equal(w.stage, 'yes'); for (const y of YES) talk(y, 0.75, 0.4);
  assert.equal(w.stage, 'done'); assert.equal(w.on, true); assert.equal(o.core.guide, null); const f = JSON.parse(fs.readFileSync(w.file, 'utf8')); assert.equal(f.gen.length, 5); assert.ok(f.sure >= 0.42 && f.sure <= 0.5); assert.equal(w.look([{ vec: like(o.me, 0.75), talk: 2 }]), 'you'); assert.equal(w.look([{ vec: like(o.me, 0.1), talk: 2 }]), 'guest');
});
test('"not now" in the middle keeps what he knew before', async () => { const o = make(), w = o.who; w.teach(); for (let i = 0; i < 200 && w.stage !== 'read'; i++) await wait(10); o.core.onHeard('Not now.', 0.1, false, false, { vec: like(o.me, 0.1), talk: 0.5 }); assert.equal(w.stage, ''); assert.equal(o.core.guide, null); assert.ok(w.view().known); });
test('he gets used to how you sound, but never drifts away to somebody else', () => {
  const o = make(), w = o.who, other = like(o.me, 0.5), before = w.look([{ vec: other, talk: 3 }]); for (let i = 0; i < 400; i++) w.judge([{ vec: like(o.me, 0.75), talk: 3 }]); assert.ok(w.print.heard > 300); assert.equal(before, 'you'); assert.equal(w.look([{ vec: like(o.me, 0.1), talk: 3 }]), 'guest');
  const n = w.print.heard; w.judge([{ vec: like(o.me, 0.5), talk: 3 }]); assert.equal(w.print.heard, n, 'a sentence that is only just yours teaches him nothing');
});
test('what you can say about it', () => {
  const o = make(), c = (t) => o.who.command(t)?.say; assert.match(c('who am I'), /I think that was you, Ada/, 'nothing was checked yet'); assert.match(c('listen to everybody'), /listen to everybody again/); assert.equal(o.cfg.get('knowVoice'), false); o.who.loaded = false; assert.match(c('only listen to me'), /Only you/); assert.equal(o.cfg.get('knowVoice'), true);
  assert.match(c('forget my voice'), /forgotten/); assert.ok(!fs.existsSync(o.who.file)); assert.match(c('who am I'), /Say: learn my voice/); for (const t of ['open my voice notes', 'learn how to cook', 'who is the president']) assert.equal(o.who.command(t), null, t);
});
test('the brain is told who spoke, with every sentence', async () => {
  const o = make(), told = async (f) => { const n = o.ran.length; await f(); await done(o); return o.ran.slice(n).find((x) => x[0] === 'brain')?.[1] || ''; }, ask = 'Jarvis, tell me something about the history of Milan.';
  assert.match(await told(() => hear(o, ask, 0.7)), /^\[[^\]]*; spoken, voice check: this is the owner\] tell me/i); assert.match(await told(() => hear(o, ask, 0.4)), /voice check: probably the owner/); assert.equal(await told(() => hear(o, ask, 0.1)), '', 'a guest never gets to it');
  assert.match(await told(() => o.core.take('tell me something about Milan')), /; typed or clicked/); assert.match(await told(() => o.core.take('tell me something about Milan', { by: 'clock' })), /; started by the clock/);
  o.who.turn(false); await wait(5); assert.match(await told(() => hear(o, ask, 0.1)), /switched off by the owner, so it could be anybody/); o.who.turn(true); await wait(5); assert.equal(o.who.on, true); o.who.loaded = false; assert.match(await told(() => hear(o, ask, 0.7)), /not running at the moment/); o.who.forget(); assert.match(await told(() => hear(o, ask, 0.7)), /not taught you their voice yet/);
  assert.ok(!o.ran.some((x) => x[0] === 'brain' && /0\.\d{2}/.test(x[1])), 'no numbers of the voice leave the computer');
});
test('asked who is talking, he says what the check found, and nothing nicer', async () => {
  const o = make(), said = async (f) => { const n = o.ui.length; await f(); await done(o); return o.ui.slice(n).filter((x) => x.t === 'reply').map((x) => x.delta).join(' '); };
  assert.match(await said(() => hear(o, 'Jarvis, can you verify my voice?', 0.7)), /That was you, Ada\. .* I am sure/); assert.deepEqual(o.who.view().last, { is: 'you', sure: true }); assert.equal(o.sent.length, 0, 'a question does not start the lesson');
  assert.match(await said(() => hear(o, 'Jarvis, did you recognise my voice?', 0.4)), /I think that was you/); assert.match(await said(() => o.core.take('who am I')), /You typed that/); await said(() => hear(o, 'Jarvis, who am I?', 0.1)); assert.deepEqual(o.who.view().last, { is: 'guest', sure: false });
  for (const t of ['What is the voice verification result', 'whose voice is this', 'is this my voice', 'do you know who is talking', 'did you check that it was me', 'verify my voice', 'can you hear that it is me', 'what does the voice check say']) assert.match(o.who.command(t, 'sure')?.say || '', /That was you/, t);
  for (const t of ['what is voice recognition software good for in a big company with many people', 'what is voice recognition', 'who is the president', 'check my mails', 'is this my file', 'tell me who won', 'do you know who I met yesterday']) assert.equal(o.who.command(t, 'sure'), null, t);
  assert.equal(o.ran.length, 0, 'the brain is not needed for that');
});
test('while he shows what is new, a voice he is not sure about cannot give orders either', async () => {
  const { News } = require('../app/main/news'), order = 'Jarvis, open the documents folder.';
  for (const [alike, does] of [[0.4, 0], [0.7, 1]]) { const o = make(), n = o.core.news = new News({ core: o.core, store: { get: () => '', set() {} }, version: '1.8.0', free: async () => {} }); n.show(); n.up(); await wait(20); assert.equal(typeof o.core.guide, 'function'); hear(o, order, alike); await done(o); assert.equal(o.core.guide, null); assert.equal(o.ran.length, does, `alike ${alike}`); }
});
test('how much of a sentence was heard', () => { assert.equal(share('Three blue birds', 'three blue birds'), 1); assert.ok(share(LINES[1], 'tree blue bird sat on the old bridge and watched the boat') > 0.7); assert.ok(share(LINES[1], 'open spotify please') < 0.2); });
