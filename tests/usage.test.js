const test = require('node:test');
const assert = require('node:assert');
const U = require('../content/usage.js');

const at = (h, m = 0, day = 29) => new Date(2026, 11, day, h, m).getTime();

test('dayName uses the local date, including just after midnight', () => {
  assert.strictEqual(U.dayName(at(0, 5)), '2026-12-29');
  assert.strictEqual(U.dayName(at(23, 59)), '2026-12-29');
});

test('addUsage adds up per site and keeps one run across sites', () => {
  let u = U.addUsage(undefined, { site: 'instagram', clips: 2, seconds: 30, feedSeconds: 30 }, at(10));
  u = U.addUsage(u, { site: 'youtube', clips: 1, seconds: 20, feedSeconds: 10 }, at(10, 1));
  const s = U.summary(u, at(10, 2));
  assert.deepStrictEqual(s.sites.instagram, { clips: 2, seconds: 30 });
  assert.deepStrictEqual(s.sites.youtube, { clips: 1, seconds: 20 });
  assert.deepStrictEqual([s.clips, s.seconds], [3, 50]);
  assert.deepStrictEqual([u.run.clips, u.run.seconds], [3, 40]);
});

test('addUsage ignores unknown sites and bad numbers', () => {
  const u = U.addUsage(undefined, { site: 'evil', clips: 5 }, at(10));
  assert.strictEqual(U.summary(u, at(10)).clips, 0);
  const v = U.addUsage(undefined, { site: 'youtube', clips: -4, seconds: NaN }, at(10));
  assert.deepStrictEqual(U.summary(v, at(10)).sites.youtube, { clips: 0, seconds: 0 });
});

test('a run starts over after 15 idle minutes; long videos do not keep it alive', () => {
  let u = U.addUsage(undefined, { site: 'youtube', clips: 9, seconds: 60, feedSeconds: 60 }, at(10));
  u = U.addUsage(u, { site: 'youtube', seconds: 5 }, at(10, 14)); // a normal video
  assert.strictEqual(U.currentRun(u, at(10, 14)).clips, 9);
  assert.strictEqual(U.currentRun(u, at(10, 16)).clips, 0);
  u = U.addUsage(u, { site: 'youtube', clips: 1, feedSeconds: 2 }, at(10, 16));
  assert.strictEqual(u.run.clips, 1);
});

test('breakDue: off at 0, by clips, by minutes', () => {
  assert.strictEqual(U.breakDue({ clips: 99, seconds: 9999 }, { clips: 0, minutes: 0 }), false);
  assert.strictEqual(U.breakDue({ clips: 19, seconds: 0 }, { clips: 20, minutes: 0 }), false);
  assert.strictEqual(U.breakDue({ clips: 20, seconds: 0 }, { clips: 20, minutes: 0 }), true);
  assert.strictEqual(U.breakDue({ clips: 1, seconds: 600 }, { clips: 20, minutes: 10 }), true);
});

test('endRun clears the run, keeps the day, and makes the next wait longer', () => {
  let u = U.addUsage(undefined, { site: 'facebook', clips: 20, seconds: 300, feedSeconds: 300 }, at(10));
  const waits = [];
  for (let i = 0; i < 4; i++) {
    waits.push(U.breakWait(U.summary(u, at(10))));
    u = U.endRun(u, at(10));
  }
  assert.deepStrictEqual(waits, [5, 10, 15, 15]);
  assert.strictEqual(u.run.clips, 0);
  assert.strictEqual(U.summary(u, at(10)).clips, 20);
  assert.strictEqual(U.breakWait(U.summary(u, at(10, 0, 30))), 5); // new day
});

test('history keeps 30 days and lists the last 7, newest first', () => {
  let u;
  for (let d = 0; d < 40; d++) u = U.addUsage(u, { site: 'youtube', clips: 1 }, new Date(2026, 10, 1 + d, 12).getTime());
  assert.strictEqual(Object.keys(u.days).length, 30);
  const week = U.lastDays(u, new Date(2026, 11, 10, 9).getTime(), 7);
  assert.strictEqual(week.length, 7);
  assert.deepStrictEqual([week[0].day, week[6].day], ['2026-12-10', '2026-12-04']);
});

test('formatTime and formatClips read naturally', () => {
  assert.deepStrictEqual([0, 40, 60, 2280, 3600, 3900].map(U.formatTime),
    ['0 min', 'under 1 min', '1 min', '38 min', '1 h', '1 h 5 min']);
  assert.deepStrictEqual([U.formatClips(1), U.formatClips(12)], ['1 clip', '12 clips']);
});

const day = (now, data) => ({ days: { [U.dayName(now)]: data } });
const NO_BREAKS = { clips: 0, minutes: 0 };
const settings = (over) => ({ breaks: NO_BREAKS, daily: { minutes: 0, next: 0, from: '' }, ...over });

