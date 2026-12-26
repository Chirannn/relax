import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_recommendation_events_profile_feedback_and_reset() -> None:
    ev_id = f"ev-{uuid.uuid4().hex[:8]}"
    resp = client.post(
        "/api/v1/recommendations/events",
        json={
            "eventId": ev_id,
            "trackId": "trk-rec-1",
            "artistNames": ["Anirudh"],
            "genres": ["Tamil"],
            "language": "Tamil",
            "eventType": "TRACK_COMPLETED",
            "listenedMs": 180000,
            "durationMs": 180000,
        },
    )
    assert resp.status_code == 200
    assert resp.json()["recorded"] is True

    # Duplicate eventId ignored
    dup = client.post(
        "/api/v1/recommendations/events",
        json={
            "eventId": ev_id,
            "trackId": "trk-rec-1",
            "artistNames": ["Anirudh"],
            "genres": ["Tamil"],
            "eventType": "TRACK_COMPLETED",
            "listenedMs": 180000,
            "durationMs": 180000,
        },
    )
    assert dup.status_code == 200
    assert dup.json()["recorded"] is False

    profile = client.get("/api/v1/recommendations/taste-profile")
    assert profile.status_code == 200
    assert profile.json()["artistAffinities"]["Anirudh"] > 0

    fb = client.post(
        "/api/v1/recommendations/feedback",
        json={"trackId": "trk-bad-1", "feedbackType": "hide_track"},
    )
    assert fb.status_code == 200
    assert "trk-bad-1" in fb.json()["dislikedTrackIds"]

    reset = client.post("/api/v1/recommendations/taste-profile/reset")
    assert reset.status_code == 200
    assert reset.json()["artistAffinities"] == {}


def test_recommendation_status_and_collaborative_threshold() -> None:
    st = client.get("/api/v1/recommendations/status")
    assert st.status_code == 200
    body = st.json()
    assert body["status"] == "ok"
    assert "collaborativeActive" in body
    assert body["minimumRequiredActors"] == 5
