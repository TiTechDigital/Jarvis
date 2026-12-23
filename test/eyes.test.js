'use strict';
// His eyes without a camera: what he understands, what a sign may do, what the hand does with the mouse, and what the points mean.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { Eyes, answer, KINDS } = require('../app/main/eyes'), parts = require('../app/main/parts.json').eyes;

function him({ on = {}, open = true, here = true, wayland = false } = {}) {
  const values = { eyes: on, eyesOpen: open, eyesAsked: false, userName: 'Marco' }, did = [], said = [], shown = []; let cursor = { x: 0, y: 0 };
  const core = { speaking: false, busy: false, asking: null, guide: null, lastSaid: '', listeners: [], on() {}, off() {}, hush() { did.push('hush'); }, stopAll() { did.push('stop'); }, answer(y) { did.push(y ? 'yes' : 'no'); }, listen() { did.push('listen'); }, useTool: async (n, a, by) => { did.push([n, a, by]); }, say(t) { said.push(t); return 1; } };
  const e = new Eyes({ core, cfg: { get: (k) => values[k], set: (p) => Object.assign(values, p) }, ui: (m) => shown.push(m), parts, dir: '/none', F: { isInstalled: () => here }, log() {}, win: false, announce: (t) => said.push(t), note() {}, front() {}, friendly: (x) => x.message, changed() {},
    hands: { wayland, point: async (p) => { did.push(['point', ...p.px]); cursor = { x: p.px[0], y: p.px[1] }; }, press: async (b, d) => { did.push([d ? 'down' : 'up', b]); }, mouse: async (w, a) => { did.push([w, a.steps]); } },
    screen: { getCursorScreenPoint: () => cursor, getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }), getAllDisplays: () => [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }] } });
  return { e, core, values, did, said, shown, mouse: (x, y) => { cursor = { x, y }; }, tours: () => shown.filter((m) => m.do === 'tour') };
}

test('yes, skip and stop while he is asking', () => {
  for (const t of ['Yes.', 'yes please', 'sure', 'do it', 'activate it', 'Go ahead', 'turn it on']) assert.equal(answer(t), true, t);
  for (const t of ['no', 'Skip.', 'skip it', 'next', "I don't want that", 'no thanks']) assert.equal(answer(t), false, t);
  for (const t of ['skip all', 'not now', 'stop', 'cancel everything', "that's enough"]) assert.equal(answer(t), 'stop', t);
  // the way the recogniser really wrote down "skip" and "activate", said by different voices
  for (const t of ['Escape.', 'Sgib.', 'Skipper.', 'Zgeb.', 'Escapa.', 'Skype.', 'Skip bed.', 'Skip in.', 'Skip this one.']) assert.equal(answer(t), false, t);
  assert.equal(answer('Activator.'), true); for (const t of ['escalate the project', 'speak up', 'space', 'the escape room is open']) assert.equal(answer(t), null, t);
  assert.equal(answer('implement body tracking'), 'body'); assert.equal(answer('activate the hand mouse'), 'mouse'); assert.equal(answer('what is the weather'), null);
});

test('every way to ask for an ability starts its scene', () => {
  for (const [t, k] of [['implement face detection', 'face'], ['Jarvis, activate body tracking please', 'body'], ['turn on movement detection', 'move'], ['install gesture recognition', 'hands'], ['enable object detection', 'things'], ['use my hand as a mouse', 'mouse'], ['can you activate the hand mouse', 'mouse'], ['Jarvis Actor Body Tracking', 'body'], ['object detection', 'things'], ['hand mouse', 'mouse']]) {
    const h = him(); assert.deepEqual(h.e.command(t), { say: '' }, t); assert.deepEqual(h.tours().at(-1), { t: 'eyes', do: 'tour', list: [k], go: true }, t);
  }
  const h = him(); h.e.command('set up your eyes'); assert.deepEqual(h.tours()[0].list, KINDS);
  assert.match(him({ on: { face: true } }).e.command('activate face detection').say, /on already/);
  for (const t of ['open spotify', 'what is the weather', 'start the movement class timer', 'write an essay about body language', 'search for a mouse', 'face the music', 'what is face detection', 'explain body tracking', 'is object detection accurate']) assert.equal(him().e.command(t), null, t);
});

