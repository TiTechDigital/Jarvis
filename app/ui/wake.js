// The awakening. A mind of a few thousand neurons switches on inside instrument rings, says what is ready,
// lets us dive through it, spells his name and weaves itself into the threads he lives in afterwards.
export const TIMES = { grow: 2.3, say: { a: 2.6, v1: 6.1, v2: 7.25, v3: 8.4, v4: 9.55, b: 16.1, c: 17.55, d: 20.7, e: 22.35 }, dive: 10.9, flash: 13.6, hit: 15.35, weave: 18.9, end: 25 };
/** Builds the scene in a box and returns draw(t). Everything lives in here, so nothing stays in memory afterwards. */
export async function wake({ box, word: WORD, tags: texts = [], hint = '', level = () => 0, times = {} }) {
const TL = { ...TIMES, ...times };
const TW = 128, TH = 64, N = 6400, DUST = 1700, ALL = N + DUST;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const io = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, outE = (x) => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x), outC = (x) => 1 - Math.pow(1 - x, 3);
let sd = 7; const rnd = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, gs = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
const wave3 = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) + Math.sin(y * 3.7 - z * 2.3 + 1.3) + Math.sin(z * 4.1 + x * 2.2 + 4.1);

// ---- the shape of the mind ---------------------------------------------------------
const S = new Float32Array(N * 3), born = new Float32Array(N), seed = new Float32Array(ALL), hue = new Float32Array(ALL), big = new Float32Array(ALL), shell = new Float32Array(N), links = [];
function mind() {
  let i = 0; const put = (x, y, z, sh) => { S[i * 3] = x; S[i * 3 + 1] = y; S[i * 3 + 2] = z; shell[i] = sh; return i++; };
  while (i < 3300) { const u = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u), x = q * Math.cos(a), y = u, z = q * Math.sin(a), n = wave3(x, y, z); if (n < -.35 && rnd() > .1) continue; const r = 1 + .035 * n + .02 * gs(); put(x * r, y * r, z * r, 1); }
  const sh = i; near(S, 0, sh, 3, .17, 0);
  for (let k = 0; k < 100; k++) {   // axons: from the middle out to the shell, slightly curved
    const u = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u, q * Math.sin(a)], b = [gs() * .28, gs() * .28, gs() * .28]; let last = -1;
    for (let j = 0; j < 22; j++) { const t = j / 21, r = .1 + .9 * t, w = Math.sin(3.1416 * t); const id = put(d[0] * r + b[0] * w, d[1] * r + b[1] * w, d[2] * r + b[2] * w, t * .6); if (last >= 0) links.push([last, id, 0, k / 100 + t * .001]); last = id; }
    let best = 9, at = 0; for (let j = 0; j < sh; j++) { const e = (S[j * 3] - d[0]) ** 2 + (S[j * 3 + 1] - d[1]) ** 2 + (S[j * 3 + 2] - d[2]) ** 2; if (e < best) { best = e; at = j; } } links.push([last, at, 0, k / 100]);
  }
  const c0 = i; while (i < c0 + 500) { const r = .15; put(gs() * r, gs() * r, gs() * r, 0); } near(S, c0, i, 2, .2, 0);
  while (i < N) { const u = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u), r = 1.12 + rnd() * rnd() * .7; put(q * Math.cos(a) * r, u * r, q * Math.sin(a) * r, 1.3); }
  for (i = 0; i < N; i++) { const r = Math.hypot(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]); born[i] = TL.grow + r * 2.1 + rnd() * .7 + (shell[i] === 1 ? .5 * rnd() : 0); }
}
/** Links each point with its nearest neighbours, through a coarse grid so it stays quick. */
function near(P, a, b, want, max, set) {
  const g = new Map(), key = (x, y, z) => Math.floor(x / max) * 73856093 ^ Math.floor(y / max) * 19349663 ^ Math.floor(z / max) * 83492791, seen = new Set();
  for (let i = a; i < b; i++) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); g.has(k) ? g.get(k).push(i) : g.set(k, [i]); }
  for (let i = a; i < b; i++) { const l = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of g.get(key(P[i * 3] + x * max, P[i * 3 + 1] + y * max, P[i * 3 + 2] + z * max)) || []) if (j !== i) { const d = (P[i * 3] - P[j * 3]) ** 2 + (P[i * 3 + 1] - P[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - P[j * 3 + 2]) ** 2; if (d < max * max) l.push([d, j]); }
    l.sort((p, q) => p[0] - q[0]); for (const [, j] of l.slice(0, want)) { const k = i < j ? i * 9973 + j : j * 9973 + i; if (!seen.has(k)) { seen.add(k); links.push([i, j, set, rnd()]); } } }
}
// ---- his name, and the threads -------------------------------------------------------
const W = new Float32Array(N * 3), F = new Float32Array(N * 3), late = new Float32Array(N), TK = 64, TC = N / TK, thr = new Float32Array(N), col = new Float32Array(N);
function name() {
  const c = document.createElement('canvas'); c.width = 1500; c.height = 460; const x = c.getContext('2d', { willReadFrequently: true }); x.fontStretch = 'expanded'; const font = (s) => { x.font = `560 ${s}px "Mona Sans"`; }; font(340); font(Math.min(340, 340 * 1330 / x.measureText(WORD).width)); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.fillText(WORD, 750, 345);
  const d = x.getImageData(0, 0, 1500, 460).data, on = (a, b) => d[(b * 1500 + a) * 4 + 3] > 127, edge = [], body = [];
  for (let b = 2; b < 458; b++) for (let a = 2; a < 1498; a++) if (on(a, b)) (on(a - 2, b) && on(a + 2, b) && on(a, b - 2) && on(a, b + 2) ? body : edge).push([a, b]);
  const cell = 5.2, used = new Map(), free = ([a, b], r) => { const ka = Math.floor(a / cell), kb = Math.floor(b / cell); for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (const [m, n] of used.get((ka + p) * 1000 + kb + q) || []) if ((m - a) ** 2 + (n - b) ** 2 < r * r) return false; const k = ka * 1000 + kb; used.has(k) ? used.get(k).push([a, b]) : used.set(k, [[a, b]]); return true; };
  const pts = []; for (const [list, most, r] of [[edge, 3400, 3.1], [body, N, 5.1]]) for (let t = 0; t < 90000 && pts.length < most; t++) { const p = list[Math.floor(rnd() * list.length)]; if (free(p, r)) pts.push(p); } while (pts.length < N) pts.push(body[Math.floor(rnd() * body.length)]);
  for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
  for (let i = 0; i < N; i++) { const [a, b] = pts[i]; W[i * 3] = (a - 750) / 1500 * 5.5; W[i * 3 + 1] = -(b - 228) / 1500 * 5.5 + .12; W[i * 3 + 2] = gs() * .03; const u = rnd() * 2 - 1, q = rnd() * 6.2832, r = 2.2 + rnd() * 3.6; F[i * 3] = Math.cos(q) * Math.sqrt(1 - u * u) * r * 1.5; F[i * 3 + 1] = u * r; F[i * 3 + 2] = Math.sin(q) * Math.sqrt(1 - u * u) * r + 1.2; late[i] = rnd() * .45 + Math.abs(W[i * 3]) * .06; }
  near(W, 0, N, 3, .052, 1);
  const o = [...Array(N).keys()].sort((a, b) => W[a * 3] - W[b * 3]), grid = []; for (let k = 0; k < TC; k++) { const g = o.slice(k * TK, k * TK + TK).sort((a, b) => W[a * 3 + 1] - W[b * 3 + 1]); g.forEach((id, j) => { thr[id] = j / (TK - 1) * 2 - 1; col[id] = k / (TC - 1); }); grid.push(g); }
  for (let k = 1; k < TC; k++) for (let j = 0; j < TK; j++) links.push([grid[k - 1][j], grid[k][j], 2, j / TK]);
}
const weave = (o, i, t, v) => { const u = col[i], x = (u - .5) * 7.6, h = thr[i], ph = x * .62 + t * .32, open = .06 + .36 * Math.abs(Math.sin(ph * .8 + .9)) + v * .3 * Math.exp(-x * x * .16); o[0] = x; o[1] = .3 + .2 * Math.sin(ph) + h * open * (1 + .1 * Math.sin(h * 9 + x * 2 + t)); o[2] = h * Math.cos(ph * 1.3) * .5; };

