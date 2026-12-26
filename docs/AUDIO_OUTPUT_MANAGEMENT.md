# RELAX — Audio Output Device Management

`AudioOutputManager` enumerates available `audiooutput` devices via `navigator.mediaDevices.enumerateDevices()` and routes playback via `HTMLAudioElement.setSinkId(deviceId)` when supported by the browser.

On platforms without `setSinkId()` (or iOS/macOS Safari where routing is OS-controlled), `AudioCapabilityManager` marks `outputDeviceSelection: false` and displays the system default output cleanly.
