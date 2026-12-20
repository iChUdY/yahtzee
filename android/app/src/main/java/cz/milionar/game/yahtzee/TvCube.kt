package cz.milionar.game.yahtzee

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The key light in camera space (x right, y up, z to the viewer, unit length) and the white enamel under it.
 * [facing] is the cosine between a surface and the light, [tone] the grey there. Both grow from the shade to the glint.
 */
internal class TvLight(val x: Float, val y: Float, val z: Float, private val facing: FloatArray, private val tone: FloatArray) {
    val shade get() = tone.first()
    val glint get() = tone.last()

    fun tone(c: Float) = between(facing, tone, c)
    fun facing(t: Float) = between(tone, facing, t)

    private fun between(from: FloatArray, to: FloatArray, value: Float): Float {
        var i = 1
        while (i < from.lastIndex && value > from[i]) i++
        val k = ((value - from[i - 1]) / (from[i] - from[i - 1])).coerceIn(0f, 1f)
        return to[i - 1] + (to[i] - to[i - 1]) * k
    }

    companion object {
        /** Dice lying on the felt: the lamp hangs above the table, so the side near the viewer stays dark. */
        val TABLE = TvLight(-.15f, .262f, .953f, floatArrayOf(-.5f, 0f, 1f), floatArrayOf(38f, 55f, 241f))
        /** Dice standing in the room: the front is the brightest, the top and the sides stay light. */
        val ROOM = TvLight(-.221f, .251f, .943f, floatArrayOf(-.5f, 0f, .3f, .55f, .8f, .9f, 1f),
            floatArrayOf(84f, 132f, 170f, 206f, 240f, 248f, 255f))
    }
}

/**
 * A rounded cube as one solid body. The tone depends only on where the surface faces, so every tone step is
 * one closed outline around the whole body. Nested from the shade to the glint, they round the edges and
 * leave no seam between the faces. Path geometry is emitted in screen pixels; nothing is allocated per frame.
 */
internal class TvCube(private val light: TvLight) {
    private val path = Path()
    /** Per corner: the centre of its rounding, the unit direction to the camera and the sine of its horizon. */
    private val corners = FloatArray(8 * 7)
    private lateinit var axes: TvBasis
    private var side = 0f
    private var started = false
    // The sampled normal and the corner it belongs to: one bit per positive local axis.
    private var nx = 0f
    private var ny = 0f
    private var nz = 0f
    private var corner = 0

    /** [fine] for a picture that stays: shades too small to tell apart. */
    fun draw(canvas: Canvas, axes: TvBasis, side: Float, paint: Paint, fine: Boolean) {
        turn(axes)
        this.side = side
        outline(0f, 0f, 1f, 0f, horizon = true)
        fill(canvas, paint, light.shade)
        // In motion about one step per pixel of the rounded edge.
        val steps = if (fine) 56 else (BEVEL * side).toInt().coerceIn(8, 14)
        val step = (light.glint - light.shade) / steps
        for (k in 1..steps) {
            val tone = light.shade + step * k
            outline(light.x, light.y, light.z, light.facing(tone - step * .5f), horizon = false)
            fill(canvas, paint, tone)
        }
    }

    /** How far the body reaches below (or above) its centre, as a share of its size. */
    fun reach(axes: TvBasis, below: Boolean): Float {
        turn(axes)
        var far = 0f
        for (i in corners.indices step 7) {
            val up = corners[i + 1] * CAMERA / (CAMERA - corners[i + 2])
            far = maxOf(far, (if (below) -up else up) + BEVEL * CAMERA / (CAMERA - corners[i + 2]))
        }
        return far
    }

    private fun fill(canvas: Canvas, paint: Paint, tone: Float) {
        val t = tone.toInt()
        paint.color = 0xFF000000.toInt() or (t shl 16) or (t shl 8) or (t + 8).coerceAtMost(255)
        canvas.drawPath(path, paint)
    }

    private fun turn(axes: TvBasis) {
        this.axes = axes
        for (o in 0..7) {
            var x = 0f; var y = 0f; var z = 0f
            for (i in 0..2) {
                val s = if (o shr i and 1 == 1) .5f - BEVEL else BEVEL - .5f
                x += axes.x[i] * s; y += axes.y[i] * s; z += axes.z[i] * s
            }
            val d = sqrt(x * x + y * y + (CAMERA - z) * (CAMERA - z))
            val i = o * 7
            corners[i] = x; corners[i + 1] = y; corners[i + 2] = z
            corners[i + 3] = -x / d; corners[i + 4] = -y / d; corners[i + 5] = (CAMERA - z) / d
            corners[i + 6] = BEVEL / d
        }
    }