// ---- where every point is at a moment ------------------------------------------------
const anchors = [[-.66, .5], [-.7, -.42], [.68, .52], [.7, -.4]], pin = [0, 0, 0, 0], SAY = ['v1', 'v2', 'v3', 'v4'].map((k) => TL.say[k]);
const spin = (t) => -.5 + t * .13 + Math.pow(Math.max(0, t - TL.dive), 2) * .1, TILT = .28, CT = Math.cos(TILT), ST = Math.sin(TILT);
function points(t, out) {
  const v = level(t), o = [0, 0, 0];
  if (t < TL.flash) {
    const r0 = spin(t), dive = sm(TL.dive, TL.flash, t);
    for (let i = 0; i < N; i++) {
      const g = cl((t - born[i]) / 1.5); if (g <= 0) { out[i * 4 + 3] = 0; continue; }
      let x = S[i * 3], y = S[i * 3 + 1], z = S[i * 3 + 2]; const e = outE(g), k = e * (1 + .022 * Math.sin(t * 1.1 + seed[i] * 6.28 + x * 3) + v * .05 * shell[i] + dive * .25 * shell[i]), a = r0 + (1 - e) * 2.6, ca = Math.cos(a), sa = Math.sin(a);
      let b = .5 + .5 * Math.sin(t * (1 + seed[i] * 2) + seed[i] * 40); b = .3 + b * b * .55 + Math.exp(-(t - born[i]) * 3.2) * 1.6 + v * .35;
      for (let w = 0; w < 4; w++) { const age = t - SAY[w]; if (age > 0 && age < 2.2) { const p = pin[w], d = Math.hypot(x - S[p * 3], y - S[p * 3 + 1], z - S[p * 3 + 2]), f = d - age * 1.35; b += Math.exp(-f * f * 60) * 2.6 * (1 - age / 2.2) + Math.exp(-d * d * 14) * 1.5 * Math.exp(-age * 1.1); } }
      x *= k; y *= k; z *= k; const xx = x * ca + z * sa, zz = z * ca - x * sa; out[i * 4] = xx; out[i * 4 + 1] = y * CT - zz * ST; out[i * 4 + 2] = y * ST + zz * CT; out[i * 4 + 3] = b * Math.min(1, g * 4);
    }
  } else {
    const kick = t - TL.hit, w0 = t > TL.weave;
    for (let i = 0; i < N; i++) {
      const e = io(cl((t - TL.flash - .05 - late[i]) / 1.3)), s = 1 - e, a = s * 2.4, ca = Math.cos(a), sa = Math.sin(a), fx = F[i * 3], fy = F[i * 3 + 1];
      let x = mix(fx * ca - fy * sa, W[i * 3], e), y = mix(fy * ca + fx * sa, W[i * 3 + 1], e), z = mix(F[i * 3 + 2], W[i * 3 + 2], e), b = .62 + .3 * Math.sin(t * 2 + seed[i] * 40) + v * .5 + s * 1.5;
      x += Math.sin(t * .9 + seed[i] * 30) * .004; y += Math.cos(t * .8 + seed[i] * 50) * .004;
      if (kick > 0 && kick < 2.4) { const f = Math.abs(W[i * 3]) - kick * 2.1; b += Math.exp(-f * f * 9) * 2.4 * Math.exp(-kick * .9); z += Math.exp(-f * f * 14) * .16 * Math.exp(-kick * 1.4); }
      if (w0) { const q = io(cl((t - TL.weave - Math.abs(col[i] - .5) * .8 - seed[i] * .25) / 1.7)); weave(o, i, t, v); const arc = Math.sin(3.1416 * q); x = mix(x, o[0], q); y = mix(y, o[1], q) + arc * thr[i] * .22; z = mix(z, o[2], q) + arc * (seed[i] - .5) * 1.1; b = mix(b, .13 + v * .22, q) + arc * .5; }
      out[i * 4] = x; out[i * 4 + 1] = y; out[i * 4 + 2] = z; out[i * 4 + 3] = b * sm(TL.flash, TL.flash + .25, t);
    }
  }
  for (let i = N; i < ALL; i++) { const k = i - N; out[i * 4] = D[k * 3] + .05 * Math.sin(t * .3 + k); out[i * 4 + 1] = D[k * 3 + 1] + .05 * Math.cos(t * .25 + k * 2); out[i * 4 + 2] = D[k * 3 + 2]; out[i * 4 + 3] = .16 * sm(1, 4, t) * (.4 + .6 * seed[i]) * (t > TL.weave ? mix(1, .35, sm(TL.weave, TL.weave + 2, t)) : 1); }
}
const D = new Float32Array(DUST * 3); for (let i = 0; i < DUST; i++) { D[i * 3] = (rnd() - .5) * 11; D[i * 3 + 1] = (rnd() - .5) * 6.5; D[i * 3 + 2] = (rnd() - .5) * 11; }

