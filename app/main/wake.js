'use strict';
// He wakes up by himself, at a time you or Claude set: he rings for you, does something, or runs a script.
// Getting the computer out of sleep is the job of hands/waker.js. What is set and what happens then is decided here.
// A script runs only the way you allowed it: its fingerprint is kept, and a changed script waits for a new yes.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { flat, isStop, yesNo } = require('./words'), lang = require('../lang'), { clock, minutes, number } = require('../mind/plan'), { WRECK, PRIVATE, WILD } = require('../hands/tools').risks, wild = (s) => WRECK.test(s) || WILD.test(s);
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], ALL = [0, 1, 2, 3, 4, 5, 6], WORK = [1, 2, 3, 4, 5], REST = [0, 6];
const RUNS = /\.(ps1|bat|cmd|py|js|mjs|cjs|sh)$/i, LATE = 15 * 60000, MIN = 60000;
const two = (n) => String(n).padStart(2, '0'), hm = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`, ymd = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const sum = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// ---- times ------------------------------------------------------------------------------
/** "weekdays", "mon, wed", "every friday", "daily" or a list. An empty list is once. Null is nonsense. */
function daysOf(x) {
  if (Array.isArray(x)) return x.every((n) => ALL.includes(n)) ? [...new Set(x)].sort() : daysOf(x.join(' ')); const t = flat(String(x ?? '')).replace(/\b(every|each|on|and|the)\b/g, ' ').replace(/\s+/g, ' ').trim(); if (!t || /^(once|one time)$/.test(t)) return [];
  if (/^(daily|day|days|all|always|morning|mornings|evening|evenings|night|nights|afternoon|afternoons)$/.test(t)) return [...ALL]; if (/^(weekdays?|working days?|work ?days?)$/.test(t)) return [...WORK]; if (/^weekends?$/.test(t)) return [...REST];
  const l = t.split(' ').map((w) => DAYS.findIndex((d) => w.length > 2 && d.startsWith(w.replace(/s$/, '').replace(/^(thur|thurs)$/, 'thu').replace(/^tues?$/, 'tue').replace(/^wedne?s?$/, 'wed')))); return l.length && l.every((n) => n >= 0) ? [...new Set(l)].sort() : null;
}
/** The first time it is due after this moment. */
function next(w, from = new Date()) {
  if (w.date) { const [y, m, d] = w.date.split('-').map(Number), [h, n] = w.at.split(':').map(Number), x = new Date(y, m - 1, d, h, n); return x > from ? x : null; }
  if (!w.days?.length) return null; const [h, n] = w.at.split(':').map(Number);
  for (let i = 0; i < 8; i++) { const x = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, n); if (x > from && w.days.includes(x.getDay())) return x; } return null;
}
const when = (w, now = new Date()) => {
  const t = w.at.replace(/^0/, ''); if (!w.date) return same(w.days, ALL) ? `every day at ${t}` : same(w.days, WORK) ? `on weekdays at ${t}` : same(w.days, REST) ? `at the weekend at ${t}` : `every ${w.days.map((d) => DAYS[d][0].toUpperCase() + DAYS[d].slice(1)).join(', ').replace(/, ([^,]*)$/, ' and $1')} at ${t}`;
  const d = new Date(now); if (w.date === ymd(d)) return `today at ${t}`; d.setDate(d.getDate() + 1); if (w.date === ymd(d)) return `tomorrow at ${t}`; const [y, m, k] = w.date.split('-').map(Number); return `on ${new Date(y, m - 1, k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${t}`;
};
const T = '((?:at |for |around )?(?:(?:half|(?:a )?quarter) (?:past|to) (?:[a-z]+|\\d{1,2})|\\d{1,2}(?:[:. ]\\d{2})?|noon|midnight|[a-z]+(?: (?:oh )?(?:five|ten|fifteen|twenty|thirty|forty|fifty)(?: five)?)?)(?: ?[ap] ?m)?(?: (?:in the (?:morning|evening|afternoon)|at night|tonight))?)';
const EVERY = '(every (?:day|morning|evening|night|weekday|weekend|(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day(?:,? and |, | )?)+)|on (?:weekdays|weekends)|(?:on )?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days?(?:,? and |, | )?)+|daily|tomorrow(?: morning| evening| night)?|tonight|today|this (?:evening|afternoon))';
/** Takes the time out of a sentence. Gives { at, days, date, rest }, or null when there is no clear time in it. */
function timeIn(text, { ring = false, now = new Date() } = {}) {
  let t = ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/\b([ap])\. ?m\b\.?/g, '$1m').replace(/\bo ?'? ?clock\b/g, '').replace(/(\d)[.](\d\d)\b/g, '$1:$2').replace(/[!?;]|[.,](?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()} `, m;
  if ((m = /\bin ((?:an?|half an?|\d+|[a-z]+)(?: [a-z]+)? (?:minutes?|hours?)(?: and a half)?)\b/.exec(t))) { const n = minutes(m[1]); if (!n) return null; const d = new Date(+now + n * MIN); if (n < 60 || d.getSeconds() > 0) d.setSeconds(0, 0); if (d <= now) d.setMinutes(d.getMinutes() + 1); return { at: hm(d), days: [], date: ymd(d), rest: t.replace(m[0], ' ').replace(/\s+/g, ' ').trim() }; }
  let days = [], day = ''; if ((m = new RegExp(`\\b${EVERY}(?=\\s)`).exec(t))) { day = m[1].trim(); t = t.replace(m[0], ' ').replace(/\s+/g, ' '); if (!/^(tomorrow|tonight|today|this)/.test(day)) { days = daysOf(day); if (!days) return null; } }
  const once = days.length === 1 && !/^every|s$/.test(day);   // "on Monday" is one Monday, "on Mondays" and "every Monday" are all of them
  let at = null; for (const re of [new RegExp(`\\b(?:at|for|around) ${T.replace('(?:at |for |around )?', '')}(?=\\s)`), /\b((\d{1,2})(?:[:.](\d{2})| ?[ap]m))(?=\s)/, /\b((?:noon|midnight))(?=\s)/]) { m = re.exec(t); if (m) { at = hour(m[1], { ring, day, now }); if (at) { t = t.replace(m[0], ' '); break; } } }
  if (!at) return null; const rest = t.replace(/\s+/g, ' ').trim(); if (once) return { at, days: [], date: ymd(next({ at, days }, now)), rest }; if (days.length) return { at, days, date: '', rest };
  const d = new Date(now); if (/^tomorrow/.test(day)) d.setDate(d.getDate() + 1); else if (at <= hm(d)) { if (day === 'today') return null; d.setDate(d.getDate() + 1); } return { at, days: [], date: ymd(d), rest };
}
/** "3 at night" is 03:00, "8 every evening" is 20:00. Without such a word: for waking you it is the morning, on fixed days it is as you say it, and else what comes next. */
function hour(s, { ring, day, now }) {
  let t = s.trim(); const h = /^(\d{1,2})/.exec(t) ? +/^(\d{1,2})/.exec(t)[1] : (/^(?:half|a quarter|quarter) (?:past|to) (\w+)/.exec(t) ? number(/ (?:past|to) (\w+)/.exec(t)[1]) : number(t.split(' ')[0])), said = /\b[ap]m\b|\d ?[ap]m|morning|evening|afternoon|night|noon/.test(t);
  if (/night/.test(t + ' ' + day) && !/[ap]m\b/.test(t) && h !== null && (h <= 5 || h === 12)) return clock(t.replace(/at night|tonight/g, '').trim() + ' am', { now });
  if (!said && /evening|afternoon|night/.test(day)) t += ' pm'; else if (!said && /morning/.test(day)) t += ' am'; else if (!said && !ring && day && !/today|tonight/.test(day) && /^\d/.test(t)) { const m = /^(\d{1,2})(?:[: ](\d{2}))?/.exec(t); return +m[1] < 24 && +(m[2] || 0) < 60 ? `${two(+m[1])}:${m[2] || '00'}` : null; }
  return ring && !said && h === 12 ? clock(t + ' pm', { now }) : clock(t, { morning: ring, now });
}

// ---- scripts that bring their own time ----------------------------------------------------
/** Reads lines such as "# wake: 07:00 weekdays" from the top of a script. */
function header(text) {
  const o = {}; for (const l of String(text).split(/\r?\n/).slice(0, 25)) { const m = /^\s*(?:#|\/\/|::|rem\b|;|--|\*)?\s*(wake|name|say|by)\s*:\s*(.+?)\s*$/i.exec(l); if (m) o[m[1].toLowerCase()] ??= m[2].slice(0, 160); }
  if (!o.wake) return null; const m = /^(\d{1,2})[:.](\d{2})\s*(.*)$/.exec(o.wake); if (!m || +m[1] > 23 || +m[2] > 59) return { ...o, bad: `I cannot read the time "${o.wake}"` };
  const at = `${two(+m[1])}:${m[2]}`, date = /\b(\d{4}-\d{2}-\d{2})\b/.exec(m[3])?.[1] || '', days = date ? [] : m[3].trim() ? daysOf(m[3]) : [...ALL]; return !days ? { ...o, bad: `I cannot read the days "${m[3]}"` } : { ...o, at, days, date };
}
const HELP = `# Wake-ups

Put a script into this folder, and Jarvis wakes up by himself and runs it, also when the computer sleeps.
The first lines of the script say when:

\`\`\`
# wake: 07:00 weekdays
# name: Morning backup
# say: The backup is done.
\`\`\`

- \`wake\` is needed: a time from 00:00 to 23:59, then \`daily\`, \`weekdays\`, \`weekends\`, days such as \`mon, wed\`, or one date such as \`2027-01-31\`. A time alone means every day.
- \`name\` is what he calls it. \`say\` is what he says when it worked. Both can be left out.
- In JavaScript the lines start with \`//\`, in .bat files with \`REM\`.
- He runs .ps1, .bat, .cmd, .py and .js on Windows, and .sh, .py and .js on Linux. The script starts in its own folder, nobody is there to answer questions, and after 30 minutes it is stopped.

**He asks you before he uses a new script, and again when it was changed.** Until you say yes, nothing runs.

## For Claude

When you write a script that should run by itself at a set time on this computer, save it in this folder with the lines above. Do not use Task Scheduler, cron or a loop that waits. Never put passwords or keys in it. Print a short result at the end: the owner sees it on the screen.
`;

// "Every day at 8 open Gmail" and "open Gmail every day at 8" are orders to wake up as well, "put a meeting in my calendar tomorrow at 8" is not.
const ACT = 'open|play|start|run|check|read|tell|close|mute|turn|show|search|launch|switch|give|look|write|make|set', FIRST = /^(?:every (?:day|morning|evening|night|weekday|weekend|(?:sun|mon|tues|wednes|thurs|fri|satur)day)|on (?:weekdays|weekends|(?:sun|mon|tues|wednes|thurs|fri|satur)days?)|daily|tomorrow|tonight|(?:at|in) (?=.*\b(?:every|tomorrow|tonight|minutes?|hours?)\b))/;
/** The words as you said them, with their capital letters. */
function asSaid(rest, said) { const l = said.replace(/[!?;,]|\.(?=\s|$)/g, ' ').split(/\s+/); let i = 0; return rest.split(' ').map((w) => { const k = l.findIndex((x, n) => n >= i && x.toLowerCase() === w); if (k < 0) return w; i = k + 1; return l[k]; }).join(' '); }

class Wakes {
  /** x: dir, folder() of scripts, os {plan(list), allowed(), allow()}, run(file) -> {code, out}, core parts say(text), take(text), offer(text, what), free(), ring(on), ui, note, log, idle() seconds, calm(), open() his window is on the screen (a card would bring it up), sleepy(due) true when the computer woke for this and nobody has touched it, sleep(), stay(on, screen), louder() -> back, morning(). */
  constructor(x) {
    Object.assign(this, { log: () => {}, ui: () => {}, note: () => {}, now: () => new Date(), open: () => true }, x); this.file = path.join(this.dir, 'wakes.json'); this.line = Promise.resolve(); this.news = []; this.ringing = null; this.busy = 0;
    let d = {}; try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {} this.list = Array.isArray(d.list) ? d.list.filter((w) => w?.id && /^\d\d:\d\d$/.test(w.at)) : []; this.no = d.no || {}; this.had = !!d.had; this.os = x.os;
  }
  save() { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ list: this.list, no: this.no, had: this.had }, null, 2)); fs.renameSync(this.file + '.tmp', this.file); this.ui({ t: 'wakes', ...this.view() }); }
  /** Tells the system when the computer has to be up. Says what went wrong, or nothing. */
  async plan() { const l = this.list.filter((w) => w.on && next(w, this.now())); if (!l.length && !this.had) { this.problem = ''; return ''; }   // nothing is set and nothing was: leave the system alone
    if (this.had !== !!l.length) { this.had = !!l.length; this.save(); }
    try { this.problem = await this.os.plan(l, this.now()) || ''; } catch (e) { this.problem = 'I could not tell the system to wake the computer.'; this.log(`wake: ${e.message}`); } this.ui({ t: 'wakes', ...this.view() }); return this.problem; }
  view() { const now = this.now(); return { list: this.list.map((w) => ({ ...w, when: when(w, now), next: w.on ? +(next(w, now) || 0) : 0, does: this.does(w) })).sort((a, b) => (a.next || 9e15) - (b.next || 9e15)), waiting: (this.waiting || []).map((s) => ({ file: s.file, name: s.name, sum: s.sum, when: s.bad || when(s, now), bad: !!s.bad, changed: !!s.changed, text: s.text.slice(0, 6000) })), folder: this.folder(), problem: this.problem || '' }; }
  does(w) { return [w.ring ? 'Wakes you' : '', w.script ? `Runs ${path.basename(w.script)}` : '', w.do ? `“${w.do}”` : '', w.say ? `Says “${w.say}”` : ''].filter(Boolean).join('. ') || 'Wakes up and listens'; }

  // ---- setting ----------------------------------------------------------------------------
  /** Checks an order before anybody is asked about it. */
  make(a, by = 'you') {
    const now = this.now(); let at = '', days = [], date = '';
    if (a.minutes !== undefined) { const n = Number(a.minutes); if (!(n > 0 && n <= 527040)) throw new Error('That is not a number of minutes I can use.'); const d = new Date(+now + n * MIN); d.setSeconds(0, 0); if (d <= now) d.setMinutes(d.getMinutes() + 1); at = hm(d); date = ymd(d); }
    else { const m = /^(\d{1,2}):(\d{2})$/.exec(String(a.at || '').trim()); if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('I need a clock time such as 07:00.'); at = `${two(+m[1])}:${m[2]}`; days = daysOf(a.days); if (!days) throw new Error(`I do not know the days "${a.days}".`); if (!days.length) { date = String(a.date || ''); if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Write the date as 2027-01-31.'); if (!date) { const d = new Date(now); if (at <= hm(d)) d.setDate(d.getDate() + 1); date = ymd(d); } } }
    const w = { id: crypto.randomBytes(4).toString('hex'), name: String(a.name || '').trim().slice(0, 80), at, days, date, ring: !!a.ring, say: String(a.say || '').trim().slice(0, 400), do: String(a.do || '').trim().slice(0, 1000), script: '', sum: '', by, on: true, since: +now, last: null };
    if (!next(w, now)) throw new Error('That time is already over.'); if (a.script) { w.script = this.find(a.script); w.sum = this.check(w.script); w.name ||= path.basename(w.script).replace(RUNS, '').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()); } return w;
  }
  /** A script by its path, or by its name in his folder. */
  find(s) {
    const q = String(s).trim(); if (path.isAbsolute(q) && fs.existsSync(q)) return path.resolve(q); const n = flat(q.replace(/^.*[\\/]/, '').replace(RUNS, '').replace(/[-_]+/g, ' ')).replace(/^(the|my) | script$/g, ''); let l = []; try { l = fs.readdirSync(this.folder()).filter((f) => RUNS.test(f)); } catch {}
    const hit = l.find((f) => f === q) || l.find((f) => flat(f.replace(RUNS, '').replace(/[-_]+/g, ' ')) === n) || (n.length > 2 && l.filter((f) => flat(f.replace(RUNS, '').replace(/[-_]+/g, ' ')).includes(n))); const f = Array.isArray(hit) ? hit.length === 1 ? hit[0] : '' : hit; if (!f) throw new Error(`I find no script called ${q} in my wake-up folder.`); return path.join(this.folder(), f);
  }
  check(f) {
    if (!RUNS.test(f)) throw new Error('I only run scripts whose text you can read: .ps1, .bat, .py, .js or .sh.'); const s = fs.statSync(f); if (!s.isFile() || s.size > 1e6) throw new Error('That script is too big.'); if (this.cannot?.(f)) throw new Error(this.cannot(f));
    if (PRIVATE.test(f) || PRIVATE.test(fs.readFileSync(f, 'utf8'))) throw new Error('That script touches passwords or keys, so I leave it alone.'); return sum(f);
  }
  /** 0 nothing can go wrong, 1 it runs a script while nobody watches, 2 the script can delete or change the system. */
  risk(a) { if (!a.script) return 0; try { return wild(fs.readFileSync(this.find(a.script), 'utf8')) ? 2 : 1; } catch { return 0; } }
  /** For the question: what, and when. */
  label(a) { if (a.action === 'list') return 'Look at the wake-ups'; if (a.action === 'cancel') return `Cancel the wake-up${a.name ? ` ${a.name}` : ''}`; try { const w = this.make(a); return `Wake up ${when(w, this.now())}${w.script ? ` and run the script ${path.basename(w.script)}${this.risk(a) === 2 ? ', which can delete or send things, or change the system' : ''}` : w.do ? ` and do this: ${w.do}` : w.ring ? ' and wake you' : ''}`; } catch { return 'Set a wake-up'; } }
  async add(a, by) {
    const w = this.make(a, by); if (a.sum && w.sum !== a.sum) throw new Error('The script was changed while I asked. Set it once more.'); const twin = this.list.find((x) => x.at === w.at && x.date === w.date && same(x.days, w.days) && x.script === w.script && x.do === w.do && x.ring === w.ring); if (twin) { Object.assign(twin, { on: true, sum: w.sum, say: w.say, since: w.since }); } else this.list.push(w);
    if (w.script) { delete this.no[w.sum]; this.waiting = (this.waiting || []).filter((s) => s.file !== w.script); } this.save(); await this.plan(); return twin || w;
  }
  /** A cancelled one comes back as it was. */
  async again(w) { if (!this.list.some((x) => x.id === w.id)) this.list.push({ ...w, since: +this.now() }); this.save(); await this.plan(); }
  /** Which one is meant: by name, by time, or the only one. */
  match(q) { const t = flat(String(q || '')); if (!t) return this.list; return this.list.filter((w) => w.id === q || w.at === q || (w.name && flat(w.name).includes(t)) || (w.script && flat(path.basename(w.script)).includes(t))); }
  async cancel(l, undoing) { if (l.length && !undoing) this.past?.({ what: `cancelled ${l.length === 1 ? 'a wake-up' : l.length + ' wake-ups'}`, back: `${l.length === 1 ? 'The wake-up is' : 'The wake-ups are'} set again.`, ways: l.map((w) => ({ do: 'wake', w: { ...w } })) }); this.list = this.list.filter((w) => !l.includes(w)); this.save(); await this.plan(); return l.length; }
  async turn(id, on) { const w = this.list.find((x) => x.id === id); if (!w) return; w.on = on; w.since = +this.now(); if (on && w.script) w.sum = this.check(w.script); this.save(); await this.plan(); }

  // ---- scripts Claude or you put into his folder ------------------------------------------------
  /** Looks for new or changed scripts. They wait here for your yes. */
  look() {
    const d = this.folder(), out = []; let l = []; try { l = fs.readdirSync(d).filter((f) => RUNS.test(f)).slice(0, 200); } catch { return this.waiting = out; }
    for (const n of l) try { const f = path.join(d, n), text = fs.readFileSync(f, 'utf8'), h = header(text); if (!h || this.cannot?.(f)) continue; const s = sum(f), w = this.list.find((x) => x.script === f); if (this.no[s] || (w && w.sum === s)) continue; if (h.date && !next(h, this.now())) continue; if (PRIVATE.test(text)) h.bad = 'It touches passwords or keys, so I leave it alone'; out.push({ file: f, name: h.name || n.replace(RUNS, '').replace(/[-_]+/g, ' '), text, sum: s, changed: !!w, ...h }); } catch (e) { this.log(`wake: ${n}: ${e.message}`); }
    const key = out.map((s) => s.sum).join(); if (key !== this.seen) { this.seen = key; this.waiting = out; this.ui({ t: 'wakes', ...this.view() }); } return this.waiting = out;
  }
  /** seen: the fingerprint of the text you were shown. If the script is another one by now, your yes does not count for it. */
  async accept(file, yes, seen) {
    const s = this.look().find((x) => x.file === file); if (!s) return false; if (seen && s.sum !== seen) throw new Error('The script was changed in the meantime. Look at it once more.'); if (!yes) { this.no[s.sum] = +this.now(); this.waiting = this.waiting.filter((x) => x !== s); this.save(); return true; } if (s.bad) throw new Error(s.bad); this.check(file);
    this.list = this.list.filter((w) => w.script !== file); await this.add({ sum: s.sum, at: s.at, days: s.days, date: s.date, script: file, name: s.name, say: s.say }, s.by ? s.by.slice(0, 40) : 'folder'); return true;
  }
  /** Asks about one of them, once you are here and nothing else is going on. */
  async ask() {
    const now = +this.now(), s = (this.waiting || []).find((x) => !x.bad && !((this.later ||= {})[x.sum] > now)); if (!s || this.asked || !this.calm()) return; this.asked = true;
    try {
      this.ui({ t: 'card', title: `The script ${path.basename(s.file)}`, text: s.text.split('\n').slice(0, 80).join('\n') }); const bad = wild(s.text) ? ' Careful: it can delete or send things, or change the system.' : '';
      const yes = await this.offer(s.changed ? `The script ${s.name} was changed.${bad} Shall I go on using it, ${when(s, this.now())}?` : `There is a new script in my wake-up folder, ${s.name}. It wants me to wake up ${when(s, this.now())} and run it.${bad} Shall I use it?`, `Wake up ${when(s, this.now())} and run ${path.basename(s.file)}`);
      if (yes === null) this.later[s.sum] = now + 3 * 3600e3; else if (yes) { await this.accept(s.file, true, s.sum); await this.say(this.problem || `Good. I wake up ${when(s, this.now())}.`); } else await this.accept(s.file, false);
    } catch (e) { this.log(`wake: ${e.message}`); } finally { this.asked = false; }
  }

  // ---- waking up ----------------------------------------------------------------------------
  /** Called every few seconds, and at once when the computer comes out of sleep. */
  tick() {
    const now = this.now(); let any = false;
    for (const w of this.list) {
      if (!w.on) continue; const due = next(w, new Date(w.since)); if (!due || due > now) continue; let last = due, n; while ((n = next(w, last)) && n <= now) last = n;   // of several missed ones only the last counts
      w.since = +now; any = true; if (w.date) w.on = false; if (now - last <= LATE) this.line = this.line.then(() => this.go(w, +last)).catch((e) => this.log(`wake: ${e.message}`)); else { w.last = { at: +last, ok: false, text: 'The computer was off.' }; this.news.push({ w, at: +last, missed: true }); }
    }
    if (any) { this.list = this.list.filter((w) => w.on || !w.date || now - w.since < 7 * 864e5); this.save(); this.plan(); }
    if (Math.abs(now - (this.looked || 0)) > 20000) { this.looked = +now; this.look(); } if (!this.busy) { if (this.news.length && this.calm()) this.tell(); else this.ask(); }
  }
  async go(w, due = 0) {
    this.busy++; this.stay(true, !w.script || w.ring); const alone = !w.ring && !!due && this.sleepy(due), t0 = +this.now(); let r = { ok: true, text: '' }; this.log(`wake: ${w.name || w.id} ${w.at}`);
    try {
      if (w.script) r = await this.script(w); const here = w.ring || this.idle() < 120;
      if (w.ring) await this.alarm(w); if (w.do) { await this.free(); await this.take(w.do); }
      if (!w.ring && (here || w.do || (w.say && !w.script))) { const s = w.script ? r.ok ? w.say || `${this.title(w)} has run.` : `${this.title(w)} did not work. The details are on the screen.` : w.say || (w.do ? '' : `It is ${w.at.replace(/^0/, '')}. I am awake.`); await this.free(); if (r.text && (!r.ok || this.open())) this.ui({ t: 'card', title: this.title(w), text: r.text.split('\n').slice(-40).join('\n') }); if (s) await this.say(s); } else if (w.script) this.news.push({ w, at: t0, ok: r.ok, text: r.text });
    } catch (e) { r = { ok: false, text: String(e.message || e) }; this.log(`wake: ${r.text}`); this.news.push({ w, at: t0, ok: false, text: r.text }); }
    finally { this.busy--; w.last = { at: t0, ok: r.ok, text: String(r.text || '').slice(-1500) }; this.save(); this.stay(false); }
    if (alone && !this.busy) setTimeout(() => { if (!this.busy && this.sleepy(due)) { this.log('wake: back to sleep'); this.sleep(); } }, this.rest ?? 45000).unref?.();
  }
  title(w) { return (w.name || (w.script ? path.basename(w.script).replace(RUNS, '') : 'The wake-up')).replace(/^./, (c) => c.toUpperCase()); }
  async script(w) {
    let now; try { now = this.check(w.script); } catch (e) { return { ok: false, text: e.code === 'ENOENT' ? 'The script is gone.' : e.message }; } if (now !== w.sum) { this.seen = ''; this.look(); return { ok: false, text: 'The script was changed after you allowed it, so I did not run it.' }; }
    const r = await this.run(w.script); return { ok: r.code === 0, text: String(r.out || '').trim() };
  }
  /** Rings until you answer, move the mouse, or five minutes are over. */
  async alarm(w) {
    const back = await Promise.resolve(this.louder()).catch(() => null), idle = this.idle(), end = +this.now() + (this.long ?? 5 * MIN), n = String(this.name?.() || '').trim(); let over = '', wait; const done = (x) => { over ||= x; wait?.(); }, nap = (ms) => new Promise((ok) => { const t = setTimeout(ok, ms); wait = () => { clearTimeout(t); ok(); }; });
    this.ringing = done; this.listen((x) => { const t = lang.hear(x) ?? x, s = flat(t), m = /\b(snooze|(?:(\w+) )?more minutes?|a (?:bit|little) (?:more|longer)|later)\b/.exec(s); if (m) return done(`snooze ${(m[2] && number(m[2])) || 5}`); if (/\b(stop|enough|quiet|silence|off|awake|up|okay|ok|yes|yeah|good morning|morning|thanks|thank you|jarvis)\b/.test(s) || (lang.now() && (isStop(x) || yesNo(x) || lang.now().talk.greet?.test(flat(x))))) done('up'); });
    try { for (let i = 0; !over && +this.now() < end; i++) { this.ring(); await nap(2600); if (over) break; if (i % 3 === 0) { const s = this.say(i ? `${n ? n + ', it' : 'It'} is ${hm(this.now()).replace(/^0/, '')}. Time to get up.` : `${w.say || `Good morning${n ? ', ' + n : ''}. It is ${hm(this.now()).replace(/^0/, '')}.`}`); await Promise.race([s, nap(9000)]); } if (!over) await nap(this.gap ?? 2500); if (this.idle() + 3 < idle || (idle < 5 && i > 1 && this.idle() < 2)) done('up'); } }
    finally { this.ringing = null; this.listen(null); this.hush(); if (back) Promise.resolve(back()).catch(() => {}); }
    const m = /^snooze (\d+)/.exec(over); if (m) { await this.add({ minutes: Math.min(60, +m[1]), ring: true, name: w.name || 'Once more' }, 'you'); return void await this.say(`${m[1]} more minutes.`); }
    if (!over) this.news.push({ w, at: +this.now(), ok: false, text: 'Nobody answered.' }); else await this.morning();
  }
  /** What happened while you were away. */
  async tell() {
    const l = this.news.splice(0), t = (x) => hm(new Date(x.at)).replace(/^0/, ''), good = l.filter((x) => x.ok), bad = l.filter((x) => !x.ok && !x.missed && x.text !== 'Nobody answered.'), gone = l.filter((x) => x.missed && !x.w.ring); const names = (y) => y.map((x) => `${this.title(x.w)} at ${t(x)}`).join(', '); if (!good.length && !bad.length && !gone.length) return;
    this.busy++; try { const text = l.filter((x) => x.text).map((x) => `${this.title(x.w)}, ${t(x)}\n${x.text}`).join('\n\n').slice(-5000); if (text && (bad.length || this.open())) this.ui({ t: 'card', title: 'While you were away', text });
      const one = gone.length === 1 && gone[0].w.script, words = [good.length ? `While you were away I ran ${names(good)}. ${good.length === 1 ? 'It' : 'All of it'} worked.` : '', bad.length ? `${names(bad)} did not work. The details are on the screen.` : '', gone.length && !one ? `I missed ${names(gone)}, because the computer was off.` : ''].filter(Boolean).join(' '); if (words) await this.say(words);
      if (one && await this.offer(`I missed ${this.title(gone[0].w)} at ${t(gone[0])}, because the computer was off. Shall I run it now?`, `Run ${path.basename(gone[0].w.script)}`)) this.line = this.line.then(() => this.go(gone[0].w)); } catch (e) { this.log(`wake: ${e.message}`); } finally { this.busy--; }
  }

  // ---- by voice -----------------------------------------------------------------------------
  async command(text) {
    const said = text.replace(/^\s*(?:(?:hey|ok|okay)[, ]+)?(?:ti ?)?jarvis[, ]+/i, '').replace(/^\s*(?:please|can you|could you|will you|would you|i want you to|you have to|you should)\s+/i, '').replace(/\bplease\b/gi, ' ').trim(), t = flat(said); let m;
    if (/^(?:which|what|show|list|tell me|do you have|are there|do i have)\b.*\b(?:wake ?ups?|alarms?)\b/.test(t) || /^when (?:do|will|are) you (?:wake|waking)(?: yourself)? up(?: next)?$/.test(t)) { const l = this.view().list.filter((w) => w.next); if (!l.length) return /alarm|wake/.test(t) && /timer/.test(t) ? null : { say: 'No wake-up is set.' }; return { say: l.length === 1 ? `One. ${this.plain(l[0])}.` : `${l.length} are set. The next one: ${this.plain(l[0])}.`, card: { title: 'Wake-ups', text: l.map((w) => `${w.when.replace(/^./, (c) => c.toUpperCase())}: ${w.does}`).join('\n') } }; }
    if ((m = /^(?:cancel|delete|remove|forget|turn off|switch off|stop)(?: (?:the|my|all|every|all the|all my|that))* (?:wake ?ups?|alarms?)\b(.*)$/.exec(t)) || (m = /^(?:do not|don't|dont) wake (?:me|yourself)(?: up)?\b(.*)$/.exec(t))) {
      const on = this.list.filter((w) => w.on); if (!on.length) return /wake/.test(t) ? { say: 'No wake-up is set.' } : null; const at = timeIn(said, { ring: true, now: this.now() }), q = m[1].replace(/\b(at|for|called|named|tomorrow|today|anymore|any more|again)\b/g, ' ').trim(); let l = /\b(all|every)\b/.test(t) ? on : at ? on.filter((w) => w.at === at.at || w.at === at.at.replace(/^\d\d/, (h) => two((+h + 12) % 24))) : q ? on.filter((w) => flat(w.name).includes(q)) : on;
      if (!l.length) return { say: 'I find no wake-up like that.' }; if (l.length > 1 && !/\b(all|every|alarms|wake ?ups)\b/.test(t)) return { say: `There are ${l.length}. Tell me the time of the one you mean, or say all of them.`, card: { title: 'Wake-ups', text: l.map((w) => `${when(w, this.now())}: ${this.does(w)}`).join('\n') } }; await this.cancel(l); return { say: l.length === 1 ? `Cancelled, ${when(l[0], this.now())}.` : `All ${l.length} are cancelled.` };
    }
    const me = /^(?:wake me(?: up)?|get me up|(?:set|make|put)(?: me)?(?: an?| my| the)? (?:alarm|wake ?up)|(?:an? )?alarm)\b/.test(t), self = /^(?:wake (?:yourself )?up|wake yourself(?: up)?|auto ?wake(?: up)?|turn yourself on|start yourself)\b/.test(t), script = /\bscript\b/.test(t) && /\b(?:run|start|use|do)\b/.test(t); if (/^(?:remind|tell me to)\b|\bremind me\b/.test(t)) return null;
    const plain = !me && !self && !script, x0 = plain && (FIRST.test(t) || new RegExp(`^(?:${ACT})\\b.*\\b(?:every (?:day|morning|evening|night|week|(?:sun|mon|tues|wednes|thurs|fri|satur)day)|daily|on weekdays|on weekends)\\b`).test(t)) ? timeIn(said, { now: this.now() }) : null; if (plain && !(x0 && new RegExp(`^(?:and |then |please )*(?:${ACT})\\b`).test(x0.rest))) return null;
    const x = timeIn(said, { ring: me, now: this.now() }); if (!x) return self && t.split(' ').length < 4 && !/auto|yourself/.test(t) ? null : script && !self ? null : { say: 'At what time? Say it again with the time, for example: wake me at seven.' };
    const rest = x.rest.replace(/^(?:wake me(?: up)?|get me up|(?:set|make|put)(?: me)?(?: an?| my| the)? (?:alarm|wake ?up)|(?:an? )?alarm|wake (?:yourself )?up|wake yourself(?: up)?|auto ?wake(?: up)?|turn yourself on|start yourself)\b/, '').replace(/^\s*(?:and|then|to|,)+\s*/, '').replace(/\s*(?:and|at|for|to)$/, '').trim(); const a = { action: 'set', at: x.at, days: x.days.length ? x.days.map((d) => DAYS[d]).join(' ') : '', date: x.date, ring: me };
    if ((m = /^(?:run|start|use|do|execute)\s+(?:the |my |that )?(.*?)\s*\bscript\b\s*(?:called |named )?(.*)$/.exec(rest))) { const n = (m[2] || m[1]).trim(); try { a.script = n ? this.find(n) : this.only(); } catch (e) { return { say: e.message }; } } else if (rest && !/^(?:up|me|for me|yourself|by yourself)$/.test(rest)) a.do = asSaid(rest, said);
    try { await this.call('wake_up', a); } catch (e) { return { say: /said no/.test(e.message) ? 'Very well, I will leave it.' : e.message }; } const w = { at: x.at, days: x.days, date: x.date }; if (/does not let programs/.test(this.problem || '')) { this.problem = ''; setTimeout(() => this.permit().catch((e) => this.log(`wake: ${e.message}`)), 1500); }
    return { say: `${me ? 'I wake you' : 'I wake up'} ${when(w, this.now())}${a.script ? ` and run ${this.title({ script: a.script }).replace(/[-_]+/g, ' ')}` : a.do ? ' and do that' : ''}.${this.problem ? ' ' + this.problem : ''}` };
  }
  /** Windows has a switch of its own that lets programs wake the computer. He may change it once you say yes. */
  async permit(ask = true) {
    if (!this.list.some((w) => w.on) || await this.os.allowed()) return true; if (ask) { await this.free(); if (!await this.offer('Windows does not let programs wake this computer from sleep yet. Shall I allow it?', 'Let programs wake this computer')) return false; }
    try { await this.os.allow(); await this.plan(); if (ask) await this.say(this.problem || 'Done. Now I can wake it.'); return !this.problem; } catch (e) { this.log(`wake: ${e.message}`); if (ask) await this.say('Windows did not accept it. You find it in the power settings, under sleep, as allow wake timers.'); return false; }
  }
  only() { let l = []; try { l = fs.readdirSync(this.folder()).filter((f) => RUNS.test(f)); } catch {} if (l.length !== 1) throw new Error(l.length ? 'Which script? Tell me its name.' : 'There is no script in my wake-up folder yet.'); return path.join(this.folder(), l[0]); }
  plain(w) { return `${w.when.replace(/^./, (c) => c.toUpperCase())}${w.name ? `, ${w.name}` : ''}`; }
}
module.exports = { Wakes, timeIn, daysOf, next, when, header, HELP, RUNS };
