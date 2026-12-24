# Security

TiJarvis can control a computer, so security reports matter here.

**Report a problem privately** through the repository's Security tab, "Report a vulnerability". Please do not open a public issue for it.

What protects you today:

- Risky steps (sending, deleting, installing, running commands) wait for a yes. Buying, shutting down and destructive commands ask even in "Free hand" mode.
- He refuses to type into password boxes, to type card numbers, and to open files known to hold keys or passwords.
- The connected AI reaches his tools through a door on `127.0.0.1` with a random key that changes on every start. Requests from web pages are refused.
- Downloads are checked against fixed fingerprints before they are used.
- His eyes are off until you switch them on, ability by ability. The picture of the camera is worked on inside his window and is never saved or sent. The AI you connected only gets words, like "one person, a cup". (Separate from this: when you say "look through the camera", one picture does go to that AI, as before.) A small light on the round Jarvis shows when the camera is on, and it is off while the screen is locked.
- A thumb up is easily misread, so it only counts as a yes for two things that can be undone: putting files in the bin, and one look through the camera. Sending, buying, installing and everything else need your voice or a click.
- If you teach him your voice, only you can give orders and say yes; others get answers, music and the timer. It is a help against guests and the television, not a lock: a good recording or an imitation could pass.
- Skills from others are looked through before you see them: programs, links to other places, hidden text, orders to keep something from you, and commands that load, delete or spy. Only your click in the settings accepts one, and it is off again as soon as one of its files changes. The check cannot find everything, so read what you accept. A skill gives no new rights: whatever it asks for goes through the usual questions.
- Claude Code may not write into his own folder, so a coding job cannot change his settings, his memory or a skill.
- Phones are let in only if you switch it on. A phone has to scan a code at the computer (it works once and for five minutes) and enter your PIN; five wrong PINs remove it. Picture, sound and touches are encrypted between the two devices. While a phone is connected a sign stays on the screen, and one click ends it.
- Text on screen, in files and on web pages is treated as information, not as orders. No assistant is immune to being tricked this way, so keep "Ask first" on when you work with untrusted content.

What to know:

- A connected phone can do everything you can do at the computer. If you lose it, remove it in Settings, Your phone. After a broken connection it gets back in without the PIN for five minutes.
- The meeting point cannot read what phone and computer send each other, but it also gives the phone its page. Whoever runs it could change that page and take the PIN and the key. Run your own ([how](meet/README.md)) or use one of somebody you trust.
- Your words, and any window text or screen pictures he needs, go to the AI you connected.
- History is saved as plain text notes. Do not tell him secrets.
- On Arch, the package lets programs you run use a virtual mouse and keyboard (`/dev/uinput`). Wayland control needs it.
