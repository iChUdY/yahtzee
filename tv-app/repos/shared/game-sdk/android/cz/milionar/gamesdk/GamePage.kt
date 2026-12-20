package cz.milionar.gamesdk

import cz.milionar.plugin.Reply
import cz.milionar.plugin.SkinWindow
import org.json.JSONArray
import org.json.JSONObject

/** All nested pages use the same focus boundary as the game's other TV lists. */
class GamePage(private val window: () -> SkinWindow?, private val back: () -> String) {
    private var respond: ((String) -> Unit)? = null
    private var input: String? = null
    var origin = "main"
    val active get() = respond != null

    fun click(id: String, json: String?): Boolean {
        if (!active) return false
        if (id in listOf("page_rows", "page_keys", "page_compact") && json != null) {
            val key = JSONObject(json).optString("Key")
            if (key.isNotEmpty()) pick(key)
        }
        return true
    }

    fun cancel(): Boolean {
        if (!active) return false
        pick("back")
        return true
    }

    private var sequence: Int? = null

    fun receive(msg: JSONObject, reply: Reply): Boolean {
        when (msg.optString("type")) {
            "playerPage" -> {
                if (active) reply.failed("busy", null)
                else {
                    sequence = msg.getInt("sequence")
                    page(msg.getJSONObject("page"), reply)
                }
            }
            "closePlayerPage" -> {
                if (sequence == msg.optInt("sequence")) cancel()
                reply.ok("{}")
            }
            else -> return false
        }
        return true
    }

    fun show(title: String, text: String, choices: List<String>, url: String, select: (Int) -> Unit) {
        val rows = JSONArray()
        choices.forEachIndexed { index, label -> rows.put(action(index.toString(), label, if (index == 0) "arrow_left" else "check")) }
        open(title, text, rows, url) { select(it.toIntOrNull() ?: -1) }
    }

    private fun action(key: String, label: String, icon: String) =
        JSONObject().put("Key", key).put("Label", label).put("Icon", icon)

    fun page(req: JSONObject, reply: Reply) {
        if (active) return reply.failed("busy", null)
        val choices = JSONArray()
        val items = req.optJSONArray("items")
        val first = items?.optJSONObject(0)?.optString("id")
        if (first !in listOf("cancel", "close", "back", "keep", "no")) {
            choices.put(action("back", req.optString("no", back()), "arrow_left"))
        }
        if (req.has("yes")) choices.put(action("yes", req.getString("yes"), "check"))
        if (items != null) {
            for (i in 0 until items.length()) {
                val row = items.getJSONObject(i)
                if (row.optBoolean("disabled")) continue
                val icon = when {
                    row.optString("icon").isNotBlank() -> row.getString("icon")
                    row.optString("id") in listOf("cancel", "close", "back", "keep", "no") -> "arrow_left"
                    row.optString("id") in listOf("persist", "saveLeave") -> "log_out"
                    row.optString("id") == "discard" || row.optBoolean("danger") -> "trash"
                    row.optString("id") == "rename" -> "pencil"
                    row.optString("id") == "admin" -> "star"
                    row.optString("id") == "history" -> "history"
                    row.optString("id") == "expel" -> "log_out"
                    row.optString("id") == "yes" || row.optBoolean("checked") -> "check"
                    sequence != null -> "user"
                    else -> "gamepad_2"
                }
                choices.put(action(row.getString("id"), row.getString("label"), icon)
                    .put("Value", row.optString("value")).put("IsCurrent", row.optBoolean("checked")))
            }
        }
        if (req.has("ok")) {
            choices.put(action("ok", req.getString("ok"), "check"))
            choices.put(action("delete", "⌫", "delete"))
            for (c in " abcdefghijklmnopqrstuvwxyz0123456789.:/-_@ABCDEFGHIJKLMNOPQRSTUVWXYZáčďéěíňóřšťúůýžäľôĺŕ+#%&!?=,()") {
                choices.put(action("char$c", if (c == ' ') "␣" else c.toString(), "pencil"))
            }
        }
        open(req.getString("title"), req.optString("text"), choices, req.optString("url"), req.has("ok")) { id ->
            if (id == "back") reply.failed("cancel", null)
            else reply.ok(JSONObject().put("id", id).put("text", input).toString())
        }
        if (req.has("ok") && active) {
            input = req.optString("value")
            window()?.property("pageText", input)
        }
    }

    private fun open(title: String, text: String, rows: JSONArray, url: String, keyboard: Boolean = false, done: (String) -> Unit) {
        val w = window() ?: return done("back")
        if (active) return done("back")
        input = null
        respond = done
        if (rows.length() == 0) rows.put(action("back", back(), "arrow_left"))
        if ((0 until rows.length()).none { rows.getJSONObject(it).optBoolean("IsCurrent") })
            rows.getJSONObject(0).put("IsCurrent", true)
        w.property("pageTitle", title)
        w.property("pageText", text)
        w.property("pageQr", url)
        // Crater Party's content-sized TV card is only for message-free choices.
        // Keep instructions, QR and keyboard layouts on the spacious path.
        val compact = !keyboard && text.isBlank() && url.isBlank() && rows.length() in 1..8
        val target = when {
            keyboard -> "page_keys"
            compact -> "page_compact"
            else -> "page_rows"
        }
        w.property("pageInput", if (keyboard) "yes" else null)
        w.property("pageCompact", if (compact) rows.length().toString() else null)
        val items = if (compact) {
            JSONArray().put(JSONObject().put("Type", "pad" + rows.length())).also { list ->
                for (i in 0 until rows.length()) list.put(rows.getJSONObject(i))
            }
        } else rows
        w.items(target, items.toString())
        w.property("pageOpen", "yes")
        w.focus(target)
    }

    fun pick(key: String) {
        val done = respond ?: return
        if (input != null && (key == "delete" || key.startsWith("char"))) {
            input = if (key == "delete") input.orEmpty().dropLast(1) else input.orEmpty() + key.removePrefix("char")
            window()?.property("pageText", input)
            return
        }
        close()
        done(key)
        input = null
    }

    fun close() {
        if (!active) return
        sequence = null
        respond = null
        window()?.apply {
            property("pageOpen", null)
            property("pageInput", null)
            property("pageCompact", null)
            property("pageQr", null)
            property("pageText", null)
            focus(origin)
        }
    }
}
