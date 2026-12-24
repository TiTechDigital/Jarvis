'use strict';
// The things in your home: Philips Hue lights, everything in Home Assistant (heating, blinds, locks, plugs of any make), and LG and
// Samsung televisions. He talks to them directly, in your own network. Nothing goes through a server of ours, and he never sees a
// password: the bridge wants its button pressed, the television asks on its screen, and Home Assistant asks you on its own page.
const http = require('http'), https = require('https'), dgram = require('dgram'), os = require('os'), crypto = require('crypto'), WebSocket = require('ws');
const wait = (ms) => new Promise((k) => setTimeout(k, ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** An address in your own network. Lights and televisions are only ever spoken to there. */
/** An address without a lock (http) is only used inside your own network. */
const okUrl = (s) => { try { const u = new URL(s), h = u.hostname; return u.protocol === 'https:' || (u.protocol === 'http:' && (near(h) || h === 'localhost' || !h.includes('.') || /\.(?:local|lan|home|internal|fritz\.box|home\.arpa)$/.test(h))); } catch { return false; } };
const near = (h) => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|127\.)[\d.]+$/.test(h);

/** One request. own: the device signs its own certificate. The first one is remembered (pin), and from then on it has to be the same. */
function ask(url, { method = 'GET', body, form, headers = {}, own = false, pin = '', ms = 6000 } = {}) {
  return new Promise((ok, no) => {
    const u = new URL(url), s = u.protocol === 'https:', data = form ? new URLSearchParams(form).toString() : body === undefined ? null : JSON.stringify(body); let print = '';
    const r = (s ? https : http).request(u, { method, agent: false, timeout: ms, ...(s && own ? { rejectUnauthorized: false } : {}), headers: { ...(data ? { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...headers } }, (a) => { const c = []; let n = 0; a.on('data', (x) => { n += x.length; if (n > 2e7) r.destroy(new Error('too much')); else c.push(x); }); a.on('end', () => { const t = Buffer.concat(c).toString('utf8'); let d = t; try { d = JSON.parse(t); } catch {} ok({ status: a.statusCode, data: d, print }); }); a.on('error', no); });
    const send = () => { if (data) r.write(data); r.end(); }; r.on('timeout', () => r.destroy(Object.assign(new Error('no answer'), { code: 'ETIMEDOUT' }))); r.on('error', no);
    // Nothing is sent before the certificate has been looked at.
    if (s && own) r.on('socket', (k) => k.once('secureConnect', () => { print = k.getPeerCertificate()?.fingerprint256 || ''; if (pin && print !== pin) return r.destroy(Object.assign(new Error('This is not the device you connected.'), { code: 'OTHER' })); send(); })); else send();
  });
}

// ---- looking for them ----------------------------------------------------------------------
const nets = () => Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal && near(n.address)).map((n) => n.address);
/** Asks into the network and collects what answers in a moment. */
function shout(addr, port, msg, ms) {
  const got = [], from = nets(); if (!from.length) return Promise.resolve(got);
  return new Promise((ok) => { const l = from.map((ip) => { const s = dgram.createSocket({ type: 'udp4', reuseAddr: true }); s.on('error', () => {}); s.on('message', (m, r) => got.push({ m, ip: r.address })); s.bind(0, ip, () => { try { s.setMulticastInterface(ip); s.setMulticastTTL(2); for (const x of [msg].flat()) { s.send(x, port, addr); setTimeout(() => { try { s.send(x, port, addr); } catch {} }, 400); } } catch {} }); return s; }); setTimeout(() => { for (const s of l) try { s.close(); } catch {} ok(got); }, ms); });
}
function question(name) { const h = Buffer.alloc(12); h.writeUInt16BE(1, 4); return Buffer.concat([h, ...name.split('.').map((p) => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)])), Buffer.from([0, 0, 12, 0x80, 1])]); }
/** Reads an answer: which services there are, on which address and door. */
function answers(b) {
  let o = 12; const str = (at, deep = 0) => { const l = []; let end = 0; for (let i = 0; i < 40 && at < b.length; i++) { const n = b[at]; if (!n) { at++; break; } if ((n & 0xc0) === 0xc0) { end ||= at + 2; if (deep++ > 10) break; at = ((n & 0x3f) << 8) | b[at + 1]; continue; } l.push(b.toString('utf8', at + 1, at + 1 + n)); at += n + 1; } return [l.join('.'), end || at]; }, out = [];
  try { const q = b.readUInt16BE(4), n = b.readUInt16BE(6) + b.readUInt16BE(8) + b.readUInt16BE(10); for (let i = 0; i < q; i++) o = str(o)[1] + 4; for (let i = 0; i < n && o < b.length; i++) { const [name, e] = str(o), type = b.readUInt16BE(e), len = b.readUInt16BE(e + 8), d = e + 10; if (type === 12) out.push({ type: 'ptr', name, to: str(d)[0] }); else if (type === 33) out.push({ type: 'srv', name, port: b.readUInt16BE(d + 4), host: str(d + 6)[0] }); else if (type === 1) out.push({ type: 'a', name, ip: [...b.subarray(d, d + 4)].join('.') }); else if (type === 16) { const t = {}; for (let p = d; p < d + len;) { const k = b[p], s = b.toString('utf8', p + 1, p + 1 + k), j = s.indexOf('='); if (j > 0) t[s.slice(0, j).toLowerCase()] = s.slice(j + 1); p += k + 1; } out.push({ type: 'txt', name, txt: t }); } o = d + len; } } catch {} return out;
}
async function services(names, ms) {
  const got = await shout('224.0.0.251', 5353, names.map(question), ms), out = new Map(); for (const { m, ip } of got) { const l = answers(m); for (const p of l.filter((x) => x.type === 'ptr')) { const kind = names.find((n) => p.name.toLowerCase() === n); if (!kind) continue; const s = l.find((x) => x.type === 'srv' && x.name === p.to), a = s && l.find((x) => x.type === 'a' && x.name === s.host); out.set(p.to, { kind, name: p.to.slice(0, -kind.length - 1), ip: a?.ip || ip, port: s?.port || 0, txt: l.find((x) => x.type === 'txt' && x.name === p.to)?.txt || {} }); } } return [...out.values()];
}
const tag = (x, t) => (new RegExp(`<${t}>([^<]*)</${t}>`, 'i').exec(x)?.[1] || '').trim();
async function search(ms = 2600) {
  const S = { hue: '_hue._tcp.local', ha: '_home-assistant._tcp.local' }, st = (t) => Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${t}\r\n\r\n`);
  const [m, u] = await Promise.all([services(Object.values(S), ms), shout('239.255.255.250', 1900, ['urn:lge-com:service:webos-second-screen:1', 'urn:samsung.com:device:RemoteControlReceiver:1'].map(st), ms)]), out = [];
  for (const s of m) if (s.kind === S.hue) out.push({ kind: 'hue', host: s.ip, id: String(s.txt.bridgeid || '').toLowerCase(), name: 'Philips Hue' }); else out.push({ kind: 'ha', url: String(s.txt.internal_url || s.txt.base_url || `http://${s.ip}:${s.port || 8123}`).replace(/\/$/, ''), id: s.txt.uuid || '', name: s.txt.location_name || 'Home Assistant' });
  const seen = new Set(); await Promise.all(u.map(async ({ m: b, ip }) => { const t = b.toString('utf8'), kind = /lge-com/i.test(t) ? 'lg' : /samsung/i.test(t) ? 'samsung' : ''; if (!kind || seen.has(ip) || !near(ip)) return; seen.add(ip); let name = ''; const loc = /^location:\s*(\S+)/im.exec(t)?.[1]; try { if (loc && new URL(loc).hostname === ip) name = tag(String((await ask(loc, { ms: 1500 })).data), 'friendlyName'); } catch {} out.push({ kind, host: ip, name: name || (kind === 'lg' ? 'LG TV' : 'Samsung TV') }); }));
  return out.filter((x) => (x.kind === 'ha' ? okUrl(x.url) : near(x.host)));
}

