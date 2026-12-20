package cz.milionar.game.yahtzee

import android.graphics.Bitmap

/** An immutable snapshot, not a second rules engine. -1 means empty/not selectable. */
internal data class TvSeat(
    val name: String,
    val scores: IntArray,
    val total: Int,
    val upper: Int,
    val lower: Int,
    val bonus: Int,
    val joker: Int,
    val avatar: Bitmap? = null,
    val bot: Boolean = false,
    val present: Boolean = true,
    val color: Int = 0,
    /** The player's most frequent title on this TV (Yahtzee only). */
    val sticker: String? = null,
)

internal data class TvRoll(
    val id: String,
    val seed: Int,
    val from: IntArray,
    val to: IntArray,
    val held: BooleanArray,
    val durationMs: Int,
    val elapsedMs: Int = 0,
)

internal data class TvState(
    val seats: List<TvSeat>,
    val active: Int,
    val dice: IntArray,
    val held: BooleanArray,
    val eligible: IntArray,
    val rolls: Int,
    /** 0: tumbler; 1..5: dice (original order); 6..18: score categories; 19: pause. */
    val focus: Int,
    val roll: TvRoll? = null,
    val q: Float = 0f,
    val note: String = "",
    val paused: Boolean = false,
    val holdOrder: IntArray = intArrayOf(),
    val award: TvAward? = null,
    val salute: NativeSalute? = null,
    val rollBonus: Int = 0,
)

internal data class TvAward(
    val id: String,
    val seat: Int,
    val category: Int,
    val points: Int,
    val bonus: Int,
    val upper: Int,
    val elapsedMs: Int = 0,
) {
    val increment = "+$points" + (if (bonus > 0) " +$bonus bonus" else "") + (if (upper > 0) " +$upper" else "")
}
