package cz.milionar.plugin;

/** Neutral in-process pub/sub between plugins (API level 2). */
public interface Bus {
    Handle publish(String topic, String stateJson, MessageHandler commands);
    Handle subscribe(String topic, BusListener listener);
    void send(String pluginId, String topic, String commandJson, Reply reply);
}