/** Colours by name, as the angle on the colour wheel and how strong. white and the warm ones are a temperature instead. */
const COLOURS = { red: [0, 100], orange: [28, 100], yellow: [52, 100], green: [120, 100], turquoise: [175, 100], cyan: [185, 100], blue: [235, 100], purple: [275, 100], violet: [275, 100], pink: [325, 65], magenta: [305, 100] }, WHITES = { 'warm white': 2700, warm: 2400, candle: 2000, white: 4000, neutral: 4000, 'cool white': 6000, cool: 6000, cold: 6500, daylight: 6500 };

// ---- Philips Hue ----------------------------------------------------------------------------
class Hue {
  constructor(c) { this.c = c; }
  /** Waits until somebody presses the round button on the bridge. */
  static async pair(c, { ms = 40000, live = () => true, step = 1500 } = {}) {
    const end = Date.now() + ms; let pin = ''; while (live() && Date.now() < end) { const r = await ask(`https://${c.host}/api`, { method: 'POST', own: true, pin, body: { devicetype: 'tijarvis#computer' } }), a = Array.isArray(r.data) ? r.data[0] : null; pin = r.print; if (a?.success?.username) return { ...c, key: a.success.username, pin }; if (a?.error && a.error.type !== 101) throw new Error(a.error.description || 'The bridge said no.'); await wait(step); } if (live()) throw new Error('Nobody pressed the button on the bridge.'); return null;
  }
  async call(p, method, body) { const r = await ask(`https://${this.c.host}/api/${this.c.key}${p}`, { method, body, own: true, pin: this.c.pin }), e = Array.isArray(r.data) && r.data.find((x) => x.error)?.error; if (e) throw Object.assign(new Error(e.type === 1 ? 'The bridge does not know me any more. Connect it again.' : e.description), { gone: e.type === 1 }); return r.data; }
  async list() {
    const [L, G, S] = await Promise.all([this.call('/lights'), this.call('/groups'), this.call('/scenes')]), room = {}; this.groups = Object.entries(G).filter(([, g]) => ['Room', 'Zone'].includes(g.type)); for (const [, g] of this.groups) if (g.type === 'Room') for (const l of g.lights) room[l] = g.name;
    return [...Object.entries(L).map(([id, l]) => ({ id, kind: 'light', name: l.name, room: room[id] || '', on: !!l.state.on, level: l.state.bri === undefined ? null : Math.round(l.state.bri / 2.54), here: l.state.reachable !== false, can: { dim: l.state.bri !== undefined, color: l.state.hue !== undefined, warm: l.state.ct !== undefined } })), ...Object.entries(S).filter(([, s]) => s.type === 'GroupScene' && G[s.group]).map(([id, s]) => ({ id, kind: 'scene', name: s.name, room: G[s.group].name, group: s.group, can: {} }))];
  }
  state(w, d) {
    const o = {}; if (w.on !== undefined) o.on = w.on; if (w.level !== undefined) { if (w.level <= 0) return { on: false }; o.on = true; o.bri = clamp(Math.round(w.level * 2.54), 1, 254); } if (w.color) { o.on = true; const c = COLOURS[w.color], k = WHITES[w.color]; if (c && d.can.color) { o.hue = Math.round(c[0] / 360 * 65535); o.sat = Math.round(c[1] * 2.54); } else if (k && d.can.warm) o.ct = clamp(Math.round(1e6 / k), 153, 500); else if (k && d.can.color) { o.hue = 8400; o.sat = k > 3500 ? 20 : 140; } } return o;
  }
  async set(l, w) {
    if (l[0].kind === 'scene') return void await this.call(`/groups/${l[0].group}/action`, 'PUT', { scene: l[0].id });
    // A whole room at once, or the bridge would switch them one after the other.
    const ids = l.map((d) => d.id).sort().join(), g = l.length > 1 && (this.groups || []).find(([, x]) => [...x.lights].sort().join() === ids), same = l.every((d) => d.can.color === l[0].can.color && d.can.warm === l[0].can.warm); if (g && same) return void await this.call(`/groups/${g[0]}/action`, 'PUT', this.state(w, l[0]));
    for (let i = 0; i < l.length; i += 5) { if (i) await wait(350); await Promise.all(l.slice(i, i + 5).map((d) => this.call(`/lights/${d.id}/state`, 'PUT', this.state(w, d)))); }
  }
}

