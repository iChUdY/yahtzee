package cz.milionar.game.yahtzee

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.view.View
import cz.milionar.gamesdk.PlayerPanel
import kotlin.math.max
import kotlin.math.min

/** The local hero and shared roster, drawn behind the skin's real focusable buttons. */
internal class TableLobby(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val hero = runCatching { context.assets.open("art/menu_hero.webp").use { BitmapFactory.decodeStream(it) } }.getOrNull()
    private val people = PlayerPanel { photos[it] }
    private val photos = mutableMapOf<String, Paint>()
    private var showPeople = true

    fun roster(members: List<PlayerPanel.Member>, title: String, note: String, hint: String, qr: Boolean, show: Boolean) {
        showPeople = show
        people.update(members, true, title, note, hint, qr)
        invalidate()
    }
    fun setPortrait(id: String, bitmap: Bitmap?) {
        if (bitmap == null) photos.remove(id)
        else {
            val size = min(bitmap.width, bitmap.height).toFloat().coerceAtLeast(1f)
            val scale = 2f / size
            val matrix = Matrix().apply { setScale(scale, scale); postTranslate(-bitmap.width * scale / 2f, -bitmap.height * scale / 2f) }
            val shader = BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(matrix) }
            photos[id] = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.shader = shader }
        }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        canvas.drawColor(0xff230f13.toInt())
        hero?.let { image ->
            val scale = max(w / image.width, h / image.height)
            val iw = image.width * scale
            val ih = image.height * scale
            val box = RectF((w-iw)/2f,(h-ih)/2f,(w+iw)/2f,(h+ih)/2f)
            canvas.drawBitmap(image, null, box, paint)
        }
        paint.shader = LinearGradient(0f,0f,w,0f, intArrayOf(0xe8220c11.toInt(),0xbb220c11.toInt(),0x15000000,0x52000000),
            floatArrayOf(0f,.26f,.57f,1f), Shader.TileMode.CLAMP)
        canvas.drawRect(0f,0f,w,h,paint)
        paint.shader = null
        if (showPeople) {
            canvas.save()
            canvas.scale(w / 1920f, h / 1080f)
            canvas.translate(686f,284f)
            val more = people.draw(canvas,0xffe6bc76.toInt(), false,0xc5381621.toInt(),0xcbb68447.toInt())
            canvas.restore()
            if (more) postInvalidateOnAnimation()
        }
    }
}
