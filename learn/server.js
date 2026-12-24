'use strict';
// The small server between the Jarvises and what they learned together. It speaks three sentences and knows nobody:
//   POST /lessons  {"lessons":[["way/windows/spotify/search/ctrl+k","<mark>",3,0], ...]}   what worked, and how often it did or did not
//   POST /forget   {"lessons":[["way/windows/spotify/search/ctrl+k","<mark>"], ...]}       delete that again
//   GET  /lessons  what is sure enough for everybody
// It checks every line against the same word lists as the program, and the database checks them once more. No names, no accounts, no cookies.
// The address of a computer is only counted in memory, scrambled with a word that is thrown away every day. It is never written down.
const crypto = require('crypto'), WORDS = require('./words.json');
const MOST = 150, BIG = 24000, MARK = /^[A-Za-z0-9_-]{22}$/, HOUR = 3600e3, count = (n) => Number.isInteger(n) && n >= 0 && n <= 20;
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'", 'strict-transport-security': 'max-age=31536000' };

const LISTS = Object.fromEntries(Object.entries(WORDS).map(([k, l]) => [k, new Set(l.split(' '))])), SHAPE = { way: ['system', 'program', 'want', 'keys'], open: ['system', 'program', 'how'], fix: ['tool', 'problem', 'cure'], ask: ['job', 'about'] };
/** The same question the program asks before anything leaves the computer. */
const valid = (t) => { if (typeof t !== 'string' || t.length > 90) return false; const [k, ...a] = t.split('/'), s = Object.hasOwn(SHAPE, k) && SHAPE[k]; return !!s && a.length === s.length && a.every((w, i) => LISTS[s[i]].has(w)); };

/** Counts in memory. No address is kept, only its scrambled form, and that until midnight. */
class Pace {
  constructor(now) { this.now = now; this.day = ''; }
  turn() { const d = new Date(this.now()).toISOString().slice(0, 10); if (d !== this.day) { this.day = d; this.salt = crypto.randomBytes(16); this.asks = new Map(); this.told = new Map(); } }
  who(address) { this.turn(); return crypto.createHmac('sha256', this.salt).update(String(address || '?')).digest('base64').slice(0, 16); }
  /** At most so many in an hour. */
  may(w, what, most) { const k = `${w}${what}${Math.floor(this.now() / HOUR)}`, n = (this.asks.get(k) || 0) + 1; if (this.asks.size > 200000) this.asks.clear(); this.asks.set(k, n); return n <= most; }
  /** One line counts once a day from the same place, so nobody can play three people at home. */
  first(w, t, mark) { const k = `${w}${t}`, had = this.told.get(k); if (had) return had === mark; if (this.told.size > 500000) this.told.clear(); this.told.set(k, mark); return true; }
}

/** db: { give(rows), forget(rows), sure(), numbers(), tidy() }. address(request) tells where a request comes from. */
function makeServer({ db, address = () => '', now = () => Date.now(), log = () => {} }) {
  const pace = new Pace(now); let list = null, at = 0, tidied = '';
  const say = (status, body, more = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...HEAD, 'cache-control': 'no-store', ...more } });
  const lessons = async () => {
    if (!list || now() - at > HOUR / 6) { const l = (await db.sure()).filter((x) => valid(x[0])), body = JSON.stringify(l); list = { l, tag: crypto.createHash('sha256').update(body).digest('base64url').slice(0, 22) }; at = now(); const d = new Date(now()).toISOString().slice(0, 10); if (d !== tidied) { tidied = d; await db.tidy(); } } return list;
  };
  /** Reads no more than it has to. */
  const read = async (r) => { if (+r.headers.get('content-length') > BIG) return null; let n = 0; const parts = []; if (!r.body) return null; for await (const c of r.body) { n += c.length; if (n > BIG) return null; parts.push(Buffer.from(c)); } try { const x = JSON.parse(Buffer.concat(parts).toString('utf8')); return Array.isArray(x?.lessons) && x.lessons.length && x.lessons.length <= MOST ? x.lessons : null; } catch { return null; } };
  return async function handle(request) {
    try {
      const url = new URL(request.url), p = url.pathname.replace(/\/+$/, '') || '/', m = request.method, w = pace.who(address(request));
      if (m === 'GET' && p === '/lessons') {
        if (!pace.may(w, 'get', 60)) return say(429, { error: 'later' }); const x = await lessons(), tag = `"${x.tag}"`, more = { etag: tag, 'cache-control': 'public, max-age=600' };
        return (request.headers.get('if-none-match') || '').replace(/^W\//, '') === tag ? say(304, null, more) : say(200, { tag: x.tag, lessons: x.l }, more);
      }
      if (m === 'GET' && p === '/numbers') return pace.may(w, 'get', 60) ? say(200, { ...(await db.numbers()), shared: (await lessons()).l.length }) : say(429, { error: 'later' });
      if (m === 'POST' && (p === '/lessons' || p === '/forget')) {
        const give = p === '/lessons'; if (!pace.may(w, p, give ? 20 : 60)) return say(429, { error: 'later' }); const l = await read(request);
        if (!l || !l.every((x) => Array.isArray(x) && x.length === (give ? 4 : 2) && valid(x[0]) && typeof x[1] === 'string' && MARK.test(x[1]) && (!give || (count(x[2]) && count(x[3]) && x[2] + x[3] > 0)))) return say(400, { error: 'not a lesson' });
        if (!give) return say(200, { forgot: await db.forget(l) }); const now1 = l.filter((x) => pace.first(w, x[0], x[1])), later = l.filter((x) => !now1.includes(x)).map((x) => x[0]); return say(200, { took: now1.length ? await db.give(now1) : 0, later });
      }
      return say(p === '/lessons' || p === '/forget' || p === '/numbers' ? 405 : 404, { error: 'nothing here' });
    } catch (e) { log(`${request.method}: ${e.code || e.name || 'error'}${e.why ? `, ${e.why}` : ''}`); return say(503, { error: 'not now' }); }   // never what was sent, and never from where. A reason comes only from the sign-in, before the database has seen a line
  };
}

