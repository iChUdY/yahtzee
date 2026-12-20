package cz.milionar.plugin;

/** The other side of a connection (API level 11). */
public interface Link {
    /**
     * The other side's JSON answer; {"error": "closed"} when it is gone, {"error": "failed"} when it failed. [attachment] is
     * null or an object of Android itself (a drawable, a bitmap), never of a plugin's own class.
     */
    String call(String json, Object attachment);

    boolean open();

    void close();
}
