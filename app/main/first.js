'use strict';
// He speaks first, but only about a few things, and you choose which: rain on its way, a meeting that begins, a big download that is
// finished, a battery that runs low. During films, games and calls he says nothing. What is still true afterwards he says then.
const fs = require('fs'), path = require('path'), { flat } = require('./words');
const MIN = 60000, KINDS = ['rain', 'meeting', 'download', 'battery'], HALF = /\.(?:crdownload|part|partial|opdownload|download)$/i;
const FILM = /\b(?:netflix|prime video|disney\+|disney plus|hbo ?max|\bmax\b.*watch|now tv|raiplay|mubi|plex|vlc media player|popcorn time|twitch)\b/i, CALL = /^(?:zoom meeting|zoom workplace.*meeting|meet [–-]|meeting (?:in|with) .*microsoft teams)|\|\s*microsoft teams meeting/i;

/** Rain or snow on its way: { min, snow }. Each number of the service is the rain of the quarter of an hour before it. Null when it is dry for the next hour, or raining already. */
function rainSoon(d, now = Date.now()) {
  const q = d?.minutely_15; if (!q?.time?.length) return null; const at = (t) => typeof t === 'number' ? t * 1000 : +new Date(t), l = q.time.map((t, i) => ({ at: at(t) - 15 * MIN, mm: Number(q.precipitation?.[i]) || 0, snow: Number(q.snowfall?.[i]) || 0 })), cur = l.findLast((x) => x.at <= now); if ((Number(d.current?.precipitation) || 0) > 0 || (cur && cur.mm > 0.05)) return null;
  const i = l.findIndex((x) => x.at > now && x.mm >= 0.2); if (i < 0 || (l[i + 1] && l[i].mm + l[i + 1].mm < 0.4)) return null; const min = Math.round((l[i].at - now) / MIN); return min >= 4 && min <= 65 ? { min, snow: l[i].snow > 0 } : null;
}
const about = (n) => n < 8 ? 'in a few minutes' : n > 52 ? 'in about an hour' : `in about ${Math.round(n / 5) * 5} minutes`;
/** A file name the way a person says it: without the ending, the numbers and the signs. */
const spoken = (f) => { const t = f.replace(/(?:\.tar)?\.[^.]{1,8}$/, '').replace(/[_\-.+()[\]]+/g, ' ').replace(/\b(?:[a-f0-9]{8,}|\d{5,}|x64|x86|amd64|setup|final|v?\d+(?: \d+)+)\b/gi, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 5).join(' '); return /[a-z]{2}/i.test(t) ? t : ''; };

/** Follows the folder where downloads arrive. look() gives those that have just finished and took a while. */
class Downloads {
  constructor({ dir, now = () => Date.now(), least = 25000 }) { Object.assign(this, { dir, now, least }); this.half = new Map(); this.had = null; }
  look() {
    let l; try { l = fs.readdirSync(this.dir()); } catch { return []; } const now = this.now(), size = (n) => { try { return fs.statSync(path.join(this.dir(), n)).size; } catch { return 0; } }, parts = new Set(l.filter((n) => HALF.test(n))), whole = l.filter((n) => !HALF.test(n) && !n.startsWith('.')), empty = new Set(parts.size || this.half.size ? whole.filter((n) => parts.has(n + '.part') || this.hold?.has(n)).filter((n) => !size(n)) : []), full = new Set(whole.filter((n) => !empty.has(n))), out = [];
    for (const n of parts) if (!this.half.has(n)) this.half.set(n, now); const over = [...this.half].filter(([n]) => !parts.has(n)); for (const [n] of over) this.half.delete(n);
    if (this.had && over.length) { const fresh = [...full].filter((n) => !this.had.has(n)); for (const [n, t] of over) { const own = fresh.find((f) => f === n.replace(HALF, '')) || fresh[0]; if (own) { fresh.splice(fresh.indexOf(own), 1); if (now - t >= this.least) out.push(path.join(this.dir(), own)); } } }
    this.had = full; this.hold = empty; return out;
  }
}

