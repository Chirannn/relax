import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register(suffix: str) -> dict[str, object]:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "displayName": f"Social {suffix}",
            "email": f"social-{suffix}@relax.local",
            "password": "MonochromePass123!",
            "passwordConfirm": "MonochromePass123!",
            "acceptTerms": True,
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_social_search_follow_friends_blocking_and_sharing() -> None:
    s1 = uuid.uuid4().hex[:8]
    s2 = uuid.uuid4().hex[:8]
    u1 = _register(s1)
    u2 = _register(s2)
    h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
    h2 = {"Authorization": f"Bearer {u2['accessToken']}"}

    # Search does not expose email
    found = client.get(f"/api/v1/social/users/search?q={s2}", headers=h1)
    assert found.status_code == 200
    assert len(found.json()) == 1
    assert "email" not in found.json()[0]

    # Follow & Friend Request
    assert client.post(f"/api/v1/social/follow/{u2['userId']}", headers=h1).status_code == 200
    fr = client.post(
        "/api/v1/social/friend-requests",
        json={"targetUserId": u2["userId"]},
        headers=h1,
    )
    assert fr.status_code == 200
    req_id = fr.json()["id"]

    acc = client.post(
        f"/api/v1/social/friend-requests/{req_id}/respond",
        json={"action": "accept"},
        headers=h2,
    )
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    friends = client.get("/api/v1/social/friends", headers=h1).json()
    assert any(f["userId"] == u2["userId"] for f in friends)

    # Share music metadata
    share = client.post(
        "/api/v1/social/share",
        json={
            "resourceType": "track",
            "resourceId": "trk-1",
            "metadata": {"title": "Monochrome"},
            "note": "Check this out",
        },
        headers=h1,
    )
    assert share.status_code == 200
    token = share.json()["shareToken"]
    resolved = client.get(f"/api/v1/social/share/{token}")
    assert resolved.status_code == 200
    assert resolved.json()["resourceId"] == "trk-1"

    # Blocking prevents follow
    assert client.post(f"/api/v1/social/block/{u2['userId']}", headers=h1).status_code == 200
    assert client.post(f"/api/v1/social/follow/{u2['userId']}", headers=h1).status_code == 403


def test_relax_together_room_and_websocket_auth() -> None:
    u1 = _register(uuid.uuid4().hex[:8])
    u2 = _register(uuid.uuid4().hex[:8])
    h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
    h2 = {"Authorization": f"Bearer {u2['accessToken']}"}

    room = client.post(
        "/api/v1/social/rooms",
        json={"name": "Night Session", "visibility": "invite_only"},
        headers=h1,
    )
    assert room.status_code == 200
    rid = room.json()["id"]

    # Join as u2
    assert client.post(f"/api/v1/social/rooms/{rid}/join", headers=h2).status_code == 200

    # Non-host cannot control playback (403)
    denied = client.post(
        f"/api/v1/social/rooms/{rid}/playback",
        json={"isPlaying": True, "currentTrackId": "t1", "positionMs": 5000},
        headers=h2,
    )
    assert denied.status_code == 403

    # Host can control playback
    ok = client.post(
        f"/api/v1/social/rooms/{rid}/playback",
        json={"isPlaying": True, "currentTrackId": "t1", "positionMs": 5000},
        headers=h1,
    )
    assert ok.status_code == 200
    assert ok.json()["revision"] == 2

    # WebSocket connection with valid token succeeds and responds to ping
    with client.websocket_connect(f"/api/v1/social/ws/rooms/{rid}?token={u1['accessToken']}") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"type": "pong"}
