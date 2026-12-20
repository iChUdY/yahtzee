package cz.milionar.game.yahtzee

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.cos
import kotlin.math.sin

/** Cold-enamel and brushed-metal palette. All values use one 768-unit-high artboard. */
internal open class TvInk {
    protected val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    protected val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
        strokeCap = Paint.Cap.ROUND
    }
    protected val letters = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
        typeface = Typeface.DEFAULT_BOLD
        textAlign = Paint.Align.CENTER
    }
    protected val path = Path()
    protected val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    protected val clamp = Shader.TileMode.CLAMP
    protected fun c(color: Long) = fill.apply { shader = null; this.color = color.toInt() }
    protected fun l(color: Long, w: Float) = line.apply { this.color = color.toInt(); strokeWidth = w }
    protected fun gradient(x: Float, y: Float, xx: Float, yy: Float, vararg colors: Long): Paint {
        fill.color = -1
        fill.shader = LinearGradient(x,y,xx,yy,IntArray(colors.size) {colors[it].toInt()},null,clamp)
        return fill
    }
    protected fun v(y: Float, h: Float, vararg colors: Long) = gradient(0f,y,0f,y+h,*colors)
    protected fun text(g: Canvas, value: String, x: Float, y: Float, size: Float, color: Long, maxW: Float, shadow: Float=1.5f) {
        letters.textSize=size
        val len=letters.measureText(value)
        val shown = if (len <= maxW) value else {
            val fit=letters.breakText(value,true,(maxW-letters.measureText("…")).coerceAtLeast(.1f),null)
            val split=if (fit>0 && value[fit-1].isHighSurrogate()) fit-1 else fit
            value.substring(0,split)+"…"
        }
        if (shadow>0f) {
            letters.color=((0xAB*(color ushr 24 and 0xFF)/255).toInt() shl 24) or 0x130B12
            g.drawText(shown,x+.45f,y+shadow,letters)
        }
        letters.color=color.toInt()
        g.drawText(shown,x,y,letters)
    }

    protected fun rounded(g: Canvas,x: Float,y: Float,w: Float,h: Float,r: Float,p: Paint) =
        g.drawRoundRect(x,y,x+w,y+h,r,r,p)
}

/**
 * Painted once into transparent, local sprites: double machined aluminium returns,
 * recessed felt, a five-well rack and a blue fluted tumbler with a hollow rolled lip.
 */
