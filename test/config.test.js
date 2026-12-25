const t = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Config } = require('../app/main/config.js');
const withSaved = (x) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-')); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify(x)); return new Config(d); };
t('the old standard voice moves to the new one', () => a.equal(withSaved({ setupDone: true, voice: 26 }).get('voice'), 200));
t('a voice you chose yourself stays', () => { a.equal(withSaved({ voice: 14 }).get('voice'), 14); a.equal(withSaved({ voice: 26, intro: true }).get('voice'), 26); });
