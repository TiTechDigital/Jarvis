import { Link, Trouble } from './link.js'; import { Touch, changes } from './touch.js'; import { begin, speak } from './tongue.js';
const $ = (s) => document.querySelector(s), el = (t, x = {}, ...k) => { const e = document.createElement(t); Object.assign(e, x); e.append(...k); return e; }, still = matchMedia('(prefers-reduced-motion: reduce)');
const hour = () => { const h = new Date().getHours(); document.body.dataset.hour = h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 && h < 22 ? 'evening' : 'night'; document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--sky').trim(); }; hour(); setInterval(hour, 60000);

// ---- the computers this phone is paired with. Their keys stay in this browser. ------------
const store = { get list() { try { const l = JSON.parse(localStorage.getItem('computers')); return Array.isArray(l) ? l : []; } catch { return []; } }, save(l) { try { localStorage.setItem('computers', JSON.stringify(l)); return true; } catch { return false; } } };
let code = null, now = null, tries = 0, again = 0, live = false, state = 'idle', wake = 'Jarvis', ears = true, shown = 0, fresh = false, screens = [], screen = '';
{ const m = /^#p=([\w-]{22})\.([\w-]{43})$/.exec(location.hash); if (m) code = { box: m[1], key: m[2], id: 'new', name: 'your computer' }; if (location.hash) history.replaceState(null, '', location.pathname); }   // the key does not stay in the address or the history
async function phoneName() { const u = navigator.userAgent; try { const m = (await navigator.userAgentData?.getHighEntropyValues(['model']))?.model; if (m) return m; } catch {} return /iPhone/.test(u) ? 'iPhone' : /iPad|Macintosh/.test(u) && navigator.maxTouchPoints > 1 ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Windows/.test(u) ? 'Windows computer' : /Mac/.test(u) ? 'Mac' : 'Phone'; }

// ---- the language: what he speaks on the computer. Before the first time, the one of the phone. ------
const tongue = (c) => { if (!c) return; try { localStorage.setItem('language', c); } catch {} speak(c); }; begin((() => { try { return localStorage.getItem('language'); } catch { return ''; } })() || navigator.language);

// ---- the door -------------------------------------------------------------------------------
function door(title, about = '', x = {}) {
  live = false; $('#live').hidden = true; $('#door').hidden = false; document.body.dataset.state = 'idle'; $('#title').textContent = title; $('#about').textContent = about; $('#pin').hidden = !x.pin; $('#go').hidden = !x.go; if (x.go) { $('#go').textContent = x.go[0]; $('#go').onclick = x.go[1]; } $('#back').hidden = !x.back; $('#back').onclick = x.back || null;
  $('#pcs').replaceChildren(...(x.list || []).map((p) => { const b = el('button', { textContent: p.name, translate: false, onclick: () => connect(p) }), f = el('button', { className: 'quiet', textContent: 'Forget' }); b.setAttribute('aria-label', `Connect to ${p.name}`); f.setAttribute('aria-label', `Forget ${p.name}`); f.onclick = () => { if (!f.dataset.sure) { f.dataset.sure = 1; f.textContent = 'Really?'; setTimeout(() => { delete f.dataset.sure; f.textContent = 'Forget'; }, 3000); return; } store.save(store.list.filter((q) => q.id !== p.id)); start(); }; return el('li', {}, b, f); }));
}
function start(about = '') {
  clearTimeout(again); const l = store.list;
  if (!window.isSecureContext || !window.RTCPeerConnection) return door('This browser cannot do it.', 'Open this page with https in Safari, Chrome or Firefox.');
  if (code) return door('Take him with you.', about || 'This phone will see your computer, touch it, and talk to Jarvis there. Only do this if you made the code yourself.', { go: ['Pair this phone', () => connect(code)], back: l.length ? () => { code = null; start(); } : null });
  if (l.length) return door('Which computer?', about, { list: l });
  door('Scan the code on your computer.', about || 'There, open TiJarvis, then Settings, then Your phone, and press “Show the code”. Scan it with the camera of this phone.');
}
/** silent: the line broke while you were connected, so the picture stays where it is. */
async function connect(pc, silent) {
  clearTimeout(again); now = pc; if (!silent) { tries = 0; bless(); door('Calling your computer.', '', { back: hangUp }); }
  try { await link.call(pc, await phoneName()); } catch (e) { if (now !== pc) return; if (silent) return broke(e.message); start(e instanceof Trouble ? e.message : 'That did not work. Try again.'); }
}
function hangUp(why) { clearTimeout(again); link.send({ t: 'bye' }); now = null; setTimeout(() => link.close(), 150); shut(); start(typeof why === 'string' ? why : ''); }
/** The network changed or was gone for a moment: he comes back by himself, for about two minutes. */
function broke(why) { if (!now) return; if (!live) { const w = now === code ? why || 'The line broke. Try again.' : why || 'The line broke.'; now = null; shut(); return start(w); } cover('The line broke. Reconnecting'); if (document.hidden) return; if (++tries > 9) { now = null; shut(); return start(why || 'The computer is not there any more.'); } clearTimeout(again); again = setTimeout(() => connect(now, true), Math.min(15000, 500 * 2 ** (tries - 1))); }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (now && live && !link.open) { tries = 0; connect(now, true); } if (live) stayOn(); });
$('#pin').onsubmit = (e) => { e.preventDefault(); const v = $('#pin-in').value; if (!v) return; link.send({ t: 'pin', pin: v }); $('#pin-in').value = ''; $('#about').textContent = 'Checking.'; };