test('switching off, closing and opening his eyes', () => {
  const h = him({ on: { face: true, mouse: true } }); assert.match(h.e.command('turn off face detection').say, /Face detection is off/); assert.equal(h.values.eyes.face, false); assert.equal(h.values.eyes.mouse, true);
  assert.match(h.e.command('close your eyes').say, /camera is off/); assert.equal(h.values.eyesOpen, false); assert.match(h.e.command('open your eyes').say, /open/); assert.equal(h.values.eyesOpen, true);
});

test('questions about what he sees', () => {
  const h = him({ on: { face: true, body: true, things: true } }); assert.equal(h.e.command('can you see me'), null);
  h.e.ask('saw', { people: 1, how: 'sitting', things: [{ name: 'cell phone', said: 'a phone' }, { name: 'chair', said: 'a chair' }] });
  for (const t of ['can you see me', 'do you see me', 'see me']) assert.equal(h.e.command(t).say, 'Yes, I can see you.', t);
  assert.equal(h.e.command('how many people do you see').say, 'I see one person.'); assert.equal(h.e.command('what am I holding').say, 'That looks like a phone.');
  assert.equal(h.e.command('what do you see').say, 'I see you, sitting in front of me. Around you I see a phone and a chair.');
});

test('a thumb never says yes to something that cannot be undone', () => {
  const h = him({ on: { hands: true } }); h.core.asking = { light: false }; h.e.sign('Thumb_Up'); assert.deepEqual(h.did, []);
  h.core.asking = { light: true }; h.e.sign('Thumb_Up'); assert.deepEqual(h.did, ['yes']); h.core.asking = { light: false }; h.e.sign('Thumb_Down'); assert.deepEqual(h.did, ['yes', 'no']);
});

test('a thumb cannot send, replace or run anything, only what can be undone', async () => {
  const { Core } = require('../app/main/core'), all = require('../app/hands/tools')({ hands: { shell: 'bash', item: async () => ({ name: '' }) }, cfg: { get: () => [] }, folder: () => '/tmp' }), asked = {};
  for (const [n, a, light] of [['click', { x: 1, y: 1, what: 'Send button' }, false], ['press_keys', { keys: 'enter', what: 'sends the message' }, false], ['click', { x: 1, y: 1, what: 'Buy now' }, false], ['write_file', { path: '/etc/hostname', text: '' }, false], ['run_command', { command: 'npm install left-pad', why: 'test' }, false], ['move_files', { action: 'bin', paths: ['/tmp/a'] }, true]]) {
    const c = Object.create(Core.prototype); Object.assign(c, { tools: all, halted: false, cfg: { get: () => 'ask' }, permission: async (w, by, gone, l) => { asked[n + (a.what || '')] = l; return false; } }); await assert.rejects(c.useTool(n, a, 'x'), /said no/, n); assert.equal(asked[n + (a.what || '')], light, n);
  }
});
test('signs do nothing when they are off, while he asks, or when there is nothing to do', () => {
  const off = him(); for (const s of ['Open_Palm', 'Thumb_Up', 'Pointing_Up', 'Victory']) off.e.sign(s); assert.deepEqual(off.did, []);
  const h = him({ on: { hands: true } }); h.e.sign('Open_Palm'); assert.deepEqual(h.did, []); h.core.speaking = true; h.e.sign('Open_Palm'); assert.deepEqual(h.did, ['stop']);
  h.core.speaking = false; h.e.sign('Pointing_Up'); h.e.sign('Victory'); assert.deepEqual(h.did.slice(1), ['listen', ['sound', { media: 'toggle' }, 'quick']]);
  h.core.guide = () => {}; h.did.length = 0; h.e.sign('Pointing_Up'); assert.deepEqual(h.did, []);
});

test('the hand mouse: only when it is on, the real mouse wins, and the button is let go', async () => {
  const no = him(); no.e.live = true; assert.equal(no.e.hand({ at: [.5, .5] }), false);
  const h = him({ on: { mouse: true } }); h.e.live = true; h.e.hand({ at: [.5, .5] }); await 0; await 0; assert.deepEqual(h.did[0], ['point', 960, 540]);
  h.mouse(30, 30); h.did.length = 0; assert.equal(h.e.hand({ at: [.6, .5] }), false); assert.deepEqual(h.did, []);
  h.e.pause = 0; h.e.put = []; h.e.hand({ at: [.5, .5], press: 'left' }); await 0; h.e.ask('live', false); assert.deepEqual(h.did.filter((d) => d[0] !== 'point'), [['down', 'left'], ['up', 'left']]);
});

