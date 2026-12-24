const t = require('node:test'), a = require('node:assert'); const C = require('../app/main/calendar'), { Morning, sky, meetings, mails, unreadIn } = require('../app/main/morning');
const ics = (...e) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:x', 'BEGIN:VTIMEZONE', 'TZID:Asia/Tokyo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:JST', 'END:STANDARD', 'END:VTIMEZONE', ...e.flatMap((x) => ['BEGIN:VEVENT', ...x, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const now = new Date(2026, 11, 24, 8, 0), d = (h, m = 0) => new Date(2026, 11, 24, h, m), names = (l) => l.map((x) => x.title);

t('calendar: single, repeated, moved, cancelled and whole days', () => {
  const l = C.today(ics(
    ['UID:1', 'SUMMARY:Late', 'DTSTART:20261224T150000', 'DTEND:20261224T160000'], ['UID:2', 'SUMMARY:Tomorrow', 'DTSTART:20261225T100000', 'DTEND:20261225T110000'],
    ['UID:3', 'SUMMARY:Stand-up', 'DTSTART:20250102T090000', 'DTEND:20250102T091500', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'], ['UID:4', 'SUMMARY:Ended', 'DTSTART:20250102T110000', 'DTEND:20250102T113000', 'RRULE:FREQ=DAILY;UNTIL=20260101T000000Z'],
    ['UID:5', 'SUMMARY:Not today', 'DTSTART:20261217T120000', 'DTEND:20261217T130000', 'RRULE:FREQ=WEEKLY', 'EXDATE:20261224T120000'],
    ['UID:6', 'SUMMARY:Weekly', 'DTSTART:20261217T130000', 'DTEND:20261217T140000', 'RRULE:FREQ=WEEKLY'], ['UID:6', 'RECURRENCE-ID:20261224T130000', 'SUMMARY:Weekly moved', 'DTSTART:20261224T173000', 'DTEND:20261224T180000'],
    ['UID:7', 'SUMMARY:Called off', 'STATUS:CANCELLED', 'DTSTART:20261224T100000', 'DTEND:20261224T110000'], ['UID:8', 'SUMMARY:Christmas Eve', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225'], ['UID:9', 'SUMMARY:Yesterday', 'DTSTART;VALUE=DATE:20261223', 'DTEND;VALUE=DATE:20261224'],
  ), now); a.deepEqual(names(l), ['Christmas Eve', 'Stand-up', 'Late', 'Weekly moved']); a.equal(l[0].all, true); a.equal(+l[3].start, +d(17, 30));
});
t('calendar: other time zones, and links', async () => {
  const [x] = C.today(ics(['UID:1', 'SUMMARY:Tokyo', 'DTSTART;TZID=Asia/Tokyo:20261224T210000', 'DTEND;TZID=Asia/Tokyo:20261224T220000']), now); a.equal(x.start.toISOString(), '2026-12-24T12:00:00.000Z'); a.throws(() => C.today('<html>', now), /not lead to a calendar/); a.deepEqual(C.links(' webcal://a.b/c \nhttps://d.e/f '), ['https://a.b/c', 'https://d.e/f']);
  const one = ics(['UID:1', 'SUMMARY:A', 'DTSTART:20261224T150000', 'DTEND:20261224T160000']), r = await C.day(['https://a', 'https://b', 'http://c', 'https://bad'], async (u) => { if (/bad/.test(u)) throw new Error('404'); return one; }, now); a.deepEqual(names(r.list), ['A']); a.equal(r.bad, 2);
});
t('what he says', () => {
  a.equal(sky({ temp: 12, sky: 'clear', high: 18, rain: 0 }, now), 'Outside it is 12 degrees and sunny, up to 18 today.'); a.equal(sky({ temp: 3, sky: 'light rain', high: 4, rain: 80 }, now), 'Outside it is 3 degrees with light rain. Take an umbrella.'); a.equal(sky(null, now), '');
  a.equal(meetings([], now), 'Your calendar is free today.'); a.equal(meetings([{ title: 'A', start: d(10), end: d(11) }, { title: 'B', start: d(12), end: d(13) }], now), "You have two meetings today. The first one is A, at 10 o'clock."); a.match(meetings([{ title: 'A', start: d(6), end: d(7) }, { title: 'B', start: d(12, 30), end: d(13) }], now), /one more meeting today, B, at 12:30/); a.match(meetings([{ title: 'A', start: d(6), end: d(7) }], now), /over/); a.equal(mails(1), 'You have one unread mail.'); a.equal(mails(0), 'There are no unread mails.');
});
t('the number of unread mails is only taken from an inbox', () => { const n = (x, m) => unreadIn(x, m); a.equal(n('Inbox (3) - a@gmail.com - Gmail - Google Chrome'), 3); a.equal(n('Posta in arrivo (1.204) - a@b.it - Firma Mail — Mozilla Firefox'), 1204); a.equal(n('Inbox - a@gmail.com - Gmail'), 0); a.equal(n('Offer (2) - a@gmail.com - Gmail'), null); a.equal(n('Gmail'), null); a.equal(n('Inbox zero, a story (9)'), null); });
const make = (x = {}, set = {}) => { const s = { morningTalk: true, setupDone: true, userName: 'Marco', city: 'Milan', ...set }, log = { said: [], asked: [], opened: [], played: 0, setup: 0 }; let time = now; const m = new Morning({ store: { get: (k) => s[k], set: (p) => Object.assign(s, p) }, now: () => time, weather: async () => ({ city: 'Milan', temp: 12, sky: 'clear', high: 18, rain: 0 }), calendar: async () => ({ list: [{ title: 'A', start: d(10), end: d(11) }], bad: 0 }), windows: async () => [], open: async (u) => log.opened.push(u), say: async (q) => { log.said.push(q); return true; }, offer: async (q) => { log.asked.push(q); return true; }, free: async () => {}, music: () => true, play: () => { log.played++; }, setup: () => { log.setup++; }, ...x }); return { m, s, log, at: (h) => { time = d(h); } }; };
t('the whole morning, once a day', async () => {
  const { m, log, s, at } = make({}, { calendars: 'https://x' }); a.ok(m.due()); m.prepare(); await m.talk(); a.deepEqual(log.said, ["Good morning, Marco. It is 8 o'clock. Outside it is 12 degrees and sunny, up to 18 today. You have one meeting today, A, at 10 o'clock."]); a.deepEqual(log.asked, ['Shall I play your music?']); a.equal(log.played, 1); a.ok(!m.due()); at(13); s.morningDay = ''; a.ok(!m.due()); at(3); a.ok(!m.due());
});
t('without a calendar he offers it once; cut off, he does not go on', async () => {
  const { m, log, s } = make(); await m.talk(); a.match(log.asked[0], /meetings and your unread mails/); a.equal(log.setup, 1); a.equal(log.played, 0); s.morningDay = ''; await m.talk(); a.equal(log.asked[1], 'Shall I play your music?');
  const c = make({ say: async () => false }); await c.m.talk(); a.equal(c.log.asked.length, 0); a.ok(!c.m.on);
});
t('mails: opens the inbox and reads the number, and leaves it out when it does not open', async () => {
  let open = false; const { m, log } = make({ windows: async () => open ? [{ title: 'Inbox (3) - a@gmail.com - Gmail' }] : [], open: async () => { open = true; } }, { morningMail: true }); await m.talk(); a.equal(log.said[1], 'You have three unread mails.');
  const n = make(); await a.rejects(n.m.unread(600), /did not open/); a.equal(n.log.opened.length, 1);
});
t('no weather and no calendar: still a good morning', async () => { const { m, log } = make({ weather: async () => { throw new Error('x'); }, calendar: async () => { throw new Error('y'); } }, { calendars: 'https://x' }); await m.talk(); a.deepEqual(log.said, ["Good morning, Marco. It is 8 o'clock."]); });
t('asked for by voice', () => { const { m, s } = make({ talk() {} }); m.talk = () => {}; for (const x of ['Good morning, Jarvis.', 'Give me my morning briefing', 'What does my day look like?', "What's on today?", 'Do I have any meetings today?']) a.ok(m.command(x), x); for (const x of ['What is the news today', 'Play morning music', 'Tell me about my day job', 'good evening']) a.equal(m.command(x), null, x); s.morningDay = '2026-12-24'; a.equal(m.command('good morning'), null); });
