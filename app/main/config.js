'use strict';
const fs = require('fs'), path = require('path');

const DEFAULTS = {
  wake: 'Jarvis',            // the name he answers to
  userName: '',              // what he calls you
  lang: '',                  // en, it or sq. '' until you choose: then the language of the computer on a new start, and English for everyone who had him before
  brain: 'auto',             // auto | chatgpt | claude | muse
  voice: 200,                // Mike. 100 to 199: Supertonic, below: Kokoro
  speed: 1.0,
  patience: 1.0,             // how long he waits when you pause (0.6 quick, 1.0 normal, 1.8 patient)
  followUp: true,            // keep listening a moment after he answers
  control: 'ask',            // ask = checks before risky steps, free = only before things that cannot be undone, all = never asks
  admin: false,              // with full control: he may do what needs administrator rights
  adminAlways: false,        // on Linux: without typing the password whenever he starts
  adminKept: false,          // whether the rule for that is in the system right now
  missionTokens: 500000,     // a mission asks you when it has used about this many tokens, 0 = never
  knowVoice: true,           // once you taught him your voice: only you tell him what to do
  autoAccept: false,         // you told him to accept Claude's questions about coding and PowerShell for you
  mic: '',
  ears: '',                  // his hearing: '' what fits this computer, 'exact' or 'light'
  city: '',
  sky: true,                 // his colours follow the sun and the weather over your city
  skyAt: null,               // where your city lies, so it is looked up once
  autostart: false,
  intro: true,               // the short intro when he opens
  badge: true,               // the small round Jarvis on the screen when his window is not in front
  badgeAt: null,             // where you dragged it
  eyes: {},                  // what he may see: face, body, move, hands, things, mouse
  eyesOpen: true,            // his eyes can be closed without forgetting what they can do
  eyesAsked: false,          // whether he has offered to switch them on
  camera: '',
  setupDone: false,
  awake: false,              // whether you have seen him wake up
  notesDir: '',              // where his notes go, empty = Documents/Jarvis notes
  history: true,
  learn: true,               // learning mode: he keeps a notebook of how things were done, remembers simple requests, and trains on your words
  interrupt: true,           // talking over him makes him stop
  pace: 'quick',             // quick = faster brain, smart = stronger one
  taught: [],                // how his name comes out when you say it
  words: '',                 // names and words you use, one per line
  planOnly: false,           // ignore pay-per-use access keys found on this computer
  tune: {},                  // what he found out about this computer, and how he set himself up for it
  models: {},                // optional model choice per brain
  study: {},                 // what he learned with Claude and ChatGPT, and what comes next
  morningTalk: true,         // the first time in the morning he tells you your day
  morningDay: '',            // the day he did it last
  morningAsked: false,       // whether he has told you that he can read your calendar and count your mails
  calendars: '',             // private links to your calendars, one per line
  meetingBrain: true,   // your brain writes the summary of a meeting. Off: only the words, and they stay here
  nightFrom: '23:00', nightTo: '07:00',   // the night shift works between these, once you are away
  mailAt: 'gmail',          // where your mails are: gmail, outlook or work (Outlook of a company)
  morningMail: false,        // he opens Gmail and tells how many mails are unread
  updates: true,             // looks for new versions by himself, and asks before installing one
  updateLater: {},           // you said not now
  updating: null,            // an update is on its way
  seen: '',                  // the version whose new things he has shown you last
  share: null,               // may he share what works, so every Jarvis learns: null = you have not been asked, true, false
  shareAt: '',               // when you decided that
  shareAsked: {},            // how often he asked, and when
  useShared: true,           // he uses what works for the others
  studyAlone: true,          // asks them by himself when something did not work
  first: {},                 // what he may say by himself, see first.js. Empty means everything
  again: null,               // true: he remembers what you have open. Off until you say yes
  place: {},                 // where you opened things last: web player or app, and what plays your music
  services: null,            // filled from hands/services.js on first start
  notes: [],                 // things you asked him to remember
};

class Config {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    fs.mkdirSync(dir, { recursive: true });
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') { try { fs.renameSync(this.file, this.file + '.broken'); } catch {} } }
    if (saved.setupDone && saved.planOnly === undefined) saved.planOnly = true;   // 1.0.0 always worked this way
    if (saved.intro === undefined && saved.voice === 26) saved.voice = DEFAULTS.voice;           // George was the standard voice before the new look
    this.data = { ...DEFAULTS, ...saved };
  }
  get(k) { return this.data[k]; }
  set(patch) { Object.assign(this.data, patch); this.save(); return this.data; }
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.data, null, 2)); fs.renameSync(t, this.file); }
}
module.exports = { Config, DEFAULTS };