const nap = (ms) => new Promise((k) => setTimeout(k, ms));
test('a slow computer is not you: moves that need a moment to arrive are no reason to stop', async () => {
  const h = him({ on: { mouse: true } }); h.e.live = true; let used = 0, stale = null; const real = h.e.screen.getCursorScreenPoint; h.e.hands.point = async (p) => { await nap(45); const old = real(); h.mouse(p.px[0], p.px[1]); stale = old; setTimeout(() => { stale = null; }, 4); }; h.e.screen.getCursorScreenPoint = () => stale || real();
  for (let i = 0; i < 24; i++) { if (h.e.hand({ at: [.2 + i * .025, .3 + (i % 5) * .1] })) used++; await nap(22); } await nap(120); assert.equal(used, 24); assert.deepEqual([real().x, real().y].map(Math.round), [Math.round(.775 * 1919), Math.round(.6 * 1079)], 'the pointer ends where the hand is');
});
test('while you move the real mouse the hand waits, and then it may go on', async () => {
  const h = him({ on: { mouse: true } }); h.e.live = true; h.e.hands.point = async (p) => { await nap(8); h.mouse(p.px[0], p.px[1]); }; for (let i = 0; i < 4; i++) { h.e.hand({ at: [.5, .5] }); await nap(15); }
  let used = 0; for (let i = 0; i < 12; i++) { h.mouse(200 + i * 30, 200); if (h.e.hand({ at: [.5, .5] })) used++; await nap(12); } assert.equal(used, 0); const until = h.e.pause; assert.ok(until > Date.now() + 1000, 'the wait begins again as long as you move'); h.e.pause = 0; h.e.saw = null; assert.equal(h.e.hand({ at: [.5, .5] }), true);
});
test('a click comes after the move that belongs to it, and never when the hand has let go before', async () => {
  const h = him({ on: { mouse: true } }); h.e.live = true; h.e.hands.point = async (p) => { await nap(10); h.did.push(['point', ...p.px]); h.mouse(p.px[0], p.px[1]); }; h.e.hand({ at: [.5, .5] }); h.e.hand({ at: [.25, .5], press: 'left' }); h.e.hand({ release: 'left' }); await nap(220); assert.deepEqual(h.did.slice(-3), [['point', 480, 540], ['down', 'left'], ['up', 'left']]);
  h.did.length = 0; h.e.hand({ at: [.7, .5], press: 'left' }); h.e.letGo(); await nap(150); assert.deepEqual(h.did.filter((d) => d[0] !== 'point'), []);
});
test('switching off lets go of the button, and only words leave his eyes', () => {
  const h = him({ on: { mouse: true, face: true } }); h.e.live = true; h.e.hand({ press: 'left' }); h.e.ask('set', { mouse: false }); assert.deepEqual(h.did, [['down', 'left'], ['up', 'left']]);
  h.e.ask('saw', { people: 1, things: [] }); assert.deepEqual(Object.keys(h.e.facts()).sort(), ['people', 'things', 'watches_for']);
});

test('welcome back only after you were really away', () => {
  const h = him({ on: { face: true } }); h.e.here(true, 60000); assert.deepEqual(h.said, []); h.e.here(true, 400000); assert.deepEqual(h.said, ['Welcome back, Marco.']); h.e.here(true, 400000); assert.equal(h.said.length, 1);
});

test('keeping watch waits ten seconds and speaks once', () => {
  const h = him({ on: { move: true } }); h.e.command('watch the room'); h.e.moved(); assert.deepEqual(h.said, []); h.e.watch = 1; h.e.moved(); h.e.moved(); assert.deepEqual(h.said, ['Something is moving in front of me.']);
});

