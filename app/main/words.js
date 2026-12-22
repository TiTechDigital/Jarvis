'use strict';
// Small language helpers: his name, yes and no, clean speech, sentence splitting.

const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const ALIASES = { jarvis: ['jarvis', 'jervis', 'jarvi', 'jarves', 'jarviz', 'jarvus', 'jarvas', 'javis', 'jarvish', 'charvis', 'giarvis', 'yarvis', 'garvis', 'jarfis', 'jarbis', 'djarvis', 'travis', 'جارفيس'] };

/** Finds his name in a sentence. Returns null, or what was said around it. */
function findWake(text, name) {
  const want = flat(name), alias = ALIASES[want] || [want], slack = want.length >= 6 ? 1 : 0;
  const tokens = [...text.matchAll(/[\p{L}\p{N}']+/gu)];
  for (let i = 0; i < tokens.length; i++) {
    const w = flat(tokens[i][0]).replace(/'s$/, '');
    if (!(alias.includes(w) || (slack && Math.abs(w.length - want.length) <= 1 && w[0] === want[0] && distance(w, want) <= slack))) continue;
    // Counts as calling him at the start ("hey Jarvis, ...") or at the very end ("..., Jarvis").
    const before = text.slice(0, tokens[i].index), after = text.slice(tokens[i].index + tokens[i][0].length);
    const lead = flat(before).split(' ').filter(Boolean);
    const polite = lead.every((x) => ['hey', 'hi', 'ok', 'okay', 'yo', 'hello', 'oi', 'so', 'and', 'uh', 'um', 'please', 'good', 'morning', 'evening', 'afternoon', 'night', 'ehi', 'ciao', 'bro'].includes(x));
    if (i <= 3 && polite) { const g = /good (morning|afternoon|evening|night)/.exec(flat(before)); return { said: ((g ? g[0] + ' ' : '') + after.replace(/^[\s,.!?;:]+/, '')).trim() }; }
    if (i === tokens.length - 1) return { said: before.replace(/[\s,.!?;:]+$/, '').trim() };
  }
  return null;
}

function yesNo(text) {
  const t = flat(text);
  if (/\b(no|nope|nah|don't|dont|do not|stop|cancel|never mind|nevermind|wait|negative|annulla|la)\b/.test(t)) return false;
  if (/\b(yes|yeah|yep|yup|sure|ok|okay|go ahead|do it|please do|confirm|affirmative|correct|absolutely|of course|si|certo|vai|na'am|aiwa|proceed|approved?)\b/.test(t)) return true;
  return null;
}
const isStop = (t) => /^(please )?(stop|stop it|stop now|cancel|cancel that|halt|abort|enough|shut up|be quiet|quiet|silence|never mind|nevermind|forget it|basta|fermati|zitto)( (please|now|talking|everything|that))*$/.test(flat(t));

/** Ends on a word that cannot end a sentence, like "I want you to". */
function dangling(text) {
  const t = flat(text);
  return !t || /(^|\s)(and|or|but|because|so|the|a|an|to|of|in|on|for|with|my|your|uh|um|like|that|then|if|when|is|are|can you|could you|i want|e|o|ma|perche|di|il|la|con)$/.test(t);
}
/** Does this sound like someone who has not finished? */
function unfinished(text) {
  return dangling(text) || /[,;:\u2026-]\s*$/.test(text) || !/[.!?\u061f]\s*$/.test(text);
}

/** Makes written text pleasant to say aloud. */
function speakable(s) {
  return s
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, '$1')
    .replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/gm, '').replace(/^#+\s*/gm, '')
    .replace(/[*_`~#>|]+/g, '')
    .replace(/(-?\d+(?:\.\d+)?)\s*°\s*C\b/g, '$1 degrees').replace(/(-?\d+(?:\.\d+)?)\s*°\s*F\b/g, '$1 degrees Fahrenheit').replace(/°/g, ' degrees')
    .replace(/(^|\s)-(\d)/g, '$1minus $2').replace(/(\d)\s*%/g, '$1 percent').replace(/\bGB\b/g, 'gigabytes').replace(/\bMB\b/g, 'megabytes').replace(/\bPC\b/g, 'P C')
    .replace(/&/g, ' and ').replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
}

/** Feeds on streamed text and hands back whole sentences as soon as they are ready. */
class Sentences {
  constructor(emit) { this.buf = ''; this.emit = emit; this.first = true; }
  push(t) {
    this.buf += t;
    for (;;) {
      const m = /([.!?\u061f]["')\]]?)(\s+|\n)|\n+/.exec(this.buf); let cut = -1;
      if (m) {
        cut = m.index + m[0].length;
        const head = this.buf.slice(0, cut);
        if (/\b(mr|mrs|ms|dr|st|vs|e\.g|i\.e|no|approx)\.\s*$/i.test(head) || /\b\d+\.\s*$/.test(head)) {
          const rest = this.buf.slice(cut), n = /([.!?\u061f])(\s+)|\n+/.exec(rest); if (!n) return; cut += n.index + n[0].length;
        }
      } else if (this.first && this.buf.length > 90) { const c = this.buf.lastIndexOf(', '); if (c > 40) cut = c + 2; }
      if (cut < 0) return;
      const out = this.buf.slice(0, cut).trim(); this.buf = this.buf.slice(cut);
      if (out) { this.first = false; this.emit(out); }
    }
  }
  end() { const t = this.buf.trim(); this.buf = ''; if (t) this.emit(t); }
}
module.exports = { flat, findWake, yesNo, isStop, unfinished, dangling, speakable, Sentences, distance };
