package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.RectF
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** Painted last, without a window or focus target. Times follow the brass and percussion hits. */
internal class TvSalute : TvInk() {
    var rays: Bitmap? = null
    private val colours = longArrayOf(0xFFFFCF38,0xFFFF5227,0xFF92ECFF,0xFFFFFFFF,0xFFFFA52B)
    private val glow = RadialGradient(0f,0f,1f,intArrayOf(-1,-1,0xAFFFF5CB.toInt(),0x43FFAA58,0),
        floatArrayOf(0f,.035f,.12f,.44f,1f),clamp)
    private val gold = LinearGradient(0f,-84f,0f,58f,
        intArrayOf(-1,0xFFFFEE4D.toInt(),0xFFFFB000.toInt(),0xFFFFEA16.toInt(),0xFFFFC400.toInt()),
        floatArrayOf(0f,.21f,.54f,.56f,1f),clamp)
    private val logo = Paint(letters).apply {
        typeface = Typeface.create("sans-serif-black",Typeface.NORMAL)
        strokeJoin = Paint.Join.ROUND
        textSize = 178f
        letterSpacing = .006f
    }
    private var lettering: Bitmap? = null
    private val bounds = RectF(-478f,-126f,478f,158f)
    private var last = 0
    private var title = ""
    private var stretch = 1f
    private fun ramp(ms:Float,at:Float,length:Float) = ((ms-at)/length).coerceIn(0f,1f)
    private fun ease(x:Float) = 1f-(1f-x)*(1f-x)*(1f-x)

    fun draw(g:Canvas,event:NativeSalute,bonus:Int,age:Long,light:Boolean) {
        val ms=age.toFloat()
        val end=1f-ramp(ms,event.duration-410f,410f)
        val dark=ramp(ms,0f,270f)*end
        g.drawColor((dark*187).toInt() shl 24 or 0x060317)
        if(ms<205f)return
        val impact=ramp(ms,205f,350f)
        val pop=ease(impact)
        val pulse=sin(PI.toFloat()*ramp(ms,400f,360f))
        val w=g.width.toFloat()
        val h=g.height.toFloat()
        val unit=min(h/768f,w/1024f)
        g.save()
        g.translate(w/2,h/2)
        g.scale(unit,unit)
        g.save()
        val radius=90f+pop*293f+33f*pulse+ms*.012f
        g.rotate(ms*.011f)
        g.scale(radius/512f,radius/512f)
        bitmapPaint.alpha=(255*end*pop).toInt()
        rays?.let { g.drawBitmap(it,-512f,-512f,bitmapPaint) }
        g.restore()
        val launch=ramp(ms,255f,300f)
        particles(g,event.tier,ms,end,light)
        if(launch>0f) {
            g.save()
            g.translate(0f,220f*(1f-ease(launch))-if(bonus>0)30f else 0f)
            g.rotate(-10f+16f*(launch-1f)+2f*sin(ms*.002f))
            val size=(.08f+.92f*ease(launch)+.145f*pulse+.026f*sin(ms*.005f))*min(w/unit/1290f,1.15f)
            g.scale(size,size)
            word(g,event.count,end*launch)
            val sweep=ramp(ms,470f,1050f)
            if(sweep<1f)star(g,-425f+850f*sweep,12f-60f*sweep,178f, end*sin(sweep*3.141593f))
            g.restore()
            val pay=ramp(ms,770f,250f)
            if(bonus>0 && pay>0f) {
                val y=197f+54f*(1f-ease(pay))
                text(g,"+$bonus bonus",0f,y,58f,((end*pay*255).toLong() shl 24)+0xFFE154,570f,5f)
            }
        }
        val flash=sin(3.141593f*ramp(ms,420f,345f))
        if(flash>0f) star(g,-102f,-14f,370f*flash,flash)
        g.restore()
    }

    private fun word(g:Canvas,count:Int,opacity:Float) {
        if(count!=last) {
            last=count
            title=if(count==1)"Yahtzee!" else "$count. Yahtzee!"
            stretch=min(1.12f,790f/logo.measureText(title))
            // Composite the bevel before the fade. Reuse its pixels during the entire zoom.
            val b=lettering ?: Bitmap.createBitmap(1434,426,Bitmap.Config.ARGB_8888).also { lettering=it }
            b.eraseColor(0)
            engrave(Canvas(b).apply { scale(1.5f,1.5f); translate(-bounds.left,-bounds.top) })
        }
        bitmapPaint.alpha=(255*opacity).toInt()
        g.drawBitmap(requireNotNull(lettering),null,bounds,bitmapPaint)
    }

