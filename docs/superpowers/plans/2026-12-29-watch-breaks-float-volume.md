# Watch breaks, floating player and volume boost (v0.6.0 to v0.8.0)

**Goal:** Help people notice and cut down on doom scrolling, and fold in the two tools used most while watching: a floating player and a volume boost.

**Single purpose stays:** hands-free, mindful watching on YouTube, Instagram and Facebook. Every feature acts on the video being watched on those three sites.

## Research

### What reduces doom scrolling
| Finding | Source | Design decision |
|---|---|---|
| An app that interrupts and offers a way out cut target-app opens by 57% over 6 weeks (n=280). In its follow-up experiment (n=500) the **option to leave** worked best, the **delay** also helped, and a **deliberation message did not**. | [PNAS 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9974409) | Break card leads with a leave button, adds a short wait before "Keep watching", and shows numbers instead of advice. |
| A 5-second full-screen pause after every **20** Shorts disrupted mindless viewing (lab study, n=84). A plain **black screen** made people most willing to use the app. The number 20 came from pilot testing, not from comparing intervals. | [arXiv 2604.19424](https://arxiv.org/abs/2604.19424) | Dark, quiet, full-screen card; 5-second wait; 20 is the suggested interval but it is adjustable. |
| A plain pop-up worked at first but quickly lost its effect (7-day field study, n=104). It still suited highly impulsive people best. | [arXiv 2607.15818](https://arxiv.org/abs/2607.15818) | The wait grows through the day: 5, 10, then 15 seconds. This growth is our own idea, not something the study tested. |

### The two extensions (ideas only, no code copied)
| Extension | How it works | What we take | What we leave |
|---|---|---|---|
| Picture in Picture 1.0.9 | Picks the largest video, calls Chrome's built-in picture-in-picture, follows the page to its next video. Alt+P. Runs on all sites. | One-key floating, following to the next clip | All-sites access; opening promo tabs on install and update |
| Volume Master 2.4.0 | Captures the tab's sound (`tabCapture` + offscreen page), then gain up to 600%, with voice and bass presets | 100 to 600%, voice and bass sound | `tabCapture`: Chrome shows "Read and change all your data on all websites" for it, and an update that adds a new warning is disabled until each user accepts |

## Approaches
- **Volume:** (a) `tabCapture`, works on any audio but adds the warning above; (b) Web Audio on the page's own video, no new permission, but can't touch a video streamed directly from another domain. **Picked (b)**, with a guard that leaves such videos alone.
- **Counting:** (a) per tab, resets on reload or when switching site; (b) one shared run in the background, across tabs and sites. **Picked (b)**, since moving from Reels to Shorts is still the same scroll.
- **Popup space:** (a) scroll; (b) sub-pages with chevrons, like Chrome's own menu. **Picked (b)**. The Options tab shows everything on one page.

## Constraints
- Permissions unchanged. No dependencies, no build step. Popup at most 600px tall, in the existing Chrome-menu style.
- History is stored only on this device: date, site, clip count, seconds. Never links, titles or accounts. Kept 30 days.
- Breaks are off by default, as with other opt-in features.

## v0.6.0: Watch time and breaks
- `content/usage.js`: pure helpers (`dayKey`, `addUsage`, `breakDue`, `breakWait`, `summary`, `formatTime`), used by the background, pages and popup.
- `background.js`: the only writer of `usage`, one update at a time, so two tabs can't overwrite each other.
- `content/watch.js`: counts a clip after 2 seconds of play, whether it arrived by auto-next or by hand. Counts time while the tab is visible and either a video is playing or there was input in the last minute. Shows the break card.
- A clip run resets after a break or 15 idle minutes. Break minutes count only Shorts and Reels, so a long YouTube video isn't interrupted.
- Break timing: at the end of the current clip or when a new one appears, never mid-clip or while typing.
- Card: clips and minutes since the last break, today's total by site, **Close this tab**, **Keep watching (5)**.
- Popup: today's total, break settings, and a history page with the last 7 days and Clear.

## v0.7.0: Floating player
- Float button beside Auto and Speed; Alt+Shift+P anywhere on the three sites (Chrome requires a click or key press on the page itself).
- While floating, follow the page to its next clip, and let auto-next run even though the tab is hidden. A break closes the floating window.

## v0.8.0: Volume boost
- Volume stepper: 100, 150, 200, 300, 400, 500, 600%. Sound: Normal, Voice, Bass. A limiter reduces harsh clipping.
- Sound is rerouted only when a boost is on and the audio engine is running, so a video is never silenced by accident.
- Volume returns to 100% when Chrome restarts, so nobody is surprised by 600% the next day.

## Version control
One commit per version on `feat/watch-breaks`, each with a matching `manifest.json` version and `CHANGELOG.md` entry. Tagging and pushing publish a release, so they wait for approval.

## Verification
- Unit tests for every pure helper.
- The real extension loaded in a separate Chromium: mock pages for all three sites, plus live YouTube Shorts.
- Instagram and Facebook need a login, so those are checked by hand.

## Risks
1. A break card appearing over a comment being typed (guard: typing check).
2. A clip counted twice when a site rewrites its URL (guard: identify by video source, not URL).
3. A site that already routes its own audio: boosting fails safely and says so.
4. Hidden-tab auto-next must still stop when nothing is floating.
