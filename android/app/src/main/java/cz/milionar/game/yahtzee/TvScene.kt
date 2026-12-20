package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RectF
import kotlin.math.max

/** The table's winter scenery, always covering the whole surface; at the end of match darkened to a winter night. */
internal class TvScene : TvInk() {
    var photo: Bitmap? = null
    private val box = RectF()
    private val night = Paint(Paint.FILTER_BITMAP_FLAG).apply { colorFilter = PorterDuffColorFilter(NIGHT, PorterDuff.Mode.SRC_ATOP) }

    fun paint(g: Canvas, width: Float, height: Float) = paint(g, width, height, bitmapPaint)

    /** Shade and picture in one pass, so a weak TV fills the screen once; [alpha] fades it in over the table. */
    fun night(g: Canvas, width: Float, height: Float, alpha: Float) {
        night.alpha = (255 * alpha).toInt()
        paint(g, width, height, night)
    }

    private fun paint(g: Canvas, width: Float, height: Float, paint: Paint) {
        val photo = photo
        if (photo == null) {
            g.drawRect(0f, 0f, width, height, v(0f, height, 0xFF3179BB, 0xFFC9DFEB, 0xFF6283A8))
            if (paint === night) g.drawColor(NIGHT)
            return
        }
        val zoom = max(width / photo.width, height / photo.height)
        val w = zoom * photo.width
        val h = zoom * photo.height
        box.set((width - w) * .5f, (height - h) * .5f, (width + w) * .5f, (height + h) * .5f)
        g.drawBitmap(photo, null, box, paint)
    }

    private companion object {
        const val NIGHT = 0xC40A0A16.toInt()
    }
}
