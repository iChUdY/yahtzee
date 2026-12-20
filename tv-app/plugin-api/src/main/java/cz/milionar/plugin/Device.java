package cz.milionar.plugin;

/** The TV. */
public interface Device {
    void keepScreenOn(boolean on);

    /** Asks the display for a mode close to this frame rate and size; 0 = back to the default. */
    void displayMode(float fps, int width, int height);

    boolean lowMemory();

    Handle lifecycle(Lifecycle lifecycle);

    /**
     * The address phones on the home network reach this TV's servers at, for the QR codes and links they open (API level 14):
     * the TV's IPv4 address on the network, or the address of the computer whose emulator runs Android (it forwards the
     * servers' ports, the same numbers). Null without a network.
     */
    String lanAddress();
}
