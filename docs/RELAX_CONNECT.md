# RELAX Connect

RELAX Connect provides unified cross-device playback coordination, remote control, and device management while keeping the monochrome black-and-white visual identity (`#000000` / `#FFFFFF` / neutral grays).

## Endpoints
- `GET /api/v1/connect/devices` — List registered devices and their capabilities.
- `POST /api/v1/connect/devices/register` — Register or refresh the current device.
- `PATCH /api/v1/connect/devices/{device_id}` — Rename a device or update presence.
- `POST /api/v1/connect/devices/{device_id}/revoke` — Revoke device authorization and clear active playback if needed.
- `GET / PUT /api/v1/connect/session` — Read or update the active playback session.
- `POST /api/v1/connect/commands` — Dispatch replay-protected remote playback commands.
- `WS /api/v1/connect/ws?token=<accessToken>` — Authenticated real-time Connect channel.

## Frontend Integration
- `/connect` route (`ConnectPage.tsx`)
- `RELAX Connect` sidebar navigation item in `AppShell.tsx`
- Compact Connect shortcut button in `PlayerBar.tsx`
