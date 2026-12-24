'use strict';
// The sky outside. Where the sun stands over your city he works out by himself, every minute. The weather he asks for every ten
// minutes while his window is open. His colours follow both. Without a city they follow the clock, without a line the sun alone.
const { flat } = require('./words');
const RAD = Math.PI / 180, DAY = 86400000, MIN = 60000, OLD = 3 * 3600000, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** high: degrees above the horizon, below 0 it has set. rise: 1 while it climbs, 0 while it sinks, in between around noon and midnight. */
function sun(at, lat, lon) {
  const d = at / DAY - 10957.5, g = (357.529 + .98560028 * d) * RAD, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD, dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = (280.46062 + 360.98564737 * d + lon) * RAD - ra;
  return { high: Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(h)) / RAD, rise: clamp(.5 - Math.sin(h)) };
}
/** When the sun comes up or goes down next, within a day. In the far north it may not. */
function next(at, lat, lon) {
  const up = (t) => sun(t, lat, lon).high > -.833, was = up(at); for (let t = at; t < at + DAY; t += 10 * MIN) if (up(t + 10 * MIN) !== was) { let a = t, b = t + 10 * MIN; while (b - a > 15000) { const m = (a + b) / 2; up(m) === was ? a = m : b = m; } return { at: b, sets: was }; }
  return null;
}
const SLIGHT = [51, 56, 61, 66, 71, 77, 80, 85], STRONG = [55, 65, 67, 75, 82, 86, 97, 99];
/** What the weather code means for his light, everything from 0 to 1. */
function parts(code, cover) {
  const much = STRONG.includes(code) ? 1 : SLIGHT.includes(code) ? .35 : .65, storm = code >= 95 ? 1 : 0, snow = (code >= 71 && code <= 77) || code === 85 || code === 86, fog = code === 45 || code === 48, rain = !snow && code >= 51, cloud = Number.isFinite(cover) ? clamp(cover / 100) : [0, .2, .5, 1][code] ?? 1;
  return { cloud: rain || snow || storm ? Math.max(cloud, .75) : cloud, rain: rain ? code < 60 ? much * .5 : storm ? Math.max(.7, much) : much : 0, snow: snow ? much : 0, fog: fog ? 1 : 0, storm };
}
/** -1 on a freezing day, 0 when it is mild, 1 in real heat. It is about how warm it feels. */
const warmth = (t) => t < 12 ? -clamp((12 - t) / 16) : t > 20 ? clamp((t - 20) / 14) : 0;

/** The time of the city, so that sunset is the sunset there even when the computer has another time. */
const zone = (z) => { try { return z && new Intl.DateTimeFormat('en', { timeZone: String(z) }) ? String(z) : ''; } catch { return ''; } };

const COL = 'colou?rs?', SKYW = '(?:the )?(?:sky|weather|sun)(?: outside)?';
const ON = new RegExp(`^(?:follow ${SKYW}|(?:change|make|let) (?:your )?${COL}(?: change)? (?:with|by|like|follow) ${SKYW})$`), OFF = new RegExp(`^(?:(?:stop|do not|don't|dont) (?:following|follow) ${SKYW}|(?:stop|do not|don't|dont) (?:changing|change) (?:your )?${COL}(?: with ${SKYW})?)$`), WHY = new RegExp(`^why (?:(?:are|do) you (?:look )?(?:so |this |that )?(?:blue|dark|bright|orange|violet|purple|golden|gr[ea]y|pale|green|(?:this )?colou?r)(?: today| now)?|(?:do|did) (?:you|your ${COL}) change(?: ${COL})?|(?:do you have |are your |have you got )?(?:these|those|this|that) ${COL}(?: today| now)?)$`);

