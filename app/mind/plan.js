'use strict';
// From meaning to doing: which program, which number, which time. If anything is unclear
// he returns null, and the big brain gets the sentence instead.
const { flat, alike } = require('../main/words');

// ---- numbers and times, said or written ---------------------------------------------
const W = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i])); 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => { W[w] = 20 + i * 10; });
function number(s) {
  const t = flat(String(s ?? '')).replace(/\b(percent|to|at)\b/g, ' ').replace(/\s+/g, ' ').trim(); if (/^\d+$/.test(t)) return +t; if (/^(max|maximum|full|a hundred|one hundred|hundred|all the way)$/.test(t)) return 100; if (/^(half|halfway)$/.test(t)) return 50;
  const w = t.split(' '); if (!t || !w.every((x) => x in W)) return null; return w.length === 1 ? W[w[0]] : w.length === 2 && W[w[0]] >= 20 && W[w[1]] < 10 ? W[w[0]] + W[w[1]] : null;
}
/** "an hour and a half" is 90 minutes. */
function minutes(s) {
  let t = flat(String(s ?? '').replace(/(\d)[.,](\d)/g, '$1point$2')).replace(/(\d)point(\d)/g, '$1.$2'), sum = 0, any = false; const U = { second: 1 / 60, minute: 1, hour: 60 };
  t = t.replace(/\b(a )?quarter of an hour\b/, '15 minutes').replace(/\bthree quarters of an hour\b/, '45 minutes').replace(/\bhalf an? (hour|minute)\b/, (_, u) => `0.5 ${u}`).replace(/\b(\w+) and a half (hour|minute)s?\b/, (_, n, u) => `${(number(n) ?? 1) + .5} ${u}`).replace(/\ba couple of\b/, '2').replace(/\ban? (?=second|minute|hour)/g, '1 ');
  for (const m of t.matchAll(/(\d+(?:\.\d+)?|[a-z]+(?: [a-z]+)?) (second|minute|hour)s?( and a half)?/g)) { const n = /^\d/.test(m[1]) ? +m[1] : number(m[1]) ?? number(m[1].split(' ').pop()); if (n === null) return null; sum += (n + (m[3] ? .5 : 0)) * U[m[2]]; any = true; }
  return any && sum > 0 ? sum : null;
}
/** "half past six" as 18:30 or 06:30, whichever comes next. Waking up is in the morning. */
function clock(s, { morning = false, now = new Date() } = {}) {
  let t = String(s ?? '').toLowerCase().replace(/\b([ap])\.? ?m\b\.?/g, '$1m').replace(/o'?clock/g, '').replace(/(\d)[.](\d\d)\b/g, '$1:$2'); const pm = /pm|evening|tonight|afternoon|night/.test(t), am = /\bam\b|\dam\b|morning/.test(t); if (/noon/.test(t) && !/after/.test(t)) return '12:00'; if (/midnight/.test(t)) return '00:00';
  t = t.replace(/(\d)([ap]m)/g, '$1 $2').replace(/\b(am|pm|in the (morning|evening|afternoon)|at night|tonight|at)\b/g, ' ').replace(/\s+/g, ' ').trim(); let h, m = 0, x;
  if ((x = /^(\d{1,2}):(\d\d)$/.exec(t))) { h = +x[1]; m = +x[2]; } else if ((x = /^(half|quarter|a quarter) (past|to) (\w+)$/.exec(t))) { h = number(x[3]); m = x[1] === 'half' ? 30 : 15; if (x[2] === 'to') { h--; m = 45; } } else if ((x = /^(\w+)(?: (?:oh )?(.+))?$/.exec(t))) { h = number(x[1]); m = x[2] ? number(x[2]) : 0; }
  if (h == null || m == null || h > 23 || h < 0 || m > 59) return null; if (pm && h < 12) h += 12; else if (am && h === 12) h = 0;
  else if (!am && !pm && h >= 1 && h <= 12 && !/^0/.test(t)) { if (morning) h %= 12; else { const base = h % 12, min = now.getHours() * 60 + now.getMinutes(); h = [base, base + 12, base + 24].find((k) => k * 60 + m > min) % 24; } }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ---- which program, site or folder ----------------------------------------------------
const FOLDER = /^(downloads?|documents|pictures|videos)$/, SITE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|org|net|it|al|eu|io|ai|dev|app|de|fr|es|uk|ch|us|co|tv|me|info|shop|store|digital|cloud|gov|edu)$/;
// Things people name by what they are. The one you open most wins, else the first that is installed.
const KINDS = [
  [/^((web|internet) )?browser$|^internet$/, ['Firefox', 'Google Chrome', 'Microsoft Edge', 'Brave', 'Chromium', 'Vivaldi', 'Opera', 'Zen Browser', 'LibreWolf'], ['open_website', { url: 'https://www.google.com' }], true],
  [/^(e ?mails?|mails?|(mail |email )?inbox)$/, ['Thunderbird', 'Outlook', 'Mail', 'Evolution', 'Geary', 'Gmail'], 'Gmail'],
  [/^calendar$/, ['Calendar', 'Google Calendar', 'Outlook'], 'Google Calendar'],
  [/^(music|music (app|player)|songs)$/, ['Spotify', 'Apple Music', 'YouTube Music', 'Tidal', 'Deezer', 'SoundCloud'], 'Spotify'],
  [/^(files?|folders|file (manager|explorer|browser)|explorer|finder)$/, ['File Explorer', 'Files', 'Dolphin', 'Thunar', 'Nautilus', 'Nemo', 'PCManFM'], ['open_file', { path: '~' }]],
  [/^(terminal|command (line|prompt)|shell|console)$/, ['Terminal', 'Windows Terminal', 'kitty', 'Alacritty', 'Konsole', 'Ghostty', 'Foot', 'WezTerm', 'Console', 'Command Prompt', 'PowerShell', 'XTerm']],
  [/^calculator$/, ['Calculator', 'KCalc', 'GNOME Calculator', 'Qalculate']],
  [/^(notes?|note (app|taking))$/, ['Obsidian', 'Notion', 'OneNote', 'Sticky Notes', 'Notes', 'Joplin', 'Evernote'], 'Notion'],
  [/^(notepad|text editor|editor)$/, ['Notepad', 'Text Editor', 'Kate', 'gedit', 'Mousepad', 'KWrite', 'Notepad++']],
  [/^(code|code editor|programming)$/, ['Visual Studio Code', 'VSCodium', 'Code OSS', 'Cursor', 'Zed', 'Sublime Text']],
  [/^((system |computer |pc )?settings|preferences)$/, ['Settings', 'System Settings', 'Control Panel', 'Settings Manager']],
  [/^((app|software) )?store$/, ['Microsoft Store', 'Discover', 'Software', 'Pamac']],
  [/^(camera|webcam)$/, ['Camera', 'Cheese', 'Snapshot', 'Kamoso']],
  [/^(photos?|photo (app|viewer)|gallery)$/, ['Photos', 'Gwenview', 'Shotwell', 'Loupe'], ['open_file', { path: 'pictures' }]],
  [/^(task manager|system monitor)$/, ['Task Manager', 'System Monitor', 'Mission Center', 'Resources']],
  [/^maps?$/, ['Maps', 'Google Maps'], 'Google Maps'],
];
const ALIAS = { 'vs code': 'visual studio code', vscode: 'visual studio code', chrome: 'google chrome', edge: 'microsoft edge', word: 'microsoft word', excel: 'microsoft excel', twitter: 'x', insta: 'instagram' };
const plain = (s) => flat(s).replace(/^(the|my|a|an|our|some) /, '').replace(/ (app|application|program|website|web site|site)$/, '');
const tight = (s) => flat(s).replace(/ /g, '');
function score(name, n, words = '') {
  const m = flat(name); if (m === n || tight(m) === tight(n)) return 100; if (m === ALIAS[n]) return 96; if (n.length > 2 && (m.startsWith(n + ' ') || m.endsWith(' ' + n))) return 84;
  const a = m.split(' '), b = n.split(' '); if (b.length > 1 && b.every((x) => a.includes(x))) return 74; if (n.length > 3 && Math.abs(m.length - n.length) < 4 && alike(m, n) >= .82) return 66;
  return n.length > 3 && b.length === 1 && flat(words).split(' ').includes(n) ? 55 : 0;
}

// A second look with plain rules. The network is good at meaning, but it always has some answer:
// for these the sentence must also contain a word that belongs to it.
const NEEDS = {
  maximize: /\bmaximi|full ?(screen|size)|\b(bigger|big|enlarge|whole screen|expand)\b/, minimize: /\bminimi|\b(hide|out of the way|away|taskbar|dock|smaller|shrink|down|off (my|the) screen)\b/, snap_left: /\bleft\b/, snap_right: /\bright\b/, show_desktop: /\b(desktop|everything|all|windows)\b/,
  lock: /\b(lock|secure)/, sleep: /\b(sleep|nap|suspend|standby|hibernate)\b/, restart: /\b(restart|reboot|re ?start|start (it )?(again|over)|fresh start)/, shutdown: /\b(shut|power|turn|switch|off)\b/, close: /\b(close|quit|exit|shut|kill|end|leave|rid|done with|finished with|stop|enough)\b/,
  media_play: /\b(play|playing|resume|continue|unpause|music|songs?|tunes?|video|movie|film|episode|podcast|going|start|carry on|back on)\b/, timer_set: /\b(timer|alarm|remind|wake|alert|ping|notify|nudge|buzz|tell|let me know|minutes?|hours?|seconds?|countdown|get me up)\b/, timer_cancel: /\b(timer|alarm|reminder|countdown|alert)s?\b/, battery: /\b(battery|charge|charged|charging|juice|power|plugged?)\b/, weather: /\b(weather|rain|raining|rainy|snow|snowing|sun|sunny|cold|hot|warm|umbrella|jacket|coat|temperature|degrees|forecast|outside|wind|windy|storm|cloudy|freezing|wear)\b/,
};
const FACTS = new Set(['time', 'date', 'battery', 'status', 'weather', 'timer_list', 'greet', 'thanks']), HOWTO = /^(why|how (do|does|did|to|can|come|is|are|much|many)|what (?!about)|who|which|is|are|does|did|when|where|should|has|have you|was)\b/, NEVER = /\b(don't|dont|do not)\b(?! need)|\b(never|without)\b/, NOTHOME = /\b(light|lights|lamp|heating|thermostat|vacuum|tv|television|oven|coffee (machine|maker))\b/;
const LATER = /\b(tomorrow|weekend|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday|later|every|daily|yesterday|next|days?|hourly)\b/;
/** Does the sentence also look like it, read plainly? */
function plausible(t, r) {
  if (NEEDS[r.intent] && !NEEDS[r.intent].test(t)) return false; if (NOTHOME.test(t) && !['search', 'open', 'weather', 'timer_set'].includes(r.intent)) return false;
  if (!FACTS.has(r.intent) && (HOWTO.test(t) || NEVER.test(t))) return false; if (r.intent === 'weather' && LATER.test(t)) return false; if (['time', 'date'].includes(r.intent) && (/\bin (?!the\b|here\b|total\b)[a-z]{3,}/.test(t) || LATER.test(t.replace(/\b(to)?days?\b( of the (week|month))?/g, '')) || /\b(until|till|ago|between|left|christmas|birthday|when)\b/.test(t))) return false;
  if (r.intent === 'timer_cancel' && !r.slots.label && (/\d|\b(am|pm|first|second|early|latest|except)\b/.test(t) || t.split(' ').some((w) => w in W))) return false;   // which one? He would stop them all
  if (r.intent === 'status' && /\b(why|taking|eating|clean|fix|slow|slower|laggy)\b|\bfree up\b|\b(is|are|s|almost|nearly) full\b/.test(t) && !/^how full\b/.test(t)) return false;   // a problem to solve, not a number to read out
  if (r.intent === 'timer_set' && LATER.test(t.replace(/\btomorrow\b/, ''))) return false; return true;
}

/** What to search for: everything after "search for", up to the name of the site. The network marks where it starts. */
function queryOf(text, s) {
  let q = text.trim().replace(/[.!?\s]+$/, '').replace(/[,\s]+(please|for me|thanks|thank you|will you|would you)$/i, ''); if (s.service) q = q.replace(new RegExp(`[,\\s]+(on|in|with|using|from|via|at)\\s+(the\\s+|my\\s+)?${s.service.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '');
  const lead = /^.*?\b(?:search(?:es|ing)?|google|look(?:ing)? up|look)\b(?:\s+(?:the (?:web|internet)|online|on|in|google|(?:the )?net|it|up))*(?:\s+for)?\s+/i.exec(q), at = q.toLowerCase().indexOf(s.query.toLowerCase()); if (at < 0) return s.query;
  const from = lead && lead[0].length <= at && !(s.service && q.slice(lead[0].length, at).toLowerCase().includes(s.service.toLowerCase())) ? lead[0].length : at; return q.slice(from).replace(/^to (show|tell|find|give) (me )?/i, '').trim();
}

module.exports.make = ({ hands, tools, services, memory, project = () => null }) => {
  const often = (n) => memory.opened[flat(n)] || 0;
  const best = (l, n) => l.map((x) => [x, score(x.name, n, x.words)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1] || often(b[0].name) - often(a[0].name))[0] || [null, 0];
  /** The thing a name stands for, as a step to open it. */
  async function find(raw, deep = 0) {
    const n = plain(String(raw || '')); if (!n || n.length > 40 || /^(it|this|that|them|everything|something|anything|these|those|one|same|usual|other)$/.test(n)) return null;
    const own = Object.keys(memory.names).find((k) => plain(k) === n); if (own && deep < 3) return find(memory.names[own], deep + 1);
    const site = String(raw).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/ dot /g, '.').replace(/[/.]+$/, ''); if (SITE.test(site)) return { name: site, step: ['open_website', { url: site }] };
    const dir = n.replace(/ folder$/, ''); if (FOLDER.test(dir) || /^(desktop|music) folder$/.test(n)) return { name: dir, step: ['open_file', { path: dir === 'download' ? 'downloads' : dir }] };
    const apps = await hands.listApps(), [app, a] = best(apps, n), [site2, s] = best(services().filter((x) => x.on), n); const it = a >= s ? app : site2, top = Math.max(a, s);
    if (top >= 96) return { name: it.name, step: ['open_app', { name: it.name }] };
    const kind = KINDS.find((k) => k[0].test(n)); if (kind) {
      const all = [...apps, ...services().filter((x) => x.on)], l = kind[1].map((k) => all.find((x) => flat(x.name) === flat(k))).filter(Boolean).sort((x, y) => often(y.name) - often(x.name));
      if (l.length && !(kind[3] && l.length > 1 && !often(l[0].name))) return { name: l[0].name, step: ['open_app', { name: l[0].name }] };   // several browsers and no habit yet: the system knows which one is yours
      if (Array.isArray(kind[2])) return { name: n, step: kind[2] }; const sv = services().find((x) => x.on && x.name === kind[2]); if (sv) return { name: sv.name, step: ['open_app', { name: sv.name }] };
    }
    const mine = /\bprojects?$/.test(n) || top < 55 ? project(raw) : null; if (mine && (/\bprojects?$/.test(n) || mine.exact)) return { name: mine.key.replace(/-/g, ' '), step: ['project', { action: 'start', name: mine.key }] };
    return top >= 55 ? { name: it.name, step: ['open_app', { name: it.name }] } : null;
  }
  /** A program or site you named somewhere in the sentence, for ways of asking he learned from you. Only an exact name, and only one. */
  async function named(text) {
    const w = String(text).replace(/[^\p{L}\p{N} .+#-]/gu, ' ').split(/\s+/).filter(Boolean), out = new Map(); if (w.length > 10) return null; const apps = await hands.listApps(), sites = services().filter((x) => x.on);
    for (let n = Math.min(4, w.length); n; n--) for (let i = 0; i + n <= w.length; i++) { const t = plain(w.slice(i, i + n).join(' ')); if (t.length < 3) continue; const f = [...apps, ...sites].find((x) => flat(x.name) === t) || (n === 1 && [...apps].find((x) => flat(x.name).split(' ').length > 1 && flat(x.name).split(' ').pop() === t && t.length > 4)); const k = !f && KINDS.some((x) => x[0].test(t)) ? await find(t) : null, hit = f ? { name: f.name, step: ['open_app', { name: f.name }] } : k; if (hit && ![...out.keys()].some((x) => flat(x).includes(t))) out.set(hit.name, hit); }
    return out.size === 1 ? [...out.values()][0] : null;
  }
  /** An open window of that program. The title alone does not count: it could be one tab of many. */
  async function windowOf(raw) {
    const l = (await hands.windows().catch(() => [])).filter((w) => !/^(ti)?jarvis$/i.test(w.app)); if (!l.length) return { l }; const f = await find(raw), want = [plain(raw), f && flat(f.name)].filter(Boolean);
    const hit = l.find((w) => want.some((n) => score(w.app, n) >= 74 || flat(w.app).split(' ').includes(n) || (n.split(' ').pop().length > 3 && flat(w.app).split(' ').includes(n.split(' ').pop())))); return { l, hit, f };
  }
  const service = (raw) => { const n = plain(raw || ''); const [s, k] = best(services().filter((x) => x.on), n); return k >= 66 ? s : /^maps?$/.test(n) ? services().find((x) => x.on && x.name === 'Google Maps') : null; };
  const HERE = /\b(it|this|that|window|app|program|thing)\b/;

  /** One simple request. Returns { steps, say } or null. */
  async function one(text, r) {
    const s = r.slots, t = flat(text), some = /\b(bit|little|touch|notch|slightly|tad)\b/.test(t) ? .6 : /\b(lot|much|way|really|far)\b/.test(t) ? 2.5 : 1;
    const q = (what) => ({ steps: [['quick', what]] }), tool = (name, args, say) => ({ steps: [[name, args]], say });
    if (!plausible(t, r)) return null;
    switch (r.intent) {
      case 'open': { const f = await find(s.target) || (r.mine ? await named(text) : null); return f && { steps: [f.step], opens: f.name }; }
      case 'close': { if (!s.target || /^(it|this|that|(this|that|the) (window|app|program|thing))$/.test(flat(s.target))) return HERE.test(t) ? tool('window', { action: 'close', name: '' }, 'Closed.') : null; const { l, hit, f } = await windowOf(s.target); return hit ? tool('window', { action: 'close', name: hit.app }, 'Closed.') : l.length && f?.step[0] === 'open_app' && !l.some((w) => flat(w.title).includes(flat(f.name))) ? { steps: [], say: `${f.name} is not open.` } : null; }
      case 'focus': { const { hit, f } = await windowOf(s.target || ''); return hit ? tool('window', { action: 'focus', name: hit.app }) : f && { steps: [f.step], opens: f.name }; }
      case 'minimize': case 'maximize': case 'snap_left': case 'snap_right': { if (!s.target && !/\b(window|it|this|that|app|screen|side|half|snap|split|one)\b/.test(t)) return null;   // "move the logo to the left" is work in a program
        const action = { snap_left: 'left', snap_right: 'right' }[r.intent] || r.intent; if (!s.target) return tool('window', { action, name: '' }); const { hit } = await windowOf(s.target); return hit ? tool('window', { action, name: hit.app }) : null; }
      case 'search': { const what = s.query ? queryOf(text, s) : ''; if (what.length < 2 || /\b(my|this|the) (files?|downloads?|documents?|computer|notes?|e?mails?|folders?|screen|page|desktop)\b|\b(file|folder|pdf)\b|^(it|this|that|something|them)$/i.test(what) || /\bin (my|this)\b/.test(t)) return null; const sv = s.service ? service(s.service) : { name: 'Google' }; return sv ? tool('open_app', { name: sv.name, query: what }, 'Searching.') : null; }
      case 'media_play': return q('play'); case 'media_pause': return q('pause'); case 'media_next': return q('next'); case 'media_prev': return q('previous'); case 'mute': return q('mute'); case 'unmute': return q('unmute');
      case 'volume_set': { const n = number(s.value); return n === null || n > 100 ? null : tool('sound', { volume: n }, `Volume ${n}.`); }
      case 'volume_up': case 'volume_down': return tool('sound', { change: Math.round(10 * some) * (r.intent === 'volume_up' ? 1 : -1) });
      case 'bright_set': { const n = number(s.value); return n === null || n > 100 ? null : tool('brightness', { level: Math.max(1, n) }); }
      case 'bright_up': case 'bright_down': return { steps: [['brighter', Math.round(20 * some) * (r.intent === 'bright_up' ? 1 : -1)]] };
      case 'time': return q('what time is it'); case 'date': return q('what day is it'); case 'battery': return q('battery'); case 'status': return q('status'); case 'weather': return q(s.city ? `weather in ${flat(s.city)}` : 'weather');
      case 'timer_set': {
        const label = s.label && flat(s.label) !== 'alarm' ? s.label.replace(/^the /i, '') : undefined, m = s.duration ? minutes(s.duration) : null; if (m && m <= 24 * 60) return tool('timer', { action: 'set', minutes: m, label }, /remind|ping|tell|let me know|alert|notify/.test(t) ? `I will remind you in ${s.duration.toLowerCase()}.` : `${s.duration[0].toUpperCase() + s.duration.slice(1).toLowerCase()}, starting now.`);
        const at = s.clock ? clock(s.clock, { morning: /\bwake|get me up\b/.test(t) }) : null; if (at && /\btomorrow\b/.test(t) && at > new Date().toTimeString().slice(0, 5)) return null;   // that would ring today
        return at ? tool('timer', { action: 'set', at, label: label || (/\bwake|get me up\b/.test(t) ? 'getting up' : undefined) }, `Set for ${at.replace(/^0/, '')}.`) : null;
      }
      case 'timer_cancel': return tool('timer', { action: 'cancel', label: s.label ? s.label.replace(/^the /i, '') : undefined }, 'Cancelled.'); case 'timer_list': return { steps: [['timers']] };
      case 'show_desktop': return q('show desktop'); case 'lock': return q('lock'); case 'sleep': return q('sleep'); case 'restart': return q('restart'); case 'shutdown': return q('shut down');
      case 'thanks': return { steps: [], say: ['My pleasure.', 'Always.', 'You are welcome.'][Math.floor(Math.random() * 3)] }; case 'greet': return q('hello');
    }
    return null;
  }
  return { find, one, windowOf, kind: (n) => KINDS.some((k) => k[0].test(n)) };
};
Object.assign(module.exports, { number, minutes, clock, score, plausible, queryOf });
