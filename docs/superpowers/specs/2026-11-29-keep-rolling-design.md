# Keep Rolling — Design

**Date:** 2026-11-29 · **Status:** Approved

## Intent
A personal Chrome extension that keeps videos flowing hands-free on YouTube, Instagram and Facebook: when a video/reel ends it moves to the next one, and when a YouTube ad's Skip button appears it clicks it. Personal use first (loaded unpacked); the Chrome Web Store may come later.

## Goals
- YouTube: auto-click the ad **Skip** button as soon as it is visible and clickable.
- YouTube: keep Autoplay on for regular videos.
- YouTube Shorts, Instagram Reels, Facebook Reels: when the active video ends or loops, advance to the next one.
- Popup with a per-site, per-feature on/off switch and an "advance delay" (default 1 s), saved in `chrome.storage.local`.

## Non-goals
- Blocking, muting or hiding ads (policy reasons; the ad plays until it can be skipped).
- Feed auto-scroll outside video/reel players. Mobile apps.
- Web Store listing, analytics, servers or accounts.

## Anti-goals (a failure even if it "works")
- Advancing while the user is typing (comment box, search) or has paused the video.
- Clicking anything other than the real Skip button.
- Acting on videos that aren't the one currently playing in view.

## Constraints
- Manifest V3, plain JavaScript, no build step, no dependencies.
- No data collection; the only permission is `storage` plus host matches for the three sites.
- Site DOMs change often, so each site's logic is isolated in its own content script, with selectors grouped at the top of that file.

## Approaches
| Option | Trade-off | Decision |
|---|---|---|
| Plain JS, no build | Simplest; edit then reload; no types | **Picked**: tiny personal tool |
| TypeScript + Vite | Types; needs a build step on every change | Later, if published |
| WXT framework | Cross-browser and hot reload; heavy for ~4 files | Rejected |

## Design
```
keep-rolling/
  manifest.json
  content/common.js      settings loading, active-video finder, end/loop detection, guards (typing/paused)
  content/youtube.js     skip-button clicker, autoplay keeper, Shorts advance
  content/instagram.js   Reels advance
  content/facebook.js    Reels advance
  popup/popup.html|css|js toggles + delay
  icons/
```
- **Active video:** the `<video>` that is playing and mostly in the viewport.
- **End/loop detection:** the `ended` event, or `currentTime` jumping from near the end back to ~0 (looping players).
- **Advance:** wait for the delay, re-check the guards, then use the site's "next" control if one exists, otherwise send ArrowDown, otherwise scroll the next video into view.
- **Skip:** a MutationObserver plus a light interval to catch the skip button. Click only if it is visible and enabled.
- **Guards:** skip the action if focus is in an input/textarea/contenteditable, if the user paused the video, or if the tab is hidden.

## Left to the builder
- Exact selectors and the "next" mechanism per site, verified live in Chrome.
- Icon artwork (a simple placeholder is fine).

## Changes after live testing (2026-11-29)
- **Skip:** YouTube ignores script clicks (`isTrusted`). The user chose real clicks: `background.js` attaches `chrome.debugger`, sends mousePressed/Released at the button's centre, then detaches. A "debugging" bar flashes on each ad unless Chrome runs with `--silent-debugger-extension-api`.
- **On-video controls** (`content/ui.js`), added at the user's request: Auto on/off plus speed (1x / 1.25x / 1.5x / 2x), prepended to each site's Like/Comment column and styled to match that site. A floating pill is the fallback.
- **Advance timing:** fire just before the end (last 0.35 s) and hold on the last frame during the delay. Pressing play during the hold cancels the advance.
- **Instagram:** advance with "Navigate to next Reel"; only the `/reels/` feed.
- Learned from the user's AutoScroll for YouTube Shorts 2.4 (near-end trigger, speed); no code copied.

## Testing
Manual verification in the user's Chrome via browser tools on each site: Shorts advance, YouTube ad skip, Instagram Reels, Facebook Reels, and the guards (typing, paused).
