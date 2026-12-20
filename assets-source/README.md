# Original artwork and audio

All assets required to play are checked in under `public/assets/`. The winter scene and menu hero are original prompt-authored illustrations. Title emblems are runtime vector geometry in `public/assets/art/emblems.json` and `public/controller-src/emblems.ts` (based on Lucide, ISC); no artwork or audio was taken from the old iPad app.

- `foley.mjs`: deterministic synthetic sound effects and the embedded phone audio bank. Verify with `node assets-source/foley.mjs --check` from the root.
- `score.py` / `finale.py`: authored gameplay score and end-of-game tag, with a pinned CC0 take list under `sampler/`.
- `opening/`: authored menu theme and separate pinned take list.
- `snowglass.cpp`: historical first score generator, not the current gameplay master.

Optional music production requires Python with numpy, scipy, soundfile, soxr and FFmpeg. Use a fresh cache and output path; explicit fetch commands download only the pinned sample takes, and the sample adapters verify their SHA-256 values. No sample download is needed to build, install or play the game. The released masters are the source of truth for playback.

```sh
python3 assets-source/score.py --fetch ./sample-cache ./audio-build
python3 assets-source/finale.py --fetch ./sample-cache ./audio-build
python3 assets-source/opening/fetch.py ./opening-cache
python3 assets-source/opening/render.py ./opening-cache ./audio-build yahtzee
```
