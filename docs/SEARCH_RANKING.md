# RELAX — Search Ranking & Typo Correction

- **Deterministic Relevance Scoring (`scoreTrackRelevance`):** Exact Title (`100`) > Exact Artist (`90`) > Prefix (`70`/`65`) > Substring (`50`) > All Tokens (`35`) > Partial Tokens (`15`) + Playable (`+10`) + Liked (`+8`).
- **Typo Correction (`findDidYouMean`):** Bounded Damerau-Levenshtein distance (`<= 2` edits) over indexed local/library terms, surfaced as `"Did you mean?"` suggestions.
