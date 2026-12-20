package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.sin

/**
 * The results at rest and their arrival: one column per player, a big die with the place as pips and the
 * portrait on top, then a card with name, points, title medallion, title and reason. Podium order 2–1–3–4.
 */
internal class TvPodium(private val faces: TvFace, private val snow: TvSnow) : TvPaper() {
    private val dice = TvDice(TvLight.ROOM)
    private val pose = TvPose()
    private val stills = arrayOfNulls<Still>(4)

    /** A die at rest is painted once, pixel for pixel; snow, cards and titles move around it for seconds. */
    private class Still(val rank: Int, val x: Float, val pixels: Float, val image: Bitmap, val left: Float, val top: Float)

    fun clear() = stills.fill(null)

    fun slots(n: Int) = when (n) { 1 -> intArrayOf(0); 2 -> intArrayOf(1, 0); 3 -> intArrayOf(1, 0, 2); else -> intArrayOf(1, 0, 2, 3) }
    private fun column(n: Int, w: Float) = minOf(300f, (w - 110f) / n)
    private fun size(rank: Int) = when (rank) { 1 -> 120f; 2 -> 100f; 3 -> 90f; else -> 82f }
    private fun photoSize(rank: Int) = when (rank) { 1 -> 74f; 2 -> 64f; 3 -> 58f; else -> 54f }

    fun paint(g: Canvas, f: Finale, copy: FinaleCopy, photo: (Int) -> Bitmap?, sticker: (Int) -> String?,
              w: Float, age: Long, pixels: Float) {
        val n = f.seats.size
        val col = column(n, w)
        val left = (w - n * col) / 2f
        val slots = slots(n)
        val title = phase(age, Finale.HEADLINE, 400L)
        if (title > 0f) {
            text(g, copy.final, w / 2f, 46f, 20f, alpha(0xFFEFC489, title), w - 80f)
            val winners = f.order.filter { f.ranks[it] == 1 }
            val k = ease(phase(age, Finale.WIN, 420L))
            val line = copy.headline(f.seats.map { it.name }, winners)
            if (k > 0f) text(g, line, w / 2f, 98f + (1f - k) * 10f, fit(line, 44f, w - 80f), alpha(0xFFFFDC9D, k), w - 80f, 2.2f)
        }
        for ((slot, index) in slots.withIndex()) die(g, f, f.order[index], left + col * (slot + .5f), age, pixels, photo, sticker, slot)
        for ((slot, index) in slots.withIndex()) card(g, f, copy, f.order[index], index, left + col * slot + 10f, col - 20f, age, pixels)
        ribbons(g, f, copy, slots, left, col, age)
    }

    private fun die(g: Canvas, f: Finale, seat: Int, x: Float, age: Long, pixels: Float, photo: (Int) -> Bitmap?,
                    sticker: (Int) -> String?, slot: Int) {
        val land = f.landing(seat)
        val start = land - Finale.FALL
        if (age < start) return
        val rank = f.ranks[seat]
        val side = size(rank)
        // Winners face the room, also in a tie; the others turn away from the middle.
        pose.face = rank.coerceIn(1, 6)
        pose.size = side
        pose.x = x
        pose.stand(TILT, if (rank == 1) 0f else if (slot == 0) -HEADING else HEADING)
        // Every die stands on one line, whatever its size and turn.
        val restY = BASE - side * dice.reach(pose, below = true)
        val top = restY - side * dice.reach(pose, below = false)
        val winner = rank == 1
        if (winner) glow(g, x, restY - 6f, side * 1.85f, 0xFFFFC84E, .95f * ease(phase(age, land, 520L)))
        val falling = ((age - start).toFloat() / Finale.FALL).coerceIn(0f, 1f)
        val bounce = phase(age, land, 240L)
        pose.y = restY
        pose.lift = (1f - falling * falling) * (restY + side + 40f) + sin(bounce * PI.toFloat()) * side * .09f * (1f - bounce)
        if (bounce < 1f) {
            val spin = 1f - ease(falling)
            pose.pitch += spin * 6.283f
            pose.yaw += spin * .9f
            pose.turn += spin * 1.2f
            dice.stand(g, pose, BASE, pixels, fine = false)
        } else still(g, slot, pixels)
        if (winner) snow.sparks(g, x, restY - side * .55f, age - land)
        val pop = phase(age, land, 300L)
        if (pop <= 0f) return
        val s = f.seats[seat]
        val size = photoSize(rank) * (if (pop < 1f) (sin(pop * PI.toFloat() * .5f) * 1.12f - .12f * pop) else 1f)
        val py = top - 13f - photoSize(rank) / 2f
        faces.portrait(g, x, py, size, s.name, s.color, photo(seat), s.bot, gold = winner)
        if (pop >= 1f) faces.sticker(g, sticker(seat), x + size * .46f, py + size * .42f, size * .42f, pixels)
    }

