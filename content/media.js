// Keep Rolling — floating player (Chrome's picture-in-picture).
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
})();
