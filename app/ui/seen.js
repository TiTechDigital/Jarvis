// Draws what he recognises, in light, on top of you: the net on a face, the bones of a body, hands, things in their frames.
// Between two looks everything glides on, so it does not jump.
import { over } from './reading.js';
const BONES = [[11, 12, 0], [11, 23, 1], [12, 24, 1], [23, 24, 2], [11, 13, 1], [12, 14, 1], [13, 15, 2], [14, 16, 2], [15, 19, 3], [16, 20, 3], [23, 25, 3], [24, 26, 3], [25, 27, 4], [26, 28, 4], [27, 31, 5], [28, 32, 5]];
const FINGERS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, near = (x, w) => Math.exp(-x * x / (w * w));
const mid = (a, b, k = .5) => a.map((v, i) => v + (b[i] - v) * k);

/** 1 as long as somebody is there, then fading to 0. Whoever is looked at less often is kept for longer. */
export const there = (o, now) => cl((o.seen + o.keep - now) / 400);
export class Seen {
  constructor(light) { Object.assign(this, { L: light, faces: [], bodies: [], hands: [], things: [], net: null, lines: null, t: 0, moving: 0 }); }
  /** Something new was seen. Who is close to somebody from before is taken for the same. */
  put(kind, list, now) {
    if (kind === 'move') { this.L.moved(list.map); this.moving += (list.much - this.moving) * .35; return; }
    if (kind === 'things') return this.follow(list, now); const key = { face: 'faces', body: 'bodies', hands: 'hands' }[kind], step = kind === 'body' ? 4 : 3, old = this[key], used = new Set();
    this[key] = list.map((x) => { const p = kind === 'hands' ? x.points : x, c = [p[0], p[1]]; let best = null, d0 = .22; for (const o of old) { if (used.has(o)) continue; const d = Math.hypot(o.want[0] - c[0], o.want[1] - c[1]); if (d < d0) { d0 = d; best = o; } } if (best) used.add(best); const o = best || { now: p.slice(), born: now, step, keep: 700 }; if (best) { o.every = (o.every ?? now - o.seen) * .6 + (now - o.seen) * .4; o.keep = 700 + Math.max(0, Math.min(1500, o.every) - 300) * 1.4; } Object.assign(o, { want: p, seen: now, gone: 0 }, kind === 'hands' ? { sign: x.sign, sure: x.sure, side: x.side } : {}); return o; });
    for (const o of old) if (!used.has(o) && now - o.seen < 350) this[key].push(o);
  }
  follow(list, now) {
    const used = new Set();
    for (const x of list) { let best = null, d = .2; for (const o of this.things) { if (used.has(o)) continue; const v = over(o.want, x.box) - (o.name === x.name ? 0 : .4); if (v > d) { d = v; best = o; } } if (best) { used.add(best); Object.assign(best, { want: x.box, seen: now, looks: best.looks + 1 }, best.name === x.name ? { sure: x.sure } : x.sure > best.sure + .12 ? { name: x.name, sure: x.sure } : {}); } else { const o = { name: x.name, want: x.box, now: x.box.slice(), born: now, seen: now, sure: x.sure, looks: 1 }; used.add(o); this.things.push(o); } }
    this.things = this.things.filter((o) => now - o.seen < 1100);
  }
  clear() { this.faces = []; this.bodies = []; this.hands = []; this.things = []; }
  /** Everything moves a little towards where it was seen last. Who stands still is still: what a point trembles is not followed, a real move is, and at once. */
  glide(now) {
    const dt = Math.min(.1, (now - this.t) / 1000), part = (rate) => 1 - Math.exp(-dt * rate); this.t = now; { const k = part(17); for (const o of this.things) for (let i = 0; i < o.now.length; i++) o.now[i] += (o.want[i] - o.now[i]) * k; }
    for (const l of [this.faces, this.bodies, this.hands]) for (const o of l) {
      const s = o.step, n = o.now.length / s, gap = (i) => Math.hypot(o.want[i * s] - o.now[i * s], o.want[i * s + 1] - o.now[i * s + 1]); let all = 0; for (let i = 0; i < n; i++) all += gap(i) / n;
      for (let i = 0; i < n; i++) { const r = 3 + 16 * sm(.003, .022, l === this.faces ? all : Math.max(all, gap(i))), k = part(r), deep = part(2 + r * .6); for (let c = 0; c < s; c++) o.now[i * s + c] += (o.want[i * s + c] - o.now[i * s + c]) * (c === 2 ? deep : k); }
    }
    const old = (l) => l.filter((o) => now - o.seen < o.keep); this.faces = old(this.faces); this.bodies = old(this.bodies); this.hands = old(this.hands); }

