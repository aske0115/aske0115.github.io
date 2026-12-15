#!/usr/bin/env python3
"""ONEUL build: content/*.json  →  content/index.json, archive pages, sitemap.

No dependencies (stdlib only). Run from this folder:

    python3 build.py
"""
import glob
import hashlib
import html
import json
import os
import re
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, "content")
ARCHIVE = os.path.join(ROOT, "archive")
SITE = "https://aske0115.github.io/oneul"
BRAND = "ONEUL"


def esc(s):
    return html.escape(str(s if s is not None else ""), quote=True)


def short_date(date):
    d = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    return d.strftime("%B ") + str(d.day)


def load_days():
    out = []
    for f in sorted(glob.glob(os.path.join(CONTENT, "20??-??-??.json"))):
        with open(f, encoding="utf-8") as fh:
            out.append(json.load(fh))
    return sorted(out, key=lambda d: d["date"])


def head(title, description, canonical, depth=0, page="today"):
    p = "../" * depth
    og_type = "article" if page == "lesson" else "website"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{SITE}/{canonical}">
<meta property="og:type" content="{og_type}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{SITE}/{canonical}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%2317150f'/%3E%3Ctext x='32' y='45' font-size='36' text-anchor='middle' fill='%23faf7f1' font-family='serif'%3E오%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Serif+KR:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{p}assets/styles.css">
<script src="{p}assets/config.js"></script>
<script src="{p}assets/app.js" defer></script>
</head>"""


def header(depth=0, page="today"):
    p = "../" * depth
    data_page = "archive" if page == "lesson" else page

    def cur(name):
        return ' aria-current="page"' if page == name else ""

    return f"""<body data-page="{data_page}" data-audio-base="{p}audio/">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar wrap">
    <a class="brand" href="{p}index.html"><span class="brand-mark">오</span>ONEUL<span class="brand-sub">one line a day</span></a>
    <nav class="nav" aria-label="Main">
      <a href="{p}index.html"{cur('today')}>Today</a>
      <a href="{p}archive/index.html"{cur('archive')}>Archive</a>
      <a href="{p}book.html"{cur('book')}>My book</a>
      <a href="{p}pricing.html" class="nav-hide"{cur('pricing')}>Membership</a>
      <a href="{p}write.html" class="nav-hide"{cur('write')}>My lines</a>
    </nav>
    <span class="streak-pill" id="streakPill" hidden>🔥 0</span>
  </div>
</header>"""


def footer(depth=0):
    p = "../" * depth
    return f"""<footer class="site-footer">
  <div class="wrap foot-grid">
    <div><strong style="font-family:var(--serif);font-weight:600">ONEUL</strong> — one Korean line a day.</div>
    <nav aria-label="Footer">
      <a href="{p}archive/index.html">Archive</a>
      <a href="{p}book.html">My book</a>
      <a href="{p}write.html">My lines</a>
      <a href="{p}pricing.html">Membership</a>
      <a href="{p}about.html">About</a>
      <a href="{p}privacy.html">Privacy</a>
    </nav>
  </div>
