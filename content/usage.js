// Keep Rolling — watch-time maths. No page or browser access, so the background, the site
// scripts, the popup and the tests all share it.
//
// usage = {
//   days: { '2026-12-29': { youtube: { clips, seconds }, instagram: …, breaks: 1 } },
//   run:  { clips, seconds, lastAt }   // Shorts/Reels since the last break, across all sites
// }
(function () {
  const SITES = ['youtube', 'instagram', 'facebook'];
  const KEEP_DAYS = 30;
  const RUN_GAP_MS = 15 * 60000; // this long without Shorts/Reels counts as a break already
  const BREAK_WAITS = [5, 10, 15]; // seconds before "Keep watching" works: 1st, 2nd, later breaks today

  const pad = (n) => String(n).padStart(2, '0');
  const amount = (n) => (Number(n) > 0 && isFinite(n) ? Number(n) : 0);

  // Local date, so "today" changes at the user's own midnight.
  function dayName(now) {
    const d = new Date(now);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function normalize(usage) {
    return { days: { ...(usage && usage.days) }, run: { clips: 0, seconds: 0, lastAt: 0, ...(usage && usage.run) } };
  }

  function currentRun(usage, now) {
    const { run } = normalize(usage);
    return now - run.lastAt > RUN_GAP_MS ? { clips: 0, seconds: 0, lastAt: 0 } : run;
  }

  // delta = { site, clips, seconds, feedSeconds }. seconds is all time on the site;
  // feedSeconds is the part spent on Shorts/Reels, which is what breaks go by.
  function addUsage(usage, delta, now) {
    const u = normalize(usage);
    if (!SITES.includes(delta.site)) return u;
    const clips = amount(delta.clips);
    const feedSeconds = amount(delta.feedSeconds);

    const name = dayName(now);
    const day = { ...u.days[name] };
    const site = day[delta.site] || { clips: 0, seconds: 0 };
    day[delta.site] = { clips: site.clips + clips, seconds: site.seconds + amount(delta.seconds) };
    u.days[name] = day;
    for (const old of Object.keys(u.days).sort().slice(0, -KEEP_DAYS)) delete u.days[old];

    if (clips || feedSeconds) {
      const run = currentRun(u, now);
      u.run = { clips: run.clips + clips, seconds: run.seconds + feedSeconds, lastAt: now };
    }
    return u;
  }

  function endRun(usage, now) {
    const u = normalize(usage);
    const name = dayName(now);
    u.days[name] = { ...u.days[name], breaks: ((u.days[name] && u.days[name].breaks) || 0) + 1 };
    u.run = { clips: 0, seconds: 0, lastAt: 0 };
    return u;
  }

  // limits = { clips, minutes }. 0 means off.
  function breakDue(run, limits) {
    const clips = Number(limits.clips) || 0;
    const minutes = Number(limits.minutes) || 0;
    return (clips > 0 && run.clips >= clips) || (minutes > 0 && run.seconds >= minutes * 60);
  }

  function breakWait(breaksToday) {
    return BREAK_WAITS[Math.min(breaksToday, BREAK_WAITS.length - 1)];
  }

  function daySummary(day) {
    const out = { clips: 0, seconds: 0, breaks: (day && day.breaks) || 0, sites: {} };
    for (const site of SITES) {
      const s = (day && day[site]) || { clips: 0, seconds: 0 };
      out.sites[site] = { clips: s.clips, seconds: s.seconds };
      out.clips += s.clips;
      out.seconds += s.seconds;
    }
    return out;
  }

  const summary = (usage, now) => daySummary(normalize(usage).days[dayName(now)]);

  // Newest first, including days with nothing watched.
  function lastDays(usage, now, count) {
    const { days } = normalize(usage);
    const today = new Date(now);
    return Array.from({ length: count }, (_, i) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i, 12);
      const day = dayName(date.getTime());
      return { day, date, ...daySummary(days[day]) };
    });
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    if (minutes < 1) return seconds > 0 ? 'under 1 min' : '0 min';
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  }

  const formatClips = (n) => `${n} ${n === 1 ? 'clip' : 'clips'}`;

  // Sites reuse one player for several clips, and Facebook gives its clips no source address,
  // so compare the player, the source and the length together.
  function isSameClip(a, b) {
    return Boolean(a && b && a.el === b.el && a.src === b.src && Math.abs(a.duration - b.duration) <= 1);
  }

  const KRUsage = {
    SITES, dayName, addUsage, endRun, currentRun, breakDue, breakWait, summary, lastDays,
    formatTime, formatClips, isSameClip,
  };
  globalThis.KRUsage = KRUsage;
  if (typeof module !== 'undefined' && module.exports) module.exports = KRUsage;
})();
