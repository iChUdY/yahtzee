package cz.milionar.plugin;

import java.io.InputStream;

/** API 9. Commands run on the caller's serial queue. Close on the main thread. */
public interface ManagedSession extends MessageHandler {
    /** Read a controller asset by relative name on an I/O worker. Null if unavailable. */
    InputStream asset(String name);

    /** Stop the child and discard its callbacks. Idempotent. */
    void close();
}
