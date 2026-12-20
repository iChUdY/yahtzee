package cz.milionar.game.yahtzee.logic

import org.json.JSONArray
import org.json.JSONObject
import cz.milionar.game.yahtzee.logic.Collections

/**
 * TV-authoritative, immutable turn state. Callers must also check the session, player and interaction
 * token before submitting an action. A rejected or repeated input never advances the dice stream.
 */
class Match private constructor(
    cards: List<ScoreCard>,
    private val randomState: Long,
    val revision: Int,
    dice: List<Int>,
    val rolls: Int,
    /** Bit i keeps die i out of the cup. */
    val held: Int,
) {
    val cards: List<ScoreCard> = Collections.unmodifiableList(ArrayList(cards))
    val dice: List<Int> = Collections.unmodifiableList(ArrayList(dice))
    private val completed = cards.sumOf { it.used }
    val finished = completed == cards.size * ScoreCard.SIZE
    /** On the podium the last turn/seat remain valid for presentation, never for input. */
    val turn = if (finished) completed else completed + 1
    val active = (turn - 1) % cards.size
    val round = (turn - 1) / cards.size + 1
    val canRoll = !finished && rolls < 3 && held != ALL
    val canHold = !finished && rolls in 1..2
    private val preview = if (rolls == 0 || finished) null else cards[active].evaluate(dice)
    val options: List<Int> = Collections.unmodifiableList(
        preview?.points?.toList() ?: List(ScoreCard.SIZE) { ScoreCard.EMPTY }
    )
    val five = preview?.five == true
    val bonus = preview?.bonus ?: 0
    val winners: List<Int> = if (!finished) emptyList() else {
        val top = cards.maxOf { it.total }
        Collections.unmodifiableList(cards.indices.filter { cards[it].total == top })
    }

    private fun accepts(seat: Int, revision: Int) =
        !finished && seat == active && revision == this.revision

    fun roll(seat: Int, revision: Int): Match? {
        if (!accepts(seat, revision) || !canRoll) return null
        val rng = DiceStream(randomState)
        val faces = List(5) { i -> if (held and (1 shl i) == 0) rng.face() else dice[i] }
        return Match(cards, rng.state, revision + 1, faces, rolls + 1, held)
    }

    /** Accept an absolute mask, not a toggle. All held means score now or release at least one. */
    fun hold(seat: Int, revision: Int, mask: Int): Match? {
        if (!accepts(seat, revision) || !canHold || mask !in 0..ALL || mask == held) return null
        return Match(cards, randomState, revision + 1, dice, rolls, mask)
    }

    fun score(seat: Int, revision: Int, row: Int): Match? {
        if (!accepts(seat, revision) || row !in options.indices || options[row] < 0) return null
        val next = cards.toMutableList()
        next[seat] = cards[seat].write(row, options[row], bonus)
        val last = completed + 1 == cards.size * ScoreCard.SIZE
        return Match(next, randomState, revision + 1, if (last) dice else BLANK, 0, 0)
    }

    /** Private save only, never a controller view. Preserve all 64 bits through JSON round trips. */
    fun toJson(): JSONObject = JSONObject()
        .put("v", 1)
        .put("rng", randomState.toString())
        .put("rev", revision)
        .put("dice", JSONArray(dice))
        .put("rolls", rolls)
        .put("held", held)
        .put("cards", JSONArray().apply {
            cards.forEach { put(JSONObject().put("rows", JSONArray(it.rows)).put("bonus", it.yahtzeeBonus)) }
        })

    companion object {
        private val BLANK = List(5) { 0 }
        private const val ALL = 31

        fun newGame(players: Int, seed: Long): Match {
            require(players in 1..6)
            return Match(List(players) { ScoreCard() }, seed, 0, BLANK, 0, 0)
        }

        fun fromJson(value: JSONObject): Match {
            require(value.get("v") == 1)
            val state = (value.get("rng") as String).toLong()
            val rev = value.get("rev") as Int
            val rolls = value.get("rolls") as Int
            val kept = value.get("held") as Int
            require(rolls in 0..3 && kept in 0..ALL)
            require((rolls > 0 || kept == 0) && (rolls < 3 || kept != ALL))
            val dice = ints(value.getJSONArray("dice"), 5)
            val array = value.getJSONArray("cards")
            require(array.length() in 1..6)
            val cards = List(array.length()) { i ->
                val card = array.getJSONObject(i)
                ScoreCard(ints(card.getJSONArray("rows"), ScoreCard.SIZE), card.get("bonus") as Int)
            }
            val done = cards.sumOf { it.used }
            require(cards.indices.all { i -> cards[i].used == done / cards.size + if (i < done % cards.size) 1 else 0 })
            val finished = done == cards.size * ScoreCard.SIZE
            require(!finished || rolls == 0)
            require(if (rolls == 0 && !finished) dice == BLANK else dice.all { it in 1..6 })
            val minRevision = 2 * done + rolls + if (kept == 0) 0 else 1
            require(rev in minRevision..Int.MAX_VALUE / 2)
            return Match(cards, state, rev, dice, rolls, kept)
        }

        private fun ints(a: JSONArray, size: Int): List<Int> {
            require(a.length() == size)
            return List(size) { a.get(it) as Int }
        }
    }
}

/** Local, deterministic SplitMix64. Rejection removes the two excess values in the 63-bit range. */
private class DiceStream(var state: Long) {
    fun face(): Int {
        while (true) {
            state += -7046029254386353131L
            var z = state
            z = (z xor (z ushr 30)) * -4658895280553007687L
            z = (z xor (z ushr 27)) * -7723592293110705685L
            val value = (z xor (z ushr 31)) ushr 1
            if (value < Long.MAX_VALUE - 1) return (value % 6).toInt() + 1
        }
    }
}
