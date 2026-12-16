#!/usr/bin/env python3
"""ONEUL audio: content/*.json  →  audio/day-<n>-<lvl>.mp3 (+ -dict.mp3).

The site used to read every line with the browser's Web Speech API, which sounds
mechanical. These are real recorded lines (AI voice, Korean woman), one file per
day and level:

    audio/day-1-elem.mp3       the Elementary line, as shown on the page
    audio/day-1-elem-dict.mp3  the Step 2 dictation clip, only when that text is
                               shorter/different from the line above
    ... -beg.mp3 / -int.mp3    Beginner / Intermediate

Each clip is padded with a beat of silence at the head and tail so the first
syllable never gets clipped and a loop has somewhere to breathe.

Needs the `speech` command (Pickle media generation) and ffmpeg. Run from this
folder:

    python3 audio_build.py            # only what is missing
    python3 audio_build.py --force    # regenerate everything
"""
import argparse
import json
import os
import re
import subprocess
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, "content")
AUDIO = os.path.join(ROOT, "audio")

VOICE = "ko-kr-assistant-3"   # bright Korean woman; clear for learners
OTHER_VOICE = "ko-kr-assistant-5"  # warm Korean man: the person behind the counter
LEAD_IN_MS = 250
TAIL_PAD_S = 0.35
BITRATE = "64k"
SAMPLE_RATE = "24000"

ABBR = {"elementary": "elem", "beginner": "beg", "intermediate": "int"}

# Things the voice would read the wrong way. The page keeps the written form;
# only what goes to `speech` is replaced. Koreans say the promo "1+1" as
# 원 플러스 원, never "일 더하기 일".
SPEECH_FIXES = [
    (r"1\s*\+\s*1", "원 플러스 원"),
]


def norm(s):
    """Letters only — punctuation and spacing do not change what is spoken."""
    return re.sub(r"[^0-9A-Za-z\uAC00-\uD7A3]", "", s or "")


def spoken(text):
    text = (text or "").strip()
    return text if text.endswith((".", "?", "!")) else text + "."


def speakable(text):
    """The written line, in the form the voice should say it."""
    for pattern, repl in SPEECH_FIXES:
        text = re.sub(pattern, repl, text or "")
    return spoken(text)


def synth(text, out_path, voice=VOICE):
    # `speech` writes inside the workspace only, so the raw take lives under audio/.
    # One temp name per process, so --jobs can run several takes at once.
    raw = os.path.join(AUDIO, f".raw-{os.getpid()}-{uuid.uuid4().hex[:8]}.mp3")
    try:
        subprocess.run(
            ["speech", spoken(text), "--voice", voice, "--out", raw],
            check=True, capture_output=True, text=True,
        )
        subprocess.run(
            [
                "ffmpeg", "-v", "error", "-y", "-i", raw,
                "-af", f"adelay={LEAD_IN_MS}:all=1,apad=pad_dur={TAIL_PAD_S}",
                "-c:a", "libmp3lame", "-b:a", BITRATE, "-ar", SAMPLE_RATE, "-ac", "1",
                out_path,
            ],
            check=True, capture_output=True, text=True,
        )
    finally:
        if os.path.exists(raw):
            os.remove(raw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="regenerate files that already exist")
    ap.add_argument("--jobs", type=int, default=4, help="how many takes to run at once (default 4)")
    args = ap.parse_args()

    os.makedirs(AUDIO, exist_ok=True)
    days = []
    for name in sorted(os.listdir(CONTENT)):
        if re.fullmatch(r"20\d\d-\d\d-\d\d\.json", name):
            with open(os.path.join(CONTENT, name), encoding="utf-8") as fh:
                days.append(json.load(fh))
    if not days:
        sys.exit("No content found in content/.")

    # One list of takes, then a small pool: each `speech` call is a network round
    # trip of ten to thirty seconds, and there are hundreds of them.
    takes = []
    skipped = 0
    for day in sorted(days, key=lambda d: d["date"]):
        # day-1-elem.mp3 for the starter week, cafe-3-elem.mp3 for the café track
        prefix = day.get("audioPrefix") or f"day-{day['day']}"
        for lvl in day["levels"]:
            abbr = ABBR.get(lvl["key"])
            if not abbr:
                print(f"  ! unknown level key: {lvl['key']}", file=sys.stderr)
                continue
            jobs = [("", speakable(lvl["ko"]), VOICE)]
            if norm(lvl.get("dict")) and norm(lvl["dict"]) != norm(lvl["ko"]):
                jobs.append(("-dict", speakable(lvl["dict"]), VOICE))
            for suffix, text, voice in jobs:
                name = f"{prefix}-{abbr}{suffix}.mp3"
                path = os.path.join(AUDIO, name)
                if os.path.exists(path) and not args.force:
                    skipped += 1
                    continue
                takes.append((name, path, text, voice))
        other = day.get("otherPerson") or {}
        other_text = speakable(other.get("ko")) if other.get("ko") else ""
        if other_text:
            name = f"{prefix}-other.mp3"
            path = os.path.join(AUDIO, name)
            if os.path.exists(path) and not args.force:
                skipped += 1
            else:
                takes.append((name, path, other_text, OTHER_VOICE))

    made = 0
    failed = []

    def run(take):
        name, path, text, voice = take
        try:
            synth(text, path, voice)
        except subprocess.CalledProcessError as exc:
            return (name, text, (exc.stderr or "").strip()[:200])
        size = os.path.getsize(path)
        return (name, text, f"{size / 1024:6.1f} KB")

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for name, text, note in pool.map(run, takes):
            if note.endswith("KB"):
                print(f"  {name:28s} {note}  {text}")
                made += 1
            else:
                failed.append((name, text, note))
                print(f"  ! {name}: {note}", file=sys.stderr)

    files = [f for f in os.listdir(AUDIO) if f.endswith(".mp3")]
    total = sum(os.path.getsize(os.path.join(AUDIO, f)) for f in files)
    print(f"Audio: {made} made, {skipped} already there, {len(files)} files, {total / 1024:.1f} KB total")
    if failed:
        print(f"  {len(failed)} takes failed — run again to retry them", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
