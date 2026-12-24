'use strict';
// What you say while you work on the screen: "open Spotify on the web player and play a song", "click Search", "write
// hello and press enter", "scroll down", "new tab". It is read here with plain rules and done at once, without any AI.
// Anything he is not sure about returns null and goes on to his own brain, and then to the big one.
const { flat } = require('./words'), { rule } = require('../mind/computer');

const BROWSER = '(?:google )?chrome|(?:microsoft )?edge|firefox|brave|opera|safari', WEB = `web ?(?:player|layer|played|page|app|site|version|browser)|website|web|browser|internet|${BROWSER}`;
const OPEN = '(?:open|launch|start|go to|bring up|show me|run|load|apri)(?: up)?', THE = "(?:(?:the|my|a|its|it's|your) )?", BY = '(?:on|in|with|using|via|from|through|as|inside)';
const re = (s) => new RegExp(s, 'i');
const NOT_MUSIC = /\b(games?|chess|cards|match|rounds?|level|hide and seek|poker|football|role|part|dead|trick)\b/i, MUSIC = /\b(songs?|music|playlists?|albums?|tracks?|radio|podcasts?|video|movie|film|episode)\b/i;
const NEXT = /^(?:the )?(?:next|previous|last|first|same)(?: (?:song|track|one|video|episode))?$/i, // These mean something only to someone who remembers: that is for his brain.
  VAGUE_SONG = /^(?:the |that |this |those )?(?:one|ones|other|others)\b|\b(?:before|earlier|yesterday|last time|last night|this morning|you know|i (?:like|love|heard|told|said|mean)|we (?:heard|played)|favou?rites?|usual|same)\b/i, JUST = /^(?:it|this|that|again|the (?:song|video|movie|film)|(?:it|that) again)$/i;
const KEYS = [
  [/^(?:open )?(?:a |another )?new tab$/, 'ctrl+t', 'Open a new tab'], [/^close (?:the |this |that |my )?(?:current )?tab$/, 'ctrl+w', 'Close this tab'], [/^(?:reopen|restore|bring back) (?:the |that |my )?(?:last |closed )*tab$/, 'ctrl+shift+t', 'Bring the last tab back'],
  [/^(?:go to )?(?:the )?next tab$|^switch tabs?$/, 'ctrl+tab', 'Next tab'], [/^(?:go to )?(?:the )?(?:previous|last) tab$/, 'ctrl+shift+tab', 'Previous tab'], [/^go back(?: (?:one|a) page)?$|^(?:the )?(?:previous|last) page$|^back$/, 'alt+left', 'Go back'], [/^go forward$|^(?:the )?next page$/, 'alt+right', 'Go forward'],
  [/^(?:refresh|reload)(?: (?:it|this|the page|this page|the site))?$/, 'f5', 'Load the page again'], [/^copy(?: (?:it|this|that))?$/, 'ctrl+c', 'Copy'], [/^paste(?: (?:it|this|that|it here|here))?$/, 'ctrl+v', 'Paste'], [/^cut(?: (?:it|this|that))?$/, 'ctrl+x', 'Cut'], [/^select (?:all|everything)$/, 'ctrl+a', 'Select everything'],
  [/^undo(?: (?:it|this|that))?$/, 'ctrl+z', 'Undo'], [/^redo(?: (?:it|this|that))?$/, 'ctrl+y', 'Redo'], [/^save (?:it|this|this file|the file|the document)$/, 'ctrl+s', 'Save'], [/^zoom in$/, 'ctrl+=', 'Zoom in'], [/^zoom out$/, 'ctrl+-', 'Zoom out'], [/^(?:go )?full ?screen$|^(?:leave|exit) full ?screen$/, 'f11', 'Full screen'],
  [/^switch (?:window|windows|app|apps|program)$/, 'alt+tab', 'Next window'], [/^(?:scroll|go) (?:all the way )?(?:up )?to the (?:top|start|beginning)$|^(?:scroll|go) all the way up$/, 'ctrl+home', 'Go to the top'], [/^(?:scroll|go) (?:all the way )?(?:down )?to the (?:bottom|end)$|^(?:scroll|go) all the way down$/, 'ctrl+end', 'Go to the end'],
];
const KEY = { enter: 'enter', return: 'enter', escape: 'esc', esc: 'esc', space: 'space', spacebar: 'space', 'space bar': 'space', tab: 'tab', backspace: 'backspace', delete: 'delete', up: 'up', down: 'down', left: 'left', right: 'right', 'arrow up': 'up', 'arrow down': 'down', 'up arrow': 'up', 'down arrow': 'down', 'left arrow': 'left', 'right arrow': 'right', 'page up': 'pageup', 'page down': 'pagedown', home: 'home', end: 'end', control: 'ctrl', ctrl: 'ctrl', alt: 'alt', shift: 'shift', windows: 'win', 'windows key': 'win' };
/** "control c", "alt and f4", "enter" as keys, or null. */
function keys(s) {
  const t = flat(s).replace(/^(the|on) /, '').replace(/ (key|keys|button|together)$/, '').replace(/ (plus|and) /g, ' '); if (KEY[t]) return KEY[t]; if (/^f([1-9]|1[0-2])$/.test(t.replace(' ', ''))) return t.replace(' ', '');
  const w = t.split(' '), mod = []; while (w.length > 1 && ['ctrl', 'control', 'alt', 'shift', 'windows'].includes(w[0])) mod.push(KEY[w.shift()]); const last = w.join(' '), k = KEY[last] || (/^([a-z0-9]|f\d{1,2})$/.test(last) ? last : null); return mod.length && k ? [...mod, k].join('+') : null;
}
const tidy = (s) => String(s).trim().replace(/[.!?,;:\s]+$/, '').replace(/^(?:(?:please|okay|ok|so|now|and|then|hey|well|yes|yeah|no|uh|um|just|also)[, ]+)+/i, '').replace(/^(?:can|could|would|will) you (?:please )?/i, '').replace(/^(?:i want you to|i need you to|i want to|i would like to|i'd like to|go ahead and|let's|try to) /i, '').replace(/(?:,? (?:please|for me|right now|now|thanks|thank you|bro|man|sir))+$/i, '').trim();

