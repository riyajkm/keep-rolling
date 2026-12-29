// Keep Rolling — YouTube: ad Skip clicker, Autoplay keeper, Shorts auto-advance.
(function () {
  const KR = globalThis.KR;

  // Selectors live here so they're easy to update when YouTube changes its markup.
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button',
    'button[id^="skip-button"]',
  ];
  const AD_PLAYING = '.html5-video-player.ad-showing';
  const AUTOPLAY_OFF = '.ytp-autonav-toggle-button[aria-checked="false"]';
  const AUTOPLAY_ANY = '.ytp-autonav-toggle-button';
  const SHORTS_NEXT = ['#navigation-button-down button', 'button[aria-label="Next video"]'];
  // "Video paused. Continue watching?" prompt after a long autoplay session.
  const IDLE_DIALOG = 'ytd-popup-container yt-confirm-dialog-renderer, ytd-popup-container tp-yt-paper-dialog';
  const IDLE_TEXT = /continue watching/i;
  const IDLE_CONFIRM = ['#confirm-button button', '#confirm-button', 'button[aria-label="Yes"]'];
  // Sponsored Shorts: the ad slot and the visible parts of its "Sponsored" card
  // (seen live 2026-11-29: ytd-ad-slot-renderer > … > reels-ad-metadata-view-model > … .ytBadgeShapeText "Sponsored").
  const AD_SLOT = 'ytd-ad-slot-renderer';
  const AD_SLOT_PARTS = 'reels-ad-metadata-view-model, reels-ad-card-buttoned-view-model, ad-badge-view-model, .ytBadgeShapeText';
  const LIKE = 'like-button-view-model, button[aria-label*="like" i]';
  const COMMENT = 'button[aria-label*="comment" i]';

  const isShortsPage = () => location.pathname.startsWith('/shorts/');
  let autoplayCheckedFor = '';
  let lastSkipAttempt = 0;

  function findSkipButton() {
    for (const sel of SKIP_SELECTORS) {
      for (const el of document.querySelectorAll(sel)) {
        if (KR.isClickable(el)) return el;
      }
    }
    return null;
  }

  // YouTube ignores script clicks, so ask the background to send a real mouse click.
  function clickSkip() {
    if (Date.now() - lastSkipAttempt < 1500) return;
    const btn = findSkipButton();
    if (!btn) return;
    lastSkipAttempt = Date.now();
    const r = btn.getBoundingClientRect();
    chrome.runtime.sendMessage({ type: 'kr-trusted-click', x: r.left + r.width / 2, y: r.top + r.height / 2 })
      .then((res) => console.info('[Keep Rolling] skip click', res))
      .catch(() => {});
  }

  function sendTrustedClick(el) {
    const r = el.getBoundingClientRect();
    return chrome.runtime.sendMessage({ type: 'kr-trusted-click', x: r.left + r.width / 2, y: r.top + r.height / 2 })
      .catch(() => {});
  }

  // Answer "Continue watching?" with Yes. Try a normal click first; if the prompt is
  // still there 1.5 s later, YouTube ignored it, so send a real click instead.
  let idleFirstClickAt = 0;
  let idleTrustedAt = 0;
  function answerIdlePrompt() {
    const dialog = [...document.querySelectorAll(IDLE_DIALOG)]
      .find((d) => KR.isClickable(d) && IDLE_TEXT.test(d.textContent));
    if (!dialog) {
      idleFirstClickAt = 0;
      return;
    }
    let yes = null;
    for (const sel of IDLE_CONFIRM) {
      yes = [...dialog.querySelectorAll(sel)].find((el) => KR.isClickable(el));
      if (yes) break;
    }
    if (!yes) return;
    const now = Date.now();
    if (!idleFirstClickAt) {
      idleFirstClickAt = now;
      yes.click();
      console.info('[Keep Rolling] answered "Continue watching?"');
    } else if (now - idleFirstClickAt > 1500 && now - idleTrustedAt > 3000) {
      idleTrustedAt = now;
      sendTrustedClick(yes);
      console.info('[Keep Rolling] answered "Continue watching?" (real click)');
    }
  }

  function tick() {
    const s = KR.settings.youtube;

    const canClick = KR.canTrustedClick();
    if (canClick && s.keepWatching && !document.hidden) answerIdlePrompt();

    // 1. Click Skip once it's shown and clickable. The ad itself is never blocked or muted.
    if (canClick && s.skipAds && document.querySelector(AD_PLAYING) && !document.hidden) {
      clickSkip();
    }

    // 2. Make sure Autoplay is on, once per video page, so turning it off by hand still sticks.
    //    Mark done only once it reads on or our click went through; retry otherwise
    //    (the toggle is hidden while the player controls are faded out).
    if (s.autoplay && location.pathname === '/watch' && autoplayCheckedFor !== location.href) {
      if (document.querySelector(AUTOPLAY_ANY)) {
        const off = document.querySelector(AUTOPLAY_OFF);
        if (!off) {
          autoplayCheckedFor = location.href;
        } else if (KR.isClickable(off)) {
          off.click();
          autoplayCheckedFor = location.href;
        }
      }
    }
  }

  KR.loadSettings().then(() => {
    setInterval(tick, 400);

    const nextShort = () => {
      if (!KR.clickFirst(SHORTS_NEXT)) KR.pressKey('ArrowDown');
    };

    // 3. Shorts loop forever, so advance when one finishes.
    KR.watchVideoEnd({
      isActivePage: () => KR.settings.youtube.shorts && isShortsPage(),
      onEnd: () => {
        if (document.querySelector(AD_PLAYING)) return;
        nextShort();
      },
    });

    // 4. Move past sponsored Shorts after the chosen wait (opt-in).
    KR.watchSponsored({
      site: 'youtube',
      isPage: isShortsPage,
      scopeSel: 'ytd-reel-video-renderer',
      likeSel: LIKE,
      // The Short on screen, including image ads that have no video.
      activeScope: () => KR.mostVisible('ytd-reel-video-renderer'),
      // YouTube's own ad components inside a Short. None appear in normal Shorts.
      adSel: 'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ad-badge-view-model, ytd-ad-badge-renderer, [class*="AdBadge"]',
      // Sponsored Shorts: the "Sponsored" card sits in an ad slot (#ads-overlay) next to the
      // Short player, not inside it. An ad counts when that card is visible and fully on screen.
      // Return the clip's whole overlay container, so a video ad is timed by its own playback
      // (and pausing it still stops the skip); image ads fall back to time on screen.
      findAd: () => {
        for (const slot of document.querySelectorAll(AD_SLOT)) {
          for (const el of slot.querySelectorAll(AD_SLOT_PARTS)) {
            if (!KR.isClickable(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth) {
              return slot.closest('#reel-overlay-container') || slot;
            }
          }
        }
        return null;
      },
      advance: nextShort,
    });

    KR.watchUsage({ site: 'youtube', isPage: isShortsPage });
    KR.mountControls({ site: 'youtube', feature: 'shorts', isPage: isShortsPage, likeSel: LIKE, commentSel: COMMENT });
  });
})();
