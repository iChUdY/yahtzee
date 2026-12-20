package cz.milionar.gamesdk

import org.json.JSONArray
import org.json.JSONObject

/** Stable wire values. Authentication and routing stay with the manager. */
object Protocol {
    const val VERSION = 1
    const val MAX_FRAME = 32 * 1024
    /** Manager-only request for the named member's current projection. No game state is advanced. */
    const val REFRESH_VIEW = "refreshView"
    /** Manager-set envelope field on input/cancel, never a value taken from the phone's payload. */
    const val SERVER_NEUTRAL = "serverNeutral"
    fun command(type: String) = JSONObject().put("v", VERSION).put("type", type)
    fun parse(text: String): JSONObject {
        require(text.length <= MAX_FRAME && text.toByteArray().size <= MAX_FRAME)
        return JSONObject(text).also { require(it.getInt("v") == VERSION && it.getString("type").isNotEmpty()) }
    }
}

fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
fun JSONObject.rows(name: String) = optJSONArray(name)?.objects().orEmpty()
fun JSONObject.copyJson() = JSONObject(toString())
