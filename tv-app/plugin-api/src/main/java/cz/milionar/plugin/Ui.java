package cz.milionar.plugin;

/** The host's screens, windows and dialogs. */
public interface Ui {
    /**
     * Opens the plugin's template window ui/xml/&lt;name&gt;.xml in the active skin's frame, over the whole screen or
     * floating in the hero's panel (API level 7).
     */
    SkinWindow window(String name, boolean floating, WindowEvents events);

    /** API 9. Use the same short-code renderer as the host QR dialog. Call on a worker. */
    android.graphics.Bitmap qr(String text);

    void navigate(String route);

    void back();

    /** Puts the remote on the card or button with this key. */
    void focus(String key);
    /** The remote leaves a floating window back to the screen (android.view.View.FOCUS_UP: what lies above the hero, Zpět or the menu at the top; otherwise the hero's buttons). */
    void focusScreen(int direction);

    void dialogList(String json, Reply reply);

    /** API 18. Open a standard list dialog with the same exact, main-thread-only close semantics as openQrDialog. */
    default Handle openListDialog(String json, Reply reply) {
        dialogList(json, reply);
        return null;
    }

    void dialogText(String json, Reply reply);

    void dialogConfirm(String json, Reply reply);

    void dialogQr(String json, Reply reply);

    /**
     * API 17. Open a standard QR dialog; the returned handle closes only that exact dialog.
     * Closing or dismissing it sends its reply once. The handle is used on the UI thread;
     * update has no effect. Returns null when there is no screen.
     */
    default Handle openQrDialog(String json, Reply reply) {
        dialogQr(json, reply);
        return null;
    }

    /** Theme tokens as JSON (colours as #AARRGGBB, sizes in dp). */
    String theme();
    /** Notifies on the main thread when {@link #theme} changes (the look, a skin, a preview), coalesced; read theme() again then (API level 5). */
    Handle observeTheme(Runnable changed);
    /** The app's language: cs, sk or en. */
    String language();
    /** A text of the plugin's own i18n (or the app's) in the app's language; {name} replaced from the JSON object args. */
    String text(String key, String argsJson);

    void toast(String text);

    /** A neutral „I start“: the other plugins are told to stop what they do. */
    void claimForeground(String what);

    /** Dispatches a key event through the app's normal focus and overlay path (API level 2). */
    void sendKey(int keyCode, boolean longPress);

    /**
     * API 16. Allowlisted TV navigation from an approved signed paired controller.
     * [stillAuthorized] is checked on the UI thread, not merely when the command is received.
     * Never enters private dialogs, forwards text or sends game inputs.
     */
    default boolean sendPairedTvNavigation(int keyCode, boolean longPress, java.util.function.BooleanSupplier stillAuthorized) {
        return false;
    }

    /** Updates the currently active text input field and optionally submits it (API level 2). */
    void sendText(String text, boolean submit);

    /** Neutral JSON snapshot of the current screen, hero, input and menu sections (API level 2). */
    String screenState();

    /** Notifies when the current screen snapshot changes (API level 2). */
    Handle observeScreen(Runnable changed);

    /** Available registered actions for an item JSON as a JSON array (API level 2). */
    String titleActions(String itemJson);

    /** Runs a registered action by id for an item JSON (API level 2). */
    void runAction(String actionId, String itemJson);

    /** Loads a neutral JSON snapshot of a route's rows and cards without changing the TV screen (API level 3). */
    void loadScreen(String route, Reply reply);

    /** Triggers a card open or button id on a route (API level 3). */
    void triggerScreen(String route, String kind, String key);
}
