package cz.milionar.game.yahtzee

import android.graphics.Canvas
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * The winner's celebration: soft snow from the table's winter scene and golden sparks from the winning die.
 * Every particle is a pure function of time, so a skipped or repainted frame shows the same picture.
 * The snow settles after [Finale.SNOW_MS]; the rest state stays still for weak TVs.
 */
internal class TvSnow : TvPaper() {
    private val flakes = Array(FLAKES) { i ->
        val r = java.util.Random(91L + i * 7919L)
        floatArrayOf(r.nextFloat(), r.nextFloat(), .9f + r.nextFloat() * 2.6f, 26f + r.nextFloat() * 46f,
            8f + r.nextFloat() * 22f, r.nextFloat() * 6.283f, .6f + r.nextFloat() * .9f)
    }
    private val sparks = Array(SPARKS) { i ->
        val r = java.util.Random(503L + i * 104729L)
        val angle = (PI * (1.08 + .84 * r.nextDouble())).toFloat()
        floatArrayOf(cos(angle), sin(angle), 150f + r.nextFloat() * 270f, 700f + r.nextFloat() * 900f, 1.4f + r.nextFloat() * 2.2f)
    }

    /** [t] is the time since the winner landed, in ms. */
    fun snow(g: Canvas, w: Float, h: Float, t: Long) {
        if (t < 0 || t > Finale.SNOW_MS) return
        val fade = (t / 600f).coerceAtMost(1f) * ((Finale.SNOW_MS - t) / 1400f).coerceIn(0f, 1f)
        val s = t / 1000f
        for (f in flakes) {
            val y = (f[1] * (h + 40f) + f[3] * s) % (h + 40f) - 20f
            val x = f[0] * w + sin(s * f[6] + f[5]) * f[4]
            g.drawCircle(x, y, f[2], c(alpha(0xE6FFFFFF, fade * (.55f + f[2] / 7f))))
        }
    }

    fun active(t: Long) = t in 0..Finale.SNOW_MS

    /** A burst from ([x], [y]); gravity pulls the sparks back down while they cool from white to gold. */
    fun sparks(g: Canvas, x: Float, y: Float, t: Long) {
        if (t < 0 || t > 1700) return
        val s = t / 1000f
        for (p in sparks) {
            val life = p[3] / 1000f
            if (s > life) continue
            val k = s / life
            val v = p[2]
            val px = x + p[0] * v * s
            val py = y + p[1] * v * s + 340f * s * s
            val tail = .035f
            val tx = x + p[0] * v * (s - tail)
            val ty = y + p[1] * v * (s - tail) + 340f * (s - tail) * (s - tail)
            val heat = 1f - k
            g.drawLine(tx, ty, px, py, l(alpha(0xFFFFC04A, heat * .8f), p[4] * .8f))
            g.drawCircle(px, py, p[4] * (.6f + .4f * heat), c(alpha(if (k < .25f) 0xFFFFF6D8 else 0xFFFFD36B, heat)))
        }
    }

    companion object {
        private const val FLAKES = 90
        private const val SPARKS = 54
    }
}
