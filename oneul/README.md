# ONEUL — 하루 한 줄, 1년 뒤 내 한국어 책

Live: **https://aske0115.github.io/oneul/**

A static, zero-cost Korean practice site. One line a day: listen → dictate → hear what the
other person says → write your own. 365 written lines become a book. No account, no server,
no database — the learner's pages live in their own browser's localStorage.

**Free, and it stays free.** There is no membership, no licence key and no locked archive.
ONEUL is paid for by one small ad slot on lesson pages (once it has its own domain) and by
voluntary coffee — see `support.html`.

## What is in here

```
oneul/
  index.html              today's line: 3 levels, listen, dictation, writing, streak, book modal
  tracks/index.html       the situation map: live tracks, and what comes next
  tracks/<slug>.html      one track (7 days): café, starter week
  tracks/counter.html     Seoul Counter: the café roleplay — 3 turns, pre-recorded branches
  archive/index.html      every lesson, by situation (category tabs)
  archive/YYYY-MM-DD.html generated lesson pages (full text — these are the readable/SEO pages)
  write.html              my lines (list + export)
  book.html               my book (cover, progress, page layout)
  support.html            100% free: how it is paid for, coffee, FAQ (no product, no checkout)
  pricing.html            old membership URL — a 2-second redirect to support.html
  about.html, privacy.html
  assets/app.js           streak, scoring, the mp3 player (device voice as fallback), tracks
  assets/styles.css
  assets/config.js        tip-jar URL (empty until it exists), contact email
  assets/counter.js       the roleplay: reads content/counter.json, plays the branch, keeps a log
  assets/recorder.js      Record & Compare: MediaRecorder → a Blob URL in the tab, never uploaded
  assets/interactive.css  styles for those two only (loaded by index.html and tracks/counter.html)
  content/YYYY-MM-DD.json one file per day — the whole lesson
  content/index.json      generated: the list index.html fetches
  audio/<prefix>-<lvl>.mp3  the recorded line for every day and level (elem / beg / int)
                          prefix = day-<n> for the starter week, cafe-<n> for the café track
  audio/<prefix>-<lvl>-dict.mp3  Step 2 clip, only where the dictation text is shorter
  audio/<prefix>-other.mp3  what the person across the counter says (a second voice)
  audio/counter-*.mp3     the roleplay's lines: one file per branch the barista can take
  content/counter.json    the roleplay script — the single source for its text and audio names
  build.py                content/*.json → archive pages + sitemap + index.json
  audio_build.py          content/*.json → audio/*.mp3 (the `speech` command + ffmpeg)
  counter_audio.py        content/counter.json → audio/counter-*.mp3 (same voice as -other.mp3)
  _ops/                   internal notes (not published: Jekyll skips folders starting with _)
  sitemap.xml, robots.txt
```

## Track order (which week is the front door)

**Café & Ordering is the front door.** Its seven days are dated first (2026-12-16 … 12-22) so
the first screen anyone lands on is a café line with the barista's voice under it, and
`Daily Essentials` follows as the second track (2026-12-23 … 12-29). The build puts the café
week first in `content/index.json`, the archive tabs and the tracks page; `index.html`'s own
track tabs do the same. When a new week is written, keep the same rule: the situation that
shows "the line you say, then what they say back" is the one dated on and after today.

## Adding a day (the daily loop)

1. Write `content/YYYY-MM-DD.json` — copy the previous day and replace every Korean line,
   the sound rule, the grammar point, the vocabulary, the culture note, the quiz answers.
   Keep the slot fields (`track`, `trackSlug`, `trackEmoji`, `slot`, `season`) and set
   `audioPrefix` for a new track so its clips never collide with the starter week.
   Quality bar: see `_ops/daily.md`. If a line is not good enough, do not publish it.
2. `python3 audio_build.py` — records the new day's lines (it only makes what is missing).
3. `python3 build.py`
4. Commit and push. GitHub Pages rebuilds in about a minute.

**This folder sits inside the `aske0115.github.io` repository** (the GitHub connection used
for this build can write to existing repositories but cannot create new ones). Everything is
self-contained in `oneul/`, so moving it to its own `oneul-korean` repository — or a real
domain — is a copy of this folder plus one push.

## Deploy

Pages is already on for this repository (branch `master`, folder `/`). Pushing to `master`
publishes. Check the build: `gh api /repos/aske0115/aske0115.github.io/pages/builds/latest`.

## QA hooks

- `?date=YYYY-MM-DD` on `index.html` pins that lesson (used to test "today" behaviour).
- `window.__oneulErrors` collects every JS error and rejected promise on the page.
  After loading, it should be `[]`.
- Clearing storage: `localStorage.removeItem('oneul.v1')`.

## Not built yet (next steps, in order)

1. Tracks 2–12 (drama, dining, transit, shopping, friends, politeness, K-POP, work, home,
   health, TOPIK) — 7 days each, same slot structure.
2. ~~A coffee tip jar (Gumroad pay-what-you-want) and its URL in `assets/config.js`.~~
   Done 2026-12-16: `https://lghaske.gumroad.com/l/oneul-coffee`, $3 floor, pay-what-you-want,
   ships a two-page PDF (thank-you note + café cheat sheet). The URL lives in `assets/config.js`
   and is also written into the Support page's button so it works without JavaScript.
3. Daily automation: generate the next day's JSON at 05:00 KST, build, push.
4. Domain (bought from the tip jar) + one AdSense slot on lesson pages only.
