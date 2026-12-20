package cz.milionar.plugin;

/** Values of the settings a plugin registered. */
public interface SettingStore {
    String get(String id);

    void set(String id, String value);
}