</footer>
</body>
</html>"""


def lesson_page(day, prev_day, next_day):
    levels = "".join(
        f"""
      <div class="level-block">
        <div class="lvl-head">
          <div class="lvl">{esc(l['label'])} · {esc(l['tag'])}</div>
          <button class="btn btn-ghost btn-small line-play" data-play-day="{day['day']}"
            data-play-level="{esc(l['key'])}" data-play-text="{esc(l['ko'])}" data-play-dict="{esc(l.get('dict', ''))}"
            aria-label="Play the {esc(l['label'])} line">▶ Listen</button>
        </div>
        <div class="ko" lang="ko">{esc(l['ko'])}</div>
        <div class="romanization" style="margin:6px 0 2px">{esc(l.get('romanization',''))}</div>
        <div class="en">{esc(l['en'])}</div>
      </div>"""
        for l in day["levels"]
    )

    sound_examples = "".join(
        f'<li><span class="ko" lang="ko">{esc(x["ko"])}</span><span class="say">{esc(x["say"])}</span>'
        f'<span class="en">{esc(x["en"])}</span></li>'
        for x in day["soundRule"]["examples"]
    )
    grammar_examples = "".join(
        f'<li><span class="ko" lang="ko">{esc(x["ko"])}</span><span class="en">{esc(x["en"])}</span></li>'
        for x in day["grammar"]["examples"]
    )
    vocab = "".join(
        f"""
      <div><span class="ko" lang="ko">{esc(v['ko'])}</span><span class="rom">{esc(v['romanization'])}</span>
        <div class="en">{esc(v['en'])}</div>{f'<div class="note">{esc(v["note"])}</div>' if v.get('note') else ''}</div>"""
        for v in day["vocab"]
    )
    quiz = ""
    for i, q in enumerate(day["quiz"]):
        opts = "".join(f"<li>{esc(o)}</li>" for o in q["options"])
        right_letter = chr(65 + q["answer"])
        quiz += f"""
      <div>
        <div class="quiz-q">{i + 1}. {esc(q['q'])}</div>
        <ol type="A" style="margin:6px 0 8px 0;color:var(--ink-2)">{opts}</ol>
        <details class="details"><summary>Answer &amp; why</summary>
          <p><strong>{right_letter}.</strong> {esc(q['options'][q['answer']])}</p>
          <p class="muted">{esc(q['explain'])}</p>
        </details>
      </div>"""

    more = "".join(
        f'<li><span class="ko" lang="ko">{esc(x["ko"])}</span><span class="en">{esc(x["en"])}</span></li>'
        for x in day["examples"]
    )

    caution = f'<p class="caution">Caution — {esc(day["grammar"]["caution"])}</p>' if day["grammar"].get("caution") else ""

    prev_link = f'<a href="{prev_day["date"]}.html">← Day {prev_day["day"]}: {esc(prev_day["title"])}</a>' if prev_day else ""
    next_link = f'<a href="{next_day["date"]}.html">Day {next_day["day"]}: {esc(next_day["title"])} →</a>' if next_day else ""

    return (
        head(
            f"{day['title']} — {BRAND} Day {day['day']}",
            day["metaDescription"],
            f"archive/{day['date']}.html",
            depth=1,
            page="lesson",
        )
        + "\n"
        + header(depth=1, page="lesson")
        + f"""
<main class="wrap" id="main">
  <section class="page-head">
    <p class="kicker">Day {day['day']} <span class="sep">·</span> {esc(short_date(day['date']))}, {day['date'][:4]} <span class="sep">·</span> {esc(day['theme'])}</p>
    <h1 lang="ko">{esc(day['title'])}</h1>
    <p>{esc(day['metaDescription'])}</p>
    <p style="margin-top:16px"><a class="btn btn-primary btn-small" href="../index.html">Practise this line →</a></p>
  </section>

  <div class="lesson-body">
    <div>
      <section>
        <h2>Today's line, in three levels</h2>
        {levels}
      </section>

      <section>
        <h2>{esc(day['soundRule']['title'])}</h2>
        <p>{esc(day['soundRule']['rule'])}</p>
        <p>{esc(day['soundRule']['body'])}</p>
        <ul class="ex-list">{sound_examples}</ul>
        <p class="try-saying">🎧 {esc(day['soundRule']['trySaying'])}</p>
      </section>

      <section>
        <h2>{esc(day['grammar']['point'])}</h2>
        <p>{esc(day['grammar']['body'])}</p>
        {caution}
        <ul class="ex-list">{grammar_examples}</ul>
      </section>

      <section>
        <h2>Words</h2>
        <div class="vocab">{vocab}</div>
      </section>

      <section>
        <h2>Culture, in one breath — {esc(day['culture']['title'])}</h2>
        <p>{esc(day['culture']['body'])}</p>
      </section>

      <section>
        <h2>Dictation</h2>
        <p>Press play on the line above, write what you hear, then open the answer. Spaces are forgiven; syllables are not.</p>
        <details class="details"><summary>Show the line</summary>
          <p lang="ko" style="font-family:var(--serif);font-size:20px">{esc(day['dictation']['answer'])}</p>
          <p class="muted">Word by word: {esc(day['dictation']['spacing'])}</p>
        </details>
      </section>

      <section>
        <h2>Write your own</h2>
        <p>{esc(day['writing']['prompt'])}</p>
        <p lang="ko" style="font-family:var(--serif);font-size:19px">{esc(day['writing']['promptKo'])}</p>
        <p class="muted">{esc(day['writing']['hint'])}</p>
        <p class="muted">Example: <span lang="ko">{esc(day['writing']['example'])}</span></p>
        <p><a class="btn btn-small btn-ghost" href="../index.html">Write it in today's lesson →</a></p>
      </section>

      <section>
        <h2>Check yourself</h2>
        <div class="quiz">{quiz}</div>
      </section>

      <section>
        <h2>More sentences like today</h2>
        <ul class="ex-list">{more}</ul>
      </section>

      <nav style="display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--line);padding-top:20px">
        <span>{prev_link}</span>
        <span>{next_link}</span>
      </nav>
    </div>

    <aside class="toc">
      <div class="section-label">Day {day['day']}</div>
      <ol>
        <li>{esc(short_date(day['date']))}</li>
        <li><a href="../index.html">Practise this line</a></li>
        <li><a href="index.html">All lessons</a></li>
        <li><a href="../book.html">My book</a></li>
      </ol>
      <p class="card-note" style="margin-top:16px">ONEUL keeps what you write in your own browser. <a href="../privacy.html">Privacy</a></p>
    </aside>
  </div>
