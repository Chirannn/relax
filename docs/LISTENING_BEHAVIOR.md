# RELAX — Listening Behavior Analysis

`BehaviorAnalyzer` processes `TRACK_COMPLETED`, `TRACK_REPLAYED`, `TRACK_LIKED`, `TRACK_UNLIKED`, `TRACK_SKIPPED`, `ALBUM_SAVED`, `ARTIST_FOLLOWED`, `PLAYLIST_TRACK_ADDED`, `RECOMMENDATION_SELECTED`, and `RECOMMENDATION_DISMISSED`. Brief accidental plays (`< 5s`) and `isErrorInterruption: true` events are excluded from negative penalties.
