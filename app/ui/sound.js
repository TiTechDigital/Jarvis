// The microphone, his voice, and the few small sounds he makes.
/** Splits a sound into deep, low, middle and high, and adds up how strong each part is. The same for what he says and what the microphone hears. */
class Bands {
  constructor(rate) { this.c = [350, 1000, 2600].map((f) => 1 - Math.exp(-2 * Math.PI * f / rate)); this.a = [0, 0, 0]; this.b = [0, 0, 0]; }
  add(x, sum) { let was = 0; for (let q = 0; q < 3; q++) { this.a[q] += this.c[q] * (x - this.a[q]); this.b[q] += this.c[q] * (this.a[q] - this.b[q]); const y = this.b[q]; sum[q] += (y - was) * (y - was); was = y; } sum[3] += (x - was) * (x - was); }
}
const LINES = window.lang && window.lang !== 'en' ? `voices/${window.lang}` : 'voices';   // his recorded lines, in the language of the owner
export class Sound {
  constructor({ onLevel, onSpoken, onWord, onMic, onClip }) { Object.assign(this, { onLevel, onSpoken, onWord, onMic, onClip }); this.port = null; this.playing = new Map(); this.spec = new Float32Array(32); this.gen = 0; this.dead = -1; }
  out() { if (!this.ac) { this.ac = new AudioContext({ latencyHint: .08 }); this.an = this.ac.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = .55; this.bus = this.ac.createGain(); this.bus.connect(this.an); this.an.connect(this.ac.destination); this.bins = new Uint8Array(this.an.frequencyBinCount); this.next = 0; } if (this.ac.state === 'suspended') this.ac.resume(); return this.ac; }
  /** You are at your phone: his voice goes there instead of into the room. Gives the sound to send, and mixes in what the computer plays. */
  toPhone(on, more) {
    const ac = this.out(); this.an.disconnect(); this.more?.disconnect(); this.more = null; if (!on) { this.an.connect(ac.destination); return null; }
    this.phone ||= ac.createMediaStreamDestination(); this.an.connect(this.phone); if (more?.getAudioTracks().length) { this.more = ac.createMediaStreamSource(new MediaStream(more.getAudioTracks())); this.more.connect(this.phone); } return this.phone.stream.getAudioTracks()[0];
  }
  attach(port) { this.port = port; port.onmessage = (e) => { if (e.data.t === 'pcm') this.play(e.data); else if (e.data.t === 'line') this.onLine?.(e.data); else if (e.data.t === 'volume') this.by = e.data.by; }; port.start(); }
  play({ id, rate, samples, last, text }) {
    if (id <= this.dead) return; const ac = this.out(), p = this.playing.get(id) || { left: 0, last: false, nodes: [] }; this.playing.set(id, p); if (last) p.last = true;
    if (samples.length) { const b = ac.createBuffer(1, samples.length, rate); b.copyToChannel(samples, 0); const n = ac.createBufferSource(); n.buffer = b; n.connect(this.bus); const at = Math.max(ac.currentTime + .015, this.next); n.start(at); this.next = at + b.duration + .03; p.left++; p.nodes.push(n); this.shape(at, samples, rate); const wait = Math.max(0, (at - ac.currentTime) * 1000); setTimeout(() => id > this.dead && text && this.onWord?.(id, text), wait); let over = false; n.onended = () => { if (over) return; over = true; p.left--; this.done(id, p); }; setTimeout(() => n.onended?.(), wait + b.duration * 1000 + 700); }
    this.done(id, p);
  }
  /** Remembers how loud he is at every moment, so his ears can tell his voice from yours. */
  shape(at, x, rate) { const n = Math.round(rate * .02), N = Math.ceil(x.length / n), e = Array.from({ length: N }, () => [0, 0, 0, 0]), f = new Bands(rate); for (let k = 0; k < x.length; k++) f.add(x[k], e[Math.floor(k / n)]); for (const b of e) for (let q = 0; q < 4; q++) b[q] = Math.sqrt(b[q] / n); this.shapes = (this.shapes || []).filter((s) => s.at + s.e.length * .02 > this.ac.currentTime - 1); this.shapes.push({ at, e }); }
  outLevels(k) { if (!this.shapes?.length) return null; const t0 = this.ac.currentTime - k * .02, g = this.bus.gain.value, o = Array.from({ length: k }, () => [0, 0, 0, 0]); let any = false; for (const s of this.shapes) for (let i = 0; i < k; i++) { const v = s.e[Math.floor((t0 + i * .02 - s.at) / .02)]; if (v) { for (let q = 0; q < 4; q++) o[i][q] = v[q] * g; any = true; } } return any ? o : null; }
  done(id, p) { if (p.last && p.left === 0 && this.playing.has(id) && id > this.dead) { this.playing.delete(id); setTimeout(() => this.onSpoken(id), 40); } }
  /** Goes quiet while you speak over him, until he knows whether you meant him. */
  duck(on) { if (!this.ac) return; this.bus.gain.cancelScheduledValues(this.ac.currentTime); this.bus.gain.setTargetAtTime(on ? .16 : 1, this.ac.currentTime, on ? .02 : .12); }
  hush() { this.duck(false); for (const [id, p] of this.playing) { this.dead = Math.max(this.dead, id); p.nodes.forEach((n) => { try { n.onended = null; n.stop(); } catch {} }); } this.shapes = []; this.playing.clear(); this.next = 0; }
  /** Until his own voice has been downloaded he only writes. The system's robot voice is never used. */
  plain({ id, text, last }) { const p = this.playing.get(id) || { left: 0, last: false, nodes: [] }; this.playing.set(id, p); if (last) p.last = true; if (text) this.onWord?.(id, text); this.done(id, p); }
  /** Plays one of his recorded lines. Resolves when it is over. The microphone waits, so he does not hear himself. */
  async clip(name, tongue) {   // tongue: a line in another language than the one he speaks now
    this.quiet(); const mine = this.clipN = (this.clipN || 0) + 1, ac = this.out(); let b; try { b = await ac.decodeAudioData(await (await fetch(`${!tongue ? LINES : tongue === 'en' ? 'voices' : `voices/${tongue}`}/${name}.ogg`)).arrayBuffer()); } catch (e) { console.warn('clip', name, e.message); return; } if (mine !== this.clipN) return;
    const n = ac.createBufferSource(); n.buffer = b; n.connect(this.bus); this.clipping = n; this.muted = true; this.mutedTill = performance.now() + b.duration * 1000 + 3000; n.start(); this.onClip?.(); return new Promise((ok) => { n.onended = () => { if (this.clipping === n) { this.clipping = null; this.muted = false; this.onClip?.(); } ok(); }; });
  }
  async file(name) { return this.out().decodeAudioData(await (await fetch(name)).arrayBuffer()); }
  /** All his lines for the awakening are in one file per voice. This cuts it into single lines. */
  async cut(id) {
    const ac = this.out(), o = {}; try { const at = (await (await fetch(`${LINES}/awaken.json`)).json())[id], b = await this.file(`${LINES}/${id}-awaken.ogg`), r = b.sampleRate; for (const [k, [from, secs]] of Object.entries(at)) { const c = ac.createBuffer(1, Math.ceil(secs * r), r); c.copyToChannel(b.getChannelData(0).subarray(Math.floor(from * r), Math.floor(from * r) + c.length), 0); o[k] = c; } } catch (e) { console.warn('lines', e.message); } return o;
  }
  /** Says one ready-made line over the music. */
  line(b) { const n = this.out().createBufferSource(); n.buffer = b; const g = this.ac.createGain(); let e = 0, m = 0, k = 0; for (const v of b.getChannelData(0)) { const a = Math.abs(v); if (a > .02) { e += a * a; k++; } if (a > m) m = a; } g.gain.value = Math.min(.9 / (m || 1), .15 / Math.sqrt(e / (k || 1) || 1));   // every line equally loud
    n.connect(g).connect(this.bus); this.clipping = n; this.muted = true; this.mutedTill = performance.now() + b.duration * 1000 + 3000; n.onended = () => { if (this.clipping === n) { this.clipping = null; this.muted = false; } }; n.start(); }
  /** The music of the intro. time() is its clock, back() makes room for a line. */
  async score(name) {
    const ac = this.out(), g = ac.createGain(), n = ac.createBufferSource(); let b = null; try { b = await this.file(`music/${name}.ogg`); } catch (e) { console.warn('music', e.message); } g.connect(ac.destination); if (b) { n.buffer = b; n.connect(g); }
    const t0 = ac.currentTime + .06, w0 = performance.now(); if (b) n.start(t0); const late = () => (ac.outputLatency || 0) * (ac.outputLatency < .5);
    return { time: () => ac.state === 'running' ? Math.max(0, ac.currentTime - t0 - late()) : (performance.now() - w0) / 1000, back: (secs) => { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(.5, t, .05); g.gain.setTargetAtTime(1, t + secs, .22); }, stop: (secs) => { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, secs / 4); setTimeout(() => { try { n.stop(); } catch {} g.disconnect(); }, secs * 1000 + 200); } };
  }
  /** How loud he is right now, 0 to 1. */
  loud() { if (!this.clipping) return this.lv = (this.lv || 0) * .86; const x = this.wavy ||= new Float32Array(1024); this.an.getFloatTimeDomainData(x); let e = 0; for (const v of x) e += v * v; const l = Math.min(1, Math.sqrt(e / x.length) * 6); this.lv = (this.lv || 0) + (l - (this.lv || 0)) * (l > (this.lv || 0) ? .6 : .18); return this.lv; }
  quiet() { this.clipN = (this.clipN || 0) + 1; const n = this.clipping; if (n) { this.clipping = null; this.muted = false; try { n.stop(); } catch {} this.onClip?.(); } }
  /** The sound under the intro: a low note that opens into a chord. */
  swell(secs) {
    const ac = this.out(), t = ac.currentTime + .05, all = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(140, t); f.frequency.exponentialRampToValueAtTime(2600, t + secs * .62); f.frequency.exponentialRampToValueAtTime(300, t + secs + 1.6);
    all.gain.setValueAtTime(.0001, t); all.gain.exponentialRampToValueAtTime(.11, t + secs * .6); all.gain.exponentialRampToValueAtTime(.0001, t + secs + 1.8); f.connect(all).connect(ac.destination);
    for (const [hz, in_, type] of [[55, 0, 'sawtooth'], [55.4, 0, 'sawtooth'], [110, .2, 'triangle'], [164.8, .45, 'triangle'], [220.5, .5, 'triangle'], [277.2, .55, 'sine'], [329.6, .6, 'sine']]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(type === 'sawtooth' ? .22 : .3, t + secs * in_, .3); o.connect(g).connect(f); o.start(t); o.stop(t + secs + 2); }
  }
  /** The short sounds while his eyes are switched on. They are read once and then play without delay. */
  async effect(name, loud = 1) { const ac = this.out(), kept = this.effects ||= new Map(); if (!kept.has(name)) kept.set(name, this.file(`music/eyes-${name}.ogg`).catch((e) => { console.warn('sound', e.message); return null; })); const b = await kept.get(name); if (!b || !loud) return; const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; g.gain.value = loud; n.connect(g).connect(ac.destination); n.start(); }
  /** What lies under it, going on until stop is called. */
  async bed() {
    const ac = this.out(), g = ac.createGain(); let b = null, on = true, t = 0; const live = new Set(); g.gain.value = 0; g.connect(ac.destination); const stop = (secs = 2) => { if (!on) return; on = false; clearTimeout(t); g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, secs / 4); setTimeout(() => { for (const n of live) try { n.stop(); } catch {} g.disconnect(); }, secs * 1000 + 300); };
    this.file('music/eyes-bed.ogg').then((x) => { b = x; const turn = () => { if (!on) return; const n = ac.createBufferSource(), k = ac.createGain(), at = ac.currentTime + .05; n.buffer = b; k.gain.setValueAtTime(0, at); k.gain.linearRampToValueAtTime(1, at + 4); k.gain.setValueAtTime(1, at + b.duration - 4); k.gain.linearRampToValueAtTime(0, at + b.duration); n.connect(k).connect(g); n.start(at); live.add(n); n.onended = () => live.delete(n); t = setTimeout(turn, (b.duration - 4) * 1000); }; turn(); g.gain.setTargetAtTime(1, ac.currentTime, .6); }).catch((e) => console.warn('sound', e.message));
    return { stop, under: (yes) => on && g.gain.setTargetAtTime(yes ? .5 : 1, ac.currentTime, yes ? .08 : .4) };
  }
  voiceLevels() { if (!this.an) return this.spec.fill(0); this.an.getByteFrequencyData(this.bins); const hz = this.ac.sampleRate / this.an.fftSize; for (let i = 0; i < 32; i++) { const a = 90 * Math.pow(58, i / 32), b = 90 * Math.pow(58, (i + 1) / 32); let m = 0; for (let k = Math.floor(a / hz); k <= Math.ceil(b / hz) && k < this.bins.length; k++) m = Math.max(m, this.bins[k]); const v = Math.pow(m / 255, 2.6) * (1 + i / 30); this.spec[i] += (v - this.spec[i]) * (v > this.spec[i] ? .7 : .22); } return this.spec; }
  /** The microphone is wanted all the time. It can be lost in many ways: unplugged, another headset, sleep, a program that takes it. So
   *  he looks every two seconds whether sound still arrives, and opens it again until it does. */
  mic(id) { this.wantMic = id || ''; if (!this.guard) { this.guard = setInterval(() => this.look(), 2000); navigator.mediaDevices?.addEventListener?.('devicechange', () => { clearTimeout(this.changed); this.changed = setTimeout(() => this.other(), 1200); }); } this.wait = 0; return this.openMic(this.wantMic); }
  /** Another microphone is the usual one now. Some headsets change the list just because he opens them, so only a real change counts. */
  async other() { const k = await this.usual(); if (this.stream?.active && (this.wantMic || k === this.was)) return; this.was = k; this.openMic(this.wantMic); }
  async usual() { const d = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).find((x) => x.kind === 'audioinput' && x.deviceId === 'default'); return d ? d.groupId + d.label : ''; }
  look() {
    const now = performance.now(); if (this.opening || this.wantMic === undefined) return; if (this.mc?.state === 'suspended' || this.mc?.state === 'interrupted') this.mc.resume().catch(() => {});
    if (this.muted && now > (this.mutedTill || 0)) { this.muted = false; this.clipping = null; }   // a line of his that never reported its end
    if (now - (this.frameAt || 0) < 5000 || now < (this.nextTry || 0)) return; this.wait = Math.min(30000, (this.wait || 1000) * 2); this.nextTry = now + this.wait; console.warn('microphone silent, opening it again'); this.openMic(this.wantMic);
  }
  async openMic(id) { const mine = this.micN = (this.micN || 0) + 1; this.opening = true; try { await this.startMic(id, mine); } catch (e) { console.warn('microphone', e.message); } finally { if (mine === this.micN) { this.opening = false; this.frameAt = Math.max(this.frameAt || 0, performance.now() - 2000); } } }
  async startMic(id, mine) {
    const old = () => mine !== this.micN; for (const s of [this.stream, this.plainMic]) s?.getTracks().forEach((t) => t.stop()); this.plainMic = null; this.mc?.close().catch(() => {}); this.mc = null;
    const want = { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false }, far = this.far;   // far: the microphone of your phone, which takes his voice out by itself
    try { const s = far ? new MediaStream([far.clone()]) : await navigator.mediaDevices.getUserMedia({ audio: { ...want, ...(id ? { deviceId: { exact: id } } : {}) } }); if (old()) return s.getTracks().forEach((t) => t.stop()); this.stream = s; }
    catch (e) { if (old()) return; if (id && e.name === 'OverconstrainedError') return this.startMic('', mine); this.onMic({ ok: false, why: e.name === 'NotFoundError' ? 'No microphone found. Plug one in, then choose it in settings.' : e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow desktop apps to use it in the privacy settings of your system.' : 'The microphone would not start. Another program may be holding it.' }); return; }
    // A second, untouched copy of the same microphone, used only to tell who is talking. In the first one his own voice is
    // removed, but bits of it slip through and are made as loud as you. In the untouched one he always sounds the same.
    const same = this.stream.getAudioTracks()[0]?.getSettings().deviceId, mineS = this.stream;
    if (!far) try { const p = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(same ? { deviceId: { exact: same } } : {}) } }); if (old() || this.stream !== mineS) return p.getTracks().forEach((t) => t.stop()); this.plainMic = p; } catch { this.plainMic = null; }
    const ac = this.mc = new AudioContext({ sampleRate: 16000 }), src = ac.createMediaStreamSource(this.stream);
    const code = `${Bands};const none=()=>[0,1,2,3].map(()=>[0,0,0,0]);registerProcessor('m',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1280);this.u=new Float32Array(1280);this.p=none();this.f=new Bands(16000);this.n=0;this.two=false}process(i){const c=i[0][0],q=i[1][0];if(q)this.two=true;if(c)for(let k=0;k<c.length;k++){if(q){this.f.add(q[k],this.p[this.n/320|0]);this.u[this.n]=q[k]}this.b[this.n++]=c[k];if(this.n===1280){this.port.postMessage({s:this.b,u:this.two?this.u.slice():null,plain:this.two?this.p.map((v)=>v.map((x)=>Math.sqrt(x/320))):null});this.b=new Float32Array(1280);this.p=none();this.n=0}}return true}})`;
    const u = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await ac.audioWorklet.addModule(u); URL.revokeObjectURL(u); if (old()) return void ac.close().catch(() => {}); const w = new AudioWorkletNode(ac, 'm', { numberOfInputs: 2, numberOfOutputs: 0 }); src.connect(w); if (this.plainMic) ac.createMediaStreamSource(this.plainMic).connect(w, 0, 1); let lv = 0;
    w.port.onmessage = (e) => { this.frameAt = performance.now(); this.wait = 0; const { s, u, plain } = e.data, out = far ? null : this.outLevels(4); let r = 0; for (let k = 0; k < s.length; k++) r += s[k] * s[k]; const x = Math.min(1, Math.sqrt(r / s.length) * 9 * (this.by || 2.5)); lv += (x - lv) * (x > lv ? .8 : .3); this.onLevel(lv); if (!this.muted) this.port?.postMessage({ t: 'mic', samples: s, out, plain, whole: out && u }); };
    if (far) return this.onMic({ ok: true, name: 'Your phone' }); this.stream.getAudioTracks()[0].onended = () => { this.onMic({ ok: false, why: 'The microphone was unplugged.' }); setTimeout(() => !old() && this.openMic(''), 1500); }; this.onMic({ ok: true, name: this.stream.getAudioTracks()[0].label }); this.usual().then((k) => { this.was = k; });
  }
  chime(kind) { const ac = this.out(), t = ac.currentTime; const n = { wake: [[660, 0], [990, .07]], timer: [[784, 0], [988, .16], [1175, .32], [784, .7], [988, .86], [1175, 1.02]], ask: [[523, 0], [784, .11]] }[kind] || []; for (const [f, d] of n) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(kind === 'timer' ? .16 : .07, t + d + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d + (kind === 'timer' ? .5 : .24)); o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + .6); } }
}
