package cz.milionar.game.yahtzee

import android.os.Handler
import android.os.SystemClock
import cz.milionar.game.yahtzee.logic.Bot
import cz.milionar.game.yahtzee.logic.Match
import cz.milionar.game.yahtzee.logic.MatchStats
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Main-thread table adapter; rules consume dice entropy, presentation never does. */
internal class TableMatch(private val main: Handler, private val output: Output) {
    interface Output {
        fun paint()
        fun cup(q: Float, x: Float, y: Float) {}
        fun publish()
        fun store(value: JSONObject?)
        fun scored(id: String, players: Map<String, String>, seconds: Int)
        fun play(cue: String)
        fun silence()
        fun finished(finale: Finale) {}
        fun sticker(id: String): String? = null
    }

    data class Member(val id: String, val name: String, val color: Int, val online: Boolean, val admin: Boolean, val avatar: String)
    data class Seat(val id: String, val name: String, val color: Int, val bot: Boolean, val local: Boolean)
    data class AnimatedRoll(val id: Int, val seed: Int, val from: List<Int>, val to: List<Int>, val mask: Int, val began: Long)
    data class ScoreAward(val id: Int, val seat: Int, val row: Int, val points: Int, val bonus: Int, val began: Long)
    /** Schema 2 adds the statistics; a schema 1 match counts them from its resume. */
    data class Saved(val id: String, val rules: Match, val seats: List<Seat>, val playedMs: Long, val stats: MatchStats) {
        fun json() = JSONObject().put("schema", 2).put("key", id).put("state", rules.toJson()).put("played", playedMs)
            .put("seats", JSONArray(seats.map {
                JSONObject().put("id", it.id).put("name", it.name).put("color", it.color).put("bot", it.bot).put("local", it.local)
            }))
            .put("stats", stats.toJson())
        companion object {
            fun parse(value: JSONObject?): Saved? = runCatching {
                val schema = value?.getInt("schema")
                if (value == null || (schema != 1 && schema != 2)) return null
                val id = value.getString("key")
                require(UUID.fromString(id).toString() == id)
                val rules = Match.fromJson(value.getJSONObject("state"))
                val raw = value.getJSONArray("seats")
                require(raw.length() in 1..CAPACITY && raw.length() == rules.cards.size && !rules.finished)
                val seats = List(raw.length()) { i ->
                    val x = raw.getJSONObject(i)
                    val bid = x.getString("id")
                    val name = x.getString("name")
                    val bot = x.getBoolean("bot")
                    val local = x.getBoolean("local")
                    require(bid.isNotBlank() && bid.length <= 160 && name.isNotBlank() && name.length <= 100 && !(local && bot))
                    require((!local || bid == LOCAL) && (!bot || bid.startsWith(BOT)))
                    require(bot || local || !bid.startsWith("_yahtzee_"))
                    Seat(bid, name, x.getInt("color"), bot, local)
                }
                require(seats.map { it.id }.distinct().size == seats.size && seats.any { !it.bot })
                require(seats.count { it.local } <= 1)
                // Damaged statistics never cost the match itself: it then counts them from its resume.
                val stats = if (schema == 1) MatchStats.empty(seats.size)
                    else runCatching { MatchStats.fromJson(value.getJSONArray("stats"), seats.size) }.getOrElse { MatchStats.empty(seats.size) }
                Saved(id, rules, seats, value.getLong("played").coerceIn(0L, MAX_DURATION), stats)
            }.getOrNull()
        }
    }

    enum class Page(val phone: String) { MENU("menu"), SETUP("setup"), HELP("menu"), PLAY("play"), PAUSE("pause"), RESULTS("results") }
    companion object {
        const val CAPACITY = 4
        const val ROLL_MS = 1100L
        const val ALL_HELD = 31
        private const val LOCAL = "_yahtzee_tv"
        private const val BOT = "_yahtzee_bot:"
        private const val MAX_DURATION = 7L * 24L * 3600L * 1000L
        private val PALETTE = intArrayOf(0xbf3529, 0x3e825b, 0x507dad, 0xad6d22, 0x8048a0, 0xc36a31)
    }

