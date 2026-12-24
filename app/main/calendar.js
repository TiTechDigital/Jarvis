'use strict';
// Reads what is in your calendar today, from the private link that Google, Outlook or Apple gives you for it.
const ICAL = require('ical.js');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 70);

// The address of an online meeting, wherever the calendar has put it. Only the known services: any other link in an invitation could be anything.
const ROOM = /https:\/\/(?:[\w-]+\.)?(?:zoom\.us\/(?:j|w|my|s)\/|meet\.google\.com\/[a-z]|teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)\/|(?:[\w-]+\.)?webex\.com\/(?:meet|join|[\w-]+\/j\.php)|whereby\.com\/|meet\.jit\.si\/|join\.skype\.com\/|gotomeet\.me\/|app\.gather\.town\/)[^\s"'<>\\]*/i;
const room = (v) => { for (const p of v.getAllProperties()) if (/^(?:x-google-conference|x-microsoft-(?:skypeteamsmeetingurl|onlinemeetingexternallink)|url|location|description|x-alt-desc|conference)$/.test(p.name)) { const m = ROOM.exec(String(p.getFirstValue() ?? '')); if (m) return m[0].replace(/[).,;>]+$/, ''); } return ''; };

/** Today's entries of one calendar file: { title, start, end, all, link }. Repeated, moved and cancelled ones are worked out. */
function today(text, now = new Date()) {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new Error('That link does not lead to a calendar.');
  const root = new ICAL.Component(ICAL.parse(text.replace(/^\uFEFF/, ''))), from = new Date(now.getFullYear(), now.getMonth(), now.getDate()), to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), out = [], stop = Date.now() + 3000;
  const date = (t) => t.isDate ? new Date(t.year, t.month - 1, t.day) : t.toJSDate();
  const add = (e, a, b) => { const start = date(a), end = b ? date(b) : start; if (start >= to || end < from || (+end === +from && end > start)) return; if (String(e.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return; out.push({ title: clean(e.summary) || 'something without a name', start, end, all: a.isDate || (end - start >= 864e5), ...(room(e.component) ? { link: room(e.component) } : {}) }); };
  const all = root.getAllSubcomponents('vevent'), moved = new Map(), main = [];
  for (const v of all) { if (v.hasProperty('recurrence-id')) { const u = v.getFirstPropertyValue('uid'); if (!moved.has(u)) moved.set(u, []); moved.get(u).push(v); } else main.push(v); }
  for (const v of main) try {
    const own = moved.get(v.getFirstPropertyValue('uid')) || []; moved.delete(v.getFirstPropertyValue('uid')); const e = new ICAL.Event(v); if (!e.startDate) continue;
    for (const x of own) { const m = new ICAL.Event(x); if (m.startDate) add(m, m.startDate, m.endDate); }
    if (!e.isRecurring()) { add(e, e.startDate, e.endDate); continue; }
    const until = v.getFirstPropertyValue('rrule')?.until; if (until && +date(until) < +from - 32 * 864e5) continue;
    const skip = new Set(own.map((x) => +date(x.getFirstPropertyValue('recurrence-id')))), it = e.iterator(), long = e.duration;
    for (let n = 0, t; n < 30000 && Date.now() < stop && (t = it.next());) { const s = date(t); if (s >= to) break; if (+s < +from - 32 * 864e5 || skip.has(+s)) continue; const end = t.clone(); end.addDuration(long); add(e, t, end); n++; }
  } catch { /* one entry that cannot be read does not hide the others */ }
  for (const l of moved.values()) for (const x of l) try { const m = new ICAL.Event(x); if (m.startDate) add(m, m.startDate, m.endDate); } catch {}
  return out.sort((a, b) => a.start - b.start);
}
/** The links you gave him, one per line. Only secure ones. */
const links = (s) => String(s || '').split(/\s+/).map((l) => l.trim().replace(/^webcals?:\/\//i, 'https://')).filter(Boolean);
/** All your calendars together. get(url) brings the text. Tells how many could not be read. */
async function day(list, get, now = new Date()) {
  const got = await Promise.all(list.map(async (u) => { try { if (!/^https:\/\//i.test(u)) throw new Error('A calendar link starts with https.'); return today(await get(u), now); } catch (e) { return e; } })), bad = got.filter((x) => x instanceof Error), seen = new Set();
  return { list: got.filter(Array.isArray).flat().filter((x) => { const k = `${x.title}|${+x.start}`; return !seen.has(k) && seen.add(k); }).sort((a, b) => a.start - b.start), bad: bad.length, why: bad[0]?.message || '' };
}
module.exports = { today, links, day };
