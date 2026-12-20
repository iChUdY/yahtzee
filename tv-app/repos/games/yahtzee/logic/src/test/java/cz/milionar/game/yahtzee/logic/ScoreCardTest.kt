package cz.milionar.game.yahtzee.logic

import org.junit.Assert.*
import org.junit.Test

class ScoreCardTest {
    @Test
    fun all7776OrderedHandsMatchIndependentOracleAndCategoryFrequencies() {
        val blanks = ScoreCard()
        val frequencies = IntArray(13)
        for (code in 0 until 7776) {
            var n = code
            val faces = List(5) { (n % 6 + 1).also { n /= 6 } }
            val groups = faces.groupingBy { it }.eachCount().values.sorted()
            val runs = (1..3).any { start -> faces.containsAll((start..start + 3).toList()) }
            val sorted = faces.sorted().joinToString("")
            val expected = (1..6).map { face -> faces.count { it == face } * face } + listOf(
                if (groups.last() >= 3) faces.sum() else 0,
                if (groups.last() >= 4) faces.sum() else 0,
                if (groups == listOf(2, 3)) 25 else 0,
                if (runs) 30 else 0,
                if (sorted == "12345" || sorted == "23456") 40 else 0,
                if (groups == listOf(5)) 50 else 0,
                faces.sum(),
            )
            val preview = blanks.evaluate(faces)
            assertEquals("Roll $faces", expected, preview.points.toList())
            assertEquals(0, preview.bonus)
            for (row in 0..12) if (preview.points[row] > 0) frequencies[row]++
        }
        // Five distinct values need not form a run, and a duplicate can leave four in sequence.
        assertArrayEquals(intArrayOf(4651,4651,4651,4651,4651,4651,1656,156,300,1200,240,6,7776), frequencies)
        assertEquals(0, blanks.total)
    }

    @Test
    fun jokerPriorityForEveryFaceWhetherYahtzeeScoredOrScratched() {
        for (y in listOf(0, 50)) for (face in 1..6) {
            val five = List(5) { face }
            val paid = if (y == 50) 100 else 0
            val first = ScoreCard().write(11, y, 0)
            val mustUpper = first.evaluate(five)
            assertEquals(paid, mustUpper.bonus)
            assertEquals(List(13) { if (it == face - 1) face * 5 else -1 }, mustUpper.points.toList())
            val second = first.write(face - 1, 0, 0)
            val mustLower = second.evaluate(five)
            assertEquals(paid, mustLower.bonus)
            val lower = listOf(face * 5, face * 5, 25, 30, 40, -1, face * 5)
            assertEquals(List(6) { -1 } + lower, mustLower.points.toList())
            var card = second
            // Only already-open lower boxes stay legal as each additional Yahtzee is entered.
            for (row in listOf(7, 6, 8, 9, 12, 10)) {
                val current = card.evaluate(five)
                assertEquals(lower[row - 6], current.points[row])
                assertEquals(paid, current.bonus)
                card = card.write(row, current.points[row], current.bonus)
                assertEquals(-1, card.evaluate(five).points[row])
            }
            val scratch = card.evaluate(five)
            assertEquals(List(13) { if (it < 6 && it != face - 1) 0 else -1 }, scratch.points.toList())
            assertEquals(paid, scratch.bonus)
            assertEquals(paid * 6, card.yahtzeeBonus)
        }
    }

    @Test
    fun upperBonusCountsOnlyUpperBoxesAndStartsAtSixtyThree() {
        for (ones in 2..4) {
            val c = ScoreCard(listOf(ones,6,9,12,15,18,24,0,25,30,40,50,12), 100)
            assertEquals(60 + ones, c.upper)
            assertEquals(if (ones == 2) 0 else 35, c.upperBonus)
            assertEquals(181, c.lower)
            assertEquals(100 + c.upper + c.upperBonus + c.lower, c.total)
        }
    }

    @Test
    fun ordinaryRollOnAUsedYahtzeeBoxDoesNotBecomeAJoker() {
        for (y in listOf(0, 50)) {
            val roll = ScoreCard().write(11, y, 0).evaluate(listOf(6,6,5,6,6))
            assertEquals(listOf(0,0,0,0,5,24,29,29,0,0,0,-1,29), roll.points.toList())
            assertEquals(0, roll.bonus)
        }
    }

    @Test
    fun allTwelveBonusBoxesCanBeEarnedWithoutACap() {
        var card = ScoreCard()
        for (row in listOf(11,0,1,2,3,4,5,6,7,8,9,10,12)) {
            val offer = card.evaluate(List(5) { if (row < 6) row + 1 else 6 })
            card = card.write(row, offer.points[row], offer.bonus)
        }
        assertEquals(1200, card.yahtzeeBonus)
        assertEquals(1575, card.total)
    }
}
