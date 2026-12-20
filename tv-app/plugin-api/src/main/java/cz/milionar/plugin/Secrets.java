package cz.milionar.plugin;

/** Encrypted secrets of the plugin on this TV, in the current profile. */
public interface Secrets {
    String get(String key);

    void put(String key, String value);

    void remove(String key);

    /** The profile's shared keys the plugin declared (needs.secrets), as a JSON object (API level 4). */
    String shared();

    /** Runs [changed] on the main thread after the profile's shared keys changed; closing the handle stops it (API level 10). */
    Handle observeShared(Runnable changed);
}
