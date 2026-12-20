# Yahtzee web / Apple port handoff

Read README.md and docs/IPAD-PORT.md. This branch is the production web game's source snapshot, not an Xcode project. Use the existing renderer and the Kotlin engine as the behavioral references. Implement offline guest and pass-and-play before attempting an App Store submission; keep HUB authoritative for online games. Do not copy the original iPad app, build a second online rules engine, or include live account data or credentials in fixtures. Test a complete match on both iPhone and iPad and verify releases from the same commit.
