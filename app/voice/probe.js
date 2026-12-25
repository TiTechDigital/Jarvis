'use strict';
// Tries one of his engines with so many threads and says how long it took. It runs in a process of its own and then ends, so
// that nothing of it stays in the memory. Nothing is recorded: he reads a sentence that he has just spoken himself, without a sound.
const s = require('sherpa-onnx-node'), { inner, ear, mouth, whisper, pieces } = require('./build');
const TEXT = 'You have three meetings today, and the first one starts at half past nine.', port = process.parentPort;
const best = (n, f) => { let b = null; for (let i = 0; i < n; i++) { const c = process.cpuUsage(), t = performance.now(), r = f(), ms = performance.now() - t, u = process.cpuUsage(c); if (!b || ms < b.ms) b = { r, ms, cpu: (u.user + u.system) / 1000 }; } return b; };
const down = (x, rate) => { const k = rate / 16000, o = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < o.length; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let t = 0; for (let j = a; j < b; j++) t += x[j] || 0; o[i] = t / (b - a); } return o; };
port.on('message', (e) => {
  const m = e.data; try {
    if (m.what === 'voice') {
      const t = new s.OfflineTts(mouth(inner(m.dir), m.kind, m.n)), say = (text) => t.generate({ text, enableExternalBuffer: false, ...m.kind === 'new' ? { generationConfig: new s.GenerationConfig({ sid: 7, speed: 1, numSteps: 5, extra: { lang: 'en' } }) } : { sid: m.kind === 'mike' ? 0 : 26, speed: 1 } });
      say('Hello.'); const b = best(2, () => say(TEXT)), a = b.r; port.postMessage({ ms: Math.round(b.ms), cpu: Math.round(b.cpu), secs: a.samples.length / a.sampleRate, sound: down(a.samples, a.sampleRate) });
    } else {
      const r = new s.OfflineRecognizer(ear(inner(m.dir), m.n)), read = (x) => { const st = r.createStream(); st.acceptWaveform({ sampleRate: 16000, samples: whisper(inner(m.dir)) ? pieces(x)[0] : x }); r.decode(st); return r.getResult(st).text; };
      const x = m.sound?.length ? Float32Array.from(m.sound) : Float32Array.from({ length: 64000 }, (_, i) => Math.sin(i / 9) * Math.sin(i / 4000) * 0.2); read(x.subarray(0, 16000)); const b = best(2, () => read(x)); port.postMessage({ ms: Math.round(b.ms), cpu: Math.round(b.cpu), secs: x.length / 16000, text: b.r });
    }
  } catch (err) { port.postMessage({ err: String(err.message || err) }); }
});
port.postMessage({ up: true });
