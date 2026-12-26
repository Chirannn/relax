from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["app"] == "RELAX"
    assert data["version"] == "1.1.0"
    assert data["status"] == "ok"
    assert data["database"] == "connected"
