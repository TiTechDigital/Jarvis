'use strict';
// A private door on this computer through which the connected AI reaches his
// tools. Only programs he starts himself get the key, and it changes every time.
const http = require('http'), crypto = require('crypto');

class ToolDoor {
  constructor({ tools, call }) { this.tools = tools; this.call = call; this.token = crypto.randomBytes(24).toString('hex'); }
  listen() { return new Promise((ok, no) => { this.srv = http.createServer((q, r) => this.serve(q, r)); this.srv.requestTimeout = 0; this.srv.headersTimeout = 30000; this.srv.on('error', no); this.srv.listen(0, '127.0.0.1', () => { this.port = this.srv.address().port; ok(this); }); }); }
  get url() { return `http://127.0.0.1:${this.port}/mcp`; }
  get headers() { return { Authorization: 'Bearer ' + this.token }; }
  close() { this.srv?.closeAllConnections?.(); this.srv?.close(); }
  serve(q, r) {
    const end = (c, b, h = {}) => { r.writeHead(c, { 'Content-Type': 'application/json', ...h }); r.end(b === undefined ? '' : JSON.stringify(b)); };
    const a = Buffer.from(q.headers.authorization || ''), b = Buffer.from('Bearer ' + this.token);
    if (q.headers.origin || !/^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host || '') || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return end(403, { error: 'no' });
    if (!q.url.startsWith('/mcp')) return end(404, { error: 'not found' });
    if (q.method === 'DELETE') return end(200, {});
    if (q.method !== 'POST') return end(405, { error: 'use POST' }, { Allow: 'POST' });
    const parts = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > 4e6) q.destroy(); else parts.push(d); });
    q.on('end', async () => {
      let m; try { m = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return end(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Bad JSON' } }); }
      const many = Array.isArray(m), out = []; const scope = new URL(q.url, 'http://x').searchParams.get('for') || 'talk';
      for (const x of many ? m : [m]) { const y = await this.answer(x, scope, r); if (y) out.push(y); }
      if (!out.length) return end(202); end(200, many ? out : out[0]);
    });
  }
  async answer(m, scope, res) {
    const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result }), bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
    if (m.id === undefined) return null;
    switch (m.method) {
      case 'initialize': return ok({ protocolVersion: ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].includes(m.params?.protocolVersion) ? m.params.protocolVersion : '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'pc', title: 'This computer', version: '1.0.0' } });
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: this.tools(scope).map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema })) });
      case 'tools/call': {
        const gone = new AbortController(); res.on('close', () => { if (!res.writableEnded) gone.abort(); });
        try { return ok({ content: toContent(await this.call(m.params?.name, m.params?.arguments || {}, scope, gone.signal)), isError: false }); }
        catch (e) { return ok({ content: [{ type: 'text', text: String(e.message || e) }], isError: true }); }
      }
      case 'resources/list': return ok({ resources: [] }); case 'resources/templates/list': return ok({ resourceTemplates: [] }); case 'prompts/list': return ok({ prompts: [] });
      default: return bad(-32601, 'Not supported');
    }
  }
}
const toContent = (r) => r && r.image ? [{ type: 'image', data: r.image, mimeType: 'image/jpeg' }, { type: 'text', text: r.text || '' }] : [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r ?? 'Done') }];
module.exports = { ToolDoor };
