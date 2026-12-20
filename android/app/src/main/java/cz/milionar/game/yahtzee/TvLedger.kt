package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import kotlin.math.min

/** The right scorecard tracks the active colour; unused, legal and already inked are distinct. */
internal class TvLedger(private val faces: TvFace? = null) : TvInk() {
    private val player = intArrayOf(0xB92329,0x217434,0x193E90,0x6E2595,0xB95617,0x206975)
    private val field = RectF()
    private var last: TvState? = null
    private var lastLanguage = ""
    private var sheet: Bitmap? = null
    private var bins: Canvas? = null
    private val pipRows = arrayOf(
        intArrayOf(4), intArrayOf(0,8), intArrayOf(0,4,8), intArrayOf(0,2,6,8),
        intArrayOf(0,2,4,6,8), intArrayOf(0,2,3,5,6,8)
    )
    private val order = intArrayOf(0,1,2,3,4,5,6,7,8,9,10,12,11)

    fun clear() { last=null; sheet=null; bins=null }

    fun ledger(g: Canvas, state: TvState, labels: TvCopy, w: Float, y: Float, progress: Float) {
        val prior = last
        val seat = state.seats.getOrNull(state.active) ?: return
        val old = prior?.seats?.getOrNull(prior.active)
        val selected = state.focus.takeIf { it in 6..18 } ?: -1
        val changed = prior == null || old == null || prior.active != state.active ||
            prior.rollBonus != state.rollBonus || old.color != seat.color || !old.scores.contentEquals(seat.scores) ||
            old.total!=seat.total || old.bonus!=seat.bonus || old.joker!=seat.joker ||
            !prior.eligible.contentEquals(state.eligible) || lastLanguage != labels.lang ||
            (prior.focus.takeIf { it in 6..18 } ?: -1) != selected ||
            (prior.roll != null) != (state.roll != null)
        if (changed || sheet == null) {
            if (sheet == null) {
                val b=Bitmap.createBitmap(480,942,Bitmap.Config.ARGB_8888)
                sheet=b
                bins=Canvas(b).apply { scale(1.5f,1.5f) }
            }
            sheet!!.eraseColor(0)
            paintLedger(bins!!,state,seat,labels,selected)
            last=state
            lastLanguage=labels.lang
        }
        // Never stretch the square dice. The broad scene gets a little scenic breathing room.
        val sx = panelLeft(w)
        field.set(sx+progress*364f,y,sx+320f+progress*364f,y+628f)
        g.drawBitmap(sheet!!,null,field,bitmapPaint)
    }

    fun cell(slot: Int) = order[slot]+6
    fun cellX(slot: Int) = if (slot < 9) 72f+88f*(slot % 3) else 50f+73f*(slot-9)
    fun cellY(slot: Int) = when (slot) {
        in 0..2 -> 39f
        in 3..5 -> 125f
        in 6..8 -> 279f
        else -> 366f
    }

    private fun color(seat: TvSeat, index: Int): Long {
        val supplied=seat.color and 0xffffff
        return (if (supplied == 0) player[index % player.size] else supplied).toLong()
    }

    private fun paintLedger(g: Canvas, s: TvState, seat: TvSeat, labels: TvCopy, focus: Int) {
        val base = color(seat,s.active)
        rounded(g,1f,1f,317f,625f,9f,c(0x67271012))
        rounded(g,2f,2f,316f,623f,8f,gradient(0f,0f,263f,567f,0xC9140A10,0xA0000000+base,0xBC000000+base,0xAE130A06))
        rounded(g,3f,3f,314f,621f,7f,l(0xFFCC9343,1.6f))
        rounded(g,5f,5f,310f,617f,6f,l(0xE42D0F0B,1.5f))
        for (slot in 0..12) {
            val category = order[slot]
            val x = cellX(slot)
            val y = cellY(slot)
            val written=seat.scores.getOrElse(category){-1}
            val predicted=if (s.roll==null) s.eligible.getOrElse(category){-1} else -1
            badge(g,x,y,category,written,predicted,category+6==focus)
        }
        box(g,14f,184f,113f,52f,labels.bonus,if (seat.bonus>0 || seat.scores.take(6).all { it>=0 }) seat.bonus.toString() else "–")
        box(g,134f,184f,172f,52f,labels.upper,seat.upper.toString())
        box(g,58f,421f,204f,55f,labels.extra,(seat.joker/100).toString()+"   ·   "+seat.joker+if(s.rollBonus>0)"  +"+s.rollBonus else "")
        box(g,58f,491f,204f,54f,labels.lower,seat.lower.toString())
        rounded(g,13f,563f,294f,45f,5f,v(563f,45f,0xFF481E12,0xF0170B0B,0xF62A1610))
        rounded(g,13f,563f,294f,45f,5f,l(0xFFBE8945,1.45f))
        text(g,labels.total,123f,592f,20f,0xFFFFF3DF,180f)
        text(g,seat.total.toString(),254f,594f,29f,0xFFFFCC54,81f)
    }

