'use strict';
const { spawn, execFile } = require('child_process');
const path = require('path'), os = require('os'), net = require('net'), crypto = require('crypto'), readline = require('readline');
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const PS = process.env.JARVIS_PS || path.join(ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const VK = { esc: 0x1B, escape: 0x1B, enter: 0x0D, return: 0x0D, tab: 9, space: 0x20, backspace: 8, delete: 0x2E, insert: 0x2D, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, left: 0x25, up: 0x26, right: 0x27, down: 0x28, ctrl: 0x11, alt: 0x12, shift: 0x10, win: 0x5B, super: 0x5B, meta: 0x5B, cmd: 0x5B, printscreen: 0x2C, capslock: 0x14, ';': 0xBA, '=': 0xBB, '+': 0xBB, ',': 0xBC, '-': 0xBD, '.': 0xBE, '/': 0xBF, '`': 0xC0, '[': 0xDB, '\\': 0xDC, ']': 0xDD, "'": 0xDE };
const vk = (k) => { if (VK[k]) return VK[k]; if (/^f([1-9]|1\d|2[0-4])$/.test(k)) return 0x6F + +k.slice(1); if (/^[a-z0-9]$/.test(k)) return k.toUpperCase().charCodeAt(0); throw new Error(`I do not know the key "${k}"`); };

/** One line to a host.ps1: every request gets a number, and the answer finds its way back by it. */
function line(write) {
  let n = 0; const wait = new Map();
  return {
    hear(m) { const w = wait.get(m.id); if (!w) return; wait.delete(m.id); m.ok ? w[0](m.result && Array.isArray(m.result.value) && 'Count' in m.result ? m.result.value : m.result) : w[1](new Error(m.error)); },
    end(e) { for (const w of [...wait.values()]) w[1](e); wait.clear(); },
    post(text, ms) { const id = ++n; return new Promise((ok, no) => { const t = setTimeout(() => { wait.delete(id); no(new Error('Windows took too long to answer')); }, ms); wait.set(id, [(v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }]); write(text(id) + '\n'); }); },
  };
}
const read = (from, each) => readline.createInterface({ input: from }).on('error', () => {}).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } each(m); });
// What needs the same rights as the window it is meant for. Windows ignores a click from below.
const ABOVE = new Set(['move', 'glide', 'click', 'press', 'drag', 'scroll', 'type', 'keys', 'read', 'act', 'windowDo', 'focused', 'watch', 'watched']);

/**
 * Administrator rights. Windows asks you one time, and that yes nobody can press for you. From then on a second host.ps1
 * runs with those rights until Jarvis closes. It calls him on a private line, checks that he is the one at the other end
 * and listens to nobody else, so no other program gets anything out of it. Nothing stays behind on the computer.
 */
function rights({ script, spawner = spawn, wait = 130000 }) {
  let up = null, door = null, sock = null, gone = () => {};
  const close = () => { const s = sock; sock = door = up = null; s?.destroy(); };
  const start = () => up ||= new Promise((ok, no) => {
    const name = `tijarvis-${crypto.randomBytes(16).toString('hex')}`, key = crypto.randomBytes(16).toString('hex'), q = (x) => `'${String(x).replace(/'/g, "''")}'`; let over = false, t;
    const end = (e) => { if (over) return; over = true; clearTimeout(t); srv.close(); if (e) { up = null; no(e); } else ok(); }, late = (ms, text) => { clearTimeout(t); t = setTimeout(() => end(new Error(text)), ms); }; late(wait, 'Nobody answered the question of Windows.');
    const srv = net.createServer((s) => {
      s.on('error', () => {}); read(s, (m) => { if (door && s === sock) return door.hear(m); if (!m.ready || m.key !== key || over) return s.destroy(); sock = s; door = line((x) => s.write(x)); end(); });
      s.on('close', () => { if (s !== sock) return; const d = door; sock = door = up = null; d.end(new Error('The administrator part of Jarvis stopped.')); gone(); });
    });
    srv.on('error', end); srv.listen(process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(os.tmpdir(), name), () => {
      // The key goes in through the input stream: a command line could be read by other programs.
      const c = spawner(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '-'], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }); let err = ''; c.stderr.on('data', (d) => { err = (err + d).slice(-600); }); c.on('error', end); c.on('close', (code) => { if (over) return; if (!code) return late(40000, 'You said yes to Windows, but the administrator part did not start.'); end(new Error(/cancel|annullat|abgebrochen|annul/i.test(err) ? 'You said no to Windows.' : `Windows did not start it. ${err.trim().slice(0, 200)}`)); });
      c.stdin.end(`$ErrorActionPreference = 'Stop'; try { Start-Process -FilePath ${q(PS)} -Verb RunAs -WindowStyle Hidden -ArgumentList ${q(`-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${script}" -Line ${name} -Key ${key} -Boss ${process.pid}`)} } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }\n`);
    });
  });
  return { get on() { return !!door; }, start, stop: close, post: (...a) => door.post(...a), set gone(f) { gone = f; } };
}

