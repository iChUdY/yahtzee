package cz.milionar.plugin;

import java.io.File;

/** API 9. Only available to the approved, signed owner. Request and open on the main thread. */
public interface ManagedPackages {
    /** Station data independent of the current app profile and of installed code versions. */
    File stationFiles();

    /** Scoped list, refresh, repositories and installation. Close to cancel. Progress goes to progress. */
    Handle request(String json, MessageHandler progress, Reply reply);

    /** One active child at a time. Closing either end revokes all callbacks. */
    ManagedSession open(String id, MessageHandler listener);
}
