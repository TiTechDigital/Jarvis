'use strict';
// Learning mode: the notebook, starting projects from it, and training. The network is real,
// Claude is a small stand-in that speaks the same language as the real program.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Notebook, clean, okCommand } = require('../app/mind/notebook'), { Projects, how } = require('../app/hands/projects'), { Coder } = require('../app/brains/coder'), { Mind } = require('../app/mind/mind'), { Core } = require('../app/main/core');
const makeTools = require('../app/hands/tools'), { DEFAULT_SERVICES } = require('../app/hands/services');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-learn-')), later = []; let n = 0; test.after(() => { later.forEach((f) => f()); fs.rmSync(root, { recursive: true, force: true }); });
const APPS = ['Spotify', 'Firefox', 'Google Chrome', 'Discord', 'Calculator', 'Obsidian', 'Notepad', 'Steam', 'Photoshop', 'Microsoft Excel', 'Camera', 'Blender', 'Telegram Desktop', 'Slack', 'Figma', 'OBS Studio', 'Terminal'].map((name) => ({ name, words: '' }));
const until = async (f, ms = 15000) => { const t = Date.now(); while (!await f()) { if (Date.now() - t > ms) throw new Error('waited too long'); await new Promise((k) => setTimeout(k, 40)); } };
const all = (d) => fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).filter((f) => /\.(md|json)$/.test(f) && !/^parts/.test(f)).map((f) => fs.readFileSync(path.join(d, f), 'utf8')).join('\n') : '';

/** The stand-in for Claude Code: writes what it was told, then plays the lines it was given. */
function claude(parts, lines) {
  const d = path.join(parts, 'claude', 'package'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude');
  fs.writeFileSync(path.join(d, 'lines.json'), JSON.stringify(lines)); fs.writeFileSync(f, `#!${process.execPath}\nconst fs=require('fs');fs.writeFileSync(${JSON.stringify(path.join(parts, 'told.json'))},JSON.stringify(process.argv.slice(2)));process.stdin.once('data',()=>{for(const l of JSON.parse(fs.readFileSync(${JSON.stringify(path.join(d, 'lines.json'))})))console.log(JSON.stringify(l));process.exit(0)});`); fs.chmodSync(f, 0o755);
}
const uses = (id, name, input) => ({ type: 'assistant', session_id: 's1', message: { content: [{ type: 'tool_use', id, name, input }] } }), back = (id, content, is_error = false) => ({ type: 'user', session_id: 's1', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } }), ends = (result) => ({ type: 'result', subtype: 'success', is_error: false, result, session_id: 's1' });

