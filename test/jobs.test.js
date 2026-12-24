'use strict';
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Jobs, build, tell, clean, dated, today, moved, look, newest } = require('../app/mind/jobs'), { flat } = require('../app/main/words');
const NOW = new Date(2026, 11, 24, 10, 0), T = (l) => l.map((s) => tell(s)); let t = 1000;
const ev = (k, app, o = {}) => ({ k, at: t += o.after ?? 900, app, prog: { chrome: 'Google Chrome', explorer: 'Windows Explorer', EXCEL: 'Microsoft Excel' }[app] || '', title: 'x', place: '', wx: 0, wy: 0, ww: 1000, wh: 800, ...o }), click = (app, name, kind = 'button', o = {}) => ev('click', app, { name, kind, button: 'left', x: 10 + (t % 700), y: 50, ...o });

test('he turns what you did into a few steps, by the names of things', () => {
  const l = build([
    ev('front', 'chrome', { title: 'Mail - Google Chrome' }), ev('page', 'chrome', { url: 'mail.example.com/inbox?token=abc123&view=list', title: 'Mail' }), click('chrome', 'Invoice from Rossi', 'link'), click('chrome', 'Download'),
    click('explorer', 'Excel', 'button', { place: 'taskbar' }), ev('front', 'EXCEL'), click('EXCEL', 'Customer', 'field'), ev('text', 'EXCEL', { name: 'Customer', kind: 'field', value: 'Rossi', was: '' }), ev('keys', 'EXCEL', { keys: ['enter'], after: 100 }), ev('keys', 'EXCEL', { keys: ['ctrl', 's'] }),
  ], { now: NOW });
  a.deepEqual(T(l), ['Open the page mail.example.com/inbox', 'Click “Invoice from Rossi”', 'Click “Download”', 'Go to Microsoft Excel', 'Write “Rossi” in “Customer”, then press Enter', 'Press Ctrl+S']); a.equal(l[0].url, 'https://mail.example.com/inbox?view=list');
});
test('passwords and card numbers are your turn, and never in the list', () => {
  const l = build([click('chrome', 'Password', 'password field'), ev('secret', 'chrome', { name: 'Password', kind: 'password field' }), ev('text', 'chrome', { name: 'Card', kind: 'field', value: '4111 1111 1111 1111' }), ev('text', 'chrome', { name: 'PIN', kind: 'field', value: '9371' }), click('chrome', 'Sign in')], { now: NOW }), j = JSON.stringify(l);
  a.deepEqual(T(l), ['Go to Google Chrome', 'You type the password yourself', 'Click “Sign in”']); a.ok(!/4111|9371/.test(j));
  a.equal(clean('https://me:geheim@a.com/x?session=1&q=2#access_token=zz'), 'https://a.com/x?q=2'); a.equal(clean('how to bake bread'), null); a.equal(clean('javascript:alert(1)'), null); a.equal(clean('file:///etc/passwd'), null);
});
test('nothing of a private window is kept', () => {
  const l = build([ev('front', 'chrome', { title: 'x - Google Chrome (Incognito)' }), ev('page', 'chrome', { url: 'secret.example.com', private: true }), click('chrome', 'Menu')], { now: NOW }); a.ok(!JSON.stringify(l).includes('secret.example')); a.equal(l.lost, true);
});
test('two quick clicks are a double click, a pulled thing is dragged, marking text is neither', () => {
  const at = { x: 5, y: 5 }; a.deepEqual(T(build([click('mspaint', 'photo', 'list item', at), click('mspaint', 'photo', 'list item', { ...at, after: 200 })])).slice(1), ['Double click “photo”']);
  a.deepEqual(T(build([click('mspaint', 'a', 'list item'), ev('drop', 'mspaint', { name: 'b', kind: 'list item' })])).slice(1), ['Drag “a” to “b”']); a.deepEqual(T(build([click('mspaint', 'Notes', 'field'), ev('drop', 'mspaint', { name: 'Title', kind: 'label' })])).slice(1), ['Click “Notes”']);
});
test('a date you typed is the date of that day later', () => {
  a.equal(dated('Invoice 2026-12-24', NOW), 'Invoice {Y-M-D}'); a.equal(today(dated('24.12.2026 and December 2026', NOW), new Date(2027, 0, 5)), '05.01.2027 and January 2027'); a.equal(dated('12026-12-245', NOW), '12026-12-245');
  const l = build([ev('text', 'winword', { name: 'File name:', kind: 'field', value: 'Invoice 24.12.2026.docx', was: 'Document1.docx' })], { now: NOW }).at(-1); a.equal(l.whole, true); a.equal(l.dated, true); a.equal(l.text, 'Invoice {D.M.Y}.docx');
});
test('writing into a text that was there already keeps only what you added', () => {
  a.equal(build([ev('text', 'winword', { name: 'Page 1', kind: 'page', value: 'Dear Sir, thank you. Bye', was: 'Dear Sir, Bye' })]).at(-1).text.trim(), 'thank you.'); const l = build([ev('text', 'app', { name: 'Notes', kind: 'field', value: 'one two', was: 'one' })]).at(-1); a.equal(l.text, ' two'); a.equal(l.whole, false);
});
test('moving a file is kept as what came of it, and next time he takes the newest one', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jobs-')), D = path.join(d, 'Downloads'), I = path.join(d, 'Documents', 'Invoices'); fs.mkdirSync(D); fs.mkdirSync(I, { recursive: true }); const f = (n, ago, text = n) => { const p = path.join(D, n); fs.writeFileSync(p, text); const w = new Date(Date.now() - ago * 60000); fs.utimesSync(p, w, w); return p; };
  f('old.pdf', 9000); f('photo.jpg', 3); await new Promise((k) => setTimeout(k, 20)); f('Invoice_2026_11.pdf', 0, 'november'); const before = await look([D, path.join(d, 'Documents')]); const at0 = Date.now(); fs.renameSync(path.join(D, 'Invoice_2026_11.pdf'), path.join(I, 'Invoice_2026_11.pdf')); const m = moved(before, await look([D, path.join(d, 'Documents')]));
  a.equal(m.length, 1); a.equal(m[0].act, 'move'); a.equal(m[0].newest, true); const B = at0 - 3000, l = build([{ ...click('chrome', 'Download'), at: B - 4000 }, { ...click('explorer', 'Invoice_2026_11.pdf', 'list item'), at: B }, { ...ev('keys', 'explorer', { keys: ['ctrl', 'x'] }), at: B + 500 }, { ...click('explorer', 'Invoices', 'list item'), at: B + 1500 }, { ...ev('keys', 'explorer', { keys: ['ctrl', 'v'] }), at: B + 2500 }], { files: m });
  a.deepEqual(T(l), ['Go to Google Chrome', 'Click “Download”', 'Move the newest PDF from Downloads to Invoices']);
  f('Invoice_2026_12.pdf', 5, 'december'); await new Promise((k) => setTimeout(k, 20)); f('menu.pdf', 1); a.deepEqual(await newest(D, 'Invoice_2026_11.pdf'), [path.join(D, 'Invoice_2026_12.pdf')]); a.deepEqual(await newest(D, 'x.pdf'), [path.join(D, 'menu.pdf')]); a.deepEqual(await newest(D, 'x.docx'), []); fs.rmSync(d, { recursive: true });
});

