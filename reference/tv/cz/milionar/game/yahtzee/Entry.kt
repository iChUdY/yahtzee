package cz.milionar.game.yahtzee

import android.animation.ValueAnimator
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.view.KeyEvent
import cz.milionar.gamesdk.GameScore
import cz.milionar.gamesdk.PlayerPanel
import cz.milionar.gamesdk.InitialMenu
import cz.milionar.gamesdk.Protocol
import cz.milionar.gamesdk.objects
import cz.milionar.plugin.ManagedPlugin
import cz.milionar.plugin.MessageHandler
import cz.milionar.plugin.PluginHost
import cz.milionar.plugin.Reply
import cz.milionar.plugin.SkinWindow
import cz.milionar.plugin.WindowEvents
import org.json.JSONArray
import cz.milionar.gamesdk.PhoneMenu
import cz.milionar.game.yahtzee.logic.Hall
import org.json.JSONObject

/** All state-changing calls enter the existing GameCenter lease and run in the TV main queue. */
class Entry : ManagedPlugin, WindowEvents {
    private val connectedPhones = cz.milionar.gamesdk.ConnectedPhones(6)
    private val pages = cz.milionar.gamesdk.GamePage({ window }, { text("back") })

    private lateinit var host: PluginHost
    private lateinit var owner: MessageHandler
    private lateinit var match: TableMatch
    private lateinit var effects: TableSound
    private lateinit var music: GameScore
    private lateinit var table: TvTable
    private lateinit var lobby: TableLobby
    private lateinit var keeper: HallKeeper
    private lateinit var results: FinaleScreen
    private var copy: FinaleCopy? = null
    /** 0: no jingle yet, 1: playing, 2: done or music off (the menu theme follows quietly). */
    private var jingle = 0
    private var shownView = ""
    private var lastPlay: TvState? = null
    private var window: SkinWindow? = null
    private val ui = Handler(Looper.getMainLooper())
    private val initialMenu = InitialMenu()
    private var lang = "en"
    private var showJoin = false
    private val phoneMenu = PhoneMenu()
    private var phoneLeave = false
    private var phoneLeaveEpoch = ""
    private var join: String? = null
    @Volatile private var live = false
    private var visible = true
    private var modal = false
    private var audioEdited = false
    private var musicEdited = false
    private var botsEdited = false
    private var musicEnabled = true
    private var prefsReady = false
    private var shown: TableMatch.Page? = null
    private var activeTurn = ""
    private var control = CUP
    private var returnFocus = ""
    private var lastAction = ""
    private var localSelection = -1
    private var localSelectionEpoch = ""
    private val portraits = mutableMapOf<String, Pair<String, Bitmap>>()
    private val avatarKeys = mutableMapOf<String, String>()
    private val textures = mutableMapOf<String, String>()

    override fun start(host: PluginHost) { this.host = host }
    override fun connect(owner: MessageHandler) { this.owner = owner; live = true }

    override fun message(json: String, reply: Reply) {
        val msg = runCatching { Protocol.parse(json) }.getOrElse { return reply.failed("bad", "") }
        ui.post {
            connectedPhones.receive(msg)
            if (pages.receive(msg, reply)) return@post
            if (!live) { reply.failed("closed", ""); return@post }
            runCatching {
                when (msg.getString("type")) {
                    "attach" -> { open(msg); reply.ok(Protocol.command("attached").toString()) }
                    "group" -> { if (::match.isInitialized) roster(msg); reply.ok("{}") }
                    "presence" -> {
                        if (::match.isInitialized) match.presence(msg.optString("player"), msg.optBoolean("present") && !msg.optBoolean("expelled"))
                        reply.ok("{}")
                    }
                    Protocol.REFRESH_VIEW -> if (!::match.isInitialized) reply.failed("phase", "")
                    else reply.ok(JSONObject().put("view", phoneView(msg.optString("player"))).toString())
                    "input" -> {
                        val code = if (::match.isInitialized) input(msg) else "phase"
                        if (code == null) reply.ok("{}") else reply.failed(code, "")
                    }
                    "suspend" -> {
                        visible = false
                        if (::match.isInitialized) { match.setForeground(false); table.clear() }
                        reply.ok("{}")
                    }
                    "resume" -> {
                        visible = true
                        if (::match.isInitialized) match.setForeground(true)
                        reply.ok("{}")
                    }
                    else -> reply.failed("unsupported", "")
                }
            }.onFailure { error ->
                // User data/envelopes never go in logs.
                if (msg.optString("type") == "attach") host.log().error("Cannot open the Yahtzee table", error)
                reply.failed(if (msg.optString("type") == "attach") "window" else "bad", "")
            }
        }
    }