// ---- Home Assistant -------------------------------------------------------------------------
const DOMAIN = { light: 'light', switch: 'switch', input_boolean: 'switch', fan: 'switch', climate: 'heat', water_heater: 'heat', media_player: 'tv', lock: 'lock', cover: 'cover', alarm_control_panel: 'alarm', scene: 'scene', script: 'scene' };
class Assistant {
  /** keep: writes the new keys down when they were renewed. */
  constructor(c, keep = () => {}) { this.c = c; this.keep = keep; }
  /** Opens its own sign-in page in your browser. You sign in there, and he only gets a key that you can take back there. */
  static async pair(c, open, { ms = 300000, live = () => true } = {}) {
    const state = crypto.randomBytes(16).toString('hex'); let done; const code = new Promise((ok, no) => { done = { ok, no }; }); code.catch(() => {});
    const s = http.createServer((q, a) => { const u = new URL(q.url, 'http://127.0.0.1'); if (u.pathname !== '/back') { a.writeHead(404); return a.end(); } const good = u.searchParams.get('state') === state && u.searchParams.get('code'); a.writeHead(good ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer' }); a.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>TiJarvis</title><body style="font:20px/1.5 system-ui;background:#181236;color:#fff;display:grid;place-items:center;height:90vh"><p>${good ? 'Your home is connected. You can close this page.' : 'That did not work. Go back to TiJarvis and try again.'}</p>`); if (good) done.ok(good); });
    await new Promise((ok, no) => { s.once('error', no); s.listen(0, '127.0.0.1', ok); }); const me = `http://127.0.0.1:${s.address().port}/`, t = setTimeout(() => done.no(new Error('Nobody signed in.')), ms), w = setInterval(() => { if (!live()) done.no(new Error('Cancelled.')); }, 400);
    try { await open(`${c.url}/auth/authorize?${new URLSearchParams({ client_id: me, redirect_uri: `${me}back`, state, response_type: 'code' })}`); const r = await ask(`${c.url}/auth/token`, { method: 'POST', form: { grant_type: 'authorization_code', code: await code, client_id: me } }); if (!r.data?.refresh_token) throw new Error('Home Assistant gave me no key.'); return { ...c, client: me, key: r.data.refresh_token, token: r.data.access_token, until: Date.now() + (r.data.expires_in - 60) * 1000 }; } finally { clearTimeout(t); clearInterval(w); setTimeout(() => s.close(), 1500).unref?.(); }
  }
  async token() {
    const c = this.c; if (c.token && Date.now() < c.until) return c.token; return this.renewing ||= (async () => { try { const r = await ask(`${c.url}/auth/token`, { method: 'POST', form: { grant_type: 'refresh_token', refresh_token: c.key, client_id: c.client } }); if (!r.data?.access_token) throw Object.assign(new Error('Home Assistant does not know me any more. Connect it again.'), { gone: true }); c.token = r.data.access_token; c.until = Date.now() + (r.data.expires_in - 60) * 1000; this.keep(c); return c.token; } finally { this.renewing = null; } })();
  }
  async call(p, method = 'GET', body) { const r = await ask(`${this.c.url}/api${p}`, { method, body, headers: { authorization: `Bearer ${await this.token()}` }, ms: 9000 }); if (r.status === 401) { this.c.until = 0; } if (r.status >= 400) throw new Error(typeof r.data?.message === 'string' ? r.data.message : `Home Assistant said ${r.status}.`); return r.data; }
  async list() {
    const l = await this.call('/states'); if (!Array.isArray(l)) throw new Error('Home Assistant did not answer properly.'); let room = {}; try { const t = await this.call('/template', 'POST', { template: '{% set n = namespace(l=[]) %}{% for s in states %}{% set a = area_name(s.entity_id) %}{% if a %}{% set n.l = n.l + [[s.entity_id, a]] %}{% endif %}{% endfor %}{{ n.l | to_json }}' }); room = Object.fromEntries(typeof t === 'string' ? JSON.parse(t) : t); } catch {}
    return l.map((s) => { const [d] = s.entity_id.split('.'), a = s.attributes || {}, warm = d === 'sensor' && a.device_class === 'temperature', kind = warm ? 'warm' : DOMAIN[d]; if (!kind || s.state === 'unavailable' && kind === 'scene') return null; const modes = a.supported_color_modes || []; return { id: s.entity_id, domain: d, kind, name: a.friendly_name || s.entity_id, room: room[s.entity_id] || '', here: s.state !== 'unavailable', on: kind === 'tv' ? !['off', 'standby', 'unavailable', 'unknown'].includes(s.state) : kind === 'heat' ? s.state !== 'off' : kind === 'cover' ? s.state !== 'closed' : kind === 'lock' ? s.state === 'locked' : s.state === 'on', state: s.state, level: a.brightness !== undefined && a.brightness !== null ? Math.round(a.brightness / 2.55) : a.volume_level !== undefined ? Math.round(a.volume_level * 100) : null, now: warm ? Number(s.state) : a.current_temperature ?? null, target: a.temperature ?? null, unit: a.unit_of_measurement || '', cls: a.device_class || '', apps: a.source_list || [],
      can: { dim: modes.some((m) => m !== 'onoff'), color: modes.some((m) => /^(?:hs|rgb|rgbw|rgbww|xy)$/.test(m)), warm: modes.includes('color_temp') } }; }).filter((d) => d && (d.kind !== 'warm' || Number.isFinite(d.now)));
  }
  async set(l, w) {
    const by = new Map(); for (const d of l) { const [s, x = {}] = this.how(d, w), k = JSON.stringify([d.domain, s, x]); by.set(k, [...by.get(k) || [], d.id]); } await Promise.all([...by].map(([k, ids]) => { const [d, s, x] = JSON.parse(k); return this.call(`/services/${s.includes('/') ? s : `${d}/${s}`}`, 'POST', { entity_id: ids, ...x }); }));
  }
  how(d, w) {
    if (d.kind === 'scene') return ['turn_on']; if (d.kind === 'lock') return [w.on ? 'lock' : 'unlock']; if (d.kind === 'alarm') return [w.on ? 'alarm_arm_away' : 'alarm_disarm']; if (d.kind === 'cover') return [w.on ? 'open_cover' : 'close_cover'];
    if (d.kind === 'heat') return w.temp !== undefined ? ['set_temperature', { temperature: w.temp }] : [w.on ? 'turn_on' : 'turn_off'];
    if (d.kind === 'tv') return w.volume !== undefined ? ['volume_set', { volume_level: clamp(w.volume, 0, 100) / 100 }] : w.louder ? [w.louder > 0 ? 'volume_up' : 'volume_down'] : w.mute !== undefined ? ['volume_mute', { is_volume_muted: w.mute }] : w.play !== undefined ? [w.play ? 'media_play' : 'media_pause'] : w.step ? [w.step > 0 ? 'media_next_track' : 'media_previous_track'] : w.channel ? ['play_media', { media_content_type: 'channel', media_content_id: String(w.channel) }] : w.app ? ['select_source', { source: d.apps.find((x) => x.toLowerCase() === w.app.toLowerCase()) || w.app }] : [w.on ? 'turn_on' : 'turn_off'];
    if (d.kind === 'light') { if (w.level !== undefined) return w.level <= 0 ? ['turn_off'] : ['turn_on', d.can.dim ? { brightness_pct: clamp(Math.round(w.level), 1, 100) } : {}]; if (w.color) { const c = COLOURS[w.color], k = WHITES[w.color]; return ['turn_on', c && d.can.color ? { hs_color: c } : k && d.can.warm ? { color_temp_kelvin: k } : k && d.can.color ? { hs_color: [30, k > 3500 ? 8 : 45] } : {}]; } } return [w.on ? 'turn_on' : 'turn_off'];
  }
}

// ---- televisions ----------------------------------------------------------------------------
/** Wakes a device that sleeps with its network on: its own address, sixteen times. */
function wake(mac, host) { const b = Buffer.from(String(mac).replace(/[^0-9a-f]/gi, ''), 'hex'); if (b.length !== 6) return Promise.resolve(false); const p = Buffer.concat([Buffer.alloc(6, 255), ...Array(16).fill(b)]); return new Promise((ok) => { const s = dgram.createSocket('udp4'); s.on('error', () => ok(false)); s.bind(0, () => { try { s.setBroadcast(true); const to = ['255.255.255.255', host.replace(/\d+$/, '255')]; let n = 0; for (const t of [...to, ...to]) s.send(p, 9, t, () => { if (++n === 4) { s.close(); ok(true); } }); } catch { s.close(); ok(false); } }); }); }
/** A line to a television. Its certificate is its own, so it is remembered as well. */
function dial(url, { pin = '', ms = 5000 } = {}) { return new Promise((ok, no) => { const w = new WebSocket(url, { rejectUnauthorized: false, handshakeTimeout: ms, perMessageDeflate: false, maxPayload: 4e6 }); let print = ''; w.on('upgrade', (r) => { print = r.socket.getPeerCertificate?.()?.fingerprint256 || ''; }); w.once('open', () => { if (pin && print !== pin) { w.terminate(); return no(Object.assign(new Error('This is not the device you connected.'), { code: 'OTHER' })); } ok(Object.assign(w, { print })); }); w.on('error', no); }); }

const LG_ASK = require('./home-lg.json'), LG_APPS = { netflix: 'netflix', youtube: 'youtube.leanback.v4', 'prime video': 'amazon', amazon: 'amazon', 'disney plus': 'com.disney.disneyplus-prod', disney: 'com.disney.disneyplus-prod', spotify: 'spotify-beehive', browser: 'com.webos.app.browser' };
class LG {
  constructor(c, keep = () => {}, port = [3001, 3000]) { this.c = c; this.keep = keep; this.port = port; this.n = 0; }
  get doors() { return this.c.plain === undefined ? this.port : [this.port[this.c.plain ? 1 : 0]]; }
  static async pair(c, { live = () => true, port } = {}) { const t = new LG({ ...c }, () => {}, port); try { await t.line(60000, live); const m = await t.call('ssap://com.webos.service.connectionmanager/getinfo').catch(() => null); t.c.mac = m?.wiredInfo?.macAddress || m?.wifiInfo?.macAddress || c.mac || ''; return t.c; } finally { t.close(); } }
  async line(ms = 6000, live = () => true) {
    if (this.w?.readyState === 1 && this.in) return this.w; let w, bad; for (const p of this.doors) { try { w = await dial(`${p === this.port[0] ? 'wss' : 'ws'}://${this.c.host}:${p}`, { pin: p === this.port[0] ? this.c.pin : '', ms: 2500 }); w.plain = p !== this.port[0]; break; } catch (e) { bad = e; if (e.code === 'OTHER') throw e; } } if (!w) throw bad; this.w = w; this.in = false; this.open = new Map(); w.on('close', () => { if (this.w === w) this.w = null; for (const f of this.open.values()) f.no(new Error('The television hung up.')); }); w.on('message', (b) => { let m; try { m = JSON.parse(b); } catch { return; } const f = this.open.get(m.id); if (!f) return; if (m.type === 'error') { this.open.delete(m.id); return f.no(new Error(m.error || 'The television said no.')); } if (m.type === 'registered' || m.type === 'response') { if (m.type === 'response' && f.reg) return; this.open.delete(m.id); f.ok(m.payload || {}); } });
    const r = await this.send({ type: 'register', id: 'hello', payload: { ...LG_ASK, ...(this.c.key ? { 'client-key': this.c.key } : {}) } }, ms, true, live); this.in = true; if (r['client-key'] && r['client-key'] !== this.c.key) { this.c.key = r['client-key']; this.c.pin = w.print || this.c.pin || ''; this.c.plain = w.plain; this.keep(this.c); } return w;
  }
  send(m, ms = 6000, reg = false, live = () => true) { return new Promise((ok, no) => { const t = setTimeout(() => end(no)(new Error(reg ? 'Nobody said yes on the television.' : 'The television did not answer.')), ms), v = reg ? setInterval(() => { if (!live()) end(no)(new Error('Cancelled.')); }, 400) : 0, end = (f) => (x) => { clearTimeout(t); clearInterval(v); this.open.delete(m.id); f(x); }; this.open.set(m.id, { ok: end(ok), no: end(no), reg }); this.w.send(JSON.stringify(m)); }); }
  async call(uri, payload) { await this.line(); clearTimeout(this.rest); this.rest = setTimeout(() => this.close(), 60000); this.rest.unref?.(); return this.send({ type: 'request', id: `r${++this.n}`, uri, payload }); }
  close() { clearTimeout(this.rest); try { this.w?.terminate(); } catch {} this.w = null; }
  async list() { let on = false, level = null; try { const v = await this.call('ssap://audio/getVolume'); on = true; level = v.volumeStatus?.volume ?? v.volume ?? null; } catch (e) { if (e.code === 'OTHER') throw e; } return [{ id: 'tv', kind: 'tv', name: this.c.name, room: this.c.room || '', on, level, here: true, can: {} }]; }
  async set(l, w) {
    if (w.on) return void await wake(this.c.mac, this.c.host); if (w.on === false) return void await this.call('ssap://system/turnOff'); if (w.volume !== undefined) return void await this.call('ssap://audio/setVolume', { volume: clamp(w.volume, 0, 100) }); if (w.louder) { for (let i = 0; i < Math.abs(w.louder); i++) await this.call(`ssap://audio/volume${w.louder > 0 ? 'Up' : 'Down'}`); return; } if (w.mute !== undefined) return void await this.call('ssap://audio/setMute', { mute: w.mute }); if (w.play !== undefined) return void await this.call(`ssap://media.controls/${w.play ? 'play' : 'pause'}`); if (w.step) return void await this.call(`ssap://tv/channel${w.step > 0 ? 'Up' : 'Down'}`); if (w.channel) return void await this.call('ssap://tv/openChannel', { channelNumber: String(w.channel) });
    if (w.app) { let id = LG_APPS[w.app.toLowerCase()]; if (!id) { const a = await this.call('ssap://com.webos.applicationManager/listLaunchPoints').catch(() => null); id = a?.launchPoints?.find((x) => x.title?.toLowerCase() === w.app.toLowerCase())?.id; } if (!id) throw new Error(`I do not find ${w.app} on the television.`); await this.call('ssap://system.launcher/launch', { id }); }
  }
}

const SAM_APPS = { netflix: '3201907018807', youtube: '111299001912', 'prime video': '3201910019365', amazon: '3201910019365', 'disney plus': '3201901017640', disney: '3201901017640', spotify: '3201606009684' };
class Samsung {
  constructor(c, keep = () => {}, port = 8002, info = 8001) { this.c = c; this.keep = keep; this.port = port; this.info = info; }
  state() { return Samsung.about(this.c.host, this.info).then((a) => (a.on ? 'on' : 'standby'), () => 'off'); }
  static async about(host, port = 8001) { const r = await ask(`http://${host}:${port}/api/v2/`, { ms: 2000 }), d = r.data?.device || {}; return { name: d.name || r.data?.name || '', mac: d.wifiMac || '', on: d.PowerState !== 'standby' }; }
  static async pair(c, { live = () => true, port, info } = {}) { const a = await Samsung.about(c.host, info).catch(() => ({})), t = new Samsung({ ...c, name: a.name || c.name, mac: a.mac || c.mac || '' }, () => {}, port); try { await t.line(45000, live); return t.c; } finally { t.close(); } }
  async line(ms = 6000, live = () => true) {
    if (this.w?.readyState === 1) return this.w; const w = await dial(`wss://${this.c.host}:${this.port}/api/v2/channels/samsung.remote.control?name=${Buffer.from('TiJarvis').toString('base64')}${this.c.key ? `&token=${encodeURIComponent(this.c.key)}` : ''}`, { pin: this.c.pin });
    await new Promise((ok, no) => { const t = setTimeout(() => end(no)(new Error('Nobody said yes on the television.')), ms), v = setInterval(() => { if (!live()) end(no)(new Error('Cancelled.')); }, 400), end = (f) => (x) => { clearTimeout(t); clearInterval(v); if (f === no) w.terminate(); f(x); }; w.on('close', () => { if (this.w === w) this.w = null; end(no)(new Error('The television said no.')); }); w.on('message', (b) => { let m; try { m = JSON.parse(b); } catch { return; } if (m.event === 'ms.channel.connect') { const k = m.data?.token; if (k && String(k) !== this.c.key) { this.c.key = String(k); this.keep(this.c); } if (!this.c.pin && w.print) { this.c.pin = w.print; this.keep(this.c); } end(ok)(); } else if (/unauthorized|timeOut/i.test(m.event || '')) end(no)(new Error('The television said no.')); }); });
    this.w = w; return w;
  }
  close() { clearTimeout(this.rest); try { this.w?.close(); } catch {} this.w = null; }
  async key(k) { const w = await this.line(); clearTimeout(this.rest); this.rest = setTimeout(() => this.close(), 60000); this.rest.unref?.(); w.send(JSON.stringify({ method: 'ms.remote.control', params: { Cmd: 'Click', DataOfCmd: k, Option: 'false', TypeOfRemote: 'SendRemoteKey' } })); await wait(160); }
  async list() { const on = await this.state() === 'on'; return [{ id: 'tv', kind: 'tv', name: this.c.name, room: this.c.room || '', on, level: null, here: true, can: {} }]; }
  async set(l, w) {
    if (w.on !== undefined) { const s = await this.state(); if (w.on && s === 'off') return void await wake(this.c.mac, this.c.host); if (w.on !== (s === 'on')) await this.key('KEY_POWER'); return; } if (w.volume !== undefined) throw new Error('This television only knows louder and quieter.'); if (w.louder) { for (let i = 0; i < Math.abs(w.louder); i++) await this.key(w.louder > 0 ? 'KEY_VOLUP' : 'KEY_VOLDOWN'); return; } if (w.mute !== undefined) return void await this.key('KEY_MUTE'); if (w.play !== undefined) return void await this.key(w.play ? 'KEY_PLAY' : 'KEY_PAUSE'); if (w.step) return void await this.key(w.step > 0 ? 'KEY_CHUP' : 'KEY_CHDOWN'); if (w.channel) { for (const c of String(w.channel)) await this.key(`KEY_${c}`); return void await this.key('KEY_ENTER'); }
    if (w.app) { const id = SAM_APPS[w.app.toLowerCase()]; if (!id) throw new Error(`I cannot open ${w.app} on this television.`); (await this.line()).send(JSON.stringify({ method: 'ms.channel.emit', params: { event: 'ed.apps.launch', to: 'host', data: { appId: id, action_type: 'DEEP_LINK' } } })); }
  }
}
module.exports = { ask, near, okUrl, search, question, answers, wake, Hue, Assistant, LG, Samsung, COLOURS, WHITES };
