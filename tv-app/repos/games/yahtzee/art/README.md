# Frostglass · visual and sound receipt

All media listed here is local to this game. The two reviews and the supplied
stills were design references, not source material for the shipped files.
No video frame, reviewer audio, extracted bitmap, stock backing track, external font
or logo is included in this set. This is a provenance note, not a licence
for the original releases or their branding.

## Paintings

The winter table and hero are original prompt-authored ImageGen illustrations. The shipped
game card is a separate image for the tile, while the hero keeps its original composition.

- `src/main/assets/art/winter.webp`: snowy Alpine table background.
- `src/main/assets/art/menu_hero.webp`: widescreen lobby/fanart.
- `screenshots/00.webp`: distinct GameCenter card art with a centered cup and dice.
- `screenshots/01.webp`: GameCenter gallery/hero counterpart used in distribution.

See the digest manifest beside this file for the exact shipped assets. The art generator
is not needed to build or port the game.

## Foley

Run `node art/foley.mjs --check` from the game directory for a byte-for-byte
comparison, or omit `--check` to rebuild both outputs. The generator needs
Node only. It synthesises cup resonance, seeded filtered noise, damped
resin-on-resin clicks, felt landings, and short pitched cues. No sampled
input is read during synthesis. The mono PCM16, 22,050 Hz WAVs in
`src/main/assets/sfx/` and their Base64 equivalents in `web/audio-bank.ts`
match exactly. The phone's synchronous first-touch reader relies on that
fixed format and its canonical 44-byte WAV header.

| Cue family | Names and nominal duration (ms) |
| --- | --- |
| Pick up / oscillate | cup_pick 134 · cup_rattle 204 |
| Release / strike / last bounce | dice_throw 205 · dice_impact 375 · dice_settle 211 |
| Set aside / return / highlight | hold 117 · release 126 · select 103 |
| Confirm / five of a kind / extra / finish | score 363 · yahtzee 944 · bonus 602 · fanfare 1262 |
| Invalid action | reject 183 |

The HD review segment (03:15–05:00) supplied the winter setting and cup
silhouette. Its file has no audio stream. In the phone review (00:26–01:28),
the visible rerolls near 00:36–00:38 and 01:21–01:22 were useful for pacing
the short dry shakes and uneven bounce rhythms. Narration and a music bed
prevent identifying isolated original game samples. The pitched motifs,
cue lengths and balance above are original design choices, not a claim that
every cue is audible in either review. No speech or review audio ships.

## TV score: Pět na sametu (1.0.5)

New 48-bar, 100 BPM swing for the winter table. The upright piano states a
five-note idea in B-flat, the clarinet takes it apart, and the double bass
shifts from two to four beats. The D-flat bridge drops the metal and snare
and lets the piano breathe. The last phrase resolves into the opening. Light
cymbal and ghost strokes support the table without adding fake dice clicks.
No prerecorded melody or arrangement was used. The file keeps its original
path `src/main/assets/music/snowglass.ogg`. The older `snowglass.cpp` is the
previous score's renderer, not this one.

### Sources and rebuild

`score.py` contains the chart, performance and seed (0x5F317). The offline
[session tools](sampler/session.py) and [sampler](sampler/pit.py)
render 45 stereo takes from [Versilian Studios VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/),
[CC0, pinned revision](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e).
Recorded by Sam Gossner and Simon Dalzell; edited by Elan Hickler/Soundemote.
See [takes.tsv](sampler/takes.tsv) for exact paths, pitches and
SHA-256 values. This piece selects upright piano, pizzicato bass, sustained
and short clarinet, snare and soft cymbal. Only rendered music ships with
the game, not samples or tools.

From the game module with Python 3.11, FFmpeg, curl and libsndfile 1.2.2:

```sh
out=$(mktemp -d)
python3.11 -m venv "$out/py"
"$out/py/bin/pip" install numpy==2.4.6 scipy==1.17.1 soundfile==0.14.0 soxr==1.2.0
"$out/py/bin/python" -B art/score.py --fetch "$out/takes" "$out/render"
"$out/py/bin/python" -B art/opening/fetch.py "$out/opening-takes"
"$out/py/bin/python" -B art/opening/render.py "$out/opening-takes" "$out/render-opening" yahtzee
node art/foley.mjs --check
```

The two optional fetch commands retrieve missing, checksum-verified CC0 WAVs.
The menu theme, **Kostky na zeleném plátně** (99 BPM), uses the
[opening arrangement](opening/render.py) and a separate [take list](opening/takes.tsv).
The game already includes both final masters; no downloads are needed at runtime.

### Mix checks

- 115.2 s (5,080,320 frames), 44.1 kHz stereo Vorbis, 191 kb/s average.
  A repeat render reproduced decoded PCM exactly. Both joins are below
  local p99 sample slope. −20.7 LUFS, 3.2 LU range, −7.1 dBTP, mono loss
  0.58 dB. Nominal TV gain remains 0.34.
- 1,155 relative offsets, including shake, throw, 240 ms impact, 680 ms
  settle and the three possible awards coincident with the final fanfare.
  Hottest sampled mixes ≤ −5.8 dBTP. The shake clears a loud (p98) ducked
  music bed by 7.3 dB in mono 100 ms RMS; settle by 8.5 dB.
- The independent loudness-matched blind comparison favoured the new score.
  Listening to the decoded music, wrap and layered scenes confirmed the cup
  rattle and roll are distinct from the light percussion. Mono audition,
  not physical TV acoustic testing.
- Unchanged playback: the TV owns the score, phones retain existing tactile
  cues. Keep checking music and master mute independently, including saved
  mute while loading, modal pause, return, results and exit.