    private fun still(g: Canvas, slot: Int, pixels: Float) {
        val known = stills[slot]?.takeIf { it.rank == pose.face && it.x == pose.x && it.pixels == pixels }
        val still = known ?: run {
            val side = pose.size
            val left = floor((pose.x - side) * pixels)
            val top = floor((pose.y - side) * pixels)
            val image = Bitmap.createBitmap(ceil(2f * side * pixels).toInt() + 1,
                ceil((BASE + side * .2f) * pixels - top).toInt() + 1, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(image)
            canvas.translate(-left, -top)
            canvas.scale(pixels, pixels)
            pose.lift = 0f
            dice.stand(canvas, pose, BASE, pixels, fine = true)
            Still(pose.face, pose.x, pixels, image, left, top).also { stills[slot] = it }
        }
        g.save()
        g.scale(1f / pixels, 1f / pixels)
        g.drawBitmap(still.image, still.left, still.top, null)
        g.restore()
    }

    private fun card(g: Canvas, f: Finale, copy: FinaleCopy, seat: Int, index: Int, x: Float, cw: Float, age: Long, pixels: Float) {
        val rise = ease(phase(age, Finale.CARDS + Finale.CARD_STEP * index, 380L))
        if (rise <= 0f) return
        val y = CARD_TOP + (1f - rise) * 46f
        val s = f.seats[seat]
        val winner = f.ranks[seat] == 1
        val hue = 0xFF000000 + (s.color.toLong() and 0xFFFFFF)
        drop(g, x, y, cw, CARD_H, 14f, rise)
        rounded(g, x, y, cw, CARD_H, 14f, v(y, CARD_H, alpha(0xF7411A24, rise), alpha(0xF72A0F17, rise)))
        g.save()
        g.clipRect(x, y, x + cw, y + 7f)
        rounded(g, x, y, cw, 20f, 14f, c(alpha(hue, rise)))
        g.restore()
        rounded(g, x, y, cw, CARD_H, 14f, l(alpha(if (winner) 0xFFFFD36B else 0xE6D9A16A, rise), if (winner) 2.6f else 1.6f))
        text(g, s.name, x + cw / 2f, y + 40f, fit(s.name, 22f, cw - 26f), alpha(0xFFFFF4E0, rise), cw - 26f)
        text(g, copy.points(f.cards[seat].total), x + cw / 2f, y + 86f, 36f, alpha(0xFFFFCC5D, rise), cw - 26f, 1.8f)
        g.drawRect(x + 22f, y + 101f, x + cw - 22f, y + 102.2f, c(alpha(0x66DBAC52, rise)))
        val award = f.awards[seat]
        val stamp = phase(age, Finale.TITLES + Finale.TITLE_STEP * index, 260L)
        if (stamp > 0f) {
            val k = ease(stamp)
            g.save()
            g.translate(x + cw / 2f, y + 140f)
            g.rotate(-14f * (1f - k))
            g.scale(1.8f - .8f * k, 1.8f - .8f * k)
            faces.medal(g, award.title.id, 0f, 0f, 50f, pixels)
            g.restore()
        }
        val words = phase(age, Finale.TITLES + Finale.TITLE_STEP * index + 120L, 260L)
        if (words > 0f) {
            val name = copy.title(award.title)
            val reason = copy.reason(award, f.seats.size == 1)
            text(g, name, x + cw / 2f, y + 189f, fit(name, 20f, cw - 22f), alpha(0xFFFFE6B0, words), cw - 22f)
            text(g, reason, x + cw / 2f, y + 212f, fit(reason, 17f, cw - 22f), alpha(0xE6F4E6D0, words), cw - 22f, 1f)
        }
    }

    /** A red prize ribbon on the top edge of each card that entered this TV's top ten; larger for first place. */
    private fun ribbons(g: Canvas, f: Finale, copy: FinaleCopy, slots: IntArray, left: Float, col: Float, age: Long) {
        var k = 0
        for (index in f.order.indices) {
            val seat = f.order[index]
            val place = f.records[seat] ?: continue
            val slot = slots.indexOf(index)
            val t = phase(age, Finale.RECORD + 160L * k++, 260L)
            if (t <= 0f) continue
            val top = place == 1
            val label = copy.place(place)
            val h = if (top) 30f else 24f
            letters.textSize = if (top) 17f else 14f
            val w = minOf(col - 34f, letters.measureText(label) + 40f)
            val cx = left + col * (slot + .5f)
            val cy = CARD_TOP
            val e = ease(t)
            g.save()
            g.translate(cx, cy)
            g.scale(.6f + .4f * e, .6f + .4f * e)
            for (side in intArrayOf(-1, 1)) {
                val ex = side * (w / 2f - 4f)
                path.rewind()
                path.moveTo(ex, -h / 2f + 6f); path.lineTo(ex + side * 18f, -h / 2f + 6f)
                path.lineTo(ex + side * 11f, h / 2f * .2f + 6f); path.lineTo(ex + side * 18f, h / 2f + 6f)
                path.lineTo(ex, h / 2f + 6f); path.close()
                g.drawPath(path, c(alpha(0xFF7A1410, e)))
            }
            rounded(g, -w / 2f, -h / 2f, w, h, 4f, v(-h / 2f, h, alpha(0xFFD8452F, e), alpha(0xFFA8241B, e), alpha(0xFF86170F, e)))
            rounded(g, -w / 2f + 2.5f, -h / 2f + 2.5f, w - 5f, h - 5f, 3f, l(alpha(0xCCFFD989, e), 1.1f))
            text(g, label, 0f, h * .22f, if (top) 17f else 14f, alpha(0xFFFFEFC0, e), w - 16f, 1.2f)
            g.restore()
        }
    }

    companion object {
        const val BASE = 382f
        const val CARD_TOP = 410f
        const val CARD_H = 226f
        /** The camera looks at the standing dice from a little above, so their tops show. */
        private const val TILT = .32f
        private const val HEADING = .42f
    }
}
