package cz.milionar.game.yahtzee

import android.os.Handler
import android.os.SystemClock
import cz.milionar.game.yahtzee.logic.Hall
import cz.milionar.game.yahtzee.logic.Profile
import org.json.JSONArray
import org.json.JSONObject

/**
 * The end of match on the TV: runs the timeline's sounds, the skip and the jingle, and the results, details
 * and records views. Records also open from the main menu, where they stay on the TV (phones open their own).
 */
internal class FinaleScreen(private val ui: Handler, val view: TvFinale, private val host: Host) {
    interface Host {
        fun cue(name: String)
        /** Starts the finale jingle; false with music off. */
        fun jingle(): Boolean
        /** The rest state, a skip or a late record place: repaint the TV and the phones. */
        fun changed()
    }

    var finale: Finale? = null
        private set
    var mode = TvFinale.Mode.RESULTS
        private set
    var tab = 0
        private set
    /** Records opened from the main menu, over the lobby. */
    var fromMenu = false
        private set
    var profile: String? = null
    /** The results button the remote comes to: the rematch after a match, then the one that opened details or records. */
    var button = "rematch"
        private set
    private var token = Any()
    private var celebrated = false

    val animating get() = finale?.let { mode == TvFinale.Mode.RESULTS && !it.resting(SystemClock.uptimeMillis()) } == true
    val open get() = finale != null || fromMenu

    fun start(f: Finale, motion: Boolean) {
        clear()
        finale = f
        if (!motion) {
            f.skip()
            at(f, 0L) { celebrate() }
            return
        }
        for (i in 0..5) at(f, Finale.UPPER + i * Finale.ROW) { host.cue("tally") }
        for (i in Finale.LOWER_ROWS.indices) at(f, Finale.LOWER + i * Finale.ROW) { host.cue("tally") }
        if (f.cards.any { it.upperBonus > 0 }) at(f, Finale.BONUS) { host.cue("stamp") }
        if (f.cards.any { it.yahtzeeBonus > 0 }) at(f, Finale.EXTRA) { host.cue("stamp") }
        at(f, Finale.TOTAL + Finale.TOTAL_MS) { host.cue("score") }
        at(f, Finale.JINGLE) { celebrated = host.jingle() }
        for (seat in f.seats.indices) at(f, f.landing(seat)) { host.cue("dice_impact") }
        at(f, Finale.WIN) { celebrate() }
        for (i in f.order.indices) at(f, Finale.TITLES + Finale.TITLE_STEP * i) { host.cue("stamp") }
        at(f, Finale.RECORD) { if (f.records.any { it != null }) host.cue("record") }
        at(f, Finale.LENGTH) { host.changed() }
    }

    /**
     * OK or Back during the sequence: everyone jumps to the rest state; the jingle still plays once.
     * While the last score settles, a key still meant for the scorecard skips nothing.
     */
    fun skip(): Boolean {
        val f = finale ?: return false
        if (!animating) return false
        if (SystemClock.uptimeMillis() < f.began) return true
        f.skip()
        ui.removeCallbacksAndMessages(token)
        celebrate()
        host.changed()
        return true
    }

    fun details() {
        if (finale == null) return
        mode = TvFinale.Mode.DETAILS
        button = "details"
    }

    fun records(menu: Boolean) {
        fromMenu = menu
        mode = TvFinale.Mode.RECORDS
        tab = 0
        button = "records"
    }

    fun tab(index: Int) { tab = index.coerceIn(0, 1) }

    /** Back from details or records; false when nothing was open. */
    fun back(): Boolean {
        if (mode == TvFinale.Mode.RESULTS) return false
        mode = TvFinale.Mode.RESULTS
        fromMenu = false
        return true
    }

    fun clear() {
        ui.removeCallbacksAndMessages(token)
        token = Any()
        finale = null
        mode = TvFinale.Mode.RESULTS
        fromMenu = false
        button = "rematch"
        celebrated = false
        view.clear()
    }

    fun paint(copy: FinaleCopy, hall: Hall, motion: Boolean) {
        val focused = if (mode == TvFinale.Mode.RECORDS && tab == 1) {
            val players = hall.ranked
            players.firstOrNull { it.id == profile } ?: players.firstOrNull()
        } else null
        view.show(copy, finale, mode, hall, tab, focused, motion)
    }

    /** Rows of the TV players list; the image shows only for players connected right now. */
    fun playerRows(hall: Hall, texture: (String) -> String?): String = JSONArray(hall.ranked.map { p: Profile ->
        val name = p.name.trim()
        val initial = if (name.isEmpty()) "?" else name.substring(0, name.offsetByCodePoints(0, 1)).uppercase()
        JSONObject().put("Key", p.id).put("Label", name).put("Label2", initial).put("Value", p.best.toString()).put("Icon", "user")
            .put("Image", texture(p.id).orEmpty()).put("Color", "#%08X".format(p.color or 0xff000000.toInt()))
    }).toString()

    /** The winner's sound, once: the jingle, or the fanfare effect with music off. */
    private fun celebrate() {
        if (celebrated) return
        celebrated = true
        if (!host.jingle()) host.cue("fanfare")
    }

    private fun at(f: Finale, time: Long, action: () -> Unit) {
        ui.postAtTime({ if (finale === f) action() }, token, f.began + time)
    }
}
