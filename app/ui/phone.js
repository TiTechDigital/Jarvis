// The line to your phone. This window holds it because the microphone and his voice live here. It decides nothing:
// every word that comes over the line goes to main/phone.js, which knows whether the phone may do that.
const MOST = 1920, EVEN = 1200, RATE = 30;

export class Phone {
  constructor({ sound, ask, mic, changed }) { Object.assign(this, { sound, ask, mic, changed, calls: new Map(), turn: Promise.resolve() }); }
  got(m) {
    if (m.do === 'view') return this.changed(m.view); if (m.do === 'offer') return this.meet(m).catch((e) => { console.warn('phone', e.message); this.ask('phone-line', 'down', m.n); this.close(this.calls.get(m.n)); });
    const c = this.calls.get(m.n); if (!c) return;
    if (m.do === 'send') { if (c.dc?.readyState === 'open') c.dc.send(JSON.stringify(m.m)); } else if (m.do === 'shut') this.close(c, 400); else if (m.do === 'mic') this.ear(m.on ? c.hears : null); else if (m.do === 'open' || m.do === 'show') this.show(c, m).catch((e) => { console.warn('phone', e.message); if (c.dc?.readyState === 'open') c.dc.send(JSON.stringify({ t: 'trouble', text: 'The computer does not let me show its screen.' })); });
  }
  /** The phone called. Picture and sound have their place on the line from the start, but nothing is on them before it may see something. */
  async meet({ n, sdp, ice }) {
    const pc = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' }), c = { n, pc }; this.calls.set(n, c); const tell = (what, x) => this.ask('phone-line', what, n, x);
    pc.ondatachannel = (e) => { c.dc = e.channel; c.dc.onmessage = (x) => { let m; try { m = JSON.parse(x.data); } catch { return; } tell('got', m); }; c.dc.onclose = () => tell('down'); if (c.dc.readyState === 'open') tell('up'); else c.dc.onopen = () => tell('up'); };
    pc.onconnectionstatechange = () => { clearTimeout(c.lost); if (pc.connectionState === 'failed') tell('down'); else if (pc.connectionState === 'disconnected') c.lost = setTimeout(() => tell('down'), 12000); };
    await pc.setRemoteDescription({ type: 'offer', sdp }); for (const t of pc.getTransceivers()) { const video = t.receiver.track.kind === 'video'; t.direction = video ? 'sendonly' : 'sendrecv'; if (video) c.video = t; else { c.audio = t; c.hears = t.receiver.track; } }
    if (!c.video || !c.audio) throw new Error('the phone offered no picture or sound'); await pc.setLocalDescription(await pc.createAnswer());
    // All ways out are in one letter. Waiting for the last of them is not worth more than a moment.
    if (pc.iceGatheringState !== 'complete') await new Promise((ok) => { const t = setTimeout(ok, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); tell('answer', pc.localDescription.sdp);
  }
  /** The screen, and what the computer plays where the system gives it away (Windows). His own voice is mixed in here. */
  async show(c, { source, sound }) {
    c.screen?.getTracks().forEach((t) => t.stop()); c.screen = null; let s = null; const video = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: source, maxWidth: MOST, maxHeight: EVEN, maxFrameRate: RATE } };
    if (source && sound) s = await navigator.mediaDevices.getUserMedia({ video, audio: { mandatory: { chromeMediaSource: 'desktop' } } }).catch(() => null);
    this.on = c; await c.audio.sender.replaceTrack(this.sound.toPhone(true, s)); if (!source) return; s ||= await navigator.mediaDevices.getUserMedia({ video, audio: false });
    if (this.calls.get(c.n) !== c || this.on !== c) return s.getTracks().forEach((t) => t.stop()); c.screen = s; const t = s.getVideoTracks()[0]; t.contentHint = 'detail'; await c.video.sender.replaceTrack(t);   // letters stay sharp, even if there are fewer pictures a second
    const p = c.video.sender.getParameters(); if (p.encodings?.length) { p.encodings[0].maxBitrate = 6e6; p.degradationPreference = 'maintain-resolution'; await c.video.sender.setParameters(p).catch(() => {}); }
  }
  /** Which microphone he listens to: the one of the phone, or again the one here. */
  ear(track) {
    if ((this.sound.far || null) === (track || null)) return; this.sound.far = track || null;
    // Chromium only lets sound from a line through to him while something also plays it, even silently.
    if (track) { this.silent ||= Object.assign(new Audio(), { muted: true }); this.silent.srcObject = new MediaStream([track]); this.silent.play().catch(() => {}); } else if (this.silent) this.silent.srcObject = null; this.turn = this.turn.then(() => this.mic()).catch(() => {});
  }
  close(c, after = 0) {
    if (!c || c.over) return; c.over = true; clearTimeout(c.lost); this.calls.delete(c.n); c.screen?.getTracks().forEach((t) => t.stop()); if (this.on === c) { this.on = null; this.ear(null); this.sound.toPhone(false); }
    setTimeout(() => c.pc.close(), after);   // the last word still has to get through
  }
}

/** The code to scan. Drawn dark on light with a quiet edge, whatever the hour: cameras need that. */
export function drawCode(cv, rows) { const n = rows.length + 8, k = Math.max(3, Math.floor(264 / n)); cv.width = cv.height = n * k; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#0c1226'; rows.forEach((r, y) => [...r].forEach((b, x) => { if (b === '1') g.fillRect((x + 4) * k, (y + 4) * k, k, k); })); }
