# RELAX — Offline Licenses

`OfflineLicenseManager` evaluates `expiresAt` and `requiresRenewal` on provider-managed downloads, transitioning expired records to `expired` so they cannot play offline without authorized renewal. User-owned local files are never subjected to artificial expiration.
