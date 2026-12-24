'use strict';
// Runs one script, for a wake-up. Nobody is there to answer it, so it gets no input, and after half an hour it is stopped.
const { spawn } = require('child_process');
const path = require('path');
const PLAIN = /\x1b\[[0-9;?]*[A-Za-z]/g;
/** Why this script cannot run on this computer, or nothing. */
const cannot = (f, win) => win ? /\.sh$/i.test(f) ? 'A .sh script does not run on Windows. Ask Claude to write it as .ps1.' : '' : /\.(ps1|bat|cmd)$/i.test(f) ? 'A script for Windows does not run on Linux. Ask Claude to write it as .sh.' : '';
function how(f, { win, node }) {
  const x = path.extname(f).toLowerCase(), root = process.env.SystemRoot || 'C:\\Windows', ps = process.env.JARVIS_PS || path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (/^\.[mc]?js$/.test(x)) return [[node, [f], { ELECTRON_RUN_AS_NODE: '1' }]]; if (x === '.py') return win ? [['py', ['-3', f]], ['python', [f]]] : [['python3', [f]]]; if (x === '.sh') return [['/bin/bash', [f]]];
  if (x === '.ps1') return [[ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; & '${f.replace(/'/g, "''")}'; if ($LASTEXITCODE) { exit $LASTEXITCODE } elseif (-not $?) { exit 1 }`]]];
  return [[path.join(root, 'System32', 'cmd.exe'), ['/d', '/s', '/c', `"chcp 65001 >nul & "${f}""`], {}, true]];
}
async function runScript(f, { win, node = process.execPath, env = process.env, ms = 30 * 60000 }) {
  let last = null; for (const [file, args, extra = {}, exact] of how(f, { win, node })) { last = await one(file, args, { ...env, ...extra }, !!exact, f, win, ms); if (!last.missing) return last; }
  return { code: 1, out: /\.py$/i.test(f) ? 'Python is not installed on this computer.' : last.out };
}
function one(file, args, env, exact, f, win, ms) {
  return new Promise((ok) => {
    let out = '', over = false, late = false; const p = spawn(file, args, { cwd: path.dirname(f), env, windowsHide: true, detached: !win, windowsVerbatimArguments: exact, stdio: ['ignore', 'pipe', 'pipe'] }), add = (d) => { out = (out + d).slice(-40000); };
    const kill = () => { late = true; try { if (win) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else process.kill(-p.pid, 'SIGKILL'); } catch {} }, t = setTimeout(kill, ms), end = (r) => { if (over) return; over = true; clearTimeout(t); ok(r); };
    p.stdout.on('data', add); p.stderr.on('data', add); p.on('error', (e) => end({ code: 1, out: e.message, missing: e.code === 'ENOENT' }));
    const done = (c) => end({ code: late ? 1 : c ?? 1, out: (out.replace(PLAIN, '') + (late ? '\nStopped, because it ran too long.' : '')).trim(), missing: win && c === 9009 }); p.on('exit', (c) => setTimeout(() => done(c), 400)); p.on('close', done);   // something it left running keeps the pipe open: then the exit counts
  });
}
module.exports = { runScript, cannot };