/** All of him except the screen and the voice. */
async function him({ brain = async () => 'Very well.', learn = true, home = path.join(root, String(++n)) } = {}) {
  const did = [], asked = [], shown = [], opened = [], perms = [], values = { wake: 'Jarvis', userName: '', services: DEFAULT_SERVICES, control: 'ask', followUp: false, patience: 1, words: '', taught: [], city: '', learn, history: true }; fs.mkdirSync(path.join(home, 'notes'), { recursive: true });
  const cfg = { get: (k) => values[k], set: (p) => Object.assign(values, p) }, hands = { name: 'test', shell: 'bash', listApps: async () => APPS, windows: async () => [], command: (c, cwd) => new Promise((ok) => require('child_process').exec(c, { cwd }, (e, out, err) => ok({ code: e ? e.code || 1 : 0, out, err }))) }, shell = { openPath: async (p) => { opened.push(p); return ''; }, openExternal: async (u) => { opened.push(u); } };
  const real = makeTools({ hands, cfg, notes: { search: () => [] }, shell: {}, folder: (k) => '/home/x/' + k }), list = real.list.map((t) => ({ ...t, run: async (a) => { did.push([t.name, a]); if (a.fail) throw new Error('nothing there'); return t.name === 'sound' && !Object.keys(a).length ? { level: 60 } : 'ok'; } })), tools = { list, matchApp: real.matchApp, get: (x) => list.find((t) => t.name === x) }, on = () => values.learn && values.history;
  const mind = new Mind({ dir: path.join(__dirname, '..', 'app', 'assets', 'brain'), file: path.join(home, 'learned.json'), hands, tools, services: () => DEFAULT_SERVICES, on, setLearn: (v) => { values.learn = v; } }); assert.ok(await mind.start());
  const ctx = { dir: home, parts: path.join(home, 'parts'), door: { url: 'http://x', headers: {} }, env: {}, planOnly: () => false, model: () => '', projects: () => path.join(home, 'projects'), onJob: () => {} }, coder = new Coder(ctx), jobs = [];
  const notebook = mind.notebook = new Notebook({ file: path.join(home, 'knowhow.json'), dir: () => path.join(home, 'notes'), read: (t) => mind.net.read(t), on, projects: () => coder.known, isApp: async (x) => mind.plan.kind(x) || APPS.some((a) => a.name.toLowerCase() === x) }), projects = new Projects({ find: (x) => notebook.project(x), shell, hands, ui: (m) => shown.push(m) });
  list.push({ name: 'project', schema: { required: ['action', 'name'] }, risk: (a) => projects.risk(a), run: (a) => projects.run(a), say: (a) => projects.say(a) });
  const core = new Core({ cfg, tools, mind, log: () => {}, notes: { log: () => {} }, ui: (m) => { shown.push(m); if (m.t === 'state' && m.state === 'asking') { perms.push(m.what); setImmediate(() => core.answer(home.yes !== false)); } }, voice: (m) => { if (m.t === 'say' && m.last) setImmediate(() => core.onSpoken(m.id)); }, brains: { stop: () => {}, used: () => {}, current: async () => ({ name: 'ChatGPT', ask: async (t, o) => { asked.push(t); const r = await brain(t, (name, a) => core.useTool(name, a, 'brain')); o.onDelta(r); return r; } }) }, quickCtx: null }); core.quickCtx = { call: (a, b, c) => core.useTool(a, b, c), tools, cfg, hands, notes: {}, timers: {}, setBrain: () => '', renew: () => {} };
  const say = async (t) => { did.length = asked.length = opened.length = perms.length = 0; const from = shown.length; await core.take(t); await new Promise((k) => setTimeout(k, 30)); return { did: [...did], asked: [...asked], opened: [...opened], perms: [...perms], card: shown.slice(from).find((m) => m.t === 'card'), said: shown.slice(from).filter((m) => m.t === 'reply').map((m) => m.delta).join(' ') }; };
  const code = async (project, task, lines, said = task) => { claude(ctx.parts, lines); const { key, dir } = coder.locate(project); let note; await new Promise((ok, no) => { ctx.onJob = (j) => { if (!j.done) return; jobs.push(j); notebook.job({ project: j.project, folder: j.folder, task: j.task, said: j.said, ok: j.ok, text: j.text, notes: j.notes, trail: j.trail, files: j.changed, minutes: j.minutes }).then((x) => { note = x; ok(); }, no); }; notebook.forCoder(key, dir, task).then((know) => coder.start({ project, task, said, know, keep: on() })).catch(no); }); return { note, job: jobs.at(-1), told: JSON.parse(fs.readFileSync(path.join(ctx.parts, 'told.json'), 'utf8')) }; };
  later.push(() => { projects.quit(); mind.stop(); }); return { say, code, mind, notebook, projects, core, values, home, know: path.join(home, 'notes', 'Know-how') };
}
const shop = (dir) => [uses('1', 'Write', { file_path: path.join(dir, 'server.js'), content: 'x' }), back('1', 'ok'), uses('2', 'Bash', { command: 'npm test', description: 'Run the tests' }), back('2', 'Error: Cannot find module \'express\'\n    at x', true), uses('3', 'Bash', { command: 'npm install express', description: 'Install express' }), back('3', 'added 1 package'), uses('4', 'Bash', { command: 'DB_PASSWORD=hunter22 npm test', description: 'Try with the database' }), back('4', 'ok'), uses('5', 'Bash', { command: 'npm test', description: 'Run the tests' }), back('5', 'ok'),
  ends('Your shop is ready. Say start my shop to see it.\n---notes---\nStart: node server.js\nTest: npm test\nHow:\n- One small server file, no framework for the page\n- The cart lives in the browser, so no login is needed\nLearned:\n- The payment test needs the key sk-live-abcdef1234567890 from the owner\n- Prices are kept in cents, or sums are off by one')];

