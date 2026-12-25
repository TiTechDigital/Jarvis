**Arch Linux:** download the `.pkg.tar.zst` file, then `sudo pacman -U` it.
**Windows 10 and 11:** download and open the `.exe`. Windows will warn you because it is not signed: choose "More info", then "Run anyway".

On first start he downloads his voice and hearing once, about 550 MB with Mike or 840 MB with Heart, and then you sign in to Claude or ChatGPT.

The program is now called **TiJarvis**. The one you talk to is still Jarvis: say "Jarvis", as before. An update keeps your name, settings, voices and notes.

## New in 2.0.3

- **Administrator rights on Arch Linux.** With full control he can now install programs and change the system by himself there too, as on Windows. Switch it on in Settings, Control. Your computer asks for your password in a window of its own, one time whenever he starts. He never sees it, and it is saved nowhere. When he closes, or when you switch it off, the rights are gone.
- **Never ask for the password on this computer.** A second switch, off until you want it. You type the password one last time, and from then on he has the rights whenever he starts. It is less safe: any program that runs under your name could then become administrator too, without asking you. Switch it off, take his rights back, or remove TiJarvis, and it is gone.
- **Updates without the password.** While he has these rights on Arch, his own updates do not ask for it again.
- A program that is being installed is never broken off half way, also when he closes in the middle.
- Hyprland, Sway and other small desktops need a program that shows the window for passwords, for example `hyprpolkitagent`. If there is none, he tells you.
- **Italian and Albanian, set right.** The names of the things his eyes see, who agreed at a meeting, and the look of a mission are in your language now, and he leaves a text alone that is in your language already.
- On Windows only these texts change with this version.

## New in 2.0.2

- **Mike, a new and much quicker voice.** He is the male voice we recommend now, and the standard on a new computer. In our test you heard the beginning of a normal sentence after 0.2 seconds, with Robert after 0.7. He is also a small download, 63 MB. Heart stays the female voice we recommend, and Robert and all the others are still there.
- **Your voice stays until you change it.** After the update he shows you Mike once. Press "Try it", say "use the voice Mike", or choose him in Settings, Voice and hearing.
- **Change the voice by its name.** "Use the voice Heart." "Change your voice to Robert." This works while he speaks English.
- Mike speaks English. In Italian and Albanian nothing changes.
- **Windows names with letters like ë or ò.** With such a user name, Heart and the other older voices ended as soon as they were loaded, so he stayed silent. They work now.

## New in 2.0.1

- **Your phone works without a server of your own.** The address of the meeting point is built in now: https://meet.tijarvis.titechdigital.it. Choose a PIN, press "Show the code" and scan it. Nobody needs an account. You find it in Settings, "Your phone", now second from the top. If you run a server of your own, your address stays; leave the field empty to use the built-in one. [What the server sees, and what it does not](https://meet.tijarvis.titechdigital.it/seen.html)
- **You find Agon and Dardan.** The list of voices only showed those of the language he was speaking, so nobody who spoke English with him saw the Albanian ones. Now the best voices of the other languages stand below it. You hear each of them at once, and one button changes the voice and the language together.
- **"You:" in your language.** The word in front of your sentence was still English in Italian and Albanian, here and on the phone.

## New in 2.0.0

- **He speaks Italian and Albanian.** He answers, shows every page and understands the commands in both. Say "speak Italian", "speak Albanian" or "speak English", or choose it in Settings, Voice and hearing. On a new computer he starts in the language of the system. Italian loads his voices once, Albanian the voices Agon and Dardan, made for Albanian, and a hearing of its own (590 MB). His Albanian hearing is young: he knows some 560 everyday commands by their sound, but in long free sentences words still come out wrong. We translated everything ourselves, so tell us where a sentence sounds wrong.
- **He comes with you on your phone.** See this computer on your phone, touch it, type on it and talk to him as if you sat in front of it. The phone needs no app: it scans a code and opens a page. You enter your PIN each time, and while a phone is connected a sign stays on the computer. Picture, sound and touches are encrypted. You need a small server of your own where the two find each other; how to set it up is in the folder "meet" of the project.
- **He reads and answers your mails.** "Read me my mails." "Answer Marco that I am coming at five." He uses Gmail or Outlook in your own browser, where you are signed in, and never sees your password. He reads every answer to you, and sends it only after your yes, also when he has full control.
- **Night shift.** "Tonight, build a website for my shop." He asks what he needs to know while you are still there, works without a sound, and stops at the hour you set. What needs a yes waits for you. In the morning he tells you what is done and what is not.
- **Meeting notes.** "Take notes of this meeting." He first asks everybody for their yes, and writes only what those people say. In the end you get the decisions, who does what until when, and the open questions. The sound is never saved, and everybody can have their words taken out again.
- **Your home.** Lights, scenes and heating with Philips Hue and Home Assistant, and televisions from LG and Samsung. "Turn on the lights in the kitchen." "Make it warmer." "Turn the TV down." He talks to them in your own network, without a cloud. Doors, locks, garages and alarms always wait for your yes, also with full control.

