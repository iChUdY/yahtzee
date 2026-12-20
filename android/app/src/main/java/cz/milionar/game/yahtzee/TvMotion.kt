package cz.milionar.game.yahtzee

import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

internal class TvPose {
    var x = 0f
    var y = 0f
    var size = 51f
    var face = 0
    var pitch = 0f
    var yaw = 0f
    var turn = 0f
    /** The camera's tilt over the surface the die lies on; [turn] is then about the surface's normal. */
    var tilt = 0f
    var lift = 0f

    /** Upright on the ground, [heading] about its own vertical axis, under a camera tilted by [tilt] from above. */
    fun stand(tilt: Float, heading: Float) {
        this.tilt = 0f
        yaw = asin(sin(heading) * cos(tilt))
        pitch = asin(sin(tilt) / cos(yaw))
        turn = atan2(sin(heading) * sin(tilt), cos(heading))
    }
}

/**
 * A deterministic, absolute-time ballistic track. No physics tick can change a roll result.
 * Fixed separated landing zones keep every die tappable and avoid the tumbler and side wells.
 * A held die stays at its own insertion rank through every subsequent cup throw.
 */
internal class TvMotion {
    private val targetX = floatArrayOf(148f, 268f, 399f, 198f, 362f)
    private val targetY = floatArrayOf(127f, 146f, 119f, 253f, 264f)
    private val seed = IntArray(5)
    private val launchOrder = IntArray(5)
    private val rank = IntArray(5) { -1 }
    private val lastRank = IntArray(5) { -1 }
    private val previousRank = IntArray(5) { -1 }
    private val since = LongArray(5) { -1_000L }
    private var start = 0L
    private var identity: String? = null
    private var awardIdentity: String? = null
    private var awardedAt = 0L
    var award: TvAward? = null
        private set
    var transitionAt = -2_000L
        private set
    val cup = TvCupMotion()

    fun reset() {
        identity = null
        award = null
        cup.reset()
        transitionAt = -2_000L
        rank.fill(-1)
        lastRank.fill(-1)
        since.fill(-1_000L)
    }

    fun accept(last: TvState?, state: TvState, now: Long, animate: Boolean) {
        val fresh = last == null || last.active != state.active ||
            (last.rolls > 0 && state.rolls == 0 && state.roll == null)
        if (fresh) {
            seed.fill(0)
            identity = null
            since.fill(-1_000L)
            transitionAt = if (last == null || !animate) -2_000L else now
        }
        if (fresh || state.paused) cup.reset()
        rank.copyInto(previousRank)
        rank.fill(-1)
        var count = 0
        for (i in state.holdOrder) {
            if (i in 0..4 && state.held.getOrNull(i) == true && rank[i] < 0) rank[i] = count++
        }
        for (i in 0..4) {
            if (state.held.getOrNull(i) == true && rank[i] < 0) rank[i] = count++
            if (previousRank[i] != rank[i]) {
                // An unchanged status or shake update must not move this flight's origin.
                lastRank[i] = previousRank[i]
                since[i] = if (!fresh && animate && state.roll == null && !state.paused) now else -1_000L
            }
        }
        val roll = state.roll
        if (roll != null) {
            val observedStart = now - roll.elapsedMs.coerceIn(0, max(1,roll.durationMs))
            if (identity != roll.id) {
                identity = roll.id
                start = observedStart
                var order = 0
                for (i in 0..4) {
                    if (roll.held.getOrNull(i) != true) {
                        seed[i] = roll.seed
                        launchOrder[i] = order++
                    }
                    since[i] = -1_000L
                }
            } else if (state.paused || last?.paused == true) {
                start = observedStart
            } else {
                // A delayed same-ID echo may catch up, never restart an already running throw.
                start = minOf(start, observedStart)
            }
        }
        val event = state.award
        if (event != null && event.id != awardIdentity) {
            awardIdentity = event.id
            if (!state.paused && event.elapsedMs in 0 until AWARD_MS) {
                award = event
                awardedAt = now - event.elapsedMs
            }
        }
        if (state.paused || state.roll != null) award = null
    }

    fun progress(roll: TvRoll?, now: Long): Float =
        if (roll == null) 1f else ((now-start).toFloat() / max(1,roll.durationMs)).coerceIn(0f,1f)

    fun awardTime(now: Long) = if (award == null) 1f
        else ((now-awardedAt).toFloat() / AWARD_MS).coerceIn(0f,1f)

