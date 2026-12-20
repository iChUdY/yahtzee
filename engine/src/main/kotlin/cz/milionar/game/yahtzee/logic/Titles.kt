package cz.milionar.game.yahtzee.logic

/** The end-of-match titles in their fixed order; ids are stable save and protocol values. */
enum class Title(val id: String) {
    LUCK("luck"), UNLUCKY("unlucky"), YAHTZEE("yahtzee"), UPPER("upper"),
    STRAIGHTS("straights"), FRUGAL("frugal"), PERSISTENT("persistent"), BIGTURN("bigturn");

    companion object {
        fun of(id: String): Title? = entries.firstOrNull { it.id == id }
    }
}

/**
 * One seat's title. [deserved] means the seat was best at it (solo: beat the fixed baseline), so the
 * short phrase is true; otherwise the reason line shows [value], the seat's own number for the title.
 */
data class Award(val title: Title, val deserved: Boolean, val value: Double)

/** Every seat gets exactly one title, never the same as another seat in the match. */
object Titles {
    /** Luck in percent and rolls per turn that a solo player is compared with. */
    const val LUCK_BASE = 50.0
    const val ROLLS_BASE = 2.5

    fun assign(cards: List<ScoreCard>, stats: List<SeatStats>): List<Award> {
        val n = cards.size
        require(n in 1..6 && stats.size == n)
        val titles = Title.entries
        val value = Array(n) { s -> DoubleArray(titles.size) { t -> raw(titles[t], cards[s], stats[s]) } }
        val known = Array(n) { s -> BooleanArray(titles.size) { t -> measured(titles[t], stats[s]) } }
        val good = Array(n) { s -> DoubleArray(titles.size) { t -> goodness(titles[t], value[s][t]) } }
        val deserved = Array(n) { s -> BooleanArray(titles.size) { t ->
            val title = titles[t]
            known[s][t] && eligible(title, value[s][t]) && if (n == 1) beatsBase(title, value[s][t])
            else (0 until n).all { o -> !known[o][t] || good[o][t] <= good[s][t] }
        } }
        val margin = Array(n) { s -> DoubleArray(titles.size) { t ->
            val title = titles[t]
            if (!known[s][t]) -100.0 else {
                val rival = if (n == 1) goodness(title, base(title))
                else (0 until n).filter { it != s && known[it][t] }.maxOfOrNull { good[it][t] } ?: good[s][t]
                (good[s][t] - rival) / scale(title)
            }
        } }

        var best: IntArray? = null
        var bestCount = -1
        var bestMargin = Double.NEGATIVE_INFINITY
        val pick = IntArray(n)
        val used = BooleanArray(titles.size)
        // Titles are tried in their fixed order, so the first of equal assignments wins.
        fun search(seat: Int, count: Int, sum: Double) {
            if (seat == n) {
                if (count > bestCount || (count == bestCount && sum > bestMargin + 1e-9)) {
                    best = pick.copyOf(); bestCount = count; bestMargin = sum
                }
                return
            }
            for (t in titles.indices) if (!used[t]) {
                used[t] = true
                pick[seat] = t
                search(seat + 1, count + if (deserved[seat][t]) 1 else 0, sum + margin[seat][t])
                used[t] = false
            }
        }
        search(0, 0, 0.0)
        return best!!.mapIndexed { s, t -> Award(titles[t], deserved[s][t], value[s][t]) }
    }

    /** Yahtzees rolled; a match resumed without statistics still counts the ones its card proves. */
    fun yahtzees(card: ScoreCard, stats: SeatStats): Int =
        maxOf(stats.yahtzees, (if (card.rows[ScoreCard.YAHTZEE] == 50) 1 else 0) + card.yahtzeeBonus / 100)

    /** The seat's own number for a title: luck in %, Yahtzees, upper points, straight points, rolls per turn, best turn. */
    private fun raw(title: Title, card: ScoreCard, stats: SeatStats): Double = when (title) {
        Title.LUCK, Title.UNLUCKY -> (stats.luckPermille ?: 500) / 10.0
        Title.YAHTZEE -> yahtzees(card, stats).toDouble()
        Title.UPPER -> card.upper.toDouble()
        Title.STRAIGHTS -> (card.rows[ScoreCard.SMALL_STRAIGHT].coerceAtLeast(0) + card.rows[ScoreCard.LARGE_STRAIGHT].coerceAtLeast(0)).toDouble()
        Title.FRUGAL, Title.PERSISTENT -> stats.rollsPerTurn ?: ROLLS_BASE
        Title.BIGTURN -> stats.bestTurn.toDouble()
    }

    /** Statistics count from a resume; card titles are always known. */
    private fun measured(title: Title, stats: SeatStats) = when (title) {
        Title.LUCK, Title.UNLUCKY -> stats.rolls > 0
        Title.FRUGAL, Title.PERSISTENT, Title.BIGTURN -> stats.turns > 0
        else -> true
    }

    private fun goodness(title: Title, v: Double) = if (title == Title.UNLUCKY || title == Title.FRUGAL) -v else v

    private fun eligible(title: Title, v: Double) = when (title) {
        Title.YAHTZEE -> v >= 1
        Title.UPPER -> v >= 63
        Title.STRAIGHTS, Title.BIGTURN -> v > 0
        else -> true
    }

    private fun beatsBase(title: Title, v: Double) = when (title) {
        Title.LUCK -> v > LUCK_BASE
        Title.UNLUCKY -> v < LUCK_BASE
        Title.FRUGAL -> v < ROLLS_BASE
        Title.PERSISTENT -> v > ROLLS_BASE
        Title.STRAIGHTS -> v >= 70
        Title.BIGTURN -> v >= 50
        else -> true
    }

    /** Typical values of a whole match (2,000 seeded bot matches; rolls per turn set for people). */
    private fun base(title: Title) = when (title) {
        Title.LUCK, Title.UNLUCKY -> LUCK_BASE
        Title.YAHTZEE -> .4
        Title.UPPER -> 57.0
        Title.STRAIGHTS -> 65.0
        Title.FRUGAL, Title.PERSISTENT -> ROLLS_BASE
        Title.BIGTURN -> 49.0
    }

    /** About one standard deviation of the same matches, so margins of different titles compare. */
    private fun scale(title: Title) = when (title) {
        Title.LUCK, Title.UNLUCKY -> 5.0
        Title.YAHTZEE -> .7
        Title.UPPER -> 8.0
        Title.STRAIGHTS -> 15.0
        Title.FRUGAL, Title.PERSISTENT -> .2
        Title.BIGTURN -> 20.0
    }
}
