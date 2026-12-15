#!/usr/bin/env python3
"""ONEUL roleplay audio: content/counter.json  →  audio/counter-*.mp3.

The café roleplay ("Seoul Counter") is a recorded conversation, not a chatbot:
every line the barista says is a file this script makes, so the page can branch
without a server. One voice, the warm Korean man who already stands behind the
counter on the café track (audio_build.py's OTHER_VOICE).

    audio/counter-t1.mp3          "어서 오세요. 주문하시겠어요?"
    audio/counter-t3-here.mp3     a turn's line, named by the node it belongs to
    audio/counter-end-togo.mp3    a closing line

Needs the `speech` command (Pickle media generation) and ffmpeg. Run from this
folder:

    python3 counter_audio.py            # only the clips that are missing
    python3 counter_audio.py --force    # regenerate every clip
"""
import argparse
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, "content")
AUDIO = os.path.join(ROOT, "audio")

SCRIPT = os.path.join(CONTENT, "counter.json")
LEAD_IN_MS = 250
TAIL_PAD_S = 0.35
BITRATE = "64k"
SAMPLE_RATE = "24000"


def spoken(text):
    text = (text or "").strip()
    return text if text.endswith((".", "?", "!")) else text + "."


def synth(text, out_path, voice):
    raw = os.path.join(AUDIO, ".raw-counter.mp3")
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

    if not os.path.exists(SCRIPT):
        sys.exit("content/counter.json is missing.")
    with open(SCRIPT, encoding="utf-8") as fh:
        data = json.load(fh)

    voice = data.get("voice") or "ko-kr-assistant-5"
    os.makedirs(AUDIO, exist_ok=True)

    made = skipped = 0
    for key, node in data["nodes"].items():
        line = node.get("barista") or {}
        name = line.get("audio")
        if not name or not line.get("ko"):
            print(f"  ! node {key} has no barista line/audio name", file=sys.stderr)
            continue
        path = os.path.join(AUDIO, name)
        if os.path.exists(path) and not args.force:
            skipped += 1
            continue
        synth(line["ko"], path, node.get("voice") or voice)
        print(f"  {name:26s} {os.path.getsize(path) / 1024:6.1f} KB  {line['ko']}")
        made += 1

    files = sorted(f for f in os.listdir(AUDIO) if f.startswith("counter-") and f.endswith(".mp3"))
    total = sum(os.path.getsize(os.path.join(AUDIO, f)) for f in files)
    print(f"Counter audio: {made} made, {skipped} already there, {len(files)} clips, {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