    private fun freshSeed() = UUID.randomUUID().let { it.mostSignificantBits xor it.leastSignificantBits }
    var members: List<Member> = emptyList()
        private set
    var seats: List<Seat> = emptyList()
        private set
    var page = Page.MENU
        private set
    private var fromHelp = Page.MENU
    var game: Match? = null
        private set
    private var stats = MatchStats.empty(1)
    /** The results of the last finished match while they are on screen. */
    var finale: Finale? = null
        private set
    private var key = ""
    var epoch: String = UUID.randomUUID().toString()
        private set
    var remote = false
        private set
    var preferredBots: Int? = null
        private set
    val bots get() = (preferredBots ?: 1).coerceIn(0, maxBots)
    var saved: Saved? = null
        private set
    var loaded = false
        private set
    var motion = true
    var foreground = true
        private set
    var rolling: AnimatedRoll? = null
        private set
    private var rollId = 0
    var shakeQ = 0f
        private set
    var samplingId = 0
        private set
    private var lastShakeAt = -1000L
    private var lastRattleAt = -1000L
    private var matchMs = 0L
    private var runningAt: Long? = null
    var holdingOrder = emptyList<Int>()
        private set
    var award: ScoreAward? = null
        private set
    private var awardId = 0

    val connected get() = members.count { it.online }
    val remoteRequired get() = connected == 0
    val hasRemote get() = remote || remoteRequired
    val filledRooms get() = (if (hasRemote) 1 else 0) + connected.coerceAtMost(CAPACITY - if (hasRemote) 1 else 0)
    val maxBots get() = CAPACITY - filledRooms
    val activeSeat get() = if (game?.finished == false) seats.getOrNull(game!!.active) else null
    val localTurn get() = activeSeat?.local == true
    val busy get() = rolling != null

    fun initialize(value: JSONObject?) {
        if (loaded) return
        saved = Saved.parse(value)
        loaded = true
        update()
    }

    fun roster(next: List<Member>) {
        val old = members
        if (old == next) return
        members = next
        // Rotating the action epoch retires a disconnected participant's final gesture, not a game turn.
        if (old.map { it.id to it.online } != next.map { it.id to it.online }) {
            resetShake()
            renew()
        }
        update()
    }

    fun presence(id: String, present: Boolean) {
        roster(members.map { if (it.id == id) it.copy(online = present) else it })
    }

    fun setup(): String? {
        if (page != Page.MENU) return "phase"
        page = Page.SETUP
        changed()
        return null
    }

    fun configureRemote(): String? {
        if (page != Page.SETUP) return "phase"
        if (remoteRequired) return "players"
        remote = !remote
        changed()
        return null
    }

    fun configureBots(n: Int): String? {
        if (page != Page.SETUP) return "phase"
        if (n !in 0..maxBots) return "bad"
        preferredBots = n
        changed()
        return null
    }

    fun restoreTablePrefs(savedBots: Int?) {
        preferredBots = savedBots?.takeIf { it in 0 until CAPACITY }
    }

    fun help(): String? {
        if (page != Page.MENU && page != Page.PAUSE && page != Page.SETUP) return "phase"
        fromHelp = page
        page = Page.HELP
        changed()
        return null
    }

    fun back(): String? = when (page) {
        Page.SETUP -> { page = Page.MENU; changed(); null }
        Page.HELP -> { page = fromHelp; changed(); null }
        Page.PAUSE -> resume()
        Page.PLAY -> pause()
        else -> "phase"
    }

