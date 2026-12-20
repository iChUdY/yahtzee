package cz.milionar.game.yahtzee

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import cz.milionar.game.yahtzee.logic.Bot
import cz.milionar.game.yahtzee.logic.Finisher
import cz.milionar.game.yahtzee.logic.Hall
import cz.milionar.game.yahtzee.logic.Match
import cz.milionar.game.yahtzee.logic.MatchStats
import cz.milionar.game.yahtzee.logic.Profile
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID
import kotlin.random.Random

internal data class NativeSeat(val id: String, val name: String, val color: Int, val bot: Boolean, val local: Boolean = !bot)

internal data class NativeSalute(val count: Int, val began: Long) {
    val tier = count.coerceIn(1,3)
    val duration = 1750L + 650L * tier
}

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var board: TvTable
    private lateinit var finaleView: TvFinale
    private lateinit var sound: TableSound
    private var music: MediaPlayer? = null
    private var musicTrack = ""
    private val ui = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("yahtzee",MODE_PRIVATE) }
    private var visible = false
    private var page = "menu"
    private var match: Match? = null
    private var stats: MatchStats? = null
    private var seats = emptyList<NativeSeat>()
    private var holds = mutableListOf<Int>()
    private var hall = Hall.EMPTY
    private var canWriteHall = true
    private var elapsedPlay = 0L
    private var playSince: Long? = null
    private var resultFocus = 0
    private var gameId = UUID.randomUUID().toString()
    private var handoff = false
    private var roll: TvRoll? = null
    private var award: TvAward? = null
    private var scoredAt = Long.MIN_VALUE
    private var salute: NativeSalute? = null
    private val restoreVolume = Runnable { music?.setVolume(.35f,.35f) }
    private var focus = 0
    private var fx = true
    private var bgm = true
    private var finale: Finale? = null
    private var resultsReady = false
    private var gestureStarted = false
    private var targetGroup: FrameLayout? = null
    private val colours = intArrayOf(0x397CAD,0xCC765D,0x459081,0x9265A5)
    private val copy = TvCopy("cs")
    private val lines by lazy {
        runCatching { assets.open("i18n/cs.json").bufferedReader().use { JSONObject(it.readText()) } }.getOrDefault(JSONObject())
    }
    private val finaleCopy by lazy { FinaleCopy("cs") { key, args ->
        args.entries.fold(lines.optString("yahtzee.$key",key)) { text,(k,v) -> text.replace("{$k}",v.toString()) }
    } }
    private val botTick = Runnable { moveBot() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        immersive()
        root = FrameLayout(this).apply { setBackgroundColor(0xFF21151A.toInt()) }
        board = TvTable(this) { "cs" }
        finaleView = TvFinale(this,board.scene).apply { sticker = { id -> hall.sticker(id)?.id } }
        sound = TableSound(this)
        fx=prefs.getBoolean("effects",true)
        bgm=prefs.getBoolean("music",true)
        sound.audible=fx
        val rawHall = prefs.getString("hall",null)
        val loadedHall = runCatching { Hall.fromJson(rawHall?.let(::JSONObject)) }.getOrNull()
        canWriteHall = loadedHall != null
        hall = loadedHall ?: Hall.EMPTY
        setContentView(root)
        menu()
    }

    @Suppress("DEPRECATION")
    private fun immersive() {
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
    }
    override fun onWindowFocusChanged(hasFocus:Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if(hasFocus)immersive()
    }
    override fun onStart() {
        super.onStart()
        visible=true
        if(page=="play" && handoff)pass()
        if(page=="play" && match?.finished==false) startClock()
        soundtrack()
        scheduleBot()
    }
    override fun onStop() {
        visible=false
        ui.removeCallbacksAndMessages(null)
        stopClock()
        salute=null
        persist()
        sound.halt()
        releaseMusic()
        // The logical roll already happened. Restore the settled view instead of rerolling.
        if(page=="play"){roll=null;update()}
        if(page=="finish"&&!resultsReady){finale?.skip();showFinish(true)}
        if(match?.finished==true&&page=="play")complete(true)
        super.onStop()
    }

    override fun onDestroy() {
        ui.removeCallbacksAndMessages(null)
        releaseMusic()
        board.release()
        sound.release()
        super.onDestroy()
    }

    private fun releaseMusic() {
        ui.removeCallbacks(restoreVolume)
        music?.release()
        music=null
        musicTrack=""
    }

    private fun playCue(name:String, duckMs:Long=0, factor:Float=1f) {
        if(!visible || !fx)return
        sound.play(name)
        if(duckMs>0) {
            ui.removeCallbacks(restoreVolume)
            music?.setVolume(.35f*factor,.35f*factor)
            ui.postDelayed(restoreVolume,duckMs)
        }
    }

    private fun elapsed() = elapsedPlay + (playSince?.let { SystemClock.elapsedRealtime()-it } ?: 0L)
    private fun startClock() { if(visible && playSince==null)playSince=SystemClock.elapsedRealtime() }
    private fun stopClock() { elapsedPlay=elapsed();playSince=null }
    private fun currentAward() = award?.let {
        val age=(SystemClock.uptimeMillis()-scoredAt).coerceAtLeast(0)
        if(age<1130) it.copy(elapsedMs=age.toInt()) else null
    }

    private fun soundtrack() {
        if(!visible||!bgm){releaseMusic();return}
        val track=when(page){"play","pause","pass" -> "snowglass";"finish","detail" -> "finale";else -> "opening-theme"}
        if(musicTrack==track) return
        releaseMusic()
        val candidate=MediaPlayer()
        try {
            assets.openFd("music/$track.ogg").use { candidate.setDataSource(it.fileDescriptor,it.startOffset,it.length) }
            candidate.isLooping=track!="finale"
            candidate.setVolume(.35f,.35f)
            candidate.prepare()
            candidate.start()
            music=candidate
            musicTrack=track
        } catch (_:Exception) { candidate.release() }
    }

    private fun panelBackground()=GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,intArrayOf(0xED33161E.toInt(),0xF11B111A.toInt())).apply{
        cornerRadius=dp(12).toFloat();setStroke(dp(1),0xFFC99A57.toInt())
    }
    private fun dp(value:Int)=(value*resources.displayMetrics.density+.5f).toInt()
    private fun text(label:String,size:Float=22f)=TextView(this).apply {
        this.text=label;textSize=size;setTextColor(0xFFFFE6B1.toInt());gravity=Gravity.CENTER;setPadding(dp(6),dp(6),dp(6),dp(10))
    }
    private fun button(label:String, action:()->Unit)=Button(this).apply {
        text=label; isAllCaps=false; textSize=16f;setTextColor(0xFFFFE7BB.toInt()); typeface=Typeface.DEFAULT_BOLD
        background=panelBackground();minHeight=dp(44);setPadding(dp(12),0,dp(12),0)
        isFocusable=true
        setOnFocusChangeListener { _,has -> background=panelBackground().apply { if(has)setStroke(dp(3),0xFFFFD674.toInt()) } }
        isSoundEffectsEnabled=false
        setOnClickListener { sound.play("select");action() }
    }
    private fun vertical()=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(dp(16),dp(12),dp(16),dp(12))}
    private fun verticalButton(list:LinearLayout,label:String,action:()->Unit) {
        list.addView(button(label,action),LinearLayout.LayoutParams(-1,dp(46)).apply { topMargin=dp(6) })
    }

    private fun menuArt()=ImageView(this).apply{
        scaleType=ImageView.ScaleType.CENTER_CROP
        runCatching { assets.open("art/menu_hero.webp").use { setImageDrawable(android.graphics.drawable.Drawable.createFromStream(it,null)) } }
        importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    private fun panel(title:String, fill:(LinearLayout)->Unit) {
        root.removeAllViews()
        targetGroup=null
        root.addView(menuArt(),FrameLayout.LayoutParams(-1,-1))
        val menu=vertical().apply { background=panelBackground() }
        menu.addView(text(title,30f).apply{typeface=Typeface.SERIF;setTypeface(typeface,Typeface.BOLD)})
        fill(menu)
        val scroll=ScrollView(this).apply { addView(menu); isFillViewport=false;clipToPadding=false }
        root.addView(scroll,FrameLayout.LayoutParams((root.width.takeIf{it>0}?:resources.displayMetrics.widthPixels).coerceAtMost(dp(405)), -2,Gravity.CENTER_VERTICAL or Gravity.START).apply{marginStart=dp(14);marginEnd=dp(14)})
        menu.post { (1 until menu.childCount).map{menu.getChildAt(it)}.firstOrNull{it.isFocusable}?.requestFocus() }
    }
    private fun menu() {
        stopClock();roll=null;salute=null;award=null
        page="menu";ui.removeCallbacks(botTick);finaleView.clear();soundtrack()
        panel("Yahtzee") { menu ->
            if(prefs.contains("match"))verticalButton(menu,"Pokračovat v partii") { restore() }
            verticalButton(menu,"Hrát proti počítači") { setup(true) }
            verticalButton(menu,"Hrát na střídačku") { setup(false) }
            verticalButton(menu,"Rekordy a statistiky") { records() }
            verticalButton(menu,"Nastavení zvuku") { options() }
            verticalButton(menu,"Jak hrát") {
                AlertDialog.Builder(this).setTitle("Jak hrát").setMessage(lines.optString("yahtzee.helpText")).setPositiveButton("Zpět",null).show()
            }
        }
    }

    private fun setup(cpu:Boolean) {
        page="setup"
        val labels=if(cpu)arrayOf("1 soupeř","2 soupeři","3 soupeři") else arrayOf("2 hráči","3 hráči","4 hráči")
        AlertDialog.Builder(this).setTitle(if(cpu) "Hrát proti počítači" else "Hrát na střídačku")
            .setItems(labels){_,i->
                if(cpu)replaceMatch(listOf("Hráč")+(1..i+1).map { "Počítač $it" },true)
                else names(i+2)
            }.setNegativeButton("Zpět"){_,_->menu()}.setOnCancelListener{menu()}.show()
    }

    private fun names(n:Int) {
        val fields=vertical()
        val names=(1..n).map { i ->
            EditText(this).apply { hint="Hráč $i";isSingleLine=true;maxLines=1;fields.addView(this) }
        }
        AlertDialog.Builder(this).setTitle("Jména hráčů").setView(fields).setPositiveButton("Hrát"){_,_->
            replaceMatch(names.mapIndexed { i,e -> e.text.toString().trim().take(24).ifBlank{"Hráč ${i+1}"} },false)
        }.setNegativeButton("Zpět"){_,_->menu()}.setOnCancelListener{menu()}.show()
    }

    private fun replaceMatch(names:List<String>,cpu:Boolean) {
        if(!prefs.contains("match")){start(names,cpu);return}
        AlertDialog.Builder(this).setTitle("Nahradit uloženou partii?").setNegativeButton("Zpět"){_,_->menu()}
            .setPositiveButton("Hrát"){_,_->start(names,cpu)}.setOnCancelListener{menu()}.show()
    }

    private fun start(names:List<String>,cpu:Boolean) {
        seats=names.mapIndexed { i,n -> NativeSeat("local-"+n.lowercase(Locale.ROOT)+"-"+i,n,colours[i],cpu&&i>0) }
        gameId=UUID.randomUUID().toString()
        match=Match.newGame(seats.size,Random.nextLong())
        stats=MatchStats.empty(seats.size)
        holds.clear();handoff=false;focus=0;roll=null;award=null;salute=null
        playSince=null;elapsedPlay=0;resultFocus=0
        board.clear()
        persist()
        play()
    }

    private fun persist() {
        val m=match ?: return
        val tally=stats ?: return
        if(m.finished)return
        val container=JSONObject().put("id",gameId).put("match",m.toJson()).put("stats",tally.toJson())
            .put("played",elapsed()).put("handoff",handoff).put("held",JSONArray(holds)).put("seats",JSONArray(seats.map {
                JSONObject().put("id",it.id).put("name",it.name).put("color",it.color).put("bot",it.bot)
            }))
        prefs.edit().putString("match",container.toString()).apply()
    }

    private fun restore() {
        val loaded=runCatching {
            val x=JSONObject(requireNotNull(prefs.getString("match",null)))
            val m=Match.fromJson(x.getJSONObject("match"))
            val s=x.getJSONArray("seats")
            require(s.length()==m.cards.size&&s.length() in 2..4&&!m.finished)
            val profiles=(0 until s.length()).map { s.getJSONObject(it).let { e -> NativeSeat(e.getString("id"),e.getString("name"),e.getInt("color"),e.getBoolean("bot")) } }
            require(profiles.any{!it.bot})
            val count=MatchStats.fromJson(x.getJSONArray("stats"),profiles.size)
            val held=x.optJSONArray("held")
            val restored=(0 until (held?.length()?:0)).mapNotNull{held?.optInt(it,-1)?.takeIf{i->i in 0..4&&(m.held and (1 shl i))!=0}}
            match=m; stats=count; seats=profiles; gameId=x.getString("id");holds=restored.distinct().toMutableList()
            handoff=x.optBoolean("handoff",false);focus=0;roll=null;award=null;salute=null
            playSince=null;elapsedPlay=x.optLong("played",0L).coerceAtLeast(0L);resultFocus=0
        }
        if(loaded.isFailure) {
            AlertDialog.Builder(this).setTitle("Uloženou partii nelze otevřít").setPositiveButton("Zpět",null).show()
            return
        }
        board.clear()
        if(handoff)pass() else play()
    }

    private fun play() {
        page="play"
        handoff=false
        startClock()
        board.covered=false
        root.removeAllViews()
        root.addView(board,FrameLayout.LayoutParams(-1,-1))
        val overlay=FrameLayout(this)
        targetGroup=overlay
        root.addView(overlay,FrameLayout.LayoutParams(-1,-1))
        board.removeOnLayoutChangeListener(layout)
        board.addOnLayoutChangeListener(layout)
        board.post { applyTargets() }
        update()
        soundtrack()
        scheduleBot()
    }

    private val layout=View.OnLayoutChangeListener { _,_,_,_,_,_,_,_,_->board.post { applyTargets() } }

    private fun timeToRoll(m:Match)=m.canRoll&&!seats[m.active].bot
    private fun snapshot(m:Match):TvState {
        val active=m.active
        val pending=roll!=null
        val options=if(pending||m.finished) List(13){-1} else m.options
        val note=if(seats[active].bot&&roll==null) "Hraje ${seats[active].name}…" else ""
        return TvState(seats.mapIndexed { i,p ->
            val c=m.cards[i]
            TvSeat(p.name,c.rows.toIntArray(),c.total,c.upper,c.lower,c.upperBonus,c.yahtzeeBonus,bot=p.bot,color=p.color,sticker=hall.sticker(p.id)?.id)
        },active,m.dice.toIntArray(),BooleanArray(5){ (m.held and (1 shl it))!=0 },options.toIntArray(),m.rolls,focus,roll, note=note,paused=page=="pause",holdOrder=holds.toIntArray(),award=currentAward(),salute=salute,rollBonus=if(pending||m.finished)0 else m.bonus)
    }

    private fun update(){
        val m=match?:return
        board.update(snapshot(m))
        if(page=="play")applyTargets()
    }

    private fun legal(m:Match,i:Int):Boolean {
        if(page!="play"||m.finished||handoff)return false
        if(i==19)return true
        if(roll!=null||seats[m.active].bot)return false
        return when(i){0->timeToRoll(m);in 1..5->m.canHold;in 6..18->m.options[i-6]>=0;else->false}
    }

    private fun applyTargets() {
        val m=match?:return
        val overlay=targetGroup?:return
        if(page!="play")return
        val boxes=board.hitTargets()
        if(boxes.isEmpty())return
        overlay.removeAllViews()
        for((i,r) in boxes) {
            if(!legal(m,i))continue
            val label=when(i) {0->"Hodit kostky";19->"Pauza";in 1..5->"Kostka $i: ${m.dice[i-1]}";else->copy.categories[i-6]+": "+m.options[i-6]+" bodů"}
            val v=Button(this).apply{
                contentDescription=label
                // The original Canvas paints the controls; these views supply touch and TalkBack targets.
                setBackgroundColor(Color.TRANSPARENT);isFocusable=false;isSoundEffectsEnabled=false
                setPadding(0,0,0,0);setOnClickListener { act(i) }
                if(i==0)setOnTouchListener { _,e ->
                    when(e.actionMasked){
                        MotionEvent.ACTION_DOWN->{gestureStarted=true;sound.play("cup_pick");true}
                        MotionEvent.ACTION_MOVE->{if(gestureStarted)board.preview(.8f,(2*e.x/width-1).coerceIn(-1f,1f),(2*e.y/height-1).coerceIn(-1f,1f));true}
                        MotionEvent.ACTION_UP->{if(gestureStarted)performClick();gestureStarted=false;true}
                        MotionEvent.ACTION_CANCEL->{gestureStarted=false;board.preview(0f,0f,0f);true}
                        else->false
                    }
                }
            }
            overlay.addView(v,FrameLayout.LayoutParams(r.width().toInt().coerceAtLeast(1),r.height().toInt().coerceAtLeast(1)).apply{leftMargin=r.left.toInt();topMargin=r.top.toInt()})
        }
    }

    private fun act(i:Int) {
        val m=match?:return
        if(!legal(m,i))return
        focus=i
        when(i) {
            19->pause()
            0->throwDice()
            in 1..5->{
                m.hold(m.active,m.revision,m.held xor (1 shl (i-1)))?.let { next ->
                    match=next
                    if(next.held and (1 shl (i-1))!=0){holds.add(i-1);sound.play("hold")}
                    else{holds.remove(i-1);sound.play("release")}
                    persist();update()
                }
            }
            else->score(i-6)
        }
    }

    private fun throwDice() {
        val m=match?:return
        val next=m.roll(m.active,m.revision)?:return
        stats=stats?.rolled(m,next); match=next
        salute=null;award=null
        val eventId=next.revision.toString()
        roll=TvRoll(eventId,Random.nextInt(),m.dice.toIntArray(),next.dice.toIntArray(),BooleanArray(5){m.held and (1 shl it)!=0},1100)
        persist();playCue("dice_throw",950,.36f);update()
        ui.postDelayed({if(roll?.id==eventId&&page=="play")sound.play("dice_impact")},240)
        ui.postDelayed({if(roll?.id==eventId&&page=="play")sound.play("dice_settle")},680)
        ui.postDelayed({
            if(roll?.id==eventId){
                roll=null
                if(page=="play"){
                    if(next.five) {
                        val count=stats?.seats?.getOrNull(next.active)?.fives ?: 1
                        val event=NativeSalute(count,SystemClock.uptimeMillis())
                        salute=event
                        val factor=when(event.tier){1->.24f;2->.19f;else->.15f}
                        playCue("frost${event.tier}",event.duration-150,factor)
                    }
                    update();scheduleBot()
                }
            }
        },1100)

    }

    private fun score(i:Int) {
        val m=match?:return
        val next=m.score(m.active,m.revision,i)?:return
        stats=stats?.scored(m,next);match=next;holds.clear();focus=0
        salute=null
        scoredAt=SystemClock.uptimeMillis()
        val previous=m.cards[m.active]
        val scored=next.cards[m.active]
        award=TvAward(next.revision.toString(),m.active,i,scored.rows[i],m.bonus,scored.upperBonus-previous.upperBonus)
        // Do not truncate a celebratory fanfare's existing duck envelope when the score chimes.
        playCue("score")
        if(next.finished){
            stopClock()
            finishResult()
            update()
            ui.postDelayed({if(page=="play")showFinish(false)},Finale.SETTLE)
            return
        }
        handoff=seats.none{it.bot}
        persist()
        update()
        if(handoff) {
            stopClock()
            persist()
            ui.postDelayed({if(page=="play" && match===next && handoff)pass()},Finale.SETTLE)
        } else scheduleBot(930)
    }

    private fun scheduleBot(delay:Long=470) {
        ui.removeCallbacks(botTick)
        val m=match?:return
        if(visible&&page=="play"&&roll==null&&!m.finished&&seats[m.active].bot)ui.postDelayed(botTick,delay)
    }

    private fun moveBot() {
        val m=match?:return
        if(page!="play"||m.finished||roll!=null||!seats[m.active].bot)return
        if(m.rolls==0){throwDice();return}
        val d=Bot.decide(m)
        if(d.row>=0){score(d.row);return}
        if(d.holdMask!=m.held)m.hold(m.active,m.revision,d.holdMask)?.let { next ->
            match=next
            holds=(0..4).filter{next.held and (1 shl it)!=0}.toMutableList()
        }
        if(match?.canRoll==true)throwDice() else score(Bot.bestRow(match?:m))
    }

    private fun pass() {
        val m=match?:return
        page="pass";targetGroup=null;soundtrack()
        panel("Předat zařízení") { menu ->
            menu.addView(text("Na tahu je ${seats[m.active].name}",21f))
            verticalButton(menu,"Pokračovat") { handoff=false;persist();play() }
            verticalButton(menu,"Uložit a odejít") { persist();menu() }
        }
    }

    private fun pause() {
        page="pause"
        stopClock()
        roll=null;salute=null;award=null
        ui.removeCallbacks(restoreVolume);restoreVolume.run()
        sound.halt();ui.removeCallbacks(botTick);persist()
        panel("Pauza") { menu ->
            verticalButton(menu,"Pokračovat") { play() }
            verticalButton(menu,"Uložit a odejít") { persist();menu() }
            verticalButton(menu,"Odejít bez uložení") { confirmDiscard() }
        }
    }
    private fun confirmDiscard(){AlertDialog.Builder(this).setTitle("Opustit hru?")
        .setNegativeButton("Zpět",null).setPositiveButton("Odejít bez uložení"){_,_->
            prefs.edit().remove("match").apply();match=null;stats=null;menu()
        }.show()}

    private fun finishResult() {
        val m=match?:return
        val tally=stats?:return
        if(finale?.id!=gameId){
            val result=Finale(gameId,seats,m.cards,tally.seats,SystemClock.uptimeMillis()+Finale.SETTLE,elapsed()/1000)
            val humans=seats.indices.filter{!seats[it].bot}
            val record=hall.add(humans.map { i ->
                val p=seats[i];Finisher(p.id,p.name,p.color,m.cards[i].total,result.awards[i].title,tally.seats[i],true)
            },System.currentTimeMillis())
            hall=record.hall
            result.records=seats.indices.map{i->record.ranks.getOrNull(humans.indexOf(i))}
            prefs.edit().remove("match").apply {
                if(canWriteHall)putString("hall",hall.toJson().toString())
            }.apply()
            finale=result
        }
    }

    private fun complete(skip:Boolean) {
        stopClock()
        finishResult()
        showFinish(skip)
    }

    private fun showFinish(skip:Boolean) {
        val result=finale?:return
        page="finish";targetGroup=null
        if(skip)result.skip()
        root.removeAllViews()
        root.addView(finaleView,FrameLayout.LayoutParams(-1,-1))
        finaleView.show(finaleCopy,result,TvFinale.Mode.RESULTS,hall,0,null,true)
        resultsReady=result.skipped||result.resting(SystemClock.uptimeMillis())
        finaleView.setOnClickListener { if(!resultsReady)showFinish(true) }
        if(!resultsReady){
            ui.postDelayed({if(page=="finish"&&!resultsReady){resultsReady=true;resultButtons(result)}},(Finale.LENGTH-result.age(SystemClock.uptimeMillis())).coerceAtLeast(0))
            ui.postDelayed({if(page=="finish")soundtrack()},Finale.JINGLE)
        }else resultButtons(result)
    }

    private fun resultButtons(result:Finale) {
        if(root.findViewWithTag<View>("finish-buttons")!=null)return
        val row=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER; tag="finish-buttons" }
        fun add(label:String,action:()->Unit){row.addView(button(label,action), LinearLayout.LayoutParams(0,dp(43),1f).apply{marginStart=dp(4);marginEnd=dp(4)})}
        add("Odveta"){start(result.seats.map{it.name},result.seats.any{it.bot})}
        add("Podrobnosti"){resultFocus=1;details()}
        add("Rekordy"){resultFocus=2;records(true)}
        add("Hlavní menu"){match=null;stats=null;menu()}
        root.addView(row,FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM).apply{leftMargin=dp(14);rightMargin=dp(14);bottomMargin=dp(5)})
        row.getChildAt(resultFocus).requestFocus()
    }

    private fun details(){
        val result=finale?:return
        page="detail"
        root.removeAllViews()
        root.addView(finaleView,FrameLayout.LayoutParams(-1,-1))
        finaleView.show(finaleCopy,result,TvFinale.Mode.DETAILS,hall,0,null,false)
        bottomBack{showFinish(true)}
    }

    private fun records(fromFinish:Boolean=false){
        page=if(fromFinish)"finish-records" else "records"
        var tab=0
        var profile: Profile? = null
        root.removeAllViews()
        root.addView(menuArt(),FrameLayout.LayoutParams(-1,-1))
        root.addView(finaleView,FrameLayout.LayoutParams(-1,-1))
        fun draw(){finaleView.show(finaleCopy,if(fromFinish)finale else null,TvFinale.Mode.RECORDS,hall,tab,profile,false)}
        draw()
        val row=LinearLayout(this).apply { gravity=Gravity.CENTER }
        for((i,label) in listOf("Rekordy","Hráči","Zpět").withIndex())row.addView(button(label){
            when(i){
                0->{tab=0;draw()}
                1->{
                    val ranked=hall.ranked
                    if(ranked.isEmpty()){tab=1;draw()}
                    else AlertDialog.Builder(this).setTitle("Statistiky hráčů").setItems(ranked.map{it.name}.toTypedArray()) { _,at ->
                        profile=ranked[at];tab=1;draw()
                    }.setNegativeButton("Zpět",null).show()
                }
                else-> if(fromFinish)showFinish(true)else menu()
            }
        },LinearLayout.LayoutParams(0,dp(44),1f).apply{leftMargin=dp(4);rightMargin=dp(4)})
        root.addView(row,FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM).apply{bottomMargin=dp(5)})
        row.getChildAt(0).requestFocus()
    }

    private fun bottomBack(action:()->Unit){
        val b=button("Zpět",action)
        root.addView(b,FrameLayout.LayoutParams(dp(160),dp(44),Gravity.CENTER_HORIZONTAL or Gravity.BOTTOM).apply{bottomMargin=dp(5)})
        b.requestFocus()
    }

    private fun options(){
        page="options"
        panel("Nastavení zvuku"){menu->
            verticalButton(menu,"Hudba: ${if(bgm)"zapnuto" else "vypnuto"}"){
                bgm=!bgm;prefs.edit().putBoolean("music",bgm).apply();soundtrack();options()
            }
            verticalButton(menu,"Efekty: ${if(fx)"zapnuto" else "vypnuto"}"){
                fx=!fx;sound.audible=fx;prefs.edit().putBoolean("effects",fx).apply();options()
            }
            verticalButton(menu,"Zpět"){menu()}
        }
    }

    override fun dispatchKeyEvent(event:KeyEvent):Boolean {
        if(page=="finish"&&!resultsReady&&event.action==KeyEvent.ACTION_DOWN&&event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_CENTER,KeyEvent.KEYCODE_ENTER,KeyEvent.KEYCODE_BACK)){
            showFinish(true);return true
        }
        if(page=="play"&&event.action==KeyEvent.ACTION_DOWN){
            val m=match?:return super.dispatchKeyEvent(event)
            val delta=when(event.keyCode){
                KeyEvent.KEYCODE_DPAD_LEFT->(-1 to 0);KeyEvent.KEYCODE_DPAD_RIGHT->(1 to 0)
                KeyEvent.KEYCODE_DPAD_UP->(0 to -1);KeyEvent.KEYCODE_DPAD_DOWN->(0 to 1)
                else->null
            }
            if(delta!=null){
                if(roll==null){
                    var next=board.navigate(focus,delta.first,delta.second)
                    if(!legal(m,next)&&legal(m,19)&&delta.second<0)next=19
                    if(legal(m,next)){focus=next;update()}
                }
                return true
            }
            if(event.keyCode==KeyEvent.KEYCODE_DPAD_CENTER||event.keyCode==KeyEvent.KEYCODE_ENTER){
                if(event.repeatCount==0 && SystemClock.uptimeMillis()-350 >= scoredAt){
                    if(!legal(m,focus))focus=(0..19).firstOrNull{legal(m,it)}?:19
                    act(focus)
                }
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Compatibility back callback for API 24+")
    override fun onBackPressed(){when(page){
        "play"->when {
            match?.finished==true->complete(true)
            handoff->pass()
            else->pause()
        }
        "pause"->if(handoff)pass() else play()
        "finish"->if(!resultsReady)showFinish(true) else menu()
        "detail","finish-records"->showFinish(true)
        "menu"->super.onBackPressed()
        else->menu()
    }}
}
