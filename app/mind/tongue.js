'use strict';
// The small language in which one Jarvis tells the others what worked. It knows names of well-known programs, words that stand on
// buttons, key combinations, error messages every programmer knows, and nothing else. What is not on these lists cannot be said in it:
// no name, no file, no address, no sentence of yours, and no command. The server and its database know the same lists and refuse the rest.
//   way/windows/spotify/search/ctrl+k      in Spotify on Windows, ctrl+k gets you to the search
//   open/linux/netflix/web                 Netflix is opened in the browser there
//   fix/npm/module-missing/install         npm misses a module: installing the packages solved it
//   ask/website/colours                    the colours of a website were guessed wrong, so ask about them first
const { flat } = require('../main/words');

const SYSTEMS = ['windows', 'linux'];
// Programs and sites everybody knows. Left out on purpose: banks, health, dating, religion, politics, gambling, and small or company programs.
// name: other names it goes by, as a program file or in the title of a window.
const PROGRAMS = {
  spotify: '', youtube: '', 'youtube-music': '', netflix: '', 'prime-video': 'primevideo', 'disney-plus': 'disney', twitch: '', soundcloud: '', 'apple-music': 'applemusic', tidal: '', deezer: '', vlc: 'vlc media player', mpv: '', obs: 'obs studio|obs64|obs32', plex: '',
  chrome: 'google chrome|chromium', edge: 'msedge|microsoft edge', firefox: 'mozilla firefox|librewolf', brave: 'brave browser', opera: '', vivaldi: '',
  gmail: '', outlook: 'microsoft outlook|olk', thunderbird: '', 'google-calendar': '', 'google-drive': '', 'google-docs': 'google documents', 'google-sheets': '', 'google-slides': '', 'google-maps': '', 'google-meet': 'meet', 'google-keep': '', 'google-photos': '', google: 'google search',
  word: 'winword|microsoft word', excel: 'microsoft excel', powerpoint: 'powerpnt|microsoft powerpoint', onenote: 'microsoft onenote', teams: 'ms teams|microsoft teams', writer: 'libreoffice writer|soffice', calc: 'libreoffice calc', impress: 'libreoffice impress', onlyoffice: 'desktopeditors',
  whatsapp: 'whatsapp desktop', telegram: 'telegram desktop|telegramdesktop', discord: '', slack: '', signal: '', messenger: '', zoom: 'zoom workplace|zoom meetings', skype: '', instagram: '', facebook: '', x: 'twitter', reddit: '', linkedin: '', tiktok: '', pinterest: '',
  chatgpt: '', claude: '', gemini: '', perplexity: '', notion: '', obsidian: '', trello: '', asana: '', todoist: '', evernote: '', miro: '', canva: '', figma: '', dropbox: '', onedrive: '', wikipedia: '', amazon: '', ebay: '',
  explorer: 'file explorer|windows explorer', files: 'nautilus|dolphin|thunar|nemo', settings: 'systemsettings|gnome control center|system settings', notepad: '', 'notepad-plus-plus': 'notepad++', terminal: 'windowsterminal|windows terminal|konsole|gnome terminal|alacritty|kitty', 'task-manager': 'taskmgr', calculator: 'calculatorapp', paint: 'mspaint', 'snipping-tool': 'snippingtool', photos: '', store: 'winstore app|microsoft store', kate: '', okular: '', evince: '', acrobat: 'acrord32|adobe acrobat|adobe reader',
  vscode: 'code|visual studio code', cursor: '', 'visual-studio': 'devenv', 'android-studio': 'studio64', intellij: 'idea64|intellij idea', pycharm: 'pycharm64', webstorm: 'webstorm64', 'sublime-text': 'sublime', github: '', 'github-desktop': 'githubdesktop', gitlab: '', postman: '', docker: 'docker desktop', vercel: '', netlify: '', supabase: '',
  photoshop: 'adobe photoshop', illustrator: 'adobe illustrator', indesign: 'adobe indesign', 'premiere-pro': 'adobe premiere pro', 'after-effects': 'afterfx|adobe after effects', lightroom: 'adobe lightroom', gimp: '', inkscape: '', krita: '', blender: '', 'davinci-resolve': 'resolve', audacity: '', capcut: '', autocad: 'acad', steam: 'steamwebhelper', 'epic-games': 'epicgameslauncher',
};
const NAMES = Object.keys(PROGRAMS), CALLED = new Map(); for (const [k, v] of Object.entries(PROGRAMS)) for (const n of [k.replace(/-/g, ' '), ...v.split('|')]) if (n) CALLED.set(flat(n), k);
const BROWSERS = new Set(['chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi']), SHORT = new Set(['x', 'files', 'settings', 'photos', 'google', 'meet', 'store', 'code', 'word', 'studio', 'resolve', 'signal', 'claude', 'cursor', 'calc', 'writer', 'terminal', 'paint', 'messenger', 'opera', 'brave', 'edge', 'disney', 'idea64', 'obs', 'sublime', 'dolphin']);

