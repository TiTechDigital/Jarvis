'use strict';
// His notebook: how things were done. While Claude codes or ChatGPT does a job, he writes down the
// steps, what went wrong and what solved it, how each project starts, and what you thought of it.
// Next time he looks it up, uses it himself, or hands it to whoever does the work.
// The pages are plain Markdown next to his other notes. Delete a page and he has forgotten it.
const fs = require('fs'), path = require('path');
const { flat, alike } = require('../main/words'), { heavy, cos } = require('./memory');
const { PRIVATE, WRECK } = require('../hands/tools').risks;

// ---- never written down ------------------------------------------------------------------
const NAMED = /((?:\b[\w-]*(?:password|passwort|passwd|passcode|passphrase)[\w-]*|\b(?:pwd|pin|pin code|cvv|cvc))["']?\s*(?:=|:|è|\bis\b|\bto\b)\s*["']?|\b[\w-]*(?:secret|token|api[ _-]?key|access[ _-]?key|private[ _-]?key|credential|auth)[\w-]*["']?\s*[=:]\s*["']?)([^\s"',;]+)/gi, BEARER = /\b(bearer|basic)\s+[\w.~+/=-]{8,}/gi, SITEPASS = /(\b[a-z][\w+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi, FLAG = /(\s(?:-p|--password|--token|--secret|--api-key)[= ]?)(?!\d{2,5}(?::\d+)?\b)(["']?[^\s"']{6,})/g;
const SHAPES = /\b(?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[abprs]|npm|hf|AIza|AKIA|ASIA|ya29|eyJ)[\w.-]{12,}|-----BEGIN[\s\S]*?(?:-----END[^-]*-----|$)|\b(?:\d[ -]?){13,19}\b|\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const RANDOM = /\b(?=[\w+/-]*\d)(?=[\w+/-]*[A-Za-z])[\w+/-]{28,}={0,2}/g;
/** Takes out everything that looks like a password, a key, a card or an account number. */
const clean = (t) => String(t ?? '').replace(SHAPES, '[left out]').replace(SITEPASS, '$1').replace(BEARER, '$1 [left out]').replace(NAMED, (m, a, b) => /^(a|an|the|my|your|not|wrong|missing|required|needed|empty|too|\[left)/i.test(b) ? m : a + '[left out]').replace(FLAG, '$1[left out]').replace(RANDOM, (m) => /\//.test(m) && !/\d{5}/.test(m) ? m : '[left out]');
const line = (t, n = 240) => { t = clean(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const HIDDEN = /(^|[\\/])\.env(\.|$)|secret|credential|\.pem$|\.key$/i;

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fileName = (s) => String(s).normalize('NFC').replace(/[\\/:*?"<>|#^[\]\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 70).trim() || 'Note';
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
/** One plain command, nothing chained on that you would not see. */
const COMMAND = /^(?!-)[\w./\\:@=+ "'-]{2,160}(?: && [\w./\\:@=+ "'-]{2,160}){0,2}$/, okCommand = (c) => COMMAND.test(c) && !WRECK.test(c) && !PRIVATE.test(c) && !/\[left out\]/.test(c);
const STARTS = /^(?:cd \S+ && )?(?:npm (?:run )?(?:start|dev|serve)|(?:yarn|pnpm|bun) (?:run )?(?:start|dev|serve)|npx (?:vite|serve|http-server|next dev)|node (?!-)\S+|python3? (?!-c)\S+|flask run|cargo run|go run|dotnet run|php -S|uvicorn|streamlit run)\b/, TESTS = /\b(?:npm (?:run )?test|(?:yarn|pnpm|bun) (?:run )?test|node --test|pytest|python3? -m (?:pytest|unittest)|cargo test|go test|dotnet test|npx (?:jest|vitest|playwright))\b/;
const program = (c) => String(c).replace(/^cd \S+ && /, '').replace(/^(?:\w+=\S*\s+)+/, '').split(/\s+/).slice(0, 2).join(' ');
// The one line of an error message that says what is wrong.
const SAYS = [/\b(cannot find|not found|no such file|is not (defined|a function|recognized)|undefined|unexpected|already in use|EADDRINUSE|denied|refused|unable to|could not|expected|missing|no module named)\b/i, /\b(\w*Error|fatal|exception)\b\s*:/i, /\b(error|failed|failure)\b/i];
const complaint = (t) => { const l = clean(t).split('\n').map((x) => x.replace(/^\s*(?:[#>✖×]|npm (?:err!|error))\s*/i, '').trim()).filter((x) => x && !/^(at |code:|failureType|location:|type:|duration_ms|\.\.\.|---|error: ['"]?test failed)/.test(x)); for (const k of SAYS) { const x = l.find((y) => k.test(y)); if (x) return line(x, 180); } return line(l.at(-1) || 'it did not work', 180); };

const LIKES = /\b(perfect|love (it|this|that)|like (it|this|that) (a lot|very much|now)|i like (it|this|that|the)\b|great (job|work)|well done|good (job|work)|nice (job|work)|looks? (great|good|amazing|beautiful|perfect|fantastic|nice)|exactly (what i wanted|like (that|this)|right)|fantastic|awesome|brilliant|crazy good|works (great|perfectly|well))\b/i;
const DISLIKES = /\b(i (really )?(don't|do not|didn't|did not) like|i hate|ugly|looks? (bad|ugly|old|terrible|awful|horrible|wrong|cheap|boring)|not (what i wanted|like (that|this)|good)|too (old|plain|boring|busy|crowded|simple|complicated|cheap)|(it|that) (doesn't|does not|didn't|did not) work|still broken|it's broken)\b/i;
const LOOKS = /\b(colou?rs?|design|fonts?|buttons?|page|site|website|layout|text|background|menu|logo|header|pictures?|images?|letters|title)\b/i, FAULT = /\b(too|wrong|change|bigger|smaller|darker|brighter|instead|more|less|move|remove)\b/i, ELSEWHERE = /\b(songs?|music|track|playlist|podcast|radio|lights?|lamp|volume|e-?mails?|tweet|message|movie|film|weather|recipe|food|remind|timer)\b/i, QUESTION = /^(what|who|when|where|why|how|which|is|are|do|does|did|can|could|will)\b/i;

// Ways of doing the same thing: when one fails and another works, that is worth a note.
const KIN = [['click_item', 'click', 'press_keys', 'type_text', 'drag'], ['open_app', 'open_website', 'open_file'], ['write_file', 'move_files', 'run_command']];
const bare = (text) => flat(text).replace(/^(please|jarvis|hey|ok|okay|can you|could you|would you|will you|i want you to) /, '').replace(/( (please|for me|now|again|jarvis))+$/, '').trim();

class Notebook {
  /** dir: where his notes go. read: the meaning of a sentence, from his own network. projects: the coder's list. */
  constructor({ file, dir, read = async () => null, on = () => true, projects = () => ({}), isApp = async () => false, log = () => {}, changed = () => {}, opinion = () => {} }) {
    Object.assign(this, { file, dir, read, on, projects, isApp, log, changed, opinion }); let d = {}; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') try { fs.renameSync(file, file + '.broken'); } catch {} }
    this.notes = Array.isArray(d.notes) ? d.notes.filter((x) => x?.id && x.title) : []; this.about = d.about || {}; this.at = d.at || ''; this.last = null;
  }
  get home() { return path.join(this.dir(), 'Know-how'); }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ at: this.at, about: this.about, notes: this.notes }, null, 1)); fs.renameSync(this.file + '.tmp', this.file); this.changed(); }

  // ---- writing ---------------------------------------------------------------------------
  /** A coding job is over. trail: what the coder did, in order. */
  async job({ project, folder, task, said, by = 'Claude', ok, text, notes = '', trail = [], files = [], minutes = 0 }) {
    if (!this.on() || (!ok && !trail.length)) return null; this.sync(); const own = this.parse(notes), a = this.about[project] ||= { folder }; a.folder = folder;
    const runs = trail.filter((x) => x.cmd && !PRIVATE.test(x.cmd) && !HIDDEN.test(x.cmd)), good = runs.filter((x) => x.ok), best = (l) => { const c = l.map((x) => clean(x.cmd).trim()).filter(okCommand).at(-1); return c && c.replace(/^cd (\S+) && /, (m, d) => /^\.?$/.test(d) || path.resolve(folder, d) === path.resolve(folder) ? '' : m); };
    const start = own.start && okCommand(own.start) ? own.start : best(good.filter((x) => STARTS.test(x.cmd))), check = own.test && okCommand(own.test) ? own.test : best(good.filter((x) => TESTS.test(x.cmd))); if (start) a.start = start; if (check) a.test = check;
    const note = this.add({ kind: 'code', project, by, ok, title: line(task, 90), ask: line(said || task, 300), task: line(task, 600), how: own.how.length ? own.how : this.story(trail), learned: [...own.learned, ...this.fixes(trail)].filter((x, i, l) => l.findIndex((y) => alike(flat(y), flat(x)) > .85) === i).slice(0, 8), files: files.filter((f) => !HIDDEN.test(f)).slice(0, 20).map((f) => line(f, 120)), result: line(text, 400), minutes });
    await this.keepVec(note, `${note.task}`); this.last = { id: note.id, at: Date.now(), kind: 'code' }; this.page(project); this.lessonsPage(); this.save(); return note;
  }
  /** The talking brain did something that took more than one step. */
  async task(text, trace, reply, by) {
    if (!this.on() || clean(text) !== text) return null; const did = trace.filter((x) => !['wait', 'recall', 'remember', 'forget', 'show', 'code_status', 'code_project', 'ask_owner'].includes(x.name)), works = did.filter((x) => x.ok && !['list_windows', 'read_window', 'read_screen', 'look_at_screen', 'system_status', 'weather', 'clipboard'].includes(x.name)); if (works.length < 2 || works.length > 60) return null; this.sync();
    // Only what he did, never what was typed, copied or read.
    const tell = (x, n = 160) => line(x.name === 'type_text' ? x.args.what : x.name === 'clipboard' ? 'use the clipboard' : x.label || x.name.replace(/_/g, ' '), n), kin = (x) => KIN.findIndex((k) => k.includes(x.name)), how = []; for (const x of did) { const t = tell(x), l = cap(t) + (x.ok ? '' : ` (did not work: ${complaint(x.err)})`); if (how.at(-1) !== l) how.push(l); }
    const fixes = []; did.forEach((x, i) => { if (x.ok) return; const next = did.slice(i + 1).find((y) => y.ok && (y.name === x.name || (kin(x) >= 0 && kin(x) === kin(y)))); if (next) fixes.push(`${cap(tell(x, 100))} did not work (${complaint(x.err)}). This did: ${tell(next, 100)}.`); });
    const same = (t) => [...new Set(heavy(t.replace(/\b(again|once more|like (last time|before)|as always)\b/gi, ' ')))].sort().join(' '), twin = this.notes.find((n) => n.kind === 'task' && (flat(n.ask) === flat(text) || (same(text) && same(n.ask) === same(text)))); if (twin) this.remove(twin); const note = this.add({ kind: 'task', by, words: twin?.words || [], ok: !did.length || did.at(-1).ok, title: twin?.title || line(text.replace(/[.!?]+$/, ''), 70), ask: twin?.ask || line(text, 300), how: how.slice(0, 30), learned: fixes.slice(0, 4), files: [], result: line(reply, 300), minutes: 0 });
    await this.keepVec(note, text); this.last = { id: note.id, at: Date.now(), kind: 'task' }; this.taskPage(note); this.save(); return note;
  }
  /** What Claude or ChatGPT taught him when he asked: a page of its own, used like all other notes. */
  async skill({ topic, area, by, title, how, learned }) {
    if (!this.on() || !how.length) return null; this.sync(); const twin = this.notes.find((n) => n.kind === 'skill' && alike(flat(n.ask), flat(topic)) > .86); if (twin) this.remove(twin);
    const note = this.add({ kind: 'skill', area, by, ok: true, title: cap(line(title, 80)), ask: line(topic, 220), how: how.slice(0, 10), learned: learned.slice(0, 6), files: [], result: '', minutes: 0 }); await this.keepVec(note, `${topic}`); this.taskPage(note); this.lessonsPage(); this.save(); return note;
  }
  /** A mission that worked: its plan is a recipe for the next one like it. */
  async mission({ title, wish, how, learned, minutes, tokens, plan, folder, project }) {
    if (!this.on() || clean(wish) !== wish) return null; this.sync(); const twin = this.notes.find((n) => n.kind === 'mission' && alike(flat(n.ask), flat(wish)) > .9); if (twin) this.remove(twin);
    const note = this.add({ kind: 'mission', by: 'Claude', ok: true, words: twin?.words || [], title: cap(line(title, 80)), ask: line(wish, 400), how: how.slice(0, 10), learned: learned.slice(0, 6), files: [], result: '', minutes, tokens, folder, project, plan }); await this.keepVec(note, wish); this.last = { id: note.id, at: Date.now(), kind: 'code' }; this.taskPage(note); this.save(); return note;
  }
  recipes() { this.sync(); return this.notes.filter((n) => n.kind === 'mission' && !n.back); }
  /** You had the work on a project taken back, or put there again. Then it is no example for the next time. */
  taken(project, at, back) { const l = this.notes.filter((n) => n.project === project && parseInt(n.id.slice(0, -4), 36) >= at - 1000); if (!l.length) return; for (const n of l) if (back) n.back = true; else delete n.back; this.page(project); this.save(); }
  add(n) { const note = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, on: day(), words: [], ...n }; this.notes.push(note); while (this.notes.length > 400) this.remove(this.notes[0]); return note; }
  async keepVec(n, text) { const r = await this.read(text.split(/\s+/).slice(0, 24).join(' ')).catch(() => null); if (r?.vec) n.vec = Buffer.from(Int8Array.from(r.vec, (x) => Math.round(Math.max(-1, Math.min(1, x * 3)) * 127)).buffer).toString('base64'); }
  /** The part Claude writes for the notebook at the end of a job. */
  parse(t) {
    const out = { start: '', test: '', how: [], learned: [], guessed: [] }; let at = null;
    for (const raw of clean(t).split('\n')) { const m = /^\s*[-*#]*\s*\**(start|test|how|learned|guessed)\**\s*:\**\s*(.*)$/i.exec(raw); let v = raw; if (m) { at = m[1].toLowerCase(); v = m[2]; } if (!at) continue; v = v.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim(); if (!v || /^(none|nothing|n\/a|-)\.?$/i.test(v)) continue; if (at === 'start' || at === 'test') { if (!out[at]) out[at] = v.replace(/^`+|`+$/g, '').replace(/^[^`]*`([^`]+)`.*$/, '$1').trim().slice(0, 200); } else if (out[at].length < 10) out[at].push(line(v, 260)); }
    return out;
  }
  /** Without such a part: the steps as he saw them. */
  story(trail) {
    const out = []; for (const x of trail) { const b = x.file && path.basename(x.file), l = x.file ? (HIDDEN.test(x.file) ? null : `${x.what === 'Write' ? 'Wrote' : 'Changed'} ${b}`) : x.cmd ? (PRIVATE.test(x.cmd) || HIDDEN.test(x.cmd) ? null : `${line(x.why || 'Ran a command', 100)}: \`${line(x.cmd, 120)}\`${x.ok === false ? ' (failed)' : ''}`) : null; if (!l || out.includes(l)) continue; const p = out.at(-1); if (x.file && p && /^(Wrote|Changed) /.test(p) && p.split(', ').length < 8 && p.split(' ')[0] === l.split(' ')[0]) out[out.length - 1] = `${p}, ${b}`; else out.push(l); }
    return out.length > 14 ? [...out.slice(0, 6), `… ${out.length - 13} more steps`, ...out.slice(-7)] : out;
  }
  /** What failed first and worked later, with what was changed in between. */
  fixes(trail) {
    const out = []; trail.forEach((x, i) => {
      if (!x.cmd || x.ok !== false || PRIVATE.test(x.cmd) || HIDDEN.test(x.cmd)) return; const j = trail.findIndex((y, k) => k > i && y.cmd && y.ok && program(y.cmd) === program(x.cmd)); if (j < 0) return; const mid = trail.slice(i + 1, j), files = [...new Set(mid.filter((y) => y.file && !HIDDEN.test(y.file)).map((y) => path.basename(y.file)))], cmds = mid.filter((y) => y.cmd && y.ok && program(y.cmd) !== program(x.cmd) && !/^(ls|cat|head|tail|echo|pwd|find|grep)\b/.test(y.cmd)).map((y) => line(y.cmd, 90)), same = trail[j].cmd === x.cmd;
      const how = [files.length && `changing ${files.slice(0, 4).join(', ')}`, cmds.length && `running ${cmds.slice(-2).map((y) => `\`${y}\``).join(', then ')}`, !same && `using \`${line(trail[j].cmd, 90)}\` instead`].filter(Boolean); if (how.length) out.push(`\`${line(x.cmd, 90)}\` failed: ${complaint(x.out)}. Solved by ${how.join(' and ')}.`);
    }); return [...new Set(out)].slice(0, 5);
  }
  /** You say what you think of it, right after it is done. Your words are kept with the note. */
  heard(text) {
    const l = this.last, n = l && this.notes.find((x) => x.id === l.id); if (!n || !this.on() || QUESTION.test(text) || ELSEWHERE.test(text) || clean(text) !== text) return false; const code = l.kind === 'code'; if (Date.now() - l.at > (code ? 30 : 1.5) * 60000 || text.split(/\s+/).length > 40) return false;
    const bad = DISLIKES.test(text) || (code && LOOKS.test(text) && FAULT.test(text)), good = !bad && LIKES.test(text); if (!bad && !good) return false; n.words.push({ good, text: line(text, 200) }); n.words = n.words.slice(-6); const p = n.kind === 'code' ? n.project : n.kind === 'mission' ? n.project : '', c = n.kind === 'mission' && this.notes.findLast((x) => x.kind === 'code' && x.project === p); if (c) { c.words = [...c.words, n.words.at(-1)].slice(-6); this.page(p); } if (p) this.opinion(p, text, good); if (n.kind === 'code') this.page(n.project); else this.taskPage(n); this.save(); return true;
  }

  // ---- the pages -------------------------------------------------------------------------
  put(file, head, body) {
    try {
      const f = path.join(this.home, file); let own = ''; try { own = fs.readFileSync(f, 'utf8').split(/^## Your own notes\s*$/m)[1] || ''; } catch {}
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `# ${head}\n\n${body.trim()}\n\n## Your own notes\n${own.trim() ? '\n' + own.trim() + '\n' : '\n'}`); this.at = this.home; return true;
    } catch (e) { this.log(`notebook: ${e.message}`); return false; }
  }
  mine(file) { try { return line((fs.readFileSync(path.join(this.home, file), 'utf8').split(/^## Your own notes\s*$/m)[1] || '').trim(), 900); } catch { return ''; } }
  projectFile(k) { return path.join('Projects', fileName(k) + '.md'); }
  taskFile(n) { return path.join(n.kind === 'skill' ? 'Lessons' : n.kind === 'mission' ? 'Missions' : 'Tasks', `${fileName(n.title)} (${n.id.slice(-4)}).md`); }
  page(project) {
    const l = this.notes.filter((n) => n.kind === 'code' && n.project === project), a = this.about[project] || {}; if (!l.length) return; const words = l.flatMap((n) => n.words), learned = [...new Set(l.flatMap((n) => n.learned))];
    a.page = this.put(this.projectFile(project), cap(project.replace(/-/g, ' ')), [`Folder: ${a.folder || ''}`, a.start && `Start it with: \`${a.start}\``, a.test && `Test it with: \`${a.test}\``, words.length && `\n## What you said about it\n${words.map((w) => `- ${w.good ? 'Liked' : 'Did not like'}: "${w.text}"`).join('\n')}`, learned.length && `\n## What went wrong, and what solved it\n${learned.map((x) => `- ${x}`).join('\n')}`,
      `\n## How it was built\n${l.map((n) => `\n### ${n.on}, by ${n.by}${n.minutes ? `, ${Math.max(1, Math.round(n.minutes))} min` : ''}${n.ok ? '' : ' (not finished)'}${n.back ? ' (you took it back)' : ''}\n${n.task}\n\n${n.how.map((h, i) => `${i + 1}. ${h}`).join('\n')}${n.files.length ? `\n\nFiles: ${n.files.join(', ')}` : ''}${n.result ? `\n\nHow it ended: ${n.result}` : ''}`).reverse().join('\n')}`].filter(Boolean).join('\n'));
  }
  taskPage(n) {
    if (n.kind === 'mission') return void (n.page = this.put(this.taskFile(n), n.title, [`${n.on}, built by ${n.by}${n.minutes ? ` in ${n.minutes} min` : ''}. You asked: "${n.ask}"${n.folder ? `\nFolder: ${n.folder}` : ''}\n\nHe uses this plan again for something like it. Delete this page and he forgets it.`, n.words.length && `\n## What you said about it\n${n.words.map((w) => `- ${w.good ? 'Liked' : 'Did not like'}: "${w.text}"`).join('\n')}`, `\n## The plan\n${n.plan.steps.map((s, i) => `${i + 1}. **${s.title}** ${s.task}`).join('\n')}`, n.learned.length && `\n## What his checks found on the way\n${n.learned.map((x) => `- ${x}`).join('\n')}`].filter(Boolean).join('\n')));
    const skill = n.kind === 'skill'; n.page = this.put(this.taskFile(n), n.title, [skill ? `${n.on}, taught by ${n.by}. The subject: ${n.ask}` : `${n.on}, done by ${n.by}${n.ok ? '' : ' (not finished)'}. You asked: "${n.ask}"`, n.words.length && `\n## What you said about it\n${n.words.map((w) => `- ${w.good ? 'Liked' : 'Did not like'}: "${w.text}"`).join('\n')}`, `\n## ${skill ? 'How it is done' : 'How it was done'}\n${n.how.map((h, i) => `${i + 1}. ${h}`).join('\n')}`, n.learned.length && `\n## ${skill ? 'What can go wrong, and what to do then' : 'What went wrong, and what worked'}\n${n.learned.map((x) => `- ${x}`).join('\n')}`, n.result && `\nHow it ended: ${n.result}`].filter(Boolean).join('\n'));
  }
  lessonsPage() { const l = this.lessons(); if (l.length) this.put('Coding.md', 'What he learned about coding', `Problems he has seen solved, newest first. Claude gets the fitting ones before it starts.\n\n${l.map((x) => `- ${x.text}${x.project ? ` (${x.project})` : ''}`).join('\n')}`); else fs.rmSync(path.join(this.home, 'Coding.md'), { force: true }); }
  lessons() { const out = [], seen = new Set(); for (const n of [...this.notes].reverse()) if (n.kind === 'code' || (n.kind === 'skill' && n.area === 'code')) for (const t of n.learned) { const k = flat(t).slice(0, 70); if (!seen.has(k) && out.length < 200) { seen.add(k); out.push({ text: t, project: n.project, id: n.id }); } } return out; }
  /** You deleted a page: then he forgets it too. A new notes folder gets all pages again. */
  sync() {
    if (!this.notes.length || !fs.existsSync(this.dir())) return; if (this.at !== this.home) { this.rewrite(); return this.save(); } let n = this.notes.length; const there = new Map(), has = (f) => { if (!there.has(f)) there.set(f, fs.existsSync(path.join(this.home, f))); return there.get(f); };
    // Only a page that really was written can have been deleted by you. A full disk is not a wish to forget.
    this.notes = this.notes.filter((x) => !(x.kind === 'code' ? this.about[x.project]?.page : x.page) || has(x.kind === 'code' ? this.projectFile(x.project) : this.taskFile(x))); if (n !== this.notes.length) { for (const k of Object.keys(this.about)) if (!this.notes.some((x) => x.project === k)) delete this.about[k]; this.lessonsPage(); this.save(); }
  }
  rewrite() { for (const p of new Set(this.notes.filter((n) => n.kind === 'code').map((n) => n.project))) this.page(p); for (const n of this.notes) if (n.kind !== 'code') this.taskPage(n); this.lessonsPage(); this.at = this.home; }

  // ---- looking things up -----------------------------------------------------------------
  /** The notes that fit best, by meaning and by the words that matter. */
  async find(text, { kind, most = 3, least = .5, not } = {}) {
    const w = heavy(text), r = await this.read(String(text).split(/\s+/).slice(0, 24).join(' ')).catch(() => null), out = [];
    for (const n of this.notes) {
      if ((kind && n.kind !== kind) || n.back || n.project && n.project === not) continue; const t = [...new Set([...heavy(n.kind === 'skill' ? `${n.ask} ${n.title}` : n.ask), ...(n.kind === 'code' ? heavy(`${n.project.replace(/-/g, ' ')} ${n.task}`) : [])])], hit = (a, l) => l.some((b) => b === a || (a.length > 4 && alike(a, b) >= .84)), share = w.length ? w.filter((x) => hit(x, t)).length / w.length : 0, back = t.length ? Math.min(1, t.filter((x) => hit(x, w)).length / Math.min(t.length, 8)) : 0;
      let c = 0; if (r?.vec && n.vec) { const v = new Int8Array(Uint8Array.from(Buffer.from(n.vec, 'base64')).buffer), f = Float32Array.from(v, (x) => x / 127); let len = 0; for (const x of f) len += x * x; c = cos(r.vec, f) / (Math.sqrt(len) || 1); } const score = .5 * Math.max(0, c) + .35 * share + .15 * back, near = n.kind === 'skill' ? c * .72 : 0; if (score >= least && share > 0) out.push({ n, score }); else if (near >= least) out.push({ n, score: near });   // a lesson is about a subject, so the meaning alone may do
    }
    return out.sort((a, b) => b.score - a.score || b.n.id.localeCompare(a.n.id)).slice(0, most).map((x) => ({ ...x.n, score: x.score }));
  }
  /** What the coder should know before it starts: this project, your taste, and similar work. */
  async forCoder(project, folder, task) {
    if (!this.on()) return ''; this.sync(); const a = this.about[project] || {}, own = this.notes.filter((n) => n.project === project), out = [], says = (n) => n.words.map((w) => `${w.good ? 'liked' : 'did not like'}: "${w.text}"`);
    if (own.length) { out.push(`This project so far: ${own.slice(-4).map((n) => `${n.on} ${line(n.task, 160)}${n.ok ? '' : ' (not finished)'}${n.back ? ' (the owner took it back)' : ''}`).join('; ')}.`); if (a.start) out.push(`It starts with: ${a.start}`); if (a.test) out.push(`It is tested with: ${a.test}`); const s = own.flatMap(says).slice(-6); if (s.length) out.push(`What the owner said about it: ${s.join('; ')}.`); const l = [...new Set(own.flatMap((n) => n.learned))].slice(-6); if (l.length) out.push(`Problems met here and what solved them:\n${l.map((x) => `- ${x}`).join('\n')}`); const m = this.mine(this.projectFile(project)); if (m) out.push(`The owner's own notes on it: ${m}`); }
    const taste = this.notes.filter((n) => n.kind === 'code' && n.project !== project).flatMap((n) => says(n).map((x) => `${x} (${n.project})`)).slice(-6); if (taste.length) out.push(`The owner's taste, from other projects: ${taste.join('; ')}.`);
    const like = await this.find(task, { kind: 'code', most: 2, least: .45, not: project }); for (const n of like) out.push(`Similar work, done before in ${this.about[n.project]?.folder || n.project}: ${line(n.task, 160)}\n${n.how.slice(0, 6).map((x) => `- ${x}`).join('\n')}${n.files.length ? `\n- Files there: ${n.files.slice(0, 8).join(', ')}` : ''}`);
    const taught = await this.find(task, { kind: 'skill', most: 3, least: .26 }); for (const n of taught) if (n.area === 'code') out.push(`From a lesson with ${n.by}, "${n.title}":\n${n.how.slice(0, 8).map((x) => `- ${x}`).join('\n')}`);
    const w = heavy(task), other = this.lessons().filter((x) => x.project !== project).map((x) => [x, heavy(x.text).filter((y) => w.includes(y)).length]).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([x]) => `- ${x.text}`), mine = this.mine('Coding.md'); if (other.length) out.push(`Learned on this computer earlier:\n${other.join('\n')}`); if (mine) out.push(`The owner's own rules for all coding: ${mine}`);
    return out.length ? out.join('\n').slice(0, 6000) : '';
  }
  /** What the talking brain should know: how something like this went before. */
  async forTask(text) {
    if (!this.on() || !this.notes.length) return ''; const [n] = await this.find(text, { kind: 'task', most: 1, least: .62 }), [s] = await this.find(text, { kind: 'skill', most: 1, least: .38 }), taught = s ? `From a lesson with ${s.by} in your notebook, "${line(s.title, 80)}": ${s.how.slice(0, 8).map((x, i) => `${i + 1}. ${line(x, 170)}`).join('; ')}.${s.learned.length ? ` Watch out: ${s.learned.slice(0, 3).map((x) => line(x, 150)).join('; ')}.` : ''} ` : ''; if (!n) return taught && `${taught}Use what fits.`; const bad = n.words.filter((w) => !w.good).map((w) => w.text);
    return `${taught}From your notebook, how "${line(n.ask, 120)}" was done on ${n.on}: ${n.how.slice(0, 10).map((x, i) => `${i + 1}. ${line(x, 110)}`).join('; ')}.${n.ok ? '' : ' It was not finished.'}${bad.length ? ` The owner was not happy: ${bad.join('; ')}.` : ''} Use what still fits.`;
  }
  /** A project by the name you use for it. */
  project(raw) {
    const n = flat(raw).replace(/^(the|my|our) /, '').replace(/ (projects?|folder|again|please)$/g, '').replace(/ projects?$/, ''), all = { ...this.projects() }; for (const [k, a] of Object.entries(this.about)) all[k] ||= { key: k, dir: a.folder }; if (n.length < 2) return null; const w = n.split(' ').filter((x) => !['website', 'site', 'app', 'page', 'web', 'game'].includes(x)); let best = null, top = 0;
    for (const p of Object.values(all)) { const name = flat(String(p.key).replace(/[-_.]/g, ' ')), t = name.split(' '), s = name.replace(/^(the|my|our) /, '') === n ? 100 : w.length && w.every((x) => t.some((y) => y === x || (x.length > 4 && alike(x, y) >= .8))) ? 60 + 30 * w.length / t.length : 0; if (s > top) { top = s; best = { ...p, exact: s === 100 }; } else if (s === top && s) best = { ...best, unclear: true }; }
    return best && !best.unclear && fs.existsSync(best.dir) ? { key: best.key, dir: best.dir, exact: best.exact, ...(this.about[best.key] || {}) } : null;
  }
  /** "Start my shop project", "test the shop project", "stop it": what to do for it, or null. */
  async order(text) {
    const m = /^(start|run|launch|open|fire up|boot up|bring up|show me|show|test|check|stop|close|quit|shut down) (?:up )?((?:the |my |our )?.+?)( up)?$/.exec(bare(text)), p = m && this.project(m[2]); if (!p || !(/ projects?$/.test(m[2]) || (p.exact && !/^show$/.test(m[1]) && !await this.isApp(m[2].replace(/^(the|my|our) /, ''))))) return null;
    return { steps: [['project', { action: /^(test|check)$/.test(m[1]) ? 'test' : /^(stop|close|quit|shut down)$/.test(m[1]) ? 'stop' : 'start', name: p.key }]], intent: 'project' };
  }
  /** Things you ask about the notebook, or about your projects. Returns steps to do or something to say. */
  async command(text) {
    const t = bare(text); let m;
    const o = await this.order(text); if (o) return o;
    if (/^(what|which) projects (do (i|we|you) have|do you know|are there)$|^(show me |show |list )(all )?(my |the )?projects$/.test(t)) { const l = Object.values(this.projects()); return l.length ? { say: `${l.length === 1 ? 'One project' : l.length + ' projects'}. The list is on the screen.`, card: { title: 'Your projects', text: l.map((p) => `${p.key.replace(/-/g, ' ')}${this.about[p.key]?.start ? `: starts with ${this.about[p.key].start}` : ''}`).join('\n') } } : { say: 'There are none yet. Tell me what to build.' }; }
    if (/^(show|open)( me)? (your|the) (notebook|know how|notes on coding|coding notes)$|^what (have|did) you (learn|learned|learnt) (about coding|from claude|from chatgpt|from chat gpt|while coding|by watching|about programming)$/.test(t)) { this.sync(); const l = this.lessons().slice(0, 12), n = this.notes.length; if (!n) return { say: 'My notebook is still empty. I write in it when Claude codes, or when something takes a few steps.' }; return { say: `I have notes on ${n === 1 ? 'one job' : n + ' jobs'}${l.length ? `, and ${l.length === 1 ? 'one problem' : l.length + ' problems'} I have seen solved` : ''}. It is on the screen.`, card: { title: 'From my notebook', text: [...l.map((x) => x.text), ...(l.length ? [''] : []), ...this.notes.slice(-10).reverse().map((x) => `${x.on}  ${x.title}`)].join('\n').replace(/`/g, '') } }; }
    if ((m = /^how (?:did|do|was|were) (?:you|we|claude|chatgpt|chat gpt|he|they)? ?(?:built|build|make|made|do|done|did|code|coded|fix|fixed|solve|solved|set up|write|wrote|written)? ?(.+?)(?: built| made| done| fixed| coded| solved)?$/.exec(t))) { this.sync(); const p = this.project(m[1]), n = p ? this.notes.filter((x) => x.project === p.key).at(-1) : /^how (did|was|were)\b/.test(t) ? (await this.find(m[1], { most: 1, least: .55 }))[0] : null; if (n) return { say: `${n.by} did it${n.how.length > 1 ? ` in ${n.how.length} steps` : ''}. My notes are on the screen.`, card: { title: n.title, text: [...n.how.map((x, i) => `${i + 1}. ${x}`), ...(n.learned.length ? ['', ...n.learned] : [])].join('\n').replace(/`/g, '') } }; }
    if ((m = /^(?:forget|delete|remove) (?:the |your )?notes? (?:about|on|for) (.+)$/.exec(t))) { const p = this.project(m[1]), l = p ? this.notes.filter((x) => x.project === p.key) : (await this.find(m[1], { most: 1, least: .55 })).map((x) => this.notes.find((y) => y.id === x.id)); if (l.length) { l.forEach((x) => this.drop(x.id)); return { say: `Forgotten. ${l.length === 1 ? 'One note is' : l.length + ' notes are'} gone.` }; } return { say: 'I have no note about that.' }; }
    return null;
  }

  // ---- for the settings page -------------------------------------------------------------
  remove(n) { this.notes = this.notes.filter((x) => x !== n); if (n.kind !== 'code') fs.rmSync(path.join(this.home, this.taskFile(n)), { force: true }); else if (!this.notes.some((x) => x.project === n.project)) { fs.rmSync(path.join(this.home, this.projectFile(n.project)), { force: true }); delete this.about[n.project]; } else this.page(n.project); }
  drop(id) { const n = this.notes.find((x) => x.id === id); if (!n) return false; this.remove(n); this.lessonsPage(); this.save(); return true; }
  clear() { for (const n of [...this.notes]) this.remove(n); this.lessonsPage(); this.about = {}; this.save(); }
  view() { this.sync(); return this.notes.map(({ id, kind, project, title, by, on, ok, how, learned, words, minutes }) => ({ id, kind, project, title, by, on, ok, how, learned, words, minutes })).reverse(); }
}
module.exports = { Notebook, clean, line, okCommand };
