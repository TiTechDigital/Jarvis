'use strict';
// Study: Jarvis sits down with Claude or ChatGPT and has himself taught, one subject at a time. He asks, they explain,
// he asks on, and at the end he writes a page in his notebook. You can watch the whole talk.
// It runs through the official programs you signed in to, next to the normal conversation, and has no hands:
// nothing on the computer moves while he learns.
const { clean, line } = require('./notebook'), { flat, alike } = require('../main/words');
const CODE = /\b(cod(?:e|ing)|program(?:ming)?|software|develop\w*|html|css|javascript|typescript|python|react|next\.?js|node|sql|databases?|api|git(?:hub)?|debug\w*|bugs?|websites?|web ?(?:app|design)s?|prompt(?:s|ing)?|frontend|backend|design(?:ing)?|test(?:s|ing)|server|deploy\w*)\b/i;
const SUBJECTS = [
  ['pc', 'opening programs, websites and files fast, and what to do when a program is not installed but has a website'], ['pc', 'working in a web browser: tabs, the address bar, search fields, downloads and cookie windows'],
  ['code', 'writing a good instruction for Claude, so that a coding job comes out right the first time'], ['pc', 'playing songs, albums and playlists on the Spotify web player and in the Spotify app'], ['pc', 'finding the right video on YouTube and controlling the player with the keyboard'],
  ['code', 'building a modern website with HTML, CSS and JavaScript that also looks good on a phone'], ['pc', 'finding, moving, renaming and tidying files and folders without losing anything'], ['pc', 'the settings of this system: sound, screen, wifi, bluetooth, printers and default programs'],
  ['code', 'reading an error message, finding the real cause and fixing it'], ['pc', 'the keyboard shortcuts that save the most time'], ['pc', 'writing and laying out a document in Word and in Google Docs'], ['code', 'planning a small software project before the first line is written'],
  ['pc', 'tables in Excel and Google Sheets: formulas, sorting, filters and charts'], ['pc', 'reading, searching and writing mail in Gmail in the browser'], ['code', 'React and Next.js: the parts that matter for small business apps'], ['code', 'making a page look professional: colours, type, spacing and motion'],
  ['pc', 'finding out why a computer is slow or a program hangs, and safe ways to fix it'], ['code', 'git and GitHub in daily work, and getting out of trouble with them'], ['code', 'databases and APIs: a clean and safe design for a small product'], ['pc', 'installing, updating and removing programs safely'], ['code', 'testing: what to test first and how'], ['code', 'the security mistakes in web apps that happen most, and how to avoid them'],
];
/** What Claude or ChatGPT is told about its pupil. */
const teacher = ({ name, system, language }) => `You are teaching ${name}, a voice assistant program that runs on its owner's computer (${system}${language ? `, set to the language "${language}"` : ''}). The owner has asked ${name} to learn from you and can read this talk.
What ${name} can do there: open programs and websites, read the names of buttons, links and fields in a window, move the mouse and click, write text, press keys, scroll, look at the screen, handle files, and start coding jobs that Claude carries out.
Be concrete, so it can act on it later: exact names of menus and buttons (also as they read in the language of the computer, if you know them), exact keys, exact web addresses. Say so when you are not sure or when it changes from version to version. Never teach a way around a sign-in, a password, a payment, a captcha or any protection: the owner does those.
Answer in English, in plain text without tables, in at most 130 words, and answer only what was asked.`;
const FORM = 'Thank you. Help me write this into my notebook, so I can use it later. Answer in exactly this form and leave nothing out:\nTitle: (up to eight words)\nHow:\n- (four to eight short steps or rules, in order, exact)\nLearned:\n- (two to five things that go wrong, and what to do then)\nNext:\n- (two subjects I should learn after this, a few words each)';

