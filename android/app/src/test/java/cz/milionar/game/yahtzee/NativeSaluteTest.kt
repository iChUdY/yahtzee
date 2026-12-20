package cz.milionar.game.yahtzee

import org.junit.Assert.assertEquals
import org.junit.Test

class NativeSaluteTest {
    @Test fun onlyThreeTiersEvenWhenTheCountIncreases() {
        assertEquals(listOf(1,2,3,3,3), (1..5).map { NativeSalute(it,0L).tier })
        assertEquals(listOf(2400L,3050L,3700L,3700L,3700L), (1..5).map { NativeSalute(it,0L).duration })
    }

    @Test fun scoreBreakdownDistinguishesTheRowJokerAndUpperBonus() {
        assertEquals("+50", TvAward("1",0,11,50,0,0).increment)
        assertEquals("+30 +100 bonus +35", TvAward("2",0,5,30,100,35).increment)
    }
}