    private fun open(message: JSONObject) {
        val group = message.getJSONObject("group")
        if (window != null) { roster(group); return }
        lang = message.optString("lang").takeIf { it == "cs" || it == "sk" || it == "en" } ?: "en"
        effects = TableSound(host.context()).also { it.audible = false }
        music = GameScore(host.context(), serialAssets = setOf(OPENING), finished = { asset ->
            if (asset == JINGLE) ui.post { if (live && jingle == 1) { jingle = 2; repaint() } }
        })
        table = TvTable(host.context()) { lang }
        lobby = TableLobby(host.context())
        keeper = HallKeeper({ send(Protocol.command("store").put("op", "put").put("key", "hall").put("value", it)) }) {
            ui.post { if (live) { repaint(); publish() } }
        }
        results = FinaleScreen(ui, TvFinale(host.context(), table.scene).apply {
            photo = { id -> portraits[id]?.second }
            sticker = { id -> keeper.sticker(id) }
            covering = { table.covered = it }
        }, object : FinaleScreen.Host {
            override fun cue(name: String) { if (visible && effects.audible) effects.play(name) }
            override fun jingle(): Boolean {
                jingle = if (musicOn()) 1 else 2
                if (jingle == 1) music.playOnce(JINGLE, .5f)
                return jingle == 1
            }
            override fun changed() { repaint(); publish() }
        })
        match = TableMatch(ui, object : TableMatch.Output {
            override fun paint() = repaint()
            override fun cup(q: Float, x: Float, y: Float) = table.preview(q, x, y)
            override fun publish() = this@Entry.publish()
            override fun store(value: JSONObject?) {
                send(Protocol.command("store").put("op", "put").put("key", "table").put("value", value ?: JSONObject.NULL))
            }
            override fun scored(id: String, players: Map<String, String>, seconds: Int) {
                val times = JSONObject(players.mapValues { seconds })
                send(Protocol.command("result").put("match", id).put("outcomes", JSONObject(players))
                    .put("seconds", times).put("achievements", JSONArray()))
            }
            override fun play(cue: String) {
                if (!visible || !effects.audible) return
                effects.play(cue)
                when (cue) {
                    "cup_rattle" -> music.duck(230, .45f)
                    "dice_throw" -> music.duck(950, .36f)
                    "score" -> music.duck(380, .40f)
                    "bonus" -> music.duck(620, .35f)
                    "yahtzee" -> music.duck(950, .32f)
                }
            }
            override fun silence() = effects.halt()
            override fun finished(finale: Finale) {
                jingle = 0
                results.start(finale, match.motion)
                keeper.record(finale, System.currentTimeMillis())
            }
            override fun sticker(id: String) = keeper.sticker(id)
        })
        match.motion = Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled()
        val w = host.ui().window("Yahtzee", false, this)
        window = w
        initialMenu.begin {
            if (window === w) {
                repaint()
                if (match.page == TableMatch.Page.MENU && visible && !modal && !pages.active) w.focus("main")
            }
        }
        connectedPhones.bind { rows, empty ->
            w.property("noPhones", if (empty) text("noPhones") else null)
            w.items("connectedPhones", rows)
        }
        w.surface("lobby", lobby)
        w.surface("table", table)
        w.surface("finale", results.view)
        for (key in LABELS) w.property("t.$key", text(key))
        host.device().keepScreenOn(true)
        roster(group)
        ask(Protocol.command("store").put("op", "get").put("key", "table")) { value ->
            if (window === w) {
                match.initialize(value?.optJSONObject("value"))
                initialMenu.complete()
            }
        }
        ask(Protocol.command("store").put("op", "get").put("key", "hall")) { value ->
            val raw = value?.opt("value")
            if (window === w) keeper.loaded(raw is JSONObject || raw === JSONObject.NULL, raw)
        }
        ask(Protocol.command("store").put("op", "get").put("key", "prefs")) { value ->
            // The station returns {value:null} for a new player. A failed read is
            // different: never play or overwrite a possibly muted saved preference.
            val raw = value?.opt("value")
            if (raw is JSONObject || raw === JSONObject.NULL) {
                val prefs = raw as? JSONObject
                if (!audioEdited) effects.audible = prefs?.optBoolean("audio", true) ?: true
                if (!musicEdited) musicEnabled = prefs?.optBoolean("music", true) ?: true
                match.restoreTablePrefs(
                    if (botsEdited) match.preferredBots else prefs?.optInt("bots", -1),
                )
                prefsReady = true
                if (audioEdited || musicEdited || botsEdited) savePrefs()
            }
            repaint()
        }
        repaint()
    }

