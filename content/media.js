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

  // A page listener rather than a chrome.commands shortcut: only a key press the page itself
  // receives lets Chrome open the floating window.
  addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyP' || e.repeat) return;
    e.preventDefault();
    e.stopPropagation();
    KR.toggleFloat();
  }, true);

  for (const type of ['enterpictureinpicture', 'leavepictureinpicture']) {
    document.addEventListener(type, () => KR.refreshControls(), true);
  }

  // Some sites use a new player for each clip: move the floating window along to it.
  let moving = false;
  setInterval(async () => {
    const floating = document.pictureInPictureElement;
    if (!floating || moving) return;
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
  // The video's sound goes: video → tone → gain → limiter → speakers. Rerouting a video can't be
  // undone, so it only happens once a boost is on, and at 100% the sound passes straight through.

  const TONES = {
    normal: { type: 'peaking', frequency: 1000, Q: 1, gain: 0 },
    voice: { type: 'peaking', frequency: 2200, Q: 0.8, gain: 7 }, // lifts speech
    bass: { type: 'lowshelf', frequency: 180, Q: 1, gain: 8 },
  };

  let audio = null; // { ctx, input, tone, gain, limiter, boosted }
  const routed = new WeakSet();
  const refused = new WeakSet();

  const wantsBoost = () => KR.settings.volume !== 100 || KR.settings.sound !== 'normal';

  function createAudio() {
    const ctx = new AudioContext();
    const input = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor(); // holds peaks back, so loud parts distort less
    limiter.threshold.value = -3;
    limiter.knee.value = 3;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    tone.connect(gain).connect(limiter).connect(ctx.destination);
    input.connect(ctx.destination);
    return { ctx, input, tone, gain, limiter, boosted: false };
  }

  function applySound() {
    if (!audio) return;
    const boost = wantsBoost();
    if (boost !== audio.boosted) {
      audio.input.disconnect();
      audio.input.connect(boost ? audio.tone : audio.ctx.destination);
      audio.boosted = boost;
    }
    const tone = TONES[KR.settings.sound] || TONES.normal;
    audio.tone.type = tone.type;
    audio.tone.frequency.value = tone.frequency;
    audio.tone.Q.value = tone.Q;
    audio.tone.gain.value = tone.gain;
    const percent = Math.min(600, Math.max(100, Number(KR.settings.volume) || 100));
    audio.gain.gain.setTargetAtTime(percent / 100, audio.ctx.currentTime, 0.03); // no click
  }

  function boostTick() {
    if (audio && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    if (!wantsBoost()) return;
    const video = KR.findActiveVideo();
    if (!video || !video.readyState || routed.has(video) || refused.has(video)) return;
    if (!audio) {
      if (!navigator.userActivation.hasBeenActive) return; // Chrome keeps sound off until you click or type
      audio = createAudio();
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
