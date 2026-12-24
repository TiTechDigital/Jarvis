'use strict';
// History and memory as plain Markdown notes on this computer. Obsidian can open
// the folder as it is. He searches these instead of resending old conversations.
const fs = require('fs'), path = require('path');
const { flat } = require('./words');
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const time = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const STOP = new Set('the a an and or of to in on at for with is are was were what when where who how did do does i me my you your we it that this about tell said say'.split(' '));

class Notes {
  constructor(dir, on = true) { this.on = on; this.open(dir); }
  open(dir) { this.dir = dir; }
  /** Inside an Obsidian vault, your own notes are searched as well. */
  get root() { const up = path.dirname(this.dir); return fs.existsSync(path.join(up, '.obsidian')) ? up : this.dir; }
  get memoryFile() { return path.join(this.dir, 'Memory.md'); }
  write(file, head, line) { fs.mkdirSync(path.dirname(file), { recursive: true }); if (!fs.existsSync(file)) fs.writeFileSync(file, head); fs.appendFileSync(file, line); }
  log(said, reply, did = []) {
    if (!this.on) return;
    const d = new Date(), clean = (t) => String(t).replace(/\s*\n\s*/g, ' ').trim();
    this.write(path.join(this.dir, 'History', day(d) + '.md'), `# ${day(d)}\n`, `\n## ${time(d)}\n**You:** ${clean(said)}\n${did.length ? `**Done:** ${did.map(clean).join('; ')}\n` : ''}**Reply:** ${clean(reply) || '(nothing said)'}\n`);
  }
  remember(fact) { const l = `- ${fact.replace(/\s*\n\s*/g, ' ').trim()} (${day()})`; this.lines([l]); this.past?.({ what: 'remembered something about you', back: 'I have forgotten it again.', ways: [{ do: 'fact', line: l }], mem: true }); }
  /** Exact lines of the memory: written again, or taken out. */
  lines(l) { this.write(this.memoryFile, '# Memory\n\nWhat I know about you. Edit or delete anything here.\n\n', l.map((x) => x + '\n').join('')); }
  unline(line) { let t; try { t = fs.readFileSync(this.memoryFile, 'utf8').split('\n'); } catch { return false; } const i = t.lastIndexOf(line); if (i < 0) return false; t.splice(i, 1); fs.writeFileSync(this.memoryFile, t.join('\n')); return true; }
  facts() { try { return fs.readFileSync(this.memoryFile, 'utf8').split('\n').filter((l) => /^\s*[-*] /.test(l)).map((l) => l.replace(/^\s*[-*] /, '').trim()); } catch { return []; } }
  forget(what) {
    const q = flat(what).split(' ').filter((w) => w && !STOP.has(w)); if (!q.length) return []; let t; try { t = fs.readFileSync(this.memoryFile, 'utf8'); } catch { return []; } const gone = [];
    fs.writeFileSync(this.memoryFile, t.split('\n').filter((l) => { const hit = /^\s*[-*] /.test(l) && q.every((w) => flat(l).includes(w)); if (hit) gone.push(l.replace(/^\s*[-*] /, '')); return !hit; }).join('\n')); if (gone.length) this.past?.({ what: `forgot ${gone.length === 1 ? 'something' : gone.length + ' things'} about you`, back: 'I know it again.', ways: [{ do: 'facts', lines: gone.map((x) => `- ${x}`) }], mem: true }); return gone;
  }
  /** Best few matching notes, newest first when equal. Kept short on purpose. */
  search(query, limit = 6) {
    const q = [...new Set(flat(query).split(' ').filter((w) => w.length > 1 && !STOP.has(w)))]; if (!q.length) return [];
    const hits = [], add = (where, text, bonus) => { const f = flat(text), n = q.filter((w) => f.includes(w)).length; if (n) hits.push({ where, text: text.trim().slice(0, 420), score: n / q.length + bonus }); };
    this.facts().forEach((f) => add('Memory', f, 0.2));
    const h = path.join(this.dir, 'History'); let files = []; try { files = fs.readdirSync(h).filter((f) => /^\d{4}-\d\d-\d\d\.md$/.test(f)).sort().reverse().slice(0, 400); } catch {}
    files.forEach((f, i) => { for (const b of fs.readFileSync(path.join(h, f), 'utf8').split(/\n(?=## )/)) if (b.startsWith('## ')) add(f.slice(0, 10) + ' ' + b.slice(3, 8), b.slice(b.indexOf('\n') + 1), 0.1 / (1 + i)); });
    // Other notes in the same vault count too, when it is your own Obsidian folder.
    let seen = 0; const walk = (d, depth) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (seen > 1500 || e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) { if (depth < 5 && p !== h) walk(p, depth + 1); } else if (/\.md$/i.test(e.name) && p !== this.memoryFile) { seen++; let t; try { if (fs.statSync(p).size > 400000) continue; t = fs.readFileSync(p, 'utf8'); } catch { continue; } for (const para of t.split(/\n\s*\n/)) if (para.trim().length > 3) add(path.relative(this.root, p), para, 0); } } }; walk(this.root, 0);
    return hits.sort((a, b) => b.score - a.score).slice(0, limit).filter((x) => x.score >= Math.min(0.5, 1 / q.length + 0.01) || q.length === 1).map(({ where, text }) => ({ where, text }));
  }
}
/** The vault Obsidian has open, or the one used last. */
function findVault(configDir) {
  try { const v = Object.values(JSON.parse(fs.readFileSync(path.join(configDir, 'obsidian', 'obsidian.json'), 'utf8')).vaults || {}).filter((x) => x.path && fs.existsSync(x.path)).sort((a, b) => (b.open ? 1 : 0) - (a.open ? 1 : 0) || (b.ts || 0) - (a.ts || 0)); return v[0]?.path || null; } catch { return null; }
}
module.exports = { Notes, day, time, findVault };
