'use strict';
// Gets the computer out of sleep in time. Windows has its task planner for that, Linux the timers of systemd.
// Both belong to you alone and need no administrator. A minute early, so that he is ready when it is time.
const { execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const TASK = 'TiJarvis wake', NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], two = (n) => String(n).padStart(2, '0'), q = (s) => `'${String(s).replace(/'/g, "''")}'`;
/** One minute before, which can be the day before. */
function early(w) {
  const [h, m] = w.at.split(':').map(Number), n = h * 60 + m - 1, back = n < 0, at = `${two(Math.floor((n + 1440) % 1440 / 60))}:${two((n + 1440) % 60)}`;
  if (w.date) { const [y, mo, d] = w.date.split('-').map(Number), x = new Date(y, mo - 1, d, h, m - 1); return { at: `${two(x.getHours())}:${two(x.getMinutes())}`, date: `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`, days: [], time: x }; } return { at, date: '', days: w.days.map((d) => back ? (d + 6) % 7 : d).sort(), time: null };
}
/** The commands for the task planner. Dates are given as numbers, so no language of Windows can misread them. */
function windowsPlan(list, exe, now = new Date()) {
  const t = list.map(early).filter((w) => !w.time || w.time > now).slice(0, 40).map((w) => { const [h, m] = w.at.split(':').map(Number), [y, mo, d] = (w.date || `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`).split('-').map(Number), at = `(New-Object DateTime ${y},${mo},${d},${h},${m},0)`; return w.date ? `New-ScheduledTaskTrigger -Once -At ${at}` : `New-ScheduledTaskTrigger -Weekly -DaysOfWeek ${w.days.map((x) => NAMES[x]).join(',')} -At ${at}`; });
  if (!t.length) return `if (Get-ScheduledTask -TaskName ${q(TASK)} -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName ${q(TASK)} -Confirm:$false }`;
  // In one line: PowerShell reads it line by line, and would go on after a mistake.
  return `try { ${["$ErrorActionPreference='Stop'", `$t = @(${t.map((x) => `(${x})`).join(', ')})`, `$a = New-ScheduledTaskAction -Execute ${q(exe)} -Argument '--wake'`, '$s = New-ScheduledTaskSettingsSet -WakeToRun -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances Parallel -ExecutionTimeLimit ([TimeSpan]::Zero)', `Register-ScheduledTask -TaskName ${q(TASK)} -Description 'Wakes the computer when Jarvis has something to do. He removes it himself when no wake-up is set.' -Action $a -Trigger $t -Settings $s -Force | Out-Null`].join('; ')} } catch { [Console]::Error.WriteLine($_); exit 1 }`;
}
function linuxPlan(list, exe, now = new Date()) {
  const on = list.map(early).filter((w) => !w.time || w.time > now).map((w) => `OnCalendar=${w.date || w.days.map((d) => NAMES[d].slice(0, 3)).join(',') + ' *-*-*'} ${w.at}:00`); if (!on.length) return null;
  return { timer: `[Unit]\nDescription=Wakes the computer when Jarvis has something to do\n\n[Timer]\n${on.join('\n')}\nWakeSystem=true\nAccuracySec=1s\n\n[Install]\nWantedBy=timers.target\n`, service: `[Unit]\nDescription=TiJarvis wakes up\n\n[Service]\nType=exec\nExecStart=${exe} --wake\n` };
}
const run = (f, a, ms = 20000) => new Promise((ok, no) => execFile(f, a, { timeout: ms, windowsHide: true }, (e, out, err) => e ? no(new Error(String(err || e.message).trim().slice(0, 300))) : ok(String(out))));

/** command: runs a line of PowerShell. exe: the program to start. real: false while he runs from his source code, then nothing is planned. */
module.exports = function waker({ win, command, exe, real = true, log = () => {} }) {
  if (!real) return { plan: async () => '', allowed: async () => true, allow: async () => {}, windowsPlan, linuxPlan };
  if (win) return {
    async plan(list, now) { const r = await command(windowsPlan(list, exe, now)); if (r.code !== 0) { log(`wake planner: ${(r.err || r.out).trim().slice(0, 300)}`); return 'Windows did not let me set the clock, so the computer has to be awake at that time.'; } return list.length && !await this.allowed() ? 'Windows does not let programs wake this computer yet.' : ''; },
    /** Windows has its own switch for this, one for the plug and one for the battery. */
    async allowed() { const r = await command('powercfg /q SCHEME_CURRENT SUB_SLEEP RTCWAKE'), n = [...String(r.out).matchAll(/0x([0-9a-f]{8})/gi)].slice(-2).map((m) => parseInt(m[1], 16)); return n.length < 2 || n.every((x) => x === 1); },
    async allow() { const r = await command(['/setacvalueindex SCHEME_CURRENT SUB_SLEEP RTCWAKE 1', '/setdcvalueindex SCHEME_CURRENT SUB_SLEEP RTCWAKE 1', '/setactive SCHEME_CURRENT'].map((x) => `powercfg ${x}\nif ($LASTEXITCODE) { exit $LASTEXITCODE }`).join('\n')); if (r.code !== 0) throw new Error('Windows did not accept it.'); },
  };
  const dir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'systemd', 'user'), T = path.join(dir, 'tijarvis-wake.timer'), S = path.join(dir, 'tijarvis-wake.service'), ctl = (...a) => run('systemctl', ['--user', ...a]);
  return {
    async plan(list, now) {
      const p = linuxPlan(list, exe, now); if (!p) { if (fs.existsSync(T)) { await ctl('disable', '--now', 'tijarvis-wake.timer').catch(() => {}); fs.rmSync(T, { force: true }); fs.rmSync(S, { force: true }); await ctl('daemon-reload').catch(() => {}); } return ''; }
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(T, p.timer); fs.writeFileSync(S, p.service); await ctl('daemon-reload'); await ctl('enable', 'tijarvis-wake.timer'); await ctl('restart', 'tijarvis-wake.timer'); return may() ? '' : 'This system does not let me wake it from sleep, so the computer has to be awake at that time.';
    },
    allowed: async () => true, allow: async () => {},
  };
};
/** Since version 254 systemd gives its user part the right to wake the computer. Older ones do not. */
function may() { try { const me = process.getuid(); for (const p of fs.readdirSync('/proc')) { if (!/^\d+$/.test(p)) continue; try { if (fs.statSync(`/proc/${p}`).uid !== me || !/systemd\0--user/.test(fs.readFileSync(`/proc/${p}/cmdline`, 'utf8'))) continue; const c = BigInt('0x' + /CapEff:\s*([0-9a-f]+)/.exec(fs.readFileSync(`/proc/${p}/status`, 'utf8'))[1]); return (c >> 35n & 1n) === 1n; } catch {} } } catch {} return false; }
Object.assign(module.exports, { windowsPlan, linuxPlan, early, TASK });
