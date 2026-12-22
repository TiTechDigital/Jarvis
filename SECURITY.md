# Security

Jarvis can control a computer, so security reports matter here.

**Report a problem privately** through the repository's Security tab, "Report a vulnerability". Please do not open a public issue for it.

What protects you today:

- Risky steps (sending, deleting, installing, running commands) wait for a yes. Buying, shutting down and destructive commands ask even in "Free hand" mode.
- He refuses to type into password boxes, to type card numbers, and to open files known to hold keys or passwords.
- The connected AI reaches his tools through a door on `127.0.0.1` with a random key that changes on every start. Requests from web pages are refused.
- Downloads are checked against fixed fingerprints before they are used.
- Text on screen, in files and on web pages is treated as information, not as orders. No assistant is immune to being tricked this way, so keep "Ask first" on when you work with untrusted content.

What to know:

- Your words, and any window text or screen pictures he needs, go to the AI you connected.
- History is saved as plain text notes. Do not tell him secrets.
- On Arch, the package lets programs you run use a virtual mouse and keyboard (`/dev/uinput`). Wayland control needs it.
