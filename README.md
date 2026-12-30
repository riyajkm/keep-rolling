# Keep Rolling

A small Chrome extension for hands-free short videos. When a YouTube Short, Instagram Reel or Facebook Reel ends, it moves to the next one. On YouTube it also clicks **Skip** as soon as an ad allows it.

It never blocks, mutes or speeds up ads. Ads play until YouTube shows the Skip button.

## Features

- **Auto-next** on YouTube Shorts, Instagram Reels and Facebook Reels. It holds on the last frame for the pause you choose, then moves on, so clips don't restart first.
- **Skip ads on YouTube** once the Skip button appears.
- **Keep Autoplay on** for regular YouTube videos, and answer YouTube's "Continue watching?" prompt.
- **Buttons on the video** in each site's own style: **Auto** (on/off) and **speed** (1x, 1.25x, 1.5x, 2x).
- **Move past sponsored clips** (off by default, one switch per site). When a Short or Reel shows the site's "Sponsored" label, it moves to the next clip after the wait you choose (1 to 5 seconds, or a random time under 5), which is the same as swiping past it yourself. A pill on the clip counts down ("Ad · next in 3"); click **Stay** to watch that ad instead. English labels only for now. *YouTube Shorts: confirmed on real sponsored Shorts (v0.5.1), including the countdown and **Stay**. Facebook and Instagram Reels: tested only with a "Sponsored" label added to the playing clip, not yet on a real ad, and Facebook is known to scramble its label, so they may miss some. If one is missed, please [open an issue](../../issues) with the site and a screenshot.*
- **Stop after N videos or M minutes.** It finishes the current clip and pauses; the Auto button shows **Done**. Click it to keep going.
- **Floating player:** **Float** on the video, or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>, keeps it on top of your other windows, using Chrome's own picture-in-picture. The window follows to the next clip. *Playing on while the tab is in the background is confirmed on YouTube Shorts; Instagram and Facebook are not confirmed yet.*
- **Volume boost:** 100% to 600%, plus **Clearer voices** and **More bass**. It resets to 100% when Chrome restarts. Very high volume can distort and can hurt your ears or speakers, so go up in steps. *Confirmed on YouTube; not yet on live Instagram and Facebook.*
- **On any website:** click Keep Rolling on another site, such as a Google Meet call, and **Volume**, **Sound** and **Float** work for that tab only. The first boost asks for access to tab sound; a boost lasts until you close the tab or set it back to 100%. Only one extension can use a tab's sound at a time, so set other volume extensions back to normal first. *Tested on a test page; not yet in a real Meet call or on Netflix.*
- The floating player, volume boost and sound choices are not in the Chrome Web Store version.
- **Take a break** every N clips or M minutes of Shorts and Reels (off by default). A full-screen card shows how much you've watched and offers **Close this tab**. **Keep watching** unlocks after 5 seconds, then 10, then 15 for later breaks that day if you keep watching. It counts clips you swipe to yourself too, across all three sites.
- **Daily limit** for Shorts and Reels (off by default). Past it, you can close the tab or wait 60 seconds for 5 more minutes. You can lower it any time, but raising it or turning it off starts tomorrow.
- **Ask how many I'll watch** (off by default): asks once when you start, and gives you a break at that number.
- **Clips that left early:** the Sponsored clips page shows the last five clips that moved on before the end, and why.
- **Watch history:** clips and time per site, for today and the last 7 days.
- **Keyboard shortcuts:** <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> turns Auto on/off, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> changes speed, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> floats the video. The popup shows the ones Chrome has set.
- It won't move on if you paused the video, are typing, or the tab is in the background (unless the video is floating).

## Install

1. Download `keep-rolling-vX.Y.Z.zip` from the [latest release](../../releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder.
4. Pin Keep Rolling to the toolbar. Click it to change settings, or right-click it and choose **Options**.

**Updating:** put the new files in the **same folder** as before, replacing the old ones. Then click reload on the Keep Rolling card at `chrome://extensions` and refresh your open tabs. If you load a new folder instead, Chrome adds a second copy with empty settings, and two copies running together can skip clips.

Works in Chrome 116 or newer and other Chromium browsers (Edge, Brave).

## Permissions

| Permission | Why |
|---|---|
| `storage` | Saves your settings and watch history in your browser. |
| `debugger` | YouTube ignores clicks sent by scripts, so Keep Rolling briefly attaches to the YouTube tab to send one real mouse click on **Skip** (or **Yes** on "Continue watching?"), then detaches. Chrome shows a "started debugging this browser" bar for a moment when this happens. |
| `activeTab`, `scripting` | Lets **Float** and the tab boost work on the page you're on, only after you click Keep Rolling or press its shortcut. |
| `offscreen` | An invisible page that plays the boosted tab's sound. |
| `tabCapture` (optional) | Needed to boost a tab on other websites. Chrome asks the first time, with the wording "Read and change all your data on all websites". Keep Rolling only passes the sound through to your speakers; it never records, stores or sends it. |
| Site access to youtube.com, instagram.com, facebook.com | To run on those pages only. |

## Privacy

Keep Rolling has no server, no analytics and no accounts. Nothing you watch or set leaves your browser. Watch history is only dates, sites, clip counts, times and breaks, kept for 30 days, plus the last five clips that left early (time, site and reason). It never includes links, titles or accounts, and you can clear it in the popup.

## When a site changes

YouTube, Instagram and Facebook change their pages often. Each site's selectors sit at the top of its file in `content/`. If something stops working, that's the first place to look. Issues and pull requests are welcome.

## Development

No build step. Edit the files, then click reload on the extension card at `chrome://extensions` and refresh the site's tab.

```
node --test tests/*.test.js
```

To publish a release, bump `version` in `manifest.json`, then push a matching tag (`git tag v0.4.0 && git push --tags`). The release workflow runs the tests and attaches the zip.

## Disclaimer

Not affiliated with or endorsed by YouTube, Google, Instagram, Facebook or Meta. Use it in line with each site's terms.

## License

[MIT](LICENSE)
