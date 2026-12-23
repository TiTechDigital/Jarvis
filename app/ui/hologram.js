// One body of light, made of about 30 000 points. It can be a figure, it can fill up while something is being built,
// and it can be the picture of the camera. On top of it: lines and dots for what he recognises. Draws only, knows nothing.
import { figure, COUNT, WIDE, HIGH } from './figures.js';
import { suit, haveSuit } from './suit.js';
const H = '#version 300 es\nprecision highp float; precision highp sampler2D;\n';
const EYE = 'uniform float asp; uniform vec2 view; vec4 cam(vec3 p){ return vec4((p.x+view.x*p.z)/asp,p.y+view.y*p.z,0.,max(.05,1.-p.z/3.)); }\nvec3 tone(float h,float w){ return mix(mix(vec3(.13,.4,1.),vec3(1.,.47,.1),h),mix(vec3(.72,.9,1.),vec3(1.,.86,.6),h),w); }\n';
const VP = H + EYE + `layout(location=0) in vec4 fa; layout(location=1) in vec4 fb; layout(location=2) in vec2 g; layout(location=3) in vec3 s;
uniform sampler2D C,K; uniform float T,swap,form,fill,live,heat,wave,turn,lvl,size,px,shine; uniform vec2 cover; uniform vec3 place; out vec3 c;
float ez(float x){ x=clamp(x,0.,1.); return x<.5?4.*x*x*x:1.-pow(2.-2.*x,3.)*.5; }
void main(){
  float k1=ez(swap*1.5-s.x*.5), k2=ez(form*1.7-s.y*.7), k3=ez(live*1.8-s.z*.55-length(g-.5)*.35);
  vec4 f=mix(fa,fb,k1); vec3 a=f.xyz+(s-.5)*sin(3.1416*k1)*1.1; float ct=cos(turn), st=sin(turn); a=vec3(a.x*ct+a.z*st,a.y,a.z*ct-a.x*st); a.yz=vec2(a.y*.985-a.z*.17,a.z*.985+a.y*.17); float back=smoothstep(-.7,.55,a.z);
  a=a*place.z*(1.+lvl*.035)+vec3(place.xy,0.);
  float q=T*.05*(s.x-.5)+s.y*6.2832; vec3 d=vec3(cos(q)*(1.2+s.x*2.6),(s.z-.5)*3.4+sin(T*.21+s.x*30.)*.06,sin(q)*(1.+s.x*1.4)-.5), p=mix(d,a,k2);
  float l=textureLod(C,vec2(1.-g.x,g.y),0.).r, m=textureLod(K,vec2(1.-g.x,g.y),0.).r; vec3 w=vec3((g.x*2.-1.)*cover.x,(1.-g.y*2.)*cover.y,(l-.35)*.16+m*.3);
  w.xy+=.006*vec2(sin(T*1.3+s.x*40.),cos(T*1.1+s.y*40.)); float arc=sin(3.1416*k3); p=mix(p,w,k3); p+=vec3(sin(s.x*6.28)*.5,cos(s.y*6.28)*.35,s.z*.9)*arc*.8;
  float lit=smoothstep(f.w-.015,f.w+.015,fill*1.03-.015), front=exp(-pow((f.w-fill)*26.,2.))*step(.002,fill)*step(fill,.998), fig=mix(.1,.62,lit)*mix(.22,1.,back)+front*1.7;
  float r=length(vec2(p.x,p.y)-place.xy*(1.-live)), hit=exp(-pow((r-wave)*7.,2.))*step(.001,wave)*smoothstep(4.,1.5,wave);
  float b=mix(mix(.1,fig*(.75+.25*sin(T*2.+s.x*50.)),k2),.012+l*l*.4+m*(.16+l*.34),k3)+arc*.4+hit*.9+(1.-abs(k2*2.-1.))*.25+lvl*.18*(1.-k3); p.z+=hit*.16;
  gl_Position=cam(p); float z=gl_Position.w, big=mix(.75+.5*s.x,.42+l*.62+m*.42,k3)+hit*.5+front*.6; gl_PointSize=clamp(size*big*px/z,1.,26.*px);
  float hot=mix(heat*lit,m*.25,k3); c=tone(clamp(hot+front*.6*heat,0.,1.),clamp(b*.75+m*.3-.1,0.,1.))*b*shine;
}`;
const FP = H + 'in vec3 c; out vec4 o; void main(){ vec2 d=gl_PointCoord*2.-1.; float r=dot(d,d); if(r>1.) discard; o=vec4(c*(1.-r)*(1.-r*.4)*1.5,1.); }';
const VL = H + EYE + `layout(location=0) in vec2 a; layout(location=1) in vec3 p; layout(location=2) in vec3 q; layout(location=3) in vec3 w; uniform vec2 R; uniform float px; out float x; out vec3 c;
void main(){ vec4 A=cam(p),B=cam(q); vec2 u=A.xy/A.w*R*.5,v=B.xy/B.w*R*.5,d=v-u; float L=max(length(d),.001); vec2 e=d/L; float h=w.x*px*2.6; vec2 s=mix(u,v,a.x*.5+.5)+e*a.x*w.x*px*.5+vec2(-e.y,e.x)*a.y*h; gl_Position=vec4(s/(R*.5),0.,1.); x=a.y*2.6; c=tone(w.z,.55)*w.y; }`;
const FL = H + 'in float x; in vec3 c; out vec4 o; void main(){ o=vec4(c*(exp(-x*x*1.5)+.12*exp(-abs(x)*1.3)),1.); }';
const VD = H + EYE + `layout(location=0) in vec2 a; layout(location=1) in vec3 p; layout(location=2) in vec3 w; uniform vec2 R; uniform float px; out vec2 v; out vec3 c; void main(){ vec4 A=cam(p); gl_Position=vec4(A.xy/A.w+a*w.x*px*3./(R*.5),0.,1.); v=a*3.; c=tone(w.z,.85)*w.y; }`;
const FD = H + 'in vec2 v; in vec3 c; out vec4 o; void main(){ float r=length(v); o=vec4(c*(smoothstep(1.,.55,r)*1.3+exp(-r*1.7)*.35*smoothstep(3.,1.5,r)),1.); }';
const VQ = H + 'layout(location=0) in vec2 a; out vec2 u; void main(){ u=a*.5+.5; gl_Position=vec4(a,0.,1.); }';
const FB = H + 'uniform sampler2D I; uniform vec2 e; in vec2 u; out vec4 o; void main(){ vec3 s=texture(I,u).rgb*4.; s+=texture(I,u+e*vec2(-1.,-1.)).rgb+texture(I,u+e*vec2(1.,-1.)).rgb+texture(I,u+e*vec2(-1.,1.)).rgb+texture(I,u+e).rgb; o=vec4(min(s/8.,vec3(40.)),1.); }';
const FO = H + 'uniform sampler2D I; in vec2 u; out vec4 o; void main(){ o=texture(I,u); }';
const FC = H + `uniform sampler2D I,B,C; uniform vec2 R,cover; uniform float T,flash,glow,under; in vec2 u; out vec4 o; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } vec3 aces(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 q=(u*2.-1.)*vec2(R.x/R.y,1.); vec3 c=texture(I,u).rgb+texture(B,u).rgb*glow+vec3(.0012,.003,.0095)*(1.6-.45*length(q))+vec3(.5,.75,1.)*flash*(.3+1.1*exp(-dot(q-vec2(0.,.3),q-vec2(0.,.3))*1.3)); if(under>.001){ float free=1.-clamp(texture(I,u).a,0.,1.); vec2 t=.5-q/cover*.5; float l=texture(C,t).r; c+=mix(vec3(.01,.045,.16),vec3(.2,.42,.78),l)*l*.42*under*free; } c=pow(aces(c*1.08),vec3(1./2.2)); c*=1.-.24*smoothstep(.9,2.4,length(q)); c+=(h(gl_FragCoord.xy+fract(T)*61.)-.5)*.02; o=vec4(c,1.); }`;

