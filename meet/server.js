'use strict';
// The meeting point. A phone and a computer in different networks cannot find each other by themselves. Here they
// leave one sealed letter for each other, and from then on they talk directly.
// It keeps nothing on disk, has no accounts, and cannot read the letters: their key is only on the two devices.
//   node meet/server.js        settings come from the environment, see meet/README.md
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PAGE = path.join(__dirname, 'page'), BIG = 64 * 1024, BEAT = 20000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };
const SAFE = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin',
};
/** Whoever can show the token owns the box. Knowing the name of a box is enough to put something in, never to look inside. */
const boxOf = (token) => crypto.createHash('sha256').update(token).digest('base64url').slice(0, 22);

/** So many things a minute for each address, so that one visitor cannot keep everybody else out. */
class Pace {
  constructor(most) { this.most = most; this.seen = new Map(); }
  ok(who, now = Date.now()) { const x = this.seen.get(who); if (!x || now - x.at > 60000) { this.seen.set(who, { at: now, n: 1 }); return true; } return ++x.n <= this.most; }
  tidy(now = Date.now()) { for (const [k, x] of this.seen) if (now - x.at > 60000) this.seen.delete(k); }
}

function meeting({ stun = [], turn = [], secret = '', only = [], proxied = false, most = 5000, each = 20, pace = 240, beat = BEAT, log = () => {} } = {}) {
  const boxes = new Map(), open = new Map(), speed = new Pace(pace);
  const files = new Map(fs.readdirSync(PAGE, { recursive: true }).map(String).filter((f) => TYPES[path.extname(f)]).map((f) => ['/' + f.split(path.sep).join('/'), f])); files.set('/', 'index.html');
  const from = (q) => (proxied && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || q.socket.remoteAddress || '';
  const end = (r, code, body, type = 'application/json') => { r.writeHead(code, { ...SAFE, 'Cache-Control': 'no-store', ...(body === undefined ? {} : { 'Content-Type': type }) }); r.end(body); };

  /** Where the two learn how they look from outside, and the relay for networks that allow no direct way. Its password ends by itself after six hours.
   *  The relay costs traffic, so it is only for those who can name a computer that is waiting here right now, and if there is a list, one that is on it. */
  function ice(id) {
    const l = stun.length ? [{ urls: stun }] : []; if (!turn.length || !secret || !boxes.has(id) || (only.length && !only.includes(id))) return l;
    const username = `${Math.floor(Date.now() / 1000) + 6 * 3600}:jarvis`; return [...l, { urls: turn, username, credential: crypto.createHmac('sha1', secret).update(username).digest('base64') }];
  }
  function listen(q, r, id) {
    const token = /^Bearer ([\w-]{43})$/.exec(q.headers.authorization || '')?.[1], who = from(q); if (!token || boxOf(token) !== id) return end(r, 403, '{"error":"not your box"}');
    if (boxes.size >= most || (open.get(who) || 0) >= each) return end(r, 429, '{"error":"too many"}');
    boxes.get(id)?.end(); boxes.set(id, r); open.set(who, (open.get(who) || 0) + 1);
    r.writeHead(200, { ...SAFE, 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' }); r.write('{"up":1}\n');
    const t = setInterval(() => r.write('\n'), beat);
    r.on('close', () => { clearInterval(t); if (boxes.get(id) === r) boxes.delete(id); const n = open.get(who) - 1; if (n > 0) open.set(who, n); else open.delete(who); });
  }
  function put(q, r, id) {
    const l = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > BIG) { end(r, 413, '{"error":"too big"}'); q.destroy(); } else l.push(d); });
    q.on('end', () => { if (n > BIG) return; let m; try { m = JSON.parse(Buffer.concat(l).toString('utf8')); } catch { return end(r, 400, '{"error":"not a letter"}'); } if (!m || typeof m.c !== 'string' || typeof m.n !== 'string') return end(r, 400, '{"error":"not a letter"}'); const box = boxes.get(id); if (!box) return end(r, 404, '{"error":"nobody is there"}'); if (box.writableLength > 4 * BIG) { box.destroy(); return end(r, 404, '{"error":"nobody is there"}'); }   // it no longer reads its letters
      box.write(JSON.stringify(m) + '\n'); end(r, 204); });
  }
  const srv = http.createServer((q, r) => {
    const url = q.url.split('?')[0], id = /^\/box\/([\w-]{22})$/.exec(url)?.[1]; q.on('error', () => {}); r.on('error', () => {});
    if (!speed.ok(from(q))) return end(r, 429, '{"error":"slow down"}');
    if (id) return q.method === 'GET' ? listen(q, r, id) : q.method === 'POST' ? put(q, r, id) : end(r, 405);
    if (q.method !== 'GET' && q.method !== 'HEAD') return end(r, 405);
    if (url === '/ice') return end(r, 200, JSON.stringify(ice(/[?&]box=([\w-]{22})(?:&|$)/.exec(q.url)?.[1]))); if (url === '/ok') return end(r, 200, '{"ok":true}');
    const f = files.get(url); if (!f) return end(r, 404, 'There is nothing here.', 'text/plain'); const ext = path.extname(f);
    fs.readFile(path.join(PAGE, f), (e, b) => { if (e) return end(r, 404, 'There is nothing here.', 'text/plain'); r.writeHead(200, { ...SAFE, 'Content-Type': TYPES[ext], 'Content-Length': b.length, 'Cache-Control': ext === '.woff2' ? 'public, max-age=2592000' : 'no-cache' }); r.end(q.method === 'HEAD' ? undefined : b); });
  });
  srv.requestTimeout = 30000; srv.headersTimeout = 15000; const t = setInterval(() => speed.tidy(), 60000); t.unref(); srv.on('close', () => clearInterval(t));
  srv.leave = () => { for (const b of boxes.values()) b.end(); srv.close(); srv.closeAllConnections?.(); }; srv.boxes = boxes; log('ready'); return srv;
}
module.exports = { meeting, boxOf };

if (require.main === module) {
  const e = process.env, list = (s) => String(s || '').split(/[\s,]+/).filter(Boolean), port = Number(e.PORT) || 8790;
  const srv = meeting({ stun: e.STUN === undefined ? ['stun:stun.cloudflare.com:3478'] : list(e.STUN), turn: list(e.TURN), secret: e.TURN_SECRET || '', only: list(e.COMPUTERS), proxied: e.PROXIED === '1' });
  srv.listen(port, e.HOST || '127.0.0.1', () => console.log(`The meeting point is open on ${e.HOST || '127.0.0.1'}:${port}`)); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { srv.leave(); process.exit(0); });
}
