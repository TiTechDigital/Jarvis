The first public release.

**Arch Linux:** download the `.pkg.tar.zst` file, then `sudo pacman -U` it.
**Windows 10 and 11:** download and open the `.exe`. Windows will warn you because it is not signed: choose "More info", then "Run anyway".

On first start he downloads his voice and hearing once, about 840 MB, and then you sign in to Claude or ChatGPT.

Since the private 1.0.0:
- **Safety fix:** he could send a typed message without asking first when the step was worded "sends" rather than "send". Every form of the word now asks. If you have 1.0.0, please update.
- "Use my plans only" is now a switch in Settings.

**Please report how it goes.** Arch on X11 is the best tested. Wayland control and the Windows version need more people trying them on real computers.
