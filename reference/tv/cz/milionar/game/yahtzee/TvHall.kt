package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import cz.milionar.game.yahtzee.logic.Hall
import cz.milionar.game.yahtzee.logic.Profile
import cz.milionar.game.yahtzee.logic.Title

/**
 * This TV's records: the top ten on scorepad paper, or the focused player's profile beside the XML list.
 * Geometry follows the window's 1920 × 1080 grid (÷ 1.40625) so the focusable rows sit on the paper's edge.
 */
internal class TvHall(private val faces: TvFace) : TvPaper() {
    fun paint(g: Canvas, hall: Hall, copy: FinaleCopy, photo: (String) -> Bitmap?, w: Float, tab: Int, focused: Profile?, pixels: Float) {
        val left = 68.3f
        val right = w - 68.3f
        drop(g, left, 38.4f, right - left, 691.2f, 24f)
        rounded(g, left, 38.4f, right - left, 691.2f, 24f, c(0xF3311320))
        rounded(g, left, 38.4f, right - left, 691.2f, 24f, l(0xECD9A16A, 1.4f))
        write(g, copy.records, left + 31f, 92f, 34f, 0xFFFFD998, 300f, Paint.Align.LEFT, 1.6f)
        if (tab == 0) top(g, hall, copy, photo, left + 31f, right - 31f, pixels)
        else profile(g, copy, photo, if (focused == null) left + 31f else 577.4f, right - 31f, focused, pixels)
    }

    private fun top(g: Canvas, hall: Hall, copy: FinaleCopy, photo: (String) -> Bitmap?, l: Float, r: Float, pixels: Float) {
        val top = 125f
        val head = 40f
        val row = 53f
        paper(g, l, top, r - l, head + 10 * row + 12f, head)
        write(g, copy.recordScope, l + 24f, top + 27f, 18f, 0xFFFFE6B0, r - l - 48f, Paint.Align.LEFT, 1.2f)
        if (hall.records.isEmpty()) return empty(g, copy.recordsEmpty, (l + r) / 2f, top + head + 5 * row, r - l - 80f, pixels)
        for ((i, record) in hall.records.withIndex()) {
            val y = top + head + 6f + i * row
            val mid = y + row / 2f
            if (i > 0) g.drawRect(l + 10f, y, r - 10f, y + 1f, c(0x2A6B4524))
            place(g, i + 1, l + 44f, mid)
            val name = if (record.id == LOCAL) copy.tvPlayer else hall.name(record)
            faces.portrait(g, l + 98f, mid, 36f, name, record.color, photo(record.id), false)
            letters.textSize = 21f
            write(g, name, l + 132f, mid + 7.5f, 21f, 0xFF3B1C10, r - l - 520f, Paint.Align.LEFT)
            val sticker = hall.sticker(record.id)?.id
            if (sticker != null) {
                val shown = minOf(letters.measureText(name), r - l - 520f)
                faces.sticker(g, sticker, l + 132f + shown + 20f, mid, 26f, pixels)
            }
            write(g, copy.points(record.score), r - 230f, mid + 8f, 24f, 0xFF9A2416, 160f, Paint.Align.RIGHT)
            write(g, copy.date(record.at), r - 26f, mid + 6.5f, 17f, 0xFF6B4524, 180f, Paint.Align.RIGHT)
        }
    }

    /** Gold, silver and bronze plates for the podium places, cream for the rest. */
    private fun place(g: Canvas, place: Int, x: Float, y: Float) {
        val face = when (place) { 1 -> 0xFFFFCF57; 2 -> 0xFFE3E4E6; 3 -> 0xFFE0A066; else -> 0xFFF4E3BE }
        g.drawCircle(x, y + 1.5f, 16.5f, c(0x553B170B))
        g.drawCircle(x, y, 16f, c(0xFF3B170B))
        g.drawCircle(x, y, 14.5f, c(face))
        text(g, place.toString(), x, y + 6.5f, 18f, 0xFF3B170B, 30f, 0f)
    }

    /** An empty page: the champion's medal above one sentence. */
    private fun empty(g: Canvas, sentence: String, x: Float, y: Float, w: Float, pixels: Float) {
        faces.medal(g, Title.UPPER.id, x, y - 62f, 96f, pixels)
        text(g, sentence, x, y + 38f, fit(sentence, 23f, w), 0xFF5A2410, w, 0f)
    }

    private fun profile(g: Canvas, copy: FinaleCopy, photo: (String) -> Bitmap?, l: Float, r: Float, p: Profile?, pixels: Float) {
        val top = 125f
        val h = 579f
        sheet(g, l, top, r - l, h)
        if (p == null) return empty(g, copy.playersEmpty, (l + r) / 2f, top + h / 2f, r - l - 60f, pixels)
        faces.portrait(g, l + 72f, top + 70f, 88f, p.name, p.color, photo(p.id), false)
        write(g, p.name, l + 136f, top + 64f, 31f, 0xFF3B1C10, r - l - 160f, Paint.Align.LEFT)
        val sticker = p.sticker
        if (sticker != null) {
            faces.sticker(g, sticker.id, l + 152f, top + 96f, 30f, pixels)
            write(g, copy.sticker + ": " + copy.title(sticker), l + 176f, top + 102.5f, 18f, 0xFF6B4524, r - l - 200f, Paint.Align.LEFT)
        }
        val tiles = listOf(copy.games to p.games.toString(), copy.top to p.best.toString(),
            copy.average to p.average.toString(), copy.luckLabel to copy.luck(p.luckPermille))
        val tw = (r - l - 60f - 3 * 12f) / 4f
        for ((i, tile) in tiles.withIndex()) {
            val x = l + 30f + i * (tw + 12f)
            rounded(g, x, top + 140f, tw, 86f, 10f, c(0x1F8C5A22))
            rounded(g, x, top + 140f, tw, 86f, 10f, l(0x668C5A22, 1.2f))
            text(g, tile.first, x + tw / 2f, top + 166f, 15f, 0xFF6B4524, tw - 12f, 0f)
            text(g, tile.second, x + tw / 2f, top + 208f, 30f, 0xFF1B2D57, tw - 12f, 0f)
        }
        write(g, copy.titles, l + 30f, top + 272f, 19f, 0xFF8C5A22, r - l - 60f, Paint.Align.LEFT)
        g.drawRect(l + 30f, top + 282f, r - 30f, top + 283.4f, c(0xFFDBAC52))
        val cw = (r - l - 60f - 24f) / 2f
        for ((i, title) in Title.entries.withIndex()) {
            val x = l + 30f + (i % 2) * (cw + 24f)
            val y = top + 296f + (i / 2) * 68f
            val count = p.titles[title] ?: 0
            val dim = if (count > 0) 1f else .38f
            if (count > 0) faces.medal(g, title.id, x + 26f, y + 30f, 46f, pixels) else faces.blank(g, title.id, x + 26f, y + 30f, 46f, pixels)
            write(g, copy.title(title), x + 60f, y + 37f, 18f, alpha(0xFF3B1C10, dim), cw - 120f, Paint.Align.LEFT)
            write(g, "×$count", x + cw - 6f, y + 38f, 22f, alpha(0xFF9A2416, dim), 60f, Paint.Align.RIGHT)
        }
    }

    companion object {
        const val LOCAL = "_yahtzee_tv"
    }
}
