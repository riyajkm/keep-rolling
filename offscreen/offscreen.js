// Keep Rolling — plays boosted tabs. An invisible page, because the background can't play sound.
// The sound goes in and straight out to the speakers: nothing is recorded, stored or sent.
const tabs = new Map(); // tabId -> { stream, chain }

function stop(tabId) {
  const tab = tabs.get(tabId);
  if (!tab) return;
  tabs.delete(tabId);
  tab.stream.getTracks().forEach((t) => t.stop()); // Chrome plays the tab normally again
  tab.chain.ctx.close();
}

const actions = {
  has: ({ tabId }) => tabs.has(tabId),
  async start({ tabId, streamId, volume, sound }) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
    });
    stop(tabId);
    const chain = KRSound.createChain();
    chain.set({ volume, sound });
    chain.ctx.createMediaStreamSource(stream).connect(chain.input);
    tabs.set(tabId, { stream, chain });
    // The tab was closed, or Chrome ended the capture.
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      stop(tabId);
      chrome.runtime.sendMessage({ type: 'kr-tab-ended', tabId });
    });
  },
  set: ({ tabId, volume, sound }) => tabs.get(tabId).chain.set({ volume, sound }),
  stop: ({ tabId }) => stop(tabId),
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen') return false;
  Promise.resolve().then(() => actions[msg.action](msg))
    .then((value) => sendResponse({ value }), (err) => sendResponse({ error: err.message }));
  return true; // async response
});
