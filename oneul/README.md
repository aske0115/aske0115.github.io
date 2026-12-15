# ONEUL — 하루 한 줄, 1년 뒤 내 한국어 책

Live: **https://aske0115.github.io/oneul/**

A static, zero-cost Korean practice site. One line a day: listen → dictate → write your own.
365 written lines become a printed book. No account, no server, no database — the learner's
pages live in their own browser's localStorage.

## What is in here

```
oneul/
  index.html              today's line: 3 levels, listen, dictation, writing, streak, book modal
  archive/index.html      every lesson, dated
  archive/YYYY-MM-DD.html generated lesson pages (full text — these are the readable/SEO pages)
  write.html              my lines (list + export)
  book.html               my book (cover, progress, page layout)
  pricing.html            free / monthly / yearly / book / gift / TOPIK pack + license key box
  about.html, privacy.html
  assets/app.js           streak, scoring, the mp3 player (device voice as fallback), license verification
  assets/styles.css
  assets/config.js        Gumroad product id (empty until the product exists)
  content/YYYY-MM-DD.json one file per day — the whole lesson
  content/index.json      generated: the list index.html fetches
  audio/day-<n>-<lvl>.mp3 the recorded line for every day and level (elem / beg / int)
  audio/day-<n>-<lvl>-dict.mp3  Step 2 clip, only where the dictation text is shorter
  build.py                content/*.json → archive pages + sitemap + index.json
  audio_build.py          content/*.json → audio/*.mp3 (the `speech` command + ffmpeg)
  _ops/                   internal notes (not published: Jekyll skips folders starting with _)
  sitemap.xml, robots.txt
```

## Adding a day (the daily loop)

1. Write `content/YYYY-MM-DD.json` — copy the previous day and replace every Korean line,
   the sound rule, the grammar point, the vocabulary, the culture note, the quiz answers.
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

1. Gumroad products (monthly $6.99, yearly $39, book $29) and the product id in `assets/config.js`.
2. Daily automation: generate the next day's JSON at 05:00 KST, build, push, then the morning email.
3. The correction queue (membership): email in, correction out, stored beside the page.
4. Domain (bought from first revenue) + AdSense on the archive pages only.
