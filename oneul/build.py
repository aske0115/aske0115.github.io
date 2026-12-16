#!/usr/bin/env python3
"""ONEUL build: content/*.json  →  content/index.json, lesson pages, track pages,
the situation map, sitemap.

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
TRACKS = os.path.join(ROOT, "tracks")
SITE = "https://aske0115.github.io/oneul"
BRAND = "ONEUL"

# What each live track is, in one or two honest sentences. The lesson content
# lives in content/*.json; this is only the frame around it.
TRACK_TEXT = {
    "cafe": {
        "name": "Café & Ordering",
        "emoji": "☕",
        "kicker": "Situation 1 · this week",
        "tagline": "Order a drink in Seoul without switching to English.",
        "intro": [
            "Seven days inside one situation: a café counter. Day 1 is the sentence that orders any drink. Day 2 changes it (less sweet, no ice). Day 3 is the part every app skips — what the person across the counter says to you. Day 4 moves the same order up and down the politeness scale. Day 5 is the wrong drink. Day 6 is the short words regulars use. Day 7 is the mission: say it in a real café.",
            "Each day has three levels of the same line, a sound rule, one grammar point, the culture you cannot look up, and three questions. Audio is recorded, not synthesised by your browser.",
        ],
        "after": "Next week: 🌱 Daily Essentials — seven ordinary situations, one line each, the week ONEUL started with.",
    },
    "daily": {
        "name": "Daily Essentials",
        "emoji": "🌱",
        "kicker": "Starter Week",
        "tagline": "Seven days, seven situations — a taste of everything.",
        "intro": [
            "This is where ONEUL started: seven lines in seven days, one ordinary situation each — rain, breakfast, a film at the weekend, a crowded subway, a bowl of 김치찌개, meeting someone for the first time, the end of a long day.",
            "It is not a course. It is a week of proof that three minutes a day leaves something behind. Read any day, in any order, and write your own line underneath.",
        ],
        "after": "Next week: 🏪 Convenience Store — the counter, the two questions, and the receipt.",
    },
    "convenience": {
        "name": "Convenience Store",
        "emoji": "🏪",
        "kicker": "Situation 3 · this week",
        "tagline": "One item, two questions, and out the door — the Korean you use every single day.",
        "intro": [
            "The convenience store is the first place most people in Korea speak Korean without thinking about it. Day 1 is the whole transaction in one line: 이거 하나 주세요. Day 2 is the microwave. Day 3 is what the clerk asks you about points and bags, and what to answer. Day 4 is cash, card and the receipt — the politeness level you actually use at a counter. Day 5 is the 1+1 sticker that does not ring up. Day 6 is 택배 and the ATM behind the door. Day 7 is the mission: one store, no English, start to finish.",
            "Seven days, three levels a day, a recorded line for what the clerk says back, and one small sound rule that makes you sound like a regular instead of a visitor.",
        ],
        "after": "Next week: 🍜 Restaurant & Dining — how many people, what you order, and the bill.",
    },
    "restaurant": {
        "name": "Restaurant & Dining",
        "emoji": "🍜",
        "kicker": "Situation 4 · this week",
        "tagline": "Sit down, order, ask for more 반찬, and pay without a misunderstanding.",
        "intro": [
            "A Korean restaurant is five short conversations, not one. Day 1 is the doorway: how many people. Day 2 is the order, and the 반찬 that keeps coming. Day 3 is spice, and the one sentence that gets you a mild bowl. Day 4 is the bill — together, or 따로. Day 5 is the reservation that is not in their book. Day 6 is 포장, the container, and the five hundred won for it. Day 7 is the mission: a full meal, ordered and paid for in Korean.",
            "The clerk at the door, the server at the table and the person at the till all get their own recorded lines here, because they do not say the same thing.",
        ],
        "after": "Next week: 🚇 Subway, Bus & Taxi — the card, the exit, the transfer and the last train.",
    },
    "transit": {
        "name": "Subway, Bus & Taxi",
        "emoji": "🚇",
        "kicker": "Situation 5 · this week",
        "tagline": "Charge the card, find the exit, change lines, and stop the taxi where you want.",
        "intro": [
            "Seoul moves without you saying much — until something goes wrong. Day 1 is the T-money charge at the counter. Day 2 is the exit number, the one fact that decides whether you walk ten metres or ten minutes. Day 3 is the transfer, and how to confirm you are going the right way. Day 4 is the taxi: the destination, and how to say it so the driver nods. Day 5 is stopping the taxi before it passes your street. Day 6 is 막차, 첫차 and the direction you are sure you got wrong. Day 7 is the mission: a whole trip, one line at a time.",
            "Station names, numbers and exits are where Korean stops being a language lesson and starts being a map. This week is that map.",
        ],
        "after": "Next week: 🛍️ Shopping & Pharmacy — the fitting room, the exchange, and what hurts.",
    },
    "shopping": {
        "name": "Shopping & Pharmacy",
        "emoji": "🛍️",
        "kicker": "Situation 6 · this week",
        "tagline": "Try it on, ask for the next size up, and explain a symptom at the pharmacy.",
        "intro": [
            "Shopping in Korea is easy right up to the moment something does not fit, and the pharmacy is easy right up to the moment you have to name the symptom instead of pointing. Day 1 is the fitting room. Day 2 is another size, another colour. Day 3 is the exchange, and the week they count from. Day 4 is the pharmacy counter: what hurts, and what you can take. Day 5 is how often and when to take it, and what not to mix it with. Day 6 is the tax refund and the passport they will ask for. Day 7 is the mission: one shop where you ask for something that is not on the shelf.",
            "This is the week where one wrong word costs money — 교환 versus 환불, 하루 세 번 versus 하루에 세 번 — so the grammar is small and exact.",
        ],
        "after": "That is six weeks and 42 days. Next in season 1: 🎬 K-Drama & Reactions — the lines you hear and cannot catch.",
    },
}

# Reading order everywhere on the site: the two weeks that were already live come
# first, then the four that were added for the six-week season (2026-12-30 onward).
TRACK_ORDER = ["cafe", "daily", "convenience", "restaurant", "transit", "shopping"]

ROADMAP = [
    {
        "emoji": "🎬",
        "name": "K-Drama & Reactions",
        "line": "미쳤다, 진짜, 대박 — what they say with no subtitles.",
        "when": "Next",
    },
    {
        "emoji": "👋",
        "name": "Friends & Dating",
        "line": "반말, 약속, and the text you send after the first meeting.",
        "when": "Season 1",
    },
    {
        "emoji": "🗣️",
        "name": "Politeness & Honorifics",
        "line": "-시-, 드리다, and who you bow to first.",
        "when": "Season 1",
    },
    {
        "emoji": "💼",
        "name": "Work & Office",
        "line": "회식, 보고, and the email that ends in 드립니다.",
        "when": "Season 1",
    },
]

LATER = "K-POP & fandom · Home & neighbours · Health & hospital · Delivery apps · TOPIK & opinion"

SLOT_LABELS = {
    1: "The line you will say",
    2: "Ask it differently",
    3: "What they say back",
    4: "Tone",
    5: "When it goes wrong",
    6: "Culture in one word",
    7: "The mission",
}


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


def day_track(day):
    slug = day.get("trackSlug", "daily")
    meta = TRACK_TEXT.get(slug, {})
    return {
        "slug": slug,
        "name": day.get("track") or meta.get("name", slug.title()),
        "emoji": day.get("trackEmoji") or meta.get("emoji", "•"),
        "slot": day.get("slot") or day.get("day"),
    }


def track_groups(days):
    """[(slug, meta-ish dict with days)] in reading order: starter week, then live tracks."""
    groups = {}
    for d in days:
        t = day_track(d)
        g = groups.setdefault(t["slug"], {"slug": t["slug"], "name": t["name"], "emoji": t["emoji"], "days": []})
        g["days"].append(d)
    # The café week is the front door: it is the situation that shows what ONEUL is
    # (the line you say, then what they say back), so it comes first everywhere.
    keys = [k for k in TRACK_ORDER if k in groups] + [k for k in groups if k not in TRACK_ORDER]
    return [groups[k] for k in keys]


def slot_label(day):
    """The name of this day's slot. The starter week is a taster of seven days,
    so it does not carry the track slot names (first line, tone, mission)."""
    t = day_track(day)
    if t["slug"] == "daily":
        return day.get("slotName") or "Taster"
    return SLOT_LABELS.get(t["slot"], day.get("slotName", "Lesson"))


def clip_prefix(day):
    return day.get("audioPrefix") or ("day-" + str(day["day"]))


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
      <a href="{p}tracks/index.html"{cur('tracks')}>Tracks</a>
      <a href="{p}archive/index.html"{cur('archive')}>Archive</a>
      <a href="{p}book.html"{cur('book')}>My book</a>
      <a href="{p}support.html" class="nav-hide"{cur('support')}>Support</a>
      <a href="{p}write.html" class="nav-hide"{cur('write')}>My lines</a>
    </nav>
    <span class="streak-pill" id="streakPill" hidden>🔥 0</span>
  </div>
</header>"""