  /** grow 0 to 1: the net runs out from the tip of the nose until it holds the whole face. */
  face(o, grow, now, strong = 1) {
    if (!this.net || !o) return; const L = this.L, c = L.cover, p = [], n = o.now.length / 3; for (let i = 0; i < n; i++) p.push(L.spot(o.now[i * 3], o.now[i * 3 + 1], .04 - o.now[i * 3 + 2] * c[0] * 1.3));
    const tip = p[4], size = Math.hypot(p[10][0] - p[152][0], p[10][1] - p[152][1]) || .1, d = p.map((q) => Math.hypot(q[0] - tip[0], q[1] - tip[1]) / size / .72), at = grow * 1.12, sweep = grow >= 1 ? (now / 1000 % 3.4) / 1.5 : 9, fade = strong * there(o, now);
    for (let i = 0; i < this.net.length; i += 2) { const a = this.net[i], b = this.net[i + 1], m = (d[a] + d[b]) / 2; if (m > at) continue; const f = near(at - m, .09) * (grow < 1 ? 1 : 0), s = near(sweep - m, .1); L.line(p[a], p[b], .6 + f * .8, (.42 + f * 1.7 + s * .9) * fade, f * .75); if (f > .5 && i % 6 === 0) L.dot(p[a], 1.8, f * 1.3 * fade, .5); }
    for (let i = 0; i < this.lines.length; i += 2) { const a = this.lines[i], b = this.lines[i + 1]; if (Math.max(d[a], d[b]) < at) L.line(p[a], p[b], 1.25, 1.35 * fade); }
    if (grow > .55) { const k = sm(.55, 1, grow), m = mid(p[10], p[152]), r = size * .84 * (1.25 - .25 * k), q = Math.atan2(p[263][1] - p[33][1], p[263][0] - p[33][0]); this.dial(m, r, q, now, k * fade); }
  }
  /** Two thin rings that turn with the head. */
  dial(m, r, q, now, k) { const L = this.L, T = now / 1000; for (const [R, from, to, w, b, s] of [[r, 0, .3, 1.5, .9, .05], [r, .5, .8, 1.5, .9, .05], [r * 1.07, .12, .62, .6, .5, -.03], [r * 1.07, .74, .95, .6, .5, -.03]]) { let a = null; const n = Math.ceil((to - from) * 80 * k); for (let i = 0; i <= n; i++) { const g = (from + (to - from) * i / 80 / (to - from) + T * s) * 6.2832 + q, x = [m[0] + Math.cos(g) * R, m[1] + Math.sin(g) * R, m[2]]; if (a) L.line(a, x, w, b * k); a = x; } } for (let i = 0; i < 60; i++) { const g = i / 60 * 6.2832 + q, c = Math.cos(g), s = Math.sin(g), l = i % 15 ? .012 : .03; L.line([m[0] + c * r * .97, m[1] + s * r * .97, m[2]], [m[0] + c * (r * .97 - l), m[1] + s * (r * .97 - l), m[2]], .6, (i % 15 ? .3 : .9) * k); } }

