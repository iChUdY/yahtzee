package cz.milionar.plugin;

/** The profile's data: only the entities and operations declared in the plugin's needs (API level 4). */
public interface Data {
    /** Every row of an entity as a JSON array. */
    String rows(String entity);

    /** One row as JSON, or null. */
    String row(String entity, String key);

    /** An operation of the profile: its local effect at once, a replica keeps it in step. */
    void push(String type, String key, String payloadJson);

    Handle observe(String entity, Runnable changed);

    /** The profile's settings as JSON. */
    String settings();
}
