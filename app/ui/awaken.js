// Plays the awakening: picture, music and voice on one clock, the clock of the music.
// "full" is the whole scene, "spark" is its first seconds before setting up, "short" is every day.
import { wake } from './wake.js';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const SHORT = { from: 13, pace: 1.6, times: { weave: 16.5 }, out: 17.5 };

/** Without a graphics card this scene would be a slide show. */
function noCard() { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return true; const e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|softpipe|basic render/i.test(n); }

export async function awaken({ kind, box, sound, word, tags, hint, lines, live = {}, skipLines = [], silent = [], greeting, signal, under }) {
  if (localStorage.wake !== 'always' && noCard()) throw new Error('no graphics card');   // localStorage.wake = 'always' is for trying it anyway
  const short = kind === 'short', full = kind === 'full', stop = kind === 'spark' ? 3.7 : short ? SHORT.out : 25.1;
  await Promise.all(['560', '300', '440'].map((w) => document.fonts.load(w + ' 40px "Mona Sans"')));
  box.hidden = false;
  const scene = await wake({ box, word, tags: full ? tags : [], hint: full ? hint : '', level: () => sound.loud(), times: short ? SHORT.times : {} }), voice = full ? await sound.cut(lines) : {};
  scene.draw(short ? SHORT.from : 0); await wait(30); box.classList.add('on');
  const music = await sound.score(short ? 'short' : 'awaken'), now = () => short ? SHORT.from + music.time() * SHORT.pace : music.time();
  const queue = full ? Object.entries(scene.times.say).filter(([k]) => !silent.includes(k)) : []; let free = 0, slow = 0, seen = 0, last = performance.now(), dark = false;
  try {
    await new Promise((ok, no) => {
      signal.addEventListener('abort', ok, { once: true }); if (signal.aborted) return ok();
      const tick = () => {
        if (signal.aborted) return; const t = now(); if (t >= stop) return ok();
        // A line starts at its place in the music, or a moment later when the one before took longer.
        if (queue.length && t >= Math.max(queue[0][1], free)) { const [k] = queue.shift(), b = live[k] || (skipLines.includes(k) ? null : voice[k === 'b' ? greeting : k]); if (b) { music.back(b.duration); sound.line(b); free = t + b.duration + .12; } }
        try { scene.draw(t); } catch (e) { return no(e); }
        // Too much for this computer: fewer pixels first, and if that is not enough the simple intro.
        const n = performance.now(), d = n - last; last = n; if (++seen > 2 && !document.hidden) { slow = slow ? slow * .8 + Math.min(d, 1500) * .2 : d; if (slow > 26 && (seen > 16 || (seen > 4 && slow > 90))) { if (!scene.coarser(slow) && slow > 160 && t < 5 && !short) return no(new Error(`too slow, ${Math.round(slow)} ms a picture`)); seen = 0; slow = 0; } }
        if (!dark && !signal.aborted && stop - t < (short ? 1.1 : .9)) { dark = true; under(); box.classList.remove('on'); }
        requestAnimationFrame(tick);
      }; tick();
    });
  } finally { if (signal.aborted) sound.quiet(); music.stop(signal.aborted ? .35 : kind === 'spark' ? .9 : 3); under(); box.classList.remove('on'); await wait(signal.aborted ? 350 : 500); box.hidden = true; scene.end(); }
}
