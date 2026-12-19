from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def test_public_demo_cannot_confirm_appointments(monkeypatch):
    monkeypatch.setattr(
        settings,
        "portflow_allow_demo_writes",
        False,
    )

    client = TestClient(app)

    response = client.post(
        "/api/v1/plans/apply",
        json={
            "items": [
                {
                    "container_id": 1,
                    "window_start": "2027-01-01T13:00:00Z",
                }
            ]
        },
    )

    assert response.status_code == 403


def test_health_endpoint():
    client = TestClient(app)

    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
