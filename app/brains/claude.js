'use strict';
// Claude, through Anthropic's own Claude Code program, signed in by the owner.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), readline = require('readline');
const WIN = process.platform === 'win32', EXE = WIN ? 'claude.exe' : 'claude';

function find(root) {
  const mine = path.join(root, 'claude', 'package', EXE); if (fs.existsSync(mine)) return mine;
  for (const d of [path.join(os.homedir(), '.local', 'bin'), ...(process.env.PATH || '').split(path.delimiter)]) { const p = path.join(d, EXE); try { if (d && fs.statSync(p).isFile()) return p; } catch {} }
  return null;
}
// With "Use my plans only" switched on, pay-per-use access keys are left out so nothing is billed there.
const PAID = /^(ANTHROPIC_|OPENAI_API_KEY$|CODEX_API_KEY$|META_API_KEY$)/;
const cleanEnv = (extra = {}, planOnly = false) => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(CLAUDECODE|CLAUDE_CODE_|ELECTRON_|CHROME_DESKTOP|LD_LIBRARY_PATH$)/.test(k) || (planOnly && PAID.test(k))) delete e[k]; return { ...e, MCP_TOOL_TIMEOUT: '900000', DISABLE_AUTOUPDATER: '1', ...extra }; };
/** What a job used, without what was only read again from before: that part costs almost nothing. */
const tokens = (u) => u ? (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0) : 0;
const short = (n) => n.replace(/^mcp__pc__/, '');

function explain(t) {
  t = String(t || '');
  if (/log ?in|OAuth|authenticat|401|credential|invalid api key/i.test(t)) return 'Claude is not signed in any more. Open settings and connect Claude again.';
  if (/limit|quota|429|resets? at/i.test(t)) return 'Your Claude plan has reached its limit for now. ' + (/resets?[^.\n]{0,40}/i.exec(t)?.[0] ? 'It ' + /resets?[^.\n]{0,40}/i.exec(t)[0].trim() + '.' : 'Switch me to another brain, or wait a while.');
  if (/ENOTFOUND|ECONN|network|fetch failed|timed? ?out|unable to connect/i.test(t)) return 'I cannot reach Claude. Check the internet connection.';
  if (/plan|subscription|not (available|supported)/i.test(t)) return 'Your Claude account does not include this. It needs a paid Claude plan.';
  return 'Claude stopped with a problem: ' + t.replace(/\s+/g, ' ').slice(0, 160);
}

class Claude {
  constructor(ctx) { this.ctx = ctx; this.id = 'claude'; this.name = 'Claude'; }
  get bin() { return find(this.ctx.parts); }
  status() {
    const bin = this.bin; if (!bin) return Promise.resolve({ installed: false, ready: false });
    return new Promise((ok) => { let o = ''; const p = spawn(bin, ['auth', 'status'], { env: cleanEnv(this.ctx.env, this.ctx.planOnly()), windowsHide: true }); p.stdout.on('data', (d) => { o += d; }); const t = setTimeout(() => p.kill(), 15000); p.on('error', () => ok({ installed: true, ready: false })); p.on('close', () => { clearTimeout(t); let j = {}; try { j = JSON.parse(o); } catch {} ok({ installed: true, ready: !!j.loggedIn && !(this.ctx.planOnly() && /api|console/i.test(j.authMethod || '')), who: j.email || j.subscriptionType || '' }); }); });
  }
  /** Starts Anthropic's own sign-in. It opens the browser and finishes there. */
  signIn({ onUrl, signal }) {
    return new Promise((ok, no) => { const p = this.login = spawn(this.bin, ['auth', 'login'], { env: cleanEnv(this.ctx.env, this.ctx.planOnly()), windowsHide: true }); let o = ''; const see = (d) => { o += d; const u = /https:\/\/\S+oauth\S+/.exec(o); if (u && onUrl) { onUrl(u[0]); onUrl = null; } }; p.stdout.on('data', see); p.stderr.on('data', see); p.on('error', no); signal?.addEventListener('abort', () => p.kill()); p.on('close', (c) => c === 0 ? ok() : no(new Error('The sign-in did not finish. Try once more.'))); });
  }
  code(c) { this.login?.stdin.write(c.trim() + '\n'); }

