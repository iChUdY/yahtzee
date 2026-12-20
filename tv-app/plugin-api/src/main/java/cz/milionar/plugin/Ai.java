package cz.milionar.plugin;

/** An answer of the profile's AI (JSON request as the app's AI client takes it). */
public interface Ai {
    void complete(String json, Reply reply);
}