## New in 1.9.0

- **Watch me once.** Say "watch me", do a job one time as you always do, for example saving an invoice and putting it in its folder, and say "done". He writes down the steps, you look over them and give them a name, and from then on "do the invoice" is enough. For each step you choose if he takes the newest file or always the same one, and if he writes the same text or asks you. He finds buttons by their name, waits until the right program is there, and stops and tells you when something is different from the day you showed him. While he watches he notes clicks, the finished text of a field, shortcuts and files that move. He never notes single letters, and at a password he only notes that it is your turn. On Linux this needs X11: Wayland does not tell any program where you click.
- **He speaks first, about a few things.** "Rain starts in about 20 minutes." "Your meeting is in 10 minutes. Should I open it?" "Your download is finished. Should I open it?" And when the battery runs low. During games, films on the whole screen and calls he says nothing, and tells you afterwards what still matters. You choose each of them in Settings, What he says first, or say "Stop telling me about downloads" or "Don't speak first".
- **Continue where I stopped.** He opens the programs, files and web pages you had last time and tells you what you were working on. For that he has to remember what you have open, so he asks you first. It stays on your computer, for a week at most, without private windows, passwords and bank pages, and it is deleted when you switch it off.
- **All Jarvises learn together, if you say yes.** When a shortcut works in a program, when he finds out how something opens, or when Claude solves an error, he notes it in one short line. If you allow it, this line helps every other Jarvis, and theirs help you. He asks everybody once, at the start, with two buttons. No voice, no full control and no auto accept can answer for you.
- **Nothing about you can be in it.** The lines are written in a small language that knows well-known programs, buttons, keys and common errors, and no other words. Names, files, addresses and sentences cannot be said in it. There is no account, and nobody can tell which lines come from the same computer.
- **You see every line, and you can take it back.** Settings, Learning together, shows them as they are sent. Say "stop sharing", and they are deleted on the server too. If you say no, he works the same and still gets what the others found out.
- **He gets better at coding orders.** What Claude often guessed wrong in the same kind of job, he now asks you first.
- **His colours follow the sky outside.** Golden in the morning, blue at noon, red at sunset, stars at night, at the real times for your city. When it rains, rain falls through his light. Snow, fog, clouds and storms have their own look, cold days are bluer and hot days golden. The colours change slowly, and his words always stay easy to read. Tell him your city, or switch it off in Settings, You and notes. Ask him "Why these colours?" The weather comes from Open-Meteo.com, asked every ten minutes while his window is open. It gets the place of your city, and nothing else he knows about you.

## New in 1.8.0