</main>
"""
        + footer(1)
    )


def archive_index(all_days):
    cards = "".join(
        f"""
      <a class="day-card" href="{d['date']}.html" data-day-card="{d['date']}">
        <div class="d">Day {d['day']}</div>
        <div class="t" lang="ko">{esc(d['title'])}</div>
        <div class="m">{esc(short_date(d['date']))} · {esc(d['theme'])}</div>
      </a>"""
        for d in reversed(all_days)
    )
    return (
        head(
            "Archive — every ONEUL line",
            "Every daily Korean line published by ONEUL, with the sound rule, grammar point, culture note and dictation answer for each day.",
            "archive/",
            depth=1,
            page="archive",
        )
        + "\n"
        + header(depth=1, page="archive")
        + f"""
<main class="wrap">
  <section class="page-head">
    <p class="kicker">Archive</p>
    <h1>Every line, dated.</h1>
    <p>{len(all_days)} lessons so far. Each one is a minute of listening, a minute of dictation, and a page in your book. Nothing is ever taken down.</p>
  </section>
  <section style="padding:30px 0 60px">
    <div class="archive-grid">{cards}</div>
  </section>
</main>
"""
        + footer(1)
    )


def main():
    all_days = load_days()
    if not all_days:
        raise SystemExit("No content found in content/. Nothing written.")

    with open(os.path.join(CONTENT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(
            [
                {
                    "date": d["date"],
                    "day": d["day"],
                    "weekday": d.get("weekday", ""),
                    "theme": d["theme"],
                    "title": d["title"],
                    "metaDescription": d.get("metaDescription", ""),
                }
                for d in all_days
            ],
            fh,
            ensure_ascii=False,
            indent=2,
        )
        fh.write("\n")

    os.makedirs(ARCHIVE, exist_ok=True)
    for i, d in enumerate(all_days):
        prev_day = all_days[i - 1] if i > 0 else None
        next_day = all_days[i + 1] if i + 1 < len(all_days) else None
        with open(os.path.join(ARCHIVE, f"{d['date']}.html"), "w", encoding="utf-8") as fh:
            fh.write(lesson_page(d, prev_day, next_day))
    with open(os.path.join(ARCHIVE, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(archive_index(all_days))

    pages = ["", "write.html", "book.html", "pricing.html", "about.html", "privacy.html", "archive/"]
    urls = "".join(f"  <url><loc>{SITE}/{p}</loc></url>\n" for p in pages)
    urls += "".join(
        f"  <url><loc>{SITE}/archive/{d['date']}.html</loc><lastmod>{d['date']}</lastmod></url>\n"
        for d in all_days
    )
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as fh:
        fh.write(
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "</urlset>\n"
        )
    with open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8") as fh:
        fh.write(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n")

    print(f"Built {len(all_days)} lessons: {all_days[0]['date']} … {all_days[-1]['date']}")
    print(f"  content/index.json, archive/*.html ({len(all_days) + 1}), sitemap.xml, robots.txt")

    # Cache-bust the assets: GitHub Pages serves files with max-age=600, so a changed
    # app.js would otherwise keep running from the browser cache after a deploy.
    print("  asset version:", stamp_assets())


def stamp_assets():
    """Rewrite ?v=<hash> on asset links in every html file, so a deploy reaches browsers."""
    h = hashlib.sha1()
    for name in ("assets/app.js", "assets/styles.css", "assets/config.js"):
        with open(os.path.join(ROOT, name), "rb") as fh:
            h.update(fh.read())
    v = h.hexdigest()[:8]
    files = [os.path.join(ROOT, f) for f in os.listdir(ROOT) if f.endswith(".html")]
    if os.path.isdir(ARCHIVE):
        files += [os.path.join(ARCHIVE, f) for f in os.listdir(ARCHIVE) if f.endswith(".html")]
    for path in files:
        with open(path, encoding="utf-8") as fh:
            s = fh.read()
        new = s
        for name in ("app.js", "styles.css", "config.js"):
            new = re.sub(r"assets/" + re.escape(name) + r"(\?v=[0-9a-f]+)?", f"assets/{name}?v={v}", new)
        if new != s:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(new)
    return v


if __name__ == "__main__":
    main()
