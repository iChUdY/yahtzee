package cz.milionar.plugin;

/** An open screen of a plugin: events of the remote (open, menu, button, menuItem, focusRest, text, key, rowEnd). */
public interface ScreenHandle {
    void event(String name, String json);

    void close();
}
