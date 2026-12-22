// His body: a wall of metal rods that move. They ripple with his voice, lean in
// when he listens, sweep while he thinks and rise into numbers when he has one.
const FONT = { '0': '0e11131519110e', '1': '040c040404040e', '2': '0e11010204081f', '3': '1f02040201110e', '4': '02060a121f0202', '5': '1f101e0101110e', '6': '0608101e11110e', '7': '1f010204080808', '8': '0e11110e11110e', '9': '0e11110f01020c', ':': '00040400040400', '%': '18190204081303', '?': '0e110102040004', '-': '0000001f000000' };
export const TONE = { white: [0.86, 0.94, 1.0], green: [0.24, 0.93, 0.6], yellow: [1.0, 0.73, 0.08], blue: [0.2, 0.58, 1.0], red: [1.0, 0.2, 0.14] };
const VS = `#version 300 es
precision highp float; uniform sampler2D H; uniform mat4 P; uniform vec2 N; uniform float gap;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; out vec3 vN; out vec3 vP; out float vH; out float vG; out vec2 vC; flat out ivec2 vI;
void main(){ int id=gl_InstanceID, w=int(N.x); ivec2 c=ivec2(id%w,id/w); vec4 h=texelFetch(H,c,0); vec2 o=vec2(c)-(N-1.)*.5;
 float z=p.z>0.? h.r - (1.-smoothstep(.0,.001,p.z-.5))*0. : -1.2; vec3 q=vec3(o.x+p.x*gap,-(o.y)+p.y*gap,p.z>.4? h.r+(p.z-1.)*.16 : -1.2);
 vN=n; vP=q; vH=h.r; vG=h.g; vC=p.xy; vI=c; gl_Position=P*vec4(q,1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D H; uniform vec2 N; uniform vec3 tone; uniform vec3 eye; uniform float key;
in vec3 vN; in vec3 vP; in float vH; in float vG; in vec2 vC; flat in ivec2 vI; out vec4 o;
float at(ivec2 c){ c=clamp(c,ivec2(0),ivec2(N)-1); return texelFetch(H,c,0).r; }
void main(){ vec3 n=normalize(vN), v=normalize(eye-vP), L=normalize(vec3(-.55,.75,.62));
 float sh=1.; for(int i=1;i<5;i++){ float d=at(vI+ivec2(-i,-i))-(vP.z+float(i)*.62); sh*=1.-.62*smoothstep(0.,.9,d); }
 float around=(at(vI+ivec2(1,0))+at(vI-ivec2(1,0))+at(vI+ivec2(0,1))+at(vI-ivec2(0,1)))*.25;
 float ao=mix(.2,1.,smoothstep(-1.4,.5,vP.z-around)); vec3 metal=mix(vec3(.10,.145,.20),vec3(.34,.43,.53),smoothstep(-.2,2.6,vH));
 float d=max(dot(n,L),0.), s=pow(max(dot(reflect(-L,n),v),0.),26.), rim=pow(1.-max(dot(n,v),0.),3.);
 float fall=1.-.55*smoothstep(.35,1.25,length(vP.xy/(N*.5)));
 vec3 c=metal*(.14+1.0*d*sh)*ao*fall*key+vec3(.9,.96,1.)*s*.55*sh*fall*key+vec3(.25,.4,.55)*rim*.10*ao;
 float cap=step(.5,n.z), r=length(vC*vec2(1.)); float lamp=cap*(1.-smoothstep(.16,.22,r));
 c=mix(c,vec3(.03,.045,.06),lamp*.85); c+=tone*vG*(lamp*1.5+cap*(1.-smoothstep(.1,.75,r))*.42); c+=tone*vG*(1.-cap)*.22*smoothstep(-.8,vH,vP.z);
 c=c/(c*.32+1.); o=vec4(pow(c,vec3(.4545*1.06)),1.); }`;