class Sky {
  /** json(url): asks the service. send(view): to his window. seen(): whether his window is open. names: the weather in words, by code. */
  constructor(o) { Object.assign(this, { store: null, json: null, send() {}, seen: () => true, log() {}, names: {}, now: () => Date.now() }, o); this.w = null; this.tried = 0; this.fails = 0; this.missing = ''; }
  get city() { return String(this.store.get('city') || '').trim(); }
  get on() { return this.store.get('sky') !== false; }
  get place() { const p = this.store.get('skyAt'); return p && p.city === this.city && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null; }
  /** Where a city is on the map, rounded to about a kilometre. */
  async find(city) { const r = (await this.json(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`)).results?.[0]; return r ? { city, name: String(r.name || city).slice(0, 60), lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100, zone: zone(r.timezone) } : null; }
  /** Every minute, and at once when his window opens or the city changes. */
  async tick() {
    const now = this.now(), city = this.city; if (city !== this.last) { this.last = city; this.tried = this.fails = 0; this.missing = ''; this.w = null; this.busy = null; } this.send(this.view());
    if (!this.on || !city || !this.seen() || this.busy || this.missing || (this.w && now - this.w.at < 10 * MIN) || now - this.tried < Math.min(30, 2 ** this.fails) * MIN * (this.fails ? 1 : 0)) return; const mine = this.busy = {}, live = () => this.busy === mine && this.city === city; this.tried = now;
    try {
      let p = this.place; if (!p) { p = await this.find(city); if (!live()) return; if (!p) { this.missing = city; return; } this.store.set({ skyAt: p }); this.send(this.view()); }
      const c = (await this.json(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,weather_code,cloud_cover,wind_speed_10m`)).current; if (!live() || !this.on) return; if (!Number.isFinite(c?.weather_code)) throw new Error('no weather in the answer');
      this.w = { at: this.now(), code: c.weather_code, cover: c.cloud_cover, temp: c.temperature_2m, feels: Number.isFinite(c.apparent_temperature) ? c.apparent_temperature : c.temperature_2m, wind: c.wind_speed_10m || 0 }; this.fails = 0;
    } catch (e) { if (live()) { this.fails++; this.log(`sky: ${e.message}`); } } finally { if (this.busy === mine) { this.busy = null; this.send(this.view()); } }
  }
  /** What his window needs to paint with, and the line for the settings. */
  view() {
    const p = this.place, w = this.w && this.now() - this.w.at < OLD ? this.w : null, m = { t: 'sky', on: this.on && !!p, wants: this.on, line: this.line(p, w) }; if (!m.on) return m;
    return { ...m, ...sun(this.now(), p.lat, p.lon), ...(w ? { ...parts(w.code, w.cover), warm: Number.isFinite(w.feels) ? warmth(w.feels) : 0, wind: clamp(w.wind / 60) } : { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, warm: 0, wind: 0 }) };
  }
  words(w) { return `${this.names[w.code] || 'mixed'}, ${Math.round(w.temp)}°C`; }
  line(p, w) {
    if (!this.on) return 'His colours follow the clock.'; if (!this.city) return 'Write your city above. Until then his colours follow the clock.'; if (this.missing) return `He does not know a place called ${this.city}. Until you change it, his colours follow the clock.`; if (!p) return `Looking for ${this.city}.`;
    const n = next(this.now(), p.lat, p.lon), t = n && new Date(n.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: p.zone || undefined }); return `Now in ${p.name}: ${w ? this.words(w) : 'no news about the weather'}.${n ? ` The sun ${n.sets ? 'sets' : 'rises'} at ${t}.` : ''}`;
  }
  why() {
    const p = this.place, w = this.w && this.now() - this.w.at < OLD ? this.w : null; if (!this.on || !p) return `My colours follow the clock right now. ${this.on ? 'Tell me your city, and they follow the sky outside.' : 'Say "follow the weather", and they follow the sky outside.'}`;
    const { high, rise } = sun(this.now(), p.lat, p.lon), up = rise > .5; return `${high < -12 ? 'It is night' : high < -.8 ? up ? 'It is getting light' : 'It is getting dark' : high < 8 ? up ? 'The sun has just come up' : 'The sun is low' : 'It is day'} in ${p.name}${w ? `, ${this.names[w.code] || 'mixed'}, and ${Math.round(w.temp)} degrees` : ''}. My colours follow that.`;
  }
  command(said) {
    const text = flat(said).replace(/^(?:(?:ti ?)?jarvis|please|so|hey|and|can you|could you) /, '').replace(/ (?:please|now)$/, ''); if (WHY.test(text)) return { say: this.why() }; const on = ON.test(text); if (!on && !OFF.test(text)) return null; this.store.set({ sky: on }); this.fails = 0; this.tick();
    return { say: on ? this.city ? 'Okay. My colours follow the sky outside.' : 'Okay. Tell me your city, and my colours follow the sky there.' : 'Okay. My colours only follow the clock now.' };
  }
}
module.exports = { Sky, sun, next, parts, warmth };
