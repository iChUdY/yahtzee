package cz.milionar.plugin;

/** Opens a route of the plugin; the screen is drawn by the host from the ScreenModel the sink gets. */
public interface ScreenSource {
    ScreenHandle open(String route, ScreenSink sink);
}
