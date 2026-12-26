# RELAX — Chapter Management

`ChapterManager` (`packages/spoken-audio-core/src/ChapterManager.ts`) uses `Intl.Collator(..., { numeric: true })` for natural filename ordering (`Chapter 1`, `Chapter 2`, `Chapter 10`) and validates chapter timestamps against audio duration.
