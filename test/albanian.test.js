'use strict';
// His Albanian hearing: it knows the sounds better than the words. What he makes of it, and how it gets onto the computer.
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const lang = require('../app/lang'), { once, apart, sound } = require('../app/lang/near'), says = require('../app/lang/sq-says'), { pieces, whisper } = require('../app/voice/build'), { Core } = require('../app/main/core'), F = require('../app/main/fetcher'), parts = require('../app/main/parts.json');
const sq = (f) => { lang.use('sq'); try { return f(); } finally { lang.use('en'); } };

test('what came out wrong becomes the sentence it sounds like', () => sq(() => {
  for (const [heard, meant] of [['Fiktritat.', 'fik dritat'], ['Ndis dritat në kuzhin.', 'ndiz dritat në kuzhinë'], ['Sa shtë ora.', 'sa është ora'], ['me zgjone shtatë', 'më zgjo në shtatë'], ['Vendos një kombatës për dhjetëminuta', 'vendos një kohëmatës për dhjetë minuta'], ['Li telefonin tim', 'lidh telefonin tim'], ['Çfarë katëre?', 'çfarë ka të re'], ['Vazhatë kumbeta.', 'vazhdo aty ku mbeta']]) a.equal(lang.heard(heard).toLowerCase(), meant, heard);
  a.match(lang.hear(lang.heard('Fiktritat')), /turn off lights/); a.match(lang.hear(lang.heard('Vendos një kombatës për dhjetëminuta')), /timer for 10 minutes/);
}));
test('everything else stays as you said it', () => sq(() => {
  for (const s of ['Unë mendoj se ky është një problem i madh', 'Ministri i Jashtëm udhëtoi dje në Bruksel', 'Fëmijët luajnë në park', 'Faleminderit shumë për gjithçka', 'Luaj Dua Lipa', 'Hap Blender', 'po', 'jo', '']) a.equal(lang.heard(s), s);
  a.equal(lang.heard('Mbledhja u mbajt në zyrë', true), 'Mbledhja u mbajt në zyrë');
}));
test('nothing on the list gives something away for good, and he knows every sentence', () => sq(() => {
  for (const s of says) a.doesNotMatch(String(lang.hear(s)), /full control|auto accept|unlock|disarm|delete|remove/, s); a.ok(says.length > 500); a.equal(new Set(says).size, says.length);
  for (const s of ['dëgjo vetëm mua', 'dëgjo të gjithë', 'më shiko si e bëj', 'vendos ngrohjen në njëzet e dy gradë', 'dritat në tridhjetë për qind']) a.ok(lang.hear(s), s); a.equal(lang.hear('vendos ngrohjen në njëzet e dy gradë'), 'set heating to 22');
}));
test('in English and Italian nothing is touched', () => { for (const c of ['en', 'it']) { lang.use(c); a.equal(lang.heard('Fiktritat'), 'Fiktritat'); } lang.use('en'); });
test('his name in front stays', () => sq(() => { const c = Object.create(Core.prototype); c.cfg = { get: (k) => ({ wake: 'Jarvis', taught: [] })[k] }; a.equal(c.plainly('Jarvis, fiktritat'), 'Jarvis, fik dritat'); a.equal(c.plainly('Fiktritat'), 'fik dritat'); a.equal(c.plainly('Jarvis, si je?'), 'Jarvis, si je?'); }));
test('a no may be guessed, a yes never: then he asks for a longer one, once', () => sq(() => {
  const { yesNo } = require('../app/main/words'); for (const t of ['Tjorë.', 'Tior', 'I gjo', 'Gjohë', 'Jo.', 'Jo, lëre']) a.equal(yesNo(t) ?? lang.tiny(t), false, t); for (const t of ['Po.', 'P.', 'Po, bëje', 'Po beji.']) a.equal(yesNo(t) ?? lang.tiny(t), true, t); for (const t of ['Për', 'Të', 'O.', 'U.', 'Bës']) a.equal(yesNo(t) ?? lang.tiny(t), null, t);
  const said = [], c = Object.create(Core.prototype); Object.assign(c, { asking: {}, speaking: false, say: (t) => said.push(t) }); c.unsure('Për'); c.unsure('O.'); a.equal(said.length, 1); a.match(lang.tr(said[0]), /po, bëje/); c.asking = {}; c.unsure('Unë mendoj se kjo është mirë'); a.equal(said.length, 1);
}));
test('said again and again is said once', () => { for (const [x, y] of [['unë unë unë', 'unë'], ['Sa e shtora, sa e shtora', 'Sa e shtora'], ['Ndalo muzikën.', 'Ndalo muzikën.'], ['dhjetë e dhjetë minuta', 'dhjetë e dhjetë minuta'], ['', '']]) a.equal(once(x), y); });
test('close sounds are close', () => { a.equal(apart('fik', 'fik'), 0); a.ok(apart(sound('ndiz'), sound('ndis')) < 0.15); a.ok(apart(sound('ndiz dritat'), sound('hap Spotify')) > 0.5); });