// What somebody wants in a program, by the words that stand there, in the languages he meets most. Sending, buying, deleting, installing and
// signing out are not among them: nobody should learn those from strangers.
const W = {
  search: 'search|find something|quick search|cerca|ricerca|suche|suchen|rechercher|recherche|buscar|busqueda|kerko|zoeken', find: 'find|find in page|find on page|find in this page|trova|trova nella pagina|finden|gjej', 'address-bar': 'address bar|address and search bar|barra degli indirizzi|adressleiste|url bar',
  play: 'play|play pause|riproduci|abspielen|wiedergabe|lecture|reproducir|luaj', pause: 'pause|pausa|anhalten|pauza', next: 'next|next track|next song|skip|skip forward|successivo|avanti|weiter|nachster|suivant|siguiente|tjetra', previous: 'previous|previous track|back track|precedente|zuruck|vorheriger|precedent|anterior|e meparshme', shuffle: 'shuffle|casuale|zufall', repeat: 'repeat|loop|ripeti|wiederholen',
  mute: 'mute|unmute|mute microphone|disattiva audio|stumm|stummschalten|microphone|turn off microphone', camera: 'camera|turn off camera|start video|stop video|videocamera|fotocamera|kamera', 'full-screen': 'full screen|fullscreen|schermo intero|vollbild|plein ecran|pantalla completa', captions: 'captions|subtitles|closed captions|sottotitoli|untertitel|titra',
  'new-tab': 'new tab|open new tab|nuova scheda|neuer tab|nouvel onglet', 'reopen-tab': 'reopen closed tab|restore tab|riapri scheda chiusa', 'private-window': 'new incognito window|new private window|incognito|finestra di navigazione in incognito', history: 'history|cronologia|verlauf|historique|historial', downloads: 'downloads|download|scaricati', bookmark: 'bookmark|bookmark this page|bookmark this tab|add to favorites|preferiti|lesezeichen', reload: 'reload|refresh|ricarica|aggiorna|neu laden|aktualisieren',
  'new-file': 'new|new file|new document|blank document|nuovo|nuovo documento|neu|neue datei|nouveau|nuevo', 'new-folder': 'new folder|nuova cartella|neuer ordner|nouveau dossier', 'open-file': 'open|open file|apri|offnen|ouvrir|abrir|hap', save: 'save|salva|speichern|enregistrer|guardar|ruaj', 'save-as': 'save as|salva con nome|speichern unter|enregistrer sous', print: 'print|stampa|drucken|imprimer|imprimir', export: 'export|esporta|exportieren|exporter',
  undo: 'undo|annulla|ruckgangig|zhbej', redo: 'redo|ripeti operazione|wiederherstellen|ribej', copy: 'copy|copia|kopieren|copier|copiar|kopjo', paste: 'paste|incolla|einfugen|coller|pegar|ngjit', 'select-all': 'select all|seleziona tutto|alles auswahlen|tout selectionner', replace: 'replace|find and replace|sostituisci|ersetzen|remplacer', bold: 'bold|grassetto|fett|gras|negrita', italic: 'italic|corsivo|kursiv|italique', underline: 'underline|sottolineato|unterstrichen', link: 'insert link|link|add link|collegamento|inserisci link', comment: 'comment|add comment|new comment|commento|kommentar', table: 'table|insert table|tabella|tabelle', filter: 'filter|filtro|filtern', sum: 'autosum|sum|somma automatica|autosumme', chart: 'chart|insert chart|grafico|diagramm', 'new-slide': 'new slide|nuova diapositiva|neue folie', 'start-show': 'slide show|start slide show|from beginning|presentazione|present',
  compose: 'compose|new mail|new email|new message|scrivi|nuovo messaggio|neue e mail|verfassen|nouveau message|redactar|hartoje', 'new-chat': 'new chat|nuova chat|neuer chat|nouveau chat|bisede e re', reply: 'reply|rispondi|antworten|repondre|responder|pergjigju', calendar: 'calendar|calendario|kalender|calendrier|kalendari', 'new-event': 'new event|create event|nuovo evento|neuer termin', today: 'today|oggi|heute|sot',
  menu: 'menu|main menu|menu principale|hauptmenu', settings: 'settings|preferences|options|impostazioni|preferenze|opzioni|einstellungen|parametres|ajustes|cilesimet', sidebar: 'sidebar|toggle sidebar|side bar|navigation pane|barra laterale|seitenleiste', 'zoom-in': 'zoom in|ingrandisci|vergrossern', 'zoom-out': 'zoom out|riduci zoom|verkleinern', home: 'home|homepage|home page|startseite|accueil|inicio', back: 'back|go back|indietro|retour|atras|mbrapa', forward: 'forward|go forward|vorwarts', library: 'your library|library|la tua libreria|libreria|bibliothek', 'terminal-panel': 'terminal|new terminal|toggle terminal|terminale', 'command-palette': 'command palette|show all commands|riquadro comandi', run: 'run|start debugging|run without debugging|esegui', format: 'format document|formatta documento', emoji: 'emoji|emojis|insert emoji',
};
const WANTS = Object.keys(W), SAYS = new Map(); for (const [k, v] of Object.entries(W)) for (const n of v.split('|')) SAYS.set(n, k);
const plainWord = (t) => flat(String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const EXTRA = / (?:button|field|box|bar|icon|tab|menu|link|option|page|panel|dialog|window|view|pulsante|campo|casella)$/, FIRST = /^(?:the|a|an|click|press|open|show|go to|focus|jump to|toggle|use|move to|put the cursor in|il|la|lo|le) /;

// ---- keys ----------------------------------------------------------------------------------
const MODS = ['ctrl', 'alt', 'shift', 'win'], KEY = /^(?:[a-z0-9]|f(?:[1-9]|1[0-2])|left|right|up|down|home|end|pageup|pagedown|tab|space|esc|plus|minus|comma|dot|slash|backslash|equals)$/;
const SIGN = { ',': 'comma', '.': 'dot', '/': 'slash', '\\': 'backslash', '=': 'equals', '-': 'minus', escape: 'esc', period: 'dot' };
// Combinations that close, delete, send, sign out or start something. Nobody can teach him these. The Windows key is left out completely, and so is
// Alt with a letter: it presses the button with that letter, which is another one in every language, and in Outlook Alt+S sends the mail.
const NEVER = new Set(['alt+f4', 'ctrl+f4', 'ctrl+shift+f4', 'ctrl+w', 'ctrl+q', 'ctrl+shift+w', 'ctrl+shift+q', 'ctrl+d', 'ctrl+shift+d', 'ctrl+x', 'ctrl+shift+x', 'ctrl+shift+k', 'alt+f2', 'alt+space', 'ctrl+esc', 'ctrl+shift+esc', 'ctrl+shift+i', 'ctrl+shift+j', 'f12']);
/** "Ctrl + Shift + T" as he writes it, or '' when it is not a combination he may pass on. */
function keysOf(raw) {
  const l = String(raw ?? '').toLowerCase().replace(/\s+/g, '').replace(/\+\+$/, '+plus').split('+').map((x) => ({ control: 'ctrl', strg: 'ctrl', option: 'alt', windows: 'win', super: 'win', meta: 'win', pgup: 'pageup', pgdn: 'pagedown', ...SIGN })[x] || x).filter(Boolean);
  const mods = MODS.filter((m) => l.includes(m)), rest = l.filter((x) => !MODS.includes(x)); if (rest.length !== 1 || !KEY.test(rest[0]) || l.length !== mods.length + 1) return '';
  const f = /^f\d/.test(rest[0]); if (!f && !mods.some((m) => m !== 'shift')) return ''; const k = [...mods, rest[0]].join('+'); return NEVER.has(k) || mods.includes('win') || (mods.includes('alt') && (mods.includes('ctrl') || /^[a-z]$/.test(rest[0]))) ? '' : k;
}
/** Back to what the keyboard is told. */
const press = (k) => k.split('+').map((x) => ({ plus: '=', minus: '-', comma: ',', dot: '.', slash: '/', backslash: '\\', equals: '=' })[x] || x);

// ---- coding --------------------------------------------------------------------------------
const TOOLS = ['npm', 'npx', 'node', 'yarn', 'pnpm', 'bun', 'vite', 'next', 'tsc', 'eslint', 'jest', 'vitest', 'playwright', 'python', 'pip', 'pytest', 'git', 'docker', 'cargo', 'go', 'dotnet', 'php', 'composer', 'java', 'gradle', 'mvn', 'flutter', 'make'];
const PROBLEMS = {
  'port-busy': /EADDRINUSE|address already in use|port \d+ is (?:already )?(?:in use|taken)/i, 'module-missing': /MODULE_NOT_FOUND|cannot find (?:module|package)|no module named|module not found|could not resolve/i, 'command-missing': /command not found|is not recognized as|ENOENT.*spawn/i, 'file-missing': /ENOENT|no such file or directory|cannot find the (?:file|path)/i, 'no-rights': /EACCES|EPERM|permission denied|access is denied/i,
  'version-clash': /ERESOLVE|peer dep|unsupported engine|requires (?:node|python)|incompatible/i, 'type-error': /\bTS\d{4}\b|TypeError|is not assignable to/i, 'syntax-error': /SyntaxError|unexpected token|unexpected identifier|parse error|IndentationError/i, 'not-defined': /ReferenceError|is not defined|NameError|undeclared/i, 'import-style': /cannot use import statement|require is not defined|ERR_REQUIRE_ESM|does not provide an export/i, 'script-missing': /missing script/i, 'no-connection': /ECONNREFUSED|ENOTFOUND|connection refused|could not connect|network/i, timeout: /ETIMEDOUT|timed? ?out/i, 'merge-conflict': /merge conflict|CONFLICT \(/i, 'not-a-repository': /not a git repository/i, 'test-failed': /AssertionError|expected .* (?:to|but)|\d+ (?:tests? )?failed/i, 'out-of-memory': /heap out of memory|out of memory/i, cors: /\bCORS\b|Access-Control-Allow-Origin/i, 'variable-missing': /(?:missing|undefined|not set).*(?:environment|env) variable|(?:environment|env) variable.*(?:missing|not set|required)/i,
};
const CURES = {
  install: /^(?:npm (?:i|ci|install|add)|yarn(?: install| add)?|pnpm (?:i|install|add)|bun (?:i|install|add)|pip3? install|python3? -m pip install|composer (?:install|require)|cargo add|go get|go mod tidy|dotnet restore|npx playwright install)\b/, 'clean-install': /\b(?:rm -rf|rmdir|remove-item)\b.*node_modules|npm cache clean/i, 'free-port': /kill-port|fuser -k|taskkill|lsof -t?i/i, 'make-folder': /^(?:mkdir|new-item)\b/i, 'init-git': /^git init\b/, 'init-project': /^(?:npm|yarn|pnpm|bun) (?:init|create)\b|^npx create-/, build: /^(?:npm|yarn|pnpm|bun) run build\b|^(?:make|cargo build|dotnet build|tsc)\b/, 'make-venv': /-m venv\b/, generate: /\bprisma (?:generate|migrate|db push)\b/, 'update-packages': /^(?:npm (?:update|audit fix)|npx npm-check-updates|yarn upgrade|pnpm update)\b/,
  'change-package-file': /(?:^|[\\/])(?:package\.json|requirements\.txt|pyproject\.toml|cargo\.toml|go\.mod|composer\.json)$/i, 'change-config': /(?:^|[\\/])(?:tsconfig[\w.-]*\.json|vite\.config\.\w+|next\.config\.\w+|webpack\.config\.\w+|babel\.config\.\w+|\.babelrc|\.eslintrc[\w.]*|eslint\.config\.\w+|jest\.config\.\w+|playwright\.config\.\w+|dockerfile|docker-compose\.ya?ml)$/i, 'change-test': /\.(?:test|spec)\.\w+$|(?:^|[\\/])test_[\w-]+\.py$/i, 'change-code': /\.(?:[cm]?[jt]sx?|vue|svelte|py|rs|go|java|kt|cs|php|rb|html?|s?css)$/i, 'another-command': /^$/,
};
const JOBS = { shop: /\b(web ?shop|online shop|e ?-?commerce|(?:online |web ?)store)\b/i, dashboard: /\bdash ?board|admin (?:panel|page)\b/i, game: /\bgames?\b/i, portfolio: /\bportfolio\b/i, blog: /\bblog\b/i, website: /\b(web ?sites?|web ?pages?|landing ?page|homepage|page|site)\b/i, presentation: /\b(presentation|slides?|power ?point)\b/i, document: /\b(document|report|letter|invoice|pdf|word file)\b/i, table: /\b(spread ?sheet|excel|table)\b/i, extension: /\b(browser |chrome )?extension\b/i, bot: /\bbot\b/i, api: /\b(api|backend|server)\b/i, script: /\bscript\b/i, app: /\b(app|application|program|tool)\b/i };
const ABOUT = ['colours', 'style', 'language', 'texts', 'pictures', 'contact', 'name', 'people', 'parts'];

/** Which program this is: from the program itself, or for a browser from the site its title names. Never more than a name from the list. */
function program(app, title = '') {
  const own = CALLED.get(flat(String(app || '').replace(/\.exe$/i, ''))) || ''; if (own && !BROWSERS.has(own)) return own; if (!own && !title) return '';
  // Titles end with the site, mostly after a dash or a bar. A short or common word only counts when it stands there alone.
  const parts = String(title).split(/\s+[-–—|·•:]\s+/).map((x) => flat(x.replace(/^\(\d+\)\s*/, ''))).filter(Boolean).filter((x) => !BROWSERS.has(CALLED.get(x))); for (const p of parts.reverse()) { const k = CALLED.get(p) || CALLED.get(p.replace(/ (?:web player|web|online)$/, '')); if (k && (own ? !BROWSERS.has(k) : !SHORT.has(k))) return k; }
  return own;
}
const wanted = (raw) => { let t = plainWord(raw); if (!t || t.split(' ').length > 6) return ''; for (let i = 0; i < 4; i++) { if (SAYS.has(t)) return SAYS.get(t); const n = t.replace(FIRST, ''); t = n !== t ? n : t.replace(EXTRA, ''); } return SAYS.get(t) || ''; };
const os = (win) => (win ? 'windows' : 'linux');
const TEST = {
  way: (a) => a.length === 4 && SYSTEMS.includes(a[0]) && NAMES.includes(a[1]) && WANTS.includes(a[2]) && keysOf(a[3]) === a[3],
  open: (a) => a.length === 3 && SYSTEMS.includes(a[0]) && NAMES.includes(a[1]) && (a[2] === 'web' || a[2] === 'app'),
  fix: (a) => a.length === 3 && TOOLS.includes(a[0]) && Object.hasOwn(PROBLEMS, a[1]) && Object.hasOwn(CURES, a[2]),
  ask: (a) => a.length === 2 && Object.hasOwn(JOBS, a[0]) && ABOUT.includes(a[1]),
};
/** Is this a sentence of the language? Asked before anything leaves, and again for everything that arrives. */
const valid = (t) => { if (typeof t !== 'string' || t.length > 90) return false; const [k, ...a] = t.split('/'); return Object.hasOwn(TEST, k) && TEST[k](a); };
const say = (...l) => { const t = l.join('/'); return valid(t) ? t : ''; };

const way = ({ win, app, title, want, keys }) => { const p = program(app, title), w = wanted(want), k = keysOf(keys); return p && w && k ? say('way', os(win), p, w, k) : ''; };
const opens = ({ win, name, web }) => { const p = CALLED.get(flat(name || '')); return p ? say('open', os(win), p, web ? 'web' : 'app') : ''; };
/** The first word of a command that is a known tool. "cd shop && npm run dev" is npm. */
const toolOf = (c) => { for (const part of String(c || '').split(/&&|;|\|/)) { const w = part.trim().replace(/^(?:\w+=\S*\s+)+/, '').split(/\s+/)[0].toLowerCase().replace(/\.(?:exe|cmd)$/, '').replace(/^python3$/, 'python').replace(/^pip3$/, 'pip'); if (TOOLS.includes(w)) return w; } return ''; };
const problem = (out) => Object.keys(PROBLEMS).find((k) => PROBLEMS[k].test(String(out || '').slice(0, 20000))) || '';
/** What was done in between: a command, or a file of a kind everybody has. */
const cure = ({ cmd, file }) => { const t = String((file || cmd) ?? '').replace(/^cd \S+ && /, '').trim(); return t ? Object.keys(CURES).find((k) => k !== 'another-command' && k.startsWith('change-') === !!file && CURES[k].test(t)) || '' : ''; };
const jobs = (task) => Object.keys(JOBS).find((k) => JOBS[k].test(String(task || ''))) || '';

// ---- in plain words ------------------------------------------------------------------------
const NICE = { vscode: 'VS Code', 'notepad-plus-plus': 'Notepad++', youtube: 'YouTube', 'youtube-music': 'YouTube Music', soundcloud: 'SoundCloud', vlc: 'VLC', obs: 'OBS', powerpoint: 'PowerPoint', onenote: 'OneNote', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', tiktok: 'TikTok', chatgpt: 'ChatGPT', onedrive: 'OneDrive', github: 'GitHub', 'github-desktop': 'GitHub Desktop', gitlab: 'GitLab', intellij: 'IntelliJ', pycharm: 'PyCharm', webstorm: 'WebStorm', capcut: 'CapCut', autocad: 'AutoCAD', indesign: 'InDesign', onlyoffice: 'OnlyOffice', gimp: 'GIMP', ebay: 'eBay' };
const nice = (p) => NICE[p] || p.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '), keysNice = (k) => press(k).map((x) => x.length === 1 ? x.toUpperCase() : x[0].toUpperCase() + x.slice(1)).join('+');
const HOW = { install: 'installing the packages', 'clean-install': 'deleting the installed packages and installing them again', 'free-port': 'ending the program that used the port', 'make-folder': 'making the folder first', 'init-git': 'starting a repository first', 'init-project': 'setting up the project first', build: 'building it first', 'make-venv': 'making a Python environment', generate: 'generating the database files', 'update-packages': 'updating the packages', 'change-package-file': 'changing the package file', 'change-config': 'changing the settings file of the tool', 'change-test': 'correcting the test', 'change-code': 'changing the code', 'another-command': 'using another command' };
/** For you to read, and for whoever does the work. */
function tell(t) {
  if (!valid(t)) return ''; const [k, ...a] = t.split('/'), sys = (s) => (s === 'windows' ? 'Windows' : 'Linux');
  if (k === 'way') return `${nice(a[1])} on ${sys(a[0])}: ${keysNice(a[3])} for “${a[2].replace(/-/g, ' ')}”`; if (k === 'open') return `${nice(a[1])} on ${sys(a[0])}: opens ${a[2] === 'web' ? 'in the browser' : 'as a program'}`;
  if (k === 'fix') return `${a[0]}, “${a[1].replace(/-/g, ' ')}”: solved by ${HOW[a[2]]}`; const l = `${/^[aeiou]/.test(a[0]) ? 'an' : 'a'} ${a[0] === 'api' ? 'API' : a[0]}`; return `For ${l}: ask about the ${a[1]} first`;
}
module.exports = { valid, tell, way, opens, wanted, program, keysOf, keysNice, press, toolOf, problem, cure, jobs, nice, HOW, SYSTEMS, NAMES, WANTS, TOOLS, PROBLEMS: Object.keys(PROBLEMS), CURES: Object.keys(CURES), JOBS: Object.keys(JOBS), ABOUT, NEVER: [...NEVER] };