    /**
     * The line where the surface meets the direction ([dx], [dy], [dz]) at the cosine [c]. Behind the horizon it
     * follows the silhouette; with [horizon] the whole line does. Each straight edge of the body is crossed exactly.
     */
    private fun outline(dx: Float, dy: Float, dz: Float, c: Float, horizon: Boolean) {
        val flat = hypot(dx, dy)
        val ux = if (flat > .001f) dy / flat else 1f
        val uy = if (flat > .001f) -dx / flat else 0f
        val s = sqrt((1f - c * c).coerceAtLeast(0f))
        path.rewind()
        started = false
        sample(N - 1, dx, dy, dz, c, s, ux, uy, horizon)
        for (k in 0 until N) {
            val ax = nx; val ay = ny; val az = nz
            var at = corner
            sample(k, dx, dy, dz, c, s, ux, uy, horizon)
            while (at != corner) {
                var first = 2f
                var axis = 0
                for (i in 0..2) if (at xor corner shr i and 1 == 1) {
                    val p = abs(ax * axes.x[i] + ay * axes.y[i] + az * axes.z[i])
                    val q = abs(nx * axes.x[i] + ny * axes.y[i] + nz * axes.z[i])
                    val t = if (p + q > 0f) p / (p + q) else 0f
                    if (t < first) { first = t; axis = i }
                }
                val x = ax + (nx - ax) * first; val y = ay + (ny - ay) * first; val z = az + (nz - az) * first
                val l = sqrt(x * x + y * y + z * z)
                point(x / l, y / l, z / l, at)
                at = at xor (1 shl axis)
                point(x / l, y / l, z / l, at)
            }
            point(nx, ny, nz, corner)
        }
        path.close()
    }

    private fun sample(k: Int, dx: Float, dy: Float, dz: Float, c: Float, s: Float, ux: Float, uy: Float, horizon: Boolean) {
        // The second axis across the direction is d × u; u has no depth.
        val a = COS[k] * s; val b = SIN[k] * s
        val x = dx * c + ux * a - dz * uy * b
        val y = dy * c + uy * a + dz * ux * b
        val z = dz * c + (dx * uy - dy * ux) * b
        corner = corner(x, y, z)
        slide(x, y, z, horizon)
        val moved = corner(nx, ny, nz)
        if (moved != corner) { corner = moved; slide(x, y, z, horizon) }
    }

    private fun corner(x: Float, y: Float, z: Float): Int {
        var o = 0
        for (i in 0..2) if (x * axes.x[i] + y * axes.y[i] + z * axes.z[i] >= 0f) o = o or (1 shl i)
        return o
    }

    /** A normal the camera cannot see moves to the nearest one on the horizon of its corner. */
    private fun slide(x: Float, y: Float, z: Float, horizon: Boolean) {
        val i = corner * 7
        val cx = corners[i + 3]; val cy = corners[i + 4]; val cz = corners[i + 5]; val t = corners[i + 6]
        val q = x * cx + y * cy + z * cz
        if (!horizon && q >= t) { nx = x; ny = y; nz = z; return }
        val mx = x - cx * q; val my = y - cy * q; val mz = z - cz * q
        val w = sqrt(1f - t * t) / sqrt(mx * mx + my * my + mz * mz).coerceAtLeast(1e-6f)
        nx = mx * w + cx * t; ny = my * w + cy * t; nz = mz * w + cz * t
    }

    private fun point(x: Float, y: Float, z: Float, o: Int) {
        val i = o * 7
        val scale = side * CAMERA / (CAMERA - corners[i + 2] - BEVEL * z)
        val px = (corners[i] + BEVEL * x) * scale
        val py = -(corners[i + 1] + BEVEL * y) * scale
        if (started) path.lineTo(px, py) else path.moveTo(px, py)
        started = true
    }

    companion object {
        /** The camera's distance from the centre, in sizes of the cube. */
        const val CAMERA = 6.4f
        /** The radius of the rounded edges. */
        const val BEVEL = .12f
        private const val N = 48
        private val COS = FloatArray(N) { cos(it * 2f * PI.toFloat() / N) }
        private val SIN = FloatArray(N) { sin(it * 2f * PI.toFloat() / N) }
    }
}