// ---- camera ------------------------------------------------------------------------
function camera(t, asp) {
  let z, x, y, roll = 0; const sway = Math.sin(t * .31), v = level(t);
  if (t < TL.flash) { const d = cl((t - TL.dive) / (TL.flash - TL.dive)); z = mix(2.1, 4.35, sm(1.4, 6.2, t)) - .12 * sm(6, 10.9, t); z = mix(z, .02, d * d * d * (d * .4 + .6)); x = sway * .28 * (1 - d); y = .1 * Math.cos(t * .27) * (1 - d); roll = -.04 * sway + d * d * d * .9; }
  else { const e = outC(cl((t - TL.flash) / 5)); z = mix(6.6, 5.0, e) - .1 * sm(17, 25, t); x = .25 * Math.sin((t - TL.flash) * .3 + .4) * (1 - sm(TL.weave, TL.weave + 2, t)); y = .06; roll = (1 - e) * .1; const k = t - TL.hit; if (k > 0 && k < .7) { const s = Math.exp(-k * 8) * .03; x += Math.sin(k * 90) * s; y += Math.cos(k * 77) * s; } }
  z *= cl(1.74 / asp, 1, 1.7);   // in a narrow window he steps back, so nothing is cut off
  const f = 1 / Math.tan(.314), e = [x, y, z], l = Math.hypot(x, y, z) || 1, tz = z < .3 && t < TL.flash ? -1 : 0; let bz = [x, y, z - tz]; const bl = Math.hypot(...bz); bz = bz.map((q) => q / bl);
  const up = [Math.sin(roll), Math.cos(roll), 0]; let bx = [up[1] * bz[2] - up[2] * bz[1], up[2] * bz[0] - up[0] * bz[2], up[0] * bz[1] - up[1] * bz[0]]; const xl = Math.hypot(...bx); bx = bx.map((q) => q / xl); const by = [bz[1] * bx[2] - bz[2] * bx[1], bz[2] * bx[0] - bz[0] * bx[2], bz[0] * bx[1] - bz[1] * bx[0]];
  const T = [-(bx[0] * e[0] + bx[1] * e[1] + bx[2] * e[2]), -(by[0] * e[0] + by[1] * e[1] + by[2] * e[2]), -(bz[0] * e[0] + bz[1] * e[1] + bz[2] * e[2])], n = .02, a = f / asp;
  const V = [bx, by, bz], m = new Float32Array(16); for (let c = 0; c < 3; c++) { m[c * 4] = V[0][c] * a; m[c * 4 + 1] = V[1][c] * f; m[c * 4 + 2] = -V[2][c]; m[c * 4 + 3] = -V[2][c]; } m[12] = T[0] * a; m[13] = T[1] * f; m[14] = -T[2] - 2 * n; m[15] = -T[2]; return { m, z: Math.max(.3, l) };
}