/** Where to play it: "on YouTube", "on the web player", "in the Spotify app". Takes those words off the end. */
function whereTo(s, service) {
  const out = {}; for (let i = 0; i < 3; i++) {
    let m;
    if ((m = re(`^(.*?)(?:^| )${BY} ${THE}(?:${WEB})$`).exec(s))) { out.web = true; s = m[1]; } else if ((m = /^(.*?)(?:^| )(?:on|in|with|using|from) (?:the |my )?app$/i.exec(s))) { out.web = false; s = m[1]; } else if ((m = /^(.*?) (?:on |in |over )?there$/i.exec(s))) s = m[1];
    else if ((m = re(`^(.*?)(?:^| )${BY} ${THE}(.+?)( web ?(?:player|app|site|page|version)?| website| app)?$`).exec(s)) && service(m[2])) { out.where = service(m[2]).name; if (m[3]) out.web = !/^ app$/i.test(m[3]); s = m[1]; } else break;
  } return { ...out, rest: s.trim() };
}

function play(s, service) {
  const m = /^(play|put on|start playing|listen to|play me)\s+(.+)$/i.exec(s); if (!m) return null; let body = m[2].replace(/,\s*/g, ' ').replace(/^me /i, ''); if (NEXT.test(body) || JUST.test(body) || /^(?:the )?music$/i.test(body) && !/^some/i.test(body)) return null;
  const w = whereTo(` ${body}`.trimStart(), service); let what = w.rest; const put = /^put on$/i.test(m[1]);
  if (NOT_MUSIC.test(what) && !w.where) return null; if (put && !w.where && w.web === undefined && !MUSIC.test(what)) return null;
  if (JUST.test(what) && (w.where || w.web !== undefined)) what = ''; if (NEXT.test(what) || VAGUE_SONG.test(what)) return null;
  const only = service(what.replace(/ (?:web ?player|app|website)$/i, '')); if (only && !w.where && flat(only.name) === flat(what.replace(/ (?:web ?player|app|website)$/i, ''))) return { steps: [['play', { what: '', where: only.name, ...(/web/i.test(what) ? { web: true } : / app$/i.test(what) ? { web: false } : {}) }]] };
  let kind; what = what.replace(/^(?:a|an|any|some|the|my|one)?\s*(?:good |nice |random )?(?:songs?|music|tracks?|tunes?|something|anything|videos?)$/i, '').replace(/^(?:a|an|some|any|the|me)?\s*(?:songs?|music|tracks?|something|videos?) (?:by|from|called|named) /i, '').replace(/^(?:the )?(?:song|track|video) /i, '').replace(/^(?:a|an|the|my)?\s*(album|playlist) (?:called |named |by |of )?/i, (_, k) => { kind = k.toLowerCase(); return ''; }).replace(/^(?:a|some) (?=\w+)/i, '').trim();
  const args = { what, ...(w.where ? { where: w.where } : {}), ...(w.web !== undefined ? { web: w.web } : {}), ...(kind ? { kind } : {}) }; return { steps: [['play', args]] };
}

