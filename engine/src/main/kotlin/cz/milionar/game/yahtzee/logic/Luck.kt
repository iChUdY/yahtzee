package cz.milionar.game.yahtzee.logic

/**
 * How kind one accepted roll was: the share of all outcomes of the rerolled dice that would have
 * scored worse, valued by the best box the player could fill right now. Half of the equal outcomes count.
 */
object Luck {
    /** Per mille, 0..1000; 500 is an average roll. [before] may be blank on the first roll of a turn. */
    fun permille(card: ScoreCard, before: List<Int>, held: Int, after: List<Int>): Int {
        require(before.size == 5 && after.size == 5 && held in 0..31)
        val kept = (0 until 5).filter { held and (1 shl it) != 0 }.map { after[it] }
        val target = value(card, after)
        var worse = 0L
        var equal = 0L
        for (outcome in OUTCOMES[5 - kept.size]) {
            val v = value(card, kept + outcome.faces)
            if (v < target) worse += outcome.weight else if (v == target) equal += outcome.weight
        }
        val all = POWERS[5 - kept.size]
        return (((2 * worse + equal) * 1000 + all) / (2 * all)).toInt()
    }

    /** The best points of one open box, a repeated Yahtzee's bonus included (Hasbro Joker rules). */
    internal fun value(card: ScoreCard, dice: List<Int>): Int {
        val preview = card.evaluate(dice)
        return (preview.points.maxOrNull() ?: 0).coerceAtLeast(0) + preview.bonus
    }

    private class Outcome(val faces: List<Int>, val weight: Long)
    private val POWERS = LongArray(6) { k -> (1..k).fold(1L) { a, _ -> a * 6 } }
    private val FACTORIAL = LongArray(6) { k -> (1..k).fold(1L) { a, i -> a * i } }

    /** Unordered outcomes of k dice with their counts among the 6^k ordered ones (at most 252). */
    private val OUTCOMES: List<List<Outcome>> = List(6) { k ->
        buildList {
            fun walk(from: Int, faces: List<Int>) {
                if (faces.size == k) {
                    val counts = IntArray(7).also { c -> faces.forEach { c[it]++ } }
                    add(Outcome(faces, FACTORIAL[k] / counts.fold(1L) { a, n -> a * FACTORIAL[n] }))
                    return
                }
                for (face in from..6) walk(face, faces + face)
            }
            walk(1, emptyList())
        }
    }
}
