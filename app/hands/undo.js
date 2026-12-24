'use strict';
// "Jarvis, undo that." Everything he can take back is written down with its way back, before he does it: files he moved, copied,
// renamed, replaced or threw away, the sound and the brightness, timers, wake-ups, what he remembers, and Claude's work on a project.
// What went out into the world, like a message or a command, cannot be taken back, and then he says so.
const fs = require('fs'), path = require('path'), os = require('os');
const { flat } = require('../main/words'), bin = require('./bin'), snap = require('./snapshot');
const DAY = 864e5, SOON = 10 * 60000, MOST = 40, DAYS = 7, BYTES = 400e6;
const NUM = { one: 1, a: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LOOKING = new Set(['open_app', 'play', 'open_website', 'list_windows', 'window', 'look_at_screen', 'read_screen', 'move_mouse', 'look_through_camera', 'eyes', 'read_window', 'find_files', 'open_file', 'read_file', 'system_status', 'weather', 'recall', 'show', 'wait', 'scroll', 'code_status', 'code_stop', 'project', 'undo', 'mission', 'use_skill', 'ask_owner']);
const TYPING = new Set(['write_in', 'type_text', 'press_keys', 'click', 'click_item', 'click_on', 'drag']);
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase()), exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } }, clock = (t) => new Date(t).toTimeString().slice(0, 5).replace(/^0/, '');
/** Anything in there that was changed after that moment. */
function touched(p, since) { let n = 0; const look = (f) => { if (++n > 4000) return false; let s; try { s = fs.lstatSync(f); } catch { return false; } if (s.isDirectory()) return fs.readdirSync(f).some((x) => look(path.join(f, x))); return s.isFile() && s.mtimeMs > since + 3000; }; return look(p); }
const move = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); try { fs.renameSync(from, to); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(from, to, { recursive: true, preserveTimestamps: true }); fs.rmSync(from, { recursive: true, force: true }); } };
/** "3 files", "report.pdf" */
const things = (l) => l.length === 1 ? path.basename(l[0]) : `${l.length} items`;

