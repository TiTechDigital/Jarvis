'use strict';
// Turns his English into the language of the owner. English stays the original everywhere in the code: what leaves him,
// on the screen or by voice, passes here. A sentence nobody has translated yet simply stays English.
//   {n} is a number, {time} a time of day, {date} a day, everything else in braces is any text and is translated by itself if it can be.
// Used by the program (require) and by his windows (a plain script), so there is only one of it.
(function (root) {
  const tidy = (s) => String(s).replace(/\s+/g, ' ').trim(), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DAY = '(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day', KIND = { n: '(-?\\d[\\d.,]*)', time: '(\\d{1,2}[:.]\\d\\d)', date: `(${DAY}\\b[^.!?]*?|\\d{1,2} [A-Z][a-z]{2,8}(?: \\d{4})?)` };
  const parts = (s) => s.split(/(?<=[.!?\u2026]["\u201d']?)\s+(?=["\u201c'A-Z\u00c0-\u00de{\d])/);
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1), upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** 1,250.5 as he writes it is 1.250,5 in his other languages. */
  const swap = (x) => (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^-?\d+\.\d+$/.test(x) ? x.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : x);
  /** fixes: small repairs of the grammar afterwards, as [pattern, new text]. */
  function translator(dict, words = {}, fixes = []) {
    const mend = fixes.map(([a, b]) => [new RegExp(a, 'g'), b]);
    const exact = new Map(), forms = new Map(), done = new Map(), names = Object.keys(words).sort((a, b) => b.length - a.length), some = names.length ? new RegExp(`\\b(${names.map(esc).join('|')})\\b`, 'g') : null;
    const learn = (k, v, own) => {
      k = tidy(k); if (!k || (exact.has(k) && !own)) return;
      if (!/\{\w+\}/.test(k)) return void exact.set(k, v);
      const keys = [], bits = k.split(/\{(\w+)\}/), weight = bits.filter((_, i) => i % 2 === 0).join('').replace(/\s/g, '').length + bits.filter((x, i) => i % 2 && KIND[x.replace(/\d+$/, '')]).length * 3; if (weight < 2) return;
      const re = new RegExp('^' + bits.map((b, i) => { if (i % 2 === 0) return esc(b); keys.push(b); return KIND[b.replace(/\d+$/, '')] || '(.*?)'; }).join('') + '$', 's');
      const first = /^([A-Za-z']+)(?=[ ,.!?:])/.exec(bits[0])?.[1].toLowerCase() || '', l = forms.get(first) || forms.set(first, []).get(first); l.push({ k, re, keys, v, weight, own });
    };
    for (const [k, v] of Object.entries(dict)) if (v) learn(k, v, true);
    // A text of several sentences also teaches each of them, because he often puts them together differently.
    for (const [k, v] of Object.entries(dict)) { if (!v) continue; const a = parts(tidy(k)), b = parts(tidy(v)); if (a.length > 1 && a.length === b.length) a.forEach((x, i) => learn(x, b[i], false)); }
    for (const l of forms.values()) l.sort((a, b) => b.weight - a.weight || b.own - a.own);

    const day = (s) => some && (new RegExp(`\\b${DAY}\\b`).test(s) || /\b\d{1,2} [A-Z][a-z]{2}/.test(s) || words[s]) ? s.replace(some, (w) => words[w]) : s;
    const one = (s, deep) => {
      if (exact.has(s)) return exact.get(s); const l = lower(s), u = upper(s); if (l !== s && exact.has(l)) return upper(exact.get(l)); if (u !== s && exact.has(u)) return lower(exact.get(u));
      if (deep > 3) return null; const w = /^([A-Za-z']+)/.exec(s)?.[1].toLowerCase();
      for (const list of [w && forms.get(w), forms.get('')]) for (const f of list || []) { const m = f.re.exec(s); if (!m) continue; const got = {}; f.keys.forEach((k, i) => { got[k] = part(m[i + 1], deep + 1); }); return f.v.replace(/\{(\w+)\}/g, (x, k) => (k in got ? got[k] : x)); }
      return null;
    };
    /** A piece inside a sentence: translated when it is one of his own, left alone when it is a name, a file or your words. */
    const part = (s, deep) => { const t = tidy(s); if (!t) return s; if (!/[A-Za-z]/.test(t)) return swap(t); const r = one(t, deep); if (r !== null) return s.replace(t, () => r); const e = /^(.*?)([.,:;!?]+)$/s.exec(t), q = e && one(e[1], deep); return q ? q + e[2] : day(s); };
    const all = (text) => {
      const s = tidy(text); if (!s || !/[A-Za-z]/.test(s)) return null; const r = one(s, 0); if (r !== null) return r;
      const l = parts(s); if (l.length > 1) { const out = []; let hit = false; for (let i = 0; i < l.length;) { let n = Math.min(4, l.length - i), x = null; for (; n > 0; n--) if ((x = one(l.slice(i, i + n).join(' '), 0)) !== null) break; if (x !== null) { hit = true; out.push(x); i += n; } else out.push(l[i++]); } if (hit) return out.join(' '); }
      const d = day(s); return d === s ? null : d;
    };
    /** The text in his language, or as it was. known tells whether anything was found, for the check that nothing is missing. */
    const tr = (text) => { if (typeof text !== 'string' || !text) return text; let r = done.get(text); if (r === undefined) { const x = all(text); r = x === null ? text : mend.reduce((y, [a, b]) => y.replace(a, b), /^\s*/.exec(text)[0] + x + /\s*$/.exec(text)[0]); if (done.size > 4000) done.clear(); done.set(text, r); } return r; };
    tr.known = (text) => all(text) !== null; return tr;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { translator, parts }; else root.translator = translator;
})(globalThis);
