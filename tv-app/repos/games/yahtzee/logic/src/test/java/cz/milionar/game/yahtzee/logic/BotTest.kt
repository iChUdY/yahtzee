package cz.milionar.game.yahtzee.logic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class BotTest {
    @Test
    fun fullSeededGamesEndOnceWithAllThirteenRowsFromOneToSixSeats() {
        for (players in 1..6) {
            var match = Match.newGame(players, 72652638L + players)
            var scores = 0
            var throws = 0
            while (!match.finished) {
                val seat = match.active
                assertEquals(scores % players, seat)
                assertEquals(scores / players + 1, match.round)
                assertEquals(scores + 1, match.turn)
                val before = match.toJson().toString()
                val choice = Bot.decide(match)
                assertEquals(before, match.toJson().toString())
                val saved = Match.fromJson(JSONObject(before))
                assertEquals(choice, Bot.decide(saved))
                if (choice.row >= 0) {
                    assertTrue(match.rolls in 1..3)
                    val old = match.cards[seat]
                    val expected = old.total + match.options[choice.row] + match.bonus
                    match = saved.score(seat, saved.revision, choice.row)!!
                    val current = match.cards[seat]
                    assertEquals(expected + current.upperBonus - old.upperBonus, current.total)
                    scores++
                } else {
                    if (choice.holdMask != match.held) {
                        match = match.hold(seat, match.revision, choice.holdMask)!!
                    }
                    val rev = match.revision
                    match = match.roll(seat, rev)!!
                    assertNull(match.roll(seat, rev))
                    throws++
                }
                assertTrue(throws <= players * 39)
            }
            assertEquals(players * 13, scores)
            assertTrue(throws in scores..scores * 3)
            assertEquals(13, match.round)
            assertTrue(match.cards.all { c -> c.rows.all { it >= 0 } })
            val maxScore = match.cards.maxOf { it.total }
            assertEquals(match.cards.indices.filter { match.cards[it].total == maxScore }, match.winners)
            assertTrue(match.cards.all { it.total in 5..1575 })
        }
    }

    @Test
    fun choiceCannotDependOnHiddenFutureRollsOrOpponentSheet() {
        val a = Match.newGame(2, 1L).roll(0, 0)!!
        val b = a.toJson().put("rng", "-89071324583111")
        assertEquals(Bot.decide(a), Bot.decide(Match.fromJson(b)))
        val v = a.toJson().put("rev", 5)
        v.getJSONArray("cards").getJSONObject(0).getJSONArray("rows").put(0,1)
        val enemy = v.getJSONArray("cards").getJSONObject(1).getJSONArray("rows")
        enemy.put(11,50)
        val high = Match.fromJson(v)
        enemy.put(11,0)
        val low = Match.fromJson(v)
        assertEquals(Bot.decide(high), Bot.decide(low))
        assertEquals(50, high.cards[1].total)
        assertEquals(0, low.cards[1].total)
    }

    @Test
    fun valuesWholeStraightsFiveOfAKindAndKeepsMultiples() {
        fun model(vararg dice: Int) = Match.fromJson(Match.newGame(1,1L).roll(0,0)!!.toJson()
            .put("dice", JSONArray(dice.toList())))
        assertEquals(11, Bot.decide(model(2,2,2,2,2)).row)
        assertEquals(10, Bot.decide(model(1,2,3,4,5)).row)
        assertEquals(10, Bot.decide(model(2,3,4,5,6)).row)
        assertEquals(0b11011, Bot.decide(model(6,6,2,6,6)).holdMask)
        assertTrue(Bot.decide(model(1,1,1,1,3)).let { it.row == -1 && it.holdMask == 15 })
    }

    @Test
    fun mandatoryZeroAndBonusAreRealChoicesEvenOnTheFirstRoll() {
        val blank = Match.newGame(1,1L).roll(0,0)!!.toJson().put("rev",25).put("dice", JSONArray(List(5){6}))
        val card = blank.getJSONArray("cards").getJSONObject(0)
        card.put("rows",JSONArray(listOf(-1,4,6,12,10,30,18,0,25,30,40,50,21)))
        val last = Match.fromJson(blank)
        assertEquals(100, last.bonus)
        assertEquals(0, Bot.bestRow(last))
        assertEquals(0, Bot.decide(last).row)
        val done = last.score(0,last.revision,0)!!
        assertEquals(last.cards[0].total + 100, done.cards[0].total)
        assertTrue(done.finished)
    }
}
