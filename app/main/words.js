'use strict';
// Small language helpers: his name, yes and no, clean speech, sentence splitting.

const { flat } = require('../lang/flat'), lang = require('../lang'), talk = () => lang.now()?.talk;   // talk: how people say yes, no and stop in his language now

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const ALIASES = { jarvis: ['jarvis', 'jervis', 'jarvi', 'jarves', 'jarviz', 'jarvus', 'jarvas', 'javis', 'jarvish', 'charvis', 'giarvis', 'yarvis', 'garvis', 'jarfis', 'jarbis', 'djarvis', 'travis', 'tijarvis', 'tyjarvis', 'tjarvis', 'teejarvis', 'taijarvis', 'جارفيس'] };

// How "Jarvis" comes out in other accents: Jarviz, Javis, Charvis, Jean Vis, Giarvis, Yarvis, Jovis...
const SOUNDS = /^(d?j|gi?|ch|zh|dz|y)(e?a|o|e)+[rnhw]*[vbf]+[iey]+(s|z|st|x|ce|sh|se|ss)[eity]*$/;
// Only the first sound came out wrong: Warvis, Harvis, Barvis, Arvis. No everyday word ends like that.
const ENDS = /^[a-z]{0,2}arvi[sz]h?$/;
const NOT_HIM = new Set(['gave', 'gives', 'javascript', 'chaves', 'chavez', 'joe', 'java', 'charles', 'charlie', 'james', 'john', 'george']);
const LEAD = new Set(['hey', 'hay', 'hei', 'hi', 'he', 'a', 'ah', 'eh', 'e', 'ok', 'okay', 'yo', 'hello', 'oi', 'so', 'and', 'uh', 'um', 'please', 'good', 'morning', 'evening', 'afternoon', 'night', 'ehi', 'ciao', 'bro', 'yes', 'no', 'but', 'listen', 'wait']);
// The product is called TiJarvis, and people say that too. Written down it becomes "Ty Jarvis", "T. Jarvis" or "Thai Jarvis".
const TI = /^(ti|ty|tie|tye|tai|thai|tee|tea|t|ti's|dee|di|dy)$/;
function isName(word, name, taught = []) {
  const want = flat(name), w = flat(word).replace(/'s$/, '').replace(/[ ']/g, ''); if (!w || NOT_HIM.has(w)) return false;
  if ((ALIASES[want] || [want]).includes(w) || taught.some((t) => t.replace(/ /g, '') === w)) return true;
  if (want === 'jarvis' && (ENDS.test(w) || SOUNDS.test(w) || SOUNDS.test(flat(word).replace(/[ ']/g, '')))) return true;
  return want.length >= 5 && Math.abs(w.length - want.length) <= 1 && w[0] === want[0] && distance(w, want) <= 1;
}
/** Finds his name in a sentence. Returns null, or what was said around it. */
function findWake(text, name, taught = []) {
  const tokens = [...text.matchAll(/[\p{L}\p{N}']+/gu)];
  for (let i = 0; i < tokens.length; i++) for (let n = Math.min(3, tokens.length - i); n >= 1; n--) {
    const part = tokens.slice(i, i + n), word = part.map((t) => t[0]).join(n > 1 ? ' ' : '');
    // Several words only count when none of them is his name already, as in "Jean Vis" or a taught "jar of this".
    if (n > 1 && (part.some((t) => isName(t[0], name)) || !(taught.includes(flat(word)) || (n === 2 && i <= 1 && part[1][0].length <= 4 && SOUNDS.test(flat(word).replace(/ /g, '')) && flat(name) === 'jarvis')))) continue;
    if (n === 1 && !isName(word, name, taught)) continue;
    // Counts as calling him at the start ("hey Jarvis, ...") or at the very end ("..., Jarvis").
    const last = part[n - 1], before = text.slice(0, tokens[i > 0 && flat(name) === 'jarvis' && TI.test(flat(tokens[i - 1][0])) ? i - 1 : i].index), after = text.slice(last.index + last[0].length), lead = flat(before).split(' ').filter(Boolean), L = talk();
    if (i <= 4 && lead.every((x) => LEAD.has(x) || L?.lead.includes(x))) { const g = /good (morning|afternoon|evening|night)/.exec(flat(before)) || L?.greet.exec(flat(before)); return { said: ((g ? g[0] + ' ' : '') + after.replace(/^['\s,.!?;:]+(s\b)?\s*/, '')).trim() }; }
    if (i + n === tokens.length && i > 0) return { said: before.replace(/[\s,.!?;:]+$/, '').trim() };
  }
  return null;
}
/** The name detector can be fooled by "harvest" or "marvellous". The words then show nothing like his name. */
function couldBeName(text) { const t = flat(text).split(' ').filter((w) => !LEAD.has(w)).slice(0, 2); return !t.length || t.some((w) => w.length > 2 && !NOT_HIM.has(w) && !/^(just|yesterday|yellow|young|your|you|gmail|google|good|game|check|change|chat|choose|children|general|june|july|january)/.test(w) && /^(d?j|gi|ga|ge|ch|zh|y|dz)/.test(w)); }
/** The name detector heard him being called, but the words came out garbled: drop what stands where his name was. */
function dropName(text) { const t = [...text.matchAll(/[\p{L}\p{N}']+/gu)]; let i = 0; while (i < t.length && i < 2 && (LEAD.has(flat(t[i][0])) || (i + 1 < t.length && TI.test(flat(t[i][0])) && /^(d?j|gi|ga|ch|zh|y|dz)/.test(flat(t[i + 1][0]))))) i++; if (t.length <= i + 1 && t.length <= 2) return ''; return text.slice(t[i] ? t[i].index + t[i][0].length : 0).replace(/^[\s,.!?;:]+/, '').trim(); }

/** Puts names you gave him, and apps you have, back where a similar-sounding word came out. */
const squash = (w) => flat(w).replace(/[ ']/g, '').replace(/ph/g, 'f').replace(/ck|q|c(?![eihy])/g, 'k').replace(/[yi]e?s?$/, 'i').replace(/(.)\1/g, '$1');
const alike = (a, b) => { a = squash(a); b = squash(b); const n = Math.max(a.length, b.length); return n < 3 ? 0 : 1 - distance(a, b) / n; };
/** "Jarvis, open Spotify" is often heard as "Jarvis opened Spotify", because the two sound the same. Nobody tells him what was opened, so it is a request. */
const TOLD = { opened: 'open', opens: 'open', played: 'play', plays: 'play', closed: 'close', closes: 'close', clicked: 'click', typed: 'type', pressed: 'press', paused: 'pause', started: 'start', launched: 'launch', searched: 'search', showed: 'show', turned: 'turn', scrolled: 'scroll', switched: 'switch', created: 'create', wrote: 'write' };
const WISH = new Set(Object.values(TOLD)), told = (lead) => new RegExp(`(${lead})(${Object.keys(TOLD).join('|')})(?= +(?!of\\b|by\\b|captions?\\b|with\\b)[\\p{L}\\p{N}"'])`, 'giu'), FIRST = told('^\\s*(?:(?:and|then|now|please|so)[, ]+)*'), NEXT = told('\\b(?:and|then)(?: then)? ');
const wish = (m, a, v) => { const w = TOLD[v.toLowerCase()]; return a + (/^\p{Lu}/u.test(v) ? w[0].toUpperCase() + w.slice(1) : w); };
function asWish(text) { const t = text.replace(FIRST, wish); return WISH.has(flat(t).replace(/^(?:(?:and|then|now|please|so) )*/, '').split(' ')[0]) ? t.replace(NEXT, wish) : t; }
function fixWords(text, vocab) {
  if (!vocab.length) return text; let out = text;
  for (const v of vocab) {
    const size = flat(v).split(' ').length, tokens = [...out.matchAll(/[\p{L}\p{N}']+/gu)]; let best = null;
    for (let i = 0; i < tokens.length; i++) for (let n = Math.max(1, size - 1); n <= size + (v.length > 9 ? 2 : 1) && i + n <= tokens.length; n++) { const a = tokens[i], b = tokens[i + n - 1], part = out.slice(a.index, b.index + b[0].length); if (flat(part) === flat(v)) { best = null; i = 1e9; break; } const k = alike(part, v); if (k >= (squash(v).length < 6 ? 0.8 : 0.74) && (!best || k > best.k)) best = { k, from: a.index, to: b.index + b[0].length }; }
    if (best) out = out.slice(0, best.from) + v + out.slice(best.to);
  }
  return out;
}

function yesNo(text) {
  const t = flat(text), L = talk(); if (L) return L.no.test(t) ? false : L.yes.test(t) ? true : null;
  if (/\b(no|nope|nah|don't|dont|do not|stop|cancel|never mind|nevermind|wait|negative|annulla|la)\b/.test(t)) return false;
  if (/\b(yes|yeah|yep|yup|sure|ok|okay|go ahead|do it|please do|confirm|affirmative|correct|absolutely|of course|si|certo|vai|na'am|aiwa|proceed|approved?)\b/.test(t)) return true;
  return null;
}
/** "Auto accept" and "stop auto accept": may he answer Claude's questions about coding for you? Null when it is about something else. */
function autoAccept(text) {
  const t = flat(lang.hear(text) ?? text).replace(/\b(please|from now on|now|jarvis|then|just|always do that)\b/g, ' ').replace(/^(?:can|could|will|would) you\s+/, '').replace(/^(?:i want you to|you can|you may|you should)\s+/, '').replace(/\s+/g, ' ').trim();
  const what = "(?: (?:everything|all|it|them|that|this|all of (?:it|them|that)|commands?|questions?|permissions?|requests?|mode|coding|code|powershell|the|his|its|claude'?s?|when|he|asks?|for|from|and|of|things|it's|for me))*";
  if (new RegExp(`^(?:(?:stop|turn off|switch off|disable|no|no more|end|don'?t|do not|never) (?:the )?(?:auto(?:matic(?:ally)?)? ?-?(?:accept(?:ing)?|allow(?:ing)?|approv(?:e|ing)|yes))${what}|auto ?accept${what} off|ask me (?:first )?again(?: before.*)?|ask first again)$`).test(t)) return false;
  return new RegExp(`^(?:(?:yes|yeah|ok|okay|sure) )?(?:and )?(?:(?:turn on|switch on|enable|use|start) (?:the )?)?(?:auto(?:matic(?:ally)?)? ?-?(?:accept|allow|approve|say yes)|always (?:accept|allow|approve|say yes)|(?:accept|allow|approve) (?:everything|all)|(?:say )?yes to (?:everything|all))${what}(?: on)?$`).test(t) ? true : null;
}
/** "You have full control", "do everything without asking me", and "ask me again". Null when it is about something else. */
function fullControl(text) {
  const t = flat(lang.hear(text) ?? text).replace(/\b(please|from now on|now|jarvis|then|just|completely|really|okay|ok|and|also)\b/g, ' ').replace(/\s+/g, ' ').trim(), all = "(?:everything|anything|all(?: of it)?|every ?(?:single )?thing|(?:this|my|the) (?:pc|computer|laptop))";
  if (new RegExp(`^(?:(?:stop|end|turn off|switch off|disable|no more|no|take back|cancel) (?:the |my |your )?(?:full|complete|total) (?:control|access)(?: mode)?|(?:full|complete|total) (?:control|access) off|(?:start )?ask(?:ing)? me (?:again|first|before ${all})(?: (?:again|first))?)$`).test(t)) return false;
  return new RegExp(`^(?:(?:(?:you (?:can |may )?(?:have|get)|i (?:give|grant|allow) you|take|turn on|switch on|enable|activate) (?:the )?)?(?:full|complete|total) (?:control|access)(?: mode)?(?: (?:on|over|of|for|to|with) ${all})?(?: on)?|(?:(?:you have|you get|i give you|take) )?free hands? (?:on|over|with|for|in) ${all}|(?:you (?:can|may|should) |i want you to )?do ${all} without asking(?: me)?(?: (?:first|again|for permission|anything|questions))?|(?:you )?(?:never|don'?t|do not) (?:have to |need to )?ask(?: me)? (?:(?:again|anymore|any more|first|for (?:permission|anything|everything|a yes)|about ${all}|before ${all}) ?)+|(?:stop|no more) asking(?: me)?(?: (?:for (?:permission|everything|anything|a yes)|about ${all}|before ${all}|every time|all the time|questions))+|(?:always )?(?:press|click) yes (?:to|on|for) ${all})$`).test(t) ? true : null;
}
const isStop = (t) => !!talk()?.stop.test(flat(t)) || /^(please )?(stop|stopped|stop it|stop now|cancel|cancel that|halt|abort|enough|shut up|be quiet|quiet|silence|never mind|nevermind|forget it|basta|fermati|zitto)( (please|now|talking|everything|that))*$/.test(flat(t));

/** Ends on a word that cannot end a sentence, like "I want you to". */
function dangling(text) {
  const t = flat(text), L = talk(); if (L) return !t || L.half.test(t) || L.open.test(t);
  if (/^((can|could|would|will) you )?(please )?(tell me|show me|give me|open|close|search|search for|look for|find|write|play|put|send|make|build|create|remind me|remember|set|turn|what|what's|how|why|when|where|who)( about| if| what| how)?$/.test(t)) return true;
  return !t || /(^|\s)(and|or|but|because|so|the|a|an|to|of|in|on|for|with|my|your|uh|um|like|that|then|if|when|is|are|can you|could you|i want|e|o|ma|perche|di|il|la|con)$/.test(t);
}
/** Does this sound like someone who has not finished? */
function unfinished(text) {
  return dangling(text) || /[,;:\u2026-]\s*$/.test(text) || !/[.!?\u061f]\s*$/.test(text);
}

/** Makes written text pleasant to say aloud. */
function speakable(s) {
  const A = lang.now()?.aloud, D = A ? A.degrees : 'degrees'; if (A) s = s.replace(/\b(PC|GB|MB)\b(?=\W|$)/g, (x) => A.units[x] || 'pi si').replace(/&/g, A.and);
  return s
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, '$1')
    .replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/gm, '').replace(/^#+\s*/gm, '')
    .replace(/[*_`~#>|]+/g, '')
    .replace(/(-?\d+(?:\.\d+)?)\s*°\s*C\b/g, `$1 ${D}`).replace(/(-?\d+(?:\.\d+)?)\s*°\s*F\b/g, `$1 ${D} Fahrenheit`).replace(/°/g, ` ${D}`)
    .replace(/(^|\s)-(\d)/g, `$1${A ? A.minus : 'minus '}$2`).replace(/(\d)\s*%/g, `$1 ${A ? A.percent : 'percent'}`).replace(/\bGB\b/g, 'gigabytes').replace(/\bMB\b/g, 'megabytes').replace(/\bPC\b/g, 'P C')
    .replace(/&/g, ' and ').replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
}

/** Feeds on streamed text and hands back whole sentences as soon as they are ready. */
class Sentences {
  constructor(emit) { this.buf = ''; this.emit = emit; this.said = 0; }
  push(t) {
    this.buf += t;
    for (;;) {
      const m = /([.!?\u061f]["')\]]?)(\s+|\n)|\n+/.exec(this.buf); let cut = -1;
      if (m) {
        cut = m.index + m[0].length;
        const head = this.buf.slice(0, cut);
        if (/\b(mr|mrs|ms|dr|st|vs|e\.g|i\.e|no|approx)\.\s*$/i.test(head) && !(talk() && /\bno\.\s*$/i.test(head)) || talk()?.short.test(head) || /(^|\n)\s*\d+\.\s*$/.test(head)) {
          const rest = this.buf.slice(cut), n = /([.!?\u061f])(\s+)|\n+/.exec(rest); if (!n) return; cut += n.index + n[0].length;
        }
      } else if (this.said < 40 && this.buf.length > 24) {   // start speaking at the first natural pause, and do not leave a gap after a short "Yes."
        const c = /[,;:] /.exec(this.buf.slice(9)), j = this.buf.length > 56 && (talk()?.join || / (and|but|because|so|which|while|when|where|although|if) /).exec(this.buf.slice(22));
        if (c) cut = 9 + c.index + 2; else if (j) cut = 22 + j.index + 1;
      }
      if (cut < 0) return;
      const out = this.buf.slice(0, cut).trim(); this.buf = this.buf.slice(cut);
      if (out) { this.said += out.length; this.emit(out); }
    }
  }
  end() { const t = this.buf.trim(); this.buf = ''; if (t) this.emit(t); }
}
module.exports = { flat, findWake, dropName, couldBeName, fixWords, asWish, alike, yesNo, autoAccept, fullControl, isStop, unfinished, dangling, speakable, Sentences, distance };
