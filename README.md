<p align="center"><img src="app/assets/icon.png" width="96" alt=""></p>
<h1 align="center">TiJarvis</h1>
<p align="center">Meet Jarvis. Say his name and he runs your computer.<br>A voice assistant for Windows and Arch Linux that thinks with the Claude or ChatGPT plan you already pay for.</p>

<p align="center"><img src="docs/demo.webp" width="880" alt="Demo: Jarvis opens Spotify, files a PDF and asks before emptying a folder. Then TiTech Man, a 3D suit, is built plate by plate"></p>

> "Jarvis, find the PDF I downloaded yesterday and open it."
>
> "Jarvis, look at my screen. What does this error mean?"
>
> "Jarvis, build me a website for my shop." "Undo that."

## Why another assistant

- **No API bill.** He works through the official Claude Code and Codex programs, signed in with your own Claude or ChatGPT plan. Your plan's usual limits apply.
- **He does things.** He opens apps, clicks, types, moves windows, sorts files and reads what is on screen.
- **He knows how to use a computer.** He sees every button, menu and word on the screen, also the ones that are only drawn, and reaches them with the mouse: click, double click, hold, drag, scroll. After a click he looks if something happened. He has had a course: 60 pages of the settings, the shortcuts, and how about 40 usual jobs are done on Windows and on Linux. Simple steps he does without Claude.
- **He listens on your computer.** Hearing and speaking run locally. No recording leaves your machine.
- **You can interrupt him.** Start talking and he stops, listens and does the new thing.
- **He asks first.** Sending, deleting, installing and buying wait for your yes. If the questions while coding are too many, say "auto accept": then only deleting, publishing and the like still ask. With "you have full control" he asks nothing at all, until you say "ask me again". Administrator rights are a second switch: Windows asks for your Yes, Linux for your password, once whenever he starts, in a window of the system that he cannot read. On Linux a third switch spares you the password, which is less safe: then any program under your name could become administrator. A red Stop button ends everything at once.
- **He remembers in plain notes.** History and memory are Markdown files. If you use Obsidian, they go into your vault.
- **He has a small brain of his own.** A neural network on your computer understands simple requests at once, however you say them, without the internet and without using your plan. [How it is made](training/README.md).
- **You see that he hears you.** Leave his window and a small round Jarvis stays in the corner. Its ring moves with every sound he hears, and a bubble shows your words and his answer. Click it to open him, drag it anywhere, or switch it off in the settings. It hides during full-screen films and games until you call him. On Wayland programs may not place their own windows; there the icon near the clock turns blue when he listens and grey when he cannot hear you.
- **He can see you.** If you like, he uses your webcam: face detection, body tracking, movement, gestures and objects, and your hand as the mouse. He asks for each one, shows you how it is switched on, and you can skip any of them. While you decide, TiTech Man stands on the screen, a suit of 291 plates; say yes and it is built in front of you, then closes around you in the picture. Everything happens on your computer. No picture is saved or sent.
- **He learns.** Tell him "when I say movie night, open Netflix and set the volume to 40". He also remembers how simple requests were solved, and does them himself next time. Settings shows all of it, and you can delete any of it.
- **He keeps a notebook.** While Claude codes or ChatGPT works through a task, he writes down how it was done: the steps, what went wrong and what solved it, how the project starts, and what you thought of it. Next time Claude and ChatGPT get the fitting notes first, and "start my shop project" works without either of them. The notes are plain Markdown in the folder `Know-how`, next to his other notes. Delete a page and he has forgotten it.
- **He runs missions.** For something bigger he makes a plan first and shows it to you. Claude builds it step by step, and after each step he opens the result himself, looks for missing files, errors and dead links, and has them repaired. You watch it on a screen of its own and can pause, skip or add something. A plan that worked is used again for the next job like it.
- **He can take things back.** Say "undo that" for files he moved, replaced or put in the bin, for sound, timers and memory, and for what Claude changed in a project. The old state stays on your computer for seven days.
- **He knows your voice.** Teach him once with five sentences, and only you can give orders and say yes. Guests can ask questions, play music and use the timer. This is a convenience and no lock: a good recording could fool him.
- **He takes skills from others.** Skills are guides in the open SKILL.md format, for example from [anthropics/skills](https://github.com/anthropics/skills). He looks through every file, shows you what is inside and what looks suspicious, and uses it only after your click.
- **He learns a job by watching.** Say "watch me", do it one time, and say "done". He writes down the steps, you look over them, and next time you say "do the invoice". He looks for buttons by their name, and stops and tells you when something is different. He never notes a password. On Linux this needs X11.
- **He speaks first about a few things.** Rain on its way, a meeting that begins, a long download that is finished, a low battery. During games, films on the whole screen and calls he is quiet. You choose each one.
- **He continues where you stopped.** If you allow it, he remembers which programs, files and pages you have open, on your computer and for a week at most, and opens them again when you ask.
- **All Jarvises learn together.** If you say yes, what works on your computer helps every Jarvis, and the other way round: a shortcut, a way to open something, the cure for an error. Only short lines in a closed language, with no words for anything about you. You see each one and can take it back. [What is sent](docs/SHARING.md).
- **He takes lessons.** He asks Claude or ChatGPT how something is done on a computer or in code, up to five questions, and writes what he learned into the notebook. Ask for one, or let him ask by himself after something did not work, up to three times a day. You can read along in the settings, stop a lesson, or switch it off. It uses the plan of the AI you connected.
- **His colours follow the sky outside.** The sun over your city, clouds, rain, snow, fog and storms, and how warm it is. The sun he works out by himself, the weather comes from [Open-Meteo.com](https://open-meteo.com) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) every ten minutes. You can switch it off, then the colours follow the clock.
- **He starts the day with you.** The first time you use the computer in the morning he tells you the time, the weather, your meetings and how many mails are unread, and offers to play your music. Meetings come from the private link of your calendar, the number of mails from the Gmail page in your own browser. You choose all of it in Settings, Morning.
- **He wakes up by himself.** Tell him a time, and he gets the computer out of sleep, rings for you, does something, or runs a script, and lets it sleep again when nobody is there. Claude can write such a script and hand it to him. He shows it to you and asks once; if it is changed later, he asks again. Windows uses its Task Scheduler for this and Linux a systemd timer, both without administrator rights. A computer that is shut down completely cannot be woken.
- **He speaks English, Italian and Albanian.** Hearing, voice, commands and every page. Say "speak Italian" and he changes over at once. In Albanian he knows the everyday commands by their sound; in long free sentences his hearing still gets words wrong.
- **He reads and answers your mails.** In your own browser, with Gmail or Outlook, so he never sees a password. He reads each answer to you before it goes out, and sends it only after your yes.
- **He works at night.** Give him a job in the evening. He asks what he needs to know while you are there, works quietly while you sleep, leaves everything that needs a yes, and tells you in the morning.
- **He writes the notes of a meeting.** He asks everybody for their yes first, writes who said what, and makes a summary with the decisions and who does what. The sound is never saved.
- **He reaches your home.** Lights, scenes and heating through Philips Hue and Home Assistant, and televisions from LG and Samsung, all inside your own network. Doors, locks and alarms always wait for your yes.
- **You can take him with you.** See this computer on your phone, from anywhere, touch it, type on it, and talk to him as if you sat in front of it. The phone needs no app: it scans a code and opens a page. Picture and sound go encrypted from the computer to the phone. The two find each other on a small server that is built in, without an account ([what it sees](https://meet.tijarvis.titechdigital.it/seen.html)). You can also [run your own](meet/README.md). The computer has to be on and awake.
- **He keeps himself new.** When there is a new version he asks you. Say yes, and he downloads it, checks it against the fingerprint on the release page, installs it and comes back with everything he knows. He copies his memory every day and before every update, and repairs a broken file from that copy. The first time you open him after an update he shows you what is new, one thing after the other, and starts it with you when you want to try it.
- **He trains on your words.** When you are away he practises on what you said, on your computer. He then tests himself on sentences of yours he had not practised, and keeps the result only if he got better without new mistakes.

## Install

Get the latest files from **[Releases](https://github.com/TiTechDigital/Jarvis/releases/latest)**.

**Arch Linux**

```sh
sudo pacman -U jarvis-*-x86_64.pkg.tar.zst
```

To let him see your screen on Wayland, add one of these: `grim` (Hyprland, Sway), `spectacle` (KDE) or `gnome-screenshot` (GNOME). Restart once so he may use the virtual mouse and keyboard.

**Windows 10 and 11**

Open the installer. It is not signed, so Windows shows a warning: choose "More info", then "Run anyway".

**First start:** he asks your name. You choose one of nineteen voices (we recommend Mike or Heart), and his voice and hearing download once (about 550 MB with Mike, 840 MB with Heart) while you carry on. Then you press Connect next to Claude or ChatGPT and sign in on their own page. One is enough. You need a paid Claude plan (Pro or higher) or a ChatGPT plan. Once his voice and hearing are there, he wakes up and greets you by name.

## What to say

| You want | Say |
| --- | --- |
| Open something | "Open Spotify", "Search for lo-fi on YouTube" |
| Sound and music | "Volume 30", "Next song", "Pause", "Open Spotify on the web player", then "Play Blinding Lights" |
| Files | "Put my holiday photos in a new folder" |
| Mouse and typing | "Click send", "Hover over the File menu", "Drag report.pdf into Documents", "Write hello in the search field", "Scroll down" |
| Settings and shortcuts | "Open Bluetooth settings", "Turn on dark mode", "Take a screenshot", "Make a new desktop", "What do you know about using the computer?" |
| Inside a program | "Reply to this email that I will be there on Friday" |
| Seeing | "What is wrong on my screen?", "Look through the camera" |
| His eyes | "Open your eyes", "What do you see?", "What am I holding?", "Watch the room", "Close your eyes" |
| Switching on an ability | "Implement face detection", "Use my hand as the mouse", "Turn off gesture recognition" |
| Coding | "Build me a landing page", then "make it darker" |
| Something bigger | "Build a website for my pizza shop", "How is the mission going?", "Pause the mission", "Add to the mission: a page with pictures" |
| Taking it back | "Undo that", "Undo the last two things", "Undo what Claude changed in my shop" |
| Your voice | "Learn my voice", "Listen to everybody", "Listen only to me" |
| Skills | "Which skills do you have?", "Add the skill from my clipboard", "Turn off the pptx skill" |
| Teaching him | "When I say work mode, open Obsidian and mute the sound" |
| Correcting him | "No, I meant Firefox" |
| Memory | "Remember that the launch is in March" |
| Your projects | "Start my shop project", "Test the shop project", "How did Claude build my shop?" |
| Lessons | "Learn from Claude how to use Excel", "Go study", "Stop studying" |
| Learning | "Learning mode off", "Train yourself", "What did you learn about coding?" |
| Your day | "Good morning, Jarvis", "What does my day look like?" |
| Waking up | "Wake me up at 7", "Wake up at 3 at night and run the backup script", "Every day at 8 open Gmail", "Which alarms are set?" |
| Fewer questions | "Auto accept", "Stop auto accept" |
| No questions at all | "You have full control", "Ask me again" |
| This computer | "Look at this computer", "How much processor do you use?" |
| New versions | "Is there a new version?", "Update yourself", "What's new?" |
| A job you show him | "Watch me", "Done", "Do the invoice", "Which jobs do you know?" |
| What he says first | "Stop telling me about downloads", "Tell me when it starts to rain", "Don't speak first" |
| Yesterday's work | "Continue where I stopped", "What was I working on?" |
| Learning together | "Share what you learn", "What do you share?", "Stop sharing" |
| Changing your mind | Just talk over him: "No, open Firefox instead" |
| More thought, or more speed | "Be smarter", "Be faster" |
| Stop | "Jarvis, stop", the red button, or <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Backspace</kbd> |

<kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Space</kbd> makes him listen without his name. On Wayland, bind a key to `jarvis --listen`.

**If he misses his name**, open Settings and press "Teach him how I say his name". Names of people, places and projects he gets wrong can go into "Names and words he should know".

## How far along it is

This is young software. Honest status:

| | Works | Needs testers |
| --- | --- | --- |
| Arch, X11 | Voice, apps, mouse, keyboard, windows, files, screen | |
| Arch, Wayland | Windows and screen pictures on Sway | Mouse and keyboard, Hyprland, KDE, GNOME |
| Windows | Installer, voice and PC control, checked under Wine | The whole app on a real PC |
| Your phone | Arch with X11 and a phone browser, checked in one network and through a relay | Real iPhones and Android phones, Windows, Wayland (there the desktop asks at the computer before it shares the screen) |
| Claude, ChatGPT | Full chain, checked with stand-in servers | Daily use with real accounts |
| Muse | | Everything |

If you try one of the open boxes, [tell us how it went](https://github.com/TiTechDigital/Jarvis/issues/new/choose). That is the best way to help.

## Privacy

What you say is turned into text on your computer. Only sentences meant for him go to the AI you connected, along with window text or screen pictures when he needs them. When he takes a lesson by himself, his question names what did not work. Every few hours he asks GitHub whether there is a new version; you can switch that off. If you teach him your voice, he keeps a list of numbers that describe it, no recording, and it never leaves your computer. Skills are fetched from GitHub only when you give him a link. Your calendar link stays on your computer and is only used to read that calendar. The steps of a job you showed him, and what you had open last time if you allowed that, stay on your computer too. For the weather he sends the place of your city to Open-Meteo.com. He refuses to type passwords and card numbers. History and what he learned are stored as plain text, so do not tell him secrets. More in [SECURITY.md](SECURITY.md).

**Learning together.** He asks you once whether he may share what works, so every Jarvis gets better. Without your yes nothing is shared. What he shares are short lines like “Spotify on Windows: Ctrl+K for search”, in a closed language that has no words for names, files, addresses or sentences. You see every line in the settings, and saying no later deletes them on the server. What exactly is sent, where it goes and for how long: [docs/SHARING.md](docs/SHARING.md).

## Build it yourself

```sh
git clone https://github.com/TiTechDigital/Jarvis && cd Jarvis
packaging/build.sh        # both installers, or add: win / arch
```

Running from source, tests and a map of the code are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The code is [MIT](LICENSE). The ready-made installers include espeak-ng and are distributed under GPL 3.0; see [THIRD_PARTY.md](THIRD_PARTY.md).

TiJarvis is an independent project. It is not made or endorsed by Anthropic, OpenAI, Meta, Marvel or Disney.
