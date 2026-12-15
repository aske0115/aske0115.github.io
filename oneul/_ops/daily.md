# ONEUL — daily operating checklist

The site is static and free to run. What has to be true every day is the **line** and the **push**.

## Every day, 05:00 KST

1. Pick the day's theme from the month's plan (weather / food / people / travel / work / body / feelings).
2. Write `content/YYYY-MM-DD.json` with all of:
   - `title` — the beginner line, no punctuation at the end.
   - `levels` — three real levels. Elementary = two short sentences (A1). Beginner = one natural
     sentence (A2). Intermediate = one longer sentence with a connector (B1). Never the same
     sentence with words swapped: the level has to be a different thing to say.
   - `levels[].dict` — what the learner types in Step 2. Strip the final punctuation.
   - `soundRule` — a rule this sentence actually demonstrates, with the phonetic spelling in
     brackets and two other words that show the same rule. If you cannot hear the rule in the
     sentence, pick another rule, not another sentence.
   - `grammar` — one point, the honest exception in `caution`.
   - `vocab` — three words from the sentence. `note` is one practical line, not a definition.
   - `culture` — one breath, something a learner would not get from a dictionary: why Koreans
     do or say this. No news, no politics, no brand promotion.
   - `writing` — a prompt answerable in one sentence, an example answer, and a hint that is a
     pattern (`-아서/어서`), not the answer.
   - `quiz` — three questions: pronunciation, a fill-in-the-blank, and "which is wrong".
     Every option must be plausible; the wrong ones teach something.
   - `metaTitle`, `metaDescription` — the archive page's search snippet.
3. Quality gate before publishing — any failure means **do not publish**:
   - Read the Korean aloud. Does it sound like something a person would say in 2026?
   - Spelling and particles checked; no translationese ("나는 행복하다" style).
   - The sound rule is correct for *this* word (do not reuse 챙겼어요 → 챙겨써요 again this month).
   - The three levels are genuinely different levels.
   - No Hangul typo, no double space, no Japanese/Chinese punctuation.
4. `python3 audio_build.py` — records `audio/day-<n>-<lvl>.mp3` (and `-dict.mp3` when the
   dictation text is shorter). Listen to the three files once before pushing: clear, natural,
   and the right level. A wrong clip is worse than a wrong font.
5. `python3 build.py`
6. Commit: `git add oneul && git commit -m "ONEUL day N: <title>" && git push`
7. Wait for the Pages build (`gh api /repos/aske0115/aske0115.github.io/pages/builds/latest`),
   then fetch `https://aske0115.github.io/oneul/` and confirm the new line is the headline,
   the mp3 answers with 200, and `window.__oneulErrors` is empty.

## Every week (Sunday 22:00 KST)

- Re-read the week's seven lines. Any line you would not defend in a classroom gets quietly
  corrected (`git` keeps the old version) — the archive is a product, not a draft pile.
- Check the archive index: 7 new cards, each lesson page opening, no broken internal link.
- Note which line people finished (dictation passed) vs. abandoned, if any data exists. It
  decides next week's theme, not next week's copy.

## Every month

- ONEUL is free: no price to check. If a tip jar or an ad slot goes live, re-read `support.html`.
- Add the month's lines to the book layout check: 30 pages at ~2 lines per printed page fits
  120–180 pages for 365 entries.

## Never

- Publish a line to fill a day's slot. Skipping a day is a smaller cost than a bad line.
- Put an ad inside the dictation, the book, or the correction views (AdSense forbids screens
  without publisher content, and it would be ugly).
- Copy a news sentence, a textbook sentence, or another app's lesson.
