package cz.milionar.plugin;

/** A plugin of the Milionář TV app (docs/plugins/README.md). The host calls start once and stop once, on the main thread. */
public interface MilionarPlugin {
    void start(PluginHost host);

    /** Must close everything it opened within 2 s; the host closes what is left. */
    void stop();
}
