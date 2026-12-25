'use strict';
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), readline = require('readline');

const env = process.env;
const have = (c) => (env.PATH || '/usr/bin').split(':').some((d) => { try { fs.accessSync(path.join(d, c), fs.constants.X_OK); return true; } catch { return false; } });
const sh = (cmd, args = [], { timeout = 8000, input, buffer } = {}) => new Promise((ok, no) => {
  const p = execFile(cmd, args, { timeout, maxBuffer: 64 << 20, encoding: buffer ? 'buffer' : 'utf8' }, (e, out, err) => e ? no(new Error((String(err || '') || e.message).trim().slice(0, 300))) : ok(buffer ? out : out.trim()));
  if (input !== undefined) p.stdin.end(input);
});
const sleep = (ms) => new Promise((k) => setTimeout(k, ms));

const KEY = { esc: 1, escape: 1, '1': 2, '2': 3, '3': 4, '4': 5, '5': 6, '6': 7, '7': 8, '8': 9, '9': 10, '0': 11, '-': 12, '=': 13, backspace: 14, tab: 15, q: 16, w: 17, e: 18, r: 19, t: 20, y: 21, u: 22, i: 23, o: 24, p: 25, '[': 26, ']': 27, enter: 28, return: 28, ctrl: 29, a: 30, s: 31, d: 32, f: 33, g: 34, h: 35, j: 36, k: 37, l: 38, ';': 39, "'": 40, '`': 41, shift: 42, '\\': 43, z: 44, x: 45, c: 46, v: 47, b: 48, n: 49, m: 50, ',': 51, '.': 52, '/': 53, alt: 56, space: 57, capslock: 58, f1: 59, f2: 60, f3: 61, f4: 62, f5: 63, f6: 64, f7: 65, f8: 66, f9: 67, f10: 68, f11: 87, f12: 88, home: 102, up: 103, pageup: 104, left: 105, right: 106, end: 107, down: 108, pagedown: 109, insert: 110, delete: 111, super: 125, win: 125, meta: 125, cmd: 125, printscreen: 99 };
const XKEY = { esc: 'Escape', escape: 'Escape', enter: 'Return', return: 'Return', backspace: 'BackSpace', tab: 'Tab', space: 'space', delete: 'Delete', insert: 'Insert', home: 'Home', end: 'End', pageup: 'Prior', pagedown: 'Next', up: 'Up', down: 'Down', left: 'Left', right: 'Right', ctrl: 'ctrl', alt: 'alt', shift: 'shift', super: 'super', win: 'super', meta: 'super', cmd: 'super', printscreen: 'Print', capslock: 'Caps_Lock', '-': 'minus', '=': 'equal', ',': 'comma', '.': 'period', '/': 'slash', ';': 'semicolon', "'": 'apostrophe', '[': 'bracketleft', ']': 'bracketright', '\\': 'backslash', '`': 'grave', '+': 'plus' };
const TERMS = /alacritty|kitty|foot|konsole|gnome-terminal|xterm|wezterm|ghostty|terminator|tilix|ptyxis|urxvt|st-256color|rio/i;

/** What must never be broken off half way, however long it takes. */
const WHOLE = /\b(?:pacman|makepkg|yay|paru|mkinitcpio|dracut|dkms|grub-\w+|bootctl|fwupdmgr|flatpak|fsck\S*|e2fsck|resize2fs|btrfs)\b/;
/**
 * Administrator rights. The system asks you for your password in a window of its own (polkit), so he never sees it, and it
 * is saved nowhere. From then on above.py runs as root until Jarvis closes or you take it back. It is reached through a
 * pipe that he alone holds.
 */
