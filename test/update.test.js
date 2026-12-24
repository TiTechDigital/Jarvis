const t = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Update, pick, newer, news } = require('../app/main/update'), { Keep } = require('../app/main/keep');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jv-')), store = (d = {}) => ({ d, get: (k) => d[k], set: (x) => Object.assign(d, x) }), SHA = 'a'.repeat(64);
const rel = (v = '1.6.0', x = {}, y = {}) => ({ tag_name: 'v' + v, draft: false, prerelease: false, body: `Hello\n\n## New in ${v}\n\n- **He flies.** Yes.\n- **Faster**, a lot\n\n## New in 1.0.0\n\n- **Old**\n`, assets: [{ name: `TiJarvis-Setup-${v}.exe`, state: 'uploaded', size: 144e6, digest: 'sha256:' + SHA, browser_download_url: `https://github.com/TiTechDigital/Jarvis/releases/download/v${v}/TiJarvis-Setup-${v}.exe`, ...y }, { name: `jarvis-${v}-1-x86_64.pkg.tar.zst`, state: 'uploaded', size: 165e6, digest: 'sha256:' + SHA, browser_download_url: `https://github.com/TiTechDigital/Jarvis/releases/download/v${v}/jarvis-${v}-1-x86_64.pkg.tar.zst` }], ...x });
const make = (x = {}) => { const log = { said: [], started: [], kept: [], asked: [] }; const u = new Update({ version: '1.5.0', win: true, dir: tmp(), store: store(), can: true, get: async () => rel(), download: async (i, f, p) => { p(1, 2); fs.writeFileSync(f, 'new'); }, same: async (f) => fs.existsSync(f), offer: async (q) => { log.asked.push(q); return true; }, tell: async (s) => { log.said.push(s); return true; }, free: async () => {}, calm: () => true, hidden: () => false, keep: (v) => log.kept.push(v), why: (e) => e.message, open: () => {}, start: async (f) => { log.started.push(path.basename(f)); }, ...x }); return { u, log }; };

