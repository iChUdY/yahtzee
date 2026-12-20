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
 * [tilt] is the camera's: it comes last, so every die on one surface is seen from the same direction.
 */
internal class TvBasis {
    val x = FloatArray(3)
    val y = FloatArray(3)
    val z = FloatArray(3)

    fun set(face: Int, pitch: Float, yaw: Float, turn: Float, tilt: Float = 0f) {
        g = cos(tilt); h = sin(tilt)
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

    private var g = 1f
    private var h = 0f

    private fun axis(index: Int, dx: Float, dy: Float, dz: Float) {
        val i = abs(index) - 1
        val sign = if (index < 0) -1 else 1
        x[i] = dx * sign; y[i] = (dy * g - dz * h) * sign; z[i] = (dy * h + dz * g) * sign
    }

    fun number(i: Int): Int {
        val n = when (i) { 0 -> 3; 1 -> 2; else -> 1 }
        return if (z[i] > 0) n else 7 - n
    }
}

/** Reuses the mesh, paints and paths. No bitmap or Android object allocation per throw frame. */
internal class TvDice(private val light: TvLight) {
    private val axes = TvBasis()
    private val cube = TvCube(light)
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
    private var drop = 0f
    private var side = 0f

    /** How far a resting cube reaches below (or above) its centre, as a share of its size. */
    fun reach(pose: TvPose, below: Boolean): Float {
        axes.set(pose.face, pose.pitch, pose.yaw, pose.turn, pose.tilt)
        return cube.reach(axes, below)
    }

    /** A die on the felt, seen from above: its shadow, the focus ring and the body, larger as it flies to the viewer. */
    fun draw(canvas: Canvas, pose: TvPose, focus: Boolean, pixelsPerUnit: Float) {
        val h = pose.lift
        shadow(canvas, pose.x + 5f + h * .12f, pose.y + 12f + h * .08f, pose.size * (.81f + .002f * h),
            pose.size * (.76f + .002f * h), (240 - h * 2).toInt().coerceIn(58, 240))
        val size = pose.size * (1f + .0027f * h)
        if (focus) {
            p.style = Paint.Style.STROKE
            p.strokeWidth = .062f * size; p.color = 0xFF542713.toInt()
            canvas.drawCircle(pose.x, pose.y - h, .8f * size, p)
            p.strokeWidth = .043f * size; p.color = 0xFFFFED87.toInt()
            canvas.drawCircle(pose.x, pose.y - h, .8f * size, p)
            p.style = Paint.Style.FILL
        }
        body(canvas, pose, pose.x, pose.y - h, size, pixelsPerUnit, fine = false)
    }

    /** A die standing at [TvPose.y] with its foot on [ground], or falling there from [TvPose.lift] above it. */
    fun stand(canvas: Canvas, pose: TvPose, ground: Float, pixelsPerUnit: Float, fine: Boolean) {
        // The shadow lies on the ground and gathers as the die comes down.
        val near = (1f - pose.lift / pose.size / 1.5f).coerceIn(0f, 1f)
        if (near > 0f) shadow(canvas, pose.x, ground - pose.size * .15f, pose.size * (1.2f - .3f * near),
            pose.size * .3f, (255 * near * near).toInt())
        body(canvas, pose, pose.x, pose.y - pose.lift, pose.size, pixelsPerUnit, fine)
    }

    private fun shadow(canvas: Canvas, x: Float, y: Float, w: Float, h: Float, alpha: Int) {
        canvas.save()
        canvas.translate(x, y)
        canvas.scale(w / SHADOW, h / SHADOW)
        shade.alpha = alpha
        canvas.drawCircle(0f, 0f, SHADOW, shade)
        canvas.restore()
    }

    private fun body(canvas: Canvas, pose: TvPose, x: Float, y: Float, size: Float, pixelsPerUnit: Float, fine: Boolean) {
        axes.set(pose.face, pose.pitch, pose.yaw, pose.turn, pose.tilt)
        canvas.save()
        canvas.translate(x, y)
        // API 24–27 HWUI can rasterize a complex Path at its *local* dimensions.
        // A unit mesh magnified by Canvas.scale therefore becomes a one-texel blur.
        // Emit the full projected geometry and pips at screen resolution.
        side = size * pixelsPerUnit
        canvas.scale(1f / pixelsPerUnit, 1f / pixelsPerUnit)
        cube.draw(canvas, axes, side, p, fine)
        for (i in 0..2) {
            val sign = if (axes.z[i] >= 0f) 1f else -1f
            val nz = axes.z[i] * sign
            if (nz < .1f) continue
            cx = axes.x[i] * sign * .5f
            cy = axes.y[i] * sign * .5f
            cz = nz * .5f
            u = (i + 1) % 3
            v = (i + 2) % 3
            val lit = light.tone((light.x * axes.x[i] + light.y * axes.y[i] + light.z * axes.z[i]) * sign) / 255f
            // The lower rim of each hollow catches the light.
            dots(axes.number(i), PIP, .018f * side)
            p.color = ((255 * (.1f + .6f * lit)).toInt() shl 24) or 0xFFFFFF
            canvas.drawPath(path, p)
            dots(axes.number(i), PIP, 0f)
            p.color = if (nz > .75f) 0xFF1B181F.toInt() else 0xFF131216.toInt()
            canvas.drawPath(path, p)
            if (PIP * side < 9f) continue
            // Large dice show the floor of the hollow too.
            dots(axes.number(i), PIP * .75f, .012f * side * nz)
            p.color = 0xFF2C2831.toInt()
            canvas.drawPath(path, p)
        }
        canvas.restore()
    }

    private fun project(a: Float, b: Float) {
        val scale = side * TvCube.CAMERA / (TvCube.CAMERA - cz - axes.z[u] * a - axes.z[v] * b)
        x = (cx + axes.x[u] * a + axes.x[v] * b) * scale
        y = drop - (cy + axes.y[u] * a + axes.y[v] * b) * scale
    }

    private fun move(a: Float, b: Float) { project(a, b); path.moveTo(x, y) }
    private fun corner(a: Float, b: Float, c: Float, d: Float) {
        project(a, b)
        val p = x; val q = y
        project(c, d)
        path.quadTo(p, q, x, y)
    }

    private fun dots(n: Int, r: Float, drop: Float) {
        val a = .27f
        this.drop = drop
        path.rewind()
        if (n % 2 == 1) pip(0f,0f,r)
        if (n >= 2) { pip(-a,-a,r); pip(a,a,r) }
        if (n >= 4) { pip(-a,a,r); pip(a,-a,r) }
        if (n == 6) { pip(-a,0f,r); pip(a,0f,r) }
    }

    private fun pip(cx: Float, cy: Float, r: Float) {
        val d = r * .707107f
        val a = r * .414214f
        move(cx+r,cy)
        corner(cx+r,cy+a,cx+d,cy+d); corner(cx+a,cy+r,cx,cy+r)
        corner(cx-a,cy+r,cx-d,cy+d); corner(cx-r,cy+a,cx-r,cy)
        corner(cx-r,cy-a,cx-d,cy-d); corner(cx-a,cy-r,cx,cy-r)
        corner(cx+a,cy-r,cx+d,cy-d); corner(cx+r,cy-a,cx+r,cy)
        path.close()
    }

    private companion object {
        const val PIP = .098f
        const val SHADOW = 80f
    }
}
