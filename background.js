// Keep Rolling — background: sends a genuine mouse click for YouTube's Skip button.
// YouTube ignores script clicks, so we briefly attach Chrome's debugger to the tab,
// press/release the mouse at the button's centre, and detach straight away.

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

// Keyboard shortcuts (set in manifest "commands"; change them at chrome://extensions/shortcuts).
chrome.commands.onCommand.addListener((command, tab) => {
  if (tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'kr-command', command }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'kr-trusted-click' && sender.tab && sender.tab.id != null) {
    // Only act for YouTube tabs.
    if (!/^https:\/\/www\.youtube\.com\//.test(sender.tab.url || '')) return false;
    trustedClick(sender.tab.id, Number(msg.x), Number(msg.y)).then(sendResponse);
    return true; // async response
  }
  return false;
});
