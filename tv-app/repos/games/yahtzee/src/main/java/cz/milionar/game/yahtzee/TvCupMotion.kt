package cz.milionar.game.yahtzee

/** One short catch-up between fresh finger positions, not an independently shaking TV. */
internal class TvCupMotion {
    private var fromX = 0f
    private var fromY = 0f
    private var toX = 0f
    private var toY = 0f
    private var since = 0L
    private var duration = 0L

    fun reset() {
        fromX = 0f; fromY = 0f
        toX = 0f; toY = 0f
        duration = 0L
    }

    fun preview(q: Float, x: Float, y: Float, now: Long) {
        val active = q > 0f && x.isFinite() && y.isFinite()
        val nextX = if (active) x.coerceIn(-1f, 1f) else 0f
        val nextY = if (active) y.coerceIn(-1f, 1f) else 0f
        if (nextX == toX && nextY == toY) return
        fromX = dx(now)
        fromY = dy(now)
        since = now
        duration = if (active) 45L else 86L
        toX = nextX
        toY = nextY
    }

    fun moving(now: Long) = now - since < duration

    private fun fraction(now: Long): Float {
        if (duration == 0L) return 1f
        val remaining = 1f - ((now - since).toFloat() / duration).coerceIn(0f, 1f)
        return 1f - remaining * remaining
    }

    private fun dx(now: Long) = fromX + (toX - fromX) * fraction(now)
    private fun dy(now: Long) = fromY + (toY - fromY) * fraction(now)

    fun x(now: Long, progress: Float) = rimX(progress) + dx(now) * 38f
    fun y(now: Long, progress: Float) = rimY(progress) + dy(now) * 28f
    fun angle(now: Long, progress: Float) = 30f + dx(now) * 13f - push(progress) * 4f

    companion object {
        // The rim and the launch share a point. Lift forward quickly, recoil more slowly.
        fun rimX(p: Float) = 102f + 62f * push(p)
        fun rimY(p: Float) = 326f - 106f * push(p)
        private fun push(p: Float): Float {
            val v = when {
                p < .105f -> p / .105f
                p < .17f -> 1f
                p < .43f -> (.43f - p) / .26f
                else -> 0f
            }
            return v * v * (3f - 2f * v)
        }
    }
}
