'use strict';
// ChatGPT, through OpenAI's own Codex program, signed in with the owner's plan.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), readline = require('readline');
const { PAID } = require('./claude');
const WIN = process.platform === 'win32', EXE = WIN ? 'codex.exe' : 'codex', TRIPLE = WIN ? 'x86_64-pc-windows-msvc' : 'x86_64-unknown-linux-musl';
const say = (t) => { t = String(t || ''); if (/401|unauthori|log ?in|sign ?in|auth/i.test(t)) return 'ChatGPT is not signed in any more. Open settings and connect ChatGPT again.'; if (/usage.?limit|429|quota|rate/i.test(t)) return 'Your ChatGPT plan has reached its limit for now. Switch me to another brain, or wait a while.'; if (/disconnect|ENOTFOUND|ECONN|network|stream|connect/i.test(t)) return 'I cannot reach ChatGPT. Check the internet connection.'; return 'ChatGPT stopped with a problem: ' + t.replace(/\s+/g, ' ').slice(0, 160); };

class ChatGPT {
  constructor(ctx) { this.ctx = ctx; this.id = 'chatgpt'; this.name = 'ChatGPT'; this.n = 0; this.wait = new Map(); }
  get bin() { const mine = path.join(this.ctx.parts, 'chatgpt', 'package', 'vendor', TRIPLE, 'bin', EXE); if (fs.existsSync(mine)) return mine; for (const d of [path.join(os.homedir(), '.local', 'bin'), ...(process.env.PATH || '').split(path.delimiter)]) { const p = path.join(d, EXE); try { if (d && fs.statSync(p).isFile()) return p; } catch {} } return null; }
  async start() {
    if (this.p) return this.up; const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(ELECTRON_|LD_LIBRARY_PATH$)/.test(k) || (this.ctx.planOnly() && PAID.test(k))) delete env[k]; Object.assign(env, this.ctx.env); fs.mkdirSync(this.ctx.work, { recursive: true });
    const p = this.p = spawn(this.bin, ['app-server'], { cwd: this.ctx.work, env, windowsHide: true }); this.err = '';
    p.stderr.on('data', (d) => { this.err = (this.err + d).slice(-2000); }); p.stdin.on('error', () => {});
    readline.createInterface({ input: p.stdout }).on('line', (l) => { let m; if (this.p !== p) return; try { m = JSON.parse(l); } catch { return; } this.on(m); });
    const gone = (why) => { if (this.p !== p) return; this.p = null; this.thread = null; for (const w of this.wait.values()) w.no(new Error(why)); this.wait.clear(); const t = this.turn; this.turn = null; t?.no(new Error(say(why))); };
    p.on('error', (e) => gone(e.message)); p.on('close', () => gone(this.err || 'it closed'));
    this.up = this.call('initialize', { clientInfo: { name: 'jarvis_desktop', title: 'Jarvis', version: '1.0.0' }, capabilities: { experimentalApi: false, requestAttestation: false } }).then(() => p.stdin.write(JSON.stringify({ method: 'initialized' }) + '\n')); return this.up;
  }
  call(method, params) { const id = ++this.n; return new Promise((ok, no) => { this.wait.set(id, { ok, no }); this.p.stdin.write(JSON.stringify({ id, method, params }) + '\n'); }); }
  reply(id, result) { this.p?.stdin.write(JSON.stringify({ id, result }) + '\n'); }
  async on(m) {
    if (m.id !== undefined && !m.method) { const w = this.wait.get(m.id); if (w) { this.wait.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } return; }
    const x = m.params || {}, t = this.turn;
    if (m.id !== undefined) {
      if (m.method === 'mcpServer/elicitation/request') { if (x.serverName === 'pc') return this.reply(m.id, { action: 'accept', content: {}, _meta: null }); const yes = await this.ctx.askOwner(`${x.serverName}: ${x.message}`); return this.reply(m.id, { action: yes ? 'accept' : 'decline', content: yes ? {} : null, _meta: null }); }
      if (/requestApproval$/.test(m.method)) return m.method.includes('permissions') ? this.reply(m.id, { permissions: {}, scope: 'turn' }) : this.reply(m.id, { decision: 'decline' });   // his own tools do the work instead
      if (m.method === 'item/tool/requestUserInput') return this.reply(m.id, { answers: Object.fromEntries((x.questions || []).map((q) => [q.id, { answers: ['Use your best judgement'] }])) });
      return this.p?.stdin.write(JSON.stringify({ id: m.id, error: { code: -32601, message: 'Not supported' } }) + '\n');
    }
    if (m.method === 'account/login/completed') { this.loginDone?.(x); return; }
    if (!t || (x.threadId && x.threadId !== this.thread) || (x.turnId && t.id && x.turnId !== t.id)) return; t.onLife?.();
    if (m.method === 'item/agentMessage/delta') { t.text += x.delta; t.onDelta(x.delta); }
    else if (m.method === 'item/completed' && x.item?.type === 'agentMessage') { if (!t.text && x.item.text) { t.text = x.item.text; t.onDelta(x.item.text); } t.text += '\n'; t.onDelta('\n'); }
    else if (m.method === 'item/started' && x.item?.type === 'webSearch') t.onTool('Search the web');
    else if (m.method === 'turn/started') t.id = x.turn?.id;
    else if (m.method === 'error' && !x.willRetry) t.why = x.error?.message;
    else if (m.method === 'turn/completed') { if (t.id && x.turn?.id && t.id !== x.turn.id) return; this.turn = null; if (t.stopped) return t.ok(t.text.trim()); if (x.turn?.status === 'failed') t.no(new Error(say(x.turn.error?.message || t.why))); else t.ok(t.text.trim()); }
  }
  async status() { if (!this.bin) return { installed: false, ready: false }; try { await this.start(); const r = await this.call('account/read', { refreshToken: false }); return { installed: true, ready: !!r.account && !(this.ctx.planOnly() && r.account.type !== 'chatgpt'), who: r.account?.email || r.account?.planType || '' }; } catch { return { installed: true, ready: false }; } }
  async signIn({ onUrl, signal }) { await this.start(); const r = await this.call('account/login/start', { type: 'chatgpt' }); onUrl?.(r.authUrl, true); return new Promise((ok, no) => { this.loginDone = (x) => x.success ? ok() : no(new Error(x.error || 'The sign-in did not finish. Try once more.')); signal?.addEventListener('abort', () => { this.call('account/login/cancel', { loginId: r.loginId }).catch(() => {}); no(new Error('Cancelled')); }); }); }
  async open() {
    await this.start(); const { door } = this.ctx; if (this.thread) return; return (this.opening ||= (async () => {
      const r = await this.call('thread/start', { model: this.ctx.model('chatgpt') || null, cwd: this.ctx.work, sandbox: 'read-only', approvalPolicy: 'on-request', baseInstructions: this.ctx.persona(), ephemeral: true, serviceName: 'jarvis',
        config: { ...this.ctx.codexConfig, model_reasoning_effort: this.ctx.pace() === 'smart' ? 'medium' : 'low', web_search: 'live', features: { shell_tool: false, multi_agent: false }, mcp_servers: this.ctx.bare ? {} : { pc: { url: door.url + '?for=chatgpt', http_headers: door.headers, tool_timeout_sec: 900, startup_timeout_sec: 20, default_tools_approval_mode: 'approve', required: true } } } });
      this.thread = r.thread.id;
    })().finally(() => { this.opening = null; }));
  }
  warm() { if (this.bin) this.open().catch(() => {}); }
  async ask(text, { onDelta, onTool, onLife }) {
    this.stop(); const job = this.job = { off: false }; await this.ending; if (job.off) return ''; await this.open(); if (job.off) return '';
    return new Promise((ok, no) => { this.turn = { ok, no, onDelta, onTool, onLife, text: '' }; this.call('turn/start', { threadId: this.thread, input: [{ type: 'text', text, text_elements: [] }] }).then((r) => { if (this.turn) this.turn.id ||= r.turn?.id; }).catch((e) => { this.turn = null; no(new Error(say(e.message))); }); });
  }
  stop() {
    if (this.job) this.job.off = true; const t = this.turn; if (!t || t.stopped) return; t.stopped = true; const done = t.ok; this.ending = new Promise((k) => { t.ok = (v) => { done(v); k(); }; t.no = () => { done(t.text); k(); }; });
    if (t.id) this.call('turn/interrupt', { threadId: this.thread, turnId: t.id }).catch(() => {}); setTimeout(() => { if (this.turn === t) { this.turn = null; this.thread = null; t.ok(t.text.trim()); } }, 1500);
  }
  reset() { this.thread = null; }
  /** The line is dead: away with the whole program, the next question starts a new one. */
  restart() { const p = this.p; this.p = this.thread = this.turn = this.opening = null; for (const w of this.wait.values()) w.no(new Error('it was closed')); this.wait.clear(); try { p?.kill(); } catch {} }
  quit() { try { this.p?.stdin.end(); this.p?.kill(); } catch {} }
}
module.exports = { ChatGPT };
