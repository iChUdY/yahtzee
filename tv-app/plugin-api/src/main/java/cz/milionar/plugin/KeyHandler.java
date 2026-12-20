package cz.milionar.plugin;

/** Keys nobody in the app took (media, colour, channel keys). */
public interface KeyHandler {
    boolean key(int keyCode, boolean down);
}