    fun shouldRedraw(now: Long, progress: Float): Boolean =
        progress < 1f || now - transitionAt < 370L || cup.moving(now) || awardTime(now) < 1f ||
            since.any { now - it < HOLD_MS }

    fun sample(i: Int, state: TvState, now: Long, progress: Float, out: TvPose) {
        val roll = state.roll
        out.face = roll?.to?.getOrNull(i) ?: state.dice.getOrNull(i) ?: 0
        if (out.face !in 1..6) return
        val s = seed[i] xor (i * 13_131)
        val tx = targetX[i] + noise(s,21) * 17f
        val ty = targetY[i] + noise(s,22) * 17f
        // One camera for the whole felt: each die turns only about the table's normal, the tilt is shared.
        val twist = noise(s,23) * .54f
        out.lift = 0f
        out.x = tx; out.y = ty
        out.size = 51f
        out.turn = twist; out.pitch = 0f; out.yaw = 0f; out.tilt = TABLE_TILT
        if (roll != null && progress < 1f && roll.held.getOrNull(i) != true) {
            fly(i,s,progress,out)
            return
        }
        val h = ((now-since[i]) / HOLD_MS.toFloat()).coerceIn(0f,1f)
        if (rank[i] >= 0 || lastRank[i] >= 0 && h < 1f) {
            val sx = if (h >= 1f || lastRank[i] < 0) tx else WELL_X
            val sy = if (h >= 1f || lastRank[i] < 0) ty else well(lastRank[i])
            val ex = if (rank[i] >= 0) WELL_X else tx
            val ey = if (rank[i] >= 0) well(rank[i]) else ty
            out.x = sx + (ex-sx) * smooth(h)
            out.y = sy + (ey-sy) * smooth(h)
            val free = when {
                rank[i] < 0 -> h
                lastRank[i] < 0 -> 1f-h
                else -> 0f
            }
            out.lift = 55f * h * (1f-h)
            out.size = 48f + free * 3f
            out.turn = twist * free; out.tilt = WELL_TILT + (TABLE_TILT - WELL_TILT) * free
        }
    }

    private fun fly(i: Int, seed: Int, progress: Float, pose: TvPose) {
        val delay = .095f + .024f * launchOrder[i]
        val t = ((progress - delay) / (.94f - delay)).coerceIn(0f,1f)
        if (t <= 0f) { pose.face = 0; return }
        val a = .235f + noise(seed,6)*.035f
        val b = .53f + noise(seed,7)*.035f
        val tx = pose.x; val ty = pose.y
        // A fan of three back and two middle trajectories, not a single pile.
        val backX = (tx + 42f + noise(seed,1)*16f).coerceAtMost(438f)
        val backY = (if (i < 3) 93f else 191f) + noise(seed,2)*10f
        when {
            t < a -> {
                val k=t/a
                val originX = TvCupMotion.rimX(delay) + noise(seed,11) * 18f
                val originY = TvCupMotion.rimY(delay)
                pose.x = originX + (backX-originX)*k
                pose.y = originY + (backY-originY)*k
                pose.lift = k*(1f-k)*(223f + noise(seed,3)*32f)
                pose.size *= (.64f + k*.36f)
            }
            else -> {
                val k=(t-a)/(1f-a)
                val decay=(1f-k)*(1f-k)
                pose.x = tx + (backX-tx)*decay + sin(k*6.283185f)*decay*noise(seed,4)*38f
                pose.y = ty + (backY-ty)*decay
                val q = if (t<b) (t-a)/(b-a) else (t-b)/(1f-b)
                pose.lift = q*(1f-q)*if(t<b) 91f else 25f
            }
        }
        val rot = (1f-t)*(1f-t)
        pose.pitch += rot * (9f + noise(seed,8)*3f)
        pose.yaw += rot * (5f + noise(seed,9)*6f)
        pose.turn += rot * (noise(seed,10)*8f)
    }

    private fun smooth(t: Float) = t*t*(3f-2f*t)

    private fun noise(seed: Int, salt: Int): Float {
        var n = seed + salt*0x3779B9
        n = (n xor (n ushr 16)) * 0x7feb352d
        n = (n xor (n ushr 15)) * 0x846ca68b.toInt()
        return ((n xor (n ushr 16)) ushr 8) * (1f / 8388608f) - 1f
    }

    companion object {
        const val WELL_X = 578f
        /** The camera over the felt and over the wells of held dice. */
        const val TABLE_TILT = -.32f
        private const val WELL_TILT = -.19f
        const val AWARD_MS = 1040
        private const val HOLD_MS = 195L
        fun well(i: Int) = 101f + i*66f
    }
}
