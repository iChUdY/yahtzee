package cz.milionar.game.yahtzee

/** TV-only engraving, cached per language. */
internal class TvCopy(val lang: String) {
    private val locale=lang.lowercase().take(2)
    private fun t(cs:String, sk:String, en:String) = when(locale) {"cs"->cs;"sk"->sk;else->en}
    val bonus = t("Bonus","Bonus","Bonus")
    val upper = t("Horní část","Horná časť","Upper section")
    val extra = t("Bonus za Yahtzee","Bonus za Yahtzee","Yahtzee bonus")
    val lower = t("Dolní část","Dolná časť","Lower section")
    val total = t("Celkem","Spolu","Grand total")
    val pause = t("Pauza","Pauza","Pause")
    val remaining = t("Zbývá hodů","Zostáva hodov","Rolls left")
    val shake = t("Zatřes kelímkem a hoď kostkami.","Zatras pohárom a hoď kockami.","Shake the cup and roll the dice.")
    val roll = t("Hod kostkami","Hod kockami","Rolling…")
    val ready = t("Vyber kostky, které si necháš, nebo zapiš body.","Vyber kocky, ktoré si necháš, alebo zapíš body.","Choose dice to keep or record a score.")
    val record = t("Vyber políčko pro zápis bodů.","Vyber políčko na zápis bodov.","Choose a category to record your score.")
    val keep = t("Odložit kostku","Odložiť kocku","Keep die")
    val back = t("Vrátit kostku","Vrátiť kocku","Release die")
    val categories = when(locale) {
        "cs" -> listOf("Jedničky","Dvojky","Trojky","Čtyřky","Pětky","Šestky","Trojice","Čtveřice","Full house","Malá postupka","Velká postupka","Yahtzee","Šance")
        "sk" -> listOf("Jednotky","Dvojky","Trojky","Štvorky","Päťky","Šestky","Trojica","Štvorica","Full house","Malá postupka","Veľká postupka","Yahtzee","Šanca")
        else -> listOf("Ones","Twos","Threes","Fours","Fives","Sixes","Three of a kind","Four of a kind","Full house","Small straight","Large straight","Yahtzee","Chance")
    }

    fun hint(s: TvState): String {
        if(s.note.isNotBlank())return s.note
        if(s.roll!=null)return roll
        if(s.focus in 6..18) {
            val i=s.focus-6
            val v=s.eligible.getOrElse(i){-1}
            return categories[i] + if(v>=0) ": "+v else ""
        }
        if(s.focus in 1..5)return if (s.held.getOrNull(s.focus-1)==true)back else keep
        if(s.focus==19)return pause
        return when {
            s.rolls==0 -> shake
            s.rolls>=3 || s.held.all { it } -> record
            else -> ready
        }
    }
}