// ---- what comes over the line ------------------------------------------------------------------
const link = new Link({
  picture: (s) => { $('#view').srcObject = s; $('#view').play().catch(() => {}); }, voice: (s) => { $('#voice').srcObject = s; $('#voice').play().catch(() => { deaf = true; }); }, lost: broke,
  got(m) {
    switch (m.t) {
      case 'pin': tongue(m.lang); door('Your PIN.', m.left ? `That was not it. ${m.left === 1 ? 'One try' : `${m.left} tries`} left.` : `To unlock ${now?.name || 'your computer'}.`, { pin: true, back: hangUp }); $('#pin-in').focus(); break;
      case 'paired': { now = { box: now.box, id: m.id, key: m.key, name: m.name || 'My computer' }; code = null; if (!store.save([...store.list.filter((p) => p.box !== now.box), now])) unsaved = true; break; }
      case 'open': opened(m); break; case 'ears': ears = m.on; paint(); break; case 'screens': screens = m.list; screen = m.id; paintScreens(); break; case 'screen': screen = m.id; paintScreens(); break;
      case 'bye': now = null; link.close(); shut(); start(m.why || 'Your computer ended it.'); break; case 'locked': cover(m.on ? 'Your computer is locked. Unlock it there: a phone may not do that.' : ''); break; case 'trouble': say(m.text, 6000); break; default: his(m);
    }
  },
});
let deaf = false, unsaved = false;
function opened(m) {
  tongue(m.lang); tries = 0; live = true; wake = m.wake || 'Jarvis'; ears = m.hears !== false; screens = m.screens || []; screen = m.screen; $('#door').hidden = true; $('#live').hidden = false; $('#pc').textContent = m.name; cover($('#view').videoWidth ? '' : 'Waiting for the picture'); paintScreens(); his({ t: 'state', state: m.state, ...m.asking }); lay(); stayOn(); if (mic.on) listen(true);
  if (unsaved) say('This browser forgets pages in private mode. Open the page in a normal window to stay paired.', 9000);
}
function paintScreens() { $('#screens').replaceChildren(...(screens.length > 1 ? screens.map((s, i) => { const b = el('button', { textContent: i + 1, onclick: () => link.send({ t: 'screen', id: s.id }) }); b.setAttribute('aria-label', s.name); b.setAttribute('aria-pressed', s.id === screen); return b; }) : [])); }
function shut() { live = false; listen(false); typing(false); $('#view').srcObject = $('#voice').srcObject = null; steps.clear(); for (const s of ['#you', '#reply', '#steps', '#card']) $(s).textContent = ''; $('#card').hidden = $('#ask').hidden = true; awake?.release?.().catch(() => {}); awake = null; zoom = 1; }
const cover = (t) => { $('#cover').textContent = t; }; $('#view').addEventListener('playing', () => { if (link.open) cover(''); }); $('#end').onclick = () => hangUp();
let awake = null; async function stayOn() { try { if (!awake || awake.released) awake = await navigator.wakeLock?.request('screen'); } catch {} }

