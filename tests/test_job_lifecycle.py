from pathlib import Path

from fastapi.testclient import TestClient

from openmontage.api import create_app
from openmontage.store import JobStore
from openmontage.worker import LocalWorker


class FakeRenderer:
    def __init__(self, renderer_dir: Path | None = None):
        self.renderer_dir = renderer_dir

    def render(self, props, output_path, is_cancelled):
        assert props["profile"] == "portrait"
        assert props["title"] == "Test production"
        assert props["scenes"][0]["type"] == "character"
        music_tracks = [track for track in props["audioTracks"] if track["kind"] == "music"]
        assert len(music_tracks) == 1
        assert music_tracks[0]["loop"] is True
        assert music_tracks[0]["volume"] == 0.16
        if self.renderer_dir is not None:
            assert (self.renderer_dir / "public" / music_tracks[0]["src"]).is_file()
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

    worker = LocalWorker(
        JobStore(database_path), artifacts_dir, FakeRenderer(tmp_path / "renderer")
    )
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
        JobStore(database_path), tmp_path / "artifacts", FakeRenderer(tmp_path / "renderer")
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


def _narrated_job(client):
    return client.post(
        "/v1/jobs",
        json={
            "title": "Narrated job",
            "script": "Narration must be cleaned up.",
            "narration": {
                "provider": "kokoro", "lang_code": "a", "voice": "af_heart", "speed": 1.0
            },
        },
    ).json()


def test_worker_checks_cancellation_after_tts_and_cleans_generated_audio(tmp_path):
    class CancellingTTS:
        def synthesize(self, text, output_path, **kwargs):
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(b"partial-wav")
            store.request_cancel(job_id)
            from openmontage.tts import SynthesisResult

            return SynthesisResult(output_path, 1.0, 24_000)

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = _narrated_job(client)
    job_id = created["id"]
    store = JobStore(database_path)
    worker = LocalWorker(
        store, tmp_path / "artifacts", FakeRenderer(), CancellingTTS()
    )

    assert worker.process_once() is True
    result = client.get(f"/v1/jobs/{job_id}").json()
    assert result["status"] == "cancelled"
    assert not (tmp_path / "audio" / "generated" / f"{job_id}.wav").exists()
    assert not (tmp_path / "artifacts" / job_id / "video.mp4").exists()


def test_worker_cleans_generated_audio_after_tts_failure(tmp_path):
    class BrokenTTS:
        def synthesize(self, text, output_path, **kwargs):
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(b"partial-wav")
            raise RuntimeError("tts failed")

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = _narrated_job(client)
    job_id = created["id"]
    worker = LocalWorker(
        JobStore(database_path), tmp_path / "artifacts", FakeRenderer(), BrokenTTS()
    )

    assert worker.process_once() is True
    result = client.get(f"/v1/jobs/{job_id}").json()
    assert result["status"] == "failed"
    assert "tts failed" in result["error"]
    assert not (tmp_path / "audio" / "generated" / f"{job_id}.wav").exists()


def test_cancellation_wins_if_tts_fails_after_cancel_request(tmp_path):
    class CancellingBrokenTTS:
        def synthesize(self, text, output_path, **kwargs):
            store.request_cancel(job_id)
            raise RuntimeError("tts interrupted")

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = _narrated_job(client)
    job_id = created["id"]
    store = JobStore(database_path)
    worker = LocalWorker(
        store, tmp_path / "artifacts", FakeRenderer(), CancellingBrokenTTS()
    )

    assert worker.process_once() is True
    result = client.get(f"/v1/jobs/{job_id}").json()
    assert result["status"] == "cancelled"
    assert result["error"] is None


def test_worker_removes_partial_video_when_renderer_fails(tmp_path):
    class PartialRenderer:
        def render(self, props, output_path, is_cancelled):
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(b"partial-mp4")
            raise RuntimeError("encoding failed")

    database_path = tmp_path / "engine.sqlite3"
    client = TestClient(create_app(database_path))
    created = client.post(
        "/v1/jobs",
        json={"title": "Partial render", "script": "A sentence."},
    ).json()
    output_path = tmp_path / "artifacts" / created["id"] / "video.mp4"

    worker = LocalWorker(
        JobStore(database_path), tmp_path / "artifacts", PartialRenderer()
    )
    assert worker.process_once() is True

    result = client.get(f"/v1/jobs/{created['id']}").json()
    assert result["status"] == "failed"
    assert not output_path.exists()
    assert not output_path.with_name("qa-report.json").exists()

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
