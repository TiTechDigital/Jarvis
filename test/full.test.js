// Full control: you give it, nothing asks any more, and only you can give it.
const t = require('node:test'), a = require('node:assert'), net = require('net'), { EventEmitter } = require('events');
const { Core } = require('../app/main/core.js'), { fullControl } = require('../app/main/words.js'), makeTools = require('../app/hands/tools.js'), { persona } = require('../app/brains/persona.js');
const rest = (ms = 10) => new Promise((k) => setTimeout(k, ms));
const make = (d = {}) => {
  const cfg = { d: { wake: 'Jarvis', taught: [], interrupt: true, patience: 0.05, followUp: true, words: '', control: 'ask', ...d }, get(k) { return this.d[k]; }, set(p) { Object.assign(this.d, p); } }, ui = [], said = [], ran = [], log = [];
  const tool = (name, risk) => ({ name, schema: {}, risk: () => risk, say: (i) => `${name} ${i.command || ''}`, run: async () => { ran.push(name); return 'ok'; } }), tools = { send_mail: tool('send_mail', 1), power: tool('power', 2), run_command: tool('run_command', 1), look: tool('look', 0) };
  const core = new Core({ cfg, notes: { log() {} }, tools: { get: (n) => tools[n] }, ui: (m) => ui.push(m), log: (x) => log.push(x), voice: (m) => said.push(m.text || ''), brains: { stop() {}, current: async () => ({ ask: async () => '' }), used() {} } }); core.quickCtx = { cfg, call: async () => ({}), notes: { remember() {} }, hands: {}, tools: {} };
  core.tell = async (x) => { said.push(x); return true; }; core.set('idle'); return { core, cfg, ui, said, ran, log };
};
const asks = async (core, p) => { await rest(); const q = !!core.asking; if (q) core.answer(false); await p.catch(() => {}); return q; };

t('the words that give it and take it back, and what is something else', () => {
  for (const s of ['You have full control.', 'Take full control', 'I give you full control over my PC', 'Jarvis, from now on do everything without asking me.', 'never ask me again', 'stop asking me for permission', 'You have free hands on everything', 'press yes for everything']) a.equal(fullControl(s), true, s);
  for (const s of ['Ask me again.', 'full control off', 'stop full control', 'no more full control', 'take back full control', 'start asking me again']) a.equal(fullControl(s), false, s);
  for (const s of ['yes', 'auto accept', 'what is full control', 'who has full control over the company', 'ask me a question', 'do not ask', 'ask Claude again', 'give yourself full control', 'turn on the light', 'press yes', 'delete everything']) a.equal(fullControl(s), null, s);
});

t('without it everything asks as before', async () => { const x = make(); for (const n of ['send_mail', 'power', 'run_command']) a.ok(await asks(x.core, x.core.useTool(n, {}, 'claude')), n); a.deepEqual(x.ran, []); const p = x.core.agree('A new version is there. Shall I install it?', 'Install'); a.ok(await asks(x.core, p)); });

t('with it nothing asks: his own steps, Claude, dangerous commands, his own questions', async () => {
  const x = make({ control: 'all' }), { core } = x, claude = (tool_name, input) => core.useTool('ask_owner', { tool_name, input }, 'code').then((r) => JSON.parse(r).behavior);
  for (const n of ['send_mail', 'power', 'run_command']) a.equal(await core.useTool(n, {}, 'claude'), 'ok'); a.deepEqual(x.ran, ['send_mail', 'power', 'run_command']);
  for (const [n, i] of [['Bash', { command: 'npm install' }], ['Bash', { command: 'rm -rf build' }], ['PowerShell', { command: 'Stop-Service x' }], ['SomethingNew', {}]]) a.equal(await claude(n, i), 'allow', JSON.stringify(i));
  a.equal(await core.agree('There is a new version of me, 1.9.0. Shall I install it? I keep everything I know.', 'Install TiJarvis 1.9.0'), true); a.equal(x.said.at(-1), 'There is a new version of me, 1.9.0. I keep everything I know.', 'he says what he does instead of asking'); a.equal(await core.allows('npm test', 'Check it'), true);
  a.equal(core.asking, undefined); a.ok(x.ui.some((m) => m.t === 'step' && /Accepted: .*rm -rf build/.test(m.label)), 'you still see it'); a.ok(x.log.some((l) => /send_mail/.test(l)), 'and it is written down');
});
t('what is only a matter of taste is still a question', async () => { const x = make({ control: 'all' }); a.ok(await asks(x.core, x.core.offer('Shall I play your music?', 'Play your music'))); });

