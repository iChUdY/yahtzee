package cz.milionar.game.yahtzee.logic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class MatchTest {
    private fun encoded(m: Match) = m.toJson().toString()
    private fun restore(m: Match) = Match.fromJson(JSONObject(encoded(m))).also {
        assertEquals(encoded(m), encoded(it))
        assertEquals(m.active, it.active)
        assertEquals(m.options, it.options)
        assertEquals(m.winners, it.winners)
    }
    private fun roll(m: Match) = m.roll(m.active, m.revision)!!
    private fun hold(m: Match, mask: Int) = m.hold(m.active, m.revision, mask)!!
    private fun enter(m: Match, row: Int) = m.score(m.active, m.revision, row)!!

    @Test
    fun onlyCurrentSeatAndRevisionMayConsumeAnAction() {
        val start = Match.newGame(2, 100)
        val before = encoded(start)
        assertTrue(start.canRoll)
        assertFalse(start.canHold)
        assertNull(start.hold(0,0,1))
        assertNull(start.roll(-1,0))
        assertNull(start.roll(1,0))
        assertNull(start.roll(0,1))
        assertNull(start.score(0,0,12))
        val first = roll(start)
        assertEquals(before, encoded(start))
        assertNull(first.roll(0,0))
        assertNull(first.hold(0,0,16))
        assertNull(first.score(0,0,1))
        assertNull(first.hold(1,1,16))
        assertNull(first.hold(0,1,-1))
        assertNull(first.hold(0,1,32))
        assertNull(first.hold(0,1,0))
        assertNull(first.score(1,1,6))
        assertNull(first.score(0,1,-1))
        assertNull(first.score(0,1,13))
        val saved = encoded(first)
        val second = enter(first, 12)
        assertEquals(saved, encoded(first))
        assertEquals(1, second.active)
        assertEquals(2, second.turn)
        assertEquals(1, second.round)
        assertEquals(2, second.revision)
        assertEquals(0, second.rolls)
        assertEquals(0, second.held)
        assertEquals(List(5) { 0 }, second.dice)
        assertEquals(first.dice.sum(), second.cards[0].total)
        assertNull(second.score(0, 1, 12))
        val third = roll(enter(roll(second), 12))
        assertEquals(2, third.round)
        assertEquals(-1, third.options[12])
        assertNull(third.score(0, third.revision, 12))
    }

    @Test
    fun everyMaskKeepsIndexedDiceAndOnlyFreeDiceConsumeEntropy() {
        for (seed in listOf(0L, 1L, Long.MIN_VALUE, Long.MAX_VALUE)) {
            val first = roll(Match.newGame(1, seed))
            val full = roll(first)
            for (mask in 0..31) {
                val prepared = if (mask == 0) first else hold(first, mask)
                assertEquals(first.dice, prepared.dice)
                assertEquals(first.toJson().getString("rng"), prepared.toJson().getString("rng"))
                if (mask == 31) {
                    assertFalse(prepared.canRoll)
                    assertTrue(prepared.canHold)
                    assertNull(prepared.roll(0, prepared.revision))
                    assertEquals(full.dice, roll(hold(prepared, 0)).dice)
                    assertEquals(first.dice.sum(), enter(prepared, 12).cards[0].total)
                } else {
                    val result = roll(restore(prepared))
                    assertEquals(2, result.rolls)
                    var j = 0
                    val expected = List(5) { if (mask and (1 shl it) != 0) first.dice[it] else full.dice[j++] }
                    assertEquals(expected, result.dice)
                    // The next throw consumes the immediately following stream values.
                    val unheld = if (mask != 0) hold(result, 0) else result
                    val third = roll(unheld)
                    assertEquals((full.dice + roll(full).dice).drop(j).take(5), third.dice)
                    assertFalse(third.canRoll)
                    assertFalse(third.canHold)
                    assertNull(third.roll(0, third.revision))
                    assertNull(third.hold(0, third.revision, 2))
                    assertEquals(3, third.rolls)
                }
            }
        }
    }

    @Test
    fun oneScoreOneBonusEvenAfterRepeatedViewsAndRestores() {
        val initial = enter(roll(Match.newGame(1, 7L)), 11)
        val snapshot = roll(initial).toJson()
        snapshot.put("dice", JSONArray(listOf(4,4,4,4,4)))
        snapshot.getJSONArray("cards").getJSONObject(0).getJSONArray("rows").put(11,50)
        val m = restore(Match.fromJson(snapshot))
        assertEquals(100, m.bonus)
        assertEquals(50, m.cards[0].total)
        assertNull(m.score(0, m.revision, 12))
        val next = restore(enter(m, 3))
        assertEquals(170, next.cards[0].total)
        assertEquals(100, next.cards[0].yahtzeeBonus)
        assertEquals(0, next.bonus)
        assertNull(next.score(0, m.revision, 3))
        assertNull(next.score(0, next.revision, 3))
    }

    @Test
    fun savesRestoreOnlyValidReachableShapes() {
        val m = roll(Match.newGame(2, -15L))
        fun invalid(edit: JSONObject.() -> Unit) {
            assertTrue(runCatching { Match.fromJson(m.toJson().apply(edit)) }.isFailure)
        }
        invalid { put("v", 2) }
        invalid { put("rev", 0) }
        invalid { put("rng", "broken") }
        invalid { put("rolls", 4) }
        invalid { put("rolls", 0) }
        invalid { put("held", 32) }
        invalid { put("cards", JSONArray()) }
        invalid { put("dice", JSONArray(listOf(1,2,3,4))) }
        invalid { getJSONArray("dice").put(3, 0) }
        invalid { getJSONArray("dice").put(0, "4") }
        invalid { getJSONArray("cards").getJSONObject(1).getJSONArray("rows").put(11, 50); put("rev", 3) }
        invalid { getJSONArray("cards").getJSONObject(0).put("bonus", 100) }
        invalid { getJSONArray("cards").getJSONObject(0).getJSONArray("rows").put(4, 17) }
        assertTrue(runCatching { Match.newGame(0, 1) }.isFailure)
        assertTrue(runCatching { Match.newGame(7, 1) }.isFailure)
        assertTrue(runCatching { (m.dice as MutableList<Int>)[0] = 4 }.isFailure)
        assertTrue(runCatching { (m.cards[0].rows as MutableList<Int>)[0] = 5 }.isFailure)
    }

    @Test
    fun tiesAndFinishAreStableAndCannotReopen() {
        val card = JSONObject().put("rows", JSONArray(List(12) { 0 } + 15)).put("bonus", 0)
        val data = Match.newGame(3, 8).toJson().put("rev", 78).put("cards", JSONArray().put(card).put(card).put(card))
            .put("dice", JSONArray(listOf(1,2,3,4,5)))
        val m = restore(Match.fromJson(data))
        assertEquals(listOf(0,1,2), m.winners)
        assertTrue(m.finished)
        assertEquals(13, m.round)
        assertEquals(39, m.turn)
        assertEquals(2, m.active)
        assertFalse(m.canRoll || m.canHold)
        assertTrue(m.options.all { it == -1 })
        assertNull(m.roll(2, m.revision))
        assertNull(m.hold(2, m.revision, 1))
        assertNull(m.score(2, m.revision, 12))
        assertEquals(-1, Bot.bestRow(m))
    }
}
