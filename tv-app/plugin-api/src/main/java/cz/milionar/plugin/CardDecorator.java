package cz.milionar.plugin;

/** Adds to a card (progress, badge, picture, footer, label); called off the main thread, cached by key. */
public interface CardDecorator {
    /** JSON of the additions, or null for none. */
    String decorate(String itemJson, String rowType);
}
