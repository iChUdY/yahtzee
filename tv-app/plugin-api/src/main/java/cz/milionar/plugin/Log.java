package cz.milionar.plugin;

/** The app's log and reports, with the plugin's id. */
public interface Log {
    void info(String message);

    void warn(String message);

    void error(String message, Throwable error);

    /** A fault report of the plugin (Správa → Hlášení). */
    void report(String category, String text);
}
