import json

from fastapi.testclient import TestClient

from openmontage.api import create_app
from openmontage.store import JobStore
from openmontage.worker import LocalWorker


def test_job_moves_from_queued_to_succeeded(tmp_path):
    database_path = tmp_path / "engine.sqlite3"
    artifacts_dir = tmp_path / "artifacts"
    app = create_app(database_path)
    client = TestClient(app)

    response = client.post(
        "/v1/jobs",
        json={
            "title": "Test production",
            "script": "A short test script.",
            "profile": "portrait",
        },
    )
    assert response.status_code == 202
    created = response.json()
    assert created["status"] == "queued"

    worker = LocalWorker(JobStore(database_path), artifacts_dir)
    assert worker.process_once() is True

    completed_response = client.get(f"/v1/jobs/{created['id']}")
    assert completed_response.status_code == 200
    completed = completed_response.json()
    assert completed["status"] == "succeeded"
    assert completed["artifact_path"] is not None

    manifest_path = tmp_path / completed["artifact_path"]
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["job_id"] == created["id"]
    assert manifest["status"] == "prepared"
    assert manifest["rendering"] == "not_started"


def test_queued_job_can_be_cancelled(tmp_path):
    database_path = tmp_path / "engine.sqlite3"
    app = create_app(database_path)
    client = TestClient(app)

    response = client.post(
        "/v1/jobs",
        json={"title": "Cancel me", "script": "This job will not run."},
    )
    job_id = response.json()["id"]

    cancelled = client.post(f"/v1/jobs/{job_id}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    worker = LocalWorker(JobStore(database_path), tmp_path / "artifacts")
    assert worker.process_once() is False


def test_invalid_job_payload_is_rejected(tmp_path):
    app = create_app(tmp_path / "engine.sqlite3")
    client = TestClient(app)

    response = client.post(
        "/v1/jobs",
        json={"title": "", "script": "Valid script", "unexpected": "field"},
    )
    assert response.status_code == 422


def test_unknown_job_returns_404(tmp_path):
    app = create_app(tmp_path / "engine.sqlite3")
    client = TestClient(app)

    response = client.get("/v1/jobs/not-a-real-job")
    assert response.status_code == 404