class Undo {
  /** group: the request that is running, so one sentence undoes all of it. trash: puts something in the bin. */
  constructor(x) {
    Object.assign(this, { now: () => Date.now(), log() {}, ui() {}, group: () => 0, front: () => false, offer: async () => null, changed() {}, win: process.platform === 'win32' }, x); this.home = path.join(this.dir, 'undo'); this.file = path.join(this.dir, 'undo.json'); this.list = []; this.deed = null; this.jobs = new Map(); this.n = 0;
    try { const d = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.list = (d.list || []).filter((e) => e?.id && Array.isArray(e.ways)); } catch {} this.clean();
  }
  save() { try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ list: this.list.filter((e) => !e.mem) }, null, 1)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { this.log(`undo: ${e.message}`); } this.ui({ t: 'undo', ...this.view() }); }
  /** Old copies go: after a week, when there are too many, or when they take too much room. */
  clean() {
    const t = this.now(); let room = 0; const size = (id) => { let n = 0; const look = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, x.name); if (x.isDirectory()) look(p); else try { n += fs.statSync(p).size; } catch {} } }; try { look(path.join(this.home, id)); } catch {} return n; };
    this.list = this.list.filter((e) => t - e.at < DAYS * DAY).slice(-MOST * 2); const keep = []; for (const e of [...this.list].reverse()) { if (keep.filter((k) => !!k.mem === !!e.mem).length >= MOST) continue; if (!e.mem) { room += size(e.id); if (room > BYTES && keep.length) continue; } keep.push(e); } this.list = keep.reverse();
    const live = new Set([...this.list.map((e) => e.id), ...[...this.jobs.values()].map((j) => j.id)]); try { for (const d of fs.readdirSync(this.home)) if (!live.has(d) && !fs.existsSync(path.join(this.home, d, 'open.json'))) fs.rmSync(path.join(this.home, d), { recursive: true, force: true }); } catch {}
  }
  forget() { this.list = []; this.deed = null; fs.rmSync(this.home, { recursive: true, force: true }); this.save(); }
  id() { return `${this.now().toString(36)}${(this.n++).toString(36)}`; }

  // ---- writing down ---------------------------------------------------------------------------
  /** what: "moved 3 files to Documents". back: what is true again afterwards. mem: only until he is closed, never on the disk. */
  note({ what, back, ways, mem = false, small = false, group = this.group(), id = this.id(), ...x }) { if (!ways.length) return null; const e = { id, at: this.now(), group, what, back, ways, ...(mem ? { mem } : {}), ...(small ? { small } : {}), ...x }; this.list.push(e); this.chain = false; this.again = null; if (mem) { const l = this.list.filter((x) => x.mem); if (l.length > MOST) this.list = this.list.filter((x) => x !== l[0]); } else this.clean(); this.save(); return e; }
  /** Called for every tool, so he knows whether something else came after it. */
  did(name, label, args = {}) {
    if (LOOKING.has(name) || (name === 'sound' && args.media)) return; if (name !== 'learn') this.chain = false; const talks = /\b(send|sends|sent|post|posts|publish|reply|submit|buy|order|pay|delete)\b/i.test(`${args.what || ''} ${args.why || ''}`), out = name === 'run_command' || name === 'power' || (TYPING.has(name) && (talks || (args.enter && /\b(message|mail|chat|comment|whatsapp|telegram)\b/i.test(args.what || ''))));
    this.deed = { at: Math.max(this.now(), (this.list.at(-1)?.at || 0) + 1), group: this.group(), label, kind: out ? 'gone' : TYPING.has(name) ? 'keys' : 'kept' };
  }
  /** The old text of a file, before he replaces it. */
  copy(file) { const id = this.id(), d = path.join(this.home, id); fs.mkdirSync(d, { recursive: true }); const store = path.join(d, '0'); fs.copyFileSync(file, store); return { id, store }; }
  /** Claude is about to work on this folder. */
  async open(key, dir, x = {}) { const id = this.id(), at = this.now(); this.jobs.set(key, { id }); const b = await snap.before(dir, path.join(this.home, id)).catch((e) => { this.log(`undo: ${e.message}`); return null; }); if (!b) { this.jobs.delete(key); this.log(`undo: ${key} is too big to keep a copy`); return false; } const j = { id, at, b, group: this.group(), label: key.replace(/-/g, ' '), key, ...x }; this.jobs.set(key, j); fs.writeFileSync(path.join(this.home, id, 'open.json'), JSON.stringify({ ...j })); return true; }
  async close(key) {
    const j = this.jobs.get(key); if (!j?.b) return null; const way = await snap.after(j.b).catch((e) => { this.log(`undo: ${e.message}`); return null; }); this.jobs.delete(key); fs.rmSync(path.join(this.home, j.id, 'open.json'), { force: true }); if (!way?.files.length) { fs.rmSync(path.join(this.home, j.id), { recursive: true, force: true }); return null; }
    const n = way.files.length, name = j.title || j.label; return this.note({ id: j.id, group: j.group, what: way.fresh ? `had ${j.label} built` : `had ${n} ${n === 1 ? 'file' : 'files'} of ${j.label} changed`, back: way.fresh ? `${cap(name)} is in the bin. You can still take it out.` : `${cap(name)} is as it was before.`, ways: [{ do: 'folder', ...way }], project: j.key, ...(j.title ? { title: j.title } : {}), ...(j.mission ? { mission: j.mission } : {}) });
  }
  /** He was closed in the middle of a job: what it had changed until then can still be taken back. */
  async rescue() { let l = []; try { l = fs.readdirSync(this.home); } catch {} for (const d of l) { const f = path.join(this.home, d, 'open.json'); try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (!this.jobs.has(j.key)) { this.jobs.set(j.key, j); await this.close(j.key); } } catch {} } }

  // ---- the ways back --------------------------------------------------------------------------
  /** Each returns the way back from the way back, so that "redo that" works too, or throws the reason. */
  async one(w, e) {
    const later = () => this.now(); const gone = (p) => { throw new Error(`${path.basename(p)} is not where I put it any more`); };
    switch (w.do) {
      case 'move': if (!exists(w.from)) gone(w.from); if (exists(w.to)) throw new Error(`there is already something called ${path.basename(w.to)} in the old place`); move(w.from, w.to); return { do: 'move', from: w.to, to: w.from };
      case 'made': if (!exists(w.path)) return null; if (touched(w.path, w.at ?? e.at)) throw new Error(`you changed ${path.basename(w.path)} since then, so I left it`); await this.trash(w.path); return { do: 'unbin', path: w.path };
      case 'unbin': try { (this.unbin || bin.restore)(w.path); } catch (x) { throw new Error(`${path.basename(w.path)} ${x.message}`); } return { do: 'made', path: w.path, at: later() };
      case 'rmdir': try { fs.rmdirSync(w.path); return { do: 'mkdir', path: w.path }; } catch { return null; }
      case 'mkdir': fs.mkdirSync(w.path, { recursive: true }); return { do: 'rmdir', path: w.path };
      case 'file': { const cur = await snap.sum(w.path); if (cur !== w.now) throw new Error(cur === null ? `${path.basename(w.path)} is gone` : `you changed ${path.basename(w.path)} since then, so I left it`); const store = path.join(this.home, e.id, String(Date.now()) + this.n++); fs.mkdirSync(path.dirname(store), { recursive: true }); fs.copyFileSync(w.path, store); fs.copyFileSync(w.store, w.path); return { do: 'file', path: w.path, store, now: await snap.sum(w.path) }; }
      case 'folder': {
        // A project that did not exist before, and that nobody but Claude has touched, goes into the bin as a whole.
        if (w.fresh && await snap.same(w)) { await this.trash(w.dir); return { do: 'unbin', path: w.dir }; }
        const store = path.join(this.home, e.id, `r${this.n++}`), r = await snap.back(w, store); if (w.fresh) e.other = 'I took out what Claude had made there.';
        if (!r.way.files.length && r.kept.length) throw new Error('you changed those files since then, so I left them'); if (r.kept.length) e.left = r.kept; return { do: 'folder', ...r.way };
      }
      case 'volume': { const v = await this.hands.volume.get(); await this.hands.volume.set(w.level); if (w.muted !== undefined && !!w.muted !== !!v.muted) await this.hands.volume.mute(!!w.muted); this.ui({ t: 'show-number', value: String(Math.round(w.level)), kind: 'volume', level: w.level / 100 }); return { do: 'volume', level: v.level, muted: !!v.muted }; }
      case 'brightness': { const v = await this.hands.brightness(); await this.hands.brightness(w.level); return { do: 'brightness', level: v }; }
      case 'setting': { const v = await this.hands.setting(w.name, w.on); return { do: 'setting', name: w.name, on: v }; }
      case 'clip': { const v = await this.clip.readText(); await this.clip.writeText(w.text); return { do: 'clip', text: v }; }
      default: { const f = this.ways?.[w.do]; if (!f) throw new Error('I no longer know how'); return await f(w) || null; }
    }
  }
  /** Takes these back, newest first. Returns what he says. */
  async take(list) {
    const said = [], bad = []; let done = 0; for (const e of [...list].sort((a, b) => b.at - a.at || this.list.indexOf(b) - this.list.indexOf(a))) {
      const again = [], why = []; delete e.left; delete e.other; for (const w of [...e.ways].reverse()) try { const r = await this.one(w, e); if (r) again.push(r); } catch (x) { why.push({ w, x: String(x.message || x) }); this.log(`undo: ${x.message}`); }
      if (why.length < e.ways.length) { done++; e.undone = this.now(); e.again = again; said.push(why.length ? '' : e.other || e.back); if (e.left) bad.push(`${e.left.length === 1 ? path.basename(e.left[0]) + ' stays' : e.left.length + ' files stay'} as ${e.left.length === 1 ? 'it is' : 'they are'}, because you changed ${e.left.length === 1 ? 'it' : 'them'} since then`); this.changed(e, true); } bad.push(...why.map((y) => y.x));
    }
    this.save(); const binned = said.filter((x) => / is in the bin\./.test(x)).map((x) => x.split(' is in the bin.')[0]), good = [...new Set(said.filter((x) => x && !binned.some((b) => x === `${b} is as it was before.`)))], first = good.length > 3 ? `Done, ${done} things are back.` : good.join(' '), rest = bad.length ? `${first ? 'But ' : done ? 'Partly done. ' : 'That did not work. '}${bad.length > 2 ? `${bad.length} things could not go back. The list is on the screen.` : first ? bad.join(', and ') + '.' : cap(bad.join(', and ')) + '.'}` : ''; if (bad.length > 2) this.ui({ t: 'card', title: 'Could not go back', text: bad.map(cap).join('\n') });
    if (done) { this.again = { list, at: this.now() }; this.chain = this.now(); } return { ok: done > 0, say: [first, rest].filter(Boolean).join(' ') || 'Done.' };
  }
  async redo() {
    const { list } = this.again; this.again = null; let bad = ''; for (const e of [...list].sort((a, b) => a.at - b.at)) { if (!e.undone) continue; const ways = []; for (const w of [...e.again].reverse()) try { const r = await this.one(w, e); if (r) ways.push(r); } catch (x) { bad = String(x.message || x); } delete e.undone; delete e.again; if (ways.length) e.ways = ways; this.changed(e, false); } this.chain = false; this.save(); return { say: bad ? `Not everything: ${bad}.` : 'It is as it was before you said undo.' };
  }
  /** What can still be taken back, one group per request, newest first. */
  groups() { const out = []; for (const e of [...this.list].reverse()) { if (e.undone) continue; const k = e.mission || e.group || e.id, g = out.find((x) => x.key === k); if (g) g.list.push(e); else out.push({ key: k, at: e.at, list: [e] }); } return out; }
  tell(g) { const l = [...g.list].reverse().map((e) => e.what); return g.list[0].mission && g.list.length > 1 ? `worked on the mission ${g.list[0].title || ''}`.trim() : l.length > 3 ? `${l.slice(0, 2).join(', ')}, and ${l.length - 2} more things` : l.join(' and '); }
  view() { return { list: this.groups().filter((g) => g.list.some((e) => !e.small)).map((g) => ({ id: g.key, at: g.at, what: cap(this.tell(g)) })) }; }

  // ---- by voice -------------------------------------------------------------------------------
  async command(text) {
    let t = flat(text).replace(/\b(please|jarvis|ti ?jarvis|now|right now|quickly|actually|sorry)\b/g, ' ').replace(/^(?:(?:no|oh|wait|hey|ok|okay|and|so|oops|well) )+/, '').replace(/^\s*(?:can|could|would|will) you\s+/, '').replace(/^(?:i want you to|go ahead and|just)\s+/, '').replace(/\s+/g, ' ').trim(); let m;
    if (/^(?:what|which things?|which ones?) (?:can|could) (?:you|i) (?:still )?(?:undo|take back|put back)$|^(?:show|tell) me what (?:you|i) can (?:undo|take back)$/.test(t)) { const l = this.groups(); if (!l.length) return { say: 'Nothing at the moment. I can take back files I moved, copied, replaced or put in the bin, the sound, timers, wake-ups, and what Claude changed in a project.' }; return { say: l.length === 1 ? `One thing: I ${this.tell(l[0])}.` : `${l.length} things. The last one: I ${this.tell(l[0])}.`, card: { title: 'What I can undo', text: l.slice(0, 20).map((g) => `${this.when(g.at)}: ${this.tell(g)}`).join('\n') } }; }
    if (this.again && this.now() - this.again.at < SOON && !(this.deed && this.deed.at > this.again.at) && /^(?:redo|undo the undo|redo (?:it|that|this)|do (?:it|that) again|put (?:it|that|them) (?:back )?again|(?:that was wrong|that was right before))$/.test(t)) return this.redo();
    const N = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|couple(?: of)?|few)';
    if ((m = new RegExp(`^(?:undo|take back|revert|reverse) (?:the |your )?last ${N} (?:things?|steps?|changes?|actions?|ones?)(?: (?:that )?you (?:did|made))?$`).exec(t))) return this.many(this.groups().slice(0, +m[1] || NUM[m[1].split(' ')[0]] || 1));
    if ((m = /^(?:undo|take back|revert|reverse) (?:everything|all|all of it|it all)(?: (?:that )?you (?:did|have done|changed|made))?(?: (today|(?:in )?the last hour|(?:in )?the last \w+ minutes))?$/.exec(t))) { const from = !m[1] || m[1] === 'today' ? new Date(this.now()).setHours(0, 0, 0, 0) : /hour/.test(m[1]) ? this.now() - 3600e3 : this.now() - ((+/(\d+)/.exec(m[1])?.[1] || NUM[/last (\w+)/.exec(m[1])?.[1]] || 10) * 60000); return this.many(this.groups().filter((g) => g.at >= from), true); }
    const by = /^(undo|take back|revert|reverse) what claude (?:did|has done|changed|has changed|made|coded|built)( (?:on|for|in|to|of|with) .+)?$/.exec(t); if (by) t = `${by[1]} coding${(by[2] || '').replace(/^ with/, ' on')}`;
    if ((m = /^(?:undo|take back|revert|reverse) (?:the |your |my |claude's |claudes )?(?:last )?(mission|coding|code|project|work|changes?|website|app|game)(?: (?:that )?(?:claude|you) (?:did|made))?(?: (?:on|for|in|to|of) (?:the |my |our )?(.+))?$/.exec(t)) && (m[2] || !/^change/.test(m[1]))) { const q = m[2] ? m[2].replace(/\b(project|website|app|game)\b/g, ' ').trim().split(' ').filter(Boolean) : [], run = [...this.jobs.values()].find((j) => j.b && (!q.length || q.every((w) => j.label.includes(w)))); if (run) return this.running(run); const g = this.groups().find((x) => x.list.some((e) => e.project && (!q.length || q.every((w) => `${e.project.replace(/-/g, ' ')} ${flat(e.title || '')}`.includes(w))))); if (g) return this.ask(g); if (m[2] || m[1] !== 'work') return { say: m[2] ? `I have no copy of ${m[2]} from before. I can only take back what was done in the last ${DAYS} days.` : 'There is no coding I could take back.' }; }
    const mine = /^(?:undo|take back|revert|reverse) (?:the last (?:thing|one|action|step|change)|what|your last (?:action|step|change)|that last (?:thing|one|change))(?: (?:that )?you (?:just )?(?:did|made|changed))?$|^put (?:it|that|them|everything|this|these|those) back (?:to )?(?:the way|how|where|as|like) (?:it|they|that|everything) (?:was|were)(?: before)?$|^make it (?:like|how|as) (?:it was )?before$/.test(t);
    if (mine || /^(?:undo|revert|reverse)(?: (?:it|this|that|them|these|those|all that|the change|the changes))?$|^(?:take|put|change) (?:it|that|them|this|these|those) back(?: again)?$/.test(t)) return this.that(mine, /^undo/.test(t));
    return null;
  }
  async that(mine, plain) {
    const now = this.now(), g = this.groups()[0], d = this.deed, run = [...this.jobs.values()].find((j) => j.b && (!g || j.at > g.at) && (!d || d.at <= j.at + 2000)); if (run && now - run.at < 36e5) return this.running(run);
    if (d && d.kind !== 'kept' && (!g || d.at > g.at) && now - d.at < SOON && !this.chain) { if (d.kind === 'keys') return plain && !mine ? null : { say: 'That was typed or clicked in a program. Say undo, and I press undo there.' }; this.deed = null; return { say: `I cannot take that back: ${d.label.replace(/ \(command: .*$/, '').replace(/^./, (c) => c.toLowerCase())}.${g ? ` Before that I ${this.tell(g)}. Say undo the last thing if you want that back.` : ''}` }; }
    if (!g) return mine || this.front() ? { say: 'There is nothing I can take back.' } : null; if ((now - g.at < SOON && (!d || d.at <= g.at + 2000 || d.group === g.key)) || (this.chain && now - this.chain < 2 * 60000)) return this.take(g.list);
    if (!mine && !this.front()) return null; return this.ask(g);
  }
  when(at) { const d = new Date(at), t = new Date(this.now()); return d.toDateString() === t.toDateString() ? clock(at) : `${d.toLocaleDateString('en-GB', { weekday: 'long' })} at ${clock(at)}`; }
  /** Some time has passed, or it is a big one: he says first what it would be. */
  async ask(g) { const now = this.now() - g.at < 2 * 60000 ? 'just now' : `at ${this.when(g.at)}`.replace('at at', 'at'); return await this.offer(`The last thing ${g === this.groups()[0] ? 'I can take back' : 'like that'} was ${now.replace(/^at (\w+day)/, 'on $1')}: I ${this.tell(g)}. Shall I undo that?`, `Undo: ${this.tell(g)}`) ? this.take(g.list) : { say: '', quiet: true }; }
  async many(gs, all) { if (!gs.length) return { say: 'There is nothing I can take back.' }; const l = gs.flatMap((g) => g.list); if (gs.length > 1 || all) { this.ui({ t: 'card', title: 'What goes back', text: gs.map((g) => `${this.when(g.at)}: ${this.tell(g)}`).join('\n') }); if (!await this.offer(`That is ${gs.length === 1 ? 'one thing' : gs.length + ' things'}. The list is on the screen. Shall I undo ${gs.length === 1 ? 'it' : 'them all'}?`, `Undo ${gs.length === 1 ? 'one thing' : gs.length + ' things'}`)) return { say: '', quiet: true }; } return this.take(l); }
  async running(j) { if (!await this.offer(`Claude is still working on ${j.label}. Shall I stop it and put everything back?`, `Stop and undo ${j.label}`)) return { say: '', quiet: true }; await this.halt?.(j.key); for (let i = 0; i < 100 && this.jobs.has(j.key); i++) await new Promise((k) => setTimeout(k, 100)); const l = this.list.filter((e) => e.id === j.id && !e.undone); return l.length ? this.take(l) : { say: 'Stopped. Nothing had been changed yet.' }; }
  /** For the big brain: the same, as a tool. */
  tool() {
    return { name: 'undo', description: 'Take back what you did: files you moved, copied, replaced, created or put in the bin, sound, brightness, dark mode, Bluetooth and Wi-Fi, timers, wake-ups, remembered facts, and coding done on a project. Only when the owner asks for it. Not for messages, commands or clicks.', schema: { type: 'object', additionalProperties: false, properties: { count: { type: 'number', description: 'How many of the last requests, 1 is normal' }, project: { type: 'string', description: 'Only the last coding on this project' }, list: { type: 'boolean', description: 'true to only see what can be taken back' } } },
      pick: (a) => a.project ? this.groups().filter((g) => g.list.some((e) => e.project?.includes(flat(a.project).replace(/ /g, '-')))).slice(0, 1) : this.groups().slice(0, Math.max(1, Math.min(20, a.count || 1))), risk(a) { return !a.list && (a.count > 1 || a.project || this.pick(a).some((g) => g.list.some((e) => e.project))) ? 1 : 0; }, say(a) { const l = a.list ? [] : this.pick(a); return a.list ? 'See what can be undone' : l.length ? `Undo: ${l.map((g) => g.list.map((e) => e.what).join(', ')).join('; ').slice(0, 200)}` : 'Undo'; },
      run: async (a) => { if (a.list) return this.groups().slice(0, 20).map((g) => ({ when: this.when(g.at), what: this.tell(g) })); const l = this.tool().pick(a); if (!l.length) throw new Error('There is nothing that can be taken back.'); const r = await this.take(l.flatMap((g) => g.list)); if (!r.ok) throw new Error(r.say); return r.say; } };
  }
}
module.exports = { Undo, things };
