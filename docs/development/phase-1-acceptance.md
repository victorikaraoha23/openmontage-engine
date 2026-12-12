# Phase 1 — Engine Core

## Goal

Prove that OpenMontage can accept a validated production request, persist it, execute it in a separate local worker process, and expose its state and generated artifact.

This phase does not render video. The worker currently writes a production manifest to prove the job lifecycle and artifact boundary.

## Included

- FastAPI health and job endpoints
- Pydantic request and response contracts
- SQLite persistence using the Python standard library
- Atomic queued-job claiming for a single-machine worker
- Local worker CLI
- Local per-job artifact directory
- Queued-job cancellation and cooperative running-job cancellation checks
- Automated API/lifecycle tests

## API

- GET /health
- POST /v1/jobs
- GET /v1/jobs/{job_id}
- POST /v1/jobs/{job_id}/cancel

## Local run

Create and activate a virtual environment, then install the project:

    python -m venv .venv
    # Windows PowerShell: .venv\Scripts\Activate.ps1
    # macOS/Linux: source .venv/bin/activate
    pip install -e ".[dev]"

Start the API in one terminal:

    openmontage api

Start the worker in another:

    openmontage worker

Run tests and lint:

    pytest
    ruff check .

The default local state directory is .openmontage/. Override it with OPENMONTAGE_DATA_DIR.

## Acceptance criteria

1. Invalid requests are rejected at the API boundary.
2. A valid request is persisted with queued status and a unique ID.
3. A worker claims a queued job exactly once under normal single-machine operation.
4. The worker writes a versioned manifest under that job's artifact directory.
5. Job status changes to succeeded only after the manifest is written.
6. A queued job can be cancelled and is not claimed by the worker.
7. Unknown job IDs return 404.
8. Tests pass on Python 3.11 or later.

## Deliberate limitations

- No video rendering yet; that is Phase 2.
- No distributed queue or multi-host worker coordination.
- No authentication; do not expose this API to the public internet.
- No retry scheduler or idempotency keys yet.
- Running-job cancellation is cooperative and takes effect at worker checkpoints.
- Local filesystem artifacts are not durable across machine loss.

## Exit gate

Do not start renderer integration until the API, worker, and tests have been run locally and the lifecycle behavior has been verified.
