package cz.milionar.plugin;

/**
 * Direct calls between a plugin and one it needs (API level 11): the provider declares the capability in its manifest's
 * provides, the other one in its consumes. A call runs at once on the caller's thread and returns the answer.
 */
public interface Links {
    /** Serves a capability of this plugin's provides. */
    Handle serve(String capability, LinkServer server);

    /** A connection to the provider that runs now, or null when none does; [mine] gets the provider's calls. */
    Link connect(String capability, LinkPeer mine);

    /** API 16. Serve only to the exact signed consumer, never a lookalike or fallback. */
    default Handle servePinned(String capability, String peerId, String authorSha256, LinkServer server) {
        throw new UnsupportedOperationException();
    }

    /** API 16. Connect only to the exact signed provider. Returns null when absent. */
    default Link connectPinned(String capability, String peerId, String authorSha256, LinkPeer mine) {
        return null;
    }

    /** A provider of a capability of this plugin's consumes started or stopped (main thread). */
    Handle observe(String capability, Runnable changed);
}
