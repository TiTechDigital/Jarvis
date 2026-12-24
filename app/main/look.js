'use strict';
// His own look at a page Claude has built. It opens unseen, cut off from everything else, and he notes what is wrong with it:
// errors, missing files, broken pictures, dead links, an empty page, and whether it fits on a phone. This costs no tokens.
const fs = require('fs'), path = require('path'), { fileURLToPath, pathToFileURL } = require('url');
const MOST = 25000, wait = (ms) => new Promise((k) => setTimeout(k, ms));
/** What the page itself can tell. Runs inside of it, once at the size of a screen and once at the size of a phone. */
const ASK = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.01; };
  const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/)[0] : ''), w = document.documentElement.clientWidth;
  const wide = document.documentElement.scrollWidth > w + 4 ? [...document.body.querySelectorAll('*')].filter((e) => vis(e) && e.getBoundingClientRect().right > w + 4 && getComputedStyle(e).position !== 'fixed').slice(0, 3).map(name) : [];
  return { text: (document.body?.innerText || '').trim().length, drawn: [...document.querySelectorAll('img,canvas,svg,video,iframe,input,button')].filter(vis).length, over: document.documentElement.scrollWidth - w, wide,
    broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && (i.getAttribute('src') || i.srcset)).map((i) => i.getAttribute('src') || '').slice(0, 6), waiting: [...document.images].filter((i) => !i.complete && i.loading !== 'lazy').length,
    links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => h && !/^(?:javascript|data|blob):/i.test(h)).slice(0, 300), ids: [...document.querySelectorAll('[id],a[name]')].map((e) => e.id || e.name).slice(0, 2000), phone: !!document.querySelector('meta[name=viewport]') };
})()`;
/** Links to files that are not there, and to places on the page that do not exist. */
function dead(at, { links, ids }) { const out = []; for (const h of new Set(links)) { if (/^#./.test(h)) { let id = h.slice(1); try { id = decodeURIComponent(id); } catch {} if (id !== 'top' && !/^[!/]/.test(id) && !ids.includes(id)) out.push(h); } else if (/^file:/.test(at) && !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(h) && h !== '#') try { const f = fileURLToPath(new URL(h.replace(/[?#].*$/, '') || '.', at)); if (!fs.existsSync(f)) out.push(h); } catch {} } return out.slice(0, 6); }
const short = (u, root) => { u = String(u).split(/[?#]/)[0]; try { if (/^file:/.test(u)) return path.relative(root, fileURLToPath(u)).split(path.sep).join('/') || u; const x = new URL(u); return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname) ? x.pathname : u; } catch { return u; } };

module.exports = ({ BrowserWindow, session, log = () => {} }) => {
  let n = 0;
  /** file or url. last: the whole thing should be ready now, so dead links and the phone count too. Returns { problems, jpeg }. */
  return async function look({ file, url, last = true }) {
    const at = file ? pathToFileURL(file).href : url, root = file ? path.dirname(file) : '', own = (u) => root ? /^file:/.test(u) : u.startsWith(new URL(at).origin), ses = session.fromPartition(`look-${process.pid}-${++n}`, { cache: false }), problems = [], add = (t) => { t = String(t).replace(/\s+/g, ' ').trim().slice(0, 400); if (t && !problems.includes(t) && problems.length < 20) problems.push(t); };
    ses.setPermissionRequestHandler((_, __, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', (e) => e.preventDefault());
    // A page on this computer may read its own folder and nothing else here.
    ses.webRequest.onBeforeRequest((d, cb) => { if (/^file:/.test(d.url)) { let inside = false; try { const r = path.relative(root, fileURLToPath(d.url.split(/[?#]/)[0])); inside = !!root && !r.startsWith('..') && !path.isAbsolute(r); } catch {} return cb({ cancel: !inside }); } cb({}); });
    ses.webRequest.onCompleted((d) => { if (d.statusCode >= 400 && !/favicon\.ico/.test(d.url)) add(`${short(d.url, root)} answers ${d.statusCode}${own(d.url) ? '' : ` (${d.url.slice(0, 160)})`}`); });
    ses.webRequest.onErrorOccurred((d) => { if (/ERR_ABORTED/.test(d.error) || /favicon\.ico|^devtools:|^data:|^blob:/.test(d.url)) return; add(own(d.url) ? `The file ${short(d.url, root)} is missing or cannot be loaded` : `${d.url.slice(0, 200)} cannot be loaded (${d.error})`); });
    const w = new BrowserWindow({ width: 1280, height: 800, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, webgl: true, backgroundThrottling: false } }), c = w.webContents; c.setAudioMuted(true); c.setFrameRate(10);
    c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e, u) => { if (!own(u)) e.preventDefault(); }); c.on('will-prevent-unload', (e) => e.preventDefault());
    c.on('console-message', (e) => { const l = e.level, t = e.message || ''; if (l !== 'error' || /Failed to load resource|favicon|Content Security Policy|Autoplay|WebGL|GPU|ERR_/i.test(t)) return; const s = short(e.sourceId || '', root); add(`Error in the page: ${t.slice(0, 260)}${s ? ` (${s}${e.lineNumber ? `, line ${e.lineNumber}` : ''})` : ''}`); });
    let gone = ''; c.on('render-process-gone', (_, d) => { gone = d.reason; }); c.on('unresponsive', () => { gone ||= 'it hangs'; }); const guard = setTimeout(() => { gone ||= 'it takes too long'; try { c.forcefullyCrashRenderer(); } catch {} }, MOST), ask = () => Promise.race([c.executeJavaScript(ASK), wait(5000).then(() => { throw new Error('it hangs'); })]);
    try {
      const err = await Promise.race([c.loadURL(at).then(() => '', (e) => String(e.message)), wait(12000).then(() => '')]); if (err && !/ERR_ABORTED/.test(err)) { problems.length = 0; add(`The page does not open: ${/\((ERR_\w+)\)|(ERR_\w+)/.exec(err)?.[0] || err}`); return { problems }; }
      await c.insertCSS('::-webkit-scrollbar{display:none}').catch(() => {}); await wait(1500); let r = await ask(); for (let i = 0; i < 4 && (r.waiting || (!r.text && !r.drawn)); i++) { await wait(1000); r = await ask(); } const pic = async () => { for (let i = 0; i < 3; i++) { const p = await c.capturePage(); if (!p.isEmpty()) return p; await wait(400); } return null; }, img = await pic(), jpeg = img?.resize({ width: 960, quality: 'good' }).toJPEG(76).toString('base64');
      if (!r.text && !r.drawn) add('The page is empty: nothing can be seen on it'); for (const b of r.broken) if (!/^https?:/.test(b)) add(`The picture ${b.slice(0, 160)} does not show`);
      if (last) { for (const h of dead(c.getURL(), r)) add(`The link "${h.slice(0, 160)}" leads nowhere`); if (!r.phone && r.text) add('The page has no viewport tag, so a phone shows it tiny'); w.setContentSize(390, 844); await wait(900); const p = await ask(); if (p.over > 4) add(`On a phone (390 pixels wide) the page is ${p.over} pixels too wide, because of ${p.wide.join(', ') || 'something in it'}`); }
      return { problems, jpeg };
    } catch (e) { log(`look: ${e.message}`); if (gone) add(`The page stops working: ${gone}`); return { problems }; }
    finally { clearTimeout(guard); if (gone) add(`The page stops working: ${gone}`); try { w.destroy(); } catch {} ses.clearStorageData().catch(() => {}); }
  };
};
module.exports.dead = dead;
