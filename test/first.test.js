'use strict';
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { First, Downloads, rainSoon, spoken, reason } = require('../app/main/first'), C = require('../app/main/calendar');
const MIN = 60000, T = +new Date(2026, 11, 24, 10, 0), rest = () => new Promise((k) => setTimeout(k, 5));
const sky = (now, mm, more = {}) => ({ current: { precipitation: 0 }, minutely_15: { time: mm.map((_, i) => (now + (i + 1) * 15 * MIN) / 1000), precipitation: mm, snowfall: mm.map(() => 0), ...more } });
function world(set = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-')), W = { now: T, idle: 0, calm: true, quiet: '', meetings: [], weather: null, asked: 0, yes: null }, d = { setupDone: true, city: 'Milan', ...set }, said = [], opened = [], notes = [];
  const f = new First({ store: { get: (k) => d[k], set: (x) => Object.assign(d, x) }, core: { tell: async (t) => said.push(t), offer: async (t) => { said.push(t); return W.yes; }, say: (t) => said.push(t) }, now: () => W.now, idle: () => W.idle, calm: () => W.calm, quiet: async () => W.quiet, meetings: async () => W.meetings, place: async () => ({ lat: 1, lon: 1 }), weather: async () => { W.asked++; return W.weather; }, dir: () => dir, open: async (k, x) => opened.push([k, x]), note: (...x) => notes.push(x) });
  return { f, W, d, said, opened, notes, dir };
}
test('rain: only when it is dry now and really begins', () => {
  a.deepEqual(rainSoon(sky(T, [0, 0.4, 0.9, 1]), T), { min: 15, snow: false }); a.deepEqual(rainSoon(sky(T, [0, 0, 0.4, 0.9]), T + 10 * MIN), { min: 20, snow: false }); a.equal(rainSoon(sky(T, [0, 0, 0, 0, 0, 0]), T), null); a.equal(rainSoon(sky(T, [0.4, 0.4, 0.4]), T), null, 'it rains already');
  a.equal(rainSoon({ ...sky(T, [0, 0.4, 1]), current: { precipitation: 0.2 } }, T), null); a.equal(rainSoon(sky(T, [0, 0.2, 0]), T), null, 'a few drops'); a.equal(rainSoon(sky(T, [0, 0, 0, 0, 0, 0, 0, 1]), T), null, 'too far away'); a.deepEqual(rainSoon(sky(T, [0, 0.5, 1], { snowfall: [0, 0.3, 0.5] }), T), { min: 15, snow: true }); for (const x of [null, {}, { minutely_15: {} }, { minutely_15: { time: [1] } }]) a.equal(rainSoon(x, T), null);
});
test('he says that rain is coming once, and not again for three hours', async () => {
  const { f, W, said } = world(); W.weather = sky(T, [0, 0.4, 0.9, 1]); await f.tick(); a.deepEqual(said, ['Rain starts in about 15 minutes.']); for (let i = 0; i < 20; i++) { W.now += 10 * MIN; W.weather = sky(W.now, [0, 1, 1]); await f.tick(); } a.equal(said.length, 2); a.ok(W.asked < 6, 'he does not even look in between');
});
test('a meeting: ten minutes before, with its link', async () => {
  const { f, W, said, opened, d } = world({ calendars: 'https://x' }); W.meetings = [{ title: 'Offer Rossi', start: new Date(T + 25 * MIN), end: new Date(T + 60 * MIN), link: 'https://meet.google.com/abc' }, { title: 'Holiday', all: true, start: new Date(T), end: new Date(T + 864e5) }]; W.yes = true;
  await f.tick(); a.equal(said.length, 0); W.now += 15 * MIN; await f.tick(); await f.tick(); a.deepEqual(said, ['Your meeting Offer Rossi is in 10 minutes. Should I open it?']); a.deepEqual(opened, [['page', 'https://meet.google.com/abc']]);
  W.meetings = [{ title: 'Dentist', start: new Date(W.now + 20 * MIN), end: new Date(W.now + 50 * MIN) }]; d.first = { lead: 30 }; W.now += 11 * MIN; await f.tick(); a.equal(said[1], 'Dentist is in 9 minutes.'); a.equal(opened.length, 1);
});
test('during a film, a game or a call he says nothing, and later only what still matters', async () => {
  const { f, W, said, notes, dir } = world(); W.quiet = 'a film'; W.weather = sky(T, [0, 0.4, 1]); await f.tick(); f.battery(15); W.now += MIN; await f.tick(); a.equal(said.length, 0); a.equal(f.view().why, 'a film'); W.now += 16 * MIN; W.weather = sky(W.now, [1, 1]); await f.tick(); await f.tick(); a.equal(notes.length, 1, 'a low battery is written down once'); a.equal(f.view().waits, 0, 'the rain is there already, and the battery line is old');
  W.now += 30 * MIN; f.battery(14); await f.tick(); a.equal(said.length, 0); W.quiet = ''; await f.tick(); a.equal(said.length, 0, 'he does not look every few seconds'); W.now += MIN; W.idle = 900; await f.tick(); a.equal(said.length, 0, 'nobody is there'); W.idle = 0; W.calm = false; await f.tick(); a.equal(said.length, 0); W.calm = true; await f.tick(); a.match(said[0], /14 percent/);
  a.equal(reason({ w: { title: 'Dune | Netflix - Google Chrome', rect: [0, 0, 900, 700] }, screens: [[0, 0, 1920, 1080]] }), 'a film'); a.equal(reason({ w: { title: 'x', rect: [0, 0, 1920, 1080] }, screens: [[0, 0, 1920, 1080]] }), 'something on the whole screen'); a.equal(reason({ w: { title: 'Letter - Word', rect: [0, 0, 1920, 1040] }, screens: [[0, 0, 1920, 1080]] }), ''); a.equal(reason({ mics: ['zoom'] }), 'a call'); a.equal(reason({ mics: ['C:\\Program Files\\NVIDIA Corporation\\NVIDIA Broadcast\\NVIDIA Broadcast.exe'] }), '', 'that one listens all day'); a.equal(reason({ state: 'game' }), 'a game'); a.equal(reason({ state: 'quiet' }), 'you asked the computer for quiet'); a.equal(reason({ w: { title: 'Max Mustermann - Mail' } }), '');
});
test('a download: only a long one, whatever the browser calls it meanwhile', async () => {
  const { f, W, said, opened, dir } = world(), put = (n, t = 'x') => fs.writeFileSync(path.join(dir, n), t), mv = (x, y) => fs.renameSync(path.join(dir, x), path.join(dir, y)); W.yes = true; put('old.pdf'); await f.tick();
  put('Unconfirmed 123456.crdownload'); await f.tick(); W.now += 5000; mv('Unconfirmed 123456.crdownload', 'small.pdf'); await f.tick(); a.equal(said.length, 0, 'you saw that yourself');
  put('film.zip', ''); put('film.zip.part'); await f.tick(); W.now += 40000; await f.tick(); fs.rmSync(path.join(dir, 'film.zip')); mv('film.zip.part', 'film.zip'); await f.tick(); a.deepEqual(said, ['Your download is finished, film. Should I open it?']); a.deepEqual(opened, [['file', path.join(dir, 'film.zip')]]);
  put('b.iso.crdownload'); await f.tick(); W.now += 60000; fs.rmSync(path.join(dir, 'b.iso.crdownload')); await f.tick(); a.equal(said.length, 1, 'you cancelled that one'); put('copied.pdf'); await f.tick(); a.equal(said.length, 1);
  a.equal(spoken('Ubuntu-24.04.1-desktop-amd64.iso'), 'Ubuntu desktop'); a.equal(spoken('a8f3e2b1c9d0.zip'), ''); const d = new Downloads({ dir: () => path.join(dir, 'nothing here') }); a.deepEqual(d.look(), []);
});
test('one thing at a time, and a meeting goes first', async () => {
  const { f, W, said } = world({ calendars: 'https://x' }); f.add('download', 'a', 'A.'); f.add('download', 'b', 'B.'); W.meetings = [{ title: 'Call Anna', start: new Date(T + 5 * MIN), end: new Date(T + 9 * MIN) }]; await f.tick(); a.deepEqual(said, ['Call Anna is in 5 minutes.']); await f.tick(); a.equal(said.length, 1); W.now += 2 * MIN; await f.tick(); W.now += 2 * MIN; await f.tick(); a.deepEqual(said.slice(1), ['A.', 'B.']); a.equal(f.add('download', 'a', 'A.'), false);
});
test('you choose what he may say, by voice too', async () => {
  const { f, W, d, said } = world({ calendars: 'https://x' }); a.match(f.command("Don't speak first").say, /only when you talk/); W.weather = sky(T, [0, 1, 1]); await f.tick(); a.equal(said.length, 0); a.equal(W.asked, 0); f.command('You may speak first again'); a.equal(f.may('rain'), true);
  for (const [s, k, on] of [['Stop telling me about the weather', 'rain', false], ['tell me when it starts to rain', 'rain', true], ["don't remind me about meetings anymore", 'meeting', false], ['remind me before my meetings', 'meeting', true], ["don't tell me about downloads", 'download', false], ['let me know when a download is finished', 'download', true], ['warn me when the battery is low', 'battery', true]]) { a.ok(f.command(s)?.say, s); a.equal(f.may(k), on, s); }
  for (const s of ['tell me about the weather', 'tell me if it will rain today', 'tell me when my next meeting is', 'tell me when my meeting starts', 'remind me about the meeting at 3', 'tell me when the battery is full', 'stop the download', 'what is the weather', 'remind me to call Anna', 'tell me a story about rain', 'tell me if it rains tomorrow']) a.equal(f.command(s), null, s); a.match(f.command('What do you tell me by yourself?').say, /rain, meetings, downloads and the battery/);
  d.city = ''; a.equal(f.command('tell me when it rains').open, 'you'); d.first = 'nonsense'; a.equal(f.set.lead, 10);
});
test('the link of an online meeting is found where the calendar put it, and no other link', () => {
  const now = new Date(2026, 11, 24, 8), at = (x) => C.today(['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:1', 'SUMMARY:A', 'DTSTART:20261224T100000', 'DTEND:20261224T110000', ...x, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), now)[0].link;
  a.equal(at(['X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij']), 'https://meet.google.com/abc-defg-hij'); a.equal(at(['LOCATION:https://us02web.zoom.us/j/123?pwd=x9']), 'https://us02web.zoom.us/j/123?pwd=x9'); a.equal(at(['DESCRIPTION:Hello\\nJoin: https://teams.microsoft.com/l/meetup-join/19%3ameeting_x/0?context=%7b%7d\\nBye']), 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_x/0?context=%7b%7d');
  a.equal(at(['X-MICROSOFT-SKYPETEAMSMEETINGURL:https://teams.microsoft.com/meet/123']), 'https://teams.microsoft.com/meet/123'); for (const x of [[], ['LOCATION:Room 4'], ['URL:https://evil.example/zoom.us/j/1'], ['DESCRIPTION:https://zoom.us.evil.example/j/1'], ['LOCATION:http://zoom.us/j/1']]) a.equal(at(x), undefined, x[0]);
});
