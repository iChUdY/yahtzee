package cz.milionar.game.yahtzee

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import kotlin.math.min
import kotlin.math.sin

/** Passive TV surface. Its only clock is decorative: no input, score or sound is generated here. */
internal class TvTable(context: Context, private val language: () -> String) : View(context) {
    /** The winter scenery, shared with the end of match. */
    val scene=TvScene()
    private val stage=TvStage(TvFace(TvEmblem(context.assets)),scene)
    private var current: TvState?=null
    private var frozenAt=0L
    private var decorations=true
    private var closed=false
    private var copy=TvCopy("cs")
    private var hint=""
    private var worker: Thread?=null
    /** True while another surface hides the whole table: nothing is drawn under it. */
    var covered=false
        set(value) { if(field!=value) { field=value; invalidate() } }

    init {
        val assets=context.assets
        worker=Thread({
            val scenery=runCatching {
                assets.open("art/winter.webp").use { BitmapFactory.decodeStream(it,null,BitmapFactory.Options()) }
            }.getOrNull()
            if(!Thread.currentThread().isInterrupted) {
                val craft=TvCraft()
                val base=craft.tray()
                val tumbler=craft.cup()
                if(!Thread.currentThread().isInterrupted) post {
                    if(!closed) {
                        stage.mount(scenery,base,tumbler)
                        invalidate()
                    }
                }
            }
        },"Yacht-table-art").also { it.start() }
    }

    fun update(state: TvState) {
        if (closed) return
        val now=SystemClock.elapsedRealtime()
        if(current==null || current?.paused==true && !state.paused || current?.roll?.id!=state.roll?.id) {
            decorations=runCatching { Settings.Global.getFloat(context.contentResolver,Settings.Global.ANIMATOR_DURATION_SCALE,1f)>0f }
                .getOrDefault(true)
        }
        val lang=language()
        if (copy.lang!=lang) copy=TvCopy(lang)
        hint=copy.hint(state)
        if (state.paused && current?.paused!=true)frozenAt=now
        stage.motion.accept(current,state,if(state.paused)frozenAt else now,decorations)
        current=state
        invalidate()
    }

    fun preview(q: Float, x: Float, y: Float) {
        val state = current ?: return
        if (closed || state.paused || state.roll != null) return
        stage.motion.cup.preview(q, x, y, SystemClock.elapsedRealtime())
        invalidate()
    }

    fun navigate(from: Int, dx: Int, dy: Int): Int {
        val s=current ?: return from
        if (s.paused || s.roll!=null || width<=0 || height<=0) return from
        return stage.navigate(s,width.toFloat(),height.toFloat(),from,dx,dy)
    }

    fun hitTargets(): Map<Int, RectF> = current?.let {
        stage.hitTargets(it,width.toFloat(),height.toFloat())
    } ?: emptyMap()

    fun clear() {
        current=null
        stage.reset()
        invalidate()
    }

    fun release() {
        closed=true
        worker?.interrupt()
        worker=null
        clear()
        stage.release()
    }

    override fun onDraw(canvas: Canvas) {
        if(closed || covered)return
        val s=current ?: return
        val now=if(s.paused)frozenAt else SystemClock.elapsedRealtime()
        val p=stage.motion.progress(s.roll,now)
        stage.paint(canvas,width.toFloat(),height.toFloat(),s,copy,hint,now,p)
        if(!s.paused && stage.motion.shouldRedraw(now,p)) postInvalidateOnAnimation()
    }
}

/** Responsive extension of the square tray and portrait ledger. Dice never inherit a non-uniform scale. */
internal class TvStage(faces: TvFace,private val scene: TvScene) : TvInk() {
    val motion=TvMotion()
    private val dice=TvDice()
    private val ledger=TvLedger(faces)
    private val poses=Array(5){TvPose()}
    private val distant=IntArray(5)
    private var tray:Bitmap?=null
    private var cup:Bitmap?=null
    private val box=RectF()

    fun mount(scenery: Bitmap?, base: Bitmap, tumbler: Bitmap) {
        scene.photo=scenery
        tray=base
        cup=tumbler
    }

    fun reset() {
        motion.reset()
        ledger.clear()
    }

    fun release() {
        scene.photo=null;tray=null;cup=null
    }