// ---- him ---------------------------------------------------------------------------------------
let hold = 0; const steps = new Map();
function paint() { const s = state === 'listening' && !mic.on ? 'idle' : state; document.body.dataset.state = s; clearTimeout(hold); $('#now').textContent = { listening: 'I am listening', thinking: 'Thinking', speaking: 'Speaking', working: 'Working on your computer', asking: 'I need your answer', stopped: 'Stopped' }[s] || (!ears ? 'Type to me. My hearing is not ready' : mic.on ? `Say “${wake}”` : 'Tap the microphone and talk to me'); }
function say(t, ms) { $('#now').textContent = t; clearTimeout(hold); hold = setTimeout(paint, ms); }
function his(m) {
  switch (m.t) {
    case 'state': { state = m.state === 'off' ? 'idle' : m.state; const a = state === 'asking'; $('#ask').hidden = !a; if (a) { $('#ask-what').textContent = m.what || ''; $('#ask-by').textContent = m.by || ''; $('#always').hidden = !m.auto; $('#ask-hint').textContent = mic.on ? 'Or just say yes or no.' : ''; navigator.vibrate?.(30); } paint(); break; }
    case 'heard': $('#you').textContent = m.text; break; case 'you': $('#you').textContent = m.text; $('#reply').textContent = ''; shown = 0; fresh = true; break;
    case 'reply': if (m.id !== shown) { shown = m.id; $('#reply').textContent = ''; } $('#reply').textContent = ($('#reply').textContent + m.delta).replace(/\*\*|^#+ /gm, '').replace(/\n{2,}/g, '\n'); $('#words').scrollTop = 1e6; break;
    case 'step': { if (fresh) { steps.clear(); $('#steps').replaceChildren(); $('#card').hidden = true; fresh = false; } let li = steps.get(m.id); if (!li) { li = el('li', { textContent: m.label }); steps.set(m.id, li); $('#steps').append(li); } li.className = m.state; break; }
    case 'card': $('#card').textContent = `${m.title}\n${m.text}`; $('#card').hidden = false; fresh = false; break; case 'overheard': if (state === 'idle') say(`I heard “${String(m.text).slice(0, 60)}”, but not my name`, 4500); break;
    case 'not-you': $('#ask-hint').textContent = m.text; break; case 'mic-low': say('You sound very quiet. Hold the phone closer', 6000); break;
  }
}
$('#form').onsubmit = (e) => { e.preventDefault(); const i = $('#text'), s = i.value.trim(); if (!s || !link.open) return; link.send({ t: 'text', s }); i.value = ''; i.blur(); };
$('#stop').onclick = () => link.send({ t: 'stop' }); for (const [id, y] of [['#yes', true], ['#no', false], ['#always', 'always']]) $(id).onclick = () => link.send({ t: 'answer', y });

// ---- the microphone of the phone, and his voice ---------------------------------------------------
const mic = { on: false, stream: null, level: 0 }; let ac = null;
/** A phone only plays sound after a touch. The touch that connects is the one. */
function bless() { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); $('#voice').play().catch(() => {}); }
addEventListener('pointerdown', () => { if (deaf) { deaf = false; $('#voice').play().catch(() => { deaf = true; }); } if (ac?.state === 'suspended') ac.resume(); }, true);
async function listen(on) {
  if (!on) { mic.on = false; mic.stream?.getTracks().forEach((t) => t.stop()); mic.stream = null; mic.ear?.disconnect(); mic.ear = null; link.mouth?.replaceTrack(null).catch(() => {}); link.send({ t: 'mic', on: false }); }
  else {
    try { if (!mic.stream?.active) mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { listen(false); say(e.name === 'NotAllowedError' ? 'This page may not use the microphone. Allow it in the settings of your browser.' : 'The microphone does not start. Another app may be using it.', 7000); return; }
    if (!link.open) return listen(false); const t = mic.stream.getAudioTracks()[0]; t.onended = () => mic.stream?.getAudioTracks()[0] === t && listen(false); await link.mouth.replaceTrack(t); mic.on = true; link.send({ t: 'mic', on: true });
    if (ac) { mic.ear?.disconnect(); mic.ear = ac.createMediaStreamSource(mic.stream); mic.an = ac.createAnalyser(); mic.an.fftSize = 512; mic.ear.connect(mic.an); }
  }
  $('#mic').setAttribute('aria-pressed', mic.on); $('#mic').setAttribute('aria-label', mic.on ? 'Microphone is on. Turn it off' : 'Talk to him'); paint();
}
$('#mic').onclick = () => listen(!mic.on);

// ---- the picture: as wide as the phone, bigger with two fingers ------------------------------------
let zoom = 1, ox = 0, oy = 0; const glass = $('#glass'), view = $('#view');
function lay() {
  const v = visualViewport, r = document.documentElement.style; r.setProperty('--high', `${v ? v.height : innerHeight}px`); r.setProperty('--top', `${v ? v.offsetTop : 0}px`); if (!live) return;
  const flat = matchMedia('(orientation: landscape) and (max-height: 560px)').matches, w = glass.clientWidth, ratio = view.videoWidth ? view.videoWidth / view.videoHeight : 16 / 9, most = (v ? v.height : innerHeight) * (document.body.classList.contains('typing') ? .5 : .54); if (!flat) r.setProperty('--glass', `${Math.round(Math.min(most, w / ratio * zoom))}px`);
  const h = glass.clientHeight, base = flat ? Math.min(w, h * ratio) : Math.min(w, most * ratio), W = base * zoom, H = W / ratio; ox = W <= w ? (w - W) / 2 : Math.min(0, Math.max(w - W, ox)); oy = H <= h ? (h - H) / 2 : Math.min(0, Math.max(h - H, oy)); Object.assign(view.style, { width: `${W}px`, height: `${H}px`, transform: `translate(${ox}px, ${oy}px)` }); if (flat) $('#words').scrollTop = 1e6;
}
view.addEventListener('resize', lay); for (const [t, n] of [[window, 'resize'], [visualViewport, 'resize'], [visualViewport, 'scroll']]) t?.addEventListener(n, lay); lay();
let nextMove = null; const push = (m) => { if (m.t !== 'm') { if (nextMove) { link.send(nextMove); nextMove = null; } return link.send(m); } if (!nextMove) requestAnimationFrame(() => { if (nextMove) link.send(nextMove); nextMove = null; }); nextMove = m; };   // no more places than the screen has pictures
new Touch({ glass, send: push, buzz: () => navigator.vibrate?.(18), spot: (x, y) => { const r = view.getBoundingClientRect(); if (!r.width) return null; const a = (x - r.left) / r.width, b = (y - r.top) / r.height; return a < 0 || a > 1 || b < 0 || b > 1 ? null : { x: +a.toFixed(5), y: +b.toFixed(5) }; },
  pinch: (k, cx, cy, dx, dy) => { const g = glass.getBoundingClientRect(), z = Math.max(1, Math.min(6, zoom * k)), r = z / zoom, x = cx - g.left, y = cy - g.top; ox = x - (x - ox - dx) * r; oy = y - (y - oy - dy) * r; zoom = z; lay(); } });

// ---- the keyboard, for the computer ------------------------------------------------------------------
const field = $('#typing'), REST = '\u200b\u200b\u200b\u200b', held = new Set(); let was = REST;
const KEYS = [['Esc', 'esc'], ['Tab', 'tab'], ['Ctrl', 'ctrl', 1], ['Alt', 'alt', 1], ['Shift', 'shift', 1], ['Win', 'win', 1], ['←', 'left'], ['↑', 'up'], ['↓', 'down'], ['→', 'right'], ['Enter', 'enter'], ['Del', 'delete'], ['Home', 'home'], ['End', 'end'], ['Page up', 'pageup'], ['Page down', 'pagedown'], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `f${i + 1}`])];
const NAMES = { left: 'Left', up: 'Up', down: 'Down', right: 'Right' };
$('#keys').append(...KEYS.map(([t, k, stays]) => { const b = el('button', { textContent: t, type: 'button' }); if (NAMES[k]) b.setAttribute('aria-label', NAMES[k]); if (stays) b.setAttribute('aria-pressed', false); b.onpointerdown = (e) => e.preventDefault(); b.onclick = () => { if (stays) { held.has(k) ? held.delete(k) : held.add(k); b.setAttribute('aria-pressed', held.has(k)); } else press(k); }; b.dataset.key = k; return b; }));
/** Ctrl, Alt, Shift and Win wait for the next key. Tapping Win twice presses it alone. */
function press(k, n = 1) { link.send({ t: 'k', k: [...held, k], n }); held.clear(); for (const b of $('#keys').querySelectorAll('[aria-pressed]')) b.setAttribute('aria-pressed', false); }
$('#keys').addEventListener('click', (e) => { const b = e.target.closest('[data-key=win]'); if (!b) return; const t = performance.now(); if (t - (b.t0 || 0) < 400) { held.clear(); b.setAttribute('aria-pressed', false); link.send({ t: 'k', k: ['win'], n: 1 }); } b.t0 = t; });
const clear = () => { field.value = was = REST; field.setSelectionRange(REST.length, REST.length); };
function typing(on) { document.body.classList.toggle('typing', on); $('#keys').hidden = !on; $('#board').setAttribute('aria-pressed', on); if (on) { clear(); field.focus({ preventScroll: true }); } else { field.blur(); held.clear(); } lay(); }
$('#board').onpointerdown = (e) => e.preventDefault(); $('#board').onclick = () => typing(!document.body.classList.contains('typing')); field.onblur = () => setTimeout(() => { if (document.activeElement !== field && document.body.classList.contains('typing')) typing(false); }, 120);
field.oninput = (e) => {
  const v = field.value, { back, add } = changes(was, v); was = v; if (back) press('backspace', back);
  for (const part of add.split(/(\n)/)) { if (part === '\n') press('enter'); else if (part) { const c = part.toLowerCase(); if (held.size && [...c].length === 1 && /^[a-z0-9;=,\-./`[\]\\' ]$/.test(c)) press(c === ' ' ? 'space' : c); else link.send({ t: 's', s: part }); } }
  if (!e.isComposing && (v.length > 60 || !v.startsWith(REST) || add.includes('\n'))) clear();
};
field.onkeydown = (e) => { const k = { Escape: 'esc', Tab: 'tab', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Delete: 'delete', Home: 'home', End: 'end', PageUp: 'pageup', PageDown: 'pagedown' }[e.key] || (/^F\d+$/.test(e.key) ? e.key.toLowerCase() : ''), mods = [e.ctrlKey && 'ctrl', e.altKey && 'alt', e.metaKey && 'win'].filter(Boolean); if (k || (mods.length && /^[a-z0-9]$/i.test(e.key) && !e.getModifierState('AltGraph'))) { e.preventDefault(); mods.forEach((m) => held.add(m)); if (e.shiftKey && k) held.add('shift'); press(k || e.key.toLowerCase()); } };   // a real keyboard on the phone

// ---- his thread: it lies still when it is quiet and moves with your voice and his ----------------------
const cvs = [...document.querySelectorAll('.thread')]; let level = 0, t0 = 0; const wave = new Uint8Array(512);
function loud() { let l = 0; const s = link.ear?.getSynchronizationSources?.()[0]?.audioLevel; if (s) l = Math.min(1, s * 3); if (mic.on && mic.an) { mic.an.getByteTimeDomainData(wave); let m = 0; for (const v of wave) m = Math.max(m, Math.abs(v - 128)); const y = Math.min(1, m / 60); $('#mic').style.setProperty('--hear', y.toFixed(2)); l = Math.max(l, y); } return l; }
function draw(t) {
  requestAnimationFrame(draw); if (document.hidden || t - t0 < 30) return; t0 = t; const cv = cvs.find((c) => c.clientWidth); if (!cv) return; const busy = ['thinking', 'working'].includes(state) && live, want = live ? Math.max(loud(), busy ? .16 : 0) : .22; level += (want - level) * (want > level ? .5 : .12);
  const d = Math.min(3, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const g = cv.getContext('2d'), c = getComputedStyle(document.body); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.strokeStyle = c.getPropertyValue('--tone'); const s = still.matches ? 0 : t / 1000;
  for (let k = 0; k < 7; k++) { g.globalAlpha = k ? .42 - k * .045 : .95; g.lineWidth = k ? 1 : 1.6; g.beginPath(); for (let x = 0; x <= w; x += 4) { const u = x / w, env = Math.sin(Math.PI * u) ** 1.4, y = h / 2 + env * level * h * .46 * Math.sin(u * (7 + k * 1.3) + s * (1.6 + k * .22) + k * .8) * (1 - k * .09) + env * k * .5 * Math.sin(s * .6 + k + u * 3); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
}
requestAnimationFrame(draw); start();
addEventListener('pagehide', () => { if (link.open) link.send({ t: 'gone' }); });
