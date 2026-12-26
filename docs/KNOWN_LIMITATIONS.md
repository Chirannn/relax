# Known Limitations (Phase 19)

1. **Unavailable Local Native Toolchains**: `rustc`, `cargo`, `javac`, `gradle`, `adb`, and macOS `xcodebuild` are not installed on the local Windows workstation; native desktop/mobile binary builds and physical-device tests have not been executed locally.
2. **Unavailable Local Infrastructure Services**: PostgreSQL, Redis, Docker, and SMTP credentials are not configured locally; backend tests run against SQLite and in-memory/local fallbacks.
3. **Dev-Only npm Audit Findings**: 8 vulnerabilities exist in `vitest`/`jsdom` devDependencies (`npm audit --omit=dev` reports 0 production vulnerabilities).
4. **8-Hour Endurance & Physical Battery Tests**: Not executed in this session due to environment/time constraints.
