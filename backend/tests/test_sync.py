import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register(suffix: str) -> dict[str, object]:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "displayName": f"Sync {suffix}",
            "email": f"sync-{suffix}@relax.local",
            "password": "MonochromePass123!",
            "passwordConfirm": "MonochromePass123!",
            "acceptTerms": True,
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_sync_operations_idempotency_and_tombstones() -> None:
    user = _register(uuid.uuid4().hex[:8])
    headers = {"Authorization": f"Bearer {user['accessToken']}"}

    op_id = f"op_{uuid.uuid4().hex[:8]}"
    batch = {
        "operations": [
            {
                "operationId": op_id,
                "deviceId": "dev_web_1",
                "entityType": "liked_track",
                "entityId": "trk_1",
                "action": "upsert",
                "payload": {"liked": True},
                "baseRevision": 0,
                "clientTimestamp": 1700000000,
            },
            {
                "operationId": f"op_del_{uuid.uuid4().hex[:8]}",
                "deviceId": "dev_web_1",
                "entityType": "playlist_entry",
                "entityId": "entry_9",
                "action": "delete",
                "payload": {},
                "baseRevision": 0,
                "clientTimestamp": 1700000001,
            },
        ]
    }

    r1 = client.post("/api/v1/sync/operations", json=batch, headers=headers)
    assert r1.status_code == 200
    assert r1.json()["revision"] == 2
    assert len(r1.json()["appliedOperationIds"]) == 2

    # Replay same batch -> idempotent, revision does not increment again
    r2 = client.post("/api/v1/sync/operations", json=batch, headers=headers)
    assert r2.status_code == 200
    assert r2.json()["revision"] == 2

    snap = client.get("/api/v1/sync/snapshot", headers=headers)
    assert snap.status_code == 200
    assert len(snap.json()["tombstones"]) == 1
    assert snap.json()["tombstones"][0]["entityId"] == "entry_9"


def test_connect_pairing_commands_handoff_and_revocation() -> None:
    user = _register(uuid.uuid4().hex[:8])
    headers = {"Authorization": f"Bearer {user['accessToken']}"}

    d1 = client.post(
        "/api/v1/connect/devices/register",
        json={
            "deviceId": f"dev1_{uuid.uuid4().hex[:6]}",
            "deviceName": "Desktop Studio",
            "deviceType": "windows",
            "operatingSystem": "Windows 11",
        },
        headers=headers,
    )
    assert d1.status_code == 200
    dev1_id = d1.json()["id"]

    # Create single-use pairing code & claim it
    pair_create = client.post(
        "/api/v1/connect/pairing/create",
        json={"issuerDeviceId": dev1_id},
        headers=headers,
    )
    assert pair_create.status_code == 200
    code = pair_create.json()["code"]

    pair_claim = client.post(
        "/api/v1/connect/pairing/claim",
        json={
            "code": code,
            "deviceName": "Mobile Pocket",
            "deviceType": "android",
            "operatingSystem": "Android 15",
        },
        headers=headers,
    )
    assert pair_claim.status_code == 200
    dev2_id = pair_claim.json()["device"]["id"]

    # Second claim with same single-use code fails with 409
    pair_reuse = client.post(
        "/api/v1/connect/pairing/claim",
        json={
            "code": code,
            "deviceName": "Another",
            "deviceType": "web",
            "operatingSystem": "Web",
        },
        headers=headers,
    )
    assert pair_reuse.status_code == 409

    # Remote command & replay protection
    cmd_id = f"cmd_{uuid.uuid4().hex[:8]}"
    cmd_resp = client.post(
        "/api/v1/connect/commands",
        json={
            "commandId": cmd_id,
            "targetDeviceId": dev1_id,
            "senderDeviceId": dev2_id,
            "command": "play",
        },
        headers=headers,
    )
    assert cmd_resp.status_code == 200
    assert cmd_resp.json()["session"]["isPlaying"] is True

    replay_resp = client.post(
        "/api/v1/connect/commands",
        json={
            "commandId": cmd_id,
            "targetDeviceId": dev1_id,
            "senderDeviceId": dev2_id,
            "command": "play",
        },
        headers=headers,
    )
    assert replay_resp.status_code == 409

    # Playback handoff to dev2
    handoff = client.post(
        "/api/v1/connect/handoff",
        json={
            "fromDeviceId": dev1_id,
            "toDeviceId": dev2_id,
            "trackId": "trk_42",
            "trackTitle": "Midnight Monochrome",
            "positionSeconds": 64.5,
            "wasPlaying": True,
            "confirmImmediate": True,
        },
        headers=headers,
    )
    assert handoff.status_code == 200
    assert handoff.json()["handoff"]["status"] == "confirmed"
    assert handoff.json()["session"]["activeDeviceId"] == dev2_id

    # Revoke dev2 -> remote commands to dev2 rejected with 403
    rev = client.post(f"/api/v1/connect/devices/{dev2_id}/revoke", headers=headers)
    assert rev.status_code == 200
    blocked_cmd = client.post(
        "/api/v1/connect/commands",
        json={
            "commandId": f"cmd_{uuid.uuid4().hex[:8]}",
            "targetDeviceId": dev2_id,
            "senderDeviceId": dev1_id,
            "command": "pause",
        },
        headers=headers,
    )
    assert blocked_cmd.status_code == 403


def test_connect_websocket_requires_valid_token() -> None:
    user = _register(uuid.uuid4().hex[:8])
    with client.websocket_connect(f"/api/v1/connect/ws?token={user['accessToken']}") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"type": "pong"}
