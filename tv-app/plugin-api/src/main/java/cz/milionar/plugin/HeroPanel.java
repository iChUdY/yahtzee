package cz.milionar.plugin;

import android.graphics.Rect;

/** The card at the top right of a hero. */
public interface HeroPanel {
    /** JSON of the card for the item, or null when there is none. */
    String model(String itemJson);

    /** OK on the card: the plugin may open its floating window in this place. */
    void activate(String itemJson, Rect place);
}
