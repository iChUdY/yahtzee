package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF

/**
 * Faces and medals of the end of match: a framed photo (connected players), otherwise the initial in the
 * player's colour or the table's robot; the cream title medallion and the small sticker badge.
 */
internal class TvFace(private val emblems: TvEmblem) : TvInk() {
    private val frame = RectF()
    private val clip = Path()
    private val initials = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
        typeface = android.graphics.Typeface.DEFAULT_BOLD
        textAlign = Paint.Align.CENTER
    }

    /** A rounded square portrait centred on ([x], [y]). [ring] is the seat colour (RGB). */
    fun portrait(g: Canvas, x: Float, y: Float, size: Float, name: String, ring: Int, photo: Bitmap?, bot: Boolean, gold: Boolean = false) {
        val r = size * .16f
        val h = size / 2f
        rounded(g, x - h - 3f, y - h - 3f, size + 6f, size + 6f, r + 3f, c(if (gold) 0xFFFFD36B else 0xFF000000 + (ring and 0xFFFFFF)))
        rounded(g, x - h - 3f, y - h - 3f, size + 6f, size + 6f, r + 3f, l(if (gold) 0xFFFFF1C0 else 0xCCFFF2D6, 1.4f))
        frame.set(x - h, y - h, x + h, y + h)
        if (photo != null && !photo.isRecycled) {
            g.save()
            clip.rewind()
            clip.addRoundRect(frame, r, r, Path.Direction.CW)
            g.clipPath(clip)
            g.drawBitmap(photo, null, frame, bitmapPaint)
            g.restore()
            return
        }
        rounded(g, x - h, y - h, size, size, r, v(y - h, size, mix(ring, 0xFFFFFF, .14f), mix(ring, 0, .08f), mix(ring, 0x140B0C, .52f)))
        if (bot) {
            rounded(g, x - size * .36f, y - size * .23f, size * .72f, size * .52f, size * .09f, c(0xFFF3EFDF))
            g.drawLine(x, y - size * .34f, x, y - size * .15f, l(0xFFF9EDBA, size * .045f))
            for (j in -1..1 step 2) g.drawCircle(x + j * size * .15f, y + size * .02f, size * .068f, c(0xFF384A60))
            return
        }
        val letter = name.trim().firstOrNull()?.uppercase() ?: "?"
        initials.textSize = size * .5f
        initials.color = 0x66000000
        g.drawText(letter, x + size * .012f, y + size * .19f, initials)
        initials.color = 0xFFFFF6E6.toInt()
        g.drawText(letter, x, y + size * .17f, initials)
    }

    private fun mix(from: Int, to: Int, k: Float): Long {
        fun part(shift: Int) = ((from shr shift and 255) * (1f - k) + (to shr shift and 255) * k).toLong() shl shift
        return 0xFF000000 + part(16) + part(8) + part(0)
    }

    /** The cream medallion with the title emblem, like the scorecard plates. */
    fun medal(g: Canvas, id: String, x: Float, y: Float, size: Float, pixels: Float) {
        val r = size / 2f
        g.drawCircle(x, y + size * .04f, r + 1.5f, c(0x8F1A0A06))
        g.drawCircle(x, y, r + 1f, c(0xFF3B170B))
        g.drawCircle(x, y, r, v(y - r, size, 0xFFAE4C10, 0xFFFFCB65, 0xFFFFEEB5, 0xFFDE8622))
        g.drawCircle(x, y, r * .9f, v(y - r, size, 0xFFE08020, 0xFFFFD883, 0xFFFFECBE, 0xFFFFBE47))
        g.drawCircle(x, y, r, l(0xFFC38947, 1.2f))
        emblems.draw(g, id, x, y, size * .56f, 0xFF431F0E.toInt(), pixels, 2.3f)
    }

    /** A title not won yet: the medallion pressed into the paper. */
    fun blank(g: Canvas, id: String, x: Float, y: Float, size: Float, pixels: Float) {
        g.drawCircle(x, y, size / 2f, c(0x268C5A22))
        g.drawCircle(x, y, size / 2f, l(0x598C5A22, 1.2f))
        emblems.draw(g, id, x, y, size * .56f, 0xFFC2A273.toInt(), pixels, 2.3f)
    }

    /** The sticker: a small medallion pinned to the lower right corner of a photo. */
    fun sticker(g: Canvas, id: String?, x: Float, y: Float, size: Float, pixels: Float) {
        if (id == null || !emblems.has(id)) return
        g.drawCircle(x, y, size / 2f + 2.2f, c(0xFF1A0B07))
        medal(g, id, x, y, size, pixels)
    }
}
