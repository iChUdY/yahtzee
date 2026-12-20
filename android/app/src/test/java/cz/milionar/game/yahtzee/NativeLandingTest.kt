package cz.milionar.game.yahtzee

import cz.milionar.game.yahtzee.logic.Match
import cz.milionar.game.yahtzee.logic.MatchStats
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class NativeLandingTest {
    @Test fun fourLandingsAndOnePaymentPerEntry() {
        var match = Match.newGame(1, 2785642L)
        var stats = MatchStats.empty(1)
        val holds = listOf(listOf(3,27), listOf(27), listOf(20,23), listOf(14))
        val rows = listOf(11,5,4,1)
        for ((i, masks) in holds.withIndex()) {
            for (mask in listOf(0) + masks) {
                if (mask != 0) match = match.hold(0, match.revision, mask)!!
                val next = match.roll(0, match.revision)!!
                stats = stats.rolled(match, next)
                match = next
            }
            assertTrue(match.five)
            val count = stats.seats.single().fives
            assertEquals(i + 1, count)
            assertEquals(listOf(1,2,3,3)[i], NativeSalute(count, 0).tier)
            val bonus = if (i == 0) 0 else 100
            assertEquals(bonus, match.bonus)
            if (i > 0) assertEquals(listOf(rows[i]), match.options.indices.filter { match.options[it] >= 0 })
            val back = Match.fromJson(JSONObject(match.toJson().toString()))
            stats = MatchStats.fromJson(JSONArray(stats.toJson().toString()), 1)
            assertEquals(match.options, back.options)
            assertEquals(bonus, back.bonus)
            val next = back.score(0, back.revision, rows[i])!!
            assertNull(next.score(0, back.revision, rows[i]))
            assertNull(next.score(0, next.revision, rows[i]))
            assertEquals(listOf(50,180,305,450)[i], next.cards.single().total)
            assertEquals(100 * i, next.cards.single().yahtzeeBonus)
            stats = stats.scored(back, next)
            match = next
        }
    }

    @Test fun unscoredFivesCountOnlyForTheirOwnerAndNeverUnlockBonus() {
        var m = Match.newGame(2, 1)
        var stats = MatchStats.empty(2)
        repeat(3) { turn ->
            val seat = m.active
            repeat(if (turn == 0) 2 else 1) {
                val roll = m.roll(seat, m.revision)!!
                val five = Match.fromJson(roll.toJson().put("dice", JSONArray(List(5) { 6 })))
                stats = stats.rolled(m, five)
                assertEquals(0, five.bonus)
                assertEquals(50, five.options[11])
                m = five
            }
            val scored = m.score(seat, m.revision, if (turn == 0) 12 else 11)!!
            stats = stats.scored(m, scored)
            m = scored
        }
        assertEquals(listOf(3,1), stats.seats.map { it.fives })
        assertEquals(listOf(2,1), stats.seats.map { it.yahtzees })
        val legacy = stats.toJson()
        legacy.getJSONObject(0).remove("fives")
        assertEquals(2, MatchStats.fromJson(legacy, 2).seats[0].fives)
    }
}
