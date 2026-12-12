"""Single-process local worker that turns jobs into rendered MP4 artifacts."""

import logging
import time
from pathlib import Path

from openmontage.renderer import (
    RemotionRenderer,
    RenderCancelled,
    build_video_props,
)
from openmontage.store import JobStore

logger = logging.getLogger(__name__)


class LocalWorker:
    def __init__(
        self,
        store: JobStore,
        artifacts_dir: Path,
        renderer: RemotionRenderer,
    ) -> None:
        self.store = store
        self.artifacts_dir = artifacts_dir
        self.renderer = renderer

    def process_once(self) -> bool:
        job = self.store.claim_next()
        if job is None:
            return False

        job_id = job["id"]
        output_path = self.artifacts_dir / job_id / "video.mp4"
        try:
            if self.store.is_cancel_requested(job_id):
                self.store.mark_cancelled(job_id)
                return True

            output_path.parent.mkdir(parents=True, exist_ok=True)
            request = job["request"]
            props = build_video_props(
                title=request["title"],
                script=request["script"],
                profile=request["profile"],
            )
            self.renderer.render(
                props=props,
                output_path=output_path,
                is_cancelled=lambda: self.store.is_cancel_requested(job_id),
            )

            relative_path = output_path.relative_to(self.artifacts_dir.parent)
            if not self.store.mark_succeeded(job_id, relative_path.as_posix()):
                output_path.unlink(missing_ok=True)
                self.store.mark_cancelled(job_id)
            return True
        except RenderCancelled:
            self.store.mark_cancelled(job_id)
            return True
        except Exception as exc:
            logger.exception("Job %s failed during rendering", job_id)
            self.store.mark_failed(job_id, f"{type(exc).__name__}: {exc}")
            return True


def run_worker(worker: LocalWorker, poll_interval: float = 1.0) -> None:
    logger.info("OpenMontage local worker started")
    while True:
        worked = worker.process_once()
        if not worked:
            time.sleep(poll_interval)
