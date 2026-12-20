package cz.milionar.gamesdk

/**
 * One-shot TV menu focus barrier for a cold game window. If a local station read can change
 * the first row (for example by prepending Continue), expose the action list only after that
 * read replies, on success or error. Do not use this for ordinary refreshes or submenu returns.
 * Call [cancel] when closing the window: a disconnected session will not deliver replies.
 *
 * The game owns which local read(s) define the initial menu and must ignore a read callback
 * belonging to a replaced window. This barrier does not hold any game state or affect phones.
 */
class InitialMenu {
    private var onReady: (() -> Unit)? = null
    val waiting: Boolean get() = onReady != null

    fun begin(onReady: () -> Unit) {
        this.onReady = onReady
    }

    /** Returns true and releases focus once; a later refresh must not steal user focus. */
    fun complete(): Boolean {
        val ready = onReady ?: return false
        onReady = null
        ready()
        return true
    }

    fun cancel() {
        onReady = null
    }
}
