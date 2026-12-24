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
node --test test/*.test.js
```

`test/brains.manual.js` runs the real Claude Code and Codex programs against stand-in servers, so you can test the whole chain without an account.

## Where things are

| Folder | What is in it |
| --- | --- |
| `app/main` | Start-up, conversation logic, quick commands, notes, downloads. `mission.js` runs missions, `look.js` opens a result unseen and looks for mistakes, `who.js` knows your voice, `tune.js` sets him up for the computer he is on, `sharing.js` asks whether he may share what works, `first.js` is what he says without being asked, `again.js` remembers what you had open, `sky.js` knows the sun and the weather over your city, `news.js` shows what is new after an update. A new feature gets its line there, and its drawing in `app/ui/whatsnew.js` |
| `app/brains` | Claude, ChatGPT, Muse, the coder, and his character |
| `app/mind` | His own brain. `net.js` runs the network, `plan.js` turns meaning into actions, `memory.js` keeps what he learned, `mind.js` decides, `briefs.js` writes the orders for Claude, `skills.js` checks and keeps skills from others, `jobs.js` turns what he watched into steps and does them again, `computer.js` is his course in using a computer: settings pages, shortcuts and how the usual jobs are done, `tongue.js` is the closed language in which he shares what works, `together.js` collects, sends and gets those lines |
| `app/hands` | Everything he can do on the computer, per system. `glance.js` puts together what is on the screen and looks if a click did something, `reader.js` reads words out of a picture, `reach.js` finds what you named, `undo.js` takes it back |
| `app/voice` | Hearing and speaking, in their own process. `aloud.js` writes numbers and prices out in words before he says them |
| `app/ui` | The screen. `threads.js` draws his threads of light, `sky.js` mixes his colours for the sky outside, `wake.js` draws him waking up, `awaken.js` plays it with music and voice, `intro.js` is the simple version for slow computers, `voices` holds the lines he says before his voice is downloaded |
| `learn` | The small server and the database for learning together |
| `meet` | The meeting point: a small server where a phone and a computer find each other, and in `meet/page` the page the phone opens. `app/main/phone.js` decides what a phone may do, `app/ui/phone.js` holds the line |
| `training` | How his own brain is trained and examined |
| `studio` | Makes the music and the recorded lines of the intro |
| `packaging` | Windows installer and Arch package |

## Adding an ability

Add it to `app/hands/tools.js`. Give it a plain description, a strict list of inputs, and an honest risk level: 0 does it, 1 asks first, 2 always asks. Anything that sends, spends, deletes or cannot be undone is never 0. The levels count even with full control, where the owner has chosen that nothing asks: they decide what is written into the log. A question that only waits for a yes goes through `core.agree`, a question of taste through `core.offer`.

By contributing you agree that your work is released under the MIT licence.
