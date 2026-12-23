// What the points mean: which fingers are up, whether you pinch, whether you are there, and what your hand wants from the mouse.
// No screen and no camera in here, so all of it can be tested.
const gap = (p, a, b, shape) => Math.hypot((p[a * 3] - p[b * 3]) * shape, p[a * 3 + 1] - p[b * 3 + 1]);
/** One hand in numbers. shape is width by height of the picture. Lengths are measured in hand sizes, so distance to the camera does not matter. */
export function hand(p, shape = 16 / 9) {
  const size = Math.max(1e-4, gap(p, 0, 9, shape), gap(p, 5, 17, shape) * 1.25), d = (a, b) => gap(p, a, b, shape) / size, up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([tip, mid]) => d(tip, 0) > d(mid, 0) * 1.12);
  return { size, up, pinch: d(4, 8), pinch2: d(4, 12), reach: d(8, 5), reach2: d(12, 9), fist: [8, 12, 16, 20].every((t) => d(t, 0) < 1.3) && !up.some(Boolean), at: [(p[15] + p[27]) / 2, (p[16] + p[28]) / 2] };   // the knuckles stay where they are when you pinch
}

/** Takes the shaking out of a number without making it lag when it moves fast. (The "one euro" filter.) */
export class Steady {
  constructor(calm = 1.1, quick = 5) { this.calm = calm; this.quick = quick; this.x = null; }
  put(x, t) { if (this.x === null || t - this.t > 400) { this.x = x; this.v = 0; this.t = t; return x; } const dt = Math.max(1, t - this.t) / 1000, a = (c) => 1 / (1 + 1 / (6.2832 * c * dt)); this.v += ((x - this.x) / dt - this.v) * a(1.2); this.x += (x - this.x) * a(this.calm + this.quick * Math.abs(this.v)); this.t = t; return this.x; }
}

/** Your hand as a mouse. Move it to point, pinch thumb and first finger to click, keep pinching to drag, thumb and middle finger for the right button, two fingers up to scroll, a fist lets go. */
export class HandMouse {
  constructor({ shape = 16 / 9, room = [.2, .2, .8, .72] } = {}) { Object.assign(this, { shape, room, fx: new Steady(), fy: new Steady(), on: false, down: '', since: 0, seen: 0, hold: null, still: 0, at: [.5, .5], roll: null, beat: 40 }); }
  /** p: 21 points, or null when no hand is there. Says what to do now: { at, press, release, wheel, on }. */
  put(p, t) {
    // On a slow computer the looks are further apart. A hand is only gone when several of them in a row were empty.
    const out = {}, gap = Math.max(260, Math.min(900, this.beat * 3.2)); if (this.look && t > this.look) this.beat += (Math.min(600, t - this.look) - this.beat) * .2; this.look = t; if (!p) { if (t - this.seen > gap) Object.assign(out, this.letGo()); return { ...out, on: this.on }; }
    const h = hand(p, this.shape), fresh = t - this.seen > gap; this.seen = t; if (fresh) { this.since = t; this.fx.x = this.fy.x = null; }
    if (h.fist) return { ...this.letGo(), on: false }; if (t - this.since < 140) return { on: false }; this.on = true;
    const [a, b, c, d] = this.room, x = this.fx.put(Math.min(1, Math.max(0, (1 - h.at[0] - a) / (c - a))), t), y = this.fy.put(Math.min(1, Math.max(0, (h.at[1] - b) / (d - b))), t);
    const two = h.up[0] && h.up[1] && !h.up[2] && !h.up[3] && !this.down && h.pinch > .5 && h.pinch2 > .5;
    if (two) { if (this.roll === null) this.roll = y; const n = Math.trunc((y - this.roll) / .035); if (n) { this.roll += n * .035; out.wheel = n; } return { ...out, on: true, two }; } this.roll = null;
    // reach: when you only point, the thumb rests on the folded middle finger, and that is no click.
    if (!this.down) { if (h.pinch < .34 && h.pinch <= h.pinch2 && h.reach > .36) this.down = out.press = 'left'; else if (h.pinch2 < .3 && h.reach2 > .46) this.down = out.press = 'right'; if (out.press) this.hold = [x, y]; }
    else if ((this.down === 'left' ? h.pinch : h.pinch2) > .5) { out.release = this.down; this.down = ''; this.hold = [x, y]; this.still = t + 260; }
    // A click must not slip: the pointer waits until you clearly move on.
    if (this.hold) { if (Math.hypot(x - this.hold[0], y - this.hold[1]) > (this.down ? .025 : .05) || (!this.down && t > this.still)) this.hold = null; else return { ...out, at: this.at, on: true, near: h.pinch }; }
    this.at = [x, y]; return { ...out, at: this.at, on: true, near: h.pinch };
  }
  letGo() { const out = this.down ? { release: this.down } : {}; Object.assign(this, { down: '', hold: null, on: false, roll: null }); return out; }
}