    fun start(localName: String, botName: (Int) -> String, overwrite: Boolean = false): String? {
        if (!loaded || page !in listOf(Page.MENU, Page.SETUP, Page.RESULTS)) return "phase"
        if (saved != null && page != Page.RESULTS && !overwrite) return "saved"
        val wanted = mutableListOf<Seat>()
        if (hasRemote) wanted += Seat(LOCAL, localName, color(wanted.size), bot = false, local = true)
        for (person in members.filter { it.online }.take(CAPACITY - wanted.size)) {
            wanted += Seat(person.id, person.name.take(100).ifBlank { "?" }, color(wanted.size), bot = false, local = false)
        }
        repeat(bots.coerceIn(0, CAPACITY - wanted.size)) { idx ->
            wanted += Seat(BOT + idx, botName(idx + 1), color(wanted.size), bot = true, local = false)
        }
        if (wanted.isEmpty() || wanted.none { !it.bot }) return "players"
        seats = wanted.toList()
        key = UUID.randomUUID().toString()
        matchMs = 0
        finale = null
        game = Match.newGame(wanted.size, freshSeed())
        stats = MatchStats.empty(wanted.size)
        beginPlay()
        persist()
        return null
    }

    fun resumeSaved(): String? {
        if (!loaded || page != Page.MENU) return "phase"
        val value = saved ?: return "phase"
        seats = value.seats
        key = value.id
        matchMs = value.playedMs
        game = value.rules
        stats = value.stats
        holdingOrder = heldIndices(value.rules.held)
        beginPlay(clearHolds = false)
        return null
    }

    private fun beginPlay(clearHolds: Boolean = true) {
        resetShake()
        cancelRoll()
        if (clearHolds) holdingOrder = emptyList()
        page = Page.PLAY
        runClock()
        changed()
        scheduleBot()
    }

    fun pause(): String? {
        if (page != Page.PLAY) return "phase"
        page = Page.PAUSE
        freeze()
        changed()
        return null
    }

    fun resume(): String? {
        if (page != Page.PAUSE || game == null || game!!.finished) return "phase"
        page = Page.PLAY
        runClock()
        changed()
        scheduleBot()
        return null
    }

    fun setForeground(value: Boolean) {
        if (value == foreground) return
        foreground = value
        if (!value) {
            freeze()
            persist()
            renew()
        } else if (page == Page.PLAY) {
            runClock()
            scheduleBot()
        }
        changed()
    }

    fun menu(keep: Boolean): String? {
        if (page != Page.PAUSE && page != Page.RESULTS) return "phase"
        if (page == Page.PAUSE) {
            if (keep) persist() else clearSave()
        }
        freeze()
        game = null
        finale = null
        seats = emptyList()
        page = Page.MENU
        changed()
        return null
    }

    fun save() {
        if (game?.finished == false) persist()
    }

    fun close() {
        freeze()
        clearAward()
    }

    /** The picture of a player connected right now, null for everyone else (the initial shows). */
    fun avatar(id: String): String? = members.firstOrNull { it.id == id && it.online }?.avatar?.takeIf { it.isNotEmpty() }

    fun online(seat: Seat): Boolean = seat.bot || seat.local || members.any { it.id == seat.id && it.online }

    fun move(player: String, op: String, stamp: String, index: Int): String? {
        if (page != Page.PLAY || !foreground) return "phase"
        val m = game ?: return "phase"
        val who = seats.getOrNull(m.active) ?: return "phase"
        if (who.id != player || !online(who)) return "forbidden"
        if (epoch != stamp) return "stale"
        if (busy) return "cooldown"
        return when (op) {
            "roll" -> if (!m.canRoll || m.held == ALL_HELD) "phase" else roll(m)
            "hold" -> if (index !in 0..4 || !m.canHold) "phase" else setHold(m, m.held xor (1 shl index))
            "score" -> if (index !in 0..12 || m.options.getOrElse(index) { -1 } < 0) "bad" else score(m, index)
            else -> "bad"
        }
    }

    fun moveLocal(op: String, index: Int = -1): String? = move(LOCAL, op, epoch, index)

