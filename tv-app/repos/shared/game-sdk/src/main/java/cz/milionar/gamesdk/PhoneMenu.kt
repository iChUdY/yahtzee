package cz.milionar.gamesdk

import org.json.JSONArray
import org.json.JSONObject

/**
 * Authoritative action lease for a game's mobile menu. Use on the same thread as the TV state.
 * Call [clear] when leaving a menu, and [show] from the same semantic state that builds the TV.
 * A station-supplied [Role] is required; never construct it from JSON or trust a handset role.
 */
class PhoneMenu {
    enum class Role { VIEWER, PLAYER, ADMIN }
    enum class Access { NONE, PLAYER, ADMIN }
    data class Row(val key: String, val label: String, val icon: String = "",
                   val value: String = "", val access: Access = Access.ADMIN,
                   val section: Boolean = false, val danger: Boolean = false)
    private data class Model(val route: String, val title: String, val rows: List<Row>, val note: String)
    private var model: Model? = null
    private var revision = 0L

    fun show(route: String, title: String, rows: List<Row>, note: String = "") {
        require(route.isNotBlank() && rows.map { it.key }.distinct().size == rows.size)
        val next=Model(route,title,rows.toList(),note)
        if (next != model) { revision++; model=next }
    }

    fun clear() { if (model != null) { revision++; model=null } }

    fun view(role: Role): JSONObject? = model?.let { m ->
        val rows=JSONArray()
        for (r in m.rows) rows.put(JSONObject().put("key",r.key).put("label",r.label)
            .put("icon",r.icon).put("value",r.value).put("danger",r.danger).put("section",r.section)
            .put("enabled",permitted(role,r)))
        JSONObject().put("route",m.route).put("revision",revision.toString()).put("title",m.title)
            .put("rows",rows).put("note",m.note)
    }

    /** Null means accepted. Every accepted action spends the current revision, even on a no-op page. */
    fun invoke(route: String, lease: String, key: String, role: Role, action: (String) -> Unit): String? {
        val m=model ?: return "phase"
        if (route != m.route || lease != revision.toString()) return "stale"
        val row=m.rows.find { it.key==key } ?: return "bad"
        if (!permitted(role,row)) return "forbidden"
        revision++
        action(row.key)
        return null
    }

    private fun permitted(role: Role, row: Row): Boolean = !row.section && when (row.access) {
        Access.NONE -> false
        Access.PLAYER -> role==Role.PLAYER || role==Role.ADMIN
        Access.ADMIN -> role==Role.ADMIN
    }
}