export function hologram(cv) {
  const g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!g || (!g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float'))) throw new Error('no 3D here'); g.getExtension('OES_texture_float_linear');
  const prog = (a, b) => { const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(p, x); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
  const points = prog(VP, FP), line = prog(VL, FL), dot = prog(VD, FD), blur = prog(VQ, FB), last = prog(VQ, FC), over = prog(VQ, FO);
  const buf = (d, use = g.STATIC_DRAW) => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, use); return b; }, attr = (b, n, size, stride, off, each) => { g.bindBuffer(g.ARRAY_BUFFER, b); g.enableVertexAttribArray(n); g.vertexAttribPointer(n, size, g.FLOAT, false, stride, off); if (each) g.vertexAttribDivisor(n, 1); };
  const quad = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), grid = new Float32Array(COUNT * 2), seeds = new Float32Array(COUNT * 3); for (let i = 0; i < COUNT; i++) { grid[i * 2] = (i % WIDE + .5 + (Math.floor(i / WIDE) % 2) * .5 - .25) / WIDE; grid[i * 2 + 1] = (Math.floor(i / WIDE) + .5) / HIGH; for (let k = 0; k < 3; k++) seeds[i * 3 + k] = Math.random(); }
  let shown = 'eye'; const fa = buf(figure('eye'), g.DYNAMIC_DRAW), fb = buf(figure('eye'), g.DYNAMIC_DRAW), vp = g.createVertexArray(); g.bindVertexArray(vp); attr(fa, 0, 4, 0, 0); attr(fb, 1, 4, 0, 0); attr(buf(grid), 2, 2, 0, 0); attr(buf(seeds), 3, 3, 0, 0);
  const LINES = 9000, DOTS = 1600, lb = buf(LINES * 36, g.DYNAMIC_DRAW), db = buf(DOTS * 24, g.DYNAMIC_DRAW), la = new Float32Array(LINES * 9), da = new Float32Array(DOTS * 6), vl = g.createVertexArray(); g.bindVertexArray(vl); attr(quad, 0, 2, 0, 0); attr(lb, 1, 3, 36, 0, 1); attr(lb, 2, 3, 36, 12, 1); attr(lb, 3, 3, 36, 24, 1);
  const vd = g.createVertexArray(); g.bindVertexArray(vd); attr(quad, 0, 2, 0, 0); attr(db, 1, 3, 24, 0, 1); attr(db, 2, 3, 24, 12, 1); const vq = g.createVertexArray(); g.bindVertexArray(vq); attr(quad, 0, 2, 0, 0);
  const tex = (w, h, i, f, t, d = null) => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, i, w, h, 0, f, t, d); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return x; };
  const PW = 384, PH = 216, MW = 64, MH = 36, light = new Uint8Array(PW * PH), trail = new Uint8Array(MW * MH), tc = tex(PW, PH, g.R8, g.RED, g.UNSIGNED_BYTE, light), tk = tex(MW, MH, g.R8, g.RED, g.UNSIGNED_BYTE, trail), pic = document.createElement('canvas'); pic.width = PW; pic.height = PH; const px2 = pic.getContext('2d', { willReadFrequently: true }), dim = document.createElement('canvas'); dim.width = 20; dim.height = 12; const px3 = dim.getContext('2d', { willReadFrequently: true });
  const made = [], aim = (w, h) => { const t = tex(w, h, g.RGBA16F, g.RGBA, g.HALF_FLOAT), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); made.push([t, f]); return { t, f, w, h }; };
  // The suit is drawn with depth and with smooth edges into a picture of its own, which then covers what is behind it. It only takes memory once it is worn.
  let armour = null, wears = null, solid = null, coat = null; const store = (format, n) => { const x = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, x); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, format, w, h); return x; };
  const plates = (T, view) => {
    armour ||= suit(g, { prog, use }); if (!solid) { const n = fine < .7 ? 0 : Math.min(4, g.getParameter(g.MAX_SAMPLES)), r = [store(g.RGBA16F, n), store(g.DEPTH_COMPONENT24, n)], f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, r[0]); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, r[1]); solid = { f, r, w, h }; coat = aim(w, h); }
    to(solid); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST); g.disable(g.BLEND); armour.draw({ asp: asp(), view, T }, wears); g.disable(g.DEPTH_TEST);
    g.bindFramebuffer(g.READ_FRAMEBUFFER, solid.f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, coat.f); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
    to(full); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); use(over, {}); bind(0, coat.t, over, 'I'); g.bindVertexArray(vq); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.blendFuncSeparate(g.ONE, g.ONE, g.ZERO, g.ONE);
  };
  let fine = 1, w = 0, h = 0, full, down = [], shape = 16 / 9, low = 20, high = 200, nl = 0, nd = 0, back = 0, seen = 0, gone = false;
  const V = { swap: 1, form: 0, fill: 0, live: 0, heat: 0, wave: 0, turn: 0, spin: .22, x: 0, y: 0, zoom: .8, shine: 1, flash: 0, glow: .5, lvl: 0, viewX: 0, viewY: 0 }, moves = new Map();
  const size = () => { const d = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.4e6 / Math.max(1, cv.clientWidth * cv.clientHeight))) * fine, a = Math.max(2, Math.round(cv.clientWidth * d)), b = Math.max(2, Math.round(cv.clientHeight * d)); if (a === w && b === h) return; for (const [t, f] of made.splice(0)) { g.deleteTexture(t); g.deleteFramebuffer(f); } w = cv.width = a; h = cv.height = b; full = aim(w, h); if (solid) { coat = null; g.deleteFramebuffer(solid.f); solid.r.forEach((x) => g.deleteRenderbuffer(x)); solid = null; } down = []; for (let k = 1; k <= 5; k++) down.push(aim(Math.max(2, w >> k), Math.max(2, h >> k))); };
  const use = (p, o) => { g.useProgram(p.p); for (const k in o) { const l = p.u[k], v = o[k]; if (!l) continue; if (typeof v === 'number') g.uniform1f(l, v); else if (v.length === 2) g.uniform2f(l, v[0], v[1]); else g.uniform3f(l, v[0], v[1], v[2]); } }, bind = (u, t, p, n) => { g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(p.u[n], u); }, to = (f) => { g.bindFramebuffer(g.FRAMEBUFFER, f ? f.f : null); g.viewport(0, 0, f ? f.w : w, f ? f.h : h); };
  const asp = () => cv.clientWidth / Math.max(1, cv.clientHeight), cover = () => { const a = asp(); return shape > a ? [shape, 1] : [a, a / shape]; };
  const self = {
    V, set(o) { for (const k in o) { moves.delete(k); V[k] = o[k]; } }, get shown() { return shown; },
    /** Moves a value over some seconds. Resolves when it is there. */
    to(k, v, secs = 1, ease = 'io') { moves.get(k)?.ok(); return new Promise((ok) => moves.set(k, { from: V[k], v, secs, ease, t: 0, ok })); },
    /** Becomes another figure. While the picture of the camera is shown, nobody sees the change. */
    figure(name, secs = 1.6) { if (name === shown) return; const quiet = V.live > .98 || V.form < .02; g.bindBuffer(g.ARRAY_BUFFER, fa); g.bufferSubData(g.ARRAY_BUFFER, 0, figure(quiet ? name : shown)); g.bindBuffer(g.ARRAY_BUFFER, fb); g.bufferSubData(g.ARRAY_BUFFER, 0, figure(name)); shown = name; V.swap = quiet ? 1 : 0; if (!quiet) return self.to('swap', 1, secs, 'line'); },
    /** The picture of the camera, turned into light: dark rooms are lifted, plain walls are calmed, edges stand out. */
    picture(video) {
      if (video.readyState < 2) return; shape = video.videoWidth / video.videoHeight || shape; px2.drawImage(video, 0, 0, PW, PH); px3.drawImage(pic, 0, 0, 20, 12); const s = px3.getImageData(0, 0, 20, 12).data, d = px2.getImageData(0, 0, PW, PH).data, far = (x, y) => { const X = Math.min(18.99, Math.max(0, x / PW * 20 - .5)), Y = Math.min(10.99, Math.max(0, y / PH * 12 - .5)), i = X | 0, j = Y | 0, a = X - i, b = Y - j, G = (u, v) => { const n = (v * 20 + u) * 4; return s[n] * .3 + s[n + 1] * .59 + s[n + 2] * .11; }; return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b; }, y = self.gray ||= new Float32Array(PW * PH), bins = new Uint32Array(64);
      for (let i = 0; i < y.length; i++) { const v = y[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; bins[v >> 2]++; } let n = 0, a = 0, b = 63; for (; a < 63 && (n += bins[a]) < y.length * .04; a++); n = 0; for (; b > 1 && (n += bins[b]) < y.length * .04; b--); low += (a * 4 - low) * .08; high += (Math.max(b * 4 + 4, a * 4 + 40) - high) * .08;
      for (let r = 0; r < PH; r++) for (let q = 0; q < PW; q++) { const i = r * PW + q, l = y[r * PW + Math.max(0, q - 1)], e = y[r * PW + Math.min(PW - 1, q + 1)], u = y[Math.max(0, r - 1) * PW + q], o = y[Math.min(PH - 1, r + 1) * PW + q], v = Math.min(1, Math.max(0, (y[i] - low) / (high - low))), k = Math.min(1, (Math.abs(e - l) + Math.abs(o - u)) / 62); const w0 = Math.min(1, Math.max(0, (far(q, r) - low) / (high - low))); light[i] = 255 * Math.min(1, v * .56 * (1 - .62 * w0) + Math.max(0, v - w0) * .7 + k * .62); }
      g.bindTexture(g.TEXTURE_2D, tc); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, PW, PH, g.RED, g.UNSIGNED_BYTE, light);
    },
    /** Where something moved, as a map of 64 by 36. It fades by itself. */
    moved(map) { if (map) for (let i = 0; i < trail.length; i++) trail[i] = Math.max(trail[i], map[i]); },
    /** A place in the picture (0 to 1, as the camera sees it) as a place in the light, mirrored like a mirror. */
    spot(x, y, z = 0) { const c = cover(); return [(1 - x * 2) * c[0], (1 - y * 2) * c[1], z]; },
    /** A place in the light as a place in the window, in pixels. */
    screen(p) { const k = Math.max(.05, 1 - p[2] / 3), a = asp(); return [((p[0] + V.viewX * p[2]) / a / k * .5 + .5) * cv.clientWidth, (.5 - (p[1] + V.viewY * p[2]) / k * .5) * cv.clientHeight]; },
    get cover() { return cover(); }, get asp() { return asp(); },
    line(a, b, wide = 1, bright = 1, hot = 0) { if (nl < LINES && bright > .004) { la.set([a[0], a[1], a[2], b[0], b[1], b[2], wide, bright, hot], nl * 9); nl++; } },
    dot(p, big = 3, bright = 1, hot = 0) { if (nd < DOTS && bright > .004) { da.set([p[0], p[1], p[2], big, bright, hot], nd * 6); nd++; } },
    ring(p, r, part = 1, wide = 1.4, bright = 1, hot = 0) { const n = Math.max(8, Math.ceil(64 * part)); let a = null; for (let i = 0; i <= n; i++) { const q = Math.PI / 2 - i / n * part * Math.PI * 2, b = [p[0] + Math.cos(q) * r, p[1] + Math.sin(q) * r, p[2]]; if (a) self.line(a, b, wide, bright, hot); a = b; } },
    draw(now) {
      const dt = Math.min(.4, seen ? (now - seen) / 1000 : .016); seen = now; size(); for (const [k, m] of [...moves]) { m.t += dt; const x = Math.min(1, m.t / Math.max(.001, m.secs)), e = m.ease === 'line' ? x : m.ease === 'out' ? 1 - Math.pow(1 - x, 3) : m.ease === 'in' ? x * x * x : x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2; V[k] = m.from + (m.v - m.from) * e; if (x >= 1) { moves.delete(k); m.ok(); } }
      V.turn += dt * V.spin; const T = now / 1000 % 3600, px = h / 800, a = asp(), view = [V.viewX, V.viewY]; let any = 0; for (let i = 0; i < trail.length; i++) { any |= trail[i]; trail[i] = trail[i] * Math.exp(-dt * 2.6); } if (any || self.was) { g.bindTexture(g.TEXTURE_2D, tk); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, MW, MH, g.RED, g.UNSIGNED_BYTE, trail); } self.was = any;
      to(full); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFuncSeparate(g.ONE, g.ONE, g.ZERO, g.ONE);
      const cell = h * cover()[1] / HIGH / px; use(points, { asp: a, view, T, swap: V.swap, form: V.form, fill: V.fill, live: V.live, heat: V.heat, wave: V.wave, turn: V.turn, lvl: V.lvl, size: 2.5 + (cell * .92 - 2.5) * V.live, px, shine: V.shine, cover: cover(), place: [V.x, V.y, V.zoom] }); bind(0, tc, points, 'C'); bind(1, tk, points, 'K'); g.bindVertexArray(vp); g.drawArrays(g.POINTS, 0, COUNT);
      const lines = (from, n) => { if (n <= 0) return; g.bindBuffer(g.ARRAY_BUFFER, lb); g.bufferSubData(g.ARRAY_BUFFER, 0, la, from * 9, n * 9); use(line, { asp: a, view, R: [w, h], px }); g.bindVertexArray(vl); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); }; lines(0, back); if (wears && haveSuit()) plates(T, view); lines(back, nl - back); back = 0; if (nd) { g.bindBuffer(g.ARRAY_BUFFER, db); g.bufferSubData(g.ARRAY_BUFFER, 0, da, 0, nd * 6); use(dot, { asp: a, view, R: [w, h], px }); g.bindVertexArray(vd); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, nd); } nl = nd = 0;
      g.disable(g.BLEND); g.bindVertexArray(vq); let src = full; for (const d of down) { to(d); use(blur, { e: [1 / src.w, 1 / src.h] }); bind(0, src.t, blur, 'I'); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); src = d; }
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); for (let k = down.length - 2; k >= 0; k--) { to(down[k]); use(blur, { e: [1.2 / down[k + 1].w, 1.2 / down[k + 1].h] }); bind(0, down[k + 1].t, blur, 'I'); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } g.disable(g.BLEND);
      to(null); use(last, { R: [w, h], T, flash: V.flash, glow: V.glow * .34, under: V.live > .5 ? (V.live * 2 - 1) * V.shine : 0, cover: cover() }); bind(0, full.t, last, 'I'); bind(1, down[0].t, last, 'B'); bind(2, tc, last, 'C'); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    },
    /** All lines drawn so far belong behind the suit. */
    behind() { back = nl; },
    /** The suit: pose(part) says where each plate is, see suit.js. null takes it off. */
    wear(pose) { wears = pose; }, get worn() { return !!wears; },
    /** Waits until the graphics are really done, to find out how long a picture takes. */
    finish() { to(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); },
    /** Less detail, for slower computers. */
    coarser(ms) { if (fine > .4) fine = Math.max(.4, fine * Math.max(.5, Math.min(.85, Math.sqrt(16 / ms)))); },
    end() { if (gone) return; gone = true; for (const m of moves.values()) m.ok(); moves.clear(); g.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  return self;
}
