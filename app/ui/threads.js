// His body: a bundle of threads of light, like vocal cords. They tremble with his
// voice, part when he listens, braid while he thinks and rise to spell a word or a
// number. The colours come from the style sheet, so they follow the sky outside.
const MODES = ['idle', 'listening', 'thinking', 'speaking', 'working', 'asking', 'stopped'];
export const TONE = { green: '#46eea6', yellow: '#ffc142', violet: '#b79dff', red: '#ff4b3e' };
const rgb = (hex) => { const n = parseInt(hex.trim().replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((c) => c / 255); };

const FIELD = `
uniform float T, lvl, open, reliefH, relief, w[7], spec[33];
uniform sampler2D word;
float voice(float u){ float p=clamp(abs(u),0.,.999)*32., s=0., n=0.; int c=int(p); for(int i=-3;i<=4;i++){ int k=c+i; float d=(float(k)-p)/1.7, q=exp(-d*d); s+=spec[min(abs(k),32)]*q; n+=q; } return s/n; }
// Where a thread is at u (-1 left, 1 right). v is its place in the bundle. Gives height and depth.
vec2 at(float u, float v, float id){
  float e=exp(-u*u*3.2), s=voice(u), g=v<0.?-1.:1.; vec2 r=vec2(0);
  if(w[0]>.001){ float th=.45+1.1*sin(u*1.5+T*.21)+.7*sin(u*.7-T*.13), q=(.33+.07*sin(u*2.6-T*.17))*(1.+.13*sin(u*3.+id*.7+T*.4)); r+=w[0]*vec2(.1*sin(u*2.1+T*.31)+.05*sin(u*4.3-T*.23)+v*q*cos(th), v*q*sin(th)); }
  if(w[1]>.001) r+=w[1]*vec2(g*(.05+lvl*.2)*e+v*(.04+(.24+lvl*.14)*e)+sin(u*24.-T*9.)*lvl*.035*e*v, 0.);
  if(w[2]>.001){ float th=u*6.+T*2.4, q=.19+.03*sin(T*1.3); r+=w[2]*vec2(v*q*cos(th)+.05*sin(u*3.+T), v*q*sin(th)); }
  if(w[3]>.001) r+=w[3]*vec2(v*(.08+s*.7*(1.-.45*abs(u)))+.05*s*sin(u*13.+T*11.+v*2.2), v*.14*sin(u*3.+T*.8));
  if(w[4]>.001) r+=w[4]*vec2(v*.14+.012*sin(u*4.+T*2.+id), 0.);
  if(w[5]>.001) r+=w[5]*vec2((g*(.15+.02*sin(T*2.))+v*.09)*smoothstep(1.,.45,abs(u)), 0.);
  if(w[6]>.001) r+=w[6]*vec2(v*.01, 0.);
  if(relief>.001){ float k=textureLod(word,vec2(u*.5+.5,.5-v*.5),2.).r; r=mix(r, vec2(v*reliefH+k*.03+.035*s*sin(u*11.+T*9.+v*3.), k*.12), relief); }
  return r*open;
}`;
const VS = `#version 300 es
precision highp float; layout(location=0) in vec2 a; uniform float N, birth, scale, cy, dpr, wide; uniform vec2 res, look; ${FIELD}
out float side, hu, hv, deep, id, calm;
vec2 put(float u){ vec2 p=at(u,hv,id); float k=1./(1.-p.y*.5); deep=p.y; return vec2(u*1.04*mix(1.,k,.35)+look.x*p.y*.25, (p.x*k+look.y*p.y*.3)*scale+cy); }
void main(){ id=float(gl_InstanceID); hv=N<2.?0.:id/(N-1.)*2.-1.; hu=a.x*2.1-1.05; side=a.y; calm=w[3]*(1.-smoothstep(.02,.4,voice(hu)));   // silent stretches bunch up, so they are drawn softer
  vec2 q=put(hu+.004), p=put(hu), d=normalize((q-p)*res+vec2(1e-5,0.)); gl_Position=vec4(p+vec2(-d.y,d.x)*side*2.*wide*dpr/res,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in float side, hu, hv, deep, id, calm; out vec4 o;
uniform float T, N, birth, open, relief, mark, tint, wide, room, flash, w[7]; uniform vec3 ca, cb, tone; uniform sampler2D word;
float rnd(float n){ return fract(sin(n*91.17)*47453.5); }
void main(){
  float px=side*wide*mix(2.,1.,smoothstep(0.,.5,open)), core=exp(-px*px*.8), halo=exp(-px*px*.16)*.13, r=rnd(id+1.);
  float mixer=clamp(.5+.38*hv+.45*sin(hu*1.7+T*.12)+(r-.5)*.3,0.,1.); vec3 c=mix(mix(ca,cb,mixer),tone,tint);
  float lit=(.2+.16*r)*(1.+deep*2.2)*(1.-.75*smoothstep(.7,1.05,abs(hu)));
  // Light that runs along single threads: rare at rest, busy while he works.
  float run=pow(fract(-hu*.5+T*(.05+.09*r)+r*7.),16.)*step(.8,rnd(id*3.+5.)), rush=pow(fract(-hu*.9+T*(.7+.5*r)+r*9.),9.);
  lit=(lit+run*.4*(1.-w[4])+rush*1.1*w[4]+w[3]*.1)*room*(1.-.72*calm)*(1.+flash*1.3);   // dimmer when many threads share little room
  float k=texture(word,vec2(hu*.5+.5,.5-hv*.5)).r, spell=.07*smoothstep(1.,.35,abs(hv))*smoothstep(1.,.5,abs(hu))+k*1.05;
  if(mark>=0.&&abs(hv+.9)<.05) spell=(hu>-.6&&hu<.6)?((hu+.6)/1.2<mark?1.1:.16):.04;
  lit=mix(lit,spell,relief);
  lit=mix(2.7/N,lit,smoothstep(0.,.35,open));
  float head=mix(-1.1,1.1,birth); lit*=smoothstep(head,head-.03,hu); if(birth<1.) lit+=exp(-abs(hu-head)*42.)*.5*step(hu,head+.02);
  o=vec4(mix(c,vec3(1),core*.18*clamp(lit,0.,1.))*(core+halo)*lit,1.);
}`;
const BV = `#version 300 es
layout(location=0) in vec2 a; out vec2 p; void main(){ p=a; gl_Position=vec4(a,0.,1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform vec3 sa, sb, ca, cb, tone, sun; uniform float cy, tint, open, asp, px, T, rain, snow, fog, cloud, wind, star, flash;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
float soft(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 c=mix(sb,sa,smoothstep(-1.,1.,p.y)); vec2 q=vec2(p.x*asp,p.y); float d=length(vec2(p.x*.55,(p.y-cy)*1.25)); c+=mix(ca,tone,tint)*exp(-d*d*3.2)*.085*open;
  // The sky outside. Whatever is not there costs nothing. The sun is a glow without an edge, low and strong in the morning and the evening.
  if(sun.z>.01){ vec2 a=(p-sun.xy)*vec2(.8,1.); c+=cb*exp(-dot(a,a)*2.6)*.1*sun.z; }
#ifdef FULL
  if(cloud>.02){ float n=soft(q*vec2(.9,2.1)+vec2(T*(.012+.05*wind),0.))*.65+soft(q*vec2(2.3,4.8)+vec2(T*(.02+.08*wind),7.))*.35; c*=1.+cloud*(n-.55)*.42*smoothstep(-.7,.9,p.y); }
  if(fog>.02){ float n=soft(q*vec2(.55,2.6)+vec2(T*.025,-T*.01))*.6+soft(q*vec2(1.3,5.)+vec2(-T*.02,3.))*.4; c+=vec3(.9,1.,1.05)*fog*(n-.42)*.075*smoothstep(1.1,-.6,p.y); }
  if(star>.02) for(int i=0;i<2;i++){ float z=9.+float(i)*7.; vec2 g=q*z, k=floor(g); float r=h2(k+float(i)*31.); if(r>.86){ vec2 e=(fract(g)-.2-.6*vec2(h2(k+3.),h2(k+5.)))/z*px; c+=cb*star*exp(-dot(e,e)*.9)*(.3+.28*sin(T*(.3+r*.5)+r*90.))*smoothstep(-.25,.7,p.y)*(r-.8)*5.; } }
  if(rain>.02) for(int i=0;i<3;i++){ float z=1.+float(i)*.75, x=(q.x+q.y*(.05+wind*.4))*13.*z, k=floor(x), r=h1(k+float(i)*57.); if(r<.16+rain*.6){ float f=fract(q.y*.42*z+T*(.42+.22*h1(k*3.7))*(.8+.5*rain)+h1(k*1.9+7.)), e=(fract(x)-.25-.5*h1(k*5.3))/(13.*z)*px, l=.13+.09*rain; if(f<l) c+=mix(ca,cb,.55)*exp(-e*e*1.1)*(1.-f/l)*smoothstep(0.,.012,f)*(.3-.07*float(i)); } }
  if(snow>.02) for(int i=0;i<4;i++){ float z=2.6+float(i)*1.7; vec2 g=q*z; g.y+=T*(.2+.05*float(i)); g.x+=T*wind*.5+float(i)*3.3; float row=floor(g.y); g.x+=.35*sin(T*.35+row*2.1)+h1(row)*9.; vec2 k=vec2(floor(g.x),row); float r=h2(k+float(i)*17.); if(r<.2+snow*.5){ vec2 e=(fract(g)-.22-.56*vec2(h2(k+2.),h2(k+9.)))/z*px; float w=3.1-.5*float(i); c+=vec3(.9,.95,1.)*exp(-dot(e,e)/(w*w))*(.5-.08*float(i)); } }
#endif
  c+=vec3(.62,.58,.9)*flash*.13*smoothstep(-1.1,1.,p.y);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.; o=vec4(c,1.); }`;

/** Without a graphics card the processor has to draw every picture. Then a few threads must do, a few times a second. */
const cardOf = (gl) => { const x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }, slow = (card) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card);

