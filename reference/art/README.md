# Frostglass · visual and sound receipt

All media listed here is local to this game. The two reviews and the supplied
stills were design references, not source material for the shipped files.
No video frame, reviewer audio, extracted bitmap, stock backing track, external font
or logo is included in this set. This is a provenance note, not a licence
for the original releases or their branding.

## Paintings

Both paintings are new, prompt-authored ImageGen illustrations. No private
reference files were supplied to the image generator. The printed masters are
1672 × 941, opaque WebP (`cwebp -q 91 -m 6`). The generator is not needed to
build the game.

- `src/main/assets/art/winter.webp`: clear blue alpine sky, snow-dusted
  conifers, distant mountain ridges and a tiny sled team along the lower
  snowfield. Quiet centre for the live tray and score panel.
  SHA-256 `e019c7c5c64404fea25f789a9e27ee81e3eead92842275ccd027b3d496915885`.
- `src/main/assets/art/menu_hero.webp` and `screenshots/00.webp` are one
  byte-identical cover: a ribbed cobalt cup over scarlet felt, five ivory
  dice and a cold twilight rim. The left third remains quiet for the app's
  own text. It is illustrative, not a capture of a running match.
  SHA-256 `bfa7aff830fd8091f65838781e40aef2251c4cfae2ae5ffcf81e16917274d023`.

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
| Written row / bonus and title stamp / record ribbon | tally 74 · stamp 238 · record 994 |
| Invalid action | reject 183 |

Since 1.1.0 `fanfare` and `record` are in B-flat, the key of the finale. A phone with its sound on
may ring them beside the TV's jingle. The fanfare marks the winner on the TV only with music off.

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
[session tools](../../maluj/art/session.py) and [sampler](../../prakovamela/art/pit.py)
render 45 stereo takes from [Versilian Studios VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/),
[CC0, pinned revision](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e).
Recorded by Sam Gossner and Simon Dalzell; edited by Elan Hickler/Soundemote.
See [takes.tsv](../../prakovamela/art/takes.tsv) for exact paths, pitches and
SHA-256 values. This piece selects upright piano, pizzicato bass, sustained
and short clarinet, snare and soft cymbal. Only rendered music ships with
the game, not samples or tools.

From the game module with Python 3.11, FFmpeg, curl and libsndfile 1.2.2:

```sh
out=$(mktemp -d)
python3.11 -m venv "$out/py"
"$out/py/bin/pip" install numpy==2.4.6 scipy==1.17.1 soundfile==0.14.0 soxr==1.2.0
"$out/py/bin/python" -B art/score.py --fetch "$out/takes" "$out/render"
"$out/py/bin/python" -B ../maluj/art/check_session.py yahtzee src/main/assets "$out/check" --rerender "$out/render"
node art/foley.mjs --check
```

Only `--fetch` retrieves missing WAVs. Use the verified local cache thereafter.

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

## TV finale: Pět na sametu, finále (1.1.0)

A 6.3 s one-shot for the winner, 104 BPM swing in B-flat, the same band as the
table. The clarinet takes the head's five notes (F A C D Bb) as a pickup, lands
on D and answers itself a fourth higher. The changes are the head's own: I–VI–II–V–I.
The piano climbs to the top B-flat, the clarinet leans from A into it, and the
six-nine chord rings out. An original arrangement of this game's own theme.

Source: `art/finale.py`, seed 0x5F31A, in the room of `score.py` (0x5F317). It uses the
same pinned CC0 takes plus the soft cymbal, 46 files. Output:
`src/main/assets/music/finale.ogg`, SHA-256
`5bf029c8d6d7c30995535469b8f44a8ca1ad0431e3a26d1ee088c23fd8cfb839`.

Where to change what: `BEAT` is the tempo, `tag` holds the parts bar by bar (offsets in
swung eighths, `TRIPLET` for the runs), `LEVEL` the loudness, `SECONDS` the length of the
file. `LEAD` is silence on purpose: `GameScore` fades every layer in over 0.4 s, so the
pickup starts after it. The first strong beat comes 0.84 s into the file. `Finale.JINGLE`
starts the file 1 s before `Finale.WIN`, so that beat meets the winner's landing with
50–300 ms left for the player's start. After a change of `LEAD`, `BEAT` or the pickup
move `Finale.JINGLE` too.

With the Python environment above:

```sh
"$out/py/bin/python" -B art/finale.py --fetch "$out/takes" "$out/render"
"$out/py/bin/python" -B art/check_finale.py src/main/assets "$out/check" --rerender "$out/render"
```

`check_finale.py` reads the marks from `Finale.kt`, plays every cue of the sequence for one
to four seats with music on and off and writes the mixes as WAV for listening.

- −16.9 LUFS, −6.1 dBTP, mono loss 0.63 dB, 44.1 kHz stereo Vorbis. Nominal TV gain 0.5.
- Hottest mix of effects and jingle −3.5 dBTP over player starts from 50 to 300 ms.
- Over the jingle in mono, 100 ms RMS: dice +2.6 dB, stamp +2.1 dB, record +2.2 dB.
- A repeat render in a new directory reproduced the decoded PCM exactly.
- Listening on a TV and a phone is pending: measured and inspected only.

## Title emblems (1.1.0)

`art/emblems.mjs` converts eight icons of [Lucide](https://lucide.dev) 1.59.0 (package
`lucide-react`, ISC License, © Lucide Icons and Contributors) into plain strokes:
clover, cloud-rain, target, medal, chart-no-axes-column-increasing, piggy-bank,
hourglass, zap. It writes `src/main/assets/art/emblems.json` for the TV and
`web/emblems.ts` for phones from one source; `--check` compares both. `target` comes from
Feather (MIT License, © 2013-present Cole Bemis). The medals, stamps and ribbons around
the icons are drawn by the game.
