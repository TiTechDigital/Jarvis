'use strict';
// Starting, testing and stopping your own coding projects, without asking the big brain.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const { WRECK, PRIVATE } = require('./tools').risks;
const WIN = process.platform === 'win32', LOCAL = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):\d{2,5}[^\s"'<>\x1b]*/i, PLAIN = /\x1b\[[0-9;?]*[A-Za-z]/g;
const has = (...p) => fs.existsSync(path.join(...p)), read = (...p) => { try { return fs.readFileSync(path.join(...p), 'utf8'); } catch { return ''; } };

/** How a project starts and is tested, from what is in its folder, or from the notes when they still fit. */
function how(dir, noted = {}) {
  let pkg = null; try { pkg = JSON.parse(read(dir, 'package.json')); } catch {} const s = pkg?.scripts || {}, tool = has(dir, 'pnpm-lock.yaml') ? 'pnpm' : has(dir, 'yarn.lock') ? 'yarn' : has(dir, 'bun.lockb') || has(dir, 'bun.lock') ? 'bun' : 'npm', py = WIN ? 'python' : 'python3', out = { start: '', page: '', test: '', first: '' };
  const real = (c) => { const m = /^(?:npm|yarn|pnpm|bun) (?:run )?([\w:.-]+)/.exec(c || ''); return !c ? '' : m && !s[m[1]] && !/^(install|i|ci|exec|x|dlx)$/.test(m[1]) ? '' : c; };   // a script that no longer exists does not count
  const page = ['index.html', 'dist/index.html', 'public/index.html', 'build/index.html', 'src/index.html'].find((f) => has(dir, f)), script = ['dev', 'start', 'serve'].find((x) => s[x]), main = ['main.py', 'app.py', 'run.py', 'game.py'].find((f) => has(dir, f)), html = /^(?:open |start |xdg-open )?["']?([\w./ -]+\.html?)["']?$/i.exec(noted.start || '');
  if (html && has(dir, html[1])) out.page = html[1]; else if (real(noted.start) && !html) out.start = noted.start;
  else if (script) out.start = `${tool} run ${script}`; else if (page) out.page = page; else if (main) out.start = `${py} ${main}`; else if (has(dir, 'Cargo.toml')) out.start = 'cargo run'; else if (has(dir, 'go.mod')) out.start = 'go run .'; else if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => /\.(sln|csproj)$/.test(f))) out.start = 'dotnet run'; else if (has(dir, 'server.js')) out.start = 'node server.js';
  out.test = real(noted.test) || (s.test && !/no test specified/.test(s.test) ? `${tool} test` : has(dir, 'pytest.ini') || has(dir, 'tests') && main ? `${py} -m pytest` : has(dir, 'Cargo.toml') ? 'cargo test' : has(dir, 'go.mod') ? 'go test ./...' : '');
  if (pkg && Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length && !has(dir, 'node_modules') && /^(npm|yarn|pnpm|bun|npx|node)\b/.test(out.start || out.test)) out.first = `${tool} install`; return out;
}