// ---- drawing -------------------------------------------------------------------------
const HEAD = '#version 300 es\nprecision highp float; precision highp sampler2D;\n', PAL = 'uniform float cool; vec3 tone(float h,float hot){vec3 g=mix(vec3(1.,.36,.06),vec3(1.,.62,.22),h),b=mix(vec3(.16,.42,1.),vec3(.42,.78,1.),h);vec3 c=mix(h>.9?vec3(.35,.75,1.):g,b,cool);return mix(c,vec3(1.,.95,.88),hot);}\n';
const VN = HEAD + PAL + `uniform sampler2D P,Q; uniform mat4 M,M0; uniform vec2 R; uniform float focus,px,lens,dot0; layout(location=0) in vec2 a; layout(location=1) in vec3 s; out vec2 v; out float len,rad,br,bk; out vec3 c;
void main(){ ivec2 k=ivec2(gl_InstanceID%${TW},gl_InstanceID/${TW}); vec4 n=texelFetch(P,k,0),o=texelFetch(Q,k,0),A=M*vec4(n.xyz,1.),B=M0*vec4(o.xyz,1.); gl_Position=vec4(2.,2.,2.,1.); if(A.w<.06||n.w<.004)return; if(B.w<.06||o.w<.001)B=A;
 vec2 p=A.xy/A.w*R*.5,q=B.xy/B.w*R*.5,d=p-q; float L=length(d); vec2 e=L>.01?d/L:vec2(1.,0.); L=min(L,R.y*.4); float r=(.5+s.z*dot0/A.w)*px, co=min(abs(A.w-focus)/A.w*lens*px,R.y*.05); rad=r+co; len=L; bk=smoothstep(.6,3.,co/r); float m=rad*(bk>.01?1.35:2.6); v=a*vec2(L*.5+m,m); gl_Position=vec4((p-e*L*.5+e*v.x+vec2(-e.y,e.x)*v.y)/(R*.5),0.,1.);
 br=n.w*pow(r/rad,1.75)*rad/(rad+L*.42)*smoothstep(.06,.5,A.w); c=tone(s.y,clamp(n.w*.32-.12,0.,.85)); }`;
const FN = HEAD + `in vec2 v; in float len,rad,br,bk; in vec3 c; out vec4 o; void main(){ float d=length(vec2(max(abs(v.x)-len*.5,0.),v.y))/rad; float a=exp(-d*d*2.2)+.25*exp(-d*1.6)*step(d,2.6)*(1.-d/2.6), b=smoothstep(1.12,.9,d)*(.45+.55*d*d)*1.1; o=vec4(c*br*mix(a,b,bk)*1.5,1.); }`;
const VL = HEAD + PAL + `uniform sampler2D P; uniform mat4 M; uniform vec2 R; uniform float focus,px,lens,T; uniform vec3 on; layout(location=0) in vec2 a; layout(location=1) in vec4 l; out float x,u,br,sd,hw; out vec3 c;
void main(){ int i=int(l.x),j=int(l.y),k=int(l.z); vec4 n=texelFetch(P,ivec2(i%${TW},i/${TW}),0),o=texelFetch(P,ivec2(j%${TW},j/${TW}),0),A=M*vec4(n.xyz,1.),B=M*vec4(o.xyz,1.); float w=k==0?on.x:k==1?on.y:on.z; gl_Position=vec4(2.,2.,2.,1.); if(A.w<.08||B.w<.08||w<.004||min(n.w,o.w)<.01)return;
 vec2 p=A.xy/A.w*R*.5,q=B.xy/B.w*R*.5,d=q-p; float L=length(d); if(L<.01)return; vec2 e=d/L; float t=a.x*.5+.5,z=mix(A.w,B.w,t),co=min(abs(z-focus)/z*lens*px*.8,R.y*.03),h=(k==2?.62:.5)*px+co*.7; hw=h; float m=h*2.6; vec2 s=mix(p,q,t)+e*a.x*(k==2?0.:h*.4)+vec2(-e.y,e.x)*a.y*m; gl_Position=vec4(s/(R*.5),0.,1.); x=a.y*2.6; u=t; sd=l.w;
 float far=k==1?smoothstep(.2,.06,distance(n.xyz,o.xyz)):1.; br=w*mix(n.w,o.w,t)*pow(.5*px/h,.9)*far*smoothstep(.08,.6,z)*(k==2?.75+.25*sin(sd*61.+T*.7):1.); c=tone(k==0?fract(sd*7.3)*.88:.4+.5*fract(sd*3.7),0.); if(k==2)u=t; }`;
