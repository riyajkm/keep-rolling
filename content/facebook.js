// Keep Rolling — Facebook: Reels auto-advance.
(function () {
  const KR = globalThis.KR;
  const REELS_PATH = /^\/reels?\//;
  const NEXT_SELECTORS = ['[aria-label="Next card"]', '[aria-label="Next reel"]'];
  const LIKE = '[aria-label^="Like,"], [aria-label="Like"]';
  const COMMENT = '[aria-label^="Comment"]';

  const isReelsPage = () => REELS_PATH.test(location.pathname);

  KR.loadSettings().then(() => {
    KR.watchVideoEnd({
      isActivePage: () => KR.settings.facebook.reels && isReelsPage(),
      onEnd: () => {
        if (!KR.clickFirst(NEXT_SELECTORS)) KR.pressKey('ArrowDown');
      },
    });

    KR.mountControls({ site: 'facebook', feature: 'reels', isPage: isReelsPage, likeSel: LIKE, commentSel: COMMENT });
  });
})();
