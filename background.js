// Keep Rolling — background: saves watch totals, and sends a genuine mouse click for
// YouTube's Skip button.
// YouTube ignores script clicks, so we briefly attach Chrome's debugger to the tab,
// press/release the mouse at the button's centre, and detach straight away.

importScripts('content/usage.js');
// The store build has no volume boost, so it ships without this file.
if (chrome.runtime.getManifest().permissions.includes('offscreen')) importScripts('content/sound.js');

const busy = new Set(); // tabIds with a click in progress

function send(target, method, params) {
  return chrome.debugger.sendCommand(target, method, params);
}

async function trustedClick(tabId, x, y) {
  if (!chrome.debugger) return { ok: false, reason: 'no debugger permission (store build)' };
  if (busy.has(tabId)) return { ok: false, reason: 'busy' };
  busy.add(tabId);
  const target = { tabId };
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
    const base = { x, y, button: 'left', clickCount: 1 };
    await send(target, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send(target, 'Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
    await send(target, 'Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
    return { ok: true };
  } catch (err) {
    // e.g. DevTools already open on this tab: just skip this time.
    return { ok: false, reason: String(err && err.message ? err.message : err) };
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
    busy.delete(tabId);
  }
}

// A boost is for now, not for tomorrow: go back to 100% when Chrome starts.
chrome.runtime.onStartup.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (settings && settings.volume > 100) await chrome.storage.local.set({ settings: { ...settings, volume: 100 } });
});

// Keyboard shortcuts (set in manifest "commands"; change them at chrome://extensions/shortcuts).
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'float-video') {
    if (tab && tab.id != null) floatVideo(tab.id);
    return;
  }
  if (tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'kr-command', command }).catch(() => {});
  }
});

// Floats the main video of a tab, on any website. The shortcut or popup click is what allows it.
function floatVideo(tabId) {
  return chrome.scripting.executeScript({ target: { tabId }, files: ['content/float.js'] })
    .catch((err) => console.info('[Keep Rolling] could not float:', err.message));
}

// ---------- Sound of a whole tab, for websites without our page script ----------

const toOffscreen = async (action, data) => {
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', action, ...data });
  if (res && res.error) throw new Error(res.error);
  return res && res.value;
};
const hasOffscreen = async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;

// Which tabs are boosted. Kept for this browser session only, as tab numbers change after it.
async function saveTabSound(tabId, value) {
  const { tabSound = {} } = await chrome.storage.session.get('tabSound');
  if (value) tabSound[tabId] = value;
  else delete tabSound[tabId];
  await chrome.storage.session.set({ tabSound });
  if (!Object.keys(tabSound).length && await hasOffscreen()) await chrome.offscreen.closeDocument();
}

async function setTabSound({ tabId, volume, sound }) {
  if (KRSound.isPlain({ volume, sound })) {
    if (await hasOffscreen()) await toOffscreen('stop', { tabId });
    return saveTabSound(tabId, null);
  }
  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['USER_MEDIA'],
      justification: 'Plays the sound of a tab louder, or with clearer voices or more bass.',
    });
  }
  if (await toOffscreen('has', { tabId })) {
    await toOffscreen('set', { tabId, volume, sound });
  } else {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    await toOffscreen('start', { tabId, streamId, volume, sound });
  }
  return saveTabSound(tabId, { volume, sound });
}

// One change at a time, so quick clicks on + can't start the same tab twice.
let soundQueue = Promise.resolve();
function queueSound(change) {
  const result = soundQueue.then(change);
  soundQueue = result.catch(() => {});
  return result;
}

// The only place that writes watch totals. Updates run one at a time, so two tabs can't
// overwrite each other. Everything lives in storage, as Chrome stops this worker when idle.
let usageQueue = Promise.resolve();
function updateUsage(change) {
  usageQueue = usageQueue.then(async () => {
    const { usage } = await chrome.storage.local.get('usage');
    await chrome.storage.local.set({ usage: change(usage) });
  }).catch((err) => console.warn('[Keep Rolling] could not save watch time', err));
  return usageQueue;
}

const usageMessages = {
  'kr-usage': (msg) => updateUsage((u) => KRUsage.addUsage(u, msg, Date.now())),
  'kr-break-done': (msg) => updateUsage((u) => KRUsage.endRun(u, Date.now(), { pastLimit: Boolean(msg.pastLimit) })),
  'kr-plan': (msg) => updateUsage((u) => KRUsage.setPlan(u, msg.clips, Date.now())),
  'kr-clear-usage': async () => {
    const { settings } = await chrome.storage.local.get('settings');
    const limited = Boolean(settings && settings.daily && KRUsage.dailyLimit(settings.daily, Date.now()));
    await chrome.storage.local.remove('moves');
    return updateUsage((u) => KRUsage.clearUsage(u, Date.now(), limited));
  },
  // The last few clips that left early, so the popup can say why.
  'kr-early-move': async (msg) => {
    const { moves = [] } = await chrome.storage.local.get('moves');
    await chrome.storage.local.set({ moves: [msg.move, ...moves].slice(0, 5) });
  },
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'kr-tab-sound') {
    if (sender.tab && !sender.url.startsWith(chrome.runtime.getURL(''))) return false; // only from our popup
    queueSound(() => setTabSound(msg)).then(() => sendResponse({ ok: true }), (err) => sendResponse({ error: err.message }));
    return true; // async response
  }
  if (msg && msg.type === 'kr-tab-ended') {
    queueSound(() => saveTabSound(msg.tabId, null));
    return false;
  }
  if (msg && Object.hasOwn(usageMessages, msg.type)) {
    usageMessages[msg.type](msg).then(() => sendResponse({ ok: true }));
    return true; // async response
  }
  if (msg && msg.type === 'kr-close-tab' && sender.tab && sender.tab.id != null) {
    // Leaving is a break too, so record it before the tab goes.
    updateUsage((u) => KRUsage.endRun(u, Date.now(), { left: true })).then(() => chrome.tabs.remove(sender.tab.id)).catch(() => {});
    return false;
  }
  if (msg && msg.type === 'kr-trusted-click' && sender.tab && sender.tab.id != null) {
    // Only act for YouTube tabs.
    if (!/^https:\/\/www\.youtube\.com\//.test(sender.tab.url || '')) return false;
    trustedClick(sender.tab.id, Number(msg.x), Number(msg.y)).then(sendResponse);
    return true; // async response
  }
  return false;
});
