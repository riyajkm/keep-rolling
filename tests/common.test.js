const test = require('node:test');
const assert = require('node:assert');
const KR = require('../content/common.js');

test('mergeSettings overrides nested values and keeps defaults', () => {
  const merged = KR.mergeSettings(KR.DEFAULTS, { youtube: { skipAds: false }, delayMs: 2000 });
  assert.strictEqual(merged.youtube.skipAds, false);
  assert.strictEqual(merged.youtube.shorts, true);
  assert.strictEqual(merged.instagram.reels, true);
  assert.strictEqual(merged.delayMs, 2000);
});

test('mergeSettings handles missing stored settings', () => {
  assert.deepStrictEqual(KR.mergeSettings(KR.DEFAULTS, undefined), KR.DEFAULTS);
});

test('isLoopRestart detects a jump from the end back to the start', () => {
  assert.strictEqual(KR.isLoopRestart(14.8, 0.2, 15), true);
  assert.strictEqual(KR.isLoopRestart(7, 7.3, 15), false);
  assert.strictEqual(KR.isLoopRestart(5, 0.1, 15), false); // user seeked back mid-video
  assert.strictEqual(KR.isLoopRestart(1.9, 0.1, 2), false); // too short to judge
});

test('evaluateTick fires once on a loop of the same clip', () => {
  // 14.5 is outside the near-end window, so only the loop check can catch this.
  let r = KR.evaluateTick(undefined, { src: 'a', duration: 15, currentTime: 14.5, ended: false }, 10000);
  assert.strictEqual(r.fire, false);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 15, currentTime: 0.2, ended: false }, 10300);
  assert.strictEqual(r.fire, true);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 15, currentTime: 14.5, ended: false }, 11000);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 15, currentTime: 0.1, ended: false }, 11300);
  assert.strictEqual(r.fire, false); // within cooldown
});

test('evaluateTick does not treat a swap to a new clip as a loop', () => {
  let r = KR.evaluateTick(undefined, { src: 'a', duration: 30, currentTime: 20, ended: false }, 10000);
  r = KR.evaluateTick(r.state, { src: 'b', duration: 15, currentTime: 0.2, ended: false }, 10300);
  assert.strictEqual(r.fire, false);
  // Same src reused with a different duration (blob players) also counts as a new clip.
  r = KR.evaluateTick(r.state, { src: 'b', duration: 21, currentTime: 0.1, ended: false }, 10600);
  assert.strictEqual(r.fire, false);
});

test('evaluateTick fires once when a video ends', () => {
  let r = KR.evaluateTick(undefined, { src: 'a', duration: 10, currentTime: 10, ended: true }, 10000);
  assert.strictEqual(r.fire, true);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 10, currentTime: 10, ended: true }, 20000);
  assert.strictEqual(r.fire, false);
});

test('evaluateTick fires just before the end, and the loop right after does not fire again', () => {
  let r = KR.evaluateTick(undefined, { src: 'a', duration: 15, currentTime: 14.5, ended: false, paused: false }, 10000);
  assert.strictEqual(r.fire, false);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 15, currentTime: 14.8, ended: false, paused: false }, 10100);
  assert.strictEqual(r.fire, true);
  r = KR.evaluateTick(r.state, { src: 'a', duration: 15, currentTime: 0.1, ended: false, paused: false }, 10400);
  assert.strictEqual(r.fire, false);
});

// A planned advance that was called off (tab hidden, another video on screen, the site
// resumed playback) must not swallow the clip's real end or replay. Seen on Facebook Reels:
// the end came within the cooldown, so the reel replayed in full before moving on.
test('after a called-off advance, the real end still fires', () => {
  let r = KR.evaluateTick(undefined, { src: '', duration: 15, currentTime: 14.8, ended: false, paused: false }, 10000);
  assert.strictEqual(r.fire, true);
  const stayed = KR.markStayed(r.state);
  // Resumed for the last moment: no new hold while still in the near-end window.
  r = KR.evaluateTick(stayed, { src: '', duration: 15, currentTime: 14.9, ended: false, paused: false }, 11100);
  assert.strictEqual(r.fire, false);
  r = KR.evaluateTick(r.state, { src: '', duration: 15, currentTime: 15, ended: true, paused: true }, 11400);
  assert.strictEqual(r.fire, true);
});

