package cz.milionar.game.yahtzee

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * Project a rounded, numbered cube. The three columns are the local axes in camera space.
 * +Z faces the viewer, +Y points up. Opposite faces always sum to seven. A throw spins
 * on top of a quarter-turn basis that puts its authoritative result on the upper face.
 */
internal class TvBasis {
    val x = FloatArray(3)
    val y = FloatArray(3)
    val z = FloatArray(3)

    fun set(face: Int, pitch: Float, yaw: Float, turn: Float) {
        val a = cos(pitch); val b = sin(pitch)
        val c = cos(yaw); val d = sin(yaw)
        val e = cos(turn); val f = sin(turn)
        // The last signed permutation is exact, even on an edge-on landing.
        val ix = when (face) { 3 -> -3; 4 -> 3; else -> 1 }
        val iy = when (face) { 2 -> -3; 5 -> 3; 6 -> -2; else -> 2 }
        val iz = when (face) { 3 -> 1; 4 -> -1; 2 -> 2; 5 -> -2; 6 -> -3; else -> 3 }
        axis(ix, e * c, f * c, -d)
        axis(iy, e * d * b - f * a, f * d * b + e * a, c * b)
        axis(iz, e * d * a + f * b, f * d * a - e * b, c * a)
    }

    private fun axis(index: Int, dx: Float, dy: Float, dz: Float) {
        val i = abs(index) - 1
        val sign = if (index < 0) -1 else 1
        x[i] = dx * sign; y[i] = dy * sign; z[i] = dz * sign
    }

    fun number(i: Int): Int {
        val n = when (i) { 0 -> 3; 1 -> 2; else -> 1 }
        return if (z[i] > 0) n else 7 - n
    }
}

