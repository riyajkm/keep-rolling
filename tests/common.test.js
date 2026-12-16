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
