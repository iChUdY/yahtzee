package cz.milionar.plugin;

/** An answer that may come later, on any thread. */
public interface Reply {
    void ok(String json);

    void failed(String code, String message);
}
