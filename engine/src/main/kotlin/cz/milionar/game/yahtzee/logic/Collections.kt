package cz.milionar.game.yahtzee.logic
// JS build only. Copies are confined behind the exported JSON interface.
internal object Collections {
    fun <T> unmodifiableList(x: List<T>): List<T> = x.toList()
    fun <K,V> unmodifiableMap(x: Map<K,V>): Map<K,V> = x.toMap()
}