const COMPOSE = /\b(e-?mails?|messages?|letters?|essay|story|poem|post|report|notes?|code|script|program|reply|answer|list|article|summary|speech|website|page|caption|review|song|joke)\b/i, VAGUE = /^(?:me|us|him|her|them|a|an|the|some|my|your|his|about|to|it|this|that|in|on|something|another|up|for|\d+ (?:words|lines|sentences))\b/i;
function write(s) {
  let m, enter = false; if (/\bpass ?(?:word|code)\b/i.test(s)) return null;
  const end = /^(.*?)(?:,)?\s+(?:and |then |and then )+(?:press|hit|push) (?:the )?enter(?: key)?$/i.exec(s); if (end) { enter = true; s = end[1]; } const send = !enter && /^(.*?)(?:,)?\s+(?:and |then |and then )+send(?: it| that| the message)?$/i.exec(s); if (send) { enter = true; s = send[1]; }
  const go = (field, text) => ({ steps: [['write_in', { ...(field ? { field } : {}), text: text.replace(/^["\u201c'\u2018](.+)["\u201d'\u2019]$/, '$1'), ...(enter ? { enter: true } : {}), what: send ? 'Send this message' : field ? `Write in ${field}` : 'Write this' }]], quiet: true });
  if ((m = /^(?:type|write|put|enter)\s+(.+?)\s+(?:in|into|in to|on)\s+(?:the |my )?(.{2,30}?)\s*(?:field|box|bar|input)$/i.exec(s))) return go(m[2].trim(), m[1]);
  if ((m = /^(?:in|into) (?:the |my )?(.{2,30}?)\s*(?:field|box|bar)[, ]+(?:type|write|put|enter)\s+(.+)$/i.exec(s))) return go(m[1].trim(), m[2]);
  if ((m = /^(?:type|dictate)(?: in| out| down)?[:,]?\s+(.+)$/i.exec(s))) return go('', m[1]);
  if ((m = /^write(?: down)?[:,]?\s+(.+)$/i.exec(s)) && (/^["\u201c'\u2018]/.test(m[1]) || (!VAGUE.test(m[1]) && !COMPOSE.test(m[1])))) return go('', m[1]);
  if ((m = /^(?:search|look)(?: for| up)?\s+(.+?)\s+(?:here|on this (?:page|site|website)|in here)$/i.exec(s))) { enter = true; return go('search', m[1]); }
  return null;
}

function one(raw, service, part, on) {
  const s = tidy(raw), t = flat(s); let m; if (!t) return null;
  // Opening something in the browser instead of its program.
  if ((m = re(`^${OPEN} (.+?)(?: ${BY} ${THE}(?:${WEB})| web ?(?:player|layer|app|site|page|version)| website| web| online)$`).exec(s)) || (m = re(`^${OPEN} ${THE}web ?(?:version|player|app|site|page) (?:of|for) (.+)$`).exec(s))) { const x = service(m[1].replace(/^(?:the|my) /i, '')); if (x) return { steps: [['open_app', { name: x.name, web: true }]], opens: x.name }; }
  if ((m = re(`^${OPEN} (?:the |my )?(.+?) ${BY} (?:the |its |my )?app$|^${OPEN} the (.+?) app$`).exec(s))) { const x = service(m[1] || m[2]); if (x?.app) return { steps: [['open_app', { name: x.name, web: false }]], opens: x.name }; }
  const c = on && rule(s, on); if (c) return c;
  if (part && (m = re(`^${OPEN} ${THE}(.+)$`).exec(s))) { const x = service(m[1]); return x ? { steps: [['open_app', { name: x.name }]], opens: x.name } : null; }
  const p = play(s, service); if (p) return p;
  for (const [k, keysOf, what] of KEYS) if (k.test(t)) return { steps: [['press_keys', { keys: keysOf, what }]], quiet: true };
  if ((m = /^(?:scroll|page) (down|up)(?: (a bit|a little|a little bit|a lot|more|further|some more))?$/.exec(t)) || (m = /^go (down|up)(?: (a bit|a little|a lot|more|further))?$/.exec(t))) return { steps: [['scroll', { steps: (/bit|little/.test(m[2] || '') ? 3 : /lot/.test(m[2] || '') ? 14 : 7) * (m[1] === 'up' ? -1 : 1) }]], quiet: true };
  if ((m = /^(?:press|hit|push) (.+)$/.exec(t))) { const k = keys(m[1]); if (k) return { steps: [['press_keys', { keys: k, what: `Press ${m[1].replace(/^the /, '')}` }]], quiet: true }; }
  if (/^(?:left )?click(?: (?:here|it|there|now))?$/.test(t)) return { steps: [['click_on', { what: '' }]], quiet: true }; if ((m = /^(right|double) ?click(?: (?:here|it|there))?$/.exec(t))) return { steps: [['click_on', { what: '', ...(m[1] === 'right' ? { button: 'right' } : { double: true }) }]], quiet: true };
  if ((m = /^(?:(left|right|double)[ -]?)?(?:click|tap)(?: on)?(?: the| my)? (.+)$/i.exec(s)) || (m = /^()(?:press|hit|push)(?: on)?(?: the)? (.+? (?:button|link|tab|icon))$/i.exec(s))) { const what = m[2].replace(/ (?:button|link|icon)$/i, ''), side = (m[1] || '').toLowerCase(); return what.split(/\s+/).length > 9 ? null : { steps: [['click_on', { what, ...(side === 'right' ? { button: 'right' } : side === 'double' ? { double: true } : {}) }]], quiet: true }; }
  return write(s);
}

const SPLIT = /\s*,?\s+(?:and then|then|and also|and)\s+|\s*,\s+/i;
/** service: finds a site or subscription by its name. on: the hands, so that he takes the shortcuts of this computer. Returns { steps, ... } or null. */
module.exports = function hand(text, service, on) {
  const s = tidy(text); if (!s || s.length > 400) return null; if (/^(?:type|dictate|write)\b/i.test(s)) return write(s);
  const parts = s.split(SPLIT).filter(Boolean); if (parts.length > 1 && parts.length <= 5) {
    const l = []; for (let i = 0; i < parts.length; i++) { const said = /^(?:type|dictate|write)\b/i.test(parts[i]) ? parts.slice(i).join(' and ') : parts[i], x = one(said, service, true, on); if (!x) { l.length = 0; break; } l.push(x); if (said !== parts[i]) break; }   // what you dictate may contain "and"
    if (l.length) {
      // "Open Spotify on the web player and play a song" is one thing: playing it there.
      const steps = l.flatMap((x) => x.steps); for (let i = 0; i + 1 < steps.length; i++) { const [a, x] = steps[i], [b, y] = steps[i + 1]; if (a === 'open_app' && b === 'play' && (!y.where || y.where === x.name)) steps.splice(i, 2, ['play', { ...y, where: x.name, ...(y.web ?? x.web) !== undefined ? { web: y.web ?? x.web } : {} }]); }
      return { steps, several: steps.length > 1, quiet: l.every((x) => x.quiet) };
    }
  }
  return one(s, service, false, on);
};
Object.assign(module.exports, { keys });
