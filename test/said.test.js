'use strict';
// Every sentence the README promises for missions, undo, the voice and skills has to be understood without an AI.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Missions } = require('../app/main/mission'), { Undo } = require('../app/hands/undo'), { Who } = require('../app/main/who'), { Skills } = require('../app/mind/skills');
const rows = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8').split('\n').map((l) => /^\| ([^|]+) \| (".*") \|$/.exec(l)).filter(Boolean).map((m) => [m[1], [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1])]));
const bare = (C, x) => Object.assign(Object.create(C.prototype), x), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'said-'));
test('missions', () => {
  const l = rows['Something bigger'], done = []; assert.ok(l?.length >= 4); const make = (state) => { const M = new Missions({ dir, briefs: {} }); if (state) M.list = [{ id: 'a', title: 'Shop', state, steps: [{ title: 'One', state: 'run' }], brief: {} }]; M.start = (w) => { done.push('start ' + w); return { say: 'x' }; }; M.act = (a, b) => { done.push(`${a} ${b || ''}`.trim()); return { say: 'x' }; }; M.show = () => {}; return M; };
  assert.ok(make().command(l[0])); for (const s of l.slice(1)) assert.ok(make('run').command(s), s); assert.deepEqual(done, ['start Build a website for my pizza shop', 'pause', 'add a page with pictures']);
});
test('undo', async () => {
  const l = rows['Taking it back'], done = []; assert.equal(l?.length, 3); const u = bare(Undo, { jobs: new Map(), now: () => Date.now(), front: () => true, groups: () => [{ key: 1, at: Date.now(), list: [{ project: 'shop', title: 'Shop' }] }, { key: 2, at: Date.now(), list: [{}] }], that: async () => { done.push('that'); return {}; }, many: async (g) => { done.push(`many ${g.length}`); return {}; }, ask: async (g) => { done.push(`ask ${g.list[0].project}`); return {}; } });
  for (const s of l) assert.ok(await u.command(s), s); assert.deepEqual(done, ['that', 'many 2', 'ask shop']);
});
test('voice', () => { const l = rows['Your voice'], done = []; assert.equal(l?.length, 3); const w = bare(Who, { print: [1], cfg: { get: () => '' }, teach: () => done.push('teach'), turn: (x) => done.push(`turn ${x}`) }); Object.defineProperty(w, 'here', { value: true }); Object.defineProperty(w, 'on', { value: true }); for (const s of l) assert.ok(w.command(s), s); assert.deepEqual(done, ['turn false', 'turn true']); });
test('skills', async () => { const l = rows.Skills, k = new Skills({ dir, clip: () => 'https://github.com/a/b', get: async () => { throw new Error('off'); } }); assert.equal(l?.length, 3); k.turn = () => {}; k.list = [{ id: 'pptx', name: 'pptx', about: 'Slides', on: true, files: {} }]; for (const s of l) assert.ok(k.command(s), s); await new Promise((r) => setTimeout(r, 20)); });
test('new versions', async () => {
  const { Update } = require('../app/main/update'), { News } = require('../app/main/news'), l = rows['New versions'], done = []; assert.equal(l?.length, 3); const u = bare(Update, { version: '1.8.0', check: async () => null }), n = bare(News, { show: () => done.push('shows') });
  for (const s of l.slice(0, 2)) { assert.equal(n.command(s), null, s); assert.ok(await u.command(s), s); } assert.ok(n.command(l[2])); assert.equal(await u.command(l[2]), null); await new Promise((r) => setTimeout(r, 80)); assert.deepEqual(done, ['shows']);
});
