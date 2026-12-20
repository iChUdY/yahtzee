package cz.milionar.gamesdk

fun menuIcon(key: String, gameIcon: String) = when (key) {
    "exit", "leave", "confirm-exit" -> "log_out"
    "cancel", "cancel-exit", "page-back", "prev-sector" -> "arrow_left"
    "radio", "audio", "mix-0" -> "sliders_horizontal"
    "mix-1" -> "layers"
    "mix-2", "world" -> "globe"
    "mix-3" -> "sparkles"
    "remote" -> "tv_minimal"
    "localRole" -> "user"
    "rules" -> "info"
    "checkpoint" -> "history"
    "next", "next-sector" -> "arrow_right"
    "lobby" -> "house"
    "retry" -> "rotate_ccw"
    "tv-skin" -> "palette"
    "skill" -> "gauge"
    "target" -> "flag"
    "help", "tvTutorial", "hints" -> "info"
    "setup", "settings", "to_setup" -> "settings"
    "players", "teams" -> "users"
    "join" -> "qr_code"
    "music" -> "layers"
    "theme", "cardBack" -> "palette"
    "volume", "sound", "fx", "aimVolume" -> "sliders_horizontal"
    "menu", "to_menu" -> "house"
    "resume", "continue" -> "history"
    "rematch", "again", "reset", "restart" -> "rotate_ccw"
    "addBot", "addbot", "bots", "botLevel" -> "bot"
    "speed", "quality", "level" -> "gauge"
    "gallery" -> "layout_grid"
    "back", "cancelLeave" -> "arrow_left"
    "end", "leaveGame", "saveExit" -> "log_out"
    else -> gameIcon
}

/** Translate the legacy game vocabulary to registered TV glyphs. */
fun tvIcon(name: String) = when (name) {
    "play" -> "gamepad_2"
    "qr" -> "qr_code"
    "home" -> "house"
    "volume" -> "sliders_horizontal"
    "tv" -> "tv_minimal"
    "save" -> "history"
    "back" -> "arrow_left"
    "trophy" -> "star"
    else -> name
}
