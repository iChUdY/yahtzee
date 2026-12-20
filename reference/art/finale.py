"""Pět na sametu, finale — the winner's tag for the end of a match, concert B-flat."""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "maluj" / "art"))
from session import FS, Pit, room, session, sf

BEAT = 60 / 104
SECONDS = 6.3
# GameScore fades every layer in over 0.4 s. Silence first, so the pickup is heard.
LEAD = 0.25
LEVEL = 0.109
# Swung eighths put a triplet's second and third note here inside a beat.
TRIPLET = (0, 0.533, 1.111)
# The table's own room: the seed of score.py.
ROOM = 0x5F317


def tag(output):
    p = Pit(5, 8, 5 * 4 * BEAT, 0x5F31A, swing=0.25)

    # Pickup on the last beat: the head's five notes (F A C D Bb) begin.
    p.bar(0, 0.96)
    for t, lead, under, gain in zip(TRIPLET, (65, 69, 72), (57, 60, 63), (0.44, 0.47, 0.51)):
        p.play("reed", 6 + t, lead, 0.50, gain, seat=0.07)
        p.play("piano", 6 + t, under, 0.50, gain * 0.38)
    p.play("bass", 7.111, 41, 0.7, 0.34)
    p.play("swell", 6.0, 0, 2.0, 0.30)
    for t, gain in zip(TRIPLET, (0.075, 0.095, 0.130)):
        p.play("snare", 6 + t, 0, 0.5, gain)

    # The idea lands, then answers itself a fourth higher. The same changes as the head.
    p.bar(1, 1.04)
    p.play("reed", 0, 74, 1.82, 0.50, seat=0.07)
    p.play("reed", 2, 70, 1.30, 0.44, seat=0.07)
    for t, lead, under, gain in zip(TRIPLET, (70, 74, 77), (62, 65, 70), (0.45, 0.48, 0.52)):
        p.play("reed", 4 + t, lead, 0.50, gain, seat=0.07)
        p.play("piano", 4 + t, under, 0.50, gain * 0.42)
    p.play("reed", 6, 79, 1.80, 0.52, seat=0.07)
    p.chord("piano", 0, (58, 62, 67, 74), 1.5, 0.37, roll=0.006)
    p.chord("piano", 2.02, (58, 65, 70), 0.75, 0.25, roll=0.005)
    p.chord("piano", 6, (58, 62, 65, 69), 1.4, 0.33, roll=0.006)
    for t, root, gain in ((0, 34, 0.50), (2, 38, 0.40), (4, 43, 0.43), (6, 38, 0.43)):
        p.play("bass", t, root, 1.7, gain, roll=-0.006)
    for t in (2, 6):
        p.play("snare", t, 0, 0.47, 0.105, roll=0.010)

    # Two bright beats: the piano climbs to the top, the clarinet leans into home.
    p.bar(2, 1.07)
    p.chord("piano", 0, (58, 63, 67, 75), 1.4, 0.38, roll=0.006)
    p.play("reed", 0, 75, 1.75, 0.48, seat=0.07)
    p.chord("piano", 2, (57, 62, 63), 0.9, 0.26, roll=0.005)
    p.play("piano", 2, 77, 1.15, 0.47)
    p.play("piano", 3, 81, 0.80, 0.50)
    p.play("reed", 2, 72, 0.96, 0.42, seat=0.07)
    p.play("reed", 3, 69, 0.86, 0.44, seat=0.07)
    for t, root, ticks, gain in ((0, 36, 1.7, 0.45), (2, 41, 0.9, 0.39), (3, 33, 0.8, 0.40)):
        p.play("bass", t, root, ticks, gain, roll=-0.006)
    p.play("snare", 3, 0, 0.6, 0.130)
    p.play("swell", 2, 0, 2.0, 0.28)
    # Home: B-flat six-nine, rolled upwards and left to ring.
    p.chord("piano", 4, (58, 62, 67, 72, 77, 82), 9.5, 0.46, roll=0.011)
    p.play("reed", 4.03, 70, 5.4, 0.44, seat=0.07)
    p.play("bass", 4, 34, 9.0, 0.56, roll=-0.004)
    p.play("ride", 4, 0, 9.0, 0.38)
    p.play("snare", 4, 0, 0.6, 0.135)

    # A light ride keeps the swing between the strokes.
    for bar, ticks in ((1, (0, 2, 3, 4, 6, 7)), (2, (0, 2, 3))):
        p.bar(bar, 1)
        for t in ticks:
            p.play("ride", t, 0, 0.65, 0.22 if t in (2, 6) else 0.13, roll=0.006)

    cut(p, output / "finale.ogg")


def cut(p, path):
    """The table's room, a steady centre, headroom for small speakers and a natural end."""
    x = p.x + room(p.x, 1.2, ROOM)
    x = 0.80 * x + 0.20 * x.mean(axis=1, keepdims=True)
    start = round((p.when(6) - LEAD) * FS)
    x = x[start : start + round(SECONDS * FS)].copy()
    hush = round((LEAD - 0.03) * FS)
    x[:hush] = 0
    x[hush : hush + 200] *= np.linspace(0, 1, 200)[:, None]
    fade = round(1.6 * FS)
    x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    x *= LEVEL / np.sqrt(np.mean(x * x))
    x = 0.62 * np.tanh(x / 0.62)
    assert np.isfinite(x).all()
    path.parent.mkdir(exist_ok=True, parents=True)
    with sf.SoundFile(
        path, "w", samplerate=FS, channels=2, format="OGG", subtype="VORBIS", compression_level=0.28
    ) as stream:
        for i in range(0, len(x), 4096):
            stream.write(x[i : i + 4096])
    print(
        path.name, len(x), "frames", sum(p.counts.values()), "notes; downbeat at",
        round(p.when(8) - p.when(6) + LEAD, 3), "s; last chord at",
        round(p.when(20) - p.when(6) + LEAD, 3), "s;", path.stat().st_size, "bytes",
    )


if __name__ == "__main__":
    tag(session({"piano", "reed", "reedS", "bass", "ride", "snare", "swell"}))