    private fun badge(g: Canvas, x: Float, y: Float, index: Int, stored: Int, possible: Int, focus: Boolean) {
        val locked=stored >= 0
        val good=!locked && possible>0
        if (focus) {
            // Firm gold frame, separate from the original cream border of every scoring badge.
            rounded(g,x-34f,y-33f,68f,82f,8f,c(0xFF3B2117))
            rounded(g,x-34f,y-33f,68f,82f,8f,l(0xFFFFCF57,3.8f))
        }
        plate(g,x,y,index,good)
        if (locked) rounded(g,x-26f,y-26f,52f,52f,8f,c(0xB5120C0D))
        val value = when {
            locked -> stored.toString()
            possible >= 0 -> possible.toString()
            else -> "–"
        }
        text(g,value,x,y+if(good)48f else 45f,if(good)24f else 20f,if(locked)0xFFFFC447 else 0xFFFFF8E8,65f)
    }

    /** The cream scoring plate with its pips or symbol; [good] adds the keyline of a legal choice. */
    fun plate(g: Canvas, x: Float, y: Float, index: Int, good: Boolean = false) {
        rounded(g,x-27f,y-26f,54f,55f,8f,c(0xFF3B170B))
        rounded(g,x-26f,y-26f,52f,52f,8f,v(y-26f,52f,0xFFAE4C10,0xFFFFCB65,0xFFFFEEB5,0xFFDE8622))
        rounded(g,x-24f,y-24f,48f,48f,6f,v(y-24f,48f,0xFFE08020,0xFFFFD883,0xFFFFECBE,0xFFFFBE47))
        if (good) {
            // Put a dark keyline outside the bright cream edge, not a bloom or a new hue.
            rounded(g,x-26f,y-26f,52f,52f,8f,l(0xFF422319,6.6f))
            rounded(g,x-26f,y-26f,52f,52f,8f,l(0xFFFFF0D2,3.8f))
        } else rounded(g,x-26f,y-26f,52f,52f,8f,l(0xFFC38947,1.2f))
        if (index<6) {
            for(pip in pipRows[index]) {
                val a=x+(pip%3-1)*15f;val b=y+(pip/3-1)*15f
                g.drawCircle(a,b+1.15f,5.75f,c(0xAAFFF6D8))
                g.drawCircle(a,b,5.5f,c(0xFF39180B))
            }
        } else symbol(g,x,y,index,0xFF431F0E)
    }

    private fun symbol(g: Canvas, x: Float, y: Float, i: Int, dark: Long) {
        when(i) {
            8 -> {
                path.rewind()
                path.moveTo(x-20f,y+1f);path.lineTo(x,y-18f);path.lineTo(x+20f,y+1f)
                path.lineTo(x+15f,y+1f);path.lineTo(x+15f,y+17f);path.lineTo(x+5f,y+17f)
                path.lineTo(x+5f,y+4f);path.lineTo(x-5f,y+4f);path.lineTo(x-5f,y+17f)
                path.lineTo(x-15f,y+17f);path.lineTo(x-15f,y+1f);path.close()
                g.drawPath(path,c(dark))
            }
            9,10 -> {
                val r=if (i==9) 10f else 15f
                val p=l(dark,if(i==9)6f else 8f)
                g.drawLine(x-r,y+r,x+r,y-r,p)
                g.drawLine(x-.43f*r,y-r,x+r,y-r,p)
                g.drawLine(x+r,y+.43f*r,x+r,y-r,p)
            }
            else -> text(g,when(i) {6->"3×";7->"4×";11->"Y!";else->"?"},x,y+10f,if (i==12) 36f else 28f,dark,48f,0f)
        }
    }

    private fun box(g: Canvas, x: Float, y: Float, w: Float, h: Float, title: String, value: String) {
        rounded(g,x,y,w,h,4f,v(y,h,0xE50D080C,0xC1281418,0xC83C1D1A))
        rounded(g,x,y,w,h,4f,l(0xE4CDA266,1.2f))
        text(g,title,x+w/2,y+19f,16f,0xFFFFF7E5,w-7f)
        text(g,value,x+w/2,y+h-7f,21f,0xFFFFCA54,w-8f)
    }

