'use strict';
// Coding jobs: Claude Code working in a project folder while you keep talking.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), readline = require('readline');
const { find, cleanEnv, explain } = require('./claude');
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60) || 'project';

class Coder {
  constructor(ctx) { this.ctx = ctx; this.jobs = new Map(); this.file = path.join(ctx.dir, 'projects.json'); try { this.known = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.known = {}; } }
  save() { fs.writeFileSync(this.file, JSON.stringify(this.known, null, 2)); }
  locate(name) {
    if (path.isAbsolute(name)) return { key: slug(path.basename(name)).toLowerCase(), dir: name };
    const key = slug(name).toLowerCase(), k = this.known[key] || Object.entries(this.known).find(([n]) => n.includes(key) || key.includes(n))?.[1];
    return k ? { key: k.key, dir: k.dir } : { key, dir: path.join(this.ctx.projects(), slug(name)) };
  }
  start({ project, task }) {
    const bin = find(this.ctx.parts); if (!bin) throw new Error('Coding runs on Claude, and Claude is not connected yet. The owner can connect it in settings.');
    const { key, dir } = this.locate(project); if (this.jobs.get(key)?.running) throw new Error(`Already working on ${key}. Wait for it to finish, or stop it first.`);
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(this.ctx.dir, 'door-code.json'), { door } = this.ctx; fs.writeFileSync(f, JSON.stringify({ mcpServers: { pc: { type: 'http', url: door.url + '?for=code', headers: door.headers } } }), { mode: 0o600 });
    const past = this.known[key]?.session, args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--mcp-config', f, '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--permission-prompt-tool', 'mcp__pc__ask_owner', '--allowedTools', 'Read,Glob,Grep,Edit,Write,WebSearch,TodoWrite', '--no-chrome',
      '--append-system-prompt', 'The owner asked for this by voice and is not watching. Make sensible choices instead of asking. Stay inside this folder. Run or test what you build when you can. Leave a short README.md that says how to run it. End with two or three plain spoken sentences: what you made, how to open it, anything unfinished. That ending is read aloud, so no code, lists or file paths in it.'];
    if (this.ctx.model('coder')) args.push('--model', this.ctx.model('coder')); if (past) args.push('--resume', past);
    const p = spawn(bin, args, { cwd: dir, env: cleanEnv(this.ctx.env, this.ctx.planOnly()), windowsHide: true }), job = { key, dir, task, p, running: true, since: Date.now(), step: 'Starting', files: new Set() }; this.jobs.set(key, job); let err = '', done = false;
    const end = (ok, text) => { if (done) return; done = true; job.running = false; try { p.stdin.end(); } catch {} this.ctx.onJob({ ...pub(job), done: true, ok, text }); };
    p.stderr.on('data', (d) => { err = (err + d).slice(-1500); }); p.on('error', (e) => end(false, e.message));
    readline.createInterface({ input: p.stdout }).on('line', (l) => {
      let m; try { m = JSON.parse(l); } catch { return; }
      if (m.session_id && this.known[key]?.session !== m.session_id) { this.known[key] = { key, dir, session: m.session_id }; this.save(); }
      if (m.type === 'assistant') for (const c of m.message?.content || []) if (c.type === 'tool_use') { const i = c.input || {}, b = i.file_path ? path.basename(i.file_path) : ''; if (/^(Write|Edit)$/.test(c.name) && b) job.files.add(b); job.step = ({ Write: `Writing ${b}`, Edit: `Changing ${b}`, Read: `Reading ${b}`, Bash: i.description || 'Running a command', PowerShell: i.description || 'Running a command', Glob: 'Looking through the files', Grep: 'Searching the code', WebSearch: 'Searching the web' })[c.name] || job.step; this.ctx.onJob(pub(job)); }
      if (m.type === 'result') end(!m.is_error && m.subtype === 'success', m.is_error || m.subtype !== 'success' ? explain(m.result || m.errors?.join(' ') || m.subtype) : m.result);
    });
    p.on('close', () => end(false, job.stopped ? 'Stopped.' : explain(err || 'it closed early'))); p.stdin.on('error', () => {});
    p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: task }] }, parent_tool_use_id: null }) + '\n');
    this.ctx.onJob(pub(job)); return `Started on ${key} in ${dir}${past ? ', continuing from last time' : ''}. The owner is told when it is finished.`;
  }
  list() { return [...this.jobs.values()].map(pub); }
  stop(name) { const l = [...this.jobs.values()].filter((j) => j.running && (!name || j.key.includes(slug(name).toLowerCase()))); l.forEach((j) => { j.stopped = true; j.p.kill(); }); return l.length ? `Stopped ${l.map((j) => j.key).join(', ')}` : 'Nothing was running.'; }
}
const pub = (j) => ({ project: j.key, folder: j.dir, task: j.task, running: j.running, step: j.step, files: [...j.files].slice(-12), minutes: Math.round((Date.now() - j.since) / 6000) / 10 });
module.exports = { Coder };
