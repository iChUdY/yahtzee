package cz.milionar.game.yahtzee

import cz.milionar.game.yahtzee.logic.Finisher
import cz.milionar.game.yahtzee.logic.Hall
import org.json.JSONArray
import org.json.JSONObject

/**
 * This TV's records and profile statistics in the game's own station store. Nothing is written before a
 * successful read. A finished match waits for that read; a failed or newer read never overwrites the hall.
 */
internal class HallKeeper(private val write: (JSONObject) -> Unit, private val changed: () -> Unit) {
    var hall: Hall? = null
        private set
    private var refused = false
    private val waiting = mutableListOf<Pair<Finale, Long>>()

    /** [ok] is false when the read failed; [value] is the stored value or null/JSONObject.NULL for none. */
    fun loaded(ok: Boolean, value: Any?) {
        if (hall != null || refused) return
        val read = if (ok) Hall.fromJson(value as? JSONObject) else null
        if (read == null) {
            refused = true
            waiting.clear()
            return
        }
        hall = read
        waiting.forEach { (finale, at) -> add(finale, at) }
        waiting.clear()
        changed()
    }

    /** Bots never count; the TV player only enters the records, under its id without a stored name. */
    fun record(finale: Finale, at: Long) {
        if (refused) return
        if (hall == null) waiting += finale to at else add(finale, at)
    }

    private fun add(finale: Finale, at: Long) {
        val people = finale.seats.indices.filter { !finale.seats[it].bot }
        val added = hall!!.add(people.map { i ->
            val seat = finale.seats[i]
            Finisher(seat.id, if (seat.local) "" else seat.name, seat.color, finale.cards[i].total,
                finale.awards[i].title, finale.stats[i], profile = !seat.local)
        }, at)
        hall = added.hall
        finale.records = finale.seats.indices.map { i -> people.indexOf(i).takeIf { it >= 0 }?.let { added.ranks[it] } }
        write(added.hall.toJson())
        changed()
    }

    fun sticker(id: String): String? = hall?.sticker(id)?.id

    /**
     * The phone's records page: the top ten and the players by best score; the TV player under [tvPlayer].
     * [avatar] gives the picture of a player connected right now, as on the TV.
     */
    fun phone(tvPlayer: String, avatar: (String) -> String?): JSONObject? {
        val h = hall ?: return null
        fun person(id: String, name: String, color: Int) = JSONObject().put("id", id).put("n", name).put("c", color)
            .put("st", h.sticker(id)?.id).put("avatar", avatar(id))
        return JSONObject()
            .put("records", JSONArray(h.records.map { r ->
                person(r.id, if (r.id == TvHall.LOCAL) tvPlayer else h.name(r), r.color).put("s", r.score).put("at", r.at)
            }))
            .put("players", JSONArray(h.ranked.map { p ->
                person(p.id, p.name, p.color).put("g", p.games).put("b", p.best).put("a", p.average)
                    .put("l", p.luckPermille ?: JSONObject.NULL).put("t", JSONObject(p.titles.mapKeys { it.key.id }))
            }))
    }
}
