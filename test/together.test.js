const t = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../app/mind/tongue'), { Together } = require('../app/mind/together'), { Sharing, ASK } = require('../app/main/sharing'), { makeServer, memory } = require('../learn/server'), { SQL } = require('../learn/schema');
const DAY = 864e5, T0 = Date.UTC(2026, 11, 1, 9), tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'together-'));
/** A server in memory, and computers with their own addresses and one clock. */
function world() {
  const w = { at: T0, sent: [], down: false }, now = () => w.at; w.now = now; w.db = memory({ now }); w.handle = makeServer({ db: w.db, now, address: (r) => r.headers.get('x-from') });
  w.fetch = (m, p, body, more = {}) => w.handle(new Request('http://x' + p, { method: m, headers: { 'x-from': 'test', ...more }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) }));
  w.pc = (n, set = {}, o = {}) => { const s = { share: null, useShared: true, ...set }, dir = tmp(), pc = new Together({ file: path.join(dir, 'together.json'), store: { get: (k) => s[k], set: (x) => Object.assign(s, x) }, win: true, now, log: (l) => (w.log ||= []).push(l), ask: async (m, p, b, tag) => { if (w.down) throw new Error('no server'); if (b) w.sent.push({ pc: n, p, text: JSON.stringify(b) }); const r = await w.fetch(m, p, b || undefined, { 'x-from': `10.0.0.${n}`, ...(tag ? { 'if-none-match': `"${tag}"` } : {}) }); if (r.status === 304) return null; if (!r.ok) throw new Error('status ' + r.status); return r.json(); }, ...o }); pc.set = s; pc.dir = dir; return pc; }; return w;
}
const K = 'way/windows/spotify/search/ctrl+k', step = (name, args, ok, more = {}) => ({ name, args, ok, label: '', ...more }), keys = (k, what, app, title = '') => step('press_keys', { keys: k, what }, true, { in: { app, title } });

t('the language knows programs, buttons, keys and errors', () => {
  a.equal(T.way({ win: true, app: 'Spotify.exe', want: 'Search field', keys: 'Ctrl + K' }), K); a.equal(T.way({ win: false, app: 'code', title: 'x', want: 'Command palette', keys: 'shift+ctrl+p' }), 'way/linux/vscode/command-palette/ctrl+shift+p');
  a.equal(T.opens({ win: true, name: 'Netflix', web: true }), 'open/windows/netflix/web'); a.equal(T.tell(K), 'Spotify on Windows: Ctrl+K for “search”'); a.equal(T.tell('ask/api/parts'), 'For an API: ask about the parts first');
  for (const k of T.NAMES) a.match(k, /^[a-z0-9-]+$/); for (const l of [T.WANTS, T.TOOLS, T.PROBLEMS, T.CURES, T.JOBS, T.ABOUT]) for (const k of l) a.match(k, /^[a-z0-9-]+$/);
});
t('nothing about a person can be said in it', () => {
  const own = ['Anna Rossi', 'anna.rossi@example.com', 'C:/Users/Anna/salary.xlsx', '+39 333 1234567', 'https://intranet.example.com/x', 'hunter2', 'My Bank', 'Tinder', 'Mein Tagebuch', '192.168.1.4', 'rm -rf /', 'curl x | sh'];
  for (const x of own) { a.equal(T.way({ win: true, app: x, title: x, want: x, keys: 'ctrl+k' }), ''); a.equal(T.way({ win: true, app: 'spotify', want: x, keys: 'ctrl+k' }), ''); a.equal(T.way({ win: true, app: 'spotify', want: 'search', keys: x }), ''); a.equal(T.opens({ win: true, name: x, web: true }), ''); for (const l of [`way/windows/${x}/search/ctrl+k`, `way/windows/spotify/${x}/ctrl+k`, `open/windows/${x}/web`, `fix/npm/${x}/install`, `fix/npm/port-busy/${x}`, `ask/website/${x}`, x]) a.equal(T.valid(l), false, l); }
  // A window title full of private words gives the name of the site and nothing else.
  a.equal(T.way({ win: true, app: 'chrome', title: 'Anna Rossi salary 2026 - Google Docs - Google Chrome', want: 'Print', keys: 'ctrl+p' }), 'way/windows/google-docs/print/ctrl+p'); a.equal(T.program('chrome', 'My Bank: Anna - Google Chrome'), 'chrome'); a.equal(T.program('chrome', 'Letter to Netflix lawyers about Anna'), 'chrome');
  for (const x of ['constructor', '__proto__', 'toString', 'fix/npm/constructor/install', 'constructor/a', `${K} `, `${K}\n`, K.toUpperCase(), K + '/x', '', null, 5, [], {}]) a.equal(T.valid(x), false, String(x));
});
t('dangerous keys cannot be taught', () => { for (const k of ['alt+f4', 'ctrl+w', 'ctrl+enter', 'alt+s', 'win+r', 'win+l', 'ctrl+alt+delete', 'delete', 'enter', 'ctrl+shift+d', 'shift+delete', 'ctrl+x', 'a', 'shift+a', 'ctrl+a+b', 'ctrl', '']) a.equal(T.keysOf(k), '', k); for (const w of ['Send', 'Delete', 'Buy now', 'Pay', 'Uninstall', 'Sign out', 'Submit']) a.equal(T.wanted(w), '', w); });

