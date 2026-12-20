"""Offline chamber sampler for the Praková mela score. Nothing here runs on TV."""

import hashlib
import math
import random
import subprocess as sp
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf
import soxr
from scipy import signal

FS = 44_100
# Seating, gain, articulation-specific release in seconds. Use the stereo takes,
# centre the low end and place desks by the mid image, not independent L/R gains.
DESKS = {
    "bass": (0.04, 1.24, 0.20),
    "vc": (0.28, 0.99, 0.22),
    "vl": (-0.40, 0.78, 0.23),
    "cello": (0.30, 0.87, 0.16),
    "bow": (-0.41, 0.68, 0.18),
    "horn": (-0.29, 0.86, 0.18),
    "bassoon": (0.21, 0.94, 0.10),
    "reed": (-0.09, 0.92, 0.09),
    "flute": (0.18, 0.85, 0.105),
    "mute": (0.08, 0.74, 0.10),
    "piano": (-0.17, 1.0, 0.32),
    "harp": (0.43, 0.99, 0.45),
    "marimba": (-0.25, 1.00, 0.26),
    "bell": (0.39, 0.50, 0.79),
    "frame": (-0.11, 1.0, 0.17),
    "snare": (0.21, 0.88, 0.18),
    "rim": (-0.42, 0.65, 0.21),
    "maraca": (-0.44, 0.54, 0.23),
    "ride": (-0.21, 0.50, 0.75),
    "swell": (0.32, 0.67, 1.35),
}
WIND = ("reed", "flute", "bassoon", "horn")
BOWED = ("bow", "cello")
TAKES = defaultdict(list)


def library(folder, fetch):
    """Only download if asked, never execute repository content; verify every take."""
    rows = Path(__file__).with_name("takes.tsv").read_text().splitlines()
    commit = rows[0].split()[-1]
    folder.mkdir(exist_ok=True, parents=True)

    def verify(line):
        desk, midi, checksum, path = line.split("\t")
        f = folder / (checksum + ".wav")
        if fetch and not f.exists():
            url = f"https://raw.githubusercontent.com/sgossner/VSCO-2-CE/{commit}/" + quote(path)
            data = sp.check_output(["curl", "-fsS", "--max-time", "60", "--retry", "2", url])
            if hashlib.sha256(data).hexdigest() != checksum:
                raise ValueError(f"wrong take: {path}")
            f.write_bytes(data)
        if hashlib.sha256(f.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"wrong take: {path}")
        return desk, (int(midi), f, ("_mf_" in path or "_v2_" in path))

    with ThreadPoolExecutor(max_workers=5) as pool:
        for desk, take in pool.map(verify, rows[2:]):
            TAKES[desk].append(take)


