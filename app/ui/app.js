import { Threads } from './threads.js'; import { Sound } from './sound.js'; import { intro } from './intro.js'; import { awaken } from './awaken.js';
const $ = (s, r = document) => r.querySelector(s), all = (s, r = document) => [...r.querySelectorAll(s)], el = (t, x = {}, ...k) => { const e = document.createElement(t); Object.assign(e, x); e.append(...k); return e; };
const hour = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 && h < 22 ? 'evening' : 'night'; };
document.body.dataset.hour = hour(); const threads = new Threads($('#threads')); threads.birth = threads.open = 0; let V = null, st = 'idle', shownId = 0, mic = { ok: false }, link = {}, timers = [];
const TONES = { listening: 'green', working: 'yellow', asking: 'violet', stopped: 'red' };
const sound = new Sound({ onLevel: (l) => { threads.level = l; $('#mic').style.setProperty('--hear', st === 'listening' ? l.toFixed(2) : 0); }, onSpoken: (id) => him.ask('spoken', id), onWord: () => {}, onClip: () => pose(), onMic: (m) => { mic = m; $('#mic').classList.toggle('deaf', !m.ok); $('#o-mic-msg').textContent = m.ok ? '' : m.why; paint(); fillMics(); } });
threads.before = () => { if (sound.clipping || st === 'speaking' || st === 'asking') threads.spec.set(sound.voiceLevels()); else if (threads.spec[1] > .001) threads.spec.forEach((v, i, a) => { a[i] = v * .86; }); }; threads.run();
setInterval(() => { if (document.body.dataset.hour !== hour()) { document.body.dataset.hour = hour(); threads.dye(); } }, 60000);
addEventListener('pointermove', (e) => { threads.lookWant = [(e.clientX / innerWidth - .5) * .9, (.5 - e.clientY / innerHeight) * .7]; });

// ---- what is on stage: the intro, setting up, or home -------------------------
let scene = 'dark', skip = null, at = 1; const talking = () => !!($('#you').textContent || $('#reply').textContent);
const pose = () => sound.clipping ? threads.set('speaking') : threads.set(st, TONES[st]);
const settle = () => { document.body.classList.toggle('talking', talking()); if (scene === 'home') threads.place(talking() ? .46 : .24, talking() ? .72 : 1); if (scene === 'setup') threads.place(...(at === 1 ? [.42, .84] : at === 3 || innerHeight < 700 ? [.7, .34] : [.6, .5])); }; addEventListener('resize', () => settle());
function stage(name) { scene = document.body.dataset.scene = name; $('#setup').hidden = name !== 'setup'; for (const e of [$('#home'), $('footer')]) e.inert = name !== 'home'; if (name === 'intro') threads.place(0, 1.05); settle(); }
/** spark: before setting up. full: the awakening, with his voice and your name. short: every day. */
async function play(kind) {
  const ac = skip = new AbortController(), h = hour(), part = h === 'night' ? 'evening' : h, s = V.settings, live = {}; stage('intro'); $('#skip').hidden = false; await document.fonts.load('640 40px "Mona Sans"').catch(() => {});
  if (kind === 'full') { sound.onLine = (m) => { const b = sound.out().createBuffer(1, m.samples.length, m.rate); b.copyToChannel(m.samples, 0); live[m.key] = b; }; him.ask('intro-lines', part); }
  const mind = NAMES[V.active] && V.brains[V.active]?.ready, own = s.wake.trim().toLowerCase() === 'jarvis';
  const under = () => { threads.rest = false; threads.settle(); };
  try {
    if (threads.still) throw new Error('less movement'); threads.rest = true;
    // What he says he has is what he has.
    await awaken({ kind, box: $('#wake'), sound, word: s.wake, live, signal: ac.signal, under, lines: s.voice, greeting: part,
      tags: [['Voice', V.parts.voice ? `${voiceName(s.voice)} is ready` : 'Not downloaded yet'], ['Hearing', V.parts.ears ? 'Stays on this computer' : 'Not downloaded yet'], ['Memory', V.vault ? 'Your Obsidian vault is open' : 'Your notes are open'], ['Mind', mind ? `${NAMES[V.active]} is connected` : 'His own brain is awake']],
      hint: V.parts.ears ? `Say “${s.wake}”` : '', skipLines: [...own ? [] : ['c']], silent: complete() && mind ? [] : ['d'] });
  } catch (e) { console.warn('intro:', e.message); under(); $('#wake').hidden = true; if (!ac.signal.aborted) { threads.birth = threads.open = 0; await intro({ threads, sound, long: kind !== 'short', signal: ac.signal, name: s.wake, line: `hello-${part}` }); } }
  finally { threads.rest = false; sound.onLine = null; skip = null; $('#skip').hidden = true; }
}
const voiceName = (id) => VOICES.flat().find((v) => v[0] === id)?.[1] || 'My voice';
/** The full awakening, once, as soon as his voice and hearing are here and you are not in the middle of something. */
async function firstWake() { if (V.settings.awake || !V.settings.intro || skip) return false; await play('full'); await save({ awake: true }); return true; }
function wakeWhenReady() { clearTimeout(wakeWhenReady.t); if (V.settings.awake || !complete() || scene !== 'home') return; const free = st === 'idle' && !document.hidden && !$('#text').value && !$('dialog[open]') && performance.now() - touched > 4000; if (!free) { wakeWhenReady.t = setTimeout(wakeWhenReady, 1500); return; } firstWake().then((did) => { if (did) { stage('home'); paint(); } }); }
let touched = 0; for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { touched = performance.now(); }, true);
$('#skip').onclick = () => skip?.abort(); addEventListener('keydown', (e) => { if (skip && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); skip.abort(); } }, true);
async function setUp() { await play('spark'); $('#s-name').value = V.settings.userName; $('#s-city').value = V.settings.city; stage('setup'); page(1); }

