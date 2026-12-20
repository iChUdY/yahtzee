package cz.milionar.plugin;

/** Takes the connections of a served capability (API level 11). */
public interface LinkServer {
    /** [pluginId] connected; the returned peer gets its calls, null refuses it. */
    LinkPeer connected(String pluginId, Link other);
}
