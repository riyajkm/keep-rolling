// Keep Rolling — shared helpers for all site scripts.
// Loaded first; site scripts use globalThis.KR.
(function () {
  const DEFAULTS = {
    youtube: { skipAds: true, autoplay: true, shorts: true, keepWatching: true, skipSponsored: false },
    instagram: { reels: true, skipSponsored: false },
    facebook: { reels: true, skipSponsored: false },
    delayMs: 1000,
    sponsoredWait: 5, // seconds before moving past a sponsored clip: 1 to 5, or 0 = random under 5
    speed: 1, // playback speed for Shorts/Reels: 1, 1.25, 1.5 or 2
    volume: 100, // percent, 100 to 600
    sound: 'normal', // 'normal', 'voice' or 'bass'
    stopAfter: { videos: 0, minutes: 0 }, // 0 = no limit
    breaks: { clips: 0, minutes: 0 }, // show the break card after this many; 0 = off
    askPlan: false, // ask "how many this time?" when you start watching
    // Shorts/Reels minutes a day, 0 = no limit. A looser limit waits in next until the day in from.
    daily: { minutes: 0, next: 0, from: '' },
  };

  const POLL_MS = 100;
  const SPONSORED_POLL_MS = 200;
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

  const SPONSORED_WAIT_S = 5; // default, and the most the setting allows

  // The site's own ad badge: "Sponsored" or "Ad", alone or followed by a separator
  // ("Sponsored · Brand", "Ad · 0:15"). Hidden zero-width characters and non-breaking
  // spaces are ignored. Badges are short, so long captions never match. English only.
  function isSponsoredLabel(text) {
    if (typeof text !== 'string') return false;
    const t = text.replace(/[​-‍⁠﻿]/g, '').replace(/ /g, ' ').trim();
    if (!t || t.length > 60) return false;
    return /^(sponsored|ad)(\s*[·•|:\-–]\s*.*)?$/i.test(t);
  }

  // Sites reuse one player for several clips, and Facebook gives its clips no source address,
  // so compare the player, the source and the length together.
  function isSameClip(a, b) {
    return Boolean(a && b && a.el === b.el && a.src === b.src && Math.abs(a.duration - b.duration) <= 1);
  }

  const clipOf = (video) => ({ el: video, src: video.currentSrc, duration: video.duration });

  // Returns pick(clip, setting): the seconds to wait on this clip. Random (0) gives 1 to 4.5,
  // so it stays under 5 even with polling lag. Chosen once per clip so its countdown doesn't jump around.
  function sponsoredWaitPicker(random = Math.random) {
    let last = {};
    return (clip, setting) => {
      if ((last.clip !== clip && !isSameClip(last.clip, clip)) || last.setting !== setting) {
        const seconds = Number(setting);
        const wait = seconds === 0 ? 1 + random() * 3.5 : Math.min(SPONSORED_WAIT_S, Math.max(1, seconds || SPONSORED_WAIT_S));
        last = { clip, setting, wait };
      }
      return last.wait;
    };
  }

  // Move past a sponsored clip once it has played for `wait` seconds, once per clip.
  function shouldSkipSponsored({ enabled, sponsored, currentTime, paused, alreadySkipped, wait = SPONSORED_WAIT_S }) {
    return Boolean(enabled && sponsored && !paused && !alreadySkipped && currentTime >= wait);
  }

  // Whether a video's sound may be sent through the volume booster. Chrome permanently silences
  // a rerouted video whose file comes from another domain without permission (CORS), so those
  // are left alone. src is empty when the site plays from an in-page source (Facebook).
  function canBoost({ src, crossOrigin, origin }) {
    if (!src || src.startsWith('blob:') || src.startsWith('data:') || crossOrigin != null) return true;
    try { return new URL(src).origin === origin; } catch (e) { return false; }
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
    const nearEnd = !sample.ended && !s.skipNearEnd && isNearEnd(sample.currentTime, sample.duration, sample.paused);
    s.lastTime = sample.currentTime;
    if (!sample.ended) s.endedHandled = false;
    if (sample.currentTime < sample.duration - 1) s.skipNearEnd = false; // a new pass through the clip
    let fire = false;
    if ((nearEnd || looped || ended) && now - s.lastFired > COOLDOWN_MS) {
      fire = true;
      s.lastFired = now;
      if (sample.ended) s.endedHandled = true;
    }
    return { state: s, fire };
  }

  // A fired advance was called off. Lift the cooldown so the clip's real end or replay can
  // try again, but don't hold it again in the near-end window of this same pass.
  function markStayed(state) {
    return state ? { ...state, lastFired: 0, skipNearEnd: true } : state;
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

  // The element matching `selector` that is most on screen (at least half visible), or null.
  function mostVisible(selector) {
    let best = null;
    let bestArea = 0;
    for (const el of document.querySelectorAll(selector)) {
      const { area, ratio } = visibleArea(el);
      if (ratio >= 0.5 && area > bestArea) {
        best = el;
        bestArea = area;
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
    DEFAULTS, mergeSettings, isLoopRestart, evaluateTick, markStayed, limitReached, isTypingTarget,
    isSponsoredLabel, shouldSkipSponsored, sponsoredWaitPicker, canBoost, isSameClip,
    isClickable, findActiveVideo, mostVisible, scrollToNext, pressKey, clickFirst,
    settings: mergeSettings(DEFAULTS, undefined),
    // Real clicks (ad Skip, "Continue watching?") need the debugger permission.
    // The Chrome Web Store build leaves it out, so those features switch off there.
    canTrustedClick() {
      try {
        return (globalThis.chrome.runtime.getManifest().permissions || []).includes('debugger');
      } catch (e) { return false; }
    },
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
  KR.isFeedPage = () => false; // Shorts/Reels page? Replaced by ui.js
  KR.takeBreakIfDue = () => false; // replaced by watch.js
  KR.isOnBreak = () => false; // replaced by watch.js
  KR.toast = () => {}; // replaced by ui.js
  // Nobody is watching: the tab is hidden and the video isn't floating.
  KR.isUnwatched = () => document.hidden && !document.pictureInPictureElement;
  // resumed: the video whose clip already counted when the last session stopped, so it isn't counted twice.
  KR.resetSession = function (resumed) {
    KR.session = { count: 0, startedAt: null, stopped: false, resumedClip: resumed ? clipOf(resumed) : null };
    KR.refreshControls();
  };

  // Videos we paused on their last frame while waiting (so they don't replay during the delay).
  const held = new WeakSet();

  // Waits the user's delay, then re-checks that nothing changed before advancing.
  // onStay() runs when the advance is called off but the clip is still on screen, so its
  // real end or replay can try again. Every call-off is logged with the reason.
  KR.scheduleAdvance = function (video, advanceFn, isActivePage, onStay) {
    const clip = clipOf(video);
    const skip = (reason) => console.info(`[Keep Rolling] not advancing: ${reason}`);
    const delay = Math.max(0, Number(KR.settings.delayMs) || 0);
    if (delay > 0 && !video.paused && !video.ended) {
      held.add(video);
      video.pause();
    }
    setTimeout(() => {
      const wasHeld = held.has(video);
      held.delete(video);
      const stay = (reason) => {
        skip(reason);
        if (wasHeld && video.paused && video.isConnected) video.play().catch(() => {});
        if (onStay) onStay();
      };

      if (!video.isConnected || !isSameClip(clip, clipOf(video))) return skip('already on another clip');
      // Pressed play during the wait (by you or by the site): keep watching, retry at the end.
      if (wasHeld && !video.paused) return stay('video was resumed during the pause');
      if (!wasHeld && video.paused && !video.ended) return skip('video was paused');
      if (KR.isUnwatched()) return stay('tab is hidden (background tab, minimized, or window covered)');
      if (isActivePage && !isActivePage()) return stay('not on a Shorts/Reels page, or turned off');
      if (isTypingTarget(document.activeElement)) return stay('you are typing');
      const main = findActiveVideo();
      if (main && main !== video) { // you swiped on: don't start the old clip again off screen
        if (onStay) onStay();
        return skip('another video is now the main one on screen');
      }
      if (!main) return stay('the video is no longer on screen');
      // This clip is finished, so it counts toward the limit.
      if (!isSameClip(KR.session.resumedClip, clip)) KR.session.count += 1;
      KR.session.resumedClip = null;
      // Stop-after limit: finish here, leave the video paused on its last frame.
      if (limitReached(KR.session, KR.settings.stopAfter, Date.now())) {
        KR.session.stopped = true;
        if (!video.paused) video.pause();
        KR.refreshControls();
        console.info('[Keep Rolling] stop-after limit reached');
        return;
      }
      KR.refreshControls();
      if (KR.takeBreakIfDue(() => advanceFn(video))) return;
      console.info('[Keep Rolling] advancing');
      KR.lastMove = { at: Date.now(), why: 'ended' };
      advanceFn(video);
    }, delay);
  };

  // Polls the active video; calls onEnd(video) once when it ends or loops.
  // isActivePage() returns true only when this page and feature should run.
  KR.watchVideoEnd = function ({ isActivePage, onEnd }) {
    let hiddenLogged = false;
    setInterval(() => {
      if (KR.isUnwatched() && isActivePage() && !hiddenLogged) {
        hiddenLogged = true;
        console.info('[Keep Rolling] tab hidden: auto-next waits until it is visible (background tab, minimized, or window covered)');
      }
      if (!KR.isUnwatched()) hiddenLogged = false;
      if (KR.isUnwatched() || !isActivePage() || KR.session.stopped || KR.isOnBreak()) return;
      const v = findActiveVideo();
      if (!v || !isFinite(v.duration)) return;
      if (KR.session.startedAt == null && !v.paused) KR.session.startedAt = Date.now();

      const sample = { src: v.currentSrc, duration: v.duration, currentTime: v.currentTime, ended: v.ended, paused: v.paused };
      const { state: next, fire } = evaluateTick(state.get(v), sample, Date.now());
      state.set(v, next);
      if (fire) KR.scheduleAdvance(v, onEnd, isActivePage, () => state.set(v, markStayed(state.get(v))));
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

  // The text written directly inside an element (not inside its children).
  function ownText(el) {
    let t = '';
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue;
    return t;
  }

  // How the clip is marked as an ad, or '' if it isn't.
  //   adSel:  the site's own ad components (strongest signal, language independent)
  //   label:  a visible "Sponsored"/"Ad" badge alongside the clip (not the clip above/below)
  KR.sponsoredReason = function (scope, anchor, adSel) {
    if (adSel) {
      for (const el of scope.querySelectorAll(adSel)) {
        if (el.getClientRects().length > 0 || el.querySelector('*')) return 'ad component';
      }
    }
    const ar = anchor.getBoundingClientRect();
    const beside = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > ar.top - 10 && r.top < ar.bottom + 120;
    };
    for (const el of scope.querySelectorAll('[aria-label]')) {
      if (isSponsoredLabel(el.getAttribute('aria-label')) && beside(el)) return 'label';
    }
    for (const el of scope.querySelectorAll('*')) {
      // A badge is either an element's own text, or a small element whose whole text is the
      // badge (handles labels split across child spans). Long captions never match.
      const own = ownText(el);
      const whole = el.childElementCount <= 3 ? el.textContent : '';
      if ((isSponsoredLabel(own) || isSponsoredLabel(whole)) && beside(el) && isClickable(el)) return 'label';
    }
    return '';
  };

  // Moves past sponsored clips after the chosen wait (settings.sponsoredWait): playback time for video ads,
  // time on screen for image ads (no video).
  //   activeScope(): optional, the site's "current clip" element (e.g. YouTube's active Short)
  //   findAd():      optional, returns the on-screen ad element when the site renders ads
  //                  outside the clip element (YouTube Shorts ad slots), else null
  KR.watchSponsored = function ({ site, isPage, scopeSel, likeSel, activeScope, adSel, findAd, advance }) {
    const skipped = new WeakSet(); // scope elements / clip keys already handled
    const skippedClip = new WeakMap(); // video -> clip already skipped
    const firstSeen = new WeakMap(); // scope -> when it was first seen as sponsored (image ads)
    const pickWait = sponsoredWaitPicker();
    let lastLogged = null;
    let prevScope = null;

    const countdown = () => KR.adCountdown || { show() {}, hide() {} }; // from ui.js

    setInterval(() => {
      if (document.hidden || KR.isOnBreak() || !isPage() || !KR.settings[site].skipSponsored) return countdown().hide();
      if (isTypingTarget(document.activeElement)) return countdown().hide();

      const visibleVideoIn = (el) => [...el.querySelectorAll('video')].find((v) => v.getClientRects().length) || null;

      // 1. An ad shown in its own slot (outside the clip element).
      const ad = findAd ? findAd() : null;
      let scope = ad;
      let video = ad ? visibleVideoIn(ad) : null;
      // 2. Otherwise, the current clip, checked for ad labels/components below.
      if (!scope) {
        scope = activeScope ? activeScope() : null;
        video = scope ? visibleVideoIn(scope) : null;
      }
      if (!scope) {
        video = findActiveVideo();
        scope = video ? KR.findReelScope(video, { scopeSel, likeSel }) : null;
      }
      if (!scope) return countdown().hide();

      // Sites reuse clip elements for later clips, so forget a clip's state once we leave it.
      if (scope !== prevScope) {
        if (prevScope) {
          skipped.delete(prevScope);
          firstSeen.delete(prevScope);
          if (lastLogged === prevScope) lastLogged = null;
        }
        prevScope = scope;
      }

      const reason = ad ? 'ad slot' : KR.sponsoredReason(scope, video || scope, adSel);
      if (!reason) {
        firstSeen.delete(scope);
        return countdown().hide();
      }
      if (lastLogged !== scope) {
        lastLogged = scope;
        console.info(`[Keep Rolling] sponsored clip detected (${reason})`);
      }

      const hasVideo = video && isFinite(video.duration);
      if (!firstSeen.has(scope)) firstSeen.set(scope, Date.now());
      const elapsed = hasVideo ? video.currentTime : (Date.now() - firstSeen.get(scope)) / 1000;
      const paused = hasVideo ? video.paused : false;
      const alreadySkipped = hasVideo ? isSameClip(skippedClip.get(video), clipOf(video)) : skipped.has(scope);
      // "Stay" (or an earlier skip) marks this ad as handled: no countdown, no skip.
      if (alreadySkipped) return countdown().hide();

      const markHandled = () => {
        if (hasVideo) skippedClip.set(video, clipOf(video));
        skipped.add(scope);
        firstSeen.delete(scope);
      };
      const wait = pickWait(hasVideo ? clipOf(video) : scope, KR.settings.sponsoredWait);
      const go = shouldSkipSponsored({ enabled: true, sponsored: true, currentTime: elapsed, paused, alreadySkipped, wait });
      if (!go) {
        countdown().show(video || scope, wait - elapsed, paused, () => {
          markHandled();
          console.info('[Keep Rolling] staying on this sponsored clip');
        });
        return;
      }
      markHandled();
      countdown().hide();
      console.info('[Keep Rolling] moving past a sponsored clip');
      KR.lastMove = { at: Date.now(), why: 'sponsored' };
      KR.toast('Moved past a sponsored clip');
      advance(video || scope);
    }, SPONSORED_POLL_MS);
  };

  globalThis.KR = KR;
  // Marker so you can confirm the extension is running: <html data-keep-rolling="on">.
  if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.storage) {
    document.documentElement.dataset.keepRolling = 'on';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = KR;
})();