test('after a called-off advance, a replay still fires', () => {
  let r = KR.evaluateTick(undefined, { src: '', duration: 15, currentTime: 14.8, ended: false, paused: false }, 10000);
  const stayed = KR.markStayed(r.state);
  r = KR.evaluateTick(stayed, { src: '', duration: 15, currentTime: 14.95, ended: false, paused: false }, 11100);
  r = KR.evaluateTick(r.state, { src: '', duration: 15, currentTime: 0.2, ended: false, paused: false }, 11400);
  assert.strictEqual(r.fire, true);
});

test('after a called-off advance, the next pass near the end fires normally', () => {
  let r = KR.evaluateTick(undefined, { src: '', duration: 15, currentTime: 14.8, ended: false, paused: false }, 10000);
  r = { state: KR.markStayed(r.state) };
  r = KR.evaluateTick(r.state, { src: '', duration: 15, currentTime: 5, ended: false, paused: false }, 11000); // user seeked back
  r = KR.evaluateTick(r.state, { src: '', duration: 15, currentTime: 14.8, ended: false, paused: false }, 21000);
  assert.strictEqual(r.fire, true);
});

test('evaluateTick does not fire when paused near the end', () => {
  const r = KR.evaluateTick(undefined, { src: 'a', duration: 15, currentTime: 14.8, ended: false, paused: true }, 10000);
  assert.strictEqual(r.fire, false);
});

test('limitReached: off when limits are 0', () => {
  assert.strictEqual(KR.limitReached({ count: 99, startedAt: 0 }, { videos: 0, minutes: 0 }, 10 ** 9), false);
});

test('limitReached: stops at the video count', () => {
  assert.strictEqual(KR.limitReached({ count: 19, startedAt: 0 }, { videos: 20, minutes: 0 }, 0), false);
  assert.strictEqual(KR.limitReached({ count: 20, startedAt: 0 }, { videos: 20, minutes: 0 }, 0), true);
});

test('limitReached: stops after the minutes, timed from the session start', () => {
  const start = 1000;
  assert.strictEqual(KR.limitReached({ count: 0, startedAt: start }, { videos: 0, minutes: 15 }, start + 14 * 60000), false);
  assert.strictEqual(KR.limitReached({ count: 0, startedAt: start }, { videos: 0, minutes: 15 }, start + 15 * 60000), true);
  assert.strictEqual(KR.limitReached({ count: 0, startedAt: null }, { videos: 0, minutes: 15 }, start), false);
});

test('mergeSettings fills new defaults for older saved settings', () => {
  const merged = KR.mergeSettings(KR.DEFAULTS, { youtube: { skipAds: false } });
  assert.deepStrictEqual(merged.stopAfter, { videos: 0, minutes: 0 });
  assert.strictEqual(merged.youtube.keepWatching, true);
});

test('isSponsoredLabel matches the ad label and its common variants', () => {
  assert.strictEqual(KR.isSponsoredLabel('Sponsored'), true);
  assert.strictEqual(KR.isSponsoredLabel('  sponsored '), true);
  assert.strictEqual(KR.isSponsoredLabel('Sponsored · Brand name'), true);
  assert.strictEqual(KR.isSponsoredLabel('Sponsored • brand.com'), true);
  assert.strictEqual(KR.isSponsoredLabel('Spon​sored'), true); // hidden zero-width character
  assert.strictEqual(KR.isSponsoredLabel('Ad'), true);
  assert.strictEqual(KR.isSponsoredLabel('Ad · 0:15'), true);
});

test('isSponsoredLabel ignores captions and titles that only mention it', () => {
  assert.strictEqual(KR.isSponsoredLabel('Not sponsored, just my review'), false);
  assert.strictEqual(KR.isSponsoredLabel('This video is sponsored by nobody'), false);
  assert.strictEqual(KR.isSponsoredLabel('Adidas haul'), false);
  assert.strictEqual(KR.isSponsoredLabel('Add to cart'), false);
  assert.strictEqual(KR.isSponsoredLabel('Sponsored '.repeat(10)), false); // too long to be a badge
  assert.strictEqual(KR.isSponsoredLabel(''), false);
  assert.strictEqual(KR.isSponsoredLabel(null), false);
});

