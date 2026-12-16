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

  const savedEl = document.getElementById('saved');
  let savedTimer = 0;

  function start(stored) {
    const settings = KR.mergeSettings(KR.DEFAULTS, stored);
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

    // Switches
    for (const box of document.querySelectorAll('input[data-path]')) {
      box.checked = Boolean(getPath(settings, box.dataset.path));
      box.addEventListener('change', () => {
        setPath(settings, box.dataset.path, box.checked);
        save();
      });
    }

    // Segmented choices (speed, pause before next)
    for (const group of document.querySelectorAll('.seg')) {
      const key = group.dataset.key;
      const current = String(settings[key]);
      for (const radio of group.querySelectorAll('input[type="radio"]')) {
        radio.checked = radio.value === current;
        radio.addEventListener('change', () => {
          settings[key] = Number(radio.value);
          save();
        });
      }
    }

    // Stop-after steppers: 0 shows "Off"
    for (const stepper of document.querySelectorAll('.stepper')) {
      const path = stepper.dataset.path;
      const step = Number(stepper.dataset.step);
      const max = Number(stepper.dataset.max);
      const out = stepper.querySelector('output');
      const show = () => {
        const v = getPath(settings, path);
        out.textContent = v > 0 ? String(v) : 'Off';
        out.classList.toggle('off', v === 0);
      };
      const change = (dir) => {
        const v = getPath(settings, path);
        // From 0, "+" goes to the first step; then whole steps.
        const next = Math.min(max, Math.max(0, dir > 0 ? (v === 0 ? step : v + step) : v - step));
        setPath(settings, path, next);
        show();
        save();
      };
      stepper.querySelector('.minus').addEventListener('click', () => change(-1));
      stepper.querySelector('.plus').addEventListener('click', () => change(1));
      show();
    }

    document.getElementById('shortcuts').addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
  }

  // Works in the extension, and with a stub when previewed as a plain file.
  if (globalThis.chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('settings', (data) => start(data && data.settings));
  } else {
    globalThis.chrome = { storage: { local: { set() {} } }, tabs: { create() {} } };
    start(undefined);
  }
})();
