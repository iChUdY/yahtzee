package cz.milionar.gamesdk

import cz.milionar.plugin.SkinWindow
import org.json.JSONArray
import org.json.JSONObject

/** Render inside the game's window. Cancel is always the first, initially selected row. */
class GameConfirmation {
    private var answer: ((Boolean) -> Unit)? = null
    val active get() = answer != null

    fun show(w: SkinWindow, title: String, text: String, yes: String, no: String, done: (Boolean) -> Unit) {
        if (active) return
        answer = done
        w.property("questionTitle", title)
        w.property("questionText", text)
        w.items("choices", JSONArray()
            .put(JSONObject().put("Key", "no").put("Label", no).put("Icon", "arrow_left").put("IsCurrent", true))
            .put(JSONObject().put("Key", "yes").put("Label", yes).put("Icon", "check")).toString())
        w.property("question", "open")
        w.focus("choices")
    }

    fun finish(w: SkinWindow?, focus: String?, yes: Boolean) {
        val done = answer ?: return
        answer = null
        w?.property("question", null)
        if (focus != null) w?.focus(focus)
        done(yes)
    }

    fun clear() { answer = null }
}
