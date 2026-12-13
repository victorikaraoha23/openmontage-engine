"""FastAPI application for submitting and inspecting production jobs."""

import os
import secrets
from ipaddress import ip_address
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.responses import FileResponse

from openmontage.config import Settings
from openmontage.contracts import JobCreateRequest, JobResponse
from openmontage.store import JobStore


def create_app(
    database_path: Path | None = None,
    api_key: str | None = None,
) -> FastAPI:
    settings = Settings.from_env()
    store = JobStore(database_path or settings.database_path)
    data_root = (database_path.parent if database_path else settings.data_dir).resolve()
    configured_api_key = api_key if api_key is not None else os.getenv(
        "OPENMONTAGE_API_KEY"
    )

    app = FastAPI(
        title="OpenMontage Engine",
        version="0.1.0",
        description="Local-first video production job API.",
    )
    app.state.job_store = store

    def require_api_access(
        request: Request,
        authorization: str | None = Header(default=None),
    ) -> None:
        if configured_api_key:
            expected = f"Bearer {configured_api_key}"
            if authorization is None or not secrets.compare_digest(
                authorization, expected
            ):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="A valid bearer token is required.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            return

        # Unconfigured keys are permitted only for local development.
        host = request.client.host if request.client is not None else ""
        try:
            is_loopback = ip_address(host).is_loopback
        except ValueError:
            is_loopback = host == "testclient"
        if not is_loopback:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Configure OPENMONTAGE_API_KEY for remote API access.",
                headers={"WWW-Authenticate": "Bearer"},
            )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post(
        "/v1/jobs",
        response_model=JobResponse,
        status_code=status.HTTP_202_ACCEPTED,
        dependencies=[Depends(require_api_access)],
    )
    def create_job(request: JobCreateRequest) -> JobResponse:
        return JobResponse(**store.create(request))

    @app.get(
        "/v1/jobs/{job_id}",
        response_model=JobResponse,
        dependencies=[Depends(require_api_access)],
    )
    def get_job(job_id: str) -> JobResponse:
        job = store.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found")
        return JobResponse(**job)

    @app.post(
        "/v1/jobs/{job_id}/cancel",
        response_model=JobResponse,
        dependencies=[Depends(require_api_access)],
    )
    def cancel_job(job_id: str) -> JobResponse:
        job = store.request_cancel(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found")
        return JobResponse(**job)

    @app.get(
        "/v1/jobs/{job_id}/artifact",
        dependencies=[Depends(require_api_access)],
        responses={200: {"content": {"video/mp4": {}}}},
    )
    def download_artifact(job_id: str) -> FileResponse:
        job = store.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found")
        if job["status"] != "succeeded" or not job["artifact_path"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The job has no completed artifact.",
            )

        relative_path = Path(job["artifact_path"])
        if relative_path.is_absolute():
            raise HTTPException(status_code=404, detail="Artifact not found.")
        artifact_path = (data_root / relative_path).resolve()
        if not artifact_path.is_relative_to(data_root) or not artifact_path.is_file():
            raise HTTPException(status_code=404, detail="Artifact not found.")

        return FileResponse(
            artifact_path,
            media_type="video/mp4",
            filename=f"{job_id}.mp4",
        )

    return app


app = create_app()
