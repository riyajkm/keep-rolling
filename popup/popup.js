// Keep Rolling — settings panel (toolbar popup and Options page).
// Every change is saved immediately: the popup closes as soon as you click away.
(function () {
  const KR = globalThis.KR;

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
    chrome.tabs.getCurrent((tab) => { if (tab) document.body.classList.add('in-tab'); });
  }

  const SPEEDS = [1, 1.25, 1.5, 2]; // same steps as the on-video button (content/ui.js)
  const speedEl = document.getElementById('speed');
  const slower = document.getElementById('slower');
  const faster = document.getElementById('faster');
  const savedEl = document.getElementById('saved');
  let savedTimer = 0;

  function start(stored) {
    let settings = KR.mergeSettings(KR.DEFAULTS, stored);
    const controls = document.querySelectorAll('[data-path]');
    const save = () => {
      chrome.storage.local.set({ settings });
      savedEl.textContent = 'Saved';
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => { savedEl.textContent = ''; }, 1200);
    };

    // Features that need a permission this build doesn't have (store build: no debugger).
    if (!KR.canTrustedClick()) {
      for (const row of document.querySelectorAll('[data-needs="debugger"]')) row.remove();
    }

    const render = () => {
      for (const el of controls) {
        const value = getPath(settings, el.dataset.path);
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
      speedEl.textContent = `${settings.speed}x`;
      slower.disabled = settings.speed <= SPEEDS[0];
      faster.disabled = settings.speed >= SPEEDS[SPEEDS.length - 1];
    };

    const stepSpeed = (dir) => {
      const i = SPEEDS.indexOf(Number(settings.speed)) + dir;
      settings.speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i))];
      render();
      save();
    };
    slower.addEventListener('click', () => stepSpeed(-1));
    faster.addEventListener('click', () => stepSpeed(1));

    for (const el of controls) {
      el.addEventListener('change', () => {
        setPath(settings, el.dataset.path, el.type === 'checkbox' ? el.checked : Number(el.value));
        save();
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

  // Works in the extension, and with a stub when previewed as a plain file.
  if (globalThis.chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('settings', (data) => start(data && data.settings));
  } else {
    globalThis.chrome = { storage: { local: { set() {} }, onChanged: { addListener() {} } }, tabs: { create() {} } };
    start(undefined);
  }
})();
