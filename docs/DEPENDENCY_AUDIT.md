# Dependency Security Audit (Phase 19)

Executed `npm audit` on `c:\Users\lucky\Desktop\relax`:
- **Production dependencies (`npm audit --omit=dev`)**: **0 vulnerabilities found**.
- **Full workspace including devDependencies (`npm audit`)**: **8 vulnerabilities** (3 moderate, 2 high, 3 critical), all confined to test/build dev-tooling (`@vitest/mocker`, `esbuild` via `vite-node`/`vitest`, `parse5` via `jsdom`, `tinypool` via `vitest`). Upgrading them requires a major breaking bump (`vitest@4.1.12` / `jsdom@27.0.1`).
- **Python backend**: Core dependencies pinned in `backend/pyproject.toml`; `pip-audit` is not installed in the local `.venv`.
