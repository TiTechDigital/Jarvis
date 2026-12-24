'use strict';
const { app, BrowserWindow, ipcMain, shell, clipboard, dialog, globalShortcut, Tray, Menu, nativeImage, desktopCapturer, screen, utilityProcess, MessageChannelMain, session, net, powerMonitor, Notification } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..'), WIN = process.platform === 'win32';
// The product is TiJarvis, the one who talks is Jarvis. His folder keeps its old name, so nobody loses settings, voices or what he learned.
app.setName('TiJarvis'); app.setPath('userData', path.join(app.getPath('appData'), 'Jarvis')); if (WIN) app.setAppUserModelId('local.jarvis.assistant');
if (process.env.JARVIS_HOME) app.setPath('userData', process.env.JARVIS_HOME);
const first = app.requestSingleInstanceLock({ argv: process.argv.slice(1) }); if (!first) { app.quit(); process.exit(0); }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');
if (!WIN) app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal,WaylandWindowDecorations');

const { Config } = require('./config'), { Notes, findVault } = require('./notes'), { Core } = require('./core'), { ToolDoor } = require('./mcp'), F = require('./fetcher');
const { Badge } = require('./badge'), { Eyes } = require('./eyes'), { Mind, SAFE } = require('../mind/mind'), { Notebook } = require('../mind/notebook'), { Projects } = require('../hands/projects'), makeTools = require('../hands/tools'), { DEFAULT_SERVICES } = require('../hands/services'), { persona } = require('../brains/persona');
const parts = require('./parts.json');
const DIR = app.getPath('userData'), PARTS = path.join(DIR, 'parts'), LOGF = path.join(DIR, 'jarvis.log');
try { if (fs.statSync(LOGF).size > 2e6) fs.renameSync(LOGF, LOGF + '.old'); } catch {}
const log = (m) => { const l = `${new Date().toISOString()} ${m}`; try { fs.appendFileSync(LOGF, l + '\n'); } catch {} if (process.env.JARVIS_DEBUG) console.log(l); };
process.on('uncaughtException', (e) => log('error ' + (e.stack || e))); process.on('unhandledRejection', (e) => log('unhandled ' + (e?.stack || e)));

const { Keep } = require('./keep'), { Update } = require('./update'), { Morning } = require('./morning'), calendar = require('./calendar');
const keep = new Keep(DIR, log); keep.rescue();   // before anything reads his memory
const cfg = new Config(DIR), back = cfg.get('updating'), quietStart = process.argv.includes('--hidden') || !!back?.hidden; if (!cfg.get('services')) cfg.set({ services: DEFAULT_SERVICES });
const vault = () => findVault(app.getPath('appData')) || findVault(path.join(os.homedir(), '.var', 'app', 'md.obsidian.Obsidian', 'config'));
if (!cfg.get('notesDir') && vault()) cfg.set({ notesDir: path.join(vault(), 'Jarvis') });
const notesDir = () => cfg.get('notesDir') || path.join(app.getPath('documents'), 'Jarvis notes'), notes = new Notes(notesDir(), cfg.get('history'));
let win = null, badge = null, edge = null, micNow = null, tray = null, ears = null, hands, tools, door, core, coder, brains, mind, notebook, projects, eyes, study, update, morning, quitting = false;
const ui = (m) => { if (m.t === 'card' && unseen()) toShow = true; for (const w of [win, ...(badge?.windows || [])]) if (w && !w.isDestroyed()) w.webContents.send('ui', m); };
const ready = { ears: false, voice: false };

// ---- windows ----------------------------------------------------------------
const pref = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false };
const icon = path.join(ROOT, 'assets', WIN ? 'icon.ico' : 'icon.png');
function locked(w) { w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; }); w.webContents.on('will-navigate', (e) => e.preventDefault()); }
function makeWindow() {
  win = new BrowserWindow({ width: 1240, height: 800, minWidth: 860, minHeight: 600, show: false, frame: false, backgroundColor: '#0a1333', icon, title: 'TiJarvis', webPreferences: pref });
  locked(win); win.loadFile(path.join(ROOT, 'ui', 'index.html')); win.once('ready-to-show', () => { if (!quietStart) win.show(); });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); if (!cfg.get('toldTray')) { cfg.set({ toldTray: true }); note('Still listening', `Say "${cfg.get('wake')}" any time. To close him fully, use the small icon near the clock.`); } } });
  win.webContents.on('render-process-gone', (_, d) => { log('screen gone ' + d.reason); if (!quitting) win.reload(); });
  win.setContentProtection(WIN);      // keeps his own window out of the pictures he takes
}
function makeBadge() {
  // Wayland does not let programs place their own windows. The page still has to know when nobody sees it, so that it stops drawing.
  if (hands.wayland) { for (const e of ['show', 'hide', 'minimize', 'restore']) win.on(e, () => ui({ t: 'away', on: unseen(), unseen: unseen() })); return; }
  badge = new Badge({ BrowserWindow, screen, pref, lock: locked, cfg, win, front, hands, menu: () => Menu.buildFromTemplate([...choices(), { type: 'separator' }, { label: 'Do not show this', click: () => { cfg.set({ badge: false }); badge.see(); ui({ t: 'settings', view: view() }); } }]), WIN, log });
  edge = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, show: false, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, webPreferences: pref });
  edge.setAlwaysOnTop(true, 'screen-saver'); edge.setIgnoreMouseEvents(true); edge.setContentProtection(WIN); { const { width: w, height: h } = screen.getPrimaryDisplay().bounds, k = 5; edge.setShape([{ x: 0, y: 0, width: w, height: k }, { x: 0, y: h - k, width: w, height: k }, { x: 0, y: k, width: k, height: h - k * 2 }, { x: w - k, y: k, width: k, height: h - k * 2 }]); }   // cut to the frame, so it can never cover the screen
  edge.loadFile(path.join(ROOT, 'ui', 'edge.html'));
}
const front = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
const choices = () => [{ label: 'Open', click: front }, { label: 'Listen now', click: () => core.listen() }, ...(eyes?.any ? [eyes.view().open ? { label: 'Close his eyes', click: () => eyes.ask('open', false) } : { label: 'Open his eyes', click: () => eyes.ask('open', true) }] : []), { label: 'Stop everything', click: () => { core.stopAll(); coder.stop(); } }];
const trayMenu = () => tray?.setContextMenu(Menu.buildFromTemplate([...choices(), { type: 'separator' }, { label: 'Close completely', click: () => { quitting = true; app.quit(); } }]));
const note = (title, body) => { if (Notification.isSupported()) { const n = new Notification({ title, body, icon: path.join(ROOT, 'assets', 'icon.png') }); n.on('click', front); n.show(); } };
// The icon near the clock: blue while it is your turn to talk, grey when he cannot hear you. On Wayland it is the only sign outside his window.
function sign() { if (!tray) return; const st = core.state, deaf = !ready.ears || (micNow && !micNow.ok), k = st === 'listening' && !deaf ? '-live' : deaf ? '-deaf' : ''; if (k !== sign.k) { sign.k = k; tray.setImage(nativeImage.createFromPath(path.join(ROOT, 'assets', `tray${k}.png`))); } tray.setToolTip(st === 'asking' ? 'Jarvis needs your answer' : deaf ? 'TiJarvis: he cannot hear you yet' : st === 'listening' ? 'TiJarvis: he is listening' : 'TiJarvis'); }
// While he works in other programs his own window steps aside once and stays away: the round one keeps you posted. It used to
// come back after every single step. It returns by itself only when he has put something on it for you to read.
const unseen = () => !!win && !win.isDestroyed() && (!win.isVisible() || win.isMinimized()); let toShow = false;
const stepAside = () => { if (hands.wayland || unseen()) return false; win.minimize(); return true; };
let handsOff; function handsOn(on) { clearTimeout(handsOff); if (on) { if (badge) { badge.hands(true, driving); if (driving && !(win?.isVisible() && !win.isMinimized())) edge.showInactive(); } } else handsOff = setTimeout(() => { badge?.hands(false); edge?.hide(); }, 1800); }
let driving = false; const DRIVE = new Set(['click', 'click_item', 'click_on', 'write_in', 'play', 'drag', 'scroll', 'type_text', 'press_keys', 'look_at_screen', 'read_window']);

