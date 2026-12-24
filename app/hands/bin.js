'use strict';
// Takes something out of the bin again. The computer itself puts things there, but Electron has no way back, so he reads
// the bin's own notes: on Linux the .trashinfo files, on Windows the $I files next to what was thrown away.
const fs = require('fs'), path = require('path'), os = require('os');
const names = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

/** One $I file of Windows: where the thing was, and when it was thrown away. */
function readI(b) {
  if (b.length < 28) return null; const v = Number(b.readBigInt64LE(0)); if (v !== 1 && v !== 2) return null;
  const at = Number((b.readBigInt64LE(16) - 116444736000000000n) / 10000n), s = v === 1 ? b.subarray(24, 24 + 520) : b.subarray(28, 28 + b.readInt32LE(24) * 2); return { at, from: s.toString('utf16le').replace(/\0.*$/s, '') };
}
function onWindows(p, root = path.win32.parse(p).root) {
  const bin = path.join(root, '$Recycle.Bin'), out = [];
  for (const sid of names(bin)) for (const n of names(path.join(bin, sid))) { if (!n.startsWith('$I')) continue; const f = path.join(bin, sid, n), r = path.join(bin, sid, '$R' + n.slice(2)); let x; try { x = readI(fs.readFileSync(f)); } catch { continue; } if (x && x.from.toLowerCase() === p.toLowerCase() && fs.existsSync(r)) out.push({ at: x.at, file: r, info: f }); }
  return out;
}
function onLinux(p, data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')) {
  const uid = String(process.getuid?.() ?? ''), homes = [[path.join(data, 'Trash'), '/']], out = []; for (let d = path.dirname(p); ; d = path.dirname(d)) { homes.push([path.join(d, `.Trash-${uid}`), d], [path.join(d, '.Trash', uid), d]); if (d === path.dirname(d)) break; }
  for (const [h, top] of homes) for (const n of names(path.join(h, 'info'))) { if (!n.endsWith('.trashinfo')) continue; const f = path.join(h, 'info', n), file = path.join(h, 'files', n.slice(0, -10)); let from; try { from = decodeURIComponent(/^Path=(.*)$/m.exec(fs.readFileSync(f, 'utf8'))[1]); } catch { continue; } if (path.resolve(top, from) !== p) continue; try { fs.lstatSync(file); out.push({ at: fs.statSync(f).mtimeMs, file, info: f }); } catch {} }
  return out;
}
/** The newest one that was thrown away from this place goes back there. */
function restore(p, { win = process.platform === 'win32', ...x } = {}) {
  const hit = (win ? onWindows(p, x.root) : onLinux(p, x.data)).sort((a, b) => b.at - a.at)[0]; if (!hit) throw new Error('is not in the bin any more'); if (fs.existsSync(p)) throw new Error('has something else in its place now');
  fs.mkdirSync(path.dirname(p), { recursive: true }); try { fs.renameSync(hit.file, p); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(hit.file, p, { recursive: true, preserveTimestamps: true }); fs.rmSync(hit.file, { recursive: true, force: true }); } fs.rmSync(hit.info, { force: true }); return p;
}
module.exports = { restore, readI, onWindows, onLinux };
