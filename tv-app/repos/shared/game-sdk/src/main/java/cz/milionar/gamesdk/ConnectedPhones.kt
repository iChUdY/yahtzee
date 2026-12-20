package cz.milionar.gamesdk

import org.json.JSONArray
import org.json.JSONObject

/** A passive projection of the native phone group. Never read seats, saved profiles or bots. */
class ConnectedPhones(private val slots: Int) {
    private data class Phone(val id: String, val name: String, val color: Int, val image: String, val online: Boolean)
    private var phones = emptyList<Phone>()
    private var render: ((String, Boolean) -> Unit)? = null

    fun bind(draw: (String, Boolean) -> Unit) {
        render = draw
        publish()
    }

    fun receive(message: JSONObject) {
        when (message.optString("type")) {
            "attach", "group" -> {
                val group = message.optJSONObject("group") ?: message
                phones = group.rows("players").map { p ->
                    Phone(p.getString("id"), p.getString("name"), p.optInt("color"),
                        p.optString("avatarTexture"), p.optBoolean("present", true))
                }
            }
            "presence" -> {
                val id = message.optString("player")
                val online = message.optBoolean("present") && !message.optBoolean("expelled")
                phones = phones.map { if (it.id == id) it.copy(online = online) else it }
            }
            else -> return
        }
        publish()
    }

    private fun publish() {
        val draw = render ?: return
        val online = phones.filter { it.online }
        val count = if (online.size > slots) slots - 1 else online.size
        val rows = JSONArray()
        for (p in online.take(count)) {
            val name = p.name.trim()
            val initial = if (name.isEmpty()) "?" else name.substring(0, name.offsetByCodePoints(0, 1)).uppercase()
            rows.put(JSONObject().put("Key", p.id).put("Label", name).put("Label2", initial)
                .put("Image", p.image).put("Color", "#%08X".format(p.color or 0xff000000.toInt())))
        }
        if (count < online.size) rows.put(JSONObject().put("Key", "more").put("Label", "+${online.size - count}"))
        draw(rows.toString(), online.isEmpty())
    }
}
