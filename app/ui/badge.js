// The ring is made of three threads of light, like the big ones in his window. They
// lie still when it is quiet and move with every sound the microphone picks up.
// willReadFrequently: drawn by the processor and not by the graphics card. For something this small that is far cheaper, above all
// on a computer without a good graphics card, where the small ring kept more than one core busy.
const c = document.querySelector('#ring'), g = c.getContext('2d', { willReadFrequently: true }), b = document.querySelector('#open'), S = 80, R = 27, still = matchMedia('(prefers-reduced-motion: reduce)'); let st = 'idle', want = 0, lv = 0, turn = 0, ears = false, mic = false, last = performance.now();
const deaf = () => !ears || !mic, dress = () => { document.body.dataset.state = st; document.body.classList.toggle('deaf', deaf()); b.setAttribute('aria-label', deaf() ? 'Jarvis cannot hear you. Open him' : 'Open Jarvis'); };
function draw(now) {
  const dt = Math.min(.1, (now - last) / 1000), k = devicePixelRatio || 1; last = now; lv += (want - lv) * (want > lv ? .45 : .12); turn += dt * (st === 'thinking' ? 3.2 : .5 + lv * 2);
  if (c.width !== S * k) c.width = c.height = S * k; g.setTransform(k, 0, 0, k, S * k / 2, S * k / 2); g.clearRect(-S, -S, S * 2, S * 2); const tone = getComputedStyle(document.body).getPropertyValue('--tone'); g.strokeStyle = tone; g.lineCap = 'round';
  if (deaf()) { g.globalAlpha = .8; g.lineWidth = 1.6; g.setLineDash([2, 6.2]); g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.setLineDash([]); return; }
  const busy = st === 'thinking' ? 2.2 : st === 'working' ? 1.4 : 0, open = st === 'idle' ? 0 : 1, t = still.matches ? 0 : now / 1000;
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = (st === 'idle' ? .5 : .85) - i * .16 + lv * .3; g.lineWidth = 1.4 + open * .5 + lv * .5; g.beginPath();
    for (let a = 0; a <= 120; a++) { const q = a / 120 * Math.PI * 2, r = R + Math.sin(q * 3 + turn * 2 + i * 2.1) * (.5 + busy + lv * 1.8) + Math.sin(q * (5 + i) - t * 5 + i * 1.3) * lv * 2.3 + Math.sin(q * 2 - turn + i * 1.7) * (.4 + lv); a ? g.lineTo(Math.cos(q) * r, Math.sin(q) * r) : g.moveTo(Math.cos(q) * r, Math.sin(q) * r); }
    g.closePath(); g.stroke();
  }
}
// Drawn often while something happens, and rarely while all is quiet, so it costs next to nothing.
let n = 0; setInterval(() => { if (document.hidden) return; if (st === 'idle' && want < .02 && lv < .02 && ++n % 4) return; draw(performance.now()); }, 45);
him.on((m) => { if (m.t === 'state') { st = m.state === 'off' ? 'idle' : m.state; dress(); } else if (m.t === 'level') want = m.v; else if (m.t === 'ready') { ears = m.ready.ears; dress(); } else if (m.t === 'mic') { mic = m.ok; dress(); } else if (m.t === 'all') document.body.classList.toggle('all', m.on); else if (m.t === 'sees') document.body.classList.toggle('sees', m.on); });
him.ask('hello').then((v) => { st = v.state === 'off' ? 'idle' : v.state; ears = v.ready.ears; mic = v.mic?.ok ?? false; document.body.classList.toggle('sees', !!v.sees); document.body.classList.toggle('all', v.settings?.control === 'all'); dress(); draw(performance.now()); }); dress();

let from = null, moved = false;
b.onpointerdown = (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); from = [e.screenX, e.screenY]; moved = false; };
b.onpointermove = (e) => { if (!from) return; if (!moved && Math.hypot(e.screenX - from[0], e.screenY - from[1]) > 4) { moved = true; him.ask('badge', 'hold'); } if (moved) him.ask('badge', 'move'); };
b.onpointerup = () => { if (!from) return; from = null; him.ask('badge', moved ? 'drop' : 'open', moved); }; b.onpointercancel = () => { from = null; him.ask('badge', 'drop', moved); };
b.oncontextmenu = (e) => { e.preventDefault(); him.ask('badge', 'menu'); }; b.onpointerenter = () => him.ask('badge', 'hint', true); b.onpointerleave = () => him.ask('badge', 'hint', false);
