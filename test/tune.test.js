'use strict';
// He looks at the computer and sets himself up for it: what he decides, what he tries, and what you can say.
const test = require('node:test'), assert = require('node:assert'), os = require('os');
const { Tune, decide, fewest, counts, card, plain } = require('../app/main/tune'), { nice } = require('../app/hands/busy'), { clause } = require('../app/voice/aloud'), { Sentences } = require('../app/main/words');
const t = (n, ms, secs = 4.2) => ({ n, ms, secs, cpu: ms * n }), pc = (x = {}) => ({ cpu: 'Test', cores: 8, memory: 16, spare: 8, graphics: 'Test card', soft: false, picture: 2, battery: null, ...x });

test('he takes the fewest threads that are nearly as fast as the fastest', () => {
  assert.equal(fewest([t(1, 1000), t(2, 560), t(3, 520), t(4, 700)]).n, 2, 'three are only a little faster'); assert.equal(fewest([t(1, 1000), t(2, 990)]).n, 1); assert.equal(fewest([t(1, 1000), t(2, 600), t(4, 300)]).n, 4); assert.equal(fewest([]), null);
  assert.ok([1, 2, 4, 8, 16].every((c) => counts(c)[0] === 1 && Math.max(...counts(c)) <= Math.max(2, c)), 'never more threads than the computer has');
});
test('a small computer and a big one get something different', () => {
  const small = decide(pc({ cores: 4, soft: true }), { voice: [t(1, 1500), t(2, 1400)], ears: [t(1, 900), t(2, 850)] }), big = decide(pc(), { voice: [t(1, 600), t(2, 330)], ears: [t(1, 260), t(2, 150)] });
  assert.deepEqual(small.threads, { voice: 1, ears: 1 }); assert.equal(small.steps, 5); assert.ok(small.draw < big.draw); assert.ok(small.along > big.along, 'he reads along less often'); assert.deepEqual(big.threads, { voice: 2, ears: 2 }); assert.equal(big.draw, 60);
  assert.equal(decide(pc({ battery: { level: 50, used: true } }), { voice: [], ears: [] }).draw, 30); assert.deepEqual(decide(pc(), { voice: [t(1, 600), t(3, 300)], ears: [] }).threads, { voice: 3, ears: 2 }, 'the hearing was not tried');
});
test('what matters more to you counts', () => {
  const tried = { voice: [t(1, 700), t(2, 400)], ears: [t(1, 400), t(2, 220)] }, a = decide(pc(), tried, 'least'), b = decide(pc(), tried, 'best');
  assert.deepEqual(a.threads, { voice: 1, ears: 1 }); assert.deepEqual(b.threads, { voice: 2, ears: 2 }); assert.ok(a.steps < b.steps); assert.ok(a.draw < b.draw); assert.ok(a.along > b.along);
  assert.equal(decide(pc(), { voice: [t(1, 3000), t(2, 1600)], ears: [] }, 'least').threads.voice, 2, 'but never so little that he starts to stutter');
});
test('names without the noise around them', () => {
  assert.equal(card('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel UHD Graphics 620'); assert.equal(card('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), ''); assert.equal(card(''), '');
  assert.equal(plain('Intel(R) Core(TM) i5-8250U CPU @ 1.60GHz'), 'Intel Core i5-8250U');
});
function make(o = {}) {
  const data = {}, x = { asked: [], used: [], ui: [], said: [], opened: 0 }, tune = new Tune({ cfg: { get: (k) => data[k], set: (p) => Object.assign(data, p) }, ui: (m) => x.ui.push(m), look: async () => pc(), other: async () => o.busy || [], probe: async ({ what, n, sound }) => { x.asked.push([what, n, !!sound]); return o.probe ? o.probe(what, n) : { ms: 1000 / Math.min(n, 2), cpu: 1000, secs: 4, ...(what === 'voice' ? { sound: new Float32Array(3) } : {}) }; }, apply: async (s, changed) => x.used.push([s, changed]), open: () => x.opened++, say: async (l) => x.said.push(l), mine: () => ({ cpu: 23.6, memory: 1800, parts: [{ say: 'hearing and speaking', cpu: 18 }, { say: 'drawing myself', cpu: 4 }] }), ...o.more });
  return { ...x, x, tune, data };
}
test('he tries as long as it gets faster, reads back what he said himself, and uses the result', async () => {
  const o = make(); assert.equal(o.tune.due, true); await o.tune.run(); const tried = (w) => o.asked.filter((x) => x[0] === w).map((x) => x[1]);
  if (os.cpus().length > 2) { assert.deepEqual(tried('voice'), [1, 2, counts(os.cpus().length)[2]]); } assert.ok(o.asked.filter((x) => x[0] === 'ears').every((x) => x[2]), 'the hearing gets the sentence of the voice'); assert.equal(o.used.length, 1); assert.equal(o.used[0][0].threads.voice, 2); assert.equal(o.used[0][1], true);
  assert.equal(o.tune.due, false, 'once is enough for one computer'); o.data.tune.host = 'another'; assert.equal(o.tune.due, true, 'but not for another'); assert.equal(o.tune.view().on, false); assert.ok(o.ui.some((m) => m.view.on && m.view.step === 'ears'), 'you can watch');
  await o.tune.run(); assert.equal(o.used[1][1], false, 'nothing has changed'); await o.tune.wish('least'); assert.equal(o.used[2][0].threads.voice, 1); assert.equal(o.asked.length, 2 * o.asked.length / 2); await o.tune.wish('nonsense'); assert.equal(o.data.tune.wish, 'least');
});
test('by himself he stops at once when you need him, and a part that does not start spoils nothing', async () => {
  let free = true; const o = make({ probe: (w, n) => { free = false; return { ms: 500, cpu: 1, secs: 4 }; }, more: { free: () => free } }); assert.equal(await o.tune.run('himself'), null); assert.equal(o.asked.length, 1); assert.equal(o.used.length, 0); assert.equal(o.tune.due, true, 'he tries again later'); assert.equal(o.tune.on, null);
  const p = make({ probe: () => { throw new Error('no'); } }); await p.tune.run(); assert.equal(p.used.length, 1); assert.deepEqual(p.used[0][0].threads, {}, 'then he stays as he was');
});
test('what you can say, and what he answers', async () => {
  for (const s of ['Scan my PC', 'look at this computer', 'Jarvis can you check my computer'.replace('Jarvis ', ''), 'tune yourself for this computer', 'make yourself faster', 'optimise yourself', 'you are too slow', 'adapt to my laptop']) { const o = make(); assert.deepEqual(o.tune.command(s), { say: '', quiet: true }, s); assert.equal(o.x.opened, 1); await o.tune.on; await new Promise((k) => setTimeout(k, 5)); assert.equal(o.said.length, 1); assert.match(o.said[0], /I have set myself up for it\.$/); assert.ok(!/undefined|NaN/.test(o.said[0]), o.said[0]); }
  const o = make({ busy: [{ name: 'Chrome', cpu: 48, memory: 900 }] }); o.tune.command('scan my computer'); await o.tune.on; await new Promise((k) => setTimeout(k, 5)); assert.match(o.said[0], /Chrome uses 48 percent of the processor/);
  assert.match(o.tune.command('how much processor do you use').say, /I use 24 percent of the processor and 1\.8 gigabytes of memory\. Most of that is hearing and speaking/); for (const s of ['open my computer', 'scan this document', 'what uses the most memory in my phone', 'check my mails', 'make it faster', 'play some music']) assert.equal(o.tune.command(s), null, s);
});
test('how long you wait is the middle of the last twenty answers', () => { const o = make(); assert.equal(o.tune.mid('brain'), null); for (const x of [900, 1100, 60000, -1, 1000, NaN]) o.tune.waited('brain', x); assert.equal(o.tune.mid('brain'), 1100); for (let i = 0; i < 40; i++) o.tune.waited('voice', 500); assert.equal(o.tune.waits.voice.length, 20); });
test('busy programs: only those that matter, without his own', () => {
  const l = nice([{ n: 'chrome', c: 1.6, m: 9e8 }, { n: 'TiJarvis', c: 3, m: 1 }, { n: 'Idle', c: 9, m: 1 }, { n: 'MsMpEng', c: 0.8, m: 2e8 }, { n: 'notepad', c: 0.01, m: 1e7 }], 1, 4); assert.deepEqual(l.map((x) => [x.name, x.cpu]), [['Chrome', 40], ['The virus check of Windows', 20]]);
});
test('a long sentence begins at its first pause, so that he starts sooner', () => {
  assert.deepEqual(clause('You have three meetings today, and the first one starts at nine.'), ['You have three meetings today,', 'and the first one starts at nine.']); assert.equal(clause('I have opened Spotify for you.'), null); assert.equal(clause('It costs one thousand, 200 euros in the shop near you.'), null);
  const c = clause('The big red book that you were looking for is on the table when you come home tonight.'); assert.ok(c && c[0].endsWith(',') && c[1].startsWith('when')); assert.equal(clause('Yes, of course.'), null);
  const out = [], s = new Sentences((x) => out.push(x)); for (const w of 'Yes. You have three meetings today, and the first one starts at half past nine. It will rain, so take a jacket.'.match(/\s*\S+/g)) s.push(w); s.end(); assert.deepEqual(out, ['Yes.', 'You have three meetings today,', 'and the first one starts at half past nine.', 'It will rain, so take a jacket.'], 'after a short first word there is no gap either');
});
