// Puts TiTech Man on: on a stage, where he is built plate by plate, or on you, where every plate follows your face, body and hands.
import { fetchSuit, haveSuit, bones, stand, gaze, boneOf, join, root, scaled, sub, glove, fingers, GLOVE } from './suit.js';
import { there } from './seen.js';
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mid = (a, b, k = .5) => a.map((v, i) => v + (b[i] - v) * k), len = (a) => Math.hypot(...a) || 1e-6, unit = (a) => { const l = len(a); return a.map((v) => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const frame = (x, y, z, w, h = w) => [x[0] * w, x[1] * w, x[2] * w, y[0] * h, y[1] * h, y[2] * h, z[0] * w, z[1] * w, z[2] * w], apply = (q, p) => [0, 1, 2].map((r) => q.m[r] * p[0] + q.m[3 + r] * p[1] + q.m[6 + r] * p[2] + q.at[r]);
const HAND = new Set(['fore', 'foreplates', 'palm', 'back', 'heart', 'seg', 'tip']);
/** When each group of plates finds its place, from first to last. */
const ORDER = {
  head: { skull: 0, neck: .05, collar: .1, nape: .18, back: .25, sides: .32, ears: .4, jaw: .47, crown: .55, forehead: .62, chin: .68, cheeks: .75, temples: .82, brow: .87, face: .93, eyes: 1 },
  glove: { fore: 0, foreplates: .16, palm: .3, back: .44, seg: .55, tip: .8, heart: 1 },
  body: { foot: 0, footplates: .06, shin: .08, shinplates: .16, knee: .2, thigh: .22, thighplates: .3, pelvis: .32, hipplates: .4, abs: .42, ribs: .5, lats: .52, back: .54, chest: .6, collar: .66, upper: .58, pad: .7, upperplates: .66, fore: .68, foreplates: .74, palm: .74, seg: .78, tip: .82, heart: .84, emblem: 1 },
};
const orderOf = (x, set) => x.set === 'head' && set === 'body' ? .8 + .18 * ORDER.head[x.group] : x.set === 'glove' && x.group === 'back' ? (set === 'body' ? .77 : ORDER.glove.back) : ORDER[set][x.group] ?? .5;
/** How far a plate is away before it closes, and how much it is turned: real armour slides a short way and locks. */
const AWAY = .24, TWIST = .05;
/** How he holds his hand while he shows what a hand can do. */
const SHOWS = { hands: (t) => { const k = sm(.60, .97, Math.sin(t * .7)), w = (i) => .06 + .012 * Math.sin(t * .9 + i * .8) + k * (.85 + i * .03); return fingers([w(0), w(1), w(2), w(3)], .05 + k * .9); }, mouse: (t) => { const p = sm(.30, .85, Math.sin(t * 1.25)); return fingers([.18 + p * .3, .62, .72, .8], .25, p); } };

export class Dress {
  constructor(light) { Object.assign(this, { L: light, what: '', yours: new Map(), landed: new Map(), sound: null }); light.set({ suit: 0, fit: 0, lamp: .25, near: 0 }); fetchSuit().catch(() => {}); this.rest = fingers([.24, .30, .36, .42], .35); this.since = 0; }
  /** A size he measures again and again: small differences are only noise, a suit does not breathe in and out like a balloon. */
  size(o, name, v) { const now = performance.now(), m = o.sizes ||= {}, w = m[name]; if (!w) { m[name] = { v, t: now }; return v; } const k = 1.2 + 14 * sm(.05, .20, Math.abs(v / w.v - 1)); w.v += (v - w.v) * (1 - Math.exp(-Math.min(.1, (now - w.t) / 1000) * k)); w.t = now; return w.v; }
  get ready() { return haveSuit(); }
  // ---- on the stage ------------------------------------------------------------------------------
  /** what: 'head', 'body', 'hands' or 'mouse'. He puts himself together where he stands. */
  stand(what, secs = 2) { const L = this.L; if (this.what !== what) { this.what = what; this.landed.clear(); L.set({ fit: 0, suit: 0 }); this.since = performance.now() / 1000; } this.built = false; L.set({ lamp: .5, near: 0 }); L.to('suit', 1, .5); L.to('fit', 1, secs, 'line'); }
  /** Comes apart into a drawing of light, and waits for the real thing: from now on L.V.fill says how much of him is there. */
  open(secs = .9) { this.built = true; this.L.to('fit', 0, secs, 'line'); this.L.to('lamp', 0, .3); }
  /** Eyes and heart light up. */
  wake() { this.L.set({ fit: 1 }); this.L.to('lamp', 1, .35, 'out'); }
  leave(secs = .8) { this.L.to('suit', 0, secs); this.L.to('near', 1, secs, 'in').then(() => { if (this.L.V.suit < .01) this.what = ''; }); }
  // ---- on you ------------------------------------------------------------------------------------------
  /** kind: 'face', 'body' or 'hands'. The plates close around you. */
  wear(kind, secs = 1.7) { if (!this.yours.has(kind) || this.yours.get(kind).off) this.yours.set(kind, { from: performance.now(), secs }); }
  off(kind) { const now = performance.now(); for (const [k, y] of this.yours) if ((!kind || k === kind) && !y.off) y.off = now; }
  /** How much of you is covered, for the lines that would show through. */
  cover(kind, now) { const y = this.yours.get(kind); return y ? sm(.55, 1, this.part(y, now)) : 0; }
  part(y, now) { const a = cl((now - y.from) / 1000 / y.secs); return y.off ? Math.min(a, 1 - cl((now - y.off) / 700)) : a; }

  /** A place in the picture as a place in the room, so that what is nearer still lies over it. */
  spot(x, y, z) { const p = this.L.spot(x, y, z), w = 1 - z / 3; return [p[0] * w, p[1] * w, z]; }
  /** The helmet, from the 478 points of a face. */
  helmet(f) {
    const c = this.L.cover[0], P = (i) => this.spot(f.now[i * 3], f.now[i * 3 + 1], -f.now[i * 3 + 2] * 2 * c * .8), l = P(234), r = P(454), top = P(10), low = P(152), up = sub(top, low); let x = sub(l, r); const w = len(x), h = len(up); x = unit(x); let y = unit(up); const z = unit(cross(x, y)); y = cross(z, x);
    const k = this.size(f, 'head', Math.max(h / 1.30, w / 1.12)), m = mid(l, r), e = mid(top, low), v = dot(sub(e, m), y) + .24 * k; return { m: frame(x, y, z, k), at: [0, 1, 2].map((n) => m[n] + y[n] * v + z[n] * .02 * k) };
  }
  /** The whole suit, from the 33 points of a body. face: a helmet that is known better. */
  figure(b, face) {
    const c = this.L.cover[0], q = b.now, z0 = (q[46] + q[50]) / 2, P = (i) => this.spot(q[i * 4], q[i * 4 + 1], Math.max(-.7, Math.min(.7, -(q[i * 4 + 2] - z0) * 2 * c * .45))), sure = (i, k = .5) => b.want[i * 4 + 3] > k && q[i * 4 + 1] < 1.03;
    const L = P(11), R = P(12), S = mid(L, R), hips = b.want[23 * 4 + 3] > .35 && b.want[24 * 4 + 3] > .35, H0 = hips ? mid(P(23), P(24)) : null, wide = len(sub(R, L)); let x = unit(sub(R, L)), up = H0 ? sub(S, H0) : [0, 1, 0]; const tall = H0 ? len(up) : 0, u = this.size(b, 'body', tall ? Math.max(wide / .424, Math.min(tall / .60, wide / .33)) : wide / .41); let y = unit(up); const z = unit(cross(x, y)); y = cross(z, x);
    const high = tall ? Math.max(.9, Math.min(1.15, tall / u / .557)) : 1.02, U = (p) => p.map((v) => v / u), s = U(S), torso = { m: frame(x, y, z, 1.04, high), at: [0, 1, 2].map((n) => s[n] - y[n] * (1.565 * high)) }, h = s.map((v, n) => v - y[n] * .557 * high), low = { m: frame(x, y, z, 1.04), at: h.map((v, n) => v - y[n] * 1.008) };
    const side = (k, [sh, el, wr, hi, kn, an, to]) => { const far = (from, d, o = 0) => from.map((v, n) => v - y[n] * d + x[n] * k * o), a = U(P(sh)).map((v, n) => v + x[n] * k * .03 + y[n] * .01), e = sure(el, .3) ? U(P(el)) : far(a, .293, .07), w = sure(el, .3) && sure(wr, .3) ? U(P(wr)) : far(e, .26, .02), p = far(h, 0, .120), g = sure(kn) ? U(P(kn)) : far(p, .433, .014), f = sure(kn) && sure(an) ? U(P(an)) : far(g, .474, .016), t = sure(to) && sure(an) ? U(P(to)) : f.map((v, n) => v + z[n] * .2); return { shoulder: a, elbow: e, wrist: w, hip: p, knee: g, ankle: f, toe: t, arm: sure(el, .3), fore: sure(el, .3) && sure(wr, .3), leg: hips && sure(kn), shin: hips && sure(kn) && sure(an) }; };
    const n0 = P(0), a = P(8), d = P(7), ear = mid(a, d); let hx = unit(sub(a, d)), hz = unit(sub(n0, ear)); const hy = unit(cross(hz, hx)); hz = unit(cross(hx, hy)); const hk = this.size(b, 'head', Math.max(.100, Math.min(.160, len(sub(a, d)) / u / 1.12))), skull = face ? { m: face.m.map((v) => v / u), at: U(face.at) } : { m: frame(hx, hy, hz, hk), at: U(ear).map((v, n) => v + hy[n] * .02 * hk + hz[n] * .02) };
    const j = { torso, hips: low, skull, front: z, up: y, right: x, sides: [side(1, [12, 14, 16, 24, 26, 28, 32]), side(-1, [11, 13, 15, 23, 25, 27, 31])] }; return { u, at: bones(j), hips, sides: j.sides };
  }
  /** The glove, from the 21 points of a hand. */
  hand(h) { const c = this.L.cover[0], p = []; for (let i = 0; i < 21; i++) p.push(this.spot(h.now[i * 3], h.now[i * 3 + 1], .1 - h.now[i * 3 + 2] * 2 * c * .8)); return { p, side: h.side === 'Left' ? 1 : -1 }; }

  /** Thin rings of light around the stage. The far half is drawn before him, the near half after him. */
  stage(now) {
    const L = this.L, V = L.V, w = this.what, k = V.suit * V.shine * (1 - V.near), T = now / 1000; if (!w || k < .01 || !haveSuit()) return; const tall = w === 'head' ? [-1.45, 1.1, 1.25] : w === 'body' ? [0, 2, .62] : [-.02, .56, .24], R = root(0, w === 'body' ? .10 : .06, V.zoom, [V.x, V.y, 0], w === 'head' ? [0, -.12, 0] : w === 'body' ? [0, 1.02, 0] : [0, .29, 0]), front = [];
    const hoop = (y, r, from, to, wide, bright, hot = 0) => { let a = null; const n = Math.max(6, Math.ceil(72 * (to - from))); for (let i = 0; i <= n; i++) { const g = (from + (to - from) * i / n) * 6.2832, b = apply(R, [Math.cos(g) * r, y, Math.sin(g) * r]); if (a) { const x = [a, b, wide, bright * k * (Math.sin(g) > 0 ? 1 : .55), hot]; if (Math.sin(g) > 0) front.push(x); else L.line(...x); } a = b; } };
    hoop(tall[0], tall[2], 0, 1, 1.1, .75); hoop(tall[0], tall[2] * 1.13, T * .04, T * .04 + .3, 2, .9); hoop(tall[0], tall[2] * 1.13, T * .04 + .5, T * .04 + .8, 2, .9); hoop(tall[0], tall[2] * 1.24, -T * .03, -T * .03 + .62, .6, .4);
    if (this.built && V.fill > .002 && V.fill < .995) { const y = tall[0] + (tall[1] - tall[0]) * V.fill; hoop(y, tall[2] * .92, 0, 1, 1.4, 1.1, .85); hoop(y + (tall[1] - tall[0]) * .012, tall[2] * .92, 0, 1, .6, .5, .85); } L.behind(); for (const x of front) L.line(...x);
  }
  // ---- every picture ------------------------------------------------------------------------------------------
  /** Collects where every plate is now. strong: how much of the camera's picture is there. */
  put(now, seen, strong) {
    this.stage(now);
    const L = this.L, V = L.V, talk = V.lvl, all = [], T = now / 1000; if (!haveSuit()) return L.wear(null);
    if (this.what && V.suit > .004) {
      const w = this.what, grow = 1 + V.near * .12; let R, at, set = w; if (w === 'head') { R = root(V.turn, .05, V.zoom * grow, [V.x, V.y, 0], [0, -.12, 0]); at = { head: [scaled(1)] }; }
      else if (w === 'body') { R = root(V.turn, .04, V.zoom * grow, [V.x, V.y, 0], [0, 1.02, 0]); at = bones(stand(T, { look: gaze(T - this.since) })); const g = glove(this.rest, 1), H = at.hand.map((b) => join(b, scaled(GLOVE))); for (const k in g) at[k] = H.flatMap((b, i) => g[k].map((e) => ({ ...join(b, e), late: i * .02 }))); }
      else { set = 'glove'; const flip = { m: [-1, 0, 0, 0, -1, 0, 0, 0, 1], at: [0, 0, 0] }, tilt = w === 'mouse' ? .5 : .1; R = join(root((w === 'mouse' ? -2.3 : -1.5708) + V.turn, tilt, V.zoom * grow, [V.x, V.y, 0], [0, .29, 0]), flip); at = { fore: [{ m: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [0, 0, 0] }] }; const g = glove(SHOWS[w](T), 1), b = scaled(GLOVE * 1.02, [0, -.272, 0]); for (const k in g) at[k] = g[k].map((e) => join(b, e)); }
      const build = this.built ? V.fill : 0; all.push({ id: 'stage', set, R, at, on: V.suit * V.shine, lamp: V.lamp + talk * .9, far: 1, now, k: (o) => Math.max(this.step(V.fit, o), this.built ? this.step(build / .985, o) : 0), ghost: 1 });
    }
    if (strong > .01) {
      const face = this.yours.get('face'), body = this.yours.get('body'), hands = this.yours.get('hands'), mine = (y) => { const p = this.part(y, now); return (o) => this.step(p, o); }, fade = (o) => strong * there(o, now), lamp = .9 + talk * .8; let helm = false;
      if (body) seen.bodies.forEach((b, i) => { const f = face && seen.faces.length === seen.bodies.length ? seen.faces[i] : seen.bodies.length === 1 && face ? seen.faces[0] : null, F = this.figure(b, f && now - f.seen < f.keep - 300 ? this.helmet(f) : null), at = F.at; helm ||= !!f; const near = (k) => hands && seen.hands.find((h) => { const w = this.L.spot(h.now[0], h.now[1]), e = apply(scaled(F.u), F.sides[k].wrist); return Math.hypot(w[0] - e[0], w[1] - e[1]) < .3 * F.u; }), g = glove(this.rest, 1); for (const n in g) at[n] = [0, 1].flatMap((k) => near(k) || !F.sides[k].fore ? [] : g[n].map((e) => join(join(at.hand[k], scaled(GLOVE)), e)));
        const show = (k, i2) => { const s = F.sides[i2]; return k === 'arm' ? s.arm : k === 'fore' ? s.fore : k === 'thigh' ? s.leg : k === 'shin' ? s.leg : k === 'foot' ? s.shin : true; }; for (const k of ['arm', 'fore', 'thigh', 'shin', 'foot']) at[k] = at[k].filter((_, n) => show(k, n)); if (!F.hips) at.hips = []; all.push({ id: 'body' + i, set: 'body', R: scaled(F.u), at, on: fade(b), lamp, k: mine(body) }); });
      if (face && !(helm && body)) seen.faces.forEach((f, i) => { if (!body) all.push({ id: 'face' + i, set: 'head', R: this.helmet(f), at: { head: [scaled(1)] }, on: fade(f), lamp, k: mine(face), bare: true }); });
      if (hands) seen.hands.forEach((h, i) => { const { p, side } = this.hand(h); all.push({ id: 'hand' + i, set: 'glove', R: scaled(1), at: glove(p, side), unit: len(sub(p[0], p[9])), on: fade(h), lamp: lamp + (h.sign === 'Open_Palm' ? .7 : 0), k: mine(hands) }); });
    }
    for (const [k, y] of this.yours) if (y.off && now - y.off > 750) this.yours.delete(k);
    if (!all.length) return L.wear(null); L.wear((part) => { const out = []; for (const a of all) this.place(a, part, now, out); return out.length ? out : null; });
  }
  /** 0: still away, 1: in its place. */
  step(p, order) { const span = .2, k = cl((p * (1 + span) - order) / span); return k > .9999 ? 1 : k; }
  place(a, part, now, out) {
    if (a.set !== 'body' && part.set !== a.set && !(a.set === 'glove' && HAND.has(part.group))) return; if (part.set === 'head' && (part.group === 'collar' ? a.set !== 'head' || a.bare : a.bare && part.group === 'neck')) return; const list = a.at[boneOf(part)]; if (!list) return; const order = a.bare && part.group === 'skull' ? .6 : orderOf(part, a.set);
    list.forEach((b, i) => {
      if (part.side >= 0 && part.side !== (b.s ?? i)) return;
      const o = order + (b.f !== undefined ? b.f * .02 : 0) + (b.late || 0), k = a.k(Math.min(1, o)), e = 1 - Math.pow(1 - k, 3), id = a.id + part.name + i; let heat = 0; if (k >= 1) { const t = this.landed.get(id) ?? (this.landed.set(id, now), now); heat = part.mat === 2 || part.mat === 5 ? 0 : Math.exp(-(now - t) / 260) * .9; } else if (this.landed.has(id)) this.landed.delete(id);
      let q = b; const gone = 1 - e; if (gone > .001) { const c = apply(b, part.mid), s = a.unit ? a.unit : a.set === 'head' ? 1 : a.set === 'glove' ? .17 : .42, way = a.set === 'head' ? [c[0] * 1.25, c[1] * .9 + (part.group === 'face' ? .5 : 0), c[2] * .9 + (part.group === 'neck' ? 0 : .1)] : a.set === 'body' ? [(c[0] - a.at.torso[0].at[0]) * 1.5, (c[1] - a.at.torso[0].at[1] - 1.05) * .75, (c[2] - a.at.torso[0].at[2]) * 2.4] : unit(a.unit ? sub(c, a.at.palm[0].at) : [c[0] * 3, (c[1] + .29) * 1.6, c[2] * 3]).map((v) => v * 1); const t = gone * TWIST * (i % 2 ? -1 : 1), C = Math.cos(t), N = Math.sin(t), m = b.m, r = [m[0] * C - m[6] * N, m[1] * C - m[7] * N, m[2] * C - m[8] * N, m[3], m[4], m[5], m[0] * N + m[6] * C, m[1] * N + m[7] * C, m[2] * N + m[8] * C], at = [0, 1, 2].map((n) => c[n] + way[n] * s * gone * AWAY - (r[n] * part.mid[0] + r[3 + n] * part.mid[1] + r[6 + n] * part.mid[2])); q = { m: r, at }; }
      const g = 1 - sm(.35, .9, k), w = join(a.R, q); w.ghost = g > .001 ? 1 : 0; w.on = a.on * (g > .001 ? (a.ghost ? .34 + .5 * k : Math.min(1, k * 3) * .8) * Math.min(1, g * 1.6) : 1); w.heat = heat; w.lum = k >= 1 ? a.lamp : 0; if (w.on > .004) out.push(w); if (g > .001 && g < .999) { const y = { ...w, ghost: 0, on: a.on * (1 - g), lum: 0, heat: part.mat === 2 || part.mat === 5 ? 0 : .5 * (1 - g) }; if (y.on > .1) out.push(y); }
    });
  }
}
