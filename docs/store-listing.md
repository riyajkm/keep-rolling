# Chrome Web Store listing draft (v0.5.3, store build)

Package: `dist/keep-rolling-v0.5.3-store.zip` (built with `node scripts/build-store.mjs`; permissions: `storage` only, plus host access to youtube.com, instagram.com, facebook.com).

## Store listing

**Name:** Keep Rolling

**Summary (132 chars max):**
Hands-free Shorts and Reels: moves to the next YouTube Short, Instagram Reel or Facebook Reel when one ends.

**Category:** Productivity → Tools (alternative: Entertainment)

**Language:** English

**Description:**
Keep Rolling moves to the next clip when a YouTube Short, Instagram Reel or Facebook Reel ends, so you can watch without reaching for the mouse.

What it does:
• Next clip, automatically. It waits on the last frame for the pause you choose (0, 0.5, 1 or 2 seconds), then moves on, so clips don't restart first.
• Buttons on the video. Auto (on/off) and speed (1x, 1.25x, 1.5x, 2x), styled to match each site.
• Stop when you want. Stop after a number of videos or minutes. It finishes the current clip and pauses.
• Keyboard shortcuts. Alt+Shift+A turns Auto on/off, Alt+Shift+S changes speed.
• Keep Autoplay on for regular YouTube videos.
• Optional, off by default: move past clips labelled "Sponsored" after 1 to 5 seconds, or a random time under 5, the same as swiping past them yourself. A countdown shows on the clip, and Stay lets you watch it instead. Ads are never blocked, muted or sped up.

It won't move on if you paused the video, are typing, or the tab is in the background.

Privacy: no account, no server, no analytics. Settings are saved in your browser and nothing you watch leaves it.

Free and open source (MIT): https://github.com/riyajkm/keep-rolling

Not affiliated with or endorsed by YouTube, Google, Instagram, Facebook or Meta.

## Graphics (to make from the screen recordings)
- Icon 128×128: `icons/icon128.png` (already in the package).
- Screenshots, 1280×800, full bleed, 3 to 5:
  1. A YouTube Short with the Auto and speed buttons on the video.
  2. An Instagram Reel with the buttons.
  3. A Facebook Reel with the buttons.
  4. The settings popup.
  5. The "Done" state after stop-after.
- Small promo tile 440×280: icon + "Keep Rolling" + "Shorts & Reels, hands-free".

## Privacy practices tab
**Single purpose:**
Keep Rolling automatically moves to the next short video (YouTube Shorts, Instagram Reels, Facebook Reels) when the current one ends, with on-video controls for auto-next and playback speed.

**Permission justifications:**
- `storage`: Saves the user's settings (on/off switches, pause length, speed, stop-after limits) in chrome.storage.local. Nothing is sent anywhere.
- Host permissions (youtube.com, instagram.com, facebook.com): The content scripts run only on these sites to detect when the playing short video ends, move to the next one, and add the Auto and speed buttons to the video.

**Remote code:** No, I am not using remote code. All JavaScript is in the package.

**Data usage:** Collects none of the listed data types. Certify all three statements (no selling, no unrelated use, no creditworthiness use).

**Privacy policy URL:** Not required (no user data is handled). If the form insists, use the README's Privacy section: https://github.com/riyajkm/keep-rolling#privacy

## Distribution
Public, all regions, free.