const letIn = () => new Promise((ok) => execFile('/usr/bin/pkcheck', ['--action-id', 'it.titechdigital.tijarvis.admin', '--process', String(process.pid)], { timeout: 5000 }, (e) => ok(!e)));   // would it open without a question?
function rights({ helper, spawner = spawn, wait = 180000, free = letIn }) {
  let now = null, n = 0, gone = () => {};
  const leave = (x, e) => { if (now === x) now = null; for (const w of [...x.waits.values()]) w[1](e); x.waits.clear(); try { x.p.stdin.end(); if (!x.on) x.p.kill(); } catch {} };   // while the window for the password is open it can be closed, later it ends with its pipe
  function start() {
    if (now) return now.up; const x = now = { on: false, waits: new Map() }; let err = '';
    x.up = new Promise((ok, no) => {
      const p = x.p = spawner('/usr/bin/pkexec', ['--disable-internal-agent', helper], { cwd: '/', stdio: ['pipe', 'pipe', 'pipe'] });
      const fail = (text) => { clearTimeout(t); const e = new Error(text), lost = x.on && now === x; leave(x, e); no(e); if (lost) gone(); }, t = setTimeout(() => fail('Nobody typed the password.'), wait);
      p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { err = (err + d).slice(-600); }); p.on('error', (e) => fail(e.code === 'ENOENT' ? 'The program for the password is missing. Install it with: sudo pacman -S polkit' : e.message));
      readline.createInterface({ input: p.stdout }).on('error', () => {}).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (m.ready) { clearTimeout(t); x.on = true; return ok(); } const w = x.waits.get(m.id); if (w) m.ok ? w[0](m.result) : w[1](new Error(m.error)); });
      p.on('close', (code) => fail(x.on ? 'The administrator part of Jarvis stopped.' : /No authentication agent/i.test(err) ? 'Your desktop has no window for passwords. Install one, for example hyprpolkitagent, and let it start with your desktop.' : code === 126 ? 'You closed the window for the password.' : 'Your computer did not accept the password.'));
    });
    x.up.catch(() => {}); return x.up;
  }
  const ask = (m, ms) => { const x = now, id = ++n; return new Promise((ok, no) => { const end = (f) => (v) => { clearTimeout(t); x.waits.delete(id); f(v); }, t = setTimeout(() => end(no)(new Error('The administrator part took too long to answer.')), ms + 12000); x.waits.set(id, [end(ok), end(no)]); x.p.stdin.write(JSON.stringify({ id, ms, ...m }) + '\n'); }); };
  return {
    get on() { return !!now?.on; }, start, set gone(f) { gone = f; }, stop() { if (now) leave(now, new Error('The administrator part of Jarvis stopped.')); },
    run: (command, dir) => { const keep = WHOLE.test(command); return ask({ command, dir, keep }, keep ? 840000 : 120000); },
    /** The system lets him in without the password from now on, or asks again. When it asks all the same, the rule is of no use and goes away again. */
    async always(on) { await ask({ always: on }, 10000); if (!on) return; for (let i = 0; i < 10; i++) { await new Promise((k) => setTimeout(k, 300)); if (await free()) return; } await ask({ always: false }, 10000); throw new Error('Your computer wants the password all the same, so nothing has changed.'); },
  };
}
/** Only a file that nobody but root can change may run as root. That is so once he is installed. */
const safe = (f) => { try { const s = fs.statSync(f); return s.uid === 0 && !(s.mode & 0o022); } catch { return false; } };

class LineTool {        // a helper program that answers JSON lines
  constructor(cmd, args, opts) { this.cmd = cmd; this.args = args; this.opts = opts; this.n = 0; this.wait = new Map(); }
  start() {
    if (this.p) return this.up;
    this.p = spawn(this.cmd, this.args, { stdio: ['pipe', 'pipe', 'ignore'], ...this.opts });
    this.up = new Promise((ok, no) => { this.p.on('error', no); readline.createInterface({ input: this.p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (m.ready) return ok(); const w = this.wait.get(m.id); if (w) { this.wait.delete(m.id); m.ok ? w[0](m.result) : w[1](new Error(m.error)); } }); this.p.on('close', () => { this.p = null; no(new Error('The window reader stopped')); for (const w of this.wait.values()) w[1](new Error('The window reader stopped')); this.wait.clear(); }); });
    this.up.catch(() => {}); return this.up;
  }
  async ask(op, args = {}, ms = 9000) { await this.start(); const id = ++this.n; return new Promise((ok, no) => { const t = setTimeout(() => { this.wait.delete(id); no(new Error('The window reader took too long')); }, ms); this.wait.set(id, [(v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }]); this.p.stdin.write(JSON.stringify({ id, op, args }) + '\n'); }); }
  stop() { try { this.p?.kill(); } catch {} }
}

class Pointer {         // the virtual mouse and keyboard used on Wayland
  constructor(bin) { this.bin = bin; }
  async start() {
    if (this.p) return this.up;
    this.p = spawn(this.bin, [], { stdio: ['pipe', 'pipe', 'ignore'] }); this.q = [];
    this.up = new Promise((ok, no) => { this.p.on('error', no); readline.createInterface({ input: this.p.stdout }).on('line', (l) => { if (l === 'ready') ok(); else if (l.startsWith('error') && !this.q.length) no(new Error('I am not allowed to use the virtual keyboard and mouse yet. Restart the computer once after installing, then try again.')); else this.q.shift()?.(); }); this.p.on('close', () => { this.p = null; no(new Error('The virtual keyboard and mouse stopped')); }); });
    this.up.catch(() => { this.p = null; }); return this.up;
  }
  async send(l) { await this.start(); return new Promise((ok) => { this.q.push(ok); this.p.stdin.write(l + '\n'); }); }
  stop() { try { this.p?.stdin.end(); } catch {} }
}