const FL = HEAD + `uniform float T; in float x,u,br,sd,hw; in vec3 c; out vec4 o; void main(){ float g=exp(-x*x*1.4),p=fract(T*(.35+sd*.5)+sd*17.)*2.6-.3,h=exp(-pow((u-p)*5.,2.)); o=vec4((c+vec3(1.,.9,.75)*h*2.6)*g*br,1.); }`;
const VQ = HEAD + 'layout(location=0) in vec2 a; out vec2 v; void main(){v=a;gl_Position=vec4(a,0.,1.);}';
const VR = HEAD + 'uniform mat4 M; uniform vec3 X,Y; uniform float low; layout(location=0) in vec2 a; out vec2 v; void main(){v=a*1.08;gl_Position=M*vec4(X*v.x+Y*v.y+vec3(0.,low,0.),1.);}';
const FR = HEAD + `uniform float kind,draw,al,rot,wd; uniform vec3 c; in vec2 v; out vec4 o; const float P2=6.28318;
void main(){ float r=length(v),a=fract(atan(v.y,v.x)/P2+rot),w=fwidth(r)*1.1,f=0.; if(r>1.07||r<.4)discard; float shown=smoothstep(draw+.004,draw-.004,a);
 #define RING(R0,H) smoothstep(H+w,H-w*.2,abs(r-(R0)))
 float aa=fwidth(a*1.); aa=min(aa,.01);
 if(kind<.5){ f=RING(.985,.0012)*.55+RING(1.,wd)*step(a,.31)+RING(1.,wd)*step(.36,a)*step(a,.42)+RING(1.,wd*.5)*step(.55,a)*step(a,.93); }
 else if(kind<1.5){ float k=a*180.,i=floor(k),g=abs(fract(k)-.5)/180.*P2*r; bool m=mod(i,15.)<.5; f=smoothstep(.0021+w,.0021-w*.2,g)*step(m?.915:.955,r)*step(r,1.)*(m?1.:.55); f+=RING(1.012,.0009)*.4; }
 else if(kind<2.5){ float k=a*3.,i=floor(k),g=fract(k); f=RING(.97,wd*3.2)*step(g,.18+.22*i)*.5+RING(.97+wd*4.2,.0012)*step(g,.6); }
 else if(kind<3.5){ float k=a*96.,g=abs(fract(k)-.5)/96.*P2*r; f=smoothstep(.0042+w,.0042-w*.2,length(vec2(g,r-.99)))*(.35+.65*step(mod(floor(k),8.),3.)); }
 else { float g=fract(a*48.); f=RING(.99,wd)*step(g,.55)*.8+RING(1.03,.0009)*.5; }
 o=vec4(c*f*al*shown,1.); }`;
