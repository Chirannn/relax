# RELAX — Recommendation Engine Architecture

`packages/recommendation-engine/` and `backend/app/modules/recommendations/` implement a hybrid, privacy-preserving recommendation system supporting both online streaming and offline local libraries.

## Modules
- `BehaviorAnalyzer`: Event deduplication (`eventId`), error-interruption exclusion, and bounded gradual updates.
- `ContentBasedEngine`: Weighted metadata similarity (artist, genre, album, duration) with explainable reasons.
- `HybridRanker`: Combines content affinity, collaborative co-occurrence (when available), novelty/exploration mode, and artist diversity caps.
- `MixAndRadioGenerator`: Generates Daily Mixes and Similar Tracks strictly from available data.
- `RecommendationEvaluator`: Computes `Precision@K`, `Recall@K`, `NDCG@K`, `HitRate`, `IntraListDiversity`, and `Novelty`.
