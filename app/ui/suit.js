// TiTech Man: a real 3D suit made of plates. Draws into the same picture as the points of light, with its own depth.
// The shapes come from studio/suit and are only loaded when he is needed.
let kit = null, coming = null;
export const fetchSuit = () => coming ||= import('./suit-data.js').then(({ PARTS, DATA }) => { const s = atob(DATA), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); kit = { parts: PARTS, raw: b.buffer }; return true; });
export const haveSuit = () => !!kit;
const H = '#version 300 es\nprecision highp float;\n';
const VS = H + `layout(location=0) in vec3 p; layout(location=1) in vec2 mo; layout(location=2) in vec3 n; uniform float asp; uniform vec2 view; uniform vec4 box; uniform mat3 M; uniform vec3 at; out vec3 P,N,O; out vec2 a;
void main(){ O=p*box.w+box.xyz; P=M*O+at; N=M*n; a=mo; float w=max(.05,1.-P.z/3.); gl_Position=vec4((P.x+view.x*P.z)/asp,P.y+view.y*P.z,1.1739*w-.4348,w); }`;
const FS = H + `in vec3 P,N,O; in vec2 a; uniform vec2 view; uniform float on,heat,ghost,lum,T,grain; out vec4 o;
float soft(vec3 r,vec3 d,vec3 u,vec2 s,float k){ float f=dot(r,d); if(f<=0.) return 0.; vec3 v=cross(d,u); vec2 q=abs(vec2(dot(r,v),dot(r,u))/f)-s; return smoothstep(k,-k,max(q.x,q.y)); }
vec3 room(vec3 r,float k){ vec3 c=mix(vec3(.016,.020,.028),vec3(.13,.145,.175),smoothstep(-.45,.95,r.y));
  c+=vec3(1.,.985,.96)*1.55*soft(r,normalize(vec3(-.55,.72,.62)),normalize(vec3(.4,.75,-.5)),vec2(.46,.34),.14+k);
  c+=vec3(.88,.94,1.)*.75*soft(r,normalize(vec3(.85,.22,.55)),vec3(0.,1.,0.),vec2(.16,.8),.10+k);
  c+=vec3(.92,.95,1.)*.20*soft(r,normalize(vec3(0.,-.25,1.)),vec3(0.,1.,0.),vec2(.8,.35),.30+k);
  c+=vec3(.25,.55,1.)*.45*soft(r,normalize(vec3(.92,.08,-.50)),vec3(0.,1.,0.),vec2(.30,1.1),.08+k); c+=vec3(.22,.50,1.)*.42*soft(r,normalize(vec3(-.95,.0,-.42)),vec3(0.,1.,0.),vec2(.26,1.1),.08+k);
  c+=vec3(.03,.05,.09)*smoothstep(-.2,-1.,r.y); return c; }
float h1(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec2 cell(vec2 p){ vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p+s*.5,s)-s*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 q=abs(g); return vec2(.5-max(q.x,dot(q,normalize(s))),0.); }
void main(){ vec3 n=normalize(N), V=normalize(vec3(-view*3.,3.)-P); float f=dot(n,V); if(f<0.) { n=-n; f=-f; } int m=int(a.x*255.+.5); float ao=a.y; vec3 q=O*grain;
  // titanium, dark blue, black, light, dark steel, honeycomb, white letters
  vec3 base,f0; float k,co=0.; if(m==0){ base=vec3(.034,.034,.036); f0=vec3(.36,.36,.37); k=.30; co=.04; } else if(m==1){ base=vec3(.003,.006,.017); f0=vec3(.026,.041,.088); k=.24; co=.05; } else if(m==2){ base=vec3(.006,.008,.011); f0=vec3(.030,.034,.042); k=.34; } else if(m==4){ base=vec3(.012,.013,.016); f0=vec3(.085,.089,.100); k=.30; co=.03; } else if(m==5){ base=vec3(.007,.008,.010); f0=vec3(.045,.048,.055); k=.34; } else if(m==6){ base=vec3(.75,.80,.86); f0=vec3(.05); k=.3; } else { base=vec3(.01,.05,.12); f0=vec3(.05); k=.1; }
  float far=length(fwidth(q)); if(m==5){ vec3 w=abs(n); vec2 u=w.x>w.y&&w.x>w.z?q.zy:w.y>w.z?q.xz:q.xy; float e=smoothstep(.02,.16,cell(u*11.).x), v=smoothstep(.10,.02,far); base*=mix(1.,1.9-1.6*e,v); f0*=mix(1.,2.6-2.3*e,v); }
  if((m==0||m==1||m==4)&&far<.03) n=normalize(n+(vec3(h1(floor(q*240.)),h1(floor(q*240.)+7.),h1(floor(q*240.)+13.))-.5)*.012*smoothstep(.03,.006,far));
  vec3 r=reflect(-V,n); float fr=pow(1.-clamp(f,0.,1.),5.);
  vec3 key=normalize(vec3(-.55,.72,.62)); float d=max(0.,dot(n,key)), side=max(0.,dot(n,normalize(vec3(.85,.22,.55)))); vec3 lit=vec3(1.,.98,.95)*d*.95+vec3(.7,.85,1.)*side*.30+vec3(.14,.45,1.)*.5*(max(0.,dot(n,normalize(vec3(.92,.08,-.5))))+max(0.,dot(n,normalize(vec3(-.95,0.,-.42)))))*.26+mix(vec3(.03,.04,.06),vec3(.12,.14,.18),n.y*.5+.5);
  float occ=clamp(ao*ao*1.15,0.,1.); vec3 c=base*lit*occ+room(r,k)*(f0+(1.-f0)*fr*.5)*mix(.10,1.,ao*ao)+co*room(r,.05)*(.10+.7*fr)*ao;
  if(m==3){ c=mix(vec3(.004,.012,.03),mix(vec3(.02,.36,1.),vec3(.45,.84,1.),.12+.55*f*f)*1.9*lum,min(1.,lum)); }
  vec3 e=vec3(.10,.46,1.); c+=mix(vec3(1.,.47,.1),vec3(.75,.92,1.),.35)*heat*(.05+2.4*pow(1.-f,1.8));
  float line=.5+.5*sin(O.y*90.-T*3.); vec3 g=e*(pow(1.-f,1.7)*1.05+.030+.05*line*(1.-f))*mix(.6,1.,ao); if(m==3) g+=e*.35; c=mix(c,g,ghost); o=vec4(c*on,on*(1.-ghost)); }`;