    private fun roster(roster: JSONObject) {
        join = roster.optString("join").takeIf { it.startsWith("http://") || it.startsWith("https://") }
        val allowed = roster.optJSONArray("players")?.objects().orEmpty().take(24)
        val keep = mutableSetOf<String>()
        val players = allowed.mapNotNull { item ->
            val id = item.optString("id").takeIf { it.isNotBlank() && it.length <= 160 && !it.startsWith("_yahtzee_") } ?: return@mapNotNull null
            keep += id
            val avatar = item.optString("avatar").takeIf { AVATAR.matches(it) }.orEmpty()
            item.optString("avatarTexture").takeIf { it.isNotBlank() && item.optBoolean("present") }
                ?.let { textures[id] = it } ?: textures.remove(id)
            if (avatarKeys[id] != avatar) {
                avatarKeys[id] = avatar
                portraits.remove(id)
                lobby.setPortrait(id, null)
                if (avatar.isNotEmpty() && item.optBoolean("present")) {
                    ask(Protocol.command("portrait").put("player", id)) { raw ->
                        if (avatarKeys[id] == avatar) {
                            val encoded = raw?.optString("jpeg").orEmpty().takeIf { it.length in 1..64000 }
                            encoded?.let { runCatching { readAvatar(it) }.getOrNull() }?.let { picture ->
                                portraits[id] = avatar to picture
                                lobby.setPortrait(id, picture)
                                repaint()
                            }
                        }
                    }
                }
            }
            TableMatch.Member(id, item.optString("name").take(100).ifBlank { text("guest") },
                item.optInt("color") or 0xff000000.toInt(), item.optBoolean("present"), item.optBoolean("admin"), avatar)
        }.distinctBy { it.id }
        textures.keys.retainAll(keep)
        for (removed in avatarKeys.keys.filterNot { it in keep }) {
            avatarKeys.remove(removed)
            portraits.remove(removed)
            lobby.setPortrait(removed, null)
        }
        match.roster(players)
        repaint()
    }

