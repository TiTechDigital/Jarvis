// His eyes: the camera, and who looks at its pictures how often. Nothing is saved and nothing is sent.
const NAP = { face: 3, body: 3, hands: 2, things: 3 };   // so much slower while nothing moves
const why = (e) => e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'I cannot find a camera on this computer.' : e.name === 'NotAllowedError' ? 'The camera is blocked in the privacy settings of the system.' : 'The camera would not start. Another program may be using it.';
export class Sight {
  /** model(kind) brings the file for one ability, on(kind, data) is told what was seen. */
  constructor({ model, on = () => {} }) { Object.assign(this, { model, on, rates: {}, next: {}, have: new Map(), waiting: new Map(), busy: 0, calm: 0, ms: {} }); this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; }
  get isOpen() { return !!this.stream; }
  get shape() { return this.video.videoWidth / this.video.videoHeight || 16 / 9; }
  async open(id) {
    if (this.stream) return; const v = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { ...v, ...(id ? { deviceId: { exact: id } } : {}) } }); } catch (e) { if (id && e.name === 'OverconstrainedError') return this.open(''); throw new Error(why(e)); }
    this.stream = s; s.getVideoTracks()[0].onended = () => { if (this.stream === s) { this.close(); this.on('lost'); } }; this.video.srcObject = s; await this.video.play(); for (let i = 0; i < 60 && !this.video.videoWidth; i++) await new Promise((k) => setTimeout(k, 50));
    clearInterval(this.beat); this.beat = setInterval(() => this.tick(), 16); this.on('open');
  }
  close() { clearInterval(this.beat); const s = this.stream; this.stream = null; s?.getTracks().forEach((t) => t.stop()); this.video.srcObject = null; if (s) this.on('closed'); }
  start() { if (this.worker) return this.worker; const w = this.worker = new Worker(new URL('sight-worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => this.got(e.data); w.onerror = (e) => { this.on('fault', e.message || 'the part that looks did not start'); for (const [, no] of this.waiting.values()) no(new Error('My eyes did not start on this computer.')); this.waiting.clear(); this.end(); }; return w; }
  end() { this.worker?.terminate(); this.worker = null; this.many = 0; this.have.clear(); this.busy = 0; }
  /** Teaches him one way of seeing. */
  async learn(kind) { if (kind === 'move') { this.start(); this.have.set(kind, {}); return {}; } if (this.have.has(kind)) return this.have.get(kind); const m = await this.model(kind); return new Promise((ok, no) => { this.waiting.set(kind, [ok, no]); this.start().postMessage({ t: 'load', kind, model: m }); }); }
  drop(kind) { if (this.have.delete(kind) && kind !== 'move') this.worker?.postMessage({ t: 'drop', kind }); }
  /** How many times a second he looks for each thing. eager: he does not slow down when nothing moves. one: he follows a single hand, which is much faster. */
  look(rates, eager = false, one = false) { this.rates = rates; this.eager = eager; const n = one ? 1 : 2; if (this.worker && this.many !== n) { this.many = n; delete this.ms.hands; this.worker.postMessage({ t: 'many', n }); } const now = performance.now(); for (const k in rates) this.next[k] = Math.min(this.next[k] || 0, now); }
  got(m) {
    if (m.t === 'loaded') { this.have.set(m.kind, m); this.waiting.get(m.kind)?.[0](m); this.waiting.delete(m.kind); return; } if (m.t === 'failed') { this.on('fault', `${m.kind}: ${m.why}`); this.waiting.get(m.kind)?.[1](new Error('My eyes did not start on this computer.')); this.waiting.delete(m.kind); return; }
    this.busy = 0; if (m.why) this.on('fault', `${m.kind}: ${m.why}`); if (m.move) { this.calm = m.move.much > .004 ? 0 : this.calm || m.at; this.on('move', m.move, m.at); } if (m.data) { this.ms[m.kind] = (this.ms[m.kind] || m.ms) * .8 + m.ms * .2; this.on(m.kind, m.data, m.at); }
  }
  async tick() {
    const now = performance.now(); if (this.busy && now - this.busy < 4000) return; if (!this.stream || !this.worker || this.video.readyState < 2) return;
    const slow = !this.eager && this.calm && now - this.calm > 4000; let kind = null, most = -1;
    for (const k in this.rates) { if (k === 'move' || !this.rates[k] || !this.have.has(k)) continue; const every = 1000 / this.rates[k] * (slow ? NAP[k] : 1), late = (now - (this.next[k] || 0)) / every; if (late >= 0 && late > most) { most = late; kind = k; } }
    const move = this.rates.move && this.have.has('move') && now >= (this.next.move || 0); if (!kind && !move) return;
    if (kind) this.next[kind] = Math.max(now, (this.next[kind] || 0)) + 1000 / this.rates[kind] * (slow ? NAP[kind] : 1); if (move) this.next.move = now + 1000 / this.rates.move; this.busy = now;
    try { const w = Math.min(640, this.video.videoWidth), picture = await createImageBitmap(this.video, { resizeWidth: w, resizeHeight: Math.round(w / this.shape), resizeQuality: 'low' }); if (!this.worker) return picture.close(); this.worker.postMessage({ t: 'look', kind, move, picture, at: now }, [picture]); } catch { this.busy = 0; }
  }
}