t('newer is newer, not only different', () => { a.ok(newer('1.5.1', '1.5.0')); a.ok(newer('v1.10.0', '1.9.9')); a.ok(!newer('1.5.0', '1.5.0')); a.ok(!newer('1.4.9', '1.5.0')); a.ok(!newer('beta', '1.5.0')); a.deepEqual(news(rel().body, '1.6.0'), ['He flies', 'Faster']); });
t('only a finished file from the own release page, with a fingerprint', () => {
  a.equal(pick(rel(), true).name, 'TiJarvis-Setup-1.6.0.exe'); a.equal(pick(rel(), false).name, 'jarvis-1.6.0-1-x86_64.pkg.tar.zst');
  for (const r of [rel('1.6.0', { assets: [] }), rel('1.6.0', { draft: true }), rel('1.6.0', { prerelease: true }), rel('1.6.0', {}, { digest: null }), rel('1.6.0', {}, { state: 'starter' }), rel('1.6.0', {}, { browser_download_url: 'https://evil.example/TiJarvis-Setup-1.6.0.exe' }), rel('1.6.0', {}, { name: 'TiJarvis-Setup-1.5.0.exe' }), {}, null]) a.equal(pick(r, true), null);
});
t('he asks, and installs only after a yes', async () => {
  const { u, log } = make(); await u.tick(); await new Promise((k) => setTimeout(k, 50)); a.equal(log.asked.length, 1); a.deepEqual(log.started, ['TiJarvis-Setup-1.6.0.exe']); a.deepEqual(log.kept, ['1.6.0']); a.equal(u.store.d.updating.to, '1.6.0');
  const n = make({ offer: async () => false }); await n.u.tick(); await n.u.tick(); a.deepEqual(n.log.started, []); a.ok(n.u.store.d.updateLater.until > Date.now() + 15 * 3600e3);
  const q = make({ offer: async () => { throw new Error('must not ask'); } }); q.u.store.d.updateLater = n.u.store.d.updateLater; await q.u.tick(); a.deepEqual(q.log.started, []);
  const off = make({ get: async () => { throw new Error('must not look'); } }); off.u.store.d.updates = false; await off.u.tick(); a.equal(off.u.found, null);
  const busy = make({ calm: () => false }); await busy.u.tick(); a.equal(busy.log.asked.length, 0);
});
t('a failed update changes nothing and says so', async () => {
  const { u, log } = make({ download: async () => { throw new Error('The downloaded file did not match its fingerprint'); } }); await u.check(); await a.rejects(u.install()); a.deepEqual(log.started, []); a.match(log.said[0], /did not work.*fingerprint.*Nothing was changed/s); a.equal(u.stage, ''); a.equal(u.store.d.updating, null);
});
t('a file that changed after the download is not started', async () => { let n = 0; const { u, log } = make({ same: async () => ++n > 9 }); await u.check(); await a.rejects(u.install(), /changed on this computer/); a.deepEqual(log.started, []); });
t('after the restart he knows whether it worked', () => {
  const s = store({ updating: { from: '1.5.0', to: '1.6.0' } }), dir = tmp(); a.match(new Update({ version: '1.6.0', dir, store: s }).arrived(), /up to date.*1\.6\.0/); a.equal(new Update({ version: '1.6.0', dir, store: s }).arrived(), '');
  a.match(new Update({ version: '1.5.0', dir, store: store({ updating: { from: '1.5.0', to: '1.6.0' } }) }).arrived(), /still on version 1\.5\.0/);
});
t('asked by voice', async () => {
  const { u, log } = make(); a.match((await u.command('Which version are you?')).say, /1\.5\.0/); a.match((await u.command('Is there a new version?')).say, /1\.6\.0 is there/); a.deepEqual(log.started, []); a.match((await u.command('Please update yourself.')).say, /getting version 1\.6\.0/); await new Promise((k) => setTimeout(k, 30)); a.deepEqual(log.started, ['TiJarvis-Setup-1.6.0.exe']);
  const same = make({ get: async () => rel('1.5.0') }); a.match((await same.u.command('update yourself')).say, /up to date/); const net = make({ get: async () => { throw new Error('no net'); } }); a.match((await net.u.command('check for updates')).say, /internet/);
  for (const x of ['update my website', 'update windows', 'install spotify', 'update the readme in my project', 'open the update page', 'install the new keyboard']) a.equal(await make().u.command(x), null, x);
});
t('his memory: copied, and put back when a file is broken', () => {
  const d = tmp(), k = new Keep(d), w = (n, x) => fs.writeFileSync(path.join(d, n), x), r = (n) => fs.readFileSync(path.join(d, n), 'utf8');
  w('settings.json', '{"userName":"Marco"}'); w('learned.json', '{"learned":[1]}'); w('door.json', '{"secret":1}'); a.equal(k.daily(), 2); a.equal(k.daily(), 0); a.ok(!fs.existsSync(path.join(k.copies()[0], 'door.json')));
  w('settings.json', '{"userName":"Mar'); w('learned.json', ''); a.deepEqual(k.rescue(), ['settings.json', 'learned.json']); a.equal(r('settings.json'), '{"userName":"Marco"}'); a.equal(r('learned.json'), '{"learned":[1]}'); a.deepEqual(k.rescue(), []);
  w('settings.json', 'broken'); a.equal(k.copy('before-1.6.0'), 1); a.ok(!fs.existsSync(path.join(d, 'backups', 'before-1.6.0', 'settings.json'))); a.deepEqual(k.rescue(), ['settings.json']);
  for (let i = 0; i < 12; i++) k.copy('x' + i); a.equal(k.copies().length, 7); k.forget('learned.json'); a.ok(k.copies().every((c) => !fs.existsSync(path.join(c, 'learned.json'))));
});
