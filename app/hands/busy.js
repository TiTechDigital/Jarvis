'use strict';
// Which programs keep the computer busy, measured over one second. Only names and numbers, and only when he looks at the computer.
const fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process');
const NAMES = { chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', code: 'Visual Studio Code', spotify: 'Spotify', discord: 'Discord', teams: 'Teams', 'ms-teams': 'Teams', msmpeng: 'The virus check of Windows', searchindexer: 'The search of Windows', tiworker: 'Windows Update', explorer: 'The Windows desktop', steam: 'Steam', claude: 'Claude', codex: 'ChatGPT' };
// What belongs to him is counted elsewhere, and these are not programs.
const SKIP = /^(?:tijarvis|jarvis|electron|idle|_total|system|memory compression|registry|powershell|pwsh|ps|conhost)$/i;
const WAY = "$w=[Diagnostics.Stopwatch]::StartNew();$a=@{};Get-Process|ForEach-Object{$a[$_.Id]=$_.CPU};Start-Sleep -Milliseconds 1000;$l=Get-Process|ForEach-Object{$c=0;if($a.ContainsKey($_.Id) -and $_.CPU){$c=$_.CPU-$a[$_.Id]};[pscustomobject]@{n=$_.ProcessName;c=$c;m=$_.WorkingSet64}};$s=$w.Elapsed.TotalSeconds;ConvertTo-Json -Compress -Depth 3 @{s=$s;l=@($l|Group-Object n|ForEach-Object{@{n=$_.Name;c=($_.Group|Measure-Object c -Sum).Sum;m=($_.Group|Measure-Object m -Sum).Sum}}|Sort-Object {-$_.c}|Select-Object -First 12)}";
const nice = (l, secs, cores) => l.filter((x) => x.n && !SKIP.test(x.n)).map((x) => ({ name: NAMES[x.n.toLowerCase()] || x.n[0].toUpperCase() + x.n.slice(1), cpu: Math.round(Math.max(0, x.c) / secs / cores * 100), memory: Math.round(x.m / 2 ** 20) })).filter((x) => x.cpu >= 3).sort((a, b) => b.cpu - a.cpu).slice(0, 4);
function linux() {
  const o = new Map(); for (const p of fs.readdirSync('/proc')) if (/^\d+$/.test(p)) try { const t = fs.readFileSync(`/proc/${p}/stat`, 'utf8'), i = t.lastIndexOf(')'), f = t.slice(i + 2).split(' '), n = t.slice(t.indexOf('(') + 1, i); o.set(p, { n, c: (+f[11] + +f[12]) / 100, m: +f[21] * 4096 }); } catch {} return o;
}
async function busy(mine = []) {
  const cores = os.cpus().length;
  if (process.platform === 'win32') return new Promise((ok) => execFile(process.env.JARVIS_PS || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', WAY], { windowsHide: true, timeout: 15000 }, (e, out) => { try { const r = JSON.parse(out); ok(nice([].concat(r.l || []), r.s, cores)); } catch { ok([]); } }));
  const t = Date.now(), a = linux(); await new Promise((k) => setTimeout(k, 1000)); const secs = (Date.now() - t) / 1000, sum = new Map(), own = new Set(mine.map(String));
  for (const [p, x] of linux()) { if (own.has(p)) continue; const s = sum.get(x.n) || { n: x.n, c: 0, m: 0 }; s.c += a.has(p) ? x.c - a.get(p).c : 0; s.m += x.m; sum.set(x.n, s); } return nice([...sum.values()], secs, cores);
}
module.exports = { busy, nice, WAY };
