const t = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { Voices, named, NAMES } = require('../app/main/voices'), lang = require('../app/lang'), parts = require('../app/main/parts.json'), at = (...f) => path.join(__dirname, '../app', ...f), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

t('he knows every voice of the list by its name', () => {
  const EVERY = new Function(`${/const EVERY = \{[\s\S]*?\n\}/.exec(fs.readFileSync(at('ui/app.js'), 'utf8'))[0]}; return EVERY;`)(), list = EVERY.en.flatMap(([, ...l]) => l.map(([id, name]) => [name.toLowerCase(), id]));
  a.deepEqual(Object.fromEntries(list.sort()), Object.fromEntries(Object.entries(NAMES).sort())); a.deepEqual(EVERY.en[0].slice(1).map((x) => x[1]), ['Mike', 'Heart'], 'the recommended ones'); a.equal(new Set(list.map((x) => x[1])).size, list.length);
});

t('what means another voice, and what does not', () => {
  for (const [s, n] of [['Use the voice Mike.', 'mike'], ['Please use Mike\'s voice', 'mike'], ['change your voice to Robert', 'robert'], ['Can you switch to the voice of Heart?', 'heart'], ['Switch the voice to Emma, please', 'emma'], ['speak with Robert\u2019s voice', 'robert'], ['talk like Mike', 'mike'], ['Turn your voice into George\'s voice now', 'george']]) a.equal(named(s), n, s);
  for (const s of ['call Mike', 'play the voice message of Mike', 'use the voice', 'speak like a pirate', 'write to Robert that I use the voice Mike', 'change your voice', 'open the voice settings', 'talk to Mike', 'turn your voice down', 'tell Emma to use the voice Mike']) a.equal(named(s), null, s);
});

const make = (x = {}) => { const log = [], v = new Voices({ voice: () => log.now ?? 107, missing: () => log.gone ? 0 : x.size || 0, set: (id) => { log.now = id; log.push('set ' + id); }, get: async () => { log.push('get'); await x.wait; if (x.ok !== false) log.gone = true; return x.ok !== false; }, settled: async () => { log.push('here'); }, tell: async (s) => { log.push(s); }, ...x.more }); return { v, log }; };
t('a voice that is here speaks at once, another one is fetched first', async () => {
  const b = make(); a.equal(await b.v.use(200), true); a.deepEqual(b.log.slice(), ['set 200', 'here', 'This is how I sound now. I hope you like it.']);
  const c = make({ size: 63221984 }); await c.v.use(200); a.deepEqual(c.log.slice(), ['set 200', 'I am getting the voice Mike, 63 MB. Go on as usual until it is here.', 'get', 'here', 'This is how I sound now. I hope you like it.']);
  const d = make({ size: 9, ok: false }); a.equal(await d.v.use(3), false); a.match(d.log.at(-1), /could not get this voice/); a.ok(!d.log.includes('here'));
});
t('when you change your mind meanwhile, only the last voice speaks up', async () => {
  let go; const b = make({ size: 9, wait: new Promise((k) => { go = k; }) }), one = b.v.use(3), two = b.v.use(200); go(); a.deepEqual(await Promise.all([one, two]), [false, true]); a.equal(b.log.filter((x) => /This is how I sound/.test(x)).length, 1); a.equal(b.log.now, 200);
});
t('the sentence works in English only, and says so when it is the voice already', async () => {
  const b = make(); a.match(b.v.command('use the voice Robert').say, /already hear the voice Robert/); a.equal(b.v.command('what time is it'), null); a.equal(b.v.command('use the voice Mike').quiet, true); await new Promise((k) => setTimeout(k, 90)); a.equal(b.log.now, 200);
  try { lang.use('it'); a.equal(b.v.command('use the voice Heart'), null); } finally { lang.use('en'); }
});

t('his voice is put together from the published file, and a broken one is noticed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mike-')), out = path.join(dir, 'out'), from = path.join(dir, 'from.onnx'), raw = crypto.randomBytes((1 << 20) + 5000), edge = (1 << 20) - 2, want = Buffer.from(raw), join = Buffer.from('behind'); Buffer.from('aabbccdd', 'hex').copy(want, edge); Buffer.from('11', 'hex').copy(want, 7);
  fs.copyFileSync(at('voice/mike/make.js'), path.join(dir, 'make.js')); fs.writeFileSync(path.join(dir, 'join.bin'), join); fs.writeFileSync(path.join(dir, 'tokens.txt'), 'x 1\n'); fs.writeFileSync(path.join(dir, 'map.json'), JSON.stringify({ size: raw.length, change: [[edge, 'aabbccdd'], [7, '11']], whole: sha(Buffer.concat([want, join])) })); fs.writeFileSync(from, raw);
  const { make: put } = require(path.join(dir, 'make.js')); put(from, out); a.ok(fs.readFileSync(path.join(out, 'model.onnx')).equals(Buffer.concat([want, join])), 'also where a change lies between two pieces'); a.equal(fs.readFileSync(path.join(out, 'tokens.txt'), 'utf8'), 'x 1\n');
  raw[50] ^= 1; fs.writeFileSync(from, raw); a.throws(() => put(from, out), /did not come out right/); fs.writeFileSync(from, raw.subarray(0, 900)); a.throws(() => put(from, out), /missing/); fs.rmSync(dir, { recursive: true });
});
t('everything his voice needs comes with the program', () => {
  const map = JSON.parse(fs.readFileSync(at('voice/mike/map.json'), 'utf8')); a.equal(map.size, parts.voiceMike.size); a.match(parts.voiceMike.url, /resolve\/[0-9a-f]{40}\//, 'always the same file, also when they publish a new one'); a.match(map.whole, /^[0-9a-f]{64}$/);
  const sounds = fs.readFileSync(at('voice/mike/tokens.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.replace(/ \d+$/, '')); a.ok(sounds.length > 100); for (const s of sounds) a.equal([...s].length, 1, s); for (const s of 'aɪʊɔeo_^$') a.ok(sounds.includes(s), s);
  for (const f of ['phontab', 'phonindex', 'phondata', 'intonations', 'en_dict', 'it_dict', 'sq_dict', 'lang/gmw/en-US', 'lang/gmw/en-GB-x-rp', 'lang/roa/it', 'lang/ine/sq']) a.ok(fs.statSync(at('voice/mike/sounds', f)).size > 90, f);
});
t('the way to the pronunciation has no folder names in it that Windows could spoil', () => {
  const was = process.cwd(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mouth-')); fs.writeFileSync(path.join(dir, 'model.onnx'), ''); try { process.chdir(at('voice')); const { mouth } = require('../app/voice/build'), v = mouth(dir, 'mike', 2).model.vits, k = mouth(dir, 'old', 2, { accent: 'gb' }).model.kokoro; for (const m of [v, k]) { a.equal(m.dataDir, path.join('mike', 'sounds')); a.equal(m.model, path.join(dir, 'model.onnx')); } } finally { process.chdir(was); fs.rmSync(dir, { recursive: true }); }
  const main = fs.readFileSync(at('main/main.js'), 'utf8'); for (const f of ['worker.js', 'probe.js']) a.match(main, new RegExp(`fork\\(path\\.join\\(ROOT, 'voice', '${f}'\\), \\[\\], \\{[^}]*cwd: path\\.join\\(ROOT, 'voice'\\)`), f);
});
