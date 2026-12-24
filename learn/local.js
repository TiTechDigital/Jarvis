'use strict';
// Runs the server on this computer, to try it out. Without DATABASE_URL it keeps everything in memory and forgets it at the end.
const http = require('http'), { makeServer, memory, postgres } = require('./server');
function serve({ port = 0, host = '127.0.0.1', ...o } = {}) {
  const from = new WeakMap(), db = o.db || memory(o), handle = makeServer({ db, now: o.now, log: o.log, address: o.address || ((r) => from.get(r)) });
  const s = http.createServer(async (q, a) => { const r = new Request(`http://${host}${q.url}`, { method: q.method, headers: Object.fromEntries(Object.entries(q.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)])), ...(q.method === 'GET' || q.method === 'HEAD' ? {} : { body: q, duplex: 'half' }) }); from.set(r, q.socket.remoteAddress); const x = await handle(r); a.writeHead(x.status, Object.fromEntries(x.headers)); a.end(Buffer.from(await x.arrayBuffer())); });
  return new Promise((ok) => s.listen(port, host, () => ok({ db, url: `http://${host}:${s.address().port}`, close: () => new Promise((k) => { s.closeAllConnections(); s.close(k); }) })));
}
module.exports = { serve };
if (require.main === module) { const url = process.env.DATABASE_URL, db = url ? postgres(new (require('pg').Pool)({ connectionString: url, max: 4 })) : undefined; serve({ port: +process.env.PORT || 8790, db, log: console.log }).then((s) => console.log(`${s.url}  (${url ? 'with a database' : 'in memory only'})`)); }