    private fun readAvatar(encoded: String): Bitmap? {
        val s = encoded.substringAfter("data:image/jpeg;base64,", encoded)
        val bytes = Base64.decode(s, Base64.NO_WRAP)
        if (bytes.size > 46000 || bytes.size < 3 || bytes[0] != 0xff.toByte() || bytes[1] != 0xd8.toByte()) return null
        val limits = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, limits)
        if (limits.outWidth !in 1..256 || limits.outHeight !in 1..256) return null
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    }

    private fun input(msg: JSONObject): String? {
        val member = msg.optString("player")
        val payload = msg.optJSONObject("payload") ?: JSONObject()
        val op = payload.optString("op")
        val clock = payload.optString("t")
        val at = payload.optInt("at", -1)
        when (msg.optString("kind")) {
            "sample" -> {
                if (!modal && op == "shake") match.sample(member, clock, payload.optDouble("q"),
                    payload.optDouble("x"), payload.optDouble("y"))
                return null
            }
            "cancel" -> {
                match.cancel(member, msg.optBoolean("serverNeutral"), clock)
                return null
            }
            "action" -> Unit
            else -> return "bad"
        }
        if (modal || !visible) return "phase"
        if (op in MOVES) return match.move(member, op, clock, at)
        val admin = msg.optBoolean("admin") && match.members.any { it.id == member && it.online && it.admin }
        if (!admin) return "forbidden"
        if (op == "menuAction") {
            if (pages.active) return "phase"
            val route = payload.optString("route")
            if (route != match.page.name.lowercase()) return "phase"
            return phoneMenu.invoke(route, payload.optString("revision"), payload.optString("row"),
                PhoneMenu.Role.ADMIN, ::phoneMenuAction).also { publish() }
        }
        if (clock != match.epoch) return "stale"
        return when (op) {
            "setup" -> match.setup()
            "remote" -> match.configureRemote()
            "bots" -> setBots(at)
            "back" -> if (match.page == TableMatch.Page.SETUP) match.back() else "phase"
            "start" -> if (match.page in listOf(TableMatch.Page.MENU, TableMatch.Page.SETUP)) begin() else "phase"
            "resumeSaved" -> match.resumeSaved()
            "pause", "pauseGame" -> if (!pages.active && match.page == TableMatch.Page.PLAY) match.pause() else "phase"
            "resume" -> match.resume()
            "rematch" -> if (match.page == TableMatch.Page.RESULTS) begin() else "phase"
            "menu" -> match.menu(true)
            else -> "unsupported"
        }
    }

    private fun begin(overwrite: Boolean = false): String? =
        match.start(text("tvPlayer"), { text("bot", "n" to it) }, overwrite)

    private fun phoneView(player: String?): JSONObject {
        val role = if (visible && !modal && !pages.active && match.members.any { it.id == player && it.online && it.admin })
            PhoneMenu.Role.ADMIN else PhoneMenu.Role.VIEWER
        return match.snapshot(player).put("phoneMenu", phoneMenu.view(role))
            .put("phonePause", role == PhoneMenu.Role.ADMIN && match.page == TableMatch.Page.PLAY)
            .apply { if (match.page == TableMatch.Page.MENU || match.page == TableMatch.Page.RESULTS) put("hall", keeper.phone(text("tvPlayer"), match::avatar)) }
    }

    private fun publish() {
        if (!live || !::match.isInitialized) return
        val public = phoneView(null)
        send(Protocol.command("view").put("to", "*").put("view", public))
        for (person in match.members.filter { it.online }) {
            send(Protocol.command("view").put("to", JSONArray(listOf(person.id))).put("view", phoneView(person.id)))
        }
    }

    private fun tableState(): TvState {
        val last = lastPlay
        if (match.page == TableMatch.Page.RESULTS && last != null) return ending(last)
        return playState().also { if (match.page == TableMatch.Page.PLAY) lastPlay = it }
    }

    /** The last throw stays on the table under the last score's flash until the results cover it. */
    private fun ending(last: TvState) = last.copy(seats = tableSeats(), eligible = IntArray(13) { -1 }, focus = -1, roll = null, q = 0f,
        note = text("final"), paused = !visible, award = tableAward())

    private fun tableSeats() = match.seats.mapIndexed { i, seat ->
        val card = match.game?.cards?.getOrNull(i)
        TvSeat(seat.name, card?.rows?.toIntArray() ?: IntArray(13) { -1 },
            card?.total ?: 0, card?.upper ?: 0, card?.lower ?: 0,
            card?.upperBonus ?: 0, card?.yahtzeeBonus ?: 0, portraits[seat.id]?.second, seat.bot, match.online(seat), seat.color,
            if (seat.bot || seat.local) null else keeper.sticker(seat.id))
    }

    private fun tableAward() = match.award?.takeIf { match.motion }?.let {
        TvAward(it.id.toString(), it.seat, it.row, it.points, (SystemClock.uptimeMillis() - it.began).coerceIn(0, 1130).toInt())
    }

    private fun playState(): TvState {
        val m = match.game
        val active = m?.active ?: -1
        val enabled = match.localTurn && match.page == TableMatch.Page.PLAY && !match.busy && !modal
        val selector = if (match.page == TableMatch.Page.PLAY && !modal) if (enabled) control else if (control == PAUSE) PAUSE else -1 else -1
        // A roll is part of gameplay. Android system animation scale only controls
        // decorative flourishes (score flash and transitions), never the dice.
        val animation = match.rolling?.let {
            TvRoll(it.id.toString(), it.seed, it.from.toIntArray(), it.to.toIntArray(), BooleanArray(5) { p -> it.mask and (1 shl p) != 0 },
                TableMatch.ROLL_MS.toInt(), (SystemClock.uptimeMillis() - it.began).coerceIn(0, TableMatch.ROLL_MS).toInt())
        }
        val note = when {
            localSelection in 0..12 && localSelectionEpoch == match.epoch -> text("confirmScore", "n" to text("row$localSelection"))
            m?.finished == true -> text("final")
            match.busy -> text("rolling")
            match.activeSeat?.let { !match.online(it) } == true -> text("away")
            selector in FIRST_SCORE..LAST_SCORE -> ""
            m?.rolls == 0 -> text("rollHint")
            m?.canRoll == false -> text("scoreHint")
            else -> text("holdHint")
        }
        return TvState(tableSeats(), active, m?.dice?.toIntArray() ?: IntArray(5),
            BooleanArray(5) { ((m?.held ?: 0) and (1 shl it)) != 0 },
            if (match.busy) IntArray(13) { -1 } else m?.options?.toIntArray() ?: IntArray(13) { -1 },
            m?.rolls ?: 0, selector, animation, match.shakeQ, note, match.page != TableMatch.Page.PLAY || !visible,
            match.holdingOrder.toIntArray(), tableAward())
    }

    private fun repaint() {
        val w = window ?: return
        val screen = match.page
        if (screen != TableMatch.Page.RESULTS && results.finale != null) results.clear()
        if (screen != TableMatch.Page.MENU && results.fromMenu) results.back()
        when {
            !musicOn() -> {
                music.pause()
                // An interrupted jingle never reports its end.
                if (jingle == 1) jingle = 2
            }
            screen == TableMatch.Page.RESULTS -> when (jingle) { 0 -> music.pause(); 2 -> music.play(OPENING, .16f) }
            else -> music.play(if (screen == TableMatch.Page.MENU || screen == TableMatch.Page.SETUP || screen == TableMatch.Page.HELP && match.game == null) OPENING else "music/snowglass.ogg", if (!modal && screen in setOf(TableMatch.Page.MENU, TableMatch.Page.PLAY) && !results.fromMenu) .34f else .16f)
        }
        val m = match.game
        val phase = when (screen) {
            TableMatch.Page.MENU -> if (results.fromMenu) "records" else "menu"
            TableMatch.Page.SETUP -> "setup"
            TableMatch.Page.HELP -> "help"
            TableMatch.Page.PLAY -> "play"
            TableMatch.Page.PAUSE -> "pause"
            TableMatch.Page.RESULTS -> when (results.mode) {
                TvFinale.Mode.DETAILS -> "details"
                TvFinale.Mode.RECORDS -> "records"
                TvFinale.Mode.RESULTS -> "results"
            }
        }
        w.property("page", phase)
        finaleView(w, phase)
        w.property("board", if (m != null && screen != TableMatch.Page.MENU && screen != TableMatch.Page.SETUP) "yes" else "no")
        if (shown != screen) showJoin = false
        w.property("qr", join.takeIf { showJoin })
        w.property("prefs", text(if (effects.audible) "enabled" else "disabled"))
        w.property("config", text("config", "humans" to match.filledRooms, "bots" to match.bots.coerceAtMost(match.maxBots), "total" to TableMatch.CAPACITY))
        if (screen == TableMatch.Page.PLAY) {
            val identity = m?.let { "${it.turn}:${it.active}" }.orEmpty()
            if (shown != screen || activeTurn != identity) {
                activeTurn = identity
                control = if (match.localTurn) CUP else PAUSE
            }
            if (localSelectionEpoch != match.epoch) localSelection = -1
            if (match.localTurn && !match.busy && control == CUP && m?.canRoll == false) {
                val eligible = m.options.indexOfFirst { it > 0 }.takeIf { it >= 0 } ?: m.options.indexOfFirst { it == 0 }
                control = if (m.canHold) FIRST_DIE else if (eligible >= 0) FIRST_SCORE + eligible else PAUSE
            }
        }
        if (m != null) table.update(tableState())
        else table.clear()
        if (screen == TableMatch.Page.MENU) {
            val group = match.members.mapIndexed { i, person -> PlayerPanel.Member(
                person.id, person.name, person.color, person.online, person.admin,
                i >= TableMatch.CAPACITY - if (match.hasRemote) 1 else 0
            ) }
            lobby.roster(group, text("connected"), text("capacity", "max" to TableMatch.CAPACITY), text("joinHint"), join != null, showJoin)
            w.items("main", if (initialMenu.waiting) "[]" else JSONArray(buildList {
                if (match.saved != null) add(row("saved", "continue", "save"))
                add(row("new", "new", "play"))
                add(row("join", "join", "qr"))
                add(row("players", "players", "users"))
                add(row("records", "records", "trophy"))
                add(row("help", "help", "info"))
            }).toString())
            w.property("initialMenuReady", if (initialMenu.waiting) null else "yes")
        } else lobby.roster(emptyList(), "", "", "", false, false)
        if (screen == TableMatch.Page.SETUP) {
            w.items("setup", JSONArray(listOf(
                row("start", "start", "play"),
                row("remote", "tvPlayer", "tv", text(if (match.hasRemote) "enabled" else "disabled")),
                row("bots", "bots", "users", match.bots.coerceAtMost(match.maxBots).toString()),
                row("join", "join", "qr"),
            )).toString())
        }
        if (screen != TableMatch.Page.PAUSE || phoneLeaveEpoch != match.epoch) phoneLeave = false
        if (screen == TableMatch.Page.PAUSE) {
            val rows = pauseRows()
            w.items("pause", JSONArray(rows.map { JSONObject().put("Key", it.key)
                .put("Label", it.label).put("Value", it.value).put("Icon", cz.milionar.gamesdk.tvIcon(it.icon))
            }).toString())
            if (phoneLeave) phoneMenu.show("pause", text("leaveTitle"), leaveRows())
            else phoneMenu.show("pause", text("pause"), rows, if (showJoin) text("joinHint") else "")
        } else if (screen == TableMatch.Page.MENU) {
            phoneMenu.show("menu", text("title"), listOf(PhoneMenu.Row("exit", text("exit"), "log_out")))
        } else if (screen == TableMatch.Page.HELP && match.game != null) {
            phoneMenu.show("help", text("help"), listOf(PhoneMenu.Row("help_back", text("back"), "back")), text("helpText"))
        } else phoneMenu.clear()
        if (shown != screen) {
            shown = screen
            w.keySounds(screen != TableMatch.Page.PLAY)
            when (screen) {
                TableMatch.Page.MENU -> if (!initialMenu.waiting) w.focus("main")
                TableMatch.Page.SETUP -> w.focus("setup")
                TableMatch.Page.HELP -> w.focus("help_back")
                TableMatch.Page.PAUSE -> w.focus("pause")
                TableMatch.Page.RESULTS -> Unit
                TableMatch.Page.PLAY -> w.focus("table")
            }
        }
    }

    override fun focus(id: String, itemJson: String?) {
        if (pages.active) return
        if (id.isNotBlank()) pages.origin = id
        val item = itemJson?.let { runCatching { JSONObject(it).optString("Key") }.getOrNull() }
        if (id == "hall_tabs" && item != null) { results.tab(if (item == "players") 1 else 0); repaint() }
        if (id == "hall_players" && item != null && results.profile != item) { results.profile = item; repaint() }

        if (id.isEmpty()) return
        lastAction = itemJson?.let { runCatching { JSONObject(it).optString("Key") }.getOrNull() }.orEmpty()
    }

    /** Shared semantic rows; the stable TV stylesheet still owns the TV layout. */
    private fun pauseRows() = listOf(
        PhoneMenu.Row("resume", text("resume"), "back"),
        PhoneMenu.Row("menu", text("leave"), "home"),
        PhoneMenu.Row("sound", text("sound"), "volume", text(if (effects.audible) "enabled" else "disabled")),
        PhoneMenu.Row("music", text("music"), "volume", text(if (musicEnabled) "enabled" else "disabled")),
        PhoneMenu.Row("join", text("join"), "qr"),
        PhoneMenu.Row("help", text("help"), "info"),
    )

    private fun leaveRows() = listOf(
        PhoneMenu.Row("leave_cancel", text("back"), "back"),
        PhoneMenu.Row("leave_save", text("saveLeave"), "save"),
        PhoneMenu.Row("leave_discard", text("discard"), "trash", danger = true),
    )

    private fun phoneMenuAction(key: String) {
        when (key) {
            "exit" -> click("exit", null)
            "menu" -> {
                phoneLeave = true
                phoneLeaveEpoch = match.epoch
                repaint()
            }
            "leave_cancel" -> { phoneLeave = false; repaint() }
            "leave_save", "leave_discard" -> {
                if (phoneLeave && phoneLeaveEpoch == match.epoch) error(match.menu(key == "leave_save"))
            }
            "help_back" -> { error(match.back()); window?.focus(returnFocus.ifBlank { "main" }) }
            else -> clickItem(key)
        }
    }

    private fun clickItem(key: String) {
        when (key) {
            "saved" -> error(match.resumeSaved())
            "new" -> error(match.setup())
            "start" -> {
                val problem = begin()
                if (problem == "saved") confirm("replaceTitle", "replaceBody", "start", match.epoch) { error(begin(true)) }
                else error(problem)
            }
            "remote" -> error(match.configureRemote())
            "bots" -> cycleBot(1, wrap = true)
            "join" -> { showJoin = !showJoin; repaint(); publish() }
            "players" -> send(Protocol.command("tv").put("action", "directory"))
            "resume" -> error(match.resume())
            "menu" -> if (match.page == TableMatch.Page.RESULTS) error(match.menu(true)) else quit()
            "sound" -> toggleAudio()
            "music" -> toggleMusic()
            "help" -> { returnFocus = if (match.page == TableMatch.Page.PAUSE) "pause" else "main"; error(match.help()) }
            "rematch" -> error(begin())
            "details" -> { results.details(); repaint() }
            "records" -> { results.records(match.page == TableMatch.Page.MENU); repaint() }
        }
    }

    override fun click(id: String, itemJson: String?) {
        if (pages.click(id, itemJson)) return
        pages.origin = id
        if (!::match.isInitialized || modal) return
        when (id) {
            "main", "setup", "pause", "result" -> itemJson?.let { runCatching { JSONObject(it).optString("Key") }.getOrNull() }?.let(::clickItem)
            "exit" -> if (match.page == TableMatch.Page.MENU) window?.close()
            "setup_back" -> error(match.back())
            "pause_back" -> error(match.resume())
            "help_back" -> { error(match.back()); window?.focus(returnFocus.ifBlank { "main" }) }
            "details_back", "hall_back" -> closeFinaleView()
            "hall_tabs" -> itemJson?.let { runCatching { JSONObject(it).optString("Key") }.getOrNull() }?.let {
                results.tab(if (it == "players") 1 else 0); repaint()
            }
        }
    }

    /** Back from details or records: to the results, or to the main menu that opened the records. */
    private fun closeFinaleView() {
        val menu = results.fromMenu
        if (!results.back()) return
        repaint()
        if (menu) window?.focus("main")
    }

    /** Window state of the end of match and the records; focus moves only when the view changes. */
    private fun finaleView(w: SkinWindow, phase: String) {
        val words = copy?.takeIf { it.lang == lang } ?: FinaleCopy(lang) { id, args ->
            text(id, *args.map { it.key to it.value }.toTypedArray())
        }.also { copy = it }
        val shownNow = results.open && (phase == "results" || phase == "details" || phase == "records")
        w.property("finale", if (shownNow) "yes" else null)
        val rest = !results.animating
        w.property("finaleRest", if (rest) "yes" else null)
        if (shownNow) results.paint(words, keeper.hall ?: Hall.EMPTY, match.motion)
        if (shownNow && phase == "results") {
            w.items("result", JSONArray(listOf(row("rematch", "rematch", "rotate_ccw"), row("details", "details", "file_text"),
                row("records", "records", "trophy"), row("menu", "home", "home"))
                .map { it.put("IsCurrent", it.getString("Key") == results.button) }).toString())
        }
        if (phase == "records") {
            w.items("hall_tabs", JSONArray(listOf(Triple("top", words.tabTop, "trophy"), Triple("players", text("players"), "users"))
                .mapIndexed { i, (key, label, icon) ->
                    JSONObject().put("Key", key).put("Label", label).put("Icon", cz.milionar.gamesdk.tvIcon(icon))
                        .put("IsSelected", results.tab == i).put("IsCurrent", results.tab == i)
                }).toString())
            w.property("hallTab", if (results.tab == 1) "players" else "top")
            w.items("hall_players", results.playerRows(keeper.hall ?: Hall.EMPTY) { textures[it] })
        }
        val view = "$phase:$rest"
        if (shownNow && view != shownView) when (phase) {
            "results" -> if (rest) w.focus("result")
            "details" -> w.focus("details_back")
            "records" -> if (!shownView.startsWith("records")) w.focus("hall_tabs")
        }
        shownView = if (shownNow) view else ""
    }

    private fun musicOn() = (prefsReady || (audioEdited && musicEdited)) && visible && musicEnabled && effects.audible

    private fun error(code: String?) {
        if (code != null) {
            effects.play("reject")
            host.ui().toast(text(if (code in ERROR) "error.$code" else "error.action"))
        }
    }

    private fun cycleBot(delta: Int, wrap: Boolean = false) {
        val room = match.maxBots
        val count = match.bots.coerceAtMost(room)
        error(setBots(if (wrap && count == room) 0 else (count + delta).coerceIn(0, room)))
    }

    private fun toggleAudio() {
        audioEdited = true
        effects.audible = !effects.audible
        if (effects.audible) effects.play("hold")
        savePrefs()
        repaint()
        publish()
    }

    private fun toggleMusic() {
        musicEdited = true
        musicEnabled = !musicEnabled
        if (effects.audible && musicEnabled) effects.play("hold")
        savePrefs()
        repaint()
        publish()
    }

    private fun setBots(value: Int): String? = match.configureBots(value).also {
        if (it == null) { botsEdited = true; savePrefs() }
    }

    private fun savePrefs() {
        if (!prefsReady) return
        val prefs = JSONObject().put("audio", effects.audible).put("music", musicEnabled)
        match.preferredBots?.let { prefs.put("bots", it) }
        send(Protocol.command("store").put("op", "put").put("key", "prefs").put("value", prefs))
    }

    private fun confirm(title: String, body: String, yes: String, at: String, done: () -> Unit) {
        if (modal) return
        modal = true
        repaint()
        val value = JSONObject().put("title", text(title)).put("text", text(body)).put("yes", text(yes)).put("no", text("keep"))
        pages.page(value, object : Reply {
            override fun ok(json: String) { finish(runCatching { JSONObject(json).optString("id") }.getOrNull() == "yes") }
            override fun failed(code: String, message: String?) { finish(false) }
            private fun finish(result: Boolean) {
                ui.post {
                    if (!live) return@post
                    modal = false
                    if (result && at == match.epoch) done()
                    repaint()
                }
            }
        })
    }

    /** The on-TV admin may keep or discard a paused match. Back is always Cancel. */
    private fun quit() {
        if (modal || match.page != TableMatch.Page.PAUSE) return
        val stamp = match.epoch
        modal = true
        publish()
        val items = JSONArray()
            .put(JSONObject().put("id", "cancel").put("label", text("back")))
            .put(JSONObject().put("id", "persist").put("label", text("saveLeave")))
            .put(JSONObject().put("id", "discard").put("label", text("discard")))
        pages.page(JSONObject().put("title", text("leaveTitle")).put("items", items),
            object : Reply {
                override fun ok(json: String) { answer(runCatching { JSONObject(json).optString("id") }.getOrNull()) }
                override fun failed(code: String, message: String?) { answer(null) }
                private fun answer(item: String?) {
                    ui.post {
                        if (!live) return@post
                        modal = false
                        if (stamp == match.epoch && item in setOf("persist", "discard")) error(match.menu(item == "persist"))
                        repaint()
                        publish()
                    }
                }
            })
    }

    private fun steer(key: Int) {
        val old = control
        control = when (key) {
            KeyEvent.KEYCODE_DPAD_LEFT -> table.navigate(old, -1, 0)
            KeyEvent.KEYCODE_DPAD_RIGHT -> table.navigate(old, 1, 0)
            KeyEvent.KEYCODE_DPAD_UP -> table.navigate(old, 0, -1)
            KeyEvent.KEYCODE_DPAD_DOWN -> table.navigate(old, 0, 1)
            else -> old
        }
        if (old != control) {
            localSelection = -1
            effects.play("select")
        }
        repaint()
    }

    override fun key(event: KeyEvent): Boolean {
        if (pages.active) return false
        if (!::match.isInitialized || modal) return false
        val key = event.keyCode
        if (match.page == TableMatch.Page.RESULTS && results.animating && (key in CONFIRM || key in ARROWS)) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 && key in CONFIRM) results.skip()
            return true
        }
        if (key in CONFIRM && event.action == KeyEvent.ACTION_DOWN && event.repeatCount != 0) return true
        if (event.action != KeyEvent.ACTION_DOWN) return match.page == TableMatch.Page.PLAY && key in CONFIRM
        if (match.page == TableMatch.Page.SETUP && lastAction == "bots" && key in SIDE) {
            cycleBot(if (key == KeyEvent.KEYCODE_DPAD_LEFT) -1 else 1); return true
        }
        if (match.page == TableMatch.Page.PAUSE && key in SIDE) {
            val value = key == KeyEvent.KEYCODE_DPAD_RIGHT
            when (lastAction) {
                "sound" -> { if (effects.audible != value) toggleAudio(); return true }
                "music" -> { if (musicEnabled != value) toggleMusic(); return true }
            }
        }
        if (match.page != TableMatch.Page.PLAY) return false
        if (key == KeyEvent.KEYCODE_MENU || key == KeyEvent.KEYCODE_MEDIA_PAUSE) { error(match.pause()); return true }
        if (key !in ARROWS && key !in CONFIRM) return false
        if (!match.localTurn) {
            if (key in CONFIRM) error(match.pause())
            return true
        }
        if (key in ARROWS) steer(key)
        else when (control) {
            PAUSE -> error(match.pause())
            CUP -> error(match.moveLocal("roll"))
            in FIRST_DIE..LAST_DIE -> error(match.moveLocal("hold", control - FIRST_DIE))
            in FIRST_SCORE..LAST_SCORE -> {
                val n = control - FIRST_SCORE
                if ((match.game?.options?.getOrElse(n) { -1 } ?: -1) < 0 || match.busy) error("bad")
                else if (localSelection == n && localSelectionEpoch == match.epoch) error(match.moveLocal("score", n))
                else {
                    localSelection = n
                    localSelectionEpoch = match.epoch
                    effects.play("select")
                    repaint()
                }
            }
        }
        return true
    }

    override fun back(): Boolean {
        if (pages.cancel()) return true
        if (showJoin) { showJoin = false; repaint(); return true }
        if (!::match.isInitialized) return false
        if (modal) return true
        val old = match.page
        if (results.fromMenu || old == TableMatch.Page.RESULTS && results.mode != TvFinale.Mode.RESULTS) { closeFinaleView(); return true }
        if (old == TableMatch.Page.MENU) return false
        if (old == TableMatch.Page.RESULTS) { if (!results.skip()) error(match.menu(true)) }
        else error(match.back())
        if (old == TableMatch.Page.HELP) window?.focus(returnFocus.ifBlank { "main" })
        return true
    }

    override fun closed() {
        initialMenu.cancel()
        pages.close()

        window = null
        if (::music.isInitialized) music.pause()
        if (::match.isInitialized) {
            match.save()
            match.close()
            table.clear()
            results.clear()
        }
        send(Protocol.command("tv").put("action", "leave"))
    }

    override fun stop() {
        initialMenu.cancel()
        if (!live) return
        if (::match.isInitialized) { match.save(); match.close() }
        live = false
        ui.removeCallbacksAndMessages(null)
        if (::table.isInitialized) table.release()
        if (::effects.isInitialized) effects.release()
        if (::music.isInitialized) music.release()
        window?.close()
        window = null
        portraits.clear()
        avatarKeys.clear()
        host.device().keepScreenOn(false)
    }

    private fun row(id: String, key: String, icon: String, info: String = "") = JSONObject().put("Key", id)
        .put("Label", text(key)).put("Value", info).put("Icon", cz.milionar.gamesdk.tvIcon(icon))
    private fun text(id: String, vararg args: Pair<String, Any>) =
        host.ui().text("yahtzee.$id", if (args.isEmpty()) null else JSONObject(args.toMap().mapValues { it.value.toString() }).toString())
    private fun send(json: JSONObject) { if (live) owner.message(json.toString(), IGNORE) }
    private fun ask(json: JSONObject, result: (JSONObject?) -> Unit) {
        if (!live) return
        owner.message(json.toString(), object : Reply {
            override fun ok(json: String) { ui.post { if (live) result(runCatching { JSONObject(json) }.getOrNull()) } }
            override fun failed(code: String, message: String?) { ui.post { if (live) result(null) } }
        })
    }

    companion object {
        private const val CUP = 0
        private const val FIRST_DIE = 1
        private const val LAST_DIE = 5
        private const val FIRST_SCORE = 6
        private const val LAST_SCORE = 18
        private const val PAUSE = 19
        private val AVATAR = Regex("^/gc/v1/avatar/[a-zA-Z0-9._/-]{1,140}$")
        private const val OPENING = "music/opening-theme.ogg"
        private const val JINGLE = "music/finale.ogg"
        private val MOVES = setOf("roll", "hold", "score")
        private val ERROR = setOf("phase", "players", "bad", "cooldown", "saved", "stale", "forbidden")
        private val SIDE = setOf(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT)
        private val ARROWS = SIDE + setOf(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN)
        private val CONFIRM = setOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_BUTTON_A)
        private val LABELS = listOf("title", "subtitle", "home", "back", "exit", "setup", "pause", "help", "helpText", "pair", "joinHint")
        private val IGNORE = object : Reply {
            override fun ok(json: String) {}
            override fun failed(code: String, message: String?) {}
        }
    }
}
