'use strict';
// Downloads big files once, checks them against a known fingerprint, unpacks them.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const WIN = process.platform === 'win32';
let doFetch = (...a) => fetch(...a);
const useFetch = (f) => { doFetch = f; };
/** Some parts are put together on this computer from what was loaded. */
let make = async (what, from, to) => require(`../voice/${what}/make`).make(from, to);
const useMaker = (f) => { make = f; };

async function hashFile(file, algo, enc) {
  const h = crypto.createHash(algo);
  for await (const c of fs.createReadStream(file)) h.update(c);
  return h.digest(enc);
}

let slow = 1;   // the tests do not wait
const pause = (ms, signal) => new Promise((k) => { const t = setTimeout(k, ms * slow); signal?.addEventListener('abort', () => { clearTimeout(t); k(); }, { once: true }); });
async function download(item, dest, onProgress = () => {}, signal) {
  const part = dest + '.part';
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let last, rest = 0;   // rest: the server is busy and says how long to leave it alone
  for (let attempt = 0; attempt < 5; attempt++) {
    if (signal?.aborted) throw new Error('Download cancelled');
    try {
      let have = 0; try { have = fs.statSync(part).size; } catch {}
      if (item.size && have > item.size) { fs.rmSync(part); have = 0; }
      if (!item.size || have < item.size) {
        const r = await doFetch(item.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal, redirect: 'follow' });
        if (r.status === 429 || r.status === 503) { rest = Math.min(90, Math.max(20, +r.headers.get('retry-after') || 30)) * 1000; r.body?.cancel?.().catch(() => {}); throw new Error('The download server is busy'); }
        if (r.status !== 200 && r.status !== 206) throw new Error(`The download server answered ${r.status}`);
        if (r.status === 200) have = 0;
        const total = item.size || have + Number(r.headers.get('content-length') || 0);
        const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
        let bad = null; out.on('error', (e) => { bad = e; }); const reader = r.body.getReader(); let shown = 0;
        try {
          for (;;) {
            const { done, value } = await reader.read(); if (done) break;
            if (bad) throw bad; if (!out.write(value)) await new Promise((k) => { const go = () => { out.off('drain', go); out.off('close', go); k(); }; out.on('drain', go); out.on('close', go); });
            have += value.length; const now = Date.now(); if (now - shown > 150) { shown = now; onProgress(have, total); }
          }
        } finally { await new Promise((k) => out.end(k)); }
        onProgress(have, total);
      }
      const [algo, enc, want] = item.sha256 ? ['sha256', 'hex', item.sha256] : ['sha512', 'base64', item.sha512];
      const got = await hashFile(part, algo, enc);
      if (got !== want) { fs.rmSync(part, { force: true }); throw new Error('The downloaded file did not match its fingerprint'); }
      fs.renameSync(part, dest); return dest;
    } catch (e) { last = e; if (signal?.aborted) throw e; if (attempt < 4) await pause(rest || 800 * (attempt + 1), signal); rest = 0; }
  }
  throw last;
}

const run = (cmd, args, opts = {}) => new Promise((ok, no) => {
  const p = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], ...opts }); let err = '';
  p.stderr.on('data', (d) => { err += d; }); p.on('error', no);
  p.on('close', (c) => c === 0 ? ok() : no(new Error(`Unpacking failed (${path.basename(cmd)} ${c}) ${err.slice(-300)}`)));
});

async function unpack(file, dir) {
  const tmp = dir + '.new'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  if (WIN) {
    // Two steps: the outer compression, then the tar inside it.
    const z = path.join(__dirname, '..', 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe'), mid = tmp + '.tar.d';
    fs.rmSync(mid, { recursive: true, force: true });
    await run(z, ['x', '-y', '-bd', `-o${mid}`, file]);
    const tar = fs.readdirSync(mid)[0];
    await run(z, ['x', '-y', '-bd', `-o${tmp}`, path.join(mid, tar)]);
    fs.rmSync(mid, { recursive: true, force: true });
  } else await run('tar', ['xf', file, '-C', tmp, '--no-same-owner']);
  fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
}

/** One of several files that is already here from an earlier try does not have to be loaded again. */
const same = async (f, file) => { try { return fs.statSync(file).size === f.size && await hashFile(file, 'sha256', 'hex') === f.sha256; } catch { return false; } };
async function install(item, root, onProgress, signal) {
  const dir = path.join(root, item.id), stamp = path.join(dir, '.ok'), tag = item.sha256 || item.sha512;
  if (isInstalled(item, root)) return dir;
  const all = item.files || [item], got = all.map((f) => path.join(root, f.url.split('/').pop())), file = got[0]; let before = 0;
  for (const [i, f] of all.entries()) { if (!(await same(f, got[i]))) await download(f, got[i], (a, b) => onProgress?.({ stage: 'download', done: before + a, total: item.files ? item.size : b }), signal); before += f.size || 0; }
  onProgress?.({ stage: 'unpack' });
  if (item.make) { const tmp = dir + '.new'; fs.rmSync(tmp, { recursive: true, force: true }); await make(item.make, item.files ? got : file, tmp); fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir); } else if (item.file) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); fs.renameSync(file, path.join(dir, path.basename(file))); } else await unpack(file, dir);
  fs.writeFileSync(stamp, tag); for (const f of got) fs.rmSync(f, { force: true });
  return dir;
}
function isInstalled(item, root) {
  try { return fs.readFileSync(path.join(root, item.id, '.ok'), 'utf8') === (item.sha256 || item.sha512); } catch { return false; }
}
module.exports = { hashFile, download, install, isInstalled, unpack, useFetch, useMaker, hurry: () => { slow = 0.001; } };