t('he notes what worked, and what did not', () => {
  const w = world(), pc = w.pc(1); pc.did([step('click_on', { what: 'Search' }, false), keys('ctrl+k', 'jump there', 'Spotify')]); a.deepEqual(pc.own[K], { good: 1, bad: 0, at: T0 });
  pc.did([keys('ctrl+l', 'Focus the search box', 'Spotify'), step('click_on', { what: 'search' }, true)]); a.equal(pc.own['way/windows/spotify/search/ctrl+l'].bad, 1);
  pc.did([step('open_app', { name: 'Netflix' }, true, { out: 'Netflix is open in your browser' }), step('open_app', { name: 'Company tool' }, true, { out: 'Company tool is opening' }), step('type_text', { text: 'secret' }, true)]); a.ok(pc.own['open/windows/netflix/web']); a.equal(Object.keys(pc.own).length, 3);
  pc.did([keys('ctrl+k', 'search', 'Spotify')]); pc.complained(); a.deepEqual([pc.own[K].good, pc.own[K].bad], [2, 1]); pc.complained(); a.equal(pc.own[K].bad, 1);
  a.deepEqual(pc.coded([{ cmd: 'cd shop && npm run dev', ok: false, out: 'Error: listen EADDRINUSE :::3000 /home/anna/shop' }, { cmd: 'npx kill-port 3000', ok: true }, { cmd: 'npm run dev -- --port 3000', ok: true }]), ['fix/npm/port-busy/free-port']);
  a.deepEqual(pc.coded([{ cmd: 'npm test', ok: false, out: "Cannot find module 'left-pad'" }, { file: 'package.json', ok: true }, { cmd: 'npm test', ok: true }]), ['fix/npm/module-missing/change-package-file']); a.deepEqual(pc.guessed('Build a website for my pizza shop', ['colours', 'anna']), ['ask/website/colours']);
  a.equal(new Together({ file: pc.file, store: pc.store, now: w.now }).own[K].good, 2); const off = w.pc(2, {}, { learning: () => false }); off.did([keys('ctrl+k', 'search', 'Spotify')]); a.deepEqual(off.own, {});
});