// ---- his voices: each has a recorded sample, so you hear it before any download --
const VOICES = [
  ['', [107, 'Robert', 'American man'], [3, 'Heart', 'American woman']],
  ['American men', [106, 'James'], [109, 'Oliver'], [16, 'Michael'], [14, 'Fenrir'], [18, 'Puck'], [17, 'Onyx']],
  ['British men', [5, 'Arthur'], [1, 'Edward'], [27, 'Lewis'], [26, 'George'], [24, 'Daniel'], [25, 'Fable']],
  ['Women', [100, 'Sarah'], [104, 'Grace'], [2, 'Bella'], [21, 'Emma', 'British']],
];
function voiceButton([id, name, what]) {
  const b = el('button', { type: 'button', onclick: () => { sound.clip(id + '-sample'); if (V.settings.voice !== id) save({ voice: id }); } }, el('b', { textContent: name }), ...what ? [el('span', { textContent: what })] : []);
  b.setAttribute('role', 'radio'); b.dataset.voice = id; return b;
}
function paintVoices() {
  for (const box of all('[data-voices]')) if (!box.children.length) box.append(...VOICES.map(([group, ...list]) => group ? el('div', { className: 'more' }, el('p', { textContent: group }), el('div', {}, ...list.map(voiceButton))) : el('div', { className: 'best' }, ...list.map((v) => { const b = voiceButton(v); b.append(el('em', { textContent: 'Recommended' })); return b; }))));
  for (const box of all('[data-voices]')) { const l = all('button', box), on = l.find((b) => +b.dataset.voice === V.settings.voice); l.forEach((b) => { b.setAttribute('aria-checked', b === on); b.tabIndex = b === (on || l[0]) ? 0 : -1; }); }
}
all('[data-voices]').forEach((box) => { box.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = all('button', box), n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.focus(); n.click(); }; });
addEventListener('message', (e) => { if (e.data === 'voice-port') sound.attach(e.ports[0]); });

