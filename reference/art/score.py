"""Pět na sametu — a 48-bar swing miniature for the winter table, concert B-flat."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "maluj" / "art"))
from session import Pit, master, session

# A low note, two walk tones, and a rootless close voicing for the pianist.
BAND = {
    "Bb6": (34, 38, 41, (55, 60, 62)),
    "BbM": (34, 41, 45, (57, 60, 62)),
    "G7": (43, 41, 35, (53, 57, 59)),
    "Cm": (36, 39, 43, (58, 62, 63)),
    "F13": (41, 39, 36, (57, 62, 63)),
    "F9": (41, 45, 36, (57, 63, 67)),
    "Dm": (38, 41, 45, (53, 60, 64)),
    "Bdim": (35, 38, 41, (56, 59, 62)),
    "Bb/D": (38, 41, 46, (55, 58, 62)),
    "Ebm6": (39, 42, 46, (54, 58, 60)),
    "EbM": (39, 43, 46, (55, 58, 62)),
    "C9": (36, 40, 43, (58, 62, 64)),
    "Fsus": (41, 43, 46, (58, 60, 63)),
    "DbM": (37, 41, 44, (53, 60, 63)),
    "Ebm": (39, 42, 46, (54, 58, 61)),
    "Ab7": (44, 39, 36, (54, 58, 60)),
    "GbM": (42, 37, 34, (53, 58, 61)),
    "Gdim": (43, 40, 37, (55, 58, 61)),
    "Am5b": (45, 43, 39, (55, 60, 63)),
    "D7": (38, 42, 45, (54, 60, 64)),
    "Gm": (43, 38, 34, (53, 57, 58)),
    "C7": (36, 43, 40, (55, 58, 64)),
}

# The head has five notes (F A C D Bb), not five uniform clicks. Leave room
# for the table. A solo piano bridge shifts up a minor third to D-flat.
CHART = [
    (
        "Bb6 G7 Cm F13 Dm G7 Cm F9",
        [
            "- 65 69. 72 74:2 70:2",
            "-:3 67 65 62 59.",
            "60:3 63 67:2 - 70",
            "69:3 67 65:2",
            "- 69 72 76 77:2 72.",
            "71:2 - 69 67:2 - 62",
            "63:2 67 70 74:2 72.",
            "69:3 -:3 62 63",
        ],
    ),
    (
        "BbM Bdim Cm F9 Bb/D Ebm6 Cm F13",
        [
            "65:2 69 72 74:2 70.",
            "-:3 68 71:2 74.",
            "75:2 74 72 67:3",
            "-:2 69. 67 65:2",
            "- 62 65 69 70:3",
            "66:2 - 63 60:2 - 58",
            "60:3 62 63:2 67.",
            "65:4",
        ],
    ),
    (
        "EbM Ebm6 Dm G7 Cm C9 Fsus F9",
        [
            "- 67 70 74 77:3",
            "78:2 75 72 70:2",
            "69:2 65. 64 62:2 - 65",
            "67:3 -:3 65 62",
            "63:3 67 70:2 - 72",
            "76:2 74. 72 70:2",
            "-:3 67 70:3",
            "69:2 67 65 63:2",
        ],
    ),
    (
        "DbM Ebm Ab7 DbM GbM Gdim Cm F13",
        [
            "65:4 - 68 72 73",
            "70:2 66 65 63:3",
            "-:2 60. 63 66:2 70.",
            "68:3 - 65:2",
            "- 65 66 70 73:2 77.",
            "76:2 73. 70 67:2",
            "-:2 63 67 72:2 70 67",
            "65:3",
        ],
    ),
    (
        "Bb6 G7 Cm F9 Am5b D7 Gm C7",
        [
            "- 65 69 72 74:2 70.",
            "71:2 - 67 65 62 59.",
            "60:2 62 63 67:2 70.",
            "69:3 - 65:2",
            "67:2 - 72 75:2 72 67",
            "66:3 - 69:2 - 72",
            "70:2 67 65 62:3",
            "- 64 67 70 74:2",
        ],
    ),
    (
        "EbM Ebm6 Dm G7 Cm F13 Bb6 F9",
        [
            "75:3 74 70:2 - 67",
            "66:2 63. 60 58:2",
            "- 62 65 69 72:3",
            "71:2 - 67 65 62 59.",
            "60:3 63 67:2 70.",
            "-:2 69 72 74:2 - 69",
            "70:4 -:2 67 62",
            "63:2 60 57 53:2",
        ],
    ),
]


def felt(output):
    p = Pit(48, 8, 115.2, 0x5F317, swing=0.25)
    chart = [name for row, _ in CHART for name in row.split()]
    for s, (row, head) in enumerate(CHART):
        for j, (name, solo) in enumerate(zip(row.split(), head, strict=True)):
            bar = 8 * s + j
            root, middle, second, chord = BAND[name]
            p.bar(
                bar,
                [1, 0.92, 1.03, 0.84, 1.03, 0.94][s]
                * [0.95, 1, 1, 0.92, 1, 1.04, 0.94, 0.84][j],
            )
            # Mostly in two; walk through the middle chorus. The approach
            # note looks up the next root, including the return to bar one.
            arrive = BAND[chart[(bar + 1) % 48]][0]
            step = arrive - 1 if second < arrive else arrive + 1
            p.play("bass", 0, root, 2.45, 0.46, roll=-0.009)
            walking = (s in (2, 4) or (s == 1 and j < 4)) and j != 7
            if walking:
                p.play("bass", 2, middle, 1.48, 0.345, roll=-0.012)
                p.play("bass", 4, second, 1.60, 0.388, roll=-0.004)
                p.play("bass", 6, step, 1.40, 0.353, roll=-0.008)
            elif j != 7 or s == 1:
                p.play("bass", 4, second, 2.05, 0.39, roll=-0.007)
                if j in (2, 5):
                    p.play("bass", 7, step, 0.78, 0.25)
            elif s in (0, 2, 5):
                p.play("bass", 5, step, 1.65, 0.30)
            clarinet = s in (1, 4) or (s == 2 and j >= 4) or (s == 5 and j < 4)
            if clarinet:
                p.line("reed", solo, 0.321)
            else:
                p.line("piano", solo, 0.545 if s != 3 else 0.46)
            # The left hand drops to two guide tones under low piano lead.
            # Short anticipations fall behind the bass; no hard on-beat pad.
            rhythm = [(0, 5), (1, 6), (3,), (0.03, 3), (1, 4), (2, 5), (0, 5), (1,)][
                (j + 3 * s) % 8
            ]
            if s == 3:
                rhythm = (0.1, 5.1) if j % 2 else (3.0,)
            if j == 7:
                rhythm = (1.0, 4.92)
            for k, t in enumerate(rhythm):
                notes = chord if clarinet else (chord[0], chord[-1])
                length = (
                    3.05 if j == 7 or s == 3 else 2.45 if len(rhythm) == 1 else 1.25
                )
                p.chord(
                    "piano",
                    t + 0.045,
                    notes,
                    length,
                    0.25 if k == 0 else 0.197,
                    roll=0.013,
                )
            if not clarinet and s != 3 and j in (1, 3, 7) and s != 5:
                p.play("reed", 5, chord[0] + 12, 2.2, 0.189)
            if j == 7 and s in (1, 3):
                p.play("reed", 5.3, 60 if s == 1 else 62, 2.01, 0.174)
            if s == 3 or j == 7:
                continue
            # Quiet malleted metal and ghost strokes, never a die-like rimshot.
            for t in (0, 2, 3, 4, 6, 7) if walking else (0, 2, 4, 6, 7):
                p.play("ride", t, 0, 0.65, 0.064 if t in (2, 6) else 0.027, roll=0.008)
            for t in (2, 6):
                p.play("snare", t, 0, 0.47, 0.028 if t == 2 else 0.036, roll=0.016)
            if j in (2, 5):
                p.play("snare", 3, 0, 0.35, 0.018, roll=0.026)
    master(
        p, output / "snowglass.ogg", tail=1.075, width=0.89, gain=0.076, speech=0.125
    )


if __name__ == "__main__":
    felt(session({"piano", "reed", "reedS", "bass", "ride", "snare"}))
