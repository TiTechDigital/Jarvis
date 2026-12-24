'use strict';
// The first words of the day: the time, the weather, your meetings, your unread mails, and then your music.
// Everything is asked for while he is still waking up, and whatever does not answer in time is simply left out.
const { flat } = require('./words');
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n) => WORD[n] || String(n);
const limit = (p, ms, name) => { let h; return Promise.race([Promise.resolve(p), new Promise((_, no) => { h = setTimeout(() => no(new Error(`${name} took too long`)), ms); })]).finally(() => clearTimeout(h)); };
const at = (d) => d.getMinutes() ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()} o'clock`, clock = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
const day = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, part = (h) => h < 12 && h >= 4 ? 'morning' : h < 18 && h >= 12 ? 'afternoon' : 'evening';
const TALK = /^(?:(?:give me|tell me|read me|start|do|let me hear|i want|play) )?(?:the |my |a )?(?:(?:morning|daily|day) (?:talk|briefing|brief|report|update|summary)|briefing)(?: again| now)?$|^brief me$|^(?:what does|how does) (?:my|the) day look(?: like)?(?: today)?$|^what(?:'s| is) (?:on|up) (?:today|for today|my (?:calendar|schedule|agenda|day))(?: today)?$|^(?:do i have (?:any |some )?(?:meetings?|appointments?)(?: today)?|what (?:meetings|appointments) do i have(?: today)?|what(?:'s| is) my day(?: like)?(?: today)?|tell me (?:about )?my day)$/;
const HELLO = /^(?:good morning|morning|buongiorno|guten morgen|mirembrema|miremengjes|mirëmëngjes)$/;

/** "12 degrees and sunny, up to 18 today." */
function sky(w, now) {
  if (!w || !Number.isFinite(w.temp)) return ''; const h = now.getHours(), s = /^(mostly )?clear$/.test(w.sky) && h >= 7 && h < 18 ? 'sunny' : w.sky || '', how = /^(sunny|clear|mostly clear|partly cloudy|cloudy|foggy|mixed)$/.test(s);
  return `Outside it is ${w.temp} degrees ${how ? 'and' : 'with'} ${s}${Number.isFinite(w.high) && w.high > w.temp + 1 ? `, up to ${w.high} today` : ''}.${w.rain >= 50 ? ' Take an umbrella.' : ''}`;
}
function meetings(list, now) {
  const all = list.filter((x) => x.all), next = list.filter((x) => !x.all && x.end > now), over = list.some((x) => !x.all && x.end <= now); let s = '';
  if (!next.length) s = over ? 'Your meetings for today are over.' : all.length ? '' : 'Your calendar is free today.'; else if (next.length === 1) s = `You have one ${over ? 'more ' : ''}meeting today, ${next[0].title}, at ${at(next[0].start)}.`; else s = `You have ${word(next.length)} ${over ? 'more ' : ''}meetings today. The first one is ${next[0].title}, at ${at(next[0].start)}.`;
  return [s, all.length ? `Today is also in your calendar: ${all.slice(0, 3).map((x) => x.title).join(', ')}.` : ''].filter(Boolean).join(' ');
}
const mails = (n) => n ? `You have ${word(n)} unread mail${n === 1 ? '' : 's'}.` : 'There are no unread mails.';

const INBOX = /^(?:inbox|posta in arrivo|posteingang|bo[iî]te de r[eé]ception|recibidos|caixa de entrada|postvak in|kutia hyr[eë]se|të marra|primite|odebrane|gelen kutusu|входящие)\b/i;
/** The number Gmail writes in the name of its page: "Inbox (3) - you@gmail.com - Gmail". Nothing when it is another page. */
function unreadIn(title, mine) { const m = /^(.*?)(?: \((\d[\d.,\s]*)\))? - \S+@\S+ - (?:Gmail|[^-]*\bMail)\b/i.exec(String(title || '')); if (!m || (!INBOX.test(m[1]) && !(mine && m[2]))) return null; return m[2] ? +m[2].replace(/\D/g, '') : 0; }

