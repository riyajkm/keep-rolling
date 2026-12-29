// Keep Rolling — Facebook: Reels auto-advance.
(function () {
  const KR = globalThis.KR;
  const REELS_PATH = /^\/reels?\//;
  const NEXT_SELECTORS = ['[aria-label="Next card"]', '[aria-label="Next reel"]'];
  const LIKE = '[aria-label^="Like,"], [aria-label="Like"]';
  const COMMENT = '[aria-label^="Comment"]';

  const isReelsPage = () => REELS_PATH.test(location.pathname);

  KR.loadSettings().then(() => {
    const nextReel = () => {
      if (!KR.clickFirst(NEXT_SELECTORS)) KR.pressKey('ArrowDown');
    };

    KR.watchVideoEnd({
      isActivePage: () => KR.settings.facebook.reels && isReelsPage(),
      onEnd: nextReel,
    });

    // Move past sponsored Reels after the chosen wait (opt-in).
    KR.watchSponsored({ site: 'facebook', isPage: isReelsPage, likeSel: LIKE, advance: nextReel });

    KR.watchUsage({ site: 'facebook', isPage: isReelsPage });
    KR.mountControls({ site: 'facebook', feature: 'reels', isPage: isReelsPage, likeSel: LIKE, commentSel: COMMENT });
  });
})();
