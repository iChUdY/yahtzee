# Dice Table

A complete source snapshot of the five-dice winter table game published in Milionář GameCenter as **Yahtzee 1.0.22 (2300)**. This is the GameCenter implementation, **not** the original iPad app, and is not affiliated with its publisher. The goal of this repository is to give an iPad developer a working rules reference and the actual presentation assets, without requiring the private Milionář repository.

<picture>
  <img src="tv-app/repos/games/yahtzee/screenshots/00.webp" alt="Five ivory dice and a cobalt cup on the cover of Dice Table">
</picture>

## Start here for iPad

1. Read [iPad implementation guide](docs/IPAD-PORT.md). It maps the Android TV and phone screens to one standalone iPad game.
2. Run the tests below. Port the engine from `logic/` and use the same test cases in Swift. The authoritative engine is not in the web client.
3. Reuse the shipped art and audio; read [asset provenance and rendering](tv-app/repos/games/yahtzee/art/README.md).
4. [AGENTS.md](AGENTS.md) is a concise handoff to a coding agent.

## What's included

| Path (relative to `tv-app/repos/games/yahtzee/`) | Contains |
| --- | --- |
| `logic/` | Kotlin rules, deterministic roll stream, AI, versioned save/restore, rules tests |
| `src/main/java/` | Android TV renderer and orchestration: lobby, ledgers, cup, 3D-projected dice and sound |
| `web/`, `tests/` | TypeScript/CSS phone controller and real-browser regressions |
| `src/main/assets/`, `screenshots/`, `art/` | Both music masters, 13 effects, winter art, full hero, card art, music and Foley source |
| `ui/xml/`, `i18n/` | Original TV screen definitions and Czech, Slovak and English strings |

A small set of GameCenter SDK adapters and compile-time plugin interfaces is bundled so the game source can be read and built without Milionář. The host app, publishing infrastructure, account services, signing material and private reference recordings are not part of this repository. There is no iPad Xcode project yet. The Android APK target is a **hosted plugin**, not an Android launcher app. The original host compiles the TV XML and packages it alongside the APK and controller. On iPad, replace the host adapter with local Swift code, not a reconstruction of Milionář.

## Build and test

Requires Java 17 and Node.js 22+. Run from the repository root:

```sh
(cd tv-app && ./gradlew :plugins:yahtzee-logic:test)
npm ci
npm run build
npm run verify:foley
npx playwright install chromium webkit
YAHTZEE_TEST_ENGINES=chromium,webkit npm test
```

The example controller is bundled into `dist/controller/`. It requires a GameCenter MessagePort handoff; opening its HTML alone is not gameplay. The included browser tests launch the genuine bundle with a local synthetic host and test the rendering and audio paths. They do not contact Milionář.

Optional Android compile with the Android SDK platform **37.2** installed and `ANDROID_HOME` configured (or an ignored `tv-app/local.properties` containing the SDK path):

```sh
(cd tv-app && ./gradlew -Pandroid=true :plugins:yahtzee:testDebugUnitTest :plugins:yahtzee:assembleDebug)
```

## Source and rights

Game snapshot: `tvplugin-yahtzee-1.0.22` / `3d38391af7c6723408c4cb33d44972a8080c4655` in the originating project. Build files and audio tooling were adapted for this standalone export. No new blanket open-source license is assigned by this export; third-party code and audio inputs keep their own terms (see [notices](THIRD_PARTY_NOTICES.md)). Use a distinct name and original branding for a new App Store release; this snapshot grants nothing from the original iPad publisher or the owners of the Yahtzee brand.
