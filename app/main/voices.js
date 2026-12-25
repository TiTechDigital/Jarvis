'use strict';
// "Use the voice Mike." Another voice by its name, as they stand in Settings, Voice and hearing. In Italian and Albanian you choose there.
const { flat } = require('./words'), lang = require('../lang');
/** The English voices: the same names and numbers as in ui/app.js. */
const NAMES = { mike: 200, heart: 3, robert: 107, james: 106, oliver: 109, michael: 16, fenrir: 14, puck: 18, onyx: 17, arthur: 5, edward: 1, lewis: 27, george: 26, daniel: 24, fable: 25, sarah: 100, grace: 104, bella: 2, emma: 21 };
const N = `(${Object.keys(NAMES).join('|')})`, V = '(?:the |your )?', HOW = [
  new RegExp(`^(?:use|take|try|choose|switch to|change to|go to|speak with|talk with|speak in|talk in) ${V}(?:voice (?:of |called |named )?${N}|${N}(?:s| s)? voice)$`),
  new RegExp(`^(?:change|switch|set|turn) ${V}voice (?:over )?(?:to|into) ${V}(?:voice (?:of )?)?${N}(?:(?:s| s)? voice)?$`), new RegExp(`^(?:speak|talk|sound) (?:like|as) ${N}$`)];
/** Which voice you mean, or null. */
function named(text) { const t = flat(text).replace(/'/g, '').replace(/^(?:please|can you|could you|would you|will you|i want you to|you should) /, '').replace(/ (?:please|now|from now on)$/, ''); for (const r of HOW) { const m = r.exec(t)?.slice(1).find(Boolean); if (m) return m; } return null; }

class Voices {
  /** missing(id): how many bytes this voice still needs. set(id): chooses it. get(): fetches what is missing, true when it is here. settled(): resolves when he can speak with it. */
  constructor(o) { Object.assign(this, { voice: () => 0, missing: () => 0, set() {}, get: async () => true, settled: async () => {}, tell: async () => {} }, o); }
  command(text) {
    if (lang.now()) return null; const n = named(text); if (!n) return null; const id = NAMES[n], name = n[0].toUpperCase() + n.slice(1); if (this.voice() === id && !this.missing(id)) return { say: `You already hear the voice ${name}.` };
    setTimeout(() => this.use(id), 50); return { say: '', quiet: true };
  }
  /** Changes over. The voice that is here goes on speaking until the other one is, and then the new one says so itself. */
  async use(id) {
    const n = Object.keys(NAMES).find((k) => NAMES[k] === id), name = n[0].toUpperCase() + n.slice(1), size = this.missing(id), mine = this.run = (this.run || 0) + 1;
    this.set(id); if (size) { const said = this.tell(`I am getting the voice ${name}, ${Math.round(size / 1e6)} MB. Go on as usual until it is here.`); const ok = await this.get(); await said; if (mine !== this.run) return false; if (!ok) { await this.tell('I could not get this voice. You find it in Settings, under Voice and hearing.'); return false; } }
    await this.settled(); if (mine !== this.run) return false; await this.tell('This is how I sound now. I hope you like it.'); return true;
  }
}
module.exports = { Voices, named, NAMES };
