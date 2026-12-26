# RELAX — Platform Permissions

- **Web:** User-initiated file picker, drag-and-drop, or `showDirectoryPicker()`. Browser security requires re-granting `File` handles after full page reload unless persistent directory permissions are granted.
- **Desktop (Phase 18 Tauri):** Persistent folder bookmarks & filesystem watcher.
- **Android / iOS (Phase 18 Capacitor):** Storage Access Framework / `READ_MEDIA_AUDIO` / iOS security-scoped document picker.
