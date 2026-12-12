"""Single-process local worker. Rendering is intentionally deferred to Phase 2."""

import json
import logging
import time
from pathlib import Path
from typing import Any

from openmontage.store import JobStore

logger = logging.getLogger(__name__)


class LocalWorker:
    def __init__(self, store: JobStore, artifacts_dir: Path) -> None:
        self.store = store
        self.artifacts_dir = artifacts_dir

    def process_once(self) -> bool:
        job = self.store.claim_next()
        if job is None:
            return False

        job_id = job["id"]
        try:
            if self.store.is_cancel_requested(job_id):
                self.store.mark_cancelled(job_id)
                return True

            artifact_dir = self.artifacts_dir / job_id
            artifact_dir.mkdir(parents=True, exist_ok=True)
            manifest_path = artifact_dir / "production-manifest.json"

            manifest: dict[str, Any] = {
                "schema_version": 1,
                "job_id": job_id,
                "title": job["request"]["title"],
                "script": job["request"]["script"],
                "profile": job["request"]["profile"],
                "status": "prepared",
                "rendering": "not_started",
            }
            manifest_path.write_text(
                json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )

            if self.store.is_cancel_requested(job_id):
                self.store.mark_cancelled(job_id)
                return True

            relative_path = manifest_path.relative_to(self.artifacts_dir.parent)
            if not self.store.mark_succeeded(job_id, relative_path.as_posix()):
                self.store.mark_cancelled(job_id)
            return True
        except Exception as exc:
            logger.exception("Job %s failed during local preparation", job_id)
            self.store.mark_failed(job_id, f"{type(exc).__name__}: {exc}")
            return True


def run_worker(worker: LocalWorker, poll_interval: float = 1.0) -> None:
    logger.info("OpenMontage local worker started")
    while True:
        worked = worker.process_once()
        if not worked:
            time.sleep(poll_interval)
