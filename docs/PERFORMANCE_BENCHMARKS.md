# Performance Benchmarks & Optimization (Phase 19)

## Bundle Size Optimization (`apps/web`)
- **Before (Phase 18)**: Single eager chunk `dist/assets/index-C6uOJXxU.js` = **547.15 kB** (gzip `152.10 kB`), triggering Vite `> 500 kB` chunk warning.
- **After (Phase 19 Route Code-Splitting)**: Secondary routes split into lazy chunks via `React.lazy` + `Suspense` (exact final chunk sizes recorded after final `npm run build` in Phase 19 completion report).

## Search Benchmark (`apps/web/src/test/searchEngine.test.ts`)
- 10,000-track metadata relevance ranking: **141ms** in standalone `@relax/web` test run (`< 150ms` target); `302ms` when CPU-contended by parallel build/test execution.

## Unmeasured Targets
- Native desktop/mobile cold/warm startup, process-tree RSS memory, and physical device battery drain are **not yet measured** because native binary toolchains (`rustc`, `cargo`, Android SDK, Xcode) are unavailable locally.
