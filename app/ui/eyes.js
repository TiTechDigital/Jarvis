// His eyes, in the window. First the ceremony: he asks for one ability after the other, builds it in light while its file is
// really being fetched, and calls it online only when it has really seen you. After that the quiet daily part: looking now and then,
// and telling the main program in words what he sees. Pictures stay in here.
import { hologram } from './hologram.js'; import { Dress } from './dress.js'; import { fetchSuit } from './suit.js'; import { Seen } from './seen.js'; import { Sight } from './sight.js';
import { Signs, Presence, Things, HandMouse, hand, posture, called, row, single, frame, apart } from './reading.js';
export const KINDS = ['face', 'body', 'move', 'hands', 'things', 'mouse'];
export const SHORT = { face: 'Face', body: 'Body', move: 'Movement', hands: 'Gestures', things: 'Objects', mouse: 'Hand mouse' };
export const FULL = { face: 'face detection', body: 'body tracking', move: 'movement detection', hands: 'gesture recognition', things: 'object detection', mouse: 'the hand mouse' };
export const DOES = {
  face: 'I notice when you are here, and greet you when you come back.', body: 'I can tell whether you sit or stand, and how many people are here.', move: 'I notice when something moves, and can keep watch while you are away.',
  hands: 'An open hand stops me. A thumb up means yes, a thumb down means no.', things: 'Hold something up and ask me what it is.', mouse: 'Point to move, pinch to click. Your real mouse keeps working.',
};
/** Everything he says. */
export const WORDS = {
  open: ['I can hear you, and I can help you.', 'Now I would like to see you.', 'My eyes work on this computer. No picture is saved or sent.'],
  ask: (k) => k === 'mouse' ? 'One last thing. Do you want to use your hand as the mouse?' : `Do you want to activate ${FULL[k]}?`,
  build: (k) => `Implementing ${FULL[k]}.`, online: (k) => k === 'mouse' ? 'Your hand is the mouse now. Make a fist to let go.' : `${FULL[k].replace(/^./, (c) => c.toUpperCase())} is online.`, anyway: (k) => `${FULL[k].replace(/^./, (c) => c.toUpperCase())} is on.`,
  try: { face: 'Look at me.', body: 'Sit back a little, so I can see your shoulders.', move: 'Hold still for a moment.', move2: 'Now move.', hands: 'Show me an open hand.', hands2: 'Now a thumb up.', things: 'Hold something up. Your phone, or a cup.', mouse: 'Move your hand to the light, and pinch.' },
  face: (n) => `There you are${n ? ', ' + n : ''}.`, body: { sitting: 'I see you sitting.', standing: 'I see you standing.', '': 'I have you.' }, things: (t) => `That is ${t}.`,
  help: { face: 'I cannot find your face yet. A little more light may help.', body: 'I cannot see your shoulders yet. Move back a little.', move: 'I see no movement yet. Wave at me.', hands: 'I cannot read your hand yet. Hold it up, with the palm to the camera.', things: 'I do not know this one yet. Try your phone, a cup or a bottle.', mouse: 'I have lost your hand. Hold it up where I can see it.' },
  done: 'That is everything. I can see you now. Say “close your eyes” whenever you want the camera off.', some: 'I can see you now. Say “close your eyes” whenever you want the camera off.', none: 'Very well. You can ask me any time: open your eyes.',
};
const DOTS = { face: 'eye', things: 'things' }, POSE = { eye: [.5, .32, .16, 0], face: [.53, .37, .5, 0], body: [.5, .29, .75, 0], move: [.55, .31, .22, 0], hands: [.52, .27, .5, 0], things: [.5, .27, 0, .32], mouse: [.54, .27, .3, 0] };   // size, height, how far it sways, how fast it turns
// Where TiTech Man stands for an ability, instead of the figure of points: what of him, and size, height, sway like above, then the way he faces.
// He is heavy and stands still. Only the view of him drifts, a few degrees and slowly.
const SUIT = { face: ['head', .4, .4, .07, 0, .36], body: ['body', .54, .40, .05, 0, .30], hands: ['hands', 1.8, .43, .07, 0, .10], mouse: ['mouse', 1.8, .43, .06, 0, .05] };
const FURNITURE = new Set(['person', 'chair', 'couch', 'bed', 'dining table', 'tv', 'potted plant', 'refrigerator', 'oven', 'sink', 'toilet']);
const DAILY = { face: 3, body: 2, move: 6, hands: 8, things: .7 }, LIVE = { face: 15, body: 12, move: 15, hands: 15, things: 4 }, STOP = new Error('stop'), SKIP = new Error('skip');
const el = (t, x = {}, ...k) => { const e = document.createElement(t); Object.assign(e, x); e.append(...k); return e; }, nap = (ms) => new Promise((k) => setTimeout(k, ms)), mb = (n) => (n / 1e6).toFixed(1);

