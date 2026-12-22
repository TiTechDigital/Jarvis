'use strict';
// Muse, through Meta's own Muse Code program and its published kit.
const fs = require('fs'), path = require('path'), os = require('os'), { pathToFileURL } = require('url');
const { PAID } = require('./claude');
const EXE = process.platform === 'win32' ? 'muse.exe' : 'muse';
const say = (t) => { t = String(t || ''); if (/auth|log ?in|sign|401|credential/i.test(t)) return 'Muse is not signed in. Open settings and connect Muse again.'; if (/limit|quota|429|usage/i.test(t)) return 'Your Muse plan has reached its limit for now. Switch me to another brain, or wait a while.'; return 'Muse stopped with a problem: ' + t.replace(/\s+/g, ' ').slice(0, 160); };
class Muse {
  constructor(ctx) { this.ctx = ctx; this.id = 'muse'; this.name = 'Muse'; }
  get bin() { const w = process.env.LOCALAPPDATA || ''; for (const d of [path.join(os.homedir(), '.muse', 'bin'), path.join(os.homedir(), '.local', 'bin'), path.join(w, 'muse', 'bin'), path.join(w, 'Programs', 'muse'), ...(process.env.PATH || '').split(path.delimiter)]) { const p = path.join(d, EXE); try { if (d && fs.statSync(p).isFile()) return p; } catch {} } return null; }
  async start() {
    if (this.client) return; const { MuseClient } = await import(pathToFileURL(path.join(__dirname, '..', 'node_modules', '@muse-code', 'sdk', 'dist', 'src', 'index.js')).href);
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(ELECTRON_|LD_LIBRARY_PATH$)/.test(k) || (this.ctx.planOnly() && PAID.test(k))) delete env[k]; Object.assign(env, this.ctx.env); fs.mkdirSync(this.ctx.work, { recursive: true });
    this.client = await MuseClient.spawn({ museBin: this.bin, args: ['serve'], cwd: this.ctx.work, env, clientInfo: { name: 'jarvis_desktop', version: '1.0.0' }, signal: AbortSignal.timeout(25000), ...(this.ctx.museSpawn || {}) });
    this.client.closed.then(() => { this.client = null; this.session = null; });
  }
  async status() { if (!this.bin && !this.ctx.museSpawn) return { installed: false, ready: false }; try { await this.start(); const r = await this.client.listModels(); return { installed: true, ready: (r.models || []).length > 0 }; } catch { return { installed: true, ready: false }; } }
  async ask(text, { onDelta, onTool }) {
    try {
      await this.start(); const { door } = this.ctx;
      if (!this.session) {
        const m = this.ctx.model('muse');
        this.session = await this.client.startSession({ workspaceRoot: this.ctx.work, approvalMode: 'promptUnmatched', ...(m ? { modelId: m } : {}), config: { developerPrompt: this.ctx.persona(), mcpServers: { pc: { transport: 'streamableHttp', url: door.url + '?for=muse', headers: door.headers, mode: 'required' } } } });
        this.session.onApproval(async (q) => { const c = q.availableChoices, mine = JSON.stringify(q).includes('"pc"') || /mcp__pc|\bpc[_./:]/.test(JSON.stringify(q)); const yes = mine || await this.ctx.askOwner('Muse wants to use one of its own tools. ' + (q.title || q.summary || q.toolName || '')); const pick = c.find((x) => yes ? /^approve/i.test(x.decision) && x.scope === 'once' : /^(denied|deny|reject)/i.test(x.decision)) || c.find((x) => yes ? /^approve/i.test(x.decision) : !/^approve/i.test(x.decision)); return { choiceId: (pick || c[c.length - 1]).choiceId }; });
      }
      const turn = this.turn = await this.session.sendUserTurn({ input: [{ type: 'text', text }] }); let out = ''; const spoken = new Set();
      const kinds = (async () => { for await (const i of turn.items()) { const it = i.item || i; const k = it.type || it.kind; if (/agent.?message/i.test(k)) spoken.add(it.id || it.itemId); else if (/tool|mcp/i.test(k) && !JSON.stringify(it).includes('"pc"')) onTool('Use a Muse tool'); } })().catch(() => {});
      const words = (async () => { for await (const d of turn.deltas()) if ((!d.field || d.field === 'text') && !/reason/i.test(d.itemId)) { if (spoken.size && !spoken.has(d.itemId)) continue; out += d.delta; onDelta(d.delta); } })().catch(() => {});
      const end = await turn.completed; await Promise.race([Promise.all([kinds, words]), new Promise((k) => setTimeout(k, 400))]); this.turn = null;
      const final = end?.finalText || ''; if (!out && final) { out = final; onDelta(final); } const bad = end?.terminal?.error || end?.error; if (!out && bad) throw new Error(bad.message || JSON.stringify(bad)); return out.trim();
    } catch (e) { this.turn = null; throw new Error(say(e.message)); }
  }
  stop() { this.turn?.interrupt().catch(() => {}); }
  reset() { this.session?.leave?.().catch?.(() => {}); this.session = null; }
  quit() { this.client?.close().catch(() => {}); }
}
module.exports = { Muse };
