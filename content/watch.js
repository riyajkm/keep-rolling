// Keep Rolling — counts clips and time on the site, and shows the break card.
// Only totals are kept (date, site, clips, seconds), on this device. Never links or titles.
(function () {
  const KR = globalThis.KR;
  const U = globalThis.KRUsage;
  const TICK_MS = 1000;
  const FLUSH_MS = 5000;
  const COUNT_AFTER_S = 2; // a clip counts once it has played this long
  const IDLE_MS = 60000; // no video playing and no input for this long: you've walked away

  const SITE_NAMES = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook' };

  const CSS = `
  .kr-break { width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 24px;
    border: 0; box-sizing: border-box; background: rgba(8,12,13,.97); color: #dee3e5;
    font: 400 14px/22px Roboto, "Segoe UI", system-ui, sans-serif; outline: none; }
  .kr-break[open] { display: grid; place-items: center; }
  .kr-break::backdrop { background: #080c0d; }
  .kr-break-body { width: min(360px, 100%); display: flex; flex-direction: column; gap: 20px; }
  .kr-break h2 { all: unset; display: block; font-size: 24px; line-height: 32px; font-weight: 500; color: #dee3e5; }
  .kr-break-list { display: flex; flex-direction: column; border-radius: 12px; background: #11292e; padding: 6px 0; }
  .kr-break-row { display: flex; justify-content: space-between; gap: 16px; padding: 7px 18px; color: #cde7ed; }
  .kr-break-row span:last-child { color: #c2c7c9; font-variant-numeric: tabular-nums; }
  .kr-break-actions { display: flex; gap: 8px; }
  .kr-break button { all: unset; box-sizing: border-box; flex: 1; height: 44px; border-radius: 12px; text-align: center;
    font-weight: 500; cursor: pointer; font-variant-numeric: tabular-nums; }
  .kr-break .kr-leave { background: #75d4e6; color: #00363f; }
  .kr-break .kr-leave:hover { background: #92e2f1; }
  .kr-break .kr-stay { border: 1px solid #637b80; color: #75d4e6; }
  .kr-break .kr-stay:hover { background: rgba(117,212,230,.1); }
  .kr-break .kr-stay:disabled { color: #8a9598; border-color: #3a4749; background: none; cursor: default; }
  .kr-break button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  `;

  let usage; // latest totals from storage
  let card = null; // the open break card

  // Talks to the background. After the extension is reloaded, old pages lose the connection.
  function send(msg) {
    try {
      return chrome.runtime.sendMessage(msg).catch(() => undefined);
    } catch (e) {
      return Promise.resolve(undefined);
    }
  }

  const stopReason = () => U.stopReason(usage, KR.settings, Date.now());

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function pauseAll() {
    for (const v of document.querySelectorAll('video')) if (!v.paused) v.pause();
  }

  function showBreak(reason, onContinue) {
    const now = Date.now();
    const run = U.currentRun(usage, now);
    const today = U.summary(usage, now);
    let left = reason === 'limit' ? U.LIMIT_WAIT : U.breakWait(today);
    let dismissed = false;

    if (!document.getElementById('kr-break-style')) {
      const style = el('style');
      style.id = 'kr-break-style';
      style.textContent = CSS;
      document.documentElement.appendChild(style);
    }

    card = el('dialog', 'kr-break');
    card.tabIndex = -1;
    card.setAttribute('aria-labelledby', 'kr-break-title');
    const body = el('div', 'kr-break-body');
    const title = el('h2', '', {
      limit: `Today’s limit was ${U.dailyLimit(KR.settings.daily, now)} min`,
      plan: `You planned ${U.formatClips(run.plan)}`,
      break: `${U.formatClips(run.clips)} in ${U.formatTime(run.seconds)}`,
    }[reason]);
    title.id = 'kr-break-title';

    const list = el('div', 'kr-break-list');
    const textRow = (name, text) => {
      const r = el('div', 'kr-break-row');
      r.append(el('span', '', name), el('span', '', text));
      list.append(r);
    };
    const row = (name, s) => textRow(name, `${U.formatClips(s.clips)} · ${U.formatTime(s.seconds)}`);
    if (reason === 'limit') textRow('Shorts and Reels today', U.formatTime(today.feedSeconds));
    if (reason === 'plan') row('Watched', run);
    const used = U.SITES.filter((s) => today.sites[s].seconds > 0 || today.sites[s].clips > 0);
    for (const s of used) row(`${SITE_NAMES[s]} today`, today.sites[s]);
    if (used.length > 1) row('Total today', today);
    if (today.breaks) textRow('Earlier breaks', `Left ${today.left} of ${today.breaks}`);

    const actions = el('div', 'kr-break-actions');
    const leave = el('button', 'kr-leave', 'Close this tab');
    const stay = el('button', 'kr-stay');
    leave.type = 'button';
    stay.type = 'button';
    actions.append(leave, stay);
    body.append(title, list, actions);
    card.append(body);

    const label = () => {
      stay.disabled = left > 0;
      const text = reason === 'limit' ? '5 more minutes' : 'Keep watching';
      stay.textContent = left > 0 ? `${text} (${left})` : text;
    };
    label();
    const timer = setInterval(() => {
      if (document.hidden) return; // the wait only runs while you can see it
      left -= 1;
      label();
      if (left <= 0) clearInterval(timer);
    }, 1000);

    leave.addEventListener('click', () => send({ type: 'kr-close-tab' }));
    stay.addEventListener('click', () => card.close());
    card.addEventListener('cancel', (e) => { if (left > 0) e.preventDefault(); });
    // Keep keys and scrolling away from the site behind the card.
    for (const type of ['keydown', 'keyup', 'click', 'pointerdown', 'mousedown']) {
      card.addEventListener(type, (e) => e.stopPropagation());
    }
    card.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });

    card.addEventListener('close', () => {
      // Chrome lets a second Escape close any dialog. Not before the wait is over.
      if (left > 0 && !dismissed && card.isConnected) {
        card.showModal();
        card.focus();
        return;
      }
      clearInterval(timer);
      card.remove();
      card = null;
      if (dismissed) return;
      const pastLimit = reason === 'limit';
      usage = U.endRun(usage, Date.now(), { pastLimit }); // straight away here; the background saves it
      send({ type: 'kr-break-done', pastLimit });
      onContinue();
    });

    // Answered in another window: close here too, without counting it twice or starting the video.
    card.dismiss = () => { dismissed = true; card.close(); };

    KR.askChoice.hide();
    pauseAll();
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    document.documentElement.appendChild(card);
    card.showModal();
    card.focus(); // not a button, so a stray Space or Enter can't close the tab
    console.info('[Keep Rolling] time for a break');
  }

  KR.isOnBreak = () => Boolean(card);

  // Shows the break card if one is due. Returns true if it did; onContinue runs on "Keep watching".
  KR.takeBreakIfDue = function (onContinue) {
    if (card) return true;
    const reason = stopReason();
    if (!reason || KR.session.stopped || KR.isTypingTarget(document.activeElement)) return false;
    showBreak(reason, onContinue);
    return true;
  };

  // Asks once, when a new run of Shorts/Reels starts. The video keeps playing, and no answer
  // means no plan.
  let usageLoaded = false;
  let askedAt = 0;
  function askPlanIfNew() {
    const now = Date.now();
    const run = U.currentRun(usage, now);
    if (!KR.settings.askPlan || !usageLoaded || card || KR.session.stopped) return;
    if (run.asked || run.clips > 0 || now - askedAt < U.RUN_GAP_MS || stopReason()) return;
    askedAt = now;
    const save = (clips) => {
      usage = U.setPlan(usage, clips, Date.now());
      send({ type: 'kr-plan', clips });
    };
    save(0);
    KR.askChoice('How many clips this time?', [5, 10, 20], (clips) => {
      save(clips);
      KR.toast(`You’ll get a break after ${U.formatClips(clips)}`);
    });
  }

  // isPage(): true on the Shorts/Reels page. Time elsewhere on the site counts toward the
  // day's total but not toward a break.
  KR.watchUsage = function ({ site, isPage }) {
    let lastInput = Date.now();
    let lastTick = Date.now();
    let lastFlush = Date.now();
    let pending = { clips: 0, seconds: 0, feedSeconds: 0 };
    let clip = null; // { el, src, duration, time, played, counted }

    // Kept to explain a clip that leaves early.
    let lastAction = 0;
    let lastResize = 0;
    let lastReturn = 0;
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
      addEventListener(type, () => { lastAction = Date.now(); }, { capture: true, passive: true });
    }
    addEventListener('resize', () => { lastResize = Date.now(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) lastReturn = Date.now(); });

    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) {
      addEventListener(type, () => { lastInput = Date.now(); }, { capture: true, passive: true });
    }

    chrome.storage.local.get('usage', (data) => {
      usage = usage || (data && data.usage);
      usageLoaded = true;
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.usage) return;
      usage = changes.usage.newValue;
      if (card && card.open && !stopReason()) card.dismiss();
    });

    function flush() {
      lastFlush = Date.now();
      if (!pending.clips && !pending.seconds) return;
      const delta = pending;
      pending = { clips: 0, seconds: 0, feedSeconds: 0 };
      send({ type: 'kr-usage', site, ...delta });
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    addEventListener('pagehide', flush);

    function trackClip(seconds) {
      const v = KR.findActiveVideo();
      if (!v || !isFinite(v.duration)) return;
      const now = { el: v, src: v.currentSrc, duration: v.duration };
      const same = KR.isSameClip(clip, now);
      const replayed = same && v.currentTime < 1.5 && clip.time > v.currentTime + 1;
      if (!same) {
        const at = Date.now();
        const why = U.earlyMove({ clip, ours: KR.lastMove, lastInput: lastAction, now: at });
        if (why) {
          send({ type: 'kr-early-move', move: { at, site, why, time: Math.round(clip.time), duration: Math.round(clip.duration),
            resized: at - lastResize < 4000, returned: at - lastReturn < 4000 } });
        }
        clip = { ...now, played: 0, counted: false };
      }
      clip.time = v.currentTime;

      // Between clips is the moment for a break, whether you swiped or the clip looped.
      if ((!same || replayed) && KR.takeBreakIfDue(() => v.play().catch(() => {}))) return;

      if (!v.paused) {
        clip.played += seconds;
        askPlanIfNew();
      }
      if (!clip.counted && clip.played >= COUNT_AFTER_S) {
        clip.counted = true;
        pending.clips += 1;
        flush();
      }
    }

    setInterval(() => {
      const now = Date.now();
      const seconds = Math.min(2, (now - lastTick) / 1000); // a sleeping laptop isn't watch time
      lastTick = now;
      if (card && !card.isConnected) card = null; // the site removed it
      if (card) {
        pauseAll();
        return;
      }
      if (KR.isUnwatched()) return;

      const playing = [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);
      if (playing || now - lastInput < IDLE_MS) {
        pending.seconds += seconds;
        if (isPage()) pending.feedSeconds += seconds;
      }
      if (isPage()) trackClip(seconds);
      else {
        clip = null;
        KR.askChoice.hide();
      }
      if (now - lastFlush >= FLUSH_MS) flush();
    }, TICK_MS);
  };
})();
