# RELAX — Download Manager & Queue

`DownloadStateMachine` enforces valid transitions across all 16 download states (`pending`, `queued`, `preparing`, `waiting_for_network`, `waiting_for_wifi`, `waiting_for_storage`, `downloading`, `paused`, `verifying`, `completed`, `failed`, `cancelled`, `expired`, `license_renewal_required`, `removing`, `removed`). `DownloadQueueManager` bounds concurrency to 2 simultaneous downloads by default.
