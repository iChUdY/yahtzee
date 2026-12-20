package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RadialGradient
import cz.milionar.game.yahtzee.logic.ScoreCard

/** Left, centre and right aligned engraving on the artboard, easing and a soft radial light. */
internal open class TvPaper : TvInk() {
    protected fun write(g: Canvas, value: String, x: Float, y: Float, size: Float, color: Long, maxW: Float, align: Paint.Align, shadow: Float = 0f) {
        letters.textAlign = align
        text(g, value, x, y, size, color, maxW, shadow)
        letters.textAlign = Paint.Align.CENTER
    }

    /** The size at which [value] fits [maxW]; a long text shrinks to [least] of [size] before it is cut. */
    protected fun fit(value: String, size: Float, maxW: Float, least: Float = .76f): Float {
        letters.textSize = size
        return size * (maxW / letters.measureText(value).coerceAtLeast(1f)).coerceIn(least, 1f)
    }

    protected fun ease(t: Float) = 1f - (1f - t) * (1f - t) * (1f - t)
    protected fun phase(age: Long, at: Long, ms: Long) = ((age - at).toFloat() / ms).coerceIn(0f, 1f)
    protected fun alpha(color: Long, a: Float) = (((color ushr 24) * a.coerceIn(0f, 1f)).toLong() shl 24) or (color and 0xFFFFFF)

    protected fun glow(g: Canvas, x: Float, y: Float, r: Float, color: Long, a: Float) {
        if (a <= 0f || r <= 0f) return
        fill.color = -1
        // A quadratic falloff: no ring where one colour stop meets the next.
        fill.shader = RadialGradient(x, y, r, IntArray(GLOW) { i -> alpha(color, a * (1f - i / (GLOW - 1f)).let { it * it }).toInt() }, null, clamp)
        g.drawCircle(x, y, r, fill)
        fill.shader = null
    }

    /** The cream scorepad paper with its navy header band and gold rule. */
    protected fun paper(g: Canvas, left: Float, top: Float, w: Float, h: Float, head: Float) {
        drop(g, left, top, w, h, 12f)
        print(g, left, top, w, h, head)
    }

    /** The printed face of [paper] without its shadow. */
    protected fun print(g: Canvas, left: Float, top: Float, w: Float, h: Float, head: Float) {
        cream(g, left, top, w, h)
        g.save()
        g.clipRect(left, top, left + w, top + head)
        rounded(g, left, top, w, head + 24f, 12f, v(top, head, 0xFF0E2A52, 0xFF1F3E6B, 0xFF122243))
        g.restore()
        g.drawRect(left, top + head - 2f, left + w, top + head + 1f, c(0xFFDBAC52))
        rounded(g, left, top, w, h, 12f, l(0xFF9C6B37, 1.6f))
    }

    /** Plain cream paper without the header band. */
    protected fun sheet(g: Canvas, left: Float, top: Float, w: Float, h: Float) {
        drop(g, left, top, w, h, 12f)
        cream(g, left, top, w, h)
    }

    private fun cream(g: Canvas, left: Float, top: Float, w: Float, h: Float) {
        rounded(g, left, top, w, h, 12f, v(top, h, 0xFFFFF8E4, 0xFFF9EACA, 0xFFF2DDB0))
        rounded(g, left, top, w, h, 12f, l(0xFF9C6B37, 1.6f))
    }

    /** A soft shadow of thin outlines: it paints only around the shape, so a weak TV does not fill it twice. */
    protected fun drop(g: Canvas, x: Float, y: Float, w: Float, h: Float, r: Float, a: Float = 1f) {
        for (i in -4..5) {
            val d = i * 1.6f
            val k = (5 - i) / 9f
            rounded(g, x - d, y + 6f - d, w + 2 * d, h + 2 * d, r + d, l(alpha(0x78000000, a * k * k), 1.9f))
        }
    }

    private companion object {
        const val GLOW = 9
    }
}

