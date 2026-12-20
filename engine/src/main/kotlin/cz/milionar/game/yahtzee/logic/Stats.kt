package cz.milionar.game.yahtzee.logic

import org.json.JSONArray
import org.json.JSONObject
import cz.milionar.game.yahtzee.logic.Collections

/** One seat's tally of accepted actions. A match saved before 1.1.0 counts from its resume. */
data class SeatStats(
    val rolls: Int = 0,
    val turns: Int = 0,
    /** Turns scored with five of a kind. */
    val yahtzees: Int = 0,
    val zeros: Int = 0,
    /** The most points one turn added to the total, bonuses included. */
    val bestTurn: Int = 0,
    /** Turns scored right after the first roll. */
    val firstRoll: Int = 0,
    /** Sum of every roll's luck in per mille; the count is [rolls]. */
    val luck: Long = 0,
    /** Includes five-of-a-kind rolls that the player rerolled instead of scoring. */
    val fives: Int = 0,
) {
    /** Average luck in per mille, or null before the first counted roll. */
    val luckPermille: Int? get() = if (rolls == 0) null else ((2 * luck + rolls) / (2L * rolls)).toInt()
    /** Rolls per scored turn, or null before the first counted turn. */
    val rollsPerTurn: Double? get() = if (turns == 0) null else rolls.toDouble() / turns

    internal fun json() = JSONObject().put("rolls", rolls).put("turns", turns).put("yahtzees", yahtzees)
        .put("zeros", zeros).put("best", bestTurn).put("first", firstRoll).put("luck", luck).put("fives", fives)

    internal companion object {
        fun parse(x: JSONObject): SeatStats {
            val s = SeatStats(x.getInt("rolls"), x.getInt("turns"), x.getInt("yahtzees"), x.getInt("zeros"),
                x.getInt("best"), x.getInt("first"), x.getLong("luck"), x.optInt("fives", x.getInt("yahtzees")))
            require(s.turns in 0..ScoreCard.SIZE && s.rolls in 0..3 * ScoreCard.SIZE && s.yahtzees in 0..s.turns &&
                s.fives in 0..3 * ScoreCard.SIZE && s.zeros in 0..s.turns && s.firstRoll in 0..s.turns && s.bestTurn in 0..500 && s.luck in 0..1000L * s.rolls)
            return s
        }
    }
}

/** Statistics of all seats, fed with every accepted roll and score of a [Match]. */
class MatchStats private constructor(seats: List<SeatStats>) {
    val seats: List<SeatStats> = Collections.unmodifiableList(ArrayList(seats))

    /** [after] must be [before] rolled by its active seat. */
    fun rolled(before: Match, after: Match): MatchStats {
        val seat = before.active
        val luck = Luck.permille(before.cards[seat], before.dice, before.held, after.dice)
        return update(seat) { copy(rolls = rolls + 1, luck = this.luck + luck, fives = fives + if (after.five) 1 else 0) }
    }

    /** [after] must be [before] scored by its active seat. */
    fun scored(before: Match, after: Match): MatchStats {
        val seat = before.active
        val old = before.cards[seat]
        val new = after.cards[seat]
        val row = old.rows.indices.single { old.rows[it] == ScoreCard.EMPTY && new.rows[it] != ScoreCard.EMPTY }
        return update(seat) {
            copy(turns = turns + 1, yahtzees = yahtzees + if (before.five) 1 else 0, zeros = zeros + if (new.rows[row] == 0) 1 else 0,
                bestTurn = maxOf(bestTurn, new.total - old.total), firstRoll = firstRoll + if (before.rolls == 1) 1 else 0)
        }
    }

    private fun update(seat: Int, change: SeatStats.() -> SeatStats) =
        MatchStats(seats.toMutableList().apply { set(seat, seats[seat].change()) })

    fun toJson() = JSONArray(seats.map { it.json() })

    companion object {
        fun empty(seats: Int): MatchStats {
            require(seats in 1..6)
            return MatchStats(List(seats) { SeatStats() })
        }

        /** Strict, like the match itself: a corrupt tally is refused, not repaired. */
        fun fromJson(value: JSONArray, seats: Int): MatchStats {
            require(value.length() == seats && seats in 1..6)
            return MatchStats(List(seats) { SeatStats.parse(value.getJSONObject(it)) })
        }
    }
}
