# Changelog

Versions follow [semantic versioning](https://semver.org): new features raise the middle number, fixes raise the last one.

## 1.0.0 (2026-12-30)
First full release: everything added since 0.5.2, listed below, plus these fixes.
- Fixed: after **Stop after** finished, the break, plan and daily limit cards didn't show until you clicked Auto or reloaded.
- Fixed: the floating window could jump to a preview or another post. It now moves along only on Shorts and Reels.
- Fixed: swiping on during the pause at the end of a clip could start the old clip again off screen.

## 0.10.1 (2026-12-30)
- The Chrome Web Store build no longer includes volume boost, sound choices or the floating player, to keep it to one purpose. The GitHub version keeps them all.

## 0.10.0 (2026-12-30)
- Volume, Sound and Float now work on any website, such as Google Meet. On other sites they change only the tab you're on. Chrome asks for access to tab sound the first time you boost one. A boost lasts until you close the tab or set it back to 100%.
- Not in the Chrome Web Store build, which keeps to the three sites.
- Fixed: the Auto shortcut never worked, because Chrome doesn't allow Alt+Shift+A. It is now Alt+Shift+K. Float is Alt+Shift+F, also because Chrome refuses Alt+Shift+P.
- The popup shows the shortcuts Chrome has really set.
- Needs Chrome 116 or newer.

## 0.9.0 (2026-12-29)
- Daily limit for Shorts and Reels. At the limit a card offers **Close this tab**, or 5 more minutes after a 60 second wait. Lowering the limit works at once; raising it or turning it off starts the next day. Off by default.
- **Ask how many I'll watch:** asks once when you start watching, then gives you a break at that number. Ignoring the question means no plan. Off by default.
- Leaving at a break no longer makes the next wait longer. Only **Keep watching** does. The history page shows how often you left.
- Clips that left early: the Sponsored clips page lists the last five clips that moved on before the end, and why. A short message shows when a sponsored clip is moved past.
- Fixed: a break showing in two windows now closes in both, and counts once.
- Break settings moved to a new **Breaks and limits** page in the popup.

## 0.8.0 (2026-12-29)
- Volume boost from 100% to 600%, with a limiter that softens distortion. It goes back to 100% when Chrome restarts.
- Sound choices: normal, clearer voices or more bass.
- No new permissions.

## 0.7.0 (2026-12-29)
- Floating player: a **Float** button on Shorts and Reels, or Alt+Shift+P on any video on the three sites.
- While a video floats, the window follows to the next clip and auto-next keeps going in the background (confirmed on YouTube Shorts; not yet on Instagram and Facebook). Breaks still apply.
- Fixed: button labels were invisible on YouTube's light Shorts page.

## 0.6.0 (2026-12-29)
- Watch history: clips and time per site, today and for the last 7 days. Kept on this device only.
- Breaks: after the number of clips or minutes you choose, a full-screen card shows what you've watched, with **Close this tab** and **Keep watching** after a short wait. Off by default.
- The popup has sub-pages for history, YouTube videos and sponsored clips.

## 0.5.3 (2026-12-29)
- New popup and Options page in the style of Chrome's main menu, in light and dark.
- Choose how long to wait before moving past a sponsored clip: 1 to 5 seconds, or random under 5.
- Fixed: "Stop after N videos" played one extra clip.
- Fixed: an open Options tab could overwrite newer changes made on the video.

Earlier versions: see the [releases page](https://github.com/riyajkm/keep-rolling/releases).