// ---- the skeleton: the body stands 2 high with its feet at 0, and every limb hangs from its own joint --------------
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]) || 1e-6, unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LONG = { arm: .300, fore: .265, thigh: .435, shin: .475 }, HEAD = .128;
const BONE = { pad: 'pad', upper: 'arm', upperplates: 'arm', fore: 'fore', foreplates: 'fore', thigh: 'thigh', thighplates: 'thigh', shin: 'shin', knee: 'shin', shinplates: 'shin', foot: 'foot', footplates: 'foot' };
/** He looks somewhere and stays with it for a while, like a person: mostly at you, now and then past you. t in seconds, gives back an angle. */
const LOOKS = [0, -.24, -.24, -.10, -.24, -.30, -.24, .02], EVERY = 3.6;
export function gaze(t) { const i = Math.floor(t / EVERY), at = (n) => LOOKS[((n % LOOKS.length) + LOOKS.length) % LOOKS.length], k = Math.min(1, (t - i * EVERY) / 1.1); return at(i) + (at(i + 1) - at(i)) * k * k * k * (k * (k * 6 - 15) + 10); }
/** Standing like somebody heavy: the feet never move, the chest breathes, the weight goes slowly from one leg to the other. Each joint is [x, y, z] on the side of positive x, the other side is its mirror image. */
export function stand(t = 0, { open = 1, look = 0 } = {}) {
  const b = Math.sin(t * 1.35) * .0035, s = Math.sin(t * .33) * .006, one = (k) => ({ shoulder: [k * .242 + s, 1.565 + b, -.006], elbow: [k * (.282 + .060 * open) + s, 1.272 + b, -.024], wrist: [k * (.292 + .090 * open) + s, 1.012 + b * .6, .050], hip: [k * .120 + s, 1.008, 0], knee: [k * .134 + s * .55, .575, .020], ankle: [k * .150, .101, -.010], toe: [k * .192, .060, .18] });
  return { chest: [s, b, 0], hips: { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [s, 0, 0] }, head: [s, 1.802 + b * 1.2, .012], turn: look, nod: b * 1.5, sides: [one(1), one(-1)] };
}
const flat = (x, y, z, w = 1, h = 1, d = w) => [x[0] * w, x[1] * w, x[2] * w, y[0] * h, y[1] * h, y[2] * h, z[0] * d, z[1] * d, z[2] * d];
/** A limb from a down to b. front is where it looks, side mirrors it, long is how long it was made, wide how thick it becomes. */
const hang = (a, b, front, side, long, wide) => {
  const y = unit(sub(a, b)), q = Math.abs(dot(front, y)), t = Math.max(0, Math.min(1, (q - .8) / .17)), f = t ? unit([front[0] * (1 - t), front[1] * (1 - t) + t, front[2] * (1 - t)]) : front, d = dot(f, y), z = unit([f[0] - y[0] * d, f[1] - y[1] * d, f[2] - y[2] * d]), x = cross(y, z); return { m: flat(x, y, z, wide * side, len(sub(a, b)) / long, wide), at: a };
};
/** From joints to places for the plates: { bone: [{ m, at }, ...] }, before the whole body is turned and moved. torso, hips and skull may bring their own place. */
export function bones(j) {
  const o = {}, put = (k, x, s) => (o[k] ||= []).push(s === undefined ? x : { ...x, s }), front = j.front || [0, 0, 1], up = j.up || [0, 1, 0]; put('torso', j.torso || { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: j.chest }); put('hips', j.hips || { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [0, 0, 0] });
  if (j.skull) put('head', j.skull); else { const c = Math.cos(j.turn), s = Math.sin(j.turn), C = Math.cos(j.nod), S = Math.sin(j.nod), h = HEAD; put('head', { m: [c * h, 0, -s * h, s * S * h, C * h, c * S * h, s * C * h, -S * h, c * C * h], at: j.head }); }
  j.sides.forEach((q, i) => {
    const k = i ? -1 : 1, away = (v, a) => v.map((x, n) => x + (j.right ? j.right[n] : n ? 0 : 1) * k * a), bend = away(front, .22), u = unit(sub(q.shoulder, q.elbow)), low = Math.max(.4, dot(u, up)); q.k = k;
    const pad = [0, 1, 2].map((n) => u[n] * .45 + up[n] * low); put('pad', hang(q.shoulder, [0, 1, 2].map((n) => q.shoulder[n] - pad[n]), front, k, len(pad), 1), i); put('arm', hang(q.shoulder, q.elbow, front, k, LONG.arm, 1), i); put('fore', hang(q.elbow, q.wrist, bend, k, LONG.fore, 1), i); { const w = unit(sub(q.elbow, q.wrist)), e = [0, 1, 2].map((n) => q.wrist[n] - w[n] - up[n] * .15); put('hand', hang(q.wrist, e, bend, k, len(sub(q.wrist, e)), 1)); }
    put('thigh', hang(q.hip, q.knee, away(front, .12), k, LONG.thigh, 1), i); put('shin', hang(q.knee, q.ankle, away(front, .16), k, LONG.shin, 1), i); const t = unit([q.toe[0] - q.ankle[0], 0, q.toe[2] - q.ankle[2]]); put('foot', { m: [t[2] * k, 0, -t[0] * k, 0, 1, 0, t[0], 0, t[2]], at: q.ankle });
  });
  return o;
}
// ---- the hand: 21 points as he sees them on yours. Lengths are measured from the wrist to the knuckle of the middle finger ----
export const GLOVE = .106;
const KNUCKLES = [[0, -.98, .36], [0, -1, .12], [0, -.97, -.12], [0, -.9, -.35]], FINGER = [[.46, .28, .24], [.5, .32, .25], [.46, .3, .25], [.36, .22, .22]], SPREAD = [.15, .03, -.09, -.22];
const THUMB = { open: [[-.04, -.16, .36], [-.12, -.42, .62], [-.14, -.68, .8], [-.13, -.92, .9]], fist: [[-.04, -.16, .34], [-.2, -.45, .5], [-.36, -.74, .38], [-.42, -.86, .1]] };
/** curl: how far each of the four fingers is closed, 0 to 1. thumb: 0 open, 1 closed. pinch: how close the thumb is to the tip of the first finger. */
export function fingers(curl, thumb = 0, pinch = 0) {
  const p = [[0, 0, 0], ...THUMB.open.map((a, i) => a.map((v, n) => v + (THUMB.fist[i][n] - v) * thumb))]; curl.forEach((v, f) => { let at = KNUCKLES[f], a = 0; p.push(at); FINGER[f].forEach((l, i) => { a += v * [1.45, 1.65, 1][i]; const q = SPREAD[f] * (1 - v); at = [at[0] - Math.sin(a) * l * Math.cos(q), at[1] - Math.cos(a) * l * Math.cos(q), at[2] + Math.sin(q) * l]; p.push(at); }); });
  if (pinch) { const t = p[8], e = [t[0] - .08, t[1] + .06, t[2] + .12]; for (const [i, k] of [[2, .15], [3, .62], [4, 1]]) { const a = p[1], goal = [0, 1, 2].map((n) => a[n] + (e[n] - a[n]) * k + (n === 2 ? .16 * Math.sin(k * 3) : 0)); p[i] = p[i].map((v, n) => v + (goal[n] - v) * pinch); } } return p;
}
/** side: 1 when the back of the hand is where the back of a right hand would be, -1 for the other. */
export function glove(p, side = 1) {
  const o = {}, put = (k, x) => (o[k] ||= []).push(x), long = len(sub(p[0], p[9])), across = sub(p[5], p[17]), W = (long + len(across) / .71) / 2, y = unit(sub(p[0], p[9])), palm = hang(p[0], p[9], unit(across), side, 1, W * 1.2), out = unit(cross(y, across)).map((v) => v * side), z = unit(across), nail = unit([0, 1, 2].map((n) => out[n] * .5 + z[n] * .85)); put('palm', palm);
  for (let f = 0; f < 5; f++) for (let i = 0; i < 3; i++) { const a = p[1 + f * 4 + i], q = p[2 + f * 4 + i], b = i === 2 ? q.map((v, n) => v + (v - a[n]) * .3) : q, u = unit(sub(a, b)); put(i === 2 ? 'tip' : 'seg', { ...hang(a, b, f ? z : unit(cross(nail, u)).map((v) => v * side), side, 1, W * (f ? f === 4 ? .56 : .63 : .7)), f }); } return o;
}
export const boneOf = (p) => p.set === 'head' ? 'head' : p.set === 'glove' ? { back: 'palm', heart: 'palm' }[p.group] || p.group : BONE[p.group] || (['pelvis', 'hipplates'].includes(p.group) ? 'hips' : 'torso');
/** a after b, for places like { m, at }. */
export const join = (a, b) => { const A = a.m, B = b.m, m = new Array(9), t = b.at; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2]; return { m, at: [0, 1, 2].map((r) => A[r] * t[0] + A[3 + r] * t[1] + A[6 + r] * t[2] + a.at[r]) }; };
/** The whole figure turned, tilted, sized and put somewhere. */
export const scaled = (k, at = [0, 0, 0]) => ({ m: [k, 0, 0, 0, k, 0, 0, 0, k], at });
export const root = (turn, tilt, zoom, at, mid = [0, 0, 0]) => { const c = Math.cos(turn), s = Math.sin(turn), C = Math.cos(tilt), S = Math.sin(tilt), m = [c * zoom, S * s * zoom, -C * s * zoom, 0, C * zoom, S * zoom, s * zoom, -S * c * zoom, C * c * zoom]; return { m, at: [0, 1, 2].map((r) => at[r] - m[r] * mid[0] - m[3 + r] * mid[1] - m[6 + r] * mid[2]) }; };
/** kit: the little helpers of the hologram, so both draw with the same tools. */
export function suit(g, { prog, use }) {
  const p = prog(VS, FS), raw = kit.raw, list = kit.parts.map(([name, set, group, mat, n, i, x, y, z, s, at]) => {
    const vao = g.createVertexArray(); g.bindVertexArray(vao); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Uint8Array(raw, at, n * 12), g.STATIC_DRAW); const e = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, e); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint8Array(raw, at + n * 12, i * 2), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.SHORT, true, 12, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 2, g.UNSIGNED_BYTE, true, 12, 6); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 3, g.BYTE, true, 12, 8); g.bindVertexArray(null);
    return { name, set, group, mat, vao, n: i, box: [x, y, z, s], mid: [x, y, z], side: name.endsWith('+') ? 0 : name.endsWith('-') ? 1 : -1, grain: set === 'head' ? 1 : set === 'glove' ? .75 : 7.8 };
  });
  return {
    list,
    /** pose(part) says where a plate is: { m: nine numbers, at, on, heat, ghost, lum }, or null when it is not there. */
    draw(o, pose) {
      g.useProgram(p.p); use(p, { asp: o.asp, view: o.view, T: o.T });
      // What is nearest comes first: what it hides then costs nothing.
      const solid = [], light = [], depth = (x, q) => q.m[2] * x.mid[0] + q.m[5] * x.mid[1] + q.m[8] * x.mid[2] + q.at[2]; for (const x of list) { const all = pose(x); if (all) for (const q of Array.isArray(all) ? all : [all]) (q.ghost > .001 ? light : solid).push([x, q, depth(x, q)]); } solid.sort((a, b) => b[2] - a[2]); let was = null;
      const one = ([x, q]) => { g.uniformMatrix3fv(p.u.M, false, q.m); g.uniform3f(p.u.at, ...q.at); g.uniform1f(p.u.on, q.on ?? 1); g.uniform1f(p.u.heat, q.heat || 0); g.uniform1f(p.u.ghost, q.ghost || 0); g.uniform1f(p.u.lum, q.lum ?? 1); if (was !== x) { was = x; g.uniform4f(p.u.box, ...x.box); g.uniform1f(p.u.grain, x.grain); g.bindVertexArray(x.vao); } g.drawElements(g.TRIANGLES, x.n, g.UNSIGNED_SHORT, 0); };
      solid.forEach(one); if (light.length) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.depthMask(false); light.forEach(one); g.depthMask(true); g.disable(g.BLEND); }
    },
  };
}
