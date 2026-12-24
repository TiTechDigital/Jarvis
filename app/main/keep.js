'use strict';
// Looks after his memory. Every day and before every update the files with what he knows are copied,
// and a file that cannot be read any more is put back from the newest good copy.
const fs = require('fs'), path = require('path');
const FILES = ['settings.json', 'learned.json', 'knowhow.json', 'lessons.json', 'training.json', 'projects.json', 'wakes.json', 'missions.json', 'briefs.json', 'voice.json', 'skills.json', 'together.json', 'jobs.json'], KEEP = 7;
const good = (f) => { try { const x = JSON.parse(fs.readFileSync(f, 'utf8')); return !!x && typeof x === 'object'; } catch { return false; } };

class Keep {
  constructor(dir, log = () => {}) { this.dir = dir; this.home = path.join(dir, 'backups'); this.log = log; }
  /** Newest first. */
  copies() { try { return fs.readdirSync(this.home).map((n) => path.join(this.home, n)).filter((d) => fs.statSync(d).isDirectory()).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs); } catch { return []; } }
  /** Before anything reads his memory. Says which files were put back. */
  rescue() {
    const back = []; for (const n of FILES) { const f = path.join(this.dir, n); if (!fs.existsSync(f) || good(f)) continue; const from = this.copies().map((d) => path.join(d, n)).find(good); if (!from) continue; try { fs.copyFileSync(f, f + '.broken'); fs.copyFileSync(from, f + '.tmp'); fs.renameSync(f + '.tmp', f); back.push(n); this.log(`memory: ${n} was damaged and is back from ${path.basename(path.dirname(from))}`); } catch (e) { this.log(`memory: ${e.message}`); } }
    return back;
  }
  copy(name) {
    try {
      const d = path.join(this.home, name), t = d + '.new'; fs.rmSync(t, { recursive: true, force: true }); fs.mkdirSync(t, { recursive: true }); let n = 0;
      for (const f of FILES) { const from = path.join(this.dir, f); if (good(from)) { fs.copyFileSync(from, path.join(t, f)); n++; } }
      if (!n) { fs.rmSync(t, { recursive: true, force: true }); return 0; } fs.rmSync(d, { recursive: true, force: true }); fs.renameSync(t, d); const now = new Date(); fs.utimesSync(d, now, now);
      for (const old of this.copies().slice(KEEP)) fs.rmSync(old, { recursive: true, force: true }); return n;
    } catch (e) { this.log(`memory copy: ${e.message}`); return 0; }
  }
  daily(now = new Date()) { const n = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; return fs.existsSync(path.join(this.home, n)) ? 0 : this.copy(n); }
  /** You told him to forget: then the copies forget too. */
  forget(...names) { for (const d of this.copies()) for (const n of names) fs.rmSync(path.join(d, n), { force: true }); }
}
module.exports = { Keep, FILES };
