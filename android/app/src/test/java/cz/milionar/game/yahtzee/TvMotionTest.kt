package cz.milionar.game.yahtzee

import org.junit.Assert.*
import org.junit.Test
import kotlin.math.abs

class TvMotionTest {
    private val values = intArrayOf(2, 2, 2, 4, 5)

    @Test fun liveInputFollowsBothAxesAndSpringsBackWithoutAndroidAnimations() {
        val motion = TvMotion()
        val hand = motion.cup
        val idle = TvState(emptyList(), 0, IntArray(5), BooleanArray(5), IntArray(13), 0, 0)
        motion.accept(null, idle, 0L, false)
        hand.preview(.4f, -1f, 1f, 50L)
        assertTrue(motion.shouldRedraw(55L, 1f))
        assertTrue(hand.x(95L, 1f) < 102f && hand.y(95L, 1f) > 326f)
        motion.accept(idle, idle, 96L, false)
        hand.preview(.2f, 1f, -1f, 105L)
        assertTrue(hand.x(150L, 1f) > 102f && hand.y(150L, 1f) < 326f)
        hand.preview(0f, 0f, 0f, 200L)
        assertEquals(102f, hand.x(300L, 1f), .001f)
        assertEquals(326f, hand.y(300L, 1f), .001f)
        assertFalse(motion.shouldRedraw(300L, 1f))
    }

    @Test fun launchSurvivesZeroAnimationScaleAndSkippedFramesOnEveryReroll() {
        val live = TvMotion()
        val pose = TvPose()
        for (mask in 0..30) {
            val held = BooleanArray(5) { (mask and (1 shl it)) != 0 }
            val roll = TvRoll("r$mask", mask * 18239, values, values, held, 1100)
            val s = TvState(emptyList(), 0, values, held, IntArray(13), 2, 0, roll)
            live.accept(null, s, 0L, false)
            assertTrue(live.shouldRedraw(160L, live.progress(roll, 160L)))
            val first = held.indexOf(false)
            live.sample(first, s, 115L, live.progress(roll, 115L), pose)
            assertTrue(pose.face in 1..6)
            assertTrue(abs(pose.x - live.cup.x(115L, 115f/1100f)) < 40f)
            assertTrue(abs(pose.y - live.cup.y(115L, 115f/1100f)) < 30f)
            for (i in 0..4) {
                live.sample(i, s, 300L, live.progress(roll, 300L), pose)
                if (held[i]) assertEquals(TvMotion.WELL_X, pose.x, .001f) else assertTrue(pose.lift > 0f)
                live.sample(i, s, 1600L, live.progress(roll, 1600L), pose)
                assertEquals(0f, pose.lift, .001f)
                val basis = TvBasis().apply { set(pose.face, pose.pitch, pose.yaw, pose.turn, pose.tilt) }
                assertEquals(values[i], basis.number((0..2).maxBy { abs(basis.z[it]) }))
            }
            assertFalse(live.shouldRedraw(1600L, live.progress(roll, 1600L)))
        }
    }
}
