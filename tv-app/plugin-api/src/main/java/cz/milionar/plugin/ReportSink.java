package cz.milionar.plugin;

/** Takes the app's error reports (API level 4): the report as JSON; the reply says whether it was taken. */
public interface ReportSink {
    void send(String reportJson, Reply reply);
}