    fun header(g: Canvas, s: TvState, labels: TvCopy, w: Float, flash: Float, delta: TvAward?, pixels: Float) {
        val pause=s.focus==19
        g.drawRect(0f,0f,w,91f,v(0f,91f,0xF10B284E,0xEB254470,0xFC131F3D))
        g.drawRect(0f,90f,w,93f,c(0xFFDBAC52))
        rounded(g,12f,7f,87f,76f,6f,v(7f,76f,0xFF62686E,0xFF171819,0xFF080B0D))
        rounded(g,12f,7f,87f,76f,6f,l(if(pause)0xFFFFD061 else 0xFF969C9B,if(pause)4f else 1.4f))
        for(i in 0..1)rounded(g,38f+i*22f,16f,13f,34f,2f,v(16f,34f,0xFFF9F7EF,0xFFA6A19B))
        text(g,labels.pause,55f,73f,17f,0xFFEBECEA,80f)
        val n=s.seats.size.coerceAtLeast(1)
        val step=min(235f,(w-128f)/n)
        if (flash>0f && delta!=null) {
            val width=min(460f,w-12f-n*step-124f)
            val mid=110f+width/2
            text(g,labels.categories[delta.category],mid,32f,21f,0xFFFFF3DF,width)
            text(g,delta.increment,mid,70f,26f+flash*4f,0xFFFFCC54,width)
        }
        val slot=step-6f
        val avatarSize=min(66f,step*.29f)
        for ((i,seat) in s.seats.withIndex()) {
            val active = s.active==i
            val x = w - 12f - (n-i)*step
            val ch = color(seat,i)
            if (active) rounded(g,x-5f,2f,slot+10f,86f,11f,c(0xCCF8BC42))
            rounded(g,x,6f,slot,78f,7f,v(6f,78f,0xFF000000+ch,0xFF000000+ch,0xFF09090A))
            rounded(g,x,6f,slot,78f,7f,l(if(active)0xFFFFEDAA else 0xFF928472,if (active)3f else 1.5f))
            rounded(g,x+3f,9f,slot-6f,29f,5f,c(0x24FFFFFF))
            val ay=45f-avatarSize/2f
            val avatar=seat.avatar
            field.set(x+7f,ay,x+7f+avatarSize,ay+avatarSize)
            if(avatar!=null && !avatar.isRecycled)g.drawBitmap(avatar,null,field,bitmapPaint)
            else {
                rounded(g,x+7f,ay,avatarSize,avatarSize,4f,c(0x8FC8D6E4))
                val ax=x+7f+avatarSize/2f
                if(seat.bot) {
                    rounded(g,ax-avatarSize*.36f,ay+avatarSize*.27f,avatarSize*.72f,avatarSize*.52f,6f,c(0xFFF3EFDF))
                    g.drawLine(ax,ay+avatarSize*.16f,ax,ay+avatarSize*.35f,l(0xFFF9EDBA,3f))
                    for(j in -1..1 step 2)g.drawCircle(ax+j*avatarSize*.15f,45f,avatarSize*.067f,c(0xFF384A60))
                } else {
                    g.drawCircle(ax,ay+avatarSize*.34f,.204f*avatarSize,c(0xFFE9EFF2))
                    g.drawOval(ax-avatarSize*.37f,ay+avatarSize*.56f,ax+avatarSize*.37f,ay+avatarSize*.92f,c(0xFFE9EFF2))
                }
            }
            // On the picture's corner, inside the plaque's frame.
            faces?.sticker(g,seat.sticker,x-4f+avatarSize,ay+avatarSize-11f,avatarSize*.38f,pixels)
            val mx=x+7f+avatarSize+(slot-avatarSize-7f)/2f
            val max=slot-avatarSize-16f
            text(g,seat.name,mx,37f,if(step<180f)18f else 22f,if(seat.present)0xFFFFFFFF else 0xFFCCD1D9,max)
            val bump=if(delta?.seat==i)flash else 0f
            text(g,seat.total.toString(),mx,69f,28f+bump*5f,0xFFFFCC5D,max)
        }
    }

    companion object {
        fun panelLeft(width: Float) = width - 329f - (width-1024f).coerceIn(0f,392f)*.085f
    }
}
