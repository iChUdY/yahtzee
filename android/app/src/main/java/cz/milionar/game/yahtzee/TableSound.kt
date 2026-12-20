package cz.milionar.game.yahtzee

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.os.Handler
import android.os.HandlerThread

/** Bounded one-shot game cues. Does not change system volume, focus, routing or preferences. */
internal class TableSound(context: Context) {
    private val thread = HandlerThread("Yahtzee audio").also { it.start() }
    private val audio = Handler(thread.looper)
    private var pool: SoundPool? = null
    private val samples = mutableMapOf<String, Int>()
    private val streams = IntArray(5)
    private var cursor = 0
    private var fanfare = 0
    @Volatile private var closed = false
    @Volatile var audible = true
        set(value) {
            field = value
            if (!value) halt()
        }

    init {
        val assets = context.assets
        audio.post {
            val p = SoundPool.Builder().setMaxStreams(streams.size).setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build()
            pool = p
            for (name in CUES) samples[name] = runCatching { assets.openFd("sfx/$name.wav").use { p.load(it, 1) } }.getOrDefault(0)
        }
    }

    fun play(name: String) {
        if (closed || !audible) return
        audio.post {
            if (closed || !audible) return@post
            val p = pool ?: return@post
            val sample = samples[name]?.takeIf { it != 0 } ?: return@post
            if (streams[cursor] != 0) p.stop(streams[cursor])
            val landing = name.startsWith("frost")
            if (landing && fanfare != 0) p.stop(fanfare)
            val level = if (name == "cup_rattle") .43f else .68f
            streams[cursor] = p.play(sample, level, level, 1, 0, 1f)
            if (landing) fanfare = streams[cursor]
            cursor = (cursor + 1) % streams.size
        }
    }

    fun halt() {
        if (closed) return
        audio.post { pool?.let { p -> streams.forEach { if (it != 0) p.stop(it) } }; streams.fill(0) }
    }

    fun release() {
        if (closed) return
        closed = true
        audio.post { pool?.release(); pool = null; samples.clear(); thread.quitSafely() }
    }

    companion object {
        private val CUES = listOf("cup_pick","cup_rattle","dice_throw","dice_impact","dice_settle",
            "hold","release","select","score","frost1","frost2","frost3","fanfare","reject","tally","stamp","record")
    }
}
