from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_liked_tracks_and_saved_albums() -> None:
    like_resp = client.post(
        "/api/v1/library/liked-tracks",
        json={
            "trackId": "test-trk-1",
            "title": "Monochrome",
            "artistName": "RELAX",
            "durationMs": 180000,
            "sourceType": "stream",
            "providerId": "audius",
        },
    )
    assert like_resp.status_code == 201
    listed = client.get("/api/v1/library/liked-tracks").json()
    assert any(t["trackId"] == "test-trk-1" for t in listed)

    client.delete("/api/v1/library/liked-tracks/test-trk-1")


def test_playlist_crud_concurrency_and_export() -> None:
    pl = client.post(
        "/api/v1/playlists",
        json={"title": "Mixed Set", "description": "Local + Stream"},
    ).json()
    pid = pl["id"]
    assert pl["revision"] == 1

    # Add two mixed-source tracks
    client.post(
        f"/api/v1/playlists/{pid}/tracks",
        json={
            "trackId": "local-1",
            "title": "Local FLAC",
            "artistName": "Artist A",
            "durationMs": 200000,
            "sourceType": "local",
            "providerId": "local-device",
        },
    ).json()
    pl3 = client.post(
        f"/api/v1/playlists/{pid}/tracks",
        json={
            "trackId": "audius-1",
            "title": "Online Stream",
            "artistName": "Artist B",
            "durationMs": 150000,
            "sourceType": "stream",
            "providerId": "audius",
        },
    ).json()
    assert len(pl3["entries"]) == 2
    assert pl3["revision"] == 3

    # Optimistic concurrency conflict check
    conflict = client.patch(
        f"/api/v1/playlists/{pid}",
        json={"title": "Stale Update", "expectedRevision": 1},
    )
    assert conflict.status_code == 409

    # Reorder & Export
    reordered = client.post(
        f"/api/v1/playlists/{pid}/reorder",
        json={"fromIndex": 0, "toIndex": 1, "expectedRevision": 3},
    )
    assert reordered.status_code == 200
    assert reordered.json()["entries"][0]["trackId"] == "audius-1"

    m3u = client.get(f"/api/v1/playlists/{pid}/export", params={"fmt": "m3u"}).json()
    assert "#EXTM3U" in m3u["content"]

    dup = client.post(f"/api/v1/playlists/{pid}/duplicate").json()
    assert dup["title"] == "Mixed Set (Copy)"

    client.delete(f"/api/v1/playlists/{pid}")
    client.delete(f"/api/v1/playlists/{dup['id']}")
