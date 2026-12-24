'use strict';
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Again, address, page, recents, fileIn } = require('../app/main/again');
function world() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'again-')), store = { d: { again: true }, get(k) { return this.d[k]; }, set(x) { Object.assign(this.d, x); } }, said = [], did = [], W = { now: +new Date(2026, 11, 23, 9, 0), idle: 0, list: [], page: null, yes: null, may: false };
  const files = [{ name: 'Offer_Rossi.docx', path: '/d/Offer_Rossi.docx', at: 1 }, { name: 'plan.xlsx', path: '/d/plan.xlsx', at: 2 }], core = { halted: false, free: async () => {}, tell: async (x) => said.push(x), offer: async (x) => { said.push(x); return W.yes; }, useTool: async (n, x) => did.push([n, Object.values(x)[0]]) };
  const g = new Again({ file: path.join(dir, 'work.json'), store, core, hands: { windows: async () => W.list }, now: () => W.now, idle: () => W.idle, files: () => files, address: async () => W.page, exists: () => true, may: () => W.may, pause: 0 }); return { g, W, store, said, did, dir };
}
/** A busy computer may need longer. It ends as soon as it is there, and what is checked afterwards stays the same. */
const until = async (f) => { for (const end = Date.now() + 3000; !f() && Date.now() < end;) await new Promise((k) => setTimeout(k, 5)); };
const win = (app, title, active) => ({ app, title, active: !!active });
test('he keeps what you had open, and opens it the next day', async () => {
  const { g, W, said, did, dir } = world(); W.list = [win('WINWORD', 'Offer_Rossi - Word', true), win('Spotify', 'Spotify Premium'), win('TiJarvis', 'TiJarvis'), win('KeePassXC', 'my passwords')]; for (let i = 0; i < 5; i++) { await g.tick(); W.now += 60000; }
  W.list = [win('chrome', 'Supabase Docs - Google Chrome', true), win('Spotify', 'Spotify Premium')]; W.page = { url: 'https://supabase.com/docs', title: 'Supabase Docs', tabs: ['Supabase Docs'] }; for (let i = 0; i < 3; i++) { await g.tick(); W.now += 60000; }
  W.page = { private: true }; W.list = [win('chrome', 'Gift - Google Chrome', true)]; await g.tick(); W.page = { url: 'https://accounts.google.com/signin', title: 'Sign in', tabs: [] }; await g.tick(); const kept = fs.readFileSync(path.join(dir, 'work.json'), 'utf8'); a.ok(!/KeePass|Gift|accounts\.google|Jarvis/.test(kept));
  W.now += 15 * 3600e3; W.list = [win('Spotify', 'Spotify Premium', true)]; a.equal(g.command('Continue where I stopped').quiet, true); await until(() => did.length > 1); await new Promise((k) => setTimeout(k, 30)); a.match(said[0], /^Yesterday, until 9:\d\d, you were working on Offer Rossi, and the page Supabase Docs\. I am opening it\.$/); a.deepEqual(did, [['open_file', '/d/Offer_Rossi.docx'], ['open_website', 'https://supabase.com/docs']], 'Spotify is open already');
});
test('nothing is kept before you say yes, and no deletes everything', async () => {
  const { g, W, store, said, dir } = world(); store.d.again = undefined; W.list = [win('WINWORD', 'Offer_Rossi - Word', true)]; await g.tick(); a.equal(g.list.length, 0); a.ok(!fs.existsSync(path.join(dir, 'work.json'))); W.yes = false; g.command('continue where I left off'); await new Promise((k) => setTimeout(k, 10)); a.equal(g.on, false); a.match(said[0], /Shall I/);
  W.yes = true; g.command('continue where i stopped'); await new Promise((k) => setTimeout(k, 20)); a.equal(g.on, true); a.equal(g.list.length, 1); a.ok(fs.existsSync(path.join(dir, 'work.json'))); a.match(g.command('stop remembering what I have open').say, /deleted/); a.equal(g.on, false); a.ok(!fs.existsSync(path.join(dir, 'work.json')));
});
test('he offers it once after a long pause, and not while you are away', async () => {
  const { g, W, said } = world(); W.list = [win('EXCEL', 'plan.xlsx - Excel', true)]; await g.tick(); W.now += 60000; await g.tick(); W.idle = 900; W.now += 600000; await g.tick(); a.equal(g.list[0].to, +new Date(2026, 11, 23, 9, 1)); W.idle = 0; W.now += 12 * 3600e3; W.list = [win('Spotify', 'x', true)];
  await g.tick(); a.equal(said.length, 0, 'not a good moment yet'); W.may = true; W.now += 60000; await g.tick(); await new Promise((k) => setTimeout(k, 10)); a.equal(said.length, 1); a.match(said[0], /plan\. Shall I open it again/); W.now += 60000; await g.tick(); await new Promise((k) => setTimeout(k, 10)); a.equal(said.length, 1);
  a.match(g.command('what was I working on yesterday').say, /plan/); W.now += 9 * 864e5; await g.tick(); a.equal(g.list.length, 1, 'older than a week is gone');
});
test('the page comes from the address field, and a private window tells nothing', async () => {
  const hands = (title, items, window = title) => ({ windows: async () => [{ app: 'chrome', title, active: true, rect: [0, 0, 1000, 800] }], readWindow: async () => ({ window, items }) }), bar = { kind: 'field', name: 'Address and search bar', value: 'news.example.com/a?utm=1', at: [300, 60] };
  a.deepEqual(await address(hands('News - Google Chrome', [bar, { kind: 'tab', name: 'News' }])), { private: false, url: 'https://news.example.com/a?utm=1', title: 'News', tabs: ['News'], app: 'chrome' });
  for (const [t, i, w] of [['x - Google Chrome (Incognito)', []], ['x - Google Chrome', [], 'x - Google Chrome (In incognito)'], ['x', [{ kind: 'button', name: 'InPrivate', at: [900, 60] }]], ['x — Navigazione anonima di Mozilla Firefox', []]]) a.deepEqual(await address(hands(t, [bar, ...i], w)), { private: true }, t);
  a.equal((await address(hands('Help', [bar, { kind: 'button', name: 'Open an incognito window', at: [400, 500] }]))).private, false); a.equal(page('Docs - Work - Microsoft\u200b Edge'), 'Docs'); a.equal(page('A - B - Google Chrome - Work'), 'A - B');
});
test('files are found by the name in the title', () => {
  const l = [{ name: 'Offer.docx' }, { name: 'a.md' }, { name: 'plan.xlsx' }]; a.equal(fileIn('Offer - Word', l).name, 'Offer.docx'); a.equal(fileIn('*plan.xlsx - Excel', l).name, 'plan.xlsx'); a.equal(fileIn('Offers of the day - Shop', l), null);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'recent-')); fs.writeFileSync(path.join(d, 'recently-used.xbel'), '<xbel><bookmark href="file:///home/me/a%20b.pdf" added="2026-12-01T10:00:00Z" modified="2026-12-02T10:00:00Z" visited="2026-12-03T10:00:00Z"></bookmark><bookmark href="file:///x/c.txt" modified="2026-12-05T10:00:00Z"></bookmark></xbel>'); a.deepEqual(recents({ win: false, env: { XDG_DATA_HOME: d } })().map((x) => x.path), ['/x/c.txt', '/home/me/a b.pdf']);
  const w = path.join(d, 'Microsoft', 'Windows', 'Recent'); fs.mkdirSync(w, { recursive: true }); fs.writeFileSync(path.join(w, 'x.pdf.lnk'), ''); fs.writeFileSync(path.join(w, 'Folder.lnk'), ''); a.deepEqual(recents({ win: true, env: { APPDATA: d }, link: (f) => /Folder/.test(f) ? 'C:\\Folder' : 'C:\\Me\\x.pdf' })().map((x) => x.name), ['x.pdf']);
});
