'use strict';
// Getting things done in whatever is open: find it by its words, move the mouse there, click, write, press play.
// One call does the whole job, so it takes a moment and not one trip to the big brain for every click.
const { findService } = require('./services'), { flat, alike } = require('../main/words'), { NOTHING } = require('./glance');
const sleep = (ms) => new Promise((k) => setTimeout(k, ms));
const BROWSER = /chrome|msedge|edge|firefox|brave|opera|vivaldi|chromium|zen|librewolf/i;
// The words on the buttons, in the languages people have their programs in.
const PLAY = /^(?:play|riproduci|ascolta|lecture|lire|écouter|reproducir|abspielen|wiedergeben|wiedergabe|afspelen|reproduzir|tocar|luaj|odtwórz|oynat|redă|spela|воспроизвести|слушать)(?=$|[\s:])/i, PAUSE = /^(?:pause|pausa|metti in pausa|mettre en pause|pausieren|anhalten|pausar|pauzeren|pauzo|wstrzymaj|duraklat|pausă|пауза)(?=$|[\s:(])/i;
const NOT_PLAY = /\b(queue|coda|trailer|all shorts|shuffle|playlist folder|cartella)\b/i, LASTS = /\b\d+ (?:seconds?|minutes?|hours?|second[oi]|minut[oi]|or[ae]|secondes?|heures?|segundos?|minutos?|horas?|sekunden?|minuten?|stunden?|sekonda|minuta|orë)\b/i;
const ADDRESS = /address|indirizz|adress|dirección|direcci|endereço|url|adresa/i, SEARCH = /search|cerca|ricerca|recherch|such|busca|pesquis|zoek|kërko|szukaj|ara\b|caut|sök|поиск|cosa vuoi (?:ascoltare|riprodurre)|what do you want to (?:play|listen)/i;
const FIELD = new Set(['field', 'dropdown', 'number field']), PRESS = new Set(['button', 'link', 'tab', 'checkbox', 'radio', 'menu item', 'menu', 'list item', 'dropdown', 'field', 'switch', 'icon', 'slider', 'cell', 'item']);
const KIND = { button: ['button'], link: ['link'], tab: ['tab'], field: ['field'], box: ['checkbox', 'field'], checkbox: ['checkbox'], menu: ['menu', 'menu item'], picture: ['image'], image: ['image'] };
const AGAIN = new Set(['button', 'link', 'tab', 'menu item', 'icon']);   // a second click does no harm there. A switch would go back
// What the owner may call something that is only drawn on the button.
const SAME = { search: SEARCH, close: /^(?:close|chiudi|fermer|cerrar|schließen|mbyll)/i, play: PLAY, pause: PAUSE, 'log in': /^(?:log ?in|sign ?in|accedi|entra|connexion|anmelden|iniciar sesión|hyr)/i, 'sign in': /^(?:log ?in|sign ?in|accedi|entra|connexion|anmelden|iniciar sesión|hyr)/i, send: /^(?:send|invia|envoyer|enviar|senden|dërgo)/i, settings: /^(?:settings|impostazioni|paramètres|ajustes|einstellungen|cilësimet)/i, next: /^(?:next|avanti|successiv|suivant|siguiente|weiter|tjetr)/i, back: /^(?:back|indietro|retour|atrás|zurück|mbrapa)/i, 'new chat': /^(?:new chat|nuova chat|nuovo|new)$/i, accept: /^(?:accept|accetta|accepter|aceptar|akzeptieren|prano)/i, menu: /^(?:menu|menù)/i };

/** How well a thing on the screen fits what was said, 0 to 100. */
function fits(name, want) {
  const n = flat(name), w = flat(want); if (!n || !w) return 0; if (n === w) return 100; if (SAME[w]?.test(name.trim())) return 90; const a = n.split(' '), b = w.split(' ');
  if (n.startsWith(w + ' ')) return 88 - Math.min(20, a.length - b.length); if ((' ' + n + ' ').includes(' ' + w + ' ')) return 78 - Math.min(20, a.length - b.length); const hit = b.filter((x) => a.some((y) => y === x || (x.length > 3 && alike(x, y) >= .8))).length / b.length;
  return hit === 1 ? 66 - Math.min(16, a.length - b.length) : b.length > 2 && hit >= .66 ? 40 + hit * 10 : b.length === 1 && w.length > 3 && alike(n, w) >= .78 ? 60 : 0;
}
/** The best fit among what is on the screen, or null. "The save button" is a button called save, but "New tab" may well be the name itself. */
function pick(items, want) {
  let w = String(want), kinds = null; const m = /^(.*?)\s+(button|link|tab|field|box|checkbox|menu|picture|image)$/i.exec(w.trim()); if (m && m[1]) { w = m[1]; kinds = KIND[m[2].toLowerCase()]; }
  let best = null, top = 0; for (const i of items) { const whole = kinds ? fits(i.name || '', want) : 0; let s = fits(i.name || '', w); const other = kinds && whole >= 78; if (other) s = Math.max(s, whole); if (!s) continue; if (i.disabled) s -= 30; if (!PRESS.has(i.kind)) s -= 14; if (kinds && !other) s += kinds.includes(i.kind) ? 12 : -8; if (ADDRESS.test(i.name) && !ADDRESS.test(w)) s -= 40; if (s > top) { top = s; best = i; } } return top >= 44 ? { ...best, score: top } : null;
}
/** The same words twice, once on the button and once inside it, count once. The rest is kept short enough to read quickly. */
function tidy(items, most = 190) {
  const out = []; for (const i of items) { const p = out.at(-1); if (['label', 'heading', 'image'].includes(i.kind) && p && i.name && (p.name === i.name || (PRESS.has(p.kind) && p.name.includes(i.name)))) continue; out.push(i); }
  if (out.length <= most) return out; const dull = (i) => i.kind === 'label' || i.kind === 'image' || i.kind === 'cell'; let over = out.length - most; const keep = new Set(out); for (let k = out.length - 1; k >= 0 && over > 0; k--) if (dull(out[k])) { keep.delete(out[k]); over--; } return out.filter((i) => keep.has(i)).slice(0, most);
}

module.exports = ({ hands, cfg, shell, hasApp, launch, real = async (p) => ({ px: p }), turn = () => 0, log = () => {}, find = async () => null }) => {
  const seen = (n) => (cfg.get('place') || {})[n], put = (p) => cfg.set({ place: { ...(cfg.get('place') || {}), ...p } });
  const service = (n) => findService(cfg.get('services') || [], n || '');
  const SOUND = /^(spotify|youtube|youtube music|soundcloud|netflix|prime video|disney plus|twitch|apple music|tidal|deezer)$/i;
  /** Remembers where the owner opened something: in the browser or as a program. */
  function opened(s, web) { if (!s) return; put({ web: { ...(seen('web') || {}), [s.name]: !!web }, ...(SOUND.test(s.name) ? { sound: s.name } : {}) }); }
  const isWeb = async (s, web) => web ?? (s.app && await hasApp(s.app) ? !!seen('web')?.[s.name] : true);
  const front = async () => (await hands.windows().catch(() => [])).find((w) => w.active && !/jarvis/i.test(w.app)) || null;
  const HOT = [...PRESS, 'password field', 'number field'], read = (window, o = {}) => hands.readWindow(window, { limit: 900, kinds: o.words ? undefined : HOT, all: o.all, rest: o.rest, aside: true });
  const same = (t) => { if (turn() !== t) throw new Error('The owner stopped this.'); };

  /** Opens an address. If that site is already in front of the owner, it stays in the same tab. */
  async function go(url, s) {
    const w = await front(); if (w && BROWSER.test(w.app) && s && (flat(w.title).includes(flat(s.name)) || (seen('on') === s.name && seen('title') && w.title === seen('title')))) { await hands.keys(['ctrl', 'l']); await sleep(120); await hands.type(url); await hands.keys(['delete']); await hands.keys(['enter']); return true; }
    await shell.openExternal(url); return false;
  }
  /** watch: looks before and after, and tells what came of it. again: when asking the button did nothing, the real mouse clicks it. */
  async function press(i, a = {}, watch) {
    if (i.at && hands.glide) await hands.glide(await real(i.at)).catch(() => {});      // the pointer goes there, as yours would. Some buttons only appear then
    const plain = !a.button && !a.double && !a.hold, seen = watch ? await watch().catch(() => null) : null, mouse = async () => hands.mouse('click', { ...await real(i.at), button: a.button || 'left', count: a.double ? 2 : 1, hold: a.hold }); let asked = false;
    if (!i.seen) { const r = await hands.item(i.id, plain ? 'click' : 'spot').catch(() => ({ done: false, at: i.at })); asked = plain && !!r?.done && !r.once; if (r?.at) i.at = r.at; if (!(plain && r?.done)) await mouse(); } else await mouse();
    let note = seen ? await seen() : ''; if (note === NOTHING && asked && a.again && AGAIN.has(i.kind)) { const r = await hands.item(i.id, 'spot').catch(() => null); if (r?.at) { i.at = r.at; await mouse(); note = await seen(900); } } return note;
  }
  /** Something further down the page is brought into view first, as you would scroll to it. */
  async function show(i) { if (!i) return null; const r = await hands.item(i.id, 'show').catch(() => null); if (r?.at) i.at = r.at; return i; }
  /** Finds something by its words: among the buttons and links in front, in all words there, in open menus, the taskbar and on the desktop,
   *  further down the page, and last in the picture of the screen itself. A poor fit is kept in mind while he looks for a better one. */
  async function locate(want) {
    const t = turn(); let poor = null; for (const [wait, o] of [[0, {}], [200, { words: true }], [0, { rest: true }], [150, { all: true }], [0, null], [500, { rest: true }]]) {
      if (wait) await sleep(wait); same(t); const hit = o ? pick((await read(undefined, o).catch(() => ({ items: [] }))).items || [], want) : await find(want, pick).catch((e) => { log('look: ' + e.message); return null; }); same(t);
      if (hit && hit.score >= 60) return o?.all ? show(hit) : hit; if (hit && !(poor?.score >= hit.score)) poor = o?.all ? { ...hit, far: true } : hit;
    } if (!poor) return null; if (poor.seen) return poor; const again = pick((await read(undefined, poor.far ? { all: true } : { rest: true }).catch(() => ({ items: [] }))).items || [], want); return again ? (poor.far ? show(again) : again) : null;
  }

  // ---- pressing play --------------------------------------------------------------------
  const words = (s) => flat(s).split(' ').filter((w) => w.length > 1 && !/^(by|the|di|de|of|and|a)$/.test(w));
  const share = (name, want) => { const w = words(want), n = flat(name).split(' '); return w.length ? w.filter((x) => n.some((y) => y === x || (x.length > 3 && alike(x, y) >= .8))).length / w.length : 0; };
  /** Which button starts it: the one that names it, else the first one that starts anything. */
  function starter(items, what) {
    const l = items.filter((i) => ['button', 'link', 'icon'].includes(i.kind) && !i.disabled && PLAY.test(i.name.trim()) && !NOT_PLAY.test(i.name)); if (!l.length) return null; const named = l.filter((i) => i.name.trim().split(/\s+/).length > 1);
    if (!what) return named[0] || l[0]; const s = named.map((i) => [i, share(i.name, what)]).sort((a, b) => b[1] - a[1])[0]; if (s && s[1] >= .5) return s[0]; return named.length ? null : l[0];
  }
  function film(items, what) { const l = items.filter((i) => i.kind === 'link' && i.name.length > 12 && !/^(sponsor|annunci|ad )|shorts/i.test(i.name)), long = l.filter((i) => LASTS.test(i.name)); if (!what) return long[0] || null; const s = (long.length ? long : l).map((i) => [i, share(i.name, what)]).sort((a, b) => b[1] - a[1])[0]; return s && s[1] >= .5 ? s[0] : long[0] || null; }

  async function play({ what = '', where, web, kind }) {
    const t = turn(), s = (where && service(where)) || service(seen('sound')) || service('Spotify') || service('YouTube'); if (where && !service(where)) throw new Error(`I do not know "${where}" as a place to play things.`); if (!s) throw new Error('I do not know where to play it. Name a place, such as Spotify or YouTube.');
    const inWeb = await isWeb(s, web), video = /^(youtube|netflix|prime video|disney plus|twitch)$/i.test(s.name), q = encodeURIComponent(kind ? `${what} ${kind}` : what); what = String(what).trim();
    opened(s, inWeb);
    if (inWeb) { const url = !what ? s.home : s.name === 'Spotify' && !kind ? `https://open.spotify.com/search/${q}/tracks` : s.search ? s.search.replace('%s', q) : s.home; await go(url, s); } else if (what && s.appSearch) await shell.openExternal(s.appSearch.replace('%s', q)); else await launch(s.app);
    /** Windows sometimes opens a page behind the window in front. Then he brings the browser forward. */
    const forward = async () => { const l = await hands.windows().catch(() => []), w = l.find((x) => BROWSER.test(x.app) && flat(x.title).includes(flat(s.name))) || l.find((x) => BROWSER.test(x.app)); if (w && !w.active) await hands.windowDo(w, 'focus').catch(() => {}); };
    let done = null, tries = 0; const end = Date.now() + 14000, win = inWeb ? undefined : s.app; await sleep(700); const start = Date.now();
    while (Date.now() < end) {
      same(t); const far = Date.now() - start > 4500, r = await read(win, { all: far }).catch(() => ({ items: [] })), items = r.items || [], here = inWeb ? BROWSER.test((await front())?.app || '') : true; if (!here && ++tries === 3) await forward();
      const hit = here && (video ? film(items, what) || (what ? null : starter(items, '')) : starter(items, what)); if (hit) { if (far) await show(hit); await press(hit); done = hit; break; } await sleep(550);
    }
    if (!done) throw new Error(`${s.name} is open${what ? ` with "${what}"` : ''}, but I found no play button there.`);
    // Did it start? A pause button means that something is playing.
    const name = what || done.name.replace(PLAY, '').trim(), say = name && name.length < 70 ? `Playing ${name}.` : 'Playing.';
    for (let k = 0; k < 7; k++) { await sleep(k ? 600 : 900); same(t); const w = await front(); if (w) put({ title: w.title, on: s.name }); const items = (await read(win).catch(() => ({ items: [] }))).items || []; if (items.some((i) => PAUSE.test(i.name.trim())) || (video && w && !/search|results|cerca/i.test(w.title) && share(w.title, done.name) > .4)) return { playing: name || done.name, on: s.name, web: inWeb, say }; }
    log(`play: pressed "${done.name}" on ${s.name}, saw no pause button`); return { pressed: done.name, on: s.name, web: inWeb, note: 'Nothing seems to play yet. The owner may have to sign in there.', say: `I pressed play on ${s.name}, but I cannot tell if it started. Are you signed in there?` };
  }

  // ---- writing --------------------------------------------------------------------------
  /** The field meant by its name, or the one that is ready, or the only one there is. */
  function field(items, name) {
    const l = items.filter((i) => FIELD.has(i.kind) && !i.disabled), own = l.filter((i) => !ADDRESS.test(i.name || '')); if (name && ADDRESS.test(name)) return l.find((i) => ADDRESS.test(i.name)) || null;
    if (name) { const n = flat(name).replace(/ (field|box|bar|input)$/, ''); if (/^search$/.test(n)) { const s = own.find((i) => SEARCH.test(i.name || '')); if (s) return s; } const hit = pick(own, n); return hit || (own.length === 1 ? own[0] : null); }
    return own.find((i) => i.focused) || (own.length === 1 ? own[0] : own.length ? own.sort((a, b) => b.at[1] - a.at[1]).find((i) => /messag|ask|chat|reply|write|scriv|rispond|chiedi|comment|text|shkruaj/i.test(i.name || '')) || null : null);
  }
  async function write({ field: name, text, enter, replace }, check) {
    const t = turn(); let f = null, any = false; for (let k = 0; k < 4 && !f; k++) { if (k) await sleep(400); same(t); const items = (await read(undefined, { all: k > 1 }).catch(() => ({ items: [] }))).items || []; if (items.some((i) => i.kind === 'password field' && i.focused)) throw new Error('That is a password box. The owner has to type it.'); any ||= items.length > 0; f = field(items, name); if (!name && k) break; }
    if (name && !f) throw new Error(`I see no field called "${name}" in this window.`);
    if (f) { if (!f.focused) { await show(f); if (f.at && hands.glide) await hands.glide(await real(f.at)).catch(() => {}); const r = await hands.item(f.id, 'focus').catch(() => null); if (!r?.done) await press(f); await sleep(130); } if ((replace || /^search$/i.test(name || '')) && f.value) await hands.keys(['ctrl', 'a']); }
    await check(); same(t); await hands.type(text); if (enter) { await sleep(60); await hands.keys(['enter']); } return f?.name || '';
  }
  return { play, write, locate, press, opened, isWeb, go, pick, field, starter, film };
};
Object.assign(module.exports, { fits, pick, tidy, PLAY, PAUSE });
