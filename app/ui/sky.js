// The colours of the sky outside, as his light has them: the height of the sun, clouds, rain, snow, fog, storm and warmth.
// They are mixed the way eyes see them (Oklab), move slowly, and never get so bright that his words are hard to read.
const lin = (c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, gam = (c) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const lab = (h) => { const [r, g, b] = rgb(h).map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
export const hex = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map((c) => Math.round(clamp(gam(clamp(c))) * 255).toString(16).padStart(2, '0')).join(''); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), shine = (h) => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = shine(a), y = shine(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
// By the height of the sun in degrees: sky, ground, light, glow. The morning and the evening have their own.
const both = [[-18, '#070e2b', '#0e1b47', '#dbe6ff', '#5b86ff'], [-11, '#0c1840', '#1c2560', '#dce2ff', '#6d8cff']], day = [[24, '#0a3f68', '#126a86', '#f1fbff', '#4fd0ee'], [55, '#08497c', '#0f7690', '#f7fdff', '#66dcf6']];
const table = (l) => [...both, ...l, ...day].map(([h, ...c]) => [h, c.map(lab)]);
const UP = table([[-4, '#17284f', '#4d3157', '#ffd5c4', '#86a5f2'], [2, '#1b3a5e', '#64404e', '#ffdda9', '#7ecfe8'], [11, '#114360', '#3a586a', '#fff0cf', '#5ecbe8']]), DOWN = table([[-4, '#1c1545', '#501f50', '#ffc6a0', '#a37dff'], [2, '#2b1f52', '#7c3440', '#ffc48c', '#ff8f70'], [11, '#173a60', '#6b4a49', '#ffe3b6', '#ffb673']]);
const at = (t, h) => { if (h <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (h <= t[i][0]) { const k = (h - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[i][1].map((c, j) => mix(t[i - 1][1][j], c, k)); } return t.at(-1)[1]; };
const INK = lab('#f4f6ff'), T = (h) => lab(h), SLATE = T('#2b4b6b'), WET = [T('#082c47'), T('#125270')], PALE = [T('#35548a'), T('#6280b4')], HAZE = T('#4d6d80'), STORM = [T('#140e3c'), T('#372a72')], ICE = [T('#0a3f74'), T('#dff1ff')], HEAT = [T('#6d4a72'), T('#ffc862')];
/** The four colours for this sky. bright: how much daylight there is. */
export function colours(s) {
  let [sky, ground, light, glow] = mix2(at(DOWN, s.high), at(UP, s.high), clamp(s.rise ?? .5)); const bright = clamp((s.high + 8) / 20), dim = .3 + .7 * bright, { cloud = 0, rain = 0, snow = 0, fog = 0, storm = 0, warm = 0 } = s;
  const dull = (c, k) => [c[0] * (1 - .1 * k), c[1] * (1 - .6 * k), c[2] * (1 - .48 * k)], to = (c, t, k) => mix(c, [mix([c[0]], [t[0]], dim)[0], t[1] * (.45 + .55 * dim), t[2] * (.45 + .55 * dim)], k), grey = cloud * .8;
  sky = to(dull(sky, grey), SLATE, .22 * grey * bright); ground = to(dull(ground, grey), SLATE, .4 * grey * bright); glow = dull(glow, grey * .55); light = dull(light, grey * .5); light[0] = Math.max(light[0], .9);
  const warmer = Math.max(0, warm), colder = Math.max(0, -warm), sunny = 1 - .6 * cloud; ground = to(ground, HEAT[0], .24 * warmer * sunny * bright); light = mix(light, HEAT[1], .85 * warmer * sunny); glow = mix(glow, T('#ff9a26'), .9 * warmer * sunny * bright); sky = to(sky, ICE[0], .3 * colder * dim); ground = to(ground, ICE[0], .34 * colder * dim); light = mix(light, ICE[1], .7 * colder); glow = mix(glow, T('#8fd4ff'), .35 * colder);
  const r = rain * .75; sky = to(sky, WET[0], r); ground = to(ground, WET[1], r); glow = mix(glow, T('#6fb7d6'), r); light = mix(light, T('#dcecf5'), r); const w = .45 + .4 * snow; if (snow) { sky = to(sky, PALE[0], w); ground = to(ground, PALE[1], w); light = mix(light, T('#ffffff'), .8); glow = mix(glow, T('#cfe2ff'), .75); }
  if (fog) { const mid = mix(sky, ground, .5); sky = to(mix(sky, mid, .75 * fog), HAZE, .5 * fog); ground = to(mix(ground, mid, .75 * fog), HAZE, .62 * fog); glow = mix(glow, T('#b9cbd3'), .7 * fog); light = mix(light, T('#eef4f6'), .7 * fog); }
  if (storm) { sky = to(sky, STORM[0], .7); ground = to(ground, STORM[1], .72); glow = mix(glow, T('#a796ff'), .8); light = mix(light, T('#e9e4ff'), .7); }
  // His grey words are the hardest to read. When the sky gets too bright for them, it gets darker, whatever the weather.
  const read = (c) => { c = [...c]; for (let i = 0; i < 60 && contrast(hex(mix(INK, sky, .26)), hex(c)) < 5.4; i++) c[0] -= .008; return c; }; sky = read(sky); ground = read(ground); return [sky, ground, light, glow];
}
const mix2 = (a, b, k) => a.map((c, i) => mix(c, b[i], k));
/** What moves in this sky. sun: where its light comes from, left to right over the day, and how strong it is. */
export function air(s) { const up = clamp((s.high + 7) / 7), low = 1 - clamp((s.high - 6) / 34), way = clamp(s.high, 0, 60) / 60, x = (s.rise ?? .5) > .5 ? -1 : 1, side = Math.abs((s.rise ?? .5) - .5) * 2; return { rain: s.rain || 0, snow: s.snow || 0, fog: s.fog || 0, cloud: s.cloud || 0, wind: s.wind || 0, storm: s.storm || 0, star: clamp((-s.high - 7) / 8) * (1 - (s.cloud || 0)) * (1 - (s.fog || 0)), sunX: x * side * (.35 + .5 * low), sunY: -.55 + 1.5 * Math.sqrt(way), sun: up * (.35 + .65 * low) * (1 - .88 * (s.cloud || 0)) * (1 - (s.fog || 0)) }; }

const NAMES = ['--sky', '--ground', '--light', '--glow'], NONE = { rain: 0, snow: 0, fog: 0, cloud: 0, wind: 0, storm: 0, star: 0, sunX: 0, sunY: 0, sun: 0 };
export class Sky {
  /** threads: his light. root: where the colours are kept. quick(): nobody would see the change, so it happens at once. still: no lightning for who wants less movement. */
  constructor(o) { Object.assign(this, { quick: () => false, still: () => false }, o); this.c = null; this.air = { ...NONE }; this.threads.air = this.air; }
  hear(m) {
    this.m = m; clearTimeout(this.t); if (!m.on) { if (this.c) { this.c = null; for (const n of NAMES) this.root.style.removeProperty(n); } Object.assign(this.air, NONE); this.threads.flash = 0; this.threads.dye(); return; }
    this.want = { c: colours(m), a: air(m) }; if (!this.c || this.quick()) { this.c = this.want.c; Object.assign(this.air, this.want.a); this.put(); } this.go();
  }
  put() { this.c.forEach((c, i) => this.root.style.setProperty(NAMES[i], hex(c))); this.threads.dye(); }
  /** A step towards the sky outside, four times a second, until it is there. That takes about half a minute. */
  go() {
    clearTimeout(this.t); const k = 1 - Math.exp(-.25 / 7); let far = 0; const near = (a, b) => { far = Math.max(far, Math.abs(b - a)); return Math.abs(b - a) < .002 ? b : a + (b - a) * k; };
    if (this.quick()) { this.c = this.want.c; Object.assign(this.air, this.want.a); this.put(); } else { this.c = this.c.map((c, i) => c.map((v, j) => near(v, this.want.c[i][j]))); for (const n in this.want.a) this.air[n] = near(this.air[n], this.want.a[n]); if (far) this.put(); }
    this.lightning(); if (far >= .002) this.t = setTimeout(() => this.go(), 250); else if (this.want.a.storm) this.t = setTimeout(() => this.go(), 1000);
  }
  /** In a storm his threads light up now and then. One slow swell, never a flicker. */
  lightning() { const n = performance.now(); if (!this.want.a.storm || this.still() || this.threads.soft) { this.bolt = 0; return; } if (!this.bolt) this.bolt = n + 4000; else if (n > this.bolt) { this.threads.flash = 1; this.bolt = n + 9000 + Math.random() * 16000; } }
}
