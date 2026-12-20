package cz.milionar.plugin;

/** A registration or an open resource of a plugin. */
public interface Handle {
    /** New JSON of the same registration (a changed label, state or list). */
    void update(String json);

    void close();
}
