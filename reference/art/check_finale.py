"""The end of match as the TV plays it: file checks, overlaps and proof mixes. See README.md."""

import argparse
import hashlib
import re
import sys
from pathlib import Path

import numpy as np

GAME = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(GAME.parent / "maluj" / "art"))
from check_session import FS, db, decode, measure, rms, sf, signal, windows

# Entry.kt and TableSound.kt: gain of the jingle and of the effects. GameScore fades a layer in.
MUSIC, EFFECT, FADE = 0.5, 0.68, 0.41
KOTLIN = (GAME / "src/main/java/cz/milionar/game/yahtzee/Finale.kt").read_text()
MARK = {k: int(v) / 1000 for k, v in re.findall(r"const val (\w+) = (\d+)L", KOTLIN)}
SECONDS = 13


def timeline(seats, music):
    """FinaleScreen.start: every cue of the sequence for this many seats."""
    at = [(MARK["UPPER"] + i * MARK["ROW"], "tally") for i in range(6)]
    at += [(MARK["LOWER"] + i * MARK["ROW"], "tally") for i in range(7)]
    at += [(MARK["BONUS"], "stamp"), (MARK["EXTRA"], "stamp"), (MARK["TOTAL"] + MARK["TOTAL_MS"], "score")]
    at += [(MARK["WIN"] - MARK["DROP_SPAN"] * i / max(1, seats - 1), "dice_impact") for i in range(seats)]
    at += [(MARK["TITLES"] + MARK["TITLE_STEP"] * i, "stamp") for i in range(seats)]
    at += [(MARK["RECORD"], "record")]
    return sorted(at + ([] if music else [(MARK["WIN"], "fanfare")]))


def mix(cues, events, jingle, late):
    out = np.zeros((SECONDS * FS, 2))
    for at, name in events:
        k = round(at * FS)
        clip = cues[name][: len(out) - k]
        out[k : k + len(clip)] += clip[:, None]
    bed = np.zeros_like(out)
    if jingle is not None:
        k = round((MARK["JINGLE"] + late) * FS)
        ramp = np.clip(np.arange(len(jingle)) / FS / FADE, 0, 1)[:, None]
        bed[k : k + len(jingle)] = MUSIC * ramp * jingle
    return out, bed


def audit(args):
    args.proof.mkdir(parents=True, exist_ok=True)
    path = args.assets / "music" / "finale.ogg"
    spec = sf.info(path)
    assert (spec.format, spec.subtype, spec.samplerate, spec.channels) == ("OGG", "VORBIS", FS, 2)
    x = decode(path)
    if args.rerender:
        assert np.array_equal(x, decode(args.rerender / "music" / path.name)), "render mismatch"
    loudness, _, peak = measure(path)
    fold = db(rms(x.mean(axis=1)) / max(map(rms, x.T)))
    print("finale", hashlib.sha256(path.read_bytes()).hexdigest(), len(x), "frames")
    print(f"{loudness} LUFS / {peak} dBTP; mono {fold:.2f} dB; first and last sample {abs(x[0]).max():.5f} {abs(x[-1]).max():.5f}")
    assert 5.5 < len(x) / FS < 7 and -18.5 < loudness < -16 and peak < -4 and fold > -1.25
    assert abs(x[0]).max() < 1e-3 and abs(x[-1]).max() < 1e-3

    cues = {}
    for name in ("tally", "stamp", "score", "dice_impact", "record", "fanfare"):
        y, rate = sf.read(args.assets / "sfx" / (name + ".wav"), dtype="float32")
        assert y.ndim == 1 and rate == FS // 2
        cues[name] = EFFECT * signal.resample_poly(y, 2, 1)
    for seats in (1, 2, 3, 4):
        for music in (True, False):
            hottest = -99
            for late in np.arange(0.05, 0.31, 0.05) if music else (0,):
                effects, bed = mix(cues, timeline(seats, music), x if music else None, late)
                wav = args.proof / f"finale-{seats}-{'music' if music else 'quiet'}.wav"
                sf.write(wav, effects + bed, FS, subtype="PCM_24")
                hottest = max(hottest, measure(wav)[2])
            print(f"{seats} seats, music {'on' if music else 'off'}: hottest {hottest} dBTP")
            assert hottest <= -3
    # Loudest 100 ms in mono against the jingle at the same moment.
    effects, bed = mix(cues, [], x, 0.15)
    for name, at in (("dice_impact", MARK["WIN"]), ("stamp", MARK["TITLES"]), ("record", MARK["RECORD"])):
        k = round(at * FS)
        here = bed[k : k + len(cues[name])].mean(axis=1)
        print(f"  {name} {db(max(windows(cues[name])) / max(windows(here))):+.1f} dB over the jingle")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("assets", type=Path)
    ap.add_argument("proof", type=Path)
    ap.add_argument("--rerender", type=Path)
    audit(ap.parse_args())
