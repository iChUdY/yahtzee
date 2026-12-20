package cz.milionar.game.yahtzee.logic

import cz.milionar.game.yahtzee.logic.Collections

/** Persistent score sheet. Row numbers are also the stable protocol/save order. */
class ScoreCard internal constructor(rows: List<Int> = List(SIZE) { EMPTY }, val yahtzeeBonus: Int = 0) {
    val rows: List<Int> = Collections.unmodifiableList(ArrayList(rows))
    val upper = rows.take(6).sumOf { it.coerceAtLeast(0) }
    val upperBonus = if (upper >= 63) 35 else 0
    /** Lower category scores only; the repeated-Yahtzee bonus is always a separate item. */
    val lower = rows.drop(6).sumOf { it.coerceAtLeast(0) }
    val total = upper + upperBonus + lower + yahtzeeBonus
    internal val used = rows.count { it != EMPTY }

    init {
        require(rows.size == SIZE && rows.indices.all { validScore(it, rows[it]) })
        require(yahtzeeBonus % 100 == 0 && yahtzeeBonus in 0..100 * (used - 1).coerceAtLeast(0))
        require(yahtzeeBonus == 0 || rows[YAHTZEE] == 50)
    }

    /** Preview without consuming the box or paying a bonus. A legal scratch is zero, not EMPTY. */
    internal fun evaluate(dice: List<Int>): Preview {
        require(dice.size == 5 && dice.all { it in 1..6 })
        val counts = IntArray(7)
        var sum = 0
        for (face in dice) {
            counts[face]++
            sum += face
        }
        val longestGroup = counts.maxOrNull()!!
        val five = longestGroup == 5
        val joker = five && rows[YAHTZEE] != EMPTY
        val upperBox = dice[0] - 1
        val forceUpper = joker && rows[upperBox] == EMPTY
        val forceLower = joker && !forceUpper && (THREE..CHANCE).any { rows[it] == EMPTY }
        var run = 0
        var straight = 0
        for (face in 1..6) {
            run = if (counts[face] > 0) run + 1 else 0
            if (run > straight) straight = run
        }

        // Hasbro classic Joker: both 50 and a previous scratch activate the priority,
        // but only a 50 generates another 100. If all lowers are used, any open upper gets 0.
        val points = IntArray(SIZE) { row ->
            when {
                rows[row] != EMPTY -> EMPTY
                forceUpper && row != upperBox -> EMPTY
                forceLower && row < THREE -> EMPTY
                row < THREE -> counts[row + 1] * (row + 1)
                row == THREE -> if (longestGroup >= 3) sum else 0
                row == FOUR -> if (longestGroup >= 4) sum else 0
                row == FULL_HOUSE -> if (joker || (longestGroup == 3 && counts.contains(2))) 25 else 0
                row == SMALL_STRAIGHT -> if (joker || straight >= 4) 30 else 0
                row == LARGE_STRAIGHT -> if (joker || straight >= 5) 40 else 0
                row == YAHTZEE -> if (five) 50 else 0
                else -> sum
            }
        }
        return Preview(points, five, if (five && rows[YAHTZEE] == 50) 100 else 0)
    }

    internal fun write(row: Int, points: Int, bonus: Int): ScoreCard {
        require(row in rows.indices && rows[row] == EMPTY && points >= 0)
        return ScoreCard(rows.toMutableList().apply { set(row, points) }, yahtzeeBonus + bonus)
    }

    companion object {
        const val EMPTY = -1
        const val THREE = 6
        const val FOUR = 7
        const val FULL_HOUSE = 8
        const val SMALL_STRAIGHT = 9
        const val LARGE_STRAIGHT = 10
        const val YAHTZEE = 11
        const val CHANCE = 12
        const val SIZE = 13

        private fun validScore(row: Int, n: Int): Boolean = n == EMPTY || when (row) {
            in 0..5 -> n in 0..5 * (row + 1) && n % (row + 1) == 0
            THREE, FOUR -> n == 0 || n in 5..30
            FULL_HOUSE -> n == 0 || n == 25
            SMALL_STRAIGHT -> n == 0 || n == 30
            LARGE_STRAIGHT -> n == 0 || n == 40
            YAHTZEE -> n == 0 || n == 50
            CHANCE -> n in 5..30
            else -> false
        }
    }
}

internal class Preview(val points: IntArray, val five: Boolean, val bonus: Int)