test('leaving counts as a break but does not make the next wait longer', () => {
  let u;
  for (let i = 0; i < 3; i++) u = U.endRun(u, at(10), { left: true });
  assert.strictEqual(U.breakWait(U.summary(u, at(10))), 5);
  u = U.endRun(u, at(10));
  assert.strictEqual(U.breakWait(U.summary(u, at(10))), 10);
  assert.deepStrictEqual([U.summary(u, at(10)).breaks, U.summary(u, at(10)).left], [4, 3]);
  // A day saved before 0.9.0 has only the total.
  assert.strictEqual(U.breakWait(U.summary(day(at(10), { breaks: 2 }), at(10))), 15);
});

test('a plan stops the run at that many clips, and is asked for once', () => {
  let u = U.setPlan(undefined, 0, at(10));
  assert.strictEqual(U.currentRun(u, at(10)).asked, true);
  u = U.setPlan(u, 5, at(10));
  u = U.addUsage(u, { site: 'youtube', clips: 4, feedSeconds: 40 }, at(10));
  assert.strictEqual(U.stopReason(u, settings(), at(10)), '');
  u = U.addUsage(u, { site: 'instagram', clips: 1 }, at(10));
  assert.strictEqual(U.stopReason(u, settings(), at(10)), 'plan');

  const kept = U.endRun(u, at(10));
  assert.strictEqual(U.stopReason(kept, settings(), at(10)), '');
  assert.strictEqual(U.currentRun(kept, at(10)).asked, true); // no second question
  assert.strictEqual(U.currentRun(kept, at(10) + 16 * 60000).asked, false); // a new sitting
  assert.strictEqual(U.currentRun(U.endRun(u, at(10), { left: true }), at(10)).asked, false);
});

test('the daily limit counts Shorts and Reels only, and going past it buys 5 minutes', () => {
  const s = settings({ daily: { minutes: 10, next: 0, from: '' } });
  let u = U.addUsage(undefined, { site: 'youtube', seconds: 5000, feedSeconds: 599 }, at(10));
  assert.strictEqual(U.stopReason(u, s, at(10)), '');
  u = U.addUsage(u, { site: 'facebook', seconds: 1, feedSeconds: 1 }, at(10));
  assert.strictEqual(U.stopReason(u, s, at(10)), 'limit');

  assert.strictEqual(U.stopReason(U.endRun(u, at(10), { left: true }), s, at(10)), 'limit'); // coming back
  u = U.endRun(u, at(10), { pastLimit: true });
  assert.strictEqual(U.stopReason(u, s, at(10)), '');
  u = U.addUsage(u, { site: 'youtube', feedSeconds: 299 }, at(10));
  assert.strictEqual(U.stopReason(u, s, at(10)), '');
  u = U.addUsage(u, { site: 'youtube', feedSeconds: 1 }, at(10));
  assert.strictEqual(U.stopReason(u, s, at(10)), 'limit');
  assert.strictEqual(U.stopReason(u, s, at(10) + 24 * 3600000), ''); // new day
});

test('the daily limit tightens now and loosens tomorrow', () => {
  const now = at(10);
  const tomorrow = now + 24 * 3600000;
  const off = { minutes: 0, next: 0, from: '' };
  const thirty = U.changeDailyLimit(off, 30, now);
  assert.strictEqual(U.dailyLimit(thirty, now), 30);
  assert.strictEqual(U.dailyLimit(U.changeDailyLimit(thirty, 15, now), now), 15);
  for (const looser of [60, 0]) {
    const waiting = U.changeDailyLimit(thirty, looser, now);
    assert.strictEqual(U.dailyLimit(waiting, now), 30);
    assert.strictEqual(U.dailyLimit(waiting, tomorrow), looser);
    assert.deepStrictEqual(U.changeDailyLimit(waiting, 30, now), thirty); // changed your mind
  }
  // Once the looser limit has started, it's the one that later changes go by.
  const sixty = U.changeDailyLimit(thirty, 60, now);
  assert.strictEqual(U.dailyLimit(U.changeDailyLimit(sixty, 90, tomorrow), tomorrow), 60);
});

test('clearing history keeps a used-up daily limit used up', () => {
  const u = U.addUsage(undefined, { site: 'youtube', clips: 9, seconds: 700, feedSeconds: 600 }, at(10));
  assert.deepStrictEqual(U.clearUsage(u, at(10), false), { days: {} });
  const kept = U.clearUsage(u, at(10), true);
  assert.strictEqual(U.summary(kept, at(10)).clips, 0);
  assert.strictEqual(U.stopReason(kept, settings({ daily: { minutes: 10, next: 0, from: '' } }), at(10)), 'limit');
});

test('earlyMove explains only clips that left early on their own', () => {
  const clip = { played: 5, time: 5, duration: 26 };
  const now = 100000;
  const base = { clip, ours: undefined, lastInput: 0, now };
  assert.strictEqual(U.earlyMove(base), 'site');
  assert.strictEqual(U.earlyMove({ ...base, ours: { at: now - 1000, why: 'sponsored' } }), 'sponsored');
  assert.strictEqual(U.earlyMove({ ...base, ours: { at: now - 1000, why: 'ended' } }), '');
  assert.strictEqual(U.earlyMove({ ...base, lastInput: now - 500 }), ''); // you swiped
  assert.strictEqual(U.earlyMove({ ...base, clip: { ...clip, time: 25 } }), ''); // finished
  assert.strictEqual(U.earlyMove({ ...base, clip: null }), '');
});
