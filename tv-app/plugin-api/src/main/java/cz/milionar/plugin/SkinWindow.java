package cz.milionar.plugin;

import android.graphics.Rect;
import android.view.View;

/**
 * A plugin's template window (API level 7, tv-skin-engine 06): the plugin's ui/xml/&lt;name&gt;.xml drawn by the engine in
 * the active skin's frame. The plugin fills its data and hears its events; the skin decides the look.
 */
public interface SkinWindow {
    /** Sets {@code Window.Property(key)} for the template; null removes it. */
    void property(String key, String value);

    /** Fills {@code Window.Items(name)}: a JSON array of items, each an object of ListItem fields ("Key", "Label", …). */
    void items(String name, String json);

    /** Puts the remote on the control with this id. */
    void focus(String id);

    /** Puts the plugin's own drawing (a chart, a video) into the template's {@code surface} with this id; null empties it. */
    void surface(String id, View view);

    /** Over the whole screen, or floating in the hero's panel ({@code Window.IsFloating}); the window and its surfaces stay. */
    void floating(boolean on);

    /** Moves a floating window (pixels of the screen). */
    void bounds(Rect place);

    void show();

    void hide();

    void close();

    boolean shown();

    /** API 9. Host navigation sounds are on by default. Affects this window only. */
    void keySounds(boolean enabled);
}