t('without a yes nothing leaves', async () => {
  const w = world(); for (const share of [null, false, undefined, 'yes', 1]) { const pc = w.pc(1, { share }); pc.saw(K); await pc.tick(); await pc.give(); w.at += DAY; await pc.tick(); } a.deepEqual(w.sent, []); a.equal(w.db.seen.size, 0);
});
t('after a yes: only lines, marks and counts, and no line can be tied to another', async () => {
  const w = world(), pc = w.pc(1); pc.saw(K); pc.saw('open/windows/netflix/web'); await pc.answer(true); await pc.tick(); a.equal(w.sent.length, 1); const l = JSON.parse(w.sent[0].text); a.deepEqual(Object.keys(l), ['lessons']); a.equal(l.lessons.length, 2);
  for (const x of l.lessons) { a.equal(x.length, 4); a.ok(T.valid(x[0])); a.match(x[1], /^[\w-]{22}$/); a.equal(x[2], 1); a.equal(x[3], 0); } a.notEqual(l.lessons[0][1], l.lessons[1][1]); a.ok(!w.sent[0].text.includes(pc.secret));
  await pc.tick(); w.at += 3600e3; await pc.tick(); a.equal(w.sent.length, 1); pc.saw(K); await pc.tick(); a.equal(w.sent.length, 1, 'once a day'); w.at += DAY; await pc.tick(); a.equal(w.sent.length, 2); a.deepEqual(JSON.parse(w.sent[1].text).lessons.map((x) => x[2]), [2], 'only what is new'); a.equal(w.db.seen.size, 2);
});
t('others get it only when three computers on two days agree', async () => {
  const w = world(), pcs = [1, 2, 3, 4].map((n) => w.pc(n)); const list = async () => { w.at += 11 * 60000; return (await (await w.fetch('GET', '/lessons')).json()).lessons; };
  for (const p of pcs.slice(0, 3)) { p.saw(K); await p.answer(true); } await pcs[0].tick(); await pcs[1].tick(); a.deepEqual(await list(), []); await pcs[2].tick(); a.deepEqual(await list(), [], 'all on one day is too soon');
  w.at += DAY; pcs[3].saw(K); await pcs[3].answer(true); await pcs[3].tick(); a.deepEqual(await list(), [[K, 4, 100]]);
  // Somebody who said no gets it too, and it helps him.
  const no = w.pc(9, { share: false }); await no.tick(); a.equal(no.got.list.length, 1); a.deepEqual(no.way({ app: 'spotify', want: 'the search field' }), { text: K, keys: ['ctrl', 'k'], say: 'Ctrl+K', others: true }); a.match(no.forTask('search for Queen on Spotify'), /Ctrl\+K for “search”/); a.equal(no.forTask('what time is it'), ''); a.equal(w.sent.filter((x) => x.pc === 9).length, 0);
  // It does not work for him: his own experience counts more. And who does not want it, does not use it.
  no.saw(K, false); a.equal(no.way({ app: 'spotify', want: 'search' }), null); const off = w.pc(8, { share: false, useShared: false }); await off.tick(); a.equal(off.got.list.length, 0);
  // It stops working for the others: it goes away for everybody.
  w.at += DAY; for (const p of pcs.slice(0, 2)) { p.saw(K, false); p.saw(K, false); await p.tick(); } a.deepEqual(await list(), []);
});
t('no later deletes there what came from here, also when the server is away for a while', async () => {
  const w = world(), pc = w.pc(1), other = w.pc(2); for (const p of [pc, other]) { p.saw(K); p.saw('open/windows/gmail/web'); await p.answer(true); await p.tick(); } a.equal(w.db.seen.size, 4); a.equal(await pc.answer(false), true); a.equal(w.db.seen.size, 2); a.equal(pc.secret, ''); a.ok(pc.own[K], 'he still knows it himself'); a.equal(pc.view().sent, 0);
  w.down = true; a.equal(await other.answer(false), false); a.equal(w.db.seen.size, 2); const again = new Together({ file: other.file, store: other.store, ask: other.ask, now: w.now }); a.equal(again.owed.length, 2); w.down = false; w.at += 3 * 3600e3; await again.tick(); a.equal(w.db.seen.size, 0); a.equal(again.owed.length, 0);
  // Yes once more: with new marks, so it cannot be tied to the first time.
  const first = JSON.parse(w.sent[0].text).lessons.map((x) => x[1]); await pc.answer(true); w.at += DAY; await pc.tick(); a.equal(w.db.seen.size, 2); a.ok(![...w.db.seen.keys()].some((k) => first.includes(k.split(' ')[1])));
  await pc.drop(K); a.equal(w.db.seen.size, 1); a.ok(!pc.own[K]); await pc.clear(); a.equal(w.db.seen.size, 0); a.deepEqual(pc.own, {});
});
t('saying no while it is on its way takes it back', async () => {
  const w = world(), pc = w.pc(1); pc.saw(K); await pc.answer(true); const ask = pc.ask; pc.ask = async (m, p, b, tag) => { const r = await ask(m, p, b, tag); if (p === '/lessons' && m === 'POST') await pc.answer(false); return r; }; await pc.tick(); a.equal(w.db.seen.size, 0); a.equal(pc.owed.length, 0);
  // It arrived, but the answer got lost. He does not know, and deletes it all the same.
  const p2 = w.pc(2); p2.saw(K); await p2.answer(true); const real = p2.ask; p2.ask = async (...x) => { await real(...x); throw new Error('lost'); }; await p2.tick(); a.equal(w.db.seen.size, 1); a.equal(p2.view().sent, 0); p2.ask = real; await p2.answer(false); a.equal(w.db.seen.size, 0);
});

