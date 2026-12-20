package cz.milionar.plugin;

/** Messages for a topic. */
public interface MessageHandler {
    void message(String json, Reply reply);
}
