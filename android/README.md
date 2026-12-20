# Native Android Yahtzee
This is a regular Kotlin Android app, built around the original native Canvas table, 3D projected dice, scorepad, podium and audio. It does not start a webview, contact a server or need another app. The manifest has no Internet permission.

The game table, solid rounded dice, fullscreen Yahtzee celebration and finale renderer are based on the released Android TV game 1.2.3. The application shell, local player names, controls, storage and menus are native to this standalone version; it intentionally does not import the GameCenter host or its remote-controller account system.

## Build from a fresh clone
Install JDK 17, Android SDK Platform 37.2 and a compatible Android SDK Build Tools package. Set `ANDROID_HOME` to that SDK (or put `sdk.dir=…` in the ignored `local.properties`). From this folder:

```sh
./gradlew :app:testDebugUnitTest :app:assembleDebug
adb -s YOUR_TEST_EMULATOR install app/build/outputs/apk/debug/app-debug.apk
```

The Gradle wrapper downloads standard toolchain dependencies on the first build. Build from the complete repository: the Android source set imports the shared Kotlin rule sources in `../engine`, and the Android APK bundles artwork, audio and effects from `../public/assets`. The app uses the platform JSON API; the build does not use or require the JavaScript engine adapter. The application ID is `app.dicetable.yahtzee`.

## Play
- Play against 1–3 computer opponents, or pass one Android device between 2–4 people. Use touch or a directional controller.
- Tap the cup or move your finger to shake it, and release to roll. Hold an individual die by selecting it; choose an available score to end the turn.
- The pause menu can save and leave or discard. Accepted moves are auto-saved on the device; a resumed throw shows the already determined result.
- Each settled five-of-a-kind triggers a fullscreen celebration. It counts separately for each player, with three fanfares; on the fourth and later rolls, the third fanfare plays and the displayed count keeps rising. The celebration is visual/audio only: apply the actual points and eligible +100 Joker bonus by selecting a legal row.
- Complete games show the animated scorepad, podium, earned titles, per-player details, a local top ten and lifetime statistics with title stickers. The app stores local statistics only. Existing saves, local records and sound choices remain in the same app data; a resumed roll is settled and does not replay the fanfare.
- Internet rooms, chat and cross-device accounts are features of the independent web app, not of this offline APK.


## Release provenance
Native Android 1.1.0 ports the GameCenter Yahtzee 1.2.3 (TV source revision `e0e397e5`) table animation and finale. Its native unit tests cover the three celebration levels, four consecutive Yahtzees, per-player ranking of celebrations, backward-compatible roll counts, no extra bonus on a duplicate score, Joker/upper-bonus score labels, and the final values of dice across all playable hold masks. Art and sound are bundled from the shared repository assets; the rendered `frost1–3.wav` fanfares use GeneralUser GS 2.0.3 ([render license](https://github.com/mrbumpy409/GeneralUser-GS/blob/684543d5e5efaef08d02be50dcda8d552478fa60/documentation/LICENSE.txt)). The source sound bank is not included.
