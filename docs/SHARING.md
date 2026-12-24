# Learning together

From version 1.9.0 TiJarvis can share what works, so that every Jarvis gets better. He asks you once. As long as you have not pressed **Yes, share**, nothing is sent.

## What is sent

Lines in a small closed language, and with each line a number and two counts. For example:

| Line | What it means |
| --- | --- |
| `way/windows/spotify/search/ctrl+k` | In Spotify on Windows, Ctrl+K gets you to the search |
| `open/windows/netflix/web` | Netflix on Windows opens in the browser |
| `fix/npm/port-busy/free-port` | npm says the port is busy: ending the program that used it solved that |
| `ask/website/colours` | The colours of a website were guessed wrong, so ask about them first |

A complete message looks like this:

```json
{"lessons": [["way/windows/spotify/search/ctrl+k", "v0Jp2mQx7cTnR4sLw8YbKA", 4, 0]]}
```

The line, its number, how often it worked, how often it did not. Nothing else is in it. The complete list of words is in [`tongue.js`](../app/mind/tongue.js): well-known programs, words on buttons, key combinations, common coding errors. What is not on the list cannot be sent. The program checks that, then the server, then the database.

Programs that could say something about a person are not on the list: banks, health, dating, religion, politics, gambling, and programs of a single company.

## What is never sent

Your name, mails, files, passwords, contacts, calendar, voice, camera, pictures of your screen, what you say and what he answers. The answers of Claude and ChatGPT are not shared either. Neither are your own phrases, notes and habits.

## Who can tell that it is from you

- There is no account, no name and no number for your computer. Every line has a number of its own, made from a secret that stays on your computer. Two lines from the same computer cannot be recognised as such in the database.
- For the connection, your internet address reaches the server, as with every web page. Our server counts with it in memory, so nobody can flood it, and does not store it.
- The database keeps the day, not the time.

## What happens with it

Others get a line only when it worked on at least three computers, on more than one day, and went wrong rarely. They get it as a hint. A line cannot start anything.

The lines are kept in a database in Frankfurt, Germany (EU), encrypted on the way and in storage. A line that nobody has confirmed for a year is deleted. We do not look through them; we only look at numbers, such as how many lessons there are.

## Changing your mind

- In the settings under **Learning together**: stop, and everything that came from your computer is deleted on the server. You can also delete single lines. Saying “stop sharing” does the same.
- When the server cannot be reached, he deletes it as soon as he can.
- Only your computer knows the numbers that belong to your lines. If you want them deleted, do it before you remove TiJarvis together with his memory. After that nobody can find them any more, and they go after a year.
- If you say no, he works the same and still gets what the others found out. You can switch that off too.

TiTech is responsible for this. Questions and problems: the repository's Security tab, "Report a vulnerability", or an issue.

The server is in [`learn/`](../learn).