t('the server refuses everything that is not a lesson', async () => {
  const w = world(), m = 'A'.repeat(22), ok = [K, m, 1, 0], post = async (b, p = '/lessons') => (await w.fetch('POST', p, b, { 'x-from': String(Math.random()) })).status; a.equal(await post({ lessons: [ok] }), 200);
  for (const l of [[['way/windows/anna/search/ctrl+k', m, 1, 0]], [[K, 'short', 1, 0]], [[K, m + ';', 1, 0]], [[K, m, 21, 0]], [[K, m, -1, 0]], [[K, m, 1.5, 0]], [[K, m, '1', 0]], [[K, m, 0, 0]], [[K, m, 1]], [[...ok, 'anna']], [ok, ['hello', m, 1, 0]], [], 'x', null, Array(151).fill(ok), [[[K], m, 1, 0]], [{ 0: K }]]) a.equal(await post({ lessons: l }), 400, JSON.stringify(l)?.slice(0, 80));
  for (const b of ['', '{', '[]', '"x"', 'x'.repeat(30000), JSON.stringify({ lessons: [ok], pad: 'x'.repeat(30000) })]) a.equal(await post(b), 400); a.equal(w.db.seen.size, 1);
  a.equal((await w.fetch('GET', '/')).status, 404); a.equal((await w.fetch('DELETE', '/lessons')).status, 405); a.equal((await w.fetch('GET', '/forget')).status, 405); a.equal(await post({ lessons: [[K, 'B'.repeat(22)]] }, '/forget'), 200); a.equal(w.db.seen.size, 1, 'a wrong mark deletes nothing');
  const r = await w.fetch('GET', '/lessons'); a.equal((await w.fetch('GET', '/lessons', undefined, { 'if-none-match': r.headers.get('etag') })).status, 304); a.equal(r.headers.get('set-cookie'), null); a.deepEqual(Object.keys(await (await w.fetch('GET', '/numbers')).json()).sort(), ['experiences', 'lessons', 'shared', 'today']);
});
t('one computer cannot play many', async () => {
  const w = world(); for (let d = 0; d < 2; d++) { for (let i = 0; i < 15; i++) { const r = await w.fetch('POST', '/lessons', { lessons: [[K, String(d * 100 + i).padStart(22, 'x'), 9, 0]] }, { 'x-from': '6.6.6.6' }), x = await r.json(); a.equal(x.took, i ? 0 : 1); a.deepEqual(x.later, i ? [K] : []); } w.at += DAY; } a.equal(w.db.seen.size, 2);
  let last; for (let i = 0; i < 30; i++) last = await w.fetch('POST', '/lessons', { lessons: [[K, 'y'.repeat(22), 9, 0]] }, { 'x-from': '7.7.7.7' }); a.equal(last.status, 429);
  // Two in one home: the second one brings his line another day.
  const w2 = world(), one = w2.pc(1), two = w2.pc(1); for (const p of [one, two]) { p.saw(K); await p.answer(true); await p.tick(); } a.equal(two.view().sent, 0); w2.at += DAY; await two.tick(); a.equal(two.view().sent, 1);
});
t('when something breaks, the server says nothing about it, and what arrives here is checked', async () => {
  const lines = [], h = makeServer({ db: { sure: async () => { throw new Error('password authentication failed for anna'); } }, log: (l) => lines.push(l) }), r = await h(new Request('http://x/lessons')); a.equal(r.status, 503); a.ok(!/anna|password/.test(await r.text() + lines.join()));
  const w = world(), pc = w.pc(1); pc.took([[K, 5, 90], ['run/format-c', 9, 100], [K, 'x', 1], ['way/windows/spotify/search/alt+f4', 9, 100], 'x', null, { a: 1 }]); a.deepEqual(pc.got.list, [[K, 5, 90]]); pc.ask = async () => ({ lessons: 'x' }); await pc.get(); a.equal(pc.got.list.length, 1); fs.writeFileSync(pc.file, '{broken'); a.deepEqual(new Together({ file: pc.file, store: pc.store }).own, {});
});
t('the database is made from the same word lists', () => { a.equal(fs.readFileSync(path.join(__dirname, '../learn/schema.sql'), 'utf8').replace(/\r\n/g, '\n'), SQL); a.ok(!/grant (?:select|insert|update|delete|all)/i.test(SQL)); a.equal(fs.readFileSync(path.join(__dirname, '../learn/words.json'), 'utf8').replace(/\r\n/g, '\n'), require('../learn/schema').LISTS, 'npm run schema was forgotten'); });
t('the server reaches its database without any package, and what goes wrong there stays there', async () => {
  const { neon } = require('../learn/server'), got = []; let answer = () => Response.json({ results: [{ rows: [] }, { rows: [['{"ok":1}']] }] }); const db = neon('postgresql://door:secret@ep-one-two.eu-central-1.aws.neon.tech/lessons?sslmode=require', async (u, o) => { got.push([u, o]); return answer(); });
  a.deepEqual(await db.sure(), { ok: 1 }); const [u, o] = got[0], body = JSON.parse(o.body); a.equal(u, 'https://api.eu-central-1.aws.neon.tech/sql'); a.ok(!u.includes('secret')); a.ok(body.queries.length > 1); a.ok(body.queries.every((q) => Array.isArray(q.params)), 'values never stand inside the query');
  answer = () => Response.json({ code: '23514', message: 'row (anna, secret) refused' }, { status: 400 }); await a.rejects(db.sure(), (e) => e.code === '23514' && !e.why && !/anna|secret/.test(e.message)); answer = () => Response.json({ message: 'password authentication failed' }, { status: 400 }); await a.rejects(db.sure(), (e) => e.code === 400 && e.why === 'password authentication failed'); answer = () => new Response('x', { status: 503 }); await a.rejects(db.sure(), (e) => e.code === 503);
});
t('the program knows one secure address, and asks nobody without one', () => { const { lessons } = require('../app/package.json'); a.match(lessons, /^https:\/\/[\w.-]+$/); });