    /** Unreliable preview only. Never rebuild the skin or echo every sample to the phones. */
    fun sample(player: String, stamp: String, strength: Double, x: Double = Double.NaN, y: Double = Double.NaN) {
        val m = game ?: return
        val seat = activeSeat ?: return
        if (page != Page.PLAY || !foreground || busy || seat.id != player || seat.bot || seat.local ||
            !online(seat) || stamp != epoch || !m.canRoll || m.held == ALL_HELD || !strength.isFinite()) return
        if (strength <= 0.0) return resetShake()
        val now = SystemClock.uptimeMillis()
        // The current phone coalesces at 18 Hz. Do not lose the last reversal
        // when Wi-Fi delivers two positions together. Invalidations coalesce on TV.
        val positioned = x.isFinite() && y.isFinite()
        if (!positioned && now - lastShakeAt < 72) return
        lastShakeAt = now
        shakeQ = strength.coerceIn(.01, 1.0).toFloat()
        samplingId = if (samplingId == Int.MAX_VALUE) 1 else samplingId + 1
        // A still-open 1.0.1 controller only sends strength.
        val dx = if (positioned) x.coerceIn(-1.0, 1.0).toFloat() else if (samplingId % 2 == 0) shakeQ else -shakeQ
        val dy = if (positioned) y.coerceIn(-1.0, 1.0).toFloat() else -.6f * shakeQ
        output.cup(shakeQ, dx, dy)
        if (shakeQ > .15f && now - lastRattleAt >= 215) {
            lastRattleAt = now
            output.play("cup_rattle")
        }
        main.removeCallbacks(shakeExpiry)
        main.postDelayed(shakeExpiry, 190)
    }

    fun cancel(player: String, stationNeutral: Boolean, stamp: String) {
        if (activeSeat?.id != player || (!stationNeutral && stamp != epoch)) return
        resetShake()
    }

    private val shakeExpiry = Runnable { resetShake() }
    private fun resetShake() {
        if (shakeQ == 0f) return
        main.removeCallbacks(shakeExpiry)
        shakeQ = 0f
        lastShakeAt = -1000L
        output.cup(0f, 0f, 0f)
    }

    private fun roll(before: Match): String? {
        val next = before.roll(before.active, before.revision) ?: return "bad"
        resetShake()
        clearAward()
        game = next
        stats = stats.rolled(before, next)
        val started = SystemClock.uptimeMillis()
        rollId = if (rollId == Int.MAX_VALUE) 1 else rollId + 1
        val animation = AnimatedRoll(rollId, freshSeed().toInt(), before.dice.toList(), next.dice.toList(), before.held, started)
        rolling = animation
        output.play("dice_throw")
        main.postDelayed(impactCue, 240)
        main.postDelayed(settleCue, 680)
        main.postDelayed(rollSettled, ROLL_MS)
        changed()
        persist()
        return null
    }

    private val rollSettled = Runnable {
        rolling = null
        update()
        scheduleBot()
    }
    private val impactCue = Runnable { if (rolling != null && foreground && page == Page.PLAY) output.play("dice_impact") }
    private val settleCue = Runnable { if (rolling != null && foreground && page == Page.PLAY) output.play("dice_settle") }

    private fun cancelRoll() {
        main.removeCallbacks(rollSettled)
        main.removeCallbacks(impactCue)
        main.removeCallbacks(settleCue)
        rolling = null
    }

    private fun setHold(before: Match, mask: Int): String? {
        if (before.held == mask) return "bad"
        val next = before.hold(before.active, before.revision, mask) ?: return "bad"
        resetShake()
        val newlyHeld = heldIndices(next.held and before.held.inv())
        holdingOrder = holdingOrder.filter { next.held and (1 shl it) != 0 } + newlyHeld
        game = next
        output.play(if (newlyHeld.isEmpty()) "release" else "hold")
        changed()
        persist()
        return null
    }