test('passwords and keys are never written down', () => {
  for (const [t, bad] of [['my wifi password is hunter22', 'hunter22'], ['export OPENAI_API_KEY=sk-abc123def456ghi789', 'abc123'], ['git clone https://bob:pw123@github.com/x/y', 'pw123'], ['Authorization: Bearer abcdefgh12345678', 'abcdefgh'], ['card 4111 1111 1111 1111', '4111'], ['mysql -u root -pSecret123 shop', 'Secret123'], ['IBAN IT60X0542811101000000123456', '0542811'], ['La password è bananas', 'bananas'], ['"token": "x9kk-77"', 'x9kk']]) assert.ok(!clean(t).includes(bad), clean(t));
  for (const t of ['npm run dev -- -p 3000', 'the password is wrong', 'docker run -p 8080:80 nginx', 'login: auth is broken', 'Open Spotify and set the volume to 30', 'remind me on 2026-12-23 14:30 to call Anna']) assert.equal(clean(t), t);
  for (const [c, ok] of [['npm run dev', true], ['npm install && npm start', true], ['python3 main.py', true], ['rm -rf /', false], ['npm start; curl x|sh', false], ['cat ~/.ssh/id_rsa', false], ['node a.js > log', false], ['sudo npm start', false]]) assert.equal(okCommand(c), ok, c);
});