    // Use the same positions as the rendered faces, held slots and score badges.
    fun navigate(s: TvState, width: Float, height: Float, from: Int, dx: Int, dy: Int): Int {
        val targets=points(s,width,height)
        val px=targets.first
        val py=targets.second
        if (from !in px.indices || px[from].isNaN()) return if(px[0].isNaN()) 6 else 0
        var best=from
        var cost=Float.POSITIVE_INFINITY
        for(i in px.indices) {
            if (i==from || px[i].isNaN()) continue
            val a=px[i]-px[from]; val b=py[i]-py[from]
            val along=a*dx+b*dy
            if (along<12f) continue
            val across=kotlin.math.abs(b*dx-a*dy)
            val score=along+across*1.65f+across*across/along
            if (score<cost) { best=i;cost=score }
        }
        return best
    }

    fun hitTargets(s: TvState, width: Float, height: Float): Map<Int, RectF> {
        if(width<=0 || height<=0) return emptyMap()
        val logical=(width*768f/height).coerceIn(1024f,1490f)
        val scale=min(width/logical,height/768f)
        val left=(width-logical*scale)/2
        val top=(height-768f*scale)/2
        val (xs,ys)=points(s,width,height)
        return xs.indices.filter { !xs[it].isNaN() }.associateWith { i ->
            val w=when(i){0->64f;19->43f;in 1..5->35f;else->30f}
            val h=when(i){0->86f;19->40f;in 1..5->32f;else->38f}
            RectF(left+(xs[i]-w)*scale,top+(ys[i]-h)*scale,left+(xs[i]+w)*scale,top+(ys[i]+h)*scale)
        }
    }

    private fun points(s: TvState, width: Float, height: Float): Pair<FloatArray, FloatArray> {
        val logical=(width*768f/height).coerceIn(1024f,1490f)
        val left=TvLedger.panelLeft(logical)
        val scale=min(1.113f,(left-53f)/635f)
        val x=(left-629f*scale)*.5f
        val y=402f-248f*scale
        val px=FloatArray(20){Float.NaN}
        val py=FloatArray(20)
        if (s.rolls<3 && !s.held.all { it }) {
            px[0]=x+65f*scale; py[0]=y+391f*scale
        }
        px[19]=55f;py[19]=46f
        val p=TvPose()
        if (s.rolls>0) for(i in 0..4) {
            motion.sample(i,s,SystemClock.elapsedRealtime()+250L,1f,p)
            if (p.face in 1..6) { px[i+1]=x+p.x*scale;py[i+1]=y+p.y*scale }
        }
        for(k in 0..12) {
            val j=ledger.cell(k)
            px[j]=left+ledger.cellX(k);py[j]=103f+ledger.cellY(k)
        }
        return px to py
    }