/**
 * The printed scorepad: one column per seat, written in row by row, bonuses stamped, totals counted
 * up, then the columns slide into rank order. Details draw it complete beside the match statistics.
 */
internal class TvPad(private val ledger: TvLedger, private val faces: TvFace) : TvPaper() {
    private class Row(val kind: Int, val category: Int = -1, val height: Float = ROW)

    private val rows = buildList {
        for (c in 0..5) add(Row(CATEGORY, c))
        add(Row(UPPER, height = 28f)); add(Row(BONUS, height = 31f))
        for (c in Finale.LOWER_ROWS) add(Row(CATEGORY, c))
        add(Row(EXTRA, height = 31f)); add(Row(TOTAL, height = 38f))
    }

    fun label(details: Boolean) = if (details) 214f else 232f
    fun column(n: Int, details: Boolean) = if (details) when (n) { 1 -> 150f; 2 -> 128f; 3 -> 110f; else -> 100f }
        else when (n) { 1 -> 176f; 2 -> 156f; 3 -> 136f; else -> 124f }
    fun width(n: Int, details: Boolean) = label(details) + n * column(n, details) + 22f
    val height = HEAD + 8f + rows.sumOf { it.height.toDouble() }.toFloat() + 12f
    fun statsWidth(n: Int) = STATS_LABEL + n * column(n, true) + 22f
    private val statsRow = (height - HEAD - 20f) / STATS

    /** [age] runs the reveal; a resting or [details] pad passes [Finale.LENGTH]. */
    fun paint(g: Canvas, f: Finale, copy: FinaleCopy, photo: (Int) -> Bitmap?, left: Float, top: Float, age: Long,
              details: Boolean) {
        val n = f.seats.size
        val col = column(n, details)
        val label = label(details)
        val w = width(n, details)
        paper(g, left, top, w, height, HEAD)
        margin(g, left, top, w, label)
        write(g, copy.final, left + 20f, top + HEAD / 2f + 8f, 21f, 0xFFFFE6B0, label - 22f, Paint.Align.LEFT, 1.4f)
        val reorder = if (details) 1f else ease(phase(age, Finale.REORDER, Finale.REORDER_MS))
        rules(g, left, top, w)
        lines(top) { _, row, mid -> name(g, row, copy, left, mid, label) }
        val badge = if (details) 1f else ease(phase(age, Finale.REORDER + 260L, 300L))
        // The better columns pass above the others, each on its own strip of the printed paper.
        for (place in n - 1 downTo 0) {
            val seat = f.order[place]
            val x = left + 10f + label + col * (seat + (place - seat) * reorder) + col / 2f
            if (reorder > 0f && reorder < 1f) {
                for (i in 1..5) {
                    val shade = c(alpha(0x3C3B170B, 4f * reorder * (1f - reorder) * (6 - i) / 5f))
                    g.drawRect(x - col / 2f - i, top, x - col / 2f - i + 1f, top + height, shade)
                    g.drawRect(x + col / 2f + i - 1f, top, x + col / 2f + i, top + height, shade)
                }
                g.save()
                g.clipRect(x - col / 2f, top, x + col / 2f, top + height)
                print(g, left, top, w, height, HEAD)
                rules(g, left, top, w)
                g.restore()
            }
            head(g, f, seat, photo(seat), x, top, col, badge)
            lines(top) { index, row, mid -> cell(g, row, f.cards[seat], x, mid, if (details) Finale.LENGTH else age, revealAt(index), col) }
        }
    }

    private inline fun lines(top: Float, draw: (index: Int, row: Row, mid: Float) -> Unit) {
        var y = top + HEAD + 8f
        for ((index, row) in rows.withIndex()) {
            draw(index, row, y + row.height / 2f)
            y += row.height
        }
    }

