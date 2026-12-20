package cz.milionar.game.yahtzee.logic

import org.json.JSONArray
import org.json.JSONObject
import cz.milionar.game.yahtzee.logic.Collections

/** One row of this TV's best scores; the name and colour are those of the day. */
data class Record(val id: String, val name: String, val color: Int, val score: Int, val at: Long)

/** Finished matches of one GameCenter profile on this TV. */
data class Profile(
    val id: String,
    val name: String,
    val color: Int,
    val games: Int,
    val best: Int,
    val sum: Long,
    /** Luck per mille summed over [rolls]. */
    val luck: Long,
    val rolls: Int,
    val titles: Map<Title, Int>,
    /** When each title was last won; the newer title wins a tie for the sticker. */
    val recent: Map<Title, Long>,
    val played: Long,
) {
    val average: Int get() = if (games == 0) 0 else ((2 * sum + games) / (2L * games)).toInt()
    val luckPermille: Int? get() = if (rolls == 0) null else ((2 * luck + rolls) / (2L * rolls)).toInt()
    /** The most frequent title; a tie goes to the newer one. */
    val sticker: Title? get() = titles.keys.maxWithOrNull(compareBy<Title> { titles[it] }.thenBy { recent[it] ?: 0L }.thenByDescending { it.ordinal })
}

/** A finished human seat. Only [profile] seats (GameCenter profiles) get statistics; every human seat can set a record. */
data class Finisher(val id: String, val name: String, val color: Int, val score: Int, val title: Title, val stats: SeatStats, val profile: Boolean)

/** This TV's records and profile statistics, stored under the game's own station key. */
class Hall private constructor(records: List<Record>, players: Collection<Profile>) {
    val records: List<Record> = Collections.unmodifiableList(ArrayList(records))
    val players: Map<String, Profile> = Collections.unmodifiableMap(LinkedHashMap(players.associateBy { it.id }))

    fun sticker(id: String): Title? = players[id]?.sticker

    /** Players by best score, then games, then name: the order of the TV list and the phone. */
    val ranked: List<Profile> get() = players.values.sortedWith(
        compareByDescending<Profile> { it.best }.thenByDescending { it.games }.thenBy { it.name.lowercase() })

    /** The current profile name when known, otherwise the name of the day. */
    fun name(record: Record): String = players[record.id]?.name ?: record.name

    /** [ranks] holds each finisher's new place in the records (1 = best), or null when it did not enter them. */
    class Added(val hall: Hall, val ranks: List<Int?>)

    fun add(finishers: List<Finisher>, at: Long): Added {
        val fresh = finishers.map { Record(it.id, it.name, it.color, it.score, at) }
        // A stable sort keeps the older entry first on equal points.
        val top = (records + fresh).sortedWith(compareByDescending<Record> { it.score }.thenBy { it.at }).take(RECORDS)
        val ranks = fresh.map { r -> top.indexOfFirst { it === r }.takeIf { it >= 0 }?.plus(1) }
        val people = LinkedHashMap(players)
        for (f in finishers.filter { it.profile }) {
            val old = people[f.id]
            people[f.id] = Profile(f.id, f.name, f.color, (old?.games ?: 0) + 1, maxOf(old?.best ?: 0, f.score),
                (old?.sum ?: 0L) + f.score, (old?.luck ?: 0L) + f.stats.luck, (old?.rolls ?: 0) + f.stats.rolls,
                (old?.titles.orEmpty()) + (f.title to (old?.titles?.get(f.title) ?: 0) + 1),
                (old?.recent.orEmpty()) + (f.title to at), at)
        }
        val kept = people.values.sortedByDescending { it.played }.take(PLAYERS)
        return Added(Hall(top, kept), ranks)
    }

    fun toJson(): JSONObject = JSONObject().put("v", VERSION)
        .put("records", JSONArray(records.map {
            JSONObject().put("id", it.id).put("n", it.name).put("c", it.color).put("s", it.score).put("at", it.at)
        }))
        .put("players", JSONArray(players.values.map { p ->
            JSONObject().put("id", p.id).put("n", p.name).put("c", p.color).put("games", p.games).put("best", p.best)
                .put("sum", p.sum).put("luck", p.luck).put("rolls", p.rolls).put("played", p.played)
                .put("titles", JSONObject(p.titles.mapKeys { it.key.id }))
                .put("recent", JSONObject(p.recent.mapKeys { it.key.id }))
        }))

    companion object {
        const val VERSION = 1
        const val RECORDS = 10
        const val PLAYERS = 64
        val EMPTY = Hall(emptyList(), emptyList())

        /**
         * A missing value is an empty hall. A newer version returns null: the caller must not overwrite it.
         * Damaged rows are dropped one by one, never the whole hall.
         */
        fun fromJson(value: JSONObject?): Hall? {
            if (value == null) return EMPTY
            if (value.optInt("v", -1) != VERSION) return null
            val records = value.optJSONArray("records").rows().mapNotNull { x ->
                runCatching {
                    Record(id(x), name(x), x.getInt("c"), x.getInt("s").also { require(it in 0..1575) }, x.getLong("at"))
                }.getOrNull()
            }.sortedWith(compareByDescending<Record> { it.score }.thenBy { it.at }).take(RECORDS)
            val players = value.optJSONArray("players").rows().mapNotNull { x ->
                runCatching {
                    val titles = counts(x.getJSONObject("titles")) { it.getInt().also { n -> require(n in 1..1_000_000) } }
                    val recent = counts(x.getJSONObject("recent")) { it.getLong() }
                    val p = Profile(id(x), name(x), x.getInt("c"), x.getInt("games"), x.getInt("best"), x.getLong("sum"),
                        x.getLong("luck"), x.getInt("rolls"), titles, recent.filterKeys { it in titles }, x.getLong("played"))
                    require(p.games in 1..1_000_000 && p.best in 0..1575 && p.sum in 0..1575L * p.games &&
                        p.rolls >= 0 && p.luck in 0..1000L * p.rolls && titles.values.sum() <= p.games)
                    p
                }.getOrNull()
            }.distinctBy { it.id }.sortedByDescending { it.played }.take(PLAYERS)
            return Hall(records, players)
        }

        private fun JSONArray?.rows(): List<JSONObject> = if (this == null) emptyList()
            else (0 until length()).mapNotNull { optJSONObject(it) }
        private fun id(x: JSONObject) = x.getString("id").also { require(it.isNotBlank() && it.length <= 160) }
        private fun name(x: JSONObject) = x.getString("n").take(100)
        private fun <T> counts(x: JSONObject, read: (Cell) -> T): Map<Title, T> = buildMap {
            for (key in x.keys()) Title.of(key)?.let { put(it, read(Cell(x, key))) }
        }
        private class Cell(val x: JSONObject, val key: String) {
            fun getInt() = x.getInt(key)
            fun getLong() = x.getLong(key)
        }
    }
}