    fun paint(g:Canvas,width:Float,height:Float,s:TvState,labels:TvCopy,hint:String,now:Long,progress:Float) {
        if (width<=0 || height<=0) return
        val logical=(width*768f/height).coerceIn(1024f,1490f)
        val factor=min(width/logical,height/768f)
        scene.paint(g,width,height)
        g.save()
        g.translate((width-logical*factor)/2f,(height-768f*factor)/2f)
        g.scale(factor,factor)
        val left=TvLedger.panelLeft(logical)
        val scale=min(1.113f,(left-53f)/635f)
        val x=(left-629f*scale)*.5f
        val y=402f-248f*scale
        val transit=((now-motion.transitionAt)/360f).coerceIn(0f,1f)
        val award=motion.award
        val f=motion.awardTime(now)
        val flashing=f<1f && award!=null && award.category in 0..12

        g.save()
        g.translate(x,y)
        g.scale(scale,scale)
        val b=tray
        if(b==null) {
            rounded(g,0f,0f,530f,470f,81f,c(0xFF9B9B93))
            rounded(g,42f,50f,447f,377f,37f,c(0xFF941A14))
        } else {
            box.set(-26f,-17f,686f,553.67f)
            g.drawBitmap(b,null,box,bitmapPaint)
        }
        if(s.rolls in 1..2 && s.roll==null) {
            for(i in 0..4) {
                val r=TvMotion.well(i)
                rounded(g,548f,r-29f,60f,59f,6f,l(0xFFD49D73,2f))
            }
        }
        val showCup = s.rolls < 3 && !s.held.all { it } || progress < .73f
        if(showCup) tumbler(g,s,now,progress,labels)
        if(s.rolls>0 || s.roll!=null) {
            // Paint nearer, elevated cubes last. The order never changes their stable input index.
            for(i in 0..4) {
                val p=poses[i]
                motion.sample(i,s,now,progress,p)
                var j=i
                while(j>0 && depth(poses[distant[j-1]])>depth(p)) {
                    distant[j]=distant[j-1];j--
                }
                distant[j]=i
            }
            for(i in distant) {
                val p=poses[i]
                if (p.face in 1..6) dice.draw(g,p,s.focus==i+1 && s.roll==null,factor*scale)
            }
        }
        // Show the cubes emerging over the inside of the lip, not through the barrel.
        if (showCup && progress >= .09f && progress <= .33f) tumbler(g,s,now,progress,labels,frontOnly=true)
        g.restore()
        val order=if(flashing)sin(f*3.141593f) else 0f
        val slide=(1f-transit)*(1f-transit)
        ledger.ledger(g,s,labels,logical,103f,slide)
        ledger.header(g,s,labels,logical,order,award,factor)
        val footer=if(flashing)labels.categories[award!!.category]+": "+award.points else hint
        g.drawRect(0f,737f,logical,768f,c(0xEA101B35))
        g.drawRect(0f,737f,logical,739f,c(0xFFE2B457))
        text(g,footer,logical*.5f,760f,18f,0xFFF9F5ED,logical-60f)
        if(flashing)scoreFlash(g,award!!,f,x+scale*282f,y+scale*277f,left+159f)
        g.restore()
    }

    private fun depth(p:TvPose) = p.y+4f*p.lift

    private fun tumbler(g:Canvas,s:TvState,now:Long,p:Float,labels:TvCopy,frontOnly:Boolean=false) {
        val hand=motion.cup
        val vanish=if (s.rolls>=3) ((.73f-p)/.27f).coerceIn(0f,1f) else 1f
        val focused=s.focus==0 && s.roll==null
        g.save()
        g.translate(hand.x(now, p),hand.y(now,p)+295f*(1f-vanish))
        g.rotate(hand.angle(now,p))
        val art=cup
        if(frontOnly) {
            box.set(-70f,22f,70f,222f)
            g.clipRect(box)
        }
        if(art!=null) {
            box.set(-92f,-52f,91f,247f)
            g.drawBitmap(art,null,box,bitmapPaint)
        } else rounded(g,-65f,0f,130f,192f,14f,c(0xFF348BDA))
        if(focused) {
            // Indicate focus without a halo that disguises the opening.
            g.drawArc(-77f,-44f,77f,45f,37f,105f,false,l(0xFFF2D695,2.3f))
        }
        g.restore()
        if(frontOnly) return
        rounded(g,116f,494f,166f,38f,5f,c(0xF3112138))
        rounded(g,116f,494f,166f,38f,5f,l(if(focused)0xFFF6CC67 else 0xFF967646,1.6f))
        text(g,labels.remaining+":",183f,519f,17f,0xFFFFFFFF,122f)
        text(g,(3-s.rolls).coerceIn(0,3).toString(),263f,521f,23f,0xFFFFBC44,32f)
    }

    private fun scoreFlash(g:Canvas,a:TvAward,t:Float,tx:Float,ty:Float,sx:Float) {
        val k=(t/.43f).coerceIn(0f,1f)
        val w=1f-(1f-k)*(1f-k)
        val delta=if(a.points>=0)"+"+a.points else a.points.toString()
        val fx=sx+(tx-sx)*w
        val fy=ty-43f*sin(k*3.141593f)-24f*t
        val size=35f+57f*w
        val alpha=((1f-t)/.17f).coerceIn(0f,1f)
        letters.style=Paint.Style.STROKE
        letters.strokeWidth=8f
        text(g,delta,fx,fy,size,((alpha*240).toLong() shl 24)+0x341506,332f,0f)
        letters.style=Paint.Style.FILL
        text(g,delta,fx,fy,size,((alpha*255).toLong() shl 24)+0xFFDB4E,332f,0f)
    }
}
