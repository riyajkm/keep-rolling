# Keep Rolling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An MV3 Chrome extension that auto-advances Shorts/Reels on YouTube, Instagram and Facebook and auto-clicks YouTube's ad Skip button.

**Architecture:** Shared content script `common.js` exposes `globalThis.KR` (settings, pure helpers, active-video watcher, advance scheduler). Per-site scripts call `KR.watchVideoEnd()` and supply their own `advance()` and selectors. Pure helpers are also exported for Node tests.

**Tech Stack:** Plain JS, Manifest V3, `chrome.storage.local`, `node --test` for pure logic.

**Spec:** `docs/superpowers/specs/2026-11-29-keep-rolling-design.md`

## Global Constraints
- No build step, no dependencies. Permissions: `storage` only, plus host matches for youtube.com, instagram.com and facebook.com.
- Default settings: `{ youtube: { skipAds: true, autoplay: true, shorts: true }, instagram: { reels: true }, facebook: { reels: true }, delayMs: 1000 }`.
- Never block, mute or seek ads.

## Review Focus
1. User pauses a reel near the end: it must not advance (guard in `scheduleAdvance`).
2. User is typing a comment when a reel ends: it must not advance (`isTypingTarget`).
3. A loop is detected twice for one ending: it must advance once only (per-video cooldown).
4. A hidden tab: it must do nothing (`document.hidden`).
5. A skip button that is present in the DOM but hidden or in countdown: it must not be clicked (`isClickable`).

---

### Task 1: Shared core + tests
**Files:** Create `content/common.js`, `tests/common.test.js`
**Produces:** `KR.DEFAULTS`, `KR.mergeSettings(defaults, stored) -> object`, `KR.isLoopRestart(prev, curr, duration) -> bool` (prev > duration-1, curr < 1, duration > 2), `KR.isTypingTarget(el) -> bool`, `KR.isClickable(el) -> bool`, `KR.loadSettings() -> Promise`, `KR.findActiveVideo() -> HTMLVideoElement|null`, `KR.watchVideoEnd({ isActivePage, onEnd })`, `KR.scheduleAdvance(video, advanceFn)`, `KR.scrollToNext(video)`, `KR.pressKey(key)`.
- [ ] Tests for mergeSettings (nested override, unknown keys kept as defaults), isLoopRestart (true at 14.8→0.2 of 15; false mid-video; false for duration ≤ 2), isTypingTarget (input, textarea, contenteditable true; div false; null false).
- [ ] `node --test tests/` → FAIL, then implement, then PASS.

### Task 2: YouTube
**Files:** Create `content/youtube.js`
- [ ] Skip: a MutationObserver on `document` plus a 500 ms interval; click the first clickable element matching `.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, button[id^="skip-button"]`.
- [ ] Autoplay: on `/watch`, after `yt-navigate-finish`, click `.ytp-autonav-toggle-button[aria-checked="false"]` once per navigation.
- [ ] Shorts (`/shorts/`): on end, click `#navigation-button-down button`, else `KR.pressKey('ArrowDown')`.
- [ ] Verify live in Chrome.

### Task 3: Instagram + Facebook
**Files:** Create `content/instagram.js`, `content/facebook.js`
- [ ] Instagram (`/reels/`, `/reel/`): on end, `KR.scrollToNext(video)`.
- [ ] Facebook (`/reel/`, `/reels/`): on end, click the clickable `[aria-label="Next card"]`, else `KR.pressKey('ArrowDown')`.
- [ ] Verify live in Chrome.

### Task 4: Manifest, popup, icons
**Files:** Create `manifest.json`, `popup/popup.html`, `popup/popup.css`, `popup/popup.js`, `icons/*.png`, `README.md`
- [ ] Popup checkboxes bound to the settings paths, plus a delay input in seconds (0–10); writes `chrome.storage.local.settings`; content scripts react via `storage.onChanged`.
- [ ] Load unpacked; no errors on `chrome://extensions`.
