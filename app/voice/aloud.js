'use strict';
// Writes numbers, prices, times and short forms out in words, the way a person would say them.
// The voices guess at "€40" or "1,250", and often guess wrong. Only the sound changes, never the text on screen.
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), BIG = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']];
const ORDER = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');

function count(n) {
  if (n < 20) return ONES[n]; if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  for (const [size, name] of BIG) if (n >= size) return count(Math.floor(n / size)) + ' ' + name + (n % size ? ' ' + count(n % size) : '');
}
const digits = (s) => s.replace(/\D/g, '').split('').map((d) => ONES[d]).join(' ');
const order = (n) => count(n).replace(/\w+$/, (w) => ORDER[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
/** 2027 is "twenty twenty seven", 1905 is "nineteen oh five", 2007 is "two thousand seven". */
function year(n) { const a = Math.floor(n / 100), b = n % 100; return n % 1000 < 10 ? count(n) : count(a) + ' ' + (!b ? 'hundred' : b < 10 ? 'oh ' + ONES[b] : count(b)); }
/** One plain number, as written: 7, 1,250, 3.5, 2027 or 007. */
function number(s) {
  const [whole, part] = s.split('.'), n = whole.replace(/,/g, '');
  if ((n.length > 1 && n[0] === '0') || n.length > 15 || (n.length > 6 && !whole.includes(',') && !/000$/.test(n))) return digits(n) + (part ? ' point ' + digits(part) : '');
  return (part === undefined && !whole.includes(',') && +n >= 1100 && +n < 2100 ? year(+n) : count(+n)) + (part ? ' point ' + digits(part) : '');
}
const COINS = { '€': ['euro', 'cent'], $: ['dollar', 'cent'], '£': ['pound', 'penny'], EUR: ['euro', 'cent'], USD: ['dollar', 'cent'], GBP: ['pound', 'penny'] };
function money(coin, whole, part, scale) {
  const [one, small] = COINS[coin], many = (n, w) => count(n) + ' ' + (n === 1 ? w : w === 'penny' ? 'pence' : w + 's'), n = +whole.replace(/,/g, '');
  if (scale) return `${number(whole + (part ? '.' + part : ''))} ${{ k: 'thousand', m: 'million', bn: 'billion' }[scale.toLowerCase()] || scale.toLowerCase()} ${one}s`;
  const c = part ? +part.padEnd(2, '0') : 0; return !c ? many(n, one) : !n ? many(c, small) : `${many(n, one)} and ${many(c, small)}`;
}
function clock(h, m, half) {
  h = +h; const end = half ? (/^p/i.test(half.trim()) ? ' PM' : ' AM') : '';
  if (m === undefined || m === '00') return end ? count(h) + end : h === 0 || h === 24 ? 'midnight' : h <= 12 ? count(h) + " o'clock" : count(h) + ' hundred';
  return count(h) + ' ' + (m[0] === '0' ? 'oh ' + ONES[+m] : count(+m)) + end;
}
const SHORT = [[/\bDr\.(?=\s)/g, 'Doctor'], [/\bMr\.(?=\s)/g, 'Mister'], [/\bMrs\.(?=\s)/g, 'Missis'], [/\bMs\.(?=\s)/g, 'Miss'], [/\be\.g\.,?/gi, 'for example'], [/\bi\.e\.,?/gi, 'that is'], [/\betc\./gi, 'et cetera'], [/\bvs\.?(?=\s)/g, 'versus'], [/\bapprox\./gi, 'approximately'], [/\bNo\.\s?(?=\d)/g, 'number ']];
const UNITS = { 'km/h': 'kilometers per hour', km: 'kilometers', kg: 'kilos', cm: 'centimeters', mm: 'millimeters', KB: 'kilobytes', TB: 'terabytes', kWh: 'kilowatt hours', mph: 'miles per hour' };
const HALF = String.raw`(\s?(?:[ap]\.m\.|[ap]m\b))`, SUM = String.raw`(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d.]*\d)`, SCALE = String.raw`(?:\s?(thousand|million|billion|bn|k|m)\b)?`;

function aloud(text, code = '') {
  if (code && code !== 'en') return aloudIn(text, require(`../lang/${code}.js`));
  let s = text; for (const [a, b] of SHORT) s = s.replace(a, b);
  s = s.replace(/\.(pdf|png|jpg|html|mp3|mp4|docx|xlsx)\b/gi, (_, e) => ' ' + e.toUpperCase()).replace(/([\p{L}\d])\.(com|org|net|io|it|eu|uk|dev|app|ai)\b/gu, '$1 dot $2')
    .replace(/\+\d[\d\s().-]{5,}\d|(?<![\d.,:/-])0\d[\d\s-]{5,}\d/g, (p) => (p[0] === '+' ? 'plus ' : '') + p.trim().split(/[^\d]+/).filter(Boolean).map(digits).join(', '))
    .replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m, y, mo, d) => MONTHS[mo - 1] && +d ? `${MONTHS[mo - 1]} ${order(+d)}, ${number(y)}` : m)
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_, a, b, y) => `${count(+a)}, ${count(+b)}, ${number(y)}`)
    .replace(new RegExp(String.raw`\b([01]?\d|2[0-4]):([0-5]\d)(?::[0-5]\d)?\b${HALF}?`, 'gi'), (_, h, m, half) => clock(h, m, half))
    .replace(new RegExp(String.raw`\b(1[0-2]|[1-9])${HALF}`, 'gi'), (_, h, half) => clock(h, undefined, half))
    .replace(new RegExp(String.raw`([€$£])\s?${SUM}${SCALE}`, 'gi'), (_, c, w, p, k) => money(c, w, p, k))
    .replace(new RegExp(String.raw`(?<![\d.,])${SUM}${SCALE}\s?(€|£|EUR\b|USD\b|GBP\b)`, 'g'), (_, w, p, k, c) => money(c, w, p, k))
    .replace(/(\d)\s?(km\/h|km|kg|cm|mm|KB|TB|kWh|mph)\b/g, (_, d, u) => `${d} ${UNITS[u]}`)
    .replace(/\b(\d{1,3}(?:,\d{3})+|\d+)(st|nd|rd|th)\b/g, (_, n) => order(+n.replace(/,/g, '')))
    .replace(/\b(1[1-9]|20)(\d)0s\b/g, (_, a, b) => `${count(+a)} ${b === '0' ? 'hundred' : b === '1' ? 'ten' : TENS[b]}s`.replace(/ys$/, 'ies'))
    .replace(/(?<![\p{L}\d.,-])(\d{1,3}|\d{4})\s?-\s?(\d{1,3}|\d{4})(?![\d-]|[.,]\d)/gu, '$1 to $2')
    .replace(/(?<![\p{L}\d])\d+(?:\.\d+){2,}/gu, (v) => v.split('.').map((x) => number(x)).join(' point '))
    .replace(/(?<![\p{L}\d.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![\p{L}\d])/gu, (n) => number(n));
  return /[\p{L}\p{N}]/u.test(s) ? s.replace(/\s+/g, ' ').trim() : '';
}
/** The same for his other languages. Their numbers are written 1.250,5 and their words come from app/lang. */
function aloudIn(text, { aloud: A, count: c }) {
  const n = (x) => { const [w, p] = x.split(','), d = w.replace(/\./g, ''); if ((d.length > 1 && d[0] === '0') || d.length > 12) return [...d].map((y) => c(+y)).join(' '); return c(+d) + (p ? A.point + (p[0] === '0' ? [...p].map((y) => c(+y)).join(' ') : c(+p)) : ''); };
  const SUM = String.raw`(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?![\d.,]*\d)`, coin = Object.keys(A.coins).map((x) => x.replace('$', '\\$')).join('|'), money = (k, w, p, big) => { const [one, more, small] = A.coins[k], v = +w.replace(/\./g, ''); if (big) return `${n(w + (p ? ',' + p : ''))} ${A.big[big.toLowerCase()] || big} ${more}`; const s = p ? +p.padEnd(2, '0') : 0; return (v === 1 ? one : `${c(v)} ${more}`) + (s ? `${A.and}${c(s)} ${small}` : ''); };
  let s = text; for (const [a, b] of A.short) s = s.replace(a, b);
  s = s.replace(/([\p{L}\d])\.(com|org|net|io|it|eu|al|dev|app|ai)\b/gu, `$1${A.dot}$2`).replace(/\+\d[\d\s().-]{5,}\d|(?<![\d.,:/-])0\d[\d\s-]{5,}\d/g, (p) => (p[0] === '+' ? 'plus ' : '') + [...p.replace(/\D/g, '')].map((d) => c(+d)).join(' '))
    .replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m, y, mo, d) => (A.months[mo - 1] ? `${A.date(+d, A.months[mo - 1])} ${c(+y)}` : m)).replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g, (m, d, mo, y) => (A.months[mo - 1] ? `${A.date(+d, A.months[mo - 1])} ${c(+y)}` : m))
    .replace(/\b([01]?\d|2[0-4]):([0-5]\d)(?::[0-5]\d)?\b/g, (_, h, m) => A.clock(+h, +m))
    .replace(new RegExp(`(${coin})\\s?${SUM}(?:\\s?(k|m|bn)\\b)?(?!\\p{L})`, 'giu'), (m, k, w, p, b) => (A.coins[k] ? money(k, w, p, b) : m)).replace(new RegExp(`(?<![\\d.,])${SUM}\\s?(${coin})(?!\\p{L})`, 'gu'), (_, w, p, k) => money(k, w, p))
    .replace(/(\d)\s?(km\/h|km|kg|cm|mm|KB|MB|GB|TB|kWh)\b/g, (_, d, u) => `${d} ${A.units[u]}`).replace(/(?<![\p{L}\d.,-])(\d{1,4})\s?-\s?(\d{1,4})(?![\d-]|[.,]\d)/gu, `$1${A.to}$2`)
    .replace(/(?<![\p{L}\d])\d+(?:\.\d+){2,}(?!\d{3})/gu, (v) => (/^\d{1,3}(?:\.\d{3})+$/.test(v) ? v : v.split('.').map((x) => c(+x)).join(A.dot))).replace(/(?<![\p{L}\d.,])(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?(?![\p{L}\d])/gu, n);
  return /[\p{L}\p{N}]/u.test(s) ? s.replace(/\s+/g, ' ').trim() : '';
}
/** A long sentence in two, at its first natural pause, so that the beginning can be heard while the rest is still being made. Null when there is none. */
function clause(t) {
  const c = /[,;:]\s+/g; for (let m; (m = c.exec(t));) { const a = t.slice(0, m.index + 1), b = t.slice(m.index + m[0].length); if (b.length < 12) break; if (a.length >= 12 && !/^\d/.test(b)) return [a, b]; }
  const w = / (?=(?:and|but|because|so|which|while|when|where|although|if|until|perché|quindi|mentre|quando|oppure|sepse|prandaj|kur|ndërsa|por|dhe) )/g; for (let m; (m = w.exec(t));) { if (m.index < 24) continue; const b = t.slice(m.index + 1); return b.length < 20 ? null : [t.slice(0, m.index) + ',', b]; }
  return null;
}
module.exports = { clause, aloud };
