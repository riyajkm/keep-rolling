// Keep Rolling — on-video controls (Auto on/off, speed, float), styled per site.
// Inserted at the top of the site's own action column (Like / Comment / Share).
// If that column can't be found, a small floating pill is pinned to the video instead.
(function () {
  const KR = globalThis.KR;
  const SPEEDS = [1, 1.25, 1.5, 2];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Stroke icons on a 24px grid, built with DOM calls (YouTube blocks innerHTML via Trusted Types).
  const ICONS = {
    auto: ['M6 5l6 6 6-6', 'M6 12l6 6 6-6'],
    speed: ['M4.6 17.5a9 9 0 1 1 14.8 0', 'M12 14l4.5-4.5', 'M12 14.01v-.01'],
    float: ['M20 11V6.5A1.5 1.5 0 0 0 18.5 5h-13A1.5 1.5 0 0 0 4 6.5v10A1.5 1.5 0 0 0 5.5 18H10', 'M13 14h7v5h-7z'],
    slash: ['M4 4l16 16'],
  };

  function icon(paths, withSlash) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of withSlash ? paths.concat(ICONS.slash) : paths) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  const CSS = `
  .kr-controls { display: flex; flex-direction: column; align-items: center; }
  .kr-controls.kr-float {
    position: fixed; z-index: 2147483000; flex-direction: row; gap: 6px;
    padding: 4px; border-radius: 999px; background: rgba(0,0,0,.45);
  }
  .kr-item {
    all: unset; box-sizing: border-box; display: flex; flex-direction: column;
    align-items: center; cursor: pointer; -webkit-tap-highlight-color: transparent;
  }
  .kr-icon { display: flex; align-items: center; justify-content: center; }
  .kr-icon svg { width: 24px; height: 24px; fill: none; stroke: currentColor;
    stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .kr-label { text-align: center; white-space: nowrap; }
  .kr-item:focus-visible { outline: 2px solid #fff; outline-offset: 2px; border-radius: 8px; }

  /* YouTube Shorts: 48px circle, Roboto label below, in the colour of YouTube's own
     Like label (--kr-ink), which changes with its light and dark themes */
  .kr-yt .kr-item { padding-bottom: 8px; }
  .kr-yt .kr-icon { width: 48px; height: 48px; border-radius: 50%; color: var(--kr-ink, #fff);
    background: color-mix(in srgb, var(--kr-ink, #fff) 10%, transparent); transition: background-color .15s, color .15s; }
  .kr-yt .kr-item:hover .kr-icon { background: color-mix(in srgb, var(--kr-ink, #fff) 20%, transparent); }
  .kr-yt .kr-item.kr-on .kr-icon { background: var(--kr-ink, #f1f1f1); color: var(--kr-paper, #0f0f0f); }
  .kr-yt .kr-label { margin-top: 4px; font: 12px/18px Roboto, Arial, sans-serif; color: var(--kr-ink, #fff); }

  /* Instagram Reels: bare outline icons, system-font label */
  .kr-ig .kr-item { padding: 8px 8px 0; margin-bottom: 12px; color: #f5f5f5; }
  .kr-ig .kr-item:hover { opacity: .7; }
  .kr-ig .kr-label { margin-top: 4px; font: 12px/16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }

  /* Facebook Reels: bare icons, semibold Segoe UI label; "on" uses Facebook blue */
  .kr-fb .kr-item { width: 48px; height: 64px; padding-top: 12px; color: #fff; }
  .kr-fb .kr-item:hover { opacity: .8; }
  .kr-fb .kr-item.kr-on .kr-icon { color: #0866ff; }
  .kr-fb .kr-label { margin-top: 4px; font: 600 12px/16px "Segoe UI Historic", "Segoe UI", Helvetica, Arial, sans-serif; color: #fff; }

  /* Off state everywhere: slashed icon, dimmed */
  .kr-item.kr-off .kr-icon { opacity: .65; }

  /* Sponsored-clip countdown pill */
  .kr-ad-pill {
    position: fixed; z-index: 2147483000; transform: translateX(-50%);
    display: flex; align-items: center; gap: 10px;
    padding: 6px 6px 6px 14px; border-radius: 999px;
    background: rgba(0,0,0,.72); color: #fff;
    font: 500 13px/20px Roboto, "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums; pointer-events: auto;
  }
  .kr-toast {
    position: fixed; z-index: 2147483000; left: 50%; bottom: 32px; transform: translateX(-50%);
    padding: 10px 18px; border-radius: 12px; background: #11292e; color: #cde7ed;
    font: 500 13px/20px Roboto, "Segoe UI", system-ui, sans-serif; pointer-events: none;
  }
  /* "How many clips this time?" */
  .kr-ask {
    position: fixed; z-index: 2147483000; left: 50%; bottom: 32px; transform: translateX(-50%);
    display: flex; align-items: center; gap: 6px; padding: 8px 8px 8px 18px; border-radius: 16px;
    background: #11292e; color: #cde7ed; white-space: nowrap;
    font: 500 14px/20px Roboto, "Segoe UI", system-ui, sans-serif;
  }
  .kr-ask span { margin-right: 6px; }
  .kr-ask button { all: unset; box-sizing: border-box; min-width: 40px; height: 36px; padding: 0 12px; border-radius: 10px;
    text-align: center; cursor: pointer; background: #004f5b; color: #cde7ed; }
  .kr-ask button:hover { background: #00616f; }
  .kr-ask button.kr-quiet { background: none; color: #75d4e6; }
  .kr-ask button.kr-quiet:hover { background: rgba(117,212,230,.1); }
  .kr-ask button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .kr-ad-pill button {
    all: unset; cursor: pointer; padding: 2px 12px; border-radius: 999px;
    background: rgba(255,255,255,.18); font-weight: 600;
  }
  .kr-ad-pill button:hover { background: rgba(255,255,255,.3); }
  .kr-ad-pill button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  `;

  function ensureStyle() {
    if (document.getElementById('kr-style')) return;
    const style = document.createElement('style');
    style.id = 'kr-style';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function speedLabel(s) {
    return `${s}x`;
  }

  // Stop the site from treating our clicks as "pause video" or "open reel".
  function shield(el) {
    for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick']) {
      el.addEventListener(type, (e) => e.stopPropagation());
    }
  }

  function makeItem(onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kr-item';
    const iconBox = document.createElement('span');
    iconBox.className = 'kr-icon';
    const label = document.createElement('span');
    label.className = 'kr-label';
    btn.append(iconBox, label);
    shield(btn);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      onClick();
    });
    return btn;
  }

  // Countdown shown on a sponsored clip: "Ad · next in 3" with a Stay button.
  let pill = null;
  let pillStay = null;
  KR.adCountdown = {
    show(anchor, secondsLeft, paused, onStay) {
      ensureStyle();
      if (!pill || !pill.isConnected) {
        pill = document.createElement('div');
        pill.className = 'kr-ad-pill';
        pill.setAttribute('role', 'status');
        pill.setAttribute('aria-live', 'polite');
        const text = document.createElement('span');
        const stay = document.createElement('button');
        stay.type = 'button';
        stay.textContent = 'Stay';
        stay.title = 'Watch this ad, don’t skip it';
        stay.addEventListener('click', (e) => {
          e.preventDefault();
          if (pillStay) pillStay();
          KR.adCountdown.hide();
        });
        pill.append(text, stay);
        shield(pill);
        document.body.appendChild(pill);
      }
      pillStay = onStay;
      const s = Math.max(0, Math.ceil(secondsLeft));
      pill.firstChild.textContent = paused ? 'Ad · paused' : `Ad · next in ${s}`;
      const r = anchor.getBoundingClientRect();
      pill.style.left = `${r.left + r.width / 2}px`;
      pill.style.top = `${Math.max(8, r.top + 12)}px`;
      pill.style.display = '';
    },
    hide() {
      if (pill) pill.style.display = 'none';
    },
  };

  // Short message at the bottom of the page.
  let toastEl = null;
  let toastTimer = 0;
  KR.toast = function (text) {
    ensureStyle();
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div');
      toastEl.className = 'kr-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.display = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.display = 'none'; }, 3500);
  };

  // A question with a few numbers to pick from. It never takes the focus or stops the video,
  // and goes away by itself.
  const ASK_MS = 15000;
  let askEl = null;
  let askTimer = 0;
  KR.askChoice = function (text, choices, onPick) {
    ensureStyle();
    KR.askChoice.hide();
    askEl = document.createElement('div');
    askEl.className = 'kr-ask';
    askEl.setAttribute('role', 'group');
    askEl.setAttribute('aria-label', text);
    const label = document.createElement('span');
    label.textContent = text;
    askEl.append(label);
    const add = (name, className, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = name;
      button.addEventListener('click', () => { KR.askChoice.hide(); onClick(); });
      askEl.append(button);
    };
    for (const n of choices) add(String(n), '', () => onPick(n));
    add('No plan', 'kr-quiet', () => {});
    shield(askEl);
    document.body.appendChild(askEl);
    const expire = () => {
      if (askEl && askEl.matches(':hover, :focus-within')) askTimer = setTimeout(expire, 3000);
      else KR.askChoice.hide();
    };
    askTimer = setTimeout(expire, ASK_MS);
  };
  KR.askChoice.hide = function () {
    clearTimeout(askTimer);
    if (askEl) askEl.remove();
    askEl = null;
  };

  /**
   * site:        'youtube' | 'instagram' | 'facebook'
   * feature:     settings key under the site that Auto toggles ('shorts' or 'reels')
   * isPage():    true on the Shorts/Reels page (whether or not Auto is on)
   * likeSel:     selector for the site's Like control
   * commentSel:  selector for the site's Comment control (used to find the column)
   */
  KR.mountControls = function ({ site, feature, isPage, likeSel, commentSel }) {
    const themeClass = { youtube: 'kr-yt', instagram: 'kr-ig', facebook: 'kr-fb' }[site];
    let floating = null;
    KR.isFeedPage = isPage;

    function render(root) {
      const on = Boolean(KR.settings[site][feature]);
      const speed = Number(KR.settings.speed) || 1;
      const [autoBtn, speedBtn, floatBtn] = root.children;

      const done = on && KR.session.stopped;
      const running = on && !done;
      const limit = Number(KR.settings.stopAfter.videos) || 0;
      let label = 'Off';
      if (done) label = 'Done';
      else if (on) label = limit > 0 ? `${KR.session.count}/${limit}` : 'Auto';

      autoBtn.classList.toggle('kr-on', running);
      autoBtn.classList.toggle('kr-off', !running);
      autoBtn.setAttribute('aria-pressed', String(running));
      autoBtn.setAttribute('aria-label', done
        ? 'Keep Rolling: stop-after limit reached, click to start again'
        : `Keep Rolling: auto-next is ${on ? 'on' : 'off'}`);
      autoBtn.title = done
        ? 'Limit reached (click to keep going)'
        : on ? 'Auto-next on (click to pause)' : 'Auto-next off (click to turn on)';
      autoBtn.firstChild.replaceChildren(icon(ICONS.auto, !running));
      autoBtn.lastChild.textContent = label;

      speedBtn.classList.toggle('kr-on', speed !== 1);
      speedBtn.setAttribute('aria-label', `Keep Rolling: playback speed ${speedLabel(speed)}`);
      speedBtn.title = 'Playback speed (click to change)';
      speedBtn.firstChild.replaceChildren(icon(ICONS.speed, false));
      speedBtn.lastChild.textContent = speedLabel(speed);

      if (!floatBtn) return;
      const floating = Boolean(document.pictureInPictureElement);
      floatBtn.classList.toggle('kr-on', floating);
      floatBtn.setAttribute('aria-pressed', String(floating));
      floatBtn.setAttribute('aria-label', 'Keep Rolling: floating player');
      floatBtn.title = floating ? 'Put the video back' : 'Float this video';
      floatBtn.firstChild.replaceChildren(icon(ICONS.float, false));
      floatBtn.lastChild.textContent = 'Float';
    }

    // Auto button / its shortcut. After the limit is hit, it starts a fresh session instead.
    function toggleAuto() {
      if (KR.settings[site][feature] && KR.session.stopped) {
        const v = KR.findActiveVideo();
        KR.resetSession(v);
        if (v && v.paused) v.play().catch(() => {});
        return;
      }
      const turningOn = !KR.settings[site][feature];
      if (turningOn) KR.resetSession();
      KR.saveSettings((s) => { s[site][feature] = turningOn; });
    }

    // Speed button / its shortcut.
    function cycleSpeed() {
      KR.saveSettings((s) => {
        const i = SPEEDS.indexOf(Number(s.speed));
        s.speed = SPEEDS[(i + 1) % SPEEDS.length];
      });
    }

    function build() {
      const root = document.createElement('div');
      root.className = `kr-controls ${themeClass}`;
      root.append(makeItem(toggleAuto), makeItem(cycleSpeed));
      if (KR.toggleFloat) root.append(makeItem(() => KR.toggleFloat())); // not in the store build
      shield(root);
      render(root);
      return root;
    }

    // Copy the colour of the site's own Like label, and pick a readable colour to go on top of it.
    function matchInk(root, column) {
      const like = column.querySelector(likeSel);
      const text = like && document.createTreeWalker(like, NodeFilter.SHOW_TEXT, (n) => (
        n.nodeValue.trim() && !n.parentElement.closest('style, script') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)).nextNode();
      const ink = text ? getComputedStyle(text.parentElement).color : '';
      const rgb = (ink.match(/[\d.]+/g) || []).map(Number);
      if (!ink.startsWith('rgb') || rgb.length < 3) return;
      const light = rgb[0] * 0.3 + rgb[1] * 0.6 + rgb[2] * 0.1 > 128;
      root.style.setProperty('--kr-ink', ink);
      root.style.setProperty('--kr-paper', light ? '#0f0f0f' : '#ffffff');
    }

    function findColumn(video) {
      let scope = video;
      for (let i = 0; i < 25 && scope; i++, scope = scope.parentElement) {
        if (scope.querySelector(likeSel)) break;
      }
      if (!scope) return null;
      const like = scope.querySelector(likeSel);
      for (let el = like.parentElement; el && el !== scope.parentElement; el = el.parentElement) {
        if (el.querySelector(commentSel)) return el;
      }
      return null;
    }

    function tick() {
      if (!isPage()) {
        if (floating) floating.style.display = 'none';
        return;
      }
      const video = KR.findActiveVideo();
      if (!video) return;
      ensureStyle();

      // Speed applies on Shorts/Reels pages whether Auto is on or off.
      const speed = Number(KR.settings.speed) || 1;
      if (!video.paused && video.playbackRate !== speed) video.playbackRate = speed;

      const column = findColumn(video);
      if (column) {
        if (floating) floating.style.display = 'none';
        let root = column.querySelector(':scope > .kr-controls');
        if (!root) {
          root = build();
          column.prepend(root);
        }
        if (site === 'youtube') matchInk(root, column);
        return;
      }

      // Fallback: floating pill at the video's top-right corner.
      if (!floating || !floating.isConnected) {
        floating = build();
        floating.classList.add('kr-float');
        document.body.appendChild(floating);
      }
      const r = video.getBoundingClientRect();
      floating.style.display = '';
      floating.style.top = `${Math.max(8, r.top + 8)}px`;
      floating.style.left = `${r.right - floating.offsetWidth - 8}px`;
    }

    KR.refreshControls = () => document.querySelectorAll('.kr-controls').forEach(render);
    KR.onSettingsChange(KR.refreshControls);

    // Keyboard shortcuts arrive from background.js (chrome.commands). Only act on Shorts/Reels.
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || msg.type !== 'kr-command' || !isPage()) return;
      if (msg.command === 'toggle-auto') toggleAuto();
      if (msg.command === 'cycle-speed') cycleSpeed();
    });

    setInterval(tick, 500);
  };
})();
