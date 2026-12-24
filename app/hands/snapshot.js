'use strict';
// How a project looked before Claude worked on it. Afterwards only the old versions of what changed are kept, so it stays small,
// and one sentence brings the project back. A file you changed yourself since then is left alone.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), P = fs.promises;
// These are made again by the tools themselves, and .git is yours.
const SKIP = new Set(['node_modules', '.git', '.next', '.nuxt', '.svelte-kit', '.cache', '.turbo', '.parcel-cache', '.gradle', 'target', 'venv', '.venv', '__pycache__']), MADE = new Set(['dist', 'build', 'out', 'coverage']);
const MOST = 6000, BYTES = 200e6, BIG = 25e6;
async function sum(f) { try { const s = await P.lstat(f); if (!s.isFile()) return s.isDirectory() ? 'folder' : 'link'; if (s.size > BIG) return `${s.size}-${Math.round(s.mtimeMs)}`; return crypto.createHash('sha256').update(await P.readFile(f)).digest('hex').slice(0, 32); } catch { return null; } }

/** Every file and folder in there, with / between the names. Links are not followed. Null when it is too much. */
async function walk(dir, skip = SKIP) {
  const files = new Map(), dirs = []; let bytes = 0; const todo = [''];
  while (todo.length) { const d = todo.pop(); let l; try { l = await P.readdir(path.join(dir, d), { withFileTypes: true }); } catch { continue; } for (const e of l) { const rel = d ? `${d}/${e.name}` : e.name; if (e.isDirectory()) { if (!skip.has(e.name)) { dirs.push(rel); todo.push(rel); } } else if (e.isFile()) { let s; try { s = await P.stat(path.join(dir, rel)); } catch { continue; } files.set(rel, { size: s.size, at: s.mtimeMs }); if (s.size <= BIG) bytes += s.size; if (files.size > MOST || bytes > BYTES) return null; } } }
  return { files, dirs };
}
/** Before the job. Returns what after() needs, or null when the project is too big to copy. */
async function before(dir, store) {
  let skip = SKIP, w = await walk(dir); if (!w) { skip = new Set([...SKIP, ...MADE]); w = await walk(dir, skip); } if (!w) return null; await P.mkdir(store, { recursive: true }); const files = {}; let n = 0;
  for (const [f, s] of w.files) { const was = s.size > BIG ? '' : String(n++); if (was) try { await P.copyFile(path.join(dir, f), path.join(store, was), fs.constants.COPYFILE_FICLONE); } catch { continue; } files[f] = { was, size: s.size, at: s.at }; }
  return { dir, store, files, dirs: w.dirs, skip: [...skip], fresh: !w.files.size };
}
/** After the job: what is different now. */
async function after(b) {
  const w = await walk(b.dir, new Set(b.skip)) || { files: new Map(Object.entries(b.files).filter(([f]) => fs.existsSync(path.join(b.dir, f)))), dirs: b.dirs }, out = [];
  for (const [f, o] of Object.entries(b.files)) {
    const s = w.files.get(f), full = path.join(b.dir, f), old = o.was ? path.join(b.store, o.was) : ''; if (!s) { out.push({ f, was: o.was, now: null, ...(old ? {} : { big: true }) }); continue; }
    const now = s.size === o.size && s.at === o.at ? null : await sum(full); if (now === null || (old && now === await sum(old))) { if (old) await P.rm(old, { force: true }); continue; } out.push({ f, was: o.was, now, ...(old ? {} : { big: true }) });
  }
  for (const f of w.files.keys()) if (!b.files[f]) out.push({ f, was: null, now: await sum(path.join(b.dir, f)) });
  const had = new Set(b.dirs); return { dir: b.dir, store: b.store, files: out, dirs: w.dirs.filter((d) => !had.has(d)), fresh: b.fresh };
}
const inside = (dir, f) => { const p = path.resolve(dir, f); if (!p.startsWith(path.resolve(dir) + path.sep)) return null; let d = path.dirname(p); while (!fs.existsSync(d)) d = path.dirname(d); try { const r = fs.realpathSync(d), top = fs.realpathSync(dir); return r === top || r.startsWith(top + path.sep) ? p : null; } catch { return null; } };
/** Puts it back. What is there now goes to `store`, so that this can be taken back too. kept: changed by you since, or too big. */
async function back(x, store) {
  const done = [], kept = []; let n = 0; await P.mkdir(x.dir, { recursive: true }); await P.mkdir(store, { recursive: true });
  for (const c of x.files) {
    const p = inside(x.dir, c.f); if (!p || c.big) { kept.push(c.f); continue; } const cur = await sum(p); if (cur !== c.now) { if (cur !== null || c.was !== null) kept.push(c.f); continue; }
    const keep = cur === null ? null : String(n++); if (keep !== null) { if (cur.includes('-')) { kept.push(c.f); continue; } await P.copyFile(p, path.join(store, keep)); }
    if (c.was === null) await P.rm(p, { force: true }); else { await P.mkdir(path.dirname(p), { recursive: true }); await P.copyFile(path.join(x.store, c.was), p); } done.push({ f: c.f, was: keep, now: c.was === null ? null : await sum(p) });
  }
  for (const d of [...(x.dirs || [])].sort((a, b) => b.length - a.length)) try { fs.rmdirSync(path.join(x.dir, d)); } catch {}   // only when nothing is left in it
  return { kept, way: { dir: x.dir, store, files: done, dirs: [], fresh: false } };
}
/** Nothing in there was touched since, and nothing of yours was added. */
async function same(x) { const w = await walk(x.dir); if (!w) return false; const mine = new Map(x.files.map((c) => [c.f, c.now])); if (w.files.size !== [...mine.values()].filter((v) => v !== null).length) return false; for (const f of w.files.keys()) if (!mine.has(f) || await sum(path.join(x.dir, f)) !== mine.get(f)) return false; return true; }
module.exports = { before, after, back, sum, same, SKIP };