    private fun rules(g: Canvas, left: Float, top: Float, w: Float) = lines(top) { index, row, mid ->
        val y = mid - row.height / 2f
        if (index > 0) g.drawRect(left + 8f, y, left + w - 8f, y + if (row.kind == CATEGORY) 1f else 1.6f,
            c(if (row.kind == CATEGORY) 0x2A6B4524 else 0x666B4524))
    }

    /** The match statistics beside the details pad, columns in rank order. */
    fun stats(g: Canvas, f: Finale, copy: FinaleCopy, photo: (Int) -> Bitmap?, left: Float, top: Float) {
        val n = f.seats.size
        val col = column(n, true)
        val w = statsWidth(n)
        paper(g, left, top, w, height, HEAD)
        margin(g, left, top, w, STATS_LABEL)
        write(g, copy.details, left + 20f, top + HEAD / 2f + 8f, 21f, 0xFFFFE6B0, STATS_LABEL - 22f, Paint.Align.LEFT, 1.4f)
        val xs = FloatArray(n) { seat -> left + 10f + STATS_LABEL + col * f.order.indexOf(seat) + col / 2f }
        for (seat in 0 until n) head(g, f, seat, photo(seat), xs[seat], top, col, 1f)
        var y = top + HEAD + 8f
        for ((i, title) in copy.stats.withIndex()) {
            val mid = y + statsRow / 2f
            if (i > 0) g.drawRect(left + 8f, y, left + w - 8f, y + 1f, c(0x2A6B4524))
            write(g, title, left + 20f, mid + 7f, fit(title, 20f, STATS_LABEL - 18f), 0xFF3B1C10, STATS_LABEL - 18f, Paint.Align.LEFT)
            for (seat in 0 until n) {
                val s = f.stats[seat]
                val value = when (i) {
                    0 -> s.rolls.toString()
                    1 -> copy.decimal(s.rollsPerTurn)
                    2 -> f.yahtzees(seat).toString()
                    3 -> s.zeros.toString()
                    4 -> s.bestTurn.toString()
                    5 -> s.firstRoll.toString()
                    else -> copy.luck(s.luckPermille)
                }
                text(g, value, xs[seat], mid + 9f, fit(value, 25f, col - 8f), 0xFF1B2D57, col - 8f, 0f)
            }
            y += statsRow
        }
    }

    /** The tinted label column of the printed pad, flush with the paper's edge. */
    private fun margin(g: Canvas, left: Float, top: Float, w: Float, label: Float) {
        g.save()
        g.clipRect(left, top + HEAD + 1f, left + 9f + label, top + height)
        rounded(g, left, top, w, height, 12f, c(0x14A0642A))
        g.restore()
    }

    /** The column's head: portrait with the place badge and the name under it. */
    private fun head(g: Canvas, f: Finale, seat: Int, photo: Bitmap?, x: Float, top: Float, col: Float, badge: Float) {
        val s = f.seats[seat]
        faces.portrait(g, x, top + 25f, 29f, s.name, s.color, photo, s.bot)
        val name = short(f, seat, col - 10f)
        text(g, name, x, top + HEAD - 9f, fit(name, 15f, col - 10f), 0xFFFFF4E0, col - 10f, 1f)
        if (badge <= 0f) return
        val r = 9f * badge
        g.drawCircle(x - 17f, top + 14f, r + 1.5f, c(0xFF3B170B))
        g.drawCircle(x - 17f, top + 14f, r, c(if (f.ranks[seat] == 1) 0xFFFFCF57 else 0xFFE8D7B4))
        text(g, f.ranks[seat].toString(), x - 17f, top + 14f + 4.2f * badge, 12f * badge, 0xFF3B170B, 20f, 0f)
    }

    /** The full name when the column takes it, otherwise the first one, unless two players share it. */
    private fun short(f: Finale, seat: Int, max: Float): String {
        val full = f.seats[seat].name.trim()
        val first = full.substringBefore(' ')
        letters.textSize = 15f
        return if (letters.measureText(full) * .86f <= max || f.seats.count { it.name.trim().substringBefore(' ') == first } > 1) full else first
    }