test('long speech is cut at a pause, a command never', () => {
  const R = 16000, talk = (s) => Float32Array.from({ length: s * R }, (_, i) => Math.sin(i / 7) * 0.3), rest = (s) => new Float32Array(s * R), join = (...l) => { const o = new Float32Array(l.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; }, secs = (P) => P.map((p) => +((p.length / R - 1) / 2).toFixed(1));
  a.deepEqual(secs(pieces(join(talk(3), rest(0.4), talk(3)))), [3.2, 3.2]); a.equal(pieces(join(talk(1.5), rest(0.4), talk(1.5))).length, 1); a.equal(pieces(new Float32Array(0)).length, 1);
  const long = pieces(talk(20)); a.ok(long.length >= 3 && secs(long).every((s) => s <= 8.2)); a.ok(Math.abs(secs(long).reduce((x, y) => x + y) - 20) < 0.3);
});
test('the file from its author is checked, put together and only then used', async () => {
  const p = parts.earsSq, map = require('../app/voice/sq/map.json'); a.match(p.url, /^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[0-9a-f]{40}\//); a.match(p.sha256, /^[0-9a-f]{64}$/); for (const k of ['encoder', 'decoder']) { a.match(map.whole[k], /^[0-9a-f]{64}$/); a.ok(map[k].length > 200); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-')), body = Buffer.from('not a model'), item = { id: 'x', url: 'https://example.org/a.bin', sha256: require('crypto').createHash('sha256').update(body).digest('hex'), size: body.length, make: 'sq' }; F.useFetch(async () => new Response(body)); await a.rejects(F.install(item, dir)); a.equal(F.isInstalled(item, dir), false);
  F.useMaker(async (what, from, to) => { a.equal(what, 'sq'); a.ok(fs.existsSync(from)); fs.mkdirSync(to); for (const f of ['encoder.int8.onnx', 'decoder.int8.onnx', 'tokens.txt']) fs.writeFileSync(path.join(to, f), ''); }); const at = await F.install(item, dir); a.ok(F.isInstalled(item, dir)); a.ok(whisper(at)); a.equal(fs.existsSync(path.join(dir, 'a.bin')), false); fs.rmSync(dir, { recursive: true, force: true });
});
test('a busy server is left alone for a while and asked again', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-')), body = Buffer.from('all here'), sha256 = require('crypto').createHash('sha256').update(body).digest('hex'); let n = 0; F.hurry(); F.useFetch(async () => (++n < 3 ? new Response('', { status: 429, headers: { 'retry-after': '40' } }) : new Response(body)));
  await F.download({ url: 'https://example.org/b.bin', sha256, size: body.length }, path.join(dir, 'b.bin')); a.equal(n, 3); a.equal(fs.readFileSync(path.join(dir, 'b.bin'), 'utf8'), 'all here');
  F.useFetch(async () => new Response('', { status: 429 })); await a.rejects(F.download({ url: 'https://example.org/c.bin', sha256, size: 3 }, path.join(dir, 'c.bin')), /server is busy/); fs.rmSync(dir, { recursive: true, force: true });
});
