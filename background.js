// Keep Rolling — background: saves watch totals, and sends a genuine mouse click for
// YouTube's Skip button.
// YouTube ignores script clicks, so we briefly attach Chrome's debugger to the tab,
// press/release the mouse at the button's centre, and detach straight away.

importScripts('content/usage.js');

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
  if (tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'kr-command', command }).catch(() => {});
  }
});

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