    private fun score(before: Match, row: Int): String? {
        val next = before.score(before.active, before.revision, row) ?: return "bad"
        resetShake()
        game = next
        stats = stats.scored(before, next)
        holdingOrder = emptyList()
        val previousCard = before.cards[before.active]
        val newCard = next.cards[before.active]
        val extra = (newCard.yahtzeeBonus - previousCard.yahtzeeBonus) + (newCard.upperBonus - previousCard.upperBonus)
        awardId = if (awardId == Int.MAX_VALUE) 1 else awardId + 1
        award = ScoreAward(awardId, before.active, row, newCard.rows[row], extra, SystemClock.uptimeMillis())
        main.removeCallbacks(awardExpiry)
        main.postDelayed(awardExpiry, 1130)
        output.play(when {
            newCard.yahtzeeBonus > previousCard.yahtzeeBonus || newCard.upperBonus > previousCard.upperBonus -> "bonus"
            row == 11 && newCard.rows[row] == 50 -> "yahtzee"
            else -> "score"
        })
        if (next.finished) finish(next) else {
            changed()
            persist()
            scheduleBot(930)
        }
        return null
    }

    private val awardExpiry = Runnable { clearAward(); update() }
    private fun clearAward() { main.removeCallbacks(awardExpiry); award = null }

    private fun finish(result: Match) {
        val duration = playedMs() / 1000L
        page = Page.RESULTS
        freeze(stopSound = false)
        clearSave()
        finale = Finale(key, seats, result.cards, stats.seats, SystemClock.uptimeMillis() + Finale.SETTLE, duration).also(output::finished)
        val winners = result.winners.toSet()
        val people = buildMap {
            seats.forEachIndexed { index, seat ->
                if (!seat.bot && !seat.local) put(seat.id, if (index in winners) {
                    if (winners.size > 1) "draw" else "win"
                } else "loss")
            }
        }
        if (people.isNotEmpty()) output.scored(key, people, duration.toInt())
        changed()
    }

    private val runBot = Runnable {
        val m = game ?: return@Runnable
        if (page != Page.PLAY || !foreground || busy || activeSeat?.bot != true) return@Runnable
        val pick = Bot.decide(m)
        if (pick.row >= 0) score(m, pick.row)
        else {
            if (m.canHold && pick.holdMask != m.held && setHold(m, pick.holdMask) == null) {
                main.postDelayed(throwBot, 225)
            } else if (m.canRoll && m.held != ALL_HELD) roll(m)
            else Bot.bestRow(m).takeIf { it >= 0 }?.let { score(m, it) }
        }
    }

    private val throwBot = Runnable {
        val m = game ?: return@Runnable
        if (page != Page.PLAY || !foreground || busy || activeSeat?.bot != true) return@Runnable
        if (m.canRoll && m.held != ALL_HELD) roll(m)
        else Bot.bestRow(m).takeIf { it >= 0 }?.let { score(m, it) }
    }

    private fun scheduleBot(delay: Long = 520) {
        main.removeCallbacks(runBot)
        main.removeCallbacks(throwBot)
        if (page == Page.PLAY && foreground && !busy && activeSeat?.bot == true) main.postDelayed(runBot, delay)
    }

    private fun freeze(stopSound: Boolean = true) {
        runningAt?.let { matchMs = playedMs() }
        runningAt = null
        resetShake()
        cancelRoll()
        main.removeCallbacks(runBot)
        main.removeCallbacks(throwBot)
        if (stopSound) { clearAward(); output.silence() }
    }
    private fun runClock() { if (foreground && runningAt == null) runningAt = SystemClock.uptimeMillis() }
    private fun playedMs() = (matchMs + (runningAt?.let { SystemClock.uptimeMillis() - it } ?: 0L)).coerceIn(0L, MAX_DURATION)
    private fun persist() {
        val m = game ?: return
        if (m.finished) return
        val value = Saved(key, m, seats, playedMs(), stats)
        saved = value
        output.store(value.json())
    }
    private fun clearSave() { saved = null; output.store(null) }
    private fun renew() { epoch = UUID.randomUUID().toString() }
    private fun changed() { renew(); update() }
    private fun update() { output.paint(); output.publish() }
    private fun color(index: Int) = PALETTE[index % PALETTE.size]
    private fun heldIndices(mask: Int) = (0..4).filter { mask and (1 shl it) != 0 }

