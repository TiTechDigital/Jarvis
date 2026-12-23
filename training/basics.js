'use strict';
// Turns the sentences from basics.py into numbers: what each one means to his network, and what it makes of it.
// Only these numbers go into the app, not the sentences. Run it again whenever brain.onnx changes.
const fs = require('fs'), path = require('path'), { Net } = require('../app/mind/net'), { pack } = require('../app/mind/school');
(async () => {
  const dir = path.join(__dirname, '..', 'app', 'assets', 'brain'), about = JSON.parse(fs.readFileSync(path.join(dir, 'brain.json'), 'utf8')), net = new Net(dir, console.log); if (!await net.start()) process.exit(1); const rows = [];
  for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) { const { said, intent } = JSON.parse(l), r = await net.read(said); rows.push({ v: r.vec, p: r.p, y: about.intents.indexOf(intent) }); }
  const b = pack(rows, fs.statSync(path.join(dir, 'brain.onnx')).size); fs.writeFileSync(path.join(dir, 'basics.bin'), b); console.log(`${rows.length} sentences, ${(b.length / 1024).toFixed(0)} KB`); net.stop();
})();
