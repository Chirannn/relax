# RELAX — File Integrity Verification

`IntegrityVerifier` validates payload non-emptiness, `Content-Length` byte counts when provided, and computes `SHA-256` digests via Web Crypto (`crypto.subtle.digest`) before finalizing an item as `completed`.
