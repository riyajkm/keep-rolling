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
    waits.push(U.breakWait(U.summary(u, at(10)).breaks));
    u = U.endRun(u, at(10));
  }
  assert.deepStrictEqual(waits, [5, 10, 15, 15]);
  assert.strictEqual(u.run.clips, 0);
  assert.strictEqual(U.summary(u, at(10)).clips, 20);
  assert.strictEqual(U.breakWait(U.summary(u, at(10, 0, 30)).breaks), 5); // new day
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

test('isSameClip: new player, new source or a clearly different length means a new clip', () => {
  const el = {};
  const a = { el, src: '', duration: 20 };
  assert.strictEqual(U.isSameClip(a, { el, src: '', duration: 20.3 }), true); // length settles while loading
  assert.strictEqual(U.isSameClip(a, { el, src: '', duration: 34 }), false); // Facebook: no source
  assert.strictEqual(U.isSameClip(a, { el: {}, src: '', duration: 20 }), false);
  assert.strictEqual(U.isSameClip(a, { el, src: 'blob:x', duration: 20 }), false);
  assert.strictEqual(U.isSameClip(null, a), false);
});