module.exports = function windows({ resources, shell }) {
  const script = path.join(resources, 'hands', 'host.ps1'), admin = rights({ script }); let p = null, up = null, low = null;
  function start() {
    if (p) return up;
    p = spawn(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); const me = p; low = line((x) => me.stdin.write(x));
    let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-800); });
    up = new Promise((ok, no) => {
      p.on('error', no); read(p.stdout, (m) => m.ready ? ok() : low.hear(m));
      p.on('close', () => { const e = new Error('The control part of Jarvis stopped. ' + err.trim().slice(0, 300)), l = low; p = null; no(e); l.end(e); });
    });
    up.catch(() => {}); return up;
  }
  const to = async (above) => { if (above && admin.on) return admin; await start(); return low; };
  const ask = async (op, args = {}, ms = 20000) => (await to(ABOVE.has(op))).post((id) => JSON.stringify({ id, op, args }), ms), swift = async (what, ...a) => (await to(true)).post((id) => [what, id, ...a].join(' '), 5000);   // swift: the pointer, done at once even while something else is going on
  const above = async (op, args, ms) => { if (!admin.on) await admin.start(); return admin.post((id) => JSON.stringify({ id, op, args }), ms); };
  const exe = (f, a) => new Promise((ok, no) => execFile(f, a, { windowsHide: true }, (e) => e ? no(e) : ok()));
  let apps = null, appsAt = 0, getting = null;
  return {
    os: 'windows', name: `Windows ${os.release()}`, shell: 'PowerShell', wayland: false, start, ask,
    // The list you have is used at once. A fresh one is fetched behind it, so opening never waits for it.
    async listApps() { if ((!apps || Date.now() - appsAt > 300000) && !getting) getting = ask('apps', {}, 30000).then((l) => { apps = l.map((a) => ({ ...a, words: '' })); appsAt = Date.now(); }).finally(() => { getting = null; }); if (!apps) await getting; else getting?.catch(() => {}); return apps; },
    quiet: async () => { const r = await ask('quiet', {}, 8000), own = path.win32.basename(process.execPath).toLowerCase(); return { state: r.state || '', mics: [r.mics || []].flat().filter((m) => path.win32.basename(String(m)).toLowerCase() !== own) }; },
    admin, asks: () => ask('asks', {}, 4000).catch(() => false), openAs: (file) => above('start', { path: file }, 30000),
    launch: (app, high) => high ? above('start', { id: app.id }, 30000) : new Promise((ok, no) => { const c = spawn(path.join(ROOT, 'explorer.exe'), ['shell:AppsFolder\\' + app.id], { detached: true, stdio: 'ignore' }); c.on('error', no); c.on('spawn', () => { c.unref(); ok(); }); }),
    windows: async () => ((await ask('windows')) || []).map((w) => ({ id: String(w.id), title: w.title, app: w.app, pid: w.pid, active: w.active, minimized: w.minimized, rect: [w.x, w.y, w.w, w.h] })),
    windowDo: (w, action) => ask('windowDo', { id: w.id, action }), showDesktop: () => ask('desktop'),
    // For your hand as the mouse: a button that stays down until it is let go.
    point: (p) => swift('m', Math.round(p.px[0]), Math.round(p.px[1])), press: (button, down) => swift('b', button === 'right' ? 'right' : 'left', down ? 1 : 0),
    async mouse(kind, a) {
      if (a.px) await ask('move', { x: Math.round(a.px[0]), y: Math.round(a.px[1]) });
      if (kind === 'move') return; if (kind === 'click') return ask('click', { button: a.button || 'left', count: a.count || 1, ...(a.hold?.length ? { hold: a.hold.map(vk) } : {}) });
      if (kind === 'drag') return ask('drag', { x: Math.round(a.to[0]), y: Math.round(a.to[1]) });
      if (kind === 'scroll') return a.side ? ask('scroll', { steps: Math.round(a.steps), side: true }) : swift('w', Math.round(a.steps));
    },
    keys: (list) => ask('keys', { vks: list.map(vk) }), type: (text) => ask('type', { text }, 60000), screenshot: async () => null,
    readWindow: (window, o = {}) => ask('read', { window, limit: o.limit || 140, mine: process.pid, ...(o.kinds ? { kinds: o.kinds } : {}), ...Object.fromEntries(['all', 'rest', 'boxes', 'aside', 'whole'].filter((k) => o[k]).map((k) => [k, true])) }), glide: (p) => ask('glide', { x: Math.round(p.px[0]), y: Math.round(p.px[1]) }), item: (id, what) => ask('act', { id, do: what }), focused: () => ask('focused', {}, 4000).catch(() => ({ secret: false })),
    watch: (on) => ask('watch', { on, mine: process.pid }, 30000), watched: async () => (await ask('watched')) || [],   // "watch me once", see watch.cs
    volume: { get: () => ask('volumeGet'), set: (level) => ask('volumeSet', { level }), mute: (on) => ask('mute', { on }) },
    media: (a) => ask('keys', { vks: [{ play: 0xB3, pause: 0xB3, toggle: 0xB3, next: 0xB0, previous: 0xB1, stop: 0xB2 }[a]] }), nowPlaying: async () => '',
    settings: (p) => shell.openExternal('ms-settings:' + p.win), setting: async (what, on) => (await ask('setting', { what, ...(on === undefined ? {} : { on }) }, 20000)).was,
    brightness: (level) => level === undefined ? ask('brightGet') : ask('brightSet', { level }).catch(() => { throw new Error('This screen has no brightness control I can reach.'); }),
    power: (a) => ({ lock: () => ask('lock'), sleep: () => ask('sleep'), restart: () => exe('shutdown.exe', ['/r', '/t', '5']), shutdown: () => exe('shutdown.exe', ['/s', '/t', '5']), signout: () => exe('shutdown.exe', ['/l']) })[a](),
    battery: () => ask('battery').catch(() => null),
    command: (c, cwd, high) => high ? above('run', { command: c, dir: cwd || os.homedir(), ms: 120000 }, 130000) : new Promise((ok) => { const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const k = execFile(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'], { cwd: cwd || os.homedir(), timeout: 120000, maxBuffer: 8 << 20, windowsHide: true, env }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: String(out), err: String(err) })); k.stdin.end('[Console]::OutputEncoding=[Text.Encoding]::UTF8\n' + c + '\n'); }),
    stop() { admin.stop(); try { p?.stdin.end(); } catch {} },
  };
};
module.exports.rights = rights;
