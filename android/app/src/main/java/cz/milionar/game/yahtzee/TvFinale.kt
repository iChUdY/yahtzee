package cz.milionar.game.yahtzee

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.View
import cz.milionar.game.yahtzee.logic.Hall
import cz.milionar.game.yahtzee.logic.Profile
import kotlin.math.min

/**
 * Passive TV surface of the end of match: the scorepad reveal, the podium, details and records.
 * It draws only what [FinaleScreen] gives it; its clock is the finale's timeline. Still at rest.
 * The table's scenery covers the board, so nothing of the game stays behind the results.
 */
internal class TvFinale(context: Context, private val scene: TvScene) : View(context) {
    enum class Mode { RESULTS, DETAILS, RECORDS }

    private val faces = TvFace(TvEmblem(context.assets))
    private val pad = TvPad(TvLedger(), faces)
    private val snow = TvSnow()
    private val podium = TvPodium(faces, snow)
    private val records = TvHall(faces)

    private var copy: FinaleCopy? = null
    private var finale: Finale? = null
    private var mode = Mode.RESULTS
    private var hall: Hall = Hall.EMPTY
    private var tab = 0
    private var focused: Profile? = null
    private var motion = true
    private var hides = false
    var photo: (String) -> Bitmap? = { null }
    var sticker: (String) -> String? = { null }
    /** Told when the scenery starts or stops hiding the whole table. */
    var covering: (Boolean) -> Unit = {}

    fun show(copy: FinaleCopy, finale: Finale?, mode: Mode, hall: Hall, tab: Int, focused: Profile?, motion: Boolean) {
        this.copy = copy
        this.finale = finale
        this.mode = mode
        this.hall = hall
        this.tab = tab
        this.focused = focused
        this.motion = motion
        invalidate()
    }

    fun clear() {
        finale = null
        podium.clear()
        if (hides) { hides = false; covering(false) }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val copy = copy ?: return
        val f = finale
        if (mode != Mode.RECORDS && f == null) return
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return
        val now = SystemClock.uptimeMillis()
        val age = if (f == null || !motion) Finale.LENGTH else f.age(now)
        backdrop(canvas, w, h, f != null, if (mode == Mode.RESULTS) age else Finale.LENGTH)
        val logical = (w * 768f / h).coerceIn(1024f, 1490f)
        val factor = min(w / logical, h / 768f)
        canvas.save()
        canvas.translate((w - logical * factor) / 2f, (h - 768f * factor) / 2f)
        canvas.scale(factor, factor)
        when (mode) {
            Mode.RESULTS -> {
                // The snow falls behind the podium and outlasts the sequence; a skip leaves the picture still.
                val sinceWin = if (motion && !f!!.skipped) now - f.began - Finale.WIN else -1L
                if (snow.active(sinceWin)) snow.snow(canvas, logical, 768f, sinceWin)
                results(canvas, f!!, copy, logical, age, factor)
                if (age < Finale.LENGTH || snow.active(sinceWin)) postInvalidateOnAnimation()
            }
            Mode.DETAILS -> details(canvas, f!!, copy, logical)
            Mode.RECORDS -> records.paint(canvas, hall, copy, photo, logical, tab, focused, factor)
        }
        canvas.restore()
    }

    /** The winter night over the board; records opened from the main menu darken the menu's own art instead. */
    private fun backdrop(g: Canvas, w: Float, h: Float, board: Boolean, age: Long) {
        if (board) {
            val lean = ((age - DIM_MS) / LEAN_MS).coerceIn(0f, 1f)
            scene.night(g, w, h, (age / DIM_MS).coerceAtMost(1f), lean * lean * (3f - 2f * lean))
        } else g.drawColor(MENU_SHADE)
        val full = board && age >= DIM_MS
        if (full == hides) return
        hides = full
        post { covering(hides) }
    }

    private fun seatPhoto(f: Finale) = { seat: Int -> photo(f.seats[seat].id) }
    private fun seatSticker(f: Finale) = { seat: Int -> if (f.seats[seat].bot) null else sticker(f.seats[seat].id) }

    private fun results(g: Canvas, f: Finale, copy: FinaleCopy, w: Float, age: Long, pixels: Float) {
        if (age < Finale.PAD_OUT + Finale.PAD_OUT_MS) {
            val top = (768f - pad.height * PAD_SCALE) / 2f
            val arrive = 1f - (1f - ((age - Finale.PAD_IN) / 600f).coerceIn(0f, 1f)).let { it * it * it }
            val sink = ((age - Finale.PAD_OUT).toFloat() / Finale.PAD_OUT_MS).coerceIn(0f, 1f)
            if (arrive > 0f) {
                g.save()
                g.translate((w - pad.width(f.seats.size, false) * PAD_SCALE) / 2f,
                    top + (1f - arrive) * (768f - top) + sink * sink * (768f - top + 20f))
                g.scale(PAD_SCALE, PAD_SCALE)
                pad.paint(g, f, copy, seatPhoto(f), 0f, 0f, age, false)
                g.restore()
            }
        }
        if (age >= Finale.PAD_OUT) podium.paint(g, f, copy, seatPhoto(f), seatSticker(f), w, age, pixels)
    }

    private fun details(g: Canvas, f: Finale, copy: FinaleCopy, w: Float) {
        val n = f.seats.size
        val gap = 24f
        val total = pad.width(n, true) + gap + pad.statsWidth(n)
        val k = min(1.05f, (w - 40f) / total)
        g.save()
        g.translate((w - total * k) / 2f, (DETAILS_BOTTOM - pad.height * k) / 2f)
        g.scale(k, k)
        pad.paint(g, f, copy, seatPhoto(f), 0f, 0f, Finale.LENGTH, true)
        pad.stats(g, f, copy, seatPhoto(f), pad.width(n, true) + gap, 0f)
        g.restore()
    }

    private companion object {
        const val DIM_MS = 500f
        const val LEAN_MS = 1800f
        const val MENU_SHADE = 0xD20C0608.toInt()
        /** The reveal fills the height: nothing else is on screen. */
        const val PAD_SCALE = 1.18f
        /** The window's Back button starts here. */
        const val DETAILS_BOTTOM = 654f
    }
}
