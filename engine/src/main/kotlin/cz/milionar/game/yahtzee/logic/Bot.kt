package cz.milionar.game.yahtzee.logic

/** No future rolls or opponent data: score now, or keep these indices and throw the rest. */
data class Decision(val row: Int = -1, val holdMask: Int = 0)

object Bot {
    // Opportunity cost of consuming a box; cheap misses are preferable to burning Chance for 8.
    private val reserve = intArrayOf(2, 5, 8, 11, 14, 17, 15, 7, 12, 19, 17, 5, 19)

    fun bestRow(m: Match): Int = m.options.indices
        .filter { m.options[it] >= 0 }
        .maxByOrNull { utility(m.cards[m.active], it, m.options[it]) } ?: -1

    /** Compare every keep-mask's expected value after one reroll with today's best box.
     * Weighted unordered outcomes keep the work bounded (1,682 evaluations, not 16,806 rolls).
     */
    fun decide(m: Match): Decision {
        val row = bestRow(m)
        if (row < 0) return Decision()
        if (!m.canRoll || m.bonus > 0) return Decision(row)
        val card = m.cards[m.active]
        var best = utility(card, row, m.options[row]).toDouble()
        var decision = Decision(row)
        val trial = m.dice.toMutableList()
        val free = IntArray(5)
        for (mask in 0 until 31) {
            var n = 0
            for (i in trial.indices) {
                if (mask and (1 shl i) == 0) free[n++] = i else trial[i] = m.dice[i]
            }
            var sum = 0
            var weight = 0
            for (outcome in rolls[n]) {
                for (i in 0 until n) trial[free[i]] = outcome.faces[i]
                val preview = card.evaluate(trial)
                var value = Int.MIN_VALUE
                for (r in preview.points.indices) {
                    if (preview.points[r] >= 0) value = maxOf(value, utility(card, r, preview.points[r]))
                }
                sum += (value + preview.bonus * 10) * outcome.weight
                weight += outcome.weight
            }
            val expected = sum.toDouble() / weight
            if (expected > best) {
                best = expected
                decision = Decision(holdMask = mask)
            }
        }
        return decision
    }

    /** Values in tenths of a point. Upper progress counts only up to the bonus threshold. */
    private fun utility(card: ScoreCard, row: Int, points: Int): Int {
        var value = 10 * (points - reserve[row])
        if (row < 6 && card.upper < 63) {
            val possible = (0..5).sumOf { if (card.rows[it] < 0) 5 * (it + 1) else 0 }
            if (card.upper + possible >= 63) {
                value += 5 * minOf(points, 63 - card.upper)
                if (card.upper + points >= 63) value += 120
                if (card.upper + points + possible - 5 * (row + 1) < 63) value -= 50
            }
        }
        return value
    }

    private class Outcome(val faces: IntArray, val weight: Int)

    private val rolls = List(6) { count ->
        val out = ArrayList<Outcome>()
        val faces = IntArray(count)
        val freq = IntArray(7)
        val factorial = intArrayOf(1, 1, 2, 6, 24, 120)
        fun collect(index: Int, low: Int) {
            if (index == count) {
                var ways = factorial[count]
                for (n in freq) ways /= factorial[n]
                out.add(Outcome(faces.copyOf(), ways))
                return
            }
            for (v in low..6) {
                faces[index] = v
                freq[v]++
                collect(index + 1, v)
                freq[v]--
            }
        }
        collect(0, 1)
        out
    }
}