class Morning {
  /** weather(), calendar(now), windows(), open(url), say(text) resolves true when he could finish, offer(text, what), free(), card(title, text), music(), play(), setup(). */
  constructor(x) { Object.assign(this, { log: () => {}, card: () => {}, now: () => new Date() }, x); this.on = false; }
  due() { const n = this.now(), h = n.getHours(); return h >= 4 && h < 12 && this.store.get('morningTalk') !== false && !!this.store.get('setupDone') && this.store.get('morningDay') !== day(n); }
  /** While he is still waking up, so that nobody waits for it later. */
  prepare() { if (this.due()) this.early = { day: day(this.now()), got: this.gather() }; }
  async gather() {
    const s = this.store, one = async (name, on, f, ms) => { if (!on) return null; for (let i = 0; i < 2; i++) try { return await limit(f(), ms, name); } catch (e) { this.log(`morning: ${name}: ${e.message}`); if (i === 0) await new Promise((k) => setTimeout(k, 700)); } return null; };
    const [weather, cal] = await Promise.all([one('weather', String(s.get('city') || '').trim(), () => this.weather(), 5000), one('calendar', String(s.get('calendars') || '').trim(), () => this.calendar(this.now()), 9000)]); return { weather, cal };
  }
  /** Opens your inbox in your browser, where you are signed in, and reads the number in the name of the page. */
  async unread(ms = 15000) {
    const look = async (mine) => { for (const w of await this.windows()) { const n = unreadIn(w.title, mine); if (n !== null) return n; } return null; };
    const end = Date.now() + ms; let n = await look().catch(() => null), zero = 0; if (n !== null) return n; await this.open('https://mail.google.com/mail/u/0/#inbox');
    while (Date.now() < end) { await new Promise((k) => setTimeout(k, 500)); n = await look(true).catch(() => null); if (n) return n; if (n === 0 && ++zero > 4) return 0; }
    throw new Error('the inbox did not open. Is Gmail signed in?');
  }
  text(got, now) { const n = String(this.store.get('userName') || '').trim(); return [`Good ${part(now.getHours())}${n ? ', ' + n : ''}. It is ${at(now)}.`, sky(got.weather, now), got.cal && !(got.cal.bad && !got.cal.list.length) ? meetings(got.cal.list, now) : got.cal ? 'I could not read your calendar.' : ''].filter(Boolean).join(' '); }
  lines(got, now) { return [got.weather ? `${got.weather.city}: ${got.weather.temp}°, ${got.weather.sky}${Number.isFinite(got.weather.high) ? `, up to ${got.weather.high}°` : ''}` : '', ...(got.cal?.list || []).map((x) => `${x.all ? 'All day' : clock(x.start)}  ${x.title}`)].filter(Boolean).join('\n'); }
  async talk() {
    if (this.on) return; this.on = true; const S = this.store;
    try {
      const now = this.now(), e = this.early; this.early = null; S.set({ morningDay: day(now) }); const got = await (e?.day === day(now) ? e.got : this.gather()), mail = S.get('morningMail') ? this.unread().catch((x) => { this.log(`morning: mail: ${x.message}`); return null; }) : null;
      await this.free(); const then = this.now(), l = this.lines(got, then); if (l) this.card('Your day', l); if (!await this.say(this.text(got, then))) return;
      if (this.night && await this.night()) return;   // what he did while you slept comes first
      if (mail) { const n = await mail; await this.free(); if (n !== null && !await this.say(mails(n))) return; }
      if (!S.get('morningAsked') && !S.get('morningMail') && !String(S.get('calendars') || '').trim()) { S.set({ morningAsked: true }); if (await this.offer('I can also tell you your meetings and your unread mails. Shall I show you where to switch that on?', 'Show the settings for the morning')) this.setup(); return; }
      if (this.music() && await this.offer('Shall I play your music?', 'Play your music')) this.play();
    } catch (e) { this.log(`morning: ${e.message}`); } finally { this.on = false; }
  }
  command(text) { const t = flat(text).replace(/\b(please|now|jarvis|ti ?jarvis)\b/g, ' ').replace(/^(?:can|could|would|will) you\s+/, '').replace(/\s+/g, ' ').trim(); if (!TALK.test(t) && !(HELLO.test(t) && this.due())) return null; setTimeout(() => this.talk(), 0); return { say: '', quiet: true }; }
}
module.exports = { Morning, sky, meetings, mails, unreadIn };
