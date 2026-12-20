# Port the web game to iPadOS and iOS

Start from this repository's `main`: the standalone web and native Android source is the Apple port baseline. The old `v1.0.22` tag is only a historical snapshot, not an Apple port baseline. **No Xcode project or Apple binary exists in this snapshot.**

## Pick a path

| Goal | Approach |
| --- | --- |
| Internal prototype that looks like the live game immediately | Universal SwiftUI shell containing [WKWebView](https://developer.apple.com/documentation/webkit/wkwebview), loading your own game instance over HTTPS. Keep the primary and controller frame on the same origin. Keep a persistent website data store and test login and reconnect. |
| A standalone iPad/iPhone game | Universal SwiftUI app with a local rules engine for offline modes, native lifecycle and audio, and a client of a self-hosted Yahtzee server for online rooms. Reuse the web canvas and artwork initially if desired, then port the surfaces rather than changing the rules. |

**Recommendation:** use the prototype to compare against the reference on real screens, but build the standalone version for distribution. A remote-only wrapper is not a robust App Store plan. For the native App Store build, bundle the match engine and its artwork; don't rely on the website or its cache for local play.

## Code map

- `engine/src/main/kotlin/cz/milionar/game/yahtzee/logic/`: deterministic match rules, scoring, bot, accumulated statistics, luck, titles and profile/record logic. `Engine.kt` exports the JS-facing reducer and projection; `org/json/Compat.kt` is a JS adapter, not portable Kotlin. For shared Kotlin/Native, extract platform-neutral types and replace JSON with a cross-platform codec. Alternatively port the same reducers to Swift and prove parity with fixed vectors. Do not fork the online scorer.
- `web/tv/`: wide-screen Canvas port of the Android TV renderer. Start with `stage.ts` (layout and hit targets), `motion.ts` (throws, hold wells and cup), `dice.ts`, `cube.ts` (shared projection for thrown dice), `salute.ts` (full-screen celebration), `ledger.ts` and `craft.ts`. Preserve the reference positions and aspect ratios; on iPad in portrait or Split View, use a compact layout when width forces it.
- `public/controller-src/`: phone view source. `gesture.ts` owns the cup gesture; `rack.ts` and `cube.ts` handle dice and holds; `detail.ts`, `hall.ts`, `finale.ts`, `pad.ts`, `podium.ts` and `mark.ts` define the score table, record view and timed finale. The web shell connects it through a same-origin iframe and MessagePort. A native UI does not need the iframe or web controller transport.
- `public/assets/`: winter scene, hero, title emblems, three rendered Ogg tracks and WAV cues. Bundle the game art and sound. For native playback, convert Ogg masters to lossless PCM CAF as a build step or use a vetted decoder; confirm the loop seam and audio focus on device. No original 2010 binaries, captured frames or review audio are in this repository.
- `android/app/`: the native Android target. Use its Canvas renderer and activity/state wiring as a reference for touch and local play, not as iOS dependencies. The Apple port should use native SwiftUI/UIKit and a matching engine adapter.
- `tests/`: rules and saved-state parity, real browser controls/finale, four-seat integration and restart persistence. Start by running these in the cloned repository.

## First playable Apple build

1. **One universal target.** iPad: TV-style winter table, score ledger, visible seats and pause, preserving proportions. iPhone: the compact finger-first view. Pick the layout from available size, not the model name. Respect safe areas, orientation changes, keyboard and Split View without moving the selected score row.
2. **Local game without an account or connection.** Solo versus 1–3 bots and 2–4-player pass-and-play. Pass the device with an explicit next-player screen and no accidental input; keep match state through an interruption and an app update. Persist the engine state and preferences separately, and keep the RNG's 64-bit state as a decimal string in JSON.
3. **Touch and timing.** Use shake/drag/release on the cup, plus tap-to-roll and VoiceOver actions. Support holding individual dice and legal zero scores. Decide the dice in the reducer first; the animation is only presentation. Keep animation on a monotonic clock and never rerequest a roll on app foregrounding. Include Reduce Motion, scalable type and independent audio preferences.
4. **Yahtzee celebration.** Key the full-screen salute to the settled roll and the player’s count for the match. Three tiers, with the highest tier reused from the third Yahtzee onwards. Do not treat the visual count as eligibility for +100. Project legal scores and the bonus from the engine; confirm score once and present that result with a separate cue. On reconnect or app restart, never replay a completed celebration or post a second result.
5. **Finale.** Respect the last score's settle, scorepad count-up/reorder, podium, titles, detailed stats and rematch. The original marks are in `public/controller-src/mark.ts`. Ties share rank. Treat score preview as read-only when watching another player's turn.

## Adding online without a second backend

Start your own test server as described in [Self-host Yahtzee](SELF-HOST.md). Keep all URLs relative to the selected server base, including WebSocket connections. Do not hardcode a hosted origin into the Apple app.

| Endpoint | Contract reference |
| --- | --- |
| GET `api/hello` | Starts a guest session; returns account, public rooms, records and profile. |
| POST `api/register`, `api/login`, `api/logout` | Session cookie, not a bearer token in the URL or on-device plaintext credential store. |
| POST `api/create`, `api/join` | Creates or reopens the table by room code. The server-backed protocol covers rooms; the native offline path should use the embedded match engine instead. |
| GET `api/state?code=…`, WebSocket `ws?code=…` | Initial/reconnect snapshot and subsequent events. Subscribe again on reconnect; stale projections are not proof that a command succeeded. |
| POST `api/action` | Server-validated actions, including chat and authorized controls. Use the current `view.t` for game actions; a rejection requires a refreshed view, not an optimistic score. |

`server/main.mjs` defines the request bodies and tests show example calls. The browser uses same-origin JSON POST, cookie sessions and WebSocket Origin validation. For a native move to [URLSessionWebSocketTask](https://developer.apple.com/documentation/foundation/urlsessionwebsockettask), define and test explicit native authentication and session handling with the server, or keep those operations inside the trusted WKWebView origin during prototyping. **Do not remove the browser origin checks or expose private match seeds to make the port work.** Online stays server-authoritative; offline local statistics should not silently become ranked online scores.

## Device and distribution checklist

- Complete solo and four-person pass-and-play offline. Compare a fixed seed, all 13 score rows, held dice and ties to the Kotlin reference.
- Compare iPad landscape and compact/portrait and iPhone portrait with the live web reference. Check safe areas, focus, haptics, audio interruptions, background/foreground, reconnect, blocked illegal input and no duplicate scores. Upgrade an already installed game with a paused offline match and muted audio, without clearing data, then relaunch offline and verify both are still there. Run at least one full game through animated results on each device class.
- For an online build, test two independent accounts, reconnect mid-roll, lobby and game chat, access from a private invite, and stats on a second device. Do not rely on browser mocks alone.
- Before App Store submission, review [Apple's App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/): 4.2 (minimum functionality), 1.2 (user-generated content/chat), and 5.1.1 (privacy and account deletion when the app offers account creation). Chat reporting, blocking, moderation and full account deletion are not delivered by this snapshot; implement and retest them before enabling those services in an App Store build. Use original branding and verify permissions before publishing a name, art or audio under your own listing. A WKWebView shell is not a guarantee of acceptance.
