// The first thing you see. One thread is drawn across the dark, opens into the whole
// bundle and spells his name. Long with his voice the first time, three seconds after that.
const wait = (ms, signal) => new Promise((ok) => { if (signal.aborted) return ok(); const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });

export async function intro({ threads, sound, name, long, line, signal }) {
  const skip = new Promise((ok) => signal.addEventListener('abort', ok, { once: true }));
  threads.birth = threads.open = 0; sound.swell(long ? 3.4 : 1.7);
  if (threads.still) threads.settle();
  await wait(long ? 350 : 80, signal);
  threads.tween('birth', 1, long ? 1700 : 850); await wait(long ? 1500 : 600, signal);
  threads.tween('open', 1, long ? 1900 : 1000); await wait(long ? 900 : 350, signal);
  if (!signal.aborted) threads.show(name, 1e9);
  await wait(long ? 900 : 1700, signal);
  if (long && !signal.aborted) { await Promise.race([sound.clip(line), skip]); await wait(700, signal); }
  if (signal.aborted) { threads.settle(); sound.quiet(); }
  threads.hide();
}