/** Reuses the mesh, paints and paths. No bitmap or Android object allocation per throw frame. */
internal class TvDice {
    private val axes = TvBasis()
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val shade = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, SHADOW, intArrayOf(0xB2080409.toInt(),0x800B0305.toInt(),0x000B0305),
            floatArrayOf(0f,.6f,1f), Shader.TileMode.CLAMP)
    }
    private var u = 0
    private var v = 1
    private var cx = 0f
    private var cy = 0f
    private var cz = 0f
    private var x = 0f
    private var y = 0f
    private var side = 0f

    /** How far a resting cube reaches below (or above) its centre, as a share of its size. */
    fun reach(pitch: Float, yaw: Float, turn: Float, below: Boolean): Float {
        axes.set(1, pitch, yaw, turn)
        var far = 0f
        for (corner in 0..7) {
            val a = if (corner and 1 == 0) -.5f else .5f
            val b = if (corner and 2 == 0) -.5f else .5f
            val c = if (corner and 4 == 0) -.5f else .5f
            val depth = axes.z[0] * a + axes.z[1] * b + axes.z[2] * c
            val down = -(axes.y[0] * a + axes.y[1] * b + axes.y[2] * c) * CAMERA / (CAMERA - depth)
            far = maxOf(far, if (below) down else -down)
        }
        return far
    }

    fun draw(canvas: Canvas, pose: TvPose, focus: Boolean, pixelsPerUnit: Float) {
        canvas.save()
        val h = pose.lift
        canvas.translate(pose.x + 5f + h * .12f, pose.y + 12f + h * .08f)
        canvas.scale(pose.size * (.81f + .002f * h) / SHADOW, pose.size * (.76f + .002f * h) / SHADOW)
        shade.alpha = (240 - h * 2).toInt().coerceIn(58, 240)
        canvas.drawCircle(0f, 0f, SHADOW, shade)
        canvas.restore()

        axes.set(pose.face, pose.pitch, pose.yaw, pose.turn)
        canvas.save()
        canvas.translate(pose.x, pose.y - h)
        // API 24–27 HWUI can rasterize a complex Path at its *local* dimensions.
        // A unit mesh magnified by Canvas.scale therefore becomes a one-texel blur.
        // Emit the full projected geometry, pips and line weights at screen resolution.
        side = pose.size * (1f + .0027f * h) * pixelsPerUnit
        canvas.scale(1f / pixelsPerUnit, 1f / pixelsPerUnit)
        if (focus) {
            p.style = Paint.Style.STROKE
            p.strokeWidth = .062f * side; p.color = 0xFF542713.toInt()
            canvas.drawCircle(0f, 0f, .8f * side, p)
            p.strokeWidth = .043f * side; p.color = 0xFFFFED87.toInt()
            canvas.drawCircle(0f, 0f, .8f * side, p)
            p.style = Paint.Style.FILL
        }
        // Fill beneath the rounded seams before drawing enamel and recessed pips.
        for (pass in 0..1) for (i in 0..2) {
            val sign = if (axes.z[i] >= 0f) 1f else -1f
            val nz = axes.z[i] * sign
            if (nz * CAMERA <= .5f) continue
            cx = axes.x[i] * sign * .5f
            cy = axes.y[i] * sign * .5f
            cz = nz * .5f
            u = (i + 1) % 3
            v = (i + 2) % 3
            if (pass == 0) {
                val grey = (57f + nz * 100f).toInt()
                p.color = rgb(grey, grey + 1, grey + 6)
                faceShape(.479f, .045f)
                canvas.drawPath(path,p)
                continue
            }
            // Cool key light high on the left. Nearly flat faces keep their white enamel.
            val k = (.76f * nz + .42f * cy - .24f * cx).coerceIn(0f, .83f)
            val tone = (55f + k * 233f).toInt()
            p.color = rgb(tone, tone, (tone + 8).coerceAtMost(255))
            faceShape(.5f, .112f)
            canvas.drawPath(path,p)
            p.style = Paint.Style.STROKE
            p.strokeWidth = .016f * side
            p.color = if (nz > .72f) 0x8BFFFFFF.toInt() else 0x4FF0F6FF
            canvas.drawPath(path,p)
            p.style = Paint.Style.FILL
            if (nz < .15f) continue
            dots(axes.number(i))
            p.color = if (nz > .7f) 0xA8FFFFFF.toInt() else 0x50ECE7E2
            canvas.translate(0f, .018f * side)
            canvas.drawPath(path,p)
            canvas.translate(0f, -.018f * side)
            p.color = if (nz > .75f) 0xFF211D24.toInt() else 0xFF131216.toInt()
            canvas.drawPath(path,p)
        }
        canvas.restore()
    }

    private fun project(a: Float, b: Float) {
        val scale = side * CAMERA / (CAMERA - cz - axes.z[u] * a - axes.z[v] * b)
        x = (cx + axes.x[u] * a + axes.x[v] * b) * scale
        y = -(cy + axes.y[u] * a + axes.y[v] * b) * scale
    }

    private fun move(a: Float, b: Float) { project(a, b); path.moveTo(x, y) }
    private fun line(a: Float, b: Float) { project(a, b); path.lineTo(x, y) }
    private fun corner(a: Float, b: Float, c: Float, d: Float) {
        project(a, b)
        val p = x; val q = y
        project(c, d)
        path.quadTo(p, q, x, y)
    }

    private fun faceShape(s: Float, radius: Float) {
        val t = s - radius
        path.rewind()
        move(-t,-s); line(t,-s); corner(s,-s,s,-t)
        line(s,t); corner(s,s,t,s)
        line(-t,s); corner(-s,s,-s,t)
        line(-s,-t); corner(-s,-s,-t,-s)
        path.close()
    }

    private fun dots(n: Int) {
        val a = .276f
        path.rewind()
        if (n % 2 == 1) pip(0f,0f)
        if (n >= 2) { pip(-a,-a); pip(a,a) }
        if (n >= 4) { pip(-a,a); pip(a,-a) }
        if (n == 6) { pip(-a,0f); pip(a,0f) }
    }

    private fun pip(cx: Float, cy: Float) {
        val r = .098f
        val d = r * .707107f
        val a = r * .414214f
        move(cx+r,cy)
        corner(cx+r,cy+a,cx+d,cy+d); corner(cx+a,cy+r,cx,cy+r)
        corner(cx-a,cy+r,cx-d,cy+d); corner(cx-r,cy+a,cx-r,cy)
        corner(cx-r,cy-a,cx-d,cy-d); corner(cx-a,cy-r,cx,cy-r)
        corner(cx+a,cy-r,cx+d,cy-d); corner(cx+r,cy-a,cx+r,cy)
        path.close()
    }

    private fun rgb(r: Int, g: Int, b: Int) = 0xFF000000.toInt() or (r shl 16) or (g shl 8) or b
    private companion object {
        const val CAMERA = 6.4f
        const val SHADOW = 80f
    }
}
