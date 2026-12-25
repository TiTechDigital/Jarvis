'use strict';
// Turns his English into the language of the owner. English stays the original everywhere in the code: what leaves him,
// on the screen or by voice, passes here. A sentence nobody has translated yet simply stays English.
//   {n} is a number, {time} a time of day, {date} a day, everything else in braces is any text and is translated by itself if it can be.
// Used by the program (require) and by his windows (a plain script), so there is only one of it.
(function (root) {
  const tidy = (s) => String(s).replace(/\s+/g, ' ').trim(), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DAY = '(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day', COUNT = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), KIND = { n: `(-?\\d[\\d.,]*|${COUNT.slice(1).join('|')}|${COUNT.slice(1).map((x) => x[0].toUpperCase() + x.slice(1)).join('|')})`, time: '(\\d{1,2}[:.]\\d\\d)', date: `(${DAY}\\b[^.!?]*?|\\d{1,2} [A-Z][a-z]{2,8}(?: \\d{4})?)` };
  const parts = (s) => s.split(/(?<=[.!?\u2026]["\u201d']?)\s+(?=["\u201c'A-Z\u00c0-\u00de{\d])/);
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1), upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** 1,250.5 as he writes it is 1.250,5 in his other languages. */
  const swap = (x) => (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^-?\d+\.\d+$/.test(x) ? x.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : x);
  // A short pattern such as "{0} stopped" must not swallow half of an English sentence that nobody has translated.
  const ENGLISH = /\b(?:the|where|when|which|what|that|this|is|are|was|were|will|I|you|your|my|its|for|with|because|and|of|to|not|there|it|he|his)\b/, WEAK = 14, STILL = /\b(?:where|when|which|what|that|this|are|was|were|will|you|your|my|its|with|because|and|there|not|from|have|been|about|on|of|to|by|or)\b/gi, rest = (t) => (t.replace(/["“][^"”]*["”]/g, '').match(STILL) || []).length;
  /** fixes: small repairs of the grammar afterwards, as [pattern, new text]. more: his word for "and", the numbers from one to twelve, and same: words that are English and his language at once. */
  function translator(dict, words = {}, fixes = [], more = {}) {
    const mend = fixes.map(([a, b]) => [new RegExp(a, 'g'), b]);
    const same = new Set(more.same || []), exact = new Map(), forms = new Map(), done = new Map(), names = Object.keys(words).sort((a, b) => b.length - a.length), some = names.length ? new RegExp(`\\b(${names.map(esc).join('|')})\\b`, 'g') : null;
    const learn = (k, v, own) => {
      k = tidy(k); if (!k || (exact.has(k) && !own)) return;
      if (!/\{\w+\}/.test(k)) return void exact.set(k, v);
      const keys = [], bits = k.split(/\{(\w+)\}/), weight = bits.filter((_, i) => i % 2 === 0).join('').replace(/\s/g, '').length + bits.filter((x, i) => i % 2 && KIND[x.replace(/\d+$/, '')]).length * 3; if (weight < 2) return;
      const re = new RegExp('^' + bits.map((b, i) => { if (i % 2 === 0) return esc(b); keys.push(b); return KIND[b.replace(/\d+$/, '')] || '(.*?)'; }).join('') + '$', 's');
      const first = /^([A-Za-z']+)(?=[ ,.!?:])/.exec(bits[0])?.[1].toLowerCase() || '', l = forms.get(first) || forms.set(first, []).get(first); const w = bits.filter((_, i) => i % 2 === 0).join(' ').toLowerCase().match(/[a-z]+/g) || []; l.push({ k, re, keys, v, weight, own, both: w.length > 0 && w.every((x) => same.has(x)) });
    };
    for (const [k, v] of Object.entries(dict)) if (v) learn(k, v, true);
    // A text of several sentences also teaches each of them, because he often puts them together differently.
    for (const [k, v] of Object.entries(dict)) { if (!v) continue; const a = parts(tidy(k)), b = parts(tidy(v)); if (a.length > 1 && a.length === b.length) a.forEach((x, i) => learn(x, b[i], false)); }
    for (const l of forms.values()) l.sort((a, b) => b.weight - a.weight || b.own - a.own);

    const day = (s) => some && (new RegExp(`\\b${DAY}\\b`).test(s) || /\b\d{1,2} [A-Z][a-z]{2}/.test(s) || words[s]) ? s.replace(some, (w) => words[w]) : s;
    const one = (s, deep) => {
      if (exact.has(s)) return exact.get(s); const l = lower(s), u = upper(s); if (l !== s && exact.has(l)) return upper(exact.get(l)); if (u !== s && exact.has(u)) return lower(exact.get(u));
      if (deep > 3) return null; const w = /^([A-Za-z']+)/.exec(s)?.[1].toLowerCase();
      for (const list of [w && forms.get(w), forms.get('')]) for (const f of list || []) { const m = f.re.exec(s); if (!m) continue; const got = {}; f.keys.forEach((k, i) => { got[k] = part(m[i + 1], deep + 1); }); if (f.weight < WEAK && f.keys.some((k, i) => got[k] === m[i + 1] && ENGLISH.test(got[k]))) continue; 
        if (f.both && !f.keys.some((k, i) => /[A-Za-z]/.test(m[i + 1]) && got[k] !== m[i + 1])) continue;   // "La tabella è in Documenti" is Italian already: only its "in" looks English
        return f.v.replace(/\{(\w+)\}/g, (x, k) => (k in got ? got[k] : x)); }
      return null;
    };
    // "Marco and Anna", "the lights and the TV": each by itself, when all of them are his own words or names.
    const row = (t, deep) => { if (!more.and || deep > 2 || !/ and |, /.test(t)) return null; const l = t.split(/,? and |, /); if (l.length < 2 || l.length > 12 || l.some((x) => !x)) return null; let hit = false; const r = l.map((x) => { const y = one(x, deep + 1); if (y !== null) hit = true; return y ?? (/^[\p{Lu}\d]/u.test(x) && !ENGLISH.test(x) && x.split(' ').length < 5 ? x : null); }); return r.includes(null) || (!hit && l.length < 2) ? null : / and /.test(t) ? `${r.slice(0, -1).join(', ')} ${more.and} ${r.at(-1)}` : r.join(', '); };
    const number = (t) => { const i = COUNT.indexOf(lower(t)); return i < 0 || !more.count ? null : /^[A-Z]/.test(t) ? upper(more.count[i]) : more.count[i]; };
    /** A piece inside a sentence: translated when it is one of his own, left alone when it is a name, a file or your words. */
    const part = (s, deep) => { const t = tidy(s); if (!t) return s; if (!/[A-Za-z]/.test(t)) return swap(t); const l = parts(t), r = number(t) ?? (l.length > 1 && deep < 3 ? best([() => one(t, deep), () => many(l, deep)]) : one(t, deep)) ?? row(t, deep); if (r !== null) return s.replace(t, () => r); const e = /^(.*?)([.,:;!?]+)$/s.exec(t), q = e && one(e[1], deep); return q ? q + e[2] : day(s); };
    /** A sentence, or two of them held together by "and". */
    const line = (s, deep) => { const x = one(s, deep); if (x !== null) return x; const e = /^(.*?)([.!?]*)$/s.exec(s), r = (e[2] ? one(e[1], deep) : null) ?? row(e[1], deep); return r === null ? null : r + e[2]; };
    // Several sentences: whole pieces first, unless a pattern has swallowed a sentence that has its own translation.
    const best = (l) => { let r = null, n = Infinity; for (const t of l) { const x = t(); if (x === null) continue; const k = rest(x); if (k < n) { r = x; n = k; } if (!k) break; } return r; };
    const many = (l, deep) => { const out = []; let hit = false; for (let i = 0; i < l.length;) { let size = 1; const x = best(Array.from({ length: Math.min(4, l.length - i) }, (_, k) => k + 1).reverse().map((n) => () => { const y = (n === 1 ? line : one)(l.slice(i, i + n).join(' '), deep); if (y !== null) tried.set(y, n); return y; })); if (x !== null) { size = tried.get(x) || 1; hit = true; } out.push(x ?? l[i]); tried.clear(); i += size; } return hit ? out.join(' ') : null; }, tried = new Map();
    const all = (text) => {
      const s = tidy(text); if (!s || !/[A-Za-z]/.test(s)) return null; const l = parts(s), r = best([() => (l.length > 1 ? one : line)(s, 0), ...(l.length > 1 ? [() => many(l, 0)] : [])]); if (r !== null) return r;
      const d = day(s); return d === s ? null : d;
    };
    /** The text in his language, or as it was. known tells whether anything was found, for the check that nothing is missing. */
    const tr = (text) => { if (typeof text !== 'string' || !text) return text; let r = done.get(text); if (r === undefined) { const x = all(text); r = x === null ? text : mend.reduce((y, [a, b]) => y.replace(a, b), /^\s*/.exec(text)[0] + x + /\s*$/.exec(text)[0]); if (done.size > 4000) done.clear(); done.set(text, r); } return r; };
    tr.known = (text) => all(text) !== null; return tr;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { translator, parts }; else root.translator = translator;
})(globalThis);
