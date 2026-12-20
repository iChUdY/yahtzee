package cz.milionar.plugin;

import android.content.Context;
import android.content.res.Resources;

import java.io.File;

/** What the host gives a plugin. Every call that is not declared in the plugin's needs is refused and logged. */
public interface PluginHost {
    int apiLevel();

    String pluginId();

    /** A context with the plugin's own resources and class loader. */
    Context context();

    Resources resources();

    /** The plugin's own data folder in the current profile. */
    File files();

    /** The plugin's own data folder for the whole TV, the same in every profile (API level 10). */
    File tvFiles();

    /** The plugin's own data folders of every profile on this TV that has one: only to move TV-wide state into tvFiles() (API level 10). */
    File[] everyProfileFiles();

    Secrets secrets();

    /** The profile's data (API level 4). */
    Data data();

    Catalogue catalogue();

    Ui ui();

    Device device();

    Ai ai();

    Log log();

    Registry registry();

    /** Neutral inter-plugin state and command bus (API level 2). */
    Bus bus();

    /** Only with needs.replica: true; otherwise refused (API level 4). */
    Replica replica();

    /** Capabilities this plugin declares in its manifest's provides (API level 5). */
    Capabilities capabilities();

    /** API 9. Scoped installation and activation. Throws for an unauthorised caller. */
    ManagedPackages managedPackages();

    /** Direct calls between this plugin and one it needs (API level 11). */
    Links links();
}