test('what he needs is fetched from a fixed place and checked', () => {
  for (const p of Object.values(parts)) { assert.match(p.url, /^https:\/\/storage\.googleapis\.com\/mediapipe-models\//); assert.match(p.sha256, /^[0-9a-f]{64}$/); assert.ok(p.file && p.size > 1e6); }
  const d = path.join(__dirname, '..'), n = fs.readFileSync(path.join(d, 'packaging/build.sh'), 'utf8'), w = fs.readFileSync(path.join(d, 'app/ui/sight-worker.js'), 'utf8'); assert.ok(w.includes('vision_wasm_module_internal.') && n.includes('vision_wasm_module_internal.{js,wasm}') && n.includes('vision_bundle.mjs'));
});

const load = () => import('../app/ui/reading.js');
/** A hand of 21 points. gap: distance between thumb and first finger in hand sizes. up: fingers stretched. */
function points({ x = .5, y = .5, gap = 1, up = [1, 1, 1, 1] } = {}) {
  const S = .2, A = 9 / 16, p = new Float32Array(63), set = (i, a, b) => { p[i * 3] = x + a * S * A; p[i * 3 + 1] = y + b * S; }; set(0, 0, 1);
  [[5, -.3], [9, 0], [13, .25], [17, .45]].forEach(([k, a], n) => { set(k, a, 0); set(k + 1, a, up[n] ? -.4 : -.3); set(k + 2, a, up[n] ? -.65 : -.05); set(k + 3, a, up[n] ? -.9 : .15); });
  set(1, -.35, .8); set(2, -.5, .5); set(3, -.6, .1); const T = [p[24], p[25]]; p[12] = T[0] - gap * S * A; p[13] = T[1]; return p;
}
test('pinching is a click, without the pointer slipping', async () => {
  const { HandMouse } = await load(), m = new HandMouse(); let t = 0, out; const go = (o, n = 8) => { const l = []; for (let i = 0; i < n; i++) l.push(out = m.put(points(o), t += 33)); return l; };
  go({}, 12); const at = out.at; assert.ok(at && !m.down); const a = go({ gap: .1, x: .503 }); assert.equal(a.filter((o) => o.press === 'left').length, 1); assert.deepEqual(out.at, at); const b = go({ gap: .8 }); assert.equal(b.filter((o) => o.release === 'left').length, 1);
  go({ gap: .1 }); assert.equal(m.down, 'left'); for (let i = 0; i < 12; i++) out = m.put(null, t += 33) || out; assert.equal(m.down, '');   // the hand left the picture
});
test('a computer that looks only three times a second still follows the hand, and still notices when it is gone', async () => {
  const { HandMouse } = await load(), m = new HandMouse(); let t = 0, n = 0; for (let i = 0; i < 14; i++) if (m.put(points({ x: .3 + i * .02 }), t += 320).at) n++; assert.ok(n >= 11, `only ${n} of 14`); m.put(points({ gap: .1 }), t += 320); let up = 0; for (let i = 0; i < 5; i++) if (m.put(null, t += 320).release) up++; assert.equal(up, 1); assert.equal(m.on, false);
});
test('a mirror: your right is his right, and a fist lets go', async () => {
  const { HandMouse, hand } = await load(), m = new HandMouse(); let t = 0, out; for (let i = 0; i < 20; i++) out = m.put(points({ x: .35 }), t += 33); assert.ok(out.at[0] > .6); assert.equal(hand(points()).up.join(), 'true,true,true,true');
  const f = points({ up: [0, 0, 0, 0], gap: .3 }); assert.ok(hand(f).fist); assert.equal(m.put(f, t += 33).on, false);
});
test('a sign counts once, after it was held', async () => {
  const { Signs } = await load(), s = new Signs(); let n = 0, t = 0; for (let i = 0; i < 60; i++) if (s.put([{ sign: 'Thumb_Up', sure: .9 }], t += 50).now) n++; assert.equal(n, 1);
  const q = new Signs(); n = 0; for (let i = 0; i < 6; i++) if (q.put([{ sign: 'Thumb_Up', sure: .9 }], t += 50).now) n++; for (let i = 0; i < 20; i++) q.put([], t += 50); assert.equal(n, 0);
});
test('the real mouse wins while the hand is pinching too, and nothing stays pressed', async () => {
  const h = him({ on: { mouse: true } }); h.e.live = true; h.e.hand({ at: [.5, .5], press: 'left' }); await 0; await 0; h.did.length = 0; h.mouse(30, 30);
  assert.equal(h.e.hand({ at: [.5, .5] }), false); assert.deepEqual(h.did, [['up', 'left']]); assert.equal(h.e.hand({ at: [.5, .5], release: 'left' }), false); assert.equal(h.did.length, 1);
});
test('once he has asked, the window knows it at once, so he does not begin again from the start', () => {
  const h = him(); h.e.ask('asked'); assert.equal(h.values.eyesAsked, true); assert.equal(h.shown.at(-1).do, 'state'); assert.equal(h.shown.at(-1).view.asked, true);
});
test('an empty hand is not an umbrella, but a cup in a hand is a cup', async () => {
  const { frame, apart } = await load(), h = frame(points()), box = [h[0] - .01, h[1] - .02, h[2] + .02, h[3] + .04]; assert.deepEqual(apart([{ name: 'umbrella', box }, { name: 'cup', box: [h[0] + .02, h[1] - .25, .1, .3] }, { name: 'person', box: [0, 0, 1, 1] }], [h]).map((x) => x.name), ['cup', 'person']);
});
test('being there, leaving, and things that flicker', async () => {
  const { Presence, Things, called, row, single } = await load(), p = new Presence({ come: 500, go: 2000 }); let t = 0; const l = []; for (let i = 0; i < 100; i++) { const r = p.put(i < 20 || i > 70 ? 1 : 0, t += 100); if (r) l.push(r.here); } assert.deepEqual(l, [true, false, true]);
  const k = new Things(); k.put([{ name: 'cup' }], 1); k.put([{ name: 'cup' }, { name: 'dog' }], 2); k.put([{ name: 'cup' }], 3); k.put([{ name: 'cup' }], 4); assert.deepEqual(k.sure(), [{ name: 'cup', count: 1 }]); assert.deepEqual(single([{ name: 'cat', sure: .5, box: [.1, .1, .3, .4] }, { name: 'dog', sure: .8, box: [.11, .1, .3, .4] }, { name: 'cat', sure: .6, box: [.6, .1, .3, .4] }]).map((x) => x.name), ['dog', 'cat']); assert.equal(row(['a cup', 'a dog', 'a phone']), 'a cup, a dog and a phone'); assert.equal(called({ name: 'cell phone' }), 'a phone'); assert.equal(called({ name: 'knife', count: 2 }), 'two knives');
});

test('whoever is looked at only now and then does not fade between two looks', async () => {
  const { Seen, there } = await import('../app/ui/seen.js'), face = Array.from({ length: 478 * 3 }, () => .5), look = (every) => { const s = new Seen({ moved() {} }); let t = 1000; for (let i = 0; i < 8; i++) { s.put('face', [face], t); t += every; } return there(s.faces[0], t); };
  assert.equal(look(60), 1); assert.equal(look(700), 1); assert.equal(look(1200), 1);
  const s = new Seen({ moved() {} }); s.put('face', [face], 1000); s.put('face', [face], 1060); s.glide(1900); assert.equal(s.faces.length, 0);
});

test('TiTech Man stands like somebody heavy: his feet never move, and he looks around calmly', async () => {
  const { stand, gaze, bones } = await import('../app/ui/suit.js'); const at = (t) => bones(stand(t, { look: gaze(t) })), a = at(0); let far = 0, fast = 0;
  for (let t = 0; t < 60; t += .05) { const b = at(t); for (const i of [0, 1]) assert.deepEqual(b.foot[i].at, a.foot[i].at); for (const k of ['torso', 'pad', 'arm', 'hand']) b[k].forEach((q, i) => { far = Math.max(far, Math.hypot(...q.at.map((v, n) => v - a[k][i].at[n]))); }); fast = Math.max(fast, Math.abs(gaze(t + .05) - gaze(t)) / .05); }
  assert.ok(far > .002 && far < .015, 'he is alive, but he does not sway: ' + far); assert.ok(fast < .6, 'his head turns slowly: ' + fast);
});

test('who stands still is still, and a real move is followed at once', async () => {
  const { Seen } = await import('../app/ui/seen.js'), s = new Seen({ moved() {} }), body = (dx, shake) => Array.from({ length: 132 }, (_, i) => i % 4 === 3 ? 1 : i % 4 === 0 ? .3 + (i % 28) / 100 + dx + shake() : .5 + shake()); let seed = 7; const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * .006, none = () => 0;
  let now = 1000, was = null, seen = 0, shown = 0, last = null; for (let i = 0; i < 240; i++, now += 16) { if (i % 5 === 0) { const b = body(0, noise); if (was) seen += Math.abs(b[48] - was[48]); was = b; s.put('body', [b], now); } s.glide(now); const x = s.bodies[0].now[48]; if (last !== null && i > 20) shown += Math.abs(x - last); last = x; }
  assert.ok(shown < seen * .3, 'trembling is not shown: ' + (shown / seen).toFixed(2)); const from = s.bodies[0].now[48], to = body(.15, none); for (let i = 0; i < 15; i++, now += 16) { if (i % 5 === 0) s.put('body', [to], now); s.glide(now); } assert.ok((s.bodies[0].now[48] - from) / (to[48] - from) > .85, 'after a quarter of a second he is there: ' + (s.bodies[0].now[48] - from) / (to[48] - from));
});
