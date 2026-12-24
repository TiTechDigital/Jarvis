'use strict';
// His eyes, from the side of the main program: fetching what they need, talking with you while they are switched on,
// and what follows from what they see. The seeing itself happens in the window, see app/ui/eyes.js. No picture ever comes here.
const fs = require('fs'), path = require('path');
const { flat, yesNo, isStop } = require('./words'), meant = (t) => require('../lang').hear(t) ?? t;
const KINDS = ['face', 'body', 'move', 'hands', 'things', 'mouse'], NAME = { face: 'face detection', body: 'body tracking', move: 'movement detection', hands: 'gesture recognition', things: 'object detection', mouse: 'the hand mouse' };
const NEEDS = { face: 'face', body: 'body', hands: 'hands', things: 'things', mouse: 'hands' };   // movement needs no file
const CALLED = [['mouse', /\b(hands?|fingers?|air|gestures?)( movements?)?( as| like| for)?( an?| the| my)? mouse\b|\bmouse (control )?(with|by) (my |the )?(hands?|fingers?)\b/], ['face', /\b(faces?|facial)( (detection|recognition|tracking))?\b/], ['body', /\b(body|bodies|pose|posture)( (detection|recognition|tracking))?\b/], ['hands', /\b(gestures?|hand signs?)( (detection|recognition|tracking|control))?\b/], ['things', /\bobjects?( (detection|recognition|tracking))?\b/], ['move', /\b(movements?|motions?)( (detection|recognition|tracking|sensing))?\b/]];
const EXACT = /\b((face|facial|body|pose|movement|motion|gestures?|objects?) (detection|recognition|tracking|sensing|control)|((hands?|finger|air) (movement )?(as )?(an? |the |my )?mouse))\b/;
const ON = /\b(activate|implement|install|enable|start|add|set up|(switch|turn)( \S+){0,4} on|(switch|turn) on|use|learn|begin)\b/, OFF = /\b(deactivate|disable|remove|uninstall|stop|end|quit|(switch|turn)( \S+){0,4} off|(switch|turn) off)\b/;
// Only the name, or a first word that sounds like activate: the recogniser once wrote "actor body tracking".
const ALMOST = new RegExp(`^((act\\w*|implant\\w*|implement\\w*|install\\w*|enabl\\w*)( (the|my|your))? )?${EXACT.source.replace(/^\\b|\\b$/g, '')}( on)?$`);
const which = (t) => CALLED.find(([, r]) => r.test(t))?.[0] || null;
// "Skip" on its own is short, and is often heard as another word that sounds the same.
const SKIPS = /^(e?[sz][ckgq]+[aeiy]+[pb]+[a-z]{0,2})( (it|this|bed|in|that))?$/;
/** What an answer during the activation means: true, false, 'stop', the name of an ability, or null when it was something else. */
function answer(text) {
  text = meant(text); const t = flat(text), k = EXACT.test(t) ? which(t) : null; if (isStop(text) || /\b(skip|cancel|stop) (all|everything|the rest)\b|\b(cancel|stop) this\b|^(that's|that is) (all|enough)|^(not now|later|maybe later|another time)$/.test(t)) return 'stop';
  if (/\b(skip|next|pass|no need|leave (it|that)|without)\b|\b(don't|do not|rather not)\b/.test(t) || SKIPS.test(t)) return false; if (k && !OFF.test(t)) return k; const y = yesNo(text); if (y !== null) return y; return /^(please )?(activat(e|es|ed|or)|implement|install|enable|start|add|do|go|begin|turn|switch|let's)( (it|that|this|ahead|on|go|do|now|please))*$/.test(t) ? true : null;
}
const FURNITURE = new Set(['person', 'chair', 'couch', 'bed', 'dining table', 'tv', 'potted plant', 'refrigerator', 'oven', 'sink', 'toilet', 'laptop', 'keyboard', 'car', 'bus', 'truck', 'train', 'bench']);

const row = (l) => { const w = l.map((x) => x.said); return w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`; };

class Eyes {
  constructor(x) { Object.assign(this, { now: null, watch: 0, acts: [], pause: 0, down: '', held: '', trail: [], to: null, odd: 0, handAt: 0, every: 40, took: 0, run: 0 }, x); }
  get on() { return this.cfg.get('eyes') || {}; }
  get any() { return KINDS.some((k) => this.on[k]); }
  has(k) { const n = NEEDS[k]; return !n || this.F.isInstalled(this.parts[n], this.dir); }
  view() { return { on: this.on, open: this.cfg.get('eyesOpen') !== false, asked: !!this.cfg.get('eyesAsked'), has: Object.fromEntries(KINDS.map((k) => [k, this.has(k)])), size: Object.fromEntries(KINDS.map((k) => [k, this.parts[NEEDS[k]]?.size || 0])) }; }
  tell() { this.ui({ t: 'eyes', do: 'state', view: this.view() }); }

  // ---- what the window asks for ----------------------------------------------------------
  async ask(what, a, b) {
    if (what === 'get') { if (!KINDS.includes(a) || !NEEDS[a]) return true; this.stopGet?.(); const ac = new AbortController(); this.stopGet = () => ac.abort(); try { await this.F.install(this.parts[NEEDS[a]], this.dir, (s) => this.ui({ t: 'eyes', do: 'part', kind: a, ...s }), ac.signal); return { ok: true }; } catch (e) { if (ac.signal.aborted) return { ok: false, gone: true }; this.log(`eyes ${a}: ${e.message}`); return { ok: false, why: this.friendly(e) }; } finally { this.stopGet = null; } }
    if (what === 'model') { const p = this.parts[NEEDS[a]]; if (!p || !this.has(a)) throw new Error('not here yet'); return fs.promises.readFile(path.join(this.dir, p.id, p.url.split('/').pop())); }
    if (what === 'say') return this.say(String(a).slice(0, 300)); if (what === 'hush') { this.core.hush(); return this.told?.(); }
    if (what === 'listen') { this.core.guide = a ? (t) => this.heard(t) : null; if (!a) { this.told?.(); this.stopGet?.(); } return true; }
    if (what === 'set') { const on = { ...this.on }; for (const k of KINDS) if (a && k in a) on[k] = !!a[k]; this.cfg.set({ eyes: on, eyesAsked: true, ...(Object.values(a || {}).some(Boolean) ? { eyesOpen: true } : {}) }); if (!on.mouse) this.letGo(); this.tell(); return this.view(); }
    if (what === 'open') { this.cfg.set({ eyesOpen: !!a }); if (!a) { this.now = null; this.watch = 0; this.letGo(); } this.tell(); this.changed(); return this.view(); }
    if (what === 'asked') { this.cfg.set({ eyesAsked: true }); this.tell(); return true; }
    if (what === 'live') { this.live = !!a; if (!a) { this.now = null; this.letGo(); } this.changed(); return true; }
    if (what === 'saw') { this.now = { ...a, at: Date.now() }; return true; } if (what === 'moved') return this.moved(); if (what === 'here') return this.here(!!a, Number(b) || 0); if (what === 'sign') return this.sign(String(a)); if (what === 'hand') return this.hand(a || {});
    if (what === 'fault') { this.log('eyes: ' + String(a).slice(0, 300)); return true; }
    throw new Error('no');
  }
  /** Says something and waits until it has been said, or until somebody talks over it. */
  say(text) { this.told?.(); return new Promise((ok) => { const done = () => { if (this.told !== done) return; this.told = null; clearTimeout(t); this.core.off('spoken', heard); ok(true); }, t = setTimeout(done, 3500 + text.length * 110), heard = (u) => u >= n && done(); this.told = done; this.core.on('spoken', heard); const n = this.core.say(text, true); }); }
  /** You said something while he is asking. */
  heard(text) {
    // His own question can come back through the microphone. While he speaks, only what he did not just say himself counts.
    const mine = flat(this.core.lastSaid || ''), t = flat(text); if (/\bdo you want\b|\bvuoi che\b|\bdeshiron\b/.test(t) || (this.core.speaking && t.split(' ').length > 1 && mine.includes(t))) return; const a = answer(text); if (a === null) return this.ui({ t: 'eyes', do: 'unclear', text }); this.core.hush(); this.told?.(); this.ui({ t: 'eyes', do: 'answer', a, text });
  }

  // ---- what follows from what he sees -------------------------------------------------------
  here(yes, away) { const n = this.cfg.get('userName'); if (yes && away > 180000 && Date.now() - (this.met || 0) > 600000 && !this.core.guide) { this.met = Date.now(); this.announce(`Welcome back${n ? ', ' + n : ''}.`); } return true; }
  moved() { if (!this.watch || Date.now() < this.watch) return false; this.watch = 0; this.note('Something moved', 'You asked me to keep watch.'); this.announce('Something is moving in front of me.'); return true; }
  sign(s) {
    const c = this.core, show = (text) => { this.ui({ t: 'eyes', do: 'did', text }); return text; }; if (!this.on.hands || c.guide) return '';
    if (s === 'Open_Palm') { if (!c.speaking && !c.busy && !c.asking) return ''; c.stopAll(); return show('Open hand: stopped'); }
    if (s === 'Thumb_Down' && c.asking) { c.answer(false); return show('Thumb down: no'); }
    // A thumb is easily misread, so it never says yes to something that cannot be undone.
    if (s === 'Thumb_Up' && c.asking) { if (!c.asking.light) return show('For this one, please say yes or click'); c.answer(true); return show('Thumb up: yes'); }
    if (this.on.mouse || c.busy || c.asking) return ''; if (s === 'Pointing_Up' && !c.speaking) { c.listen(); return show('Finger up: I am listening'); }
    if (s === 'Victory') { c.useTool('sound', { media: 'toggle' }, 'quick').catch((e) => this.log('sign: ' + e.message)); return show('Two fingers: play or pause'); } return '';
  }

  // ---- your hand as the mouse ------------------------------------------------------------------
  hand(m) {
    if (!this.on.mouse || !this.live) { this.letGo(); return false; } const now = Date.now(), H = this.hands;
    if (now - this.handAt > 700) this.trail = []; if (m.at) { if (now - this.handAt < 700) this.every += (now - this.handAt - this.every) * .2; this.handAt = now; }   // the hand was away, so wherever the pointer is now is fine
    if (this.grabbed(now)) { this.letGo(); this.pause = now + 1200; } if (now < this.pause) return false;
    if (m.at) { const d = this.screen.getPrimaryDisplay().bounds; this.want = [d.x + Math.min(1, Math.max(0, m.at[0])) * (d.width - 1), d.y + Math.min(1, Math.max(0, m.at[1])) * (d.height - 1)]; }
    if (m.press && !this.down) { const b = this.down = m.press; this.acts.push(() => { this.held = b; return H.press(b, true); }); } if (m.release && this.down) { const b = this.down; this.down = ''; this.acts.push(() => { this.held = ''; return H.press(b, false); }); }
    if (m.wheel) this.acts.push(() => H.mouse('scroll', { steps: Math.max(-8, Math.min(8, Math.round(m.wheel))) })); this.count(now, m); if (!this.going) this.go(); return true;
  }
  /** Did you take the real mouse? The pointer is at one of the last places he sent it to. Anywhere else means you.
      A move needs a moment to arrive, and the system may name the place before a little longer. That is not you, so while a move is on its way he looks twice. */
  grabbed(now) {
    if (this.hands.wayland) return false; const c = this.screen.getCursorScreenPoint(), off = (p) => Math.hypot(p[0] - c.x, p[1] - c.y);
    if (now < this.pause) { if (this.saw && off(this.saw) > 3) this.pause = now + 1200; this.saw = [c.x, c.y]; this.trail = []; return false; }   // you are still moving it
    this.saw = [c.x, c.y]; if (!this.trail.length) return false; const far = Math.min(...this.trail.map(off)); if (!this.going) return far > 25; this.odd = far > 12 ? this.odd + 1 : 0; return this.odd > 1;
  }
  /** One thing after the other: first where your hand is now, then what it clicked. When the computer is slower than your hand, places in between are left out. */
  async go() {
    this.going = true; try {
      while (this.want || this.acts.length) {
        if (!this.want) { await this.acts.shift()(); continue; } const [x, y] = this.want, a = this.trail.length ? this.to : null, run = this.run; this.want = null; if (!a) { const c = this.screen.getCursorScreenPoint(); this.trail.push([c.x, c.y]); } if (a && Math.hypot(a[0] - x, a[1] - y) < 1.2) continue;
        // When he sees your hand only a few times a second, the pointer glides from one place to the next instead of hopping.
        const n = a && !this.hands.wayland && this.took < 12 ? Math.max(1, Math.min(9, Math.round(Math.min(110, this.every * .8) / 12))) : 1;
        for (let i = 1; i <= n; i++) {
          if (i > 1) { await new Promise((k) => setTimeout(k, 10)); if (this.want || run !== this.run) break; } const p = i === n ? [x, y] : [a[0] + (x - a[0]) * i / n, a[1] + (y - a[1]) * i / n], t = Date.now(); this.to = p; this.trail.push(p);
          await this.hands.point(this.pixels(...p)); this.took += (Date.now() - t - this.took) * .15; if (run !== this.run) break; const c = this.screen.getCursorScreenPoint(); this.trail.push([c.x, c.y]); while (this.trail.length > 10) this.trail.shift();
        }
      }
      this.sore = false;
    } catch (e) { this.acts = []; if (!this.sore) { this.sore = true; this.log('hand mouse: ' + e.message); this.ui({ t: 'eyes', do: 'did', text: e.message }); } } this.going = false;
  }
  /** One line in the log, so that a slow computer can be told from a broken one. */
  count(now, m) { if (!m.at || this.told9) return; this.n9 = (this.n9 || 0) + 1; this.t9 ||= now; if (now - this.t9 > 6000) { this.told9 = true; this.log(`hand mouse: ${Math.round(this.n9 / (now - this.t9) * 1000)} places a second, one move takes ${Math.round(this.took || 0)} ms`); } }
  pixels(x, y) {
    const all = this.screen.getAllDisplays(), X = Math.min(...all.map((d) => d.bounds.x)), Y = Math.min(...all.map((d) => d.bounds.y)), W = Math.max(...all.map((d) => d.bounds.x + d.bounds.width)) - X, H = Math.max(...all.map((d) => d.bounds.y + d.bounds.height)) - Y;
    const k = this.screen.getPrimaryDisplay().scaleFactor, p = this.win ? this.screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }) : { x: x * k, y: y * k }; return { px: [Math.round(p.x), Math.round(p.y)], at: [(x - X) / W, (y - Y) / H] };
  }
  letGo() { this.run++; this.acts = []; this.down = ''; this.want = null; this.trail = []; this.odd = 0; if (this.held) { const b = this.held; this.held = ''; Promise.resolve(this.hands.press(b, false)).catch(() => {}); } }

  // ---- what you say about his eyes ---------------------------------------------------------------
  /** Answers by himself, or returns null when it is not about his eyes. */
  command(text) {
    const t = flat(meant(text)).replace(/\b(please|now|for me|jarvis)\b/g, ' ').replace(/^(can|could|would|will) you\s+/, '').replace(/^\s*(i want (you )?to|i wanna|let me|let's|ok|okay|so|and)\s+/, '').replace(/\s+/g, ' ').trim(), scene = (list, go = false) => { this.front(); this.ui({ t: 'eyes', do: 'tour', list, go }); return { say: '' }; };
    if (t.split(' ').length > 12) return null;
    if (/^(set up|activate|implement|install|enable|turn on|switch on|start) (all )?(your |the )?(eyes|vision|sight|camera abilities)( setup)?$/.test(t)) return KINDS.every((k) => this.on[k]) ? this.awake() : scene(KINDS.filter((k) => !this.on[k]));
    if (/^(open|use) your eyes$|^(look at me|start looking)$/.test(t)) return this.any ? this.awake() : scene(KINDS);
    if (/^(close|shut|turn off|switch off) (your eyes|your camera|the camera|the webcam)$|^(stop looking( at me)?|don't look( at me)?|look away)$/.test(t)) { if (!this.any || !this.view().open) return { say: 'My eyes are closed already.' }; this.ask('open', false); return { say: 'My eyes are closed. The camera is off.' }; }
    if (EXACT.test(t)) { const k = which(t), off = OFF.test(t) && !/^(start|activate|implement)/.test(t); if (off) { if (!this.on[k]) return { say: `${NAME[k].replace(/^./, (c) => c.toUpperCase())} is off already.` }; this.ask('set', { [k]: false }); return { say: `${NAME[k].replace(/^./, (c) => c.toUpperCase())} is off.` }; } if (ON.test(t) || ALMOST.test(t)) return this.on[k] && this.view().open ? { say: `${NAME[k].replace(/^./, (c) => c.toUpperCase())} is on already.` } : scene([k], true); return null; }
    if (/^show me (what you (can )?see|what you are seeing|your (eyes|view|sight)|the camera( view| picture)?|how you see( me)?)$/.test(t)) { if (!this.any) return scene(KINDS); if (!this.view().open) this.awake(); this.front(); this.ui({ t: 'eyes', do: 'view' }); return { say: 'This is what I see.' }; }
    if (/^(watch|guard|keep an eye on|keep watch( over| on)?|watch over)( (the|my|this))? ?(room|house|office|desk|door)?( while i am (away|gone))?$|^tell me (when|if) (something|someone|somebody|anyone|anything) (moves|comes( in)?|is there)$/.test(t)) { if (!this.on.move) return scene(['move']); if (!this.view().open) this.awake(); this.watch = Date.now() + 10000; return { say: 'I am watching. You have ten seconds to leave the picture. I will tell you when something moves.' }; }
    if (/^stop (watching|guarding)( (the|my) \w+)?$/.test(t)) { this.watch = 0; return { say: 'I have stopped watching.' }; }
    const s = this.now && Date.now() - this.now.at < 6000 ? this.now : null; if (!s) return null;
    if (/^((can|do) you )?see me$|^am i (here|visible)$/.test(t) && (this.on.face || this.on.body)) return { say: s.people ? 'Yes, I can see you.' : 'No. I see nobody in front of me.' };
    if (/^how many people (do|can) you see$|^how many people are (there|here|in (the|this) room)$|^who is (here|there)$/.test(t) && (this.on.face || this.on.body)) return { say: s.people ? `I see ${s.people === 1 ? 'one person' : s.people + ' people'}.` : 'I see nobody.' };
    if (/^what (am i|are my hands) (holding|showing you)( up)?$|^what (is|do i have|'s) in my hands?$|^what is this in my hands?$|^what's in my hands?$/.test(t) && this.on.things) { const l = s.things.filter((x) => !FURNITURE.has(x.name)); return l.length ? { say: `That looks like ${row(l)}.` } : null; }
    if (/^what (do|can) you see( with your eyes| in front of you| right)?$|^what is in front of you$/.test(t) && (this.on.things || this.on.face || this.on.body)) return { say: this.words(s) };
    return null;
  }
  awake() { const was = this.view().open; this.ask('open', true); return { say: was ? 'My eyes are open.' : 'My eyes are open. I can see you again.' }; }
  words(s) { const l = s.things.filter((x) => x.name !== 'person'), who = s.people === 1 ? `I see you${s.how ? `, ${s.how} in front of me` : ''}` : s.people > 1 ? `I see ${s.people} people` : '', w = l.length ? row(l) : ''; return who && w ? `${who}. Around you I see ${w}.` : who ? `${who}.` : w ? `I see ${w}, and nobody in front of me.` : 'I see nobody, and nothing I know by name.'; }
  /** For Claude and ChatGPT: what he sees, in words. */
  facts() { if (!this.any) throw new Error('His eyes are not set up. The owner can say: set up your eyes.'); if (!this.live || !this.now) throw new Error('His eyes are closed. The owner can say: open your eyes.'); const { at, ...s } = this.now; return { ...s, things: s.things.map((x) => x.said), watches_for: KINDS.filter((k) => this.on[k]).map((k) => NAME[k]) }; }
}
module.exports = { Eyes, answer, which, KINDS, NAME };