- **He shows you what is new.** The first time you open him after an update he shows the new things, one after the other, and tells you what each one does. "Try it" starts it right there, and afterwards he goes on with the rest. You can skip one or all of them. When you jumped over versions he shows the best of all of them, and he leaves out what you already use. Say "What's new?" to see it again, or open it in Settings, Control. It also comes when you installed the update by hand.
- **He keeps hearing you.** After a while he went back to your last message and gave no answer. There were several reasons, and all are repaired: a long sentence without a pause was thrown away, a question you had cut off was still sent so that every later answer came one too late, and what you said while he was thinking was ignored. When the microphone or the line to Claude breaks, he now gets it back by himself.
- **He sees the whole screen and reaches all of it.** Every button, open menus, the taskbar, the desktop, several screens, and words that are only drawn, which he reads out of the picture on your own computer. He clicks, double clicks, holds, hovers, scrolls sideways and drags. After every click he looks if something happened, and tries another way if not. "Drag report.pdf into Documents." "Hover over the File menu."
- **He had a course in using a computer.** He knows 60 pages of the settings, the shortcuts, and how about 40 usual jobs are done: connecting headphones, a second screen, printers, no sound, a full disk, a frozen program, Word, Excel, chats and more. "Open Bluetooth settings", "Turn on dark mode" or "Take a screenshot" he does at once, without Claude. For bigger jobs Claude gets the right page of the course. Before he turns off Wi-Fi or Bluetooth he asks. Ask him "What do you know about using the computer?"
- **Full control, if you want it.** Off at first. Say "you have full control", or choose it in Settings, Control, and he asks nothing any more: he sends, deletes, buys, installs and shuts down at once, and says yes to everything Claude needs. It takes one clear yes from you, no AI can switch it on, and you see each step. "Ask me again" ends it. On Windows you can add administrator rights: Windows asks you one time whenever he starts, and after that he installs programs by himself. Think about it first: nobody stops a mistake in time any more, and a web page or a mail can try to trick him. Teach him your voice before you use it.
- **No long stops after a full stop.** On a small or busy computer he went quiet for up to one and a half seconds between two sentences, because his voice took more processor cores than it could use. He now starts to speak about twice as fast, goes on without a gap, and needs less than half the processor for his voice.
- **He fits your computer.** He looks at the processor, the memory and the graphics card, tries what is fastest, and sets himself up for it. Say "Look at this computer", or open Settings, This computer. There you also see what he uses right now, which other programs are busy, and how long you wait for an answer. You choose if less processor or the best sound matters more. He changes only his own settings.
- **Claude and ChatGPT know who is talking.** They only ever got your words, so he said he could not tell if it was you. Now the result of the voice check goes along with every sentence, never the voice itself. Ask "Can you verify my voice?" and he says what the check found.
- **Lighter on computers without a graphics card.** The screen where he learns your voice used far too much of the processor, and he no longer draws himself behind the settings.

## New in 1.7.0

- **Missions.** Say something big once: "Build a website for my pizza shop." He makes a plan, asks what he has to know, and after your yes Claude builds it step by step. After each step he opens the result himself and looks for mistakes, and lets Claude repair them. You see all of it on a screen of its own, and can pause it, skip a step or add something. When a mission has used about 500 thousand tokens he asks before he goes on; you can change that.
- **Plans he uses again.** A plan that worked is kept. The next website starts from it, without paying for the planning again.
- **Better orders for Claude.** He writes down for Claude what it is for, how it should look and when it is done, asks at most one question when something important is missing, and remembers what you had to correct.
- **"Undo that."** He takes back files he moved, renamed, replaced or put in the bin, sound and brightness, timers and wake-ups, what he remembered, and what Claude changed in a project. The old state stays on your computer for seven days. Messages that were sent cannot be taken back.
- **He knows your voice.** Read him five sentences, and from then on only you can say yes or give orders. Guests may ask questions, play music and use the timer. It needs one download of 40 MB, and your voice stays on your computer. It is no lock: a good recording of you could still fool him.
- **Skills from others.** A skill is a guide that shows him and Claude how to do something well. Give him a link from GitHub, a folder or a file. He looks through it and shows you what is inside and what looks suspicious, and he uses it only after your click. If a file of it changes later, it is off until you have looked again.
- **Claude's coding can no longer change his own folder**, where his memory, your settings and the skills are.

## New in 1.6.0

- **He wakes up by himself.** "Wake me up at 7." "Wake up at 3 at night and run the backup script." "Every day at 8 open Gmail." He gets the computer out of sleep, does it, and lets it sleep again when nobody is there. An alarm rings until you answer, and "five more minutes" works. Everything is in Settings, Wake-ups. A computer that is shut down completely cannot be woken.
- **Scripts from Claude.** When Claude writes a script that should run at a set time, he takes it over: he shows it to you, asks once, and runs it from then on. When somebody changes the script, he asks again. You can also put scripts into his folder "Wake-ups" yourself.
- **Auto accept.** Say "auto accept", or switch it on in Settings, Control, and Claude's questions while coding are answered with yes, PowerShell too. He shows you each one. Before something is deleted, published or shut down he still asks. "Stop auto accept" switches it off.
- **Much lighter on your computer.** The two small bars in his window made it redraw itself all day, and at every start he made his ready phrases anew. Both are gone. He also reads along less while you talk, so your sentence is read sooner.
- **A lighter hearing.** Settings, Voice and hearing: it reads about twice as fast and needs a quarter of the memory, but knows only English. On a slow computer he offers it by himself, once.

