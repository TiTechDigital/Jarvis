'use strict';
// One look at everything on the screen: the window in front, open menus, the taskbar, the desktop, and the words in the picture
// itself. What programs tell about themselves is exact, so it counts first. What he only reads fills the gaps.
const { flat, alike } = require('../main/words');
const NOTHING = ' But nothing on the screen changed, so it may not have worked.';
const mid = (b) => [Math.round(b[0] + b[2] / 2), Math.round(b[1] + b[3] / 2)], inside = (p, b, m = 0) => p[0] >= b[0] - m && p[0] <= b[0] + b[2] + m && p[1] >= b[1] - m && p[1] <= b[1] + b[3] + m;
/** Is this line already known, because the program told about it? */
function known(line, items) { const w = flat(line.text), c = mid(line.box); return items.some((i) => { const n = flat(i.name || ''), v = flat(i.value || ''); if (!n && !v) return false; const near = i.box ? inside(c, i.box, 4) : i.at && Math.abs(i.at[1] - c[1]) < 16 && Math.abs(i.at[0] - c[0]) < Math.max(40, line.box[2] / 2); return near && (n.includes(w) || w.includes(n) || (v && v.includes(w)) || alike(n, w) > 0.7); }); }
/** Several things may stand in one line, like the names in a menu bar. The pointer goes to the words that were meant. */
function spotIn(line, want) { const t = line.text.toLowerCase(), w = String(want).toLowerCase().trim(), k = t.indexOf(w); if (k < 0 || w.length >= t.length) return mid(line.box); return [Math.round(line.box[0] + line.box[2] * (k + w.length / 2) / t.length), mid(line.box)[1]]; }
/** Two small pictures of the same place: how many points of it are different. skip: his own round window, which moves all the time. */
function differs(a, b, w, h, skip = []) { if (!a || !b || a.length !== b.length) return Infinity; let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (skip.some((s) => inside([x, y], s, 1))) continue; const p = (y * w + x) * 4; if (Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 36) n++; } return n; }

module.exports = ({ hands, take, peek = async () => null, log = () => {} }) => {
  let spots = new Map(), last = null;
  /** The words in the picture, with real places. */
  async function words(o) { const s = await take(o); return { ...s, lines: s.read ? await s.read().catch((e) => { log('reader: ' + e.message); return []; }) : [] }; }
  return {
    known, spotIn, differs, words,
    /** The place of something from the last list that has no life of its own, only a place. */
    at: (id) => spots.get(Number(id)), clear() { spots = new Map(); },
    async everything(o = {}) {
      const r = await hands.readWindow(undefined, { limit: 500, rest: true, boxes: true }).catch(() => ({ items: [] })), items = (r.items || []).map((i) => ({ ...i })), s = await words({ screen: o.screen }); let id = items.reduce((m, i) => Math.max(m, i.id), 0); spots = new Map();
      for (const l of s.lines) if (!known(l, items)) { spots.set(++id, { at: mid(l.box), name: l.text }); items.push({ id, kind: 'text', name: l.text, at: mid(l.box), in: 'picture' }); }
      return { window: r.window || '', items: items.map(({ box, ...i }) => i), screens: s.screens, view: s.view };
    },
    /** Finds words anywhere on the screens, first on the one you work on. pick: the same judge as for buttons. */
    async find(want, pick) {
      // Two things looked for one right after the other, as when dragging, are read from the same picture.
      const first = last && Date.now() - last.at < 2000 ? last.s : await words({}); last = { s: first, at: Date.now() }; let s = first; for (let n = 0; n <= (first.screens || 1); n++) {
        if (n) { if (n === first.screen || (first.screens || 1) < 2) continue; s = { ...await words({ screen: n }) }; }
        const l = s.lines.map((x, k) => ({ id: 0, kind: 'text', name: x.text, k })), hit = pick(l, want); if (hit) return { kind: 'text', name: hit.name, at: spotIn(s.lines[hit.k], want), seen: true, score: hit.score };
      } return null;
    },
    /** Did it do anything? Gives back a function that waits a moment for a change and says so in one sentence. */
    async watch() {
      last = null;
      const sig = async () => (await hands.windows().catch(() => [])).map((w) => `${w.id}${w.active ? '*' : ''}${w.title}`).join('|'), front = async () => (await hands.windows().catch(() => [])).find((w) => w.active && !/jarvis/i.test(w.app)), a = await sig(), f0 = await front(), p = await peek().catch(() => null);
      return async (most = 1400) => {
        const end = Date.now() + most; for (let k = 0; ; k++) {
          await new Promise((ok) => setTimeout(ok, k ? 260 : 180)); if (await sig() !== a) { const f = await front(); return f && f.title !== f0?.title ? ` Now in front: ${f.title.slice(0, 90)}.` : ' The windows changed.'; }
          if (p) { const q = await peek().catch(() => null); if (!q || differs(p.px, q.px, p.w, p.h, [...p.skip || [], ...q.skip || []]) > 5) return ''; } else return '';
          if (Date.now() > end) return NOTHING;
        }
      };
    },
  };
};
Object.assign(module.exports, { known, spotIn, differs, NOTHING });
