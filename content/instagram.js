// Keep Rolling — Instagram: Reels auto-advance.
(function () {
  const KR = globalThis.KR;
  // Only the Reels feed; a single /reel/<id> page has nothing to move to.
  const REELS_PATH = /^\/reels\//;
  const NEXT_SELECTORS = ['[aria-label="Navigate to next Reel"]'];
  const LIKE = 'svg[aria-label="Like"], svg[aria-label="Unlike"]';
  const COMMENT = 'svg[aria-label="Comment"]';

  const isReelsPage = () => REELS_PATH.test(location.pathname);

  KR.loadSettings().then(() => {
    const nextReel = (video) => {
      if (!KR.clickFirst(NEXT_SELECTORS)) KR.scrollToNext(video);
    };

    KR.watchVideoEnd({
      isActivePage: () => KR.settings.instagram.reels && isReelsPage(),
      onEnd: nextReel,
    });

    // Move past sponsored Reels after the chosen wait (opt-in).
    KR.watchSponsored({ site: 'instagram', isPage: isReelsPage, likeSel: LIKE, advance: nextReel });

    KR.watchUsage({ site: 'instagram', isPage: isReelsPage });
    KR.mountControls({ site: 'instagram', feature: 'reels', isPage: isReelsPage, likeSel: LIKE, commentSel: COMMENT });
  });
})();
