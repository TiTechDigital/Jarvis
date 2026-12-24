'use strict';
// The meeting point: it passes sealed letters on, and that is all it does.
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto');
const { meeting, boxOf } = require('../meet/server'), rnd = () => crypto.randomBytes(32).toString('base64url');
const up = async (o, t) => { const s = meeting(o); await new Promise((k) => s.listen(0, '127.0.0.1', k)); t.after(() => s.leave()); return { s, at: `http://127.0.0.1:${s.address().port}` }; };
/** Somebody waiting at a box: gives back what arrives, line by line. */
async function wait(at, token, id = boxOf(token)) { const r = await fetch(`${at}/box/${id}`, { headers: { Authorization: `Bearer ${token}` } }); if (!r.ok) return { status: r.status }; const rd = r.body.getReader(); let buf = ''; return { status: 200, line: async () => { for (;;) { const i = buf.indexOf('\n'); if (i >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) return JSON.parse(l); continue; } const { done, value } = await rd.read(); if (done) return null; buf += Buffer.from(value).toString(); } }, leave: () => rd.cancel() }; }
const put = (at, id, m) => fetch(`${at}/box/${id}`, { method: 'POST', body: typeof m === 'string' ? m : JSON.stringify(m) });

test('a letter reaches the owner of the box, and nobody else can open it', async (t) => {
  const { at } = await up({}, t), mine = rnd(), w = await wait(at, mine); assert.deepEqual(await w.line(), { up: 1 });
  assert.equal((await put(at, boxOf(mine), { n: 'a', c: 'b', to: 'x' })).status, 204); assert.deepEqual(await w.line(), { n: 'a', c: 'b', to: 'x' });
  assert.equal((await wait(at, rnd(), boxOf(mine))).status, 403); assert.equal((await fetch(`${at}/box/${boxOf(mine)}`)).status, 403); await w.leave();
});
test('nobody home, nonsense and letters that are too big', async (t) => {
  const { at } = await up({}, t), mine = rnd(); assert.equal((await put(at, boxOf(mine), { n: 'a', c: 'b' })).status, 404); const w = await wait(at, mine); await w.line();
  for (const m of ['{', '[]', 'null', '{"n":1,"c":"x"}', '{"n":"x"}']) assert.equal((await put(at, boxOf(mine), m)).status, 400, m); const big = await put(at, boxOf(mine), { n: 'a', c: 'x'.repeat(70000) }).then((r) => r.status, () => 413); assert.equal(big, 413);
  assert.equal((await put(at, 'short', { n: 'a', c: 'b' })).status, 405); assert.equal((await fetch(`${at}/box/${boxOf(mine)}`, { method: 'DELETE' })).status, 405); await w.leave();
});
test('the computer comes back: the new line takes the place of the old one', async (t) => {
  const { at, s } = await up({}, t), mine = rnd(), a = await wait(at, mine); await a.line(); const b = await wait(at, mine); await b.line(); assert.equal(await a.line(), null, 'the old one ends');
  await put(at, boxOf(mine), { n: '1', c: '2' }); assert.deepEqual(await b.line(), { n: '1', c: '2' }); await b.leave(); for (let i = 0; i < 50 && s.boxes.size; i++) await new Promise((k) => setTimeout(k, 10)); assert.equal(s.boxes.size, 0, 'nothing is left behind');
});
test('one visitor cannot keep everybody else out', async (t) => {
  const { at } = await up({ pace: 12, each: 3 }, t), l = []; for (let i = 0; i < 4; i++) l.push(await wait(at, rnd())); assert.deepEqual(l.map((x) => x.status), [200, 200, 200, 429]); let last; for (let i = 0; i < 10; i++) last = (await fetch(`${at}/ok`)).status; assert.equal(last, 429); for (const x of l) await x.leave?.();
  const p = await up({ pace: 2, proxied: true }, t), ask = (ip) => fetch(`${p.at}/ok`, { headers: { 'X-Forwarded-For': `6.6.6.6, ${ip}` } }).then((r) => r.status); assert.deepEqual([await ask('1.1.1.1'), await ask('1.1.1.1'), await ask('1.1.1.1'), await ask('2.2.2.2')], [200, 200, 429, 200], 'behind a proxy the visitor counts, and what a visitor writes in front does not');
});
test('the relay password ends by itself, and is only given out with a relay', async (t) => {
  const a = await up({ stun: ['stun:s.example:3478'] }, t); assert.deepEqual(await (await fetch(`${a.at}/ice`)).json(), [{ urls: ['stun:s.example:3478'] }]);
  const o = { turn: ['turn:t.example:3478'], secret: 'hush' }, b = await up(o, t), mine = rnd(), ask = async (at, id) => (await fetch(`${at}/ice${id ? `?box=${id}` : ''}`)).json(); assert.deepEqual([await ask(b.at), await ask(b.at, boxOf(mine))], [[], []], 'not for strangers, and not for a computer that is not here'); const w = await wait(b.at, mine); await w.line(); const [x] = await ask(b.at, boxOf(mine)), until = Number(x.username.split(':')[0]) - Date.now() / 1000; assert.ok(until > 5 * 3600 && until < 6.1 * 3600); assert.equal(x.credential, crypto.createHmac('sha1', 'hush').update(x.username).digest('base64')); await w.leave();
  const c = await up({ ...o, only: [boxOf(mine)] }, t), other = rnd(), w1 = await wait(c.at, mine), w2 = await wait(c.at, other); await w1.line(); await w2.line(); assert.equal((await ask(c.at, boxOf(mine))).length, 1); assert.deepEqual(await ask(c.at, boxOf(other)), [], 'with a list, only for those on it'); await w1.leave(); await w2.leave();
});
test('the page of the phone: only its own files, and no foreign scripts', async (t) => {
  const { at } = await up({}, t), r = await fetch(`${at}/`), html = await r.text(); assert.match(r.headers.get('content-type'), /html/); assert.match(r.headers.get('content-security-policy'), /default-src 'none'; script-src 'self'/); assert.ok(!/<script(?![^>]*src=)|\son\w+=|style=|https?:\/\//.test(html), 'nothing inline, nothing from elsewhere');
  for (const [, f] of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.equal((await fetch(`${at}/${f}`)).status, 200, f); for (const f of ['/../server.js', '/..%2fserver.js', '/server.js', '/%2e%2e/README.md', '/nothing']) assert.equal((await fetch(at + f)).status, 404, f);
});