def footer(depth=0):
    p = "../" * depth
    return f"""<footer class="site-footer">
  <div class="wrap foot-grid">
    <div><strong style="font-family:var(--serif);font-weight:600">ONEUL</strong> — one Korean line a day. Free, no account, no paywall.</div>
    <nav aria-label="Footer">
      <a href="{p}tracks/index.html">Tracks</a>
      <a href="{p}archive/index.html">Archive</a>
      <a href="{p}book.html">My book</a>
      <a href="{p}write.html">My lines</a>
      <a href="{p}support.html">Support</a>
      <a href="{p}about.html">About</a>
      <a href="{p}privacy.html">Privacy</a>
    </nav>
  </div>
</footer>
</body>
</html>"""


def said_block(day, prefix, depth=1):
    """The other person's line — the part of a conversation learners never practise."""
    other = day.get("otherPerson")
    if not other:
        return ""
    p = "../" * depth
    return f"""
      <section class="said">
        <h2>What they say to you</h2>
        <p class="panel-sub">The half of the conversation nobody teaches. Play it, then answer out loud before you read the reply.</p>
        <div class="said-block">
          <div class="said-head">
            <span class="who">{esc(day_track(day)['emoji'])} The other side</span>
            <button class="btn btn-ghost btn-small line-play" data-play-file="{esc(prefix)}-other.mp3"
              data-play-text="{esc(other['ko'])}" aria-label="Play what the other person says">▶ Listen</button>
          </div>
          <div class="ko" lang="ko">{esc(other['ko'])}</div>
          <div class="romanization">{esc(other.get('romanization', ''))}</div>
          <div class="en">{esc(other.get('en', ''))}</div>
          <p class="said-note">{esc(other.get('note', ''))}</p>
          <div class="said-reply">
            <div class="section-label">Say this back</div>
            <div class="ko" lang="ko">{esc(other.get('reply', ''))}</div>
            <div class="en">{esc(other.get('replyEn', ''))}</div>
          </div>
        </div>
      </section>"""


