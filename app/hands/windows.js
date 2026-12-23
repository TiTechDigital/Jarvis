'use strict';
const { spawn, execFile } = require('child_process');
const path = require('path'), os = require('os'), readline = require('readline');
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const PS = process.env.JARVIS_PS || path.join(ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const VK = { esc: 0x1B, escape: 0x1B, enter: 0x0D, return: 0x0D, tab: 9, space: 0x20, backspace: 8, delete: 0x2E, insert: 0x2D, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, left: 0x25, up: 0x26, right: 0x27, down: 0x28, ctrl: 0x11, alt: 0x12, shift: 0x10, win: 0x5B, super: 0x5B, meta: 0x5B, cmd: 0x5B, printscreen: 0x2C, capslock: 0x14, ';': 0xBA, '=': 0xBB, '+': 0xBB, ',': 0xBC, '-': 0xBD, '.': 0xBE, '/': 0xBF, '`': 0xC0, '[': 0xDB, '\\': 0xDC, ']': 0xDD, "'": 0xDE };
const vk = (k) => { if (VK[k]) return VK[k]; if (/^f([1-9]|1\d|2[0-4])$/.test(k)) return 0x6F + +k.slice(1); if (/^[a-z0-9]$/.test(k)) return k.toUpperCase().charCodeAt(0); throw new Error(`I do not know the key "${k}"`); };

module.exports = function windows({ resources, shell }) {
  let p = null, up = null, n = 0; const wait = new Map();
  function start() {
    if (p) return up;
    p = spawn(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(resources, 'hands', 'host.ps1')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-800); });
    up = new Promise((ok, no) => {
      p.on('error', no);
      readline.createInterface({ input: p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (m.ready) return ok(); const w = wait.get(m.id); if (w) { wait.delete(m.id); m.ok ? w[0](m.result && Array.isArray(m.result.value) && 'Count' in m.result ? m.result.value : m.result) : w[1](new Error(m.error)); } });
      p.on('close', () => { const e = new Error('The control part of Jarvis stopped. ' + err.trim().slice(0, 300)); p = null; no(e); for (const w of wait.values()) w[1](e); wait.clear(); });
    });
    up.catch(() => {}); return up;
  }
  const ask = (op, args = {}, ms = 20000) => post((id) => JSON.stringify({ id, op, args }), ms), swift = (what, ...a) => post((id) => [what, id, ...a].join(' '), 5000);   // swift: the pointer, done at once even while something else is going on
  async function post(line, ms) { await start(); const id = ++n; return new Promise((ok, no) => { const t = setTimeout(() => { wait.delete(id); no(new Error('Windows took too long to answer')); }, ms); wait.set(id, [(v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }]); p.stdin.write(line(id) + '\n'); }); }
  const exe = (f, a) => new Promise((ok, no) => execFile(f, a, { windowsHide: true }, (e) => e ? no(e) : ok()));
  let apps = null, appsAt = 0, getting = null;
  return {
    os: 'windows', name: `Windows ${os.release()}`, shell: 'PowerShell', wayland: false, start, ask,
    // The list you have is used at once. A fresh one is fetched behind it, so opening never waits for it.
    async listApps() { if ((!apps || Date.now() - appsAt > 300000) && !getting) getting = ask('apps', {}, 30000).then((l) => { apps = l.map((a) => ({ ...a, words: '' })); appsAt = Date.now(); }).finally(() => { getting = null; }); if (!apps) await getting; else getting?.catch(() => {}); return apps; },
    launch: (app) => new Promise((ok, no) => { const c = spawn(path.join(ROOT, 'explorer.exe'), ['shell:AppsFolder\\' + app.id], { detached: true, stdio: 'ignore' }); c.on('error', no); c.on('spawn', () => { c.unref(); ok(); }); }),
    windows: async () => ((await ask('windows')) || []).map((w) => ({ id: String(w.id), title: w.title, app: w.app, pid: w.pid, active: w.active, minimized: w.minimized, rect: [w.x, w.y, w.w, w.h] })),
    windowDo: (w, action) => ask('windowDo', { id: w.id, action }), showDesktop: () => ask('desktop'),
    // For your hand as the mouse: a button that stays down until it is let go.
    point: (p) => swift('m', Math.round(p.px[0]), Math.round(p.px[1])), press: (button, down) => swift('b', button === 'right' ? 'right' : 'left', down ? 1 : 0),
    async mouse(kind, a) {
      if (a.px) await ask('move', { x: Math.round(a.px[0]), y: Math.round(a.px[1]) });
      if (kind === 'click') return ask('click', { button: a.button || 'left', count: a.count || 1 });
      if (kind === 'drag') return ask('drag', { x: Math.round(a.to[0]), y: Math.round(a.to[1]) });
      if (kind === 'scroll') return swift('w', Math.round(a.steps));
    },
    keys: (list) => ask('keys', { vks: list.map(vk) }), type: (text) => ask('type', { text }, 60000), screenshot: async () => null,
    readWindow: (window, o = {}) => ask('read', { window, limit: o.limit || 140, ...(o.kinds ? { kinds: o.kinds } : {}), ...(o.all ? { all: true } : {}) }), glide: (p) => ask('glide', { x: Math.round(p.px[0]), y: Math.round(p.px[1]) }), item: (id, what) => ask('act', { id, do: what }), focused: () => ask('focused', {}, 4000).catch(() => ({ secret: false })),
    volume: { get: () => ask('volumeGet'), set: (level) => ask('volumeSet', { level }), mute: (on) => ask('mute', { on }) },
    media: (a) => ask('keys', { vks: [{ play: 0xB3, pause: 0xB3, toggle: 0xB3, next: 0xB0, previous: 0xB1, stop: 0xB2 }[a]] }), nowPlaying: async () => '',
    brightness: (level) => level === undefined ? ask('brightGet') : ask('brightSet', { level }).catch(() => { throw new Error('This screen has no brightness control I can reach.'); }),
    power: (a) => ({ lock: () => ask('lock'), sleep: () => ask('sleep'), restart: () => exe('shutdown.exe', ['/r', '/t', '5']), shutdown: () => exe('shutdown.exe', ['/s', '/t', '5']), signout: () => exe('shutdown.exe', ['/l']) })[a](),
    battery: () => ask('battery').catch(() => null),
    command: (c, cwd) => new Promise((ok) => { const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const k = execFile(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'], { cwd: cwd || os.homedir(), timeout: 120000, maxBuffer: 8 << 20, windowsHide: true, env }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: String(out), err: String(err) })); k.stdin.end('[Console]::OutputEncoding=[Text.Encoding]::UTF8\n' + c + '\n'); }),
    stop() { try { p?.stdin.end(); } catch {} },
  };
};
