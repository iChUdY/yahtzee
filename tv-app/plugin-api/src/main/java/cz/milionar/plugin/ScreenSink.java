package cz.milionar.plugin;

/** Where a plugin screen sends its ScreenModel (JSON), as often as it changes. */
public interface ScreenSink {
    void show(String screenModelJson);
}
