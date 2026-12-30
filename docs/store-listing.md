# Chrome Web Store listing draft (v1.0.0, store build)

Package: `dist/keep-rolling-v1.0.0-store.zip` (built with `node scripts/build-store.mjs`; permissions: `storage` only, plus host access to youtube.com, instagram.com, facebook.com).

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
• Take a break. After the number of clips or minutes you choose, a full-screen card shows how much you've watched and offers to close the tab. Off by default.
• Daily limit for Shorts and Reels. Lower it any time; raising it waits until tomorrow. Off by default.
• Say how many clips you'll watch, and get a break at that number. Off by default.
• Watch history. Clips and time per site, for today and the last 7 days.
• Keyboard shortcuts. Alt+Shift+K turns Auto on/off, Alt+Shift+S changes speed.
• Keep Autoplay on for regular YouTube videos.
• Optional, off by default: move past clips labelled "Sponsored" after 1 to 5 seconds, or a random time under 5, the same as swiping past them yourself. A countdown shows on the clip, and Stay lets you watch it instead. Ads are never blocked, muted or sped up.

It won't move on if you paused the video, are typing, or the tab is in the background.

Privacy: no account, no server, no analytics. Settings and watch history are saved in your browser and never leave it. History is only dates, sites, clip counts, times and breaks, plus the last five clips that left early, and you can clear it.

Free and open source (MIT): https://github.com/riyajkm/keep-rolling

Not affiliated with or endorsed by YouTube, Google, Instagram, Facebook or Meta.

## Graphics
All in `docs/store-images/`. The Keep Rolling controls and panels are captured from the v1.0.0 store build; the clips are original drawings and the watch numbers are sample data.
- Icon 128×128: `icons/icon128.png` (already in the package).
- Screenshots, 1280×800, upload in this order: `1-auto-next.png`, `2-settings.png`, `3-take-a-break.png`, `4-history-and-limits.png`, `5-choose-clips.png`.
- Small promo tile, 440×280: `promo-small-440x280.png`.

## Privacy practices tab
**Single purpose:**
Keep Rolling controls how you watch videos on YouTube, Instagram and Facebook: it moves to the next Short or Reel when one ends, changes the playback speed, and helps you limit how much you watch (stop-after, breaks, watch history).

**Permission justifications:**
- `storage`: Saves the user's settings (on/off switches, pause length, speed, limits) and daily watch totals (date, site, clip count, seconds) in chrome.storage.local. Nothing is sent anywhere.
- Host permissions (youtube.com, instagram.com, facebook.com): The content scripts run only on these sites to detect when the playing short video ends, move to the next one, add the Auto and speed buttons, count clips and time, and show the break card.

**Remote code:** No, I am not using remote code. All JavaScript is in the package.

**Data usage:** Collects none of the listed data types. Certify all three statements (no selling, no unrelated use, no creditworthiness use).

**Privacy policy URL:** Watch totals stay on the device and are never sent anywhere. If the form asks for a policy, use the README's Privacy section: https://github.com/riyajkm/keep-rolling#privacy

## Before submitting
- Try breaks on live Instagram and Facebook. Only YouTube is confirmed so far.
- Run the `ship-check` skill.

## Distribution
Public, all regions, free.
