# iPad port implementation guide

## 1. Hardware and UX target

Build a standalone offline iPad app, first in landscape, using the large winter table and visible score ledger of the TV game but with the phone's tactile gestures. Use the included art on the menu and the snow scene on the table. Give the cup and five dice a stable home on the felt, keep the current player visible, and use the ledger for both score previews and final choices. On smaller/portrait windows adapt the layout without cropping the ledger or shifting rows. Use touch targets of at least 44 points and support Reduce Motion, VoiceOver, and a one-tap alternative to every swipe.

1. Main menu → New game / Continue / How to play / audio.
2. Set up 1–4 seats. Support solo, pass-and-play and AI, using the same scorer even for bots. No TV pairing, GameCenter login or LAN connection is required for a standalone port.
3. Touch and shake the cup, or tap the equivalent roll control. Roll with a short readable arc and staggered tumbles; selected dice stay put. Tap dice to hold/release. Show remaining rolls.
4. After settling, display points in the available ledger rows. Zero is a legal scratch, not a disabled row. Selecting a valid row commits once and passes to the next seat. At the end, show ranking and all tied winners.
5. Keep pause, resume, save/restore and touch audio independent. Returning from a system interruption should clear any transient drag or shake, never grant another roll.

## 2. State and rules: port first, animate second

Use a Swift value type/actor reducer or equivalent. Keep an immutable `Match` value separate from views and animation. Seed newly started matches with system randomness; use the existing deterministic `DiceStream` only within the match. For bit-for-bit parity in Swift, use `UInt64(bitPattern: seed)`, wrapping adds/multiplies and unsigned shifts. Keep random state private. Rejected actions and hold edits consume no randomness. The renderer must **never** infer a result from a physics bounce.

| Source | What to port |
| --- | --- |
| `logic/.../Match.kt` | Active seat, turn and round, dice, revision checks, absolute five-bit hold mask, max three throws, tie detection, save schema |
| `logic/.../ScoreCard.kt` | Row IDs, scoring, the threshold of 63 for +35, small/large straights, Joker priority and the +100 extra-five-of-a-kind rule |
| `logic/.../Bot.kt` | Deterministic recommendations given the same state and options |
| `logic/src/test/` | Wrong-seat/stale actions, 32 hold masks, exhaustive 7,776 ordered rolls, legal zero vs unavailable, Joker, bonus thresholds, JSON validation and complete seeded bot games |

Stable row IDs: 0–5 ones through sixes; 6 three of a kind; 7 four of a kind; 8 full house; 9 small straight; 10 large straight; 11 five of a kind; 12 chance. UI order may differ (e.g. the shipped phone displays chance before five of a kind). Never change storage IDs to sort rows. In the engine, `-1` is unavailable or unscored; in the presentation projection that becomes `null`. Treat suggestions as read-only when viewing another seat.

Persist a verified atomic snapshot after accepted changes; `Match.toJson()` is the format reference. Version 1 stores RNG as a **decimal string representing a signed 64-bit value**, not a JSON float. Round and active seat are derived from used rows. Keep UI preferences and transient pose out of the match save. If compatibility with old saves matters, test decoding real snapshots before promising it.

## 3. Rendering and sound map

- `TvTable.kt`, `TvCraft.kt`, `TvLedger.kt`: geometry, felt/tray, winter scene, score hierarchy and colors. Read `ui/xml/Yahtzee.xml` for the TV menu order and the matching strings in `i18n/`.
- `TvMotion.kt`, `TvDice.kt`, `TvCupMotion.kt`: deterministic staggered floor/screen projection and cup motion. SwiftUI Canvas or a lightweight SceneKit/Metal implementation can render this; use `TvMotionTest.kt` to preserve trajectories and settling invariants. Derive positions from monotonic elapsed time, not frame count. During roll, display the event's from/to/held fields, then settle to the already committed faces.
- `web/gesture.ts`, `rack.ts`, `cube.ts`: touch pickup, shake/release and hold interactions. Cancel a cut-off gesture cleanly. `web/pages.ts` and `main.ts` show score previews, inspect-player view, and menu/results flow. `TableMatch.kt` is the state-to-view reference; `Entry.kt` wires to GameCenter and is not a dependency your Swift app needs.
- `TableSound.kt` and `web/sound.ts`: cue routing, local sound preference and cleanup. The TV sequences throw at launch, impact about 240 ms and settle about 680 ms later. Tie those to the same animation clock and stop pending cues on pause/cancel. The original phone starts with sound off; for a single iPad use separate music/effects controls, without double-playing TV and phone cues.
- Swift's platform playback need not decode Vorbis natively: transcode the included Ogg masters to lossless PCM CAF for exact loop timing, or use a vetted Vorbis decoder. Use the effect WAVs directly. Test seamless loops and interruptions.

## 4. If you reuse the browser UI temporarily

Keep the existing `MessageChannel` contract (`web/bridge.ts` under the shared SDK) or write a local adapter, never mock scoring. The browser test fixtures are good examples of attach → ready → view and action → ack. `TableMatch.snapshot()` is the authoritative projection: `scorePreview` is public, `me.eligible` and roll/hold capabilities are role-scoped, `t` identifies the turn/interaction, and `roll` is presentation data. `TableMatch.move()` and `Entry.kt` define accepted actions and errors. A local Swift implementation can eliminate the transport completely. If adding remote play later, authenticate the device/seat, reject stale duplicate input, and keep private saves and seeds off the wire.

## 5. Acceptance checklist

- Complete solo and 4-seat matches including bots and a tie; compare scoring with the Kotlin reference.
- Restore between throws and turns, including held dice; verify no duplicate bonus or extra roll.
- Test cancelled cup gesture, very fast double tap and backgrounding during a roll; the final faces must be identical.
- Verify precision touch, large/compact landscape and portrait, Split View, safe areas, and Reduce Motion. The menu, score ledger and pause controls must remain reachable.
- Test music and FX mute separately and the loop through pause/return. Confirm that at each stage players can see whose turn it is and what the next action is.
