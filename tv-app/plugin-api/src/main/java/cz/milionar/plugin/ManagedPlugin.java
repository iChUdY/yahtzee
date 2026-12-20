package cz.milionar.plugin;

/** API 9. A child starts only at the request of its declared manager. */
public interface ManagedPlugin extends MilionarPlugin, MessageHandler {
    /** Called once on the main thread before the first command. */
    void connect(MessageHandler owner);
}
