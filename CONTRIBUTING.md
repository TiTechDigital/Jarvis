# Helping out

Reports from real computers are the most useful thing right now, above all from Windows and from Hyprland, KDE and GNOME on Wayland. Open an issue, say which system you have, and attach `jarvis.log` (Settings, "Show the log file"). Read it first and remove anything private.

## Run it from source

```sh
cd app && npm install
npx electron@45.8.2 .
```

On Linux, build the small input helper once: `mkdir -p app/hands/bin && gcc -O2 -static -o app/hands/bin/jarvis-input app/hands/uinput.c`

## Tests

```sh
node --test test/words.test.js test/notes.test.js test/risk.test.js
```

`test/brains.manual.js` runs the real Claude Code and Codex programs against stand-in servers, so you can test the whole chain without an account.

## Where things are

| Folder | What is in it |
| --- | --- |
| `app/main` | Start-up, conversation logic, quick commands, notes, downloads |
| `app/brains` | Claude, ChatGPT, Muse, the coder, and his character |
| `app/hands` | Everything he can do on the computer, per system |
| `app/voice` | Hearing and speaking, in their own process. `aloud.js` writes numbers and prices out in words before he says them |
| `app/ui` | The screen. `threads.js` draws his threads of light, `intro.js` is the opening, `voices` holds the lines he says before his voice is downloaded |
| `packaging` | Windows installer and Arch package |

## Adding an ability

Add it to `app/hands/tools.js`. Give it a plain description, a strict list of inputs, and an honest risk level: 0 does it, 1 asks first, 2 always asks. Anything that sends, spends, deletes or cannot be undone is never 0.

By contributing you agree that your work is released under the MIT licence.