// Chrome and its relatives show their pages to other programs only when they are started with this switch. On Arch the script that starts them reads it from a small file in your settings.
const SHOWS = '--force-renderer-accessibility', SHY = [[/^google-chrome/i, 'chrome-flags.conf'], [/^chromium/i, 'chromium-flags.conf'], [/^brave/i, 'brave-flags.conf'], [/^microsoft-edge/i, 'microsoft-edge-stable-flags.conf'], [/^vivaldi/i, 'vivaldi-stable.conf']];
// One line of the window list. The name of a program may have spaces in it, so the name of the computer after it shows where it ends.
const LINE = new RegExp(`^(\\S+)\\s+(-?\\d+)\\s+(\\d+)\\s+(-?\\d+)\\s+(-?\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\S.*?)\\s+(?:${os.hostname().replace(/[^\w-]/g, '\\$&')}|N/A)\\s(.*)$`);
module.exports = function linux({ clipboard, resources }) {
  const wayland = !!env.WAYLAND_DISPLAY && env.XDG_SESSION_TYPE !== 'x11';
  const desk = env.HYPRLAND_INSTANCE_SIGNATURE ? 'hyprland' : env.SWAYSOCK ? 'sway' : /kde/i.test(env.XDG_CURRENT_DESKTOP || '') ? 'kde' : /gnome/i.test(env.XDG_CURRENT_DESKTOP || '') ? 'gnome' : 'other';
  const reader = new LineTool(env.JARVIS_PY || (fs.existsSync('/usr/bin/python3') ? '/usr/bin/python3' : 'python3'), [path.join(resources, 'hands', 'atspi_reader.py')]);
  const pointer = new Pointer(path.join(resources, 'hands', 'bin', 'jarvis-input'));
  let off = [0, 0], watcher = null, last = [], byFile = new Map();
  const need = (c, why) => { if (!have(c)) throw new Error(`${why} needs the "${c}" package. Install it with: sudo pacman -S ${c}`); };

  // ---- apps -----------------------------------------------------------------
  let apps = null, appsAt = 0;
  function listApps(fresh = false) {
    // The list you have is used at once. A fresh one is read just after, so opening never waits for it.
    if (apps && !fresh) { if (Date.now() - appsAt > 60000) { appsAt = Date.now(); setTimeout(() => { try { listApps(true); } catch {} }, 1500).unref(); } return apps; }
    const dirs = [path.join(os.homedir(), '.local/share'), ...(env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':'), '/var/lib/flatpak/exports/share', path.join(os.homedir(), '.local/share/flatpak/exports/share')];
    const seen = new Map();
    for (const d of [...new Set(dirs)]) {
      let files = []; try { files = fs.readdirSync(path.join(d, 'applications'), { recursive: true }); } catch { continue; }
      for (const f of files) {
        if (!String(f).endsWith('.desktop')) continue; const id = String(f).replace(/\//g, '-'); if (seen.has(id)) continue;
        let t; try { t = fs.readFileSync(path.join(d, 'applications', String(f)), 'utf8'); } catch { continue; }
        const main = t.split(/^\[(?!Desktop Entry)/m)[0], g = (k) => (new RegExp(`^${k}=(.*)$`, 'm').exec(main) || [])[1];
        if (g('NoDisplay') === 'true' || g('Hidden') === 'true' || (g('Type') || 'Application') !== 'Application' || !g('Exec')) { seen.set(id, null); continue; }
        seen.set(id, { name: g('Name') || id, id, exec: g('Exec'), terminal: g('Terminal') === 'true', words: [g('GenericName'), g('Keywords'), g('StartupWMClass')].filter(Boolean).join(' ') });
      }
    }
    apps = [...seen.values()].filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)); appsAt = Date.now(); return apps;
  }
  async function launch(app) {
    // Split the Exec line the way desktops do, without going through a shell.
    const parts = [...app.exec.replace(/%%/g, '\u0000').matchAll(/"((?:[^"\\]|\\.)*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2])).filter((x) => !/^%[a-zA-Z]$/.test(x)).map((x) => x.replace(/%[a-zA-Z]/g, '').replace(/\u0000/g, '%'));
    let [cmd, ...args] = parts;
    if (app.terminal) { const term = ['xdg-terminal-exec', 'kitty', 'alacritty', 'foot', 'konsole', 'ghostty', 'wezterm', 'gnome-terminal', 'xterm'].find(have); if (!term) throw new Error('No terminal program found'); args = term === 'gnome-terminal' ? ['--', cmd, ...args] : term === 'xdg-terminal-exec' || term === 'foot' || term === 'kitty' ? [cmd, ...args] : term === 'wezterm' ? ['start', '--', cmd, ...args] : ['-e', cmd, ...args]; cmd = term; }
    const clean = { ...env }; for (const k of ['ELECTRON_RUN_AS_NODE', 'LD_LIBRARY_PATH', 'CHROME_DESKTOP', 'GDK_BACKEND']) delete clean[k];
    const p = spawn(cmd, args, { detached: true, stdio: 'ignore', cwd: os.homedir(), env: clean });
    await new Promise((ok, no) => { p.on('error', (e) => no(new Error(`${app.name} would not start: ${e.message}`))); p.on('spawn', ok); }); p.unref();
  }

  // ---- windows --------------------------------------------------------------
  const flatSway = (n, ws, out = []) => { if (n.type === 'workspace') ws = n.name; if (n.pid && (n.app_id || n.window_properties)) out.push({ id: String(n.id), title: n.name || '', app: n.app_id || n.window_properties?.class || '', pid: n.pid, active: n.focused, where: 'workspace ' + ws, rect: [n.rect.x, n.rect.y, n.rect.width, n.rect.height] }); for (const c of [...(n.nodes || []), ...(n.floating_nodes || [])]) flatSway(c, ws, out); return out; };
  async function kwin(body) {   // KDE lets short scripts manage windows
    const tag = 'jarvis' + Date.now(), f = path.join(env.XDG_RUNTIME_DIR || os.tmpdir(), tag + '.js'); fs.writeFileSync(f, `const TAG='${tag}|';const L=workspace.windowList?workspace.windowList():workspace.clientList();${body}`, { mode: 0o600 });
    const since = new Date(Date.now() - 1000).toTimeString().slice(0, 8);
    try {
      const id = (await sh('busctl', ['--user', 'call', 'org.kde.KWin', '/Scripting', 'org.kde.kwin.Scripting', 'loadScript', 'ss', f, tag])).split(' ')[1];
      for (const p of [`/Scripting/Script${id}`, `/${id}`]) { try { await sh('busctl', ['--user', 'call', 'org.kde.KWin', p, 'org.kde.kwin.Script', 'run']); break; } catch {} }
      await sleep(160); const log = await sh('journalctl', ['--user', '--since', since, '-o', 'cat', '--no-pager', '-g', tag]).catch(() => '');
      return { tag, lines: log.split('\n').filter((l) => l.includes(tag + '|')).map((l) => l.slice(l.indexOf(tag + '|') + tag.length + 1)) };
    } finally { fs.rmSync(f, { force: true }); sh('busctl', ['--user', 'call', 'org.kde.KWin', '/Scripting', 'org.kde.kwin.Scripting', 'unloadScript', 's', tag]).catch(() => {}); }
  }
  async function windows() {
    if (desk === 'hyprland') { const [c, a] = await Promise.all([sh('hyprctl', ['clients', '-j']), sh('hyprctl', ['activewindow', '-j'])]); const act = JSON.parse(a || '{}').address; return JSON.parse(c).filter((w) => w.mapped !== false && w.title !== undefined).map((w) => ({ id: w.address, title: w.title, app: w.class, pid: w.pid, active: w.address === act, where: 'workspace ' + w.workspace?.name, rect: [...w.at, ...w.size] })); }
    if (desk === 'sway') return flatSway(JSON.parse(await sh('swaymsg', ['-t', 'get_tree'])));
    if (desk === 'kde' && wayland) {
      const r = await kwin("for(const w of L){if(w.normalWindow){const g=w.frameGeometry;print(TAG+[w.internalId,w.pid,w.active,w.resourceClass,Math.round(g.x),Math.round(g.y),Math.round(g.width),Math.round(g.height),w.caption].join('|'))}}");
      return r.lines.map((l) => { const [id, pid, act, app, x, y, W, H, ...t] = l.split('|'); return { id, pid: +pid, active: act === 'true', app, title: t.join('|'), rect: [+x, +y, +W, +H] }; });
    }
    if (!wayland || have('wmctrl')) {
      need('wmctrl', 'Listing windows'); const out = await sh('wmctrl', ['-lpGx']).catch(() => ''); let act = ''; try { act = BigInt(await sh('xdotool', ['getactivewindow'])).toString(16); } catch {}
      return out.split('\n').filter(Boolean).map((l) => { const m = LINE.exec(l) || /^(\S+)\s+(-?\d+)\s+(\d+)\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+\S+\s?(.*)$/.exec(l); return m && m[2] !== '-1' ? { id: m[1], pid: +m[3], rect: [+m[4], +m[5], +m[6], +m[7]], app: m[8].split('.').pop(), title: m[9], active: act && BigInt(m[1]).toString(16) === act } : null; }).filter(Boolean);
    }
    throw new Error('This desktop does not let programs list windows.');
  }
  async function windowDo(w, action) {
    if (desk === 'hyprland') { const a = 'address:' + w.id, d = (...x) => sh('hyprctl', ['dispatch', ...x]); if (action === 'focus' || action === 'restore') return d('focuswindow', a); if (action === 'close') return d('closewindow', a); await d('focuswindow', a); if (action === 'maximize') return d('fullscreen', '1'); if (action === 'minimize') return d('movetoworkspacesilent', 'special:minimized,' + a); if (action === 'left' || action === 'right') return d('movewindow', action[0]); }
    if (desk === 'sway') { const c = `[con_id=${w.id}] `; return sh('swaymsg', [{ focus: c + 'focus', restore: c + 'fullscreen disable, ' + 'focus', close: c + 'kill', maximize: c + 'fullscreen enable', minimize: c + 'move scratchpad', left: c + 'move left', right: c + 'move right' }[action]]); }
    if (desk === 'kde' && wayland) { const q = JSON.stringify(w.id), b = { focus: 'workspace.activeWindow=w', restore: 'w.minimized=false;w.setMaximize(false,false);workspace.activeWindow=w', close: 'w.closeWindow()', maximize: 'w.setMaximize(true,true)', minimize: 'w.minimized=true', left: 'workspace.activeWindow=w;workspace.slotWindowQuickTileLeft()', right: 'workspace.activeWindow=w;workspace.slotWindowQuickTileRight()' }[action]; return kwin(`for(const w of L)if(String(w.internalId)===${q}){${b}}`); }
    need('wmctrl', 'Moving windows'); const f = (...x) => sh('wmctrl', ['-i', '-r', w.id, ...x]);
    if (action === 'focus') return sh('wmctrl', ['-i', '-a', w.id]); if (action === 'close') return sh('wmctrl', ['-i', '-c', w.id]);
    if (action === 'maximize') return f('-b', 'add,maximized_vert,maximized_horz'); if (action === 'minimize') return sh('xdotool', ['windowminimize', String(BigInt(w.id))]);
    if (action === 'restore') { await f('-b', 'remove,maximized_vert,maximized_horz'); return sh('wmctrl', ['-i', '-a', w.id]); }
    const [W, H] = (await sh('xdotool', ['getdisplaygeometry'])).split(' ').map(Number); await f('-b', 'remove,maximized_vert,maximized_horz'); return f('-e', `0,${action === 'left' ? 0 : W >> 1},0,${W >> 1},${H}`);
  }
  async function showDesktop() { if (desk === 'kde') return sh('busctl', ['--user', 'call', 'org.kde.KWin', '/KWin', 'org.kde.KWin', 'showDesktop', 'b', 'true']); if (!wayland) return sh('wmctrl', ['-k', 'on']); for (const w of await windows()) await windowDo(w, 'minimize'); }

  // ---- mouse and keyboard ---------------------------------------------------
  // x and y are 0..1 across the picture he last looked at, plus real pixels for X11.
  async function mouse(kind, a) {
    if (!wayland) {
      need('xdotool', 'Using the mouse'); const at = a.px ? ['mousemove', ...a.px.map((n) => String(Math.round(n))), 'sleep', '0.03'] : [];   // not --sync: that waits for ever when the pointer is there already
      if (kind === 'move') return sh('xdotool', at);
      if (kind === 'click') { const h = (a.hold || []).map((k) => XKEY[k] || k); return sh('xdotool', [...at, ...h.flatMap((k) => ['keydown', k]), 'click', '--repeat', String(a.count || 1), '--delay', '90', { left: '1', middle: '2', right: '3' }[a.button || 'left'], ...h.flatMap((k) => ['keyup', k])]); }
      if (kind === 'drag') { const f = a.px, go = []; for (let i = 1; i <= 16; i++) go.push('mousemove', String(Math.round(f[0] + (a.to[0] - f[0]) * i / 16)), String(Math.round(f[1] + (a.to[1] - f[1]) * i / 16)), 'sleep', '0.014'); return sh('xdotool', [...at, 'mousedown', '1', 'sleep', '0.1', ...go, 'sleep', '0.12', 'mouseup', '1']); }   // programs take hold of a thing only when they see the pointer travel
      if (kind === 'scroll') return sh('xdotool', [...at, 'click', '--repeat', String(Math.min(40, Math.abs(a.steps))), '--delay', '15', a.side ? (a.steps > 0 ? '7' : '6') : a.steps > 0 ? '5' : '4']);
    }
    const go = (f) => pointer.send(`m ${Math.round(f[0] * 65535)} ${Math.round(f[1] * 65535)}`); if (a.at) await go(a.at);
    const b = { left: 272, right: 273, middle: 274 }[a.button || 'left'];
    const held = (a.hold || []).map((k) => KEY[k]).filter(Boolean);
    if (kind === 'click') { for (const c of held) await pointer.send(`k ${c} 1`); for (let i = 0; i < (a.count || 1); i++) { await pointer.send(`b ${b} 1`); await sleep(30); await pointer.send(`b ${b} 0`); await sleep(60); } for (const c of held) await pointer.send(`k ${c} 0`); }
    if (kind === 'drag') { await pointer.send('b 272 1'); await sleep(80); for (let i = 1; i <= 16; i++) { await go([a.at[0] + (a.toAt[0] - a.at[0]) * i / 16, a.at[1] + (a.toAt[1] - a.at[1]) * i / 16]); await sleep(14); } await sleep(100); await pointer.send('b 272 0'); }
    if (kind === 'scroll') for (let i = 0; i < Math.min(40, Math.abs(a.steps)); i++) await pointer.send(a.side ? `w 0 ${a.steps > 0 ? 1 : -1}` : `w ${a.steps > 0 ? -1 : 1} 0`);
  }
  /** For your hand as the mouse: many small moves, so one helper stays open for all of them. */
  let quickHand = null; const swift = (l) => { need('xdotool', 'Using the mouse'); if (!quickHand) { const p = quickHand = spawn('xdotool', ['-'], { stdio: ['pipe', 'ignore', 'ignore'] }); p.on('error', () => { quickHand = null; }); p.on('close', () => { if (quickHand === p) quickHand = null; }); p.stdin.on('error', () => {}); } quickHand.stdin.write(l + '\n'); };
  const point = async (p) => wayland ? pointer.send(`m ${Math.round(p.at[0] * 65535)} ${Math.round(p.at[1] * 65535)}`) : swift(`mousemove ${p.px[0]} ${p.px[1]}`);
  const press = async (b, down) => wayland ? pointer.send(`b ${b === 'right' ? 273 : 272} ${down ? 1 : 0}`) : swift(`mouse${down ? 'down' : 'up'} ${b === 'right' ? 3 : 1}`);
  /** Moves like a hand does: quick at first, slower at the end. On Wayland nobody is told where the pointer is, so it goes there at once. */
  async function glide(p) {
    if (wayland) return p.at && point(p); need('xdotool', 'Using the mouse'); const m = /x:(-?\d+) y:(-?\d+)/.exec(await sh('xdotool', ['getmouselocation'])) || [0, ...p.px], [x, y] = [+m[1], +m[2]], far = Math.hypot(p.px[0] - x, p.px[1] - y), n = far < 6 ? 1 : Math.min(14, Math.round(4 + far / 90)), go = [];
    for (let i = 1; i <= n; i++) { const k = 1 - (1 - i / n) ** 3; go.push('mousemove', String(Math.round(x + (p.px[0] - x) * k)), String(Math.round(y + (p.px[1] - y) * k)), 'sleep', '0.01'); } await sh('xdotool', go); await sleep(40);
  }
  async function keys(list) {
    if (!wayland) { need('xdotool', 'Typing'); return sh('xdotool', ['key', '--clearmodifiers', list.map((k) => XKEY[k] || (/^f\d+$/.test(k) ? k.toUpperCase() : k)).join('+')]); }
    const codes = list.map((k) => { if (!KEY[k]) throw new Error(`I do not know the key "${k}"`); return KEY[k]; });
    for (const c of codes) await pointer.send(`k ${c} 1`); await sleep(20); for (const c of codes.reverse()) await pointer.send(`k ${c} 0`);
  }
  async function type(text) {
    if (!wayland && text.length <= 60 && /^[\x20-\x7e]*$/.test(text)) { need('xdotool', 'Typing'); return sh('xdotool', ['type', '--clearmodifiers', '--delay', '12', '--', text], { timeout: 20000 }); }
    // Longer or accented text goes through the clipboard, which works with every keyboard layout.
    const old = await clipboard.readText(); const front = (await windows().catch(() => [])).find((w) => w.active);
    if (wayland && have('wl-copy')) { const p = spawn('wl-copy', [], { stdio: ['pipe', 'ignore', 'ignore'] }); p.stdin.end(text); await sleep(120); } else await clipboard.writeText(text);
    await sleep(60); await keys(front && TERMS.test(front.app) ? ['ctrl', 'shift', 'v'] : ['ctrl', 'v']); await sleep(350);
    if (wayland && have('wl-copy')) { const p = spawn('wl-copy', [], { stdio: ['pipe', 'ignore', 'ignore'] }); p.stdin.end(old); } else await clipboard.writeText(old || '');
  }
  async function screenshot() {   // returns null on X11, where the app takes the picture itself
    if (!wayland) return null; const f = path.join(env.XDG_RUNTIME_DIR || os.tmpdir(), `jarvis-${process.pid}.png`);
    try {
      if ((desk === 'hyprland' || desk === 'sway' || desk === 'other') && have('grim')) await sh('grim', [f]);
      else if (desk === 'kde' && have('spectacle')) await sh('spectacle', ['-b', '-n', '-f', '-o', f]);
      else if (have('grim')) await sh('grim', [f]);
      else if (have('gnome-screenshot')) await sh('gnome-screenshot', ['-f', f]);
      else throw new Error('Seeing the screen on this desktop needs one more package: grim for Hyprland and Sway, spectacle for KDE, gnome-screenshot for GNOME.');
      return fs.readFileSync(f);
    } finally { fs.rmSync(f, { force: true }); }
  }

  // ---- sound, screen, power -------------------------------------------------
  const volume = {
    async get() { if (have('wpctl')) { const o = await sh('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@']); return { level: Math.round(parseFloat(/[\d.]+/.exec(o)[0]) * 100), muted: /MUTED/.test(o) }; } need('pactl', 'Changing the volume'); return { level: +/(\d+)%/.exec(await sh('pactl', ['get-sink-volume', '@DEFAULT_SINK@']))[1], muted: /yes/.test(await sh('pactl', ['get-sink-mute', '@DEFAULT_SINK@'])) }; },
    set: (n) => have('wpctl') ? sh('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', (n / 100).toFixed(2)]) : sh('pactl', ['set-sink-volume', '@DEFAULT_SINK@', n + '%']),
    mute: (on) => have('wpctl') ? sh('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', on ? '1' : '0']) : sh('pactl', ['set-sink-mute', '@DEFAULT_SINK@', on ? '1' : '0']),
  };
  const media = (a) => { need('playerctl', 'Controlling music'); return sh('playerctl', [{ play: 'play', pause: 'pause', toggle: 'play-pause', next: 'next', previous: 'previous', stop: 'stop' }[a]]); };
  async function nowPlaying() { if (!have('playerctl')) return ''; return sh('playerctl', ['metadata', '--format', '{{status}}: {{title}} by {{artist}}']).catch(() => ''); }
  /** Opens a page of the settings of this desktop. */
  async function settings(p) {
    const kde = ['systemsettings', 'systemsettings5'].find(have), l = /kde|plasma/i.test(desk) && kde && p.kde ? [kde, p.kde] : have('gnome-control-center') && p.gnome ? ['gnome-control-center', p.gnome] : /xfce/i.test(desk) && have('xfce4-settings-manager') ? ['xfce4-settings-manager'] : null;
    if (!l) throw new Error(`This desktop has no settings page for ${p.name} that I can open.`); const c = spawn(l[0], l.slice(1), { env, detached: true, stdio: 'ignore' }); await new Promise((ok, no) => { c.on('error', no); c.on('spawn', ok); }); c.unref();
  }
  /** Dark mode, Bluetooth, Wi-Fi. Says how it was. */
  async function setting(what, on) {
    if (what === 'wifi') { if (!have('nmcli')) throw new Error('Switching Wi-Fi needs NetworkManager.'); const was = /enabled/.test(await sh('nmcli', ['radio', 'wifi'])); if (on !== undefined && on !== was) await sh('nmcli', ['radio', 'wifi', on ? 'on' : 'off']); return was; }
    if (what === 'bluetooth') { if (!have('bluetoothctl')) throw new Error('Switching Bluetooth needs bluez-utils.'); const s = await sh('bluetoothctl', ['show']); if (!/Powered/.test(s)) throw new Error('I found no Bluetooth in this computer.'); const was = /Powered: yes/.test(s); if (on !== undefined && on !== was) await sh('bluetoothctl', ['power', on ? 'on' : 'off']); return was; }
    if (what !== 'dark mode') throw new Error(`I cannot switch ${what} here.`); if (!have('gsettings')) throw new Error('This desktop has no dark mode I can switch.'); const K = ['org.gnome.desktop.interface', 'color-scheme'], was = /prefer-dark/.test(await sh('gsettings', ['get', ...K]).catch(() => '')); if (on === undefined) return was;
    if (/kde|plasma/i.test(desk) && have('plasma-apply-colorscheme')) await sh('plasma-apply-colorscheme', [on ? 'BreezeDark' : 'BreezeLight']); await sh('gsettings', ['set', ...K, on ? 'prefer-dark' : 'default']); return was;
  }
  async function brightness(n) { const d = fs.readdirSync('/sys/class/backlight')[0]; if (!d) throw new Error('This screen has no brightness control I can reach.'); const max = +fs.readFileSync(`/sys/class/backlight/${d}/max_brightness`, 'utf8'); if (n === undefined) return Math.round(+fs.readFileSync(`/sys/class/backlight/${d}/brightness`, 'utf8') / max * 100); await sh('busctl', ['call', 'org.freedesktop.login1', '/org/freedesktop/login1/session/auto', 'org.freedesktop.login1.Session', 'SetBrightness', 'ssu', 'backlight', d, String(Math.max(1, Math.round(max * n / 100)))]); return n; }
  const power = (a) => ({ lock: () => sh('loginctl', ['lock-session']), sleep: () => sh('systemctl', ['suspend']), restart: () => sh('systemctl', ['reboot']), shutdown: () => sh('systemctl', ['poweroff']), signout: () => desk === 'hyprland' ? sh('hyprctl', ['dispatch', 'exit']) : desk === 'sway' ? sh('swaymsg', ['exit']) : sh('loginctl', ['terminate-user', os.userInfo().username]) })[a]();
  const battery = async () => { try { const d = fs.readdirSync('/sys/class/power_supply').find((x) => /^BAT/.test(x)); if (!d) return null; const r = (f) => fs.readFileSync(`/sys/class/power_supply/${d}/${f}`, 'utf8').trim(); return { level: +r('capacity'), charging: /charging|full/i.test(r('status')) && !/dis/i.test(r('status')) }; } catch { return null; } };
  const helper = path.join(resources, 'hands', 'above.py'), root = safe(helper) ? rights({ helper }) : undefined, above = async (c, cwd) => { if (!root) throw new Error('This Jarvis is not installed, so he cannot get administrator rights.'); if (!root.on) await root.start(); return root.run(c, cwd || os.homedir()); };
  const command = (c, cwd, high) => high ? above(c, cwd) : new Promise((ok) => { const clean = { ...env }; delete clean.ELECTRON_RUN_AS_NODE; delete clean.LD_LIBRARY_PATH; execFile('bash', ['-c', c], { cwd: cwd || os.homedir(), timeout: 120000, maxBuffer: 8 << 20, env: clean }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: String(out), err: String(err) })); });

  return {
    os: 'linux', name: `Linux (${wayland ? 'Wayland' : 'X11'}, ${desk})`, shell: 'bash', wayland, desk, listApps, launch, start: () => sh('busctl', ['--user', 'set-property', 'org.a11y.Bus', '/org/a11y/bus', 'org.a11y.Status', 'IsEnabled', 'b', 'true']).catch(() => {}), windows, windowDo, showDesktop, mouse, glide, point, press, keys, type, screenshot,
    // Wayland hides who is in front and where, so the desktop is asked for that part.
    async readWindow(window, o = {}) {
      const how = { limit: o.limit || 140, kinds: o.kinds, all: o.all, rest: o.rest, boxes: o.boxes, aside: o.aside, whole: o.whole }; let r = await reader.ask('read', { window, ...how }); const w = wayland ? (await windows().catch(() => [])).find((x) => window ? (x.title + ' ' + x.app).toLowerCase().includes(window.toLowerCase()) : x.active) : null;
      if (!r.items.length && !window && w) for (const n of [w.title, w.app].filter(Boolean)) { r = await reader.ask('read', { window: n, ...how }); if (r.items.length) break; }
      off = w?.rect ? [w.rect[0], w.rect[1]] : [0, 0]; for (const i of r.items) { i.at = [i.at[0] + off[0], i.at[1] + off[1]]; if (i.box) i.box = [i.box[0] + off[0], i.box[1] + off[1], i.box[2], i.box[3]]; } return r;
    },
    async item(id, what) { const r = await reader.ask('act', { id, do: what }); if (r.at) r.at = [r.at[0] + off[0], r.at[1] + off[1]]; return r; }, focused: () => reader.ask('focused', {}, 2500).catch(() => ({ secret: false })),
    /** The file to change when this browser hides its pages, or null when that is not the reason. */
    shy(app) { const n = SHY.find(([re]) => re.test(app || ''))?.[1]; if (!n || !fs.existsSync('/etc/arch-release')) return null; const f = path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), n); let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch {} return t.includes(SHOWS) ? null : { path: f, text: `${t}${t && !t.endsWith('\n') ? '\n' : ''}${SHOWS}\n` }; },
    /** Do not disturb, and who listens to your microphone besides him. */
    async quiet() {
      const off = desk === 'gnome' ? await sh('gsettings', ['get', 'org.gnome.desktop.notifications', 'show-banners'], { timeout: 1500 }).then((t) => t === 'false').catch(() => false) : await sh('busctl', ['--user', 'get-property', 'org.freedesktop.Notifications', '/org/freedesktop/Notifications', 'org.freedesktop.Notifications', 'Inhibited'], { timeout: 1500 }).then((t) => t === 'b true').catch(() => false);
      const own = path.basename(process.execPath), mics = (await sh('pactl', ['list', 'source-outputs'], { timeout: 2500 }).catch(() => '')).split(/^Source Output #/m).slice(1).filter((b) => !/media\.name = "Peak detect"|Corked: yes/i.test(b)).map((b) => /application\.process\.binary = "([^"]+)"/.exec(b)?.[1] || /application\.name = "([^"]+)"/.exec(b)?.[1] || '').filter((n) => n && n !== own && !/^(?:tijarvis|jarvis|cava|pavucontrol|easyeffects)$/i.test(n)); return { state: off ? 'quiet' : '', mics };
    },
    // "Watch me once", see the end of atspi_reader.py. Wayland tells no program where you click, so there he says that he cannot.
    async watch(on) { if (!on) { const w = watcher; watcher = null; if (w) { last = await w.ask('end').catch(() => []); w.stop(); } return true; } if (wayland) throw new Error('This desktop uses Wayland, which does not tell any program where you click. So I cannot watch you here. In a session with X11 I can.'); last = []; watcher?.stop(); watcher = new LineTool(reader.cmd, [...reader.args, 'watch']); await watcher.start(); return true; },
    // The reader knows programs by their file, the list of windows by another name, and it measures a window without its frame. The steps are kept the way the list says it, because it is asked again later.
    async watched() { const l = [...last, ...(watcher ? await watcher.ask('seen') : [])]; last = []; if (l.length) for (const w of await windows().catch(() => [])) { const same = l.filter((x) => x.title && x.title === w.title); if (same.length) byFile.set(same[0].app, w.app); if (w.rect) for (const e of same) [e.wx, e.wy, e.ww, e.wh] = w.rect; } return l.map((e) => ({ ...e, app: byFile.get(e.app) || e.app })); },
    volume, media, nowPlaying, brightness, settings, setting, power, battery, command, admin: root, stop() { root?.stop(); watcher?.stop(); reader.stop(); pointer.stop(); try { quickHand?.stdin.end(); } catch {} },
  };
};
module.exports.rights = rights;
