package cz.milionar.plugin;

/** Places of the app a plugin registers into; every registration returns a handle that removes it. */
public interface Registry {
    Handle sections(String json);

    Handle rows(String json, RowSource source);

    Handle actions(String json, ActionRunner runner);

    Handle screens(String routePrefix, ScreenSource source);

    Handle settings(String json, SettingStore store);

    Handle guideStep(String json, ScreenSource source);

    Handle decorate(CardDecorator decorator);

    Handle heroPanel(HeroPanel panel);

    Handle click(ClickHandler handler);

    Handle keys(KeyHandler handler);

    Handle messages(String topic, MessageHandler handler);

    Handle capabilities(String json);

    Handle launcherRow(String json, RowSource source);

    Handle reports(String json, ReportFacts facts);

    /** Where the app's error reports go; json = {labelKey?} (API level 4). */
    Handle reportSink(String json, ReportSink sink);
}