def mission_block(day):
    m = day.get("mission")
    if not m:
        return ""
    steps = "".join(f"<li>{esc(s)}</li>" for s in m.get("steps", []))
    return f"""
      <section class="mission">
        <div class="section-label">Day 7 · the mission</div>
        <h2>{esc(m.get('title', 'The mission'))}</h2>
        <p class="panel-sub">{esc(m.get('en', ''))}</p>
        <ol class="mission-steps">{steps}</ol>
        <p class="mission-fallback">{esc(m.get('fallback', ''))}</p>
      </section>"""


def lesson_page(day, prev_day, next_day):
    levels = "".join(
        f"""
      <div class="level-block">
        <div class="lvl-head">
          <div class="lvl">{esc(l['label'])} · {esc(l['tag'])}</div>
          <button class="btn btn-ghost btn-small line-play" data-play-file="{esc(clip_prefix(day))}-{esc(ABBR.get(l['key'], 'line'))}.mp3"
            data-play-text="{esc(l['ko'])}" aria-label="Play the {esc(l['label'])} line">▶ Listen</button>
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

    prev_link = f'<a href="{prev_day["date"]}.html">← {esc(short_date(prev_day["date"]))}: {esc(prev_day["title"])}</a>' if prev_day else ""
    next_link = f'<a href="{next_day["date"]}.html">{esc(short_date(next_day["date"]))}: {esc(next_day["title"])} →</a>' if next_day else ""

    t = day_track(day)
    slot = slot_label(day)
    total = len(TRACK_DAYS.get(t["slug"], [1, 2, 3, 4, 5, 6, 7]))

    return (
        head(
            f"{day['title']} — {BRAND}, {t['name']} day {t['slot']}",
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
    <p class="kicker">{esc(t['emoji'])} {esc(t['name'])} <span class="sep">·</span> Day {t['slot']} of {total} <span class="sep">·</span> {esc(short_date(day['date']))}, {day['date'][:4]}</p>
    <h1 lang="ko">{esc(day['title'])}</h1>
    <p>{esc(day['metaDescription'])}</p>
    <p class="slot-line">{esc(slot)} — {esc(day.get('theme', ''))}</p>
    <p style="margin-top:16px">
      <a class="btn btn-primary btn-small" href="../index.html">Practise this line →</a>
      <a class="btn btn-ghost btn-small" href="../tracks/{esc(t['slug'])}.html">{esc(t['emoji'])} The whole week</a>
    </p>
  </section>

  <div class="lesson-body">
    <div>
      <section>
        <h2>Today's line, in three levels</h2>
        {levels}
      </section>
{said_block(day, clip_prefix(day))}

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
{mission_block(day)}
      <nav style="display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--line);padding-top:20px">
        <span>{prev_link}</span>
        <span>{next_link}</span>
      </nav>
    </div>

    <aside class="toc">
      <div class="section-label">{esc(t['emoji'])} Day {t['slot']}</div>
      <ol>
        <li>{esc(short_date(day['date']))}</li>
        <li><a href="../index.html">Practise this line</a></li>
        <li><a href="../tracks/{esc(t['slug'])}.html">The whole week</a></li>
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


ABBR = {"elementary": "elem", "beginner": "beg", "intermediate": "int"}
TRACK_DAYS = {}


def track_card(track, depth=0):
    p = "../" * depth
    meta = TRACK_TEXT.get(track["slug"], {})
    days = track["days"]
    first = days[0]
    return f"""
      <a class="track-card" href="{p}tracks/{esc(track['slug'])}.html">
        <div class="track-emoji" aria-hidden="true">{esc(track['emoji'])}</div>
        <div class="track-meta">
          <div class="track-kicker">{esc(meta.get('kicker', 'Track'))} <span class="dot-badge">Free</span></div>
          <h3>{esc(track['name'])}</h3>
          <p>{esc(meta.get('tagline', ''))}</p>
          <div class="track-facts">{len(days)} days <span class="sep">·</span> <span lang="ko">{esc(first['title'])}</span></div>
        </div>
        <span class="track-go" aria-hidden="true">→</span>
      </a>"""


def roadmap_card(item):
    return f"""
      <div class="roadmap-card soon">
        <div class="track-emoji" aria-hidden="true">{esc(item['emoji'])}</div>
        <div class="track-meta">
          <div class="track-kicker">{esc(item['when'])} <span class="dot-badge soon">Opening soon</span></div>
          <h3>{esc(item['name'])}</h3>
          <p>{esc(item['line'])}</p>
        </div>
      </div>"""


def archive_index(all_days, groups):
    tabs = "".join(
        f'<button class="track-tab" role="tab" data-track-tab="{esc(g["slug"])}" aria-selected="{"true" if i == 0 else "false"}">'
        f'{esc(g["emoji"])} {esc(g["name"])}</button>'
        for i, g in enumerate(groups)
    )
    blocks = ""
    for i, g in enumerate(groups):
        meta = TRACK_TEXT.get(g["slug"], {})
        cards = "".join(
            f"""
        <a class="day-card" href="{d['date']}.html" data-day-card="{d['date']}">
          <div class="d">Day {d.get('slot', d['day'])} · {esc(slot_label(d))}</div>
          <div class="t" lang="ko">{esc(d['title'])}</div>
          <div class="m">{esc(short_date(d['date']))} · {esc(d['theme'])}</div>
          {f'<div class="said-mini">💬 {esc(d["otherPerson"]["ko"])}</div>' if d.get('otherPerson') else ''}
        </a>"""
            for d in g["days"]
        )
        blocks += f"""
    <section class="track-block" data-track-block="{esc(g['slug'])}"{' hidden' if i else ''}>
      <div class="track-block-head">
        <h2>{esc(g['emoji'])} {esc(g['name'])}</h2>
        <p>{esc(meta.get('tagline', ''))} <a href="{'../tracks/' + esc(g['slug']) + '.html'}">Open the track →</a></p>
      </div>
      <div class="archive-grid">{cards}</div>
    </section>"""

    return (
        head(
            "Archive — every ONEUL line, by situation",
            "Every daily Korean line ONEUL has published, grouped into situations: the café week, the starter week, the convenience store, the restaurant, transit and shopping. Sound rule, grammar point, what the other person says, culture note and dictation answer for each day.",
            "archive/",
            depth=1,
            page="archive",
        )
        + "\n"
        + header(depth=1, page="archive")
        + f"""
<main class="wrap" id="main">
  <section class="page-head">
    <p class="kicker">Situation map</p>
    <h1>Every line, by situation.</h1>
    <p>{len(all_days)} lessons so far, in {len(groups)} situations. Nothing is ever taken down or locked: today, last week and the first day all stay free.</p>
  </section>

  <section style="padding:26px 0 6px">
    <div class="track-tabs" role="tablist" aria-label="Situations">{tabs}</div>
  </section>
{blocks}

  <section class="roadmap" style="padding:8px 0 60px">
    <div class="section-label">Coming next</div>
    <div class="roadmap-grid">{"".join(roadmap_card(i) for i in ROADMAP)}</div>
    <p class="roadmap-later">Later in season 1: {esc(LATER)}</p>
  </section>
</main>
"""
        + footer(1)
    )


def tracks_index(groups):
    live = "".join(track_card(g, depth=1) for g in groups)
    return (
        head(
            "Tracks — ONEUL situations",
            "ONEUL is one Korean line a day inside a situation: six weeks, 42 days, and each week walks into one real situation and out again — café, daily, convenience store, restaurant, transit, shopping.",
            "tracks/",
            depth=1,
            page="tracks",
        )
        + "\n"
        + header(depth=1, page="tracks")
        + f"""
<main class="wrap" id="main">
  <section class="page-head">
    <p class="kicker">Tracks</p>
    <h1>A week per situation.</h1>
    <p>Seven days is enough to walk into one real situation and come out the other side. Each day is still three minutes: the line, what they say back, one sound rule, one page in your book.</p>
  </section>

  <section style="padding:30px 0 20px">
    <div class="section-label">Open now</div>
    <div class="track-list">{live}</div>
  </section>

  <section style="padding:6px 0 20px">
    <div class="section-label">Coming next</div>
    <div class="track-list">{"".join(roadmap_card(i) for i in ROADMAP)}</div>
    <p class="roadmap-later">Later in season 1: {esc(LATER)}</p>
  </section>

  <section class="panel" style="margin-bottom:60px">
    <h2 style="font-size:20px">Why one situation at a time</h2>
    <p class="rule-body">A random sentence a day teaches you sentences. A week inside one situation teaches you a situation: the order, the follow-up question, the politeness level, the thing that goes wrong. By day seven you can stand at a counter and finish the conversation — which is the only test that counts.</p>
  </section>
</main>
"""
        + footer(1)
    )


def track_page(group):
    meta = TRACK_TEXT.get(group["slug"], {})
    days = group["days"]
    rows = ""
    for d in days:
        slot = d.get("slot", d["day"])
        other = d.get("otherPerson")
        other_html = ""
        if other:
            other_html = f"""<div class="t-said"><span class="section-label">They say</span>
              <span class="ko" lang="ko">{esc(other['ko'])}</span>
              <span class="en">{esc(other.get('en', ''))}</span></div>"""
        rows += f"""
      <article class="track-day">
        <div class="t-num">Day {slot}</div>
        <div class="t-main">
          <div class="t-slot">{esc(slot_label(d))} · {esc(d.get('theme', ''))}</div>
          <h3 lang="ko"><a href="../archive/{esc(d['date'])}.html">{esc(d['title'])}</a></h3>
          <p class="t-en">{esc(d['levels'][1]['en'])}</p>
          {other_html}
          <p class="t-do"><a href="../index.html?date={esc(d['date'])}">Practise this day →</a></p>
        </div>
        <button class="btn btn-ghost btn-small line-play" data-play-file="{esc(clip_prefix(d))}-beg.mp3"
          data-play-text="{esc(d['levels'][1]['ko'])}" aria-label="Play day {slot}">▶</button>
      </article>"""

    intro = "".join(f"<p>{esc(x)}</p>" for x in meta.get("intro", []))
    counter_block = ""
    toc_counter = ""
    if group["slug"] == "cafe":
        counter_block = """
      <section class="panel counter-cta">
        <div class="section-label">The counter, with no marking</div>
        <h2>Seoul Counter — three turns, right now</h2>
        <p class="rule-body">He asks what you want. You pick one of three replies, and he answers in a voice recorded for exactly that answer: here or to go, then the mug or the carrier. Nothing is generated while you play — the whole conversation is a set of lines that were written and recorded before you arrived.</p>
        <p><a class="btn btn-primary" href="counter.html">Step up to the counter →</a></p>
      </section>"""
        toc_counter = '<li><a href="counter.html">The roleplay</a></li>'

    return (
        head(
            f"{group['emoji']} {group['name']} — 7 days — ONEUL",
            f"{meta.get('tagline', '')} A seven-day Korean track: the line, what the other person says back, the sound rule, the culture and a mission on day 7.",
            f"tracks/{group['slug']}.html",
            depth=1,
            page="tracks",
        )
        + "\n"
        + header(depth=1, page="tracks")
        + f"""
<main class="wrap" id="main">
  <section class="page-head">
    <p class="kicker">{esc(meta.get('kicker', 'Track'))} <span class="sep">·</span> {len(days)} days <span class="sep">·</span> Free</p>
    <h1>{esc(group['emoji'])} {esc(group['name'])}</h1>
    <p>{esc(meta.get('tagline', ''))}</p>
  </section>

  <div class="lesson-body">
    <div>
      <section class="track-intro">{intro}</section>{counter_block}
      <section>
        <h2>The seven days</h2>
        <div class="track-days">{rows}</div>
      </section>
      <section class="panel">
        <div class="section-label">After this week</div>
        <p class="rule-body">{esc(meta.get('after', ''))}</p>
      </section>
      <p><a class="btn btn-primary" href="../index.html">Start with today's line →</a></p>
    </div>
    <aside class="toc">
      <div class="section-label">On this page</div>
      <ol>
        <li>The seven days</li>{toc_counter}
        <li><a href="../archive/index.html">Every line, by situation</a></li>
        <li><a href="index.html">All tracks</a></li>
        <li><a href="../book.html">My book</a></li>
      </ol>
    </aside>
  </div>
</main>
"""
        + footer(1)
    )


def main():
    all_days = load_days()
    if not all_days:
        raise SystemExit("No content found in content/. Nothing written.")

    groups = track_groups(all_days)
    for g in groups:
        TRACK_DAYS[g["slug"]] = [d.get("slot", d["day"]) for d in g["days"]]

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
                    "track": day_track(d)["name"],
                    "trackSlug": day_track(d)["slug"],
                    "trackEmoji": day_track(d)["emoji"],
                    "slot": day_track(d)["slot"],
                    "slotName": slot_label(d),
                    "otherKo": (d.get("otherPerson") or {}).get("ko", ""),
                    "otherEn": (d.get("otherPerson") or {}).get("en", ""),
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
        fh.write(archive_index(all_days, groups))

    os.makedirs(TRACKS, exist_ok=True)
    with open(os.path.join(TRACKS, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(tracks_index(groups))
    for g in groups:
        with open(os.path.join(TRACKS, f"{g['slug']}.html"), "w", encoding="utf-8") as fh:
            fh.write(track_page(g))

    pages = ["", "tracks/", "write.html", "book.html", "support.html", "about.html", "privacy.html", "archive/"]
    pages += [f"tracks/{g['slug']}.html" for g in groups]
    pages += ["tracks/counter.html"]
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

    print(f"Built {len(all_days)} lessons in {len(groups)} tracks: {all_days[0]['date']} … {all_days[-1]['date']}")
    print(f"  content/index.json, archive/*.html ({len(all_days) + 1}), tracks/*.html ({len(groups) + 1}), sitemap.xml, robots.txt")

    # Cache-bust the assets: GitHub Pages serves files with max-age=600, so a changed
    # app.js would otherwise keep running from the browser cache after a deploy.
    print("  asset version:", stamp_assets())


def stamp_assets():
    """Rewrite ?v=<hash> on asset links in every html file, so a deploy reaches browsers."""
    h = hashlib.sha1()
    for name in ("assets/app.js", "assets/styles.css", "assets/config.js",
                 "assets/interactive.css", "assets/counter.js", "assets/recorder.js"):
        with open(os.path.join(ROOT, name), "rb") as fh:
            h.update(fh.read())
    v = h.hexdigest()[:8]
    files = [os.path.join(ROOT, f) for f in os.listdir(ROOT) if f.endswith(".html")]
    for folder in (ARCHIVE, TRACKS):
        if os.path.isdir(folder):
            files += [os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".html")]
    for path in files:
        with open(path, encoding="utf-8") as fh:
            s = fh.read()
        new = s
        for name in ("app.js", "styles.css", "config.js",
                     "interactive.css", "counter.js", "recorder.js"):
            new = re.sub(r"assets/" + re.escape(name) + r"(\?v=[0-9a-f]+)?", f"assets/{name}?v={v}", new)
        if new != s:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(new)
    return v


if __name__ == "__main__":
    main()