/** A sign counts when you hold it for a moment, and only once until you let go. */
export class Signs {
  constructor(ms = { Open_Palm: 450, Thumb_Up: 750, Thumb_Down: 750, Pointing_Up: 750, Victory: 700 }) { Object.assign(this, { ms, name: '', from: 0, last: 0, done: '', n: 0 }); }
  /** hands: what was seen. Says { name, part 0..1, now }: now is the one moment it counts. */
  put(hands, t) {
    const best = hands.filter((h) => h.sure > .5 && this.ms[h.sign]).sort((a, b) => b.sure - a.sure)[0]?.sign || '';
    if (!best || best !== this.name) { if (this.name && t - this.last < 220) return { name: this.name, part: this.part || 0 }; if (best !== this.done && t - this.last > 220) this.done = ''; Object.assign(this, { name: best, from: t, last: t, n: best ? 1 : 0, part: 0 }); return { name: best, part: 0 }; }
    this.last = t; this.n++; this.part = Math.min(1, (t - this.from) / this.ms[best]); const now = this.part >= 1 && this.n > 2 && this.done !== best; if (now) this.done = best; return { name: best, part: this.done === best && !now ? 1 : this.part, now };
  }
}

/** Are you there? Coming counts after a second, going after twenty, so leaning over is not leaving. */
export class Presence {
  constructor({ come = 900, go = 20000 } = {}) { Object.assign(this, { come, go, here: null, from: 0, last: 0, left: 0 }); }
  put(n, t) { if (n > 0) { if (!this.from) this.from = t; this.last = t; if (this.here !== true && t - this.from >= this.come) { const away = this.here === false ? t - this.left : 0; this.here = true; return { here: true, away }; } } else { if (t - this.last > 1500) this.from = 0; if (this.here !== false && t - (this.last || (this.last = t)) >= this.go) { this.here = false; this.left = this.last; return { here: false }; } } return null; }
}

/** How much two frames cover the same place, 0 to 1. */
export const over = (a, b) => { const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])), i = x * y; return i / (a[2] * a[3] + b[2] * b[3] - i || 1); };
/** One thing sometimes gets two names. The surer one stays. */
export const single = (l) => [...l].sort((a, b) => b.sure - a.sure).filter((x, i, s) => !s.slice(0, i).some((y) => over(x.box, y.box) > .6));

/** The frame around 21 points of a hand. An empty hand is sometimes taken for an umbrella or a kite, so what is just the hand itself does not count. */
export const frame = (p) => { let a = 1, b = 1, c = 0, d = 0; for (let i = 0; i < p.length; i += 3) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c - a, d - b]; };
export const apart = (l, hands) => l.filter((x) => x.name === 'person' || !hands.some((h) => over(x.box, h) > .45));

/** Things flicker in and out of sight. Only what was seen in most of the last looks counts. */
export class Things {
  constructor(keep = 5, need = 3) { this.keep = keep; this.need = need; this.looks = []; }
  put(list, t) { this.looks.push({ list, t }); this.looks = this.looks.slice(-this.keep); return this.sure(); }
  sure() { const n = {}; for (const { list } of this.looks) { const c = {}; for (const x of list) c[x.name] = (c[x.name] || 0) + 1; for (const k in c) (n[k] ||= []).push(c[k]); } return Object.entries(n).filter(([, l]) => l.length >= Math.min(this.need, this.looks.length)).map(([name, l]) => ({ name, count: l.sort((a, b) => a - b)[l.length >> 1] })); }
}
/** 33 points of a body: is the upper half there, and does it stand or sit? Empty when that is not clear, like in a lunge. */
export function posture(p) { if (!p) return null; const seen = (i) => p[i * 4 + 3] > .6 && p[i * 4 + 1] < 1.02, y = (i) => p[i * 4 + 1]; const chest = seen(11) && seen(12), hips = seen(23) && seen(24), knees = seen(25) && seen(26); const long = Math.abs((y(23) + y(24)) / 2 - (y(11) + y(12)) / 2), drop = (y(25) + y(26)) / 2 - (y(23) + y(24)) / 2; return { chest, how: chest && hips && knees && long > .01 ? drop > long * .62 ? 'standing' : drop < long * .3 && Math.abs(y(25) - y(26)) < long * .25 ? 'sitting' : '' : '' }; }
const MANY = { person: 'people', knife: 'knives', mouse: 'computer mice', 'wine glass': 'wine glasses', couch: 'couches', toothbrush: 'toothbrushes', bus: 'buses', sandwich: 'sandwiches', bench: 'benches', scissors: 'pairs of scissors', skis: 'pairs of skis', sheep: 'sheep' }, ONE = { mouse: 'a computer mouse', tv: 'a screen', scissors: 'a pair of scissors', skis: 'a pair of skis', broccoli: 'broccoli', 'cell phone': 'a phone', 'potted plant': 'a plant' }, NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const called = ({ name, count = 1 }) => count > 1 ? `${NUM[count] || count} ${name === 'cell phone' ? 'phones' : name === 'tv' ? 'screens' : MANY[name] || name + 's'}` : name === 'person' ? 'one person' : ONE[name] || `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
export const row = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