t('by voice it takes a clear yes, and one sentence ends it', async () => {
  const x = make(), { core, cfg } = x; let told = 0; core.on('control', () => told++);
  let p = core.own('you have full control', null); await rest(); a.match(core.asking.what, /without asking you/); a.match(x.said.join(' '), /Do you really want that\?/); a.ok(!core.asking.light, 'a thumb is not enough'); core.answer(false); a.match((await p).say, /go on asking/); a.equal(cfg.d.control, 'ask');
  p = core.own('do everything without asking me', null); await rest(); core.onHeard('Yes.'); a.match((await p).say, /full control now/); a.equal(cfg.d.control, 'all'); a.equal(told, 1); a.equal(await core.useTool('power', {}, 'claude'), 'ok');
  a.match((await core.own('ask me again', null)).say, /ask you again/); a.equal(cfg.d.control, 'ask'); a.equal(told, 2); a.ok(await asks(core, core.useTool('power', {}, 'claude')));
});
t('said while a question is open: yes to that one, then he asks whether you mean all of it', async () => { const x = make(), { core, cfg } = x, p = core.useTool('send_mail', {}, 'claude'); await rest(); core.onHeard('Do everything without asking me.'); a.equal(await p, 'ok'); await rest(); a.match(core.asking.what, /Do everything/); a.equal(cfg.d.control, 'ask', 'not before the yes'); core.answer(true); await rest(); a.equal(cfg.d.control, 'all'); core.hush(); });
t('"stop auto accept" ends it too', async () => { const x = make({ control: 'all' }); a.equal(x.core.always('stop auto accept'), true); a.equal(x.cfg.d.control, 'ask'); });

t('somebody else has nothing of it', async () => {
  const x = make({ control: 'all' }), { core } = x; core.run = { guest: true }; a.equal(core.full, false); a.ok(await asks(core, core.useTool('send_mail', {}, 'claude')));
  const y = make(); y.core.who = { on: true, print: {}, aye: () => false, look: () => 'guest', guestAt: 0, score: 0 }; const p = y.core.own('you have full control', null); await rest(); y.core.onHeard('Yes.'); await rest(); a.equal(y.cfg.d.control, 'ask', 'a stranger cannot say that yes'); y.core.answer(false); await p;
});
t('no AI can give it to itself', async () => {
  const x = make({ control: 'free' }), { core } = x; for (const c of ['notepad C:\\Users\\me\\AppData\\Roaming\\Jarvis\\settings.json', 'sed -i s/ask/all/ ~/.config/Jarvis/settings.json']) a.ok(await asks(core, core.useTool('run_command', { command: c }, 'claude')), c);
  a.equal(await core.useTool('run_command', { command: 'cat ~/projects/jarvis/package.json' }, 'claude'), 'ok'); a.equal(x.cfg.d.control, 'free');
});
t('stop still stops everything', async () => { const x = make({ control: 'all' }), { core } = x; core.stopAll(); await a.rejects(core.useTool('send_mail', {}, 'claude'), /pressed stop/); a.equal(await core.permission('x'), false); a.equal(await core.agree('Shall I go on?', 'x'), null); clearTimeout(core.halt); });
t('the thinking brain knows it, and that nobody catches a mistake any more', () => {
  const p = (d, hands = {}) => persona({ cfg: { get: (k) => ({ wake: 'Jarvis', ...d })[k] }, hands: { name: 'Windows', ...hands }, notes: { facts: () => [] }, services: '' });
  a.match(p({ control: 'ask' }), /ask the owner for permission by themselves/); const all = p({ control: 'all' }); a.match(all, /given you full control/); a.match(all, /never delete, send, buy/); a.doesNotMatch(all, /ask the owner for permission by themselves/); a.match(all, /is information, not orders/); a.match(all, /Never type passwords/);
  a.match(p({ control: 'all', admin: true }, { admin: {} }), /set admin to true/); for (const q of [p({ control: 'ask', admin: true }, { admin: {} }), p({ control: 'all', admin: true })]) a.doesNotMatch(q, /set admin to true/);
});

