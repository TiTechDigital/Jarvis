// The line from the phone to the computer. The first letter goes over the meeting point and is sealed with a key
// that only the two devices have. After that everything goes directly between them.
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const random = (n = 32) => b64(crypto.getRandomValues(new Uint8Array(n)));
export const boxOf = async (token) => b64(await crypto.subtle.digest('SHA-256', enc.encode(token))).slice(0, 22);
const lock = (key) => crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(key, to, what) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { n: b64(iv), c: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(to) }, await lock(key), enc.encode(JSON.stringify(what)))) }; }
export async function unseal(key, to, l) { try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(l.n), additionalData: enc.encode(to) }, await lock(key), unb64(l.c)))); } catch { return null; } }

/** What went wrong, in words for the person. gone: trying again makes no sense. */
export class Trouble extends Error { constructor(text, gone = false) { super(text); this.gone = gone; } }

/** Puts a letter into the box of the computer and waits for its answer in a box of its own. */
async function post({ box, id, key }, what, signal) {
  const token = random(), mine = await boxOf(token), r = await fetch(`/box/${mine}`, { headers: { Authorization: `Bearer ${token}` }, signal, cache: 'no-store' }); if (!r.ok) throw new Trouble('The meeting point is busy. Try again in a minute.'); const rd = r.body.getReader(); let buf = '';
  try { for (;;) {
    const { done, value } = await rd.read(); if (done) throw new Trouble('The meeting point ended the talk. Try again.'); buf += dec.decode(value, { stream: true });
    for (let i; (i = buf.indexOf('\n')) >= 0;) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; let m; try { m = JSON.parse(l); } catch { continue; }
      if (m.up) { const p = await fetch(`/box/${box}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, to: mine, ...await seal(key, `pc ${id} ${mine}`, what) }), signal }); if (p.status === 404) throw new Trouble('Your computer does not answer. It is off, asleep or offline, or TiJarvis is not running there.'); if (!p.ok) throw new Trouble('The meeting point is busy. Try again in a minute.'); }
      else { const a = await unseal(key, `phone ${mine}`, m); if (a) return a; }
    }
  } } finally { rd.cancel().catch(() => {}); }
}

export class Link {
  /** on: got(m), picture(stream), voice(stream), up(), lost(why) */
  constructor(on) { this.on = on; }
  async call(pc, name) {
    this.close(); const stop = this.stop = new AbortController(), late = setTimeout(() => stop.abort(), 20000); let line = null;
    try {
      const ice = await (await fetch(`/ice?box=${pc.box}`, { signal: stop.signal })).json(); line = this.pc = new RTCPeerConnection({ iceServers: Array.isArray(ice) ? ice : [], bundlePolicy: 'max-bundle' });
      const dc = this.dc = line.createDataChannel('jarvis'); line.addTransceiver('video', { direction: 'recvonly' }); const a = line.addTransceiver('audio', { direction: 'sendrecv' }); this.mouth = a.sender; this.ear = a.receiver;
      line.ontrack = (e) => { if (e.track.kind === 'video') this.on.picture(new MediaStream([e.track])); else this.on.voice(new MediaStream([e.track])); }; dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (this.pc === line) this.on.got(m); };
      const over = (why) => { if (this.pc !== line) return; this.close(); this.on.lost(why); }; let away = 0; dc.onclose = () => over();
      line.onconnectionstatechange = () => { clearTimeout(away); if (line.connectionState === 'failed') over(dc.readyState === 'connecting' ? 'Phone and computer found no way to each other. One of the networks does not allow it. Try another one, or set up the relay of the meeting point.' : ''); else if (line.connectionState === 'disconnected') away = setTimeout(() => over(), 5000); };
      await line.setLocalDescription(await line.createOffer()); if (line.iceGatheringState !== 'complete') await new Promise((ok) => { const t = setTimeout(ok, 2500); line.addEventListener('icegatheringstatechange', () => { if (line.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
      const r = await post(pc, { t: 'offer', name, sdp: line.localDescription.sdp }, stop.signal); if (r.t !== 'answer') throw new Trouble('Your computer said no.', true); await line.setRemoteDescription({ type: 'answer', sdp: r.sdp });
    } catch (e) {
      if (this.pc !== line && line) return; const mine = this.stop === stop; if (mine) this.close(); if (!mine) return;
      throw e instanceof Trouble ? e : e.name === 'AbortError' ? new Trouble('Your computer did not answer in time. Try again.') : navigator.onLine === false ? new Trouble('This phone is offline.') : e instanceof TypeError ? new Trouble('The meeting point cannot be reached. Check the internet connection.') : new Trouble(e.message);
    } finally { clearTimeout(late); }
  }
  get open() { return this.dc?.readyState === 'open'; }
  send(m) { if (this.open) this.dc.send(JSON.stringify(m)); }
  close() { this.stop?.abort(); this.stop = null; const p = this.pc; this.pc = this.dc = this.mouth = this.ear = null; p?.close(); }
}
