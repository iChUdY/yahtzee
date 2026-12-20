package cz.milionar.plugin;

/** Titles of the app's catalogue (stored first, then fresh). */
public interface Catalogue {
    void title(String media, int id, Reply reply);

    void season(int id, int number, Reply reply);

    void search(String query, Reply reply);
    /**
     * A TMDb list read with the profile's key and language, cached by the app (API level 6): only {@code discover/movie|tv},
     * {@code trending/movie|tv/day|week}, {@code movie|tv/<id>/recommendations|similar} and {@code watch/providers/movie|tv};
     * {@code paramsJson} is an object of allowed query names. Another path or name answers null.
     */
    void list(String path, String paramsJson, Reply reply);
}
