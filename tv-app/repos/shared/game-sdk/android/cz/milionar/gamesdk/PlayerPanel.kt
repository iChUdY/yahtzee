package cz.milionar.gamesdk

import android.graphics.*
import android.os.SystemClock
import android.text.TextPaint
import android.text.TextUtils
import kotlin.math.min
import kotlin.math.sin

/** Passive TV roster on a 668 x 700 canvas. Portrait shaders use a centred unit circle. */
class PlayerPanel(private val photo: (String) -> Paint?) {
    data class Member(val id: String, val name: String, val color: Int, val online: Boolean,
                      val admin: Boolean, val watching: Boolean)
    private data class Spot(val x: Float, val y: Float, val r: Float)
    private class Tile(val member: Member, val start: Spot, val end: Spot, val joining: Boolean,
                       val label: String, val initials: String, val font: Float) {
        val gradient = LinearGradient(0f,-end.r,0f,end.r,member.color,Color.rgb(
            Color.red(member.color)/2,Color.green(member.color)/2,Color.blue(member.color)/2),Shader.TileMode.CLAMP)
    }
    private val p = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.DEFAULT_BOLD
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val gray = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    private val crown = Path().apply {
        moveTo(-1f,-.58f); lineTo(-.43f,-.12f); lineTo(0f,-.92f)
        lineTo(.43f,-.12f); lineTo(1f,-.58f); lineTo(.77f,.65f); lineTo(-.77f,.65f); close()
    }
    private var members: List<Member>? = null
    private var tiles = emptyList<Tile>()
    private var leaving = emptyList<Tile>()
    private var since = 0L
    private var heading = ""
    private var capacity = ""
    private var invite = ""
    private var qr = false
    private var count = "0"

    fun hide() {
        members = null
        tiles = emptyList()
        leaving = emptyList()
    }

    /** Returns one cue request per group delta, silent on menu entry and reconnect. */
    fun update(next: List<Member>, motion: Boolean, title: String, seats: String, hint: String, hasQr: Boolean): Boolean {
        heading = title
        capacity = seats
        invite = hint
        qr = hasQr
        if (next == members) return false
        count = next.count { it.online }.toString()
        val previous = tiles.associateBy { it.member.id }
        val animate = motion && members != null
        val n = next.size
        val cols = when (n) { 0,1 -> 1; in 2..4 -> 2; in 5..9 -> 3; else -> 4 }
        val rows = (n+cols-1)/cols
        val diameter = when (n) { 0,1 -> 200; 2 -> 180; in 3..4 -> 150; in 5..9 -> 112; else -> 84 }
        val rowHeight = min(556f/rows.coerceAtLeast(1), diameter+94f)
        val cell = 632f/cols
        val font = when (cols) { 1 -> 42f; 2 -> 34f; 3 -> 28f; else -> 25f }
        p.textSize = font
        leaving = if (animate) tiles.filter { t -> next.none { it.id == t.member.id } } else emptyList()
        tiles = next.mapIndexed { i,m ->
            val row = i/cols
            val x = 334f+(i%cols-(min(cols,n-row*cols)-1)*.5f)*cell
            val y = 407f+(row-(rows-1)*.5f)*rowHeight-font*.62f
            val target = Spot(x,y,diameter*.5f)
            val old = previous[m.id]
            val initials = m.name.trim().split(Regex("\\s+")).take(2).joinToString("") {
                if (it.isBlank()) "" else it.substring(0,it.offsetByCodePoints(0,1))
            }.uppercase()
            Tile(m,old?.end ?: target,target,animate && old == null,
                TextUtils.ellipsize(m.name,p,cell-14f,TextUtils.TruncateAt.END).toString(),initials,font)
        }
        since = if (animate) SystemClock.uptimeMillis() else -1000L
        val joined = members != null && next.any { it.online && it.id !in previous }
        members = next
        return joined
    }

    private fun fill(color: Int): Paint {
        p.style = Paint.Style.FILL
        p.color = color
        return p
    }
    private fun pen(color: Int, width: Float): Paint = fill(color).apply {
        style = Paint.Style.STROKE
        strokeWidth = width
    }
    private fun text(c: Canvas, value: String, x: Float, y: Float, size: Float, color: Int = Color.WHITE) {
        p.textSize = size
        c.drawText(value,x,y,fill(color))
    }
    private fun group(c: Canvas,x: Float,y: Float,s: Float,color: Int) {
        c.drawCircle(x+9*s,y-5*s,6*s,fill(color))
        c.drawArc(x+1*s,y+2*s,x+20*s,y+20*s,180f,180f,true,p)
        c.drawCircle(x-5*s,y-7*s,8*s,p)
        c.drawArc(x-19*s,y+2*s,x+9*s,y+24*s,180f,180f,true,p)
    }

