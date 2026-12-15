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


def norm(s):
    """Letters only — punctuation and spacing do not change what is spoken."""
    return re.sub(r"[^0-9A-Za-z\uAC00-\uD7A3]", "", s or "")


def spoken(text):
    text = (text or "").strip()
    return text if text.endswith((".", "?", "!")) else text + "."


def synth(text, out_path, voice=VOICE):
    # `speech` writes inside the workspace only, so the raw take lives under audio/.
    raw = os.path.join(AUDIO, ".raw.mp3")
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
    args = ap.parse_args()

    os.makedirs(AUDIO, exist_ok=True)
    days = []
    for name in sorted(os.listdir(CONTENT)):
        if re.fullmatch(r"20\d\d-\d\d-\d\d\.json", name):
            with open(os.path.join(CONTENT, name), encoding="utf-8") as fh:
                days.append(json.load(fh))
    if not days:
        sys.exit("No content found in content/.")

    made = skipped = 0
    for day in sorted(days, key=lambda d: d["date"]):
        # day-1-elem.mp3 for the starter week, cafe-3-elem.mp3 for the café track
        prefix = day.get("audioPrefix") or f"day-{day['day']}"
        for lvl in day["levels"]:
            abbr = ABBR.get(lvl["key"])
            if not abbr:
                print(f"  ! unknown level key: {lvl['key']}", file=sys.stderr)
                continue
            jobs = [("", spoken(lvl["ko"]), VOICE)]
            if norm(lvl.get("dict")) and norm(lvl["dict"]) != norm(lvl["ko"]):
                jobs.append(("-dict", spoken(lvl["dict"]), VOICE))
            for suffix, text, voice in jobs:
                name = f"{prefix}-{abbr}{suffix}.mp3"
                path = os.path.join(AUDIO, name)
                if os.path.exists(path) and not args.force:
                    skipped += 1
                    continue
                synth(text, path, voice)
                size = os.path.getsize(path)
                print(f"  {name:24s} {size / 1024:6.1f} KB  {text}")
                made += 1
        other = day.get("otherPerson") or {}
        other_text = spoken(other.get("ko")) if other.get("ko") else ""
        if other_text:
            name = f"{prefix}-other.mp3"
            path = os.path.join(AUDIO, name)
            if os.path.exists(path) and not args.force:
                skipped += 1
            else:
                synth(other_text, path, OTHER_VOICE)
                size = os.path.getsize(path)
                print(f"  {name:24s} {size / 1024:6.1f} KB  {other_text}")
                made += 1

    files = [f for f in os.listdir(AUDIO) if f.endswith(".mp3")]
    total = sum(os.path.getsize(os.path.join(AUDIO, f)) for f in files)
    print(f"Audio: {made} made, {skipped} already there, {len(files)} files, {total / 1024:.1f} KB total")


if __name__ == "__main__":
    main()
