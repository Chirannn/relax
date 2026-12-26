# Device Pairing

RELAX supports secure, short-lived, single-use device pairing codes via:
- `POST /api/v1/connect/pairing/create`
- `POST /api/v1/connect/pairing/claim`

## Security Properties
- Codes are 6-character uppercase alphanumeric strings generated with `secrets.choice`.
- Only the SHA-256 hash (`hash_token(code)`) is persisted in `device_pairing_tokens`.
- Tokens expire after 5 minutes (`410 Gone`) and are strictly single-use (`409 Conflict` on reuse).
