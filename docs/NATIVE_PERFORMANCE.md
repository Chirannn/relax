# Native Performance & Benchmarks

## Measured Local Web & Workspace Verification
- `@relax/web` Vite production bundle build: `tsc -b && vite build` completed cleanly.
- Backend `pytest -v` (32 tests) and Frontend `vitest run` (across 13 workspace packages) verified on Windows.

## Native Binary Benchmarks
- Cold/warm desktop startup, idle/playback native CPU & RSS memory, and physical mobile battery benchmarks are **not yet measured** because `rustc`/`cargo`, Android SDK/Gradle, and Xcode are not installed in this environment.
