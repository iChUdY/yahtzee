package cz.milionar.game.yahtzee

import cz.milionar.game.yahtzee.logic.Award
import cz.milionar.game.yahtzee.logic.ScoreCard
import cz.milionar.game.yahtzee.logic.SeatStats
import cz.milionar.game.yahtzee.logic.Titles
import org.json.JSONArray
import org.json.JSONObject

/**
 * One finished match as the results show it: frozen cards, statistics, titles and ranks, plus the
 * record places once the hall is written. The TV and every phone play the same timeline from [began].
 */
internal class Finale(
    val id: String,
    val seats: List<TableMatch.Seat>,
    val cards: List<ScoreCard>,
    val stats: List<SeatStats>,
    /** Monotonic start of the sequence on the TV. */
    val began: Long,
    val seconds: Long,
) {
    val awards: List<Award> = Titles.assign(cards, stats)
    /** Equal totals share a place and the next place is skipped (1, 1, 3). */
    val ranks: List<Int> = cards.map { c -> 1 + cards.count { it.total > c.total } }
    /** Seat indices from the best; equal totals keep the seat order. */
    val order: List<Int> = cards.indices.sortedWith(compareBy<Int> { ranks[it] }.thenBy { it })
    /** Place in this TV's records per seat, null for bots and for scores outside the top ten. */
    var records: List<Int?> = List(seats.size) { null }
    var skipped = false
        private set

    fun yahtzees(seat: Int) = Titles.yahtzees(cards[seat], stats[seat])
    fun age(now: Long) = if (skipped) LENGTH else (now - began).coerceIn(0L, LENGTH)
    fun resting(now: Long) = age(now) >= LENGTH
    fun skip() { skipped = true }

    /** The time a seat's die lands on the podium: last place first, the winner at [WIN]. */
    fun landing(seat: Int): Long {
        val i = order.indexOf(seat)
        return WIN - if (order.size > 1) DROP_SPAN * i / (order.size - 1) else 0L
    }

    /** The phone gets the raw age, negative while the last score settles, so both screens run together. */
    fun json(now: Long): JSONObject = JSONObject().put("id", id).put("ms", LENGTH)
        .put("age", if (skipped) LENGTH else (now - began).coerceIn(-SETTLE, LENGTH))
        .put("rank", JSONArray(ranks))
        .put("titles", JSONArray(awards.map { JSONObject().put("id", it.title.id).put("ok", it.deserved).put("v", it.value) }))
        .put("stats", JSONArray(stats.mapIndexed { i, s ->
            JSONObject().put("rolls", s.rolls).put("turns", s.turns).put("yz", yahtzees(i)).put("zeros", s.zeros)
                .put("best", s.bestTurn).put("first", s.firstRoll).put("luck", s.luckPermille ?: JSONObject.NULL)
        }))
        .put("rec", JSONArray(records.map { it ?: JSONObject.NULL }))

    companion object {
        /** The whole sequence; the phone controller uses the same marks (web/mark.ts). */
        const val LENGTH = 9500L
        /** The last score's own flash on the table plays before the sequence begins. */
        const val SETTLE = 800L
        const val PAD_IN = 200L
        const val UPPER = 900L
        const val ROW = 150L
        const val UPPER_SUM = 1800L
        const val BONUS = 2200L
        const val LOWER = 2500L
        const val EXTRA = 3650L
        const val TOTAL = 3950L
        const val TOTAL_MS = 900L
        const val REORDER = 5000L
        const val REORDER_MS = 600L
        const val PAD_OUT = 5700L
        const val PAD_OUT_MS = 450L
        /** The jingle's pickup leads in from here, so its first strong beat meets the winner at [WIN]. */
        const val JINGLE = 5700L
        const val HEADLINE = 6050L
        const val WIN = 6700L
        const val DROP_SPAN = 300L
        const val FALL = 380L
        const val SNOW_MS = 4800L
        const val CARDS = 7200L
        const val CARD_STEP = 150L
        const val TITLES = 7600L
        const val TITLE_STEP = 200L
        const val RECORD = 8600L
        /** Printed scorepad order: the upper six, then three and four of a kind … Yahtzee, chance. */
        val LOWER_ROWS = intArrayOf(6, 7, 8, 9, 10, 11, 12)
    }
}
