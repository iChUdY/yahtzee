package cz.milionar.plugin;

/** Fills a row: request and reply are JSON (a Row of the ScreenModel). */
public interface RowSource {
    void load(String request, Reply reply);
}
