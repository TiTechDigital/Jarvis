// What stands beside the badge: your words while you speak, then what he does or says.
const $ = (s) => document.querySelector(s), b = $('#b'), s = $('#s'), x = $('#x'), q = $('#q'); let st = 'idle', wake = 'Jarvis', reply = 0, off = 0, shut = 0, hint = false, hot = false, ears = false, mic = { ok: false, why: '' }, was = '';
function show(text, kind = '', stop = false, ms = 0) { if (!text) return; clearTimeout(off); clearTimeout(shut); const ask = kind === 'ask', touch = stop || ask; s.textContent = text; b.className = `on ${kind}`; x.hidden = !stop; q.hidden = !ask; if (touch !== hot) him.ask('badge', 'touch', hot = touch); const r = b.getBoundingClientRect(); him.ask('badge', 'say', { w: r.width, h: r.height }); was = kind; if (ms) off = setTimeout(hide, ms); }
function hide() { clearTimeout(off); if (hot) him.ask('badge', 'touch', hot = false); clearTimeout(shut); shut = setTimeout(() => him.ask('badge', 'say', false), 60); was = ''; }
const resting = () => !ears ? 'He is still waking up' : mic.ok ? `I can hear you. Say “${wake}”` : mic.why || 'I cannot hear you. Open me to choose a microphone';
him.on((m) => {
  switch (m.t) {
    case 'state': { const old = st; st = m.state; if (st === 'listening' && old !== 'listening') show('I am listening', 'soft'); else if (st === 'asking') $('#always').hidden = !m.auto, show(m.what ? `${m.by ? m.by + ': ' : ''}${m.what}?` : 'I need your answer', 'ask'); else if (st === 'stopped') show('Stopped', 'soft', false, 1200); else if (st === 'idle' || st === 'off') { if (was) { clearTimeout(off); off = setTimeout(hide, was === 'reply' ? 2600 : 900); } } break; }
    case 'heard': case 'you': show(m.text, m.live ? 'you live' : 'you'); break;
    case 'answered': hide(); break;
    case 'step': if (m.state === 'run' && st !== 'asking') show(m.label, 'step', true); break;
    case 'reply': { const t = (m.id === reply ? s.dataset.all || '' : '') + m.delta; reply = m.id; s.dataset.all = t; show(t.replace(/\*\*|^#+ /gm, '').replace(/\s+/g, ' ').trim(), 'reply'); break; }
    case 'ready': ears = m.ready.ears; break; case 'mic': { const lost = mic.ok && !m.ok; mic = m; if (lost) show(resting(), 'soft', false, 7000); break; }
    case 'eyes': if (m.do === 'did') show(m.text, 'soft', false, 2600); break; case 'hint': hint = m.on; if (hint && !was) show(resting(), 'hint soft'); else if (!hint && was.startsWith('hint')) hide(); break;
    case 'settings': wake = m.view.settings.wake; break;
  }
});
x.onclick = () => him.ask('stop'); $('#yes').onclick = () => him.ask('answer', true); $('#no').onclick = () => him.ask('answer', false); $('#always').onclick = () => him.ask('answer', 'always'); him.ask('hello').then((v) => { wake = v.settings.wake; ears = v.ready.ears; mic = v.mic || mic; });
