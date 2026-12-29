// Keep Rolling — watch-time maths. No page or browser access, so the background, the site
// scripts, the popup and the tests all share it.
//
// usage = {
//   days: { '2026-12-29': { youtube: { clips, seconds }, instagram: …,
//                           feedSeconds,    // Shorts/Reels only, all sites: what the daily limit goes by
//                           breaks, left,   // break cards answered, and how many by closing the tab
//                           nextStop } },   // feedSeconds at which the limit card comes back
//   run:  { clips, seconds, lastAt,         // Shorts/Reels since the last break, across all sites
//           plan, asked }                   // clips you said you'd watch (0 = didn't say)
// }
(function () {
  const SITES = ['youtube', 'instagram', 'facebook'];
  const KEEP_DAYS = 30;
  const RUN_GAP_MS = 15 * 60000; // this long without Shorts/Reels counts as a break already
  const BREAK_WAITS = [5, 10, 15]; // seconds before "Keep watching" works: 1st, 2nd, later breaks today

  const LIMIT_WAIT = 60; // seconds before you can go past the daily limit
  const LIMIT_EXTRA_S = 300; // and how long you get for it
  const NO_RUN = { clips: 0, seconds: 0, lastAt: 0, plan: 0, asked: false };

  const pad = (n) => String(n).padStart(2, '0');
  const amount = (n) => (Number(n) > 0 && isFinite(n) ? Number(n) : 0);

  // Local date, so "today" changes at the user's own midnight.
  function dayName(now) {
    const d = new Date(now);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function normalize(usage) {
    return { days: { ...(usage && usage.days) }, run: { ...NO_RUN, ...(usage && usage.run) } };
  }

  function currentRun(usage, now) {
    const { run } = normalize(usage);
    return now - run.lastAt > RUN_GAP_MS ? { ...NO_RUN } : run;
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
    if (feedSeconds) day.feedSeconds = (day.feedSeconds || 0) + feedSeconds;
    u.days[name] = day;
    for (const old of Object.keys(u.days).sort().slice(0, -KEEP_DAYS)) delete u.days[old];

    if (clips || feedSeconds) {
      const run = currentRun(u, now);
      u.run = { ...run, clips: run.clips + clips, seconds: run.seconds + feedSeconds, lastAt: now };
    }
    return u;
  }

  // The break card was answered. left: by closing the tab. pastLimit: you chose to go on past the daily limit.
  function endRun(usage, now, { left = false, pastLimit = false } = {}) {
    const u = normalize(usage);
    const name = dayName(now);
    const day = { ...u.days[name] };
    day.breaks = (day.breaks || 0) + 1;
    if (left) day.left = (day.left || 0) + 1;
    else if (pastLimit) day.nextStop = (day.feedSeconds || 0) + LIMIT_EXTRA_S;
    u.days[name] = day;
    // Someone who keeps watching was asked already. Someone who comes back later is asked again.
    u.run = left ? { ...NO_RUN } : { ...NO_RUN, asked: true, lastAt: now };
    return u;
  }

  // Notes that you were asked how many clips you want to watch, and your answer (0 = none given).
  function setPlan(usage, clips, now) {
    const u = normalize(usage);
    u.run = { ...currentRun(u, now), plan: amount(clips), asked: true, lastAt: now };
    return u;
  }

  // Clearing history must not hand back a used-up daily limit, so that one number can stay.
  function clearUsage(usage, now, keepLimit) {
    const { feedSeconds, nextStop } = normalize(usage).days[dayName(now)] || {};
    if (!keepLimit || !feedSeconds) return { days: {} };
    return { days: { [dayName(now)]: { feedSeconds, ...(nextStop && { nextStop }) } } };
  }

  // ---------- Daily limit ----------

  const dailyLimit = (daily, now) => (daily.from && dayName(now) >= daily.from ? daily.next : daily.minutes);

  // Lowering the limit works at once. Raising it or turning it off waits until tomorrow.
  function changeDailyLimit(daily, minutes, now) {
    const current = dailyLimit(daily, now);
    if (!current || (minutes > 0 && minutes <= current)) return { minutes, next: 0, from: '' };
    const d = new Date(now);
    const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12);
    return { minutes: current, next: minutes, from: dayName(tomorrow.getTime()) };
  }

  // Why the card should show now: 'limit', 'plan', 'break', or '' for no reason.
  function stopReason(usage, { breaks, daily }, now) {
    const day = normalize(usage).days[dayName(now)] || {};
    const limit = dailyLimit(daily, now) * 60;
    if (limit > 0 && (day.feedSeconds || 0) >= Math.max(limit, day.nextStop || 0)) return 'limit';
    const run = currentRun(usage, now);
    if (run.plan > 0 && run.clips >= run.plan) return 'plan';
    return breakDue(run, breaks) ? 'break' : '';
  }

  // limits = { clips, minutes }. 0 means off.
  function breakDue(run, limits) {
    const clips = Number(limits.clips) || 0;
    const minutes = Number(limits.minutes) || 0;
    return (clips > 0 && run.clips >= clips) || (minutes > 0 && run.seconds >= minutes * 60);
  }

  // Only choosing to keep watching makes the next wait longer. Leaving doesn't.
  function breakWait({ breaks, left }) {
    return BREAK_WAITS[Math.min(Math.max(0, breaks - left), BREAK_WAITS.length - 1)];
  }

  function daySummary(day) {
    const out = { clips: 0, seconds: 0, breaks: (day && day.breaks) || 0, left: (day && day.left) || 0,
      feedSeconds: (day && day.feedSeconds) || 0, sites: {} };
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

  // Why a clip was left before its end, or '' if that needs no explaining: it was finished, you
  // did it, or it had barely started. ours = Keep Rolling's own last move { at, why }.
  function earlyMove({ clip, ours, lastInput, now }) {
    if (!clip || !(clip.played >= 2) || clip.duration - clip.time < 3) return '';
    if (ours && now - ours.at < 4000) return ours.why === 'ended' ? '' : ours.why;
    return now - lastInput < 3000 ? '' : 'site';
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    if (minutes < 1) return seconds > 0 ? 'under 1 min' : '0 min';
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  }

  const formatClips = (n) => `${n} ${n === 1 ? 'clip' : 'clips'}`;

  const KRUsage = {
    SITES, dayName, addUsage, endRun, setPlan, clearUsage, currentRun, breakDue, breakWait, stopReason,
    dailyLimit, changeDailyLimit, LIMIT_WAIT, RUN_GAP_MS, summary, lastDays, earlyMove,
    formatTime, formatClips,
  };
  globalThis.KRUsage = KRUsage;
  if (typeof module !== 'undefined' && module.exports) module.exports = KRUsage;
})();