  /** grow 0 to 1: from the chest out to the hands and feet, bone after bone. */
  body(o, grow, now, strong = 1) {
    if (!o) return; const L = this.L, p = [], ok = []; for (let i = 0; i < 33; i++) { const x = o.now[i * 4], y = o.now[i * 4 + 1]; p.push(L.spot(x, y, .06)); ok.push(o.want[i * 4 + 3] > .5 && y < 1.04 && y > -.04); } const at = grow * 6.4, T = now / 1000, fade = strong * there(o, now);
    const bone = (a, b, lv, wide = 2) => { const k = cl(at - lv); if (!k) return; const e = mid(a, b, k), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * .016, ny = dx / l * .016, hot = k < 1 ? .7 : 0; L.line(a, e, wide, (.95 + (k < 1 ? .8 : 0)) * fade, hot); for (const s of [-1, 1]) L.line([a[0] + nx * s, a[1] + ny * s, a[2]], [e[0] + nx * s * .7, e[1] + ny * s * .7, e[2]], .6, .42 * fade); if (k < 1) L.dot(e, 5, 1.8 * fade, .6); else { const q = (T * .8 + lv * .37) % 1; L.dot(mid(a, b, q), 2.6, Math.sin(q * 3.1416) * 1.3 * fade); } };
    const S = mid(p[11], p[12]); if (ok[11] && ok[12]) { const H = ok[23] && ok[24] ? mid(p[23], p[24]) : null, ear = mid(p[7], p[8]), head = ok[0] ? [ear[0] * .7 + p[0][0] * .3, ear[1] * .7 + p[0][1] * .3, .06] : null; if (H) bone(S, H, .2, 2.6); if (head) { const r = Math.max(.05, Math.hypot(p[7][0] - p[8][0], p[7][1] - p[8][1]) * .78, Math.hypot(head[0] - S[0], head[1] - S[1]) * .52), up = mid(S, head, Math.max(.1, 1 - r / Math.max(.01, Math.hypot(S[0] - head[0], S[1] - head[1])))); bone(S, up, .8, 2.6); if (at > 1.8) L.ring(head, r, cl(at - 1.8), 1.6, .9 * fade); } }
    for (const [a, b, lv] of BONES) if (ok[a] && ok[b]) bone(p[a], p[b], lv); const seen = new Set(BONES.flatMap(([a, b, lv]) => ok[a] && ok[b] && at > lv ? [a, ...(at > lv + 1 ? [b] : [])] : [])); for (const i of seen) { L.dot(p[i], 4.2, 1.25 * fade); L.ring(p[i], .026, 1, .7, .55 * fade); }
  }
  /** part 0 to 1: how long a sign has been held, shown as a ring round the palm. */
  hand(o, grow, now, strong = 1, part = 0, ring = true, thin = 1) {
    if (!o) return; const L = this.L, p = []; for (let i = 0; i < 21; i++) p.push(L.spot(o.now[i * 3], o.now[i * 3 + 1], .08 - o.now[i * 3 + 2] * L.cover[0])); const fade = strong * there(o, now), T = now / 1000;
    FINGERS.forEach(([a, b], i) => { const k = cl(grow * 5.4 - (i % 4) - (a ? .6 : 0)); if (k) { L.line(p[a], mid(p[a], p[b], k), 1.7, (.85 + (k < 1 ? .9 : 0)) * fade * thin, k < 1 ? .6 : 0); const q = (T * .7 + i * .13) % 1; L.dot(mid(p[a], p[b], q), 1.8, .5 * Math.sin(q * 3.1416) * fade * thin * (k === 1)); } }); p.forEach((q, i) => { if (grow * 5 > (i % 4 || 4) - .5) L.dot(q, i % 4 === 0 && i ? 4.4 : 3.1, 1.15 * fade * thin); });
    const m = mid(p[0], p[9]), r = Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1]) * 1.02; if (grow >= .9 && ring) L.ring(m, r, 1, .6, .28 * fade); if (part > 0) L.ring(m, r, part, 3, 1.5 * fade, part >= 1 ? 0 : .35);
  }
  /** A frame that closes in on a thing. Gives back where its name belongs. */
  thing(o, now, strong = 1) {
    const L = this.L, [x, y, w, h] = o.now, k = 1 - Math.pow(1 - cl((now - o.born) / 520), 3), wide = 1 + (1 - k) * .5, a = L.spot(x + w / 2 + w / 2 * wide, y + h / 2 - h / 2 * wide, .06), b = L.spot(x + w / 2 - w / 2 * wide, y + h / 2 + h / 2 * wide, .06), l = Math.min(.13, (b[0] - a[0]) * .26, (a[1] - b[1]) * .26), fade = strong * k * cl((o.seen + 1100 - now) / 500), hot = (1 - k) * .8;
    for (const [px, py, sx, sy] of [[a[0], a[1], 1, -1], [b[0], a[1], -1, -1], [a[0], b[1], 1, 1], [b[0], b[1], -1, 1]]) { L.line([px, py, .06], [px + sx * l, py, .06], 2.1, 1.25 * fade, hot); L.line([px, py, .06], [px, py + sy * l, .06], 2.1, 1.25 * fade, hot); } for (const [u, v] of [[[a[0], a[1]], [b[0], a[1]]], [[b[0], a[1]], [b[0], b[1]]], [[b[0], b[1]], [a[0], b[1]]], [[a[0], b[1]], [a[0], a[1]]]]) L.line([...u, .06], [...v, .06], .5, .2 * fade);
    return { at: L.screen(a), fade, name: o.name };
  }
  /** The pointer your hand moves: a dot in a ring that gets smaller as you pinch. */
  pointer(at, near, down) { const L = this.L, p = [(at[0] * 2 - 1) * L.asp, 1 - at[1] * 2, .05], r = .03 + .07 * cl((near - .3) / .8); L.dot(p, down ? 11 : 6.5, down ? 2.6 : 2.1, down ? .5 : 0); L.ring(p, r, 1, 2.4, down ? 2.2 : 1.5, down ? .5 : 0); return p; }
  goal(at, done, now) { const L = this.L, p = [(at[0] * 2 - 1) * L.asp, 1 - at[1] * 2, .04], q = done ? 0 : .5 + .5 * Math.sin(now / 260); L.ring(p, .07 + q * .008, 1, 2, done ? .5 : 1.3, done ? 0 : .8); L.dot(p, done ? 3 : 5, done ? .7 : 1.4, done ? 0 : .8); if (done) L.ring(p, .035, 1, 1, .6); }
}
