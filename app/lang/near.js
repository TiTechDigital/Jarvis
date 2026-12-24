'use strict';
// A hearing that writes down the right sounds but not always the right words: "fiktritat" for "fik dritat". Here what
// arrived is laid next to the sentences he knows, by its sound, and he takes the one that is clearly the closest.
const { flat } = require('./flat');
// Sounds that are easily taken for each other cost little, all others cost one.
const KIN = 'sz td bp gkqc fv mn lr jy cs cz sx zx dz iy ey ei ao ou ae ue eo ia oa wv wu gj kx ts dg'.split(' '), CHEAP = new Set(KIN.flatMap((k) => [...k].flatMap((a) => [...k].map((b) => a + b)))), VOWEL = /[aeiouy]/;
const swap = (a, b) => (a === b ? 0 : CHEAP.has(a + b) ? 0.45 : VOWEL.test(a) && VOWEL.test(b) ? 0.6 : 1), drop = (c, next) => (c === next ? 0.2 : c === 'e' || c === 'h' ? 0.45 : VOWEL.test(c) ? 0.7 : 0.9);
/** The words as one row of sounds: where one word ends and the next begins is what such a hearing gets wrong most. */
const sound = (text) => flat(String(text)).replace(/[^a-z0-9]/g, '');
/** How far two rows of sounds are apart, from 0 (the same) to 1. Stops early when it gets worse than `most`. */
function apart(a, b, most = 1) {
  const long = Math.max(a.length, b.length), limit = most * long; if (!long) return 0; if (Math.abs(a.length - b.length) * 0.2 > limit) return 1; let p = [0]; for (let j = 0; j < b.length; j++) p.push(p[j] + drop(b[j], b[j - 1]));
  for (let i = 0; i < a.length; i++) { const q = [p[0] + drop(a[i], a[i - 1])]; let least = q[0]; for (let j = 0; j < b.length; j++) { const v = Math.min(p[j] + swap(a[i], b[j]), p[j + 1] + drop(a[i], a[i - 1]), q[j] + drop(b[j], b[j - 1])); q.push(v); if (v < least) least = v; } if (least > limit) return 1; p = q; }
  return p[b.length] / long;
}
/** "Hap {app}" with every app: each sentence written out. */
const spread = (list, parts) => list.flatMap((s) => { const k = /\{(\w+)\}/.exec(s); return k ? spread(parts[k[1]].map((x) => s.replace(k[0], x)), parts) : [s]; });
/** means: what a sentence asks for. Two ways of saying the same thing do not stand in each other's way. */
function nearest(list, means, { most = 0.26, clear = 0.045 } = {}) {
  const all = list.map((text) => ({ text, s: sound(text), means: means(text) })).filter((x) => x.means);
  return (text) => {
    const s = sound(text); if (s.length < 5 || s.length > 70) return null; const found = []; let best = 1; for (const x of all) { const d = apart(s, x.s, Math.min(most, best) + clear); if (d < 1) found.push([d, x]); if (d < best) best = d; }
    if (best > most) return null; found.sort((a, b) => a[0] - b[0]); const [d, x] = found[0]; return found.some(([e, y]) => y.means !== x.means && e - d < clear) ? null : { text: x.text, means: x.means, far: d };
  };
}
/** A few sounds said again and again are a slip of such a hearing ("unë unë unë"): once is enough. */
const once = (text) => { let t = String(text).trim(); for (let i = 0; i < 3; i++) t = t.replace(/(?<![\p{L}\p{N}])([\p{L}\p{N}'’]+(?:[\s,.!?-]+[\p{L}\p{N}'’]+){0,7}?)(?:[\s,.!?-]+\1(?![\p{L}\p{N}]))+/giu, '$1'); return t; };
module.exports = { nearest, spread, apart, sound, once };
