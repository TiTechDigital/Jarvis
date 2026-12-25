'use strict';
// He speaks Italian and Albanian too: every text has its translation, and what he tells you to say is understood.
const t = require('node:test'), a = require('node:assert'), fs = require('fs'), path = require('path');
const lang = require('../app/lang'), { translator } = require('../app/lang/tr'), D = { it: require('../app/lang/it.json'), sq: require('../app/lang/sq.json') }, { THINGS, News } = require('../app/main/news');
const each = (f) => { try { for (const c of ['it', 'sq']) { lang.use(c); f(c, D[c]); } } finally { lang.use('en'); } }, holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

t('both languages have the same texts, with nothing lost in them', () => {
  a.deepEqual(Object.keys(D.it), Object.keys(D.sq)); each((c, d) => { for (const [k, v] of Object.entries(d)) { a.ok(v && v.trim(), `${c}: ${k}`); a.equal(holes(v), holes(k), `${c}: ${k}`); } });
});

t('sentences are turned over whole, piece by piece, and never half', () => {
  const T = translator({ 'It is open.': 'È aperto.', 'I open {a}.': 'Apro {a}.', 'You have {n} mails.': 'Hai {n} mail.', 'the lights': 'le luci', 'the {a}': '{a}', 'It is {time}.': 'Ore {time}.', '{0} stopped': '{0} si è fermato', 'Marco said {a}': 'Marco ha detto {a}', 'Go on. It resets {a}.': 'Vai avanti. Si azzera alle {a}.' }, { Monday: 'lunedì' }, [], { and: 'e', count: ['uno', 'due', 'tre'] });
  for (const [en, it] of [['It is open.', 'È aperto.'], ['I open the lights.', 'Apro le luci.'], ['I open the lights and the TV.', 'Apro le luci e TV.'], ['You have 3 mails.', 'Hai 3 mail.'], ['You have three mails.', 'Hai tre mail.'], ['It is open. You have 2 mails.', 'È aperto. Hai 2 mail.'], ['It is 7:30.', 'Ore 7:30.'], ['continue where I stopped', 'continue where I stopped'], ['It resets 2am. It is open.', 'Si azzera alle 2am. È aperto.'], ['Meeting on Monday', 'Meeting on lunedì'], ['Nobody knows this one.', 'Nobody knows this one.'], ['', '']]) a.equal(T(en), it);
  a.equal(T.known('It is open.'), true); a.equal(T.known('Nobody knows this one.'), false);
});

t('what he says is in his language', () => {
  const L = { 'The TV is on.': ['TV: acceso.', 'TV: ndezur.'], 'It is paused.': ['È in pausa.', 'Është në pauzë.'], 'Good. I wake up every day at 6:00.': ['Bene. Mi sveglio ogni giorno alle 6:00.', 'Mirë. Zgjohem çdo ditë në orën 6:00.'],
    'I see you, sitting in front of me. Around you I see a phone, two chairs and a cup.': ['Ti vedo, davanti a me. Intorno a te vedo un telefono, due sedie e una tazza.', 'Të shoh, përballë meje. Rreth teje shoh një telefon, dy karrige dhe një filxhan.'],
    'The notes are ready. One decision, and three things to do. Marco has two and Anna has one.': ['Gli appunti sono pronti. Una decisione e tre cose da fare. Marco ne ha due e Anna ne ha una.', 'Shënimet janë gati. Një vendim dhe tre gjëra për të bërë. Marco ka dy dhe Anna ka një.'] };
  let n = 0; each((c) => { for (const [en, l] of Object.entries(L)) a.equal(lang.tr(en), l[n], c); n++; }); a.equal(lang.tr('It is paused.'), 'It is paused.');
});

t('everything he suggests himself he also understands', () => each((c) => {
  const shown = new News({}).things; a.deepEqual(THINGS.filter((x) => !shown.includes(x)).map((x) => x.only), ['en'], 'the voice that speaks only English is not offered here'); for (const x of shown) { const said = lang.tr(x.ask); a.notEqual(said, x.ask, `${c}: ${x.ask}`); a.ok(lang.hear(said) || lang.big(said) || lang.wish(said), `${c}: ${said}`); }
}));

t('simple wishes become the command he knows, with your names as you said them', () => {
  const S = { it: { 'Apri Spotify': 'open Spotify', 'Jarvis, che ore sono?': /time/, 'Alza il volume': /volume|louder/, 'Annulla la missione': /mission/, 'Riprendi da dove ero': 'continue where I stopped' }, sq: { 'Hap Spotify': 'open Spotify', 'Sa është ora?': /time/, 'Vazhdo ku e lashë': 'continue where I stopped' } };
  each((c) => { for (const [s, w] of Object.entries(S[c])) { const h = lang.hear(s.replace(/^Jarvis, /, '')); a.ok(h, `${c}: ${s}`); if (w instanceof RegExp) a.match(h, w); else a.equal(h.toLowerCase(), w.toLowerCase()); } a.equal(lang.hear(c === 'it' ? 'Cosa pensi della filosofia di Kant?' : 'Çfarë mendon për filozofinë e Kantit?'), null); });
});

t('what is in his language already stays as it is, also where a word looks English', () => {
  each((c) => { for (const s of c === 'it' ? ['Fatto. La tabella è in Documenti.', 'Le tre offerte sono in una tabella.', 'File salvato in Documenti.', 'Ho finito, il file è in Documenti.'] : ['Tabela është në Dokumente.', 'E bëra me kujdes.', 'Skedari u ruajt në Dokumente.']) a.equal(lang.tr(s), s); });
  const T = translator({ '{a} in {b}.': '{a} a {b}.', 'the lamp': 'la lampada' }, {}, [], { same: ['in'] }); a.equal(T('the lamp in Milano.'), 'la lampada a Milano.'); a.equal(T('Tutto in Documenti.'), 'Tutto in Documenti.');
});

