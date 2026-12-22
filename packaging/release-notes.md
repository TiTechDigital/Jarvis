The first public release.

**Arch Linux:** download the `.pkg.tar.zst` file, then `sudo pacman -U` it.
**Windows 10 and 11:** download and open the `.exe`. Windows will warn you because it is not signed: choose "More info", then "Run anyway".

On first start he downloads his voice and hearing once, about 840 MB, and then you sign in to Claude or ChatGPT.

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
