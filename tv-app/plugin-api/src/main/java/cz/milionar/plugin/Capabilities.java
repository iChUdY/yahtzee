package cz.milionar.plugin;

/**
 * Capabilities between packages (API level 5): a plugin offers what its signed manifest declares in {@code provides}; the
 * host checks every state against the capability's schema and gives it to consumers (a skin's tile). A provider
 * fetches only while {@link #wanted} is true.
 */
public interface Capabilities {
    /** This plugin's offer of a capability it declares; null when its manifest does not provide it. {@link Handle#update} publishes a state, {@link Handle#close} withdraws. */
    Handle provide(String capabilityId);

    /** A visible consumer wants the capability now. */
    boolean wanted(String capabilityId);

    /** Notifies when {@link #wanted} changes; closed with the plugin. */
    Handle observeWanted(String capabilityId, Runnable changed);
}