class Projects {
  /** find: a project by the name you use. env: a clean set of variables for the programs. */
  constructor({ find, shell, hands, env = () => process.env, ui = () => {}, log = () => {}, halted = () => false }) { Object.assign(this, { find, shell, hands, env, ui, log, halted }); this.up = new Map(); }
  get(name) { const p = this.find(name); if (!p) throw new Error(`I know no project called ${name}.`); return { ...p, label: p.key.replace(/-/g, ' '), how: how(p.dir, p) }; }
  /** What exactly would run, for the question and for how risky it is. */
  command({ action, name }) { try { const { how: h } = this.get(name), c = action === 'test' ? h.test : action === 'start' ? h.start : ''; return c ? (h.first && !c.includes(h.first) ? `${h.first} && ${c}` : c) : ''; } catch { return ''; } }
  risk(a) { const c = this.command(a), p = this.find(a.name); return !c || (a.action === 'start' && p && this.up.has(p.key)) ? 0 : WRECK.test(c) ? 2 : 1; }
  say(a) { const c = this.command(a), n = String(a.name || '').replace(/-/g, ' '); return `${{ start: 'Start', test: 'Test', stop: 'Stop', folder: 'Open the folder of' }[a.action] || 'Look at'} the project ${n}${c ? ` (command: ${c})` : ''}`; }
  async run({ action, name }) {
    const p = this.get(name), c = this.command({ action, name }); if (PRIVATE.test(c)) throw new Error('That touches passwords or keys, so I leave it alone.');
    if (action === 'folder') { await this.shell.openPath(p.dir); return { ok: true, say: `The folder of ${p.label} is open.` }; } if (action === 'stop') return this.stop(p); if (action === 'test') return this.test(p, c); return this.start(p, c);
  }
  async start(p, c) {
    const now = this.up.get(p.key); if (now) { if (now.url) await this.shell.openExternal(now.url); return { ok: true, say: `${cap(p.label)} is already running.` }; }
    if (p.how.page) { const f = path.join(p.dir, p.how.page), e = await this.shell.openPath(f); if (e) throw new Error(e); return { ok: true, say: `${cap(p.label)} is open.` }; } if (!c) { await this.shell.openPath(p.dir); return { ok: true, say: `I do not know how ${p.label} starts, so I opened its folder.` }; }
    if (p.how.first) c = c.replace(`${p.how.first} && `, `${p.how.first} && echo ready-to-start && `);
    const [file, args] = WIN ? ['cmd.exe', ['/d', '/s', '/c', `"${c}"`]] : ['/bin/sh', ['-c', c]], x = spawn(file, args, { cwd: p.dir, env: { ...this.env(), BROWSER: 'none', FORCE_COLOR: '0' }, detached: !WIN, windowsHide: true, windowsVerbatimArguments: WIN, stdio: ['ignore', 'pipe', 'pipe'] }), job = { x, out: '', url: '' }; this.up.set(p.key, job); x.on('error', (e) => { job.out += e.message; });
    const add = (d) => { job.out = (job.out + d).replace(PLAIN, '').slice(-12000); }; x.stdout.on('data', add); x.stderr.on('data', add); let over = null; x.on('close', (code) => { over = code ?? 1; if (this.up.get(p.key) === job) this.up.delete(p.key); });
    const t0 = Date.now(), most = p.how.first ? 300000 : 25000; let calm = 0, from = p.how.first ? 0 : t0;
    for (;;) {
      await new Promise((k) => setTimeout(k, 200)); if (this.halted()) { this.stop(p); throw new Error('The owner pressed stop.'); } const u = LOCAL.exec(job.out)?.[0]; if (u && over === null) { job.url = u.replace('0.0.0.0', 'localhost').replace(/[.,)]+$/, ''); await new Promise((k) => setTimeout(k, 300)); await this.shell.openExternal(job.url); return { ok: true, say: `${cap(p.label)} is running, and open in your browser.` }; }
      if (over !== null) { if (job.stopped) return { ok: true, say: 'Stopped.' }; const text = job.out.trim(); if (text) this.ui({ t: 'card', title: over ? `${cap(p.label)} did not start` : cap(p.label), text: text.split('\n').slice(-40).join('\n') }); return over ? { ok: false, error: text.slice(-1500), say: `${cap(p.label)} stopped with a problem. The details are on the screen. Shall Claude look at it?` } : { ok: true, say: text ? `${cap(p.label)} has run. The result is on the screen.` : `${cap(p.label)} has run.` }; }
      if (!from && job.out.includes('ready-to-start')) { from = Date.now(); job.out = job.out.split('ready-to-start').pop(); } calm = from ? Date.now() - from : 0; if (calm > 6000 && !/\b(vite|next|serve|listening|webpack|compil|ready)/i.test(c + job.out) || Date.now() - t0 > most) return { ok: true, say: `${cap(p.label)} is running.` };
    }
  }
  /** For his own look at it: starts it without opening anything. Returns its address and how to stop it, or what it said. */
  async serve(dir, c, most = 45000) {
    const key = `look ${dir}`, [file, args] = WIN ? ['cmd.exe', ['/d', '/s', '/c', `"${c}"`]] : ['/bin/sh', ['-c', c]], x = spawn(file, args, { cwd: dir, env: { ...this.env(), BROWSER: 'none', FORCE_COLOR: '0' }, detached: !WIN, windowsHide: true, windowsVerbatimArguments: WIN, stdio: ['ignore', 'pipe', 'pipe'] }), job = { x, out: '' }; this.up.set(key, job); let over = null;
    const add = (d) => { job.out = (job.out + d).replace(PLAIN, '').slice(-12000); }, stop = () => { if (over === null) this.kill(job); this.up.delete(key); }; x.stdout.on('data', add); x.stderr.on('data', add); x.on('error', (e) => { job.out += e.message; over = 1; }); x.on('close', (code) => { over = code ?? 1; });
    for (const t0 = Date.now(); Date.now() - t0 < most;) { await new Promise((k) => setTimeout(k, 150)); const u = LOCAL.exec(job.out)?.[0]; if (u && over === null) { await new Promise((k) => setTimeout(k, 400)); return { url: u.replace('0.0.0.0', 'localhost').replace(/[.,)]+$/, ''), stop }; } if (over !== null) { this.up.delete(key); return { stop, error: over ? job.out.trim() || `It ended with ${over}.` : '' }; } }
    return { stop, error: '' };
  }
  async test(p, c) {
    if (!c) return { ok: false, say: `${cap(p.label)} has no tests yet.` }; const r = await this.hands.command(c, p.dir), text = `${r.out}\n${r.err}`.replace(PLAIN, '').trim(); this.ui({ t: 'card', title: `Test of ${p.label}`, text: text.split('\n').slice(-40).join('\n') || 'Nothing to show.' });
    return r.code === 0 ? { ok: true, say: `${cap(p.label)} passed its tests.` } : { ok: false, error: text.slice(-1500), say: `${cap(p.label)} did not pass its tests. The details are on the screen.` };
  }
  stop(p) { const j = this.up.get(p.key); if (!j) return { ok: true, say: `${cap(p.label)} is not running.` }; j.stopped = true; this.kill(j); this.up.delete(p.key); return { ok: true, say: `${cap(p.label)} is stopped.` }; }
  /** The program and everything it started itself. Only ever what he started here. */
  kill({ x }) { try { if (WIN) spawn('taskkill', ['/pid', String(x.pid), '/T', '/F'], { windowsHide: true }); else process.kill(-x.pid, 'SIGTERM'); } catch { try { x.kill(); } catch {} } }
  quit() { for (const j of this.up.values()) this.kill(j); this.up.clear(); }
}
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
module.exports = { Projects, how };