test('shouldSkipSponsored also works by seconds shown, for image ads with no video', () => {
  const base = { enabled: true, sponsored: true, paused: false, alreadySkipped: false };
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, currentTime: 5.2 }), true);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, currentTime: 3 }), false);
});

test('shouldSkipSponsored waits 5 seconds of playback, once per clip', () => {
  const base = { enabled: true, sponsored: true, currentTime: 5.1, paused: false, alreadySkipped: false };
  assert.strictEqual(KR.shouldSkipSponsored(base), true);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, currentTime: 4.9 }), false);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, enabled: false }), false);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, sponsored: false }), false);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, paused: true }), false);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, alreadySkipped: true }), false);
});

test('new skipSponsored settings default to off', () => {
  const merged = KR.mergeSettings(KR.DEFAULTS, { youtube: { shorts: true } });
  assert.strictEqual(merged.youtube.skipSponsored, false);
  assert.strictEqual(merged.instagram.skipSponsored, false);
  assert.strictEqual(merged.facebook.skipSponsored, false);
});

test('isTypingTarget recognises editable elements', () => {
  assert.strictEqual(KR.isTypingTarget({ tagName: 'INPUT' }), true);
  assert.strictEqual(KR.isTypingTarget({ tagName: 'TEXTAREA' }), true);
  assert.strictEqual(KR.isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.strictEqual(KR.isTypingTarget({ tagName: 'DIV', isContentEditable: false }), false);
  assert.strictEqual(KR.isTypingTarget(null), false);
});

// Runs scheduleAdvance against a stand-in page where `clip` has just ended.
async function finishClip(clip) {
  Object.assign(clip, { isConnected: true, paused: true, ended: true, pause() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }),
  });
  Object.assign(globalThis, {
    innerWidth: 100, innerHeight: 100,
    document: { hidden: false, activeElement: null, querySelectorAll: () => [clip] },
  });
  let advanced = false;
  try {
    KR.scheduleAdvance(clip, () => { advanced = true; }, () => true);
    await new Promise((resolve) => setTimeout(resolve, 20));
  } finally {
    delete globalThis.document;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
  return advanced;
}

test('swiping on during the pause does not restart the old clip', async () => {
  const box = (top) => () => ({ left: 0, top, right: 100, bottom: top + 100, width: 100, height: 100 });
  const make = (n, top) => ({ currentSrc: `blob:${n}`, duration: 20, isConnected: true, paused: false, ended: false,
    plays: 0, pause() { this.paused = true; }, play() { this.plays += 1; this.paused = false; return Promise.resolve(); },
    getBoundingClientRect: box(top) });
  const old = make(1, 0);
  const next = make(2, 100);
  Object.assign(globalThis, { innerWidth: 100, innerHeight: 100,
    document: { hidden: false, activeElement: null, querySelectorAll: () => [old, next] } });
  let advanced = false;
  let stayed = false;
  try {
    KR.settings = KR.mergeSettings(KR.DEFAULTS, { delayMs: 20 });
    KR.resetSession();
    KR.scheduleAdvance(old, () => { advanced = true; }, () => true, () => { stayed = true; });
    assert.strictEqual(old.paused, true);
    old.getBoundingClientRect = box(-100);
    next.getBoundingClientRect = box(0);
    await new Promise((resolve) => setTimeout(resolve, 60));
  } finally {
    delete globalThis.document;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
  assert.deepStrictEqual([old.plays, advanced, stayed], [0, false, true]);
});

// One reused player with no source address, like Facebook's; or a player and source per clip.
for (const [name, clipOf] of [
  ['own source', (n) => ({ currentSrc: `blob:${n}`, duration: 20 })],
  ['Facebook, no source', (() => { const el = {}; return (n) => Object.assign(el, { currentSrc: '', duration: n * 10 }); })()],
]) {
  test(`stop after 3 videos plays exactly 3 clips, and 3 more after resuming (${name})`, async () => {
    KR.settings = KR.mergeSettings(KR.DEFAULTS, { delayMs: 0, stopAfter: { videos: 3 } });
    KR.resetSession();
    assert.strictEqual(await finishClip(clipOf(1)), true);
    assert.strictEqual(await finishClip(clipOf(2)), true);
    const third = clipOf(3);
    assert.strictEqual(await finishClip(third), false);
    assert.strictEqual(KR.session.stopped, true);

    // Resuming on the finished clip moves on without counting it again.
    KR.resetSession(third);
    assert.strictEqual(await finishClip(third), true);
    assert.strictEqual(await finishClip(clipOf(4)), true);
    assert.strictEqual(await finishClip(clipOf(5)), true);
    assert.strictEqual(await finishClip(clipOf(6)), false);
  });
}

test('sponsored wait: defaults to 5 seconds and can be set to 1-5', () => {
  assert.strictEqual(KR.mergeSettings(KR.DEFAULTS, {}).sponsoredWait, 5);
  const base = { enabled: true, sponsored: true, paused: false, alreadySkipped: false };
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, currentTime: 2.1, wait: 2 }), true);
  assert.strictEqual(KR.shouldSkipSponsored({ ...base, currentTime: 1.9, wait: 2 }), false);
  const pick = KR.sponsoredWaitPicker();
  for (const s of [1, 2, 3, 4, 5]) assert.strictEqual(pick('clip', s), s);
});

