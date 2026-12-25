'use strict';
// Shows his windows in the language of the owner. The code writes English, and this turns it over as soon as it is on the page,
// before anybody sees it. What belongs to you or comes from the AI stands inside translate="no" and is never touched.
// A program window knows no Albanian dates, so there they are written the English way and turned over like everything else.
(() => {
  const L = window.him?.lang || { code: 'en', locale: 'en-GB' }, tr = L.text ? window.translator(L.text, L.words || {}, L.fixes || [], L.more || {}) : null;
  window.lang = L.code; window.locale = Intl.DateTimeFormat.supportedLocalesOf(L.locale).length ? L.locale : 'en-GB'; window.tr = tr || ((s) => s); if (!tr) return; document.documentElement.lang = L.code; for (const [k, s] of [['--you', tr('You:') + ' '], ['--not-connected', ` ${tr('(not connected)')}`]]) document.documentElement.style.setProperty(k, JSON.stringify(s));   // words that stand in the style sheet
  const ATTR = ['aria-label', 'placeholder', 'title', 'alt'], mine = new WeakMap(), SKIP = /^(SCRIPT|STYLE|TEXTAREA)$/;
  const yours = (e) => !e || SKIP.test(e.nodeName) || !!e.closest('[translate=no]');
  const text = (n) => { const s = n.data; if (s === mine.get(n) || !/[A-Za-z]/.test(s) || yours(n.parentElement)) return; const r = tr(s); if (r !== s) { mine.set(n, r); n.data = r; } };
  const attrs = (e, one) => { for (const a of one ? [one] : ATTR) { const s = e.getAttribute(a); if (!s || !/[A-Za-z]/.test(s)) continue; const had = mine.get(e) || {}; if (had[a] === s || (a !== 'placeholder' && a !== 'aria-label' && yours(e))) continue; const r = tr(s); if (r !== s) { mine.set(e, { ...had, [a]: r }); e.setAttribute(a, r); } } };
  const all = (n) => { if (n.nodeType === 3) return text(n); if (n.nodeType !== 1 && n.nodeType !== 9) return; if (n.nodeType === 1) attrs(n); const w = document.createTreeWalker(n, 5); for (let x; (x = w.nextNode());) x.nodeType === 3 ? text(x) : attrs(x); };
  const see = (l) => { for (const m of l) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attrs(m.target, m.attributeName); else for (const n of m.addedNodes) all(n); } };
  document.title = tr(document.title); all(document); new MutationObserver(see).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
})();
