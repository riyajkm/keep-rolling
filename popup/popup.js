// Keep Rolling — settings panel (toolbar popup and Options page).
// Every change is saved immediately: the popup closes as soon as you click away.
(function () {
  const KR = globalThis.KR;
  const U = globalThis.KRUsage;

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => o[k], obj);
  }
  function setPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], obj)[last] = value;
  }

  // Opened in a tab (Options page) rather than the toolbar popup.
  if (globalThis.chrome && chrome.tabs && chrome.tabs.getCurrent) {
    chrome.tabs.getCurrent((tab) => {
      if (!tab) return;
      document.body.classList.add('in-tab');
      for (const page of document.querySelectorAll('.page')) page.hidden = false; // room for everything
    });
  }

  const savedEl = document.getElementById('saved');
  let savedTimer = 0;

  // ---------- The tab you're on ----------

  // On other websites, Volume and Sound change that one tab instead of the Shorts/Reels setting.
  // The store build has neither, nor the permissions they need.
  const OURS = /^https:\/\/(www\.youtube|www\.instagram|www\.facebook|web\.facebook)\.com\//;
  const TAB_PATHS = ['volume', 'sound'];
  let tab = null; // the web page in front, if there is one
  let tabSound = null; // { volume, sound } when Volume and Sound are for this tab only

  async function findTab() {
    const manifest = chrome.runtime.getManifest();
    if (!(manifest.optional_permissions || []).includes('tabCapture')) return;
    const [front] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!front || !/^https?:/.test(front.url || '')) return;
    tab = front;
    const saved = ((await chrome.storage.session.get('tabSound')).tabSound || {})[tab.id];
    if (saved || !OURS.test(tab.url)) tabSound = saved || { volume: 100, sound: 'normal' };
  }

  function say(text, ms = 1200) {
    savedEl.textContent = text;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { savedEl.textContent = ''; }, ms);
  }

  // Chrome asks for access to tab sound the first time. That has to come straight from the click.
  async function sendTabSound() {
    const wanted = { ...tabSound };
    if (!KRSound.isPlain(wanted) && !(await chrome.permissions.request({ permissions: ['tabCapture'] }))) {
      return 'Chrome needs your OK for this';
    }
    const res = await chrome.runtime.sendMessage({ type: 'kr-tab-sound', tabId: tab.id, ...wanted });
    if (!res || !res.error) return '';
    console.info('[Keep Rolling] could not change the sound of this tab:', res.error);
    return /active stream/i.test(res.error) ? 'Another extension has this sound' : 'Can’t boost this tab';
  }

  const floatRow = document.getElementById('float');
  floatRow.addEventListener('click', async () => {
    if (!tab) return say('Open a page with a video first', 3500);
    try {
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/float.js'] });
      if (result === 'none') say('No video found here', 3000);
      else if (String(result).startsWith('failed')) say('This video can’t float', 3000);
      else say(result === 'closed' ? 'Put back' : 'Floating');
    } catch (err) {
      say('Can’t float on this page', 3000);
    }
  });

  function start(stored) {
    let settings = KR.mergeSettings(KR.DEFAULTS, stored);
    const controls = document.querySelectorAll('input[data-path], select[data-path]');
    const steppers = document.querySelectorAll('.stepper');
    const stepsOf = (el) => el.dataset.steps.split(',').map(Number);
    const isTab = (path) => Boolean(tabSound) && TAB_PATHS.includes(path);
    const holder = (path) => (isTab(path) ? tabSound : settings); // where a control's value lives
    const save = async (path) => {
      if (!isTab(path)) {
        chrome.storage.local.set({ settings });
        say('Saved');
        return;
      }
      const problem = await sendTabSound();
      if (!problem) return;
      tabSound = { volume: 100, sound: 'normal' };
      render();
      say(problem, 4000);
    };
    for (const hint of document.querySelectorAll('[data-tab-hint]')) hint.textContent = tabSound ? 'This tab' : '';

    // Features that need a permission this build doesn't have (store build: no debugger).
    if (!KR.canTrustedClick()) {
      for (const row of document.querySelectorAll('[data-needs="debugger"]')) row.remove();
    }
    // The store build has no volume boost or floating player.
    if (!globalThis.KRSound) {
      for (const row of document.querySelectorAll('[data-needs="media"]')) row.remove();
    }

    // The daily limit can be lowered at any time, but raising it or turning it off waits a day.
    const daily = document.getElementById('daily');
    const limitName = (m) => (m ? `${m} min` : 'no limit');
    const renderLimits = () => {
      const limit = U.dailyLimit(settings.daily, Date.now());
      daily.value = String(limit);
      const waiting = settings.daily.from && limit === settings.daily.minutes && settings.daily.next !== limit;
      document.getElementById('daily-note').textContent = waiting
        ? `Changes to ${limitName(settings.daily.next)} tomorrow. Today it stays at ${limitName(limit)}.`
        : 'Lowering the daily limit works at once. Raising it or turning it off starts tomorrow.';
      const on = [settings.breaks.clips || settings.breaks.minutes, settings.askPlan, limit].filter(Boolean).length;
      document.getElementById('limits-state').textContent = on ? `${on} on` : 'Off';
    };
    daily.addEventListener('change', () => {
      settings.daily = U.changeDailyLimit(settings.daily, Number(daily.value), Date.now());
      renderLimits();
      save();
    });

    const render = () => {
      renderLimits();
      for (const el of controls) {
        const value = getPath(holder(el.dataset.path), el.dataset.path);
        if (el.type === 'checkbox') {
          el.checked = Boolean(value);
          continue;
        }
        // Keep a saved value that isn't in the menu (older versions allowed any multiple of 5).
        if (![...el.options].some((o) => o.value === String(value))) {
          el.add(new Option(`${value} ${el.dataset.unit || ''}`.trim(), String(value)));
        }
        el.value = String(value);
      }
      for (const el of steppers) {
        const steps = stepsOf(el);
        const value = getPath(holder(el.dataset.path), el.dataset.path);
        el.querySelector('output').textContent = `${value}${el.dataset.suffix}`;
        el.querySelector('[data-step="-1"]').disabled = value <= steps[0];
        el.querySelector('[data-step="1"]').disabled = value >= steps[steps.length - 1];
      }
    };

    for (const el of steppers) {
      el.addEventListener('click', (e) => {
        const button = e.target.closest('[data-step]');
        if (!button) return;
        const steps = stepsOf(el);
        const i = steps.indexOf(getPath(holder(el.dataset.path), el.dataset.path)) + Number(button.dataset.step);
        setPath(holder(el.dataset.path), el.dataset.path, steps[Math.min(steps.length - 1, Math.max(0, i))]);
        render();
        save(el.dataset.path);
      });
    }

    for (const el of controls) {
      el.addEventListener('change', () => {
        setPath(holder(el.dataset.path), el.dataset.path, el.type === 'checkbox' ? el.checked
          : el.dataset.type === 'text' ? el.value : Number(el.value));
        renderLimits();
        save(el.dataset.path);
      });
    }
    render();

    // Pick up changes made elsewhere (on-video buttons, shortcuts), so saving here never undoes them.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.settings) return;
      settings = KR.mergeSettings(KR.DEFAULTS, changes.settings.newValue);
      render();
    });

    document.getElementById('shortcuts').addEventListener('click', () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
    document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  }

  // Show the shortcuts Chrome has really set: it refuses some, and you can change them.
  if (globalThis.chrome && chrome.commands) {
    chrome.commands.getAll((commands) => {
      for (const hint of document.querySelectorAll('[data-command]')) {
        const command = commands.find((c) => c.name === hint.dataset.command);
        if (command) hint.textContent = command.shortcut || 'No shortcut';
      }
    });
  }

  // ---------- Sub-pages ----------

  let openedFrom = null;
  function showPage(name) {
    for (const page of document.querySelectorAll('.page')) page.hidden = page.dataset.page !== name;
    if (name === 'main') { if (openedFrom) openedFrom.focus(); } else document.querySelector(`[data-page="${name}"] .back`).focus();
  }
  for (const row of document.querySelectorAll('[data-open]')) {
    row.addEventListener('click', () => { openedFrom = row; showPage(row.dataset.open); });
  }
  for (const back of document.querySelectorAll('.back')) back.addEventListener('click', () => showPage('main'));

  // ---------- Watch history ----------

  const describe = (s) => (s.clips || s.seconds ? `${U.formatClips(s.clips)} · ${U.formatTime(s.seconds)}` : 'None');

  function makeRow(icon, name, value) {
    const row = document.createElement('div');
    row.className = 'row';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', icon);
    svg.append(use);
    const label = document.createElement('span');
    label.textContent = name;
    const out = document.createElement('output');
    out.textContent = value;
    row.append(svg, label, out);
    return row;
  }

  function renderUsage(usage) {
    const now = Date.now();
    const today = U.summary(usage, now);
    document.getElementById('today').textContent = `${U.formatClips(today.clips)} · ${U.formatTime(today.seconds)}`;
    for (const out of document.querySelectorAll('[data-site]')) out.textContent = describe(today.sites[out.dataset.site]);
    document.getElementById('breaks').textContent = today.breaks
      ? `Left ${today.left} of ${today.breaks} ${today.breaks === 1 ? 'break' : 'breaks'}` : 'No breaks';

    const rows = U.lastDays(usage, now, 7).map((d, i) => makeRow('#i-calendar', i === 0 ? 'Today' : i === 1 ? 'Yesterday'
      : d.date.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' }), describe(d)));
    document.getElementById('week').replaceChildren(...rows);
  }

  // ---------- Clips that left early ----------

  const SITE = { youtube: ['YouTube', '#i-shorts'], instagram: ['Instagram', '#i-camera'], facebook: ['Facebook', '#i-people'] };
  function renderMoves(moves) {
    const rows = (moves || []).map((m) => {
      const [name, icon] = SITE[m.site] || SITE.youtube;
      const why = m.why === 'sponsored' ? 'Sponsored' : m.resized ? 'Page resized'
        : m.returned ? 'Tab reopened' : 'Site moved';
      const time = new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return makeRow(icon, `${name}, ${time}`, `${why} · ${m.time} of ${m.duration} sec`);
    });
    document.getElementById('moves').replaceChildren(...(rows.length ? rows : [makeRow('#i-skip', 'None yet', '')]));
  }

  // Clearing can't be undone, so it takes a second click.
  const clear = document.getElementById('clear');
  const clearLabel = clear.querySelector('span');
  let clearTimer = 0;
  clear.addEventListener('click', () => {
    clearTimeout(clearTimer);
    if (clear.dataset.sure) {
      chrome.runtime.sendMessage({ type: 'kr-clear-usage' });
      delete clear.dataset.sure;
      clearLabel.textContent = Number(document.getElementById('daily').value)
        ? 'Cleared, but today still counts to your limit' : 'History cleared';
    } else {
      clear.dataset.sure = 'yes';
      clearLabel.textContent = 'Click again to clear all history';
    }
    clearTimer = setTimeout(() => { delete clear.dataset.sure; clearLabel.textContent = 'Clear history'; }, 4000);
  });

  // Works in the extension, and with a stub when previewed as a plain file.
  if (globalThis.chrome && chrome.storage && chrome.storage.local) {
    findTab().catch(() => {}).then(() => chrome.storage.local.get(['settings', 'usage', 'moves'], (data) => {
      start(data && data.settings);
      renderUsage(data && data.usage);
      renderMoves(data && data.moves);
    }));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.usage) renderUsage(changes.usage.newValue);
      if (area === 'local' && changes.moves) renderMoves(changes.moves.newValue);
    });
  } else {
    globalThis.chrome = { storage: { local: { set() {} }, onChanged: { addListener() {} } }, tabs: { create() {} } };
    start(undefined);
    renderUsage(undefined);
    renderMoves(undefined);
  }
})();