/** The same rules without a database, to try it out. */
function memory({ people = 3, days = 2, score = 70, now = () => Date.now() } = {}) {
  const seen = new Map(), day = () => new Date(now()).toISOString().slice(0, 10);
  return {
    seen, give: async (l) => { for (const [t, m, good, bad] of l) { const k = `${t} ${m}`, was = seen.get(k); seen.set(k, { t, good, bad, first: was?.first || day(), day: day() }); } return l.length; }, forget: async (l) => l.filter(([t, m]) => seen.delete(`${t} ${m}`)).length,
    sure: async () => { const by = new Map(); for (const x of seen.values()) { const y = by.get(x.t) || { n: 0, good: 0, days: new Set() }; y.n++; if (x.good > x.bad) y.good++; y.days.add(x.first); by.set(x.t, y); } return [...by].filter(([, y]) => y.good >= people && y.days.size >= days && 100 * y.good / y.n >= score).map(([t, y]) => [t, y.good, Math.round(100 * y.good / y.n)]).sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0].localeCompare(b[0])); },
    numbers: async () => ({ lessons: new Set([...seen.values()].map((x) => x.t)).size, experiences: seen.size, today: [...seen.values()].filter((x) => x.first === day()).length }), tidy: async () => 0,
  };
}

/** The real one. Every call gives up all rights first and keeps only those of the door: five functions, and no table. ask(sql, value) brings the one answer. */
const DOOR = ['set local role jarvis_door', "set local statement_timeout = '8s'"];
const calls = (ask) => ({
  give: (l) => ask('select to_jsonb(learn.give($1::jsonb)) as n', JSON.stringify(l)), forget: (l) => ask('select to_jsonb(learn.forget($1::jsonb)) as n', JSON.stringify(l)), numbers: () => ask('select learn.numbers() as n'), tidy: () => ask('select to_jsonb(learn.tidy()) as n'),
  sure: () => ask("select coalesce(jsonb_agg(jsonb_build_array(lesson, worked, percent) order by worked desc, percent desc, lesson), '[]') as n from learn.sure()"),
});
/** Over a normal connection. */
const postgres = (pool) => calls(async (sql, ...args) => { const c = await pool.connect(); let bad; try { await c.query('begin'); for (const x of DOOR) await c.query(x); const r = await c.query(sql, args); await c.query('commit'); return r.rows[0].n; } catch (e) { bad = e; await c.query('rollback').catch((x) => { bad = x; }); throw e; } finally { c.release(bad && !bad.severity ? bad : undefined); } });
/** Over the web, as Neon offers it next to its databases: all lines in one go, and all or nothing. No package needed. */
const neon = (address, get = fetch) => {
  const u = new URL(address), at = `https://${u.hostname.replace(/^[^.]+\./, 'api.')}/sql`;
  return calls(async (sql, ...params) => {
    const r = await get(at, { method: 'POST', headers: { 'content-type': 'application/json', 'Neon-Connection-String': u.href, 'Neon-Raw-Text-Output': 'true', 'Neon-Array-Mode': 'true' }, body: JSON.stringify({ queries: [...DOOR.map((query) => ({ query, params: [] })), { query: sql, params }] }), signal: AbortSignal.timeout(12000) });
    if (!r.ok) { const x = await r.json().catch(() => ({})), e = new Error('the database said no'); e.code = x?.code || r.status; if (!x?.code) e.why = String(x?.message || '').slice(0, 100); throw e; } return JSON.parse((await r.json()).results.at(-1).rows[0][0]);
  });
};
module.exports = { makeServer, memory, postgres, neon, valid, Pace };