function paint() {
  if (!V) return; document.body.dataset.state = st; pose(); const w = V.settings.wake;
  const wait = !V.parts.ears ? 'Type to me for now. I can listen once my hearing is downloaded' : !V.ready.ears ? 'Waking up, a few seconds' : !mic.ok ? 'I cannot hear you: ' + (mic.why || 'starting the microphone') : `Say “${w}”`;
  say({ idle: wait, off: wait, listening: 'I am listening', thinking: 'Thinking', speaking: 'Speaking', working: 'Working on your computer', asking: 'I need your answer', stopped: 'Stopped' }[st]); $('#text').placeholder = V.ready.ears && mic.ok ? `Say “${w}”, or type here` : 'Type what you want'; all('.wake').forEach((e) => { e.textContent = w; }); settle();
}
const say = (t) => { $('#now').textContent = t; $('#now').classList.toggle('long', t.length > 34); };
const NAMES = { claude: 'Claude', chatgpt: 'ChatGPT', muse: 'Muse' }, ABOUT = { claude: 'Main brain, and does the coding. Uses your Claude plan, Pro or higher.', chatgpt: 'Uses your ChatGPT plan.', muse: 'Needs a Muse Code plan from Meta, which is separate from the Muse app.' };
function paintBrains() {
  $('#brains').replaceChildren(...Object.keys(NAMES).filter((b) => V.brains[b]?.ready || b === 'claude').map((b) => { const r = V.brains[b]?.ready, e = el('button', { textContent: NAMES[b], className: r ? '' : 'off' }); e.setAttribute('aria-pressed', !!r && V.active === b); e.onclick = () => r ? him.ask('save', { brain: b }).then(take) : openSettings('brains'); return e; }));
  for (const box of all('[data-links]')) box.replaceChildren(...Object.keys(NAMES).map((b) => {
    const s = V.brains[b] || {}, l = link[b], busy = l && !['done', 'fail'].includes(l.stage), d = el('div', { className: s.ready ? 'ok' : '' }), say = s.ready ? 'Connected' + (/@/.test(s.who || '') ? ' as ' + s.who : '') : busy ? { download: `Downloading ${NAMES[b]}'s own connector`, unpack: 'Unpacking', browser: 'Finish signing in on the page that opened in your browser', terminal: 'Finish in the window that opened: let it install, then choose to sign in with your browser' }[l.stage] || 'Working' : ABOUT[b];
    const btn = el('button', { className: busy ? 'no' : 'yes', textContent: busy ? 'Cancel' : 'Connect' }); btn.onclick = () => { if (busy) { him.ask('connect-cancel'); return; } link[b] = { stage: 'download' }; paintBrains(); him.ask('connect', b); };
    d.append(el('div', { className: 'row' }, el('div', {}, el('b', { textContent: NAMES[b] }), el('span', { textContent: say })), ...(s.ready ? [] : [btn]))); if (busy && l.stage === 'download') d.append(el('progress', { max: 1, ...(l.total ? { value: l.done / l.total } : {}) }));
    if (busy && b === 'claude' && l.stage === 'browser') { const i = el('input', { placeholder: 'If the page shows a code, paste it here', value: l.code || '' }), f = el('form', {}, i, el('button', { className: 'yes', textContent: 'Send' })); i.oninput = () => { l.code = i.value; }; f.onsubmit = (e) => { e.preventDefault(); if (i.value.trim()) him.ask('connect-code', i.value); }; d.append(f); }
    if (l?.stage === 'fail') d.append(el('p', { className: 'msg', textContent: l.msg })); return d;
  }));
}
function take(v) { V = v; st = st === 'idle' ? v.state : st; paint(); paintBrains(); paintSettings(); paintFetch(); }