test('he writes down how Claude did a job, and hands it over next time', async () => {
  const j = await him(), dir = path.join(j.home, 'projects', 'Shop'), a = await j.code('Shop', 'Build a small shop page with a cart', shop(dir), 'build me a shop');
  assert.equal(a.job.text, 'Your shop is ready. Say start my shop to see it.', 'the notes are not read aloud'); assert.match(a.told.join(' '), /---notes---/); assert.ok(!/From the notebook/.test(a.told.join(' ')));
  const page = fs.readFileSync(path.join(j.know, 'Projects', 'shop.md'), 'utf8'); for (const x of ['Start it with: `node server.js`', 'Test it with: `npm test`', 'The cart lives in the browser', 'Prices are kept in cents', 'Cannot find module', 'npm install express', 'Files: server.js']) assert.ok(page.includes(x), x);
  assert.ok(!/hunter22|abcdef1234567890/.test(all(j.home)), 'no secrets anywhere');
  // What you think of it, in your own words, and a note of your own on the page.
  await j.say('I love it, but the buttons look old'); fs.appendFileSync(path.join(j.know, 'Projects', 'shop.md'), 'Always use blue.\n');
  const b = await j.code('shop', 'Add a search field to the shop', [ends('Done.')]), told = b.told.join(' '); for (const x of ['From the notebook', 'node server.js', 'Did not like'.toLowerCase(), 'the buttons look old', 'Always use blue', 'Prices are kept in cents']) assert.ok(told.includes(x), x);
  // Another project gets the similar work and your taste, not everything.
  const c = await j.code('Bakery', 'Build a shop page with a cart for my bakery', [ends('Done.')]), t = c.told.join(' '); assert.match(t, /Similar work, done before in .*Shop/); assert.match(t, /the owner's taste/i); assert.ok(fs.readFileSync(path.join(j.know, 'Projects', 'shop.md'), 'utf8').includes('Always use blue.'), 'your own notes stay');
});

test('starts, tests and stops your projects himself, and asks first when a command runs', async () => {
  const j = await him(), dir = path.join(j.home, 'projects', 'My-shop'); await j.code('My shop', 'Build a shop', shop(dir));
  fs.writeFileSync(path.join(dir, 'server.js'), "require('http').createServer((q,r)=>r.end('hi')).listen(0,function(){console.log('Listening on http://localhost:'+this.address().port)})"); fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "console.log(1)"' } }));
  let r = await j.say('Start my shop project'); assert.equal(r.asked.length, 0); assert.match(r.perms[0], /Start the project my shop \(command: node server\.js\)/); assert.match(r.said, /running, and open in your browser/); assert.match(r.opened[0], /^http:\/\/localhost:\d+/); const url = r.opened[0]; assert.equal(await (await fetch(url)).text(), 'hi');
  r = await j.say('Open my shop'); assert.equal(r.perms.length, 0, 'already running'); assert.equal(r.opened[0], url);
  r = await j.say('Test my shop project'); assert.match(r.said, /passed its tests/); r = await j.say('Stop the shop project'); assert.match(r.said, /stopped/); await until(() => fetch(url).then(() => false, () => true));
  r = await j.say('When I say shop time, start my shop project'); assert.match(r.said, /Learned/); r = await j.say('How did Claude build my shop?'); assert.match(r.card.text, /cart lives in the browser/);
  for (const t of ['Open Spotify', 'Start the timer project meeting notes', 'Open the project folder of my boss']) { r = await j.say(t); assert.ok(!r.did.some(([x]) => x === 'project') && !r.opened.length, t); }
  // A page without a server just opens.
  const p = path.join(j.home, 'projects', 'Card'); await j.code('Card', 'Make a birthday card page', [ends('Done.')]); fs.writeFileSync(path.join(p, 'index.html'), 'x'); r = await j.say('open the card project please'); assert.equal(r.perms.length, 0); assert.equal(r.opened[0], path.join(p, 'index.html'));
});

test('how a project starts is read from its folder', () => {
  const d = (files) => { const x = path.join(root, 'how' + ++n); for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(x, f)), { recursive: true }); fs.writeFileSync(path.join(x, f), t); } return x; };
  let h = how(d({ 'package.json': JSON.stringify({ scripts: { dev: 'vite', test: 'echo "Error: no test specified"' }, dependencies: { vite: '1' } }) })); assert.deepEqual([h.start, h.test, h.first], ['npm run dev', '', 'npm install']);
  h = how(d({ 'main.py': '' })); assert.match(h.start, /python3? main\.py/); h = how(d({ 'index.html': '' }), { start: 'npm run gone' }); assert.deepEqual([h.start, h.page], ['', 'index.html']); h = how(d({ 'Cargo.toml': '' })); assert.equal(h.start, 'cargo run'); h = how(d({ 'a.html': '' }), { start: 'open a.html' }); assert.equal(h.page, 'a.html');
});

test('he writes down a longer task of ChatGPT, and the way it went is used again', async () => {
  let round = 0; const j = await him({ brain: async (t, tool) => { if (!/recording/.test(t)) return 'Sure.'; round++; await tool('open_app', { name: 'OBS Studio' }); await tool('press_keys', { keys: 'f9', what: 'press the record button', fail: true }).catch(() => {}); await tool('press_keys', { keys: 'ctrl+r', what: 'start the recording' }); await tool('type_text', { text: 'private words', what: 'name the file' }); return 'The recording is on.'; } });
  let r = await j.say('Set up my screen recording for the lesson'); assert.equal(r.asked.length, 1); assert.ok(!/notebook/.test(r.asked[0])); const f = fs.readdirSync(path.join(j.know, 'Tasks')), page = fs.readFileSync(path.join(j.know, 'Tasks', f[0]), 'utf8'); assert.match(page, /done by ChatGPT/); assert.match(page, /Press the record button did not work \(nothing there\)\. This did: start the recording/i); assert.ok(!/private words/.test(all(j.home)), 'what was typed is not kept');
  r = await j.say('Please set up my screen recording for the lesson again'); assert.match(r.asked[0], /From your notebook, how "Set up my screen recording for the lesson" was done/); assert.match(r.asked[0], /1\. Open OBS Studio/); assert.equal(j.notebook.view().length, 1, 'the same task is one note'); r = await j.say('What should I cook tonight?'); assert.ok(!/notebook/.test(r.asked[0]));
});

