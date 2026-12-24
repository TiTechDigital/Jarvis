'use strict';
// The language he hears, speaks and shows. One for the whole program: everything asks here.
const { translator } = require('./tr'), { flat } = require('./flat');
const NAMES = { en: 'English', it: 'Italiano', sq: 'Shqip' }, IN_ENGLISH = { en: 'English', it: 'Italian', sq: 'Albanian' };
const LOCALE = { en: 'en-GB', it: 'it-IT', sq: 'sq-AL' }, made = {};
let code = 'en';

const load = (c) => made[c] || (made[c] = (() => { const l = require(`./${c}.js`), text = require(`./${c}.json`); return { ...l, text, tr: translator(text, l.words, l.fixes, l.more) }; })());
const now = () => (code === 'en' ? null : load(code));
const known = (c) => Object.hasOwn(NAMES, c);
const use = (c) => { code = known(c) ? c : 'en'; return code; };
/** The language of the computer, if he speaks it. */
const guess = (locale) => { const c = String(locale || '').toLowerCase().split(/[-_]/)[0]; return known(c) ? c : 'en'; };
/** What an AI is told whose words the owner reads or hears: which of them have to be in his language. Empty in English. */
const want = (what) => (code === 'en' ? '' : `The owner speaks ${IN_ENGLISH[code]}: ${what} in natural, everyday ${IN_ENGLISH[code]}.`);
const tr = (s) => { const l = now(); return l ? l.tr(s) : s; };

/** Your words, as the English command he knows. Null when it is nothing simple: then the big brain reads it as you said it.
 *  Names, searches and notes inside keep their own spelling, because the pattern is matched on plain letters but cut out of your sentence. */
function hear(text) {
  const l = now(); if (!l) return null; const words = [...String(text).matchAll(/[\p{L}\p{N}'’]+(?:[.:][\p{L}\p{N}]+)*/gu)], plain = []; let s = '';
  for (const w of words) { const f = flat(w[0].replace(/’/g, "'")); if (!f) continue; plain.push({ from: s.length + (s ? 1 : 0), w }); s += (s ? ' ' : '') + f; } if (!s) return null;
  let skip = 0; for (let m; (m = l.polite.exec(s.slice(skip))) && m[0];) skip += m[0].length; let end = s.length; const tail = l.politeEnd.exec(s.slice(skip)); if (tail) end = skip + tail.index; const body = s.slice(skip, end); if (!body) return null;
  const cut = (a, b) => { const i = plain.findLastIndex((p) => p.from <= a), j = plain.findLastIndex((p) => p.from < b); return i < 0 || j < i ? '' : text.slice(plain[i].w.index, plain[j].w.index + plain[j].w[0].length); };
  for (const [re, to] of l.hear) {
    const m = (re.d ||= new RegExp(re.source, re.flags.replace('d', '') + 'd')).exec(body); if (!m) continue;
    // A part that begins inside a word, as in "l'app", comes in plain letters.
    const args = m.slice(1).map((x, i) => { if (x === undefined) return ''; const [a, b] = m.indices[i + 1]; return (a === 0 || body[a - 1] === ' ') ? cut(a + skip, b + skip) || x : x; });
    const r = typeof to === 'function' ? to(...args) : to.replace(/\$(\d)/g, (_, i) => args[i - 1] || ''); if (r) return r.replace(/\s+/g, ' ').trim();
  }
  return null;
}
/** What the Albanian hearing wrote down, set right when it clearly is one of the sentences people say to him: "fiktritat" is "fik dritat".
 *  strict: only when hardly a sound is off, for places where people talk about all sorts of things. */
let near = null; const FREE = /^(?:play|search for|type|remember that|note) /;   // "vendos një kombatës": with a free end nearly everything fits, so the closest sentence is asked as well
function heard(text, strict) {
  if (code !== 'sq' || !text || wish(text)) return text; const is = hear(text); if (is && !FREE.test(is)) return text;
  near ||= require('./near').nearest(require('./sq-says'), (x) => wish(x) || hear(x) || x); const f = near(text); return f && f.far <= (strict ? 0.12 : is ? 0.2 : 1) ? f.text : text;
}
/** A single "jo", as the Albanian hearing writes it: "tior", "gjo". A no may be guessed, a yes only when it is clear. */
const tiny = (text) => { if (code !== 'sq') return null; const t = flat(String(text)).replace(/[^a-z]/g, ''); return /^i?[tdg]?[ijy]+o[hru]?e?n?$/.test(t) ? false : /^(?:p|pu|bo)$/.test(t) ? true : null; };
/** "Costruisci un sito per la mia pizzeria": something whole to be built, as a mission. */
const big = (text) => !!now()?.big?.test(flat(String(text)));
/** "Speak Italian", said in any of his languages. */
const WISH = { it: 'italian|italiano|italisht|italian language|in italiano', en: 'english|inglese|anglisht|in inglese', sq: 'albanian|albanese|shqip|in albanese' };
function wish(text) {
  const t = flat(String(text)).replace(/\b(please|per favore|te lutem|jarvis|now|adesso|ora|tani|with me|con me|me mua)\b/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [c, w] of Object.entries(WISH)) if (new RegExp(`^(?:(?:can|could|will) you )?(?:speak|talk|switch to|change to|use|answer(?: me)?(?: in)?|(?:set|change)(?: the| your)? language to|parla(?:mi)?|puoi parlare|rispondi(?:mi)?|passa a(?:ll')?|usa l'|cambia(?: la)? lingua in|fol|flit|a mund te flasesh|pergjigju|kalo ne|perdor|ndrysho gjuhen ne) ?(?:in |ne )?(?:${w})(?: language)?$`).test(t)) return c;
  return null;
}
module.exports = { NAMES, IN_ENGLISH, LOCALE, use, now, want, tr, hear, heard, tiny, big, wish, guess, known, get code() { return code; }, get locale() { return LOCALE[code]; }, window: () => ({ code, locale: LOCALE[code], text: now()?.text || null, words: now()?.words || null, fixes: now()?.fixes || null, more: now()?.more || null }) };
