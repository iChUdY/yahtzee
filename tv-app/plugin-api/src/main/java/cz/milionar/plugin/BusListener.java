package cz.milionar.plugin;

/** Listener of published plugin state on a bus topic (API level 2). */
public interface BusListener {
    void onState(String pluginId, String stateJson);
    void onRemoved(String pluginId);
}