t('the names of the things he sees, the meeting and the mission are in his language', async () => {
  const { called } = await import('../app/ui/reading.js'), eyes = fs.readFileSync(path.join(__dirname, '../app/ui/eyes.js'), 'utf8'), cut = eval(/called\(\{ name: x\.name, count: 1 \}\)\)\.replace\((\/.+?\/), ''\)/.exec(eyes)[1]);
  const all = 'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(','); a.equal(all.length, 80);
  each((c) => { for (const name of all) { const e = called({ name, count: 1 }), s = lang.tr(e); a.notEqual(s, e, `${c}: ${name}`); a.doesNotMatch(s.replace(cut, ''), /^(?:un[ao]?|dei|një)\b|^un'/, s); } a.equal(lang.tr('a cup').replace(cut, ''), c === 'it' ? 'tazza' : 'filxhan'); a.equal(lang.tr('an apple').replace(cut, ''), c === 'it' ? 'mela' : 'mollë'); });
  a.equal('a cup'.replace(cut, ''), 'cup'); each((c) => { a.match(lang.tr('1 has agreed'), c === 'it' ? /^1 ha / : /^1 ka /); a.match(lang.tr('3 have agreed'), c === 'it' ? /^3 hanno / : /^3 kanë /); a.equal(lang.tr('The look'), c === 'it' ? 'Lo stile' : 'Stili'); }); a.match(fs.readFileSync(path.join(__dirname, '../app/ui/mission.js'), 'utf8'), /\['The look', b\.look\]/);
});

t('the language can be changed by voice, from every language', () => {
  try { for (const [c, s, w] of [['en', 'speak Italian', 'it'], ['en', 'speak Albanian', 'sq'], ['it', 'Parla inglese', 'en'], ['it', 'Parla albanese', 'sq'], ['sq', 'Fol anglisht', 'en'], ['sq', 'Fol italisht', 'it']]) { lang.use(c); a.equal(lang.wish(s), w, s); } } finally { lang.use('en'); }
  a.match(fs.readFileSync(path.join(__dirname, '../app/main/main.js'), 'utf8'), /core\.language = speakIn/);
});

t('the page on the phone has every text in both languages', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../meet/page/tongue.js'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '../meet/page/app.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../meet/page/link.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../meet/page/index.html'), 'utf8');
  const TEXT = new Function(`${/const TEXT = \{[\s\S]*?\n\};/.exec(src)[0]} return TEXT;`)(), en = new Set([...Object.keys(TEXT.it), ...Object.keys(TEXT.sq)]); for (const k of en) if (k !== 'Enter') for (const c of ['it', 'sq']) { a.ok(TEXT[c][k], `${c}: ${k}`); a.equal(holes(TEXT[c][k]), holes(k)); }
  for (const m of app.matchAll(/(?:Trouble\(|\.textContent = |door\(|say\(|cover\(|broke\()'([A-Z][^']+)'/g)) a.ok(en.has(m[1]), m[1]); for (const m of app.matchAll(/aria-label="([^"]+)"|placeholder="([^"]+)"/g)) a.ok(en.has(m[1] || m[2]), m[0]);
});

t('the best voices of the other languages can be heard, and the page behind them exists', () => {
  const ui = (f) => path.join(__dirname, '../app/ui', f), src = fs.readFileSync(ui('app.js'), 'utf8'), EVERY = new Function(`${/const EVERY = \{[\s\S]*?\n\}/.exec(src)[0]}; return EVERY;`)(); a.deepEqual(Object.keys(EVERY).sort(), ['en', ...Object.keys(D)].sort());
  for (const [c, l] of Object.entries(EVERY)) { a.equal(l[0][0], ''); for (const [, ...g] of l) for (const [id, name] of g) a.ok(fs.existsSync(ui(`voices/${c === 'en' ? '' : c + '/'}${id}-sample.ogg`)), `${c}: ${name}`); } a.deepEqual(EVERY.sq[0].slice(1).map((x) => x[1]), ['Agon', 'Dardan']);
  each((c) => { for (const [, k] of src.matchAll(/'(\{0\} speaks \w+\.[^']+|Speak \w+ with \{0\})'/g)) { const s = lang.tr(k.replace('{0}', 'Agon')); a.match(s, /Agon/); a.ok(!/speak|voice/i.test(s), `${c}: ${s}`); } });
});

t('no English words hide in the style sheets, where nothing can be translated', () => {
  for (const f of ['app/ui/look.css', 'meet/page/phone.css']) a.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /content: ?['"][^'"\\]*[A-Za-z]{2}/, f); const js = fs.readFileSync(path.join(__dirname, '../app/ui/lang.js'), 'utf8'); for (const s of ['You:', '(not connected)']) { a.ok(js.includes(`tr('${s}')`)); each((c, d) => a.ok(d[s], `${c}: ${s}`)); }
});

t('the page about the server is complete in every language', () => {
  const file = (f) => fs.readFileSync(path.join(__dirname, '../meet/page', f), 'utf8'), html = file('seen.html'), TEXT = new Function(`${/const TEXT = \{[\s\S]*?\n\};/.exec(file('seen.js'))[0]} return TEXT;`)(), n = [...html.matchAll(/<(h1|h2|li|p|a)\b[^>]*>(?!<a)/g)].length;
  for (const c of ['it', 'sq']) { a.equal(TEXT[c].length, n, c); for (const s of TEXT[c]) a.ok(s.trim()); } a.doesNotMatch(html, /<script(?![^>]*src=)|\son\w+=|style=/); a.match(file('index.html'), /href="seen\.html"/);
});
