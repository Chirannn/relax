# Playback Handoff

`HandoffStateMachine` (`packages/sync-core/src/HandoffStateMachine.ts`) and `POST /api/v1/connect/handoff` coordinate transactional playback transfers between authorized devices.

## State Machine
1. `preparing` — Captures current track, position, and play/pause state.
2. `transferring` — Dispatches handoff request to backend `ConnectSessionModel`.
3. `resumed` — Target device assumes active playback ownership.
4. `confirmed` — Source device pauses local playback and confirms handoff.
5. `rolled_back` — On failure, restores pre-handoff state cleanly.
