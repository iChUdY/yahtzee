package cz.milionar.plugin;

/** The app's life as a plugin sees it. */
public interface Lifecycle {
    void foreground();

    void background();

    void trimMemory(int level);

    /** Another plugin claimed the foreground (Ui.claimForeground). */
    void yielded(String what);
}