@lru_cache(maxsize=256)
def voice(path, transpose, pitch, desk):
    """One acoustic recording, equal-tempered by band-limited varispeed."""
    x, rate = sf.read(path, dtype="float32")
    assert rate == FS and x.shape[1] == 2
    # UR1 and KSHarp use scientific octave names; other banks call middle C "C3".
    # takes.tsv already corrects this. Retain the players' micro-intonation.
    offset = {"harp": 0.061, "piano": 0.022, "bass": 0.047}.get(desk, 0)
    cutoff = 33 if pitch < 42 else min(115, 440 * 2 ** ((pitch - 69) / 12) * 0.45)
    x = x[: FS * 5]
    x = signal.sosfilt(
        signal.butter(2, max(28, cutoff), "highpass", fs=FS, output="sos"), x, axis=0
    ).astype("f")
    if desk == "mute":
        x = signal.sosfilt(signal.butter(2, 3400, fs=FS, output="sos"), x, axis=0).astype("f")
    if transpose or offset:
        x = soxr.resample(x, FS, FS * 2 ** (-(transpose + offset) / 12), quality="VHQ")
    # Align to the attack, not the file start. Avoid making a quiet long
    # release as loud as a pizzicato by matching each player's loudest 60 ms.
    size = 147
    rms = np.sqrt(np.mean(x[: len(x) // size * size].reshape(-1, size, 2) ** 2, axis=(1, 2)))
    body = np.max(np.convolve(rms * rms, np.ones(18) / 18, "same")) ** 0.5
    slow = desk in (*WIND, *BOWED, "mute")
    anchor = int(np.argmax(rms > body * (0.41 if slow else 0.19))) * size
    head = min(anchor, round(FS * (0.150 if slow else 0.035)))
    x = x[anchor - head :].copy()
    x /= max(body, np.max(abs(x)) / 9)
    n = min(len(x), int((0.013 if slow else 0.0012) * FS))
    x[:n] *= np.linspace(0, 1, n)[:, None] ** 2
    return x, head


def room(x, tail, seed):
    """Circular true-stereo early returns + damped diffuse field, no tail cut."""
    rng = np.random.default_rng(seed)
    t = np.arange(round(tail * FS)) / FS
    out = np.zeros_like(x)
    for channel in range(2):
        for ear in range(2):
            h = (
                rng.normal(size=len(t))
                * np.exp(-6.9 * t / tail)
                * np.clip((t - 0.026) / 0.038, 0, 1)
            )
            h = signal.sosfilt(signal.butter(2, [165, 4900], "bandpass", fs=FS, output="sos"), h)
            h *= (0.12 if channel == ear else 0.075) / np.linalg.norm(h)
            for ms, gain in [
                (13.2, 0.081),
                (21.5, 0.068),
                (26.8, -0.052),
                (43, 0.042),
                (57.4, 0.035),
            ]:
                h[int((ms + rng.uniform(-1.1, 1.1)) * FS * 0.001)] += gain * (
                    1 if channel == ear else 0.62
                )
            wet = signal.oaconvolve(x[:, channel], h.astype("f"))
            out[:, ear] += wet[: len(x)]
            out[: len(wet) - len(x), ear] += wet[len(x) :]
    return out


class Pit:
    """One master clock in eighth-notes. Individual desks lean into or behind it."""

    def __init__(self, bars, meter, seconds, seed, swing=0):
        self.bars, self.meter, self.seed = bars, meter, seed
        self.r = r = random.Random(seed)
        self.x = np.zeros((round(FS * seconds), 2), dtype="f")
        # A breath at the end of each phrase, accelerando through the middle.
        spans = []
        for i in range(bars):
            tempo = [1.01, 1, 0.985, 0.99, 0.982, 0.985, 1.004, 1.023][i % 8] + r.uniform(
                -0.006, 0.006
            )
            for j in range(meter):
                pulse = (1 + swing * (-1) ** j) * tempo
                if j == meter - 1 and i % 8 == 7:
                    pulse *= 1.067
                spans.append(pulse)
        grid = np.r_[0, np.cumsum(spans)]
        self.times = grid * seconds / grid[-1]
        self.counts = defaultdict(int)
        self.at = 0
        self.level = 1

    def when(self, tick):
        cycle, tick = divmod(tick, self.bars * self.meter)
        k = math.floor(tick)
        return (
            cycle * self.times[-1]
            + self.times[k]
            + (tick - k) * (self.times[k + 1] - self.times[k])
        )

    def bar(self, i, level):
        self.at = self.meter * i
        self.level = level

    def play(self, desk, offset, pitch, ticks, gain, *, roll=0.0, seat=0.0, short=False):
        pan, volume, release = DESKS[desk]
        dur = self.when(self.at + offset + ticks) - self.when(self.at + offset)
        early = desk in WIND and (short or dur < 0.258)
        bank = desk + ("S" if early else "")
        source = TAKES[bank]
        note = min(source, key=lambda a: abs(a[0] - pitch))[0]
        choices = [a for a in source if a[0] == note]
        if len({t[2] for t in choices}) > 1:
            hard = gain * self.level + self.r.uniform(-0.06, 0.06) > (
                0.51 if desk == "piano" else 0.49
            )
            choices = [t for t in choices if t[2] == hard]
        serial = (bank, note)
        _, path, _ = choices[self.counts[serial] % len(choices)]
        self.counts[serial] += 1
        raw, head = voice(path, pitch - note, note, bank)
        # Release bowed/wind legato across the following attack, short notes dry.
        if early:
            dur, release = max(0.22, dur), 0.105
        dur *= self.r.uniform(0.969, 1.013)
        size = min(len(raw), head + round(FS * (dur + release)))
        x = raw[:size].copy()
        n = min(int(FS * release), size // 2)
        x[-n:] *= np.cos(np.linspace(0, math.pi * 0.5, n))[:, None] ** 2
        if not early and desk in (*WIND, *BOWED, "mute") and dur > 0.34:
            arc = self.r.uniform(0.45, 0.75)
            x *= np.interp(np.arange(size) / size, [0, arc, 1], [0.80, 1.11, 0.76])[:, None]
        pan += seat + self.r.uniform(-0.024, 0.024)
        mid = (x[:, 0] + x[:, 1]) * 0.5
        side = (x[:, 0] - x[:, 1]) * (0.16 if pitch < 45 else 0.225 if desk in BOWED else 0.31)
        x[:, 0] = mid * math.sqrt(1 - pan) + side
        x[:, 1] = mid * math.sqrt(1 + pan) - side
        x *= gain * self.level * volume * self.r.uniform(0.938, 1.057)
        # Wrap samples, reverb, pickups and releases over the seam, not a fade to silence.
        when = self.when(self.at + offset) + self.r.uniform(-0.009, 0.009) + roll
        k = (round(when * FS) - head) % len(self.x)
        first = min(size, len(self.x) - k)
        self.x[k : k + first] += x[:first]
        self.x[: size - first] += x[first:]

    def line(self, desk, notes, gain, transpose=0):
        """One bar: MIDI[:eighths], '-' rest, '!' tenuto accent, '.' separated."""
        at = 0.0
        for word in notes.split():
            note, _, value = word.partition(":")
            beats = float(value or "1")
            if note != "-":
                accent = 1.12 if "!" in note else (1 if at == 0 else 0.92)
                separated = "." in note
                self.play(
                    desk,
                    at,
                    int(note.rstrip("!.")) + transpose,
                    beats * (0.54 if separated else 0.96),
                    gain * accent,
                    short=separated,
                )
            at += beats
        if at > self.meter:
            raise ValueError(f"bar too long: {notes}")

    def chord(self, desk, offset, pitches, ticks, gain, roll=0.014):
        for k, note in enumerate(pitches):
            self.play(
                desk,
                offset,
                note,
                ticks,
                gain * (1 if k == len(pitches) - 1 else 0.82),
                roll=k * roll,
            )

    def finish(self, path, tail, gain, width=1.0):
        # Stereo-linked slow levelling and a little headroom for mallets.
        x = self.x
        x += room(x, tail, self.seed)
        # Bring diffuse nocturne strings a little nearer to the centre so
        # low-cost TV speakers retain the same balance when summed to mono.
        if width != 1.0:
            x[:] = width * x + (1.0 - width) * x.mean(axis=1, keepdims=True)
        block = 441
        n = len(x) // block
        rms = np.sqrt(np.mean(x[: n * block].reshape(n, 2 * block) ** 2, axis=1))
        envelope = np.convolve(np.pad(rms, 33, mode="wrap"), np.hanning(67) / 33, "valid")
        curve = (np.maximum(0.65, envelope / np.mean(rms))) ** (-0.31)
        x *= np.interp(np.arange(len(x)) / block, np.arange(n), curve, period=n)[:, None]
        x *= gain / np.sqrt(np.mean(x * x))
        x[:] = 0.72 * np.tanh(x / 0.72)
        assert np.isfinite(x).all()
        path.parent.mkdir(exist_ok=True, parents=True)
        with sf.SoundFile(
            path,
            "w",
            samplerate=FS,
            channels=2,
            format="OGG",
            subtype="VORBIS",
            compression_level=0.375,
        ) as stream:
            for start in range(0, len(x), 4096):
                stream.write(x[start : start + 4096])
        print(
            path.name,
            len(x),
            "frames,",
            sum(self.counts.values()),
            "notes,",
            round(20 * np.log10(abs(x).max()), 2),
            "dBFS peak,",
            path.stat().st_size,
            "bytes",
        )

    def stinger(self, path, seconds, peak):
        # One second of pre-roll for breath and string noise around the attack.
        take = self.x + room(self.x, 1.16, self.seed)
        x = take[FS : FS + int(FS * seconds)]
        fade = int(FS * min(seconds * 0.34, 0.28))
        x[:80] *= np.linspace(0, 1, 80)[:, None]
        x[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
        x *= 10 ** (peak / 20) / abs(x).max()
        path.parent.mkdir(exist_ok=True, parents=True)
        sf.write(path, np.round(x * 32767).astype("<i2"), FS)
