# RELAX — File & Folder Scanner (`FolderScanner`)

- **Web Sources:** File System Access API (`showDirectoryPicker` / `FileSystemDirectoryHandle`), `<input webkitdirectory>`, single/multi file picker, and drag-and-drop.
- **Safety:** `visitedDirs` cycle guard, exclusion pattern matching, `AbortSignal` cancellation, and incremental fingerprint skipping (`fileSize + lastModified + fileName`).
