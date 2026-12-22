const t = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Notes, findVault } = require('../app/main/notes.js');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-'));
t('remembers, finds and forgets', () => { const n = new Notes(path.join(dir(), 'J')); n.remember('His sister is called Sara'); a.equal(n.search('sister')[0].where, 'Memory'); a.equal(n.forget('sister').length, 1); a.equal(n.search('sister').length, 0); });
t('finds old conversations and notes in the same vault', () => { const v = dir(); fs.mkdirSync(path.join(v, '.obsidian')); fs.writeFileSync(path.join(v, 'Ideas.md'), 'The shop opens in March'); const n = new Notes(path.join(v, 'Jarvis')); n.log('open the garage', 'Done.', ['Open garage']); a.ok(n.search('garage').length); a.equal(n.search('shop opens')[0].where, 'Ideas.md'); });
t('history can be switched off', () => { const d = path.join(dir(), 'J'); new Notes(d, false).log('a', 'b'); a.ok(!fs.existsSync(d)); });
t('finds the open vault', () => { const c = dir(), v = dir(); fs.mkdirSync(path.join(c, 'obsidian')); fs.writeFileSync(path.join(c, 'obsidian', 'obsidian.json'), JSON.stringify({ vaults: { x: { path: v, ts: 1, open: true }, y: { path: '/gone', ts: 9 } } })); a.equal(findVault(c), v); });
