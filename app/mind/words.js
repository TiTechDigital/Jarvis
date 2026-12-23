'use strict';
// Cuts a sentence into the pieces his own brain was trained on. Same rules as training/train.py.
const fs = require('fs');
const bare = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'");

class Pieces {
  constructor(file) { this.ids = new Map(fs.readFileSync(file, 'utf8').split('\n').map((w, i) => [w, i])); }
  /** The words of a sentence, with where they stand in it. */
  words(text) { return [...text.matchAll(/(?<![\p{L}\p{N}])([ap])\.\s?m\b\.?|[\p{L}\p{N}_'\u2019]+(?:[:.][\p{L}\p{N}]+)*/giu)].map((m) => ({ w: m[1] ? m[1].toLowerCase() + 'm' : bare(m[0]), from: m.index, to: m.index + m[0].length })).filter((x) => /[\p{L}\p{N}]/u.test(x.w)); }
  cut(word) {
    const out = [];
    for (const [w] of word.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu)) {
      let i = 0, cur = [];
      while (i < w.length) { let j = w.length; while (j > i && !this.ids.has((i ? '##' : '') + w.slice(i, j))) j--; if (j === i) { cur = [this.ids.get('[UNK]')]; break; } cur.push(this.ids.get((i ? '##' : '') + w.slice(i, j))); i = j; }
      out.push(...cur);
    }
    return out;
  }
  /** Numbers for the network, and which word each number belongs to. */
  encode(text, max = 32) { const words = this.words(text), ids = [101], of = [-1]; words.forEach((x, i) => { for (const p of this.cut(x.w)) { ids.push(p); of.push(i); } }); return { words, ids: [...ids.slice(0, max - 1), 102], of: [...of.slice(0, max - 1), -1], long: ids.length > max - 1 }; }
}
module.exports = { Pieces, bare };
