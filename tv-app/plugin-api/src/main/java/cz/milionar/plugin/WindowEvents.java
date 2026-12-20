package cz.milionar.plugin;

import android.view.KeyEvent;

/** What happens to a plugin's window (API level 7): events by the template's control ids. */
public interface WindowEvents {
    /** A key while the window owns the remote, before the template moves it; true when it was used. */
    boolean key(KeyEvent event);

    /** Back while the window owns the remote; false = the host closes the window. */
    boolean back();

    void closed();

    /** OK on a control, or on an item of a container (itemJson: the item as the plugin gave it, else null). */
    default void click(String id, String itemJson) {}

    /** The remote rests on a control or a container's item; an empty id: it left a floating window for the screen. */
    default void focus(String id, String itemJson) {}
}