## New in 1.5.0

- **He updates himself.** When a new version is there he asks you. Say yes, and he downloads it, checks that the file is the real one, installs it and comes back. You can also say "update yourself", or switch it off in Settings, Control. This version you still install by hand, once.
- **He keeps his memory, always.** An update never touches it. Now he also makes a copy of it every day and before every update, and repairs a broken file from that copy.
- **A real morning.** The first time you use the computer in the morning he tells you the time, the weather, your meetings and your unread mails, and asks if he should play your music. You choose what he tells in Settings, Morning.
- **He makes room for you.** When he offers something and you ask for something else, he simply does that.

## New in 1.4.0

- **Your hand really moves the mouse now.** On many computers the pointer stood still or jumped once and stopped. He also finds your hand about twice as fast, and the pointer glides.
- **He no longer interrupts himself.** He heard his own voice from the speakers and stopped in the middle, or turned himself down. He also hears you when you say "TiJarvis".
- **He stays where you are.** "Open Spotify on the web player", then "play a song": it plays there, and not in the app.
- **Faster, without "let me see".** Playing, clicking and typing are one step now, mostly without waiting for the AI. He just does it, and tells you when something did not work.
- **No more grey box**, and his window steps aside once and stays away while he works.
- **Lessons.** He asks Claude or ChatGPT how things are done on a computer or in code, and writes it into his notebook: "Learn from Claude how to use Excel", or Settings, Lessons. When something did not work he asks by himself, up to three times a day. You can switch that off there.
- **The short intro of the day is back.** The small round Jarvis was quicker than the big window and used it up, so you never saw it.
- **"Jarvis, open Spotify"** was sometimes heard as "Jarvis opened Spotify", and nothing happened. Now he opens it.
- **Lighter on your computer.** The small round Jarvis and the big animation used far too much of the processor on computers without a strong graphics card.

## New in 1.3.0

- **He can see you, if you want.** Face detection, body tracking, movement, gestures, objects, and your hand as the mouse. He asks for each one, and you can skip any and switch it on later in Settings. The picture stays on your computer and is never saved.
- **TiTech Man.** A 3D suit that is built in front of you and then closes around you in the picture.
- **He keeps a notebook.** While Claude codes or ChatGPT works through a task, he writes down how it was done and uses it next time.
- **He trains on your words** when you are away, on your computer, and keeps the result only if he got better.
- **You see that he hears you.** A small round Jarvis stays on the screen when you leave his window. On Wayland the icon near the clock shows it.
- **A new logo.**

Switching on all of his eyes downloads about 23 MB, once.

## New in 1.2.0

- **A brain of his own.** A small neural network on your computer understands simple requests by meaning and does them at once, without the internet. What it is not sure about goes to Claude or ChatGPT as before. English only for now.
- **He learns.** "When I say movie night, open Netflix and set the volume to 40." "No, I meant Chrome." Settings shows everything he learned, and you can delete any of it.
- **Human voices.** Nineteen to choose from. We recommend Mike or Heart. Numbers, dates and prices are read properly.
- **A new look**, a new set-up, and an intro where he wakes up.

## New in 1.1.1

- **You can interrupt him.** Talk over him and he goes quiet, listens and does the new thing. "Mm-hm" and his own voice from your speakers do not stop him.
- **He hears his name far more often**, also with an accent or in a noisy room. You can teach him how you say it, and give him names and words he should know.
- **He answers sooner.** He starts reading while you finish, keeps the AI warmed up, and speaks from the first phrase.
- **No more lost answers.** After you interrupted him, the next question could vanish. That is fixed.
- **Pauses are fine.** Stop in the middle of a sentence and go on; it counts as one request.
- **You can see what he heard**, live, including when he heard you but not his name, or when the microphone is too quiet.
- "Quick" or "Smart" thinking in Settings, or say "be smarter" and "be faster".

Coming from the private 1.0.0, there is also a **safety fix**: he could send a typed message without asking first when the step was worded "sends" rather than "send". Please update.

**Please report how it goes.** Arch on X11 is the best tested. Wayland control and the Windows version need more people trying them on real computers.