/** Jobs with a pretend computer: windows, tools and a voice. */
function world(events = []) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jobs-')), 'jobs.json'), log = [], said = [], W = { list: [{ id: '1', app: 'chrome', title: 'Mail', active: true, rect: [0, 0, 1000, 800] }, { id: '2', app: 'EXCEL', title: 'Book', active: false, rect: [0, 0, 900, 700] }] }, answers = [];
  const front = (id) => W.list.forEach((w) => { w.active = w.id === id; }), hands = { watch: async (on) => { log.push(`watch ${on}`); }, watched: async () => events.splice(0), windows: async () => W.list, windowDo: async (w, x) => { log.push(`${x} ${w.app}`); front(w.id); }, mouse: async (k, o) => log.push(`${k} ${o.px}`) };
  const core = { say: (x) => said.push(x), tell: async (x) => said.push(x), query: async (x) => { said.push(x); return answers.shift() ?? null; }, free: async () => {}, useTool: async (n, x) => { log.push(`${n} ${JSON.stringify(x)}`); if (n === 'window') front(x.name); if (W.fail?.(n, x)) throw new Error(W.why || 'I see nothing called that on the screen.'); return 'ok'; } };
  const j = new Jobs({ file, core, hands, now: () => NOW, every: 20, patience: 500, pause: 0, log() {} }); return { j, log, said, W, answers, file };
}
test('watch me, done, keep it, and then the name is enough', async () => {
  const E = [ev('front', 'chrome', { title: 'Mail' }), click('chrome', 'Download'), ev('text', 'chrome', { name: 'Name', kind: 'field', value: 'Rossi' })], w = world(E), { j } = w; let r = await j.command('Watch me do the invoice.'); a.match(r.say, /watching/); a.equal(j.busy, true); await new Promise((k) => setTimeout(k, 80)); a.equal(j.view().watching.n, 2);
  r = await j.command("that's it"); a.match(r.say, /3 steps/); a.equal(j.list.length, 0); a.equal(j.view().draft.name, 'invoice'); r = await j.command('keep it'); a.match(r.say, /do the invoice/); a.equal(new Jobs({ file: w.file, log() {} }).list[0].name, 'invoice');
  r = await j.command('do the invoice'); a.equal(r.quiet, true); await new Promise((k) => setTimeout(k, 120)); a.deepEqual(w.log.slice(-2), ['click_on {"what":"Download"}', 'write_in {"text":"Rossi","field":"Name","replace":true,"enter":false,"what":"Write “Rossi” in “Name”"}']); a.deepEqual(w.said, ['The invoice is done.']); a.equal(j.list[0].last.ok, true);
  a.equal(await j.command('do the dishes'), null); a.equal(await j.command('what time is it'), null); a.match((await j.command('forget the invoice')).say, /forgotten/); a.equal(j.list.length, 0);
});
test('without a name he asks for it, and cancel throws everything away', async () => {
  const w = world([click('chrome', 'Print')]); w.answers.push('the weekly report'); await w.j.command('watch me once'); await new Promise((k) => setTimeout(k, 50)); await w.j.command('done'); await new Promise((k) => setTimeout(k, 20)); a.equal(w.j.draft.name, 'weekly report'); a.match(w.said[0], /What should I call it/);
  await w.j.command('forget it'); a.equal(w.j.draft, null); const v = world([click('chrome', 'x')]); await v.j.command('watch me'); await v.j.command('cancel'); a.equal(v.j.watching, null); a.equal(v.j.draft, null); a.ok(v.log.includes('watch false')); const u = world(); await u.j.command('watch me'); a.match((await u.j.command('done')).say, /saw nothing/);
});
test('he waits for the right program, stops at the step that does not work, and says which one', async () => {
  const w = world(); w.j.list = [{ id: 'a', name: 'report', steps: [{ do: 'click', what: 'Save', app: 'EXCEL' }, { do: 'click', what: 'Send', app: 'EXCEL' }, { do: 'keys', keys: 'ctrl+w', app: 'EXCEL' }] }]; w.W.fail = (n, x) => x.what === 'Send'; const r = await w.j.play(w.j.list[0]);
  a.ok(w.log.includes('focus EXCEL')); a.equal(r.ok, false); a.match(r.say, /stopped at step 2 of 3: Click Send\. I see nothing/); a.ok(!w.log.some((x) => x.startsWith('press_keys')), 'nothing after the step that failed'); a.equal(w.j.list[0].last.step, 2);
  w.W.list = w.W.list.filter((x) => x.app !== 'EXCEL'); w.W.list[0].active = true; a.match((await w.j.play(w.j.list[0])).say, /I see Mail and not the program/);
  w.W.fail = null; w.j.list = [{ id: 'b', name: 'x', steps: [{ do: 'click', what: 'A', app: 'firefox' }] }]; a.equal((await w.j.play(w.j.list[0])).ok, true, 'another browser than back then is fine');
});
test('stop ends it at once, and your turn waits for you', async () => {
  const w = world(); w.j.list = [{ id: 'a', name: 'long', steps: Array.from({ length: 9 }, (_, i) => ({ do: 'click', what: `b${i}`, app: 'chrome' })) }]; w.j.pause = 30; const p = w.j.play(w.j.list[0]); await new Promise((k) => setTimeout(k, 70)); w.j.halt(); const r = await p; a.equal(r.ok, false); a.equal(r.say, ''); a.ok(w.log.length < 6); a.equal(w.j.busy, false);
  w.j.list = [{ id: 'b', name: 'login', steps: [{ do: 'you', what: 'password' }, { do: 'write', field: 'Month', text: '', ask: true, app: 'chrome', whole: true }] }]; w.answers.push('go on', 'March'); a.equal((await w.j.play(w.j.list[0])).ok, true); a.match(w.said[0], /Type the password yourself/); a.match(w.log.at(-1), /"text":"March"/); a.equal((await w.j.play(w.j.list[0])).ok, false, 'no answer: he does not go on');
});
test('a thing without a name is only clicked when the window looks the same', async () => {
  const w = world(), s = { do: 'click', what: '', app: 'chrome', spot: [.5, .25], size: [1000, 800], button: 'left' }; w.j.list = [{ id: 'a', name: 'x', steps: [s] }]; a.equal((await w.j.play(w.j.list[0])).ok, true); a.equal(w.log.at(-1), 'click 500,200'); s.size = [600, 800]; a.match((await w.j.play(w.j.list[0])).say, /another size/);
});
test('the list can be changed, and the brain can do a job in other words', async () => {
  const w = world(); w.j.draft = { name: 'x', steps: [{ do: 'write', field: 'Name', text: 'a', app: 'chrome' }, { do: 'keys', keys: 'f5', app: 'chrome' }] }; w.j.edit('', 0, 'choice', 'ask'); w.j.edit('', 1, 'drop'); w.j.edit('', 0, 'name', 'New customer'); a.deepEqual(w.j.view().draft.steps.map((s) => [s.text, s.choice]), [['Ask you what to write in “Name”', 'ask']]); a.match(w.j.keep().say, /do the new customer/);
  const tool = w.j.tool(); a.equal((await tool.run({ action: 'list' }))[0].name, 'New customer'); await a.rejects(tool.run({ action: 'do', name: 'nothing' }), /no job called/); a.match(await tool.run({ action: 'do', name: 'the new customer' }), /as soon as/); a.ok(flat('x'));
});
