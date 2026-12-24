#!/usr/bin/env node
'use strict';
// Stands in for Claude's program: takes one message after the other, needs a moment for each, and can be interrupted.
// "hang" gets no answer at all, like a line that has gone dead.
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n'), line = []; let on = null, buf = '';
const next = () => { if (on || !line.length) return; const text = line.shift(), m = on = { text }; if (/hang/.test(text) && !(process.env.HANG_ONCE && require('fs').existsSync(process.env.HANG_ONCE))) { if (process.env.HANG_ONCE) require('fs').writeFileSync(process.env.HANG_ONCE, ''); return; }
  m.t = setTimeout(() => { out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: `Answer to ${text}` } } }); out({ type: 'result', subtype: 'success', result: `Answer to ${text}` }); on = null; next(); }, 120); };
process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.type === 'user') { line.push(m.message.content[0].text); next(); } else if (m.request?.subtype === 'interrupt' && on) { const x = on; setTimeout(() => { if (on !== x) return; clearTimeout(x.t); on = null; out({ type: 'result', subtype: 'error_during_execution' }); next(); }, 60); } } });
process.stdin.on('end', () => process.exit(0));
