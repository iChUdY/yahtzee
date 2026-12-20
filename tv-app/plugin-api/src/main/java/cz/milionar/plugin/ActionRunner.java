package cz.milionar.plugin;

/** Buttons and menu items a plugin adds for an item (JSON of the item). */
public interface ActionRunner {
    /** JSON {available, label?, icon?, primary?} of this action for the item, or null when it is not offered. */
    String state(String actionId, String itemJson);

    void run(String actionId, String itemJson);
}
