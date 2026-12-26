# RELAX — Playback Synchronization & Real-Time Communication

`SessionSyncEngine` computes expected position from server timestamps and triggers corrective seeks only when drift exceeds `500 ms`. `/api/v1/social/ws/rooms/{room_id}` authenticates session tokens (`4401`) and verifies room membership (`4403`) before broadcasting `SESSION_PLAYBACK_UPDATED` events.
