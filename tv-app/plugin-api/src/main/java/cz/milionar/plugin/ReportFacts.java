package cz.milionar.plugin;

import android.graphics.Bitmap;

/** Report categories of a plugin and its facts for one report. */
public interface ReportFacts {
    String facts(String category);

    /** A picture of the plugin's window, or null. */
    Bitmap picture();
}
