'use strict';
// Every file of the program can be read. A name that is used twice stops a whole screen, and no other test would notice.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process'), app = path.join(__dirname, '..', 'app');
test('no file has a mistake that keeps it from starting', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parse-')), bad = [], l = ['main', 'mind', 'brains', 'hands', 'voice', 'ui'].flatMap((d) => fs.readdirSync(path.join(app, d)).filter((f) => f.endsWith('.js')).map((f) => [d, f])); assert.ok(l.length > 50);
  const one = ([d, f]) => new Promise((ok) => { let file = path.join(app, d, f); const text = fs.readFileSync(file, 'utf8'); if (/^(?:import|export)\b/m.test(text)) { file = path.join(dir, `${d}-${f.replace(/\.js$/, '.mjs')}`); fs.writeFileSync(file, text); } execFile(process.execPath, ['--check', file], (e, _, err) => { if (e) bad.push(`${d}/${f}: ${(/\w*Error: .*/.exec(err) || [err])[0]}`); ok(); }); });
  const next = async () => { while (l.length) await one(l.pop()); }; await Promise.all([next(), next(), next()]); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(bad, []);
});