class Study {
  /** teachers: { claude, chatgpt } with ask(text, { onDelta }) and reset(). ready(id): signed in? */
  constructor({ teachers, ready, notebook, store, ui = () => {}, log = () => {}, on = () => true, auto = () => true, name = () => 'Jarvis', finished = () => {} }) { Object.assign(this, { teachers, ready, notebook, store, ui, log, on, auto, name, finished }); this.busy = null; this.talk = null; }
  get data() { const d = this.store.get() || {}; return { gaps: d.gaps || [], next: d.next || [], done: d.done || [], day: d.day || '', self: d.self || 0 }; }
  keep(p) { this.store.set({ ...this.data, ...p }); }
  known(topic) { const t = flat(topic); return this.data.done.some((x) => alike(flat(x), t) > .86); }
  /** What is next: first what went wrong lately, then what a teacher suggested, then his own list. */
  pick() { const d = this.data, g = d.gaps[0]; if (g) return { topic: g.topic, why: g.why, gap: true }; const n = d.next.find((x) => !this.known(x)); if (n && d.done.length % 2) return { topic: n }; const s = SUBJECTS.find(([, x]) => !this.known(x)); return s ? { topic: s[1], area: s[0] } : n ? { topic: n } : null; }
  /** Coding from Claude. How things are opened and used: from ChatGPT when it is connected. */
  who(area, asked) { const l = asked ? [asked] : area === 'code' ? ['claude', 'chatgpt'] : ['chatgpt', 'claude']; return l.find((x) => this.ready(x)) || null; }
  view() { const d = this.data; return { busy: !!this.busy, talk: this.talk, gaps: d.gaps.map((g) => g.topic), done: d.done.length, next: this.pick()?.topic || '', can: ['claude', 'chatgpt'].filter((x) => this.ready(x)) }; }
  show(now) { if (now) { clearTimeout(this.later); this.later = null; return this.ui({ t: 'study', ...this.view() }); } this.later ||= setTimeout(() => { this.later = null; this.ui({ t: 'study', ...this.view() }); }, 120); }

  /** Something he could not do. He asks about it when you are not using him. */
  missed(text, why) { if (!this.on() || clean(text) !== text || /\b(password|pin|card|bank)\b/i.test(text)) return; const topic = line(text.replace(/[.!?]+$/, ''), 140), d = this.data; if (d.gaps.some((g) => alike(flat(g.topic), flat(topic)) > .86)) return; this.keep({ gaps: [{ topic, why: line(why || '', 200), at: Date.now() }, ...d.gaps].slice(0, 12) }); this.show(); }
  /** By himself: only about something that went wrong, and at most three times a day, because it uses your plan. */
  due() { const d = this.data, today = new Date().toDateString(); return !this.busy && this.on() && this.auto() && d.gaps.length > 0 && Date.now() - d.gaps[0].at > 20000 && (d.day !== today || d.self < 3) && !!this.who('pc'); }
  async alone() { const today = new Date().toDateString(), d = this.data; this.keep({ day: today, self: d.day === today ? d.self + 1 : 1 }); return this.start({ quiet: true }); }

  questions({ topic, why, area, said }) {
    const me = this.name(), hi = `Hello, I am ${me}, an assistant that works on my owner's computer.`, first = why ? `${hi} My owner said: "${topic}". I tried, and this happened: ${why} How should I do it next time? Give me the exact steps.` : said ? `${hi} My owner wants me to learn this: ${topic}. Teach me the way you would do it yourself, step by step.` : `${hi} I want to get better at ${topic}. What are the most useful things to know? Give me the exact steps.`;
    return area === 'code' ? [first, 'Show me the smallest good example of that, and say why each part is there.', 'Which mistakes happen most with this, how do I notice them early, and what fixes them?', 'How would you check that the result is really good before you show it to the owner?', FORM]
      : [first, 'Is there a shorter way? For example a web address that opens the right page at once, a keyboard shortcut, or one step instead of five.', 'What can look different on the screen when I do this: not signed in, still loading, a cookie window, another language? How do I notice, and what do I do then?', 'How can I be sure it worked before I tell my owner that it is done?', FORM];
  }

