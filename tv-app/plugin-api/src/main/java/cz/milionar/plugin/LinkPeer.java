package cz.milionar.plugin;

/** What one side of a connection answers (API level 11). */
public interface LinkPeer {
    /** On the caller's thread. */
    String call(String json, Object attachment);

    /** The other side closed the connection, stopped or was replaced (main thread). */
    void closed();
}
