// Keep Rolling — floats the main video of any page, or puts it back. Run once in the tab by the
// popup or the shortcut. The value of the last expression goes back to the caller.
(async () => {
  if (document.pictureInPictureElement) {
    await document.exitPictureInPicture();
    return 'closed';
  }
  if (document.querySelector('.kr-break[open]')) return 'none';
  const size = (v) => {
    const r = v.getBoundingClientRect();
    return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
  };
  const score = (v) => size(v) * (v.paused ? 1 : 2); // the biggest one, preferring one that plays
  const video = [...document.querySelectorAll('video')]
    .filter((v) => v.readyState > 0 && size(v) > 0).sort((a, b) => score(b) - score(a))[0];
  if (!video) return 'none';
  try {
    video.disablePictureInPicture = false;
    await video.requestPictureInPicture();
    return 'floating';
  } catch (err) {
    return `failed: ${err.message}`;
  }
})();
