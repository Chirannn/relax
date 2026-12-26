# RELAX — Collaborative Filtering

`backend/app/modules/recommendations/service.py` implements item-based co-occurrence (`get_collaborative_cooccurrence`) gated by a minimum multi-user threshold (`COLLABORATIVE_MIN_ACTORS = 5`). When fewer than 5 distinct actors have recorded events, `collaborativeActive` is `false` and the engine transparently falls back to `content_and_behavioral_baseline`.