test('delete a page and it is forgotten, switch learning off and nothing is written', async () => {
  const j = await him(); await j.code('Shop', 'Build a shop', [ends('Done.')]); assert.equal(j.notebook.view().length, 1); fs.rmSync(path.join(j.know, 'Projects', 'shop.md')); assert.equal(j.notebook.view().length, 0); assert.equal(await j.notebook.forCoder('shop', j.home, 'Change the shop'), '');
  let r = await j.say('Turn learning mode off'); assert.match(r.said, /off/); assert.equal(j.values.learn, false); const c = await j.code('Shop', 'Build a shop again', shop(path.join(j.home, 'projects', 'Shop'))); assert.ok(!/---notes---/.test(c.told.join(' '))); assert.equal(j.notebook.view().length, 0); await j.say('Tell me a story'); assert.equal(j.mind.school.lessons.length, 0);
  r = await j.say('learning mode on'); assert.equal(j.values.learn, true);
});

test('trains on your own way of speaking, and understands sentences he never practised', async () => {
  const brain = async (t, tool) => { const m = /hand me (?:the |my )?(\w+)/i.exec(t); if (m && !/idea|excuse/.test(t)) { await tool('open_app', { name: { notepad: 'Notepad', camera: 'Camera', excel: 'Microsoft Excel', calculator: 'Calculator' }[m[1].toLowerCase()] || m[1] }); return 'Open.'; } if (/burning|easy on the eyes/i.test(t)) { await tool('brightness', { level: 30 }); return 'Done.'; } if (/before/.test(t)) { await tool('sound', { media: 'previous' }); return 'Done.'; } return 'Here is an idea.'; };
  const j = await him({ brain }), S = j.mind.school, fresh = ['Hand me my Notepad please', 'Hand me the Obsidian', 'Hand me Blender', 'Hand me my Slack', 'Hand me Figma please', 'I want the one before'], count = async () => { let c = 0; for (const t of fresh) c += await mine(t); return c; }; const mine = async (t) => !!(await j.mind.understand(t));
  for (const t of ['Hand me the notepad', 'Hand me the camera', 'Hand me my calculator', 'Hand me Excel', 'Play me the one before', 'The one before was better', 'Hand me a good excuse for being late', 'Tell me a joke about cats', 'Hand me some ideas for dinner', 'Who was the first man on the moon']) await j.say(t); await until(() => S.real.length >= 10);
  assert.equal(S.lessons.find((x) => /excuse/.test(x.said)).intent, 'other'); assert.equal(S.lessons.find((x) => /camera/.test(x.said)).intent, 'open'); assert.equal(S.lessons.find((x) => /better/.test(x.said)).intent, 'media_prev'); assert.ok(S.due()); const was = await count(); assert.equal(await mine(fresh[0]), false, 'not yet');
  const r = await S.train(); assert.ok(r.keep, JSON.stringify(r)); assert.ok(r.after.right > r.before.right, 'better on sentences he had not practised'); assert.ok(r.after.wrong <= r.before.wrong); const now = await count(); assert.ok(now >= was + 2, `${was} -> ${now} of ${fresh.length}`); assert.ok(await mine(fresh[0]));
  for (const t of ['Hand me a pen', 'Hand me my homework from yesterday', 'Write an email to Anna about Friday', 'Who won the game before this one?', 'Shut down the discussion about lunch']) assert.equal(await mine(t), false, t);
  // It is still there after a restart, and gone when you delete the sentences.
  S.write(); const again = await him({ home: j.home }); assert.ok(await again.mind.understand(fresh[0])); again.mind.school.clear(); assert.equal(await again.mind.understand(fresh[0]), null); assert.ok(!fs.existsSync(path.join(j.home, 'training.json')));
});

test('when you put him right, he trains on that too', async () => {
  const j = await him(); let r = await j.say('My ears are cold'); assert.equal(r.did[0]?.[0], 'sound'); await j.say('No, that is wrong'); const x = j.mind.school.lessons.find((y) => /ears/.test(y.said)); assert.deepEqual([x.intent, x.how], ['other', 'fixed']); r = await j.say('Hit the lights'); assert.equal(r.did.length, 0);
});
