# 0.9.0: limits that hold, and a plan before you start

## What we read
Study abstracts only, plus Hacker News comments and Firefox add-on reviews. Reddit blocks our search tool, so nothing here comes from Reddit.

| Finding | Source | What we did |
|---|---|---|
| The gap between intended and actual use predicts regret more than time spent (21 people) | arxiv.org/abs/2606.08965 | Ask how many clips, once |
| Unplanned use and recommended content are regretted most (17 people) | arxiv.org/abs/2410.11354 | Same |
| People slide to easier settings over time (8,000+ HabitLab users) | arxiv.org/abs/2101.11743 | Loosening the daily limit waits a day |
| Goal reminders helped, but were often annoying (58 students) | arxiv.org/abs/2001.04180 | One question per sitting; silence means no plan |
| "Nothing meaningful happens when they ignore the limit" | Hacker News 46377573 | Past the limit, each 5 minutes costs a 60 second wait |
| one sec reviews: asks twice, re-triggers on page changes, pops up after a second away | addons.mozilla.org | Asked state is shared by all tabs and lasts the sitting |

## Left out
- Hiding Shorts or recommendations: often recommended, but it is a different product and breaks with each site redesign.
- Night hours: one abstract supports it. A possible next step.

## Reels leaving early while Claude uses the browser (reported 2026-12-29)
Not reproduced. A resize of 56 px (Chrome's debugging bar) did not change the clip on YouTube Shorts (test browser), Instagram or Facebook (live, layout change simulated). Neither did keys, clicks, scrolling or screenshots in another tab, tabs or windows opening, on 0.5.2 or on this branch. The one early skip seen in the user's Chrome was the sponsored-clip setting. The "Clips that left early" list records the reason next time.