export class Eyes {
  constructor(x) {
    Object.assign(this, x); const $ = (s) => this.box.querySelector(s); Object.assign(this, { view: null, at: '', touring: false, cv: $('canvas'), big: $('.big'), line: $('.line'), row: $('.row'), hint: $('.hint'), path: $('.path'), names: $('.names'), grown: {}, goal: 0, probe: null, wait: null, resting: false, people: 0, how: '', what: [], moving: 0, trouble: '' });
    this.sight = new Sight({ model: (k) => this.ask('model', k), on: (k, d, at) => this.saw(k, d, at) }); this.signs = new Signs(); this.presence = new Presence(); this.things = new Things(); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setInterval(() => this.tellHim(), 1000); setInterval(() => this.pace(), 5000); addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.at) { e.stopImmediatePropagation(); e.preventDefault(); this.at === 'view' ? this.close() : this.answered('stop'); } }, true);
  }
  get busy() { return !!this.at; }

  // ---- from the main program ---------------------------------------------------------------
  got(m) {
    if (m.do === 'state') this.state(m.view); else if (m.do === 'tour') this.tour(m.list, m.go); else if (m.do === 'view') this.watch(); else if (m.do === 'rest') { this.resting = m.on; this.daily(); }
    else if (m.do === 'part') { if (m.stage === 'download') { this.goal = .04 + .66 * m.done / (m.total || 1); this.note(`Downloading what I need, ${mb(m.done)} of ${mb(m.total)} MB`); } else this.note('Checking it'); }
    else if (m.do === 'answer') { this.hint.textContent = `You: “${m.text}”`; this.answered(m.a); } else if (m.do === 'unclear' && this.wait) this.hint.textContent = `I heard “${m.text.slice(0, 60)}”. Please say yes or skip.`;
  }
  state(v) { this.view = v; if (!this.touring) this.daily(); this.changed?.(); }

  // ---- the stage -------------------------------------------------------------------------------
  show(at) {
    this.at = at; this.box.hidden = false; this.stage?.(true); if (!this.H) { try { this.H = hologram(this.cv); } catch (e) { this.ask('fault', e.message); this.H = null; this.box.classList.add('plain'); } this.S = this.H && new Seen(this.H); this.D = this.H && new Dress(this.H); if (this.mesh && this.S) Object.assign(this.S, this.mesh); this.slow = 0; this.cut = performance.now() - 600; }
    requestAnimationFrame(() => this.box.classList.add('on')); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }
  async close() {
    this.box.classList.remove('on'); this.at = 'closing'; await nap(this.calm ? 50 : 700); cancelAnimationFrame(this.raf); this.raf = 0; this.at = ''; this.box.hidden = true; this.box.classList.remove('live'); this.names.replaceChildren(); this.H?.end(); this.H = this.S = this.D = null; const c = this.cv.cloneNode(); this.cv.replaceWith(c); this.cv = c; this.stage?.(false); this.daily();
  }
  words(big, line = '') { if (this.big.textContent !== big) { this.big.textContent = big; if (!this.calm) this.big.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' }); } this.note(line); }
  note(t) { this.line.textContent = t; }
  /** Says it and waits until it is said. */
  async say(text) { this.bed?.under(true); try { await this.ask('say', text.replace(/[“”]/g, '')); } finally { this.bed?.under(false); } }
  buttons(list = []) { this.row.replaceChildren(...list.map(([text, a, kind]) => { const b = el('button', { className: kind, textContent: text }); b.onclick = () => { this.hint.textContent = ''; this.ask('hush'); this.answered(a); }; return b; })); this.row.querySelector('.yes')?.focus({ preventScroll: true, focusVisible: false }); }
  mark(kind, how) { this.marks[kind] = how; this.path.replaceChildren(...this.list.map((k) => { const li = el('li', { className: this.marks[k] || '' }, el('i'), el('span', { textContent: SHORT[k] })); li.setAttribute('aria-label', `${SHORT[k]}: ${{ on: 'on', now: 'being asked now', off: 'skipped' }[this.marks[k]] || 'comes later'}`); return li; })); }
  suited(name) { return !!(SUIT[name] && this.D?.ready); }
  figure(name, secs = 1.6) {
    if (!this.H) return; const on = this.suited(name), [zoom, y, sway, spin, face = 0] = on ? SUIT[name].slice(1) : POSE[name]; this.facing = face; this.drift = on ? 4300 : 1900; if (on) { if (this.D.what !== SUIT[name][0]) this.D.stand(SUIT[name][0], this.calm ? .01 : 2.2); if (this.H.V.suit < .05) this.H.set({ zoom, y, turn: face }); } else { if (this.D.what) this.D.leave(.5); this.H.figure(name, secs); }
    this.sway = this.calm ? 0 : sway; if (spin) this.sway = 0; this.H.set({ spin: this.calm ? 0 : spin }); this.H.to('zoom', zoom, secs); this.H.to('y', y, secs);
  }

  answered(a) { if (a === 'stop') return this.halt?.(STOP); if (this.wait) { const w = this.wait; this.wait = null; w(a); } else if (a === false) this.leave?.(SKIP); }
  answer() { return new Promise((ok) => { this.wait = ok; }); }
  /** Waits for something, but not longer than you want to go on. */
  gate(p) { return Promise.race([p, this.halted, this.left]); }
  until(see, secs) { return this.gate(new Promise((ok) => { const t = setTimeout(() => { if (this.probe === look) this.probe = null; ok(null); }, secs * 1000), look = this.probe = (k, d, at) => { const r = see(k, d, at); if (r) { clearTimeout(t); if (this.probe === look) this.probe = null; ok(r); } }; })); }
  /** Waits until he has really seen it, and has finished what he was saying. When it takes long he helps, and you can go on without. */
  async find(see, kind, said) { const r = await this.look(see, kind); if (r !== 'anyway') await this.gate(Promise.race([said, nap(6000)])); return r; }
  async look(see, kind) {
    for (let n = 0; n < 2; n++) { const r = await this.until(see, n ? 12 : 18); if (r) return r; this.words(this.big.textContent, WORDS.help[kind]); this.say(WORDS.help[kind]); this.buttons([['Turn it on anyway', true, 'yes'], ['Skip', false, 'no']]); const q = await Promise.race([this.until(see, 45).then((r) => ({ r })), this.gate(this.answer()).then((a) => ({ a }))]); this.wait = null; this.probe = null; this.buttons(); if (q.r) return q.r; if (q.a === false) throw SKIP; if (q.a !== undefined) return 'anyway'; }
    throw STOP;
  }

  // ---- the ceremony ------------------------------------------------------------------------------
  /** list: what to ask for. go: the first one was asked for by you, so he does not ask again. */
  async tour(list, go = false) {
    if (this.touring) return; if (this.at) await this.close(); this.touring = true; this.list = KINDS.filter((k) => list.includes(k)); this.marks = {}; const first = !this.view.asked, queue = go ? [...list] : [...this.list]; let on = 0, ended = false; if (go && first) { queue.push(...KINDS.filter((k) => !list.includes(k) && !this.view.on[k])); this.list = KINDS.filter((k) => queue.includes(k)); }
    this.halted = new Promise((_, no) => { this.halt = no; }); this.halted.catch(() => {}); this.fresh(); this.words(''); this.buttons(); this.hint.textContent = ''; this.show('tour'); this.bed = await this.sound.bed().catch(() => null); this.sight.look({}); this.ask('listen', true); this.mark(null); await Promise.race([fetchSuit().catch(() => {}), nap(1500)]);
    try {
      if (!this.H) { this.words('The graphics of this computer cannot do this', 'My eyes need WebGL 2. Newer graphics drivers often help.'); await this.gate(this.say('The graphics of this computer cannot do this.')); throw STOP; }
      if (first) await this.opening(); else this.H.set({ form: 0 });
      while (queue.length) {
        const kind = queue.shift(); this.fresh(); this.mark(kind, 'now');
        try {
          if (!(go && kind === list[0])) { const a = await this.question(kind); if (typeof a === 'string' && a !== kind) { this.mark(kind, ''); queue.unshift(kind); if (queue.includes(a)) queue.splice(queue.indexOf(a), 1); queue.unshift(a); go = true; list = [a]; continue; } if (a === false) throw SKIP; }
          go = false; await this.activate(kind); on++; this.mark(kind, 'on');
        } catch (e) { if (e !== SKIP) throw e; go = false; this.probe = this.wait = null; this.stopFill(); this.sound.effect('skip'); this.mark(kind, 'off'); this.buttons(); if (this.H.V.live > .3) this.H.to('live', 0, 1); await this.gate(nap(420)).catch((x) => { if (x === STOP) throw x; }); }
      }
      if (this.list.length > 1 || !on) await this.closing(on);
    } catch (e) { if (e !== STOP) { this.ask('fault', e.stack || e.message); this.words('That did not work', e.message); await Promise.race([this.say(e.message), nap(6000)]); } else { ended = true; if (!this.unanswered) this.ask('asked'); } }
    this.probe = this.wait = null; this.stopFill(); this.buttons(); this.hint.textContent = ''; if (ended && !on && this.H && !this.unanswered) { this.words(WORDS.none); await Promise.race([this.say(WORDS.none), nap(7000)]); } this.unanswered = false; this.ask('hush'); this.ask('listen', false); this.bed?.stop(2.4); this.bed = null; this.touring = false; this.goals = this.point = null; await this.close();
  }
  fresh() { this.left = new Promise((_, no) => { this.leave = no; }); this.left.catch(() => {}); }
  async opening() {
    const H = this.H; H.set({ form: 0, fill: 1, heat: 0, live: 0, shine: 0, zoom: .36 }); this.figure('eye', 3.4); H.to('shine', 1, 1.6); H.to('form', 1, 3.2); this.goal = 1; const line = (i, t) => { this.words(t); return this.gate(this.say(t)); };
    await this.gate(nap(700)); await line(0, WORDS.open[0]); this.sound.effect('lock'); await this.gate(nap(1000)); this.hit(.5); await line(1, WORDS.open[1]); await line(2, WORDS.open[2]); await this.gate(nap(250));
  }
  /** Asks for one. Says true, false, or the name of another one. */
  async question(kind) {
    const H = this.H, form = this.suited(kind) ? 0 : 1; this.goals = this.point = null; this.S.clear(); this.D.off(); this.goal = 0; H.to('fill', 0, .5); H.to('heat', 0, .4); H.to('shine', 1, .5); if (H.V.live > .02) { this.figure(kind, .01); H.to('live', 0, 1.5); H.set({ form }); } else { this.figure(kind, 1.5); H.to('form', form, 1.4); }
    this.answersByHand(); this.words(WORDS.ask(kind).replace('One last thing. ', ''), DOES[kind]); this.sound.effect('ask'); this.hint.textContent = this.hears() ? `Or just say “yes” or “skip”.${this.view.on.hands && this.sight.isOpen ? ' A thumb up works too.' : ''}` : ''; this.buttons([['Activate', true, 'yes'], ['Skip', false, 'no'], ['Not now', 'stop', 'quiet']]); const p = this.answer(); this.say(WORDS.ask(kind));
    const a = await this.gate(Promise.race([p, nap(150000)])); this.wait = null; if (a === undefined) { this.unanswered = true; throw STOP; } this.ask('asked'); this.buttons(); const h = this.hint.textContent; setTimeout(() => { if (this.hint.textContent === h) this.hint.textContent = ''; }, 2600); return a;
  }
  /** Gold fills it from below as far as it really is. Then it comes alive, and then it has to see you. */
  async activate(kind) {
    const H = this.H; this.words(WORDS.build(kind).replace('.', ''), 'Starting'); const said = this.say(WORDS.build(kind)); this.S.clear(); this.grown = {}; if (H.V.live > .02) H.to('live', 0, .8); this.figure(kind, 1); const suit = this.suited(kind); H.to('form', suit ? 0 : 1, .8); if (suit) { this.D.open(this.calm ? .01 : 1); this.sound.effect('open'); } H.to('heat', 1, .5); this.stopFill(); H.set({ fill: 0 }); this.goal = .04; this.filling = .34;
    for (;;) { try { await this.gate(this.prepare(kind)); break; } catch (e) { if (e === STOP || e === SKIP) throw e; this.ask('fault', `${kind}: ${e.message}`); this.words('That did not work yet', e.message); this.say(e.message); this.buttons([['Try again', true, 'yes'], ['Skip', false, 'no'], ['Not now', 'stop', 'quiet']]); const a = await this.gate(this.answer()); this.buttons(); if (a === false) throw SKIP; this.words(WORDS.build(kind).replace('.', ''), 'Trying again'); } }
    await this.gate(said); this.goal = .82; await this.filled(.8); this.note('Ready'); this.sound.effect('lock'); this.filling = .22; this.goal = 1; await this.gate(nap(1000)); H.set({ fill: 1 }); this.hit(1); H.to('heat', 0, .9); if (suit) { this.D.wake(); await this.gate(nap(1100)); this.D.leave(.9); } H.to('live', 1, 1.7); this.box.classList.add('live'); await this.gate(nap(700));
    const real = await this[kind + 'Test'](); await this.ask('set', { [kind]: true }); this.goals = null;
    const say = real === 'anyway' ? WORDS.anyway(kind) : WORDS.online(kind); this.words(kind === 'mouse' ? 'Hand mouse online' : `${FULL[kind].replace(/^./, (c) => c.toUpperCase())} ${real === 'anyway' ? 'is on' : 'online'}`, this.fact(kind, real)); this.sound.effect('online'); this.pulse(); const worn = real !== 'anyway' && (kind === 'face' || kind === 'body'); if (worn) this.suitUp([kind], 1.8); await this.gate(this.say(say)); await this.gate(nap(worn ? 2400 : kind === 'mouse' ? 1600 : 1300)); this.point = null; this.box.classList.remove('live');
  }
  async prepare(kind) {
    if (!this.view.has[kind]) { this.note('Downloading what I need'); const r = await this.ask('get', kind); if (r !== true && !r.ok) { if (r.gone) throw STOP; throw new Error(r.why || 'The download did not work.'); } } this.goal = .72; this.note('Getting it ready'); const m = await this.sight.learn(kind === 'mouse' ? 'hands' : kind); if (m.net) { this.mesh = { net: m.net, lines: m.lines }; Object.assign(this.S, this.mesh); }
    this.goal = .78; if (!this.sight.isOpen) { this.note('Starting the camera'); await this.sight.open(this.camera()); }
  }
  filled(x) { return this.gate(new Promise((ok) => { const t = setInterval(() => { if (this.H.V.fill >= x - .002) { clearInterval(t); ok(); } }, 30); })); }
  stopFill() { this.goal = 0; this.filling = 0; }
  hit(k = 1) { if (!this.calm) { this.H.set({ flash: .85 * k }); this.H.to('flash', 0, .9, 'out'); } this.pulse(); }
  pulse() { if (this.calm) return; this.H.set({ wave: .01 }); this.H.to('wave', 4, 2, 'out').then(() => this.H?.set({ wave: 0 })); }
  grow(kind, secs) { this.grown[kind] ??= { from: performance.now(), secs: this.calm ? .01 : secs }; return this.gate(nap(this.calm ? 10 : secs * 1000)); }
  tick() { this.sound.effect('tick', .8); }

  // ---- the proof: each ability has to work once, on you ---------------------------------------------------
  async faceTest() {
    this.sight.look({ face: 30 }, true); this.words('Look at me', ''); const ask = this.say(WORDS.try.face); let n = 0; const r = await this.find((k, d) => k === 'face' && (n = d.length ? n + 1 : 0) > 2 && d.length, 'face', ask); if (r === 'anyway') return r;
    this.tick(); const said = this.say(WORDS.face(this.name())); this.words(WORDS.face(this.name()).replace(/\.$/, ''), 'Measuring your face'); await this.grow('face', 2.2); this.tick(); await this.gate(said); return r;
  }
  async bodyTest() {
    this.sight.look({ body: 30 }, true); this.words('Sit back a little', 'So that I can see your shoulders.'); const ask = this.say(WORDS.try.body); let n = 0; const r = await this.find((k, d) => k === 'body' && (n = d.length && posture(d[0]).chest ? n + 1 : 0) > 3 && posture(d[0]), 'body', ask); if (r === 'anyway') return r;
    this.tick(); const t = WORDS.body[r.how], said = this.say(t); this.words(t.replace('.', ''), 'Finding your joints'); await this.grow('body', 2.2); this.tick(); await this.gate(said); return r;
  }
  async moveTest() {
    this.sight.look({ move: 20 }, true); this.words('Hold still for a moment', ''); await this.gate(this.say(WORDS.try.move)); let from = 0; await this.until((k, d, at) => { if (k !== 'move') return false; if (d.much > .012) from = 0; else from ||= at; return from && at - from > 900; }, 5);
    this.tick(); this.words('Now move', ''); const ask = this.say(WORDS.try.move2); let sum = 0; const r = await this.find((k, d) => k === 'move' && d.much > .015 && (sum += Math.min(.12, d.much)) > .55 && { much: d.much }, 'move', ask); this.tick(); return r;
  }
  async handsTest() {
    this.sight.look({ hands: 30 }, true); this.signs = new Signs(); const sign = (name) => (k, d) => k === 'hands' && this.sign?.now && this.sign.name === name; this.words('Show me an open hand', 'Hold it there until the ring is full.'); const ask = this.say(WORDS.try.hands), r = await this.find(sign('Open_Palm'), 'hands', ask); if (r === 'anyway') return r;
    this.tick(); this.pulse(); this.suitUp(['hands'], 1.6); this.words('Now a thumb up', 'Hold it there until the ring is full.'); const up = this.say(WORDS.try.hands2), q = await this.find(sign('Thumb_Up'), 'hands', up); this.tick(); return q;
  }
  async thingsTest() {
    this.things = new Things(); this.sight.look({ things: 15 }, true); this.words('Hold something up', 'Your phone, a cup, a bottle or a book.'); const ask = this.say(WORDS.try.things); let from = 0; const r = await this.find((k, d, at) => { if (k !== 'things') return false; from ||= at; const l = this.things.sure().filter((x) => !FURNITURE.has(x.name)), any = this.things.sure().filter((x) => x.name !== 'person'); return at - from > 1200 && l.length ? l : at - from > 9000 && any.length ? any : false; }, 'things', ask); if (r === 'anyway') return r;
    this.tick(); const t = WORDS.things(row(r.slice(0, 3).map(called))); this.words(t.replace(/\.$/, ''), ''); await this.gate(this.say(t)); return r;
  }
  async mouseTest() {
    this.sight.look({ hands: 30 }, true, true); this.practice = new HandMouse({ shape: this.sight.shape }); this.suitUp(['hands'], 1.6); this.words('Move your hand to the light, and pinch', 'Thumb and first finger together, like a click.'); this.say(WORDS.try.mouse); this.goals = [[.3, .34], [.7, .3], [.5, .52]].map((at) => ({ at, done: false }));
    for (const g of this.goals) { this.goalNow = g; const r = await this.find((k) => k === 'hands' && this.point?.press === 'left' && Math.hypot((this.point.at[0] - g.at[0]) * 1.6, this.point.at[1] - g.at[1]) < .14, 'mouse'); if (r === 'anyway') { this.practice = null; return r; } g.done = true; this.tick(); } this.practice = null; return true;
  }
  fact(kind, r) {
    if (r === 'anyway') return 'I will use it as soon as I can see you.'; const n = Math.round(1000 / (this.sight.ms[kind] || 60)), often = n < 8 ? '' : `, up to ${Math.min(30, n)} times a second`;
    return { face: `478 points on your face${often}`, body: `33 points on your body${often}`, move: 'I see where something moves, and how much', hands: 'Open hand: stop. Thumb up: yes. Thumb down: no.', things: '80 kinds of things, from a phone to a pizza', mouse: 'Pinch to click, keep pinching to drag, two fingers up to scroll' }[kind];
  }
  /** At the end everything he can do is on at the same time. */
  async closing(on) {
    this.goals = this.point = null; this.D?.leave(.5); if (!on && !this.sight.isOpen) { this.words(WORDS.none); this.figure('eye'); await this.gate(this.say(WORDS.none)); return; }
    const all = KINDS.every((k) => this.view.on[k]); this.mark(null); this.box.classList.add('live'); this.H.to('live', 1, 1.4); this.S.clear(); this.grown = {}; await this.gate(this.learnAll()); await this.gate(this.sight.open(this.camera())); this.sight.look(this.rates(LIVE), true); for (const k of KINDS) if (this.view.on[k]) this.grown[k] = { from: performance.now() + 500, secs: 1.6 };
    this.words('I can see you now', 'Say “close your eyes” whenever you want the camera off.'); await this.gate(nap(500)); this.pulse(); setTimeout(() => { if (this.at === 'tour') this.dress(true, 2.4); }, 1300); await this.gate(this.say(all ? WORDS.done : WORDS.some)); await this.gate(nap(1500));
  }
  /** The suit on you: every part of you that he can follow. */
  dress(on, secs = 1.8) { if (!this.D) return; if (!on) { this.D.off(); return this.sound.effect('open', .7); } const v = this.view.on; this.suitUp([v.body && 'body', v.face && 'face', (v.hands || v.mouse) && 'hands'].filter(Boolean), secs); }
  /** The plates close, with their sound. */
  suitUp(parts, secs) { if (!this.D?.ready || !parts.length) return; for (const k of parts) this.D.wear(k, this.calm ? .01 : secs); this.sound.effect('suit'); }
  answersByHand() { this.sight.look(this.view.on.hands && this.sight.isOpen ? { hands: 10 } : {}, true); }

  // ---- "show me what you see" --------------------------------------------------------------------------------
  async watch() { if (this.busy) return; this.list = []; this.marks = {}; this.path.replaceChildren(); this.words(''); this.hint.textContent = ''; this.show('view'); if (!this.H) return this.close(); this.box.classList.add('live'); this.H.set({ form: 1, live: 1, fill: 1, heat: 0, shine: 0 }); this.H.to('shine', 1, 1); this.grown = {}; for (const k of KINDS) if (this.view.on[k]) this.grown[k] = { from: performance.now() + 400, secs: 1.4 }; const v = this.view.on, a = el('button', { className: 'yes', textContent: 'Put the suit on' }), b = el('button', { className: 'no', textContent: 'Close this picture' }), c = el('button', { className: 'quiet', textContent: 'Close his eyes' }); this.suitOn = false; a.onclick = () => { this.suitOn = !this.suitOn; a.textContent = this.suitOn ? 'Take the suit off' : 'Put the suit on'; this.dress(this.suitOn, 2.2); }; b.onclick = () => this.close(); c.onclick = () => { this.close(); this.ask('open', false); }; this.row.replaceChildren(...(v.body || v.face || v.hands || v.mouse ? [a] : []), b, c); await this.daily(); if (!this.sight.isOpen) { this.words('I cannot see anything', this.trouble || 'The camera is not on.'); } }

  // ---- every day ------------------------------------------------------------------------------------------------
  rates(from) { const o = {}; for (const k of ['face', 'body', 'move', 'hands', 'things']) if (this.view.on[k]) o[k] = from[k]; if (this.view.on.mouse) o.hands = 30; return o; }
  async learnAll() { for (const k of ['face', 'body', 'move', 'hands', 'things']) { const need = this.view.on[k] || (k === 'hands' && this.view.on.mouse); if (need && this.view.has[k]) { const m = await this.sight.learn(k); if (m.net) { this.mesh = { net: m.net, lines: m.lines }; if (this.S) Object.assign(this.S, this.mesh); } } else if (!need) this.sight.drop(k); } }
  /** Brings the camera and what he looks for in line with what you want. On a computer without a graphics card his threads of light rest while he gets ready, or he would not get ready at all. */
  async daily() {
    if (this.touring || !this.view) return; if (this.working) { this.again = true; return this.working; } const v = this.view, want = v.open && !this.resting && KINDS.some((k) => v.on[k] && v.has[k]); clearTimeout(this.retry);
    this.working = (async () => { try { if (!want) { this.sight.close(); this.sight.end(); this.people = 0; this.what = []; this.trouble = ''; } else { const slow = setTimeout(() => this.room?.(true), 3000); try { await this.learnAll(); } finally { clearTimeout(slow); this.room?.(false); } await this.sight.open(this.camera()); this.trouble = ''; this.pace(); } } catch (e) { this.sight.close(); if (this.trouble !== e.message) this.ask('fault', e.message); this.trouble = e.message; this.retry = setTimeout(() => this.daily(), 30000); } })(); await this.working; this.working = null;
    const live = this.sight.isOpen && !this.touring; if (live !== this.wasLive) { this.wasLive = live; this.ask('live', live); } this.mouse = live && v.on.mouse ? new HandMouse({ shape: this.sight.shape }) : null; this.changed?.(); if (this.again) { this.again = false; return this.daily(); }
  }
  /** Never more than about a third of one processor core, except while your hand is the mouse. */
  pace() { if (this.touring || !this.view || !this.sight.isOpen) return; const open = this.at === 'view' && !this.gone?.(), r = this.rates(open ? LIVE : DAILY), most = this.view.on.mouse || open ? .85 : .35; const cost = (k) => r[k] * (this.sight.ms[k] || (k === 'move' ? 4 : 30)) / 1000, all = (l) => l.reduce((n, k) => n + cost(k), 0); let l = Object.keys(r), left = most;
    // While your hand is the mouse it comes first, and the rest shares what is left. Otherwise the pointer stutters on a slow computer.
    if (this.view.on.mouse) { r.hands *= Math.min(1, .8 / cost('hands')); left -= cost('hands'); l = l.filter((k) => k !== 'hands'); if (!open) left = Math.min(left, .2); } const much = all(l); if (much > left) for (const k of l) r[k] *= Math.max(.06, left / much); this.sight.look(r, this.view.on.mouse || open, !!this.view.on.mouse); }
  otherCamera() { this.sight.close(); this.daily(); }

  /** Everything he sees comes through here. */
  saw(kind, d, at) {
    if (kind === 'fault') return this.ask('fault', d); if (kind === 'hands') this.palms = { at, l: d.filter((h) => h.sign === 'Open_Palm' || h.sign.startsWith('Thumb')).map((h) => frame(h.points)) }; if (kind === 'things') d = apart(single(d), this.palms && at - this.palms.at < 900 ? this.palms.l : []); if (kind === 'lost') { if (this.touring) return this.halt?.(new Error('The camera has gone.')); return this.daily(); } if (['open', 'closed'].includes(kind)) return; if (this.H) this.S.put(kind, d, performance.now());
    if (kind === 'hands') { this.sign = this.signs.put(d, at); const p = d.map((h) => h.points).sort((a, b) => hand(b).size - hand(a).size)[0] || null; if (this.practice) { const m = this.practice.put(p, at); if (m.at) this.point = { at: m.at, near: m.near ?? 1, down: !!this.practice.down, press: m.press }; else if (this.point) this.point.press = ''; if (!m.on) this.point = null; } if (this.mouse && !this.touring) { const m = this.mouse.put(p, at); if (m.at || m.press || m.release || m.wheel) this.ask('hand', m); } }
    if (kind === 'things') this.things.put(d, at); this.probe?.(kind, d, at);
    if (this.touring) { if (kind === 'hands' && this.wait && this.view.on.hands && this.sign.now && /^Thumb/.test(this.sign.name)) { this.tick(); this.hint.textContent = this.sign.name === 'Thumb_Up' ? 'You: thumb up' : 'You: thumb down'; this.ask('hush'); this.answered(this.sign.name === 'Thumb_Up'); } return; }
    if (kind === 'face') { this.people = d.length; const p = this.presence.put(d.length, at); if (p) this.ask('here', p.here, p.away || 0); if (d.length) this.follow?.((.5 - d[0][12]) * .9, (.5 - d[0][13]) * .7); }
    if (kind === 'body') { this.how = d.length ? posture(d[0]).how : ''; this.bodies = d.length; } if (kind === 'things') this.what = this.things.sure(); if (kind === 'move') { this.moving = d.much; if (d.much > .015 && at - (this.told || 0) > 500) { this.told = at; this.ask('moved'); } } if (kind === 'hands' && this.view.on.hands && this.sign.now) this.ask('sign', this.sign.name);
  }
  tellHim() { if (this.touring || !this.wasLive) return; const seen = this.what.map((x) => ({ ...x, said: called(x) })), on = this.view.on; this.ask('saw', { people: Math.max(on.face ? this.people : 0, on.body ? this.bodies || 0 : 0, seen.find((x) => x.name === 'person')?.count || 0), how: this.how, things: seen, sign: on.hands && this.sign?.name ? this.sign.name.replace('_', ' ').toLowerCase() : '', moving: this.moving > .015 }); }

  // ---- drawing ------------------------------------------------------------------------------------------------------
  frame(now) {
    this.raf = requestAnimationFrame((t) => this.frame(t)); const H = this.H, S = this.S; if (!H || (this.gone?.() && !this.touring) || (this.slow > 12 && now - this.last < this.slow * 2.2)) return; const dt = Math.min(.5, (now - this.last) / 1000); this.last = now; const v = H.V; if (this.filling && v.fill < this.goal) H.set({ fill: Math.min(this.goal, v.fill + dt * this.filling * (this.goal === 1 ? 1 : 1 + (this.goal - v.fill) * 2)) });
    if (this.sway !== undefined && !v.spin) H.set({ turn: v.turn + ((this.facing || 0) + Math.sin(now / (this.drift || 1900)) * this.sway - v.turn) * Math.min(1, dt * 2) }); H.set({ lvl: this.sound.voiceLevels().reduce((a, b) => a + b, 0) / 7 }); if (this.sight.isOpen && v.live > .005 && now - (this.pic || 0) > 30) { this.pic = now; H.picture(this.sight.video); }
    const strong = Math.max(0, Math.min(1, (v.live - .6) / .35)) * v.shine, G = (k) => { const g = this.grown[k]; return g ? Math.max(0, Math.min(1, (now - g.from) / 1000 / g.secs)) : 0; }, ease = (x) => x * x * (3 - 2 * x); S.glide(now); const labels = [];
    const D = this.D, thin = (k) => 1 - Math.max(D.cover(k, now), k === 'face' ? D.cover('body', now) : 0); D.put(now, S, strong);
    if (strong) { if (this.grown.face) for (const f of S.faces) S.face(f, ease(G('face')), now, strong * thin('face')); if (this.grown.body) for (const b of S.bodies) S.body(b, ease(G('body')), now, strong * thin('body')); for (const h of S.hands) S.hand(h, Math.min(1, (now - h.born) / 700), now, strong * (this.practice || this.goals ? .5 : 1), this.sign?.name && !this.practice && !this.goals ? this.sign.part : 0, !this.practice && !this.goals, thin('hands')); for (const t of S.things) if (t.looks > 2 && (t.name !== 'person' || this.at === 'view')) labels.push(S.thing(t, now, strong)); }
    if (this.goals) for (const g of this.goals) if (g.done || g === this.goalNow) S.goal(g.at, g.done, now); if (this.point && this.practice) S.pointer(this.point.at, this.point.near, this.point.down); this.label(labels);
    // Now and then he measures how long a picture takes. Seeing you matters more than looking good.
    const look = now - this.cut > 900, t0 = performance.now(); H.draw(now); if (look) { H.finish(); this.cut = performance.now(); this.slow = this.cut - t0; if (this.slow > 22) H.coarser(this.slow); }
  }
  label(l) { while (this.names.children.length < l.length) this.names.append(el('span')); [...this.names.children].forEach((e, i) => { const x = l[i]; e.style.opacity = x ? x.fade.toFixed(2) : 0; if (!x) return; const t = window.tr(called({ name: x.name, count: 1 })).replace(/^(?:an?|one|un[ao]?|dei|një) |^un'/, '').replace(/^./, (c) => c.toUpperCase()); if (e.textContent !== t) e.textContent = t; e.style.transform = `translate(${x.at[0].toFixed(1)}px, ${x.at[1].toFixed(1)}px) translateY(-130%)`; }); }
}
