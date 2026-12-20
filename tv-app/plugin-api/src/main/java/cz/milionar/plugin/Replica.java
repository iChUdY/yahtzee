package cz.milionar.plugin;

/**
 * Keeps a profile in step with a place outside the TV (API level 4): only for a plugin whose needs declare
 * {@code "replica": true}, one such plugin at a time.
 */
public interface Replica {
    /** "local" or the id of the profile this plugin opened. */
    String profile();

    /** Switches to that profile (created empty once) with its owner's JSON; the app starts anew in it. */
    void open(String id, String ownerJson);

    /** The owner's JSON of the current profile, "" in the local one. */
    String owner();

    /** Erases the current profile (never the local one) and goes back to the local one; the app starts anew. */
    void leave();

    /** The journal's waiting operations, oldest first: [{id, type, entity, key, at, payload}]. */
    String pending(int limit);

    /** These answered operations (a JSON array of ids) leave the journal. */
    void done(String idsJson);

    /** Whether an operation of this row still waits in the journal. */
    boolean waiting(String entity, String key);

    /** Changes [{entity, key, rev, row|null}] applied in one transaction; observers are told. */
    void apply(String changesJson);

    /** {entity: [rows…]}: these entities replaced whole. */
    void replace(String entitiesJson);

    /** Called when an operation was queued. */
    Handle onPending(Runnable queued);

    /** The entities the app and the enabled plugins keep, as a JSON array. */
    String entities();

    /** The profile's shared keys replaced (a JSON object). */
    void keys(String json);

    /** A message for the plugin that registered the topic. */
    void message(String topic, String json, Reply reply);

    /** {capabilities: [...], report: {...}|null} of the running plugins. */
    String capabilities();

    /** {language?, trusted?}: the profile's language unless the TV has its own, and whether test versions need no warning. */
    void flags(String json);

    /** A game played outside the TV: its view for the app's game screen; the remote's moves go to the commands. */
    void game(String viewJson, MessageHandler commands);
}