    fun draw(
        c: Canvas,
        accent: Int,
        party: Boolean,
        panel: Int = if (party) 0xe42b1240.toInt() else 0xe6091120.toInt(),
        border: Int = 0,
    ): Boolean {
        if (members == null) return false
        val t = ((SystemClock.uptimeMillis()-since)/320f).coerceIn(0f,1f)
        c.drawRoundRect(0f,0f,668f,700f,36f,36f,fill(panel))
        if (border != 0) c.drawRoundRect(1f,1f,667f,699f,36f,36f,pen(border,2f))
        group(c,55f,52f,1.12f,accent)
        p.textAlign = Paint.Align.LEFT
        text(c,heading,96f,66f,39f)
        text(c,capacity,96f,102f,26f,0xffded8ed.toInt())
        p.textAlign = Paint.Align.CENTER
        c.drawRoundRect(558f,26f,634f,84f,29f,29f,fill(accent))
        text(c,count,596f,67f,34f,if (Color.luminance(accent)>.36f) Color.BLACK else Color.WHITE)
        c.drawLine(32f,121f,636f,121f,pen(0x33ffffff,2f))
        if (t >= 1f) leaving = emptyList()
        if (tiles.isEmpty() && leaving.isEmpty()) {
            c.save()
            c.rotate(10f,334f,338f)
            c.drawRoundRect(277f,236f,391f,440f,21f,21f,pen(accent,10f))
            c.drawLine(318f,254f,350f,254f,pen(accent,7f))
            c.drawCircle(334f,418f,6f,fill(accent))
            group(c,334f,337f,1.6f,Color.WHITE)
            c.restore()
            text(c,invite,334f,531f,40f)
            if (qr) {
                c.drawLine(449f,341f,556f,341f,pen(accent,9f))
                c.drawLine(525f,310f,556f,341f,p)
                c.drawLine(525f,372f,556f,341f,p)
            }
        }
        for (tile in leaving) {
            val a = tile.end
            c.saveLayerAlpha(a.x-a.r-16,a.y-a.r-20,a.x+a.r+16,a.y+a.r+12,((1-t)*255).toInt())
            portrait(c,tile,a.x,a.y,a.r)
            c.restore()
        }
        val u = 1-(1-t)*(1-t)*(1-t)
        for (tile in tiles) {
            val a = tile.start
            val b = tile.end
            val x = a.x+(b.x-a.x)*u
            val y = a.y+(b.y-a.y)*u
            val r = a.r+(b.r-a.r)*u
            val pulse = if (tile.joining && t < 1f) sin(t*Math.PI).toFloat() else 0f
            if (pulse > 0) c.drawCircle(x,y,r+11,fill(Color.argb((65*pulse).toInt(),255,255,255)))
            portrait(c,tile,x,y,if (tile.joining) r*(.76f+.24f*u+.08f*pulse) else r)
            text(c,tile.label,x,y+r+tile.font+6f,tile.font,if (tile.member.online) Color.WHITE else Color.LTGRAY)
        }
        return t < 1f
    }

    private fun portrait(c: Canvas,tile: Tile,x: Float,y: Float,r: Float) {
        val m = tile.member
        c.save()
        c.translate(x,y)
        c.drawCircle(0f,0f,r,fill(if (m.online) m.color else Color.GRAY))
        val image = photo(m.id)
        if (image != null) {
            c.save()
            c.scale(r-5,r-5)
            if (!m.online) { image.colorFilter = gray; image.alpha = 145 }
            c.drawCircle(0f,0f,1f,image)
            if (!m.online) { image.colorFilter = null; image.alpha = 255 }
            c.restore()
        } else {
            fill(Color.DKGRAY)
            if (m.online) p.shader = tile.gradient
            c.drawCircle(0f,0f,r-5,p)
            p.shader = null
            if (tile.initials.isEmpty()) group(c,0f,0f,r/31,Color.WHITE)
            else {
                p.textSize = r*.67f
                val size = p.textSize * min(1f, 1.65f*r / p.measureText(tile.initials))
                text(c,tile.initials,0f,size*.34f,size)
            }
        }
        val d = r*.72f
        val s = r*.14f+6
        val dark = 0xff241934.toInt()
        c.drawCircle(d,d,s,fill(dark))
        if (m.online) c.drawCircle(d,d,s-4,fill(0xff53efa3.toInt()))
        else {
            c.drawArc(d-s*.6f,d-s*.6f,d+s*.6f,d+s*.6f,0f,280f,false,pen(Color.WHITE,3f))
            c.drawLine(d,d,d+s*.48f,d-s*.45f,p)
        }
        if (m.watching) {
            c.drawCircle(-d,d,s+2,fill(dark))
            c.drawOval(-d-s*.83f,d-s*.52f,-d+s*.83f,d+s*.52f,fill(Color.WHITE))
            c.drawCircle(-d,d,s*.34f,fill(dark))
        }
        if (m.admin) {
            c.translate(d,-d)
            c.scale(s*1.27f,s*1.27f)
            c.drawPath(crown,pen(dark,.34f))
            c.drawPath(crown,fill(0xffffd156.toInt()))
        }
        c.restore()
    }
}