    fun snapshot(player: String?): JSONObject {
        val m = game
        val entry = members.firstOrNull { it.id == player && it.online }
        val index = if (entry == null) -1 else seats.indexOfFirst { it.id == player }
        val scoring = page == Page.PLAY && foreground && !busy && m != null && !m.finished
        val playing = scoring && index >= 0 && m?.active == index
        // Everyone can see the active seat's public dice and score card. Only that seat can commit a score.
        val points = JSONArray((if (scoring) requireNotNull(m).options else List(13) { -1 }).map {
            if (it >= 0) it else JSONObject.NULL
        })
        // Opening TV help over a paused game must not retire the existing station match.
        val projectedPage = when {
            page == Page.RESULTS -> "play"
            page == Page.HELP && m != null -> "pause"
            else -> page.phone
        }
        val view = JSONObject().put("s", projectedPage)
            .put("t", epoch).put("a", if (m?.finished == false) m.active else -1)
            .put("round", m?.round ?: 1).put("rolls", m?.rolls ?: 0).put("dice", JSONArray(m?.dice ?: List(5) { 0 }))
            .put("held", JSONArray(List(5) { i -> ((m?.held ?: 0) and (1 shl i)) != 0 }))
            .put("holdOrder", JSONArray(holdingOrder)).put("scorePreview", points)
            .put("admin", entry?.admin == true && page != Page.HELP)
            .put("config", JSONObject().put("remote", hasRemote).put("bots", bots.coerceAtMost(maxBots)).put("connected", connected)
                .put("cap", CAPACITY).put("maxBots", maxBots).put("saved", saved != null).put("remoteRequired", remoteRequired)
                .put("ready", loaded))
            // "seat" is the existing GameCenter ownership field; "at" is the controller's local seat index.
            .put("me", JSONObject().put("at", index).put("seat", if (index >= 0) index else JSONObject.NULL).put("active", playing)
                .put("canRoll", playing && m!!.canRoll && m.held != ALL_HELD)
                .put("canHold", playing && m!!.canHold).put("bonus", if (playing) m!!.bonus else 0)
                .put("eligible", if (playing) points else JSONArray(List(13) { JSONObject.NULL })))
        view.put("seats", JSONArray(seats.mapIndexed { i, seat ->
            val card = m?.cards?.getOrNull(i)
            JSONObject().put("n", seat.name).put("c", seat.color).put("bot", seat.bot).put("online", online(seat))
                .apply { output.sticker(seat.id)?.let { put("st", it) } }
                .put("scores", JSONArray(card?.rows?.map { if (it >= 0) it else JSONObject.NULL }.orEmpty()))
                .put("upper", card?.upper ?: 0).put("lower", card?.lower ?: 0).put("bonus", card?.upperBonus ?: 0)
                .put("joker", card?.yahtzeeBonus ?: 0).put("total", card?.total ?: 0)
                .put("avatar", avatar(seat.id))
        }))
        rolling?.let { e -> view.put("roll", JSONObject().put("id", e.id).put("seed", e.seed)
            .put("from", JSONArray(e.from)).put("to", JSONArray(e.to)).put("held", JSONArray(List(5) { e.mask and (1 shl it) != 0 }))
            .put("ms", ROLL_MS).put("age", (SystemClock.uptimeMillis() - e.began).coerceIn(0, ROLL_MS))) }
        view.put("shake", JSONObject().put("id", samplingId).put("q", shakeQ.toDouble()))
        award?.let { e -> view.put("award", JSONObject().put("id", e.id).put("seat", e.seat).put("row", e.row)
            .put("pts", e.points).put("bonus", e.bonus).put("age", (SystemClock.uptimeMillis() - e.began).coerceIn(0, 1130))) }
        if (page == Page.RESULTS && m?.finished == true) view.put("phase", "finished").put("podium", true)
            .put("res", JSONObject().put("winner", JSONArray(m.winners)).put("seconds", playedMs() / 1000L))
            .apply { finale?.let { put("fin", it.json(SystemClock.uptimeMillis())) } }
        return view
    }
}