  /** One lesson. Resolves with the note, or null when it was stopped or did not work. */
  async start({ topic, who, said = false, quiet = false } = {}) {
    if (this.busy) return null; let gap = null, area; if (!topic) { const p = this.pick(); if (!p) return null; ({ topic, area } = p); gap = p.gap ? p : null; } topic = line(topic, 200); area ||= CODE.test(topic) ? 'code' : 'pc';
    const id = this.who(area, who); if (!id) throw new Error(who ? `${who === 'claude' ? 'Claude' : 'ChatGPT'} is not connected. Open settings and connect it first.` : 'For that I need Claude or ChatGPT. Open settings and connect one.');
    const T = this.teachers[id], run = this.busy = { stop: false }, talk = this.talk = { who: T.name, topic, area, lines: [], state: 'talking', note: '' }; this.show(true); let last = '';
    try {
      T.reset(); const l = this.questions({ topic, why: gap?.why, area, said });
      for (const q of l) {
        talk.lines.push({ me: true, text: q === FORM ? 'Thank you. Help me write this into my notebook.' : q }); const a = { me: false, text: '' }; talk.lines.push(a); this.show();
        last = await T.ask(q, { onDelta: (d) => { if (run.stop) return; a.text += d; this.show(); }, onTool: () => {} }); if (run.stop) { talk.state = 'stopped'; return null; } a.text = String(last || a.text).trim(); if (!a.text) throw new Error(`${T.name} gave no answer.`);
      }
      const p = this.parse(last), note = await this.notebook.skill({ topic, area, by: T.name, title: p.title || topic, how: p.how, learned: p.learned }); if (!note) throw new Error('There was nothing to write down.');
      talk.state = 'done'; talk.note = note.title; const d = this.data, same = (x) => alike(flat(x), flat(topic)) > .86; this.keep({ done: [...d.done.filter((x) => !same(x)), topic].slice(-300), gaps: d.gaps.filter((g) => !same(g.topic)), next: [...p.next, ...d.next].filter((x, i, a) => !same(x) && a.findIndex((y) => alike(flat(y), flat(x)) > .86) === i).slice(0, 30) });
      if (!quiet) this.finished(note); return note;
    } catch (e) { if (run.stop) { talk.state = 'stopped'; return null; } talk.state = 'failed'; talk.why = String(e.message || e); this.log(`study: ${talk.why}`); if (gap) this.keep({ gaps: [...this.data.gaps.slice(1), ...this.data.gaps.slice(0, 1)] }); if (!quiet) this.finished(null, talk.why); return null; }
    finally { this.busy = null; try { T.reset(); } catch {} this.show(true); }
  }
  stop() { if (!this.busy) return false; this.busy.stop = true; for (const t of Object.values(this.teachers)) t.stop?.(); return true; }
  quit() { this.stop(); clearTimeout(this.later); for (const t of Object.values(this.teachers)) try { (t.quit || t.reset).call(t); } catch {} }
  /** The page a teacher helped him write. */
  parse(t) {
    const out = { title: '', how: [], learned: [], next: [] }; let at = ''; for (const raw of clean(t).split('\n')) { const m = /^\s*[-*#]*\s*\**\s*(title|how|learned|next)\s*\**\s*:\s*\**\s*(.*)$/i.exec(raw); let v = raw; if (m) { at = m[1].toLowerCase(); v = m[2]; } v = v.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\*\*/g, '').trim(); if (!at || !v || /^\(.*\)$/.test(v)) continue; if (at === 'title') out.title ||= line(v.replace(/[."]+$/g, ''), 70); else if (out[at].length < 10) out[at].push(line(v, at === 'next' ? 120 : 260)); }
    return out;
  }

  /** "Learn from Claude how to make a table in Excel", "go and study", "stop studying". */
  command(text) {
    const s = text.trim().replace(/[.!?]+$/, '').replace(/^(?:please|hey|okay|ok|now|jarvis)[, ]+/i, '').replace(/^(?:can|could|would) you (?:please )?|^(?:i want you to|go and|go) /i, ''), W = '(claude|chat ?gpt|gpt)'; let m, topic = null, who; const id = (x) => x ? (/claude/i.test(x) ? 'claude' : 'chatgpt') : undefined;
    if (/^(?:stop|end|quit) (?:studying|learning (?:from|with) \w+|the (?:lesson|study)|the talk with \w+)$/i.test(s)) return { stop: true };
    if ((m = new RegExp(`^(?:learn|study)(?: something(?: new)?| more)? (?:from|with) ${W}(?:,? (?:how to|how you|about|to|on) (.+))?$`, 'i').exec(s))) [who, topic] = [id(m[1]), m[2]];
    else if ((m = new RegExp(`^(?:learn|study|find out) (how to |how you |about )?(.+?) (?:from|with) ${W}$`, 'i').exec(s))) [who, topic] = [id(m[3]), m[2]];
    else if ((m = new RegExp(`^(?:ask|talk (?:to|with)|chat with|speak (?:to|with)) ${W} (?:and learn|to teach you|and study|how you can learn|what you can learn|to learn)(?: (?:how to|about|to|something new|new things))?(?: (.+))?$`, 'i').exec(s))) [who, topic] = [id(m[1]), m[2]];
    else if ((m = new RegExp(`^let ${W} teach you(?: (?:how to|about|to))?(?: (.+))?$`, 'i').exec(s))) [who, topic] = [id(m[1]), m[2]];
    else if ((m = /^(?:study|learn|teach yourself)(?: (?:how to|about))? (.{4,})$/i.exec(s)) && /^(?:teach yourself|study|learn (?:how to|about))/i.test(s) && !/^(?:study|learn) (?:my|this|that|me|it)\b/i.test(s)) topic = m[1];
    else if (!/^(?:go )?(?:study|learn something(?: new)?|teach yourself(?: something(?: new)?)?)$/i.test(s)) return null;
    if (topic && /^(?:everything|anything|all|something(?: new)?|new things|coding and everything|how to use (?:a|the) (?:pc|computer) and .*everything)$/i.test(topic.trim())) topic = null; return { topic: topic?.trim() || undefined, who };
  }
}
module.exports = { Study, teacher, SUBJECTS };