    private fun name(g: Canvas, row: Row, copy: FinaleCopy, left: Float, mid: Float, label: Float) {
        val title = when (row.kind) {
            CATEGORY -> copy.table.categories[row.category]
            UPPER -> copy.table.upper
            BONUS -> copy.table.bonus
            EXTRA -> copy.table.extra
            else -> copy.table.total
        }
        if (row.kind == CATEGORY) {
            g.save()
            g.translate(left + 30f, mid)
            g.scale(.42f, .42f)
            ledger.plate(g, 0f, 0f, row.category)
            g.restore()
            write(g, title, left + 50f, mid + 5.5f, 15.5f, 0xFF3B1C10, label - 52f, Paint.Align.LEFT)
        } else write(g, title, left + 20f, mid + 6f, if (row.kind == TOTAL) 19f else 15.5f, 0xFF5A2410, label - 22f, Paint.Align.LEFT)
    }

    private fun revealAt(index: Int): Long = when {
        index < 6 -> Finale.UPPER + index * Finale.ROW
        index == 6 -> Finale.UPPER_SUM
        index == 7 -> Finale.BONUS
        index < 15 -> Finale.LOWER + (index - 8) * Finale.ROW
        index == 15 -> Finale.EXTRA
        else -> Finale.TOTAL
    }

    private fun cell(g: Canvas, row: Row, card: ScoreCard, x: Float, mid: Float, age: Long, at: Long, col: Float) {
        if (age < at) return
        when (row.kind) {
            CATEGORY -> {
                val k = ease(phase(age, at, 220L))
                val v = card.rows[row.category]
                g.save()
                g.translate(x, mid)
                g.scale(1.3f - .3f * k, 1.3f - .3f * k)
                text(g, v.toString(), 0f, 6.5f, 19f, alpha(if (v == 0) 0xFF7A8296 else 0xFF1B2D57, k), col - 10f, 0f)
                g.restore()
            }
            UPPER, TOTAL -> {
                val total = row.kind == TOTAL
                val k = ease(phase(age, at, if (total) Finale.TOTAL_MS else 300L))
                val value = ((if (total) card.total else card.upper) * k).toInt()
                text(g, value.toString(), x, mid + if (total) 8.5f else 6.5f, if (total) 25f else 19f, if (total) 0xFF9A2416 else 0xFF1B2D57, col - 10f, 0f)
            }
            BONUS, EXTRA -> {
                val value = if (row.kind == BONUS) card.upperBonus else card.yahtzeeBonus
                val k = phase(age, at, 260L)
                if (value <= 0) text(g, "–", x, mid + 6f, 19f, alpha(0xA06B4524, k), col, 0f)
                else stamp(g, "+$value", x, mid, k)
            }
        }
    }

    /** A rubber stamp in red ink: lands large and settles at a slight angle. */
    private fun stamp(g: Canvas, value: String, x: Float, y: Float, t: Float) {
        if (t <= 0f) return
        val k = ease(t)
        g.save()
        g.translate(x, y)
        g.rotate(-8f)
        g.scale(1.9f - .9f * k, 1.9f - .9f * k)
        val ink = alpha(0xE6C0392B, .25f + .75f * k)
        letters.textSize = 17f
        val w = letters.measureText(value) + 18f
        rounded(g, -w / 2f, -12.5f, w, 25f, 6f, l(ink, 2.2f))
        text(g, value, 0f, 6.2f, 17f, ink, w, 0f)
        g.restore()
    }

    companion object {
        const val HEAD = 70f
        const val ROW = 27f
        private const val STATS = 7
        const val STATS_LABEL = 226f
        private const val CATEGORY = 0
        private const val UPPER = 1
        private const val BONUS = 2
        private const val EXTRA = 3
        private const val TOTAL = 4
    }
}
