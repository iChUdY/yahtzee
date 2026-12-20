package cz.milionar.game.yahtzee

import cz.milionar.game.yahtzee.logic.Award
import cz.milionar.game.yahtzee.logic.Title
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/** End-of-match texts for the TV canvas, read once per language from the game's translations. */
internal class FinaleCopy(val lang: String, text: (String, Map<String, Any>) -> String) {
    private val t = { id: String -> text(id, emptyMap()) }
    private val locale = Locale(lang)
    val table = TvCopy(lang)
    val final = t("final")
    val tie = t("tie")
    private val winner = { name: String -> text("winner", mapOf("n" to name)) }
    val tvPlayer = t("tvPlayer")
    val records = t("records")
    val details = t("details")
    val recordsEmpty = t("recordsEmpty")
    val playersEmpty = t("playersEmpty")
    val recordTop = t("recordTop")
    private val recordPlace = { n: Int -> text("recordPlace", mapOf("n" to n)) }
    private val pointsText = { n: Int -> text("points", mapOf("n" to n)) }
    val tabTop = t("tabTop")
    val recordScope = t("recordScope")
    val titles = t("titles")
    val sticker = t("sticker")
    val stats = listOf("rolls", "perTurn", "yahtzees", "zeros", "best", "first", "luck").map { t("stat.$it") }
    val games = t("stat.games")
    val top = t("stat.top")
    val average = t("stat.average")
    val luckLabel = t("stat.luck")
    private val names = Title.entries.associateWith { t("award.${it.id}") }
    private val reasons = Title.entries.associateWith { t("why.${it.id}") }
    private val values = Title.entries.associateWith { title -> { n: String -> text("value.${title.id}", mapOf("n" to n)) } }
    private val dates = DateFormat.getDateInstance(DateFormat.MEDIUM, locale)

    fun headline(names: List<String>, winners: List<Int>) = when {
        names.size == 1 -> names[0]
        winners.size == 1 -> winner(names[winners[0]])
        else -> tie
    }

    fun title(id: Title) = names.getValue(id)

    /** The approved phrase when the title was won outright, otherwise the player's own number. */
    fun reason(award: Award, solo: Boolean) = if (award.deserved && !solo) reasons.getValue(award.title)
        else values.getValue(award.title)(number(award.title, award.value))

    fun points(n: Int) = pointsText(n)
    fun place(rank: Int) = if (rank == 1) recordTop else recordPlace(rank)
    fun luck(permille: Int?) = if (permille == null) "–" else percent(permille / 10.0)
    fun decimal(value: Double?) = if (value == null) "–" else String.format(locale, "%.1f", value)
    fun date(at: Long): String = dates.format(Date(at))

    private fun percent(v: Double) = String.format(locale, if (lang == "en") "%.0f%%" else "%.0f %%", v)
    private fun number(title: Title, v: Double) = when (title) {
        Title.LUCK, Title.UNLUCKY -> String.format(locale, "%.0f", v)
        Title.FRUGAL, Title.PERSISTENT -> String.format(locale, "%.1f", v)
        else -> v.toInt().toString()
    }
}
