"""FastAPI application for submitting and inspecting production jobs."""

from pathlib import Path

from fastapi import FastAPI, HTTPException, status

from openmontage.config import Settings
from openmontage.contracts import JobCreateRequest, JobResponse
from openmontage.store import JobStore


def create_app(database_path: Path | None = None) -> FastAPI:
    settings = Settings.from_env()
    store = JobStore(database_path or settings.database_path)

    app = FastAPI(
        title="OpenMontage Engine",
        version="0.1.0",
        description="Local-first video production job API.",
    )
    app.state.job_store = store

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post(
        "/v1/jobs",
        response_model=JobResponse,
        status_code=status.HTTP_202_ACCEPTED,
    )
    def create_job(request: JobCreateRequest) -> JobResponse:
        return JobResponse(**store.create(request))

    @app.get("/v1/jobs/{job_id}", response_model=JobResponse)
    def get_job(job_id: str) -> JobResponse:
        job = store.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found")
        return JobResponse(**job)

    @app.post("/v1/jobs/{job_id}/cancel", response_model=JobResponse)
    def cancel_job(job_id: str) -> JobResponse:
        job = store.request_cancel(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found")
        return JobResponse(**job)

    return app


app = create_app()
