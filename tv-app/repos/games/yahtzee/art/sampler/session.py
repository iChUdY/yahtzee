"""Offline session tools for the easel and dice scores. Reuse instruments, not arrangements."""

import argparse
import hashlib
import subprocess as sp
import sys
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf
from scipy import signal

PIT = Path(__file__).resolve().parent
sys.path.insert(0, str(PIT))
from pit import FS, TAKES, Pit, room, voice

__all__ = ["Pit", "master", "session"]


def session(desks):
    """Use just the requested sections of the pinned CE take list, not the whole library."""
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("cache", type=Path)
    ap.add_argument("output", type=Path, help="directory to contain music/")
    ap.add_argument(
        "--supplement",
        type=Path,
        action="append",
        default=[],
        help="additional read-only take cache",
    )
    ap.add_argument(
        "--fetch", action="store_true", help="explicitly retrieve missing CC0 WAVs"
    )
    args = ap.parse_args()
    roots = [args.cache] + args.supplement
    rows = (PIT / "takes.tsv").read_text().splitlines()
    revision = rows[0].split()[-1]
    if revision != "440300901dfe9275fd84e0b7763af1f8443ae62e":
        raise RuntimeError(
            "The reference sample tree changed. Review before rendering."
        )
    TAKES.clear()
    voice.cache_clear()
    for line in rows[2:]:
        desk, midi, checksum, path = line.split("\t")
        if desk not in desks or (desk in ("vc", "vl") and "_v1_" not in path):
            continue
        if desk == "fluteS" and "_rr1" not in path:
            continue
        name = checksum + ".wav"
        wav = next((p / name for p in roots if (p / name).is_file()), args.cache / name)
        if args.fetch and not wav.is_file():
            url = (
                f"https://raw.githubusercontent.com/sgossner/VSCO-2-CE/{revision}/"
                + quote(path)
            )
            data = sp.check_output(
                ["curl", "-fsS", "--max-time", "60", "--retry", "2", url]
            )
            if hashlib.sha256(data).hexdigest() != checksum:
                raise ValueError(f"wrong take: {path}")
            args.cache.mkdir(exist_ok=True, parents=True)
            wav.write_bytes(data)
        if hashlib.sha256(wav.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"wrong take: {path}")
        TAKES[desk].append((int(midi), wav, "_mf_" in path or "_v2_" in path))
    assert set(TAKES) == set(desks)
    print("Verified", sum(map(len, TAKES.values())), "CC0 takes")
    return args.output / "music"


def master(p, path, *, tail, width, gain, speech):
    """Cyclic room, small speech pocket, linked phrase gain and rounded transient headroom."""
    x = p.x
    x += room(x, tail, p.seed)
    x[:] = width * x + (1 - width) * x.mean(axis=1, keepdims=True)
    # Both band edges are far from the loop frequency. Circular pre/post roll
    # keeps the filter state identical on both sides of the wrap.
    eq = signal.butter(2, [1200, 3650], "bandpass", fs=FS, output="sos")
    for side in x.T:
        body = signal.sosfiltfilt(eq, np.pad(side, 4096, mode="wrap"))
        side -= speech * body[4096:-4096]
    block = FS // 100
    levels = np.sqrt(np.mean(x.reshape(-1, block, 2) ** 2, axis=(1, 2)))
    envelope = np.convolve(
        np.pad(levels, 41, mode="wrap"), np.hanning(83) / 41, "valid"
    )
    curve = np.maximum(0.60, envelope / levels.mean()) ** (-0.32)
    x *= np.interp(
        np.arange(len(x)) / block, np.arange(len(curve)), curve, period=len(curve)
    )[:, None]
    x *= gain / np.sqrt(np.mean(x * x))
    x[:] = 0.60 * np.tanh(x / 0.60)
    assert np.isfinite(x).all()
    path.parent.mkdir(exist_ok=True, parents=True)
    with sf.SoundFile(
        path,
        "w",
        samplerate=FS,
        channels=2,
        format="OGG",
        subtype="VORBIS",
        compression_level=0.28,
    ) as stream:
        for i in range(0, len(x), 4096):
            stream.write(x[i : i + 4096])
    print(
        path.name,
        len(x),
        "frames",
        sum(p.counts.values()),
        "notes",
        round(20 * np.log10(abs(x).max()), 2),
        "dBFS",
        path.stat().st_size,
        "bytes",
    )
