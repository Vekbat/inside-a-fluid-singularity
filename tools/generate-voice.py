"""Regenerate the optional narration assets, outside the ordinary offline build.

Use Python 3.10+ in a disposable venv with edge-tts==7.4.2 and mutagen==1.48.1.
Run python tools/generate-voice.py [chapter numbers]. Only the text below goes
to the synthesis service. Review pronunciation and cue timings after a voice
update. The service can change over time, even for the same named voice.
"""
import asyncio
import io
import json
import sys
from pathlib import Path

import edge_tts
from mutagen.mp3 import MP3

OUT = Path(__file__).resolve().parents[1] / "src" / "assets" / "voice"
VOICE = "en-GB-RyanNeural"
SCRIPT = [
    ("The Million-Dollar Mystery", [
        "Watch a ribbon of honey fold onto a spoon.",
        "Like water, or the air you breathe, honey is a fluid.",
        "The Navier–Stokes equations describe how fluids move.",
        "Here’s the million-dollar question.",
        "Start with still fluid and give it a smooth push.",
        "Could its speed grow beyond every limit before the clock strikes one?",
    ]),
    ("The Impossible Paradox", [
        "Watch the golden core.",
        "Let’s leave just a tenth of the time on the clock.",
        "The dashed outline marks its old size.",
        "It’s a third as wide, and the fluid spins over three times as fast.",
        "Yet the core has lost two thirds of its energy.",
        "How?",
    ]),
    ("The Secret of the Shrinking Stage", [
        "Take another step.",
        "In World view, watch the space the core occupies.",
        "Barely three percent of that volume remains.",
        "Now ride the core, and we zoom in with it.",
        "Energy of motion depends on how much fluid moves, and on speed squared.",
        "That’s speed multiplied by itself.",
        "It grows more than tenfold, yet the volume shrinks even faster.",
        "Again, only a third of the energy remains.",
    ]),
    ("Hitch a Ride on a Single Drop", [
        "Is a single drop trapped here forever?",
        "Follow the bright dot.",
        "It spirals in, whips through the golden throat, then shoots up the jet.",
        "The core shrinks behind it.",
        "The fast region stays in place while fresh fluid passes through.",
    ]),
    ("Slicing Open the Hourglass", [
        "Slice the vortex down the middle.",
        "Fluid streams in from both sides.",
        "It can’t pile up, so it escapes through two jets.",
        "Now look straight down.",
        "For each lap at point B, the inner layer at point A makes over five.",
        "Right on the axis, there’s no swirl at all.",
    ]),
    ("The Hidden Ripples at the Edge", [
        "At the edge, fast fluid slides past slower fluid.",
        "That difference feeds a tiny ripple until it grows.",
        "Viscosity, the fluid’s internal friction, smooths it away.",
        "Here are two families of ripples.",
        "Average their motion around the ring.",
        "They move equal amounts in and out, but the outward flow carries extra spin.",
        "That helps balance momentum.",
    ]),
    ("The Plunge Toward Zero", [
        "Back at the start, watch the clock.",
        "Every tick leaves a tenth as much time.",
        "In World view, the core disappears into the crosshair.",
        "We’re diving in, magnifying it one hundred thousand times.",
        "The swirl now runs at about a hundred and twenty thousand times its starting speed.",
        "Less than zero point zero zero two percent of the core’s original energy remains.",
    ]),
    ("Frozen on the Precipice", [
        "We’ve stopped a trillionth of a time unit short.",
        "Imagine taking those steps forever.",
        "Speed grows without bound in a finite time.",
        "That’s a singularity.",
        "Yet the energy of the whole fluid stays finite.",
        "The paths you saw illustrate a mathematical prediction.",
        "In the limit, the fastest region holds vanishingly little energy.",
    ]),
]


async def chapter(index):
    title, lines = SCRIPT[index - 1]
    # Keep typographic punctuation in the subtitles.
    words = " ".join(lines).replace("–", " ").replace("’", "'")
    for retry in range(4):
        data, times = bytearray(), []
        stream = edge_tts.Communicate(words, VOICE, rate="+2%", pitch="-3Hz",
                                      boundary="SentenceBoundary")
        try:
            async for chunk in stream.stream():
                if chunk["type"] == "audio":
                    data.extend(chunk["data"])
                elif chunk["type"] == "SentenceBoundary":
                    times.append(round(chunk["offset"] / 10_000_000, 3))
            break
        except (edge_tts.exceptions.EdgeTTSException, OSError, asyncio.TimeoutError):
            if retry == 3:
                raise
            await asyncio.sleep(2 ** retry)
    assert len(times) == len(lines), (title, times, lines)
    info = MP3(io.BytesIO(data)).info
    assert (info.sample_rate, info.channels, info.bitrate) == (24000, 1, 48000)
    seconds = round(info.length, 3)
    print(f"{index:02}   {seconds:6.3f}s   {len(data)} bytes   {title}", flush=True)
    (OUT / f"{index:02}.mp3").write_bytes(data)
    return dict(title=title, seconds=seconds,
                cues=[dict(at=t, text=line) for t, line in zip(times, lines)])


async def main():
    OUT.mkdir(exist_ok=True, parents=True)
    path = OUT / "cues.json"
    chapters = json.loads(path.read_text()) if path.exists() else [None] * len(SCRIPT)
    for index in map(int, sys.argv[1:] or range(1, len(SCRIPT) + 1)):
        assert 1 <= index <= len(SCRIPT)
        chapters[index - 1] = await chapter(index)
        path.write_text(json.dumps(chapters, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    asyncio.run(main())