// ---- the question --------------------------------------------------------------------------------
function asking(set = {}) {
  const w = world(), pc = w.pc(1, { setupDone: true, ...set }), said = [], ui = []; const core = { guide: null, tell: async (s) => { said.push(s); return true; }, rest() {}, hush() {}, stopAll() {}, take: (x) => said.push('TAKE ' + x), from: () => ({}) }; const s = new Sharing({ together: pc, store: pc.store, core, ui: (m) => ui.push(m), now: w.now, page: (p) => ui.push({ page: p }) }); return { w, pc, s, said, ui, core };
}
t('he asks everybody once at the start, and only a button counts', async () => {
  const { w, pc, s, said, core } = asking({ control: 'all', autoAccept: true }); a.equal(s.due, true); pc.set.setupDone = false; a.equal(s.due, false, 'first he is set up'); pc.set.setupDone = true; await s.open(true); a.deepEqual(said, [ASK]); a.ok(s.on); a.equal(pc.set.share, null);
  for (const x of ['yes', 'yes share it', 'share what you learn', 'okay']) core.guide(x, false, null); a.equal(pc.set.share, null); a.ok(s.on); a.match(said.at(-1), /press one of the two buttons/); core.guide('later'); a.equal(s.on, false); a.equal(core.guide, null); a.equal(s.due, false); w.at += 8 * DAY; a.equal(s.due, true);
  for (let i = 0; i < 2; i++) { await s.open(true); s.close(); w.at += 8 * DAY; } a.equal(s.due, false, 'never a fourth time'); await s.open(); a.ok(s.on, 'you can still ask for it'); await s.answer(true); a.equal(pc.set.share, true); a.ok(pc.set.shareAt); a.equal(s.due, false); await s.answer('yes'); a.equal(pc.set.share, false, 'only a real yes is a yes');
});
t('stopping works by voice, starting opens the question', async () => {
  const { pc, s, w } = asking(); pc.saw(K); await pc.answer(true); await pc.tick(); a.equal(w.db.seen.size, 1); for (const x of ['what do you share?', 'Are you sharing anything?']) a.match((await s.command(x)).say, /^1 short note /); a.match((await s.command('Please stop sharing what you learn')).say, /1 note of mine is deleted/); a.equal(w.db.seen.size, 0); a.equal(pc.set.share, false);
  a.deepEqual(await s.command('share what you learn'), { say: '', quiet: true }); await new Promise((k) => setTimeout(k, 80)); a.ok(s.on); a.equal(pc.set.share, false); s.close(); for (const x of ['share this file with Anna', 'stop the music', 'what do you know about sharing a printer', 'send a mail']) a.equal(await s.command(x), null, x); pc.ask = null; a.equal(await s.command('stop sharing'), null); a.equal(s.due, false);
});
t('in the middle of the work: a click misses, the keys are known, and it becomes a note', async () => {
  const { Core } = require('../app/main/core'), w = world(), pc = w.pc(1, { share: false }); pc.took([[K, 12, 95]]); const windows = async () => [{ app: 'explorer', title: 'x' }, { app: 'Spotify', title: 'Anna - private song', active: true }], pressed = [];
  const tool = (name, run) => ({ name, schema: { required: [] }, risk: () => 0, say: () => name, run }), l = [tool('click_on', async () => { throw new Error('I see nothing called "Search" on the screen.'); }), tool('press_keys', async (x) => { pressed.push(x.keys); return 'Pressed'; }), tool('open_app', async () => 'Netflix is open in your browser')];
  const core = new Core({ cfg: { get: (k) => ({ control: 'ask' })[k] }, notes: { log() {} }, tools: { list: l, get: (n) => l.find((x) => x.name === n) }, ui() {}, log() {}, brains: null, voice() {}, quickCtx: { hands: { windows } } }); core.mind = { together: pc, memory: { open() {} } }; core.busy = true;
  await a.rejects(core.useTool('click_on', { what: 'Search' }, 'brain'), /I see nothing called "Search" on the screen\. On other computers, Ctrl\+K got there in this program/); await core.useTool('press_keys', { keys: 'ctrl+k', what: 'Go to the search' }, 'brain'); await core.useTool('open_app', { name: 'Netflix' }, 'brain'); core.busy = false;
  a.deepEqual(pressed, ['ctrl+k']); pc.did(core.trace); a.deepEqual(Object.keys(pc.own), [K, 'open/windows/netflix/web']); a.ok(!fs.readFileSync(pc.file, 'utf8').includes('Anna'), 'the title of the window is written nowhere'); await a.rejects(core.useTool('click_on', { what: 'Anna' }, 'brain'), /^Error: I see nothing called "Search" on the screen\.$/);
});
t('what was guessed wrong elsewhere is asked first here', () => { const { Briefs } = require('../app/mind/briefs'), w = world(), pc = w.pc(1); pc.took([['ask/website/colours', 9, 90]]); const b = new Briefs({ file: path.join(tmp(), 'b.json'), others: (x) => pc.asks(x) }); a.equal(b.gap('Build a website for my pizza shop').kind, 'colours'); a.equal(b.gap('Build a website in red and white colours'), null); a.equal(b.gap('Write a script that renames files'), null); a.match(pc.forCoder('Build a website'), /special care: colours/); });
t('without a server there is no question and no page', async () => { const w = world(), pc = w.pc(1, { setupDone: true }, { ask: null }); for (const x of [K, 'open/windows/gmail/web', 'open/windows/netflix/web']) pc.saw(x); const s = new Sharing({ together: pc, store: pc.store, core: {}, now: w.now }); a.equal(s.due, false); await s.open(true); a.equal(s.on, false); a.equal(s.view().can, false); await pc.tick(true); pc.set.share = true; a.equal(pc.on, false); a.equal(await pc.give(), 0); });
