// Keep Rolling — floating player (Chrome's picture-in-picture) and volume boost.
(function () {
  const KR = globalThis.KR;

  // Float the video, or put it back. Chrome only allows this from a click or key press on the page.
  KR.toggleFloat = async function () {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture().catch(() => {});
      return;
    }
    const video = KR.findActiveVideo();
    if (!video || KR.isOnBreak()) return;
    try {
      video.disablePictureInPicture = false;
      await video.requestPictureInPicture();
    } catch (err) {
      console.info('[Keep Rolling] could not float this video:', err.message);
      KR.toast('This video can’t float');
    }
  };

  // Alt+Shift+F where Chrome has no float-video shortcut set. When it
  // is set, Chrome handles the keys itself and the page never sees them.
  addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyF' || e.repeat) return;
    e.preventDefault();
    e.stopPropagation();
    KR.toggleFloat();
  }, true);

  for (const type of ['enterpictureinpicture', 'leavepictureinpicture']) {
    document.addEventListener(type, () => KR.refreshControls(), true);
  }

  // Some sites use a new player for each clip: move the floating window along to it. Only on
  // Shorts/Reels: elsewhere another playing video is just a preview or the next post.
  let moving = false;
  setInterval(async () => {
    const floating = document.pictureInPictureElement;
    if (!floating || moving || !KR.isFeedPage()) return;
    const video = KR.findActiveVideo();
    if (!video || video === floating || video.paused || !video.readyState) return;
    moving = true;
    try {
      video.disablePictureInPicture = false;
      await video.requestPictureInPicture();
    } catch (err) {
      console.info('[Keep Rolling] could not move the floating window:', err.message);
    }
    moving = false;
  }, 300);

  // ---------- Volume boost ----------
  // Sends the video's sound through the chain in sound.js. Rerouting a video can't be undone, so
  // it only happens once a boost is on, and at 100% the sound passes straight through.

  const Sound = globalThis.KRSound;
  let audio = null; // the sound chain, once a boost has been on
  const routed = new WeakSet();
  const refused = new WeakSet();

  const wantsBoost = () => !Sound.isPlain(KR.settings);
  const applySound = () => { if (audio) audio.set(KR.settings); };

  function boostTick() {
    if (audio && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    if (!wantsBoost()) return;
    const video = KR.findActiveVideo();
    if (!video || !video.readyState || routed.has(video) || refused.has(video)) return;
    if (!audio) {
      if (!navigator.userActivation.hasBeenActive) return; // Chrome keeps sound off until you click or type
      audio = Sound.createChain();
      applySound();
    }
    if (audio.ctx.state !== 'running') return; // rerouting now would silence the video
    const allowed = canBoost(video);
    try {
      if (!allowed) throw new Error('its file comes from another domain');
      audio.ctx.createMediaElementSource(video).connect(audio.input);
      routed.add(video);
    } catch (err) {
      refused.add(video);
      console.info('[Keep Rolling] could not boost this video:', err.message);
      KR.toast('This video’s volume can’t be boosted');
    }
  }

  function canBoost(video) {
    return KR.canBoost({ src: video.currentSrc, crossOrigin: video.crossOrigin, origin: location.origin });
  }

  KR.onSettingsChange(() => { applySound(); boostTick(); });
  setInterval(boostTick, 400);
})();