const GV = `#version 300 es
precision highp float; uniform sampler2D H; uniform mat4 P; uniform vec2 N; layout(location=0) in vec2 p; out vec2 q; out float g;
void main(){ int w=int(N.x); ivec2 c=ivec2(gl_InstanceID%w,gl_InstanceID/w); vec4 h=texelFetch(H,c,0); g=h.g; q=p; vec2 o=vec2(c)-(N-1.)*.5; gl_Position=g<.04?vec4(2.,2.,2.,1.):P*vec4(o.x+p.x*2.6,-o.y+p.y*2.6,h.r+.25,1.); }`;
const GF = `#version 300 es
precision highp float; uniform vec3 tone; in vec2 q; in float g; out vec4 o; void main(){ float r=length(q); float a=pow(max(1.-r,0.),2.6)*g*.17; o=vec4(tone*a,a); }`;

export class Wall {
  constructor(canvas, cols, rows, o = {}) {
    this.cv = canvas; this.C = cols; this.R = rows; this.n = cols * rows; this.h = new Float32Array(this.n); this.v = new Float32Array(this.n); this.g = new Float32Array(this.n); this.data = new Float32Array(this.n * 4);
    this.mode = 'idle'; this.tone = [...TONE.white]; this.want = TONE.white; this.level = 0; this.spec = new Float32Array(32); this.t = 0; this.waves = []; this.look = [0, 0]; this.lookWant = [0, 0]; this.zoom = o.zoom || 1; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.key = 1;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (gl) this.setup(gl); else this.flat = canvas.getContext('2d');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; }); canvas.addEventListener('webglcontextrestored', () => { this.setup(gl); this.dead = false; });
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
  }
  setup(gl) {
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
    this.a = prog(VS, FS); this.b = prog(GV, GF);
    // One rod: a cap, four chamfers and four sides.
    const V = [], q = (a, b, c, d, n) => { for (const k of [a, b, c, a, c, d]) V.push(...k, ...n); }, i = 0.36, e = 0.47;
    q([-i, -i, 1.0001], [i, -i, 1.0001], [i, i, 1.0001], [-i, i, 1.0001], [0, 0, 1]);
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % 4], nx = (ax + bx) / 2, ny = (ay + by) / 2; q([ax * e, ay * e, 0.45], [bx * e, by * e, 0.45], [bx * i, by * i, 1], [ax * i, ay * i, 1], [nx * .72, ny * .72, .69]); q([ax * e, ay * e, 0], [bx * e, by * e, 0], [bx * e, by * e, 0.45], [ax * e, ay * e, 0.45], [nx, ny, 0]); }
    const buf = (d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); };
    this.rod = gl.createVertexArray(); gl.bindVertexArray(this.rod); buf(V); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); this.vn = V.length / 6;
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); buf([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  size() { const r = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(this.cv.clientWidth * r)), h = Math.max(2, Math.round(this.cv.clientHeight * r)); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } }
  set(mode, tone) { if (mode !== this.mode && !this.still) { if (mode === 'listening') this.waves.push({ t: 0, s: 1.6, x: 0, y: 0 }); if (mode === 'stopped') this.v.fill(-6); } this.mode = mode; this.want = TONE[tone] || TONE.white; if (!['speaking', 'idle', 'thinking'].includes(mode)) this.glyph = null; }
  show(text, ms = 5200, level) { const s = [...String(text)].filter((c) => FONT[c]); if (!s.length || s.length > 6) return; const k = this.R >= 24 ? (s.length * 18 + 4 < this.C ? 3 : 2) : 1, w = s.length * 6 * k - k, cells = new Set(), x0 = Math.round((this.C - w) / 2), y0 = Math.round((this.R - 7 * k) / 2); s.forEach((c, i) => { for (let y = 0; y < 7; y++) { const b = parseInt(FONT[c].substr(y * 2, 2), 16); for (let x = 0; x < 5; x++) if (b >> (4 - x) & 1) for (let a = 0; a < k; a++) for (let d = 0; d < k; d++) cells.add((y0 + y * k + a) * this.C + x0 + (i * 6 + x) * k + d); } }); this.glyph = { cells, until: performance.now() + ms, level }; }
  step(dt) {
    const { C, R, h, v, g, mode, spec } = this, slow = this.still ? 0.15 : 1; this.t += dt * slow; const T = this.t; for (let k = 0; k < 3; k++) this.tone[k] += (this.want[k] - this.tone[k]) * Math.min(1, dt * 7);
    if (this.glyph && performance.now() > this.glyph.until) this.glyph = null; const G = this.glyph; this.waves = this.waves.filter((w) => (w.t += dt) < 1.6); const lv = this.level;
    for (let y = 0, i = 0; y < R; y++) for (let x = 0; x < C; x++, i++) {
      const nx = (x - (C - 1) / 2) / (C / 2), ny = (y - (R - 1) / 2) / (R / 2), dx = nx * C / R, r = Math.hypot(dx, ny); let z = 0.32 + 0.26 * Math.sin(x * .21 + T * .62) * Math.cos(y * .29 - T * .43) + 0.12 * Math.sin((x + y) * .11 - T * .3), a = 0.02;
      if (mode === 'idle' || mode === 'off') { const b = Math.exp(-r * r * 1.1) * (.55 + .45 * Math.sin(T * 1.1)); z += b * .7; a += b * .42 * (.6 + .4 * Math.sin(x * .5 + T) * Math.cos(y * .6 - T * .7)); }
      else if (mode === 'listening') { const lid = (.34 + lv * .5) * (1 - dx * dx / 3.4), bowl = Math.max(0, 1 - Math.abs(Math.abs(ny) - lid) * 5) * (Math.abs(dx) < 1.85 ? 1 : 0); z = z * .6 + bowl * (1.5 + lv * 2.2); a += bowl * (.6 + lv * .6) + (Math.abs(ny) < lid ? Math.exp(-r * r * 2.2) * (.15 + lv * .9) : 0); }
      else if (mode === 'thinking') { const p = ((T * .55) % 1) * 2.6 - 1.3, q = Math.exp(-Math.pow((nx - p + ny * .22) * 6, 2)), p2 = (((T * .55) + .5) % 1) * 2.6 - 1.3, q2 = Math.exp(-Math.pow((nx + p2 - ny * .22) * 8, 2)); z = z * .55 + q * 2.3 + q2 * 1.2; a += q * .75 + q2 * .3; }
      else if (mode === 'speaking') { const b = Math.min(31, Math.floor(Math.abs(nx) * 30)), e = Math.min(1, spec[b] * (1.05 - Math.abs(nx) * .5)), m = Math.max(0, 1 - Math.abs(ny) / (.1 + e * .95)); z = z * .5 + m * (.35 + e * 3.2); a += m * m * (.14 + e * .72); }
      else if (mode === 'working') { const c = Math.abs(((x + y * .5 - T * 16) % 18 + 18) % 18 - 9) / 9, m = Math.max(0, 1 - Math.abs(ny) * 1.5), k = c > .62 ? 1 : 0; z = z * .5 + k * m * 2.1; a += k * m * .72; }
      else if (mode === 'asking') { const p = .75 + .25 * Math.sin(T * 3.4); z = z * .5; a += .03 * p; }
      else if (mode === 'stopped') { z = 0; a = Math.exp(-r * r * .8) * .5; }
      for (const w of this.waves) { const q = Math.exp(-Math.pow((r - w.t * 2.6) * 3.6, 2)) * Math.max(0, 1 - w.t / 1.4); z += q * w.s; a += q * .5; }
      if (G) { const on = G.cells.has(i); z = on ? 2.7 : z * .35; a = on ? .95 : a * .2; if (G.level !== undefined && y >= R - 4 && y <= R - 3) { const f = (x + .5) / C < G.level; z = f ? 1.5 : .1; a = f ? .7 : .02; } }
      if (mode === 'asking' && !G) { if (!this.q) { this.show('?', 1e9); this.q = this.glyph; } const on = this.q.cells.has(i); z = on ? 2.4 + .3 * Math.sin(T * 3.4) : z * .4; a = on ? .9 : a; }
      const K = mode === 'speaking' ? 260 : 130, D = mode === 'speaking' ? 24 : 15; v[i] += ((z - h[i]) * K - v[i] * D) * dt; h[i] += v[i] * dt; g[i] += (Math.min(1.15, a) - g[i]) * Math.min(1, dt * 13);
    }
    if (mode !== 'asking') this.q = null; for (let k = 0; k < 2; k++) this.look[k] += (this.lookWant[k] - this.look[k]) * Math.min(1, dt * 3);
  }
  draw() {
    const { cv, C, R } = this, W = cv.width, H = cv.height;
    if (this.flat) { const c = this.flat, s = Math.max(W / C, H / R), t = this.tone; c.fillStyle = '#18202a'; c.fillRect(0, 0, W, H); for (let i = 0; i < this.n; i++) { const x = (i % C - C / 2) * s + W / 2, y = (Math.floor(i / C) - R / 2) * s + H / 2, b = Math.max(0, Math.min(1, this.h[i] / 3)), g = this.g[i]; c.fillStyle = `rgb(${38 + b * 90 + t[0] * g * 190},${48 + b * 96 + t[1] * g * 190},${58 + b * 104 + t[2] * g * 190})`; c.fillRect(x + s * .08, y + s * .08, s * .84, s * .84); } return; }
    if (this.dead) return; const gl = this.gl, d = this.data; for (let i = 0; i < this.n; i++) { d[i * 4] = this.h[i]; d[i * 4 + 1] = this.g[i]; }
    gl.viewport(0, 0, W, H); gl.clearColor(.055, .075, .098, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, C, R, 0, gl.RGBA, gl.FLOAT, d);
    // Fill the frame edge to edge whatever its shape.
    const f = 2.6, asp = W / H, dist = Math.min((R / 2 - 1.6) * f, (C / 2 - 4.5) * f / asp) / this.zoom, ex = this.look[0] * 7, ey = 5.5 + this.look[1] * 5, eye = [ex, ey, dist], P = persp(f, asp, 2, dist + 20), M = mul(P, lookAt(eye, [ex * .28, ey * .1, 0]));
    gl.useProgram(this.a.p); const u = this.a.u; gl.uniform1i(u.H, 0); gl.uniformMatrix4fv(u.P, false, M); gl.uniform2f(u.N, C, R); gl.uniform1f(u.gap, 1); gl.uniform3fv(u.tone, this.tone); gl.uniform3fv(u.eye, eye); gl.uniform1f(u.key, this.key); gl.bindVertexArray(this.rod); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.vn, this.n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.useProgram(this.b.p); const w = this.b.u; gl.uniform1i(w.H, 0); gl.uniformMatrix4fv(w.P, false, M); gl.uniform2f(w.N, C, R); gl.uniform3fv(w.tone, this.tone); gl.bindVertexArray(this.quad); gl.disable(gl.DEPTH_TEST); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n); gl.depthMask(true);
  }
  run() { let last = performance.now(), acc = 0; const tick = (n) => { requestAnimationFrame(tick); if (document.hidden) { last = n; return; } const calm = ['idle', 'off', 'asking'].includes(this.mode) && !this.glyph && !this.waves.length, gap = calm ? 1000 / 24 : 1000 / 60; if (n - last < gap - 2) return; let dt = Math.min(.1, (n - last) / 1000); last = n; this.before?.(); while (dt > 0) { const s = Math.min(dt, 1 / 90); this.step(s); dt -= s; } this.draw(); }; requestAnimationFrame(tick); }
}
const persp = (f, a, n, z) => [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0];
const lookAt = (e, c) => { const nm = (v) => { const l = Math.hypot(...v); return v.map((k) => k / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const z = nm(e.map((k, i) => k - c[i])), x = nm(cr([0, 1, 0], z)), y = cr(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1]; };
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
