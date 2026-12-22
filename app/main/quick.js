'use strict';
// Commands simple enough to do at once, with no AI and no tokens.
// Anything with several steps, or anything unclear, returns null and goes to the brain.
const { flat } = require('./words');
const NUM = { zero: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 50, max: 100, maximum: 100, full: 100 };
const toNum = (s) => { if (s === undefined) return null; if (/^\d+$/.test(s)) return +s; const w = s.trim().split(/[\s-]+/); if (!w.every((x) => x in NUM)) return null; return w.length === 2 && NUM[w[0]] >= 20 && NUM[w[1]] < 10 ? NUM[w[0]] + NUM[w[1]] : w.length === 2 && w[1] === 'hundred' ? 100 : w.length === 1 ? NUM[w[0]] : null; };
const N = '(\\d+|[a-z]+(?:[ -][a-z]+)?)';
const pickOne = (l) => l[Math.floor(Math.random() * l.length)];

module.exports = async function quick(text, { call, tools, cfg, hands, setBrain, notes, timers, renew }) {
  let t = flat(text).replace(/\b(please|for me|right now|now|thanks|thank you|bro|man|sir)\b/g, ' ').replace(/^(can|could|would|will) you\s+/, '').replace(/^(i want you to|i need you to|go ahead and|just)\s+/, '').replace(/^((no|nope|wait|actually|sorry|well|so|and|uh|um|hey) )+(?=\S+ )/, '').replace(/ instead$/, '').replace(/\s+/g, ' ').trim(); let m;
  const run = (n, a) => call(n, a, 'quick'), ok = () => pickOne(['Done.', 'Right away.', 'Very good.']);
  if (!t) return null;
  if (/^(hi|hello|hey|are you there|you there|wake up|yo)$/.test(t)) return `At your service${cfg.get('userName') ? ', ' + cfg.get('userName') : ''}.`;
  if (/^(what time is it|what's the time|whats the time|time|tell me the time|what is the time|che ore sono)$/.test(t)) { const d = new Date(), v = d.toTimeString().slice(0, 5); return { say: `It is ${v.replace(/^0/, '')}.`, number: { value: v, kind: 'time' } }; }
  if (/^(what day is it|what's the date|whats the date|what is the date|what date is it|what's today|what is today)( today)?$/.test(t)) return `It is ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}.`;
  if (/^(how much battery|battery|battery level|what's the battery|how is the battery|how much battery (is|do (i|we) have) left|what is the battery( level)?)( left| at)?$/.test(t)) { const b = await hands.battery(); return b ? { say: `${b.level} percent, ${b.charging ? 'and charging' : 'running on battery'}.`, number: { value: String(b.level), kind: 'battery', level: b.level / 100 } } : 'This computer has no battery. It is plugged in for life.'; }
  if (/^((system |computer |pc )?(status|diagnostics)|run (a )?diagnostics?|how is (the|my) (computer|pc|system)( doing)?|system check|check the system)$/.test(t)) { const s = await run('system_status', {}); return `Processor at ${s.cpu} percent, memory at ${s.memory} percent, ${s.diskFree} gigabytes free on disk${s.battery ? `, battery at ${s.battery.level} percent` : ''}. ${s.cpu > 85 || s.memory > 90 ? 'It is working hard.' : 'All systems are normal.'}`; }
  if ((m = new RegExp(`^(?:set |put |turn )?(?:the )?(?:volume|sound)(?: to| at)? ${N}(?: percent)?$`).exec(t)) && toNum(m[1]) !== null) { const r = Math.min(100, toNum(m[1])); await run('sound', { volume: r }); return `Volume ${r}.`; }
  if ((m = /^(?:turn |make )?(?:(?:the |it )?(?:volume |sound )?(up|down)(?: the (?:volume|sound))?|(?:it )?(louder|quieter|lower))(?: a (?:bit|little))?$/.exec(t))) { await run('sound', { change: m[1] === 'up' || m[2] === 'louder' ? 10 : -10 }); return ok(); }
  if (/^(mute|mute (it|the (sound|volume|computer))|sound off)$/.test(t)) { await run('sound', { mute: true }); return { say: '', quiet: true }; }
  if (/^(unmute|unmute (it|the (sound|volume|computer))|sound on)$/.test(t)) { await run('sound', { mute: false }); return 'Sound is back.'; }
  if (/^(pause|pause (it|the (music|song|video|movie|film))|stop the (music|song|video|movie))$/.test(t)) { await run('sound', { media: 'pause' }); return { say: '', quiet: true }; }
  if (/^(play|resume|continue|unpause|play (it|music|the (music|song|video|movie|film))|resume (it|the (music|song|video)))$/.test(t)) { await run('sound', { media: 'play' }); return { say: '', quiet: true }; }
  if (/^((play )?(the )?next( (song|track|one|video))?|skip( (this|it|this song|the song))?)$/.test(t)) { await run('sound', { media: 'next' }); return { say: '', quiet: true }; }
  if (/^((play )?(the )?(previous|last)( (song|track|one))|go back (a|one) (song|track))$/.test(t)) { await run('sound', { media: 'previous' }); return { say: '', quiet: true }; }
  if ((m = new RegExp(`^(?:set |put )?(?:the )?(?:screen )?brightness(?: to| at)? ${N}(?: percent)?$`).exec(t)) && toNum(m[1]) !== null) { await run('brightness', { level: Math.max(1, toNum(m[1])) }); return ok(); }
  if (/^(lock|lock (it|the (computer|pc|screen)|my (computer|pc|screen)))$/.test(t)) { await run('power', { action: 'lock' }); return 'Locking up.'; }
  if ((m = /^(shut ?down|turn off|power off|restart|reboot|sleep|go to sleep|put (?:it|the computer|the pc) to sleep)(?: (?:the |my )?(?:computer|pc|system))?$/.exec(t))) { const a = /restart|reboot/.test(m[1]) ? 'restart' : /sleep/.test(m[1]) ? 'sleep' : 'shutdown'; await run('power', { action: a }); return a === 'sleep' ? 'Good night.' : a === 'restart' ? 'Restarting. Back in a moment.' : 'Shutting down. Goodbye.'; }
  if (/^(show (me )?the desktop|minimi[sz]e (everything|all( windows)?)|hide everything)$/.test(t)) { await run('window', { action: 'show_desktop' }); return ok(); }
  if ((m = /^(?:set )?(?:a |the )?(?:timer|alarm)(?: for)? (\d+|[a-z]+(?:[ -][a-z]+)?) (second|minute|hour)s?(?: for (.+))?$/.exec(t) || /^(?:set )?(?:a |an )?(\d+|[a-z]+(?:[ -][a-z]+)?)[ -](second|minute|hour)s? timer(?: for (.+))?$/.exec(t)) && toNum(m[1]) !== null) { const n = toNum(m[1]); await run('timer', { action: 'set', minutes: n * { second: 1 / 60, minute: 1, hour: 60 }[m[2]], label: m[3] }); return `${n} ${m[2]}${n === 1 ? '' : 's'}, starting now.`; }
  if (/^(cancel|stop) (the |my |all )?(timer|timers|alarm|alarms)$/.test(t)) { await run('timer', { action: 'cancel' }); return 'Cancelled.'; }
  if ((m = /^(?:what's|whats|what is|how's|how is) the weather(?: like)?(?: today)?(?: in (.+))?$/.exec(t) || /^weather(?: in (.+))?$/.exec(t))) { if (!m[1] && !cfg.get('city')) return 'Which city are you in? Tell me once and I will remember it. You can say, for example, I live in Milan.'; const w = await run('weather', m[1] ? { city: m[1] } : {}); return w.spoken; }
  if ((m = /^(?:i live in|my city is|i am in|i'm in) ([\p{L} .'-]{2,40})$/u.exec(t))) { const w = await run('weather', { city: m[1] }).catch(() => null); if (!w) return null; cfg.set({ city: w.city }); return `Noted, ${w.city}. ${w.spoken}`; }
  if ((m = /^(?:switch|change|go)(?: over)? to (claude|chat ?gpt|muse|meta(?:'s)? muse)$/.exec(t) || /^use (claude|chat ?gpt|muse) (?:as (?:the|your) brain|instead|from now on)$/.exec(t))) return setBrain(/claude/.test(m[1]) ? 'claude' : /gpt/.test(m[1]) ? 'chatgpt' : 'muse');
  if ((m = /^(?:be |get |go |switch to |use )?(?:the )?(smarter|smart|quicker|quick|faster|fast)(?: mode| one| brain)?$/.exec(t))) { const p = /smart/.test(m[1]) ? 'smart' : 'quick'; cfg.set({ pace: p }); renew(); return p === 'smart' ? 'I will take a little longer and think harder.' : 'Quick it is.'; }
  if ((m = /^remember (?:that )?(.{4,})$/.exec(t))) { const raw = /remember (?:that )?(.+)$/i.exec(text)?.[1] || m[1]; notes.remember(raw.replace(/[.\s]+$/, '')); return 'I will remember that.'; }
  // Opening, closing and searching. "and", "then" and commas mean several steps.
  const several = /\b(and|then|after|e poi|poi)\b|,/.test(text.toLowerCase().replace(/^[^,]{0,8},/, ''));
  if (!several) {
    if ((m = /^(?:search|look up|google|search for|search the web for|search google for)(?: for)? (.+?)(?: on (youtube|spotify|netflix|google|amazon|reddit|wikipedia|youtube music|prime video|soundcloud|twitch|github|tiktok|maps|google maps))?$/.exec(t))) { const s = m[2] || 'google'; await run('open_app', { name: s === 'maps' ? 'google maps' : s, query: m[1] }); return pickOne(['Searching.', 'Looking.']); }
    if ((m = /^(?:open|launch|start|run|bring up|go to|apri)(?: up)? (?:the |my )?(.+?)(?: app| website| page)?$/.exec(t)) && m[1].split(' ').length <= 4) {
      const n = m[1]; if (/^(downloads|documents|desktop|pictures|music folder|videos)( folder)?$/.test(n)) { await run('open_file', { path: n.split(' ')[0] }); return ok(); }
      if (/^[a-z0-9-]+( dot |\.)(com|it|org|net|io|ai|dev)$/.test(n) || /\.\w{2,}$/.test(text.trim().replace(/[.!?]$/, '').split(' ').pop())) { const u = text.trim().replace(/[.!?]$/, '').split(' ').pop().toLowerCase(); await run('open_website', { url: /\./.test(u) ? u : n.replace(' dot ', '.') }); return ok(); }
      try { await run('open_app', { name: n }); return pickOne(['Opening it.', 'Right away.', 'There you go.']); } catch { return null; }
    }
    if ((m = /^(?:close|quit|exit|chiudi) (?:the |my )?(.+?)(?: app| window)?$/.exec(t)) && m[1].split(' ').length <= 3 && !/^(everything|all|all windows|tab|tabs)$/.test(m[1])) { try { await run('window', { action: 'close', name: /^(it|this|that)$/.test(m[1]) ? '' : m[1] }); return 'Closed.'; } catch { return null; } }
  }
  return null;
};