// ---- seeing the screen --------------------------------------------------------
const take = () => badge && !WIN ? badge.clear(picture) : picture();
async function picture() {
  if (!WIN && stepAside()) await new Promise((k) => setTimeout(k, 350));
  const all = screen.getAllDisplays(), box = (d) => WIN ? screen.dipToScreenRect(null, d.bounds) : { x: Math.round(d.bounds.x * d.scaleFactor), y: Math.round(d.bounds.y * d.scaleFactor), width: Math.round(d.bounds.width * d.scaleFactor), height: Math.round(d.bounds.height * d.scaleFactor) };
  let img, b; const png = await hands.screenshot();
  if (png) { img = nativeImage.createFromBuffer(png); const s = img.getSize(); b = { x: 0, y: 0, width: s.width, height: s.height }; }
  else { const act = (await hands.windows().catch(() => [])).find((w) => w.active && !/jarvis/i.test(w.app)); const d = act ? (WIN ? screen.getDisplayMatching(screen.screenToDipRect(null, { x: act.rect[0], y: act.rect[1], width: act.rect[2], height: act.rect[3] })) : screen.getDisplayNearestPoint({ x: act.rect[0] + act.rect[2] / 2, y: act.rect[1] + act.rect[3] / 2 })) : screen.getPrimaryDisplay(); b = box(d); const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: b.width, height: b.height } }); img = (src.find((s) => s.display_id === String(d.id)) || src[0])?.thumbnail; if (!img || img.isEmpty()) throw new Error('I could not take a picture of the screen.'); }
  const w = Math.min(1366, b.width), small = img.resize({ width: w, quality: 'best' }), s = small.getSize(), boxes = png ? [b] : all.map(box), X = Math.min(...boxes.map((q) => q.x)), Y = Math.min(...boxes.map((q) => q.y));
  return { jpeg: small.toJPEG(78).toString('base64'), w: s.width, h: s.height, view: { x: b.x, y: b.y, scale: b.width / s.width, X, Y, W: Math.max(...boxes.map((q) => q.x + q.width)) - X, H: Math.max(...boxes.map((q) => q.y + q.height)) - Y } };
}

