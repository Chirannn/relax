# RELAX — Intelligent Autoplay

When `autoplayEnabled` is `true`, `repeatMode === 'off'`, and the queue ends (`PLAYBACK_ENDED` with empty upcoming queue), `useRecommendationStore.triggerAutoplayIfNeeded()` resolves similar playable tracks and enqueues them through `playbackController` without overriding user-created queues.
