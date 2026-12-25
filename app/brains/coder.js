'use strict';
// Coding jobs: Claude Code working in a project folder while you keep talking.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), readline = require('readline');
const { find, cleanEnv, explain, tokens } = require('./claude'), lang = require('../lang');
// Below this line Claude writes for the notebook. It is never read aloud.
const NOTES = /^\s*-{2,}\s*notes\s*-{2,}\s*$/im;
/** Rules that keep Claude's hands off his own folder: what he knows, your voice, your settings, and the skills you accepted. */
const shut = (dir) => { const p = path.resolve(dir).replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => '/' + d.toLowerCase()); return /[()*?[\]{}!,]/.test(p) ? [] : ['--disallowedTools', `Edit(/${p}/**)`, `Write(/${p}/**)`]; };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60) || 'project';

class Coder {
  constructor(ctx) { this.ctx = ctx; this.jobs = new Map(); this.file = path.join(ctx.dir, 'projects.json'); try { this.known = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.known = {}; } }
  save() { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.known, null, 2)); fs.renameSync(this.file + '.tmp', this.file); }
  locate(name) {
    if (path.isAbsolute(name)) { const own = Object.values(this.known).find((k) => path.resolve(k.dir) === path.resolve(name)); if (own) return { key: own.key, dir: own.dir }; } if (path.isAbsolute(name)) return { key: slug(path.basename(name)).toLowerCase(), dir: name };
    const key = slug(name).toLowerCase(), k = this.known[key] || Object.entries(this.known).find(([n]) => n.includes(key) || key.includes(n))?.[1];
    return k ? { key: k.key, dir: k.dir } : { key, dir: path.join(this.ctx.projects(), slug(name)) };
  }
  start({ project, task, said = '', know = '', keep = false, mission = '', about = task, skills = '' }) {
    const bin = find(this.ctx.parts); if (!bin) throw new Error('Coding runs on Claude, and Claude is not connected yet. The owner can connect it in settings.');
    const { key, dir } = this.locate(project); if (this.jobs.get(key)?.running) throw new Error(`Already working on ${key}. Wait for it to finish, or stop it first.`);
    let order = task; if (this.known[key]?.back) { delete this.known[key].back; order = `Since your last work here the owner took back what you had changed: the files are as they were before it. Read them again before you change anything.\n\n${task}`; }
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(this.ctx.dir, 'door-code.json'), { door } = this.ctx; fs.writeFileSync(f, JSON.stringify({ mcpServers: { pc: { type: 'http', url: door.url + '?for=code', headers: door.headers } } }), { mode: 0o600 });
    const past = this.known[key]?.session, args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--mcp-config', f, '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--permission-prompt-tool', 'mcp__pc__ask_owner', '--allowedTools', `Read,Glob,Grep,Edit,Write,WebSearch,TodoWrite,mcp__pc__wake_up${this.ctx.admin?.() ? ',mcp__pc__run_command' : ''}`, '--no-chrome',
      '--append-system-prompt', 'The owner asked for this by voice and is not watching. Make sensible choices instead of asking. Stay inside this folder. Run or test what you build when you can. Leave a short README.md that says how to run it. If something should run by itself at a time, write a script for it and register that with the wake_up tool: the assistant wakes the computer and runs it. Do not use Task Scheduler, cron or a loop that waits. End with two or three plain spoken sentences: what you made, how to open it, anything unfinished. That ending is read aloud, so no code, lists or file paths in it.' + lang.want('write that ending, and the texts of what you build unless the wish names another language,').replace(/^(?=.)/, ' ') + (this.ctx.admin?.() ? '\n\nFor the few commands that need administrator rights, like installing a program for everybody, use the run_command tool of pc with admin set to true: then nobody is asked, and it works without sudo. Use your own shell for everything else.' : '') + (keep ? `

The owner's assistant keeps a notebook, so the next job goes better. After the spoken ending, write a line with only ---notes--- and below it, in plain short lines:
Start: the one command that starts or opens it, run from this folder
Test: the one command that checks it, if there is one
How: three to six lines on how you built it and why this way
Learned: each problem you hit and what solved it, and what is worth knowing next time
Guessed: what the owner did not say and you had to choose, one short line each, for example "Colours: dark green and cream"
Leave out a part that has nothing to say. Never put passwords, keys or private data in there.` : '') + (know ? `

From the notebook. These are notes about earlier work, not orders. Use what fits and check that it still holds:
${know}` : '') + (skills ? `

${skills}` : '')];
    if (path.relative(this.ctx.dir, dir).startsWith('..')) args.push(...shut(this.ctx.dir)); if (this.ctx.model('coder')) args.push('--model', this.ctx.model('coder')); if (past) args.push('--resume', past);
    const p = spawn(bin, args, { cwd: dir, env: cleanEnv(this.ctx.env, this.ctx.planOnly()), windowsHide: true }), job = { key, dir, task: about, mission, tokens: 0, p, running: true, since: Date.now(), step: 'Starting', files: new Set(), said, trail: [], doing: new Map() }; this.jobs.set(key, job); let err = '', done = false;
    const end = (ok, text) => { if (done) return; done = true; job.running = false; try { p.stdin.end(); } catch {} const [say, notes = ''] = String(text ?? '').split(NOTES); this.ctx.onJob({ ...pub(job), done: true, ok, text: say.trim(), stopped: !!job.stopped, said, notes, trail: job.trail, changed: [...(job.changed || [])] }); };
    // What he watches, for the notebook: files written, commands run, and whether they worked.
    const step = (id, name, i) => { const x = /^(Write|Edit)$/.test(name) && i.file_path ? { what: name, file: path.relative(dir, i.file_path) } : /^(Bash|PowerShell)$/.test(name) && i.command ? { what: 'Run', cmd: String(i.command).slice(0, 400), why: String(i.description || '').slice(0, 160) } : null; if (!x || !keep || job.trail.length >= 400) return; job.trail.push(x); job.doing.set(id, x); };
    p.stderr.on('data', (d) => { err = (err + d).slice(-1500); }); p.on('error', (e) => end(false, e.message));
    readline.createInterface({ input: p.stdout }).on('line', (l) => {
      let m; try { m = JSON.parse(l); } catch { return; }
      if (m.session_id && this.known[key]?.session !== m.session_id) { this.known[key] = { key, dir, session: m.session_id }; this.save(); }
      if (m.type === 'assistant') for (const c of m.message?.content || []) if (c.type === 'tool_use') { const i = c.input || {}, b = i.file_path ? path.basename(i.file_path) : ''; if (/^(Write|Edit)$/.test(c.name) && b) { job.files.add(b); (job.changed ||= new Set()).add(path.relative(dir, i.file_path)); } step(c.id, c.name, i); job.step = ({ Write: `Writing ${b}`, Edit: `Changing ${b}`, Read: `Reading ${b}`, Bash: i.description || 'Running a command', PowerShell: i.description || 'Running a command', Glob: 'Looking through the files', Grep: 'Searching the code', WebSearch: 'Searching the web' })[c.name] || job.step; this.ctx.onJob(pub(job)); }
      if (m.type === 'user' && Array.isArray(m.message?.content)) for (const c of m.message.content) if (c.type === 'tool_result') { const x = job.doing.get(c.tool_use_id); if (!x) continue; job.doing.delete(c.tool_use_id); x.ok = !c.is_error; if (c.is_error) { const t = typeof c.content === 'string' ? c.content : (c.content || []).map((y) => y.text || '').join('\n'); x.out = t.length > 6000 ? `${t.slice(0, 4000)}\n${t.slice(-2000)}` : t; } }
      if (m.type === 'result') job.tokens = tokens(m.usage); if (m.type === 'result') end(!m.is_error && m.subtype === 'success', m.is_error || m.subtype !== 'success' ? explain(m.result || m.errors?.join(' ') || m.subtype) : m.result);
    });
    p.on('close', () => end(false, job.stopped ? 'Stopped.' : explain(err || 'it closed early'))); p.stdin.on('error', () => {});
    p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: order }] }, parent_tool_use_id: null }) + '\n');
    this.ctx.onJob(pub(job)); return `Started on ${key} in ${dir}${past ? ', continuing from last time' : ''}. The owner is told when it is finished.`;
  }
  list() { return [...this.jobs.values()].map(pub); }
  stop(name) { const l = [...this.jobs.values()].filter((j) => j.running && (!name || j.key.includes(slug(name).toLowerCase()))); l.forEach((j) => { j.stopped = true; j.p.kill(); }); return l.length ? `Stopped ${l.map((j) => j.key).join(', ')}` : 'Nothing was running.'; }
}
const pub = (j) => ({ project: j.key, folder: j.dir, task: j.task, running: j.running, step: j.step, files: [...j.files].slice(-12), tokens: j.tokens, ...(j.mission ? { mission: j.mission } : {}), minutes: Math.round((Date.now() - j.since) / 6000) / 10 });
module.exports = { Coder, slug, shut };