let camWait = null; const camera = () => new Promise((ok, no) => { const t = setTimeout(() => { camWait = null; no(new Error('The camera did not answer.')); }, 12000); camWait = (r) => { clearTimeout(t); camWait = null; r?.jpeg ? ok(r.jpeg) : no(new Error(r?.why || 'No camera found.')); }; ui({ t: 'camera' }); });
// ---- small services -----------------------------------------------------------
const cpu = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + t, a[1] + c.times.idle]; }, [0, 0]); let last = cpu(), load = 0;
const memory = () => { if (WIN) return 1 - os.freemem() / os.totalmem(); try { const m = fs.readFileSync('/proc/meminfo', 'utf8'), g = (k) => +new RegExp(k + ':\\s+(\\d+)').exec(m)[1]; return 1 - g('MemAvailable') / g('MemTotal'); } catch { return 1 - os.freemem() / os.totalmem(); } };
let batt = null;
async function status() { const d = fs.statfsSync(os.homedir()); return { cpu: Math.round(load * 100), memory: Math.round(memory() * 100), memoryTotalGb: Math.round(os.totalmem() / 2 ** 30), diskFree: Math.round(d.bavail * d.bsize / 2 ** 30), diskTotalGb: Math.round(d.blocks * d.bsize / 2 ** 30), battery: await hands.battery(), hoursOn: Math.round(os.uptime() / 360) / 10, online: net.isOnline(), system: hands.name, processor: os.cpus()[0]?.model.trim() }; }
setInterval(() => { const n = cpu(), t = n[0] - last[0]; if (t > 0) load = 1 - (n[1] - last[1]) / t; last = n; if (win?.isVisible()) ui({ t: 'pulse', cpu: load, mem: memory(), battery: batt }); }, 1500);
const SKY = { 0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'showers', 81: 'showers', 82: 'violent showers', 85: 'snow showers', 86: 'snow showers', 95: 'thunderstorms', 96: 'thunderstorms with hail', 99: 'thunderstorms with hail' };
async function weather(city) {
  city = city || cfg.get('city'); if (!city) throw new Error('I do not know the city. Ask the owner.');
  const j = async (u) => { const r = await net.fetch(u, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error('The weather service did not answer.'); return r.json(); };
  const p = (await j(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`)).results?.[0]; if (!p) throw new Error(`I do not know a place called ${city}.`);
  const w = await j(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`), c = w.current, d = w.daily, r = Math.round;
  const wet = d.precipitation_probability_max[0]; return { city: p.name, temp: r(c.temperature_2m), sky: SKY[c.weather_code] || 'mixed', high: r(d.temperature_2m_max[0]), rain: wet, now: `${r(c.temperature_2m)}°C, ${SKY[c.weather_code] || 'mixed'}, feels like ${r(c.apparent_temperature)}, wind ${r(c.wind_speed_10m)} km/h`, days: d.time.map((t, i) => `${t}: ${r(d.temperature_2m_min[i])} to ${r(d.temperature_2m_max[i])}°C, ${SKY[d.weather_code[i]] || 'mixed'}, ${d.precipitation_probability_max[i]}% chance of rain`), spoken: `It is ${r(c.temperature_2m)} degrees and ${SKY[c.weather_code] || 'mixed'} in ${p.name}, with a high of ${r(d.temperature_2m_max[0])}. ${wet >= 50 ? 'I would take an umbrella.' : ''}`.trim() };
}
const timers = {
  all: [], list() { return this.all.map((t) => ({ label: t.label || 'timer', minutes_left: Math.max(0, Math.round((t.at - Date.now()) / 6000) / 10) })); },
  set({ minutes, at, label }) { let when; if (at) { const [h, m] = at.split(':').map(Number), d = new Date(); d.setHours(h, m || 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); when = +d; } else when = Date.now() + Number(minutes) * 60000; if (!Number.isFinite(when) || when - Date.now() > 20 * 864e5) throw new Error('I need a number of minutes or a clock time.'); const t = { at: when, label }; t.h = setTimeout(() => { this.all = this.all.filter((x) => x !== t); this.push(); ui({ t: 'chime', kind: 'timer' }); note(label || 'Timer finished', 'Time is up.'); announce(label ? `Time for ${label}.` : 'Your timer is finished.'); }, when - Date.now()); this.all.push(t); this.push(); return `Set for ${new Date(when).toTimeString().slice(0, 5)}`; },
  cancel(label) { const go = this.all.filter((t) => !label || (t.label || 'timer').toLowerCase().includes(label.toLowerCase())); go.forEach((t) => clearTimeout(t.h)); this.all = this.all.filter((t) => !go.includes(t)); this.push(); return `${go.length} cancelled`; }, push() { ui({ t: 'timers', list: this.all.map((t) => ({ at: t.at, label: t.label })) }); },
};
/** Says something on his own, but never over you or himself. */
function announce(text, tries = 0) { if (!core) return; if (core.guide || ((core.busy || core.speaking || core.asking || core.talking) && tries < 90)) return setTimeout(() => announce(text, tries + 1), 1000); core.say(text); }

// ---- his ears and voice ---------------------------------------------------------
function startEars() {
  ears = utilityProcess.fork(path.join(ROOT, 'voice', 'worker.js'), [], { serviceName: 'TiJarvis voice', stdio: 'pipe', env: { ...process.env, ...(WIN ? {} : { LD_LIBRARY_PATH: path.join(ROOT, 'node_modules', 'sherpa-onnx-linux-x64') }) } });
  ears.stderr?.on('data', (d) => { const s = String(d).trim(); if (/error|fail/i.test(s)) log('voice: ' + s.slice(0, 400)); });
  ears.on('message', (m) => {
    if (m.t === 'up') { earsUp = true; ears.postMessage({ t: 'config', cfg: { vad: path.join(ROOT, 'assets', 'silero_vad.onnx'), kws: path.join(ROOT, 'assets', 'kws'), wake: cfg.get('wake'), peek: true, voice: cfg.get('voice'), speed: cfg.get('speed') } }); wire(); loadParts(); }
    else if (m.t === 'ready') { ready[m.what] = true; log('ready ' + m.what); sign(); ui({ t: 'ready', ready, parts: partsView() }); if (m.what === 'voice') prepare(); if (ready.ears && ready.voice && !greeted && cfg.get('setupDone')) greet(); }
    else if (m.t === 'speech') core.onSpeech(m.on); else if (m.t === 'name') core.onName(); else if (m.t === 'partial') core.onPartial(m.text); else if (m.t === 'heard') { if (process.env.JARVIS_DEBUG) log(`heard ${m.ms}ms/${m.secs.toFixed(1)}s ${m.text}`); core.onHeard(m.text, m.loud, m.his, m.over); } else if (m.t === 'fault') { log(`voice ${m.what}: ${m.msg}`); ui({ t: 'fault', what: m.what, msg: m.msg }); }
  });
  ears.on('exit', (c) => { earsUp = false; ready.ears = ready.voice = false; sign(); log('voice part ended ' + c); if (!quitting && (startEars.n = (startEars.n || 0) + 1) < 4) setTimeout(startEars, 1500); });
}
let pageUp = false, earsUp = false; const prepare = () => ears?.postMessage({ t: 'prepare', list: [...require('./core').FILL, 'Done.', 'Right away.', 'Very good.', 'Opening it.', 'There you go.', 'Closed.', 'Of course.', 'Sound is back.', `At your service${cfg.get('userName') ? ', ' + cfg.get('userName') : ''}.`] });
function wire() { if (!earsUp || !pageUp) return; const { port1, port2 } = new MessageChannelMain(); ears.postMessage({ t: 'ui' }, [port1]); win.webContents.postMessage('voice', null, [port2]); }
const earPart = () => os.totalmem() < 7 * 2 ** 30 ? parts.earsLight : parts.ears;
const have = (p) => F.isInstalled(p, PARTS), voicePart = () => cfg.get('voice') >= 100 ? parts.voiceNew : parts.voice, needed = () => [voicePart(), earPart()];
const partsView = () => ({ voice: have(voicePart()), ears: have(earPart()), bytes: needed().filter((p) => !have(p)).reduce((n, p) => n + p.size, 0) });
/** Loads the engine of the chosen voice, or the other one if only that is on this computer. */
let mouthOn = null; function loadVoice() { const p = [voicePart(), parts.voiceNew, parts.voice].find(have); if (!earsUp || !p || p === mouthOn) return; mouthOn = p; ears.postMessage({ t: 'voice', kind: p === parts.voiceNew ? 'new' : 'old', dir: path.join(PARTS, p.id) }); }
function loadParts() { mouthOn = null; loadVoice(); const e = earPart(); if (have(e)) ears.postMessage({ t: 'ears', dir: path.join(PARTS, e.id) }); }
let greeted = false; function greet() { greeted = true; const news = update.arrived(); if (news) return announce(news); if (morning.due()) return morning.talk(); const h = new Date().getHours(), n = cfg.get('userName'); announce(`Good ${h < 12 && h >= 4 ? 'morning' : h < 18 && h >= 12 ? 'afternoon' : 'evening'}${n ? ', ' + n : ''}. All systems are online.`); }

let fetching = null, fetchStop = null;   // choosing a voice of the other engine stops a voice download that is no longer needed
async function getParts() {
  if (fetching) return fetching;
  fetching = (async () => { try { for (let p; (p = needed().find((x) => !have(x)));) {
    const k = p === earPart() ? 'ears' : 'voice', ac = new AbortController(); fetchStop = () => k === 'voice' && p !== voicePart() && ac.abort();
    try { await F.install(p, PARTS, (s) => ui({ t: 'part', part: k, ...s }), ac.signal); } catch (e) { if (ac.signal.aborted) continue; throw e; }
    ui({ t: 'part', part: k, stage: 'done', parts: partsView() }); if (k === 'voice') loadVoice(); else ears.postMessage({ t: k, dir: path.join(PARTS, p.id) });
  } return true; } catch (e) { log('parts: ' + e.message); ui({ t: 'part', stage: 'fail', msg: friendly(e) }); return false; } finally { fetching = fetchStop = null; } })(); return fetching;
}
const friendly = (e) => /ENOTFOUND|ERR_INTERNET|ERR_NAME|ECONN|network|fetch failed/i.test(e.message) ? 'No internet connection. Check it and try again; the download continues where it stopped.' : /ERR_CERT/.test(e.message) ? 'The connection could not be verified. Check the date and time of the computer, or an antivirus that inspects web traffic, then try again.' : /ENOSPC/.test(e.message) ? 'The disk is full. Free up 3 GB and try again.' : e.message;

// ---- brains -----------------------------------------------------------------------
function makeBrains() {
  const { Claude } = require('../brains/claude'), { ChatGPT } = require('../brains/chatgpt'), { Muse } = require('../brains/muse');
  const services = () => cfg.get('services').filter((s) => s.on).map((s) => s.name).join(', ');
  const ctx = { dir: DIR, parts: PARTS, work: path.join(DIR, 'workspace'), door, planOnly: () => !!cfg.get('planOnly'), pace: () => cfg.get('pace'), env: testEnv.env || {}, codexConfig: testEnv.codex || {}, model: (b) => (cfg.get('models') || {})[b] || testEnv.model || '', persona: () => persona({ cfg, hands, notes, services: services(), recent: core.recent.join('\n'), taught: mind.memory.learned.filter((x) => x.from === 'you').slice(-30).map((x) => `"${x.said}" means ${mind.tell(x.do)}`) }), askOwner: (w) => core.permission(w), projects: () => path.join(app.getPath('documents'), 'Jarvis projects'), onJob };
  const all = { claude: new Claude(ctx), chatgpt: new ChatGPT(ctx), muse: new Muse(ctx) }, ORDER = ['claude', 'chatgpt', 'muse']; let info = {}, turns = 0, lastAt = 0, active = null;
  coder = new (require('../brains/coder').Coder)(ctx);
  return {
    all, get info() { return info; },
    async refresh(only) { await Promise.all(ORDER.filter((b) => !only || b === only).map(async (b) => { info[b] = await all[b].status().catch(() => ({ installed: false, ready: false })); })); ui({ t: 'brains', info, chosen: cfg.get('brain'), active: this.pick()?.id }); this.warm(); return info; },
    warm() { const b = this.pick(); if (b && (!active || active === b)) { active = b; b.warm?.(); } },
    renew() { if (core.busy) return; for (const b of Object.values(all)) b.reset(); turns = 0; setTimeout(() => this.warm(), 300); },
    pick() { const c = cfg.get('brain'); return info[c]?.ready ? all[c] : all[ORDER.find((b) => info[b]?.ready)] || null; },
    async current() { let b = this.pick(); if (!b) { await this.refresh(); b = this.pick(); } if (b !== active) { active?.reset(); active = b; turns = 0; } return b; },
    // A fresh conversation now and then keeps token use low. The last few lines and his notes carry over.
    used() { turns++; clearTimeout(lastAt); if (turns >= 14) setTimeout(() => this.renew(), 1500); else lastAt = setTimeout(() => this.renew(), 15 * 60000); }, stop() { active?.stop(); }, quit() { for (const b of Object.values(all)) (b.quit || b.reset).call(b); },
    async set(b) { const s = await all[b].status().catch(() => ({})); info[b] = s; if (!s.ready) { ui({ t: 'open', page: 'settings' }); return `${all[b].name} is not connected yet. You can sign in from settings.`; } cfg.set({ brain: b }); ui({ t: 'brains', info, chosen: b, active: b }); return `${all[b].name} is now in charge of thinking.`; },
    async connect(b) {
      const tell = (stage, x = {}) => ui({ t: 'connect', brain: b, stage, ...x }), ac = this.ac = new AbortController();
      try {
        if (b === 'muse') { if (!all.muse.bin) { tell('terminal'); await openTerminal(WIN ? 'irm https://dev.meta.ai/install.ps1 | iex; muse' : 'curl -fsSL https://dev.meta.ai/install.sh | bash; export PATH="$HOME/.local/bin:$HOME/.muse/bin:$PATH"; muse'); } else { const s = await all.muse.status(); if (!s.ready) { tell('terminal'); await openTerminal(`"${all.muse.bin}"`); } } for (let i = 0; i < 100 && !ac.signal.aborted; i++) { const s = await all.muse.status(); if (s.ready) break; await new Promise((k) => setTimeout(k, 4000)); } }
        else { if (!all[b].bin) { await F.install(parts[b][process.platform], PARTS, (s) => tell(s.stage, s), ac.signal); if (!WIN) try { fs.chmodSync(all[b].bin, 0o755); } catch {} } if (!(await all[b].status()).ready) { tell('browser'); await all[b].signIn({ signal: ac.signal, onUrl: (u, mustOpen) => { tell('browser', { url: u }); if (mustOpen) shell.openExternal(u); } }); } }
        const s = (await this.refresh(b))[b]; if (!s.ready) throw new Error('The sign-in did not finish. Try once more.'); if (cfg.get('brain') === 'auto') cfg.set({ brain: b }); tell('done'); return true;
      } catch (e) { log(`connect ${b}: ${e.message}`); tell('fail', { msg: friendly(e) }); return false; }
    },
  };
}
function makeTeachers(teacher) {
  const { Claude } = require('../brains/claude'), { ChatGPT } = require('../brains/chatgpt'), sys = WIN ? (os.version?.() || 'Windows') : hands.name;
  const ctx = { bare: true, dir: DIR, parts: PARTS, work: path.join(DIR, 'workspace'), planOnly: () => !!cfg.get('planOnly'), pace: () => 'smart', env: testEnv.env || {}, codexConfig: testEnv.codex || {}, askOwner: async () => false, model: (b) => (cfg.get('models') || {})[b] || testEnv.model || '', persona: () => teacher({ name: cfg.get('wake'), system: sys, language: app.getLocale() }) };
  return { claude: new Claude(ctx), chatgpt: new ChatGPT(ctx) };
}
async function openTerminal(cmd) { if (WIN) { require('child_process').spawn('cmd.exe', ['/c', 'start', '', 'powershell.exe', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { detached: true, stdio: 'ignore' }); return; } await hands.launch({ name: 'Terminal', terminal: true, exec: `bash -c "${cmd.replace(/(["\\$`])/g, '\\$1')}; exec bash"` }); }
let testEnv = {}; if (!app.isPackaged && process.env.JARVIS_TEST_ENV) try { testEnv = JSON.parse(process.env.JARVIS_TEST_ENV); } catch {}
const learning = () => !!(cfg.get('learn') && cfg.get('history'));
async function code(a) { const { key, dir } = coder.locate(a.project); return coder.start({ ...a, said: core.run?.text || '', keep: learning(), know: await notebook.forCoder(key, dir, a.task).catch((e) => { log('notebook: ' + e.message); return ''; }) }); }
function onJob({ trail, notes: page, said, changed, ...j }) { ui({ t: 'job', job: j }); if (!j.done) return; if (!j.stopped || trail.length) notebook.job({ project: j.project, folder: j.folder, task: j.task, said, ok: j.ok, text: j.text, notes: page, trail, files: changed, minutes: j.minutes }).then((n) => n && ui({ t: 'noted', title: n.title })).catch((e) => log('notebook: ' + e.message)); notes.log(`Coding job for ${j.project}: ${j.task}`, j.text, j.files.length ? [`files: ${j.files.join(', ')} in ${j.folder}`] : []); if (j.text === 'Stopped.') return; note(j.ok ? `${j.project} is ready` : `${j.project} stopped`, String(j.text).slice(0, 180)); announce(j.ok ? j.text : `The coding on ${j.project} stopped. ${j.text}`); }

// ---- new versions, and the first words of the day -------------------------------------
const wait = (ms) => new Promise((k) => setTimeout(k, ms)), coding = () => !!coder?.list().some((j) => j.running), leave = () => { quitting = true; app.quit(); };
async function page(url) { const r = await net.fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' }).catch(() => { throw new Error('That link does not answer. Check it, and the internet connection.'); }); if (!r.ok) throw new Error(`The calendar answered ${r.status}. Copy the link again.`); const t = await r.text(); if (t.length > 25e6) throw new Error('That calendar is too big.'); return t; }
function makeUpdate() {
  const own = path.dirname(process.execPath) === '/opt/jarvis', started = Date.now();
  update = core.update = new Update({ version: app.getVersion(), win: WIN, dir: DIR, store: cfg, log, ui, can: app.isPackaged && (WIN || (own && fs.existsSync('/usr/bin/pacman') && fs.existsSync('/usr/bin/pkexec'))), why: friendly, open: (u) => shell.openExternal(u), hidden: () => !win?.isVisible(), keep: (v) => { mind?.memory.write(); keep.copy(`before-${v}`); },
    get: async (u) => { const r = await net.fetch(u, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(12000), credentials: 'omit' }); if (!r.ok) throw new Error(`The release page answered ${r.status}`); return r.json(); }, download: F.download, same: async (file, f) => await F.hashFile(file, 'sha256', 'hex') === f.sha256, offer: (t, w) => core.offer(t, w), tell: (t) => core.tell(t),
    calm: () => core.state === 'idle' && ready.voice && cfg.get('setupDone') && !core.guide && !morning.on && !coding() && Date.now() - started > 40000 && Date.now() - (core.usedAt || 0) > 15000 && powerMonitor.getSystemIdleTime() < 120,
    free: async () => { for (let i = 0; i < 3600 && coding(); i++) await wait(1000); await core.free(600000); }, start: WIN ? startSetup : startPacman });
  setTimeout(() => update.tick(), 45000); setInterval(() => update.tick(), 60000); setTimeout(() => keep.daily(), 20000); setInterval(() => keep.daily(), 3600e3);
}
/** The installer closes what is left of him, puts the new files in place and opens him again. */
function startSetup(file) { return new Promise((ok, no) => { const p = require('child_process').spawn(file, ['/S', '/RUN'], { detached: true, stdio: 'ignore', cwd: os.tmpdir() }); p.on('error', no); p.on('spawn', () => { p.unref(); ok(); setTimeout(leave, 200); }); }); }
/** On Arch the system itself asks for the password, in its own window. He never sees it. */
function startPacman(file) { return new Promise((ok, no) => { let err = ''; const p = require('child_process').spawn('/usr/bin/pkexec', ['/usr/bin/pacman', '-U', '--noconfirm', file], { stdio: ['ignore', 'ignore', 'pipe'] }); p.stderr.on('data', (d) => { err = (err + d).slice(-400); }); p.on('error', no); p.on('close', (c) => { if (c === 0) { ok(); app.relaunch({ execPath: '/usr/bin/jarvis', args: [] }); return leave(); } log(`pacman ${c}: ${err.trim()}`); no(new Error(c === 126 || c === 127 ? 'Your computer did not get the password.' : 'The package manager refused it. The log file says why.')); }); }); }
function makeMorning() {
  morning = core.morning = new Morning({ store: cfg, log, weather: () => weather(), calendar: (now) => calendar.day(calendar.links(cfg.get('calendars')), page, now), windows: () => hands.windows(), open: (u) => shell.openExternal(u), say: (t) => core.tell(t), offer: (t, w) => core.offer(t, w), free: () => core.free(),
    card: (title, text) => { if (!unseen()) ui({ t: 'card', title, text }); }, music: () => !!(cfg.get('place') || {}).sound, play: () => core.take('Play some music'), setup: () => { front(); ui({ t: 'open', page: 'morning' }); } }); morning.prepare();
  // A computer that was only asleep or locked: the day begins when you come back to it.
  for (const e of ['unlock-screen', 'resume']) powerMonitor.on(e, () => setTimeout(() => { if (ready.ears && ready.voice && greeted && morning.due()) morning.talk(); }, 5000));
}

// ---- start --------------------------------------------------------------------------
app.on('second-instance', (_, argv) => { if (argv.includes('--listen')) core?.listen(); else if (argv.includes('--stop')) core?.stopAll(); else front(); });
app.whenReady().then(async () => {
  if (app.isPackaged || !process.env.JARVIS_NODE_FETCH) F.useFetch((u, o) => net.fetch(u, o));
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(p === 'media' && wc === win?.webContents)); session.defaultSession.setPermissionCheckHandler((wc, p) => p === 'media');
  hands = WIN ? require('../hands/windows')({ resources: ROOT, shell }) : require('../hands/linux')({ clipboard, resources: ROOT });
  tools = makeTools({ hands, cfg, notes, shell, take, camera, clip: clipboard, ui, timers, weather, status, log, turn: () => core?.run, eyes: () => eyes, folder: (k) => app.getPath(k) });
  const obj = (p, r) => ({ type: 'object', properties: p, required: r, additionalProperties: false }), s = (d) => ({ type: 'string', description: d });
  tools.list.push({ name: 'code_project', description: 'Have software written: websites, apps, scripts, games, fixes to existing code. A separate coder does the work in the background in its own folder and the owner is told when it is ready. Use the same project name to continue one.', schema: obj({ project: s('Short project name, or the full path of an existing code folder'), task: s('Complete brief: what to build or change, everything the owner said about it, and sensible details they left out') }, ['project', 'task']), risk: () => 0, run: code, say: (a) => `Start coding ${a.project}` },
    { name: 'code_status', description: 'How the coding jobs are going.', schema: obj({}, []), risk: () => 0, run: async () => coder.list(), say: () => 'Check the coding' }, { name: 'code_stop', description: 'Stop a coding job.', schema: obj({ project: s('Project name, or empty for all') }, []), risk: () => 0, run: async (a) => coder.stop(a.project), say: () => 'Stop the coding' },
    { name: 'project', description: 'Start, test or stop a coding project the owner already has, or open its folder. Knows how each one starts.', schema: obj({ action: { ...s('What to do'), enum: ['start', 'test', 'stop', 'folder'] }, name: s('Project name') }, ['action', 'name']), risk: (a) => projects.risk(a), run: (a) => projects.run(a), say: (a) => projects.say(a) });
  tools.list.push({ name: 'learn', description: 'Teach your quick side a phrase, so it does the steps at once next time the owner says it. Only for things the owner asked you to learn. Steps may use these tools: open_app, open_website, open_file, window, sound, brightness.', schema: obj({ phrase: s('What the owner will say, for example "movie night"'), steps: { type: 'array', items: { type: 'object', properties: { tool: s('Tool name'), args: { type: 'object', description: 'Its arguments', additionalProperties: true } }, required: ['tool', 'args'], additionalProperties: false }, description: 'What to do, in order. Leave out to forget the phrase' } }, ['phrase']), risk: (a) => a.steps?.length ? 1 : 0,
    run: async (a) => { if (!a.steps?.length) return mind.memory.drop(a.phrase) ? 'Forgotten' : 'No such phrase'; for (const x of a.steps) { const t = tools.get(x.tool); if (!t || !SAFE.has(x.tool)) throw new Error(`${x.tool} cannot be part of a learned phrase.`); if (await t.risk(x.args || {})) throw new Error(`${t.say(x.args || {})} needs a yes each time, so it cannot be part of a learned phrase.`); } if (!await mind.learn(a.phrase, a.steps.map((x) => [x.tool, x.args || {}]), 'you')) throw new Error('That phrase cannot be learned. Use two to ten plain words.'); return 'Learned'; }, say: (a) => a.steps?.length ? `Learn that "${a.phrase}" means: ${mind.tell(a.steps.map((x) => [x.tool, x.args || {}]))}` : `Forget the phrase "${a.phrase}"` });
  const gate = { name: 'ask_owner', description: 'Ask the owner for permission.', schema: obj({ tool_name: s('Tool'), input: { type: 'object' }, tool_use_id: s('Id') }, []) }; gate.schema.additionalProperties = true;
  door = await new ToolDoor({ tools: (f) => f === 'code' ? [gate] : f === 'claude' ? [...tools.list, gate] : tools.list, call: (n, a, f, gone) => f === 'code' && n !== 'ask_owner' ? Promise.reject(new Error('Not available here')) : core.useTool(n, a, f, gone) }).listen();
  core = new Core({ cfg, notes, tools, ui, log, brains: null, voice: (m) => { if (m.t === 'hush') return ears?.postMessage(m); if (ready.voice) ears.postMessage(m); else ui({ t: 'plain-voice', ...m }); }, quickCtx: null });
  makeUpdate(); makeMorning();
  eyes = core.eyes = new Eyes({ cfg, ui, core, parts: parts.eyes, dir: PARTS, F, log, hands, screen, win: WIN, announce, note, front, friendly, changed: () => { trayMenu(); badge?.send({ t: 'sees', on: !!eyes.live }); } });
  mind = core.mind = new Mind({ dir: path.join(ROOT, 'assets', 'brain'), file: path.join(DIR, 'learned.json'), hands, tools, services: () => cfg.get('services'), log, on: learning, setLearn: (v) => { const too = v && !cfg.get('history'); cfg.set({ learn: v, ...(too ? { history: true } : {}) }); notes.on = cfg.get('history'); ui({ t: 'settings', view: view() }); return too; } }); const t0 = Date.now(); mind.start().then((ok) => log(ok ? `ready brain ${Date.now() - t0}ms, ${mind.memory.learned.length} learned` : 'own brain is not running'));
  notebook = mind.notebook = new Notebook({ file: path.join(DIR, 'knowhow.json'), dir: notesDir, read: (t) => mind.net.read(t), on: learning, projects: () => coder.known, isApp: async (n) => mind.plan.kind(n) || n in mind.memory.names || `my ${n}` in mind.memory.names || (await hands.listApps()).some((a) => a.name.toLowerCase() === n), log, changed: () => ui({ t: 'school' }) });
  projects = new Projects({ find: (n) => notebook.project(n), shell, hands, ui, log, halted: () => core.halted, env: () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(ELECTRON_|CHROME_DESKTOP|LD_LIBRARY_PATH$|JARVIS_)/.test(k)) delete e[k]; return e; } }); mind.school.changed = () => ui({ t: 'school' });
  // He trains when you have been away for five minutes and the computer is not running on battery.
  // Some Linux desktops do not tell how long you have been away. There he waits until you have not needed him for a while.
  const away = () => powerMonitor.getSystemIdleTime() > 300 || (hands.wayland && Date.now() - (core.usedAt || 0) > 20 * 60000);
  setInterval(() => { if (learning() && mind.school.due() && !core.busy && !coder.list().some((j) => j.running) && away() && !powerMonitor.isOnBatteryPower()) mind.school.train(); }, 60000);
  // Lessons with Claude and ChatGPT: the same signed-in programs, as a separate talk without any hands.
  const { Study, teacher } = require('../mind/study'); study = mind.study = new Study({ teachers: makeTeachers(teacher), ready: (b) => !!brains?.info[b]?.ready, notebook, store: { get: () => cfg.get('study'), set: (v) => cfg.set({ study: v }) }, ui, log, on: learning, auto: () => cfg.get('studyAlone') !== false, name: () => cfg.get('wake'),
    finished: (n, why) => { if (core.busy || core.speaking) return ui({ t: 'noted', title: n?.title || '' }); core.say(n ? `I learned something: ${n.title}. It is in my notebook.` : `The lesson did not work. ${why}`); } });
  setInterval(() => { if (!core.busy && !core.speaking && study.due()) study.alone().catch((e) => log('study: ' + e.message)); }, 30000);
  brains = core.brains = makeBrains(); core.quickCtx = { call: (n, a, f) => core.useTool(n, a, f), tools, cfg, hands, notes, timers, setBrain: (b) => brains.set(b), renew: () => setTimeout(() => brains.renew(), 1500) };
  const useTool = core.useTool.bind(core); core.useTool = async (n, a, f, g) => { driving = DRIVE.has(n); if (driving) { while (core.asking) await new Promise((k) => setTimeout(k, 150)); if (stepAside()) await new Promise((k) => setTimeout(k, 320)); } return useTool(n, a, f, g); };   // nothing is clicked or typed while a question to you is open
  core.on('hands', handsOn);
  core.on('state', (st) => { if ((st === 'idle' || st === 'listening') && toShow && !core.busy) { toShow = false; if (win?.isMinimized()) win.restore(); else win?.showInactive(); } if (badge) { badge.asking = st === 'asking'; badge.see(); } else if (st === 'asking') { if (win?.isMinimized()) win.restore(); win?.show(); } sign(); });
  makeWindow(); makeBadge(); win.webContents.on('did-start-loading', () => { pageUp = false; }); startEars(); brains.refresh(); setTimeout(() => Promise.resolve(hands.listApps()).catch(() => {}), 2500); hands.start?.().catch((e) => { log('control: ' + e.message); ui({ t: 'fault', what: 'control', msg: e.message }); });
  const bat = async () => { batt = await hands.battery().catch(() => null); if (batt && !batt.charging && batt.level <= 15 && !bat.told) { bat.told = true; announce(`The battery is down to ${batt.level} percent. I suggest we find a socket.`); } if (batt?.charging) bat.told = false; }; bat(); setInterval(bat, 60000);
  try { tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'assets', 'tray.png'))); sign(); trayMenu(); tray.on('click', front); } catch (e) { log('tray ' + e.message); }
  for (const [k, f] of [['Control+Alt+Space', () => core.listen()], ['Control+Alt+Backspace', () => core.stopAll()]]) try { if (!globalShortcut.register(k, f)) log('shortcut taken ' + k); } catch (e) { log('shortcut ' + e.message); }
  powerMonitor.on('resume', () => { startEars.n = 0; ui({ t: 'mic-again' }); }); for (const [k, on] of [['lock-screen', true], ['suspend', true], ['unlock-screen', false], ['resume', false]]) powerMonitor.on(k, () => ui({ t: 'eyes', do: 'rest', on }));   // nobody is watched while the computer is locked
  if (process.argv.includes('--listen')) setTimeout(() => core.listen(), 1500);
});
app.on('window-all-closed', () => {}); app.on('before-quit', () => { quitting = true; }); app.on('will-quit', () => { globalShortcut.unregisterAll(); brains?.quit(); hands?.stop(); door?.close(); ears?.kill(); projects?.quit(); study?.quit(); mind?.stop(); });

