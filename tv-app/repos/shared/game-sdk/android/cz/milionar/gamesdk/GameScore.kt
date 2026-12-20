package cz.milionar.gamesdk

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * One optional streamed game layer. A game explicitly selects bundled media, controls
 * when it is permitted and keeps its own preferences. This class never requests audio
 * focus or changes volume, routing or preferences outside its own players.
 *
 * Prepare takes place asynchronously. Changing cues keeps the old bed until the next is
 * ready and uses a constant-sum crossfade, capped at two MediaPlayers per layer.
 */
internal class GameScore(
    context: Context,
    private val crossfade: Boolean = true,
    private val serialAssets: Set<String> = emptySet(),
    private val finished: ((String) -> Unit)? = null,
) {
    private data class Scene(val asset: String, val gain: Float, val loop: Boolean)
    private class Voice(val asset: String, val player: MediaPlayer, var target: Float) {
        var running = false
    }

    private val assets = context.assets
    private val thread = HandlerThread("Game audio bed").also { it.start() }
    private val audio = Handler(thread.looper)
    private val request = Any()
    @Volatile private var wanted: Scene? = null
    @Volatile private var closed = false

    // The following state is private to the audio looper, including all callbacks.
    private val failed = HashSet<String>()
    private var current: Voice? = null
    private var incoming: Voice? = null
    private var outgoing: Voice? = null
    private var crossAt = 0L
    private var crossFrom = 0f
    private var gain = 0f
    private var duckUntil = 0L
    private var duckFactor = 1f
    private var switchAt = 0L
    private var switchGain = 0f
    private val choose = Runnable { select() }

    /** Repeated calls and gain changes for the same asset do not restart the music. */
    fun play(asset: String, gain: Float = .40f) = request(asset,gain,true)
    fun playOnce(asset: String, gain: Float = .40f) = request(asset,gain,false)

    private fun request(asset: String, gain: Float, loop: Boolean) {
        if (!gain.isFinite() || gain <= 0f) return pause()
        val bounded = gain.coerceAtMost(1f)
        if (wanted?.let { it.asset == asset && it.gain == bounded && it.loop == loop } == true || closed) return
        require(BUNDLED.matches(asset) && ".." !in asset) { "A game score must be a bundled audio asset" }
        update(Scene(asset, bounded, loop))
    }

    /** Pause immediately on the media looper, keep same-track position for the next play. */
    fun pause() = update(null)

    private fun update(next: Scene?) = synchronized(request) {
        if (closed || wanted == next) return@synchronized
        wanted = next
        audio.removeCallbacks(choose)
        audio.post(choose)
        Unit
    }

    /** Give a brief gameplay cue space without changing the saved music preference. */
    fun duck(durationMs: Long, factor: Float = .45f) {
        if (closed || wanted == null || !factor.isFinite() || durationMs <= 0L) return
        audio.post {
            if (closed || wanted == null || current?.running != true || switchAt != 0L) return@post
            val now = SystemClock.uptimeMillis()
            duckFactor = min(if (duckUntil > now) duckFactor else 1f, factor.coerceIn(0f, 1f))
            duckUntil = max(duckUntil, now + durationMs.coerceAtMost(6_000L))
            ramp()
        }
    }

    private fun select() {
        if (closed) return
        val scene = wanted
        if (scene == null) {
            audio.removeCallbacks(envelope)
            cancelSwitch()
            retireIncoming()
            retireOutgoing()
            current?.let { voice ->
                if (voice.running) runCatching { voice.player.pause() }.onFailure { reject(voice) }
                voice.running = false
            }
            gain = 0f
            duckUntil = 0L
            duckFactor = 1f
            return
        }
        val present = current
        if (present?.asset == scene.asset) {
            cancelSwitch()
            retireIncoming()
            present.target = scene.gain
            if (start(present)) ramp()
            return
        }
        val waiting = incoming
        if (waiting?.asset == scene.asset) {
            waiting.target = scene.gain
            return
        }
        retireIncoming()
        if (scene.asset in failed) {
            cancelSwitch()
            if (present?.running == true) ramp()
            return
        }
        retireOutgoing() // never keep a third decoder during a rapid scene change
        if (present != null && (!crossfade || present.asset in serialAssets || scene.asset in serialAssets)) {
            if (present.running) {
                if (switchAt == 0L) {
                    switchAt = SystemClock.uptimeMillis()
                    switchGain = gain
                    audio.removeCallbacks(envelope)
                    switchStep.run()
                }
                return
            }
            current = null
            dispose(present)
        }
        prepare(scene)
    }

    private fun cancelSwitch() {
        audio.removeCallbacks(switchStep)
        switchAt = 0L
    }

    private val switchStep = object : Runnable {
        override fun run() {
            if (closed) return
            val scene = wanted ?: return select()
            val old = current
            if (old == null || old.asset == scene.asset) {
                cancelSwitch()
                return select()
            }
            val fraction = ((SystemClock.uptimeMillis() - switchAt).toFloat() / SERIAL_FADE_MS).coerceIn(0f, 1f)
            if (fraction < 1f) {
                gain = switchGain * (1f - fraction)
                level(old, gain)
                audio.postDelayed(this, TICK_MS)
            } else {
                cancelSwitch()
                current = null
                gain = 0f
                dispose(old)
                select()
            }
        }
    }

    private fun prepare(scene: Scene) {
        val player = runCatching { MediaPlayer() }.getOrElse { failed.add(scene.asset); return }
        val voice = Voice(scene.asset, player, scene.gain)
        incoming = voice
        runCatching {
            player.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            player.setOnPreparedListener { activate(voice) }
            player.setOnErrorListener { _, _, _ -> reject(voice); true }
            if (!scene.loop) player.setOnCompletionListener {
                if (!closed && current === voice && wanted?.asset == voice.asset && wanted?.loop == false) {
                    voice.running = false
                    finished?.invoke(voice.asset)
                }
            }
            assets.openFd(scene.asset).use { player.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            player.isLooping = scene.loop
            player.prepareAsync()
        }.onFailure { reject(voice) }
    }

    private fun activate(voice: Voice) {
        if (closed || incoming !== voice) return
        val scene = wanted
        if (scene?.asset != voice.asset) {
            retireIncoming()
            return
        }
        voice.target = scene.gain
        // Starting is allowed to fail; leave the preceding player intact in that case.
        if (!start(voice)) return
        val old = current
        incoming = null
        current = voice
        outgoing = old?.takeIf { it.running }
        if (old != null && outgoing == null) dispose(old)
        crossAt = SystemClock.uptimeMillis()
        val previousDuck = if (crossAt < duckUntil) duckFactor else 1f
        // The attack ramp may still be above the new duck target; dividing by the desired
        // duck factor alone could exceed the old bed's actual nominal level as duck expires.
        val formerTarget = old?.target ?: 0f
        crossFrom = if (previousDuck > .01f) (gain / previousDuck).coerceIn(0f, formerTarget) else 0f
        if (outgoing == null) gain = 0f
        ramp()
    }

    private fun start(voice: Voice): Boolean {
        if (voice.running) return true
        return runCatching {
            voice.player.setVolume(0f, 0f)
            voice.player.start()
            voice.running = true
            true
        }.getOrElse { reject(voice); false }
    }

    private fun ramp() {
        audio.removeCallbacks(envelope)
        envelope.run()
    }

    private val envelope = object : Runnable {
        override fun run() {
            if (closed || wanted == null) return
            val voice = current?.takeIf { it.running } ?: return
            val now = SystemClock.uptimeMillis()
            val until = duckUntil - now
            val factor = if (until > 0) duckFactor else 1f
            val goal = voice.target * factor
            val step = if (goal < gain) .075f else .028f
            gain = if (gain > goal) max(goal, gain - step) else min(goal, gain + step)

            val old = outgoing
            val t = if (old == null) 1f else ((now - crossAt).toFloat() / FADE_MS).coerceIn(0f, 1f)
            level(voice, gain * t)
            if (old != null) {
                if (t >= 1f) retireOutgoing()
                else level(old, crossFrom * factor * (1f - t))
            }
            if (abs(gain - goal) > .001f || t < 1f) audio.postDelayed(this, TICK_MS)
            else if (until > 0) audio.postDelayed(this, until)
        }
    }

    private fun level(voice: Voice, volume: Float) {
        runCatching { voice.player.setVolume(volume, volume) }.onFailure { reject(voice) }
    }

    private fun reject(voice: Voice) {
        if (incoming !== voice && current !== voice && outgoing !== voice) return
        failed.add(voice.asset)
        if (incoming === voice) incoming = null
        val selected = current === voice
        if (selected) {
            current = outgoing
            outgoing = null
        } else if (outgoing === voice) outgoing = null
        dispose(voice)
        if (selected && !closed) {
            audio.removeCallbacks(choose)
            audio.post(choose)
        }
    }

    private fun retireIncoming() {
        incoming?.let(::dispose)
        incoming = null
    }

    private fun retireOutgoing() {
        outgoing?.let(::dispose)
        outgoing = null
    }

    private fun dispose(voice: Voice) {
        voice.running = false
        runCatching { voice.player.release() }
    }

    fun release() = synchronized(request) {
        if (closed) return@synchronized
        closed = true
        wanted = null
        audio.removeCallbacksAndMessages(null)
        audio.post {
            retireIncoming()
            retireOutgoing()
            current?.let(::dispose)
            current = null
            thread.quitSafely()
        }
        Unit
    }

    private companion object {
        val BUNDLED = Regex("[a-z0-9_/-]+\\.(ogg|m4a|mp3|wav)")
        const val FADE_MS = 370f
        const val SERIAL_FADE_MS = 160f
        const val TICK_MS = 23L
    }
}