    private fun engrave(g:Canvas) {
        g.save()
        g.scale(stretch,1.12f)
        g.skew(-.11f,0f)
        logo.style=Paint.Style.FILL_AND_STROKE
        logo.strokeWidth=10f
        logo.color=0xFF410400.toInt()
        g.drawText(title,8f,80f,logo)
        logo.strokeWidth=6f
        for(i in 8 downTo 0) {
            logo.color=0xFFAB0300.toInt()+((8-i)*10 shl 16)
            g.drawText(title,i.toFloat(),54f+i*3f,logo)
        }
        logo.color=0xFF871300.toInt()
        g.drawText(title,0f,54f,logo)
        logo.strokeWidth=3.6f
        logo.color=-1
        g.drawText(title,0f,54f,logo)
        logo.style=Paint.Style.FILL
        logo.shader=gold
        g.drawText(title,0f,54f,logo)
        logo.shader=null
        g.restore()
    }

    private fun star(g:Canvas,x:Float,y:Float,r:Float,a:Float) {
        if(r<1f || a<.01f)return
        g.save()
        g.translate(x,y)
        g.scale(r,r)
        fill.shader=glow
        fill.alpha=(255*a).toInt()
        g.drawCircle(0f,0f,1f,fill)
        val glint=l(((220*a).toLong() shl 24)+0xFFF9E3,.012f)
        g.drawLine(-.6f,0f,.6f,0f,glint)
        g.drawLine(0f,-.5f,0f,.5f,glint)
        g.restore()
    }

    private fun particles(g:Canvas,tier:Int,ms:Float,end:Float,light:Boolean) {
        val n=(if(light)12 else 42)*tier
        for(i in 0 until n) {
            val t=ramp(ms,410f+i%3*340f+i%11*19f,1210f+i%7*152f)
            if(t<=0f || t>=1f)continue
            val a=i*2.399963f
            val speed=260f+i*53%545
            val r=speed*(1f-(1f-t)*(1f-t))
            val x=cos(a)*r
            val y=sin(a)*r*.73f+350*t*t-80*t
            val opacity=end*(1f-t*t)
            if(i%4==0)star(g,x,y,55f+42f*sin(i+ms*.017f),opacity)
            else {
                val streak=(1f-ramp(t,.08f,.24f))*56f
                val ink=(colours[i%5] and 0xffffff)+((255*opacity).toLong() shl 24)
                g.drawLine(x,y,x+cos(a)*streak+10f*cos(i+t*24f),y+sin(a)*streak+14f*sin(i+t*17f),
                    l(ink,if(streak>0f)2.5f else 6f))
            }
        }
    }

    companion object {
        /** Render the spectral fan once on the same worker as the wooden tray. */
        fun burst():Bitmap {
            val bitmap=Bitmap.createBitmap(1024,1024,Bitmap.Config.ARGB_8888)
            val g=Canvas(bitmap)
            g.translate(512f,512f)
            val p=Paint(Paint.ANTI_ALIAS_FLAG)
            p.shader=RadialGradient(0f,0f,512f,intArrayOf(-1,0xDDFFF5FA.toInt(),0x999CAFFF.toInt(),
                0x8B6DFFEC.toInt(),0x9484FF37.toInt(),0xBFFFBA12.toInt(),0xE0FF1700.toInt(),0x00FF0000),
                floatArrayOf(0f,.14f,.38f,.51f,.59f,.68f,.78f,1f),Shader.TileMode.CLAMP)
            p.alpha=104
            g.drawCircle(0f,0f,512f,p)
            for(i in 0 until 360) {
                p.alpha=if(i%15==0)255 else 75+i*79%171
                p.strokeWidth=if(i%15==0)9f else 3.6f
                g.drawLine(0f,0f,0f,512f,p)
                g.rotate(1f)
            }
            return bitmap
        }
    }
}