export class Threads {
  constructor(canvas, { count = 96, points = 520, wide = 5, size = 1 } = {}) {
    Object.assign(this, { cv: canvas, N: count, M: points, wide, t: 0, level: 0, spec: new Float32Array(33), mode: 'idle', air: {}, flash: 0, birth: 1, open: 1, mark: -1, relief: 0, tint: 0, tone: [1, 1, 1], look: [0, 0], lookWant: [0, 0], cy: 0, scale: size, tweens: new Map(), word: '', until: 0 });
    this.w = MODES.map((_, i) => i ? 0 : 1); this.spot = [0, size]; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.dye();
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (gl) { this.card = cardOf(gl); if (slow(this.card)) Object.assign(this, { soft: true, fine: .5, N: Math.min(count, 44), M: Math.min(points, 120) }); this.setup(gl); } else this.flat = canvas.getContext('2d');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; }); canvas.addEventListener('webglcontextrestored', () => { this.setup(gl); this.dead = false; if (this.word) this.spell(); });
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
  }
  /** Reads the colours again, for when the time of day has moved on. */
  dye() { const s = getComputedStyle(document.body), c = (n) => rgb(s.getPropertyValue(n) || '#ffffff'); this.sky = [c('--sky'), c('--ground')]; this.light = [c('--light'), c('--glow')]; }
  setup(gl) {
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u }; };
    this.line = prog(VS, FS); this.back = prog(BV, this.soft ? BF : BF.replace('es\n', 'es\n#define FULL\n'));
    const strip = new Float32Array(this.M * 4); for (let i = 0; i < this.M; i++) strip.set([i / (this.M - 1), -1, i / (this.M - 1), 1], i * 4);
    const make = (d) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return a; };
    this.strip = make(strip); this.quad = make(new Float32Array([-1, -1, 3, -1, -1, 3]));
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  size() { const r = this.dpr = Math.min(devicePixelRatio || 1, 2) * (this.fine || 1), w = Math.max(2, Math.round(this.cv.clientWidth * r)), h = Math.max(2, Math.round(this.cv.clientHeight * r)); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; if (this.word) this.spell(); if (this.going && !this.rest) this.draw(); } }   // a new size wipes the picture, so it is drawn again at once
  set(mode, tone) { this.mode = MODES.includes(mode) ? mode : 'idle'; this.hue = tone && TONE[tone] ? rgb(TONE[tone]) : null; if (!['speaking', 'idle', 'thinking'].includes(this.mode)) this.hide(); }
  /** Moves the bundle: height from -1 (bottom) to 1 (top), and size. */
  place(y, size) { this.spot = [y, size]; }
  tween(key, to, ms) { this.tweens.set(key, { from: this[key], to, ms: this.still ? 1 : ms, t: 0 }); }
  settle() { this.tweens.clear(); this.birth = this.open = 1; }
  /** The threads rise and spell a word. level, 0 to 1, adds a measuring line below it. */
  show(text, ms = 5200, level) { this.word = String(text).trim().slice(0, 40); this.mark = level === undefined ? -1 : level; this.until = this.word ? performance.now() + ms : 0; if (this.word) this.spell(); }
  hide() { this.until = 0; }
  spell() {
    const W = 1536, H = Math.max(64, Math.round(W * (.46 * this.cv.height) / (this.cv.width * 1.02))), c = this.pad ||= document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const font = (s) => { x.font = `640 ${s}px "Mona Sans", sans-serif`; x.fontStretch = 'expanded'; }; let s = H * .74; font(s); const wide = x.measureText(this.word).width; if (wide > W * .74) font(s *= W * .74 / wide);
    const m = x.measureText(this.word); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(this.word, W / 2, H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - (this.mark >= 0 ? H * .05 : 0)); if (!this.gl) return;
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  }
  step(dt) {
    const go = (rate) => 1 - Math.exp(-dt * rate); this.t += dt * (this.still ? .12 : 1 + .5 * (this.air.wind || 0)); this.flash = this.flash < .01 ? 0 : this.flash * Math.exp(-dt * 2.2);   // wind makes him a little livelier
    for (const [k, w] of this.tweens) { w.t = Math.min(1, w.t + dt * 1000 / w.ms); const e = w.t < .5 ? 4 * w.t ** 3 : 1 - (-2 * w.t + 2) ** 3 / 2; this[k] = w.from + (w.to - w.from) * e; if (w.t === 1) this.tweens.delete(k); }
    MODES.forEach((m, i) => { this.w[i] += ((m === this.mode ? 1 : 0) - this.w[i]) * go(this.mode === 'stopped' ? 16 : 5.5); });
    this.relief += ((performance.now() < this.until ? 1 : 0) - this.relief) * go(4.2); if (this.relief < .002 && !this.until) this.word = '';
    this.tint += ((this.hue ? .86 : 0) - this.tint) * go(6); if (this.hue) this.tone = this.tone.map((c, i) => c + (this.hue[i] - c) * go(this.tint < .1 ? 60 : 7));
    this.cy += (this.spot[0] - this.cy) * go(3.2); this.scale += (this.spot[1] - this.scale) * go(3.2); for (const k of [0, 1]) this.look[k] += (this.lookWant[k] - this.look[k]) * go(2.5); this.near = (this.near || 0) + (this.level - (this.near || 0)) * go(18);
  }
  draw() {
    if (this.flat) return this.plain(); if (this.dead) return; const { gl, cv, line, back } = this, U = line.u, B = back.u;
    gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.useProgram(back.p); gl.uniform3fv(B.sa, this.sky[0]); gl.uniform3fv(B.sb, this.sky[1]); gl.uniform3fv(B.ca, this.light[1]); gl.uniform3fv(B.tone, this.tone); gl.uniform1f(B.cy, this.cy); gl.uniform1f(B.tint, this.tint); gl.uniform1f(B.open, this.open); gl.uniform3fv(B.cb, this.light[0]);
    // Drops, flakes and clouds are for the graphics card. Where the processor has to draw them, only the colours change.
    const a = this.air, k = this.soft || this.pause ? 0 : this.open; gl.uniform1f(B.asp, cv.width / cv.height); gl.uniform1f(B.px, cv.height / 2 / this.dpr); gl.uniform1f(B.T, this.t % 3600); gl.uniform3f(B.sun, a.sunX || 0, a.sunY || 0, (a.sun || 0) * this.open); for (const n of ['rain', 'snow', 'fog', 'cloud', 'star']) gl.uniform1f(B[n], (a[n] || 0) * k); gl.uniform1f(B.wind, a.wind || 0); gl.uniform1f(B.flash, this.flash); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(line.p); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const [k, v] of Object.entries({ T: this.t, N: this.N, lvl: this.near || 0, open: this.open, birth: this.birth, reliefH: .46, relief: this.relief, scale: this.scale, cy: this.cy, mark: this.mark, tint: this.tint, flash: this.flash, dpr: this.dpr, wide: this.wide, room: Math.max(.34, Math.min(1, Math.pow(cv.height / this.dpr * this.scale / this.N / 8, .8))) })) if (U[k]) gl.uniform1f(U[k], v);
    gl.uniform1fv(U.w, this.w); gl.uniform1fv(U.spec, this.spec); gl.uniform2f(U.res, cv.width, cv.height); gl.uniform2fv(U.look, this.look); gl.uniform3fv(U.ca, this.light[0]); gl.uniform3fv(U.cb, this.light[1]); gl.uniform3fv(U.tone, this.tone);
    gl.bindVertexArray(this.strip); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.M * 2, this.N);
  }
  /** Simple version for computers without 3D graphics. */
  plain() {
    const { flat: c, cv, t: T, near = 0 } = this, W = cv.width, H = cv.height, hex = (v, a = 1) => `rgba(${v.map((k) => Math.round(k * 255)).join()},${a})`, g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, hex(this.sky[0])); g.addColorStop(1, hex(this.sky[1])); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const mid = H / 2 * (1 - this.cy), k = H / 2 * this.scale, hue = this.light[0].map((v, i) => v + (this.tone[i] - v) * this.tint), n = 26, talk = this.w[3], hear = this.w[1]; c.lineWidth = this.dpr; c.strokeStyle = hex(hue, .5 * (1 - .8 * this.relief));
    for (let i = 0; i < n; i++) { const v = i / (n - 1) * 2 - 1; c.beginPath(); for (let j = 0; j <= 90; j++) { const u = j / 45 - 1, e = Math.exp(-u * u * 3.2), s = this.spec[Math.min(32, Math.floor(Math.abs(u) * 32))], q = .33 * Math.cos(.45 + 1.1 * Math.sin(u * 1.5 + T * .21)) * (1 - talk - hear) + talk * (.05 + s * .6) + hear * (.05 + (.3 + near * .3) * e); if ((u + 1) / 2 > this.birth) break; c.lineTo((u + 1) / 2 * W, mid - (v * q + .08 * Math.sin(u * 2.1 + T * .3) * (1 - talk - hear)) * k * this.open); } c.stroke(); }
    if (this.relief > .02) { const s = Math.min(H * .2, W * .9 / Math.max(3, this.word.length)); c.font = `640 ${s}px "Mona Sans", sans-serif`; c.textAlign = 'center'; c.fillStyle = hex(hue, this.relief); c.fillText(this.word, W / 2, mid + s * .35); }
  }
  /** At rest he moves so slowly that fewer pictures look the same. */
  run() { this.going = true; let last = performance.now(); const tick = (n) => { requestAnimationFrame(tick); if (document.hidden || this.rest || this.nap || this.unseen) { last = n; return; } const calm = ['idle', 'asking', 'stopped'].includes(this.mode) && !this.word && !this.tweens.size && Math.abs(this.cy - this.spot[0]) < .004, gap = Math.max(1000 / Math.min(this.most || 60, calm ? this.soft ? 5 : document.hasFocus() ? 24 : 12 : this.soft ? 12 : 60), (calm ? 2 : 1) * (this.pause || 0)); if (n - last < gap - 2) return; const dt = Math.min(.1, (n - last) / 1000); last = n; this.before?.(); this.step(dt); if (n - (this.asked || 0) < (this.asked ? 2500 : 700) || !this.gl) return this.draw(); this.asked = n; const t = performance.now(); this.draw(); this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4)); this.easy(performance.now() - t); }; requestAnimationFrame(tick); }
  /** Now and then he measures how long one picture takes. On a computer without a good graphics card the processor draws it, and then his voice
      would stutter while he speaks. So there the picture gets a little coarser and comes less often. The voice matters more. */
  easy(ms) { this.ms = this.ms ? this.ms * .5 + ms * .5 : ms; this.pause = this.ms > 6 ? Math.min(90, this.ms * 4) : 0; if (this.ms > 14 && (this.fine || 1) > .5) { this.fine = Math.max(.5, (this.fine || 1) * .75); this.size(); } }
}
