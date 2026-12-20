package cz.milionar.game.yahtzee

import android.content.res.AssetManager
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import org.json.JSONObject

/**
 * Title emblems from assets/art/emblems.json (art/emblems.mjs): absolute M/L/C/Z strokes on a 24-unit grid.
 * Each stroke is projected to screen pixels before drawing, never magnified by the canvas (Android 8 HWUI).
 */
internal class TvEmblem(assets: AssetManager) {
    private val shapes: Map<String, List<Path>> = runCatching {
        val root = JSONObject(assets.open("art/emblems.json").use { it.readBytes().decodeToString() }).getJSONObject("emblems")
        root.keys().asSequence().associateWith { id ->
            val strokes = root.getJSONArray(id)
            List(strokes.length()) { parse(strokes.getString(it)) }
        }
    }.getOrDefault(emptyMap())
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val matrix = Matrix()
    private val out = Path()

    fun has(id: String) = id in shapes

    /** Draws the emblem centred on ([x], [y]) at [size] artboard units; [pixels] is the canvas scale. */
    fun draw(g: Canvas, id: String, x: Float, y: Float, size: Float, color: Int, pixels: Float, weight: Float = 2f) {
        val strokes = shapes[id] ?: return
        val k = size * pixels / 24f
        g.save()
        g.scale(1f / pixels, 1f / pixels)
        matrix.setScale(k, k)
        matrix.postTranslate(x * pixels - 12f * k, y * pixels - 12f * k)
        pen.color = color
        pen.strokeWidth = weight * k
        for (stroke in strokes) {
            stroke.transform(matrix, out)
            g.drawPath(out, pen)
        }
        g.restore()
    }

    private fun parse(d: String): Path {
        val path = Path()
        val t = Regex("[MLCZ]|-?\\d*\\.?\\d+(?:e[-+]?\\d+)?").findAll(d).map { it.value }.toList()
        var i = 0
        fun n() = t[i++].toFloat()
        while (i < t.size) when (t[i++]) {
            "M" -> path.moveTo(n(), n())
            "L" -> path.lineTo(n(), n())
            "C" -> path.cubicTo(n(), n(), n(), n(), n(), n())
            "Z" -> path.close()
            else -> error("bad emblem path")
        }
        return path
    }
}