// ---- the screen asks ------------------------------------------------------------------
const on = (n, f) => ipcMain.handle(n, async (e, ...a) => { if (![win, ...(badge?.windows || [])].some((w) => w && e.senderFrame === w.webContents.mainFrame)) throw new Error('no'); return f.main ? f(e.sender === win.webContents, ...a) : f(...a); });
const view = () => ({ settings: { ...cfg.data, notesDir: notesDir() }, vault: fs.existsSync(path.join(path.dirname(notesDir()), '.obsidian')) ? path.basename(path.dirname(notesDir())) : '', ready, sees: !!eyes?.live, brains: brains.info, active: brains.pick()?.id, parts: partsView(), eyes: eyes.view(), system: hands.name, wayland: hands.wayland, win: WIN, state: core.state, mic: micNow, version: app.getVersion(), jobs: coder.list() });
let met = !!back || process.argv.some((a) => a === '--hidden' || a === '--listen');
// The badge and the bubble say hello too, and mostly sooner than his big window. Only that one gets the sound and the intro of the day.
const hello = (big) => { if (!big) return view(); pageUp = true; setTimeout(wire, 0); const fresh = !met; met = true; return { ...view(), fresh }; }; hello.main = true; on('hello', hello); on('text', (t) => { const s = String(t).trim().slice(0, 8000); if (!s) return; const w = require('./words').findWake(s, cfg.get('wake')); if (core.asking) { const y = require('./words').yesNo(s); if (y !== null) return core.answer(y); } core.take(w?.said || s); });
on('level', (v) => badge?.send({ t: 'level', v: Number(v) || 0 })); on('mic', (m) => { micNow = { ok: !!m?.ok, why: String(m?.why || '') }; badge?.send({ t: 'mic', ...micNow }); sign(); }); on('badge', (what, x) => what === 'hint' ? badge?.send({ t: 'hint', on: !!x }) : badge?.ask(what, x)); on('camera', (r) => camWait?.(r)); on('eyes', (what, a, b) => eyes.ask(what, a, b)); on('listen', () => core.state === 'listening' ? (core.awake = 0, core.pieces = [], core.rest()) : core.listen()); on('stop', () => { core.stopAll(); coder.stop(); }); on('answer', (y) => core.answer(!!y)); on('spoken', (u) => core.onSpoken(u));
on('get-parts', getParts); on('connect', (b) => ['claude', 'chatgpt', 'muse'].includes(b) && brains.connect(b)); on('connect-cancel', () => brains.ac?.abort()); on('connect-code', (c) => brains.all.claude.code(String(c).slice(0, 400))); on('brains', () => brains.refresh());
on('save', (p) => { const ok = ['wake', 'userName', 'brain', 'voice', 'speed', 'patience', 'followUp', 'control', 'mic', 'city', 'services', 'setupDone', 'history', 'learn', 'autostart', 'notesDir', 'planOnly', 'interrupt', 'pace', 'words', 'taught', 'intro', 'awake', 'badge', 'camera', 'studyAlone', 'morningTalk', 'calendars', 'morningMail', 'updates']; const c = {}; for (const k of ok) if (p[k] !== undefined) c[k] = p[k]; if (c.wake !== undefined && !String(c.wake).trim()) delete c.wake; cfg.set(c); badge?.see(); notes.on = cfg.get('history'); if (c.setupDone && ready.ears && ready.voice && !greeted) greet(); notes.open(notesDir()); if (c.wake !== undefined) ears?.postMessage({ t: 'config', cfg: { wake: cfg.get('wake') } }); if (c.voice !== undefined || c.speed !== undefined) { ears?.postMessage({ t: 'config', cfg: { voice: cfg.get('voice'), speed: cfg.get('speed') } }); fetchStop?.(); loadVoice(); prepare(); } if (c.autostart !== undefined) autostart(c.autostart); if (c.planOnly !== undefined) { for (const b of Object.values(brains.all)) if (!core.busy) (b.quit || b.reset).call(b); brains.refresh(); } if (['userName', 'wake', 'city', 'words', 'pace', 'services', 'brain'].some((k) => c[k] !== undefined)) brains.renew(); if (c.setupDone && !greeted && ready.voice) greet(); ui({ t: 'settings', view: view() }); return view(); });
const learned = () => ({ list: mind.memory.learned.map((x) => ({ said: x.said, does: mind.tell(x.do), from: x.from, used: x.used || 0 })).reverse(), ready: mind.net.ready }); on('learned', learned); on('unlearn', (said) => { if (said === undefined) { mind.memory.clear(); mind.school.clear(); keep.forget('learned.json', 'lessons.json', 'training.json'); } else mind.memory.drop(String(said)); return learned(); });
const school = () => ({ on: learning(), training: mind.school.view(), notes: notebook.view(), home: notebook.home }); on('school', async (what, x) => { if (what === 'train') mind.school.train(); else if (what === 'unlesson') mind.school.drop(String(x)); else if (what === 'unnote') notebook.drop(String(x)); else if (what === 'unnotes') { notebook.clear(); keep.forget('knowhow.json'); } else if (what === 'open') { fs.mkdirSync(notebook.home, { recursive: true }); await shell.openPath(notebook.home); } return school(); });
on('study', async (what, x = {}) => { if (what === 'start') { const r = mind.lessonWith({ topic: String(x.topic || '').trim().slice(0, 200) || undefined, who: ['claude', 'chatgpt'].includes(x.who) ? x.who : undefined }); return { ...study.view(), msg: study.busy ? '' : r.say }; } if (what === 'stop') study.stop(); return { ...study.view(), alone: cfg.get('studyAlone') !== false }; });
on('teach-phrase', async (say, what) => { const p = mind.net.ready ? await mind.understand(String(what).trim()) : null, ok = !!p && await mind.learn(String(say), p.steps, 'you'); return { ...learned(), ok, msg: ok ? '' : p ? 'He cannot keep that one. Phrases can open things, set the sound and the screen, and move windows.' : 'He did not understand what to do. Try it simpler, for example: open Netflix and set the volume to 40.' }; });
// The two lines of the awakening that are about you. If his voice is not loaded in time, recorded ones without your name are used.
on('intro-lines', async (part) => {
  greeted = true; for (let i = 0; i < 60 && !(ready.voice && mouthOn); i++) await new Promise((ok) => setTimeout(ok, 250)); if (!ready.voice || mouthOn !== voicePart()) return; const n = String(cfg.get('userName') || '').trim();
  const day = ['morning', 'afternoon'].includes(part) ? part : 'evening'; ears.postMessage({ t: 'line', key: 'b', text: `Good ${day}${n ? ', ' + n : ''}.` }); if (cfg.get('wake').trim().toLowerCase() !== 'jarvis') ears.postMessage({ t: 'line', key: 'c', text: `I am ${cfg.get('wake').trim()}.` });
});
on('update', async (what) => { if (what === 'look') await update.check().catch((e) => { log('update: ' + e.message); update.paint(update.stage, friendly(e)); }); else if (what === 'install') update.install().catch(() => {}); return update.view(); });
on('morning', async (what) => { if (what === 'hear') { morning.talk(); return {}; } const l = calendar.links(cfg.get('calendars')); return l.length ? calendar.day(l, page) : { list: [], bad: 0, why: '', none: true }; });
on('teach', () => core.teach()); on('try-voice', () => core.say('Good evening. This is how I sound. I hope it meets with your approval.')); on('notes-open', () => { fs.mkdirSync(notesDir(), { recursive: true }); return shell.openPath(notesDir()); }); on('notes-pick', async () => { const r = await dialog.showOpenDialog(win, { title: 'Folder or Obsidian vault for his notes', properties: ['openDirectory', 'createDirectory'], defaultPath: notesDir() }); if (r.canceled) return view(); const d = r.filePaths[0]; cfg.set({ notesDir: fs.existsSync(path.join(d, '.obsidian')) ? path.join(d, 'Jarvis') : d }); notes.open(notesDir()); return view(); });
on('folder', (d) => { const j = coder.list().find((x) => x.folder === d); return j ? shell.openPath(d) : ''; }); on('log-open', () => shell.showItemInFolder(LOGF)); on('window', (a) => a === 'close' ? win.close() : a === 'min' ? win.minimize() : a === 'max' ? (win.isMaximized() ? win.unmaximize() : win.maximize()) : front());
function autostart(yes) { if (WIN) return app.setLoginItemSettings({ openAtLogin: yes, args: ['--hidden'] }); const f = path.join(os.homedir(), '.config', 'autostart', 'jarvis.desktop'); if (yes) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '[Desktop Entry]\nType=Application\nName=TiJarvis\nExec=jarvis --hidden\nX-GNOME-Autostart-enabled=true\n'); } else fs.rmSync(f, { force: true }); }
if (!app.isPackaged && process.env.JARVIS_DEBUG) global.J = () => ({ core, tools, hands, brains, coder, ears, win, badge, cfg, notes, take, eyes, update, morning, keep });