const FG = HEAD + `uniform vec2 R,at; uniform float p,s; uniform vec3 c; in vec2 v; out vec4 o; void main(){ vec2 d=(v-at)*R/R.y; float r=length(d)/s; o=vec4(c*p*(exp(-r*r*70.)*3.4+exp(-r*r*14.)*.45+.02/(r*r*9.+.02)*exp(-r*1.5)),1.); }`;
const FD = HEAD + `uniform sampler2D I; uniform vec2 e; in vec2 v; out vec4 o; void main(){ vec2 u=v*.5+.5; vec3 s=texture(I,u).rgb*4.; s+=texture(I,u+e*vec2(-1.,-1.)).rgb+texture(I,u+e*vec2(1.,-1.)).rgb+texture(I,u+e*vec2(-1.,1.)).rgb+texture(I,u+e).rgb; o=vec4(min(s/8.,vec3(60.)),1.); }`;
const FU = HEAD + `uniform sampler2D I; uniform vec2 e; uniform float k; in vec2 v; out vec4 o; void main(){ vec2 u=v*.5+.5; vec3 s=texture(I,u).rgb*4.; s+=(texture(I,u+e*vec2(1.,0.)).rgb+texture(I,u-e*vec2(1.,0.)).rgb+texture(I,u+e*vec2(0.,1.)).rgb+texture(I,u-e*vec2(0.,1.)).rgb)*2.; s+=texture(I,u+e).rgb+texture(I,u-e).rgb+texture(I,u+e*vec2(1.,-1.)).rgb+texture(I,u+e*vec2(-1.,1.)).rgb; o=vec4(s/16.*k,1.); }`;
const FS = HEAD + `uniform sampler2D I; uniform float e; in vec2 v; out vec4 o; void main(){ vec2 u=v*.5+.5; vec3 s=vec3(0.); float t=0.; for(int i=-14;i<=14;i++){ float w=exp(-abs(float(i))*.17); s+=max(texture(I,u+vec2(float(i)*e,0.)).rgb-.35,0.)*w; t+=w; } o=vec4(s/t,1.); }`;
const FC = HEAD + `uniform sampler2D I,B,K; uniform vec2 R; uniform float T,ex,fl,end,ca; in vec2 v; out vec4 o; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 u=v*.5+.5,q=v*vec2(R.x/R.y,1.); float d=dot(v,v); vec2 k=v*d*.0016*ca; vec3 c=vec3(texture(I,u+k).r,texture(I,u).g,texture(I,u-k).b); vec3 b=texture(B,u).rgb; c+=b*.085+texture(K,u).rgb*vec3(.55,.75,1.)*.16;
 vec3 bg=mix(vec3(.0012,.0028,.0085)*(1.5-.5*length(q)),mix(vec3(.0035,.0075,.028),vec3(.0065,.0145,.062),1.-u.y),end); c=c*ex+max(bg,0.)+vec3(1.,.52,.18)*fl+vec3(0.,.34,.48)*fl*min(fl,1.); c=aces(c*1.05); c=pow(c,vec3(1./2.2)); c*=1.-.3*smoothstep(.5,2.3,dot(q,q)*.6)*(1.-end*.6)*(1.-min(fl*2.,1.)); c+=(h(gl_FragCoord.xy+fract(T)*61.)-.5)*.022; o=vec4(c,1.); }`;

  const el = (t, c, ...k) => { const e = document.createElement(t); if (c) e.className = c; e.append(...k); return e; }, cv = el('canvas'), over = el('canvas'), tags = texts.map(([a, b], k) => el('div', k < 2 ? 'tag r' : 'tag', el('b', '', a), el('span', '', b))), say = el('p', 'hint', hint); box.replaceChildren(cv, over, ...tags, say);
  await document.fonts.load('560 40px "Mona Sans"'); await document.fonts.load('300 40px "Mona Sans"'); for (let i = 0; i < ALL; i++) { seed[i] = rnd(); hue[i] = rnd() < .1 ? .95 : rnd() * .85; big[i] = i < N ? .35 + Math.pow(rnd(), 6) * 1.7 : .3 + rnd() * .8; } mind(); name();
  { const r = 0; for (let w = 0; w < 4; w++) { const a = spin(SAY[w] + 1.2), ca = Math.cos(a), sa = Math.sin(a); let best = 99; for (let i = 0; i < 3300; i++) { const x = S[i * 3] * ca + S[i * 3 + 2] * sa, z = S[i * 3 + 2] * ca - S[i * 3] * sa, y = S[i * 3 + 1] * CT - z * ST, zz = S[i * 3 + 1] * ST + z * CT, e = Math.hypot(x - anchors[w][0], y - anchors[w][1]) + (zz < .2 ? 9 : 0); if (e < best) { best = e; pin[w] = i; } } } }
  const g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!g || !g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) throw new Error('no 3D here'); g.getExtension('OES_texture_float_linear');
  const prog = (a, b) => { const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]]) { const h = g.createShader(k); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
  const pn = prog(VN, FN), pl = prog(VL, FL), pr = prog(VR, FR), pg = prog(VQ, FG), pd = prog(VQ, FD), pu = prog(VQ, FU), ps = prog(VQ, FS), pc = prog(VQ, FC);
  const buf = (d) => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW); return b; }, quad = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const vao = (data, size) => { const v = g.createVertexArray(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); if (data) { buf(data); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, size, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(1, 1); } return v; };
  const sv = new Float32Array(ALL * 3); for (let i = 0; i < ALL; i++) sv.set([seed[i], hue[i], big[i]], i * 3); const vn = vao(sv, 3), vl = vao(new Float32Array(links.flat()), 4), vq = vao();
  const tex = (w, h, i, f, t, fl) => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.texImage2D(g.TEXTURE_2D, 0, i, w, h, 0, f, t, null); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, fl], [g.TEXTURE_MAG_FILTER, fl], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return x; };
  const tp = tex(TW, TH, g.RGBA32F, g.RGBA, g.FLOAT, g.NEAREST), tq = tex(TW, TH, g.RGBA32F, g.RGBA, g.FLOAT, g.NEAREST), A = new Float32Array(TW * TH * 4), B = new Float32Array(TW * TH * 4);
  const made = [], aim = (w, h) => { const t = tex(w, h, g.RGBA16F, g.RGBA, g.HALF_FLOAT, g.LINEAR), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); made.push([t, f]); return { t, f, w, h }; };
  let fine = 1, w = 0, h = 0, full, down = [], up = [], streak; const x2 = over.getContext('2d');
  const size = () => { const d = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.2e6 / Math.max(1, cv.clientWidth * cv.clientHeight))) * fine, a = Math.max(2, Math.round(cv.clientWidth * d)), b = Math.max(2, Math.round(cv.clientHeight * d)); if (a === w && b === h) return; for (const [t, f] of made.splice(0)) { g.deleteTexture(t); g.deleteFramebuffer(f); } w = cv.width = over.width = a; h = cv.height = over.height = b; full = aim(w, h); down = []; up = []; for (let k = 1; k <= 7; k++) { const a1 = Math.max(2, w >> k), b1 = Math.max(2, h >> k); down.push(aim(a1, b1)); up.push(aim(a1, b1)); } streak = aim(down[2].w, down[2].h); };
  const use = (p, o) => { g.useProgram(p.p); for (const [k, v] of Object.entries(o)) { const l = p.u[k]; if (l === undefined) continue; if (typeof v === 'number') g.uniform1f(l, v); else if (v.length === 2) g.uniform2fv(l, v); else if (v.length === 3) g.uniform3fv(l, v); else g.uniformMatrix4fv(l, false, v); } }, bind = (u, t, p, n) => { g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(p.u[n], u); }, to = (f) => { g.bindFramebuffer(g.FRAMEBUFFER, f ? f.f : null); g.viewport(0, 0, f ? f.w : w, f ? f.h : h); }, tri = () => g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  // [radius, tilt x, tilt y, kind, turns a second, line width, strength, starts, gold]
  const RINGS = [[.34, 0, 0, 4, .05, .006, .9, .9, 1], [.62, .25, .2, 3, -.03, .004, .7, 1.25, 0], [1.24, 0, 0, 1, .012, .003, .85, 1.7, 0], [1.33, 0, 0, 0, -.022, .006, 1.1, 2.0, 0], [1.42, .55, .38, 0, .03, .004, .55, 2.5, 0], [1.44, -.5, .5, 3, -.018, .004, .55, 2.9, 0], [1.47, 0, 0, 2, .016, .0035, .55, 3.2, 0], [1.56, 0, 0, 0, -.01, .0025, .6, 3.6, 0]];
  const word = [[2.3, 1.36, 0, 1, .01, .003, .5], [2.52, 1.36, 0, 0, -.015, .003, .5], [1.9, 1.36, 0, 3, .008, .003, .4]];
  function draw(t) {
    size(); const asp = w / h, cam = camera(t, asp), c0 = camera(Math.max(0, t < TL.flash ? t - 1 / 55 : Math.max(TL.flash, t - 1 / 55)), asp), px = h / 1080, v = level(t); points(t, A); points(t < TL.flash ? Math.max(0, t - 1 / 55) : Math.max(TL.flash, t - 1 / 55), B);
    for (const [k, d] of [[tp, A], [tq, B]]) { g.bindTexture(g.TEXTURE_2D, k); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, TW, TH, g.RGBA, g.FLOAT, d); }
    const dive = cl((t - TL.dive) / (TL.flash - TL.dive)), cool = sm(TL.weave - .2, TL.weave + 2, t), wv = sm(TL.weave + .3, TL.weave + 2.2, t), beat = [.55, 1.45, 2.3].reduce((s, b) => s + (t > b ? Math.exp(-(t - b) * 3.4) : 0), 0);
    const focus = t < TL.flash ? Math.max(.4, cam.z - .72 * sm(3, 6, t)) : cam.z, lens = t < TL.flash ? mix(11, 7, dive) : mix(16, 7, cool), R = [w, h];
    to(full); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
    // the light in the middle
    g.bindVertexArray(vq); if (t < TL.flash) { const m = cam.m, ww = m[15]; use(pg, { R, at: [m[12] / ww, m[13] / ww], c: [1, .5, .16], p: (.1 * sm(.3, 1, t) + beat * .55 + .16 * sm(2.2, 5, t) + v * .2) * (1 + dive * dive * 5), s: (.16 + beat * .1 + .22 * sm(2.2, 5.5, t)) * 4.3 / cam.z }); tri(); }
    // rings
    const ring = (r, tx, ty, kind, turn, wd, al, d, gold) => { const cx = Math.cos(tx), sx = Math.sin(tx), cy = Math.cos(ty), sy = Math.sin(ty); use(pr, { M: cam.m, X: [r * cy, 0, -r * sy], Y: [r * sx * sy, r * cx, r * sx * cy], kind, draw: d, al, rot: 5 + turn * t, wd, low: t < TL.flash ? 0 : -.72, c: gold ? [1, .5, .16] : [.16, .52, 1] }); tri(); };
    if (t < TL.flash) for (const [r, a, b, k, s, wd, al, st, gd] of RINGS) { const d = outC(cl((t - st) / 1.5)); if (d > 0) ring(r * (1 + (1 - d) * .25 + dive * dive * .5), a + .1 * Math.sin(t * .4 + r), b + .12 * Math.sin(t * .33 + r * 2), k, s * (1 + dive * 14), wd, al * .85 * d * (1 + Math.exp(-(t - st) * 2) * 1.2 + v * .5), d * 1.02, gd); }
    else { const on = sm(TL.hit - .1, TL.hit + .5, t) * (1 - sm(TL.weave - .1, TL.weave + 1, t)); if (on > 0) for (const [r, a, b, k, s, wd, al] of word) ring(r * (.86 + .14 * outC(cl((t - TL.hit + .1) / 1.4))), a, b, k, s, wd, al * on, 1.02, 0); }
    // synapses, then neurons
    use(pl, { M: cam.m, R, focus, px, lens, T: t, cool, on: [t < TL.flash ? .5 : 0, t < TL.flash ? 0 : .75 * sm(TL.flash + .6, TL.hit, t) * (1 - sm(TL.weave, TL.weave + .9, t)), 1.7 * wv] }); bind(0, tp, pl, 'P'); g.bindVertexArray(vl); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, links.length);
    use(pn, { M: cam.m, M0: c0.m, R, focus, px, lens, cool, dot0: t < TL.flash ? 3.7 : mix(3.3, 2.2, cool) }); bind(0, tp, pn, 'P'); bind(1, tq, pn, 'Q'); g.bindVertexArray(vn); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, ALL);
    // light spreads in the lens
    g.disable(g.BLEND); g.bindVertexArray(vq); let src = full; for (const d of down) { to(d); use(pd, { e: [.5 / src.w * 2, .5 / src.h * 2] }); bind(0, src.t, pd, 'I'); tri(); src = d; }
    to(streak); use(ps, { e: 3.2 / down[2].w }); bind(0, down[2].t, ps, 'I'); tri();
    let last = down[6]; for (let k = 5; k >= 0; k--) { to(up[k]); use(pd, { e: [0, 0] }); bind(0, down[k].t, pd, 'I'); tri(); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); use(pu, { e: [1 / last.w, 1 / last.h], k: 1.05 }); bind(0, last.t, pu, 'I'); tri(); g.disable(g.BLEND); last = up[k]; }
    const f = t < TL.flash ? Math.pow(cl((t - TL.flash + .5) / .5), 3) * 1.6 : 1.6 * Math.pow(cl(1 - (t - TL.flash) / .42), 3) + .05 * (t > TL.hit ? Math.exp(-(t - TL.hit) * 9) : 0);
    to(null); use(pc, { R, T: t, ex: sm(0, .4, t) * (1 - .25 * cool) * (1 + 1.5 * sm(TL.flash, TL.flash + .1, t) * (1 - sm(TL.flash + .8, TL.flash + 1.6, t))), fl: f, end: cool, ca: .35 + dive * dive * 1.6 + (t > TL.hit ? 1.1 * Math.exp(-(t - TL.hit) * 5) : 0) }); bind(0, full.t, pc, 'I'); bind(1, up[0].t, pc, 'B'); bind(2, streak.t, pc, 'K'); tri();
    // what is ready, pinned to the part of the mind that does it
    x2.clearRect(0, 0, w, h); const room = w * .5 - Math.max(0, ...tags.map((e) => e.offsetWidth)) * w / Math.max(1, cv.clientWidth) - 44 * px; tags.forEach((e, k) => {
      const age = t - SAY[k], out = 1 - sm(TL.dive - .1, TL.dive + .5, t); if (age < 0 || out <= 0) { e.style.opacity = 0; return; } const p = pin[k] * 4, m = cam.m, q = [0, 1, 3].map((r) => m[r] * A[p] + m[4 + r] * A[p + 1] + m[8 + r] * A[p + 2] + m[12 + r]), sx = (q[0] / q[2] * .5 + .5) * w, sy = (.5 - q[1] / q[2] * .5) * h, left = k < 2, tx = w * .5 + (left ? -1 : 1) * Math.min(h * .625, room), ty = h * (k % 2 ? .755 : .215), a = outC(cl(age / .45)), b = outC(cl((age - .22) / .5));
      x2.globalAlpha = out; x2.strokeStyle = '#a9dcff'; x2.lineWidth = 1.7 * px; x2.beginPath(); x2.arc(sx, sy, (9 + 14 * (1 - a)) * px, 0, 6.2832); x2.stroke(); x2.fillStyle = '#fff'; x2.beginPath(); x2.arc(sx, sy, 2.6 * px * a, 0, 6.2832); x2.fill();
      const el = [tx + (left ? 1 : -1) * h * .06, ty], dx = el[0] - sx, dy = el[1] - sy, dl = Math.hypot(dx, dy), s0 = 11 * px / dl; x2.beginPath(); x2.moveTo(sx + dx * s0, sy + dy * s0); x2.lineTo(sx + dx * mix(s0, 1, a), sy + dy * mix(s0, 1, a)); if (b > 0) x2.lineTo(mix(el[0], tx, b), ty); x2.stroke();
      e.style.opacity = cl((age - .3) / .35) * out; e.style.top = ty / h * 100 - 2.4 + '%'; const g0 = (1 - outC(cl((age - .3) / .6))) * 26 * px; if (left) { e.style.right = (w - tx + 16 * px + g0) / w * 100 + '%'; } else { e.style.left = (tx + 16 * px + g0) / w * 100 + '%'; } });
    x2.globalAlpha = 1; say.style.opacity = sm(TL.say.e + 1, TL.say.e + 1.9, t);
  }
  /** Less detail, for slower computers. Says false when it cannot go lower. */
  const coarser = (ms) => { if (fine < .36) return false; fine = Math.max(.35, fine * Math.max(.4, Math.min(.85, Math.sqrt(15 / ms)))); return true; };
  return { draw, coarser, times: TL, end: () => { g.getExtension('WEBGL_lose_context')?.loseContext(); box.replaceChildren(); } };
}
