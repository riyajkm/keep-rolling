// Keep Rolling — shared helpers for all site scripts.
// Loaded first; site scripts use globalThis.KR.
(function () {
  const DEFAULTS = {
    youtube: { skipAds: true, autoplay: true, shorts: true, keepWatching: true, skipSponsored: false },
    instagram: { reels: true, skipSponsored: false },
    facebook: { reels: true, skipSponsored: false },
    delayMs: 1000,
    speed: 1, // playback speed for Shorts/Reels: 1, 1.25, 1.5 or 2
    stopAfter: { videos: 0, minutes: 0 }, // 0 = no limit
  };

  const POLL_MS = 100;
  const COOLDOWN_MS = 3000;
  const NEAR_END_S = 0.35; // move on just before the end so the clip never replays

  // ---------- Pure helpers (unit-tested) ----------

  function mergeSettings(defaults, stored) {
    const out = {};
    for (const key of Object.keys(defaults)) {
      const def = defaults[key];
      const val = stored ? stored[key] : undefined;
      if (def && typeof def === 'object') {
        out[key] = mergeSettings(def, val && typeof val === 'object' ? val : undefined);
      } else {
        out[key] = val === undefined ? def : val;
      }
    }
    return out;
  }

  // True when playback jumped from the last second back to the first second (a looping player).
  function isLoopRestart(prevTime, currTime, duration) {
    if (!(duration > 2) || prevTime == null) return false;
    return prevTime > duration - 1 && currTime < 1;
  }

  // session = { count, startedAt }, limits = { videos, minutes }. 0 means no limit.
  function limitReached(session, limits, now) {
    const videos = Number(limits.videos) || 0;
    const minutes = Number(limits.minutes) || 0;
    if (videos > 0 && session.count >= videos) return true;
    if (minutes > 0 && session.startedAt != null && now - session.startedAt >= minutes * 60000) return true;
    return false;
  }

  const SPONSORED_WAIT_S = 5;

  // The site's own ad label: exactly "Sponsored" (English only for now).
  function isSponsoredLabel(text) {
    return typeof text === 'string' && /^\s*sponsored\s*$/i.test(text);
  }

  // Move past a sponsored clip once it has played SPONSORED_WAIT_S seconds, once per clip.
  function shouldSkipSponsored({ enabled, sponsored, currentTime, paused, alreadySkipped }) {
    return Boolean(enabled && sponsored && !paused && !alreadySkipped && currentTime >= SPONSORED_WAIT_S);
  }

  function isNearEnd(currentTime, duration, paused) {
    return !paused && duration > 2 && duration - currentTime < NEAR_END_S;
  }

  // One poll step for a video. sample = { src, duration, currentTime, ended, paused }.
  // Returns { state, fire }. State resets when the clip changes (some sites reuse one <video>).
  function evaluateTick(prev, sample, now) {
    const sameClip = prev && prev.src === sample.src && prev.duration === sample.duration;
    const s = sameClip
      ? { ...prev }
      : { src: sample.src, duration: sample.duration, lastTime: null, endedHandled: false, lastFired: prev ? prev.lastFired : 0 };
    const looped = isLoopRestart(s.lastTime, sample.currentTime, sample.duration);
    const ended = sample.ended && !s.endedHandled;
    const nearEnd = !sample.ended && isNearEnd(sample.currentTime, sample.duration, sample.paused);
    s.lastTime = sample.currentTime;
    if (!sample.ended) s.endedHandled = false;
    let fire = false;
    if ((nearEnd || looped || ended) && now - s.lastFired > COOLDOWN_MS) {
      fire = true;
      s.lastFired = now;
      if (sample.ended) s.endedHandled = true;
    }
    return { state: s, fire };
  }

  function isTypingTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
  }

  // ---------- DOM helpers ----------

  function isClickable(el) {
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    }
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    const total = r.width * r.height;
    return { area: w * h, ratio: total > 0 ? (w * h) / total : 0 };
  }

  // The video that's mostly in view; prefers one that is playing (or just ended).
  function findActiveVideo() {
    let best = null;
    let bestScore = 0;
    for (const v of document.querySelectorAll('video')) {
      const { area, ratio } = visibleArea(v);
      if (ratio < 0.5) continue;
      const live = !v.paused || v.ended;
      const score = area * (live ? 2 : 1);
      if (score > bestScore) {
        best = v;
        bestScore = score;
      }
    }
    return best;
  }

  function findScrollableAncestor(el) {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const oy = getComputedStyle(node).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 10) return node;
    }
    return null;
  }

  function scrollToNext(video) {
    const box = findScrollableAncestor(video);
    if (box) box.scrollBy({ top: box.clientHeight, behavior: 'smooth' });
    else window.scrollBy({ top: innerHeight, behavior: 'smooth' });
  }

  function pressKey(key) {
    const codes = { ArrowDown: 40, ArrowUp: 38 };
    const target = document.activeElement && document.activeElement !== document.documentElement
      ? document.activeElement
      : document.body;
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(new KeyboardEvent(type, {
        key, code: key, keyCode: codes[key], which: codes[key], bubbles: true, cancelable: true,
      }));
    }
  }

  function clickFirst(selectors) {
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (isClickable(el)) {
          el.click();
          return true;
        }
      }
    }
    return false;
  }

  // ---------- Settings ----------

  const KR = {
    DEFAULTS, mergeSettings, isLoopRestart, evaluateTick, limitReached, isTypingTarget,
    isSponsoredLabel, shouldSkipSponsored,
    isClickable, findActiveVideo, scrollToNext, pressKey, clickFirst,
    settings: mergeSettings(DEFAULTS, undefined),
  };

  const settingsListeners = [];
  KR.onSettingsChange = (fn) => settingsListeners.push(fn);

  KR.loadSettings = function () {
    return new Promise((resolve) => {
      chrome.storage.local.get('settings', (data) => {
        KR.settings = mergeSettings(DEFAULTS, data && data.settings);
        resolve(KR.settings);
      });
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.settings) {
          KR.settings = mergeSettings(DEFAULTS, changes.settings.newValue);
          settingsListeners.forEach((fn) => fn(KR.settings));
        }
      });
    });
  };

  // Changes one setting from the page (e.g. an on-video button). The popup sees it too.
  KR.saveSettings = function (mutate) {
    const next = mergeSettings(DEFAULTS, KR.settings);
    mutate(next);
    KR.settings = next; // apply now so quick repeat clicks build on this one
    settingsListeners.forEach((fn) => fn(KR.settings));
    chrome.storage.local.set({ settings: next });
  };

  // ---------- Advance logic ----------

  const state = new WeakMap(); // video -> state from evaluateTick

  // Watching session for the stop-after limit (per tab). startedAt is set on the first
  // Short/Reel watched, so time spent elsewhere on the site doesn't count.
  KR.session = { count: 0, startedAt: null, stopped: false };
  KR.refreshControls = () => {}; // replaced by ui.js
  KR.resetSession = function () {
    KR.session = { count: 0, startedAt: null, stopped: false };
    KR.refreshControls();
  };

  // Videos we paused on their last frame while waiting (so they don't replay during the delay).
  const held = new WeakSet();

  // Waits the user's delay, then re-checks that nothing changed before advancing.
  KR.scheduleAdvance = function (video, advanceFn, isActivePage) {
    const src = video.currentSrc;
    const delay = Math.max(0, Number(KR.settings.delayMs) || 0);
    if (delay > 0 && !video.paused && !video.ended) {
      held.add(video);
      video.pause();
    }
    setTimeout(() => {
      const wasHeld = held.has(video);
      held.delete(video);
      const stay = () => { if (wasHeld && video.paused && video.isConnected) video.play().catch(() => {}); };

      if (!video.isConnected || video.currentSrc !== src) return; // user already moved on
      if (wasHeld && !video.paused) return; // user pressed play during the wait: keep watching
      if (!wasHeld && video.paused && !video.ended) return; // user paused during the delay
      if (document.hidden || (isActivePage && !isActivePage()) ||
          isTypingTarget(document.activeElement) || findActiveVideo() !== video) {
        return stay();
      }
      // Stop-after limit: finish here, leave the video paused on its last frame.
      if (limitReached(KR.session, KR.settings.stopAfter, Date.now())) {
        KR.session.stopped = true;
        if (!video.paused) video.pause();
        KR.refreshControls();
        console.info('[Keep Rolling] stop-after limit reached');
        return;
      }
      console.info('[Keep Rolling] advancing');
      advanceFn(video);
      KR.session.count += 1;
      KR.refreshControls();
    }, delay);
  };

  // Polls the active video; calls onEnd(video) once when it ends or loops.
  // isActivePage() returns true only when this page and feature should run.
  KR.watchVideoEnd = function ({ isActivePage, onEnd }) {
    setInterval(() => {
      if (document.hidden || !isActivePage() || KR.session.stopped) return;
      const v = findActiveVideo();
      if (!v || !isFinite(v.duration)) return;
      if (KR.session.startedAt == null && !v.paused) KR.session.startedAt = Date.now();

      const sample = { src: v.currentSrc, duration: v.duration, currentTime: v.currentTime, ended: v.ended, paused: v.paused };
      const { state: next, fire } = evaluateTick(state.get(v), sample, Date.now());
      state.set(v, next);
      if (fire) KR.scheduleAdvance(v, onEnd, isActivePage);
    }, POLL_MS);
  };

  // ---------- Sponsored clips ----------

  // The container of the playing clip: the site's own clip element if given, otherwise the
  // nearest ancestor of the video that also holds the Like control.
  KR.findReelScope = function (video, { scopeSel, likeSel }) {
    if (scopeSel) {
      const own = video.closest(scopeSel);
      if (own) return own;
    }
    let node = video;
    for (let i = 0; i < 25 && node; i++, node = node.parentElement) {
      if (likeSel && node.querySelector(likeSel)) return node;
    }
    return null;
  };

  // True when the clip shows a visible "Sponsored" label next to the video
  // (not one belonging to the clip above or below).
  KR.isSponsoredClip = function (video, scope) {
    const vr = video.getBoundingClientRect();
    const beside = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > vr.top - 10 && r.top < vr.bottom + 120;
    };
    for (const el of scope.querySelectorAll('[aria-label]')) {
      if (isSponsoredLabel(el.getAttribute('aria-label')) && beside(el)) return true;
    }
    for (const el of scope.querySelectorAll('span, a, div, p, badge-shape, ad-badge-view-model')) {
      // Compare only the element's own text, so a whole caption mentioning it doesn't count.
      if (el.childElementCount > 1) continue;
      if (isSponsoredLabel(el.textContent) && beside(el) && isClickable(el)) return true;
    }
    return false;
  };

  // Moves past sponsored clips after they've played SPONSORED_WAIT_S seconds.
  KR.watchSponsored = function ({ site, isPage, scopeSel, likeSel, advance }) {
    const skipped = new WeakMap(); // video -> src we already skipped
    setInterval(() => {
      if (document.hidden || !isPage() || !KR.settings[site].skipSponsored) return;
      const video = findActiveVideo();
      if (!video || !isFinite(video.duration)) return;
      if (isTypingTarget(document.activeElement)) return;
      const scope = KR.findReelScope(video, { scopeSel, likeSel });
      if (!scope) return;
      const sponsored = KR.isSponsoredClip(video, scope);
      const go = shouldSkipSponsored({
        enabled: true,
        sponsored,
        currentTime: video.currentTime,
        paused: video.paused,
        alreadySkipped: skipped.get(video) === video.currentSrc,
      });
      if (!go) return;
      skipped.set(video, video.currentSrc);
      console.info('[Keep Rolling] moving past a sponsored clip');
      advance(video);
    }, 500);
  };

  globalThis.KR = KR;
  // Marker so you can confirm the extension is running: <html data-keep-rolling="on">.
  if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.storage) {
    document.documentElement.dataset.keepRolling = 'on';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = KR;
})();
