package cz.milionar.plugin;

/** OK on a card of the plugin's own rows. */
public interface ClickHandler {
    /** True when the plugin took it. */
    boolean click(String itemJson, String rowType);
}
