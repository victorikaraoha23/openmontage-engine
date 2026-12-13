from fastapi.testclient import TestClient

from openmontage.api import create_app
from openmontage.store import JobStore
from openmontage.worker import LocalWorker


class FakeRenderer:
    def render(self, props, output_path, is_cancelled):
        assert props["profile"] == "portrait"
        assert props["scenes"][0]["type"] == "title"
        if is_cancelled():
            from openmontage.renderer import RenderCancelled

            raise RenderCancelled("Render cancelled.")
        output_path.write_bytes(b"fake-mp4")


def test_job_moves_from_queued_to_succeeded_with_mp4_artifact(tmp_path):
    database_path = tmp_path / "engine.sqlite3"
    artifacts_dir = tmp_path / "artifacts"
    app = create_app(database_path)
    client = TestClient(app)

    response = client.post(
        "/v1/jobs",
        json={
            "title": "Test production",
            "script": "A short test script. The second sentence.",
            "profile": "portrait",
        },
    )
    assert response.status_code == 202
    created = response.json()
    assert created["status"] == "queued"

    worker = LocalWorker(JobStore(database_path), artifacts_dir, FakeRenderer())
    assert worker.process_once() is True

    completed_response = client.get(f"/v1/jobs/{created['id']}")
    assert completed_response.status_code == 200
    completed = completed_response.json()
    assert completed["status"] == "succeeded"
    assert completed["artifact_path"] == f"artifacts/{created['id']}/video.mp4"
    assert (tmp_path / completed["artifact_path"]).read_bytes() == b"fake-mp4"

    artifact_response = client.get(f"/v1/jobs/{created['id']}/artifact")
    assert artifact_response.status_code == 200
    assert artifact_response.headers["content-type"] == "video/mp4"
    assert artifact_response.content == b"fake-mp4"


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

    worker = LocalWorker(
        JobStore(database_path), tmp_path / "artifacts", FakeRenderer()
    )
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


def test_worker_marks_renderer_failure_as_failed(tmp_path):
    class BrokenRenderer:
        def render(self, props, output_path, is_cancelled):
            raise RuntimeError("renderer failed")

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = client.post(
        "/v1/jobs",
        json={"title": "Broken", "script": "A sentence."},
    ).json()

    worker = LocalWorker(
        JobStore(database_path), tmp_path / "artifacts", BrokenRenderer()
    )
    assert worker.process_once() is True

    result = client.get(f"/v1/jobs/{created['id']}").json()
    assert result["status"] == "failed"
    assert "renderer failed" in result["error"]


def test_worker_records_cancellation_during_render(tmp_path):
    class CancelRenderer:
        def render(self, props, output_path, is_cancelled):
            from openmontage.renderer import RenderCancelled

            raise RenderCancelled("Render cancelled.")

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = client.post(
        "/v1/jobs",
        json={"title": "Cancel during render", "script": "A sentence."},
    ).json()

    worker = LocalWorker(
        JobStore(database_path), tmp_path / "artifacts", CancelRenderer()
    )
    assert worker.process_once() is True
    assert client.get(f"/v1/jobs/{created['id']}").json()["status"] == "cancelled"



def test_remote_api_requests_require_bearer_token(tmp_path):
    app = create_app(tmp_path / "engine.sqlite3", api_key="test-secret")
    client = TestClient(app, client=("203.0.113.10", 12345))

    denied = client.post(
        "/v1/jobs",
        json={"title": "Remote", "script": "A sentence."},
    )
    assert denied.status_code == 401

    accepted = client.post(
        "/v1/jobs",
        headers={"Authorization": "Bearer test-secret"},
        json={"title": "Remote", "script": "A sentence."},
    )
    assert accepted.status_code == 202


def test_unconfigured_api_key_rejects_non_loopback_clients(tmp_path):
    app = create_app(tmp_path / "engine.sqlite3", api_key="")
    client = TestClient(app, client=("203.0.113.10", 12345))

    response = client.get("/v1/jobs/unknown")
    assert response.status_code == 401


def test_artifact_download_requires_successful_job(tmp_path):
    app = create_app(tmp_path / "engine.sqlite3")
    client = TestClient(app)

    created = client.post(
        "/v1/jobs",
        json={"title": "Pending", "script": "Not rendered yet."},
    ).json()
    response = client.get(f"/v1/jobs/{created['id']}/artifact")
    assert response.status_code == 409