const OFF = /^(?:(?:do not|don't|dont|stop|never) (?:speak|speaking|talk|talking) (?:first|by yourself|on your own|to me first|unless i (?:ask|talk to you)(?: you)?|until i (?:ask|talk to you)(?: you)?)|only (?:speak|talk) when i (?:ask|talk to you)(?: you)?)$/, ON = /^(?:(?:you )?(?:may|can|should) )?(?:speak|talk) (?:first|by yourself|on your own|to me first)(?: again)?$/;
const ONE = /^(?:(do not|don't|dont|stop|never) )?(?:tell(?:ing)?|warn(?:ing)?|remind(?:ing)?|let(?:ting)?)(?: me)?(?: know)? (about|before|when|if|of) (.+)$/, WHAT = { rain: /\b(?:rain|rains|raining|snow|snows|weather)\b/, meeting: /\b(?:meeting|meetings|appointment|appointments|calls?)\b/, download: /\b(?:download|downloads|downloading)\b/, battery: /\bbattery\b/ };
// "Tell me if it will rain today" is a question for now, and "remind me at 8" is a reminder. Neither is a wish for always.
const ASKS = /\b(?:(?:at|in|by) \d|tomorrow|today|tonight|later|will|next|this|last|o clock|is it|full|charged)\b/;
const SHOW = /^what (?:do|can|may|will) you (?:tell me|say)(?: to me)? (?:by yourself|on your own|first|without me asking)$/, NAME = { rain: 'rain', meeting: 'meetings', download: 'downloads', battery: 'the battery' };

class First {
  /** store, core, log. calm(): he may speak now. quiet(): why he should not, or ''. meetings(): today's. weather(place): the next hours. place(): where you are. dir(): your downloads. open(what, x). note(title, text): in writing. */
  constructor(x) { Object.assign(this, { log() {}, note() {}, now: () => Date.now(), idle: () => 0, calm: () => true, quiet: async () => '', meetings: async () => [], place: async () => null, weather: async () => null, open: async () => {}, page() {}, between: 2 * MIN }, x); this.line = []; this.told = new Set(); this.at = { said: 0, rain: 0, look: 0, cal: 0, why: 0 }; this.day = []; this.down = new Downloads({ dir: this.dir || (() => ''), now: this.now }); }
  get set() { const s = this.store.get('first') || {}; return { on: s.on !== false, lead: [5, 10, 15, 30].includes(s.lead) ? s.lead : 10, ...Object.fromEntries(KINDS.map((k) => [k, s[k] !== false])) }; }
  may(k) { const s = this.set; return s.on && s[k]; }
  view() { return { ...this.set, city: !!String(this.store.get('city') || '').trim(), calendar: !!String(this.store.get('calendars') || '').trim(), waits: this.line.length, why: this.why || '' }; }
  /** Something to say. key: only once. until: afterwards it would be old news. act: what a yes does. */
  add(k, key, text, { until = 20 * MIN, act, what, now } = {}) { if (!this.may(k) || this.told.has(key)) return false; this.told.add(key); if (this.told.size > 300) this.told = new Set([...this.told].slice(-150)); this.line.push({ k, key, text, until: this.now() + until, act, what, now }); this.log(`first: ${k}`); return true; }

  /** Every few seconds. Looks at each thing as often as it needs, and says what waits when it is a good moment. */
  async tick() {
    if (this.busy || !this.store.get('setupDone')) return; this.busy = true; const now = this.now(), one = async (f) => { try { await f(); } catch (e) { if (this.err !== e.message) this.log(`first: ${this.err = e.message}`); } };
    try {
      if (!this.set.on) { this.line = []; return; } if (this.may('download')) await one(() => this.downloads()); else this.down.had = null;
      if (this.may('meeting')) { if (now - this.at.cal > 10 * MIN) { this.at.cal = now; await one(async () => { this.day = await this.meetings() || []; }); } this.near(now); } if (this.may('rain') && now - this.at.look > 10 * MIN) { this.at.look = now; await one(() => this.sky(now)); } await one(() => this.speak());
    } finally { this.busy = false; }
  }
  downloads() { for (const f of this.down.look()) { const n = spoken(path.basename(f)); this.add('download', `d:${f}:${this.now()}`, `Your download is finished${n ? `, ${n}` : ''}. Should I open it?`, { act: () => this.open('file', f), what: `Open ${path.basename(f)}`, until: 30 * MIN }); } }
  near(now) { const lead = this.set.lead * MIN; for (const m of this.day) { const left = +m.start - now; if (m.all || left > lead || left < 0.5 * MIN) continue; this.add('meeting', `m:${m.title}|${+m.start}`, null, { until: left + 3 * MIN, now: () => { const n = Math.round((+m.start - this.now()) / MIN); const what = m.title === 'something without a name' ? 'Your meeting' : !m.link || /meeting|call|appointment/i.test(m.title) ? m.title : `Your meeting ${m.title}`; return `${what} ${n < 1 ? 'begins now' : `is in ${n === 1 ? 'one minute' : `${n} minutes`}`}.${m.link ? ' Should I open it?' : ''}`; }, ...(m.link ? { act: () => this.open('page', m.link), what: `Open the meeting ${m.title}` } : {}) }); } }
  async sky(now) { if (now - this.at.rain < 3 * 60 * MIN) return; const p = await this.place(); if (!p) return; const r = rainSoon(await this.weather(p), now); if (!r) return; this.at.rain = now; const begins = now + r.min * MIN; this.add('rain', `r:${now}`, null, { until: r.min * MIN, now: () => `${r.snow ? 'Snow' : 'Rain'} starts ${about((begins - this.now()) / MIN)}.` }); }
  battery(level) { return this.add('battery', `b:${Math.floor(this.now() / (30 * MIN))}`, `The battery is down to ${level} percent. I suggest we find a socket.`, { until: 15 * MIN }); }
  /** One thing at a time, with some peace in between. A meeting does not wait for that. */
  async speak() {
    const now = this.now(); this.line = this.line.filter((x) => x.until > now && this.may(x.k)); if (!this.line.length) return void (this.why = ''); const x = this.line.find((y) => y.k === 'meeting') || this.line[0]; if (x.k !== 'meeting' && now - this.at.said < this.between) return; if (this.idle() > 240 || !this.calm() || (this.why && now - this.at.why < 30000)) return;   // in the middle of a game he looks twice a minute, no more
    const why = await this.quiet(); this.at.why = now; if (why) { if (why !== this.why) this.log(`first: quiet, ${why}`); this.why = why; for (const y of this.line) if (y.k === 'battery' && !y.noted) { y.noted = true; this.note('Battery low', y.text); } return; } this.why = ''; this.line = this.line.filter((y) => y !== x); this.at.said = now; const text = x.now ? x.now() : x.text;
    if (!x.act) return void await this.core.tell(text); const yes = await this.core.offer(text, x.what); this.at.said = this.now(); if (yes === true) await Promise.resolve(x.act()).catch((e) => this.core.say(String(e.message || e)));
  }
  turn(p) { this.store.set({ first: { ...(this.store.get('first') || {}), ...p } }); this.changed?.(); }
  command(text) {
    const t = flat(text).replace(/^(?:please|can you|could you|hey|so) /, '').replace(/ (?:please|any ?more|from now on|again)$/, ''); if (OFF.test(t)) { this.turn({ on: false }); return { say: 'Good. From now on I speak only when you talk to me.' }; } if (ON.test(t)) { this.turn({ on: true }); return { say: 'Gladly. In the settings you choose what I may say.' }; } if (SHOW.test(t)) { this.page(); const l = KINDS.filter((k) => this.may(k)).map((k) => NAME[k]); return { say: l.length ? `I tell you about ${l.join(', ').replace(/, ([^,]*)$/, ' and $1')}. You choose it on the screen.` : 'Nothing at the moment. You choose it on the screen.' }; }
    const m = ONE.exec(t); if (!m || m[3].split(' ').length > 9 || ASKS.test(m[3])) return null; if (!m[1] && !['before', 'when', 'if'].includes(m[2])) return null; const k = KINDS.find((x) => WHAT[x].test(m[3])); if (!k || (!m[1] && ((k === 'battery' && !/\b(?:low|empty|runs out|dies|nearly|almost)\b/.test(m[3])) || (k === 'meeting' && m[2] !== 'before' && /^tell /.test(t))))) return null;
    if (m[1]) { this.turn({ [k]: false }); return { say: `Good. Nothing about ${NAME[k]} any more.` }; } this.turn({ on: true, [k]: true }); if (k === 'rain') this.at.look = 0; const v = this.view(); return { say: k === 'rain' && !v.city ? 'Gladly. Write your city in the settings, so that I know which sky to look at.' : k === 'meeting' && !v.calendar ? 'Gladly. Give me the link to your calendar in the settings, under morning.' : `Gladly. I tell you about ${NAME[k]}.`, ...((k === 'rain' && !v.city) || (k === 'meeting' && !v.calendar) ? { open: k === 'rain' ? 'you' : 'morning' } : {}) };
  }
}
/** Is this window as big as the whole screen? */
const covers = (r, screens) => !!r && screens.some((b) => Math.abs(r[0] - b[0]) < 3 && Math.abs(r[1] - b[1]) < 3 && Math.abs(r[2] - b[2]) < 3 && Math.abs(r[3] - b[3]) < 3);
// Programs that clean or mix the sound hold the microphone all day. That is no call.
const MIXER = /nvidia|rtx ?voice|voicemeeter|krisp|steelseries|sonar|wave ?link|lghub|razer|equalizer|easyeffects|noisetorch|cava|pavucontrol|nahimic|realtek/i;
/** Why he should be quiet now. state: what the computer says about it. w: the window in front. mics: programs that listen to your microphone. */
function reason({ w, screens = [], state = '', mics = [] }) { if (mics.some((m) => !MIXER.test(m))) return 'a call'; if (w && CALL.test(w.title || '')) return 'a call'; if (state === 'game' || state === 'show') return state === 'game' ? 'a game' : 'a presentation'; if (w && covers(w.rect, screens)) return 'something on the whole screen'; if (w && FILM.test(w.title || '')) return 'a film'; return state === 'quiet' ? 'you asked the computer for quiet' : ''; }
module.exports = { First, Downloads, rainSoon, spoken, about, covers, reason, KINDS };
