# Contributing to RELAX

1. Preserve the strict monochrome palette (`#000000` / `#FFFFFF` / neutral grays).
2. Keep local music and Guest Mode independent of cloud services.
3. Run verification before opening a pull request:
   - `npm run typecheck && npm run build && npm run test`
   - `cd backend && ruff check . && pytest -v`
4. Never commit `.env`, signing keystores, or personal media files.