  start() {
    if (this.p) return;
    const f = path.join(this.ctx.dir, 'door.json'), { door, bare } = this.ctx; fs.mkdirSync(this.ctx.work, { recursive: true });
    // Bare: only to talk with, for his lessons. No hands and no tools.
    if (!bare) fs.writeFileSync(f, JSON.stringify({ mcpServers: { pc: { type: 'http', url: door.url + '?for=claude', headers: door.headers } } }), { mode: 0o600 });
    const p = this.p = spawn(this.bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--system-prompt', this.ctx.persona(), ...(bare ? ['--strict-mcp-config', ...(bare === 'web' ? ['--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch,WebFetch'] : ['--tools', ''])] : ['--mcp-config', f, '--tools', 'WebSearch,WebFetch', '--allowedTools', 'mcp__pc,WebSearch,WebFetch', '--permission-prompt-tool', 'mcp__pc__ask_owner']), '--setting-sources', '', '--model', this.ctx.model('claude') || (this.ctx.pace() === 'smart' ? 'sonnet' : 'haiku'), '--effort', 'low', '--no-chrome'], { cwd: this.ctx.work, env: cleanEnv({ ...this.ctx.env, ...(this.ctx.pace() === 'smart' ? {} : { CLAUDE_CODE_DISABLE_THINKING: '1' }) }, this.ctx.planOnly()), windowsHide: true });
    this.err = ''; p.stderr.on('data', (d) => { this.err = (this.err + d).slice(-2000); });
    readline.createInterface({ input: p.stdout }).on('line', (l) => { let m; if (this.p !== p) return; try { m = JSON.parse(l); } catch { return; } this.on(m); });   // an old one that is just being closed may still say something
    p.on('error', (e) => this.fail(e.message)); p.on('close', () => { if (this.p === p) { this.p = null; this.fail(this.err || 'it closed'); } }); p.stdin.on('error', () => {});
  }
  fail(why) { const t = this.turn; this.turn = null; if (t) t.no(new Error(explain(why))); }
  on(m) {
    const t = this.turn; if (!t) return; if (m.type !== 'system') t.onLife?.(); if (m.parent_tool_use_id) return;
    if (m.type === 'stream_event') { const e = m.event; if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') { t.text += e.delta.text; t.onDelta(e.delta.text); } else if (e.type === 'content_block_stop' && t.text && !/\s$/.test(t.text)) { t.text += '\n'; t.onDelta('\n'); } else if (e.type === 'content_block_start' && e.content_block?.type === 'tool_use' && !e.content_block.name.startsWith('mcp__pc__')) t.onTool(/web/i.test(e.content_block.name) ? 'Search the web' : short(e.content_block.name)); }
    if (m.type === 'result') { this.turn = null; this.spent = tokens(m.usage); if (t.stopped) return t.ok(t.text.trim()); if (m.is_error || m.subtype !== 'success') { const why = m.result || m.errors?.join(' ') || m.subtype; if (/limit|auth|login|401/i.test(String(why))) this.reset(); return t.no(new Error(explain(why))); } if (!t.text.trim() && m.result) t.onDelta(m.result); t.ok((t.text || m.result || '').trim()); }
  }
  /** Starts the program ahead of time, so the first question does not wait for it. */
  warm() { if (this.bin && !this.p) this.start(); }
  /** One question at a time. Whoever is stopped while he still waits for his turn is never sent: his answer would come as the answer to the next one. */
  async ask(text, { onDelta, onTool, onLife }) {
    this.stop(); const job = this.job = { off: false }; await this.ending; if (job.off) return ''; return new Promise((ok, no) => { this.start(); this.turn = { ok, no, onDelta, onTool, onLife, text: '' }; this.p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] }, parent_tool_use_id: null }) + '\n'); });
  }
  stop() {
    if (this.job) this.job.off = true; if (!this.turn || this.turn.stopped) return; const p = this.p, t = this.turn; t.stopped = true; const done = t.ok; this.ending = new Promise((k) => { t.ok = (v) => { done(v); k(); }; t.no = () => { done(t.text); k(); }; });
    p?.stdin.write(JSON.stringify({ type: 'control_request', request_id: crypto.randomUUID(), request: { subtype: 'interrupt' } }) + '\n'); setTimeout(() => { if (this.turn === t) { this.turn = null; if (this.p === p) this.reset(); t.ok(t.text.trim()); } }, 1200);
  }
  reset() { const p = this.p; this.p = null; this.turn = null; try { p?.stdin.end(); p && setTimeout(() => p.exitCode === null && p.kill(), 1500); } catch {} }
}
module.exports = { Claude, find, cleanEnv, explain, tokens, PAID };