const jobs = new Map(); function paintJobs() { $('#jobs').replaceChildren(...[...jobs.values()].map((j) => { const li = el('li', { className: j.running ? '' : j.ok ? 'over' : 'bad' }, el('b', { textContent: j.project }), el('span', { textContent: j.running ? j.step : j.ok ? 'Finished' : 'Stopped' }), el('span', { textContent: j.files.length ? `${j.files.length} file${j.files.length > 1 ? 's' : ''} so far, ${j.minutes} min` : '' })); if (!j.running) { const b = el('button', { className: 'plain', textContent: 'Open the folder' }); b.onclick = () => him.ask('folder', j.folder); li.append(b); } return li; })); }
setInterval(() => { $('#timers').replaceChildren(...timers.map((t) => { const s = Math.max(0, Math.round((t.at - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return el('li', {}, el('span', { textContent: t.label || 'Timer' }), el('b', { textContent: `${h ? h + ':' : ''}${h ? String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}` })); })); }, 500);
const gauge = (id, v, hot) => { $(id + ' i').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; $(id).classList.toggle('hot', hot); $(id).title = Math.round(v * 100) + '%'; };
const steps = new Map(); let clearSteps = false, over = 0;
him.on((m) => {
  switch (m.t) {
    case 'state': st = m.state; if (skip && !['idle', 'speaking'].includes(st)) skip.abort(); if (st === 'asking') { $('#ask-what').textContent = m.what; $('#ask-by').textContent = m.by || ''; if ($('#ask').hidden) sound.chime('ask'); } $('#ask').hidden = st !== 'asking'; if (['working', 'thinking', 'asking'].includes(st)) $('#card').hidden = $('#card').hidden || clearSteps; paint(); break;
    case 'heard': $('#you').textContent = m.text; settle(); break; case 'duck': sound.duck(m.on); break;
    case 'overheard': if (st === 'idle') { clearTimeout(over); say(`I heard “${m.text.slice(0, 60)}”, but not my name`); over = setTimeout(paint, 4500); } break; case 'mic-low': say('You sound very quiet. Turn the microphone up, or choose another in settings'); clearTimeout(over); over = setTimeout(paint, 9000); break;
    case 'teach': all('#o-teach-msg, #s-teach-msg').forEach((e) => { e.textContent = m.done ? (m.ok ? 'Learned.' : 'Nothing heard.') : m.left === 3 ? `Say "${V.settings.wake}", three times, with a pause between` : `Heard you. ${m.left} more`; }); break;
    case 'mind': $('#own').textContent = `${m.how === 'learned' ? 'Learned from you' : 'His own brain'}, ${m.ms} ms`; break; case 'learned': $('#own').textContent = 'Learned. Next time he does this by himself'; break;
    case 'you': $('#you').textContent = m.text; $('#own').textContent = ''; $('#reply').textContent = ''; shownId = 0; clearSteps = true; settle(); break;
    case 'reply': if (m.id !== shownId) { shownId = m.id; $('#reply').textContent = ''; } $('#reply').textContent = ($('#reply').textContent + m.delta).replace(/\*\*|^#+ /gm, '').replace(/\n{2,}/g, '\n'); $('#talk').scrollTop = 1e6; settle(); break;
    case 'step': { if (clearSteps) { steps.clear(); $('#steps').replaceChildren(); $('#card').hidden = true; clearSteps = false; } let li = steps.get(m.id); if (!li) { li = el('li', { textContent: m.label }); steps.set(m.id, li); $('#steps').append(li); } li.className = m.state; $('#side').scrollTop = 1e6; break; }
    case 'card': $('#card-title').textContent = m.title; $('#card-text').textContent = m.text; $('#card').hidden = false; $('#side').scrollTop = 0; clearSteps = false; break;
    case 'show-number': if (scene === 'home') threads.show(m.value + (m.kind === 'battery' ? '%' : ''), 5600, m.level); break;
    case 'chime': sound.chime(m.kind); break; case 'hush': sound.quiet(); sound.hush(); break; case 'plain-voice': sound.plain(m); break;
    case 'pulse': gauge('#g-cpu', m.cpu, m.cpu > .88); gauge('#g-mem', m.mem, m.mem > .9); $('#g-bat-box').hidden = !m.battery; if (m.battery) gauge('#g-bat', m.battery.level / 100, m.battery.level < 16 && !m.battery.charging); break;
    case 'ready': V.ready = m.ready; V.parts = m.parts; paint(); paintFetch(); break; case 'timers': timers = m.list; break; case 'job': jobs.delete(m.job.project); jobs.set(m.job.project, m.job); paintJobs(); break;
    case 'brains': V.brains = m.info; V.active = m.active; V.settings.brain = m.chosen; paintBrains(); break; case 'connect': link[m.brain] = { ...link[m.brain], ...m }; paintBrains(); break;
    case 'part': part(m); break; case 'open': openSettings('brains'); break; case 'settings': take(m.view); break; case 'mic-again': sound.mic(V.settings.mic); break; case 'camera': camera().then((r) => him.ask('camera', r)); break; case 'note': $('#reply').textContent = m.text; settle(); break;
    case 'fault': if (m.what === 'control') $('#reply').textContent = 'I cannot control this computer yet. ' + m.msg; settle(); break;
  }
});
async function camera() {
  let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 } } }); const v = el('video', { srcObject: s, muted: true }); await v.play(); await new Promise((k) => setTimeout(k, 900)); const c = el('canvas', { width: Math.min(1024, v.videoWidth) }); c.height = c.width * v.videoHeight / v.videoWidth; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', .8); $('#seen').src = u; $('#seen').hidden = false; setTimeout(() => { $('#seen').hidden = true; }, 9000); return { jpeg: u.split(',')[1] }; }
  catch (e) { return { why: e.name === 'NotFoundError' ? 'There is no camera on this computer.' : e.name === 'NotAllowedError' ? 'The camera is blocked in the privacy settings of the system.' : 'The camera would not start. Another program may be using it.' }; } finally { s?.getTracks().forEach((t) => t.stop()); }
}
// The one big download. It goes on while you answer the other questions.
const got = { on: false, stage: '', part: '', done: 0, total: 1, msg: '' }, complete = () => V.parts.voice && V.parts.ears;
function part(m) { if (m.stage === 'fail') { got.on = false; got.msg = m.msg; } else if (m.stage === 'done') { V.parts = m.parts; if (complete()) got.on = false; } else Object.assign(got, { on: true, msg: '', part: m.part, stage: m.stage }, m.stage === 'download' ? { done: m.done, total: m.total } : { done: 1, total: 1 }); paintFetch(); if (m.stage === 'done') { paint(); wakeWhenReady(); } }
const lacking = (both, voice, ears) => !V.parts.voice && !V.parts.ears ? both : V.parts.ears ? voice : ears;   // what is still to be downloaded
function fetchParts() { Object.assign(got, { on: true, msg: '', stage: '' }); paintFetch(); him.ask('get-parts'); }
function paintFetch() {
  if (!V) return; const mb = (n) => Math.round(n / 1e6), what = got.part === 'ears' ? 'my hearing' : 'my voice', at = got.stage ? got.done / got.total : 0;
  for (const f of all('.fetch')) { const home = !!f.closest('#side, #settings'), b = $('button', f); f.hidden = complete() || !(got.on || got.msg || (home && V.settings.setupDone)); $('i', f).hidden = !got.on; $('i', f).style.setProperty('--p', (at * 100).toFixed(1) + '%');
    $('p', f).textContent = got.on ? got.stage === 'unpack' ? `Unpacking ${what}, this takes a minute or two` : got.stage ? `Downloading ${what}, ${mb(got.done)} of ${mb(got.total)} MB` : 'Starting the download' : got.msg || `${lacking('My voice and hearing are', 'This voice is', 'My hearing is')} not on this computer yet. It is one download of ${mb(V.parts.bytes)} MB.${!V.parts.voice && V.ready.voice ? ' Until then I speak with another one.' : ''}`; b.hidden = got.on; b.textContent = got.msg ? 'Try again' : 'Download'; b.onclick = fetchParts; }
  if (scene === 'setup') paintRail();
}
async function fillMics() { const l = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications'); $('#o-mic').replaceChildren(el('option', { value: '', textContent: 'The system default' }), ...l.filter((d) => d.deviceId !== 'default').map((d) => el('option', { value: d.deviceId, textContent: d.label || 'Microphone' }))); $('#o-mic').value = V?.settings.mic || ''; }
const openSettings = (tab) => { if (scene !== 'home' || $('#settings').open) return; pane(typeof tab === 'string' ? tab : 'voice'); $('#settings').showModal(); }, save = (p) => him.ask('save', p).then(take);
function pane(n) { all('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== n; }); all('[data-tab]').forEach((t) => { const on = t.dataset.tab === n; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; }); $('.panes').scrollTop = 0; if (n === 'learned') paintLearned(); }
all('[data-tab]').forEach((t, i, l) => { t.onclick = () => pane(t.dataset.tab); t.onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = l[(i + d + l.length) % l.length]; n.focus(); n.click(); }; });
// ---- what he learned from you ---------------------------------------------------
async function paintLearned(v) {
  v ||= await him.ask('learned'); $('#o-mind').textContent = v.ready ? 'A small neural network of his own runs on this computer. It understands simple requests at once, without the internet. The big brain only gets what he is not sure about.' : 'His own brain is not running, so every request goes to the big brain.';
  $('#o-learned').replaceChildren(...v.list.map((x) => { const b = el('button', { className: 'quiet', textContent: 'Forget' }); b.setAttribute('aria-label', `Forget “${x.said}”`); b.onclick = () => him.ask('unlearn', x.said).then(paintLearned); return el('li', {}, el('div', {}, el('b', { textContent: `“${x.said}”` }), el('span', { textContent: x.does.replace(/^./, (c) => c.toUpperCase()) }), el('small', { textContent: (x.from === 'you' ? 'You taught him this' : 'He learned this by watching') + (x.used ? `, used ${x.used === 1 ? 'once' : x.used + ' times'}` : '') })), b); }), ...(v.list.length ? [] : [el('li', { className: 'none', textContent: 'Nothing yet. Teach him above, or just say: when I say movie night, open Netflix.' })]));
  const f = $('#o-forget'); f.hidden = !v.list.length; f.textContent = 'Forget everything'; delete f.dataset.sure;
}
$('#o-forget').onclick = (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really forget everything?'; return; } him.ask('unlearn').then(paintLearned); };
$('#o-phrase').onsubmit = async (e) => { e.preventDefault(); const say = $('#o-phrase-say').value.trim(), what = $('#o-phrase-do').value.trim(); if (!say || !what) return; const r = await him.ask('teach-phrase', say, what); $('#o-phrase-msg').textContent = r.ok ? '' : r.msg; if (r.ok) { e.target.reset(); $('#o-phrase-say').focus(); } paintLearned(r); };
$('#o-learn').onchange = (e) => save({ learn: e.target.checked });
function paintSettings() { const s = V.settings, set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; }; set('#o-name', s.userName); set('#o-city', s.city); set('#o-wake', s.wake); paintVoices(); set('#o-speed', s.speed); set('#o-patience', s.patience); set('#o-pace', s.pace); set('#o-words', s.words); $('#o-interrupt').checked = s.interrupt; $('#o-follow').checked = s.followUp; all('.o-plan').forEach((e) => { e.checked = !!s.planOnly; }); $('#o-history').checked = s.history; $('#o-auto').checked = s.autostart; $('#o-intro').checked = s.intro; $('#o-learn').checked = s.learn && s.history; $('#o-learn').disabled = !s.history; all('[name=control]').forEach((r) => { r.checked = r.value === s.control; }); const where = V.vault ? `In your Obsidian vault "${V.vault}", folder Jarvis` : s.notesDir; $('#o-notes').textContent = where; $('#s-notes').textContent = V.vault ? `I found your Obsidian vault "${V.vault}". My notes and our history go in a Jarvis folder inside it.` : 'I keep our history as notes in your Documents folder. Obsidian can open them.'; $('#o-about').textContent = `Version ${V.version} on ${V.system}`;
  $('#o-services').replaceChildren(...s.services.map((x, i) => { const c = el('input', { type: 'checkbox', checked: x.on }); c.onchange = () => { s.services[i].on = c.checked; save({ services: s.services }); }; return el('label', { className: 'check' }, c, x.name); })); $('#s-size').textContent = complete() ? 'My voice and hearing are on this computer. No recording ever leaves it.' : `${lacking('My voice and hearing come', 'This voice comes', 'My hearing comes')} as one download of ${Math.round(V.parts.bytes / 1e6)} MB. It carries on while you finish setting up. After that I listen and speak on this computer, and no recording ever leaves it.`; }
for (const [id, k, f] of [['#o-name', 'userName'], ['#o-city', 'city'], ['#o-wake', 'wake'], ['#o-speed', 'speed', Number], ['#o-patience', 'patience', Number], ['#o-pace', 'pace'], ['#o-words', 'words']]) $(id).onchange = (e) => save({ [k]: f ? f(e.target.value) : e.target.value.trim() });
all('.o-plan').forEach((e) => { e.onchange = () => save({ planOnly: e.checked }); }); $('#o-follow').onchange = (e) => save({ followUp: e.target.checked }); $('#o-interrupt').onchange = (e) => save({ interrupt: e.target.checked }); all('#o-teach, #s-teach').forEach((b) => { b.onclick = () => him.ask('teach'); }); $('#o-history').onchange = (e) => save({ history: e.target.checked }); $('#o-auto').onchange = (e) => save({ autostart: e.target.checked }); $('#o-intro').onchange = (e) => save({ intro: e.target.checked }); $('#o-watch').onclick = async () => { $('#settings').close(); await play('full'); stage('home'); paint(); }; $('#o-again').onclick = () => { $('#settings').close(); setUp(); }; all('[name=control]').forEach((r) => { r.onchange = () => save({ control: r.value }); }); $('#o-mic').onchange = (e) => { save({ mic: e.target.value }); sound.mic(e.target.value); };
$('#o-try').onclick = () => { if (!V.parts.voice) return sound.clip(V.settings.voice + '-sample'); sound.quiet(); him.ask('try-voice'); }; $('#o-notes-open').onclick = () => him.ask('notes-open'); $('#o-notes-pick').onclick = () => him.ask('notes-pick').then(take); $('#o-log').onclick = () => him.ask('log-open'); $('#open-settings').onclick = () => openSettings(); $('#close-settings').onclick = () => $('#settings').close();
$('#o-add').onsubmit = (e) => { e.preventDefault(); const n = $('#o-add-name').value.trim(); let u = $('#o-add-url').value.trim(); if (!n || !u) return; if (!/^https?:/.test(u)) u = 'https://' + u; save({ services: [...V.settings.services, { name: n, home: u, search: '', on: true }] }); e.target.reset(); };
$('#form').onsubmit = (e) => { e.preventDefault(); const t = $('#text').value.trim(); if (t) him.ask('text', t); $('#text').value = ''; }; $('#mic').onclick = () => { sound.out(); if (!mic.ok) sound.mic(V.settings.mic); him.ask('listen'); }; $('#stop').onclick = () => him.ask('stop'); $('#yes').onclick = () => him.ask('answer', true); $('#no').onclick = () => him.ask('answer', false); $('#card-close').onclick = () => { $('#card').hidden = true; }; all('[data-win]').forEach((b) => { b.onclick = () => him.ask('window', b.dataset.win); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && scene === 'home' && !$('dialog[open]')) him.ask('stop'); });
// ---- setting up -----------------------------------------------------------------
const LINE = { 1: () => 'name', 2: () => V.settings.voice === 107 ? 'voice' : V.settings.voice + '-sample', 3: () => V.settings.voice + '-brain', 4: () => V.settings.voice + '-ready' };
function page(n) { at = n; settle(); $('#setup').dataset.at = n; all('#setup [data-page]').forEach((s) => { s.hidden = +s.dataset.page !== n; }); $('.pages').scrollTop = 0; paintRail(); spellName(); sound.clip(LINE[n]()); $(n === 1 ? '#s-name' : n === 2 ? '#setup [aria-checked=true]' : '#s-next')?.focus(); }
function paintRail() { all('#bar i').forEach((i, k) => i.classList.toggle('on', k < at)); $('#s-step').textContent = `Step ${at} of 4`; $('#s-back').hidden = at === 1; const ask = at === 2 && !complete() && !got.on; $('#s-later').hidden = !ask; $('#s-next').textContent = ask ? 'Download and continue' : at === 4 ? 'Begin' : 'Continue'; }
/** His threads spell your name while you type it. */
function spellName() { const n = $('#s-name').value.trim(); if (at === 1 && n) threads.show(n, 1e9); else threads.hide(); }
$('#s-name').oninput = spellName; $('#s-back').onclick = () => page(at - 1); $('#s-later').onclick = () => page(3);
$('#s-next').onclick = async () => { if (at === 1) await save({ userName: $('#s-name').value.trim(), city: $('#s-city').value.trim() }); if (at === 2 && !complete() && !got.on) fetchParts(); if (at < 4) return page(at + 1); sound.quiet(); threads.hide(); await save({ setupDone: true, awake: false }); if (!got.on) await firstWake(); stage('home'); paint(); };
all('#s-name, #s-city').forEach((i) => { i.onkeydown = (e) => { if (e.key === 'Enter') i.id === 's-name' && !$('#s-city').value ? $('#s-city').focus() : $('#s-next').click(); }; });

him.ask('hello').then(async (v) => {
  take(v); for (const j of v.jobs) jobs.set(j.project, j); paintJobs(); sound.mic(v.settings.mic);
  if (!v.settings.setupDone) return setUp(); if (v.fresh && v.settings.intro) { if (complete() && !v.settings.awake) await firstWake(); else await play('short'); } else threads.settle(); stage('home'); paint();
});
