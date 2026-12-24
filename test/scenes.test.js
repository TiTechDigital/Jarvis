'use strict';
// The scenes he draws with one brush: they move on every computer, and take it easy where there is no graphics card.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const load = (f) => import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, '..', 'app', 'ui', f)).toString('base64'));
let due = [], now = 0, drawn = 0; const brush = new Proxy({}, { get: (o, k) => k === 'clearRect' ? () => { drawn++; } : k in o ? o[k] : /Gradient/.test(k) ? () => ({ addColorStop() {} }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
const part = (x = {}) => ({ clientWidth: 800, clientHeight: 500, offsetTop: 300, offsetLeft: 400, offsetWidth: 380, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} }, children: [], getContext: () => brush, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], lastChild: { focus() {} }, replaceChildren(...k) { this.children = k; this.lastChild = k.at(-1); }, append() {}, contains: () => false, focus() {}, animate() {}, setAttribute() {}, removeAttribute() {}, ...x });
Object.assign(globalThis, { addEventListener() {}, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, requestAnimationFrame: (f) => { due = [f]; return 1; }, cancelAnimationFrame: () => { due = []; }, getComputedStyle: () => ({ getPropertyValue: () => '#ffffff' }), Path2D: class { moveTo() {} lineTo() {} }, document: { body: part(), activeElement: null, createElementNS: () => ({ setAttribute() {}, getTotalLength: () => 300, getPointAtLength: (x) => ({ x: x - 130, y: 0 }) }) } });
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
const seconds = (s) => { drawn = 0; for (let i = 0; i < s * 60; i++) { now += 1000 / 60; const l = due; due = []; for (const f of l) f(now); } return drawn / s; }, page = () => { const all = {}; return { box: part({ addEventListener() {} }), $: (s) => all[s] ||= part({ children: s === 'ol' ? [] : [] }), el: (t, x, ...k) => part({ ...x, firstChild: k[0], children: k }) }; };

test('your voice', async () => {
  const { Voice } = await load('who.js'), view = { stage: 'read', at: 1, strands: [Array(192).fill(0.05)], ayes: [], line: 'One two', lines: 5, hint: '', here: true };
  for (const [soft, least, most] of [[false, 55, 61], [true, 8, 13]]) { const v = new Voice({ ...page(), ask() {}, opened: () => true, closed() {}, level: () => 0.1, chime() {}, name: () => '', soft }); v.got({ open: true, view }); seconds(2); const n = seconds(2); assert.ok(n >= least && n <= most, `${soft ? 'weak' : 'normal'} computer: ${n} pictures a second`); v.close(); assert.equal(seconds(1), 0, 'closed means it draws nothing'); }
});
test('what is new', async () => {
  const { WhatsNew, LINES } = await load('whatsnew.js'), { THINGS } = require('../app/main/news'), list = THINGS.map(({ k, name, title, text, ask }) => ({ k, name, title, text, ask })); let loud = 0.5;
  for (const k of Object.keys(LINES)) assert.ok(/^M-130 0/.test(LINES[k]) && /130 0$/.test(LINES[k]), `${k} hangs on the thread`);
  for (const [soft, talks, waits] of [[false, [18, 34], [12, 22]], [true, [8, 13], [2, 5]]]) {
    const asked = [], n = new WhatsNew({ ...page(), soft, still: () => false, voice: () => new Float32Array(32).fill(loud), ready: () => true, opened() {}, closed() {}, ask: (...a) => asked.push(a.slice(1).join(' ')) }), view = { on: true, at: 0, list, small: ['One'] }, between = (x, [a, b], w) => assert.ok(x >= a && x <= b, `${soft ? 'weak' : 'normal'} computer, ${w}: ${x} pictures a second`);
    loud = 0.5; n.got({ open: true, view }); assert.deepEqual(asked, ['up']); n.got({ go: true, view }); seconds(4); assert.equal(n.drawn[0], 1, 'the drawing is finished'); between(seconds(3), talks, 'talking'); loud = 0; between(seconds(3), waits, 'waiting'); n.got({ view: { ...view, at: 1 } }); seconds(4); assert.equal(n.pos, 1); n.got({ open: false, view }); assert.equal(seconds(1), 0, 'closed means it draws nothing');
  }
});