internal class TvCraft : TvInk() {
    fun tray(): Bitmap {
        val b = Bitmap.createBitmap(1068,856,Bitmap.Config.ARGB_8888)
        val g = Canvas(b)
        g.scale(1.5f,1.5f)
        g.translate(26f,17f)
        for(i in 0..10) {
            val d=i*2.1f
            rounded(g,8f-d*.65f,48f-d,533f+d*1.6f,485f+d*2,94f,c(0x15150C0F))
            rounded(g,421f,100f-d,212f+d,354f+d*2,28f,c(0x1216070A))
        }
        // Brass foot and red rack are behind, not part of, the upper aluminium lip.
        rounded(g,410f,62f,223f,400f,25f,gradient(461f,60f,620f,456f,
            0xFF2B211A,0xFF907458,0xFF65442E,0xFFBA976B))
        rounded(g,452f,64f,171f,352f,13f,gradient(514f,66f,625f,413f,
            0xFFB4B5AF,0xFF4F4F4F,0xFFEBECE7))
        rounded(g,469f,69f,145f,339f,9f,
            gradient(520f,50f,606f,410f,0xFF340C10,0xFFAC1519,0xFFDF4637))
        for(i in 0..4) {
            val sy=TvMotion.well(i)-28f
            rounded(g,549f,sy+3f,58f,58f,7f,c(0xFFFC6651))
            rounded(g,549f,sy,58f,58f,7f,v(sy,62f,0xFF2B0608,0xFF530B0F,0xFF8C1413))
            rounded(g,550f,sy,55f,55f,7f,l(0xFF730C10,2f))
        }
        rounded(g,4f,30f,530f,488f,85f,gradient(4f,425f,540f,446f,
            0xFF22180F,0xFF664727,0xFF775635,0xFF916A40,0xFF3B281D,0xFFB69565))
        rounded(g,0f,1f,530f,476f,81f,l(0xFF241E21,4f))
        rounded(g,0f,0f,530f,476f,81f,gradient(46f,477f,212f,-64f,
            0xFF524542,0xFF968A80,0xFFA8A49E,0xFF776B65,0xFF4A413D))
        rounded(g,0f,0f,530f,470f,81f,gradient(21f,4f,502f,448f,
            0xFF929497,0xFFC9C9C6,0xFF6D6D6C,0xFFE5E5DF,0xFF94918F))
        rounded(g,2f,2f,526f,466f,80f,l(0xFFD8D6CD,2f))
        rounded(g,15f,16f,500f,439f,67f,v(18f,432f,
            0xFF1E2226,0xFF51504E,0xFF817F7C,0xFFDBD7CD))
        for(i in 0..7) {
            val dx=i*3.4f
            val radius=66f-dx
            rounded(g,16f+dx,17f+dx,498f-2*dx,438f-2*dx,radius,l(0x660F0E14,1.65f))
            rounded(g,17f+dx,19f+dx,496f-2*dx,435f-2*dx,radius,l(0x47FFFFFF,.9f))
        }
        rounded(g,40f,40f,450f,392f,42f,v(40f,392f,
            0xFF0F0E0C,0xFF292321,0xFF554E47,0xFF21140E))
        fill.shader = RadialGradient(274f,271f,306f,intArrayOf(0xFFBA3020.toInt(),
            0xFF9E2016.toInt(),0xFF6F110D.toInt(),0xFF330B09.toInt(),0xFF120806.toInt()),
            floatArrayOf(0f,.51f,.76f,.91f,1f),clamp)
        rounded(g,43f,54f,444f,375f,37f,fill)
        rounded(g,44f,55f,442f,373f,37f,v(55f,374f,
            0xB9070508,0x16050000,0x01000000,0x01250000,0x28060000))
        // Directional yarn and irregular thread highlights without a bitmap from any reference.
        var bits = 48732
        for(i in 0 until 10500) {
            bits=bits*1664525+1013904223
            val x=47f+(bits ushr 16)*(432f/65536f)
            bits=bits*1664525+1013904223
            val y=66f+(bits ushr 16)*(351f/65536f)
            if ((x<65f || x>461f) && (y<86f||y>401f)) continue
            g.drawLine(x,y,x+1f,y-1.6f,l(if(bits and 1024 == 0)0x16FFBC86 else 0x200D0211,.58f))
        }
        g.save()
        g.translate(259f,251f);g.rotate(-8f)
        text(g,"Yahtzee",0f,16f,88f,0x37FF8365,423f,0f)
        g.restore()
        return b
    }

    fun cup(): Bitmap {
        val b=Bitmap.createBitmap(366,598,Bitmap.Config.ARGB_8888)
        val g=Canvas(b)
        g.scale(2f,2f)
        g.translate(92f,52f)
        // Chamber axis along local y; the centre remains the dice launch anchor.
        path.reset()
        path.moveTo(-70f,0f)
        path.cubicTo(-71f,61f,-57f,146f,-53f,197f)
        path.cubicTo(-48f,229f,49f,228f,54f,198f)
        path.cubicTo(60f,141f,71f,73f,70f,0f)
        path.close()
        g.drawPath(path,gradient(-70f,4f,70f,4f,
            0xFF081E47,0xFF1E4F92,0xFF507EAA,0xFF1F568D,0xFF113663,0xFF07152F))
        g.drawPath(path,l(0xFF061928,1.6f))
        g.save()
        g.clipPath(path)
        for(i in -5..5) {
            val a=i*.239f
            val x=65f*sin(a)
            val front=cos(a)
            g.drawLine(x,11f+front*15f,x*.78f,197f+front*8f,l(0x6008173C,3.8f))
            g.drawLine(x+2.6f,12f+front*15f,x*.78f+2.1f,197f+front*8f,l(0x3388C7EE,1.35f))
        }
        g.restore()
        // Rear rolled rim, then a clearly darker cavity and the front metal/lacquer wall.
        g.drawOval(-72f,-40f,72f,40f,c(0xFF091728))
        g.drawOval(-70f,-39f,70f,36f,gradient(-55f,-28f,55f,31f,
            0xFF375572,0xFFB5D9EA,0xFF648BA5,0xFFABCBDC,0xFF24445D))
        g.drawOval(-64f,-33f,64f,29f,v(-33f,65f,
            0xFF365472,0xFF1F344F,0xFF0A1426,0xFF050C19))
        g.drawArc(-61f,-32f,61f,27f,196f,126f,false,l(0x676E95B1,2.2f))
        g.drawArc(-67f,-34f,67f,33f,19f,142f,false,l(0xFF97B4C7,3.4f))
        g.drawArc(-68f,-38f,68f,36f,204f,80f,false,l(0xD4DDF2FA,1.6f))
        return b
    }
}
