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

    fun paint(g: Canvas, width: Float, height: Float) = paint(g, width, height, bitmapPaint, 0f)

    /**
     * Shade and picture in one pass, so a weak TV fills the screen once; [alpha] fades it in over the table. [lean] moves
     * the camera closer, until the dog sled leaves the picture: the results put their buttons there.
     */
    fun night(g: Canvas, width: Float, height: Float, alpha: Float, lean: Float) {
        night.alpha = (255 * alpha).toInt()
        paint(g, width, height, night, lean)
    }

    private fun paint(g: Canvas, width: Float, height: Float, paint: Paint, lean: Float) {
        val photo = photo
        if (photo == null) {
            g.drawRect(0f, 0f, width, height, v(0f, height, 0xFF3179BB, 0xFFC9DFEB, 0xFF6283A8))
            if (paint === night) g.drawColor(NIGHT)
            return
        }
        val zoom = max(width / photo.width, height / photo.height)
        val top = (height - zoom * photo.height) * .5f
        val w = zoom * photo.width * (1f + LEAN * lean)
        val h = zoom * photo.height * (1f + LEAN * lean)
        box.set((width - w) * .5f, top, (width + w) * .5f, top + h)
        g.drawBitmap(photo, null, box, paint)
    }

    private companion object {
        const val NIGHT = 0xC40A0A16.toInt()
        const val LEAN = .15f
    }
}