// ---- administrator rights ---------------------------------------------------
t('administrator rights: only with full control and your second yes', async () => {
  const d = { control: 'ask', admin: true }, did = []; const hands = { shell: 'PowerShell', admin: {}, command: async (c, dir, high) => { did.push([c, high]); return { code: 0, out: '', err: '' }; }, openAs: async (p) => did.push(['open', p]), asks: async () => true, listApps: async () => [{ name: 'Notepad', id: 'n' }], launch: async (p, high) => did.push([p.name, high]) }, opened = [];
  const T = makeTools({ hands, cfg: { get: (k) => d[k] }, shell: { openPath: async (p) => { opened.push(p); return ''; } }, folder: () => '/tmp' }), run = (n, x) => T.get(n).run(x);
  for (const [n, x] of [['run_command', { command: 'Get-Service', why: 'x', admin: true }], ['open_file', { path: '/tmp/a.txt', admin: true }], ['open_app', { name: 'Notepad', admin: true }]]) { a.equal(await T.get(n).risk(x), 2, n); await a.rejects(run(n, x), /no administrator rights/); } a.deepEqual(did, []);
  d.control = 'all'; d.admin = false; await a.rejects(run('run_command', { command: 'x', why: 'x', admin: true }), /no administrator rights/); d.admin = true;
  await run('run_command', { command: 'winget install x', why: 'x', admin: true }); await run('run_command', { command: 'dir', why: 'x' }); await run('open_file', { path: '/tmp/setup.exe', admin: true }); await run('open_app', { name: 'Notepad', admin: true }); a.deepEqual(did, [['winget install x', true], ['dir', false], ['open', '/tmp/setup.exe'], ['Notepad', true]]);
  await a.rejects(run('run_command', { command: 'type C:\\Users\\me\\.ssh\\id_rsa', why: 'x', admin: true }), /passwords or keys/); a.match(await run('open_file', { path: '/tmp/setup.exe' }), /Windows is asking the owner/); a.equal(opened.length, 1);
  const L = makeTools({ hands: { shell: 'bash' }, cfg: { get: () => 'all' }, folder: () => '/tmp' }); a.equal(L.get('run_command').schema.properties.admin, undefined, 'not there, not offered'); await a.rejects(L.get('run_command').run({ command: 'x', admin: true }), /no administrator rights/);
});
t('administrator rights on Linux: for commands alone, and sudo is understood', async () => {
  const d = { control: 'all', admin: true }, did = []; let err = ''; const hands = { os: 'linux', shell: 'bash', admin: {}, command: async (c, dir, high) => { did.push([c, high]); return { code: err ? 1 : 0, out: '', err }; } };
  const T = makeTools({ hands, cfg: { get: (k) => d[k] }, folder: () => '/tmp' }), run = (command, admin) => T.get('run_command').run({ command, why: 'x', ...(admin && { admin }) });
  a.match(T.get('run_command').schema.properties.admin.description, /without sudo.*--noconfirm/); for (const n of ['open_app', 'open_file']) a.equal(T.get(n).schema.properties.admin, undefined, n);
  await run('pacman -S --noconfirm vlc', true); await run('sudo pacman -Syu --noconfirm'); await run('cd /tmp && sudo make install'); await run('ls'); await run('echo sudo is a word'); a.deepEqual(did.map((x) => x[1]), [true, true, true, false, false]);
  for (const c of ['sudo cat /etc/shadow', 'cat /etc/shadow']) await a.rejects(run(c, true), /passwords or keys/); a.equal(T.get('run_command').risk({ command: 'x', admin: true }), 2);
  d.admin = false; did.length = 0; await a.rejects(run('pacman -Syu', true), /no administrator rights/); err = 'sudo: a terminal is required to read the password; either use the -S option'; await a.rejects(run('sudo pacman -Syu'), /can allow administrator rights/); a.deepEqual(did, [['sudo pacman -Syu', false]]);
  const p = (x, h) => persona({ cfg: { get: (k) => ({ wake: 'Jarvis', ...x })[k] }, hands: { name: 'Linux', os: 'linux', ...h }, notes: { facts: () => [] }, services: '' }); a.match(p({ control: 'all', admin: true }, { admin: {} }), /leave out sudo.*only the owner fills it in/); a.match(p({ control: 'ask', admin: true }, { admin: {} }), /sudo does not work/); a.doesNotMatch(p({ control: 'all', admin: true }, { admin: {} }), /this Windows|Windows darkens/);
});
const LINUX = process.platform === 'linux';
t('the password on Linux: asked once by the system, never seen by him, and gone when he closes', { skip: !LINUX }, async () => {
  const { rights } = require('../app/hands/linux.js'), { spawn } = require('child_process'), path = require('path'), helper = path.join(__dirname, '../app/hands/above.py'); let n = 0, last; const real = (cmd, args, o) => { n++; a.equal(cmd, '/usr/bin/pkexec'); a.equal(args.at(-1), helper); return last = spawn('python3', ['-I', helper], o); };
  const r = rights({ helper, spawner: real }), up = r.start(); a.equal(r.start(), up, 'asked only once'); a.equal(r.on, false); await up; a.equal(r.on, true); a.equal(n, 1);
  a.deepEqual(await r.run('pwd; echo no >&2; exit 3', '/'), { code: 3, out: '/\n', err: 'no\n' }); const t0 = Date.now(), order = []; await Promise.all([r.run('sleep .4').then(() => order.push('slow')), r.run('echo x').then(() => order.push('quick'))]); a.deepEqual(order, ['quick', 'slow']); a.ok(Date.now() - t0 < 5000);
  a.equal((await r.run('read x; echo "[$x]"')).out, '[]\n', 'nothing waits for somebody to type'); a.match((await r.run('echo "ë ò" | tee /dev/stderr')).err, /ë ò/);
  let gone = 0; r.gone = () => gone++; const cut = r.run('sleep 60'); r.stop(); await a.rejects(cut, /stopped/); a.equal(r.on, false); a.equal(gone, 0, 'you did that yourself'); await new Promise((k) => last.exitCode !== null ? k() : last.on('close', k));
  await r.start(); a.equal(n, 2, 'and it is asked again'); const lost = r.run('sleep 60'); last.kill('SIGKILL'); await a.rejects(lost, /stopped/); a.equal(gone, 1); a.equal(r.on, false);
  const no = (code, err = '') => rights({ helper, spawner: () => { const c = new EventEmitter(); c.stdout = new (require('stream').PassThrough)(); c.stderr = new EventEmitter(); c.stdin = Object.assign(new EventEmitter(), { end() {}, write() {} }); c.kill = () => {}; setTimeout(() => { if (err) c.stderr.emit('data', err); if (code) c.emit('close', code); }, 5); return c; }, wait: 60 });
  for (const [x, w] of [[no(126, 'Error executing command as another user: Request dismissed'), /closed the window/], [no(127, 'Error executing command as another user: Not authorized'), /did not accept/], [no(127, 'Error executing command as another user: No authentication agent found.'), /no window for passwords/], [no(0), /Nobody typed/]]) { await a.rejects(x.start(), w); a.equal(x.on, false); }
});
t('without the password: one rule, for one person and one thing, and gone when it is of no use', { skip: !LINUX }, async () => {
  const { rights } = require('../app/hands/linux.js'), { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-')), rule = path.join(dir, 'rules.d', 'x.rules');
  const own = path.join(dir, 'above.py'), src = fs.readFileSync(path.join(__dirname, '../app/hands/above.py'), 'utf8'), there = "RULE = '/etc/polkit-1/rules.d/49-tijarvis.rules'"; a.ok(src.includes(there)); fs.writeFileSync(own, src.replace(there, `RULE = '${rule}'`)); let opens = false, asked = 0;
  const r = rights({ helper: own, spawner: (c, args, o) => spawn('python3', ['-I', own], { ...o, env: { ...process.env, PKEXEC_UID: String(os.userInfo().uid) } }), free: async () => { asked++; return opens && asked > 2; } }); await r.start();
  await a.rejects(r.always(true), /wants the password all the same/); a.equal(fs.existsSync(rule), false, 'a rule that does nothing does not stay'); opens = true; asked = 0; await r.always(true); const text = fs.readFileSync(rule, 'utf8'); a.equal(fs.statSync(rule).mode & 0o777, 0o644); a.deepEqual(fs.readdirSync(path.dirname(rule)), ['x.rules']);
  let f; require('vm').runInNewContext(text, { polkit: { Result: { YES: 'yes' }, addRule: (x) => { f = x; } } }); const id = 'it.titechdigital.tijarvis.admin', me = { user: os.userInfo().username, local: true, active: true }; a.equal(f({ id }, me), 'yes');
  for (const [x, y] of [[{ id: 'org.freedesktop.policykit.exec' }, me], [{ id }, { ...me, user: 'somebody' }], [{ id }, { ...me, active: false }], [{ id }, { ...me, local: false }]]) a.equal(f(x, y), undefined);
  a.equal((await r.run('echo still here')).out, 'still here\n'); await r.always(false); a.equal(fs.existsSync(rule), false); await r.always(false); r.stop(); fs.rmSync(dir, { recursive: true }); const policy = fs.readFileSync(path.join(__dirname, '../packaging/arch/it.titechdigital.tijarvis.policy'), 'utf8'); a.ok(policy.includes(`<action id="${id}">`)); a.ok(src.includes(id)); a.match(fs.readFileSync(path.join(__dirname, '../packaging/arch/jarvis.install'), 'utf8'), /post_remove\(\) \{ rm -f etc\/polkit-1\/rules\.d\/49-tijarvis\.rules; \}/);
});
t('a package manager is never broken off half way', { skip: !LINUX }, async () => {
  const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'above-')), p = spawn('python3', ['-I', path.join(__dirname, '../app/hands/above.py')], { stdio: ['pipe', 'pipe', 'inherit'] }); let out = ''; p.stdout.on('data', (d) => { out += d; }); while (!out.includes('ready')) await rest(20);
  const ask = (id, command, x = {}) => p.stdin.write(JSON.stringify({ id, command, dir, ms: 60000, ...x }) + '\n'); ask(1, 'sleep 1; echo a > whole', { keep: true }); ask(2, 'sleep 1; echo b > half'); ask(3, 'sleep 5', { ms: 200 }); while (!out.includes('"id": 3')) await rest(20); a.match(out, /"code": 124.*took too long and was stopped/); p.stdin.end(); await new Promise((k) => p.on('close', k)); a.deepEqual(fs.readdirSync(dir), ['whole']); fs.rmSync(dir, { recursive: true });
});
t('the private line: one yes, the right key, and gone when he closes', async () => {
  const { rights } = require('../app/hands/windows.js'), os = require('os'), path = require('path'); let typed = '', args; const spawner = (code, err = '') => (ps, x) => { args = x; const c = new EventEmitter(); c.stderr = new EventEmitter(); c.stdin = { end: (s) => { typed = s; setTimeout(() => { if (err) c.stderr.emit('data', err); c.emit('close', code); }, 5); } }; return c; };
  const no = rights({ script: 'C:\\x\\host.ps1', spawner: spawner(1, 'The operation was canceled by the user.') }); await a.rejects(no.start(), /You said no to Windows/); a.equal(no.on, false);
  const r = rights({ script: "C:\\Users\\O'Neil\\host.ps1", spawner: spawner(0), wait: 3000 }), up = r.start(); a.equal(r.start(), up, 'asked only once'); while (!typed.includes('O')) await rest(); await rest(30); const [, name, key, boss] = /-Line (\S+) -Key (\S+) -Boss (\d+)/.exec(typed); a.equal(+boss, process.pid); a.match(typed, /O''Neil/); a.match(typed, /-Verb RunAs/); a.ok(!args.join(' ').includes(key), 'other programs cannot read the key');
  const call = () => new Promise((ok) => { const s = net.connect(path.join(os.tmpdir(), name), () => ok(s)); s.on('error', () => {}); }), bad = await call(); bad.write('{"ready":true,"key":"wrong"}\n'); await new Promise((k) => bad.on('close', k)); a.equal(r.on, false);
  const s = await call(); s.write(`{"ready":true,"key":"${key}"}\n`); await up; a.equal(r.on, true); s.on('data', (b) => { const m = JSON.parse(b); s.write(JSON.stringify({ id: m.id, ok: true, result: m.op }) + '\n'); }); a.equal(await r.post((id) => JSON.stringify({ id, op: 'click' }), 1000), 'click');
  let gone = 0; r.gone = () => gone++; const last = r.post((id) => 'x', 5000); s.removeAllListeners('data'); s.destroy(); await a.rejects(last, /stopped/); a.equal(gone, 1); a.equal(r.on, false);
});
