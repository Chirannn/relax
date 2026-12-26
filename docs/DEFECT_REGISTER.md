# RELAX — Defect Register (Phase 19)

| ID | Severity | Affected Module | Summary & Resolution | Status |
| --- | --- | --- | --- | --- |
| DEF-19-01 | P1 | `backend/app/core/config.py` | `SECRET_KEY` defaulted to a dev placeholder even when `app_env == "production"`. Added `validate_production_security()` fail-fast check in `create_app()` + regression test. | Resolved |
| DEF-19-02 | P2 | `backend/app/main.py` | API responses lacked explicit `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers. Added HTTP security header middleware + regression test. | Resolved |
| DEF-19-03 | P2 | `apps/web/src/App.tsx` | All 15+ route pages were eagerly bundled into a single 547.15 kB chunk (> 500 kB Vite warning). Converted secondary routes to `React.lazy` + `Suspense`. | Resolved |
| DEF-19-04 | P3 | `apps/web/src/test/searchEngine.test.ts` | 10,000-track ranking microbenchmark exceeded 150ms (`302ms`) when run concurrently under heavy build CPU load; passes (`141ms`) in normal `@relax/web` test runs. | Observed (Load-sensitive) |
| DEF-19-05 | P2 (External) | `apps/desktop/`, `apps/mobile/` | Native binary builds & physical device tests blocked locally (`rustc`, `cargo`, `javac`, `gradle`, `adb`, `xcodebuild` not installed). | Externally Blocked |
