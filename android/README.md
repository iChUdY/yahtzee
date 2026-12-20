# Native Android Yahtzee
This is a regular Kotlin Android app, built around the original native Canvas table, 3D projected dice, scorepad, podium and audio. It does not start a webview, contact a server or need another app. The manifest has no Internet permission.

## Build from a fresh clone
Install JDK 17, Android SDK Platform 37.2 and a compatible Android SDK Build Tools package. Set `ANDROID_HOME` to that SDK (or put `sdk.dir=…` in the ignored `local.properties`). From this folder:

```sh
./gradlew :app:assembleDebug
adb -s YOUR_TEST_EMULATOR install app/build/outputs/apk/debug/app-debug.apk
```

The Gradle wrapper downloads standard toolchain dependencies on the first build. Build from the complete repository: the Android source set imports the shared Kotlin rule sources in `../engine`, and the Android APK bundles artwork, audio and effects from `../public/assets`. The app uses the platform JSON API; the build does not use or require the JavaScript engine adapter. The application ID is `app.dicetable.yahtzee`.

## Play
- Play against 1–3 computer opponents, or pass one Android device between 2–4 people. Use touch or a directional controller.
- Tap the cup or move your finger to shake it, and release to roll. Hold an individual die by selecting it; choose an available score to end the turn.
- The pause menu can save and leave or discard. Accepted moves are auto-saved on the device; a resumed throw shows the already determined result.
- Complete games show an animated scorepad, podium, titles, per-player details and local records. The app stores local statistics only.
- Internet rooms, chat and cross-device accounts are features of the independent web app, not of this offline APK.