test('sponsored wait: random stays from 1 up to under 5 seconds', () => {
  assert.strictEqual(KR.sponsoredWaitPicker(() => 0)('clip', 0), 1);
  const longest = KR.sponsoredWaitPicker(() => 0.999999)('clip', 0);
  assert.ok(longest > 4 && longest < 5);
});

test('sponsored wait: random is picked once per clip, and again for the next one', () => {
  const rolls = [0.1, 0.8, 0.4];
  const pick = KR.sponsoredWaitPicker(() => rolls.shift());
  const first = pick('a', 0);
  assert.strictEqual(pick('a', 0), first);
  const second = pick('b', 0);
  assert.notStrictEqual(second, first);
  assert.strictEqual(pick('b', 3), 3); // changing the setting applies straight away
});

test('canBoost leaves alone videos that Chrome would silence', () => {
  const origin = 'https://www.instagram.com';
  assert.strictEqual(KR.canBoost({ src: 'blob:https://www.instagram.com/1', crossOrigin: null, origin }), true);
  assert.strictEqual(KR.canBoost({ src: '', crossOrigin: null, origin }), true);
  assert.strictEqual(KR.canBoost({ src: 'https://www.instagram.com/a.mp4', crossOrigin: null, origin }), true);
  assert.strictEqual(KR.canBoost({ src: 'https://cdn.example.com/a.mp4', crossOrigin: null, origin }), false);
  assert.strictEqual(KR.canBoost({ src: 'https://cdn.example.com/a.mp4', crossOrigin: 'anonymous', origin }), true);
});

test('isSameClip: new player, new source or a clearly different length means a new clip', () => {
  const el = {};
  const a = { el, src: '', duration: 20 };
  assert.strictEqual(KR.isSameClip(a, { el, src: '', duration: 20.3 }), true); // length settles while loading
  assert.strictEqual(KR.isSameClip(a, { el, src: '', duration: 34 }), false); // Facebook: no source
  assert.strictEqual(KR.isSameClip(a, { el: {}, src: '', duration: 20 }), false);
  assert.strictEqual(KR.isSameClip(a, { el, src: 'blob:x', duration: 20 }), false);
  assert.strictEqual(KR.isSameClip(null, a), false);
});

test('sponsored wait: random is picked again for each Facebook clip, which has no source', () => {
  const rolls = [0.1, 0.8];
  const pick = KR.sponsoredWaitPicker(() => rolls.shift());
  const el = {};
  const first = pick({ el, src: '', duration: 20 }, 0);
  assert.strictEqual(pick({ el, src: '', duration: 20 }, 0), first);
  assert.notStrictEqual(pick({ el, src: '', duration: 34 }, 0), first);
});
