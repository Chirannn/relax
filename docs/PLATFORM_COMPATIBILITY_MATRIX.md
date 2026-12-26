# Platform Compatibility Matrix

| Feature | Web (Tested) | Windows Tauri (Config/Source) | Linux Tauri (Config/Source) | macOS Tauri (Config/Source) | Android Capacitor (Config/Source) | iOS Capacitor (Config/Source) |
| --- | --- | --- | --- | --- | --- | --- |
| Playback Controller & Web Audio | Supported & Tested | Supported | Supported | Supported | Supported | Supported |
| Media Session Controls | Partial (Browser API) | Supported (SMTC) | Platform-dependent (MPRIS) | Supported (Now Playing) | Supported (Media3) | Supported (MPRemoteCommandCenter) |
| Background Playback | Partial | Supported | Supported | Supported | Supported (Foreground Service) | Supported (`UIBackgroundModes: audio`) |
| System Tray & Close-to-Tray | Unsupported | Supported | Platform-dependent | Menu Bar | Unsupported | Unsupported |
| Deep Linking (`relax://`) | Partial | Supported | Supported | Supported | Supported | Supported |
| Native Binary Build Status | Built & Tested | Blocked (`rustc`/`cargo` not installed) | Not tested locally | Not tested locally | Blocked (`javac`/`gradle`/`adb` not installed) | Blocked (macOS/Xcode required) |
